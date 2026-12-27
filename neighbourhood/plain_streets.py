"""Sidewalks, roadways and centre lines of the plain streets outside the zone built in detail.

    python -m neighbourhood.plain_streets <folder with roads.json>

They follow the same OpenStreetMap lines, at the same widths, as the painted ground beneath them.
Where the district has the city's own outlines of a street, those stay as they are.
"""

import gzip
import json
import sys
from pathlib import Path

import numpy as np
import shapely as sh

from neighbourhood import area, hands
from neighbourhood.zone import AROUND, DISTRICT, OUT as ZONE, city, polygon, raised, read

OUT = area.PUBLIC / "around/streets.bin"
# The rectangle of the district's own ground, and how far out someone can drive, from the middle.
INNER = (2048, 1792)
REACH = (2790, 2540)
WALK = 2.2
# A sidewalk narrower than this is not worth pouring.
LEAST = 0.7
# Roadways are cut into squares of this size, so that only those around the viewer are painted.
TILE = 256
RAISED = {"motorway", "motorway_link"}
SIDEWALKS = {
    "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
    "residential", "unclassified", "living_street",
}  # fmt: skip
MARKED = {"primary", "secondary", "tertiary"}
# A centre line stops so many metres before the kerb of a street that crosses.
STOP = 3


def parts(shape, kind="Polygon"):
    return [g for g in sh.get_parts(shape) if g.geom_type == kind and not g.is_empty]


def on_ground(tags):
    return tags.get("tunnel") not in ("yes", "building_passage") and tags.get("bridge") != "yes"


def streets(rows, width):
    """Tagged centre lines as (kind, two ways, line, metres from kerb to kerb)."""
    for tags, points in rows:
        kind = tags.get("highway")
        if (kind in SIDEWALKS or kind in RAISED) and on_ground(tags):
            yield kind, tags.get("oneway") not in ("yes", "-1"), sh.LineString(points), width(tags)


def paving(found, taken, area):
    """The sidewalks and roadways of these streets within `area`, clear of what is `taken`."""
    found = [s for s in found if s[2].intersects(area)]
    roads, walked = hands.together(sh.union_all, [
        [line.buffer(wide / 2, quad_segs=4) for _, _, line, wide in found],
        [line.buffer(wide / 2 + WALK, quad_segs=4) for kind, _, line, wide in found if kind in SIDEWALKS],
    ])  # fmt: skip
    # Corners of a block are round, as wheels turn there.
    roads = roads.buffer(3, quad_segs=3).buffer(-3, quad_segs=3)
    room = area.difference(taken)
    walks = walked.difference(roads).intersection(room)
    walks = walks.buffer(-LEAST / 2, join_style="mitre").buffer(LEAST / 2, join_style="mitre").simplify(0.2)
    return [w for w in parts(walks) if w.area > 4], roads.intersection(room).simplify(0.2)


def centre_lines(found, area):
    """Yellow lines along the middle of wide streets with traffic both ways, open at each crossing."""
    lines = []
    shapes = [line.buffer(wide / 2 + STOP, cap_style="flat") for _, _, line, wide in found]
    tree = sh.STRtree(shapes)
    ends = [{line.coords[0], line.coords[-1]} for _, _, line, _ in found]
    for i, (kind, both, line, _) in enumerate(found):
        if kind not in MARKED or not both or not line.intersects(area):
            continue
        way = heading(line)
        crossing = [
            shapes[j]
            for j in tree.query(line, predicate="intersects")
            # The next stretch of the same street does not cross it.
            if j != i and not (ends[i] & ends[j] and abs(way @ heading(found[j][2])) > 0.9)
        ]
        open_ = line.intersection(area).difference(sh.union_all(crossing)).simplify(0.1)
        lines += [g for g in parts(open_, "LineString") if g.length > 4]
    return lines


def heading(line):
    a, b = np.array(line.coords[0]), np.array(line.coords[-1])
    return (b - a) / max(np.linalg.norm(b - a), 1e-9)


def tiles(shape, size=TILE):
    x0, z0, x1, z1 = (int(np.floor(v / size)) for v in shape.bounds)
    squares = [sh.box(x * size, z * size, (x + 1) * size, (z + 1) * size) for x in range(x0, x1 + 1) for z in range(z0, z1 + 1)]
    return [p for g in sh.intersection(shape, squares) for p in parts(g) if p.area > 1]


def steps(points):
    """A line in decimetres: its first point, then the steps from each to the next."""
    at = np.round(np.asarray(points) * 10).astype(int)
    moves = np.diff(at, axis=0)
    return np.concatenate([at[:1], moves[np.abs(moves).sum(1) > 0]]).ravel().tolist()


def rings(shape):
    return [steps(r.coords[:-1]) for r in (shape.exterior, *shape.interiors)]


def wide(ring):
    """Whether a ring still has an inside on the decimetres of the file."""
    return sh.Polygon(np.round(np.asarray(ring.coords) * 10)).area > 0


def outlines(shapes):
    """The rings of every shape. What is thinner than the grid of the file would be a line there, and is left out."""
    return [rings(sh.Polygon(g.exterior, [r for r in g.interiors if wide(r)])) for g in shapes if wide(g.exterior)]


def rectangle(half):
    return sh.box(-half[0], -half[1], half[0], half[1])


def build(work):
    from neighbourhood.around import ways
    from neighbourhood.outskirts import width

    data, beyond = read(DISTRICT), read(AROUND)
    zone = sh.Polygon(json.loads(ZONE.read_text())["outline"])
    own, homes, decks = hands.together(sh.union_all, [
        [polygon(r) for kind in ("road", "junction", "walk") for r in data[kind]],
        [b.buffer(0.2) for b in (*city(beyond), *(polygon(b["rings"]) for b in data["buildings"]))],
        list(raised(beyond)),
    ])  # fmt: skip
    own = own.buffer(0.1)
    found = list(streets(ways(work / "roads.json", 1), width))
    area = rectangle(REACH).difference(zone)
    walks, roads = paving(found, sh.union_all([own, homes, decks]), area)
    lines = centre_lines(found, area.difference(own).difference(decks))
    return {
        "walks": outlines(walks),
        "roads": outlines(tiles(roads.intersection(rectangle(INNER)))),
        "lines": [steps(line.coords) for line in lines],
    }


if __name__ == "__main__":
    record = build(Path(sys.argv[1]))
    OUT.write_bytes(gzip.compress(json.dumps(record, separators=(",", ":")).encode(), 9, mtime=0))
    print({k: len(v) for k, v in record.items()}, OUT.stat().st_size, "bytes")
