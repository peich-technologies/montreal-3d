import unittest

import numpy as np
import shapely as sh

from neighbourhood.lanes import KINDS, SHARES, SPAN, THINGS, Spots, along, backs, beside_lane, cut, drawn, onto, pavement, service


class Lanes(unittest.TestCase):
    def test_a_fence_stops_at_garages_and_gates(self):
        self.assertEqual(cut(10, [(2, 5), (4, 6)]), [(0.0, 2), (6, 10)])
        self.assertEqual(cut(10, [(-3, 11)]), [])
        self.assertEqual(cut(10, [(0.3, 9.8)]), [])

    def test_a_wall_on_the_lot_line_takes_the_place_of_the_fence(self):
        [(a, b)] = along(sh.LineString([(0, 0), (10, 0)]), [sh.box(3, 0.2, 6, 4)], 0.35)
        self.assertAlmostEqual(a, 2.7, 1)
        self.assertAlmostEqual(b, 6.3, 1)

    def test_a_fence_ends_where_a_lot_reaches_over_a_street(self):
        lot = sh.box(0, 0, 10, 60)
        ground = [sh.box(-50, 20, 50, 23), sh.box(-50, 23, 50, 37), sh.box(-50, 37, 50, 40)]
        street = pavement(lot, ground, sh.STRtree(ground))
        across = sh.LineString([(4, 0), (4, 60)])
        self.assertEqual([[round(v, 2) for v in run] for run in cut(60, onto(across, street))], [[0, 20], [40, 60]])
        self.assertEqual(cut(10, onto(sh.LineString([(0, 30), (10, 30)]), street)), [])

    def test_the_rim_of_a_lane_that_two_surveys_draw_apart_keeps_its_fence(self):
        lane = [sh.box(-5, 0, 40, 5)]
        street = pavement(sh.box(0, 4.8, 10, 30), lane, sh.STRtree(lane))
        self.assertEqual(onto(sh.LineString([(0, 4.8), (10, 4.8)]), street), [])
        nothing = pavement(sh.box(0, 100, 10, 130), lane, sh.STRtree(lane))
        self.assertEqual(onto(sh.LineString([(0, 100), (10, 100)]), nothing), [])

    def test_a_crack_between_two_roadways_is_no_ground_of_a_lot(self):
        ground = [sh.box(0, 0, 10, 5), sh.box(0, 5.05, 10, 10)]
        street = pavement(sh.box(2, -5, 4, 15), ground, sh.STRtree(ground))
        self.assertEqual(cut(10, onto(sh.LineString([(0, 5.02), (10, 5.02)]), street)), [])

    def test_beyond_a_street_a_lot_line_needs_a_lane_of_its_own(self):
        line, near = sh.LineString([(0, 0), (60, 0)]), sh.box(0, -2, 32, 2)
        self.assertEqual(beside_lane(line, [(20, 40)], near), [(0.0, 20)])
        self.assertEqual(beside_lane(line, [(20, 40)], sh.box(0, -2, 60, 2)), [(0.0, 20), (40, 60)])
        self.assertEqual(beside_lane(line, [], near), [(0.0, 60)])

    def test_every_draw_gives_a_known_kind(self):
        for shares in (SHARES, THINGS):
            self.assertAlmostEqual(sum(shares.values()), 1, 2)
            self.assertEqual({drawn(shares, i / 1000) for i in range(1000)}, set(shares))
        self.assertEqual(set(KINDS), set(SHARES))

    def test_only_open_walls_near_the_lane_are_backs(self):
        houses = [sh.box(0, 4, 8, 14), sh.box(8, 4, 16, 14), sh.box(0, 40, 8, 50)]
        found = backs([{"h": 8}] * 3, houses, sh.STRtree(houses), [sh.box(-20, 0, 40, 3)])
        self.assertTrue(all(max(a[1], b[1]) <= 14 for a, b, _, _ in found))
        self.assertEqual(sum(n[1] < -0.9 for _, _, n, _ in found), 2)
        self.assertFalse(any(a[0] == b[0] == 8 for a, b, _, _ in found))

    def test_a_service_wire_comes_in_from_before_the_wall(self):
        wall = (np.array([0.0, 0.0]), np.array([8.0, 0.0]), np.array([0.0, -1.0]), 8.0)
        [(pole, x, z, high)] = service([[4, 9, 0], [4, -12, 0], [4, -12 - SPAN, 0]], [], [wall])
        self.assertEqual(pole, 1)
        self.assertTrue(0 < x < 8 and abs(z) < 0.1 and 4 < high < 8)
        self.assertEqual(service([[4, -12, 0]], [[0, x, z, high]], [wall]), [])


class SpotsTest(unittest.TestCase):
    def test_finds_whether_anything_stands_nearer_than_a_distance_as_a_look_at_all_does(self):
        luck, near, all_ = np.random.default_rng(5), Spots(4.5), []
        answers = set()
        for p in luck.uniform(-60, 60, (900, 2)):
            slowly = any(np.hypot(*(q - p)) < 4.5 for q in all_)
            self.assertEqual(p in near, slowly)
            answers.add(slowly)
            if not slowly or len(all_) % 7 == 0:
                near.add(p)
                all_.append(p)
        self.assertEqual(answers, {True, False})


if __name__ == "__main__":
    unittest.main()
