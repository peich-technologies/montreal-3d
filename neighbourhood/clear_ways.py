"""Keep trees and street furniture off the asphalt, out of the buildings and on real islands.

    python -m neighbourhood.clear_ways FOLDER

Corrects the shipped files in place and is safe to run again: what stands well stays where it is.
Run it after any bake of the district, its street life or its signs. FOLDER keeps the city's
inventory of public trees, fetched once.

The coordinates of some trees fall on the roadway, while the same record says in words where the
tree stands: the side of the street and the metres to the asphalt. On 10,213 street trees that
distance agrees with the map to 25 cm at the median, so the words win where the point cannot be right.
"""

import csv
import gzip
import json
import sys
from pathlib import Path

import numpy as np
import shapely as sh
from rasterio.warp import transform
from shapely.ops import nearest_points

from neighbourhood import city
from neighbourhood.area import E, N, PUBLIC

# Montréal's north lies to the north-west, along the streets that climb from the river.
SIDES = {"N": (-0.85, -0.53), "S": (0.85, 0.53), "E": (0.53, -0.85), "O": (-0.53, 0.85)}
# Half of a car and the room it needs beside a trunk.
PASSING = 1.4
# How far something is moved at most before it is left out.
REACH = 12.0
# Without words that place it, a tree this far under a roof was felled for the building.
FELLED = 3.0
# A tree or a pole at the edge of a back lane leaves room to pass.
VERGE = 1.0
# From the middle of a trunk to the kerb of its island.
TRUNK = 0.45
# Pavement that is nowhere wider than this is the kerb of a verge or a ramp.
KERB = 0.9
# Metres across that ground between roadways has at its widest when a house stands on it. Platforms of bus stations have up to 7.5, blocks 23 and more.
HOUSED = 12.0


def outline(rings):
    return sh.Polygon(rings[0], rings[1:]).buffer(0)


def union(rows):
    return sh.union_all([outline(r) for r in rows if len(r[0]) > 2])


def whole(rows):
    """Islands up to their kerbs; the holes in their outlines are soil."""
    return union([r[:1] for r in rows])


def corners(ring):
    return [[round(float(x), 2), round(float(z), 2)] for x, z in list(ring.coords)[:-1]]


def middles(axis):
    """Middles of the traffic lanes, in metres to the right of the axis, as `axes.ts` lays them."""
    _, right, left, _, _, main, oneway, *known = axis
    if known and known[0]:
        return known[0]
    if oneway:
        if not main:
            return [0.0]
        a, b = max(-1.8, 3.3 - left), min(1.8, right - 3.3)
        return [a, b] if b - a > 2.8 else [(a + b) / 2]
    return [-5, -1.7, 1.7, 5] if main and right + left > 15 else [-1.75, 1.75]


def lane(axis, off):
    """The line of one traffic lane between the crossings of its block."""
    line = sh.LineString(axis[0])
    part = sh.ops.substring(line, max(0, axis[3] or 0), min(line.length, axis[4] or line.length))
    if part.geom_type != "LineString" or part.length < 0.5:
        part = line
    # Positive distances of shapely lie to the left with z pointing up, so to the right here.
    return part.parallel_offset(off, "left") if off else part


def single_lanes(axes, islands):
    """Takes away the inner lanes that run through a median or against the traffic beside it.

    Where two one-way streets share one width of asphalt, each was measured across both.
    """
    lines = [[lane(a, v) for v in middles(a)] for a in axes]
    tree = sh.STRtree([sh.LineString(a[0]) for a in axes])
    narrowed = 0
    for i, axis in enumerate(axes):
        rows = middles(axis)
        if not axis[6] or len(rows) < 2:
            continue
        own = sh.LineString(axis[0])
        way = np.subtract(axis[0][-1], axis[0][0]) * axis[6]
        against = [
            line
            for j in tree.query(own, predicate="dwithin", distance=14)
            if j != i and axes[j][6]
            and np.dot(way, np.subtract(axes[j][0][-1], axes[j][0][0]) * axes[j][6])
            < -0.9 * np.hypot(*way) * np.hypot(*np.subtract(axes[j][0][-1], axes[j][0][0]))
            for line in lines[j]
        ]
        oncoming = sh.union_all(against).buffer(2) if against else sh.Polygon()
        kept = [
            v for v, line in zip(rows, lines[i])
            if line.intersection(islands).length < 4 and line.intersection(oncoming).length < 0.3 * line.length
        ]
        if kept and len(kept) < len(rows):
            axis[7:8] = [kept]
            narrowed += 1
    return narrowed


