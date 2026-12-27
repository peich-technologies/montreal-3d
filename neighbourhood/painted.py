"""The wider city's ground at two metres a pixel, in the materials of the district's own."""

import cv2 as cv
import numpy as np

from neighbourhood import hands
from neighbourhood.around import HAZE, clear
from neighbourhood.ground import ASPHALT, CITY, CONCRETE, GRAVEL, GROUND, LAWN, display, greenness, linear, materials, opened, spread
from neighbourhood.outskirts import complete, drawn


def painted(photo, clean, on, box):
    """Clears shadows, cars and crowns from the photograph and draws streets over it, which are `on` it as masks.

    Where no streets are known, the ground stays `clean`."""
    size = len(photo)
    light = clear(linear(photo), HAZE)
    level = light @ np.array([0.3, 0.6, 0.1], "f")
    plant = greenness(cv.GaussianBlur(light, (0, 0), 0.7))
    streets = np.maximum.reduce([on[k] for k in ("drives", "walks", "lanes", "lots")])
    covered = cv.dilate(on["roofs"], np.ones((3, 3), np.uint8))
    open_ = ((level > 0.055) & (covered < 40) & (streets < 60)).astype("f")
    likely = np.clip((plant - 0.04) / 0.07, 0, 1)
    calm = np.dstack([cv.medianBlur(c, 3) for c in np.moveaxis(light.astype("f"), -1, 0)])
    around, lawn, hard = hands.together(
        lambda given: spread(*given),
        [(likely[..., None], open_ + 0.05, 1.2), (light, open_ * (plant > 0.1), 4), (calm, open_ * (plant < 0.045), 1.0)],
    )
    around = around[..., 0]
    sure = np.where(open_ > 0, likely, np.maximum(around, 0.9 * (on["parks"] > 128)))
    # A crown shows dark leaves where the lawn below is paler.
    sure = np.clip((cv.GaussianBlur(sure.astype("f"), (0, 0), 0.8) - 0.35) / 0.3, 0, 1)[..., None]
    typical = np.median(lawn[::9, ::9][sure[::9, ::9, 0] > 0.8], 0)
    lawn = LAWN * np.clip(lawn / typical, 0.45, 2.2) ** 0.7
    out = materials(display(hard))
    tone = np.clip((hard @ np.array([0.3, 0.6, 0.1], "f")) / 0.13, 0.8, 1.25)[..., None]
    part = lambda kind: on[kind][..., None].astype("f") / 255
    for share, colour in (
        (sure, lawn),
        (part("lots"), ASPHALT * tone),
        (part("walks"), CONCRETE),
        (part("lanes"), ASPHALT * 1.12 * tone),
        (part("drives"), ASPHALT),
        (part("rails"), GRAVEL * 0.8),
        (part("roofs"), opened(light * CITY) * GROUND / CITY),
    ):
        out = out * (1 - share) + colour * share
    known = drawn([complete().buffer(-120)], box, size).astype("f") / 255
    known = cv.GaussianBlur(known, (0, 0), 30)[..., None]
    return display(linear(clean) * (1 - known) + out * known)
