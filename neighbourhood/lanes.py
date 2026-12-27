"""What lines the back lanes: a fence for every lot, its gates, and what people leave behind it.

Lot lines come from the assessment roll, lane surfaces and parked cars from the street survey and
buildings from the district. The city records no fences, so their kind is drawn from the lot itself:
the same lot always has the same one.
"""

import argparse
import gzip
import json
import math
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely as sh
from shapely.affinity import affine_transform

from neighbourhood import area
from neighbourhood.area import E, N, WORK
from neighbourhood.district import in_view
from neighbourhood.elevation import layer as records
from neighbourhood.street_life import noise
from neighbourhood.widen import GROUND

PUBLIC = area.PUBLIC / "district"
OUT = PUBLIC / "lanes.bin"

KINDS = ["boards", "mesh", "planks", "lattice", "blocks", "hedge", "vine", "iron"]
SHARES = {"boards": 0.27, "mesh": 0.25, "planks": 0.17, "lattice": 0.07, "blocks": 0.05, "hedge": 0.07, "vine": 0.09, "iron": 0.03}
HEIGHTS = {"boards": (1.5, 1.95), "mesh": (1.2, 1.8), "planks": (1.5, 1.9), "lattice": (1.7, 2.0), "blocks": (1.2, 1.9), "hedge": (1.4, 2.2), "vine": (1.5, 1.9), "iron": (1.1, 1.5)}
THINGS = {"chair": 0.23, "bicycle": 0.2, "planter": 0.23, "barbecue": 0.12, "table": 0.11, "timber": 0.06, "tyres": 0.03, "hoop": 0.02}
# Metres from a lot line to the lane it belongs to.
REACH = 1.7
# The roll and the survey of the streets draw the same rim up to this many metres apart.
SLACK = 0.3
# A yard needs this much depth for a gallery, its stairs and a fence behind them.
DEPTH = 2.6
# Metres from a lane to the last wall that counts as behind the houses.
BEHIND = 15
# Service wires: the longest one, how many a pole carries, and metres between two on the same house.
SPAN, CARRIED, SPACED = 26, 9, 4.5


def drawn(shares, value):
    for kind, share in shares.items():
        value -= share
        if value < 0:
            return kind
    return next(iter(shares))


def cut(length, holes, least=0.5):
    """What remains of a line between its holes."""
    rest, at = [], 0.0
    for a, b in sorted((max(0, a), min(length, b)) for a, b in holes if b > 0 and a < length):
        if a - at > least:
            rest.append((at, a))
        at = max(at, b)
    if length - at > least:
        rest.append((at, length))
    return rest


def along(line, shapes, gap):
    """The stretches of a segment closer than `gap` to any of the shapes."""
    found = []
    for g in shapes:
        part = line.intersection(g.buffer(gap))
        for piece in sh.get_parts(part):
            if piece.geom_type == "LineString" and piece.length > 0.05:
                s = [line.project(sh.Point(c)) for c in piece.coords]
                found.append((min(s), max(s)))
    return found


def pavement(lot, ground, tree):
    """The roadways and sidewalks around a lot, without their rim. Some lots reach over a street."""
    around = sh.box(*lot.bounds).buffer(20)
    whole = sh.union_all([ground[i].intersection(around) for i in tree.query(around)])
    # The survey leaves cracks of a few centimetres between two roadways.
    return whole.buffer(0.1).buffer(-0.1 - SLACK)


def onto(line, street):
    """The stretches of a segment that cross a roadway or a sidewalk, from rim to rim."""
    return [(a - SLACK, b + SLACK) for a, b in along(line, [street], 0)]


def beside_lane(line, crossed, near):
    """What a street leaves of a lot line, where it still runs along a lane."""
    return [(s, t) for s, t in cut(line.length, crossed) if not crossed or near.contains(line.interpolate((s + t) / 2))]


