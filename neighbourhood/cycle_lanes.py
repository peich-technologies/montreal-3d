"""Draw the cycle routes of the city on the street: lines, symbols, posts and medians.

`cycling_seen.json` holds the cross-sections that dated photographs show, and
which one each route of the municipal network has. A route that no photograph
shows looks as it does further along its street, or as its kind usually does. All distances across the
street are metres from the kerb, all distances along it metres from the start
of the block.
"""

import json
import math

import numpy as np
import shapely as sh

from neighbourhood.area import AREAS, E, N, ROOT, WORK, hand

# Kinds of paint, as the viewer numbers them.
KINDS = {
    "white": 0, "yellow": 1, "sharrow": 2, "blue": 3, "green": 4, "surface": 5,
    "bicycle": 6, "diamond": 7, "arrow": 8, "turn": 9, "path": 10, "ground": 11,
}
# Length and width of each symbol.
SYMBOLS = {
    "sharrow": (2.7, 1.1), "bicycle": (1.9, 1.05), "diamond": (1.35, 0.6),
    "arrow": (1.5, 0.5), "turn": (2.2, 1.2),
}
POSTS = {"blue": 0, "green": 1, "black": 2}
SIGNS = {"lane": 0, "route": 1}
COMPASS = {"north": (0, -1), "south": (0, 1), "east": (1, 0), "west": (-1, 0)}
# Room that parked cars take, and what stays free beside a bare kerb.
BAY, EDGE = 2.2, 0.3
# The narrowest road that is left to traffic.
ONE_LANE, TWO_LANES = 2.7, 5.4


def noted(kind):
    """What photographs showed in any area. The numbers of the routes are those of the whole city."""
    found = []
    for slug, there in AREAS.items():
        for note in hand("cycling_seen.json", {}, slug).get(kind, []):
            if "at" in note:
                x, z = note["at"]
                note = note | {"at": [x + there["origin"][0] - E, z + N - there["origin"][1]]}
            found.append(note)
    return found


def evidence():
    """The cross-sections, and for each route of this area the entry that tells which it has."""
    measured = json.loads((ROOT / "neighbourhood/cycling_seen.json").read_text())
    forms = measured["forms"]
    seen = noted("seen")
    known = {i for g in seen for i in g["ids"]}
    return forms, seen + [supposed(r, measured["seen"], forms) for r in routes() if r["id"] not in known]


def both_ways(route):
    return route["subtype"] == "Piste bidirectionnelle"


def fits(entry, route, forms):
    """Whether an entry about a street describes a route of this kind."""
    sides = [forms[entry[w]] for w in ("right", "left", "both", *COMPASS) if w in entry]
    if route["kind"] in ("shared", "velorue"):
        return not sides and entry.get("street") == route["kind"]
    guarded = any(k in f for f in sides for k in ("posts", "kerb", "ends"))
    return (
        bool(sides)
        and guarded == (route["kind"] == "protected")
        and any(f.get("both", False) for f in sides) == both_ways(route)
    )


def supposed(route, seen, forms):
    """The entry of a route without a photograph."""
    entry = {"name": route["name"], "ids": [route["id"]], "seen": "none"}
    if route["kind"] == "offroad":
        return entry | {"path": True}
    alike = [g for g in seen if g["name"] == route["name"] and "plaza" not in g and fits(g, route, forms)]
    if alike:
        known = {**max(alike, key=lambda g: len(g["ids"])), **entry}
        placed = [w for w in COMPASS if w in known]
        if len(placed) != 1 or both_ways(route):
            return known
        # Seen on one of two carriageways: this route has the same form, on the side of its own riders.
        form = known.pop(placed[0])
        return known | sides_of(route, form)
    if route["kind"] in ("shared", "velorue"):
        against = {"left": "contraflow-kerb"} if "contresens" in route["subtype"] else {}
        return entry | {"street": route["kind"]} | against
    if both_ways(route):
        side = route["side"] if route["side"] in ("left", "right") else "right"
        return entry | {side: "two-way-posts" if route["kind"] == "protected" else "two-way"}
    form = "posts" if route["kind"] == "protected" else "beside-parking"
    if "contresens" in route["subtype"]:
        if "désignée" in route["subtype"]:
            return entry | {"left": form, "street": "shared"}
        return entry | {"right": form, "left": form}
    return entry | sides_of(route, form)


