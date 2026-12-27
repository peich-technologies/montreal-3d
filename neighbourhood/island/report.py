"""What the light layer has and what it lacks, for every borough and municipality.

    python -m neighbourhood.island.report            a table, and `work/report.json`

The city's own counts are the lots that its roll says carry a building, the roofs of its map of 2016
and its street segments. A lot counts as drawn when the middle of a building stands on it.
"""

import json

import numpy as np
import shapely as sh

from neighbourhood.island import buildings, land
from neighbourhood.island.frame import DRAFT, WORK


def inside(tree, shape):
    return tree.query(shape, predicate="contains")


def build():
    bodies, shapes = buildings.load()
    base = (bodies["of"] < 0).to_numpy()
    shapes, bodies = shapes[base], bodies[base].reset_index(drop=True)
    area = sh.area(shapes)
    middles = sh.centroid(shapes)
    table, lots = buildings.lots()
    built = lots[(table["year"] > 0).to_numpy() & (table["use"] < 9000).to_numpy()]
    drawn = np.zeros(len(built), bool)
    drawn[sh.STRtree(built).query(sh.point_on_surface(shapes), predicate="within")[1]] = True
    # A house that sticks out over its lot, or lies on it as part of a larger one.
    left = np.flatnonzero(~drawn)
    a, b = sh.STRtree(shapes).query(built[left], predicate="intersects")
    share = np.bincount(a, sh.area(sh.intersection(built[left][a], shapes[b])), len(left))
    drawn[left[share > 15]] = True
    grounds, axes = land.kept("streets")
    lines = sh.from_wkb(axes["shape"])
    walks = sh.from_wkb(grounds["walk"])
    trees = land.kept("trees")
    points = sh.points(trees["at"])
    trees_ = {k: sh.STRtree(v) for k, v in {"body": middles, "lot": sh.point_on_surface(built), "axis": sh.line_interpolate_point(lines, 0.5, normalized=True), "walk": sh.centroid(walks), "tree": points}.items()}
    rows = []
    limits = buildings.limits()
    for name, shape in [*sorted(zip(limits["NOM"], limits.geometry)), ("The whole island", sh.union_all(limits.geometry.values))]:
        found = {k: inside(t, shape) for k, t in trees_.items()}
        own, there, line = found["body"], found["lot"], found["axis"]
        seen = bodies["measured"].to_numpy()[own]
        rows.append({
            "name": name, "km2": round(shape.area / 1e6, 1), "buildings": len(own), "from OpenStreetMap": round(float((bodies["source"].to_numpy()[own] == 1).mean()), 3),
            "measured": round(float(seen.mean()), 3), "measured roof area": round(float(area[own][seen].sum() / area[own].sum()), 3),
            "no year": round(float((bodies["year"].to_numpy()[own] == 0).mean()), 3), "pitched": round(float((bodies["rise"].to_numpy()[own] > 0).mean()), 3),
            "built lots on the roll": len(there), "of these drawn": round(float(drawn[there].mean()), 3),
            "street km": round(float(sh.length(lines[line]).sum() / 1000), 1), "streets": len(line), "width mapped": round(float((axes["width"][line] > 0).mean()), 3),
            "sidewalk ha": round(float(sh.area(walks[found["walk"]]).sum() / 1e4), 1), "trees listed": int(trees["listed"][found["tree"]].sum()), "other crowns": int((~trees["listed"][found["tree"]]).sum()),
        })  # fmt: skip
    return rows


def show(rows):
    columns = ["name", "km2", "buildings", "from OpenStreetMap", "measured", "measured roof area", "built lots on the roll", "of these drawn", "street km", "width mapped", "sidewalk ha", "trees listed", "other crowns"]
    print(" | ".join(columns))
    for row in rows:
        print(" | ".join(f"{row[c]:.1%}" if isinstance(row[c], float) and c not in ("km2", "street km", "sidewalk ha") else str(row[c]) for c in columns))


if __name__ == "__main__":
    rows = build()
    found = {"places": rows}
    index = DRAFT / "index.json"
    if index.exists():
        tiles = json.loads(index.read_text())
        for kind in ("near", "middle"):
            sizes = np.array([t[2] for t in tiles[kind]["tiles"]]) / 1000
            found[kind] = {"tiles": len(sizes), "MB": round(float(sizes.sum() / 1000), 1), "median KB": round(float(np.median(sizes)), 1), "over 60 KB": int((sizes > 60).sum()), "largest KB": round(float(sizes.max()), 1)}
        found["far KB"] = (DRAFT / "far.bin").stat().st_size // 1000
    (WORK / "report.json").write_text(json.dumps(found, indent=1, ensure_ascii=False))
    show(rows)
    print({k: v for k, v in found.items() if k != "places"})