def backs(buildings, houses, tree, lanes):
    """The walls that meet the ground behind the houses, with the way each one faces and its height."""
    found = []
    lane = sh.STRtree(lanes)
    for i in np.unique(tree.query(lanes, predicate="dwithin", distance=BEHIND)[1]):
        for ring in (houses[i].exterior,) if houses[i].geom_type == "Polygon" else ():
            p = sh.get_coordinates(sh.orient_polygons(sh.Polygon(ring)).exterior)
            for a, b in zip(p, p[1:]):
                l = float(np.hypot(*(b - a)))
                if l < 1:
                    continue
                n = np.array([b[1] - a[1], a[0] - b[0]]) / l
                out = sh.Point((a + b) / 2 + n * 0.5)
                if not len(lane.query(out, predicate="dwithin", distance=BEHIND)) or len(tree.query(out, predicate="intersects")):
                    continue
                found.append((a, b, n, buildings[i]["h"]))
    return found


class Spots:
    """Places, and whether one of them is nearer than `reach` to another place."""

    def __init__(self, reach, places=()):
        self.reach, self.squares = reach, defaultdict(list)
        for p in places:
            self.add(p)

    def square(self, p):
        return math.floor(p[0] / self.reach), math.floor(p[1] / self.reach)

    def add(self, p):
        self.squares[self.square(p)].append(p)

    def __contains__(self, p):
        i, j = self.square(p)
        close = (q for u in (-1, 0, 1) for v in (-1, 0, 1) for q in self.squares.get((i + u, j + v), ()))
        return any(np.hypot(*(q - p)) < self.reach for q in close)


def service(poles, wires, walls):
    """More wires from the poles to the backs of the houses, where the street survey left a house without."""
    held = Counter(w[0] for w in wires if len(w) == 4)
    ends = Spots(SPACED, [np.array(w[1:3]) for w in wires if len(w) == 4])
    spots = np.array([p[:2] for p in poles])
    added = []
    for a, b, n, h in walls:
        if h < 4.3 or np.hypot(*(b - a)) < 2.5:
            continue
        end = a + (b - a) * (0.25 + 0.5 * noise(a[0], a[1], "wire"))
        if end in ends:
            continue
        away = np.hypot(*(spots - end).T)
        for k in np.argsort(away)[:3]:
            # A wire comes in from before the wall, never through the house.
            if away[k] < SPAN and held[k] < CARRIED and (spots[k] - end) @ n > 0.35 * away[k]:
                held[k] += 1
                ends.add(end)
                added.append([int(k), *(round(float(v), 2) for v in end + n * 0.05), round(min(7.2, h - 0.5), 1)])
                break
    return added


def edges(lot):
    for polygon in sh.get_parts(lot):
        ring = sh.get_coordinates(sh.orient_polygons(polygon.simplify(0.12)).exterior)
        yield from zip(ring, ring[1:])