def sides_of(route, form):
    """Where the lanes of a route lie by its direction."""
    if route["direction"] in ("forward", "reverse"):
        # One line for each direction: its lane lies on the right of who rides along it.
        (x, z), (u, v) = route["points"][0], route["points"][-1]
        way = 1 if route["direction"] == "forward" else -1
        beside = right_of(np.array([u - x, v - z]) * way)
        return {max(COMPASS, key=lambda w: np.dot(COMPASS[w], beside)): form}
    return {"both" if route["direction"] == "both" else "right": form}


def routes():
    return json.loads((WORK / "cycling/routes.json").read_text())


def right_of(d):
    return np.array([-d[1], d[0]])


def side_of(street, word):
    """1 for the right of the axis, -1 for its left. Right and left are those of the traffic."""
    if word in COMPASS:
        s = street.line.length / 2
        return 1 if np.dot(right_of(street.line.heading(s)), COMPASS[word]) > 0 else -1
    return (1 if word == "right" else -1) * (street.oneway or 1)


def layouts(streets):
    """The form on each side of each block that a route runs along, and the entry it comes from."""
    forms, seen = evidence()
    of = {i: g for g in seen for i in g["ids"]}
    lines = [sh.LineString(s.line.points) for s in streets]
    tree = sh.STRtree(lines)
    season = {r["id"]: r["season"] for r in routes()}
    covered = {}
    for route in routes():
        if route["id"] not in of or route["kind"] == "offroad":
            continue
        path = sh.LineString(route["points"])
        for t in np.arange(2, path.length, 4):
            p, q = path.interpolate(t), path.interpolate(t + 1)
            d = np.array([q.x - p.x, q.y - p.y])
            near = []
            for i in tree.query(p, predicate="dwithin", distance=14):
                at = streets[i].line.station((p.x, p.y))[0]
                if abs(np.dot(streets[i].line.heading(at), d)) > 0.9 * np.linalg.norm(d):
                    near.append((lines[i].distance(p), i))
            if near:
                key = (min(near)[1], route["id"])
                covered[key] = covered.get(key, 0) + 4
    best = {}
    for (i, route), length in covered.items():
        if length > 0.25 * lines[i].length and length > best.get(i, (0,))[0]:
            best[i] = (length, of[route], season[route])
    found = {}
    for i, (_, entry, open_) in best.items():
        s = streets[i]
        sides = {}
        for word in ("right", "left", *COMPASS):
            if word in entry:
                sides[side_of(s, word)] = forms[entry[word]]
        if "both" in entry:
            sides = {1: forms[entry["both"]], -1: forms[entry["both"]]}
        # The lane at the kerb of the other carriageway is laid with that one.
        sides = {side: form for side, form in sides.items() if not s.shares(side)}
        found[id(s)] = dict(sides=sides, entry=entry, cleared=open_ == "year-round")
    return found


def standing(street, sides, edges=None):
    """Where cars may stand beside the lanes: distance from the kerb for each side.

    `edges` holds the sides where the roadway ends at the middle of a boulevard.
    """
    edges = edges or {}
    cars = {side: (sides.get(side) or {}).get("parking", 0.0) for side in (1, -1) if side not in edges}
    cars = {side: float(v) for side, v in cars.items() if v is not None}
    need = ONE_LANE if street.oneway else TWO_LANES
    # Cars give way first on the side where the kerb is nearest to the traffic lanes.
    given = [side for side in cars if reach(sides.get(side), True) > reach(sides.get(side), False)]
    for side in sorted(given, key=lambda side: (street.usual[side] - reach(sides.get(side), False), side)):
        r = room(street, sides, set(cars), edges)
        if r["hi"] - r["lo"] >= need:
            break
        del cars[side]
    return cars


def reach(form, parked):
    """How far from the kerb the traffic lanes begin."""
    far = EDGE
    if form:
        far = max([far, *(l[0] + 0.1 for l in form.get("lines", [])), *form.get("kerb", [])])
    if parked:
        far = max(far, ((form or {}).get("parking") or 0) + BAY)
    return far


def room(street, sides, parked, edges=None):
    """What is left for cars, in metres to the right of the axis, and the middles of their lanes."""
    usual = {**street.usual, **(edges or {})}
    hi = usual[1] - reach(sides.get(1), 1 in parked)
    lo = -usual[-1] + reach(sides.get(-1), -1 in parked)
    wide = hi - lo
    if street.oneway:
        n = 2 if street.main and wide > 5.6 else 1
        return dict(lo=lo, hi=hi, centre=None, middles=[lo + wide * (k + 0.5) / n for k in range(n)])
    centre = (lo + hi) / 2
    n = 2 if street.main and wide > 11.5 else 1
    half = wide / 2
    return dict(
        lo=lo, hi=hi, centre=centre,
        middles=[centre + side * half * (k + 0.5) / n for side in (-1, 1) for k in range(n)],
    )


