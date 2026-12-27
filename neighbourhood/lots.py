"""Relate municipal civic points and tax parcels to mapped roof polygons.

    uv run --with geopandas python -m neighbourhood.lots
    uv run --with geopandas python -m unittest neighbourhood.test_lots

Civic points identify address ranges. Roof and frontage groups use GeoPackage
feature IDs and EPSG:2950 coordinates. Frontage endpoints face a sidewalk to
their left. Setback measures from the roof edge to the mapped sidewalk.
"""

import itertools
import json
import re
import subprocess
from collections import Counter

import geopandas as gp
import numpy as np
import shapely as sh
from pyproj import Transformer

from neighbourhood import area, city
from neighbourhood.area import MAP

WORK = area.WORK / "lots"


# Ville de Montréal, CC BY 4.0. Coordinates are in metres.
# https://donnees.montreal.ca/fr/dataset/adresses-ponctuelles
# https://donnees.montreal.ca/fr/dataset/unites-evaluation-fonciere
CIVIC_TABLE = "fed5fd02-5535-458e-b13f-66e7a31a6d78"


def fetch_addresses(bounds):
    xmin, ymin, xmax, ymax = bounds
    fields = '"_id","GENERIQUE","LIEN","SPECIFIQUE","ORIENTATION","ADDR_DE","ADDR_A","X","Y"'
    rows = []
    while True:
        after = rows[-1]["_id"] if rows else 0
        query = (
            f'SELECT {fields} FROM "{CIVIC_TABLE}" '
            f'WHERE "_id" > {int(after)} AND "X"::numeric BETWEEN {xmin} AND {xmax} '
            f'AND "Y"::numeric BETWEEN {ymin} AND {ymax} ORDER BY "_id" LIMIT 10000'
        )
        city.wait()
        response = json.loads(
            subprocess.check_output(
                [
                    *city.CURL,
                    "--max-time",
                    "300",
                    "-H",
                    "Content-Type: application/json",
                    "--data",
                    json.dumps({"sql": query}),
                    city.PORTAL + "datastore_search_sql",
                ]
            )
        )
        if not response["success"]:
            raise RuntimeError(response["error"])
        result = response["result"]
        records = result["records"]
        if not records:
            break
        if int(records[0]["_id"]) <= int(after):
            raise ValueError("Repeated address page")
        rows.extend(records)
        if len(records) < 10000 and not result.get("records_truncated"):
            break
    if not rows:
        raise ValueError("No civic points in district extent")
    return rows


def sources(gpkg, folder):
    folder.mkdir(parents=True, exist_ok=True)
    bounds = tuple(gp.read_file(gpkg, layer="boundary").to_crs(32188).buffer(100).total_bounds)
    source = folder / "addresses_source.json"
    if not source.exists():
        save(source, fetch_addresses(bounds))
    parcels = folder / "assessments.gpkg"
    if not (area.PILOT and parcels.exists()):
        archive = city.fetch("unites-evaluation-fonciere", "uniteevaluationfonciere.zip")
        columns = [
            "CIVIQUE_DE",
            "CIVIQUE_FI",
            "NOM_RUE",
            "ETAGE_HORS",
            "NOMBRE_LOG",
            "ANNEE_CONS",
            "CODE_UTILI",
            "CATEGORIE_",
        ]
        units = gp.read_file(archive, bbox=bounds, columns=columns).to_crs(2950)
        temp = folder / "units.gpkg"
        units.to_file(temp, driver="GPKG", layer="assessments")
        temp.replace(parcels)
    return source, parcels


def street_name(r):
    direction = {"E": "Est", "O": "Ouest"}.get(r["ORIENTATION"], "")
    pieces = r["GENERIQUE"], r["LIEN"], r["SPECIFIQUE"], direction
    return " ".join(s.strip() for s in pieces if s).replace("' ", "'")


def civic(first, last, street):
    a = str(first).strip()
    b = str(last or "").strip()
    return (a if not b or a == b else f"{a}–{b}") + " " + street


def address_points(source, gpkg):
    boundary = gp.read_file(gpkg, layer="boundary").geometry.union_all()
    points = json.loads(source.read_text())
    xy = np.array([(r["X"], r["Y"]) for r in points], float)
    x, y = Transformer.from_crs(32188, 2950, always_xy=True).transform(*xy.T)
    inside = sh.contains_xy(boundary, x, y)
    result = []
    for i in np.flatnonzero(inside):
        record = points[i]
        street = street_name(record)
        result.append(
            {
                "address": civic(record["ADDR_DE"], record["ADDR_A"], street),
                "street": street,
                "x": round(float(x[i]), 2),
                "y": round(float(y[i]), 2),
            }
        )
    return result


