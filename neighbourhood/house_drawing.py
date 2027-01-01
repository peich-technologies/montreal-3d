"""Turn one house reading, in photo pixels, into a metric drawing for each mapped wall."""

import math
from statistics import median

import numpy as np

from neighbourhood import house_climb, house_craft, house_inset, house_parts, house_site, house_slates, house_spans, house_trim, house_turrets
from neighbourhood.block_architect import cells
from neighbourhood.house_blocks import breaks, over_bays, face, holes, inset_at, segments, slants
from neighbourhood.house_views import ABOVE, BELOW, MARGIN

KINDS = {
    "window": "sash",
    "two_pane_window": "pair",
    "three_pane_window": "triple",
    "large_window": "picture",
    "shop_window": "picture",
    "stairwell_glass": "stair",
    "glass_door": "glazed",
    "solid_door": "small",
    "door_with_sidelight": "side",
    "double_door": "double",
    "sliding_door": "slider",
    "garage": "garage",
    "shop": "shop",
    "ribbon": "ribbon",
    "block": "block",
    "grid": "grid",
    "curtain": "curtain",
    "louvre": "louvre",
}
DOORS = {"glazed", "small", "side", "double", "slider"}
GLASS = {"glazed", "side", "double"}
# Basement windows slip under the yard line by up to this many centimetres.
PLANK = "#5b544c"  # open steps without a stair to match
LIFT = 45
# A door read without any step reaches the ground when its foot was measured this little above it.
LEVEL = 45
DEPTH = 1.2
FLUSH = 0.2
LOWEST = 2.6
SMALLEST = 22
YARD = 480
# Entrance steps from end to end, in centimetres. Wider ones than usual count when the reader is sure.
NARROWEST, WIDEST, GRANDEST = 60, 450, 800
SUNKEN = 150
# Two stairs start level with each other within this many pixels, and share a landing within these centimetres.
SHARED = 130
# Two stairs side by side need this much from the middle of one to the middle of the other, and one that turns
# towards the street about this share of its height as its whole run.
ABREAST, SLOPE = 90, 0.85
# The widest gap between two balconies that one stair serves from between them.
GAP = 260
# Balconies of one storey lie within this many metres of each other. Two stairs leave one balcony this many centimetres apart.
LEVEL_WITH, APART = 1.3, 90
# The foot of a flight between two balconies was read this many metres past the end of the lower one at most.
ENDS_ON = 0.5
# A door below the yard: its height, the least of it that shows above, and the least it stands below, in centimetres.
DOOR, SHOWN, STEP_DOWN = 200, 60, 20
# A basement door on the ground is drawn at least this high, and this far below what is over it.
LOW_DOOR, UNDER = 150, 15
# An upper door shows less of itself than this over a parapet or a solid railing, in centimetres. A balcony so far
# below what shows is its floor. In a recess it always stands on the floor, and one
# that shows this much is a door.
WHOLE_DOOR, HIDDEN, PART_DOOR = 120, 110, 75
# Doors on one landing, whose ends agree within the first many metres, stand level. The second is the most that one
# of them is read too high, where its panel passes for wall.
SAME_LANDING, PANEL = 0.2, 1.0
# Ends this near the marks of the map, in metres, on a front of which so little is clear, were not seen.
ON_MARK, CLEAR = 0.02, 0.35
# A lower wing narrower than this many metres is not drawn on its own.
NARROW, SLIVER = 1.2, 0.8
# A mapped wall narrower than this many metres beside the front is a strip, too narrow for a roof or a bay of its own.
STRIP = 1.3
# A mapped wall this many metres before the next one stands forward.
PROUD = 0.3
# An opening straddles a mapped joint when it reaches this many metres past it on both sides, and a balcony runs into
# a wall that stands forward when it reaches so far. A strip farther before the front than `FORWARD` is left alone.
STRADDLES, RUNS_INTO, FORWARD = 0.25, 0.4, 1.5
# An opening that takes up this share of a strip leaves no wall for it to stand in.
FILLS = 0.75
# The measured edge of a roof is a band from this many centimetres on, and ends this far above the openings.
BAND, ABOVE_HEADS = 12, 6
# An end belongs to two homes when it leaves out this share of an opening and this many metres of a balcony.
SEVERED, OVERHANG = 0.25, 1
# An end read this close to the edge of the picture, in metres, is only where the picture stops.
BORDER = 0.15


def spread(edges, wings):
    """The ends of a home with its lower wings. An end out of sight stays unknown."""
    left, right = edges["left"], edges["right"]
    return {
        **edges,
        "left": left if left is None else min([left, *(w["left"] for w in wings)]),
        "right": right if right is None else max([right, *(w["right"] for w in wings)]),
    }


def divided(walls, wings, x):
    """Give every lower wing a wall of its own. Returns the walls and the wing of each new or whole wall.

    `x` maps pixels to metres across the home. A new wall is named after the one it is cut from.
    """
    lower = {}
    for i, wing in enumerate(wings):
        start, end = x(wing["left"]), x(wing["right"])
        for wall in [w for w in walls if w[0] not in lower]:
            name, a, b, out = wall
            left, right = max(a, start), min(b, end)
            # A sliver of the main front beside a wing is a mistake of a few pixels.
            left, right = (a if left - a < SLIVER else left), (b if b - right < SLIVER else right)
            if right - left < NARROW:
                continue
            if (left, right) == (a, b):
                if len(walls) > len(lower) + 1:
                    lower[name] = wing
                continue
            if left > a and right < b:
                continue
            cut = [f"{name}w{i}", left, right, out]
            at = walls.index(wall)
            rest = [name, right, b, out] if left == a else [name, a, left, out]
            walls[at:at + 1] = [cut, rest] if left == a else [rest, cut]
            lower[cut[0]] = wing
    return walls, lower


class Frame:
    """Metres across the house and above its ground line, corrected for the map's offset."""

    def __init__(self, house, reading, level=None):
        self.house = house
        self.scale = house.get("true_scale", house["scale"])
        self.aim = house.get("aim", 0) - MARGIN
        edges = reading["edges"]
        self.ground = edges["ground"]
        if level is not None:
            eye, lane = eye_level(house)
            self.ground = house["size"][1] - (eye - (eye - level) / lane + BELOW) * house["scale"]
        width = house["width"]
        edges = spread(edges, reading.get("wings", ()))
        left, right = (None if edges[k] is None else self.raw(edges[k]) for k in ("left", "right"))
        marks = [self.raw(o["box"][i]) for o in reading["openings"] for i in (0, 2)]
        if marks:
            # An end that is out of sight lies beyond the last opening.
            if left is None and min(marks) < 0.2:
                left = min(marks) - 0.4
            if right is None and max(marks) > width - 0.2:
                right = max(marks) + 0.4
        self.extended = [0.0, 0.0]
        self.start, self.stretch = 0.0, 1.0
        # How much wider the map has this home than the photo, and how many of its widths it lies from its place.
        self.wider, self.aside = 1.0, 0.0
        self.ends = all(edges[k] is not None and self.inside(house, edges[k]) for k in ("left", "right"))
        if left is not None and right is not None:
            # Grow onto unmapped wall beside the house before squeezing it.
            missing = max(0, right - left - width)
            room = house.get("room", [0, 0])
            grown = min(missing, sum(room))
            if grown > 0.3:
                share = min(room[0], max(grown - room[1], min(grown, max(0, -left))))
                self.extended = [round(share, 2), round(grown - share, 2)]
            moved = abs((left + right - width) / 2)
            self.aside = max(0, moved - missing / 2) / width
            total = width + sum(self.extended)
            self.wider = total / (right - left)
            if 0.5 < self.wider < 1.25:
                self.stretch = self.wider
                self.start = left + self.extended[0] / self.stretch
        elif left is not None and abs(left) < 1.6:
            self.start = left
        elif right is not None and abs(right - width) < 1.6:
            self.start = right - width

    def inside(self, house, px):
        """Whether an end of a home was seen, and is not where the picture stops."""
        return "size" not in house or BORDER * self.scale < px < house["size"][0] - BORDER * self.scale

    def raw(self, px):
        return px / self.scale + self.aim

    def x(self, px):
        return (self.raw(px) - self.start) * self.stretch

    def y(self, px):
        return (self.ground - px) / self.scale


