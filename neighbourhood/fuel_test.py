"""python -m unittest neighbourhood.fuel_test"""

import json
import math
import unittest

import numpy as np
import shapely as sh
from shapely import affinity

from neighbourhood import area, fuel


class Canopies(unittest.TestCase):
    def test_a_turned_canopy_is_found_whole(self):
        for angle in (0, 0.4, 1.2, 2.5):
            canopy = affinity.rotate(sh.box(-10, -4, 10, 4), angle, use_radians=True)
            middle, turn, long, wide = fuel.bays(canopy)
            self.assertLess(math.hypot(*middle), 0.5)
            self.assertAlmostEqual(abs(math.sin(turn - angle)), 0, delta=0.02)
            self.assertAlmostEqual(long, 20, delta=0.6)
            self.assertAlmostEqual(wide, 8, delta=0.6)

    def test_a_narrow_canopy_has_one_row_and_a_wide_one_has_several(self):
        self.assertEqual(len(fuel.islands(np.zeros(2), 0, 20, 9)), 3)
        rows = fuel.islands(np.zeros(2), 0, 28, 14)
        self.assertEqual(len(rows), 6)
        self.assertEqual(len({round(r[0], 2) for r in rows}), 3)

    def test_the_stem_to_the_shop_is_told_from_the_bar_over_the_pumps(self):
        bar, stem, shop = sh.box(0, -14, 9, 14), sh.box(-12, -4, 0, 4), sh.box(-22, -8, -12, 8)
        middle, _, long, _ = fuel.bays(bar.union(stem), shop)
        self.assertGreater(middle[0], 3)
        self.assertGreater(long, 26)

    def test_a_canopy_against_its_shop_has_its_pumps_on_the_open_side(self):
        canopy, shop = sh.box(0, 0, 13, 5.4), sh.box(-2, -8, 15, 0)
        row = fuel.outer_row(*fuel.bays(canopy, shop), shop)
        self.assertGreater(len(row), 0)
        for x, z, turn in row:
            self.assertGreater(z, 3)
            self.assertTrue(canopy.contains(sh.Point(x, z)))
            self.assertAlmostEqual(math.sin(turn), 0, delta=0.05)


class Roofs(unittest.TestCase):
    def test_a_canopy_that_the_survey_joined_to_a_house_leaves_the_house(self):
        roof = {"id": 7, "rings": [[[0, 0], [30, 0], [30, 10], [0, 10]]], "front": [3, -1, 4, 5], "homes": [{"h": 6, "rings": [[[0, 0], [30, 0], [30, 10], [0, 10]]]}]}
        rest = fuel.rest_of(roof, sh.box(18, 0, 30, 10), None)
        self.assertAlmostEqual(sh.Polygon(rest["rings"][0]).area, 177, delta=2)
        self.assertEqual(sorted(rest["front"]), [-1, 3, 4, 5])
        self.assertEqual(len(rest["homes"]), 1)

    def test_a_canopy_alone_leaves_nothing(self):
        roof = {"id": 7, "rings": [[[0, 0], [20, 0], [20, 9], [0, 9]]], "front": [-1] * 4}
        self.assertEqual(fuel.rest_of(roof, sh.box(0, 0, 20, 9), None)["rings"], [])