def cuts(a, b, holes):
    """What remains of a stretch without its holes."""
    parts = [(a, b)]
    for lo, hi in holes:
        parts = [
            q for p, r in parts for q in ((p, min(r, lo)), (max(p, hi), r)) if q[1] - q[0] > 0.05
        ]
    return parts


class Pen:
    """Draws in the frame of one kerb."""

    def __init__(self, street, side):
        self.street, self.side = street, side
        self.paint, self.posts, self.islands = [], [], []

    def at(self, s, v):
        line = self.street.line
        return line.place(s) + right_of(line.heading(s)) * self.side * (self.street.usual[self.side] - v)

    def stroke(self, s, v, t, w, wide, colour):
        self.paint.append([*map(float, (*self.at(s, v), *self.at(t, w))), wide, KINDS[colour]])

    def run(self, a, b, v, wide, colour, dash=0, gap=0):
        while a < b - 0.2:
            e = min(b, a + (dash or 12))
            self.stroke(a, v, e, v, wide, colour)
            a = e + gap

    def symbol(self, s, v, kind, way):
        d = self.street.line.heading(s) * way
        long, wide = SYMBOLS[kind]
        self.paint.append([*map(float, self.at(s, v)), math.atan2(-d[1], d[0]), long, wide, KINDS[kind]])

    def island(self, a, b, near, far, slope=0.8, planted=False):
        """A kerbed island with rounded noses, of concrete or with planted ground inside its kerb."""
        slope = min(slope, (b - a) / 3)
        steps = np.linspace(a + slope, b - slope, max(2, int((b - a) / 10) + 1))
        mid, half = (near + far) / 2, (far - near) / 2
        nose = np.radians([60, 25, -25, -60])
        ring = [
            *(self.at(s, near) for s in steps),
            *(self.at(b - slope + slope * math.cos(t), mid - half * math.sin(t)) for t in nose),
            *(self.at(s, far) for s in steps[::-1]),
            *(self.at(a + slope - slope * math.cos(t), mid + half * math.sin(t)) for t in nose),
        ]
        rings = [ring]
        if planted:
            rings.append(sh.get_coordinates(sh.Polygon(ring).buffer(-0.3).simplify(0.05).exterior)[:-1])
        self.islands.append([[[float(x), float(z)] for x, z in r] for r in rings])

    def post(self, s, v, colour):
        self.posts.append([*map(float, self.at(s, v)), POSTS[colour]])