def door_ground(reading, frame):
    """The foot of the lowest entrance when no step leads to any and nothing opens below: the ground of this home."""
    counts = {s["door"]: s["risers"] for s in reading["entrance_steps"]}
    feet = [o["box"][3] for o in reading["openings"] if o["id"] in counts and o["kind"] != "garage"]
    if not feet or any(counts.values()):
        return None
    lowest = max(o["box"][3] for o in reading["openings"])
    if LEVEL / 100 < frame.y(max(feet)) < 2.5 and frame.y(max(feet)) - frame.y(lowest) < 0.3:
        return max(feet)
    return None


def on_one_landing(reading, scale):
    """The reading with doors that share a landing on one level, that of the lowest."""
    boxes = {o["id"]: o["box"] for o in reading["openings"]}
    ends = [
        (s["door"], s["landing_left"], s["landing_right"]) for s in reading["entrance_steps"]
        if s["door"] in boxes and s["landing_left"] is not None and s["landing_right"] is not None
    ]
    feet = {}
    for door, left, right in ends:
        shared = [boxes[d][3] for d, a, b in ends if max(abs(a - left), abs(b - right)) <= SAME_LANDING * scale]
        if 0 < max(shared) - boxes[door][3] <= PANEL * scale:
            feet[door] = max(shared)
    if not feet:
        return reading
    return {**reading, "openings": [{**o, "box": [*o["box"][:3], feet.get(o["id"], o["box"][3])]} for o in reading["openings"]]}


def part_seen(o, kind, head, foot, under):
    """An upper door whose lower part is hidden: down to the floor under it, or the glass that shows.

    `under` lists each floor with its ends, its height and how far above it a door may end.
    """
    if o["floor"] < 2 or o["role"] == "entrance" or kind not in GLASS | {"slider"} or not SHOWN < foot - head < WHOLE_DOOR:
        return kind, foot
    left, _, right, _ = o["box"]
    floors = [level for a, b, level, reach in under if a < (left + right) / 2 < b and 0 < level - foot <= reach]
    recessed = any(a < (left + right) / 2 < b and level - reach < head < level + LIFT for a, b, level, reach in under if reach > HIDDEN)
    if floors and min(floors) - head >= WHOLE_DOOR:
        return kind, min(floors)
    if recessed and foot - head >= PART_DOOR:
        return kind, head + WHOLE_DOOR
    return ("pair" if kind == "slider" else "sash"), foot


def marked(house, reading):
    """Whether both ends stand on the marks that the map puts in the picture while leaves hide most of the front."""
    clear = (house.get("views", {}).get("front") or {}).get("clear")
    ends = [(reading["edges"]["left"], MARGIN), (reading["edges"]["right"], MARGIN + house["width"])]
    if clear is None or clear >= CLEAR or any(end is None for end, _ in ends):
        return False
    return all(abs(end / house["scale"] - mark) <= ON_MARK for end, mark in ends)


def eye_level(house):
    """Height of the camera above the road, and how much farther than recorded it stood."""
    front = house.get("views", {}).get("front") or {}
    return front.get("h", 0), house["scale"] / house.get("true_scale", house["scale"])


def street_level(houses, readings):
    """Common height of the front yards above the road, so that neighbours stay aligned."""
    levels = []
    for k, r in readings.items():
        if any(o["kind"] == "garage" for o in r["openings"]):
            continue
        eye, lane = eye_level(houses[k])
        seen = (houses[k]["size"][1] - r["edges"]["ground"]) / houses[k]["scale"] - BELOW
        levels.append(eye - (eye - seen) * lane)
    return median(levels) if levels else None


def extended(row, sides):
    """The mapped wall, lengthened along its own line at the left (b) and right (a) ends."""
    if not any(sides):
        return row
    a, b = np.array(row["a"], float), np.array(row["b"], float)
    along = (a - b) / np.linalg.norm(a - b)
    left = sides[0] if row["id"] == sides[2] else 0
    right = sides[1] if row["id"] == sides[3] else 0
    a, b = a + along * right, b - along * left
    return {**row, "a": a.tolist(), "b": b.tolist(), "width": row["width"] + left + right}


def flattened(house, rows):
    """One front across a home whose mapped steps the photos do not show.

    Returns the home with a single wall, that wall in map coordinates, and the other mapped walls
    it hides. The front stands on the plane nearest the street, or on `plane` where the nearest
    outline is only a balcony roof.
    """
    main = next(r for r in rows if r["id"] == house["walls"][0][0] or not r.get("parent"))
    out = house.get("plane", max(w[3] for w in house["walls"]))
    a, b = np.array(main["a"], float), np.array(main["b"], float)
    along = (a - b) / np.linalg.norm(a - b)
    street = np.array([-along[1], along[0]])
    left = (a + b) / 2 + along * house["origin"] + street * out
    front = {**main, "a": (left + along * house["width"]).tolist(), "b": left.tolist(), "width": house["width"], "out": out}
    hidden = [r for r in rows if r is not main]
    curb = house.get("curb") and house["curb"] - out
    return {**house, "curb": curb, "walls": [[main["id"], 0.0, house["width"], 0.0]]}, front, hidden


def one_front(house, reading):
    """Whether what was read contradicts the narrow strips that the map sets back or forward beside a front.

    No window goes round a corner, no balcony runs into a wall that stands before it and no opening is as wide as
    the wall set back around it.
    """
    walls = house["walls"]
    front = max(walls, key=lambda w: w[2] - w[1])
    strips = [w for w in walls if w is not front]
    if not strips or house.get("measured") or any(w[2] - w[1] > STRIP or w[3] - front[3] > FORWARD for w in strips):
        return False
    frame = Frame(house, reading)

    def past(joint, left, right):
        """How far a mark from `left` to `right` reaches over a joint, on the side where it reaches less."""
        a, b = joint
        return min(a[2] - behind(house, frame, a[0], frame.x(left)), behind(house, frame, b[0], frame.x(right)) - b[1])

    def denied(joint):
        a, b = joint
        ahead = b if a is front else a if b is front else None
        openings = [past(joint, o["box"][0], o["box"][2]) for o in reading["openings"]]
        rails = [past(joint, r["left"], r["right"]) for r in reading["balconies"]] if ahead and ahead[3] - front[3] > PROUD else []
        return max(openings, default=0) >= STRADDLES or max(rails, default=0) >= RUNS_INTO

    def filled(joint):
        back = [w for w in joint if w is not front and front[3] - w[3] >= PROUD]
        return any(
            owner(house, frame, frame.x((o["box"][0] + o["box"][2]) / 2)) == w[0]
            and frame.x(o["box"][2]) - frame.x(o["box"][0]) >= FILLS * (w[2] - w[1])
            for w in back for o in reading["openings"]
        )

    at = walls.index(front)
    sides = [list(zip(walls[: at + 1], walls[1 : at + 1])), list(zip(walls[at:], walls[at + 1 :]))]
    stepped = [[j for j in side if abs(j[0][3] - j[1][3]) >= PROUD] for side in sides]
    return any(stepped) and all(any(denied(j) or filled(j) for j in side) for side in stepped if side)


def blank(plan, width):
    """A plain wall as high as the front that stands before it."""
    l, t, _, g = plan["wall"]
    bare = {k: plan[k] for k in ("trim", "iron", "stone", "brick", "door", "leaf", "garage", "handrail")}
    flags = dict(posts=False, plainLintel=True, lintel=False, cornice=False, mailboxes=False, railFree=True, unrailedSteps=True, open=False)
    return {**bare, **flags, "wall": [l, t, l + round(width * 100), g], "openings": [], "decks": [], "garageFloors": [], "hidden": True}


def unread(plan):
    """Longest stretch of a front without any door or window, in metres."""
    l, _, r, _ = plan["wall"]
    marks = sorted([(l, l), (r, r)] + [(o[1], o[3]) for o in plan["openings"]])
    end, longest = l, 0
    for a, b in marks:
        longest, end = max(longest, a - end), max(end, b)
    return longest / 100


def depth(corners, views, frame):
    """Triangulate the front of a platform from its sideways shift between photographs."""
    rows, sides = [], []
    for side in (0, 1):
        seen = [
            (frame.raw(points[side]), views[name])
            for name, points in corners.items()
            if points and name in views and len(points) == 2 and points[side] is not None
        ]
        # A point d in front of the wall appears at X + (X - camera) * d / (z - d).
        if len(seen) < 2:
            continue
        for p, eye in seen:
            rows.append([1.0 if side == s else 0.0 for s in (0, 1)] + [eye["x_left"] - p, eye["z"]])
            sides.append(p)
    if not rows:
        return None
    # The unknown corner X obeys X = p + (camera - p) * d / z, linear in X and d.
    a = np.array([[r[0], r[1], -r[2] / r[3]] for r in rows])
    b = np.array(sides)
    used = [i for i in range(3) if a[:, i].any()]
    solution, _, rank, _ = np.linalg.lstsq(a[:, used], b, rcond=None)
    if rank < len(used):
        return None
    error = float(np.abs(a[:, used] @ solution - b).max())
    d = float(solution[-1])
    if -0.15 <= d < 0.4 and error < 0.1 and len(rows) >= 4:
        # A railing fixed to the wall in front of a door.
        return FLUSH
    return round(d, 2) if 0.4 <= d <= 3 and error < 0.2 else None


