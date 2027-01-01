"""Roofs of turrets, and the pointed or arched tops of dormers, as a few flat faces.

A home's `turrets` and `peaks` hold them in pixels of its front photo. In a plan they measure centimetres like the
other blocks: a turret is an outline of [across, out] points that shrinks towards its middle from `foot` to `top`.
"""

import math

from neighbourhood import house_blocks, house_slates

PLANS = ("square", "angled", "round")
SHAPES = ("pointed", "arched")
# How wide a roof still is between its foot and its top, as (share of the height, share of what it narrows by).
PROFILES = {
    "straight": ((0, 1), (1, 0)),
    "flared": ((0, 1), (0.16, 0.72), (1, 0)),
    "dome": ((0, 1), (0.38, 0.92), (0.71, 0.71), (0.92, 0.38), (1, 0)),
    "bell": ((0, 1), (0.14, 0.8), (0.42, 0.68), (0.7, 0.4), (0.86, 0.14), (1, 0)),
}
TALLEST = 600
FASCIA = 14
OWN = 0.6  # a part this much before a turret, by width, stands in its place
PROUD = 12  # how far the top of a dormer stands before the wall behind it
ROOFED = 70  # how far its little roof reaches back
ARCH = 6  # the pieces of an arched top
RAIL = 30


def within(t, left, right):
    """Whether a part lies mostly before a turret and is not much wider."""
    wide = right - left
    return min(t["right"], right) - max(t["left"], left) > OWN * wide and wide < (t["right"] - t["left"]) / OWN


def cleared(reading):
    """A reading without what was seen in the place of its turrets and dormer tops, with the sections under a turret up to its foot."""
    turrets, peaks = reading.get("turrets", []), reading.get("peaks", [])
    if not turrets and not peaks:
        return reading
    for t in turrets:
        if t["profile"] not in PROFILES or t["plan"] not in PLANS or t["right"] <= t["left"] or t["foot"] <= t["top"]:
            raise ValueError("Invalid turret")
    for p in peaks:
        if p["shape"] not in SHAPES or p["right"] <= p["left"] or p["foot"] <= p["top"]:
            raise ValueError("Invalid top of a dormer")

    def taken(left, right, top):
        """Whether a part that ends at `top` belongs to one of them."""
        return any(within(t, left, right) and top < t["foot"] for t in turrets + peaks)

    def under(part):
        t = next((t for t in turrets if within(t, part["left"], part["right"])), None)
        return {**part, "top": t["foot"], **({"spire_top": None} if "spire_top" in part else {})} if t else part

    put = dict(reading)
    if trim := reading.get("trim"):
        line = trim["roofline"]
        put["trim"] = {
            **trim,
            "roofline": {
                **line,
                "raised": [s for s in line["raised"] if not taken(s["left"], s["right"], s["top"])],
                "piers": [p for p in line["piers"] if not any(t["left"] < p["x"] < t["right"] for t in turrets)],
            },
            "covers": [c for c in trim["covers"] if not taken(c["left"], c["right"], c["wall_y"])],
            "zones": [z for z in trim["zones"] if not (taken(z["box"][0], z["box"][2], z["box"][1]) and any(
                within(t, z["box"][0], z["box"][2]) and z["box"][3] < t["foot"] + 0.2 * (t["foot"] - t["top"]) for t in turrets
            ))],
            "projecting": [under(p) for p in trim["projecting"]],
        }
    if reading.get("gables"):
        put["gables"] = [g for g in reading["gables"] if not taken(g["left_foot"][0], g["right_foot"][0], g["apex"][1])]
    if site := reading.get("site"):
        put["site"] = {
            **site,
            "angled": [under(a) for a in site["angled"]],
            "chimneys": [c for c in site["chimneys"] if not any(t["left"] < c["x"] < t["right"] for t in turrets)],
        }
    if parts := reading.get("parts"):
        put["parts"] = {**parts, "dormers": [
            d for d in parts["dormers"] if not any(t["left"] < d["x"] < t["right"] and d["top"] < t["foot"] for t in turrets + peaks)
        ]}
    return put


