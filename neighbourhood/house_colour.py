"""Measure the colour of a red brick or stone wall on its photos. The reader names it warmer than the camera saw it.

Tan, golden and grey brick keep the colour the reader named: haze takes their warmth away in the photos.
"""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2 as cv
import numpy as np

PHOTOS = ("front", "left", "right")
AROUND = 25  # pixels of lintel, sill and frame left out around an opening
ENOUGH = 4000  # wall pixels that settle a colour
CLEAR = 0.6  # share of the wall that may not be leaves, sky or white paint
TRUST = 0.65  # weight of the photos against the reader
USUAL = 0.67, 0.86  # red and yellow left of the named brick on the 2,587 homes measured, for walls behind leaves
FACES = 0.35  # share of the wall with the most colour: the bricks, without mortar, trunks and shade


RED = 3, 8  # redness, less two fifths of the yellow, where the correction starts and is complete


def lab(color):
    bgr = np.float32([[[int(color[i:i + 2], 16) / 255 for i in (5, 3, 1)]]])
    return cv.cvtColor(bgr, cv.COLOR_BGR2LAB)[0, 0]


def hexed(value):
    b, g, r = (cv.cvtColor(np.float32([[value]]), cv.COLOR_LAB2BGR)[0, 0].clip(0, 1) * 255).round().astype(int)
    return f"#{r:02x}{g:02x}{b:02x}"


def wall(reading, shape):
    """The part of a photo between the first and last openings of a home, without the openings."""
    left, right = (reading["edges"][k] for k in ("left", "right"))
    boxes = [o["box"] for o in reading["openings"]]
    mask = np.zeros(shape[:2], bool)
    if left is None or right is None or not boxes:
        return mask
    # A stone ground floor or a painted base is not the brick.
    ends = [reading["finish"].get(k) for k in ("lower_wall_top", "foundation_top")]
    bottom = min([max(b[3] for b in boxes), *(e for e in ends if e is not None)])
    mask[max(0, int(min(b[1] for b in boxes))):max(0, int(bottom)), max(0, int(left) + 8):int(right) - 8] = True
    for l, t, r, b in boxes:
        mask[max(0, int(t) - AROUND):int(b) + AROUND, max(0, int(l) - AROUND):int(r) + AROUND] = False
    return mask


def seen(reading, image):
    """The usual hue of the wall in one photo, or None where something else covers it."""
    pixels = image[wall(reading, image.shape)]
    if len(pixels) < ENOUGH:
        return None
    values = cv.cvtColor(np.float32(pixels)[:, None] / 255, cv.COLOR_BGR2LAB)[:, 0]
    warm = values[(values[:, 1] > -1) & (values[:, 2] > -2) & (values[:, 0] > 12) & (values[:, 0] < 85)]
    if len(warm) <= CLEAR * len(values):
        return None
    chroma = np.hypot(warm[:, 1], warm[:, 2])
    return np.median(warm[chroma >= np.quantile(chroma, 1 - FACES), 1:], axis=0)


def stone(reading, images):
    """The colour of a stone wall without the warmth that its photos do not show, or None where they agree with it."""
    named, hues = lab(reading["finish"]["wall"]), []
    for image in images:
        pixels = image[wall(reading, image.shape)] if image is not None else ()
        if len(pixels) < ENOUGH:
            continue
        values = cv.cvtColor(np.float32(pixels)[:, None] / 255, cv.COLOR_BGR2LAB)[:, 0]
        clear = values[(values[:, 1] > -3) & (values[:, 0] > 12) & (values[:, 0] < 85)]
        if len(clear) > CLEAR * len(values):
            hues.append(np.median(clear[:, 1:], axis=0))
    if not hues:
        return None
    hue = TRUST * np.median(hues, axis=0) + (1 - TRUST) * named[1:]
    return hexed([named[0], *hue]) if hue[1] < named[2] - 1 else None


def measured(reading, images):
    """The wall's colour with the hue of the photos and the lightness of the reading."""
    if reading.get("surfaces", {}).get("wall", "").endswith("stone"):
        return stone(reading, images)
    if "brick" not in reading.get("surfaces", {}).get("wall", ""):
        return None
    hues = [h for h in (seen(reading, i) for i in images if i is not None) if h is not None]
    named = lab(reading["finish"]["wall"])
    red = np.clip((named[1] - 0.4 * named[2] - RED[0]) / (RED[1] - RED[0]), 0, 1)
    if not red:
        return None
    hue = TRUST * np.median(hues, axis=0) + (1 - TRUST) * named[1:] if hues else named[1:] * USUAL
    return hexed([named[0], *(red * hue + (1 - red) * named[1:])])


def painted(value, color, wall=None):
    """A reading with its wall, and every part given the same colour, in `color`."""
    wall = wall or value["finish"]["wall"].lower()
    if isinstance(value, dict):
        return {k: painted(v, color, wall) for k, v in value.items()}
    if isinstance(value, list):
        return [painted(v, color, wall) for v in value]
    return color if isinstance(value, str) and value.lower() == wall else value


def one(job):
    folder, key, reading = job
    return key, measured(reading, [cv.imread(str(folder / f"{p}.jpg")) for p in PHOTOS if (folder / f"{p}.jpg").exists()])


def save(root, readings, workers=1):
    jobs = [(root / k, k, r) for k, r in readings.items()]
    if workers > 1:
        with ProcessPoolExecutor(workers) as pool:
            found = dict(pool.map(one, jobs, chunksize=8))
    else:
        found = dict(map(one, jobs))
    run = root.with_name(root.name + "-run")
    run.mkdir(exist_ok=True)
    colours = {k: c for k, c in found.items() if c}
    (run / "colours.json").write_text(json.dumps(colours, indent=1))
    return colours


if __name__ == "__main__":
    from neighbourhood.house_trim import merged

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roots", type=Path, nargs="+", help="house folders, each with its `-run` folder")
    for root in parser.parse_args().roots:
        readings = merged(root.with_name(root.name + "-run"), colours=False)
        print(root.name, len(save(root, readings, 5)), "of", len(readings), flush=True)
