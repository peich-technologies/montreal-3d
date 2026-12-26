import unittest

import numpy as np

from neighbourhood.district import E, N
from neighbourhood.outskirts import drawn, sort, width


class Outskirts(unittest.TestCase):
    def test_a_wide_street_has_all_its_lanes(self):
        self.assertAlmostEqual(width({"highway": "secondary", "lanes": "4"}), 15.6)
        self.assertAlmostEqual(width({"highway": "secondary", "lanes": "4;3"}), 15.6)
        self.assertAlmostEqual(width({"highway": "secondary", "lanes": "deux"}), 10)
        self.assertEqual(width({"highway": "corridor"}), 0)

    def test_each_line_becomes_its_own_kind_of_ground(self):
        line = np.array([[0.0, 0.0], [100.0, 0.0]])
        square = np.array([[0.0, 0.0], [10, 0], [10, 10], [0, 10], [0, 0]])
        found = sort([
            ({"highway": "residential"}, line),
            ({"highway": "footway", "footway": "sidewalk"}, line + [0, 8]),
            ({"highway": "service", "service": "alley"}, line),
            ({"amenity": "parking"}, square),
            ({"leisure": "park"}, square),
            ({"highway": "footway", "tunnel": "yes"}, line),
        ])  # fmt: skip
        self.assertEqual({k: len(v) for k, v in found.items()}, {"drives": 1, "walks": 1, "lanes": 1, "lots": 1, "parks": 1, "rails": 0})
        self.assertAlmostEqual(found["walks"][0].area, 170, delta=1)

    def test_a_mask_puts_south_at_the_bottom(self):
        (lot,) = sort([({"amenity": "parking"}, np.array([[0.0, 20], [20, 20], [20, 40], [0, 40], [0, 20]]))])["lots"]
        self.assertAlmostEqual(lot.centroid.x, E + 10)
        self.assertAlmostEqual(lot.centroid.y, N - 30)
        mask = drawn([lot], (-50, -50, 50, 50), 100)
        self.assertEqual(mask[80, 60], 255)
        self.assertEqual(mask[20, 60], 0)


if __name__ == "__main__":
    unittest.main()