def draw(street, side, form, a, b, openings=(), buses=(), parked=(), stops=None):
    """Everything one side of a block carries between `a` and `b`.

    `openings` are driveways and lanes, `buses` pairs of a stop and the direction
    of its traffic, `parked` the stretches where cars stand. `stops` holds the
    stop lines: green ground and arrows end there.
    """
    pen = Pen(street, side)
    openings = [(lo, hi) for lo, hi in openings if hi > a and lo < b]
    halts = [
        (max(a + 1, s - 17 if way > 0 else s - 3), min(b - 1, s + 3 if way > 0 else s + 17)) for s, way in buses
    ]
    halts = [h for h in halts if h[1] - h[0] > 9]
    bus = form.get("bus")
    islands = []
    if "ends" in form:
        near, far, long, *cast = form["ends"]
        for lo, hi in ((a + 0.6, a + 0.6 + long), (b - 0.6 - long, b - 0.6)):
            if b - a > 5 * long and not any(p < hi and q > lo for p, q in openings + halts):
                islands.append((lo, hi, near, far))
                for colour in cast:
                    pen.post((lo + 1.1) if lo < (a + b) / 2 else (hi - 1.1), (near + far) / 2, colour)
    if bus == "island":
        near, far = form["platform"]
        islands += [(lo, hi, near, far) for lo, hi in halts]
    if "kerb" in form:
        near, far = form["kerb"]
        for lo, hi in cuts(a + 0.6, b - 0.6, openings):
            if hi - lo > 3:
                islands.append((lo, hi, near, far))
                for s in () if form.get("planted") else (lo + 1.0, hi - 1.0):
                    pen.post(s, (near + far) / 2, "black")
    for lo, hi, near, far in islands:
        pen.island(lo, hi, near, far, planted=form.get("planted", False))
        if form.get("planted"):
            pen.run(lo + 0.7, hi - 0.7, (near + far) / 2, round(far - near - 0.5, 2), "ground")

    for v, wide, colour, *dash in form.get("lines", []):
        if dash:
            pen.run(a, b, v, wide, colour, *dash)
            continue
        under = [(lo, hi) for lo, hi, near, far in islands if near - 0.1 < v < far + 0.1]
        loose = [] if v < 1 else list(openings)
        if bus == "zigzag" and v > 1:
            loose += halts
        for lo, hi in cuts(a, b, under + loose):
            pen.run(lo, hi, v, wide, colour)
        for lo, hi in loose:
            for p, q in cuts(max(a, lo), min(b, hi), under):
                pen.run(p + 0.5, q - 0.3, v, wide, colour, 1, 1)
    if form.get("bay"):
        for lo, hi in parked:
            pen.run(lo, hi, form["parking"] + BAY, 0.1, "white")

    lane = form.get("lane")
    if lane and form.get("both"):
        pen.run(a, b, (lane[0] + lane[1]) / 2, 0.12, "yellow", 1.5, 1.5)
    if bus == "zigzag":
        for lo, hi in halts:
            n = max(2, round((hi - lo) / 2.5))
            near, far = lane[0] + 0.45, lane[1] - 0.3
            for k in range(n):
                p, q = lo + (hi - lo) * k / n, lo + (hi - lo) * (k + 1) / n
                pen.stroke(p, far if k % 2 else near, q, near if k % 2 else far, 0.12, "yellow")
    if bus == "island":
        for lo, hi in halts:
            # Where passengers cross to the platform.
            for s in (lo + 2.5, hi - 4):
                for k in range(3):
                    v = lane[0] + 0.6 + (lane[1] - lane[0] - 1.2) * k / 2
                    pen.stroke(s, v, s + 1.6, v, 0.35, "yellow")

    if "hatch" in form:
        near, far, every, lean = form["hatch"]
        for lo, hi in cuts(a + 1, b - 1, openings + halts + [i[:2] for i in islands]):
            for s in np.arange(lo + every / 2, hi - 1, every):
                pen.stroke(s, near, s + lean * (far - near), far, 0.12, "white")

    if "posts" in form:
        v, colour, every = form["posts"]
        busy = [(lo - 1.2, hi + 1.2) for lo, hi in openings + halts + [i[:2] for i in islands]]
        for lo, hi in cuts(a + 2.5, b - 2.5, busy):
            n = max(1, int((hi - lo) / every))
            for k in range(n + 1):
                pen.post(lo + (hi - lo) * (k / n if hi - lo > every / 2 else 0.5), v, colour)

    if lane:
        middle, half = (lane[0] + lane[1]) / 2, (lane[1] - lane[0]) / 4
        flows = [(middle - half, side), (middle + half, -side)] if form.get("both") else [(middle, side)]
        for v, way in flows:
            start, end = (a, b) if way > 0 else (b, a)
            green = form.get("green", 0)
            if green:
                pen.stroke(end - way * (green + 0.6), v, end - way * 0.6, v, lane[1] - lane[0] - 0.35, "surface")
            t = 7.0
            while t < b - a - 8:
                s = start + way * t
                clear = not any(lo - 3 < s < hi + 3 for lo, hi in halts)
                for k, kind in enumerate(form.get("marks", [])):
                    if clear:
                        pen.symbol(s + way * k * 2.5, v, kind, way)
                t += form.get("every", 46)
    return dict(paint=pen.paint, posts=pen.posts, islands=pen.islands)


def strips(street, side, form, a, b):
    """The ground of the lane on one side of a block, for keeping cars off it."""
    if not form.get("lane"):
        return []
    pen, steps = Pen(street, side), np.linspace(a, b, max(2, int((b - a) / 5)))
    near, far = form["lane"]
    ring = [pen.at(s, near) for s in steps] + [pen.at(s, far) for s in steps[::-1]]
    return [sh.Polygon(ring).buffer(0)]


def shared(street, room, a, b, every=48, aside=0.45):
    """Sharrows in the traffic lanes, `aside` metres to the right of their middles."""
    pen = Pen(street, 1)
    ways = [(street.oneway, room["middles"][0])] if street.oneway else [(-1, room["middles"][0]), (1, room["middles"][-1])]
    for way, middle in ways:
        v = street.usual[1] - (middle + way * aside)
        t = 9.0
        while t < b - a - 6:
            pen.symbol((a + t) if way > 0 else (b - t), v, "sharrow", way)
            t += every
    return pen.paint


