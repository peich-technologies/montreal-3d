"""Place an upper stair from the spot where its bottom step is seen to meet the ground."""

import math

import numpy as np
import shapely as sh

# Centimetres. The camera stands on the street, a little lower than most yards, so feet measure too near the wall.
BIAS = 25
# How far off a measured distance from the wall usually is, when the bottom step is in sight and when it is not.
SEEN, GUESSED = 45, 130
# These iron stairs go about as far along as they come down.
PITCH, SPREAD = 0.95, 0.2
SPAN = 80
# Two fronts this close, in metres, are next door to each other.
TOUCHING = 2.0
# Where a neighbour's wall is in the way of a stair: metres beside the front and before it.
BESIDE, BEFORE = 0.5, 0.8
# How far a stair that turns back under its balcony swings out from the end of it.
SWING = 85
# From this high a curved stair whose foot stands below its head winds round a pole.
WINDING = 620
# The share of its height within which the foot of such a stair stands from its head.
BELOW = 0.3
# The middle of its steps from the pole, and about how far it comes down in one turn.
POLE, TURN = 45, 290
# From a long gallery a stair runs before it when it starts at least this far from the end it heads for.
WELL_INSIDE = 150
# Two readings show one stair when its head lies this near, in metres across the map and up. Real pairs lie 0.75 m or more apart.
SAME, LEVEL = 0.45, 1.3
# What it costs to draw a stair in another shape than the photo shows.
UNLIKE = 8
SHAPES = {"along": "along", "out": "front", "curve": "bend", "corner": "corner"}


def footing(stair, frame, eye, wall):
    """Where the foot stands at any distance from the wall, and the distance at which it was seen.

    Distances are centimetres before `wall`; places along it follow the drawing, which starts at 200.
    """
    _, start, _, forward = wall
    x, down = frame.x(stair["foot_x"]), max(0, -frame.y(stair["foot_y"]))
    if not eye:
        return (lambda z: 200 + (x - start) * 100), None
    left = (eye["x_left"] - frame.start) * frame.stretch

    def at(z):
        return 200 + 100 * (left + (x - left) * max(0.3, 1 - (z / 100 + forward) / eye["z"]) - start)

    return at, (eye["z"] * down / (eye["h"] + down) - forward) * 100 + BIAS


def free(walls, wall):
    """How far a stair can run to the left and right before a part of the house that stands forward."""
    _, start, end, forward = wall
    ends = [-math.inf, math.inf]
    for _, a, b, out in walls:
        if out - forward < 0.3:
            continue
        if b <= start + 0.3:
            ends[0] = max(ends[0], 200 + (b - start) * 100)
        elif a >= end - 0.3:
            ends[1] = min(ends[1], 200 + (a - start) * 100)
    return ends


def walled(homes, roofs):
    """The sides on which the building next door stands before the front, given like the homes of `shared`."""
    tree, found = sh.STRtree(roofs), {}
    for key, a, b in homes:
        a, b = np.array(a, float), np.array(b, float)
        along = (a - b) / np.linalg.norm(a - b)
        street = np.array([-along[1], along[0]])
        for side, corner in (("left", b - along * BESIDE), ("right", a + along * BESIDE)):
            if len(tree.query(sh.Point(corner + street * BEFORE), predicate="within")):
                found.setdefault(key, set()).add(side)
    return found


def shared(homes):
    """The sides on which each home with a stair touches another home with one.

    `homes` lists (key, a, b): the mapped right and left ends of a front.
    """
    found = {}
    for key, _, b in homes:
        for other, a, _ in homes:
            if math.dist(a, b) < TOUCHING:
                found.setdefault(key, set()).add("left")
                found.setdefault(other, set()).add("right")
    return found


def twice(spots):
    """The stairs that two neighbours both read as theirs, for the home of each pair that leaves it to the other.

    A spot is one stair of one home: `head` on the map, `level`, the `street` it faces, the `side` of the front it
    stands on and its `reach`, how far the head lies outside the balcony and doors of that home. The stair stays with
    the home it reaches. Returns {key: {index of the stair: (name of the other home, side)}}.
    """
    found = {}
    for i, p in enumerate(spots):
        for q in spots[:i]:
            if math.dist(p["head"], q["head"]) > SAME or p["name"] == q["name"] or abs(p["level"] - q["level"]) > LEVEL:
                continue
            if sum(a * b for a, b in zip(p["street"], q["street"])) < 0.9:
                continue
            leaves, keeps = (p, q) if p["reach"] >= q["reach"] else (q, p)
            found.setdefault(leaves["key"], {})[leaves["index"]] = keeps["name"], leaves["side"]
    return found


