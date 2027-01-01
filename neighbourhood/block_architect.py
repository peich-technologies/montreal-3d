"""Compile an illustrated elevation into metric geometry in the municipal wall frame."""

import itertools
import json
import math
from pathlib import Path

from neighbourhood import house_blocks, house_parts


def plans():
    return json.loads(Path(__file__).with_suffix(".json").read_text())


def project(x, y, z, pose, shift):
    a, b, d = pose
    return (
        x + shift[0] + (x - 200 - a * 100) * z / (d - z),
        y + shift[1] + (y - 860 + b * 100) * z / (d - z),
    )


def fit_deck(corners):
    from scipy.optimize import least_squares

    def residual(p):
        l, r, y, z = p
        errors = []
        for v in corners:
            prediction = [
                u for x in [l, r] for u in project(x, y, z, v["pose"], v["shift"])
            ]
            errors.extend(a - b for a, b in zip(prediction, v["pixels"], strict=True))
        return errors

    left, top, right, _ = corners[0]["pixels"]
    return least_squares(
        residual,
        [left, right, top, 1],
        bounds=([-1000, -1000, -1000, 0], [2000, 2000, 2000, 5]),
    ).x


def rectangle(p, width):
    x = 200 + 50 * width - 100 * p["u"]
    y = 860 - 100 * p["y"]
    return x - 50 * p["w"], y - 50 * p["h"], x + 50 * p["w"], y + 50 * p["h"]


def cells(plan):
    l, t, r, b = plan["wall"]
    holes = [o[1:] for o in plan["openings"]]
    for a, h, c, s in holes:
        if not (l <= a < c <= r and t <= h < s <= b):
            raise ValueError((a, h, c, s))
    xs = sorted({l, r} | {x for hole in holes for x in hole[::2]})
    for x, u in itertools.pairwise(xs):
        top = t
        for y, v in sorted((y, v) for a, y, c, v in holes if a <= x and c >= u):
            if y < top:
                raise ValueError("Overlapping openings")
            if y > top:
                yield [
                    (x - 200) / 100,
                    (u - 200) / 100,
                    (860 - y) / 100,
                    (860 - top) / 100,
                ]
            top = v
        if b > top:
            yield [(x - 200) / 100, (u - 200) / 100, (860 - b) / 100, (860 - top) / 100]


def landing_flight(spec):
    """Two straight runs that meet at a square landing, as edges from top to foot.

    `head` is the middle of the top edge, `turn` the middle of the landing and `foot` the
    middle of the lowest edge. The runs leave the landing at a right angle.
    """
    count, span, (head, turn, foot) = spec
    half = span / 2

    def unit(p, q):
        size = math.hypot(q[0] - p[0], q[2] - p[2])
        if size <= half:
            raise ValueError("Landing too close to the end of the stair")
        return (q[0] - p[0]) / size, (q[2] - p[2]) / size, size - half

    ux, uz, first = unit(head, turn)
    vx, vz, second = unit(turn, foot)
    if abs(ux * vx + uz * vz) > 0.01:
        raise ValueError("Stair runs must meet at a right angle")
    upper = max(1, min(count - 1, round(count * first / (first + second))))
    drop = (foot[1] - head[1]) / count

    def edge(x, z, dx, dz, y):
        # Side -1 lies to the same hand as in `flight`.
        return [
            [(x - 200 + side * dz * half) / 100, (860 - y) / 100, (z - side * dx * half) / 100] for side in (-1, 1)
        ]

    rows = [
        edge(head[0] + ux * first * i / upper, head[2] + uz * first * i / upper, ux, uz, head[1] + drop * i)
        for i in range(upper + 1)
    ]
    level = head[1] + drop * upper
    far = edge(turn[0] + ux * half, turn[2] + uz * half, ux, uz, level)
    out = edge(turn[0] + vx * half, turn[2] + vz * half, vx, vz, level)
    # Turn round the inner corner, one side of the landing at a time.
    near = rows[-1]
    inner = min((0, 1), key=lambda s: math.dist(near[s], out[s]))
    corner = [None, None]
    corner[inner], corner[1 - inner] = near[inner], far[1 - inner]
    rows += [corner, out]
    lower = count - upper
    rows += [
        edge(
            turn[0] + vx * (half + second * i / lower),
            turn[2] + vz * (half + second * i / lower),
            vx,
            vz,
            level + drop * i,
        )
        for i in range(1, lower + 1)
    ]
    return rows


