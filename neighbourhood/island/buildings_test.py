import unittest

import numpy as np
import shapely as sh

from neighbourhood.island import buildings as b


class Buildings(unittest.TestCase):
    def test_a_row_is_cut_along_its_lots_and_slivers_stay_with_their_house(self):
        row = np.array([sh.box(0, 0, 30, 12)])
        lots = np.array([sh.box(-1, -5, 10, 30), sh.box(10, -5, 20, 30), sh.box(20, -5, 29.5, 30), sh.box(29.5, -5, 40, 30)])
        pieces, of, lot = b.cut(row, lots)
        self.assertEqual(len(pieces), 3)
        self.assertAlmostEqual(sh.area(pieces).sum(), 360, delta=1)
        self.assertEqual(set(of), {0})
        self.assertEqual(sorted(lot), [0, 1, 2])

    def test_a_roof_on_one_lot_stays_whole(self):
        pieces, _, lot = b.cut(np.array([sh.box(0, 0, 30, 12)]), np.array([sh.box(-1, -5, 29.7, 30), sh.box(29.7, -5, 60, 30)]))
        self.assertEqual((len(pieces), lot[0]), (1, 0))

    def test_walls_know_the_neighbour_the_yard_and_the_street(self):
        homes = sh.orient_polygons(np.array([sh.box(0, 0, 8, 12), sh.box(8, 0, 16, 12)]), exterior_cw=False)
        street = np.array([sh.box(-20, -14, 40, -6)])
        faces = b.sides(homes, street)
        ring = sh.get_coordinates(homes[0].exterior)
        found = {}
        for p, q, f in zip(ring, ring[1:], faces[0]):
            found["x" if p[0] == q[0] else "y", max(p[0], q[0]) if p[0] == q[0] else p[1]] = f
        self.assertEqual(found, {("x", 0): b.YARD, ("x", 8): b.BLANK, ("y", 0): b.STREET, ("y", 12): b.YARD})

    def test_a_house_behind_another_does_not_face_the_street(self):
        homes = sh.orient_polygons(np.array([sh.box(0, 0, 8, 5), sh.box(0, 8, 8, 12)]), exterior_cw=False)
        faces = b.sides(homes, np.array([sh.box(-20, -14, 40, -6)]))
        self.assertNotIn(b.STREET, faces[1])

    def test_a_gable_falls_across_and_a_flat_roof_does_not(self):
        shapes = np.array([sh.box(2, 2, 22, 12), sh.box(30, 2, 50, 12)])
        box = b.boxes(shapes)
        above = np.full((14, 60), 0.0, "f")
        y = 14 - np.arange(14) - 0.5
        above[:, 2:22] = (9 - 0.5 * abs(y - 7))[:, None]
        above[:, 30:50] = 7
        found = b.measured(shapes, box, above, 0, 14)
        self.assertAlmostEqual(found[0, 4], 0.5, 3)
        eaves, rise, hip = b.pitched(found[0], box[0], b.HOUSE, 200)
        self.assertAlmostEqual(rise, 2.5, delta=0.3)
        self.assertFalse(hip)
        self.assertIsNone(b.pitched(found[1], box[1], b.HOUSE, 200))

    def test_a_house_with_wings_has_a_sloping_roof_too(self):
        shape = sh.union_all([sh.box(4, 4, 24, 14), sh.box(4, 4, 14, 26)])
        y, x = np.mgrid[29.5:-0.5:-1, 0.5:30.5]
        depth = sh.distance(shape.exterior, sh.points(x, y)) * sh.contains_xy(shape, x, y)
        above = np.where(depth > 0, 3 + 0.4 * depth, 0).astype("f")
        box = b.boxes(np.array([shape]))
        found = b.measured(np.array([shape]), box, above, 0, 30)
        eaves, rise, hip = b.pitched(found[0], box[0], b.HOUSE, shape.area)
        self.assertTrue(hip)
        self.assertAlmostEqual(eaves + rise, 5, delta=0.5)

    def test_a_round_tower_stays_round(self):
        y, x = np.mgrid[59.5:-0.5:-1, 0.5:60.5]
        found = b.tidy(np.hypot(x - 30, y - 30) < 18, b.rasterio.transform.from_origin(0, 60, 1, 1), sh.box(0, 0, 60, 60))
        self.assertAlmostEqual(found.area, np.pi * 18**2, delta=60)

    def test_a_garage_behind_a_house_is_not_the_house(self):
        area, of, lot = np.array([20.0, 100, 30, 40, 25]), np.array([0, 1, 1, 2, 3]), np.array([5, 5, 5, 6, -1])
        self.assertEqual(b.in_yards(area, of, lot).tolist(), [True, False, False, False, False])

    def test_a_tower_stands_on_its_base(self):
        above = np.full((80, 80), 0.0, "f")
        above[10:70, 10:70] = 12
        above[20:45, 20:45] = 90
        base, masses = b.levels(sh.box(10, 10, 70, 70), above, 0, 80, 70)
        self.assertEqual(base, 12)
        self.assertEqual(len(masses), 1)
        shape, low, high = masses[0]
        self.assertEqual((low, high), (12, 90))
        self.assertAlmostEqual(shape.area, 625, delta=80)

    def test_a_shop_belongs_to_the_building_that_holds_it_or_stands_right_beside_it(self):
        homes = np.array([sh.box(0, 0, 10, 10), sh.box(10, 0, 20, 10), sh.box(40, 0, 50, 10)])
        self.assertEqual(b.with_shops(homes, sh.points([(12, 5), (30, 5), (45, 12)])).tolist(), [False, True, True])
        self.assertEqual(b.with_shops(homes, sh.points(np.empty((0, 2)))).tolist(), [False] * 3)

    def test_a_tower_has_windows_above_the_house_beside_it(self):
        homes = sh.orient_polygons(np.array([sh.box(0, 0, 10, 10), sh.box(10, 0, 20, 10), sh.box(20, 0, 30, 10)]), exterior_cw=False)
        faces = b.sides(homes, np.array([sh.box(0, -20, 30, -10)]))
        self.assertEqual([(f == b.BLANK).sum() for f in faces], [1, 2, 1])
        seen = b.over_neighbours(homes, faces, np.array([30.0, 8, 9]))
        self.assertEqual([(f == b.BLANK).sum() for f in seen], [0, 2, 1])

    def test_owner_and_neighbour_quarter(self):
        areas = np.array([sh.box(0, 0, 100, 100), sh.box(100, 0, 200, 100)])
        home, touch = b.belongs(np.array([sh.box(90, 0, 104, 10), sh.box(20, 0, 30, 10), sh.box(-9, 0, 2, 5)]), areas)
        self.assertEqual(home.tolist(), [1, 1, 0])
        self.assertEqual(touch.tolist(), [2, 0, 1])

    def test_what_stands_on_a_roof_has_right_angles_along_its_walls(self):
        above = np.zeros((60, 60), "f")
        above[10:50, 10:50] = 1
        above[10:30, 30:50] = 0
        found = b.tidy(above > 0, b.rasterio.transform.from_origin(0, 60, 1, 1), sh.box(0, 0, 60, 60))
        self.assertAlmostEqual(found.area, 1200, delta=80)
        turns = np.diff(sh.get_coordinates(found.exterior), axis=0)
        self.assertTrue((np.abs(turns).min(1) < 0.05).all())


if __name__ == "__main__":
    unittest.main()