def save(path, data):
    tmp = path.with_suffix(".part")
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
    tmp.replace(path)


def compatible(address, street, registered_street, first, last):
    name = re.sub(r"\s*\([A-Z+]+\)\s*$", "", registered_street).replace("' ", "'")
    if name.casefold() != street.casefold():
        return False
    ends = [int(n) for n in address.split(" ", 1)[0].split("–")]
    low, high = sorted([int(first), int(last) or int(first)])
    return low % 2 == ends[0] % 2 and min(ends) <= high and max(ends) >= low


def use(code):
    if code in (1921, 1922, 1923):
        return "other"
    if 1000 <= code < 2000:
        return "residential"
    if 2000 <= code < 4000:
        return "industrial"
    if code in (6513, 6534) or 6700 <= code < 6950 or 7200 <= code < 8000:
        return "public"
    if 5000 <= code < 6700 or code == 7117:
        return "commercial"
    return "other"


def attributes(rows):
    # Condo records describe the interior of individual units, including floors.
    condo = any(row.CATEGORIE_ == "Condominium" for row in rows)
    years = {int(row.ANNEE_CONS) for row in rows if 1600 <= row.ANNEE_CONS < 9999}
    floors = {int(row.ETAGE_HORS) for row in rows if row.ETAGE_HORS > 0}
    units = sum(int(row.NOMBRE_LOG) for row in rows if row.NOMBRE_LOG > 0)
    kinds = {use(int(row.CODE_UTILI)) for row in rows} - {"other"}
    return {
        "year": years.pop() if len(years) == 1 else None,
        "floors": floors.pop() if not condo and len(floors) == 1 else None,
        "units": units or None,
        "use": kinds.pop() if len(kinds) == 1 else "other",
        "condo": condo,
        "matched": bool(rows),
    }


def roof_units(addresses, gpkg, parcels):
    roofs = gp.read_file(gpkg, layer="roofs", fid_as_index=True)
    units = gp.read_file(parcels)
    records = list(units.itertuples(index=False))
    points = sh.points([(r["x"], r["y"]) for r in addresses])
    containing_roofs = {}
    for i, j in roofs.sindex.query(points, predicate="within").T:
        containing_roofs.setdefault(i, []).append(str(roofs.index[j]))
    matches = {}
    multiplicity = Counter()
    for i, j in units.sindex.query(points, predicate="within").T:
        r = addresses[i]
        u = records[j]
        if compatible(r["address"], r["street"], u.NOM_RUE, u.CIVIQUE_DE, u.CIVIQUE_FI):
            matches.setdefault(i, []).append(j)
            multiplicity[j] += 1
    groups = {}
    for i, ids in containing_roofs.items():
        if len(ids) == 1:
            indices = matches.get(i, [])
            details = attributes([records[j] for j in indices])
            # Shared assessment totals cannot be attributed to a single civic range.
            if any(multiplicity[j] > 1 for j in indices):
                details["units"] = None
            groups.setdefault(ids[0], []).append(dict(**addresses[i], **details))
    return groups


def clipped_edges(buildings, lots):
    # Clockwise exterior puts the street to the left of each directed edge.
    points = []
    ids = []
    for fid, shape in buildings.geometry.items():
        ring = sh.orient_polygons(shape.simplify(0.14), exterior_cw=True).exterior
        xy = np.asarray(ring.coords)
        points.extend(itertools.pairwise(xy))
        ids.extend([fid] * (len(xy) - 1))
    edges = sh.linestrings(points)
    i, j = lots.sindex.query(edges, predicate="intersects")
    parts, idx = sh.get_parts(sh.intersection(edges[i], lots.geometry.values[j]), return_index=True)
    usable = sh.length(parts) >= 2.25
    parts = parts[usable]
    idx = idx[usable]
    return (
        np.array(ids)[i[idx]],
        j[idx],
        sh.get_coordinates(sh.get_point(parts, 0)),
        sh.get_coordinates(sh.get_point(parts, -1)),
    )


def sidewalk_distance(a, b, sidewalks, buildings):
    mid = (a + b) / 2
    direction = b - a
    normal = np.stack([-direction[:, 1], direction[:, 0]], axis=1)
    normal /= np.linalg.norm(normal, axis=1)[:, None]

    def distances(targets, start):
        rays = sh.linestrings(np.stack([mid + start * normal, mid + 14 * normal], axis=1))
        i, j = targets.sindex.query(rays, predicate="intersects")
        hits = sh.intersection(rays[i], targets.geometry.values[j])
        result = np.full(len(mid), np.inf)
        np.minimum.at(result, i, sh.distance(sh.points(mid[i]), hits))
        return result

    curb = distances(sidewalks, 0)
    wall = distances(buildings, 0.2)
    return np.where(curb < wall, curb, np.inf)


