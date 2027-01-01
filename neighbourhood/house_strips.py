"""Give a narrow strip of mapped wall the look of the home next door that it continues.

The line between two lots often misses the joint between two homes by some decimetres. The map then gives
the end of one front to its neighbour, whose own front stands on another plane.
"""

import math

import cv2 as cv
import numpy as np

from neighbourhood.house_colour import lab
from neighbourhood.house_drawing import PROUD, STRIP, Frame

# Two walls meet when their ends are this many metres apart, and a line reaches the end of a wall from this many centimetres.
MEETS, AT_END = 0.1, 6
# What a front looks like all along it.
LOOK = (
    "trim", "iron", "stone", "brick", "door", "leaf", "garage", "handrail", "cornice", "corniceColor", "cap", "surface", "craft", "lintelFloor",
    "posts", "plainLintel", "lintel", "mailboxes", "railFree", "unrailedSteps", "open", "guardStyle",
)
# How deep the thin sheet is that faces a stretch of wall with another material.
FACING = 3
# A strip is of the home whose photo shows it when its colour lies this near the brick of that home, and this much nearer than the next one's.
LIKE, NEARER = 15, 12
# The part of a strip looked at: metres left out at either side, and shares of the height left out under the roof and above the ground.
INSIDE, UNDER_ROOF, OVER_GROUND = 0.12, 0.12, 0.25


def line(row):
    """The left end of a wall, its direction to the right and the direction of the street."""
    a, b = np.array(row["a"], float), np.array(row["b"], float)
    along = (a - b) / np.linalg.norm(a - b)
    return b, along, np.array([-along[1], along[0]])


def next_door(strip, rows):
    """The mapped wall of another home that this strip continues, and whether it lies to the right."""
    for r in rows:
        if r["roof"] != strip["roof"] or r["name"] == strip["name"] or r["width"] <= STRIP or "side" in r:
            continue
        if line(r)[1] @ line(strip)[1] < math.cos(math.radians(3)):
            continue
        for right, (end, start) in enumerate((("b", "a"), ("a", "b"))):
            if math.dist(strip[end], r[start]) < MEETS:
                return r, bool(right)
    return None, False


def continued(plan, width, right):
    """The bare wall of a front, `width` metres on from its left end, or from its right end where the strip lies there."""
    l, top, r, ground = plan["wall"]
    if "gable" in plan:
        top = plan["gable"]["eave"]
    end = 200 + round(width * 100)

    def reaches(left, last):
        return left <= l + AT_END if right else last >= r - AT_END

    return {k: plan[k] for k in LOOK if k in plan} | {
        "wall": [200, top, end, ground], "openings": [], "decks": [], "garageFloors": [],
        "eaves": [[200, end, *e[2:]] for e in plan.get("eaves", []) if reaches(e[0], e[1])],
        "slates": [[200, end, *s[2:]] for s in plan.get("slates", []) if reaches(s[0], s[1])],
        "bands": [{**b, "left": 200, "right": end} for b in plan.get("bands", []) if reaches(b["left"], b["right"])],
        "zones": [{**z, "box": [200, z["box"][1], end, z["box"][3]]} for z in plan.get("zones", []) if reaches(z["box"][0], z["box"][2])],
        "details": [
            [(200 + end) / 2, d[1], end - 200, *d[3:]] for d in plan.get("details", [])
            if d[5] == FACING and d[2] > 2 * AT_END and reaches(d[0] - d[2] / 2, d[0] + d[2] / 2)
        ],
    }


def photographed(folder, house, reading, name):
    """The usual colour of one mapped wall in the front photo of its home, or None where that does not show it."""
    edges = reading["edges"]
    image = cv.imread(str(folder / "front.jpg")) if (folder / "front.jpg").exists() else None
    if image is None or any(edges[k] is None for k in ("left", "right", "roof", "ground")):
        return None
    # The photo may show the home a little beside its place on the map, so its own ends count.
    frame, factor = Frame(house, reading), image.shape[1] / house["size"][0]
    _, start, end, _ = next(w for w in house["walls"] if w[0] == name)
    left, right = (
        round((x / frame.stretch + frame.start - frame.aim) * frame.scale * factor) for x in (start + INSIDE, end - INSIDE)
    )
    top, tall = edges["roof"] * factor, (edges["ground"] - edges["roof"]) * factor
    part = image[max(0, round(top + UNDER_ROOF * tall)):max(0, round(top + (1 - OVER_GROUND) * tall)), max(0, left):max(0, right)]
    if not part.size:
        return None
    b, g, r = np.median(part.reshape(-1, 3), axis=0).astype(int)
    return lab(f"#{r:02x}{g:02x}{b:02x}")


def of_its_own(seen, own, other):
    """Whether the colour seen on a strip is that of its home and not that of the home next door."""
    if seen is None:
        return False
    mine, theirs = (float(np.linalg.norm(seen - lab(c))) for c in (own, other))
    return mine < LIKE and theirs - mine > NEARER


def dress(rows, plans, shapes, seen=lambda key: None):
    """Replace, in `plans`, every bare strip that stands on the plane of the home next door and not on its own.

    `seen` gives the colour of a strip in the photo of its home, where one shows it.
    """
    mapped = {r["id"]: r for r in rows}
    looks = {}
    for strip in rows:
        plan, own = plans.get(strip["id"]), mapped.get(strip.get("parent"))
        if not plan or not own or "side" in strip or strip["width"] > STRIP or plan.get("hidden") or plan["openings"] or plan["decks"]:
            continue
        start, along, street = line(own)
        middle = (np.array(strip["a"]) + np.array(strip["b"])) / 2 - start
        if abs(middle @ street) < PROUD or line(strip)[1] @ along < math.cos(math.radians(3)):
            continue
        other, right = next_door(strip, rows)
        if not other:
            continue
        home = other.get("parent") or other["id"]
        walls = [k for k, p in plans.items() if not p.get("hidden") and (shapes[k].get("parent") or shapes[k]["id"]) == home]
        if walls:
            corner = strip["a" if right else "b"]
            nearest = min(walls, key=lambda k: math.dist(corner, shapes[k]["b" if right else "a"]))
            if of_its_own(seen(strip["id"]), plan["brick"], plans[nearest]["brick"]):
                continue
            looks[strip["id"]] = continued(plans[nearest], strip["width"], right)
    plans.update(looks)
