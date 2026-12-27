"""Compile a neighbourhood in local metres with north along negative Z."""

import gzip
import json
import math
import sqlite3
from collections import Counter
from functools import lru_cache

import numpy as np
import rasterio
import shapely as sh
from scipy.ndimage import distance_transform_edt
from shapely.affinity import affine_transform

from neighbourhood import spans
from neighbourhood.area import BESIDE, DATA, E, H, MAP, N, ROOT, W, WORK, local
from neighbourhood.newer import storeys

OUT = WORK / "public"


def pixel(x, z):
    return x + W // 2, z + H // 2


def layer(name, *columns):
    """The outlines of the area with their numbers and `columns`."""
    return rows(MAP, name, *columns)


def beside(name, *columns):
    """The same of the neighbours within sight, for those that do not touch the area."""
    path = BESIDE / "map.gpkg"
    return rows(path, name, *columns) if path.exists() else []


def in_view(name, *columns):
    return [*layer(name, *columns), *beside(name, *columns)]


@lru_cache(None)
def rows(path, name, *columns):
    with sqlite3.connect(f"file:{path}?mode=ro", uri=True) as db:

        def unpack(blob):
            offset = 8 + [0, 32, 48, 48, 64][(blob[3] >> 1) & 7]
            return sh.from_wkb(blob[offset:])

        return [
            (unpack(b), *values)
            for b, *values in db.execute(
                "select geom,fid"
                + "".join("," + col for col in columns)
                + " from "
                + name
            )
        ]


def loops(g):
    g = sh.orient_polygons(affine_transform(g.simplify(0.14), [1, 0, 0, -1, -E, N]))
    return [
        [[round(a, 2), round(b, 2)] for a, b in ring.coords[:-1]]
        for ring in [g.exterior, *g.interiors]
    ]


def setback(a, b, sidewalks):
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    if length < 2.25:
        return -1
    x, z = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    ray = sh.LineString([(x, z), (x + dz / length * 14, z - dx / length * 14)])
    hits = sidewalks.query(ray, predicate="intersects")
    if len(hits) == 0:
        return -1
    point = sh.Point(x, z)
    return round(
        min(point.distance(sidewalks.geometries[j].intersection(ray)) for j in hits), 1
    )


def torn_down(roof, streets):
    """Whether a street runs through a roof: the city laid it after the outline was drawn.

    Roofs that merely hang over the edge of a street never cover a strip of it four metres wide.
    """
    return any(
        not roof.intersection(streets.geometries[i]).buffer(-2).is_empty
        for i in streets.query(roof, predicate="intersects")
    )