def street_axes(samples, xy):
    streets = {}
    for i, (_, row) in enumerate(samples):
        streets.setdefault(row["street"], []).append(i)
    # Estimate each street's local direction from nearby civic points.
    axes = np.zeros_like(xy)
    for indices in streets.values():
        if len(indices) < 6:
            continue
        coords = xy[indices]
        distances = np.linalg.norm(coords[:, None] - coords[None], axis=2)
        neighbours = coords[distances.argsort(axis=1)[:, :32]]
        centered = neighbours - neighbours.mean(axis=1, keepdims=True)
        cov = centered.transpose(0, 2, 1) @ centered
        values, vectors = np.linalg.eigh(cov)
        axes[indices] = np.where((values[:, 1] > 2 * values[:, 0])[:, None], vectors[:, :, 1], 0)
    return axes


def frontage(roofs, gpkg, parcels):
    buildings = gp.read_file(gpkg, layer="roofs", fid_as_index=True)
    sidewalks = gp.read_file(gpkg, layer="sidewalks", where="CATEGORIET='Trottoir'")
    lots = gp.read_file(parcels, columns=[]).drop_duplicates("geometry")
    samples = [(int(fid), r) for fid, rows in roofs.items() for r in rows]
    xy = np.array([(r["x"], r["y"]) for _, r in samples])
    point, lot = lots.sindex.query(sh.points(xy), predicate="within")
    anchors = {}
    for i, j in zip(point, lot):
        fid, _ = samples[i]
        anchors.setdefault((fid, j), []).append(i)
    axes = street_axes(samples, xy)
    ids, lots_idx, a, b = clipped_edges(buildings, lots)
    distance = sidewalk_distance(a, b, sidewalks, buildings)
    # Retain a unique civic link when several overlapping parcels claim one edge.
    segments = {}
    for i in np.flatnonzero(np.isfinite(distance)):
        candidates = anchors.get((ids[i], lots_idx[i]), [])
        direction = (b[i] - a[i]) / np.linalg.norm(b[i] - a[i])
        candidates = [k for k in candidates if not axes[k].any() or abs(axes[k] @ direction) > 0.82]
        center = (a[i] + b[i]) / 2
        normal = np.array([-direction[1], direction[0]])
        candidates = [k for k in candidates if (xy[k] - center) @ normal < -0.05]
        if not candidates:
            continue
        k = min(candidates, key=lambda index: np.linalg.norm(xy[index] - center))
        _, row = samples[k]
        start = a[i].round(3).tolist()
        end = b[i].round(3).tolist()
        segments.setdefault((*start, *end), {})[k] = dict(
            **row, a=start, b=end, setback=round(float(distance[i]), 2)
        )
    result = {}
    for possible in segments.values():
        if len(possible) == 1:
            k, front = possible.popitem()
            result.setdefault(str(samples[k][0]), []).append(front)
    return result


def coverage(addresses, roofs, fronts, gpkg):
    areas = gp.read_file(gpkg, layer="roofs", fid_as_index=True).area
    units = [row for records in roofs.values() for row in records]
    served = {(r["address"], r["x"], r["y"]) for segments in fronts.values() for r in segments}
    missing = Counter(r["street"] for r in addresses if (r["address"], r["x"], r["y"]) not in served)
    return {
        "civic_points": len(addresses),
        "addressed_points": len(units),
        "assessment_matches": sum(r["matched"] for r in units),
        "year_known": sum(r["year"] is not None for r in units),
        "floors_known": sum(r["floors"] is not None for r in units),
        "dwelling_count_known": sum(r["units"] is not None for r in units),
        "total_roofs": len(areas),
        "addressed_roofs": len(roofs),
        "addressed_roof_area_fraction": round(
            float(areas.loc[list(map(int, roofs))].sum() / areas.sum()), 5
        ),
        "roofs_with_front": len(fronts),
        "segments": sum(map(len, fronts.values())),
        "points_with_front": len(served),
        "missing_front_by_street": dict(missing.most_common()),
    }


if __name__ == "__main__":
    source, parcels = sources(MAP, WORK)
    addresses = address_points(source, MAP)
    save(WORK / "addresses.json", addresses)
    roofs = roof_units(addresses, MAP, parcels)
    save(WORK / "roofs.json", roofs)
    fronts = frontage(roofs, MAP, parcels)
    save(WORK / "fronts.json", fronts)
    report = coverage(addresses, roofs, fronts, MAP)
    save(WORK / "coverage.json", report)
    print(json.dumps(report, ensure_ascii=False))