def narrow(shape):
    """Whether pavement is nowhere wider than a kerb."""
    # Where something is left after more than half a kerb went off all around, no exact circle is needed to know.
    if not shape.buffer(-KERB / 2 - 0.1).is_empty:
        return False
    return 2 * sh.maximum_inscribed_circle(shape, tolerance=0.02).length < KERB


def unwalked(district, life):
    """Numbers of the sidewalk outlines along which nobody walks: on islands, and mere kerbs.

    The city draws the pavement of a median or a traffic island like that of a block. The roadway
    closes around both, but only a block has a house or a park. A roof on a strip too narrow for a
    house is the shelter of a bus station in the middle of a boulevard.
    """
    road = union(district["road"] + district["junction"] + life["gaps"]).buffer(0.05).buffer(-0.05)
    walks = [outline(r) for r in district["walk"]]
    frame = sh.box(*sh.union_all([road, *walks]).bounds).buffer(50)
    homes = sh.STRtree([outline(b["rings"]).representative_point() for b in district["buildings"]])
    parks = sh.STRtree([sh.Point(p[1:3]) for p in district.get("parks", [])])
    block = lambda g: len(parks.query(g, predicate="contains")) or not g.buffer(-HOUSED / 2).is_empty and len(homes.query(g, predicate="contains"))
    islands = [
        g for g in sh.get_parts(frame.difference(road))
        if not g.intersects(frame.exterior) and not block(g)
    ]
    tree = sh.STRtree(islands)
    return [
        i for i, w in enumerate(walks)
        if w.area and narrow(w) or sum(w.intersection(islands[j]).area for j in tree.query(w, predicate="intersects")) > max(w.area, 0.01) / 2
    ]


def painted_crosswalks(life, signs):
    """The middle lines of the painted crosswalks, from the first stripe to the last."""
    middle = lambda r: ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)
    lines, seen = [], []
    for c in signs["crossings"]:
        seen += [middle(r) for r in c["lines"]]
        if c["kind"] == "parallel":
            (a, b), (p, q) = (np.array(r[:4]).reshape(2, 2) for r in c["lines"])
            if np.dot(b - a, q - p) < 0:
                p, q = q, p
            lines.append(((a + p) / 2, (b + q) / 2))
        else:
            rows = np.array([middle(r) for r in c["lines"]])
            far = np.abs((rows[:, None] - rows[None])).sum(-1)
            i, j = np.unravel_index(far.argmax(), far.shape)
            lines.append((rows[i], rows[j]))
    # Stripes 1.2 m apart that lie the same way, in one straight row, belong to one crosswalk.
    stripes = [r for r in life["paint"] if r[4] == 0.6 and 2.6 < np.hypot(r[2] - r[0], r[3] - r[1]) < 3.2]
    ways = [np.subtract(r[2:4], r[:2]) / np.hypot(r[2] - r[0], r[3] - r[1]) for r in stripes]
    spots = [sh.Point(middle(r)) for r in stripes]
    tree = sh.STRtree(spots)
    free = set(range(len(spots)))
    while free:
        row, queue, along = [], [min(free)], None
        free.remove(queue[0])
        while queue:
            i = queue.pop()
            row.append(i)
            for j in tree.query(spots[i], predicate="dwithin", distance=1.3):
                gap = spots[i].distance(spots[j])
                if j not in free or gap < 1.1 or abs(ways[i] @ ways[j]) < 0.95:
                    continue
                link = np.subtract(spots[j].coords[0], spots[i].coords[0]) / gap
                if along is None or abs(link @ along) > 0.95:
                    along = link
                    free.remove(j)
                    queue.append(int(j))
        if len(row) > 2:
            rows = np.array([spots[i].coords[0] for i in row])
            far = np.hypot(*(rows[:, None] - rows[None]).T)
            i, j = np.unravel_index(far.argmax(), far.shape)
            lines.append((rows[i], rows[j]))
    # Two thin lines side by side.
    thin = [np.array(r[:4]).reshape(2, 2) for r in life["paint"] if r[4] == 0.2 and np.hypot(r[2] - r[0], r[3] - r[1]) > 3]
    for (a, b), (p, q) in zip(thin, thin[1:]):
        if 2.5 < np.hypot(*(p - a)) < 2.9 and 2.5 < np.hypot(*(q - b)) < 2.9:
            lines.append(((a + p) / 2, (b + q) / 2))
    return lines