def build(out):
    read = lambda name: json.loads(gzip.decompress((PUBLIC / f"{name}.bin").read_bytes()))
    data, life = read("district"), read("streetlife")
    lanes = [sh.Polygon(a[3]).buffer(0) for a in life["alleys"]]
    lane = sh.union_all(lanes)
    near_lane = lane.buffer(REACH)
    sh.prepare(near_lane)
    houses = [sh.Polygon(b["rings"][0]).buffer(0) for b in data["buildings"]]
    house_tree = sh.STRtree(houses)
    flip = [1, 0, 0, -1, -E, N]
    # Also the streets of the neighbours: a lot along the edge may reach over them.
    ground = [affine_transform(g, flip).buffer(0) for table in GROUND.values() for g, _ in in_view(table)]
    ground_tree = sh.STRtree(ground)
    cars = np.array([c[:2] for c in life["cars"]])
    car_tree = sh.STRtree(sh.points(cars))
    poles = sh.STRtree(sh.points(np.array([p[:2] for p in life["poles"]])))
    with sqlite3.connect(f"file:{WORK}/lots/assessments.gpkg?mode=ro", uri=True) as db:
        lots = {}
        for g, _ in records(db, "assessments", "fid"):
            g = affine_transform(g, flip)
            if near_lane.intersects(g):
                c = g.centroid
                lots.setdefault((round(c.x, 1), round(c.y, 1), round(g.area)), g)
    fences, things, lines, tally = [], [], [], Counter()
    done = set()
    r2 = lambda *v: [round(float(x), 2) for x in v]
    for key, lot in lots.items():
        if lot.area < 40:
            continue
        kind = drawn(SHARES, noise(key, "kind"))
        low, high = HEIGHTS[kind]
        tall = low + (high - low) * noise(key, "tall")
        tone = noise(key, "tone")
        behind = []
        for a, b in edges(lot):
            l = float(np.hypot(*(b - a)))
            if l < 2.4:
                continue
            d = (b - a) / l
            n = np.array([d[1], -d[0]])
            mid = sh.Point((a + b) / 2)
            # Outlines run so that one side always faces out; the lane must lie there.
            if lot.contains(sh.Point((a + b) / 2 + n * 0.3)):
                n = -n
            if near_lane.contains(mid) and lane.distance(sh.Point((a + b) / 2 + n)) <= lane.distance(mid) + 0.05 and lane.distance(sh.Point((a + b) / 2 + n * 1.9)) < 0.05:
                behind.append((a, b, d, n, l))
        street = pavement(lot, ground, ground_tree) if behind else None
        for a, b, d, n, l in behind:
            lot_line = sh.LineString([a, b])
            # On the lot line, but never on the surface of the lane itself.
            shift = 0.0
            while shift < 1 and lane.distance(sh.Point((a + b) / 2 - n * shift)) < 0.12:
                shift += 0.1
            a, b = a - n * shift, b - n * shift
            line = sh.LineString([a, b])
            close = [houses[i] for i in house_tree.query(line, predicate="dwithin", distance=14)]
            # Sheds stand among the fences; only homes have galleries that need room.
            homes = [houses[i] for i in house_tree.query(line, predicate="dwithin", distance=14) if data["buildings"][i]["h"] >= 4.3]
            walls = along(line, close, 0.35)
            depth = []
            for t in (0.15, 0.4, 0.6, 0.85):
                p = a + (b - a) * t
                ray = sh.LineString([p, p - n * 14])
                hits = [ray.intersection(g) for g in homes]
                depth.append(min([sh.Point(p).distance(h) for h in hits if not h.is_empty], default=14.0))
            open_ground = sorted(depth)[1]
            crossed = onto(line, street)
            runs = beside_lane(lot_line, crossed, near_lane)
            # Whether the lane still runs along the line this far on.
            lined = lambda u: not crossed or near_lane.intersects(lot_line.interpolate(u))
            holes = walls + cut(l, runs, 0)
            for i in car_tree.query(line, predicate="dwithin", distance=6):
                p = cars[i]
                back = (p - a) @ -n
                if -0.6 < back < 6 and -1 < (p - a) @ d < l + 1:
                    s = (p - a) @ d
                    holes.append((s - 1.5, s + 1.5))
            fenced = open_ground >= DEPTH
            gate = None
            if fenced and l > 4.5:
                if noise(key, "pad") < 0.2 and not any(b1 - a1 > 2 for a1, b1 in holes):
                    s = 1.6 + (l - 3.2) * noise(key, "where")
                    holes.append((s - 1.45, s + 1.45))
                    tally["pad"] += 1
                s = 0.8 + (l - 1.6) * round(noise(key, "gate"))
                if all(s + 0.5 < u or s - 0.5 > v for u, v in holes):
                    gate = s
                    holes.append((s - 0.5, s + 0.5))
            if fenced:
                for s, t in cut(l, holes):
                    fences.append([*r2(*(a + d * s), *(a + d * t)), KINDS.index(kind), round(tall, 2), round(tone, 2), 0])
                    tally[kind] += 1
                if gate is not None:
                    fences.append([*r2(*(a + d * (gate - 0.47)), *(a + d * (gate + 0.47))), KINDS.index(kind), round(tall - 0.12, 2), round(tone, 2), 1])
                    tally["gate"] += 1
            # Weeds follow every edge, whether a fence or a wall stands there.
            for s, t in runs:
                lines.append([*r2(*(a + d * s), *(a + d * t), *n), int(fenced)])
            if fenced and open_ground > 4.2:
                # The fences between neighbours run from the lane towards the house.
                for corner in [c for c, u in ((a, 0), (b, l)) if lined(u)]:
                    spot = tuple(np.rint(corner / 0.8).astype(int))
                    if any((spot[0] + i, spot[1] + j) in done for i in (-1, 0, 1) for j in (-1, 0, 1)):
                        continue
                    inner = lot.boundary.intersection(sh.Point(corner).buffer(15))
                    best = None
                    for piece in sh.get_parts(sh.line_merge(inner) if inner.geom_type == "MultiLineString" else inner):
                        c = sh.get_coordinates(piece.simplify(0.15))
                        for p, q in zip(c, c[1:]):
                            for p, q in ((p, q), (q, p)):
                                v = q - p
                                m = np.hypot(*v)
                                if np.hypot(*(p - corner)) < 1.6 and m > 3 and (v / m) @ -n > 0.8:
                                    best = (p, q, m)
                    if best is None:
                        continue
                    done.add(spot)
                    p, q, m = best
                    side = sh.LineString([p, q])
                    for s, t in cut(m, along(side, close, 0.5) + onto(side, street), 1.0)[:1]:
                        if s > 1:
                            continue
                        u = (q - p) / m
                        while s < 2 and lane.distance(sh.Point(p + u * s)) < 0.15:
                            s += 0.1
                        fences.append([*r2(*(p + u * s), *(p + u * min(t, 14))), KINDS.index(kind), round(max(1.1, tall - 0.2), 2), round(tone, 2), 0])
                        tally["between"] += 1
            free = lambda p, room: lot.contains(p) and not len(house_tree.query(p, predicate="dwithin", distance=room)) and not len(car_tree.query(p, predicate="dwithin", distance=2.4)) and not sh.dwithin(p, street, SLACK)
            for k in range(1 + int(l > 7)):
                if noise(key, "any", k) > 0.42 or open_ground < 2:
                    continue
                name = drawn(THINGS, noise(key, "thing", k))
                u = 0.8 + (l - 1.6) * noise(key, "u", k)
                p = a + d * u - n * (0.8 + min(3, open_ground - 1.6) * noise(key, "v", k))
                if lined(u) and free(sh.Point(p), 0.7):
                    things.append([*r2(*p), round(math.atan2(-n[1], n[0]), 2), list(THINGS).index(name), round(noise(key, "look", k), 2)])
                    tally[name] += 1
            if open_ground > 5 and noise(key, "line") < 0.22:
                # A clothesline runs on pulleys from the upper gallery to a mast by the lane.
                u = l * (0.25 + 0.5 * noise(key, "mast"))
                mast = a + d * u - n * 0.5
                ray = sh.LineString([mast, mast - n * 16])
                hits = [(sh.Point(mast).distance(ray.intersection(houses[i])), i) for i in house_tree.query(ray, predicate="intersects")]
                hits = [h for h in hits if data["buildings"][h[1]]["h"] > 5.5]
                if hits:
                    away, i = min(hits)
                    if 5 < away < 15 and lined(u) and free(sh.Point(mast), 0.6) and not len(poles.query(sh.Point(mast), predicate="dwithin", distance=1.2)):
                        things.append([*r2(*mast), round(math.atan2(n[1], -n[0]), 2), len(THINGS), round(away - 0.9, 1)])
                        tally["clothesline"] += 1
    # Homes in a row are cut at their lot lines, so that every one gets its own wire.
    faces = backs(data["buildings"], houses, house_tree, lanes)
    walls = [[*(round(float(v), 1) for v in (*a, *b)), *r2(*n), round(h, 1)] for a, b, n, h in faces]
    bays = []
    for a, b, n, h in faces:
        parts = max(1, round(float(np.hypot(*(b - a))) / 7.5))
        for k in range(parts):
            bays.append((a + (b - a) * k / parts, a + (b - a) * (k + 1) / parts, n, h))
    drops = service(life["poles"], life["wires"], bays)
    drops = [[*life["poles"][k][:3], x, z, y] for k, x, z, y in drops]
    print(len(walls), "walls", len(drops), "wires")
    text = json.dumps({"fences": fences, "edges": lines, "things": things, "walls": walls, "drops": drops}, separators=(",", ":"))
    out.write_bytes(gzip.compress(text.encode(), 9, mtime=0))
    print(dict(tally), len(lots), "lots", len(fences), len(lines), len(things), out.stat().st_size, "bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=OUT)
    build(parser.parse_args().out)
