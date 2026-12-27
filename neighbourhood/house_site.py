"""Read the roof shape, angled bays, entrance steps and front yard, and fit them to a drawing."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood import house_blocks, house_roofs
from neighbourhood.house_overlay import draw as overlay
from neighbourhood.house_reader import MAYBE, NUMBER, ask, choice, many, photos, picture, text, thing

COLOR = {"type": "string", "description": "#rrggbb"}
SCHEMA = thing(
    roof=thing(
        kind=choice(*house_roofs.KINDS), eave_y=MAYBE, peak_y=MAYBE, peak_x=MAYBE, overhang_m=NUMBER, color=COLOR, trim=COLOR
    ),
    angled=many(
        thing(
            left=NUMBER, right=NUMBER, side=NUMBER, top=NUMBER, projection_m=NUMBER, spire_top=MAYBE,
            color=COLOR, spire_color=COLOR,
        )
    ),
    steps=many(
        thing(
            door={"type": "string"},
            leaves=choice(*house_blocks.STEP_SIDES),
            walls={"type": "boolean"},
            wall_color=COLOR,
            under=choice(*house_blocks.SKIRTS, "unknown"),
            under_color=COLOR,
        )
    ),
    chimneys=many(thing(x=NUMBER, width=NUMBER, top=NUMBER, base_y=NUMBER, color=COLOR)),
    yard=many(
        thing(kind=choice(*house_blocks.YARDS), left=NUMBER, right=NUMBER, height_m=NUMBER, from_wall_m=NUMBER, color=COLOR)
    ),
)
RIDGE = 5
# A square section this many times as large as an angled one before it is more than the same bay read twice.
LARGER = 2
TALLEST = {"iron_fence": 1.8, "picket_fence": 1.6, "chain_link": 1.8, "low_wall": 1.1, "hedge": 1.6}


def read(folder, reading):
    front = cv.imread(str(folder / "front.jpg"))
    doors = [{k: o[k] for k in ("id", "kind", "role", "box")} for o in reading["openings"]]
    known = {k: reading[k] for k in ("edges", "balconies", "entrance_steps", "upper_stairs")}
    content = [
        *photos(folder, ("front", "left", "right", "other1", "other2")),
        text("`marks`, the openings and balconies drawn on `front`:"),
        picture(overlay(front, reading)),
        text("The measured openings:\n" + json.dumps(doors, separators=(",", ":"))),
        text("Edges, balconies and steps:\n" + json.dumps(known)),
    ]
    return ask((Path(__file__).parent / "house_site.md").read_text(), content, SCHEMA)


def roof(site, frame, eye):
    """Eave and peak in metres above the ground line, or None for a flat roof."""
    r = site["roof"]
    if r["kind"] == "flat" or r["eave_y"] is None or r["peak_y"] is None:
        return None
    eave, peak = frame.y(r["eave_y"]), frame.y(r["peak_y"])
    if eye and r["kind"] != "gable_to_street":
        # The ridge lies about RIDGE metres behind the wall, so it looks lower than it is.
        peak = eye["h"] + (peak - eye["h"]) * (eye["z"] + RIDGE) / eye["z"]
    if eave < 2 or not 0.4 <= peak - eave <= 6:
        return None
    return eave, peak


def angled(site, trim, ground):
    """Projecting sections, where an angled reading takes the place of a square one it overlaps.

    A much larger square one stays, and the angled part before it goes: a front holds one section at a time.
    """

    def crossing(p, a):
        return p["left"] < a["right"] and a["left"] < p["right"]

    def size(p):
        return (p["right"] - p["left"]) * (ground - p["top"])

    found = [a for a in site["angled"] if a["projection_m"] >= 0.3 and a["right"] - a["left"] > 2.6 * a["side"] > 0]
    found = [a for a in found if not any(crossing(p, a) and size(p) > LARGER * size(a) for p in trim["projecting"])]
    square = [p for p in trim["projecting"] if not any(crossing(p, a) for a in found)]
    spires = [a for a in found if a["spire_top"] is not None]
    line = trim["roofline"]
    clear = {
        "raised": [s for s in line["raised"] if not any(a["left"] < (s["left"] + s["right"]) / 2 < a["right"] for a in spires)],
        "piers": [p for p in line["piers"] if not any(a["left"] < p["x"] < a["right"] for a in spires)],
    }
    return {**trim, "projecting": square + found, "roofline": {**line, **clear}}


def side(bay, reading, scale):
    """Slanted sides and spire for one placed bay. `scale` is plan centimetres per pixel."""
    out = {"side": round(min(reading["side"] * scale, (bay["right"] - bay["left"]) * 0.36))}
    if reading["spire_top"] is not None and reading["top"] - reading["spire_top"] > 5:
        rise = (reading["top"] - reading["spire_top"]) * scale
        out["spire"] = dict(rise=round(min(350, rise)), color=reading["spire_color"])
    return out if out["side"] >= 15 else {}


def stands(eye, u, metres):
    """Where a mark on something in front of the wall really is along the front."""
    if not eye:
        return u
    share = (eye["z"] - min(metres, eye["z"] * 0.6)) / eye["z"]
    return 200 + 100 * (eye["x"] + ((u - 200) / 100 - eye["x"]) * share)


def fit(plan, site, x, height, eye, here):
    """Add the yard and chimneys. `here` tells whether a mark belongs to this wall."""
    l, t, r, _ = plan["wall"]
    yard = []
    for y in site["yard"]:
        tall = min(TALLEST[y["kind"]], y["height_m"])
        if tall < 0.2 or y["from_wall_m"] < 0.8 or not here((y["left"] + y["right"]) / 2):
            continue
        a, b = (stands(eye, x(y[k]), y["from_wall_m"]) for k in ("left", "right"))
        a, b = max(l, a), min(r, b)
        if b - a >= 60:
            yard.append(dict(kind=y["kind"], left=round(a), right=round(b), height=round(tall * 100), color=y["color"]))
    if yard:
        plan["yard"] = yard
    stacks = []
    for c in site["chimneys"]:
        middle, width = x(c["x"]), x(c["x"] + c["width"]) - x(c["x"])
        base, top = height(c["base_y"]), height(c["top"])
        middle = max(l + width / 2, min(r - width / 2, middle)) if l - 150 < middle < r + 150 else l
        raised = plan.get("roofline", {"piers": [], "steps": []})
        known = [(p["x"] - p["width"] / 2, p["x"] + p["width"] / 2) for p in raised["piers"]]
        known += [(s["left"], s["right"]) for s in raised["steps"]]
        if any(p < middle + width / 2 and middle - width / 2 < q for p, q in known):
            # The roof line already shows this block of masonry.
            continue
        if l < middle < r and 25 <= width <= 250 and 25 <= base - top <= 400 and here(c["x"]):
            stacks.append(dict(x=round(middle), width=round(width), base=base + 60, rise=base - top + 60, back=250, color=c["color"]))
    if stacks:
        plan["chimneys"] = stacks


def steps(plan, site, order):
    """Dress the entrance steps. `order` lists the door ids in the order of the low landings."""
    told = {s["door"]: s for s in site["steps"]}
    seen = [told[k] for k in order if k in told]
    if not seen:
        return
    plan["stepSides"] = [told[k]["leaves"] if k in told else "front" for k in order]
    first = seen[0]
    if first["under"] != "unknown" and not plan.get("open"):
        plan["skirt"] = {"style": first["under"], "color": first["under_color"]}
        plan["open"] = first["under"] != "solid"
    if first["walls"]:
        plan["cheeks"] = first["wall_color"]


def run(root, out, workers=8, only=None):
    readings = json.loads((out / "readings.json").read_bytes())
    target = out / "site"
    target.mkdir(exist_ok=True)

    def one(key):
        path = target / f"{key}.json"
        if not path.exists():
            answer, usage = read(root / key, readings[key])
            path.write_text(json.dumps({"site": answer, "usage": usage}, indent=1))
            print(key, usage["seconds"], usage["list_price"], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, [k for k in sorted(readings) if not only or k in only]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("houses", type=Path)
    parser.add_argument("out", type=Path, help="finished run holding readings.json")
    parser.add_argument("--only", nargs="*")
    args = parser.parse_args()
    run(args.houses, args.out, only=args.only)