def outline(plan, t, left, right, out):
    """The foot of a turret seen from above: the bay that carries it, or a square or round of its own."""
    wide = right - left
    for bay in plan.get("bays", []):
        if min(right, bay["right"]) - max(left, bay["left"]) > OWN * max(wide, bay["right"] - bay["left"]):
            return [list(p) for p in house_blocks.ring(bay, -wide / 2)], bay
    middle = (left + right) / 2
    if t["plan"] == "square":
        return [[left, out - wide], [left, out], [right, out], [right, out - wide]], None
    half = wide / 2 / math.cos(math.pi / 8)
    turns = [math.pi * (2 * i + 1) / 8 for i in range(8)]
    return [[middle - half * math.sin(a), out - wide / 2 - half * math.cos(a)] for a in turns], None


def fit(plan, reading, x, height, eye, here):
    """Turn the pixel readings into plan dimensions. `here` tells whether a mark is on this wall."""
    l, top, r, g = plan["wall"]

    def placed(px, py, metres):
        u, v = house_blocks.forward(eye, (x(px) - 200) / 100, (860 - height(py)) / 100, metres)
        return 200 + u * 100, 860 - v * 100

    turrets, peaks = [], []
    for t in reading.get("turrets", []):
        if not here((t["left"] + t["right"]) / 2):
            continue
        out = min(2.5, max(0.1, t["out_m"]))
        (a, foot), (b, _) = placed(t["left"], t["foot"], out), placed(t["right"], t["foot"], out)
        a, b = max(l, a), min(r, b)
        if b - a < 60:
            continue
        ring, bay = outline(plan, t, a, b, out * 100)
        if bay:
            foot = bay["top"]
        # The top lies over the middle of the outline. The photo shows its front edge, farther away than the foot.
        centre = sum(p[1] for p in ring) / len(ring)
        tip = min(0.95, max(0, t["tip_width"] / (t["right"] - t["left"])))
        edge = centre + tip * (max(p[1] for p in ring) - centre)
        high = placed(t["left"], t["top"], edge / 100)[1]
        rise = min(TALLEST, foot - high)
        if rise < 25:
            continue
        turrets.append(dict(
            left=min(p[0] for p in ring), right=max(p[0] for p in ring), ring=ring, foot=round(foot), rise=round(rise), tip=tip,
            profile=t["profile"], cresting=t["cresting"], color=t["color"], trim=t["trim"],
        ))
        deck = min((d for d in plan["decks"] if d[4] != "low" and d[2] > foot + 120 and d[0] < (a + b) / 2 < d[1]), key=lambda d: d[2], default=None)
        rows = plan.get("columns", [])
        if t["posts"] and deck and not any(a - 20 < c["x"] < b + 20 and c["top"] < deck[2] - 60 for c in rows):
            plan["columns"] = rows + [
                dict(x=round(u), width=10, out=round(min(out, deck[3]) * 100 - 12), top=round(foot), bottom=deck[2], round=False, color=t["trim"])
                for u in (max(a, deck[0]) + 9, min(b, deck[1]) - 9)
            ]
    for p in reading.get("peaks", []):
        middle = (p["left"] + p["right"]) / 2
        if not here(middle):
            continue
        u, foot = x(middle), height(p["foot"])
        out = max([0, *(max(z for _, z in t["ring"]) for t in turrets if t["left"] < u < t["right"] and foot <= t["foot"] + 30)])
        bay = house_blocks.bay_at(plan, u, foot)
        out = max(out, bay["projection"] if bay else 0)
        slates = house_slates.under(plan, u, max(foot, top + 1))
        out += house_slates.slope(slates, max(foot, top)) if slates else 0
        (a, foot), (b, _) = placed(p["left"], p["foot"], out / 100), placed(p["right"], p["foot"], out / 100)
        high = placed(middle, p["top"], out / 100)[1]
        a, b = max(l, a), min(r, b)
        own = next((d for d in house_slates.dormers(plan) if d["left"] < (a + b) / 2 < d["right"]), None)
        if own:
            a, b, foot, out = min(a, own["left"]), max(b, own["right"]), own["top"], max(out, own["out"])
        if b - a < 40 or foot - high < 15:
            continue
        peaks.append(dict(
            left=round(a), right=round(b), foot=round(foot), top=round(high), out=round(out + PROUD), shape=p["shape"],
            face=p["face"], color=p["color"],
        ))
    if turrets:
        plan["turrets"] = turrets
    if peaks:
        plan["peaks"] = peaks


