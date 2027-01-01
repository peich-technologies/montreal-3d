"""Read which kit blocks a measured house uses, and fit them to its drawing."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from statistics import median

import cv2 as cv
import numpy as np

from neighbourhood import house_blocks
from neighbourhood.block_architect import DOORS
from neighbourhood.house_blocks import forward
from neighbourhood.house_overlay import draw as overlay
from neighbourhood.house_colour import lab, painted
from neighbourhood.house_reader import MAYBE, NUMBER, ask, choice, many, photos, picture, text, thing

COLOR = {"type": "string", "description": "#rrggbb"}
FLAG = {"type": "boolean"}
SCHEMA = thing(
    roofline=thing(
        raised=many(thing(left=NUMBER, right=NUMBER, top=NUMBER, shape=choice(*house_blocks.SHAPES))),
        piers=many(thing(x=NUMBER, width=NUMBER, top=NUMBER)),
        cap=COLOR,
    ),
    projecting=many(
        thing(left=NUMBER, right=NUMBER, top=NUMBER, projection_m=NUMBER, color=COLOR)
    ),
    covers=many(
        thing(
            over=choice("balcony", "door", "shop", "roof_edge"),
            kind=choice(*house_blocks.COVERS),
            left=NUMBER,
            right=NUMBER,
            wall_y=NUMBER,
            front_y=NUMBER,
            depth_m=NUMBER,
            posts=FLAG,
            color=COLOR,
            post_color=COLOR,
        )
    ),
    shops=many(
        thing(
            box={"type": "array", "items": NUMBER, "description": "[left, top, right, bottom] of the glazed front"},
            pane_width=NUMBER,
            sill=NUMBER,
            door_left=MAYBE,
            door_right=MAYBE,
            door_recessed=FLAG,
            frame=COLOR,
            base=COLOR,
            sign_top=MAYBE,
            sign_bottom=MAYBE,
            sign_color=COLOR,
        )
    ),
    zones=many(
        thing(
            box={"type": "array", "items": NUMBER, "description": "[left, top, right, bottom]"},
            material=choice("brick", "stone", "siding", "panel"),
            color=COLOR,
        )
    ),
    bands=many(thing(left=NUMBER, right=NUMBER, top=NUMBER, bottom=NUMBER, color=COLOR)),
    ornaments=many(thing(x=NUMBER, y=NUMBER, size=NUMBER, shape=choice(*house_blocks.MOTIFS), color=COLOR)),
    heads=thing(style=choice("none", *house_blocks.HEADS), color=COLOR),
    guard=choice(*house_blocks.GUARDS),
    portals=many(thing(door={"type": "string"}, width=NUMBER, color=COLOR, recessed=FLAG)),
    glazing=many(thing(id={"type": "string"}, kind=choice("ribbon", "glass_block"))),
)
GLAZING = {
    "ribbon": "ribbon", "glass_block": "block", "many_panes": "grid", "curtain_wall": "curtain", "louvre": "louvre",
}
LABELS = "The openings already measured, with their ids:"


def read(folder, reading):
    front = cv.imread(str(folder / "front.jpg"))
    openings = [{k: o[k] for k in ("id", "kind", "role", "box")} for o in reading["openings"]]
    content = [
        *photos(folder, ("front", "left", "right", "other1", "other2")),
        text("`marks`, the openings and balconies drawn on `front`:"),
        picture(overlay(front, reading)),
        text(LABELS + "\n" + json.dumps(openings, separators=(",", ":"))),
        text("Edges, balconies and finish:\n" + json.dumps({k: reading[k] for k in ("edges", "balconies", "finish")})),
    ]
    return ask((Path(__file__).parent / "house_trim.md").read_text(), content, SCHEMA)


def gaps(boxes):
    """What lies between the measured openings of one shop front, from left to right."""
    found, end = [], None
    for l, _, r, _ in sorted(boxes):
        if end is not None and l > end:
            found.append((end, l))
        end = r if end is None else max(end, r)
    return found


def apart(shop, openings):
    """A shop front without the entrances of others beside its own door, and without what lies beyond them."""
    l, t, r, b = shop["box"]
    if shop["door_left"] is None or shop["door_right"] is None:
        return shop
    own = (shop["door_left"] + shop["door_right"]) / 2
    for o in openings:
        left, top, right, bottom = o["box"]
        if o["role"] != "entrance" or not (l < (left + right) / 2 < r and t < (top + bottom) / 2 < b):
            continue
        if right < own and left < shop["door_left"]:
            l = max(l, right)
        elif left > own and right > shop["door_right"]:
            r = min(r, left)
    return {**shop, "box": [l, t, r, b]}


def prepared(reading):
    """Swap the openings that belong to a shop front for the shop front itself."""
    trim = reading.get("trim")
    if not trim:
        return reading
    kinds = {g["id"]: GLAZING[g["kind"]] for g in trim["glazing"]}
    openings = [{**o, "kind": kinds.get(o["id"], o["kind"])} for o in reading["openings"]]
    balconies = reading["balconies"]
    shops = [apart(shop, openings) for shop in trim["shops"]]
    for i, shop in enumerate(shops):
        l, t, r, b = shop["box"]
        if r - l < 40 or b - t < 40:
            continue

        def inside(o):
            x, y = (o["box"][0] + o["box"][2]) / 2, (o["box"][1] + o["box"][3]) / 2
            return l < x < r and t < y < b

        shop["gaps"] = gaps([o["box"] for o in openings if inside(o)])
        openings = [o for o in openings if not inside(o)]
        openings.append(
            dict(id=f"shop{i}", floor=1, kind="shop", role="shop", box=shop["box"], seen="clear")
        )
    kept = {o["id"] for o in openings}
    return {
        **reading,
        "trim": {**trim, "shops": shops},
        "openings": openings,
        "balconies": balconies,
        "entrance_steps": [s for s in reading["entrance_steps"] if s["door"] in kept],
    }


STEEPEST = 0.3


def one_peak(trim):
    """A gable on the roof edge read both as a raised roof line and as a cover is one gable, in the cover's colour."""
    raised, covers = [], trim["covers"]
    for p in trim["roofline"]["raised"]:
        same = next((
            c for c in covers if p["shape"] == "peak" and c["kind"] == "gable" and c["over"] == "roof_edge"
            and min(c["right"], p["right"]) - max(c["left"], p["left"]) > 0.7 * min(c["right"] - c["left"], p["right"] - p["left"])
        ), None)
        if same:
            covers = [c for c in covers if c is not same]
            p = {**p, "left": min(p["left"], same["left"]), "right": max(p["right"], same["right"]), "color": same["color"]}
        raised.append(p)
    return {**trim, "covers": covers, "roofline": {**trim["roofline"], "raised": raised}}