def crosswalks(district, life, signs, out=None):
    """Where people cross at a painted crosswalk: from pavement to pavement, with halts on islands.

    `out` are the numbers of the `unwalked` sidewalks, where they are known already."""
    out = set(unwalked(district, life) if out is None else out)
    islands = whole(life["islands"])
    asphalt = union(district["road"] + district["junction"] + life["gaps"]).buffer(0.05).buffer(-0.05).difference(islands)
    pavement = union([r for i, r in enumerate(district["walk"]) if i not in out]).difference(islands)
    sh.prepare(asphalt), sh.prepare(pavement)

    def reach(a, b, most):
        """The first place on the pavement beyond the end of a line, or nothing."""
        way = (b - a) / np.hypot(*(b - a))
        for t in np.arange(-1.5, most, 0.1):
            if pavement.contains(sh.Point(b + way * t)):
                return b + way * (t + 0.3)
        return None

    def halts(a, b):
        """The middles of the islands between two places on the pavement."""
        n = max(1, int(np.hypot(*(b - a)) / 0.1))
        spots = a + (b - a) * np.linspace(0, 1, n + 1)[:, None]
        rows = sh.points(spots)
        raised = np.flatnonzero(~(sh.contains(asphalt, rows) | sh.contains(pavement, rows)))
        groups = np.split(raised, np.flatnonzero(np.diff(raised) > 1) + 1)
        return [spots[g].mean(0) for g in groups if len(g) > 6]

    whole_ones, halves = [], []
    for a, b in painted_crosswalks(life, signs):
        if np.hypot(*(b - a)) < 2:
            continue
        near = [reach(b, a, 5), reach(a, b, 5)]
        if near[0] is not None and near[1] is not None:
            whole_ones.append([near[0], *halts(*near), near[1]])
        elif near[0] is not None:
            halves.append((near[0], a, b))
        elif near[1] is not None:
            halves.append((near[1], b, a))
    joined = set()
    for i, (start, _, end) in enumerate(halves):
        for j, (last, _, other) in enumerate(halves[:i]):
            if np.hypot(*(end - other)) < 9 and np.hypot(*(start - last)) > 8:
                joined |= {i, j}
                whole_ones.append([start, (end + other) / 2, last])
    # Painted on one carriageway only, it goes straight on over the other.
    for i, (start, a, end) in enumerate(halves):
        if i in joined or asphalt.contains(sh.Point(end + (end - a) / np.hypot(*(end - a)) * 1.5)):
            continue
        last = reach(a, end, 22)
        if last is not None:
            whole_ones.append([start, *halts(start, last), last])
    return [[[round(float(v), 2) for v in p] for p in line] for line in whole_ones]


