import unittest

import numpy as np
import shapely as sh

from neighbourhood.island import land


class Land(unittest.TestCase):
    def test_width_is_measured_across_the_street_and_not_along_the_next_one(self):
        lines = np.array([sh.LineString([(0, 0), (100, 0)]), sh.LineString([(0, 60), (100, 60)])])
        roads = np.array([sh.box(0, -5, 100, 4), sh.box(0, 15, 100, 20)])
        np.testing.assert_allclose(land.width_of(lines, roads), [9, 0], atol=1e-6)

    def test_a_viaduct_of_two_pieces_stays_up_at_the_joint(self):
        flat = lambda p: np.zeros(len(p))
        lines = [np.array([[0.0, 0], [300, 0]]), np.array([[300.0, 0], [600, 0]])]
        a, b = land.deck_heights(lines, [1, 1], flat)
        self.assertEqual(a[0, 2], 0)
        self.assertAlmostEqual(a[-1, 2], 5.6)
        self.assertAlmostEqual(b[0, 2], a[-1, 2])
        self.assertEqual(b[-1, 2], 0)

    def test_a_bridge_over_a_valley_is_straight(self):
        valley = lambda p: -8 * np.sin(np.pi * p[:, 0] / 60)
        (p,) = land.deck_heights([np.array([[0.0, 0], [60, 0]])], [1], valley)
        np.testing.assert_allclose(p[:, 2], 0, atol=1e-6)
        self.assertAlmostEqual(p[:, 3].max(), 8, delta=0.4)

    def test_a_bridge_over_a_street_starts_on_its_bank_and_not_at_the_foot_of_the_wall(self):
        bank, street = (lambda p: np.full(len(p), 5.0)), (lambda p: np.zeros(len(p)))
        (p,) = land.deck_heights([np.array([[0.0, 0], [30, 0]])], [1], street, bank)
        np.testing.assert_allclose(p[:, 2], 5)
        np.testing.assert_allclose(p[:, 3], 5)

    def test_a_spike_goes_and_a_cliff_stays(self):
        level = np.zeros((40, 40), "f")
        level[:, 20:] = 30
        level[10, 10] = -40
        found = land.without_spikes(level)
        self.assertEqual(found[10, 10], 0)
        self.assertTrue((found[:, 20:] == 30).all())

    def test_a_long_bridge_comes_in_stretches_that_meet(self):
        line = np.c_[np.arange(0, 1001, 10.0), np.zeros((101, 3))]
        parts = land.lengths(line, 400)
        self.assertEqual([len(p) for p in parts], [41, 41, 21])
        for a, b in zip(parts, parts[1:]):
            np.testing.assert_array_equal(a[-1], b[0])
        self.assertEqual(len(land.lengths(line[:2])), 1)

    def test_a_street_in_a_cutting_is_flat_from_side_to_side_and_goes_on_below_the_railway(self):
        # Nodes every 8 m. A street goes south at x = 80 in a cutting 5 m deep, and a railway crosses it on a bank at y = -160.
        level = np.full((41, 21), 20, "f")
        level[:, 9:12] = 15
        level[19:22] = 20
        line = sh.LineString([(80, 0), (80, -320)])
        roads = np.zeros(level.shape, bool)
        roads[:, 9:12] = True
        roads[19:22] = False
        found = land.beside_streets(level, roads, np.array([line]), np.array([16.0]), np.array([False]), (0, 0))
        # The roadway and 8 m beside it lie level, also below the tracks. What is farther stays.
        self.assertTrue((np.abs(found[:, 9:12] - 15) < 0.01).all())
        self.assertLess(np.abs(found - 15)[:, 8:13].max(), 0.51)
        np.testing.assert_array_equal(found[:, :8], level[:, :8])
        np.testing.assert_array_equal(found[:, 13:], level[:, 13:])

    def test_below_a_bridge_the_roadway_goes_on_and_on_a_bridge_it_does_not(self):
        lines, widths, deep = np.array([sh.LineString([(80, 0), (80, -320)])]), np.array([12.0]), np.array([False])
        roads = np.array([sh.box(74, -140, 86, 0), sh.box(74, -320, 86, -180)])
        level = np.full((41, 21), 15, "f")
        (piece,) = land.below_bridges(level, lines, widths, deep, roads, (0, 0))
        self.assertEqual(piece.bounds, (74, -181, 86, -139))
        level[19:22] = 9
        self.assertEqual(len(land.below_bridges(level, lines, widths, deep, roads, (0, 0))), 0)

    def test_a_hill_keeps_its_top_and_a_motorway_its_trench(self):
        x = np.arange(81) * 8.0
        level = np.repeat((20 - np.abs(x - 320) * 0.08)[None], 21, 0).astype("f")
        street = sh.LineString([(0, -80), (640, -80)])
        none = np.zeros(level.shape, bool)
        np.testing.assert_allclose(land.beside_streets(level, none, np.array([street]), np.array([10.0]), np.array([False]), (0, 0)), level, atol=0.4)
        # A street runs 14 m beside the middle of a motorway that lies 6 m deeper.
        level = np.full((21, 81), 20, "f")
        level[12:15] = 14
        lines = np.array([street, sh.LineString([(0, -104), (640, -104)])])
        found = land.beside_streets(level, none, lines, np.array([10.0, 22.0]), np.array([False, True]), (0, 0))
        np.testing.assert_array_equal(found, level)

    def test_along_a_listed_quarter_the_ground_is_its_own(self):
        level = np.zeros((40, 40), "f")
        own = np.full((21, 21), 5, "f")
        found = land.agreed(level, [(sh.box(1080, 840, 1120, 880), (1000, 960), own)], (960, 1000))
        self.assertEqual(found[16, 16], 5)  # east 1088, north 872: within
        self.assertEqual(found[16, 14], 5)  # 8 m outside
        self.assertEqual(found[16, 13], 0)  # 16 m outside
        self.assertEqual((found > 0).sum(), 8 * 8)


if __name__ == "__main__":
    unittest.main()