def gabled(trim):
    """Give each projecting section the pointed gable over it, read as a raised roof line or as a cover."""
    line = trim["roofline"]
    tops = [(p, p["top"], line["cap"]) for p in line["raised"] if p["shape"] == "peak"]
    tops += [(c, c["wall_y"], c["color"]) for c in trim["covers"] if c["kind"] == "gable"]
    used, sections = [], []
    for s in trim["projecting"]:
        wide = s["right"] - s["left"]
        for part, top, color in tops:
            shared = min(s["right"], part["right"]) - max(s["left"], part["left"])
            alike = shared > 0.6 * max(wide, part["right"] - part["left"])
            if "side" not in s and alike and s["top"] - top > 0.15 * wide:
                s = {**s, "peak": top, "peak_color": color}
                used.append(part)
                break
        sections.append(s)
    return {
        **trim,
        "projecting": sections,
        "covers": [c for c in trim["covers"] if not any(c is u for u in used)],
        "roofline": {**line, "raised": [p for p in line["raised"] if not any(p is u for u in used)]},
    }


def shared(a, b):
    """How much of the wider of two parts lies in front of the other."""
    wide = max(a["right"] - a["left"], b["right"] - b["left"])
    return (min(a["right"], b["right"]) - max(a["left"], b["left"])) / max(1, wide)


FLUSH = 0.15


