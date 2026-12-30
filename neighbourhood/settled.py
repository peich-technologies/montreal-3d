"""Sees that trees and stations still stand well once the area is shared out and its stations are set.

    AREA=rosemont-1 python -m neighbourhood.settled

`clear_ways` settles the trees on the whole map, before the edges are drawn, and `bixi` picks its places before
the last lamps and signals are up.
Asking again changes nothing.
"""

import json
import math

import numpy as np
import shapely as sh
from shapely.ops import nearest_points

from neighbourhood import bixi
from neighbourhood.area import PUBLIC
from neighbourhood.clear_ways import FILES, TRUNK, Ways, clear_trees, outline, read, write


def trees_on_kerbs(trees, islands):
    """New places for trees that stand on the kerb of a paved island that has room for a pit. One with soil in it needs none."""
    shapes = [outline(rings) for rings in islands if len(rings) == 1]
    inner, whole = [shape.buffer(-TRUNK) for shape in shapes], sh.STRtree(shapes)
    moved = {}
    for i, t in enumerate(trees):
        p = sh.Point(t[:2])
        for k in whole.query(p, predicate="within"):
            if not inner[k].is_empty and inner[k].distance(p) > 0.1:
                moved[i] = nearest_points(inner[k], p)[0]
    return moved


def kerb_space(s, town, nearby):
    """Try the kerb first, then slide along the street without crossing traffic."""
    c, d = math.cos(s["heading"]), math.sin(s["heading"])
    # A flexible bollard has a 7 cm radius. Leave the dock 28 cm from
    # the kerb, allowing the back edge of its base to overhang slightly.
    back = bixi.FROM_KERB - 0.28
    candidate = s | dict(x=round(s["x"] - c * back, 2), z=round(s["z"] + d * back, 2))
    ground = bixi.footprint(candidate)
    if not (ground.dwithin(town.standing, 0.07) or ground.dwithin(nearby, 0.3)) and town.road.covers(ground.buffer(-0.1)):
        return candidate
    for offset in (sign * step / 2 for step in range(1, 61) for sign in (1, -1)):
        candidate = s | dict(x=round(s["x"] + d * offset, 2), z=round(s["z"] + c * offset, 2))
        ground = bixi.footprint(candidate)
        if ground.dwithin(town.standing, 0.3) or ground.dwithin(nearby, 0.3):
            continue
        if town.road.covers(ground):
            return candidate


def clear_stations(stations, town):
    """Keep each station clear of street furniture and other rows present in its season."""
    moved = 0
    for s in stations:
        if s["seen"]:
            continue
        nearby = sh.GeometryCollection([
            bixi.footprint(other) for other in stations
            if other is not s and math.hypot(other["x"] - s["x"], other["z"] - s["z"]) < 100
            and any(s.get(k) and other.get(k) for k in ("summer", "winter"))
        ])
        ground = bixi.footprint(s)
        if not (ground.intersects(town.standing) or ground.intersects(nearby)):
            continue
        c, d = math.cos(s["heading"]), math.sin(s["heading"])
        if s["raised"]:
            x, z, heading, panel, _ = town.off_the_road(np.array([s["x"], s["z"]]), np.array([c, -d]), np.array([d, c]) * s["panel"], s["docks"], occupied=nearby)
            if (round(x, 2), round(z, 2), round(heading, 3)) != (s["x"], s["z"], s["heading"]):
                s |= {"x": round(x, 2), "z": round(z, 2), "heading": round(heading, 3), "panel": panel}
                moved += 1
            continue
        if candidate := kerb_space(s, town, nearby):
            s.update(candidate)
            moved += 1
    return moved


def correct(district, life, forest):
    """Corrects the lists in place and says how many trees moved and how many went."""
    trees = district["trees"]
    ways = Ways(district, life)
    moved, out = clear_trees(trees, {}, ways)
    places = trees_on_kerbs(trees, life["islands"]) | {i: q for i, (_, q) in moved.items()}
    for i, q in places.items():
        trees[i][:2] = [round(q.x, 1), round(q.y, 1)]
    keep = [i for i in range(len(trees)) if i not in out]
    district["trees"], forest["records"] = [trees[i] for i in keep], [forest["records"][i] for i in keep]
    district["stats"]["trees"] = len(keep)
    return {"trees moved": len(places), "trees out": len(out)}


if __name__ == "__main__":
    data = {name: read(PUBLIC / FILES[name]) for name in ("district", "life", "forest")}
    before = {name: json.dumps(rows) for name, rows in data.items()}
    done = correct(**data)
    for name, rows in data.items():
        if json.dumps(rows) != before[name]:
            write(PUBLIC / FILES[name], rows)
    stations = json.loads(bixi.OUT.read_text())
    done["stations moved"] = clear_stations(stations, bixi.published())
    if done["stations moved"]:
        bixi.save(stations)
    print(", ".join(f"{many} {what}" for what, many in done.items() if many) or "all stands well")
