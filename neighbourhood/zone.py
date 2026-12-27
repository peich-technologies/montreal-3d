"""The outline of the zone that is built in detail, as the glowing wall around it follows it.

    python -m neighbourhood.zone Villeray

It starts from the boundary the map was cut out with, which runs along the middle of the streets
at its edge. Those streets are drawn over their full width, so the outline moves out to their far
kerb. A raised motorway along the edge stays whole, as a wall lengthwise through its deck would
look broken. A larger map gives a larger outline without any other change.
"""

import gzip
import json
import sys

import numpy as np
import shapely as sh

from neighbourhood import area, seam
from neighbourhood.district import in_view

DISTRICT = area.PUBLIC / "district/district.bin"
AROUND = area.PUBLIC / "around/around.bin"
OUT = area.PLACE / "zone.json"

# Metres from the boundary within which paving belongs to the street along it.
STREET = 34
# The widest strip between two carriageways of one street.
MEDIAN = 18
# Metres between two places where the width of the street is measured.
STEP = 4
# The usual width over so many metres either way counts, so that no side street shows.
CALM = 48
# Metres between the far kerb and the outline.
KERB = 0.8
# Metres that the outline keeps from a building.
ROOM = 1.2


def half_width(paving, start, out):
    """How far the street reaches from its middle, over its medians but no further."""
    ray = sh.LineString([start, start + out * STREET])
    parts = [g for g in sh.get_parts(paving.intersection(ray)) if g.length]
    spans = sorted((min(d), max(d)) for d in (sh.line_locate_point(ray, sh.points(g.coords)) for g in parts))
    reach = 0.0
    for near, far in spans:
        if near - reach > MEDIAN:
            break
        reach = max(reach, far)
    return reach


def around(values, count, how):
    """`how` of the values up to `count` places away, on a ring."""
    return how(np.stack([np.roll(values, k) for k in range(-count, count + 1)]), axis=0)


def outline(boundary, paving, inside, beyond, decks=()):
    """One closed ring around the zone, clear of the buildings on both sides of it.

    `boundary` is what the map was cut out with, `paving` what it draws of streets, `inside` its
    buildings, `beyond` those of the city around it and `decks` its raised roads.
    """
    boundary = sh.orient_polygons(boundary)
    ring = boundary.exterior
    ground = sh.union_all(sh.intersection([*paving, *decks], ring.buffer(STREET)))
    at = np.arange(0, ring.length, STEP)
    spots = sh.get_coordinates(sh.line_interpolate_point(ring, at))
    way = sh.get_coordinates(sh.line_interpolate_point(ring, (at + 1) % ring.length))
    way = (way - spots) / np.linalg.norm(way - spots, axis=1, keepdims=True)
    out = np.stack([way[:, 1], -way[:, 0]], 1)
    wide = np.array([half_width(ground, p, v) for p, v in zip(spots, out)])
    wide = around(wide, CALM // STEP, np.median) + KERB
    others = sh.STRtree([b for b in beyond if b.distance(ring) < STREET + ROOM])
    if len(others.geometries):
        points = sh.points(spots)
        near = others.query_nearest(points, all_matches=False)[1]
        free = sh.distance(points, others.geometries[near]) - ROOM
        # It draws in well before a building that stands close.
        wide = np.minimum(wide, around(free, CALM // STEP // 3, np.min))
    wide = np.maximum(around(wide, CALM // STEP // 3, np.mean), 0.1)
    # The street is as wide as a row of discs along its middle.
    steps = zip(spots, np.roll(spots, -1, 0), wide, np.roll(wide, -1))
    street = [sh.union_all([sh.Point(a).buffer(p), sh.Point(b).buffer(q)]).convex_hull for a, b, p, q in steps]
    own = [b.buffer(ROOM) for b in inside if b.distance(ring) < STREET]
    zone = sh.union_all([boundary, *street, *own]).simplify(0.5)
    return sh.orient_polygons(sh.Polygon(zone.exterior))


def city(record):
    """The buildings around the map, whose corners are steps in decimetres."""
    for _, _, *steps in record["buildings"]:
        x = z = 0
        ring = []
        for dx, dz in zip(steps[::2], steps[1::2]):
            x, z = x + dx, z + dz
            ring.append((x / 10, z / 10))
        if len(ring) > 2:
            yield sh.make_valid(sh.Polygon(ring))


def raised(record):
    """The decks of the raised roads, as wide as they are drawn."""
    for _, wide, *points in record["roads"]:
        line = [(x / 10, z / 10) for x, z in zip(points[::4], points[2::4])]
        yield sh.LineString(line).buffer(wide / 20)


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def polygon(rings):
    return sh.make_valid(sh.Polygon(rings[0], rings[1:]))


def quarter(rings):
    """The quarter that the map was cut out with. Its simplified ring may cross itself where it is very narrow."""
    parts = sh.get_parts(sh.union_all([sh.make_valid(sh.Polygon(p)) for p in rings]))
    return max(parts, key=lambda g: g.area)


def build(name, district=DISTRICT, around=AROUND):
    data = read(district)
    boundary = quarter(data["boundary"])
    paving = [polygon(r) for kind in ("road", "junction", "walk") for r in data[kind]]
    # The far half of a street that two areas share is in the files of the other one.
    paving += [sh.make_valid(seam.local(g)) for table in ("roads", "intersections", "sidewalks") for g, _ in in_view(table)]
    beyond = read(around)
    shape = outline(
        boundary,
        paving,
        [polygon(b["rings"]) for b in data["buildings"]],
        list(city(beyond)),
        list(raised(beyond)),
    )
    return {"name": name, "outline": [[round(x, 1), round(z, 1)] for x, z in shape.exterior.coords[:-1]]}


if __name__ == "__main__":
    zone = build(sys.argv[1])
    OUT.write_text(json.dumps(zone, separators=(",", ":")) + "\n")
    print(zone["name"], len(zone["outline"]), "corners")
