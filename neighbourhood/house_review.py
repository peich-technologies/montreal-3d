"""Build the 3D model of each reading, have a second model list errors, and correct them."""

import argparse
import json
import math
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import house_drawing, house_lane, house_reader, house_roofs, house_shapes, house_strips
from neighbourhood.blind_review import compile_mesh, photograph, save
from neighbourhood.house_overlay import draw
from neighbourhood.house_reader import MODEL, ask, choice, many, photos, picture, text, thing
from neighbourhood.house_views import ABOVE, BELOW, MARGIN, houses
from neighbourhood.vision_geometry import close_return, joins

ISSUES = thing(
    issues=many(
        thing(
            id={"type": "string"},
            problem=choice(
                "missing", "invented", "wrong_type", "wrong_role", "wrong_position",
                "edge", "balcony", "stair", "steps", "model",
            ),
            evidence={"type": "string"},
            box={"type": ["array", "null"], "items": {"type": "number"}},
        )
    )
)
CORRECT = """

# This is a correction round

You already measured this building. Another reader compared your answer with the photos and lists possible errors below. Check each one against the photos yourself. Fix the ones that are right, ignore the ones that are wrong, and leave everything else exactly as it was. Return the complete reading."""


def cut(row, notes):
    """The parts of a mapped wall whose lower wing is drawn as a wall of its own."""
    parts = [w for w in notes["walls"] if w[0] == row["id"] or w[0].rpartition("w")[0] == row["id"]]
    if len(parts) < 2:
        return {}
    a, b = np.array(row["a"], float), np.array(row["b"], float)
    start = parts[0][1]
    whole = parts[-1][2] - start
    result = {}
    for name, left, right, _ in parts:
        ends = [(b + (a - b) * (v - start) / whole).tolist() for v in (right, left)]
        result[name] = {**row, "id": name, "a": ends[0], "b": ends[1], "width": math.dist(*ends)}
        if name != row["id"]:
            result[name] |= {"parent": row.get("parent") or row["id"], "piece": True}
    return result


def elevations(root, readings, lanes={}, shared={}, usual={}, yields={}):
    """Draw every house of a street, with its cameras in their true `lanes`.

    `shared` names the lot lines where the stair next door comes down too, `usual` how much wider the map
    makes the neighbours and `yields` the stairs of a home that the one next door draws. Returns the plans, the notes and each wall as drawn."""
    rows = json.loads((root / "input.json").read_bytes())
    plans, notes, shapes, stepped = {}, {}, {}, []
    groups = houses(rows)
    homes = {k: house_shapes.standing(json.loads((root / k / "house.json").read_bytes()), r) for k, r in readings.items()}
    homes = {k: house_lane.corrected({**h, "shared": shared.get(k, ()), "usual": usual.get(k, 1), "yields": yields.get(k, {})}, lanes.get(k, 1)) for k, h in homes.items()}
    level = house_drawing.street_level(homes, readings)
    for key, reading in readings.items():
        if homes[key].get("flat") or house_drawing.one_front(homes[key], reading):
            house, front, hidden = house_drawing.flattened(homes[key], groups[key])
            walls, notes[key] = house_drawing.draw(house, reading, level)
            shapes[key] = house_drawing.extended(front, notes[key]["extended"])
            plan = walls[key]
            plan["body"] = max((abs(w[3] - front["out"]) for w in homes[key]["walls"]), default=0)
            plans.update(walls)
            shapes |= cut(shapes[key], notes[key])
            for r in hidden:
                shapes[r["id"]], plans[r["id"]] = r, house_drawing.blank(plan, r["width"])
            continue
        walls, notes[key] = house_drawing.draw(homes[key], reading, level)
        for r in groups[key]:
            shapes[r["id"]] = house_drawing.extended(r, notes[key]["extended"])
            shapes |= cut(shapes[r["id"]], notes[key])
        plans.update(walls)
        stepped.append(key)

    def seen(name):
        """The colour of a mapped wall in the photo of its home."""
        key = next(r.get("parent") or r["id"] for r in rows if r["id"] == name)
        return house_strips.photographed(root / key, homes[key], readings[key], name)

    house_strips.dress(rows, plans, shapes, seen)
    for key in stepped:
        for left, right, step in joins(groups[key]):
            if step > 0.1:
                close_return(plans[left], plans[right], 2, step * 100)
            elif step < -0.1:
                close_return(plans[right], plans[left], 0, -step * 100)
    return plans, notes, shapes