def flight(spec):
    """Sample a stair centreline at equal horizontal intervals, from top to foot."""
    import numpy as np
    from scipy.interpolate import PchipInterpolator

    count, span, route = spec
    x, y, z = np.array(route, dtype=float).T
    d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]
    if count < 2 or span <= 0 or y[-1] <= y[0] or min(np.diff(d)) <= 0:
        raise ValueError("Invalid stair")
    points = np.linspace(0, d[-1], count + 1)
    xx = PchipInterpolator(d, x)(points)
    zz = PchipInterpolator(d, z)(points)
    angle = np.arctan2(np.gradient(zz), np.gradient(xx))
    yy = np.linspace(y[0], y[-1], count + 1)
    return [
        [
            [
                (a - 200 + side * math.sin(theta) * span / 2) / 100,
                (860 - b) / 100,
                (c - side * math.cos(theta) * span / 2) / 100,
            ]
            for side in [-1, 1]
        ]
        for a, b, c, theta in zip(xx, yy, zz, angle, strict=True)
    ]


def climbed(plan):
    """The edges of a stair from top to foot. A second stair follows the first and starts higher than it ended."""
    if "landingFlight" in plan:
        return landing_flight(plan["landingFlight"])
    return flight(plan["flight"]) if "flight" in plan else []


DOORS = ("glazed", "small", "side", "double", "slider")