def cells(path, step):
    """The value of a grid at every node of the map, and where it has none."""
    with rasterio.open(path) as f:
        a = f.read(1)
        px = np.clip(
            (
                (np.arange(-W // 2, W // 2 + 1, step) + E - f.bounds.left) / f.res[0]
            ).astype(int),
            0,
            f.width - 1,
        )
        pz = np.clip(
            (
                (np.arange(-H // 2, H // 2 + 1, step) + f.bounds.top - N) / f.res[1]
            ).astype(int),
            0,
            f.height - 1,
        )
        block = a[np.ix_(pz, px)].astype("f")
        bad = (block == f.nodata) | ~np.isfinite(block)
        if path.parent == BESIDE:
            # A cut of a neighbour's grid says nothing about what lies past its rim.
            x, z = np.arange(-W // 2, W // 2 + 1, step) + E, N - np.arange(-H // 2, H // 2 + 1, step)
            bad |= (x < f.bounds.left) | (x > f.bounds.right)
            bad |= ((z < f.bounds.bottom) | (z > f.bounds.top))[:, None]
        return block, bad


def ground_at_nodes(step):
    """The ground at every node: that of the area whose quarter holds the node, else the nearest known.

    Every area has a grid of its own, whose cells lie elsewhere within a metre. A node takes its height
    from the same grid in every area that shows it, so that two of them meet without a step.
    """
    from neighbourhood import seam

    x, z = np.meshgrid(np.arange(-W // 2, W // 2 + 1, step), np.arange(-H // 2, H // 2 + 1, step))
    block, bad = cells(DATA / "ground.tif", step)
    others = {p.stem.removeprefix("ground-"): cells(p, step) for p in sorted(BESIDE.glob("ground-*.tif"))}
    if others:
        holder = seam.nearest(sh.points(E + x, N - z))
        # The grid of the quarter that holds a node comes first, then the others in the order of the list.
        turns = [(slug, holder == i) for i, slug in enumerate(seam.SLUGS)] + [(slug, True) for slug in seam.SLUGS]
        out, left = np.zeros(x.shape, "f"), np.ones(x.shape, bool)
        for slug, where in turns:
            for values, none in ([(block, bad)] if slug == seam.SLUG else []) + ([others[slug]] if slug in others else []):
                use = left & ~none & where
                out[use], left[use] = values[use], False
        block, bad = out, left
    if bad.any():
        nearest = distance_transform_edt(bad, return_distances=False, return_indices=True)
        block[bad] = block[tuple(nearest[:, bad])]
    # The survey shows the ground without bridges, and without the openings below them.
    streets = WORK / "street/osm.json"
    return spans.level(streets, block, bad, E - W // 2, N + H // 2, step) if streets.exists() else block


def as_heights(ground):
    """Whole centimetres above 50 m, row by row, as the viewer reads them."""
    return np.round((ground.ravel() - 50) * 100).astype(int).tolist()


def canopy_at(coords):
    from rasterio.warp import transform

    with rasterio.open(DATA / "canopy.tif") as f:
        east, north = transform("EPSG:2950", f.crs, *zip(*coords))
        rows, cols = rasterio.transform.rowcol(f.transform, east, north)
        inside = (rows >= 0) & (cols >= 0) & (rows < f.height) & (cols < f.width)
        values = np.full(len(coords), f.nodata, dtype="f")
        values[inside] = f.read(1)[rows[inside], cols[inside]]
        return values


def build():
    OUT.mkdir(exist_ok=True, parents=True)
    boundary = layer("boundary")[0][0]
    ground = ground_at_nodes(8)
    tree_data = layer("trees", "DHP", "Essence_fr")
    canopy = canopy_at([(p.x, p.y) for p, *_ in tree_data])

    def y(x, z):
        a, b = pixel(x, z)
        return float(ground[round(b / 8), round(a / 8)])

    sidewalks = sh.STRtree(
        [
            affine_transform(g, [1, 0, 0, -1, -E, N])
            for g, _, kind in layer("sidewalks", "CATEGORIET")
            if kind == "Trottoir"
        ]
    )
    elevation = WORK / "elevation/roofs.json"
    lots = WORK / "lots/roofs.json"
    heights = json.loads(elevation.read_text()) if elevation.exists() else {}
    units = json.loads(lots.read_text()) if lots.exists() else {}
    fronts = json.loads((WORK / "lots/fronts.json").read_text())
    for fid, proposals in json.loads(
        (WORK / "strip/district.json").read_text()
    ).items():
        fronts.setdefault(fid, []).extend(dict(f, projected=True) for f in proposals)
    pitches = json.loads((WORK / "elevation/pitched.json").read_text())
    streets = sh.STRtree(
        [g for name in ("roads", "intersections") for g, _ in layer(name)]
    )
    buildings = []
    for g, i, estimate, samples in layer("roofs", "height_m", "samples"):
        if torn_down(g, streets):
            continue
        shape = loops(g)
        sides = shape[0]
        x, z = local(g.centroid.x, g.centroid.y)
        front = [setback(a, b, sidewalks) for a, b in zip(sides, sides[1:] + sides[:1])]
        props = heights.get(str(i), {})
        addresses = units.get(str(i), [])
        kind = Counter(r["use"] for r in addresses).most_common(1)
        year = [r["year"] for r in addresses if r.get("year")]
        floors = [r["floors"] for r in addresses if r.get("floors")]
        # The survey did not see a house that only the map has, and may have seen what stood there before.
        seen = estimate if estimate and not samples else props.get("height") or estimate
        usual = 3.1 if g.area < 45 else 6.8
        h = storeys(seen or usual, max(year, default=0), int(np.median(floors)) if floors else 0)
        stories = int(np.median(floors)) if floors else 0
        if not 0 < stories < 30 or not 2 < h / stories < 5.4:
            stories = max(1, round(h / 3.3))
        buildings.append(
            {
                "id": i,
                "center": [round(x, 1), round(z, 1)],
                "rings": shape,
                "front": front,
                "h": round(float(h), 2),
                "stories": stories,
                "color": props.get("color", "#a49a85"),
                "year": int(np.median(year)) if year else 0,
                "use": kind[0][0] if kind else "other",
                "confidence": props.get("confidence", "medium" if estimate else "low"),
                "addresses": list(
                    dict.fromkeys(r["address"] for r in addresses if r.get("address"))
                ),
            }
        )
        entry = buildings[-1]
        entry["source"] = props.get("source", "estimate")
        entry["reason"] = props.get("reason", "")
        sites = {
            r["address"]: [round(k, 2) for k in local(r["x"], r["y"])]
            for r in addresses
        }
        entry["sites"] = [sites[key] for key in entry["addresses"]]
        entry["faces"] = [
            {
                "a": [round(k, 3) for k in local(*r["a"])],
                "b": [round(k, 3) for k in local(*r["b"])],
                "address": r["address"],
                "use": r["use"],
                "year": r["year"] or 0,
                "floors": r["floors"] or 0,
                "setback": r["setback"],
                "projected": r.get("projected", False),
            }
            for r in fronts.get(str(i), [])
        ]
        if str(i) in pitches:
            entry["pitch"] = pitches[str(i)]
    trees = []
    for top, (point, i, diam, species) in zip(canopy, tree_data):
        x, z = local(point.x, point.y)
        _a, _b = pixel(x, z)
        sample = float(top) - y(x, z)
        dur = 2.8 + min((diam or 14) * 0.26, 14)
        height = dur if sample < 2 or sample > 24 else 0.62 * sample + 0.38 * dur
        trees.append(
            [
                round(x, 1),
                round(z, 1),
                round(height, 1),
                int(
                    any(
                        q in (species or "").lower()
                        for q in ["pin ", "sapin", "épinette", "thuya"]
                    )
                ),
            ]
        )
    benches = [
        [round(x, 1) for x in local(p.x, p.y)]
        for p, i, k, active in layer("park_furniture", "Element", "Actif")
        if k == "BNC" and active == "O"
    ]
    parks = [
        [name, *[round(v, 1) for v in local(g.centroid.x, g.centroid.y)], round(g.area)]
        for g, i, name in layer("parks", "Nom")
        if name
    ]
    stats = {
        "roofs": len(buildings),
        "trees": len(trees),
        "area": round(boundary.area / 1e6, 3),
        "heights": len(heights),
        "lots": len(units),
        "fronts": sum(any(a >= 0 for a in r["front"]) for r in buildings),
        "benches": len(benches),
        "parks": len(layer("parks")),
        "roads": len(layer("roads")),
        "sidewalks": len(layer("sidewalks")),
        "crossings": len(layer("intersections")),
    }
    record = {
        "buildings": buildings,
        "heights": as_heights(ground),
        "trees": trees,
        "benches": benches,
        "parks": parks,
        "stats": stats,
        "boundary": [loops(g)[0] for g in boundary.geoms],
    }
    for key, table in [
        ("road", "roads"),
        ("walk", "sidewalks"),
        ("junction", "intersections"),
    ]:
        record[key] = [
            loops(g)
            for feature, _ in layer(table)
            for g in sh.get_parts(feature)
            if g.area > 0.3
        ]
    raw = json.dumps(
        record, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode()
    (OUT / "district.json").write_bytes(raw)
    (OUT / "district.bin").write_bytes(gzip.compress(raw, 6, mtime=0))
    print(stats)


if __name__ == "__main__":
    build()