class Ways:
    """What is asphalt, what is built and where cars drive."""

    def __init__(self, district, life):
        self.islands = whole(life["islands"])
        self.road = union(district["road"] + district["junction"] + life["gaps"])
        self.asphalt = self.road.buffer(0.03).buffer(-0.03).difference(self.islands)
        self.walk = union(district["walk"]).difference(self.asphalt)
        self.houses = sh.union_all([outline(b["rings"]) for b in district["buildings"]])
        self.axes = [sh.LineString(a[0]) for a in life["axes"]]
        self.axis_tree = sh.STRtree(self.axes)
        self.width = [max(a[1] or 0, a[2] or 0) for a in life["axes"]]
        self.lanes = sh.union_all([lane(a, v) for a in life["axes"] for v in middles(a)])
        for shape in (self.asphalt, self.houses, self.islands, self.walk, self.lanes):
            sh.prepare(shape)
        self.kerb = self.asphalt.boundary
        sh.prepare(self.kerb)

    def on_street(self, p):
        """Whether a place belongs to a street with traffic and not to a back lane."""
        near = self.axis_tree.query(p, predicate="dwithin", distance=16)
        return any(self.axes[i].distance(p) < self.width[i] + 1.5 for i in near)

    def bad(self, p):
        """Why nothing can stand at a place, or nothing when it can."""
        if self.houses.contains(p):
            return "building"
        if self.lanes.distance(p) < PASSING and not self.walk.contains(p):
            return "lane"
        if self.asphalt.contains(p):
            if self.on_street(p):
                return "roadway"
            if self.kerb.distance(p) > VERGE:
                return "back lane"
        return None

    def free(self, p, off, house=0.3):
        """Ground around a place that is `off` metres clear of the asphalt."""
        box = p.buffer(REACH)
        return (
            box.difference(self.asphalt.intersection(p.buffer(REACH + 6)).buffer(off))
            .difference(self.houses.intersection(p.buffer(REACH + 2)).buffer(house))
            .difference(self.lanes.intersection(p.buffer(REACH + 3)).buffer(PASSING + 0.05))
        )

    def beside(self, p, side):
        """The half of the ground that lies on one side of the street next to a place."""
        near = self.axis_tree.query(p, predicate="dwithin", distance=16)
        if side not in SIDES or not len(near):
            return None
        line = self.axes[min(near, key=lambda i: self.axes[i].distance(p))]
        at = line.project(p)
        a, b = (np.array(line.interpolate(v).coords[0]) for v in (max(0, at - 1), min(line.length, at + 1)))
        along = (b - a) / np.hypot(*(b - a))
        out = np.array([-along[1], along[0]])
        if abs(out @ SIDES[side]) < 0.5:
            return None
        out = out * np.sign(out @ SIDES[side])
        c, far = np.array(line.interpolate(at).coords[0]), 40
        return sh.Polygon([c - along * far, c + along * far, c + along * far + out * far, c - along * far + out * far])


def settle(p, ground):
    """The nearest place on a piece of ground, or nothing when it is too far."""
    if ground.is_empty:
        return None
    q = nearest_points(ground, p)[0]
    return q if q.distance(p) <= REACH - 0.01 else None


def place_tree(p, record, ways):
    """Where a tree stands whose point cannot be right: as its record says, else nearby."""
    island = ways.islands.intersection(p.buffer(2.5)).buffer(-0.45)
    if ways.asphalt.contains(p) and not island.is_empty:
        found = settle(p, island.difference(ways.lanes.buffer(PASSING)))
        if found:
            return found
    # The words give a distance to the asphalt. Beyond the kerb zone they no longer place a trunk.
    written = float(record["Distance_pave"] or 0) if record else 0
    if not written and ways.houses.contains(p) and ways.houses.boundary.distance(p) > FELLED:
        return None
    off = min(max(written, 0.6), 4)
    side = ways.beside(p, record["Rue_cote"]) if record else None
    street = ways.on_street(p)
    for ground in (
        ways.free(p, off).intersection(side) if side is not None else sh.Polygon(),
        ways.free(p, off if street else 0.4),
        ways.free(p, 0.5),
    ):
        found = settle(p, ground)
        if found:
            return found
    return None


def key(x, z):
    return round(x * 10), round(z * 10)


def inventory(folder):
    """Records of the city by the place that their longitude and latitude give.

    The columns Coord_X and Coord_Y lie a metre to the north of that, off the city's own base map.
    """
    file = folder / "arbres-publics.csv"
    if not file.exists():
        file = city.fetch("arbres", "arbres-publics.csv")
    with open(file, encoding="utf-8-sig") as lines:
        rows = [
            r for r in csv.DictReader(lines)
            if r["Coord_X"] and abs(float(r["Coord_X"]) - E) < 2100 and abs(float(r["Coord_Y"]) - N) < 1900
        ]
    east, north = transform(
        "EPSG:4326", "EPSG:2950", [float(r["Longitude"]) for r in rows], [float(r["Latitude"]) for r in rows]
    )
    return {key(round(e - E, 1), round(N - n, 1)): r for e, n, r in zip(east, north, rows)}