def severed(house, reading, frame):
    """Whether one end of the home cuts through both an opening and a balcony, as between two halves of other homes."""
    eye = eyes(house).get("front")
    if not eye:
        return False
    for i, (key, way) in enumerate((("left", 1), ("right", -1))):
        if reading["edges"][key] is None:
            continue
        end = frame.raw(reading["edges"][key])
        spans = [[frame.raw(o["box"][j]) for j in (0, 2)] for o in reading["openings"]]
        opening = max(((end - s[i]) * way / max(s[1] - s[0], 0.01) for s in spans), default=0)
        # The railing stands before the wall, so it looks farther out than it is.
        rails = [frame.raw(c[i]) for b in reading["balconies"] if (c := b["front_corners"].get("front")) and c[i] is not None]
        rails = [x + (eye["x_left"] - x) * DEPTH / eye["z"] for x in rails]
        if opening > SEVERED and max(((end - x) * way for x in rails), default=0) > OVERHANG:
            return True
    return False


def eyes(house):
    """Camera positions measured from the house's left edge, along the main wall."""
    return {
        k: {"x_left": v["x"] - house["origin"], "z": v["z"], "h": v["h"]} for k, v in house["views"].items()
    }


def behind(house, frame, name, x):
    """Move a mark from the main plane, where it was photographed, to its set-back wall."""
    setback = next(w[3] for w in house["walls"] if w[0] == name)
    eye = eyes(house).get("front")
    if not eye or abs(setback) < 0.15:
        return x
    return x + (x - eye["x_left"]) * -setback / eye["z"]


def owner(house, frame, x):
    """The wall whose mapped span holds the mark once its setback is applied."""

    def distance(wall):
        name, a, b, _ = wall
        moved = behind(house, frame, name, x)
        return max(a - moved, moved - b, 0), b - a

    return min(house["walls"], key=distance)[0]


def mapped_depth(house, frame, name, inset):
    """How much of the depth of a recess the map already gives the wall it lies on, when it is most of that wall."""
    walls = house["walls"]
    at = next(i for i, w in enumerate(walls) if w[0] == name)
    _, left, right, out = walls[at]
    if min(right, frame.x(inset["right"])) - max(left, frame.x(inset["left"])) < 0.6 * (right - left):
        return 0
    return max(0, max((w[3] for w in walls[max(0, at - 1) : at + 2] if w[0] != name), default=out) - out)


def snapped(values, tolerance):
    """Share one height between openings that nearly line up."""
    result = {}
    todo = sorted(values.items(), key=lambda v: v[1])
    while todo:
        group = [v for v in todo if v[1] <= todo[0][1] + tolerance]
        todo = todo[len(group) :]
        level = round(median(v for _, v in group))
        result.update({k: level for k, _ in group})
    return result


def low_door(head, sill, over, ground):
    """The top of a basement door that stands on the ground, tall enough to go through, or None where it cannot.

    `sill` is where its own bottom was measured, `over` the bottom of what is above it and `ground`
    where the ground was measured before this home, which may lie below the yards of its street.
    """
    if not SHOWN < 860 - head < LOW_DOOR or sill >= max(860, ground) + LIFT:
        return None
    raised = max(860 - LOW_DOOR, min(head, over + UNDER))
    return raised if 860 - raised >= 120 else None


def basement(kind, head, foot, sill):
    """Fit a basement opening above the yard: its kind, top and bottom. `sill` is where its own bottom was measured."""
    if kind not in DOORS | {"garage"} and sill > 856:
        return kind, head - min(LIFT, sill - 856), 856
    if kind in GLASS and 35 <= 860 - head < 120:
        # The door stands in a well, and the yard hides its lower part.
        return "sash", head, 856
    return kind, head, foot


def below_yard(reading, frame):
    """The basement doors at the foot of a few steps down, unless the steps of another door cross before them."""
    boxes = {o["id"]: o["box"] for o in reading["openings"]}
    crossing = [frame.x(s["steps_x"]) for s in reading["entrance_steps"] if s["steps_x"] is not None and s["risers"] > 1]
    return {
        key for key in reading.get("wells", ())
        if key in boxes and not any(frame.x(boxes[key][0]) - 0.6 < x < frame.x(boxes[key][2]) + 0.6 for x in crossing)
    }


def wickets(reading):
    """Small doors cut into a garage door, with the garage door that holds each."""
    garages = [o for o in reading["openings"] if o["kind"] == "garage"]
    return {
        o["id"]: g["id"] for g in garages for o in reading["openings"]
        if KINDS[o["kind"]] in DOORS and all((v - w) * way > 0 for v, w, way in zip(o["box"][:3], g["box"], (1, 1, -1)))
    }


def too_small(o, turn=1):
    """A door cut down to a sliver by the end of the wall is not a door any more.

    On a slanted wall `turn` centimetres of it take up one along the front.
    """
    width, height = (45, 120) if o[0] in DOORS else (SMALLEST, SMALLEST)
    return (o[3] - o[1]) * turn < width or o[4] - o[2] < height


def overlap(one, other):
    """Whether two measured flights of steps are the same one."""
    return min(one["right"], other["right"]) > max(one["left"], other["left"])


def holds(part, o, roof):
    """Whether the middle of an opening lies on a part of the front. A part at the roof has no upper limit."""
    left, top, right, bottom = part
    x, y = (o[1] + o[3]) / 2, (o[2] + o[4]) / 2
    return left <= x < right and (top <= roof or y >= top) and (bottom == 860 or y < bottom)


def slid(o, left, right):
    """Move an opening back onto its wall when the whole of it fits there."""
    if o[3] - o[1] > right - left:
        return o
    move = max(0, left - o[1]) - max(0, o[3] - right)
    return [o[0], o[1] + move, o[2], o[3] + move, o[4]]


def fitted(openings, wall, turn=1):
    """Keep openings inside the wall and apart from each other. Returns what had to go."""
    l, t, r, b = wall
    kept, dropped = [], []
    for name, o in openings:
        o = slid(o, l + 4, r - 4)
        o = [o[0], max(l + 4, o[1]), max(t + 6, o[2]), min(r - 4, o[3]), min(b, o[4])]
        if too_small(o, turn):
            dropped.append(name)
            continue
        kept.append((name, o))
    kept.sort(key=lambda v: (v[1][0] not in DOORS, v[1][1]))
    placed = []
    for name, o in kept:
        for _, p in placed:
            across = min(o[3], p[3]) - max(o[1], p[1])
            down = min(o[4], p[4]) - max(o[2], p[2])
            if across <= -4 or down <= -1:
                continue
            if across <= down:
                if o[1] + o[3] < p[1] + p[3]:
                    o[3] = p[1] - 5
                else:
                    o[1] = p[3] + 5
            elif o[2] + o[4] < p[2] + p[4]:
                o[4] = p[2] - 5
            else:
                o[2] = p[4] + 5
        if too_small(o, turn):
            dropped.append(name)
        else:
            placed.append((name, o))
    return placed, dropped


def climb_count(rise):
    return max(1, round(rise / 18))


