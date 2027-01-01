"""The steep slate storey at the top of a front, with its windows in dormers.

A row of `slates` in a plan is [left, right, top, out, drop, colour] in centimetres: the slope starts
in the plane of the wall at `top` and stands `out` before it at its foot, `drop` lower.
"""

from neighbourhood import house_blocks

STEEP_FROM = 180  # a sloping edge taller than this is a storey of its own
WINDOWED_FROM = 90  # and so is one this tall with windows standing in it
GROUND_STOREY = 250  # what a steep roof leaves of the wall under it
LEAN = 0.1  # how far the slope comes forward for each part of its height
COURSE = 30  # one visible row of slates
TONES = (1, 0.93, 1.05, 0.97)
CHEEK, HEAD = 13, 15  # the frame of a dormer around its window
PROUD = 7  # a dormer stands this far before the slates at its foot
TOGETHER = 45  # windows closer than this share one dormer
PIERCES = 25  # a window that reaches this far into the slates breaks through them
SKIN = 2  # the slates lie on the wall


def row(section, height, ground, color, windows=()):
    """The slates of one section of the front, `height` centimetres tall at most, or None where it is only a low band.

    `windows` are the tops of the windows under that stretch of roof.
    """
    left, right, top = section
    drop = min(height, ground - GROUND_STOREY - top)
    pierced = any(top <= w < top + drop - PIERCES for w in windows)
    return [left, right, top, round(min(40, max(20, drop * LEAN))), drop, color] if drop > (WINDOWED_FROM if pierced else STEEP_FROM) else None


def under(plan, x, y):
    """The slates that cover a spot of the front."""
    return next((s for s in plan.get("slates", []) if s[0] <= x <= s[1] and s[2] <= y < s[2] + s[4]), None)


def carries(plan, dormer):
    """The slates on which a dormer stands, whose little roof may rise over their top."""
    return under(plan, dormer["x"], dormer["bottom"]) or under(plan, dormer["x"], (dormer["top"] + dormer["bottom"]) / 2)


def slope(slates, y):
    """How far the slates stand before the wall at one height."""
    _, _, top, out, drop, _ = slates
    return SKIN + out * min(1, max(0, (y - top) / drop))


def dormers(plan):
    """The windows that stand in the slates, each with the box around it, neighbours together."""
    found = []
    for s in plan.get("slates", []):
        group = None
        for o in sorted(plan["openings"], key=lambda o: o[1]):
            x, y = (o[1] + o[3]) / 2, (o[2] + o[4]) / 2
            if not (s[0] <= x <= s[1] and o[2] < s[2] + s[4] - PIERCES and o[4] > s[2]) or house_blocks.inset_at(plan, x, y) or house_blocks.bay_at(plan, x, y):
                continue
            if group and o[1] - group["windows"][-1][3] < TOGETHER and abs(o[2] - group["windows"][-1][2]) < 30:
                group["windows"].append(o)
            else:
                group = dict(windows=[o], slates=s)
                found.append(group)
    for d in found:
        own, s = d["windows"], d["slates"]
        d |= dict(
            left=max(s[0], own[0][1] - CHEEK), right=min(s[1], own[-1][3] + CHEEK),
            top=max(s[2], min(o[2] for o in own) - HEAD), bottom=max(o[4] for o in own),
        )
        d["out"] = slope(s, d["bottom"]) + PROUD
        middle = (d["left"] + d["right"]) / 2
        d["roof"] = next((g for g in plan.get("dormers", []) if abs(g["x"] - middle) < g["width"] / 2 and g["top"] < d["top"] - 15), None)
        d["color"] = d["roof"]["color"] if d["roof"] else plan["trim"]
    return found


def lift(plan, x, y):
    """How far a dormer carries a window before the wall."""
    if not plan.get("slates"):
        return 0
    return next((d["out"] for d in dormers(plan) if d["left"] <= x <= d["right"] and d["top"] <= y <= d["bottom"]), 0)


def gablets(plan):
    """The little roofs over dormers, given like gabled covers. One read without its window lies on the slates."""
    standing = dormers(plan)
    for d in standing:
        if g := d["roof"]:
            half = max(g["width"], d["right"] - d["left"]) / 2
            middle = (d["left"] + d["right"]) / 2
            yield dict(left=middle - half, right=middle + half, y=d["top"], depth=d["out"] + 10, rise=d["top"] - g["top"], color=g["color"])
    used = [id(d["roof"]) for d in standing]
    for g in plan.get("dormers", []):
        s = carries(plan, g)
        if s and id(g) not in used and not any(d["left"] < g["x"] < d["right"] for d in standing):
            foot = min(g["bottom"], s[2] + s[4])
            yield dict(left=g["x"] - g["width"] / 2, right=g["x"] + g["width"] / 2, y=foot, depth=slope(s, foot) + 10, rise=foot - g["top"], color=g["color"])


def courses(plan):
    """Every row of slates around the windows as (rectangle, distance before the wall, colour), from the top down."""
    for left, right, top, out, drop, color in plan.get("slates", []):
        foot = top + drop
        gaps = [o for o in house_blocks.holes(plan) if o[1] < right and o[3] > left and o[2] < foot and o[4] > top]
        count = max(1, round(drop / COURSE))
        for i in range(count):
            high, low = top + drop * i / count, top + drop * (i + 1) / count
            levels = sorted({high, low, *(y for o in gaps for y in (o[2], o[4]) if high < y < low)})
            front = slope((left, right, top, out, drop, color), low)
            for y0, y1 in zip(levels, levels[1:]):
                start = left
                for a, b in sorted((max(left, o[1]), min(right, o[3])) for o in gaps if o[2] < y1 and o[4] > y0) + [(right, right)]:
                    if a > start:
                        yield (start, y0, a, y1), front, house_blocks.shade(color, TONES[i % len(TONES)])
                    start = max(start, b)


def add(plan, box):
    """The boxes of the dormers and the moulding at the foot of the slates."""
    for d in dormers(plan):
        l, t, r, b, out, color = (d[k] for k in ("left", "top", "right", "bottom", "out", "color"))
        edges = [l, *(v for o in d["windows"] for v in (o[1], o[3])), r]
        for a, c in zip(edges[::2], edges[1::2]):
            if c > a:
                box((a + c) / 2, (t + b) / 2, out / 2, c - a, b - t, out, color)
        for o in d["windows"]:
            box((o[1] + o[3]) / 2, (t + o[2]) / 2, out / 2, o[3] - o[1], o[2] - t, out, color)
            box((o[1] + o[3]) / 2, b + 3, out / 2 + 2, o[3] - o[1] + 8, 6, out + 4, color)
        if not d["roof"]:
            box((l + r) / 2, t - 3, out / 2 + 3, r - l + 10, 6, out + 8, house_blocks.shade(d["slates"][5], 0.85))
    for s in plan.get("slates", []):
        left, right, top, out, drop, _ = s
        gaps = sorted((o[1], o[3]) for o in house_blocks.holes(plan) if o[2] < top + drop + 14 and o[4] > top + drop and left < o[3] and o[1] < right)
        start = left
        for a, b in [*gaps, (right, right)]:
            if a - start > 1:
                box((start + a) / 2, top + drop + 7, out / 2 + 3, a - start, 14, out + 10, plan.get("fascia", plan["trim"]))
            start = max(start, b)