def metres(x, y, z):
    return [round((x - 200) / 100, 3), round((860 - y) / 100, 3), round(z / 100, 3)]


def rings(t):
    """The outline of a turret at every level of its profile, from the foot up, as (height, points)."""
    middle = [sum(p[i] for p in t["ring"]) / len(t["ring"]) for i in (0, 1)]
    for share, left in PROFILES[t["profile"]]:
        size = t["tip"] + (1 - t["tip"]) * left
        yield t["foot"] - t["rise"] * share, [[m + (v - m) * size for v, m in zip(p, middle)] for p in t["ring"]]


def around(low, high, color):
    """The faces between two outlines at two heights. Edges that meet in a point give triangles."""
    (y0, a), (y1, b) = low, high
    for i in range(len(a)):
        j = (i + 1) % len(a)
        face = [metres(*a[i][:1], y0, a[i][1]), metres(*a[j][:1], y0, a[j][1]), metres(*b[j][:1], y1, b[j][1]), metres(*b[i][:1], y1, b[i][1])]
        if face[2] == face[3]:
            face.pop()
        yield [color, face]


def sheets(plan):
    """The faces of every turret and dormer top as [colour, points]."""
    faces = []
    for t in plan.get("turrets", []):
        levels = list(rings(t))
        for low, high in zip(levels, levels[1:]):
            faces += around(low, high, t["color"])
        foot, base = levels[0]
        faces += around((foot + FASCIA, base), (foot, base), t["trim"])
        faces.append([t["trim"], [metres(u, foot + FASCIA, z) for u, z in base]])
        if t["tip"]:
            high, flat = levels[-1]
            faces.append([t["trim"], [metres(u, high, z) for u, z in flat]])
        if foot + FASCIA < plan["wall"][1] - 5 and not house_blocks.bay_at(plan, sum(u for u, _ in base) / len(base), plan["wall"][1] + 5):
            faces += around((plan["wall"][1], base), (foot + FASCIA, base), plan["brick"])
    for p in plan.get("peaks", []):
        l, r, foot, top, out = (p[k] for k in ("left", "right", "foot", "top", "out"))
        middle, half = (l + r) / 2, (r - l) / 2
        if p["shape"] == "pointed":
            line = [(l, foot), (middle, top), (r, foot)]
        else:
            turns = [math.pi * i / ARCH for i in range(ARCH + 1)]
            line = [(middle - half * math.cos(a), foot - (foot - top) * math.sin(a)) for a in turns]
        faces.append([p["face"], [metres(u, y, out) for u, y in line]])
        edge = house_blocks.shade(p["color"], 0.85)
        for (a, y0), (b, y1) in zip(line, line[1:]):
            faces.append([p["color"], [metres(a, y0 - 3, out - ROOFED), metres(a, y0 - 3, out + 8), metres(b, y1 - 3, out + 8), metres(b, y1 - 3, out - ROOFED)]])
            faces.append([edge, [metres(a, y0 - 3, out + 8), metres(b, y1 - 3, out + 8), metres(b, y1 + 7, out + 8), metres(a, y0 + 7, out + 8)]])
    return faces


def add(plan, rod):
    """The iron railing around the flat top of a turret, or the spike on its point."""
    for t in plan.get("turrets", []):
        if not t["cresting"]:
            continue
        high, flat = list(rings(t))[-1]
        across = max(p[0] for p in flat) - min(p[0] for p in flat)
        if across < 30:
            u, z = (sum(p[i] for p in flat) / len(flat) for i in (0, 1))
            rod((u, high + 5, z), (u, high - 55, z), 5, house_blocks.DARK)
            continue
        for (a, z0), (b, z1) in zip(flat, flat[1:] + flat[:1]):
            rod((a, high - RAIL * 0.6, z0), (b, high - RAIL * 0.6, z1), 2, house_blocks.DARK)
            rod((a, high, z0), (a, high - RAIL * 1.3, z0), 3, house_blocks.DARK)
            rod(((a + b) / 2, high, (z0 + z1) / 2), ((a + b) / 2, high - RAIL, (z0 + z1) / 2), 2, house_blocks.DARK)