def with_porch_gables(reading):
    """Split each pointed porch, read at its tip, into eaves and tip. One under a wall gable is a section of the wall."""
    parts, trim = reading.get("parts"), reading["trim"]
    if not parts:
        return reading
    kept, sections = [], list(trim["projecting"])
    for p in parts["porches"]:
        if p["roof"] != "gable":
            kept.append(p)
            continue
        match = next(
            (g for g in reading.get("gables", []) if shared(dict(left=g["left_foot"][0], right=g["right_foot"][0]), p) > 0.55), None
        )
        if match and match["kind"] == "wall_gable":
            if not any(shared(s, p) > 0.5 for s in sections):
                sections.append({k: p[k] for k in ("left", "right", "top", "color")} | {"projection_m": p["depth_m"]})
            continue
        feet = match and (match["left_foot"][1] + match["right_foot"][1]) / 2
        kept.append({**p, "eave": feet or p["top"] + 0.32 * (p["right"] - p["left"])})
    return {**reading, "parts": {**parts, "porches": kept}, "trim": {**trim, "projecting": sections}}


# Two colours closer than this pass for the same wall in one photo.
PIERS = 40, 200  # how wide a wall between the windows of one shop front is, in centimetres
FINIAL = 36  # the most a finial of a cornice is wide, in centimetres
ALIKE = 10


def gable_facing(gable, wall, zones):
    """The colour and material of a gable above its feet where they differ from the `wall` below it, or nothing."""
    left, right, low = gable["left_foot"][0], gable["right_foot"][0], max(gable["left_foot"][1], gable["right_foot"][1])
    material = next((
        z["material"] for z in zones
        if min(z["box"][2], right) - max(z["box"][0], left) > 0.4 * (right - left) and (z["box"][1] + z["box"][3]) / 2 < low
    ), None)
    if not material and np.linalg.norm(lab(gable["face"]) - lab(wall)) < ALIKE:
        return {}
    return {"face": gable["face"], "material": material or "siding"}


def with_gables(trim, edges, gables, wall):
    """Make a projecting section of every measured gable that rises from the `wall`, down to its own feet."""
    front = (edges["right"] or max(g["right_foot"][0] for g in gables)) - (edges["left"] or 0)
    line, covers, raised = trim["roofline"], trim["covers"], trim["roofline"]["raised"]
    sections = list(trim["projecting"])
    found = []
    for g in sorted(gables, key=lambda g: g["left_foot"][0] - g["right_foot"][0]):
        part = dict(left=g["left_foot"][0], right=g["right_foot"][0])
        wide = part["right"] - part["left"]
        own = max(sections, key=lambda s: shared(s, part), default=None)
        own = own if own and shared(own, part) > 0.6 else None
        porch = g["kind"] == "porch" and own
        if g["kind"] != "wall_gable" and not porch or wide > 0.9 * front or own and "side" in own:
            continue
        if any(shared(part, s) > 0.05 for s in found):
            continue
        low, high = g["apex"][1], max(g["left_foot"][1], g["right_foot"][1])
        if high - low < 0.12 * wide:
            continue
        color = own["color"] if own else wall
        found.append(dict(
            **part, top=high, projection_m=max(FLUSH, own["projection_m"] if own else 0), color=color,
            peak=low, peak_x=g["apex"][0], eaves=(g["left_foot"][1], g["right_foot"][1]), peak_color=g["edge"],
            facing=gable_facing(g, color, trim["zones"]),
        ))
        sections = [s for s in sections if shared(s, part) < 0.3 or "side" in s]
        raised = [r for r in raised if r["shape"] != "peak" or shared(r, part) < 0.3]
        covers = [c for c in covers if c["kind"] != "gable" or shared(c, part) < 0.5 or c["wall_y"] - low > 0.5 * (high - low)]
    porches = [(dict(left=g["left_foot"][0], right=g["right_foot"][0]), g["face"]) for g in gables if g["kind"] == "porch"]
    covers = [
        {**c, **next(({"face": face} for part, face in porches if c["kind"] == "gable" and shared(c, part) > 0.5), {})} for c in covers
    ]
    return {**trim, "projecting": sections + found, "covers": covers, "roofline": {**line, "raised": raised}}


