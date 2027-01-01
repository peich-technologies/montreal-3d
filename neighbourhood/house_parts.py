"""Façade parts of shops, apartment blocks, schools and porches, each set by its own dimensions.

Plans use centimetres: x to the right, y down with the ground at 860, z towards the street.
"""

import math
from collections import defaultdict

import numpy as np

from neighbourhood import house_slates
from neighbourhood.house_colour import lab
from neighbourhood.house_reader import NUMBER, choice, many, thing
from neighbourhood.wall_textures import SURFACES

GLASS = "#4c585f"
# A support belongs to a balcony or a floor whose level is this many centimetres from its end, and may stand this far past its side.
REACH, ASIDE = 95, 25
# How far a dormer stands before the foot of the sloping band behind it.
CLEAR_OF_BAND = 25
ARCHES = ("round", "curved", "pointed")
PORCHES = ("glazed", "masonry")
PORCH_ROOFS = ("flat", "sloped", "gable")
COLOR = {"type": "string", "description": "#rrggbb"}
PLACE = dict(left=NUMBER, right=NUMBER, top=NUMBER, bottom=NUMBER)
SCHEMA = thing(
    arches=many(thing(id={"type": "string"}, shape=choice(*ARCHES), rise=NUMBER)),
    pilasters=many(thing(x=NUMBER, width=NUMBER, top=NUMBER, bottom=NUMBER, projection_m=NUMBER, color=COLOR)),
    corner_stones=thing(left={"type": "boolean"}, right={"type": "boolean"}, color=COLOR),
    columns=many(
        thing(x=NUMBER, width=NUMBER, top=NUMBER, bottom=NUMBER, out_m=NUMBER, round={"type": "boolean"}, color=COLOR)
    ),
    fins=many(thing(**PLACE, count={"type": "integer"}, depth_m=NUMBER, color=COLOR)),
    porches=many(
        thing(
            door={"type": "string"}, left=NUMBER, right=NUMBER, top=NUMBER, depth_m=NUMBER, kind=choice(*PORCHES),
            roof=choice(*PORCH_ROOFS), color=COLOR, door_color=COLOR, roof_color=COLOR,
        )
    ),
    dormers=many(thing(x=NUMBER, width=NUMBER, top=NUMBER, bottom=NUMBER, color=COLOR)),
    signs=many(thing(**PLACE, board={"type": ["string", "null"]}, letters=COLOR, text={"type": "string"})),
)
# The least a support of brick measures, in centimetres, and how near its colour comes to the wall.
PIER, ALIKE = 24, 10
MATERIALS = {"brick": None, "stone": "cut_stone"}


def surface(plan, material=None):
    """Tile number of a named material. Plain brick takes the surface of the main wall."""
    name = MATERIALS.get(material, material) or plan.get("surface", "smooth_brick")
    return SURFACES.index(name)


def curve(shape, u):
    """Height of an arch from 0 at its springing to 1, for u from -1 to 1."""
    if shape == "pointed":
        return (math.sqrt(max(0, 4 - (1 + abs(u)) ** 2))) / math.sqrt(3)
    return math.sqrt(max(0, 1 - u * u)) if shape == "round" else 1 - u * u


def arches(plan, box, lining, face, named, drawn):
    """Round, pointed or gently curved tops: wall fills the corners of the cut-out."""
    looks = {o[1:]: v for o, v in plan.get("looks", {}).items()}
    for a in plan.get("arches", []):
        first = drawn()
        l, t, r, _ = a["box"]
        rise, w = a["rise"], r - l
        if a["shape"] not in ARCHES or not 0 < rise < a["box"][3] - t:
            raise ValueError("Invalid arch")
        lift = face(plan, (l + r) / 2, t + rise)
        count = max(12, round(w / 6))
        for i in range(count):
            u = (2 * i + 1) / count - 1
            drop = rise * (1 - curve(a["shape"], u))
            x = l + w * (i + 0.5) / count
            if drop > 0.5:
                lining(x, t + drop / 2, lift - 14.5, w / count + 0.1, drop, 29, a.get("color") or plan["brick"], surface(plan))
            if a.get("trim"):
                box(x, t + drop - 5, lift + 2, w / count + 0.4, 12, 7, a["trim"])
        look = looks.get(tuple(a["box"]), {"frame": plan["trim"], "head": "none"})
        named(
            "arch", first, (l + r) / 2, t + rise / 2, lift, w, rise, a["shape"], a.get("color") or plan["brick"],
            surface(plan), a.get("trim") or look["frame"], look["head_color"] if look["head"] == "brick_arch" else "",
        )