def model(root, readings, folder):
    """Photograph the drawn houses from the reader's own camera positions."""
    plans, notes, shapes = elevations(root, readings)
    meshes = [compile_mesh(shapes[key], plan) for key, plan in plans.items() if not plan.get("hidden")]
    for mesh in meshes:
        house_roofs.cover(mesh)
    cameras = {}
    for key, walls in houses(json.loads((root / "input.json").read_bytes())).items():
        if key not in readings:
            continue
        house = json.loads((root / key / "house.json").read_bytes())
        main = walls[0]
        cameras[key] = {
            "a": main["a"],
            "b": main["b"],
            "width": main["width"],
            "eyes": {k: [v["x"], v["h"], v["z"]] for k, v in house["views"].items()},
            "window": {
                "left": house["origin"] - MARGIN,
                "right": house["origin"] + house["width"] + MARGIN,
                "bottom": -BELOW,
                "top": house["height"] + ABOVE,
                "size": house["size"],
            },
        }
    folder.mkdir(parents=True, exist_ok=True)
    save(folder / "plans.json", plans)
    save(folder / "notes.json", notes)
    photograph(folder, cameras, meshes)
    return plans


def review(root, key, reading, folder):
    front = cv.imread(str(root / key / "front.jpg"))
    content = photos(root / key, ("front", "left", "right", "other1", "other2"))
    content += [text("`marks`, the reading drawn on `front`:"), picture(draw(front, reading))]
    for name in ("front", "left"):
        path = folder / "angles" / f"{key}-{name}.jpg"
        if path.exists():
            content += [text(f"`model`, from the `{name}` camera:"), picture(cv.imread(str(path)))]
    content.append(text("The reading:\n" + json.dumps(reading, separators=(",", ":"))))
    system = (Path(__file__).parent / "house_reviewer.md").read_text()
    return ask(system, content, ISSUES)


def correct(root, key, reading, issues, shown):
    system = (Path(__file__).parent / "house_reader.md").read_text() + CORRECT
    content = [
        *shown,
        text("# The building to measure"),
        *photos(root / key),
        text("Your answer:\n" + json.dumps(reading, separators=(",", ":"))),
        text("Possible errors:\n" + json.dumps(issues, indent=1)),
    ]
    return ask(system, content, house_reader.SCHEMA)


def cycle(root, out, shown, rounds=2, workers=8):
    """Repeat build, review and correction. Houses without errors stop early."""
    state = {
        p.stem: json.loads(p.read_bytes())["reading"] for p in sorted((out / "round0").glob("*.json"))
    }
    active = set(state)
    for i in range(1, rounds + 1):
        folder = out / f"model{i - 1}"
        model(root, state, folder)
        target = out / f"round{i}"
        target.mkdir(exist_ok=True)

        def one(key):
            path = target / f"{key}.json"
            if path.exists():
                saved = json.loads(path.read_bytes())
                return key, saved["reading"], saved["issues"]
            found, checked = review(root, key, state[key], folder)
            issues = [v for v in found["issues"] if v["problem"] != "model"]
            drawing = [v for v in found["issues"] if v["problem"] == "model"]
            reading, fixed = state[key], None
            if issues:
                reading, fixed = correct(root, key, state[key], issues, shown)
            path.write_text(
                json.dumps(
                    {"reading": reading, "issues": issues, "drawing": drawing, "usage": [checked, fixed]}, indent=1
                )
            )
            return key, reading, issues

        with ThreadPoolExecutor(workers) as pool:
            results = list(pool.map(one, sorted(active)))
        for key, reading, issues in results:
            state[key] = reading
            if not issues:
                active.discard(key)
        print("round", i, sum(len(r[2]) for r in results), "issues,", len(active), "houses changed", flush=True)
        if not active:
            break
    model(root, state, out / "final")
    save(out / "readings.json", state)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("houses", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--examples", type=Path)
    parser.add_argument("--rounds", type=int, default=2)
    args = parser.parse_args()
    cycle(args.houses, args.out, house_reader.examples(args.examples), args.rounds)