def bays(plan, trim, x, height, marks, eye=None):
    """Projecting sections, with their edges moved off any opening they would cut."""
    l, t, r, g = plan["wall"]
    result = []
    for p in sorted(trim["projecting"], key=lambda p: p["left"]):
        out = min(250, max(0, p["projection_m"] * 100))
        ends = [
            forward(eye, (x(p[k]) - 200) / 100, (860 - height(p["top"])) / 100, out / 100)
            for k in ("left", "right")
        ]
        # Slanted sides start at the wall itself.
        a, b = (max(l, min(r, x(p[k]) if p.get("side") else 200 + end[0] * 100)) for k, end in zip(("left", "right"), ends, strict=True))
        for _, o in marks:
            if o[1] < a < o[3]:
                a = o[1] - 6 if a - o[1] < o[3] - a else o[3] + 6
            if o[1] < b < o[3]:
                b = o[3] + 6 if o[3] - b < b - o[1] else o[1] - 6
        a, b = (round(max(l, min(r, v))) for v in (a, b))
        a = max(a, result[-1]["right"] if result else l)
        if b - a < 60 or out < 12 or b - a > (r - l) * 0.97:
            continue
        top = min(g - 220, max(t - 250, round(860 - ends[0][1] * 100)))
        if abs(top - t) < 25:
            top = t
        bay = dict(left=a, right=b, top=top, projection=round(out), color=p["color"])
        if "peak" in p:
            middle = p.get("peak_x", (p["left"] + p["right"]) / 2)
            at, high = forward(eye, (x(middle) - 200) / 100, (860 - height(p["peak"])) / 100, out / 100)
            bay["top"] = min(top - 40, round(860 - high * 100))
            peak = (a + b) / 2 if "peak_x" not in p else min(b - 25, max(a + 25, 200 + at * 100))
            eaves = [
                min(top, max(bay["top"], round(860 - forward(eye, 0, (860 - height(y)) / 100, out / 100)[1] * 100)))
                for y in p.get("eaves", ())
            ] or [top, top]
            bay["gable"] = dict(left=a, right=b, peak=peak, eave=top, eaves=eaves, top=bay["top"], color=p["peak_color"], **p.get("facing", {}))
        result.append(bay)
    return result


def on_wall(trim, here):
    """Leave single objects to the one wall that holds their middle. Facings may cross walls."""
    line = trim["roofline"]
    return {
        **trim,
        "covers": [c for c in trim["covers"] if here((c["left"] + c["right"]) / 2)],
        "ornaments": [m for m in trim["ornaments"] if here(m["x"])],
        "roofline": {**line, "piers": [p for p in line["piers"] if here(p["x"])]},
    }


