"""Place municipal parking records on their poles and infer facing from the road edge.

Resident permit sectors come from the street segments and zones on the borough's public map.
"""

import csv
import json
import math
import subprocess

import shapely as sh
import shapely.geometry
from rasterio.warp import transform
from shapely.ops import nearest_points

from neighbourhood import city, seam
from neighbourhood.area import PILOT
from neighbourhood.district import WORK, in_view, layer, local

DATASET = "stationnement-sur-rue-signalisation-courant"
DIR = WORK / "curb"
BOROUGH_MAP = "https://spectrum.montreal.ca/connect/analyst/controller/connectProxy/rest/Spatial/FeatureService"
# Only some boroughs publish their sectors. The signs of the others carry no number.
SECTOR_TABLES = {
    "PLA": {"zones": "/06_PMR/CirculationStationnement/PMR_CircStat_SRRR_Sect"},
    "VSE": {"segments": "/19_VSMPE/Stationnement/VSP_TRA_SRRR_TRONCON", "zones": "/19_VSMPE/Stationnement/VSP_TRA_SRRR_SECTEUR"},
}
# Segments are drawn along the curb, a few metres from the pole.
BESIDE = 6
# Distance from a sidewalk pole to the parking lane, in metres.
CURBSIDE = 2


def survey():
    """The parking records and their date: the copy kept for this area, or the one the city shares."""
    kept, note = DIR / "signalisation_stationnement.csv", DIR / "survey.json"
    if kept.exists() and note.exists():
        return kept, json.loads(note.read_text())["last_modified"]
    path = city.fetch(DATASET, "signalisation_stationnement.csv")
    listed = next(r for r in city.resources(DATASET) if r["url"].endswith("/" + path.name))
    return path, listed["last_modified"]


def download_sectors(tables):
    for name, table in tables.items():
        query = f'url=/tables/features.json?q=SELECT * FROM "{table}"'
        text = subprocess.check_output(
            [*city.CURL, "--max-time", "60", "-G", BOROUGH_MAP, "--data-urlencode", query]
        )
        if not json.loads(text)["features"]:
            raise ValueError("Borough map returned no permit sectors")
        (DIR / f"permit_{name}.json").write_bytes(text)


def sector_number(properties):
    label = properties.get("SECTEUR_NO") or properties["Description"]
    kind, number = label.split()
    if kind != "Secteur":
        raise ValueError(f"Unknown permit sector label: {label}")
    return int(number)


def permit_areas(name):
    """Shapes and sector numbers of one table of the borough map, in the CSV's coordinates."""
    path = DIR / f"permit_{name}.json"
    features = json.loads(path.read_bytes())["features"] if path.exists() else []
    return [
        (sh.geometry.shape(f["geometry"]), sector_number(f["properties"]))
        for f in features
    ]


def permit_sector(point, segments, zones, normal=None):
    """Prefer the curb segment, then the zone of the pole or its parking lane."""
    distance, sector = min(((area.distance(point), n) for area, n in segments), default=(math.inf, None))
    if distance < BESIDE:
        return sector
    around = {n for area, n in zones if area.contains(point)}
    if zones and not around and normal is not None:
        # Some zones end at the curb. Local z increases south, projected y north.
        dx, dz = normal
        lane = sh.Point(point.x + CURBSIDE * dx, point.y - CURBSIDE * dz)
        around = {n for area, n in zones if area.contains(lane)}
    return around.pop() if len(around) == 1 else None


def installed(r):
    return (
        r["DESCRIPTION_REP"] == "Réel"
        and r["PAS_SUR_RUE"] != "1"
        and "Enlever" not in r["DESCRIPTION_RAC"]
    )


def orientation(point, roads):
    poly = roads.geometries[roads.nearest(point)]
    target = nearest_points(point, poly.boundary)[1]
    sign = -1 if poly.contains(point) else 1
    dx, dz = sign * (target.x - point.x), sign * (point.y - target.y)
    d = math.hypot(dx, dz)
    return [round(dx / d, 4), round(dz / d, 4)] if d > 1e-5 else [0, 1]


def build():
    seen = seam.view()
    xmin, ymin, xmax, ymax = seen.bounds
    roads = sh.STRtree(
        [g for g, _, kind in in_view("roads", "CATEGORIEC") if kind == "Rue"]
    )
    with survey()[0].open(encoding="utf-8-sig") as f:
        rows = [
            r
            for r in csv.DictReader(f)
            if installed(r)
            and r["X"]
            and r["Y"]
            and xmin - 3 < float(r["X"]) < xmax + 3
            and ymin - 3 < float(r["Y"]) < ymax + 3
        ]
    a, b = transform(
        32188, 2950, [float(r["X"]) for r in rows], [float(r["Y"]) for r in rows]
    )
    segments, zones = permit_areas("segments"), permit_areas("zones")
    poles = {}
    for x, y, r in zip(a, b, rows):
        if not sh.contains_xy(seen, x, y):
            continue
        key = int(r["POTEAU_ID_POT"])
        u, v = local(x, y)
        if key not in poles:
            poles[key] = {
                "id": key,
                "x": round(u, 2),
                "z": round(v, 2),
                "normal": orientation(sh.Point(x, y), roads),
                "signs": [],
            }
        sign = {
            "code": r["CODE_RPA"],
            "text": r["DESCRIPTION_RPA"],
            "id": int(r["PANNEAU_ID_PAN"]),
            "order": int(r["POSITION_POP"]),
            "arrow": int(r["FLECHE_PAN"]),
        }
        if "S3R" in sign["text"]:
            sector = permit_sector(
                sh.Point(float(r["X"]), float(r["Y"])), segments, zones, poles[key]["normal"]
            )
            if sector:
                sign["sector"] = sector
        poles[key]["signs"].append(sign)
    for pole in poles.values():
        pole["signs"].sort(key=lambda p: -p["order"])
    return list(poles.values())


def transport():
    source = WORK / "markings/markings.json"
    names = WORK / "street_names.json"
    return {
        "poles": build(),
        "routes": json.loads((WORK / "cycling/routes.json").read_text()),
        "crossings": json.loads(source.read_text()) if source.exists() else [],
        "names": json.loads(names.read_text()) if PILOT and names.exists() else [],
        "date": survey()[1][:10],
    }


if __name__ == "__main__":
    import gzip

    DIR.mkdir(parents=True, exist_ok=True)
    tables = SECTOR_TABLES.get(layer("boundary", "Abreviation")[0][2], {})
    if not all((DIR / f"permit_{name}.json").exists() for name in tables):
        download_sectors(tables)
    result = transport()
    dest = WORK / "public/streets.bin"
    dest.parent.mkdir(exist_ok=True)
    dest.write_bytes(
        gzip.compress(
            json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode(),
            6,
            mtime=0,
        )
    )
    print(
        len(result["poles"]),
        "poles",
        sum(len(p["signs"]) for p in result["poles"]),
        "signs",
        len(result["routes"]),
        "segments",
        len(result["crossings"]),
        "crossing groups",
    )