def lines(house, wall):
    """The lot lines a stair may not pass, in the drawing of `wall`."""
    left, right = (200 + (v - wall[1]) * 100 for v in (0, house["width"]))
    sides = house.get("shared", ())
    return [left if "left" in sides else -math.inf, right if "right" in sides else math.inf]


def bend(edge, way, aside, z, ahead):
    """A quarter turn from along the wall to towards the street."""
    turns = [math.pi / 2 * i / 6 for i in range(7)]
    return [(edge + way * aside * math.sin(t), z + ahead * (1 - math.cos(t))) for t in turns]


def swing(edge, way, aside, z, ahead, foot):
    """Out from the end of the balcony and back, towards a foot that lies before it."""
    turns = [i / 8 for i in range(9)]
    return [
        (edge + way * aside * math.sin(math.pi * t) + (foot - edge) * t**2, z + ahead * (1 - math.cos(math.pi / 2 * t)))
        for t in turns
    ]


def length(line):
    return sum(math.dist(p, q) for p, q in zip(line, line[1:]))


def returning(landing, stair, at, measured, yard, ends, lots, way, near, rise, count):
    """A stair that leaves one end of its balcony and comes down before it, or None where there is no room."""
    a, b, level, _, _ = landing
    edge = b if way > 0 else a
    wall, own = ((v[way > 0] - edge) * way for v in (ends, lots))
    # A balcony that passes the forward part stands before it, and so does its stair.
    aside = min(SWING, min(math.inf if wall < 0 else wall, own) - SPAN / 2 - 5)
    if aside < 45:
        return None
    slack = SEEN if stair["foot_seen"] else GUESSED
    found = []
    for z in range(int(near) + 90, int(yard) - 29, 10):
        foot = min(max(at(z), a + SPAN / 2), b - SPAN / 2)
        line = swing(edge, way, aside, near, z - near, foot)
        miss = 0 if measured is None else (z - max(measured, near)) / slack
        found.append((((length(line) / rise - PITCH) / SPREAD) ** 2 + miss**2, line))
    if not found:
        return None
    line = min(found, key=lambda v: v[0])[1]
    return {"access": "right" if way > 0 else "left", "flight": [count, SPAN, falling(line, level, rise)]}


def falling(line, level, rise):
    """A line on the ground as a route that comes down evenly."""
    whole, run, route = length(line), 0, []
    for i, (x, z) in enumerate(line):
        run += math.dist(line[i - 1], line[i]) if i else 0
        route.append([round(x, 1), round(level + rise * run / whole, 1), round(z, 1)])
    return route


def spiral(landing, start, stair, at, measured, yard, ends, lots, way, near, rise):
    """A stair that winds down round a pole beside its balcony or before it, or None where the photo shows no such stair."""
    if stair["course"] != "curve" or rise < WINDING or measured is None:
        return None
    a, b, level, depth, _ = landing
    out, front = depth * 100, stair.get("leaves") == "front"
    head = start if front else b if way > 0 else a
    before = out if front else near
    if math.hypot(at(measured) - head, max(0, measured - before)) > BELOW * rise:
        return None
    reach = POLE + SPAN / 2
    left, right = max(ends[0], lots[0]), min(ends[1], lots[1])
    turns = round(rise / TURN)
    # Before the balcony it sets out towards the street, beside it along the wall. The foot heads for the street.
    places = [([start - 45, start + 45], (start, out), hand, start + hand * POLE, out + reach, 0, turns) for hand in (way, -way)]
    if not front:
        beside = "right" if way > 0 else "left", (head, near), way, head + way * reach, near + POLE, -math.pi / 2, turns + 0.25
        places.insert(0, beside)
    for opening, top, hand, x, z, begin, winds in places:
        if x - reach < left or x + reach > right or z + reach > yard - 30:
            continue
        steps = round(winds * 24)
        angles = [begin + 2 * math.pi * winds * i / steps for i in range(steps + 1)]
        line = [(x - hand * POLE * math.cos(t), z + POLE * math.sin(t)) for t in angles]
        return {"access": opening, "flight": [round(rise / 20), SPAN, falling([top, *line], level, rise)]}
    return None


