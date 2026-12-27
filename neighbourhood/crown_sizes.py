"""Width of every public crown, shared out from the canopy that the laser and the photograph saw.

Each piece of canopy belongs to the tree whose expected crown it sits deepest in.
The surveys are from 2015 and 2018, so trees that still grow get their years since.

    python -m neighbourhood.crown_sizes <folder with canopy.tif and ground.tif> <orthophoto.tif>
"""

import gzip
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from rasterio.enums import Resampling

from neighbourhood import hands
from neighbourhood.yard_trees import BOX, PIXEL, PUBLIC, SHAPE, grid, leafy

SURVEY, TODAY = 2015, 2026
NARROW = ("Column", "Fastig", "Spire", "Pyramid", "Italica")
CONIFERS = ("Pinus", "Picea", "Abies", "Thuja", "Larix", "Tsuga", "Juniperus")


def expected(latin, diameter):
    """Crown radius in metres that a trunk of this width in centimetres usually carries."""
    r = min(10, 0.34 + 0.136 * diameter**0.945)
    if any(k in latin for k in NARROW):
        return r * 0.48
    return r * (0.65 if latin.split()[0] in CONIFERS else 1)


def shares(places, reach, canopy):
    """Area of canopy in square metres that belongs to each tree."""
    owner = np.full(SHAPE, -1, np.int32)
    depth = np.full(SHAPE, 1.5, "f")
    for i, ((x, z), r) in enumerate(zip(places, reach)):
        u, v = (x - BOX[0]) / PIXEL, (z - BOX[1]) / PIXEL
        k = int(1.5 * r / PIXEL) + 1
        y0, x0 = max(0, int(v) - k), max(0, int(u) - k)
        y1, x1 = min(SHAPE[0], int(v) + k + 1), min(SHAPE[1], int(u) + k + 1)
        if y0 >= y1 or x0 >= x1:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        away = np.hypot(yy + 0.5 - v, xx + 0.5 - u) * PIXEL / r
        near = away < depth[y0:y1, x0:x1]
        depth[y0:y1, x0:x1][near] = away[near]
        owner[y0:y1, x0:x1][near] = i
    mine = owner[canopy & (owner >= 0)]
    return np.bincount(mine, minlength=len(places)) * PIXEL**2


def radius(usual, area, diameter, planted, tall):
    r = usual
    if area is not None and area > 3:
        r = 0.3 * usual + 0.7 * np.clip(1.06 * np.sqrt(area / np.pi), 0.7 * usual, 1.45 * usual)
    years = TODAY - max(SURVEY, planted)
    r += 0.09 * years * np.clip((75 - diameter) / 45, 0, 1)
    return round(float(min(r, 0.62 * tall)), 2)


def prepare(data, photograph, forest, trees):
    height = grid(data / "canopy.tif", how=Resampling.nearest) - grid(data / "ground.tif")
    tall = (np.nan_to_num(height) > 2.2).astype(np.uint8)
    photo = np.stack(hands.together(lambda band: grid(photograph, band, Resampling.average), (1, 2, 3)))
    green = cv2.GaussianBlur(leafy(photo).astype("f"), (0, 0), 1.2) > 0.35
    # The laser grid is a metre wide, so the edge of a crown is where the photograph ends it.
    canopy = (cv2.dilate(tall, np.ones((5, 5), np.uint8)) > 0) & green
    records = forest["records"]
    usual = [expected(forest["species"][r[0]][0], r[1]) for r in records]
    old = [i for i, r in enumerate(records) if r[3] <= SURVEY and r[1] >= 10]
    area = dict(zip(old, shares([trees[i][:2] for i in old], [usual[i] for i in old], canopy)))
    for i, r in enumerate(records):
        r[5] = radius(usual[i], area.get(i), r[1], r[3], r[4])
    return forest


if __name__ == "__main__":
    out = PUBLIC / "greenery/forest.bin"
    with gzip.open(PUBLIC / "district/district.bin") as f:
        trees = json.load(f)["trees"]
    with gzip.open(out) as f:
        forest = json.load(f)
    before = np.array([r[5] for r in forest["records"]])
    prepare(Path(sys.argv[1]), sys.argv[2], forest, trees)
    out.write_bytes(
        gzip.compress(json.dumps(forest, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)
    )
    after = np.array([r[5] for r in forest["records"]])
    print(np.percentile(before, [10, 50, 90, 98]), np.percentile(after, [10, 50, 90, 98]))