def panes(box, rect, columns, rows, frame, glass=GLASS, bar=5):
    """A field of glass behind a regular grid of bars."""
    l, t, r, b = rect
    x, y, w, h = (l + r) / 2, (t + b) / 2, r - l, b - t
    box(x, y, -12, w, h, 6, "#1f2428")
    box(x, y, -6, w - 2, h - 2, 3, glass)
    for i in range(columns + 1):
        box(l + (w - bar) * i / columns + bar / 2, y, -2, bar, h, 6, frame)
    for i in range(rows + 1):
        box(x, t + (h - bar) * i / rows + bar / 2, -2, w, bar, 6, frame)


def grid_window(box, rect, frame):
    """An industrial or school window with many small panes."""
    l, t, r, b = rect
    panes(box, rect, max(2, round((r - l) / 48)), max(2, round((b - t) / 45)), frame, bar=3.5)


def curtain(box, rect, frame):
    """A wall of glass, with a deeper bar at every floor."""
    l, t, r, b = rect
    panes(box, rect, max(1, round((r - l) / 125)), max(1, round((b - t) / 145)), frame, bar=6)


def louvre(box, rect, frame):
    l, t, r, b = rect
    box((l + r) / 2, (t + b) / 2, -8, r - l, b - t, 6, "#23272a")
    count = max(3, round((b - t) / 12))
    for i in range(count):
        box((l + r) / 2, t + (b - t) * (i + 0.5) / count, -3, r - l, (b - t) / count * 0.55, 7, frame)


def piers(plan, box, clear):
    """Flat vertical strips that stand a little before the wall."""
    for p in plan.get("pilasters", []):
        for x0, y0, x1, y1 in clear(p["x"] - p["width"] / 2, p["x"] + p["width"] / 2, p["top"], p["bottom"]):
            box((x0 + x1) / 2, (y0 + y1) / 2, p["depth"] / 2, x1 - x0, y1 - y0, p["depth"], p["color"], surface(plan, p.get("material")))


def quoins(plan, box):
    """Corner stones that alternate between long and short."""
    q = plan.get("cornerStones")
    if not q:
        return
    l, t, r, g = plan["wall"]
    count = max(2, round((g - t) / 31))
    height = (g - t) / count
    for i in range(count):
        w = 44 if i % 2 else 26
        for side, x in (("left", l + w / 2), ("right", r - w / 2)):
            if side in q["sides"]:
                box(x, t + height * (i + 0.5), 2, w, height - 1.6, 6, q["color"], surface(plan, "cut_stone"))


def columns(plan, box):
    """Free-standing supports: an eight-sided shaft between a base and a cap, or a square pier."""
    for c in plan.get("columns", []):
        x, w, z, tall = c["x"], c["width"], c["out"], c["bottom"] - c["top"]
        if w <= 0 or tall <= 0:
            raise ValueError("Invalid column")
        y = (c["top"] + c["bottom"]) / 2
        if not c["round"]:
            box(x, y, z, w, tall, w, c["color"], surface(plan) if c.get("masonry") else None)
            continue
        side = w * 0.93
        for turn in (0, math.pi / 4):
            box(x, y, z, side, tall, side, c["color"], None, turn)
        for end in (c["top"] + 5, c["bottom"] - 5):
            box(x, end, z, w * 1.3, 10, w * 1.3, c["color"])


def fins(plan, box):
    """A row of thin blades standing out from the front."""
    for f in plan.get("fins", []):
        for i in range(f["count"]):
            x = f["left"] + (f["right"] - f["left"]) * (i + 0.5) / f["count"]
            box(x, (f["top"] + f["bottom"]) / 2, f["depth"] / 2, 6, f["bottom"] - f["top"], f["depth"], f["color"])