def raise_islands(life, trees, records, ways_lanes):
    """Holes in the roadway where the city planted trees are islands with a kerb.

    The photograph that tells islands from bare asphalt is older than the trees on them.
    """
    holes = [outline(g) for g in life["gaps"]]
    tree = sh.STRtree(holes)
    known = whole(life["islands"])
    planted = {}
    for i, t in enumerate(trees):
        record = records.get(key(*t[:2]))
        if not record or not record["Emplacement"].lower().startswith("terre-plein"):
            continue
        p = sh.Point(t[:2])
        if known.contains(p):
            continue
        near = [k for k in tree.query(p, predicate="dwithin", distance=4) if holes[k].area >= 5]
        if not near:
            continue
        k = int(min(near, key=lambda k: holes[k].distance(p)))
        # An island that is drawn apart from the hole and stands nearer is where it belongs.
        if known.is_empty or known.distance(p) > holes[k].distance(p) or known.intersection(holes[k]).area > 0.3:
            planted.setdefault(k, []).append(i)
    added = []
    merged = set()
    drawn = [outline(r[:1]) for r in life["islands"]]
    drawn_tree = sh.STRtree(drawn)
    blue = [sh.LineString([r[:2], r[2:4]]).buffer(r[4] / 2 + 0.08) for r in life["paint"] if r[5] == 3]
    blue_tree = sh.STRtree(blue)
    for k, those in planted.items():
        keep_out = [blue[j] for j in blue_tree.query(holes[k], predicate="intersects")]
        # A platform or a nose that reaches into the hole is part of the same island.
        joined = [
            int(j) for j in drawn_tree.query(holes[k], predicate="intersects")
            if j not in merged and drawn[j].intersection(holes[k]).area > 0.3
        ]
        shape = sh.union_all([holes[k], *(drawn[j] for j in joined)]).difference(sh.union_all([*keep_out, ways_lanes.buffer(1.25)]))
        shape = max(sh.get_parts(shape.buffer(-0.2).buffer(0.2)), key=lambda g: g.area, default=sh.Polygon())
        # Nor is a strip that the lanes leave an island when no trunk has room on it. Its trees go where others go.
        if shape.area < 3 or shape.buffer(-TRUNK).is_empty:
            continue
        shape = shape.simplify(0.05)
        merged.update(joined)
        # Solid: the viewer opens a pit around each tree. The ground picture under it shows asphalt.
        life["islands"].append([corners(shape.exterior)])
        added.append((k, shape, those))
    if not added:
        return []
    gone = {k for k, *_ in added}
    life["islands"] = [r for j, r in enumerate(life["islands"]) if j not in merged]
    life["gaps"] = [g for k, g in enumerate(life["gaps"]) if k not in gone]
    raised = sh.union_all([s for _, s, _ in added])
    # The strip of a hole that the island leaves is asphalt.
    for k, shape, _ in added:
        rest = holes[k].difference(shape.buffer(0.01))
        life["gaps"] += [[corners(g.exterior)] for g in sh.get_parts(rest) if g.area > 0.02]
    sh.prepare(raised)
    # What the island covers is no longer painted, posted or parked on.
    paint = []
    for r in life["paint"]:
        symbol = r[5] in (2, 6, 7, 8, 9)
        line = sh.Point(r[:2]) if symbol else sh.LineString([r[:2], r[2:4]])
        if not raised.intersects(line):
            paint.append(r)
        elif not symbol:
            for part in sh.get_parts(line.difference(raised)):
                if part.length > 0.3:
                    (a, b), (c, e) = part.coords[0], part.coords[-1]
                    paint.append([*(round(v, 2) for v in (a, b, c, e)), *r[4:]])
    life["paint"] = paint
    for name in ("bollards", "drains", "holes"):
        life[name] = [r for r in life[name] if not raised.contains(sh.Point(r[:2]))]
    life["cars"] = [r for r in life["cars"] if not raised.intersects(footprint(r))]
    return [(shape, those) for _, shape, those in added]