def fit(plan, trim, x, height, eye, doors):
    """Turn the pixel readings into the blocks' own dimensions, inside this wall.

    `x` and `height` map pixels to the plan, `eye` is the front camera in plan metres and
    `doors` gives the placed openings by id.
    """
    l, t, r, g = plan["wall"]

    def span(item, least=20):
        a, b = max(l, x(item["left"])), min(r, x(item["right"]))
        return (round(a), round(b)) if b - a >= least else None

    steps = []
    for step in trim["roofline"]["raised"]:
        s, rise = span(step, step.get("least", 60)), t - height(step["top"])
        if s and rise >= 8:
            steps.append(dict(left=s[0], right=s[1], rise=min(260, rise), shape=step["shape"], **({"color": step["color"]} if "color" in step else {})))
    piers = []
    # Slender piers over a cornice are its finials, made of the same metal or stone.
    finials = plan.get("cornice") and trim["roofline"]["piers"] and median(
        x(p["x"] + p["width"]) - x(p["x"]) for p in trim["roofline"]["piers"]
    ) <= FINIAL
    look = {"color": plan["corniceColor"]} if finials else {}
    for pier in trim["roofline"]["piers"]:
        rise, width = t - height(pier["top"]), max(25, min(160, x(pier["x"] + pier["width"]) - x(pier["x"])))
        middle = max(l + width / 2, min(r - width / 2, x(pier["x"])))
        if l - 60 < x(pier["x"]) < r + 60 and rise >= 6:
            piers.append(dict(x=round(middle), width=round(width), rise=min(200, rise), **look))
    if steps or piers:
        plan["roofline"] = dict(steps=steps, piers=piers, cap=trim["roofline"]["cap"])

    plan["covers"] = []
    for c in trim["covers"]:
        depth = max(0.25, min(3, c["depth_m"]))
        middle = x((c["left"] + c["right"]) / 2)
        if not l - 10 <= middle <= r + 10:
            continue
        under = [d for d in plan["decks"] if d[4] != "low" and d[0] - 40 < middle < d[1] + 40]
        front = [forward(eye, (x(v) - 200) / 100, (860 - height(c["front_y"])) / 100, depth) for v in (c["left"], c["right"])]
        a, b = (round(200 + p[0] * 100) for p in front)
        y = 860 - round(front[0][1] * 100)
        below = [d for d in under if d[2] > y + 60]
        deck = min(below, key=lambda d: d[2], default=None)
        if c["over"] == "balcony" and deck:
            depth = max(depth, deck[3])
            a, b = max(a, deck[0] - 25), min(b, deck[1] + 25)
        if c["over"] == "roof_edge":
            depth = min(depth, 1.3)
        # The tip of a small gable stands at the front of its porch. The top of any other cover meets the wall.
        tip = 860 - 100 * forward(eye, (middle - 200) / 100, (860 - height(c["wall_y"])) / 100, depth)[1]
        rise = max(0, min(170, y - (tip if c["kind"] == "gable" else height(c["wall_y"]))))
        a, b = max(l - 12, a), min(r + 12, b)
        if c["over"] == "door":
            # A basement door is drawn taller than it shows, and its cover hangs above it.
            y = min([y, *(o[2] - 6 for o in plan["openings"] if o[0] in DOORS and o[2] >= g - 150 and a < (o[1] + o[3]) / 2 < b)])
        if c["kind"] == "gable":
            rise = min(rise, round(STEEPEST * (b - a)))
        if b - a < 50 or y < t - 120 or y > g - 150:
            continue
        cover = dict(
            left=a, right=b, y=y, depth=round(depth * 100), rise=rise, kind=c["kind"],
            color=c["color"], postColor=c["post_color"], **({"face": c["face"]} if "face" in c else {}),
        )
        bay = house_blocks.bay_at(plan, middle, y)
        # Measured from the main wall, a cover reaches past the section it hangs on.
        if bay and bay["left"] - 20 <= a and b <= bay["right"] + 20 and cover["depth"] < bay["projection"] + 30:
            cover["start"] = bay["projection"]
        if c["posts"]:
            cover["floor"] = deck[2] if deck else next(
                (d[2] for d in plan["decks"] if d[4] == "low" and d[0] < middle < d[1]), g
            )
            if deck:
                # The posts stand on the balcony.
                cover["depth"] = round(min(max(depth, deck[3]), deck[3] + 0.08) * 100)
        plan["covers"].append(cover)

    plan["zones"] = []
    for zone in trim["zones"]:
        a, top, b, bottom = zone["box"]
        s = span(dict(left=a, right=b), 25)
        top, bottom = max(t, height(top)), min(g, height(bottom))
        if s and bottom - top >= 25:
            plan["zones"].append(dict(box=[s[0], top, s[1], bottom], material=zone["material"], color=zone["color"]))
    plan["bands"] = []
    for band in trim["bands"]:
        s, top, bottom = span(band, 40), height(band["top"]), height(band["bottom"])
        bottom = max(top + 5, min(bottom, top + 60))
        if s and t <= top and bottom <= g:
            plan["bands"].append(dict(left=s[0], right=s[1], top=top, bottom=bottom, color=band["color"]))
    plan["motifs"] = []
    scale = x(100) - x(0)
    for m in trim["ornaments"]:
        size, u, v = min(120, max(12, m["size"] * scale / 100)), x(m["x"]), height(m["y"])
        blocked = any(o[1] - 4 < u < o[3] + 4 and o[2] - 4 < v < o[4] + 4 for o in plan["openings"])
        if l + size / 2 <= u <= r - size / 2 and t + 4 <= v <= g - 20 and not blocked:
            plan["motifs"].append(dict(x=round(u), y=v, size=round(size), shape=m["shape"], color=m["color"]))
    if trim["heads"]["style"] != "none":
        plan["heads"] = trim["heads"]
        plan["lintel"] = False
    plan["guardStyle"] = trim["guard"]
    plan["surrounds"] = []
    for s in trim["portals"]:
        o = doors.get(s["door"])
        if o and o in plan["openings"]:
            width = max(8, min(60, s["width"] * scale / 100))
            plan["surrounds"].append(dict(box=o[1:], width=round(width), color=s["color"], recessed=s["recessed"]))
    plan["shops"] = []
    for o in plan["openings"]:
        if o[0] != "shop":
            continue
        shop = trim["shops"][int(next(k for k, v in doors.items() if v is o)[4:])]
        door = None
        if shop["door_left"] is not None and shop["door_right"] is not None:
            a, b = x(shop["door_left"]), x(shop["door_right"])
            door = [round(a), round(b)] if 55 <= b - a <= 320 and a >= o[1] - 10 and b <= o[3] + 10 else None
        sign = None
        if shop["sign_top"] is not None and shop["sign_bottom"] is not None:
            top, bottom = height(shop["sign_top"]), height(shop["sign_bottom"])
            sign = [top, bottom, shop["sign_color"]] if t < top < bottom - 15 and bottom < o[2] + 40 else None
        # Beside a door that is set back, the gap is the glass that leads to it.
        piers = [] if shop["door_recessed"] else [(round(x(a)), round(x(b))) for a, b in shop.get("gaps", ())]
        middle = (o[2] + o[4]) / 2
        piers = [[a, b, house_blocks.facing(plan, (a + b) / 2, middle)] for a, b in piers if PIERS[0] <= b - a <= PIERS[1]]
        plan["shops"].append(
            dict(
                pane=max(60, min(320, shop["pane_width"] * scale / 100)), sill=height(shop["sill"]), door=door,
                recessed=shop["door_recessed"], frame=shop["frame"], base=shop["base"], sign=sign,
                **({"piers": piers} if piers else {}),
            )
        )
    for key in ("covers", "zones", "bands", "motifs", "surrounds", "shops"):
        if not plan[key]:
            del plan[key]