def sloped(box, x, y, z, w, run, drop, color):
    """A sheet that falls towards the street from a line at (y, z)."""
    piece = box(x, y + drop / 2, z + run / 2, w, 5, math.hypot(run, drop) + 2, color)
    piece.append(-math.atan2(drop, run))


def porches(plan, box):
    """An enclosed vestibule in front of a door, with its own door and roof."""
    for p in plan.get("porches", []):
        l, r, t, b, out = (p[k] for k in ("left", "right", "top", "bottom", "depth"))
        kind, roof, color, w = p["kind"], p["roof"], p["color"], r - l
        if kind not in PORCHES or roof not in PORCH_ROOFS or w < 80 or b - t < 180 or out < 40:
            raise ValueError("Invalid porch")
        x, y, h = (l + r) / 2, (t + b) / 2, b - t
        tile = surface(plan, p.get("material")) if kind == "masonry" else None
        door = min(100, w - 24)
        head = max(t + 8, b - 215)
        thick = 14 if tile is not None else 7
        for side in (l + thick / 2, r - thick / 2):
            if tile is not None:
                box(side, y, out / 2, thick, h, out, color, tile)
                continue
            box(side, b - 35, out / 2, thick, 70, out, color)
            box(side, t + 6, out / 2, thick, 12, out, color)
            box(side, y, out / 2, 3, h, out - 6, GLASS)
            for z in (4, out - 4):
                box(side, y, z, thick, h, 7, color)
        for a, c in ((l, x - door / 2), (x + door / 2, r)):
            if c - a < 2:
                continue
            if tile is not None or c - a < 25:
                box((a + c) / 2, y, out - thick / 2, c - a, h, thick, color, tile)
                continue
            box((a + c) / 2, b - 35, out - 4, c - a, 70, 7, color)
            box((a + c) / 2, (t + b - 70) / 2, out - 5, c - a, h - 70, 3, GLASS)
            for edge in (a + 3, c - 3):
                box(edge, y, out - 4, 6, h, 8, color)
        if head - t > 2:
            box(x, (t + head) / 2, out - thick / 2, door, head - t, thick, color, tile)
        leaf = p["door"]
        box(x, (head + b) / 2, out - 7, door, b - head, 4, leaf)
        box(x, head + (b - head) * 0.42, out - 4, door * 0.66, (b - head) * 0.66, 2, GLASS)
        box(x - door / 2 + 12, b - 95, out - 2, 5, 18, 5, "#a8925f")
        cap = p["roofColor"]
        if roof == "flat":
            box(x, t - 7, out / 2 + 3, w + 14, 14, out + 6, cap)
        elif roof == "sloped":
            rise = min(60, out * 0.45)
            sloped(box, x, t - rise, 0, w + 16, out + 12, rise, cap)
            for i in range(6):
                tall = rise * (1 - (i + 0.5) / 6)
                box(x, t - tall / 2, out * (i + 0.5) / 6, w, tall, out / 6 + 0.2, color)
        else:
            rise, n = p["rise"], 14
            for i in range(n - 1):
                box(x, t - rise * (i + 0.5) / n, out - 5, w * (1 - (i + 1) / n), rise / n + 0.3, 10, color, tile)


def porch_roofs(plan):
    """The two slopes over each pointed porch and the boards along their front edge, in plan metres."""
    faces = []
    for p in plan.get("porches", []):
        if p["roof"] != "gable":
            continue
        middle, base, out = ((p["left"] + p["right"]) / 2 - 200) / 100, (860 - p["top"]) / 100, p["depth"] / 100 + 0.14
        rise, half = p["rise"] / 100, (p["right"] - p["left"]) / 200
        over = 1 + 0.12 / half
        foot, tip = base + 0.03 + rise * (1 - over), base + 0.03 + rise
        for side in (-1, 1):
            x = middle + side * half * over
            faces.append([p["roofColor"], [[x, foot, 0], [x, foot, out], [middle, tip, out], [middle, tip, 0]]])
            faces.append([p["roofColor"], [[x, foot - 0.12, out], [x, foot, out], [middle, tip, out], [middle, tip - 0.14, out]]])
    return faces


def on_band(plan, x, y):
    """The sloping band before a flat roof that has this place on it."""
    return next((e for e in plan.get("eaves", []) if "roof" not in plan and e[0] <= x <= e[1] and e[2] <= y < e[2] + e[4]), None)


