"""Read balconies and entrances set into the building, and cut them out of its drawing."""

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv

from neighbourhood.house_blocks import segments
from neighbourhood.house_overlay import draw as overlay
from neighbourhood.house_reader import NUMBER, ask, many, photos, picture, text, thing

COLOR = {"type": "string", "description": "#rrggbb"}
SCHEMA = thing(
    insets=many(
        thing(
            why={"type": "string"},
            left=NUMBER,
            right=NUMBER,
            top=NUMBER,
            bottom=NUMBER,
            depth_m=NUMBER,
            piers=many(thing(x=NUMBER, width=NUMBER)),
            back_color=COLOR,
            ceiling_color=COLOR,
            projects_m=NUMBER,
            guarded={"type": "boolean"},
        )
    )
)
SHALLOWEST, DEEPEST = 0.3, 4
# A stair from a balcony over a recess at least this wide, in metres, stands before it. A narrower one is a passage.
PASSAGE = 2
# A balcony and the head of its stair were read this many pixels apart at most.
SAME_LEVEL = 10


def read(folder, reading):
    front = cv.imread(str(folder / "front.jpg"))
    openings = [{k: o[k] for k in ("id", "kind", "role", "box")} for o in reading["openings"]]
    content = [
        *photos(folder, ("front", "left", "right", "other1", "other2")),
        text("`marks`, the openings and balconies drawn on `front`:"),
        picture(overlay(front, reading)),
        text("The measured openings:\n" + json.dumps(openings, separators=(",", ":"))),
        text("Edges and balconies:\n" + json.dumps({k: reading[k] for k in ("edges", "balconies")})),
    ]
    return ask((Path(__file__).parent / "house_inset.md").read_text(), content, SCHEMA)


def inside(box, o):
    x, y = (o[1] + o[3]) / 2, (o[2] + o[4]) / 2
    return box[0] < x < box[2] and box[1] < y < box[3]


def trimmed(box, other):
    """Pull the edge of a recess back from something in the front wall."""
    l, t, r, b = box
    a, c, d, e = other
    if a >= r or d <= l or c >= b or e <= t:
        return box
    moves = [(d - l, (d + 4, t, r, b)), (r - a, (l, t, a - 4, b)), (e - t, (l, e + 4, r, b)), (b - c, (l, t, r, c - 4))]
    return min(moves, key=lambda m: m[0])[1]


def indoors(stair, insets, balconies=(), scale=1):
    """Whether a stair climbs inside a passage at street level instead of in front of the wall.

    `scale` is the number of pixels in a metre.
    """
    ground = max((n["bottom"] for n in insets), default=0)
    leaves = any(b["left"] < stair["head_x"] < b["right"] and abs(b["level"] - stair["level"]) <= SAME_LEVEL for b in balconies)
    return any(
        n["left"] < stair["foot_x"] < n["right"] and n["depth_m"] >= 1 and n["bottom"] == ground and n["top"] > stair["level"]
        and not (leaves and n["right"] - n["left"] >= PASSAGE * scale)
        for n in insets
    )