class Lots(unittest.TestCase):
    def test_the_pumps_stand_on_asphalt_where_the_canopy_reaches_over_the_line_of_its_lot(self):
        # The station uses two lots, and the roll puts it on the smaller one.
        canopy, shop, lot = sh.box(0, 0, 8, 26), sh.box(-14, 4, -6, 14), sh.box(-20, -8, 20, 18)
        street = sh.box(-60, 32, 60, 44)
        walks = sh.box(-60, 30, 60, 32)
        found = fuel.lay({"brand": "", "address": "1", "prices": []}, canopy, shop, lot, street, walks, sh.LineString([(-60, 38), (60, 38)]), sh.box(20.5, -8, 40, 30), [], lambda shape: 5, [], None)
        ground = sh.Polygon(found["ground"])
        self.assertGreater(len(found["islands"]), 0)
        for x, z, _ in found["islands"]:
            self.assertGreater(ground.exterior.distance(sh.Point(x, z)) if ground.contains(sh.Point(x, z)) else -1, 2)
        self.assertTrue(ground.covers(canopy.buffer(-0.5)))
        self.assertEqual(ground.intersection(sh.union_all([street, sh.box(20.5, -8, 40, 30)])).area, 0)

    def test_the_sign_stands_at_the_corner_of_two_streets(self):
        lot = sh.box(0, 0, 40, 30)
        sides = fuel.fronts(lot, sh.union_all([sh.box(-3, -3, 43, 0), sh.box(-3, -3, 0, 33)]), 1)
        self.assertEqual(len(sides), 2)
        for a, _, out in sides:
            self.assertFalse(lot.contains(sh.Point(a + out)))
        x, z, _ = fuel.sign(lot, sides, sh.Polygon())
        self.assertLess(math.hypot(x, z), 3)

    def test_entrances_keep_apart_and_off_the_bed_of_the_sign(self):
        sides = [(np.array([0.0, 0]), np.array([40.0, 0]), np.array([0, -1.0]))]
        bed = sh.box(0, 0, 4, 2)
        found = fuel.mouths(sides, bed)
        self.assertEqual(len(found), 2)
        for x, _, _, wide in found:
            self.assertGreater(x - wide / 2, 4)


class Kerbs(unittest.TestCase):
    def test_an_entrance_crosses_the_whole_sidewalk_and_no_street_without_one(self):
        self.assertAlmostEqual(fuel.over((5, 0, -math.pi / 2, 8), sh.box(0, -3, 20, 0)), 3, delta=0.1)
        self.assertEqual(fuel.over((5, 0, -math.pi / 2, 8), sh.Polygon()), 0)


class Published(unittest.TestCase):
    def test_everything_of_a_station_fits_together(self):
        stations = json.loads(fuel.OUT.read_text())["stations"]
        self.assertGreater(len(stations), 20 if area.SLUG == "villeray" else 5)
        for s in stations:
            canopy, shop = sh.Polygon(s["canopy"]), sh.Polygon(s["shop"])
            self.assertTrue(canopy.is_valid and shop.is_valid, s["address"])
            self.assertGreater(len(s["islands"]), 0, s["address"])
            self.assertIsNotNone(s["sign"], s["address"])
            for x, z, _ in s["islands"]:
                self.assertTrue(canopy.contains(sh.Point(x, z)), s["address"])
                self.assertGreater(shop.distance(sh.Point(x, z)), 2.5, s["address"])
            self.assertTrue(130 < s["prices"][0] < 220, s["address"])


class Largest(unittest.TestCase):
    """The rectangle of a canopy, against a look at every one that fits."""

    def plainly(self, shape, away, step=0.4):
        turn = fuel.bearing(shape)
        level = affinity.rotate(shape, -turn, origin=(0, 0), use_radians=True).buffer(0.25, join_style="mitre")
        x0, z0, x1, z1 = level.bounds
        xs, zs = np.arange(x0, x1, step), np.arange(z0, z1, step)
        free = sh.contains_xy(level, *np.meshgrid(xs + step / 2, zs + step / 2))
        best = -1, None
        for j in range(len(zs)):
            for i in range(len(xs)):
                for k in range(i, len(xs)):
                    up = 0
                    while up <= j and free[j - up, i : k + 1].all():
                        up += 1
                    if not up:
                        break
                    wide, deep = (k - i + 1) * step, up * step
                    score = wide * deep
                    if away is not None and score > best[0] * 0.8:
                        spot = affinity.rotate(sh.Point(x0 + (i + k + 1) / 2 * step, z0 + (j + 1 - up / 2) * step), turn, origin=(0, 0), use_radians=True)
                        score *= 1 + min(spot.distance(away), 25) / 60
                    if score > best[0]:
                        best = score, sorted((wide, deep))
        return best[1]

    def test_no_rectangle_that_is_passed_over_was_larger(self):
        for turn in (0, 23, 71):
            for away in (None, sh.Point(9, 0), sh.Point(-3, 12)):
                shape = affinity.rotate(sh.box(0, 0, 9, 4).union(sh.box(3, 3, 5, 8)), turn, origin=(0, 0))
                _, _, long, wide = fuel.bays(shape, away)
                np.testing.assert_allclose([wide, long], self.plainly(shape, away))


if __name__ == "__main__":
    unittest.main()