def gablets(plan):
    """The small gables of dormers on a sloping band, given like gabled covers that reach from the foot of the band up."""
    yield from house_slates.gablets(plan)
    for d in plan.get("dormers", []):
        if band := on_band(plan, d["x"], d["top"]):
            foot = min(d["bottom"], band[2] + band[4])
            yield dict(
                left=d["x"] - d["width"] / 2, right=d["x"] + d["width"] / 2, y=foot, depth=band[3] + CLEAR_OF_BAND,
                rise=foot - d["top"], color=d["color"],
            )


def dormers(plan, lining):
    """Windows with a small roof of their own, standing on the slope behind the eave."""
    roof = plan.get("roof")
    if not roof or roof["kind"] not in ("hip", "gable_to_sides"):
        return
    eave, reach = plan["wall"][1], 500
    for d in plan.get("dormers", []):
        x, w, t, b = d["x"], d["width"], d["top"], d["bottom"]
        back = max(0, (eave - b) / roof["rise"]) * reach
        deep = min(320, max(60, (eave - t) / roof["rise"] * reach - back + 30))
        z = -back - deep / 2
        lining(x, (t + b) / 2, z, w, b - t, deep, d["color"])
        lining(x, (t + b) / 2, -back + 1, w * 0.62, (b - t) * 0.74, 3, "#e6e4dd")
        lining(x, (t + b) / 2, -back + 2.5, w * 0.62 - 9, (b - t) * 0.74 - 9, 3, GLASS)
        lining(x, (t + b) / 2, -back + 4, w * 0.62, 4, 3, "#e6e4dd")
        rise = w * 0.42
        for i in range(8):
            f = (i + 0.5) / 8
            lining(x, t - rise * f, z + 6, (w + 28) * (1 - f), rise / 8 + 0.3, deep + 12, roof["color"])
            lining(x, t - rise * f, -back + 12.5, (w + 6) * (1 - f) * 0.88, rise / 8 + 0.3, 1.5, d["color"])


def boards(plan, box, face):
    """Sign boards and the lettering that the viewer writes on them."""
    result = []
    for s in plan.get("signs", []):
        l, t, r, b = s["box"]
        x, y = (l + r) / 2, (t + b) / 2
        lift = max(0, face(plan, x, y))
        out = lift + 3
        if s["board"]:
            box(x, y, lift + 6, r - l, b - t, 12, s["board"])
            out = lift + 12
        if s["text"]:
            result.append(
                [*(round(v / 100, 3) for v in (l - 200, r - 200, 860 - b, 860 - t, out + 1)), s["letters"], s["text"]]
            )
    return result


def add(plan, box, lining, face, clear, named, drawn):
    arches(plan, box, lining, face, named, drawn)
    piers(plan, box, clear)
    quoins(plan, box)
    columns(plan, box)
    fins(plan, box)
    porches(plan, box)
    dormers(plan, lining)


def line_up(supports, plan):
    """Move supports sideways, together, onto the balcony they stand on or carry, or else onto their own front.

    A photo from far aside moves things that stand before the wall by metres.
    """
    l, _, r, _ = plan["wall"]
    groups = defaultdict(list)
    for c in supports:
        # Of two balconies side by side, the nearer one is theirs.
        near = [
            (max(a - c["x"], c["x"] - b, 0), off, a, b)
            for a, b, level, *_ in plan.get("decks", [])
            if b - a > 100 and (off := min(abs(level - c["top"]), abs(level - c["bottom"]))) < 45
        ]
        groups[min(near)[2:] if near else (l, r)].append(c)
    for (a, b), rows in groups.items():
        first, last = min(c["x"] - c["width"] / 2 for c in rows), max(c["x"] + c["width"] / 2 for c in rows)
        back = max(0, a - first) or min(0, b - last)
        for c in rows:
            c["x"] = round(max(a, min(b, c["x"] + back)))


