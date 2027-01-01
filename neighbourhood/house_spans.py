"""Large masonry arches over a porch, a pair of doors or a passage.

A home's `spans` hold each arch in pixels of its front photo. It becomes a recess of the front whose top is curved:
the porch it already has, or a shallow one behind doors that stand in the wall.
"""

from neighbourhood import house_blocks, house_parts

KINDS = ("porch", "doors", "passage")
SHAPES = ("round", "curved")
DEPTHS = {"porch": 1.0, "doors": 0.35, "passage": 3}
SAME = 0.5  # the share of the smaller of two recesses that both cover when they are the same
STONES = 9  # the least number of stones in a ring


def overlap(a, b):
    """The share of the smaller box that lies in the other."""
    w, h = (min(a[e], b[e]) - max(a[s], b[s]) for s, e in (("left", "right"), ("top", "bottom")))
    least = min((v["right"] - v["left"]) * (v["bottom"] - v["top"]) for v in (a, b))
    return max(0, w) * max(0, h) / least if least > 0 else 0


def recesses(reading):
    """The recesses of a home with the arches in front of them, and one more for each arch that has none yet."""
    result = [dict(n) for n in reading.get("insets", [])]
    for s in reading.get("spans", []):
        if s["kind"] not in KINDS or s["shape"] not in SHAPES or not 0 < s["spring"] - s["top"] < s["bottom"] - s["top"]:
            raise ValueError("Invalid arch")
        arch = dict(shape=s["shape"], rise=(s["spring"] - s["top"]) / (s["bottom"] - s["top"]), ring=s["ring"])
        own = max(result, key=lambda n: overlap(n, s), default=None)
        if own and overlap(own, s) > SAME and "arch" not in own:
            # The arch shows the whole mouth of the recess, whose reading often stops at a balcony or a door.
            own |= dict(arch=arch, left=s["left"], right=s["right"], top=s["top"])
        else:
            result.append(dict(
                why="", **{k: s[k] for k in ("left", "right", "top", "bottom")}, depth_m=DEPTHS[s["kind"]], piers=[],
                back_color=s["back"], ceiling_color=house_blocks.shade(s["back"], 0.8), projects_m=0, guarded=False, arch=arch,
            ))
    return result


def facing(plan, x, y):
    """Colour, material and distance before the wall of what covers a spot of the front."""
    layer = next((d for d in reversed(plan.get("details", [])) if abs(d[0] - x) <= d[2] / 2 and abs(d[1] - y) <= d[3] / 2 and d[5] <= 3), None)
    if layer:
        return layer[6], layer[7] if len(layer) > 7 else house_parts.surface(plan), layer[4] + layer[5] / 2
    lift = house_blocks.face(plan, x, y)
    return house_blocks.facing(plan, x, y), house_parts.surface(plan), lift


def add(plan, box, lining):
    """Close the two corners over the curve with wall, and lay a ring of stones along it."""
    for n in plan.get("insets", []):
        if "arch" not in n:
            continue
        l, t, r, b, arch = (n[k] for k in ("left", "top", "right", "bottom", "arch"))
        w, rise = r - l, (b - t) * arch["rise"]
        count = max(16, round(w / 6))
        color, material, out = facing(plan, (l + r) / 2, t - 6)

        def drop(u):
            return rise * (1 - house_parts.curve(arch["shape"], u))

        for i in range(count):
            u = (2 * i + 1) / count - 1
            if (down := drop(u)) > 0.5:
                lining(l + w * (i + 0.5) / count, t + down / 2, out - 14.5, w / count + 0.1, down, 29, color, material)
        if arch["ring"]:
            stones = max(STONES, round(w / 14)) | 1
            for i in range(stones):
                a, c = (2 * i / stones - 1), (2 * (i + 1) / stones - 1)
                high, low = min(drop(a), drop(c)), max(drop(a), drop(c))
                tone = house_blocks.shade(arch["ring"], 0.95 if i % 2 else 1)
                box(l + w * (i + 0.5) / stones, t + (high - 22 + low) / 2, out + 2, w / stones - 0.8, low - high + 22, 6, tone)