def footprint(car, long=4.5, wide=1.8):
    x, z, heading = car[:3]
    c, s = np.cos(heading), -np.sin(heading)
    u, v = np.array([c, s]) * long / 2, np.array([-s, c]) * wide / 2
    p = np.array([x, z])
    return sh.Polygon([p + u + v, p + u - v, p - u - v, p - u + v])


def clear_cars(life):
    """Leaves out the cars that would stand on an island, and says how many."""
    islands = whole(life["islands"])
    kept = [r for r in life["cars"] if footprint(r).intersection(islands).area <= 1]
    out, life["cars"] = len(life["cars"]) - len(kept), kept
    return out


def clear_trees(trees, records, ways, raised=()):
    """New places, and the numbers of the trees that have none."""
    beds = {i: shape for shape, those in raised for i in those}
    moved, out = {}, {}
    for i, t in enumerate(trees):
        p = sh.Point(t[:2])
        why = ways.bad(p)
        if i in beds:
            inner = beds[i].buffer(-TRUNK)
            if not inner.is_empty and not inner.contains(p):
                q = nearest_points(inner, p)[0]
                moved[i] = (why or "beside its island", q)
            continue
        if not why:
            continue
        q = place_tree(p, records.get(key(*t[:2])), ways)
        if q is None:
            out[i] = why
        else:
            moved[i] = (why, q)
    return moved, out


# How something that stands on the sidewalk is kept clear of the asphalt, in metres.
FURNITURE = {
    "lamps": 0.5, "stops": 0.45, "signals": 0.45, "plates": 0.45, "hydrants": 0.5, "buses": 0.5,
    "post": 0.5, "bikeSigns": 0.45,
}


def clear_furniture(rows, off, ways, place=lambda r: r[:2]):
    kept, moved, out = [], [], []
    for i, r in enumerate(rows):
        p = sh.Point(place(r))
        why = ways.bad(p)
        q = why and settle(p, ways.free(p, off, 0.15))
        if why and q is None:
            out.append((i, why))
            continue
        if why:
            moved.append((i, why, p.distance(q)))
            x, z = round(q.x, 2), round(q.y, 2)
            r = {**r, "x": x, "z": z} if isinstance(r, dict) else [x, z, *r[2:]]
        kept.append(r)
    return kept, moved, out


def clear_poles(poles, ways):
    """Poles of a back lane stand at its edge. Their wires find them by number, so none is left out."""
    edge = ways.kerb.difference(ways.houses.buffer(0.35))
    moved = []
    for i, r in enumerate(poles):
        p = sh.Point(r[:2])
        why = ways.bad(p)
        if not why:
            continue
        q = None
        if why == "back lane":
            q = nearest_points(edge, p)[0]
            # A hand inside the edge, clear of the fences.
            back = 1 - 0.2 / max(q.distance(p), 0.2)
            q = sh.Point(p.x + (q.x - p.x) * back, p.y + (q.y - p.y) * back)
        if q is None or ways.bad(q):
            q = settle(p, ways.free(p, 0.1, 0.15))
        if q is not None:
            r[:2] = [round(q.x, 2), round(q.y, 2)]
            moved.append((i, why, p.distance(q)))
    return moved


def read(file):
    with gzip.open(file) as f:
        return json.load(f)


def write(file, data, ascii_=False):
    raw = json.dumps(data, separators=(",", ":"), ensure_ascii=ascii_).encode()
    file.write_bytes(gzip.compress(raw, 9, mtime=0))


def tally(rows):
    found = {}
    for why in rows:
        found[why] = found.get(why, 0) + 1
    return found


