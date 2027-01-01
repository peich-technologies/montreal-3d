import json
import tempfile
import unittest
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import house_colour as hc


def reading(wall="#8a4038"):
    return {
        "edges": {"left": 50, "right": 550, "roof": 80, "ground": 520},
        "openings": [{"box": [150, 150, 250, 300]}, {"box": [350, 150, 450, 300]}, {"box": [350, 350, 450, 500]}],
        "finish": {"wall": wall, "trim": "#e0e0e0"},
        "surfaces": {"wall": "smooth_brick"},
        "trim": {"projecting": [{"color": wall.upper()}, {"color": "#202020"}]},
    }


def photo(wall=(80, 96, 118), openings=(250, 250, 250)):
    image = np.full((600, 600, 3), (200, 160, 120), "uint8")
    image[80:520, 50:550] = wall
    for o in reading()["openings"]:
        l, t, r, b = o["box"]
        image[t:b, l:r] = openings
    noise = np.random.default_rng(1).integers(-9, 9, image.shape[:2])[..., None]
    return np.clip(image + noise, 0, 255).astype("uint8")


def warmth(color):
    l, a, b = hc.lab(color)
    return a, b


class HouseColourTest(unittest.TestCase):
    def test_brown_brick_read_too_red_takes_the_hue_of_the_photo(self):
        found = hc.measured(reading(), [photo()])
        a, b = warmth(found)
        self.assertLess(a, warmth("#8a4038")[0] * 0.55)
        self.assertGreater(b, a)
        self.assertAlmostEqual(hc.lab(found)[0], hc.lab("#8a4038")[0], delta=1)

    def test_a_wall_hidden_by_leaves_takes_the_usual_correction(self):
        found, named = hc.measured(reading(), [photo(wall=(60, 120, 70))]), hc.lab("#8a4038")
        np.testing.assert_allclose(hc.lab(found), named * (1, *hc.USUAL), atol=0.6)

    def test_golden_brick_keeps_the_warmth_the_reader_named(self):
        self.assertIsNone(hc.measured(reading("#c29a6c"), [photo(wall=(130, 150, 165))]))

    def test_grey_stone_named_tan_cools_to_its_photo(self):
        # Found on 4264-4268 Christophe-Colomb.
        stone = {**reading("#a79a85"), "surfaces": {"wall": "rough_stone"}}
        found = hc.lab(hc.measured(stone, [photo(wall=(108, 111, 113))]))
        named = hc.lab("#a79a85")
        self.assertLess(found[2], named[2] * 0.6)
        self.assertAlmostEqual(found[0], named[0], delta=1)
        self.assertIsNone(hc.measured(stone, [photo(wall=(90, 125, 150))]))
        self.assertIsNone(hc.measured(stone, [photo(wall=(60, 120, 70))]))

    def test_every_part_in_the_colour_of_the_wall_follows_it(self):
        put = hc.painted(reading(), "#705a4c")
        self.assertEqual(put["finish"]["wall"], "#705a4c")
        self.assertEqual([p["color"] for p in put["trim"]["projecting"]], ["#705a4c", "#202020"])

    def test_other_walls_are_not_measured(self):
        stucco = reading() | {"surfaces": {"wall": "stucco"}}
        self.assertIsNone(hc.measured(stucco, [photo()]))

    def test_colours_are_saved_beside_the_readings(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d) / "a"
            (root / "f0").mkdir(parents=True)
            cv.imwrite(str(root / "f0/front.jpg"), photo())
            hc.save(root, {"f0": reading()})
            saved = json.loads((Path(d) / "a-run/colours.json").read_bytes())
        self.assertEqual(list(saved), ["f0"])


if __name__ == "__main__":
    unittest.main()