def crossings(ends):
    """Bicycles and chevrons that lead each lane over a crossing to the next block of its street."""
    paint = []
    long, wide = SYMBOLS["sharrow"]
    for e in ends:
        if e["out"]:
            continue
        ahead = [
            o for o in ends
            if o["out"] and o["node"] == e["node"] and o["name"] == e["name"] and np.dot(o["d"], e["d"]) > 0.8
        ]
        if not ahead:
            continue
        p = np.array(e["p"], float)
        q = np.array(min(ahead, key=lambda o: np.hypot(*(np.array(o["p"]) - p)))["p"], float)
        far = float(np.hypot(*(q - p)))
        if not 7 < far < 45:
            continue
        d = (q - p) / far
        n = 1 if far < 12 else 2 if far < 26 else 3
        for k in range(n):
            c = p + (q - p) * (k + 1) / (n + 1)
            paint.append([float(c[0]), float(c[1]), math.atan2(-d[1], d[0]), long, wide, KINDS["sharrow"]])
    return paint


def turn_boxes():
    """Green ground in a crossing where riders wait to turn left in two steps, where photographs show it."""
    paint = []
    for box in noted("turns"):
        (x, z), h, (long, wide) = box["at"], box["heading"], box["size"]
        c, s = math.cos(h), -math.sin(h)
        paint.append([x - c * long / 2, z - s * long / 2, x + c * long / 2, z + s * long / 2, wide, KINDS["surface"]])
        n = 2 if long > 5 else 1
        for k in range(n):
            t = long * ((k + 0.5) / n - 0.5)
            paint.append([x + c * t, z + s * t, h, *SYMBOLS["turn"], KINDS["turn"]])
    return paint


def path_lines(points, wide=0.1):
    """The asphalt of a path of its own, and the dashed yellow line in its middle."""
    line = sh.LineString(points)
    paint = [[*p, *q, 3.0, KINDS["path"]] for p, q in zip(points, points[1:])]
    for s in np.arange(1, line.length - 2, 6):
        p, q = line.interpolate(s), line.interpolate(s + 3)
        paint.append([p.x, p.y, q.x, q.y, wide, KINDS["yellow"]])
    return paint


def plazas():
    """Routes over a street that is closed to cars, each with the side and the form of its lanes."""
    forms, seen = evidence()
    by = {r["id"]: r for r in routes()}
    return [(by[i], -1, forms[g["plaza"]]) for g in seen if "plaza" in g for i in g["ids"] if i in by]


def own_paths():
    """Routes that run on a path of their own."""
    own = {i for g in evidence()[1] if g.get("path") for i in g["ids"]}
    return [r["points"] for r in routes() if r["id"] in own]


def ends(street, side, form, a, b):
    """Where the lanes of one side leave the block and enter it."""
    lane = form.get("lane")
    if not lane:
        return []
    pen = Pen(street, side)
    middle, half = (lane[0] + lane[1]) / 2, (lane[1] - lane[0]) / 4
    flows = [(middle - half, side), (middle + half, -side)] if form.get("both") else [(middle, side)]
    found = []
    for v, way in flows:
        for s, node in ((a, street.ends[0]), (b, street.ends[1])):
            found.append(dict(
                node=node, name=street.name, out=(s == a) == (way > 0),
                p=pen.at(s, v), d=street.line.heading(s) * way,
            ))
    return found


def signs(street, sides, a, b):
    """A plate where riders enter the block: the diamond of a lane, or a route on a shared street."""
    found = []
    ways = {way for side, form in sides.items() for way in ((1, -1) if form.get("both") else (side,))}
    if b - a < 40:
        return found
    for way in ways or ({street.oneway} if street.oneway else {1, -1}):
        # Beside the lane that is ridden, or on the right of the riders.
        side = next((s for s, f in sides.items() if s == way or f.get("both")), way)
        s = a + 11 if way > 0 else b - 11
        d = -street.line.heading(s) * way
        x, z = Pen(street, side).at(s, -0.55)
        found.append([float(x), float(z), math.atan2(-d[1], d[0]), SIGNS["lane" if sides else "route"]])
    return found


def cleared(ride):
    """Metres from the right and the left kerb that are ploughed for bicycles all winter."""
    far = {1: 0.0, -1: 0.0}
    for side, form in ride["sides"].items():
        lane = form.get("lane")
        if ride["cleared"] and lane and lane[0] < 0.6:
            far[side] = max(lane[1], form.get("kerb", [0, 0])[1])
    return [round(far[1], 2), round(far[-1], 2)]
