"""Reusable façade parts found across Villeray, each set by its own dimensions.

Plans use centimetres: x to the right, y down with the ground at 860, z towards the street.
A part reads one optional key of the plan and draws through `box` and `rod`.
"""

import math
from itertools import pairwise

from neighbourhood import house_craft, house_parts, house_roofs, house_slates, house_spans, house_turrets

WALL = 0.29
RISEN = 1.6
DARK = "#2b2a28"
COVERS = ("flat", "sloped", "curved", "gable")
SHAPES = ("flat", "arch", "peak")
OUTLINES = (*SHAPES, "scroll")
STEEP = 0.9  # the most a peak over a roof band rises for each part of its width
REACHES = 40  # a bay that ends this close below the roof line, in centimetres, carries the cornice
HEADS = ("flat_stone", "keystone_and_ends", "raised_centre", "brick_arch", "frame")
STEP_SIDES = ("front", "left", "right")
SKIRTS = ("solid", "open", "lattice")
YARDS = ("iron_fence", "picket_fence", "chain_link", "low_wall", "hedge")
GUARDS = ("pickets", "bellied", "solid", "glass")
MOTIFS = ("diamond", "square", "cross")


def shade(color, factor):
    parts = [int(color[i : i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{max(0, min(255, round(v * factor))):02x}" for v in parts)


def forward(eye, x, y, depth):
    """Where a point really is when it stands `depth` metres in front of the photographed wall."""
    if not eye:
        return x, y
    share = (eye["z"] - depth) / eye["z"]
    return eye["x"] + (x - eye["x"]) * share, eye["h"] + (y - eye["h"]) * share


def bay_at(plan, x, y):
    """The projecting section of wall that holds a mark, if any."""
    return next((b for b in plan.get("bays", []) if b["left"] <= x <= b["right"] and not above(b, y)), None)


def above(bay, y):
    """Whether a mark lies on the main wall over a projecting section."""
    return y < bay["top"]


def over_bays(plan):
    """The main wall over each section that stops below the roof, as [left, top, right, bottom]."""
    top = plan["wall"][1]
    return [[b["left"], top, b["right"], b["top"]] for b in plan.get("bays", []) if b["top"] > top]


def ways(plan, left, right, level):
    """Where stairs leave one balcony: its `left` or `right` end, or a stretch of its front rail."""
    if "accessDeck" not in plan:
        return [plan["access"]] if plan.get("access") else []
    return [s["access"] for s in (plan, *plan.get("otherStairs", ())) if s.get("accessDeck") == [left, right, level]]


def on_section(openings, left, right, bay=None):
    """The openings of one section of the front, without those on the wall over a bay."""
    return [
        o
        for o in openings
        if left <= (o[1] + o[3]) / 2 < right and not (bay and above(bay, (o[2] + o[4]) / 2))
    ]


def inset_at(plan, x, y):
    """The recess in the wall that holds a mark, if any."""
    return next(
        (n for n in plan.get("insets", []) if n["left"] <= x <= n["right"] and n["top"] <= y <= n["bottom"]),
        None,
    )


def face(plan, x, y):
    """How far the wall behind a mark stands in front of the main wall, in centimetres."""
    bay, inset = bay_at(plan, x, y), inset_at(plan, x, y)
    return (bay["projection"] if bay else 0) - (inset["depth"] if inset else 0) + house_slates.lift(plan, x, y)


def facing(plan, x, y):
    """The colour of the wall at a spot."""
    zones = [z for z in plan.get("zones", []) if z["box"][0] <= x <= z["box"][2] and z["box"][1] <= y <= z["box"][3]]
    return zones[-1]["color"] if zones else (bay_at(plan, x, y) or {}).get("color", plan["brick"])


def holes(plan):
    """What interrupts the front plane: its own openings, and each recess as one opening."""
    own = [o for o in plan["openings"] if not inset_at(plan, (o[1] + o[3]) / 2, (o[2] + o[4]) / 2)]
    return own + [["inset", n["left"], n["top"], n["right"], n["bottom"]] for n in plan.get("insets", [])]


def openings_in_metres(plan):
    """Every recess as [left, right, bottom, top, depth]."""
    return [
        [(n["left"] - 200) / 100, (n["right"] - 200) / 100, (860 - n["bottom"]) / 100, (860 - n["top"]) / 100, n["depth"] / 100]
        for n in plan["insets"]
    ]


def front_gaps(plan):
    """Where flat facings cannot go: openings, recesses and walls that turn away."""
    turned = slants(plan)
    own = [o for o in holes(plan) if not slant_at(plan, (o[1] + o[3]) / 2, (o[2] + o[4]) / 2)]
    low = plan["wall"][1]
    return own + [["turned", s.left, s.top if s.top > low else -2000, s.right, 860] for s in turned]


def recesses(plan, box, rail):
    """Line every recess with a back wall, sides, a ceiling and a floor, and close its front."""
    for n in plan.get("insets", []):
        l, r, t, b, deep = (n[k] for k in ("left", "right", "top", "bottom", "depth"))
        if r <= l or b <= t or deep < 30:
            raise ValueError("Invalid recess")
        out = face(plan, (l + r) / 2, t - 1)
        start = -WALL * 100
        middle, run = out + (start - deep) / 2, deep + start + 12
        # The lining sits outside the opening, so it never shows from the front.
        for x in (l - 4, r + 4):
            box(x, (t + b) / 2, middle, 8, b - t + 16, max(8, run), shade(n["color"], 0.94))
        box((l + r) / 2, t - 4, middle, r - l, 8, max(8, run), n["ceiling"])
        box((l + r) / 2, b + 4, out - deep / 2 - 1, r - l, 8, deep, shade(n["ceiling"], 0.78))
        if n["guard"]:
            color = plan.get("guard", plan["iron"])
            rail((l, b, out - 6), (r, b, out - 6), plan.get("railHeight", 95), color, guard=plan.get("guardStyle"))


def segments(plan):
    """Split the front into the main wall and its projecting sections, left to right.

    A bay with angled sides gives three pieces. Its outer two carry the side in `slant`. A round bay gives a
    flat piece for each of its `breaks`, whose `slant` holds how far its two ends stand before the wall.
    """
    l, t, r, _ = plan["wall"]
    bays = sorted(plan.get("bays", []), key=lambda b: b["left"])
    edges = [l] + [v for b in bays for v in (b["left"], b["right"])] + [r]
    if any(b < a for a, b in pairwise(edges)) or any(b["projection"] <= 0 for b in bays):
        raise ValueError("Invalid projecting section")
    starts = {b["left"]: b for b in bays}
    for a, b in pairwise(edges):
        if b > a:
            bay = starts.get(a)
            if bay and "breaks" in bay:
                for (x0, z0), (x1, z1) in pairwise(bow(bay)):
                    yield x0, x1, bay["top"], {**bay, "slant": (z0, z1)}
                continue
            side = bay.get("side", 0) if bay else 0
            if not side:
                yield a, b, bay["top"] if bay else t, bay
                continue
            if not 0 < 2 * side < b - a:
                raise ValueError("Invalid angled bay")
            yield a, a + side, bay["top"], {**bay, "slant": "left"}
            yield a + side, b - side, bay["top"], bay
            yield b - side, b, bay["top"], {**bay, "slant": "right"}


def bow(bay):
    """The points of a round bay as (across, out), at its ends and at each of its breaks."""
    l, r, out = bay["left"], bay["right"], bay["projection"]
    middle, half = (l + r) / 2, (r - l) / 2
    if out >= half:
        return [(x, out * math.sqrt(max(0, 1 - ((x - middle) / half) ** 2))) for x in (l, *bay["breaks"], r)]
    radius = (half**2 + out**2) / (2 * out)
    return [(x, max(0, math.sqrt(radius**2 - (x - middle) ** 2) - radius + out)) for x in (l, *bay["breaks"], r)]


PIECES = 5  # the flat pieces of a round bay
LEAST = 18  # and the least one of them measures along the front, in centimetres


def breaks(bay, openings):
    """Where the flat pieces of a round bay meet, moved off any opening that they would cut."""
    l, r = bay["left"], bay["right"]
    own = [o for o in openings if l < (o[1] + o[3]) / 2 < r]
    middle = (l + r) / 2
    count = PIECES if any(o[1] < middle < o[3] for o in own) or not own else PIECES - 1
    found = []
    for i in range(1, count):
        x = middle - (r - l) / 2 * math.cos(math.pi * i / count)
        for _ in own:
            hit = next((o for o in own if o[1] - 4 < x < o[3] + 4), None)
            if not hit:
                break
            x = hit[1] - 5 if x < (hit[1] + hit[3]) / 2 else hit[3] + 5
        if not any(o[1] < x < o[3] for o in own) and x - (found[-1] if found else l) >= LEAST and r - x >= LEAST:
            found.append(round(x))
    return found


def ring(bay, back):
    """The outline of a bay from above as (across, out), closed `back` behind the wall."""
    l, r, side = bay["left"], bay["right"], bay.get("side", 0)
    front = bow(bay) if "breaks" in bay else [(l, 0), (l + side, bay["projection"]), (r - side, bay["projection"]), (r, 0)]
    return [(l, back), *front, (r, back)] if side else [(l, back), *front[1:3], (r, back)]


class Turned:
    """A wall seen at an angle: maps marks measured along the front onto the slanted face."""

    def __init__(self, left, right, bay):
        self.left, self.right, self.top = left, right, bay["top"]
        out = bay["projection"]
        near, far = {"left": (0, out), "right": (out, 0)}.get(bay["slant"], bay["slant"])
        rise = far - near
        self.start = (left, near)
        self.length = math.hypot(right - left, rise)
        self.along = ((right - left) / self.length, rise / self.length)
        # The outward side of the wall, a quarter turn towards the street.
        self.out = (-self.along[1], self.along[0])
        self.yaw = -math.atan2(rise, right - left)

    def widened(self, x, eye):
        """How much wider a mark around `x` is along the front than a photo from `eye` shows it.

        Edge-on, a side wall looks narrower than it is. One that faces the camera looks wider.
        """
        if not eye:
            return 1
        slope = self.along[1] / self.along[0]
        depth = (self.start[1] + (x - self.left) * slope) / 100
        away = (x - 200) / 100 - eye["x"]
        return (1 - depth / eye["z"]) / max(1 / 3, 1 + away * slope / eye["z"])

    def spread(self, x):
        return (x - self.left) * self.length / (self.right - self.left)

    def place(self, along, out):
        return tuple(self.start[i] + self.along[i] * along + self.out[i] * out for i in (0, 1))


def slants(plan):
    return [Turned(a, b, bay) for a, b, _, bay in segments(plan) if bay and "slant" in bay]


def slant_at(plan, x, y):
    return next((s for s in slants(plan) if s.left <= x < s.right and y >= s.top), None)


def crowned(plan):
    """The stretches of a cornice along the roof line and round the bays that reach it.

    Each is (left, right, top, projection, turned wall). A turned stretch is measured along its own wall.
    """
    l, t, r, _ = plan["wall"]
    start = l
    for a, b, top, bay in segments(plan):
        if not bay or top > t + REACHES or "gable" in bay:
            continue
        if a > start:
            yield start, a, t, 0, None
        if "slant" in bay:
            side = Turned(a, b, bay)
            yield 200, 200 + side.length, top, 0, side
        else:
            yield a, b, top, bay["projection"], None
        start = b
    if r > start:
        yield start, r, t, 0, None


def cut(rect, zones):
    """Divide a wall rectangle along zones, as (rect, (colour, material) or None). The last one wins."""
    pieces = [(rect, None)]
    for zone in zones:
        l, t, r, b = zone["box"]
        result = []
        for (x0, y0, x1, y1), tint in pieces:
            a, c, d, e = max(x0, l), max(y0, t), min(x1, r), min(y1, b)
            if a >= d or c >= e:
                result.append(((x0, y0, x1, y1), tint))
                continue
            for part in ((x0, y0, x1, c), (x0, e, x1, y1), (x0, c, a, e), (d, c, x1, e)):
                if part[0] < part[2] and part[1] < part[3]:
                    result.append((part, tint))
            result.append(((a, c, d, e), (zone["color"], zone["material"])))
        pieces = result
    return pieces


def raised(plan):
    """Parts of the wall that rise above the roof line. A peak over a sloped roof band starts at its foot, before it."""
    for step in plan.get("roofline", {}).get("steps", []):
        middle = (step["left"] + step["right"]) / 2
        band = next((v for v in plan.get("eaves", []) if v[0] <= middle <= v[1]), None)
        if step["shape"] == "peak" and band:
            _, _, top, depth, drop, _ = band
            foot = top + drop - plan["wall"][1]
            rise = step["rise"] + foot
            # Read where it leaves the roof line, a peak is wider down at its foot.
            half = max(step["right"] - step["left"], rise / STEEP) / 2
            ends = dict(left=max(band[0], middle - half), right=min(band[1], middle + half))
            yield {**step, **ends, "rise": rise, "foot": foot, "front": depth + 4}
        else:
            yield {"foot": 0, "front": 0, **step}


def between(plan, left, right, shapes=OUTLINES):
    """Stretches of the roof line that no raised wall or pier interrupts."""
    line = plan.get("roofline", {})
    cuts = [(s["left"], s["right"]) for s in line.get("steps", []) if s["shape"] in shapes]
    cuts += [(p["x"] - p["width"] / 2, p["x"] + p["width"] / 2) for p in line.get("piers", [])]
    start = left
    for a, b in sorted((a, b) for a, b in cuts if a < right and b > left):
        if a - start > 5:
            yield start, a
        start = max(start, b)
    if right - start > 5:
        yield start, right


def bands(plan):
    """The sloped roof bands, cut where the wall rises through them."""
    return [[a, b, *rest] for left, right, *rest in plan.get("eaves", []) for a, b in between(plan, left, right, ("flat", "arch", "scroll"))]


def scroll(u):
    """The line of a curved gable, from its low ends over hollow shoulders to its round top, for u from -1 to 1."""
    v = abs(u) * 2
    return 0.62 + 0.38 * math.sqrt(1 - v * v) if v < 1 else 0.16 + 0.46 * (2 - v) ** 2


def outline(plan):
    """Masonry above the roof line: steps, arches, peaks and end piers, as (rect, front, cap, colour)."""
    line = plan.get("roofline", {})
    top = plan["wall"][1]
    for step in raised(plan):
        l, r, rise, shape = (step[k] for k in ("left", "right", "rise", "shape"))
        if shape not in OUTLINES or r <= l or rise <= 0:
            raise ValueError("Invalid roof step")
        count = 1 if shape == "flat" else max(8, math.ceil((r - l) / 8))
        for i in range(count):
            u = (2 * i + 1) / count - 1
            lift = scroll(u) if shape == "scroll" else {"flat": 1, "arch": math.sqrt(max(0, 1 - 0.96 * u * u)), "peak": 1 - abs(u)}[shape]
            a, b = l + (r - l) * i / count, l + (r - l) * (i + 1) / count
            foot = top + step["foot"]
            slates = house_slates.under(plan, (l + r) / 2, top)
            yield (a, foot - max(2, rise * lift), b, foot), step["front"], 3, slates[5] if slates else step.get("color")
    for pier in line.get("piers", []):
        x, half, rise = pier["x"], pier["width"] / 2, pier["rise"]
        if half <= 0 or rise <= 0:
            raise ValueError("Invalid roof pier")
        yield (x - half, top - rise, x + half, top + 45), 7, 9, pier.get("color")


def gable_zones(bay):
    """The facing of a gable over a projecting section, which ends at the feet of the gable."""
    gable = (bay or {}).get("gable", {})
    if "face" in gable:
        yield dict(box=[gable["left"], gable["top"], gable["right"], gable["eave"]], color=gable["face"], material=gable["material"])


def wall(plan, cells):
    """Wall rectangles in metres: [left, right, bottom, top, colour, front, back, turn, surface]."""
    zones = [z for z in plan.get("zones", []) if z["material"].endswith("brick")]

    def metres(rect, color, front=0.0, back=-WALL):
        x0, y0, x1, y1 = rect
        base = [(x0 - 200) / 100, (x1 - 200) / 100, (860 - y1) / 100, (860 - y0) / 100]
        return [*base, color or plan["brick"], front, back]

    for a, b, top, bay in segments(plan):
        if bay and "slant" in bay:
            side = Turned(a, b, bay)
            own = [
                [o[0], side.spread(o[1]), o[2], side.spread(o[3]), o[4]]
                for o in on_section(plan["openings"], a, b, bay)
            ]
            for x0, x1, y0, y1 in cells({"wall": [0, top, side.length, plan["wall"][3]], "openings": own}):
                # Cells count from the plan's own left edge at 200.
                x0, x1 = x0 * 100 + 200, x1 * 100 + 200
                x, z = side.place((x0 + x1) / 2, -WALL * 50)
                half = (x1 - x0) / 2
                rect = (x - half, 860 - y1 * 100, x + half, 860 - y0 * 100)
                for piece, tint in cut(rect, [dict(box=[-9999, high, 9999, low], color=color, material=None) for high, low, color in bay.get("layers", ())]):
                    yield [*metres(piece, tint[0] if tint else bay["color"], z / 100 + WALL / 2, z / 100 - WALL / 2), side.yaw]
            continue
        part = {
            "wall": [a, top, b, plan["wall"][3]],
            "openings": on_section(holes(plan), a, b, bay),
        }
        for x0, x1, y0, y1 in cells(part):
            rect = (x0 * 100 + 200, 860 - y1 * 100, x1 * 100 + 200, 860 - y0 * 100)
            for piece, tint in cut(rect, [*gable_zones(bay), *zones]):
                front = bay["projection"] / 100 if bay else 0.0
                gable = (bay or {}).get("gable") or plan.get("gable")
                for strip in house_roofs.under_gable(piece, gable) if gable else [piece]:
                    color, material = tint or (bay and bay["color"], None)
                    part = metres(strip, color, front)
                    yield [*part, 0, house_parts.surface(plan, material)] if material else part
        if bay and "gable" in bay:
            # The main wall shows on both sides of the slopes.
            behind = {"wall": [a, max(top, plan["wall"][1]), b, bay["gable"]["eave"]], "openings": []}
            for x0, x1, y0, y1 in cells(behind):
                yield metres((x0 * 100 + 200, 860 - y1 * 100, x1 * 100 + 200, 860 - y0 * 100), None, 0.0)
        elif bay and not bay.get("side") and top < plan["wall"][1]:
            # The section stands above the roof, so close it behind.
            yield metres((a, top, b, plan["wall"][1]), bay["color"], -0.02, -RISEN)
    for a, top, b, bottom in over_bays(plan):
        own = [o for o in on_section(holes(plan), a, b) if (o[2] + o[4]) / 2 < bottom]
        for x0, x1, y0, y1 in cells({"wall": [a, top, b, bottom], "openings": own}):
            rect = (x0 * 100 + 200, 860 - y1 * 100, x1 * 100 + 200, 860 - y0 * 100)
            for piece, tint in cut(rect, zones):
                for strip in house_roofs.under_gable(piece, plan["gable"]) if "gable" in plan else [piece]:
                    color, material = tint or (None, None)
                    part = metres(strip, color)
                    yield [*part, 0, house_parts.surface(plan, material)] if material else part
    for n in plan.get("insets", []):
        l, r, t, b = (n[k] for k in ("left", "right", "top", "bottom"))
        out = face(plan, (l + r) / 2, t - 1) / 100
        inner = [o for o in plan["openings"] if inset_at(plan, (o[1] + o[3]) / 2, (o[2] + o[4]) / 2) is n]
        for x0, x1, y0, y1 in cells({"wall": [l, t, r, b], "openings": inner}):
            rect = (x0 * 100 + 200, 860 - y1 * 100, x1 * 100 + 200, 860 - y0 * 100)
            yield metres(rect, n["color"], out - n["depth"] / 100, out - n["depth"] / 100 - 0.12)
        for pier in n["piers"]:
            a, c = max(l, pier["x"] - pier["width"] / 2), min(r, pier["x"] + pier["width"] / 2)
            if c - a >= 8:
                yield metres((a, t, c, b), None, out)
    for rect, front, tone in house_slates.courses(plan):
        yield [*metres(rect, tone, front / 100, 0), 0, house_parts.surface(plan, "stucco")]
    for rect, front, _, color in outline(plan):
        part = metres(rect, color, front / 100)
        yield [*part, 0, house_parts.surface(plan, "stucco")] if color else part


def clear(plan, left, right, top, bottom, cells):
    """Parts of a strip that no opening interrupts."""
    l, _, r, g = plan["wall"]
    left, right, bottom = max(l, left), min(r, right), min(g, bottom)
    if right - left < 1 or bottom - top < 1:
        return
    gaps = [
        [o[0], max(left, o[1]), max(top, o[2]), min(right, o[3]), min(bottom, o[4])]
        for o in front_gaps(plan)
        if o[1] < right and o[3] > left and o[2] < bottom and o[4] > top
    ]
    for x0, x1, y0, y1 in cells({"wall": [left, top, right, bottom], "openings": gaps}):
        yield x0 * 100 + 200, 860 - y1 * 100, x1 * 100 + 200, 860 - y0 * 100


def pointed(plan, rects):
    """Pieces of a facing cut along the slopes of the gable they lie on."""
    for rect in rects:
        middle = (rect[0] + rect[2]) / 2
        gable = next((b["gable"] for b in plan.get("bays", []) if "gable" in b and b["left"] <= middle <= b["right"]), None)
        yield from house_roofs.under_gable(rect, gable) if gable else [rect]


def facings(plan, box, cells):
    """Stone and panel areas, and the raised courses and ornaments of a brick wall."""

    def slab(rect, z, depth, color, *surface):
        x0, y0, x1, y1 = rect
        if min(x1 - x0, y1 - y0) < 0.5:
            return
        lift = face(plan, (x0 + x1) / 2, (y0 + y1) / 2)
        box((x0 + x1) / 2, (y0 + y1) / 2, z + lift, x1 - x0, y1 - y0, depth, color, *surface)

    for zone in plan.get("zones", []):
        if zone["material"].endswith("brick"):
            continue
        l, t, r, b = zone["box"]
        for rect in pointed(plan, clear(plan, l, r, t, b, cells)):
            slab(rect, 0.8, 3, zone["color"], house_parts.surface(plan, zone["material"]))
    for band in plan.get("bands", []):
        for rect in clear(plan, band["left"], band["right"], band["top"], band["bottom"], cells):
            slab(rect, 1.5, 6, band["color"])
    for m in plan.get("motifs", []):
        x, y, size = m["x"], m["y"], m["size"]
        if m["shape"] not in MOTIFS or size <= 0:
            raise ValueError("Invalid ornament")
        if m["shape"] == "diamond":
            n = 9
            for i in range(n):
                w = size * (1 - abs(2 * i - n + 1) / (n + 1))
                h = size / n
                slab((x - w / 2, y - size / 2 + i * h, x + w / 2, y - size / 2 + (i + 1) * h), 1.5, 5, m["color"])
        elif m["shape"] == "cross":
            for w, h in ((size, size / 3), (size / 3, size)):
                slab((x - w / 2, y - h / 2, x + w / 2, y + h / 2), 1.5, 5, m["color"])
        else:
            slab((x - size / 2, y - size / 2, x + size / 2, y + size / 2), 1.5, 5, m["color"])


def heads(plan, box, named, drawn):
    """Shaped tops of windows and doors, repeated over the whole front."""
    spec, looks = plan.get("heads"), plan.get("looks", {})
    if not spec and not looks:
        return
    curved = {tuple(a["box"]) for a in plan.get("arches", [])}
    for kind, l, t, r, b in plan["openings"]:
        own = looks.get((kind, l, t, r, b))
        if not own and not spec:
            continue
        style, color = (own["head"], own["head_color"]) if own else (spec["style"], spec["color"])
        # The bricks over a curved top follow its curve, so they belong to the arch.
        if own and (style == "none" or style == "brick_arch" and (l, t, r, b) in curved):
            continue
        if style not in HEADS:
            raise ValueError(style)
        if kind in ("garage", "shop") or b > plan.get("lintelFloor", 860) or b - t < 80:
            continue
        x, w = (l + r) / 2, r - l
        if slant_at(plan, x, (t + b) / 2):
            continue
        lift, first = face(plan, x, (t + b) / 2), drawn()

        def stone(u, y, width, height, depth=9):
            box(u, y, 2 + lift, width, height, depth, color)

        if style == "flat_stone":
            stone(x, t - 12, w + 34, 24)
        elif style == "keystone_and_ends":
            stone(x, t - 17, 19, 34, 12)
            for u in (l - 7, r + 7):
                stone(u, t - 9, 19, 26)
        elif style == "raised_centre":
            stone(x, t - 10, w + 34, 20)
            stone(x, t - 25, w * 0.42, 11)
        elif style == "brick_arch":
            count = max(5, round((w + 16) / 8))
            rise = min(16, w * 0.13)
            for i in range(count):
                u = (2 * i + 1) / count - 1
                stone(x + u * (w + 16) / 2, t - 10 - rise * (1 - u * u), (w + 16) / count - 1.2, 21, 6)
        else:
            stone(x, t - 7, w + 28, 14)
            for u in (l - 7, r + 7):
                stone(u, (t + b) / 2, 14, b - t)
        named("head", first, x, t, lift, w, b - t, style, color)


def covers(plan, box, rod, named, drawn):
    """Roofs over balconies, doors and shops, and deep eaves, with posts where they have them."""
    for c in plan.get("covers", []):
        l, r, y, depth, rise = (c[k] for k in ("left", "right", "y", "depth", "rise"))
        color, kind, start = c["color"], c["kind"], c.get("start", 0)
        if kind not in COVERS or r <= l or depth <= 0 or rise < 0:
            raise ValueError("Invalid cover")
        x, w = (l + r) / 2, r - l
        edge = shade(color, 0.82)

        def sheet(z0, h0, z1, h1):
            """One sloping strip from (z0, height h0) down to (z1, height h1)."""
            run, drop = z1 - z0, h0 - h1
            piece = box(x, y - (h0 + h1) / 2, start + (z0 + z1) / 2, w, 4, math.hypot(run, drop) + 1, color)
            piece.append(-math.atan2(drop, run))

        def sides(profile, steps=8):
            for i in range(steps):
                height = max(2, profile((i + 0.5) / steps))
                for u in (l + 1.5, r - 1.5):
                    box(u, y - height / 2, start + depth * (i + 0.5) / steps, 3, height, depth / steps + 0.2, edge)

        if kind == "flat" or rise < 8:
            box(x, y - 9, start + depth / 2, w, 18, depth, color)
            box(x, y - 17, start + depth / 2, w + 8, 4, depth + 4, edge)
        elif kind == "sloped":
            sheet(0, rise, depth, 0)
            sides(lambda f: rise * (1 - f))
        elif kind == "curved":
            turns = [math.pi / 2 * i / 7 for i in range(8)]
            for a, b in pairwise(turns):
                sheet(depth * math.sin(a), rise * math.cos(a), depth * math.sin(b), rise * math.cos(b))
            sides(lambda f: rise * math.sqrt(1 - f * f))
        else:
            count, first = max(4, math.ceil(rise / 3)), drawn()
            for i in range(count):
                f = (i + 0.5) / count
                box(x, y - rise * f, start + depth / 2, w * (1 - f), rise / count, depth, color)
                box(x, y - rise * f, start + depth - 1, w * (1 - f) * 0.86, rise / count, 3, c.get("face") or c.get("trim", edge))
            named("crest", first, x, y - rise / 2, start + depth, w, rise, "peak", color)
        if kind != "flat" and rise >= 8:
            box(x, y + 4, start + depth - 1, w, 12, 3, edge)
        floor = c.get("floor")
        if floor is not None and floor > y + 60:
            for u in (l + 10, r - 10) if w < 430 else (l + 10, x, r - 10):
                rod((u, y, start + depth - 10), (u, floor, start + depth - 10), c.get("post", 9), c["postColor"])


def surrounds(plan, box):
    """Stone or painted portals around a door, set back into the wall when recessed."""
    for s in plan.get("surrounds", []):
        l, t, r, b = s["box"]
        w = s["width"]
        lift = face(plan, (l + r) / 2, (t + b) / 2)
        for u in (l - w / 2, r + w / 2):
            box(u, (t + b) / 2, 5 + lift, w, b - t, 14, s["color"])
        box((l + r) / 2, t - w / 2, 6 + lift, r - l + 2 * w, w, 16, s["color"])
        if s["recessed"]:
            for u in (l + 3, r - 3):
                box(u, (t + b) / 2, 1 + lift, 6, b - t, 12, shade(s["color"], 0.45))
            box((l + r) / 2, t + 4, 1 + lift, r - l, 8, 12, shade(s["color"], 0.35))


def storefront(plan, part, rect, box):
    """Display windows on a low sill, a door, a transom row and a sign band, with wall between them where it has some."""
    l, t, r, b = rect
    lift = face(plan, (l + r) / 2, (t + b) / 2)
    frame, sill = part["frame"], min(b - 10, max(t + 60, part["sill"]))
    glass = "#59646a"

    def piece(x0, y0, x1, y1, z, depth, color):
        if x1 - x0 > 0.5 and y1 - y0 > 0.5:
            box((x0 + x1) / 2, (y0 + y1) / 2, z + lift, x1 - x0, y1 - y0, depth, color)

    piece(l, t, r, b, -12, 6, DARK)
    door = part["door"]
    runs = [(l, r)]
    if door:
        a, c = max(l, door[0]), min(r, door[1])
        runs = [(l, a), (c, r)]
    for x0, x1, color in part.get("piers", ()):
        piece(x0, t, x1, b, -3, 12, color)
        runs = [(p, q) for s, e in runs for p, q in ((s, min(e, x0)), (max(s, x1), e)) if q > p]
    transom = t + (b - t) * 0.2 if b - t > 250 else t
    for start, end in runs:
        if end - start < 25:
            continue
        piece(start, sill, end, b, -3, 8, part["base"])
        count = max(1, round((end - start) / part["pane"]))
        for i in range(count):
            x0, x1 = (start + (end - start) * k / count for k in (i, i + 1))
            piece(x0 + 3, transom + 3, x1 - 3, sill - 3, -6, 2, glass)
            if transom > t:
                piece(x0 + 3, t + 3, x1 - 3, transom - 3, -6, 2, shade(glass, 0.85))
            piece(x0 - 3, t, x0 + 3, sill, -2, 8, frame)
        piece(end - 3, t, end + 3, sill, -2, 8, frame)
        piece(start, sill - 4, end, sill + 3, 1, 12, frame)
        piece(start, transom - 3, end, transom + 3, -2, 8, frame)
    if door:
        deep = -9 if part["recessed"] else -3
        head = max(t, b - 235)
        piece(a, t, c, head, -6, 2, shade(glass, 0.85))
        piece(a + 4, head + 6, c - 4, b, deep, 3, glass)
        for x0, x1 in ((a, a + 7), (c - 7, c)):
            piece(x0, head, x1, b, deep + 1, 6, frame)
        piece(a, head, c, head + 7, deep + 1, 6, frame)
        piece(a, b - 24, c, b, deep + 1, 5, frame)
        if part["recessed"]:
            for x0, x1 in ((a - 5, a), (c, c + 5)):
                piece(x0, t, x1, b, -1, 12, shade(frame, 0.5))
    piece(l, t, r, t + 5, -2, 8, frame)
    if part["sign"]:
        top, bottom, color = part["sign"]
        lift = face(plan, (l + r) / 2, (top + bottom) / 2)
        piece(l - 8, top, r + 8, bottom, 7, 14, color)
        piece(l + (r - l) * 0.2, top + (bottom - top) * 0.32, r - (r - l) * 0.2, bottom - (bottom - top) * 0.32, 14.5, 1.5, shade(color, 2.4) if sum(int(color[i : i + 2], 16) for i in (1, 3, 5)) < 380 else shade(color, 0.35))


def guard(style, a, b, height, color, outward, box, rod, rail):
    """A level balcony guard from a to b. Returns False when the plain rail should be drawn."""
    if style in (None, "pickets"):
        return False
    if style not in GUARDS:
        raise ValueError(style)
    middle = [(u + v) / 2 for u, v in zip(a, b)]
    run = math.dist(a, b)
    across = abs(b[0] - a[0]) > abs(b[2] - a[2])
    if style == "bellied":
        count = max(1, round(run / 13))
        for h, size in ((10, 2), (height, 4)):
            rod(*[(p[0], p[1] - h, p[2]) for p in (a, b)], size, color)
        for i in range(count + 1):
            x, y, z = [u + (v - u) * i / count for u, v in zip(a, b)]
            curve = [(0, 10), (9, height * 0.32), (4, height * 0.68), (0, height)]
            if i in (0, count):
                curve = [(0, 0), (0, height)]
            points = [
                (x + (0 if across else outward * out), y - h, z + (out if across else 0))
                for out, h in curve
            ]
            for p, q in pairwise(points):
                rod(p, q, 4 if i in (0, count) else 1.3, color)
        return True
    solid = style == "solid"
    size = (run, height - 6, 6 if solid else 2) if across else (6 if solid else 2, height - 6, run)
    box(middle[0], middle[1] - height / 2 - 2, middle[2], *size, color if solid else "#a9bcc0")
    rod(*[(p[0], p[1] - height, p[2]) for p in (a, b)], 5, color)
    return True


def lattice(a, b, top, bottom, rod, color, pitch=15):
    """Crossed slats that fill an upright rectangle between two places on the ground."""
    run, tall = math.dist(a, b), bottom - top
    if run < 10 or tall < 10:
        return

    def at(u, h):
        return (a[0] + (b[0] - a[0]) * u / run, bottom - h, a[1] + (b[1] - a[1]) * u / run)

    for h in (1, tall - 1):
        rod(at(0, h), at(run, h), 5, color)
    for u in (0, run):
        rod(at(u, 0), at(u, tall), 5, color)
    for i in range(math.ceil((run + tall) / pitch)):
        # Each slat starts at the bottom or a side and leaves by the top or the other side.
        c = i * pitch
        u0, u1 = max(0, c - tall), min(run, c)
        if u1 - u0 > 2:
            rod(at(u0, c - u0), at(u1, c - u1), 1.8, color)
            rod(at(run - u0, c - u0), at(run - u1, c - u1), 1.8, color)


def porch_gable(cover):
    """The closed front and the two slopes of a gabled porch roof."""
    a, b = (cover["left"] - 200) / 100, (cover["right"] - 200) / 100
    low, back = (860 - cover["y"]) / 100, cover.get("start", 0) / 100
    out, middle, high = back + cover["depth"] / 100, (a + b) / 2, low + cover["rise"] / 100
    faces = [[cover.get("face") or shade(cover["color"], 0.9), [[a, low, out - 0.04], [b, low, out - 0.04], [middle, high, out - 0.04]]]]
    for x in (a, b):
        faces.append([cover["color"], [[x, low, back], [x, low, out], [middle, high, out], [middle, high, back]]])
    return faces


def sheets(plan):
    """Sloping faces of the roof, bay tops and spires as [colour, points] in plan metres."""
    faces = house_parts.porch_roofs(plan)
    for cover in plan.get("covers", []):
        if cover["kind"] == "gable" and cover["rise"] >= 8:
            faces += porch_gable(cover)
    for gable in house_parts.gablets(plan):
        faces += porch_gable(gable)
    faces += house_turrets.sheets(plan)
    l, _, r, _ = plan["wall"]
    for bay in plan.get("bays", []):
        side, spire = bay.get("side", 0), bay.get("spire")
        if not side and not spire and "gable" not in bay and bay["top"] <= plan["wall"][1]:
            continue
        a, b, out = (bay["left"] - 200) / 100, (bay["right"] - 200) / 100, bay["projection"] / 100
        if gable := bay.get("gable"):
            high, middle, roof = (860 - gable["top"]) / 100, (gable["peak"] - 200) / 100, (860 - plan["wall"][1]) / 100
            # Standing above the roof, the gable has a small roof of its own behind it.
            back = -min(1.5, (b - a) / 2) if high > roof + 0.3 else 0
            for x, foot in zip((a, b), house_roofs.eaves(gable)):
                low = (860 - foot) / 100
                faces.append([plan.get("cap", "#b7b4a7"), [[x, low, back], [x, low, out], [middle, high, out], [middle, high, back]]])
                if back:
                    faces.append([gable.get("face", bay["color"]), [[x, min(roof, low), back], [x, low, back], [middle, high, back], [middle, min(roof, low), back]]])
                    if low > roof:
                        faces.append([bay["color"], [[x, roof, back], [x, roof, 0], [x, low, 0], [x, low, back]]])
            continue
        s, top, back = side / 100, (860 - bay["top"]) / 100, -min(1.5, (b - a) / 2)
        edge = [(x / 100 - 2, z / 100) for x, z in bow(bay)] if "breaks" in bay else [(a, 0), (a + s, out), (b - s, out), (b, 0)]
        ring = [(a, back), *edge, (b, back)]
        if spire:
            faces += house_roofs.pointed(ring, top, spire["rise"] / 100, spire["color"])
        else:
            faces.append([plan.get("cap", "#b7b4a7"), [[x, top + 0.02, z] for x, z in ring]])
        if bay["top"] < plan["wall"][1]:
            low = (860 - plan["wall"][1]) / 100
            for (x0, z0), (x1, z1) in ((ring[0], ring[1]), (ring[-2], ring[-1]), (ring[-1], ring[0])):
                faces.append([bay["color"], [[x0, low, z0], [x1, low, z1], [x1, top, z1], [x0, top, z0]]])
    return faces


def outside(plan, deep):
    """What the viewer places itself: sloping faces, the main roof and the front yard."""
    result = {"deep": deep} if deep else {}
    if "surface" in plan:
        result["surface"] = house_parts.surface(plan)
    if faces := sheets(plan):
        result["sheets"] = faces
    if yard := plan.get("yard"):
        result["yard"] = [
            [y["kind"], (y["left"] - 200) / 100, (y["right"] - 200) / 100, y["height"] / 100, y["color"]] for y in yard
        ]
    if "gable" in plan:
        result["roof"] = (860 - plan["gable"]["eave"]) / 100
    if "roof" in plan:
        roof = plan["roof"]
        result["pitched"] = {
            **{k: roof[k] for k in ("kind", "color", "trim")},
            "wall": plan["brick"],
            "rise": roof["rise"] / 100,
            "overhang": roof["overhang"] / 100,
            **({"peak": (roof["peak"] - 200) / 100} if "peak" in roof else {}),
        }
    return result


def chimneys(plan, box):
    for c in plan.get("chimneys", []):
        x, w, rise = c["x"], c["width"], c["rise"]
        base = c["base"]
        box(x, base - rise / 2, -c["back"], w, rise, min(70, w), c["color"])
        box(x, base - rise - 4, -c["back"], w + 10, 9, min(70, w) + 10, shade(c["color"], 0.8))


def body(plan, box):
    """Masonry between a front drawn flat and the set-back walls the map keeps behind it."""
    l, t, r, g = plan["wall"]
    start = 130 if plan.get("shops") else 35
    deep = plan.get("body", 0) * 100 - start
    if deep > 10 and "insets" not in plan:
        box((l + r) / 2, (t + g) / 2, -start - deep / 2, r - l - 4, g - t - 4, deep, plan["brick"])


def wickets(plan, box):
    """The small doors cut into garage doors, each a leaf with a window in a thin frame."""
    for l, t, r, b in plan.get("wickets", []):
        x, w, h = (l + r) / 2, r - l, b - t
        box(x, (t + b) / 2, -3, w, h, 5, shade(plan["door"], 0.55))
        box(x, (t + b) / 2 + 2, -1, w - 10, h - 6, 4, plan["door"])
        box(x, t + h * 0.32, 1, w * 0.6, h * 0.4, 2, "#4c585f")


def add(plan, box, rod, rail, lining, cells, named, drawn):
    """Draw every optional part the plan asks for."""
    body(plan, lining)
    recesses(plan, lining, rail)
    house_spans.add(plan, box, lining)
    chimneys(plan, lining)
    facings(plan, box, cells)
    heads(plan, box, named, drawn)
    surrounds(plan, box)
    wickets(plan, box)
    house_slates.add(plan, box)
    house_turrets.add(plan, rod)
    house_craft.add(plan, lambda kind, *spec: named(kind, drawn(), *spec), face)
    covers(plan, box, rod, named, drawn)
    house_parts.add(plan, box, lining, face, lambda l, r, t, b: clear(plan, l, r, t, b, cells), named, drawn)
    cap = plan.get("roofline", {}).get("cap", plan.get("cap", "#b7b4a7"))
    top, line = plan["wall"][1], plan.get("roofline", {})
    for step in raised(plan):
        first = drawn()
        only = {k: v for k, v in plan.items() if k != "eaves"} | {"roofline": {"steps": [step]}}
        for (x0, y0, x1, _), front, over, _ in outline(only):
            box((x0 + x1) / 2, y0 - 2.5, (front - 29) / 2, x1 - x0 + over, 6, 29 + front + 8, cap)
        if step["shape"] in ("arch", "peak"):
            l, r, rise = step["left"], step["right"], step["rise"]
            named("crest", first, (l + r) / 2, top + step["foot"] - rise / 2, step["front"], r - l, rise, step["shape"], cap)
    for (x0, y0, x1, _), front, over, _ in outline({**plan, "roofline": {"piers": line.get("piers", [])}}):
        box((x0 + x1) / 2, y0 - 2.5, (front - 29) / 2, x1 - x0 + over, 6, 29 + front + 8, cap)
    for bay in plan.get("bays", []):
        l, r, top, out = (bay[k] for k in ("left", "right", "top", "projection"))
        if bay.get("side"):
            continue
        if gable := bay.get("gable"):
            middle = gable["peak"]
            for x, foot, shape in zip((l, r), house_roofs.eaves(gable), ("up", "down")):
                first, rise = drawn(), max(1, foot - top)
                rod((middle, top - 4, out), (x, foot - 4, out), 9, gable["color"])
                named("crest", first, (x + middle) / 2, top + rise / 2, out, abs(x - middle), rise, shape, gable["color"])
            continue
        box((l + r) / 2, top - 3, out / 2 - 75, r - l + 8, 7, out + 160, cap)
