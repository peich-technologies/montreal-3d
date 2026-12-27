"""Find the same points in two straightened pictures of a street, across seasons, years and cameras.

ALIKED points and LightGlue matching, both under licences that allow commercial use.
"""

import math
from functools import lru_cache

import cv2 as cv
import numpy as np

POINTS = 1500
MATCHED = 8


def device():
    import torch

    return "mps" if torch.backends.mps.is_available() else "cpu"


@lru_cache(1)
def networks():
    from lightglue import ALIKED, LightGlue

    chip = device()
    return ALIKED(max_num_keypoints=POINTS).eval().to(chip), LightGlue(features="aliked").eval().to(chip), chip


def release():
    """Give back the graphics memory of past pictures. It is kept for each size of picture otherwise."""
    import torch

    if networks()[2] == "mps":
        torch.mps.empty_cache()


def features(image):
    import torch

    extract, _, chip = networks()
    pixels = torch.from_numpy(cv.cvtColor(image, cv.COLOR_BGR2RGB)).permute(2, 0, 1).float() / 255
    with torch.no_grad():
        return extract.extract(pixels.to(chip), resize=None)


def pairs(reference, other):
    """Positions of matched points: in the other picture, then in the reference."""
    import torch

    _, match, _ = networks()
    with torch.no_grad():
        found = match({"image0": other, "image1": reference})["matches"][0].cpu().numpy()
    src, dst = (f["keypoints"][0].cpu().numpy()[found[:, i]] for i, f in enumerate((other, reference)))
    return src, dst


def similarity(src, dst, reach):
    """Matched points and the move, turn and growth that lays `src` on `dst`, or None without solid support."""
    if len(src) < MATCHED:
        return None
    move, inliers = cv.estimateAffinePartial2D(src, dst, ransacReprojThreshold=reach)
    if move is None or inliers.sum() < MATCHED:
        return None
    grown = math.hypot(move[0, 0], move[1, 0])
    if abs(math.degrees(math.atan2(move[1, 0], move[0, 0]))) > 5 or not 0.7 < grown < 1.4:
        return None
    return int(inliers.sum()), np.array(move), grown