def fit(plan, found, x, height, eye, stairs, separate):
    """Cut the recesses that lie on this wall and move their windows and doors to the back.

    `x` and `height` map pixels to the plan, `eye` is the front camera in plan metres and
    `stairs` holds the levels that an outside stair reaches. `separate` keeps marks inside a
    rectangle and apart from each other.
    """
    l, t, r, g = plan["wall"]
    sections = [(a, b, top) for a, b, top, _ in segments(plan)]
    result = []
    for n in sorted(found, key=lambda n: n["left"]):
        depth = min(DEEPEST, n["depth_m"])
        box = (round(x(n["left"])), height(n["top"]), round(x(n["right"])), min(g, height(n["bottom"])))
        middle = (box[0] + box[2]) / 2
        part = next((s for s in sections if s[0] <= middle < s[1]), None)
        if depth < SHALLOWEST or not part:
            continue
        box = (max(box[0], part[0] + 12), max(box[1], part[2] + 22), min(box[2], part[1] - 12), box[3])
        deck = next(
            (d for d in plan["decks"] if abs(d[2] - box[3]) < 45 and min(d[1], box[2]) - max(d[0], box[0]) > 0.6 * (box[2] - box[0])),
            None,
        )
        if deck and all(abs(deck[2] - p["bottom"]) >= 45 or p["right"] < box[0] for p in result):
            box = (*box[:3], deck[2])
        own = [o for o in plan["openings"] if inside(box, o)]
        if any(o[0] == "shop" for o in own):
            # A shop front draws its own set-back door.
            continue
        for o in plan["openings"]:
            if o not in own:
                box = trimmed(box, o[1:])
        for p in result:
            box = trimmed(box, (p["left"], p["top"], p["right"], p["bottom"]))
        a, top, c, bottom = box
        doors = [o for o in own if o[0] in ("glazed", "small", "side", "double", "slider")]
        if doors and not deck:
            # The floor inside is level with the door, whatever steps lead up to it.
            level = max(o[4] for o in doors)
            bottom = level if abs(level - bottom) < 90 else bottom
        if c - a < 60 or bottom - top < 120:
            continue
        marks = []
        for o in own:
            (left, head), (right, sill) = (eye_point(eye, o[i], o[j], depth) for i, j in ((1, 2), (3, 4)))
            marks.append((id(o), [o[0], left, head, right, bottom if o in doors else min(bottom - 6, sill)]))
        kept, _ = separate(marks, (a, top, c, bottom))
        places = dict(kept)
        for o in own:
            if id(o) in places:
                o[:] = places[id(o)]
        lost = [o for o in own if id(o) not in places]
        plan["openings"] = [o for o in plan["openings"] if not any(o is v for v in lost)]
        reached = deck and any(abs(deck[2] - v) < 45 for v in stairs)
        flush = n["projects_m"] < 0.25 and not reached
        if deck:
            if flush:
                plan["decks"] = [d for d in plan["decks"] if d is not deck]
            else:
                deck[3] = max(0.9 if reached else 0.25, min(2.0, n["projects_m"]))
        scale = x(100) - x(0)
        result.append(
            dict(
                left=a, right=c, top=top, bottom=bottom, depth=round(depth * 100), color=n["back_color"],
                ceiling=n["ceiling_color"], guard=bool(n["guarded"] and (flush or not deck) and bottom < g - 40),
                piers=[
                    dict(x=round(x(p["x"])), width=round(max(12, min(120, p["width"] * scale / 100))))
                    for p in n["piers"]
                    if a < x(p["x"]) < c
                ],
                **({"arch": n["arch"]} if "arch" in n else {}),
            )
        )
    if result:
        plan["insets"] = result


def eye_point(eye, u, v, depth):
    """Where a mark photographed on the front plane really is, `depth` metres behind it."""
    if not eye:
        return round(u), round(v)
    share = (eye["z"] + depth) / eye["z"]
    x, y = (u - 200) / 100, (860 - v) / 100
    return round(200 + 100 * (eye["x"] + (x - eye["x"]) * share)), round(860 - 100 * (eye["h"] + (y - eye["h"]) * share))


def run(root, out, workers=8, only=None):
    readings = json.loads((out / "readings.json").read_bytes())
    target = out / "insets"
    target.mkdir(exist_ok=True)

    def one(key):
        path = target / f"{key}.json"
        if not path.exists():
            answer, usage = read(root / key, readings[key])
            path.write_text(json.dumps({**answer, "usage": usage}, indent=1))
            print(key, len(answer["insets"]), usage["seconds"], usage["list_price"], flush=True)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(one, [k for k in sorted(readings) if not only or k in only]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("houses", type=Path)
    parser.add_argument("out", type=Path, help="finished run holding readings.json")
    parser.add_argument("--only", nargs="*")
    args = parser.parse_args()
    run(args.houses, args.out, only=args.only)