def pace(plan, yard):
    """Long runs of steps have to end before the sidewalk."""
    longest = max((a[2] for a in plan.get("approaches", [])), default=0)
    if longest > 1:
        out = max(d[3] for d in plan["decks"] if d[4] == "low") * 100
        plan["going"] = max(17, min(28, int((yard - out - 20) // (longest - 1))))


def halve(plan, deck, old, new, approach, doors, door):
    """Put two landings in the place of one, the second with steps of its own."""
    at = next(i for i, d in enumerate([d for d in plan["decks"] if d[4] == "low"]) if d is deck)
    deck[:] = old
    plan["decks"].insert(next(i for i, d in enumerate(plan["decks"]) if d is deck) + 1, new)
    plan["approaches"].insert(at + 1, approach)
    doors.insert(at + 1, door)


def approach_of(plan, deck):
    return next(a for a, d in zip(plan["approaches"], (d for d in plan["decks"] if d[4] == "low")) if d is deck)


def part_landing(plan, deck, foot, width, doors, door):
    """Divide the landing two doors share between their own steps, when these stand apart."""
    there, wide, count = approach_of(plan, deck)
    if abs(foot - there) < (wide + width) / 2 + 20:
        return
    middle = round((foot * wide + there * width) / (wide + width))
    left, right = [deck[0], middle, *deck[2:]], [middle, deck[1], *deck[2:]]
    old, new = (left, right) if foot > there else (right, left)
    if min(foot - new[0], new[1] - foot) < width / 2 or min(there - old[0], old[1] - there) < wide / 2:
        return
    halve(plan, deck, old, new, [foot, width, count], doors, door)


def both_ends(plan, deck, middle, side, doors, door):
    """Divide a shared landing whose steps leave along the wall at either end."""
    left, right = [deck[0], middle, *deck[2:]], [middle, deck[1], *deck[2:]]
    old, new = (left, right) if side == "right" else (right, left)
    _, wide, count = approach_of(plan, deck)
    halve(plan, deck, old, new, [(new[0] + new[1]) / 2, min(wide, new[1] - new[0]), count], doors, door)


# Centimetres of sidewalk that steps leave free.
PASSAGE = 120


def meet_doors(plan, yard, entrances, sidewalk=math.inf):
    """Leave no entrance hanging: steps stand before the wall that holds the door, and every raised one has some.

    `entrances` gives the steps read under each entrance door, by the identity of its opening. Steps nobody read stay off the `sidewalk`, given in centimetres from the wall."""

    def room(foot):
        """How deep a landing can be for its steps to end before the sidewalk, in metres."""
        return (yard - 17 * (climb_count(860 - foot) - 1)) / 100 - 0.1

    for o in plan["openings"]:
        if o[0] not in DOORS or o[4] < 630:
            continue
        middle, rise = (o[1] + o[3]) / 2, 860 - o[4]
        out = max(0, face(plan, middle, (o[2] + o[4]) / 2)) / 100
        under = [d for d in plan["decks"] if d[0] < middle < d[1] and abs(d[2] - o[4]) < 40]
        for d in under:
            if d[4] == "low" and out > 0.2 and d[3] < out + 0.4:
                d[3] = round(max(out + 0.5, min(d[3] + out, room(o[4]))), 2)
        if under or id(o) not in entrances or rise <= 15:
            continue
        unread = not entrances[id(o)]
        # People still pass between steps nobody saw and the road.
        limit = min(yard, sidewalk - (PASSAGE if unread else 0))
        end = min(out + (1.05 if rise > 45 else 0.7), room(o[4]) + (limit - yard) / 100)
        cramped = end < out + 0.5
        if unread and rise <= (2 * LEVEL if cramped else LEVEL):
            recess = inset_at(plan, middle, (o[2] + o[4]) / 2)
            if recess:
                recess["bottom"] = 860
            o[4] = 860
            continue
        if cramped:
            continue
        plan["decks"].append([o[1] - 27, o[3] + 27, o[4], round(end, 2), "low"])
        plan.setdefault("approaches", []).append([middle, min(114, o[3] - o[1] + 48), climb_count(rise)])
        if "stepSides" in plan:
            plan["stepSides"].append("front")
        if rise > 45:
            plan["unrailedSteps"] = plan["railFree"] = False
    pace(plan, yard)


def railing(finish):
    """The railing colour, or plain black iron where the reader saw no railing to name."""
    return finish["railing"] if finish["railing"].startswith("#") else "#222224"


def low_finish(finish, wing):
    """The finish of a lower wing, whose roof has an edge of its own."""
    band = {"roof_edge": "sloped_band", "roof_edge_bottom": wing["band_bottom"], "roof_edge_color": wing["band"]}
    return {**finish, **(band if wing.get("band") else {"roof_edge": "plain"})}


def lighter(color):
    """The worn front edge of a step."""
    return "#" + "".join(f"{round(int(color[i:i + 2], 16) * 0.88 + 255 * 0.12):02x}" for i in (1, 3, 5))


def dress(plan, finish, height, surfaces):
    """Add the lower facing, the roof band and the lintels the kit leaves off sliding doors."""
    l, t, r, b = plan["wall"]
    details = plan.setdefault("details", [])
    base = b
    if finish["foundation"] and finish["foundation_top"] is not None:
        base = max(t + 60, min(b, height(finish["foundation_top"])))
        plan["lintelFloor"] = base
    layers = [("lower_wall", base, 0.5), ("foundation", b, 1.2)]
    for part, bottom, z in layers:
        color, edge = finish[part], finish[f"{part}_top"]
        material = surfaces.get(part, "none")
        tile = [] if material == "none" else [house_parts.surface(plan, material)]
        if not color or edge is None:
            continue
        top = max(t + 60, height(edge))
        if top > bottom - 8:
            continue
        gaps = [
            [o[0], o[1], max(top, o[2]), o[3], min(bottom, o[4])]
            for o in holes(plan)
            if o[4] > top + 1 and o[2] < bottom - 1
        ]
        for bay in plan.get("bays", []):
            if "layers" in bay:
                bay["layers"].append([top, bottom, color])
        for start, end, edge, bay in segments(plan):
            high = max(top, edge)
            if high > bottom - 8:
                continue
            own = [[*o[:2], max(high, o[2]), *o[3:]] for o in gaps if start <= (o[1] + o[3]) / 2 < end and o[4] > high + 1]
            lift = bay["projection"] if bay else 0
            if bay and "slant" in bay:
                continue
            for x0, x1, y0, y1 in cells({"wall": [start, high, end, bottom], "openings": own}):
                w, h = (x1 - x0) * 100, (y1 - y0) * 100
                details.append(
                    [200 + (x0 + x1) * 50, 860 - (y0 + y1) * 50, w, h, z + lift, 3, color, *tile]
                )
    if finish["roof_edge"] == "sloped_band":
        bottom = finish["roof_edge_bottom"]
        read = 45 if bottom is None else max(20, height(bottom) - t)
        drop = min(150, read)
        level = [(start, end, edge) for start, end, edge, bay in segments(plan) if not bay or edge <= t and not (bay.get("side") or bay.get("spire") or bay.get("gable"))]
        for start, end, edge in level + [(a, c, top) for a, top, c, _ in over_bays(plan)]:
            own = [o[2] for o in holes(plan) if start <= (o[1] + o[3]) / 2 < end]
            if slates := house_slates.row((start, end, edge), read - (edge - t), b, finish["roof_edge_color"], own):
                plan.setdefault("slates", []).append(slates)
                continue
            fall = max(15, min(drop, min(own, default=b) - edge - 5))
            plan.setdefault("eaves", []).append([start, end, edge, 35, fall, finish["roof_edge_color"]])
    if plan["lintel"]:
        for kind, a, h, c, b in plan["openings"]:
            if kind in ("slider", "side"):
                lift = face(plan, (a + c) / 2, (h + b) / 2)
                details.append([(a + c) / 2, h - 15, c - a + 41, 29, 2 + lift, 10, plan["stone"]])


def edge_band(plan, bottom, color):
    """The measured edge of a roof that is neither a cornice nor sloped: a flat band along the top of every section."""
    drop = bottom - plan["wall"][1]
    for left, right, top, bay in segments(plan):
        heads = [o[2] for o in holes(plan) if left <= (o[1] + o[3]) / 2 < right]
        if drop < BAND or bay and ("slant" in bay or "gable" in bay or top > plan["wall"][1] + drop) or top + drop > min(heads, default=math.inf) - ABOVE_HEADS:
            continue
        plan.setdefault("bands", []).append(dict(left=left, right=right, top=top, bottom=top + drop, color=color))


def upstairs(stairs, balconies, scale):
    """The flights that end on a balcony from which a lower stair leaves, from the lowest up."""

    def below(stair, other):
        """Whether the other stair leaves the balcony on which this one ends."""
        return LEVEL_WITH * scale <= other["level"] - stair["level"] and any(
            abs(b["level"] - other["level"]) < LEVEL_WITH * scale / 2
            and b["left"] - ENDS_ON * scale <= stair["foot_x"] <= b["right"] + ENDS_ON * scale
            for b in balconies
        )

    return sorted((s for s in stairs if any(below(s, t) for t in stairs)), key=lambda s: -s["level"])


def climbs(stairs, scale):
    """The outside stairs that come down to the ground: the first one, and those that start from the same storey."""
    return stairs[:1] + [s for s in stairs[1:] if abs(s["level"] - stairs[0]["level"]) < LEVEL_WITH * scale]


def alike(stair, first, between):
    """A close look at a second stair that only the wide photo shows, in the finish of the first.

    It leaves the end of its balcony, or its front where its head is `between` the ends.
    """
    if not first:
        return None
    course = {"curved": "curve", "turning": "corner"}.get(stair["shape"], "out" if stair["foot_direction"] == "toward_street" else "along")
    side = "right" if stair["foot_x"] > stair["head_x"] else "left"
    return {**first, "foot_x": stair["foot_x"], "course": course, "side": side, "leaves": "front" if between else f"{side}_end", "sure": False}


def meeting(plan, other, yard):
    """Two stairs that turn at the same landing, or that would come down across each other, share their last run."""
    routes = [(s.get("landingFlight") or s.get("flight") or (0, 0, []))[2] for s in (plan, other)]
    if not all(routes):
        return
    (head, foot), (heads, feet) = ((r[0], r[-1]) for r in routes)
    turned = "landingFlight" in plan and "landingFlight" in other
    way = 1 if heads[0] > head[0] else -1
    if turned and abs(foot[0] - feet[0]) < SHARED:
        middle = foot[0]
    elif (feet[0] - foot[0]) * way < ABREAST and (heads[0] - head[0]) * way > 2 * ABREAST:
        middle = round((foot[0] + feet[0]) / 2)
        middle = min(max(middle, min(head[0], heads[0]) + ABREAST), max(head[0], heads[0]) - ABREAST)
    else:
        return
    near = routes[0][1][2] if turned else max(head[2], heads[2])
    out = foot[2]
    if middle != foot[0] or not turned:
        # The run towards the street makes up for a short one along the wall.
        out = max(out, min(yard - 30, near + SLOPE * (foot[1] - head[1]) - abs(middle - head[0])))
    for stair, top, side in ((plan, head, "right" if way > 0 else "left"), (other, heads, "left" if way > 0 else "right")):
        kind = "landingFlight" if "landingFlight" in stair else "flight"
        count, span, _ = stair.pop(kind)
        stair["landingFlight"] = [count, span, [[top[0], top[1], near], [middle, top[1], near], [middle, foot[1], out]]]
        if kind == "flight":
            stair["access"] = side


def bridged(plan, head, level):
    """A landing between two balconies of one height, where a stair comes up in the gap between them."""
    decks = [d for d in plan["decks"] if d[4] in ("plain", "access") and abs(d[2] - level) < 45]
    left = max((d for d in decks if d[1] < head), key=lambda d: d[1], default=None)
    right = min((d for d in decks if d[0] > head), key=lambda d: d[0], default=None)
    if left and right and abs(left[2] - right[2]) < 20 and 95 <= right[0] - left[1] <= GAP:
        right[2] = left[2]
        plan["decks"].append([left[1], right[0], left[2], 0.9, "plain"])
        plan["bridge"] = [left[1], right[0], left[2]]


def before(plan, left, right, level, depth):
    """How far a balcony reaches from the main wall. One that a projecting section would hide stands before it."""
    for bay in plan.get("bays", []):
        held = min(right, bay["right"]) - max(left, bay["left"]) > 0.8 * (right - left)
        if held and level > bay["top"] + 20 and depth * 100 < bay["projection"] + 40:
            return depth + bay["projection"] / 100
    return depth


def draw(house, reading, level=None):
    """Return a kit plan for every wall and the marks the kit could not hold."""
    reading = house_trim.prepared(reading)
    if reading.get("spans"):
        reading = {**reading, "insets": house_spans.recesses(reading)}
    reading = house_turrets.cleared(reading)
    if reading.get("trim"):
        reading = house_trim.with_porch_gables(reading)
    site = reading.get("site")
    trim = reading.get("trim")
    surfaces = reading.get("surfaces", {})
    # Steps and stairs have to land before the road.
    # The viewer draws a front 20 cm before the mapped wall, which brings the road closer.
    yard = min(YARD, max(260, round((house.get("curb") or 9) * 100) - 20))
    if site and trim:
        trim = house_site.angled(site, trim, reading["edges"]["ground"])
    if trim:
        gables = reading.get("gables")
        trim = house_trim.one_peak(trim)
        trim = house_trim.with_gables(trim, reading["edges"], gables, reading["finish"]["wall"]) if gables else house_trim.gabled(trim)
    frame = Frame(house, reading, level)
    reading = on_one_landing(reading, frame.scale)
    frame.ground = door_ground(reading, frame) or frame.ground
    walls = [list(w) for w in house["walls"]]
    walls[0][1] -= frame.extended[0]
    walls[-1][2] += frame.extended[1]
    growth = [*frame.extended, walls[0][0], walls[-1][0]] if any(frame.extended) else [0, 0]
    walls, lower = divided(walls, reading.get("wings", ()), frame.x)
    house = {**house, "walls": walls}
    finish = reading["finish"]
    # Homes under one mapped roof share its height, so the photo decides how high this one is.
    highest = max((frame.y(o["box"][1]) for o in reading["openings"]), default=0)
    top = float(np.clip(frame.y(reading["edges"]["roof"]), max(LOWEST, highest + 0.25), house["height"] + ABOVE - 0.2))
    # A pitched roof and bays are drawn on one plain front, with nothing beside it but strips.
    whole = [w[0] for w in walls if w[0] not in lower]
    whole = [w[0] for w in walls if w[0] in whole and w[2] - w[1] > STRIP] if len(whole) > 1 else whole
    # A gable to the street is part of its wall.
    slope = house_site.roof(site, frame, eyes(house).get("front")) if site and len(whole) == 1 else None
    if slope:
        eave, peak = slope
        gabled = site["roof"]["kind"] == "gable_to_street"
        top = peak if gabled else eave
    if trim and len(walls) - len(lower) > 1 and len(whole) == 1:
        # A strip that stands forward where a section was read is the map's drawing of that section.
        front = next(w for w in walls if w[0] == whole[0])
        ahead = [w for w in walls if w[0] not in {*whole, *lower} and w[3] - front[3] > PROUD]
        trim = {**trim, "projecting": [
            p for p in trim["projecting"] if not any(frame.x(p["left"]) < w[2] and frame.x(p["right"]) > w[1] for w in ahead)
        ]}
    if len({w[0] for w in house["walls"]}) != len(house["walls"]):
        raise ValueError("Repeated wall")

    def low_top(name):
        """The roof of a lower wing, above its own openings and below the main roof."""
        _, a, b, _ = next(w for w in house["walls"] if w[0] == name)
        inside = [frame.y(o["box"][1]) for o in reading["openings"] if a < frame.x((o["box"][0] + o["box"][2]) / 2) < b]
        return float(np.clip(frame.y(lower[name]["top"]), max([LOWEST - 0.4, *(v + 0.2 for v in inside)]), max(top - 0.3, LOWEST - 0.4)))

    plans, marks = {}, {}
    for name, a, b, _ in house["walls"]:
        plans[name] = {
            "wall": [200, 860 - round((low_top(name) if name in lower else top) * 100), 200 + round((b - a) * 100), 860],
            "trim": finish["trim"],
            "iron": railing(finish),
            "stone": "#c8bba6",
            "brick": finish["wall"],
            "door": finish["door"],
            "leaf": finish["door"],
            "openings": [],
            "decks": [],
            "posts": finish["balcony_posts"],
            "plainLintel": True,
            "lintel": finish["stone_lintels"] and not reading.get("detail"),
            "cornice": finish["roof_edge"] == "bracketed_cornice" and name not in lower,
            "corniceColor": finish["roof_edge_color"],
            "cap": reading["trim"]["roofline"]["cap"] if reading.get("trim") else finish["roof_edge_color"],
            "garage": finish["garage"] or finish["door"],
            "mailboxes": False,
            "handrail": railing(finish),
            "surface": surfaces.get("wall", "smooth_brick"),
        }
        marks[name] = []

    def local(name, x):
        a = next(w[1] for w in house["walls"] if w[0] == name)
        return round(200 + (behind(house, frame, name, x) - a) * 100)

    def height(px):
        return 860 - round(frame.y(px) * 100)

    def eye_at(name):
        """The front camera, in metres from the left end of one wall."""
        eye = eyes(house).get("front")
        start = next(w[1] for w in house["walls"] if w[0] == name)
        return eye and {
            "x": (eye["x_left"] - frame.start) * frame.stretch - start, "z": eye["z"], "h": eye["h"]
        }

    if slope:
        name, plan = whole[0], plans[whole[0]]
        for strip in plans.keys() - {name, *lower}:
            plans[strip]["wall"][1], plans[strip]["cornice"] = 860 - round(eave * 100), False
        l, _, r, _ = plan["wall"]
        look = site["roof"]
        plan["roof"] = dict(
            kind=look["kind"], rise=round((peak - eave) * 100), overhang=round(min(1, max(0.15, look["overhang_m"])) * 100),
            color=look["color"], trim=look["trim"],
        )
        if gabled:
            middle = (l + r) / 2 if look["peak_x"] is None else local(name, frame.x(look["peak_x"]))
            middle = round(min(r - 100, max(l + 100, middle)))
            plan["roof"]["peak"] = middle
            plan["gable"] = dict(left=l, right=r, peak=middle, eave=860 - round(eave * 100), top=plan["wall"][1])
        # The slopes take the place of any roof line read on the parapet.
        finish = {**finish, "roof_edge": "plain"}
        plan["cornice"] = False
        if trim:
            trim = {
                **trim, "roofline": {**trim["roofline"], "raised": [], "piers": []},
                "covers": [c for c in trim["covers"] if c["over"] != "roof_edge"],
            }

    levels = {("deck", i): height(b["level"]) for i, b in enumerate(reading["balconies"])}
    for o in reading["openings"]:
        levels["head", o["id"]] = height(o["box"][1])
        levels["sill", o["id"]] = height(o["box"][3])
    heads = snapped({k: v for k, v in levels.items() if k[0] == "head"}, 12)
    feet = snapped({k: v for k, v in levels.items() if k[0] != "head"}, 14)
    where, floors, sunk = {}, {}, {}
    under = [(b["left"], b["right"], feet["deck", i], HIDDEN) for i, b in enumerate(reading["balconies"])]
    under += [(n["left"], n["right"], height(n["bottom"]), height(n["bottom"]) - height(n["top"])) for n in reading.get("insets", []) if n["depth_m"] >= house_inset.SHALLOWEST]
    wells, cut = below_yard(reading, frame), wickets(reading)
    for o in reading["openings"]:
        l, t, r, b = o["box"]
        name = owner(house, frame, frame.x((l + r) / 2))
        where[o["id"]] = name
        kind = KINDS[o["kind"]]
        foot = min(860, feet["sill", o["id"]])
        if kind == "garage":
            floors[o["id"]] = min(SUNKEN, height(b) - 860)
        if kind == "garage" or (kind in DOORS and foot > 845):
            foot = 860
        head = heads["head", o["id"]]
        kind, foot = part_seen(o, kind, head, foot, under)
        if o["id"] in wells and kind in DOORS:
            # Fitted by what shows above the yard, which may be less than a door needs.
            sunk[o["id"]] = kind
            kind, head, foot = "sash", min(head, 860 - SHOWN), 860
        elif o["floor"] == 0:
            above = [levels["sill", v["id"]] for v in reading["openings"] if v["floor"] > 0 and v["box"][0] < r and v["box"][2] > l]
            above += [height(v["level"]) for v in reading["balconies"] if v["left"] < r and v["right"] > l]
            raised = low_door(head, height(b), max(above, default=0), height(reading["edges"]["ground"]))
            if kind in DOORS and raised and not too_small([kind, local(name, frame.x(l)), raised, local(name, frame.x(r)), 860]):
                head, foot = raised, 860
            else:
                kind, head, foot = basement(kind, head, foot, height(b))
        box = [kind, local(name, frame.x(l)), head, local(name, frame.x(r)), foot]
        if o["id"] in cut:
            plans[name].setdefault("wickets", []).append([*box[1:]])
            continue
        marks[name].append((o["id"], box))
    dropped = []
    placed = {}
    for name, plan in plans.items():
        l, t, r, b = plan["wall"]
        sections = [(l, r, t)]
        if trim and [name] == whole:
            found = house_trim.bays(plan, trim, lambda px: local(name, frame.x(px)), height, marks[name], eye_at(name))
            if found:
                for bay in found:
                    middle = (bay["left"] + bay["right"]) / 2
                    shape = next(
                        (
                            a
                            for a in trim["projecting"]
                            if "side" in a and local(name, frame.x(a["left"])) < middle < local(name, frame.x(a["right"]))
                        ),
                        None,
                    )
                    if shape:
                        bay.update(house_site.side(bay, shape, 100 / frame.scale))
                    if shape and shape.get("layered"):
                        bay["layers"] = []
                    if shape and shape.get("round"):
                        bay["breaks"] = breaks(bay, [o for _, o in marks[name]])
                plan["bays"] = found
                sections = [part[:3] for part in segments(plan)]
                for turned in slants(plan):
                    for _, o in marks[name]:
                        if holds((turned.left, turned.top, turned.right, b), o, t):
                            wide = min((o[3] - o[1]) * turned.widened((o[1] + o[3]) / 2, eye_at(name)), turned.right - turned.left - 8)
                            middle = (o[1] + o[3]) / 2
                            o[1], o[3] = middle - wide / 2, middle + wide / 2
        # The main wall over a low bay holds its own windows.
        sections = [(start, top, end, b) for start, end, top in sections] + over_bays(plan)
        kept = []
        for part in sections:
            inside = [m for m in marks[name] if holds(part, m[1], t)]
            if len(sections) == 1:
                inside = marks[name]
            turn = next((s.length / (s.right - s.left) for s in slants(plan) if (s.left, s.right) == (part[0], part[2])), 1)
            fits, lost = fitted(inside, part, turn)
            kept += fits
            dropped += lost
        plan["openings"] = [o for _, o in kept]
        plan["garageFloors"] = [
            [o[1], o[3], floors[key]] for key, o in kept if floors.get(key, 0) >= 15
        ]
        for key, o in kept:
            if key in sunk:
                o[0] = sunk[key]
                plan.setdefault("wells", []).append([o[1], o[3], max(STEP_DOWN, DOOR - (860 - o[2]))])
        placed.update(dict(kept))
        for part in sections:
            list(cells({"wall": part, "openings": [o for o in plan["openings"] if holds(part, o, t)]}))

    measured = {}
    for i, b in enumerate(reading["balconies"]):
        measured[i] = depth(b["front_corners"], eyes(house), frame)
        name = owner(house, frame, frame.x((b["left"] + b["right"]) / 2))
        a, c = local(name, frame.x(b["left"])), local(name, frame.x(b["right"]))
        level = min(858, feet["deck", i])
        # Each wall has its own horizontal origin.
        on = {
            key: o
            for key, o in placed.items()
            if where[key] == name and o[0] in DOORS and abs(o[4] - level) < 30 and a - 20 <= (o[1] + o[3]) / 2 <= c + 20
        }
        ground = b["raised_patio"] or level > 860 - 190
        if any(s["door"] in on for s in reading["entrance_steps"]) or c - a < 50:
            continue
        for o in on.values():
            o[4] = level
        deck = [a, c, level, before(plans[name], a, c, level, measured[i] or DEPTH), "plain"]
        plans[name]["decks"].append(deck)
        if ground:
            plans[name].setdefault("patios", []).append(deck)

    # A door standing on the top of a bay may have moved to the level of its balcony.
    for plan in plans.values():
        for bay in plan.get("bays", []):
            over = [o[4] for o in plan["openings"] if bay["left"] <= (o[1] + o[3]) / 2 < bay["right"] and (o[2] + o[4]) / 2 < bay["top"]]
            bay["top"] = max([bay["top"], *over])

    outside = [
        s for s in reading["upper_stairs"]
        if not house_inset.indoors(s, reading.get("insets", []), reading["balconies"], frame.scale)
    ]
    higher = upstairs(outside, reading["balconies"], frame.scale)
    outside = [s for s in outside if s not in higher]
    for name, plan in plans.items():
        found = [
            n for n in reading.get("insets", []) if owner(house, frame, frame.x((n["left"] + n["right"]) / 2)) == name
        ]
        found = [{**n, "depth_m": n["depth_m"] - mapped_depth(house, frame, name, n)} for n in found]
        stairs = [height(s["level"]) for s in climbs(outside, frame.scale)]
        house_inset.fit(plan, found, lambda px, n=name: local(n, frame.x(px)), height, eye_at(name), stairs, fitted)
        if plan.get("insets"):
            kept = [id(o) for o in plan["openings"]]
            lost = [k for k, o in placed.items() if where[k] == name and id(o) not in kept]
            dropped += lost
            placed = {k: o for k, o in placed.items() if k not in lost}

    entries = {name: [] for name in plans}
    for s in reading["entrance_steps"]:
        o = placed.get(s["door"])
        if o is None or s["risers"] < 1 or o[4] > 852:
            continue
        name = where[s["door"]]
        plan = plans[name]
        a, b = o[1] - 27, o[3] + 27
        if s["landing_left"] is not None and s["landing_right"] is not None:
            a = min(a, local(name, frame.x(s["landing_left"])))
            b = max(b, local(name, frame.x(s["landing_right"])))
        middle = (o[1] + o[3]) / 2
        foot = middle if s["steps_x"] is None else local(name, frame.x(s["steps_x"]))
        close = reading.get("steps", {}).get(s["door"], {"kind": "hidden"})
        if close["kind"] == "shared":
            close = next((v for v in reading["steps"].values() if v["kind"] == "steps" and overlap(v, close)), close)
        out = 1.05 if s["risers"] >= 3 else 0.7
        span = None
        if close["kind"] in ("steps", "shared") and close["right"] - close["left"] > 0:
            # The top step stands at the front of the landing, nearer the camera than the wall.
            ends = [nearer(local(name, frame.x(close[k])), out * 100, eye_at(name)) for k in ("left", "right")]
            if NARROWEST <= ends[1] - ends[0] <= (GRANDEST if close.get("sure") else WIDEST):
                span, foot = ends[1] - ends[0], sum(ends) / 2
                a, b = min(a, ends[0]), max(b, ends[1])
        a, b = min(a, foot - 45), max(b, foot + 45)
        shared = next(
            (d for d in plan["decks"] if d[4] == "low" and abs(d[2] - o[4]) < 12 and d[0] < middle < d[1]),
            None,
        )
        if shared:
            leaves = {v["door"]: v["leaves"] for v in site["steps"]} if site else {}
            other = next(k for k, d in zip(entries[name], (d for d in plan["decks"] if d[4] == "low")) if d is shared)
            if {leaves.get(other), leaves.get(s["door"])} == {"left", "right"}:
                at = sum(placed[k][i] for k in (other, s["door"]) for i in (1, 3)) / 4
                both_ends(plan, shared, round(at), leaves[s["door"]], entries[name], s["door"])
            elif span:
                part_landing(plan, shared, foot, span, entries[name], s["door"])
            continue
        aside = site and any(v["door"] == s["door"] and v["leaves"] != "front" for v in site["steps"])
        plan["decks"].append([a, b, o[4], 1.2 if aside else out, "low"])
        entries[name].append(s["door"])
        rise = 860 - o[4]
        risers = [n for n in (round(close.get("risers", 0)), s["risers"]) if n and 12 <= rise / n <= 25]
        count = risers[0] if risers else climb_count(rise)
        plan.setdefault("approaches", []).append(
            [foot, min(span or 114, 2 * min(foot - a, b - foot) - (0 if span else 6)), count]
        )
    risers = max((s["risers"] for s in reading["entrance_steps"]), default=0)
    # The landing and step rails share one setting across the front. A hidden
    # flight or a tall stoop keeps the rise-based rule for the whole group.
    steps = [reading.get("steps", {}).get(s["door"], {}) for s in reading["entrance_steps"] if s["risers"] >= 2]
    bare = (
        risers <= 3
        and (reading.get("detail") or {}).get("ironwork", {}).get("style") == "none"
        and all(s.get("kind") == "steps" and s.get("sure") and 1 < s["risers"] <= 3 for s in steps)
    )
    for name, plan in plans.items():
        pace(plan, yard)
        plan["railFree"] = bare or risers < 2
        plan["unrailedSteps"] = bare or risers <= 2
        # The kit pairs approaches with low landings in order.
        plan["decks"].sort(key=lambda d: d[4] == "low")

        under = [d for d in plan["decks"] if d[4] == "low"]
        plan["open"] = finish["open_steps"] or any(
            o[0] == "garage" and o[1] < d[1] and o[3] > d[0] and d[2] < o[2] + 60
            for o in plan["openings"]
            for d in under
        )
        if site:
            house_site.steps(plan, site, entries[name])
        if plan["open"]:
            # Open steps are the metal or wood of the stair above them. Only solid ones are concrete.
            plan["tread"] = (reading.get("stairs") or {}).get("treads") or PLANK
            plan["nosing"] = lighter(plan["tread"])
        dress(plan, low_finish(finish, lower[name]) if name in lower else finish, height, surfaces)

    closer = [reading.get("stairs"), *reading.get("other_stairs", ())]
    # From the top down, so that a balcony on which one flight lands keeps its depth where the next one leaves.
    joins, landed = [], {}
    for s in reversed(higher):
        name = owner(house, frame, frame.x(s["head_x"]))
        plan, level = plans[name], height(s["level"])
        head, foot = (local(name, frame.x(s[k])) for k in ("head_x", "foot_x"))
        decks = sorted((d for d in plan["decks"] if d[4] in ("plain", "access")), key=lambda d: d[2])
        over = next((d for d in decks if abs(d[2] - level) <= 45), None)
        under_it = next((d for d in decks if over and d[2] - over[2] >= house_climb.STOREY[0] and d[0] - 50 <= foot <= d[1] + 50), None)
        joined = under_it and house_climb.between(over, under_it, min(max(head, over[0]), over[1]), 1 if foot >= head else -1, yard, landed.get(id(over), house_climb.SHALLOW))
        if joined:
            landed[id(under_it)] = under_it[3] * 100
            joins.insert(0, (name, over, joined))
    left, yields = [], house.get("yields", {})
    for i, s in enumerate(climbs(outside, frame.scale)):
        level = height(s["level"])
        close = closer[i] if i < len(closer) else None
        if (close["course"] == "out" if close else s["shape"] == "straight" and s.get("foot_direction") == "toward_street"):
            name = owner(house, frame, frame.x(s["head_x"]))
            bridged(plans[name], local(name, frame.x(s["head_x"])), level)

        def aside(name, deck):
            head = local(name, frame.x(s["head_x"]))
            return max(deck[0] - head, head - deck[1], 0)

        def start_on(name, deck):
            return min(deck[1] - 45, max(deck[0] + 45, local(name, frame.x(s["head_x"]))))

        def taken(name, deck):
            """Whether another stair already leaves this balcony where this one does."""
            return any(d is deck and abs(start_on(name, deck) - x) < APART for d, x in left)

        landings = [
            (abs(d[2] - level) > 45, aside(name, d), abs(d[2] - level), name, d)
            for name, plan in plans.items()
            for d in plan["decks"]
            if d[4] in ("plain", "access") and d[2] < 860 - 190 and not taken(name, d)
        ]
        if not landings:
            dropped.append("second stair" if i else "upper stair")
            continue
        _, _, gap, name, landing = min(landings, key=lambda v: v[:3])
        if gap > 45 or landing[1] - landing[0] < 95:
            dropped.append("second stair" if i else "upper stair")
            continue
        level = landing[2]
        landing[3] = max(landing[3], 0.9)
        out = landing[3] * 100
        # The stair may climb to a door just beside the balcony. The landing then reaches that door.
        head = local(name, frame.x(s["head_x"]))
        for key, o in placed.items():
            apart = max(landing[0] - o[3], o[1] - landing[1])
            if where[key] == name and o[0] in DOORS and abs(o[4] - level) < 30 and o[1] - 20 < head < o[3] + 20 and apart < SHARED:
                landing[0], landing[1] = min(landing[0], o[1]), max(landing[1], o[3])
                o[4] = level
        start = start_on(name, landing)
        left.append((landing, start))
        end = max(out + 60, min(out + 275, yard - 20))
        seen, eye = local(name, frame.x(s["foot_x"])), eye_at(name)
        landing[4] = "access"
        # A second stair may start from a balcony of another wall, or share the one of the first.
        plan = stair = plans[name]
        if "accessDeck" in plan:
            stair = {}
            plan.setdefault("otherStairs", []).append(stair)
        stair["accessDeck"] = landing[:3]
        next_door = yields.get(next(n for n, v in enumerate(reading["upper_stairs"]) if v is s))
        if next_door:
            # The home next door draws this stair. The balcony reaches the lot line and stands open there.
            l, _, r, _ = plans[name]["wall"]
            if next_door == "left" and landing[0] - l < SHARED:
                landing[0] = min(landing[0], l)
            elif next_door == "right" and r - landing[1] < SHARED:
                landing[1] = max(landing[1], r)
            stair["accessDeck"], stair["access"] = landing[:3], next_door
            continue
        close = closer[i] if i < len(closer) else alike(s, closer[0], min(start - landing[0], landing[1] - start) > APART)
        if close:
            wall = next(w for w in house["walls"] if w[0] == name)
            climbed = house_climb.climb(
                landing, start, close, *house_climb.footing(close, frame, eyes(house).get("front"), wall),
                yard, house_climb.free(house["walls"], wall), lots=house_climb.lines(house, wall),
            )
            if climbed:
                stair.update(climbed)
                if stair is not plan:
                    meeting(plan, stair, yard)
                plan["stair"] = [close["treads"], close["closed"], close.get("rails") or railing(finish)]
                continue
        swept = s["shape"] == "curved" and s["foot_direction"] == "toward_street" and sweeping(landing, seen, eye, yard)
        if swept:
            stair["access"], stair["flight"] = swept
            continue
        foot = nearer(seen, end, eye)
        turned = s["shape"] == "turning" and turning(landing, start, foot, s["foot_direction"], yard)
        if turned:
            stair["access"], stair["landingFlight"] = turned
            continue
        stair["access"] = [start - 45, start + 45]
        middle = {"straight": (start + foot) / 2, "curved": start + 0.75 * (foot - start)}.get(
            s["shape"], foot
        )
        stair["flight"] = [
            max(6, round((860 - level) / 18)),
            90,
            [[start, level, out], [round(middle), (level + 860) // 2, (out + end) / 2], [foot, 860, end]],
        ]
    for name, upper, joined in joins:
        plan = plans[name]
        # The drawing lists the stair to the ground first, so without one these flights lead nowhere.
        if "accessDeck" in plan:
            upper[4] = "access"
            plan.setdefault("otherStairs", []).append({"accessDeck": upper[:3], **joined})
    if trim:
        for name, plan in plans.items():

            def here(px, n=name):
                return owner(house, frame, frame.x(px)) == n

            own = {k: o for k, o in placed.items() if where[k] == name}
            seen = house_trim.on_wall(trim, here)
            if name in lower:
                seen = {**seen, "roofline": {**seen["roofline"], "raised": [], "piers": []}}
            house_trim.fit(plan, seen, lambda px, n=name: local(n, frame.x(px)), height, eye_at(name), own)
    if finish["roof_edge"] == "plain" and finish["roof_edge_bottom"] is not None:
        for name, plan in plans.items():
            covered = any(c["y"] < height(finish["roof_edge_bottom"]) + BAND for c in plan.get("covers", []))
            if name not in lower and not covered:
                edge_band(plan, height(finish["roof_edge_bottom"]), finish["roof_edge_color"])
    if site:
        for name, plan in plans.items():

            def on(px, n=name):
                return owner(house, frame, frame.x(px)) == n

            house_site.fit(plan, site, lambda px, n=name: local(n, frame.x(px)), height, eye_at(name), on)
    if reading.get("parts"):
        for name, plan in plans.items():

            def mine(px, n=name):
                return owner(house, frame, frame.x(px)) == n

            own = {k: o for k, o in placed.items() if where[k] == name}
            house_parts.fit(plan, reading["parts"], lambda px, n=name: local(n, frame.x(px)), height, eye_at(name), own, mine)
    if reading.get("turrets") or reading.get("peaks"):
        for name, plan in plans.items():

            def theirs(px, n=name):
                return owner(house, frame, frame.x(px)) == n

            house_turrets.fit(plan, reading, lambda px, n=name: local(n, frame.x(px)), height, eye_at(name), theirs)
    if reading.get("detail"):
        for name, plan in plans.items():

            def its(px, n=name):
                return owner(house, frame, frame.x(px)) == n

            own = {k: o for k, o in placed.items() if where[k] == name}
            house_craft.fit(plan, reading["detail"], lambda px, n=name: local(n, frame.x(px)), height, own, its, reading.get("doors", ()))
    counts = {s["door"]: s["risers"] for s in reading["entrance_steps"]}
    entrances = {
        id(placed[o["id"]]): counts.get(o["id"], 0)
        for o in reading["openings"]
        if o["id"] in placed and (o["role"] == "entrance" or o["id"] in counts)
    }
    for plan in plans.values():
        meet_doors(plan, yard, entrances, (house.get("curb") or 9) * 100 - 30)
        house_parts.carry(plan)
    spare = {o["id"] for o in reading["openings"] if o.get("spare")}
    return plans, {"dropped": [k for k in dropped if k not in spare], "depths": measured, "shift": frame.start, "stretch": frame.wider, "aside": frame.aside, "ends": frame.ends, "severed": severed(house, reading, frame), "marked": marked(house, reading), "lane": house["scale"] / frame.scale, "usual": house.get("usual", 1), "extended": growth, "walls": house["walls"], "wings": list(lower)}


# Most of a sidewalk lies between the yard and the curb, and no stair lands on it.
WALK = 150


def nearer(x, z, eye):
    """Where a mark seen at `x` on the wall stands when it is `z` centimetres before the wall."""
    if not eye:
        return x
    middle = 200 + 100 * eye["x"]
    return middle + (x - middle) * max(0.4, 1 - z / 100 / eye["z"])


def sweeping(landing, seen, eye, yard=YARD):
    """A stair that leaves the end of a balcony along the wall and bends down to the street.

    Returns the open end of the balcony and the stair for `flight`, or None where it does not fit.
    """
    a, b, level, depth, _ = landing
    # These iron stairs are steep: about 20 cm up for every 20 cm along.
    count = max(6, round((860 - level) / 20))
    way = 1 if seen >= (a + b) / 2 else -1
    edge, z = (b if way > 0 else a), max(45, depth * 100 - 45)
    # The foot stays off the sidewalk unless the stair would then be a ladder. A foot cut off by the
    # edge of the photo reads too near the balcony, so as a last resort the bend widens to fit.
    tries = [(yard - WALK - z, 60)] + [(yard - 30 - z, wide) for wide in range(60, 261, 20)]
    for room, least in tries:
        ahead = min(150, room)
        # The farther the foot stands from the wall, the closer it is to the balcony than it looks.
        for _ in range(6):
            aside = max(least, (nearer(seen, z + ahead, eye) - edge) * way)
            ahead = min(room, max(90, count * 25 - aside))
        if ahead < 90:
            continue
        turns = [math.pi / 2 * i / 6 for i in range(7)]
        line = [(edge + way * aside * math.sin(t), z + ahead * (1 - math.cos(t))) for t in turns]
        run = [0]
        for p, q in zip(line, line[1:]):
            run.append(run[-1] + math.dist(p, q))
        if run[-1] >= count * 13:
            break
    else:
        return None
    route = [[round(x, 1), round(level + (860 - level) * d / run[-1], 1), round(v, 1)] for (x, v), d in zip(line, run)]
    return ("right" if way > 0 else "left"), [count, 80, route]


def turning(landing, start, foot, direction, yard=YARD):
    """A stair of two runs with a square landing between them, or None where it does not fit.

    Returns the open part of the balcony railing and the stair for `landing_flight`.
    """
    a, b, level, depth, _ = landing
    span, count = 90, max(6, round((860 - level) / 18))
    way = 1 if foot >= (a + b) / 2 else -1
    if direction == "toward_street":
        # Along the wall from the end of the balcony, then down to the street.
        edge, z = (b if way > 0 else a), max(45, depth * 100 - 45)
        upper = abs(foot - edge) - span / 2
        if (foot - edge) * way < span or upper < 30:
            return None
        rest = count - max(1, round(upper / 25))
        lower = min(yard - 40 - z - span / 2, rest * 25)
        if rest < 2 or lower < rest * 17:
            return None
        return ("right" if way > 0 else "left"), [count, span, [[edge, level, z], [foot, level, z], [foot, 860, z + span / 2 + lower]]]
    # Out from the front of the balcony, then along the house.
    way = 1 if direction == "right" else -1
    z = depth * 100 + 75 + span / 2
    if (foot - start) * way < 150 or z > yard - 60:
        return None
    return [start - 45, start + 45], [count, span, [[start, level, depth * 100], [start, level, z], [foot, 860, z]]]


def upper_balconies(plan):
    """Drawing without ground-floor patios, which the photo counts leave out."""
    patios = plan.get("patios", [])
    return {**plan, "decks": [d for d in plan["decks"] if d not in patios]}