def climb(landing, start, stair, at, measured, yard, ends, middle=True, lots=(-math.inf, math.inf)):
    """The open part of the balcony railing and the stair, or None where nothing sensible fits.

    Every distance from the wall puts the foot at another place along it. The best one agrees with the
    height at which the bottom step was seen and gives the stair a usual slope.
    """
    a, b, level, depth, _ = landing
    out, rise = depth * 100, 860 - level
    near = max(45, out - 45)
    count = max(6, round(rise / 20))
    way = {"left": -1, "right": 1}.get(stair["side"]) or (1 if at(near + 100) >= (a + b) / 2 else -1)
    leaving = {"left_end": -1, "right_end": 1}.get(stair.get("leaves"), way)
    wound = spiral(landing, start, stair, at, measured, yard, ends, lots, leaving, near, rise)
    if wound:
        return wound
    if leaving != way and stair["course"] in ("curve", "corner"):
        back = returning(landing, stair, at, measured, yard, ends, lots, leaving, near, rise, count)
        if back:
            return back
    edge = b if way > 0 else a
    # A balcony that passes the forward part stands before it, and so does its stair.
    limit = (ends[way > 0] - edge) * way
    limit = math.inf if limit < 0 else limit - SPAN / 2 - 5
    own = lots[way > 0]
    limit = min(limit, (own - edge) * way - SPAN / 2 - 5)
    ahead_only = stair["course"] == "out" or limit < 60
    # From an opening well short of the end it heads for, the stair runs before the balcony. So does one along the
    # wall that leaves one end and heads for the other.
    before = (
        middle and (stair.get("leaves") == "front" and stair["course"] != "out" or leaving != way and stair["course"] == "along")
        and (edge - start) * way > min((b - a) / 4, WELL_INSIDE) and out + SPAN + 10 < yard
    )
    if before:
        edge, near, limit, ahead_only = start - way * 45, out + SPAN / 2 + 3, math.inf, False
        limit = (own - edge) * way - SPAN / 2 - 5
    slack = SEEN if stair["foot_seen"] else GUESSED
    found = []
    for z in range(int(near), max(int(near), int(yard) - 30) + 1, 10):
        shown, ahead = (at(z) - edge) * way, z - near
        lines = []
        if ahead_only and z >= out + 60:
            foot = min(max(at(z), a - 150, lots[0] + SPAN / 2 + 5), b + 150, lots[1] - SPAN / 2 - 5)
            lines.append(("front", [(start, out), (foot, z)], 0))
        for aside in range(60, 520, 20):
            if aside > limit or ahead_only:
                break
            off = (aside - shown) / slack
            if ahead < 90 or stair["course"] == "along":
                lines.append(("along", [(edge, near), (edge + way * aside, z)], off))
            elif stair["course"] == "corner" and min(aside, ahead) > 90:
                lines.append(("corner", [(edge, near), (edge + way * aside, near), (edge + way * aside, z)], off))
            else:
                lines.append(("bend", bend(edge, way, aside, near, ahead), off))
        for kind, line, off in lines:
            run = length(line) - (SPAN if kind == "corner" else 0)
            if run < count * 13:
                continue
            miss = 0 if measured is None else (z - max(measured, near)) / slack
            strange = 0 if kind == SHAPES[stair["course"]] else UNLIKE if stair["sure"] else UNLIKE / 4
            found.append((((run / rise - PITCH) / SPREAD) ** 2 + miss**2 + off**2 + strange, kind, line))
    if not found:
        return climb(landing, start, stair, at, measured, yard, ends, middle=False, lots=lots) if before else None
    _, kind, line = min(found, key=lambda v: v[0])
    opening = [start - 45, start + 45] if before or kind == "front" else "right" if way > 0 else "left"
    if kind == "corner":
        head, turn, foot = line
        route = [[head[0], level, head[1]], [turn[0], level, turn[1]], [foot[0], 860, foot[1]]]
        return {"access": opening, "landingFlight": [count, SPAN, route]}
    return {"access": opening, "flight": [count, SPAN, falling(line, level, rise)]}