def construct(plan, width):
    l, t, r, g = plan["wall"]
    trim, stone, iron = (plan[k] for k in ("trim", "stone", "iron"))
    boxes, rods, panels, treads = [], [], [], []
    parts = []
    made, looks = plan.get("craft", {}), plan.get("looks", {})
    deep = []
    turn = None
    shops = iter(plan.get("shops", []))
    front = 0

    def box(x, y, z, w, h, d, color, surface=None, yaw=0):
        if plan.get("insets") and z + front < -13 and house_blocks.inset_at(plan, x, y):
            deep.append(len(boxes))
        if turn:
            deep.append(len(boxes))
            x, z = turn.place(x - 200, z)
            yaw = turn.yaw
        boxes.append(
            [
                width / 2 - (x - 200) / 100,
                (860 - y) / 100,
                (z + front) / 100,
                w / 100,
                h / 100,
                d / 100,
                color,
                *([0, yaw] if yaw or surface is not None else []),
                *([] if surface is None else [surface]),
            ]
        )
        return boxes[-1]

    def place(x, y, z=0):
        """The centre of a part in the same frame as the boxes, with its turn."""
        yaw = 0
        if turn:
            x, z = turn.place(x - 200, z)
            yaw = turn.yaw
        return [width / 2 - (x - 200) / 100, (860 - y) / 100, (z + front) / 100, yaw]

    def named(kind, first, x, y, z, w, h, *look, rods_from=None):
        """Name the boxes and rods drawn since `first`, so a close view can draw the part in full."""
        u, v, depth, yaw = place(x, y, z)
        own = [len(rods) if rods_from is None else rods_from, len(rods)]
        parts.append([kind, first, len(boxes), *own, u, v, depth, w / 100, h / 100, yaw, *look])

    def lining(*part):
        """A piece behind the front wall that keeps its true depth."""
        deep.append(len(boxes))
        return box(*part)

    def point(p):
        return [(p[0] - 200) / 100, (860 - p[1]) / 100, p[2] / 100]

    def rod(a, b, size=1.7, color=iron):
        rods.append([point(a), point(b), size / 100, color])

    def rail(a, b, height, color=iron, scroll=False, guard=None, outward=1):
        if house_blocks.guard(guard, a, b, height, color, outward, box, rod, rail):
            return
        n = max(1, round(math.dist(a, b) / 13))
        start = len(rods)

        def at(f, h):
            x, y, z = [u + (v - u) * f for u, v in zip(a, b)]
            return x, y - h, z

        for h in [10, height]:
            rod(at(0, h), at(1, h), 3.6 if h == height else 2, color)
        for j in range(n + 1):
            rod(
                at(j / n, 0 if j in (0, n) else 10),
                at(j / n, height),
                3.6 if j in (0, n) else 1.25,
                color,
            )
        if scroll:
            for j in range(2, n - 1, 5):
                for sign in [-1, 1]:
                    last = at(j / n, height / 2)
                    for k in range(1, 24):
                        theta = k * 0.36
                        radius = 19 - 0.72 * k
                        pt = at(
                            (j + sign * math.sin(theta) * radius / 13) / n,
                            height / 2 + sign * (19 - radius * math.cos(theta)),
                        )
                        rod(last, pt, 1.25, color)
                        last = pt
        parts.append(["rail", len(boxes), len(boxes), start, len(rods), point(a), point(b), height / 100, color, made.get("rail", "plain")])

    sashes = iter(plan.get("sashColors", []))

    def opening(kind, a, b, c, d):
        x, y, w, h = (a + c) / 2, (b + d) / 2, c - a, d - b
        if kind not in (
            "sash",
            "pair",
            "triple",
            "wide",
            "quad",
            "picture",
            "stair",
            "slider",
            "garage",
            "twin",
            "panel",
            "glazed",
            "solid",
            "wood",
            "double",
            "sidelights",
            "dark",
            "light",
            "red",
            "side",
            "small",
            "split",
            "ribbon",
            "block",
            "shop",
            "grid",
            "curtain",
            "louvre",
        ):
            raise ValueError(kind)
        door = kind in (
            "twin",
            "panel",
            "glazed",
            "solid",
            "wood",
            "double",
            "sidelights",
            "dark",
            "slider",
            "light",
            "red",
            "side",
            "small",
            "split",
        )
        panels.append(
            {
                "kind": "garage" if kind == "garage" else "door" if door else "window",
                "u": width / 2 - (x - 200) / 100,
                "y": (860 - y) / 100,
                "w": w / 100,
                "h": h / 100,
            }
        )
        if kind == "shop":
            house_blocks.storefront(plan, next(shops), (a, b, c, d), box)
            return
        if kind == "garage":
            box(x, y, -12, w, h, 12, plan.get("garage", "#282426"))
            for i in range(1, 6):
                box(x, b + h * i / 6, -5, w, 3, 4, "#352f29")
            return
        if kind in ("grid", "curtain", "louvre"):
            part = {"grid": house_parts.grid_window, "curtain": house_parts.curtain, "louvre": house_parts.louvre}
            part[kind](box, (a, b, c, d), plan.get("glassFrame", trim))
            return
        frame = plan.get("door", trim) if door else trim
        if kind in ("dark", "split"):
            frame = "#292522"
        if kind == "light":
            frame = "#d9d4c2"
        glass = plan.get("glass", "#505359")
        if kind == "block":
            box(x, y, -9, w, h, 8, "#a9b6b4")
            for i in range(1, max(2, round(w / 20))):
                box(a + w * i / max(2, round(w / 20)), y, -4, 1.4, h, 3, "#7f8a88")
            for i in range(1, max(2, round(h / 20))):
                box(x, b + h * i / max(2, round(h / 20)), -4, w, 1.4, 3, "#7f8a88")
            return
        if d > 550 and "shade" in plan and c < plan["decks"][0][1]:
            frame = plan["shade"]
        box(x, y, -12, w, h, 6, "#252322")
        box(x, y, -7, w - 2, h - 2, 5, frame)
        if kind in ("slider", "stair", "side"):
            cols = 2
            for i in range(cols):
                box(
                    x + (i - 0.5) * (w - 6) / cols,
                    y,
                    -2,
                    (w - 6) / cols - 5,
                    h - 14,
                    3,
                    glass,
                )
            if kind == "stair":
                for j in range(1, 6):
                    box(x, b + j * h / 6, 0, w, 5, 4, frame)
            if kind == "side":
                box(x + w * 0.225, d - 40, 0, w * 0.45, 80, 6, frame)
            return
        if plan.get("lintel", True) and d <= plan.get("lintelFloor", g):
            box(x, b - 15, 2, w + 41, 29, 10, stone)
            if not plan.get("plainLintel"):
                box(x, b - 33, 2, w * 0.49, 8, 11, stone)
            box(x, b + 1, 2, w + 41, 3, 11, "#706354")
        if plan.get("belt") and not door:
            box(x, b - 8, 2, w + 21, 16, 12, stone)
        if not door:
            glass = next(sashes, glass)
            n = {"pair": 2, "triple": 3, "wide": 3, "quad": 4}.get(kind, 1)
            if kind == "ribbon":
                n = max(2, round(w / 95))
            widths = plan.get("panes", {}).get(kind, [1] * n)
            start = a + 5
            for j, weight in enumerate(widths):
                unit = (w - 10) * weight / sum(widths)
                col = start + unit / 2
                start += unit
                span = unit - 5
                box(col, y, -4, span, h - 14, 2, glass)
                if "sashColors" not in plan and not plan.get("transoms"):
                    box(col, b + h * 0.27, -2.7, span, h * 0.48 - 7, 1, "#626366")
                for i in range(1, 1 if plan.get("transoms") else 10):
                    box(
                        col - span * 0.5 + i * span / 10,
                        y,
                        -2,
                        1,
                        h - 17,
                        0.5,
                        glass if plan.get("sashColors") and d > 550 else "#656363",
                    )
                if kind not in ("picture", "pair", "ribbon") and kind not in plan.get(
                    "panes", {}
                ):
                    box(col, y, -1, span, 4, 4, plan.get("sashTrim", trim))
            if plan.get("transoms"):
                box(x, b + 19, 0, w - 10, 28, 4, "#4b4644")
                box(x, b + 37, 0, w, 6, 7, trim)
            if kind == "triple":
                box(x, b + 38, 0, w, 6, 8, trim)
            if "sashTrim" in plan:
                for edge in (a + 4, c - 4):
                    box(edge, y, -1, 8, h, 6, frame)
                box(x, b + 5, 0, w, 10, 5, frame)
            box(x, d + 5, 5, w + 23, 10, 21, stone)
            box(x, d - 2, 0, w + 3, 4, 15, trim)
            return
        if kind == "sidelights":
            part = plan["sidelights"]
            pitch = part["pitch"]
            pane = part["pane"]
            leaf = 2 * pitch - pane - 14
            if not (
                0 < part["glass"] < leaf
                and pane > 0
                and 2 * pitch + pane < w
                and h > 110
            ):
                raise ValueError("Invalid sidelight dimensions")
            glass = plan.get("doorGlass", "#383b3b")
            box(x, b + 18, -2, w - 12, 24, 4, glass)
            box(x, b + 36, 0, w, 6, 6, frame)
            for s in (-1, 1):
                box(x + s * pitch, y, 0, pane, h - 88, 5, glass)
                box(x + s * leaf / 2, y + 18, 1, 4, h - 36, 6, stone)
            box(x, y, 0, part["glass"], h - 88, 5, glass)
            box(x - leaf / 2 + 8, d - 91, 4, 5, 19, 6, "#745835")
            box(x - leaf / 2 + 8, d - 91, 8, 6, 6, 6, "#ad9461")
            return
        transom = kind in ("panel", "twin", "double") or h > 236
        if transom:
            box(x, b + 17, -4, w - 12, 23, 3, "#383638")
        top = b + (39 if transom else 6)
        wood = kind in ("wood", "dark")
        leaf = plan.get("leaf", "#654133" if wood else frame)
        if kind == "red":
            leaf = "#84292c"
        if kind == "light":
            leaf = frame
        if kind == "split":
            glass = plan.get("doorGlass", glass)
            if plan.get("doorGlass") and d < 550:
                for side in (-1, 1):
                    box(x + side * w * 0.264, top + 78, 0, w * 0.29, 136, 5, glass)
                    box(x + side * w * 0.264, top + 55, 3, w * 0.3, 4, 5, frame)
                return
            box(x + w * 0.30, (top + d) / 2, 0, w * 0.32, d - top, 5, glass)
            box(x - w * 0.16, (top + d) / 2, 0, w * 0.52, d - top - 15, 4, glass)
            for i in range(1, 5):
                box(x - w * 0.16, top + i * (d - top) / 5, 3, w * 0.56, 4, 4, frame)
            return
        box(x, (top + d) / 2, -3, w - 13, d - top, 3, leaf)
        for j in [-1, 1]:
            box(x + j * (w / 2 - 4), y, -1, 6, h - 3, 6, frame)
        for j in [-1, 0, 1]:
            for yy, hh in [(d - 59, 88), (top + 22, 23)]:
                box(
                    x + j * w * 0.225,
                    yy,
                    -1,
                    w * 0.19,
                    hh,
                    2,
                    "#897c69" if wood else "#b0a796",
                )
                box(x + j * w * 0.225, yy, 0, w * 0.19 - 4, hh - 6, 2, leaf)
        if kind == "small":
            box(x, top + 42, 1, w * 0.52, 38, 5, "#403e3c")
        elif kind == "panel":
            box(x, top + 68, 0, w * 0.28, 52, 4, "#241f20")
        elif kind in ("twin", "double"):
            for f in [-1, 1]:
                box(x + f * w * 0.19, top + 55, 0, w * 0.20, 81, 4, "#424042")
        elif kind == "red":
            box(x, top + 35, 0, w * 0.68, 46, 4, "#655654")
            if d > 550:
                box(x, d - 70, 0, w * 0.68, 104, 4, "#625553")
        elif kind != "solid":
            box(x, top + 63, 0, w * 0.61, 101, 4, "#383b3b")
        box(a + 13, d - 91, 3, 5, 19, 6, "#745835")
        box(a + 13, d - 91, 7, 6, 6, 6, "#ad9461")
        if d > 550 and plan.get("mailboxes", True):
            box(c + 34 if a - 50 < l else a - 34, d - 131, 6, 30, 19, 12, "#443d37")

    special = any(k in plan for k in ("bays", "roofline", "zones", "insets", "gable", "slates"))
    wall = list(house_blocks.wall(plan, cells) if special else cells(plan))
    if "gable" in plan:
        # The slopes of the roof cover this wall, so its cap stays out of sight behind it.
        box((l + r) / 2, plan["gable"]["eave"] + 5, -60, r - l - 5, 7, 40, plan.get("cap", "#b7b4a7"))
    else:
        cap = plan.get("cap", "#b7b4a7")
        for a, b in house_blocks.between(plan, l, r):
            first, over = len(boxes), 5 if (a, b) == (l, r) else 0
            if first:
                deep.append(first)
            box((a + b) / 2, t - 3, -40, b - a + over, 7, 96, cap)
            named("cap", first, (a + b) / 2, t - 3, 0, b - a + over, 7, made.get("flashing", cap), made.get("courses", 0), int(made.get("pattern", False)))
    # Cut the foundation facing around thresholds that meet the pavement.
    spans = []
    start = l
    for a, b in sorted((a, b) for _, a, _, b, sill in house_blocks.holes(plan) if sill > g - 36):
        if start < a:
            spans.append((start, a))
        start = max(start, b)
    if start < r:
        spans.append((start, r))
    for a, b in spans[:1]:
        box((a + b) / 2, g - 18, 1, b - a, 36, 4, "#928373")
    box((l + r) / 2, g + 4, 226, r - l, 8, 450, "#797452")
    for a, b in spans[1:]:
        box((a + b) / 2, g - 18, 1, b - a, 36, 4, "#928373")
    for x in plan.get("diamonds", []):
        for j in range(-9, 10):
            box(x, t + 46 + j * 2, 2, 38 - 4 * abs(j), 2, 7, stone)
    if plan.get("cornice"):
        color = plan.get("corniceColor", stone)
        for a, b, top, out, turn in house_blocks.crowned(plan):
            first = len(boxes)
            for j in [9, 22, 62]:
                box((a + b) / 2, top + j, out + 5, b - a, 8, 17, color)
            for x in range(round(a) + 8, round(b) - 5, 22):
                box(x, top + 34, out + 5, 11, 18, 13, color)
            named("cornice", first, (a + b) / 2, top, out, b - a, 66, color)
        turn = None
    if plan.get("band"):
        box((l + r) / 2, g - 55, 2, r - l, 76, 6, "#736960")
        box((l + r) / 2, g - 94, 4, r - l, 9, 13, "#514c46")
        for xx in range(l + 32, r - 30, 42):
            for j in range(5):
                box(xx + 7 * j, t + 78 + 5 * min(j, 4 - j), 4, 7, 6, 9, "#775337")
        for xx in [l + 31, r - 29]:
            box(xx, t + 46, 3, 38, 103, 11, "#ac865e")
            rod((xx + 16, t + 115, 7), (xx + 16, g, 7), 6, "#797164")
    if plan.get("quoins"):
        for y in range(t + 50, g, 52):
            for x in [l + 16, r - 16]:
                box(x, y, 2, 32, 13, 6, stone)
    if plan.get("arch"):
        for x in range(-140, 141, 5):
            rise = 48 * (1 - (x / 141) ** 2)
            box((l + r) / 2 + x, t - rise / 2, 0, 5, rise, 24, plan["brick"])
            box((l + r) / 2 + x, t - rise, -1, 6, 10, 29, plan["cap"])
    for left, right, eave, rise, depth, thickness, color in plan.get("gables", []):
        if left >= right or min(rise, depth, thickness) <= 0:
            raise ValueError("Invalid gable")
        mid = (left + right) / 2
        peak = (mid, eave - rise, depth)
        for edge in (left, right):
            rod((edge, eave, depth), peak, thickness, color)
        count = math.ceil(rise / 5)
        for j in range(count):
            height = rise / count
            box(
                mid,
                eave - (j + 0.5) * height,
                depth / 2,
                (right - left) * (1 - (j + 0.5) / count),
                height,
                depth,
                plan["brick"],
            )
    for left, right, top, depth, drop, color in house_blocks.bands(plan):
        bay = house_blocks.bay_at(plan, (left + right) / 2, top)
        front = bay["projection"] if bay else 0
        box(
            (left + right) / 2,
            top + drop / 2,
            depth / 2,
            right - left,
            6,
            math.hypot(drop, depth),
            color,
        )
        boxes[-1].append(-math.atan2(drop, depth))
        box(
            (left + right) / 2,
            top + drop + 5,
            depth,
            right - left,
            8,
            7,
            plan.get("fascia", trim),
        )
    front = 0
    if "fence" in plan:
        depth, height, left, right, color = plan["fence"]
        for start, end in [(l, left), (right, r)]:
            if end > start:
                rail((start, g, depth), (end, g, depth), height, color)
    for o in plan["openings"]:
        own = looks.get(tuple(o))
        front = house_blocks.face(plan, (o[1] + o[3]) / 2, (o[2] + o[4]) / 2)
        if o[0] == "shop":
            front = 0
        turn = house_blocks.slant_at(plan, (o[1] + o[3]) / 2, (o[2] + o[4]) / 2)
        if turn:
            front = 0
            o = [o[0], 200 + turn.spread(o[1]), o[2], 200 + turn.spread(o[3]), o[4]]
        first = len(boxes)
        opening(*o)
        kind, a, b, c, d = o
        family = "window" if kind in ("sash", "pair", "triple", "picture", "stair") else "door" if kind in DOORS else None
        if family:
            frame, leaf = (plan.get("door", trim), plan.get("leaf", trim)) if family == "door" else (trim, None)
            if own:
                frame, leaf = own["frame"], leaf and own["leaf"]
            rest = own["rest"] if own else []
            named(family, first, (a + c) / 2, (b + d) / 2, 0, c - a, d - b, kind, frame, *([leaf] if leaf else []), *rest)
            if plan.get("lintel", True) and d <= plan.get("lintelFloor", g) and kind not in ("slider", "stair", "side"):
                named("head", len(boxes), (a + c) / 2, b, 0, c - a, 0, "lintel", stone)
        turn = None
        front = 0
    house_blocks.add(plan, box, rod, rail, lining, cells, named, lambda: len(boxes))
    signs = house_parts.boards(plan, box, house_blocks.face)
    for x, y, w, h, z, d, color, *facing in plan.get("details", []):
        box(x, y, z, w, h, d, color, *facing)

    def base(a, b, y, z, color):
        """What closes the space under an entrance landing."""
        if skirt == "solid":
            box((a + b) / 2, (g + y) / 2, z / 2 - 3, b - a - 5, g - y, z - 7, plan.get("skirt", {}).get("color", color))
            return
        if skirt == "lattice":
            tint = plan["skirt"]["color"]
            for start, end in (((a + 5, z - 8), (b - 5, z - 8)), ((a + 5, 2), (a + 5, z - 8)), ((b - 5, 2), (b - 5, z - 8))):
                house_blocks.lattice(start, end, y + 18, g, rod, tint)

    def stringer(run, going):
        """A masonry wall along one side of the entrance steps, capped with stone."""
        if not plan.get("cheeks"):
            return
        (x0, y0, z0), (x1, y1, z1) = run
        count = max(1, round(math.hypot(x1 - x0, z1 - z0) / going))
        for i in range(count):
            f = (i + 0.5) / count
            u, v, w = (p + (q - p) * f for p, q in zip(*run))
            wide = abs(x1 - x0) / count if abs(x1 - x0) > 1 else 22
            thick = abs(z1 - z0) / count if abs(z1 - z0) > 1 else 22
            top = v - 34
            box(u, (top + g) / 2, w, wide, g - top, thick, plan["cheeks"])
            box(u, top - 3, w, wide + (6 if wide == 22 else 0), 6, thick + (6 if thick == 22 else 0), "#c7bcaa")

    approaches = iter(plan.get("approaches", []))
    leaves = iter(plan.get("stepSides", []))
    skirt = plan.get("skirt", {}).get("style", "open" if plan.get("open") else "solid")
    for a, b, y, depth, style in plan.get("decks", []):
        z = depth * 100
        low = style == "low"
        color = plan.get("fascia", trim) if not low else plan.get("base", "#aba292")
        if style == "canopy":
            color = plan.get("canopyColor", color)
        if style == "awning":
            color = plan["awning"]
        if style == "awning" and "awningDrop" in plan:
            drop = plan["awningDrop"]
            span = (b - a) / 24
            for i in range(24):
                fabric = plan["stripe"] if i % 2 else color
                x = a + (i + 0.5) * span
                box(x, y + drop / 2, z / 2, span + 0.1, 3, math.hypot(z, drop), fabric)
                boxes[-1].append(-math.atan2(drop, z))
                box(x, y + drop + 10, z, span + 0.1, 21, 3, fabric)
                for edge in (a, b):
                    height = (1 - (i + 0.5) / 24) * drop + 20
                    box(
                        edge,
                        y + drop + 20 - height / 2,
                        (i + 0.5) * z / 24,
                        3,
                        height,
                        z / 24 + 0.2,
                        fabric,
                    )
            for x in (a + 41, b - 41):
                rod(
                    (x, y + drop - 14, z - 27),
                    (x, plan["pillarEnd"], z - 27),
                    plan["pillars"],
                    plan["pillarColor"],
                )
            continue
        thick = 32 if style == "scroll" else 30 if plan.get("band") and not low else 18
        first = len(boxes)
        box((a + b) / 2, y + thick / 2, z / 2, b - a, thick, z, color)
        box((a + b) / 2, y + 3, z, b - a + 10, 7, 10, color)
        if style in ("plain", "access"):
            under = [made["underside"], made["underside_color"] or color] if made else []
            named("deck", first, (a + b) / 2, y, 0, b - a, thick, depth, made.get("floor_edge") or color, *under)
        if style == "scroll":
            for i in range(a, b, 21):
                box(i, y + thick / 2, z, 2, thick, 4, trim)
            box((a + b) / 2, y + thick, z, b - a + 4, 5, 7, trim)
        if style in ("canopy", "awning", "roof"):
            if style == "awning":
                for j in range(a, b, 12):
                    box(j, y + 12, z, 12, 24, 8, color if (j - a) % 24 else "#9f998b")
            if style == "roof" and "roofProfile" in plan:
                profile = plan["roofProfile"]
                rise, inset, setback, count = (
                    profile[k] for k in ("rise", "inset", "setback", "courses")
                )
                if not (
                    rise > 0
                    and 0 <= 2 * inset < b - a
                    and 0 <= setback < z
                    and isinstance(count, int)
                    and count >= 2
                ):
                    raise ValueError("Invalid roof profile")
                for j in range(count):
                    f = j / (count - 1)
                    depth = z - setback * f
                    box(
                        (a + b) / 2,
                        y - rise * (j + 0.5) / count,
                        depth / 2,
                        b - a - 2 * inset * f,
                        rise / count,
                        depth,
                        profile["color"],
                    )
            elif style == "roof":
                for j in range(14):
                    box(
                        (a + b) / 2,
                        y - j * 6,
                        z / 2 - j * 2,
                        b - a - j * 6,
                        7,
                        z - j * 4,
                        plan["cap"],
                    )
            if plan.get("pillars"):
                for x in [a + 24, b - 24]:
                    rod(
                        (x, y, z - 12),
                        (x, plan.get("pillarEnd", g), z - 12),
                        plan["pillars"],
                        plan.get("pillarColor", trim),
                    )
            continue
        height = plan.get("postHeight", 64) if low else plan.get("railHeight", 87)
        ways = house_blocks.ways(plan, a, b, y) if style == "access" else []
        if plan.get("band") and style == "access":
            for j in range(a + 3, b, 9):
                box(j, y + thick / 2, z, 1.6, thick, 2, "#625746")
        lateral = low and plan.get("entrySide") == "right"
        aside = next(leaves, "front") if low else "front"
        if aside not in house_blocks.STEP_SIDES:
            raise ValueError(aside)
        for x in [a + 4, b - 4]:
            if lateral and x == b - 4:
                continue
            if low and plan.get("railFree"):
                continue
            if (aside == "left" and x == a + 4) or (aside == "right" and x == b - 4):
                continue
            if ("left" in ways and x == a + 4) or ("right" in ways and x == b - 4):
                continue
            bridge = plan.get("bridge", [])
            if bridge == [a, b, y]:
                continue
            # The railing of a balcony stands open where a landing joins it to the next one.
            joined = bridge[2:] == [y] and (x == a + 4 and bridge[1] == a or x == b - 4 and bridge[0] == b)
            start = max(d[3] for d in plan["decks"] if d[:3] == bridge) * 100 if joined else 3
            if z - 3 - start < 5:
                continue
            rail(
                (x, y, start),
                (x, y, z - 3),
                height,
                (
                    plan["guard"]
                    if "supports" in plan and "guard" in plan and not low
                    else iron
                ),
                guard=plan.get("guardStyle"),
                outward=-1 if x == a + 4 else 1,
            )
        if style == "pad":
            continue
        if not low:
            guard = plan.get("guard", iron)
            gaps = sorted(w for w in ways if isinstance(w, list))
            if gaps:
                for start, end in zip([a + 4, *(g[1] for g in gaps)], [*(g[0] for g in gaps), b - 4]):
                    if end - start > 3:
                        rail(
                            (start, y, z - 3),
                            (end, y, z - 3),
                            height,
                            guard,
                            guard=plan.get("guardStyle"),
                        )
            else:
                rail(
                    (a + 4, y, z - 3),
                    (b - 4, y, z - 3),
                    height,
                    guard,
                    style == "scroll",
                    guard=plan.get("guardStyle"),
                )
            if "supports" in plan:
                floor = next(deck[2] for deck in plan["decks"] if deck[4] == "low")
                for x, depth, gap in plan["supports"]:
                    for offset in [-gap / 2, gap / 2] if gap else [0]:
                        rod(
                            (x + offset, y + thick, depth),
                            (x + offset, floor, depth),
                            2.4 if gap else 7,
                        )
                box((a + b) / 2, y + thick - 3, z + 1, b - a, 3, 4, "#7c7261")
            elif plan.get("posts", True) and y not in plan.get("borne", ()):
                for x in (
                    [a + 4, (a + b) / 2, b - 4] if style == "scroll" else [a + 4, b - 4]
                ):
                    end = next(
                        (v[2] for v in plan["decks"] if v[2] > y and v[0] <= x <= v[1]),
                        g,
                    )
                    start = len(rods)
                    for f in [-1, 1]:
                        rod((x + f * 8, y + thick, z - 7), (x + f * 8, end, z - 7), 3)
                    foot = (x, y + thick, z - 7), (x, end, z - 7)
                    parts.append(["post", len(boxes), len(boxes), start, len(rods), *map(point, foot), iron, made.get("posts", "twin_bars")])
                rod((b, y + thick, 8), (b, g, 8), 7, trim)
            continue
        x, w, n = next(approaches) if "approaches" in plan else plan["entry"]
        going = plan.get("going", 32)
        if going <= 0:
            raise ValueError("Invalid tread depth")
        if lateral:
            if not 0 <= x - w / 2 < x + w / 2 <= z or g <= y or n < 1:
                raise ValueError("Invalid side approach")
            rail((a + 4, y, z), (b - 4, y, z), height)
            for i in range(1, n):
                rise = (g - y) * (1 - i / n)
                treads.append(len(boxes))
                box(b + going * (i - 0.5), g - rise / 2, x, going, rise, w, color)
            continue
        if aside != "front":
            side = -1 if aside == "left" else 1
            edge, across = (a if side < 0 else b), min(z - 6, 110)
            middle, foot = z - across / 2, edge + side * going * (n - 1)
            if g <= y or n < 1 or across < 50:
                raise ValueError("Invalid side steps")
            if not plan.get("railFree"):
                rail((a + 4, y, z - 3), (b - 4, y, z - 3), height)
            base(a, b, y, z, color)
            for i in range(1, n):
                drop = (g - y) * i / n
                treads.append(len(boxes))
                u = edge + side * going * (i - 0.5)
                if skirt == "solid":
                    box(u, (y + drop + g) / 2, middle, going, g - y - drop, across, color)
                else:
                    box(u, y + drop + 3, middle, going, 6, across, plan.get("tread", "#8b857b"))
                box(edge + side * going * i, y + drop + 2, middle, 6, 4, across + 4, plan.get("nosing", "#c7bcaa"))
            for depth in (z - 3, z - across + 3):
                run = [(edge, y, depth), (foot, g - (g - y) / n, depth)]
                stringer(run, going)
                if n > 1 and not plan.get("unrailedSteps") and not plan.get("cheeks"):
                    rail(*run, height, plan.get("handrail", trim))
            box(foot + side * 50, g + 1, (z - across + 480) / 2, 100, 3, 480 - z + across, "#b3ac9c")
            continue
        if not a <= x - w / 2 < x + w / 2 <= b or g <= y or n < 1:
            raise ValueError("Invalid approach")
        for start, end in [(a + 4, x - w / 2), (x + w / 2, b - 4)]:
            if plan.get("railFree"):
                continue
            segments = [(start, end)]
            if "flight" in plan:
                _, span, route = plan["flight"]
                foot, level, depth = route[-1]
                if level == y and abs(depth - z) < 1:
                    segments = [
                        (start, min(end, foot - span / 2)),
                        (max(start, foot + span / 2), end),
                    ]
            for left, right in segments:
                if right - left > 2:
                    rail((left, y, z), (right, y, z), height)
        base(a, b, y, z, color)
        if plan.get("ramp"):
            head = y + 14
            run = 478 - z
            box(
                x,
                (head + g) / 2 + 5,
                z + run / 2,
                w,
                10,
                math.hypot(run, g - head),
                color,
            )
            boxes[-1].append(-math.atan2(g - head, run))
            for side in [x - w / 2, x + w / 2]:
                if plan.get("open"):
                    rod((side, y + 6, z), (side, g, z + going * (n - 1)), 8, iron)
                rail((side, head, z), (side, g, 478), height, plan["handrail"])
            continue
        for i in range(1, n):
            drop = (g - y) * i / n
            treads.append(len(boxes))
            if skirt != "solid":
                box(x, y + drop + 3, z + going * (i - 0.5), w, 6, going, plan.get("tread", "#645749"))
            else:
                box(
                    x,
                    (y + drop + g) / 2,
                    z + going * (i - 0.5),
                    w,
                    g - y - drop,
                    going,
                    color,
                )
            box(x, y + drop + 2, z + going * i, w + 4, 4, 6, plan.get("nosing", "#c7bcaa"))
        for side in (x - w / 2, x + w / 2):
            stringer([(side, y, z), (side, g - (g - y) / n, z + going * (n - 1))], going)
        if (
            n > 1
            and not plan.get("cheeks")
            and not plan.get("unrailedSteps")
            and x not in plan.get("unrailedAt", [])
        ):
            for side in [x - w / 2, x + w / 2]:
                if plan.get("open"):
                    rod((side, y + 6, z), (side, g, z + going * (n - 1)), 8, iron)
                rail(
                    (side, y, z),
                    (side, g - (g - y) / n, z + going * (n - 1)),
                    height,
                    plan.get("handrail", trim),
                )
        box(
            x,
            g + 1,
            (z + going * (n - 1) + 480) / 2,
            w + 20,
            3,
            480 - z - going * (n - 1),
            "#b3ac9c",
        )
    return {
        "slender": plan.get("slender", False),
        "ashlar": plan.get("ashlar", False),
        "flight": [edge for stair in (plan, *plan.get("otherStairs", ())) for edge in climbed(stair)] or None,
        **({"stair": plan["stair"]} if "stair" in plan else {}),
        "iron": iron,
        "brick": plan["brick"],
        "wallCells": wall,
        "boxes": boxes,
        "rods": rods,
        "panels": panels,
        "treads": treads,
        "parts": parts,
        "drawn": True,
        "terrain": {"street": (860 - g) / 100},
        **({"roof": (860 - t) / 100} if special else {}),
        **({"deep": deep, "insets": house_blocks.openings_in_metres(plan)} if plan.get("insets") else {}),
        **house_blocks.outside(plan, deep),
        **({"signs": signs} if signs else {}),
    }
