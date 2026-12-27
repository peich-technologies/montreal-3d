import unittest

import shapely as sh

from neighbourhood.plain_streets import centre_lines, outlines, paving, steps, streets, tiles

AREA = sh.box(-80, -80, 80, 80)
CROSS = [
    ("secondary", True, sh.LineString([(-90, 0), (90, 0)]), 10),
    ("residential", True, sh.LineString([(0, -90), (0, 90)]), 9),
]


class PlainStreets(unittest.TestCase):
    def test_a_crossing_has_four_corners_of_sidewalk_beside_the_roadway(self):
        walks, roads = paving(CROSS, sh.Polygon(), AREA)
        self.assertEqual(len(walks), 4)
        self.assertLess(sh.union_all(walks).intersection(roads).area, 1)

    def test_nothing_is_poured_where_something_stands(self):
        house = sh.box(20, 5, 40, 30)
        walks, _ = paving(CROSS, house, AREA)
        self.assertLess(sh.union_all(walks).intersection(house).area, 0.5)

    def test_only_wide_streets_have_a_centre_line_and_it_opens_at_a_crossing(self):
        lines = centre_lines(CROSS, AREA)
        self.assertEqual(len(lines), 2)
        for line in lines:
            self.assertGreater(line.distance(sh.Point(0, 0)), 4.5 + 2.9)

    def test_a_centre_line_runs_on_where_a_street_is_mapped_in_two_parts(self):
        two = [("tertiary", True, sh.LineString(p), 11) for p in ([(-50, 0), (0, 0)], [(0, 0), (50, 0)])]
        self.assertAlmostEqual(sum(l.length for l in centre_lines(two, AREA)), 100)

    def test_bridges_and_driveways_are_left_out(self):
        line = [(0, 0), (9, 0)]
        rows = [({"highway": "residential", "bridge": "yes"}, line), ({"highway": "service"}, line), ({"highway": "residential"}, line)]
        self.assertEqual(len(list(streets(rows, lambda tags: 9))), 1)

    def test_shapes_are_cut_into_squares_and_told_in_steps(self):
        self.assertEqual(len(tiles(sh.box(-10, 10, 10, 20), 128)), 2)
        self.assertEqual(steps([(1, 2), (1.01, 2), (3, 1)]), [10, 20, 20, -10])


class Slivers(unittest.TestCase):
    def test_what_is_thinner_than_the_grid_of_the_file_is_left_out(self):
        # Over a square metre, and yet both sides fall on the same decimetres.
        sliver = sh.Polygon([(0, 0), (40, 0), (40, 0.04), (0, 0.04)])
        plate = sh.box(0, 0, 10, 10).difference(sh.box(2, 2, 8, 2.04)).difference(sh.box(4, 4, 6, 6))
        found = outlines([sliver, plate])
        self.assertEqual([[len(ring) for ring in shape] for shape in found], [[8, 8]])


if __name__ == "__main__":
    unittest.main()