def run(root, out, workers=8, only=None):
    readings = json.loads((out / "readings.json").read_bytes())
    target = out / "trim"
    target.mkdir(exist_ok=True)

    def one(key):
        path = target / f"{key}.json"
        if not path.exists():
            answer, usage = read(root / key, readings[key])
            path.write_text(json.dumps({"trim": answer, "usage": usage}, indent=1))
            print(key, usage["seconds"], usage["list_price"], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, [k for k in sorted(readings) if not only or k in only]))


def merged(out, colours=True):
    """The measured readings with their blocks, the parts set into the building and the brick colour of the photos."""
    readings = json.loads((out / "readings.json").read_bytes())
    for key, reading in readings.items():
        path = out / "trim" / f"{key}.json"
        if path.exists():
            reading["trim"] = json.loads(path.read_bytes())["trim"]
        path = out / "site" / f"{key}.json"
        if path.exists():
            reading["site"] = json.loads(path.read_bytes())["site"]
        path = out / "insets" / f"{key}.json"
        if path.exists():
            reading["insets"] = json.loads(path.read_bytes())["insets"]
        path = out / "surface" / f"{key}.json"
        if path.exists():
            chosen = json.loads(path.read_bytes())["surface"]
            reading["surfaces"] = {"wall": chosen["main_wall"], **{k: chosen[k] for k in ("lower_wall", "foundation")}}
        path = out / "detail" / f"{key}.json"
        if path.exists():
            reading["detail"] = json.loads(path.read_bytes())["detail"]
        path = out / "doors" / f"{key}.json"
        if path.exists():
            reading["doors"] = json.loads(path.read_bytes())
        path = out / "stairs" / f"{key}.json"
        if path.exists():
            reading["stairs"] = json.loads(path.read_bytes())
        path = out / "gables" / f"{key}.json"
        if path.exists():
            reading["gables"] = json.loads(path.read_bytes())
        path = out / "steps" / f"{key}.json"
        if path.exists():
            reading["steps"] = {s["door"]: s for s in json.loads(path.read_bytes())}
    # A home read again beside its drawing replaces everything read before.
    second = {p.stem: json.loads(p.read_bytes())["reading"] for p in (out / "second").glob("*.json")}
    readings |= {k: v for k, v in second.items() if k in readings}
    path = out / "colours.json"
    if colours and path.exists():
        readings |= {k: painted(readings[k], c) for k, c in json.loads(path.read_bytes()).items() if k in readings}
    return readings


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("houses", type=Path)
    parser.add_argument("out", type=Path, help="finished run holding readings.json")
    parser.add_argument("--only", nargs="*")
    args = parser.parse_args()
    run(args.houses, args.out, only=args.only)