def carry(plan):
    """Let supports reach the balcony or porch roof above them and the floor below them.

    The model guesses how far a support stands before the wall, and with that its ends move by some decimetres.
    The levels of balconies whose supports are drawn go into `borne`, since they need no thin posts of their own.
    """
    ground, rows = plan["wall"][3], plan.get("columns", [])

    def over(a, b):
        return [c for c in rows if a - ASIDE <= c["x"] <= b + ASIDE]

    def ends(c):
        decks = [d for d in plan["decks"] if d[0] - ASIDE <= c["x"] <= d[1] + ASIDE]
        roofs = [v for v in plan.get("covers", []) if v["left"] - ASIDE <= c["x"] <= v["right"] + ASIDE]
        roofs += [{"y": t["foot"]} for t in plan.get("turrets", []) if t["left"] - ASIDE <= c["x"] <= t["right"] + ASIDE]
        return (
            [d[2] for d in decks if d[4] != "low"] + [v["y"] for v in roofs], [d[2] for d in decks] + [ground],
            [d for d in decks if d[4] != "low"],
        )

    for c in rows:
        above, below, balconies = ends(c)
        top = min(above, key=lambda v: abs(v - c["top"]), default=math.inf)
        foot = min(below, key=lambda v: abs(v - c["bottom"]))
        top = top if abs(top - c["top"]) < REACH else c["top"]
        foot = foot if abs(foot - c["bottom"]) < REACH else c["bottom"]
        if foot - top <= 60:
            continue
        c["top"], c["bottom"] = top, foot
        held = [d for d in balconies if top <= d[2] <= foot]
        if not held:
            continue
        # A stair already leaves the balcony it starts from at its own front, so the others follow that one.
        edge = max((d[3] for d in held if d[4] == "access"), default=max(d[3] for d in held))
        for d in held:
            d[3] = max(d[3], edge)
        if c["out"] > edge * 100 - REACH:
            c["out"] = round(min(c["out"] + REACH, edge * 100 - c["width"] / 2))
    borne = [
        d[2] for d in plan["decks"]
        if d[4] != "low" and sum(c["top"] <= d[2] and c["bottom"] > d[2] + 60 for c in over(d[0], d[1])) > 1
    ]
    if borne:
        plan["borne"] = borne
    for v in plan.get("covers", []):
        if "floor" in v and sum(c["top"] <= v["y"] and c["bottom"] >= v["floor"] for c in over(v["left"], v["right"])) > 1:
            del v["floor"]