def correct(district, life, signs, forest, yard, records):
    """Corrects all five files' contents in place and returns what was done."""
    report = {}
    report["one lane"] = single_lanes(life["axes"], whole(life["islands"]))
    lanes = sh.union_all([lane(a, v) for a in life["axes"] for v in middles(a)])
    raised = raise_islands(life, district["trees"], records, lanes)
    report["islands"] = len(raised)
    report["cars"] = clear_cars(life)
    ways = Ways(district, life)
    moved, out = clear_trees(district["trees"], records, ways, raised)
    for i, (_, q) in moved.items():
        district["trees"][i][:2] = [round(q.x, 1), round(q.y, 1)]
    keep = [i for i in range(len(district["trees"])) if i not in out]
    district["trees"] = [district["trees"][i] for i in keep]
    forest["records"] = [forest["records"][i] for i in keep]
    district["stats"]["trees"] = len(keep)
    report["trees"] = dict(moved=tally(w for w, _ in moved.values()), out=tally(out.values()))
    report["tree list"] = dict(
        moved=[(i, w, round(q.x, 1), round(q.y, 1)) for i, (w, q) in moved.items()], out=list(out.items())
    )
    metres = lambda r: (r[0] / 10, r[1] / 10)
    kept, shifted, dropped = [], [], []
    for i, r in enumerate(yard):
        p = sh.Point(metres(r))
        why = ways.bad(p)
        q = why and place_tree(p, None, ways)
        if why and q is None:
            dropped.append(why)
            continue
        if why:
            shifted.append(why)
            r = [round(q.x * 10), round(q.y * 10), *r[2:]]
        kept.append(r)
    yard[:] = kept
    report["yard trees"] = dict(moved=tally(shifted), out=tally(dropped))
    for name, off in FURNITURE.items():
        life[name], shifted, dropped = clear_furniture(life[name], off, ways)
        report[name] = dict(moved=tally(w for _, w, _ in shifted), out=tally(w for _, w in dropped))
    # Racks stand on the street too in summer, though never where anyone rides or drives.
    tracks = track_ground(life["axes"]).difference(ways.islands)
    free = [r for r in life["racks"] if not in_way(r, ways, tracks)]
    held, shifted, dropped = clear_furniture([r for r in life["racks"] if in_way(r, ways, tracks)], 0.5, ways)
    life["racks"] = free + held
    report["racks"] = dict(moved=tally(w for _, w, _ in shifted), out=tally(w for _, w in dropped))
    district["benches"], shifted, dropped = clear_furniture(district["benches"], 0.5, ways)
    report["benches"] = dict(moved=tally(w for _, w, _ in shifted), out=tally(w for _, w in dropped))
    signs["poles"], shifted, dropped = clear_furniture(signs["poles"], 0.4, ways, lambda r: (r["x"], r["z"]))
    report["signs"] = dict(moved=tally(w for _, w, _ in shifted), out=tally(w for _, w in dropped))
    # Posts between a cycle lane and the traffic stay, except where a car would drive over them.
    posts = [r for r in life["bollards"] if ways.lanes.distance(sh.Point(r[:2])) >= 1.05]
    report["bollards"] = dict(out=len(life["bollards"]) - len(posts))
    life["bollards"] = posts
    report["poles"] = dict(moved=tally(w for _, w, _ in clear_poles(life["poles"], ways)))
    life["unwalked"] = unwalked(district, life)
    report["unwalked"] = len(life["unwalked"])
    life["crosswalks"] = crosswalks(district, life, signs, life["unwalked"])
    report["crosswalks"] = len(life["crosswalks"])
    return report


def track_ground(axes):
    """The strips beside the kerbs that belong to bicycles."""
    strips = []
    for a in axes:
        for side, kerb, far in zip((1, -1), a[1:3], a[8] if len(a) > 8 else (0, 0)):
            if far > 0.8:
                strips.append(lane(a, side * (kerb - far / 2)).buffer(far / 2, cap_style="flat"))
    return sh.union_all(strips)


def in_way(row, ways, tracks):
    p = sh.Point(row[:2])
    return ways.houses.contains(p) or ways.asphalt.contains(p) and (
        ways.lanes.distance(p) < PASSING or tracks.contains(p)
    )


FILES = {
    "district": "district/district.bin", "life": "district/streetlife.bin", "signs": "district/streets.bin",
    "forest": "greenery/forest.bin", "yard": "greenery/yard-trees.bin",
}


def main(records):
    data = {name: read(PUBLIC / path) for name, path in FILES.items()}
    if len(data["forest"]["records"]) != len(data["district"]["trees"]):
        raise ValueError("The forest and the district come from different bakes")
    report = correct(**data, records=records)
    for name, path in FILES.items():
        write(PUBLIC / path, data[name])
    for name, done in report.items():
        print(name, done)


if __name__ == "__main__":
    main(inventory(Path(sys.argv[1])))