def fit(plan, parts, x, height, eye, doors, here):
    """Turn the pixel readings into plan dimensions. `here` tells whether a mark is on this wall."""
    l, t, r, g = plan["wall"]
    scale = (x(100) - x(0)) / 100

    def ahead(px, py, metres):
        """Where a mark on something `metres` before the wall really is."""
        if not eye:
            return x(px), height(py)
        share = (eye["z"] - min(metres, eye["z"] * 0.6)) / eye["z"]
        u, v = (x(px) - 200) / 100, (860 - height(py)) / 100
        return 200 + 100 * (eye["x"] + (u - eye["x"]) * share), 860 - 100 * (eye["h"] + (v - eye["h"]) * share)

    def listed(key, rows):
        if rows:
            plan[key] = rows

    placed = {k: o for k, o in doors.items() if o in plan["openings"]}
    listed("arches", [
        dict(box=placed[a["id"]][1:], shape=a["shape"], rise=round(rise))
        for a in parts["arches"]
        if a["id"] in placed
        and 6 <= (rise := min(a["rise"] * scale, (placed[a["id"]][4] - placed[a["id"]][2]) * 0.7))
    ])
    listed("pilasters", [
        dict(
            x=round(max(l + w / 2, min(r - w / 2, x(p["x"])))), width=round(w), top=max(t, height(p["top"])),
            bottom=min(g, height(p["bottom"])), depth=round(max(4, min(40, p["projection_m"] * 100))), color=p["color"],
        )
        for p in parts["pilasters"]
        if here(p["x"]) and 12 <= (w := p["width"] * scale) <= 160 and height(p["bottom"]) - height(p["top"]) > 80
    ])
    sides = [k for k in ("left", "right") if parts["corner_stones"][k]]
    if sides:
        plan["cornerStones"] = dict(sides=sides, color=parts["corner_stones"]["color"])
    rows = []
    for c in parts["columns"]:
        out = max(0.1, min(4, c["out_m"]))
        (u, top), (_, foot) = ahead(c["x"], c["top"], out), ahead(c["x"], c["bottom"], out)
        # A support that reaches almost to the ground stands on it.
        foot = g if g - foot < 60 else foot
        if here(c["x"]) and foot - top > 60:
            rows.append(dict(
                x=round(u), width=round(max(8, min(110, c["width"] * scale))), out=round(out * 100), top=round(top),
                bottom=round(foot), round=c["round"], color=c["color"],
            ))
            # A thick square support in the colour of the wall is laid in its brick.
            if not c["round"] and c["width"] * scale >= PIER and np.linalg.norm(lab(c["color"]) - lab(plan["brick"])) < ALIKE:
                rows[-1]["masonry"] = True
    line_up(rows, plan)
    listed("columns", rows)
    listed("fins", [
        dict(
            left=round(max(l, x(f["left"]))), right=round(min(r, x(f["right"]))), top=height(f["top"]),
            bottom=min(g, height(f["bottom"])), count=min(60, f["count"]), depth=round(max(5, min(90, f["depth_m"] * 100))),
            color=f["color"],
        )
        for f in parts["fins"]
        if f["count"] > 0 and here((f["left"] + f["right"]) / 2) and height(f["bottom"]) - height(f["top"]) > 30
        and min(r, x(f["right"])) - max(l, x(f["left"])) > 10
    ])
    rows = []
    for p in parts["porches"]:
        o = placed.get(p["door"])
        out = max(0.6, min(3, p["depth_m"]))
        if not o:
            continue
        eave = p.get("eave", p["top"])
        (a, top), (b, _) = ahead(p["left"], eave, out), ahead(p["right"], eave, out)
        rise = max(15, top - ahead(p["left"], p["top"], out)[1])
        a, b = max(l - 5, min(a, o[1] - 8)), min(r + 5, max(b, o[3] + 8))
        top = min(top, o[2] - 6, o[4] - 215)
        if not 80 <= b - a <= 520 or o[4] < g - 260:
            continue
        rows.append(dict(
            left=round(a), right=round(b), top=round(top), bottom=o[4], depth=round(out * 100), kind=p["kind"],
            roof=p["roof"], color=p["color"], door=p["door_color"], roofColor=p["roof_color"],
            **({"rise": round(rise)} if p["roof"] == "gable" else {}),
        ))
        for deck in plan["decks"]:
            if deck[4] == "low" and deck[0] < (o[1] + o[3]) / 2 < deck[1]:
                # The landing carries the porch and the steps start before it.
                deck[0], deck[1], deck[3] = min(deck[0], round(a)), max(deck[1], round(b)), max(deck[3], out + 0.1)
                plan["railFree"] = True
        plan["covers"] = [c for c in plan.get("covers", []) if not (a < (c["left"] + c["right"]) / 2 < b and c["y"] > top - 90)]
    listed("porches", rows)
    listed("dormers", [
        dict(x=round(x(d["x"])), width=round(w), top=height(d["top"]), bottom=height(d["bottom"]), color=d["color"])
        for d in parts["dormers"]
        # A window read in a wall gable may come back as a dormer.
        if not any("gable" in b and b["left"] < x(d["x"]) < b["right"] for b in plan.get("bays", []))
        and here(d["x"]) and 50 <= (w := d["width"] * scale) <= 400 and 40 < height(d["bottom"]) - height(d["top"]) < 350
        and (height(d["bottom"]) <= t + 5 or on_band(plan, x(d["x"]), height(d["top"])) or house_slates.carries(plan, dict(x=x(d["x"]), top=height(d["top"]), bottom=height(d["bottom"]))))
    ])
    rows = []
    for s in parts["signs"]:
        a, b, top, bottom = max(l - 5, x(s["left"])), min(r + 5, x(s["right"])), height(s["top"]), height(s["bottom"])
        if here((s["left"] + s["right"]) / 2) and b - a > 25 and 10 < bottom - top < 400 and top > t - 150 and (s["text"] or s["board"]):
            rows.append(dict(box=[round(a), top, round(b), bottom], board=s["board"], letters=s["letters"], text=s["text"][:60]))
    listed("signs", rows)
