import unittest

import shapely as sh

from neighbourhood import bixi, settled
from neighbourhood.clear_ways_test import at, band, town


class SettledTests(unittest.TestCase):
    def test_two_rows_on_a_square_need_separate_ground_only_in_the_same_season(self):
        first = dict(x=0, z=0, heading=0, panel=1, docks=35, raised=True, seen=False, summer=True, winter=False)
        second = first | dict(z=14, summer=False, winter=True)
        town = bixi.Town([], [], [], [], [])
        self.assertEqual(settled.clear_stations([first, second], town), 0)
        second["summer"] = True
        self.assertEqual(settled.clear_stations([first, second], town), 1)
        self.assertGreater(bixi.footprint(first).distance(bixi.footprint(second)), 0.25)
        self.assertEqual(settled.clear_stations([first, second], town), 0)

    def test_a_bollard_at_the_last_dock_shifts_a_road_station_along_the_kerb(self):
        row = dict(x=0, z=0, heading=0, panel=1, docks=15, raised=False, seen=False, summer=True, winter=False)
        town = bixi.Town([], [], [], [], [], road=sh.box(-0.45, -30, 8, 30), standing=[[0, 6]])
        self.assertEqual(settled.clear_stations([row], town), 1)
        self.assertEqual(row["x"], 0)
        self.assertGreater(bixi.footprint(row).distance(town.standing), 0.25)
        self.assertTrue(town.road.covers(bixi.footprint(row)))

    def test_the_rear_wheels_clear_the_bollards_of_a_parallel_cycle_track(self):
        row = dict(x=0, z=0, heading=0, panel=1, docks=39, raised=False, seen=False, summer=True, winter=False)
        town = bixi.Town([], [], [], [], [], road=sh.box(-0.42, -50, 8, 50), standing=[[1.5, z] for z in range(-50, 51, 10)])
        self.assertEqual(settled.clear_stations([row], town), 1)
        self.assertEqual(row["z"], 0)
        self.assertGreater(bixi.footprint(row).distance(town.standing), 0.06)
        self.assertTrue(town.road.covers(bixi.footprint(row).buffer(-0.1)))

    def test_a_tree_on_the_kerb_of_an_island_goes_to_where_a_pit_has_room(self):
        island = band(-10, 10, -1.5, 1.5)
        moved = settled.trees_on_kerbs([at(0, 1.45), at(3, 0), at(0, 8)], [island])
        self.assertEqual(list(moved), [0])
        self.assertAlmostEqual(moved[0].distance(sh.Polygon(island[0]).exterior), 0.45, 2)

    def test_a_tree_stays_on_an_island_that_is_too_narrow_for_a_pit(self):
        self.assertEqual(settled.trees_on_kerbs([at(0, 0.3)], [band(-10, 10, -0.4, 0.4)]), {})

    def test_a_station_leaves_a_lamp_that_stands_in_it_and_then_stays(self):
        x, z = at(0, 40)
        station = dict(x=x, z=z, heading=0.5, docks=15, panel=1, raised=True, seen=False)
        seen = station | dict(seen=True)
        there = bixi.Town([], [], [], [], [], standing=[[x, z]])
        rows = [station, seen]
        self.assertEqual(settled.clear_stations(rows, there), 1)
        self.assertGreater(bixi.footprint(rows[0]).distance(sh.Point(x, z)), 0.25)
        self.assertLess(sh.Point(rows[0]["x"], rows[0]["z"]).distance(sh.Point(x, z)), 4)
        self.assertEqual((rows[0]["panel"], rows[1]["x"]), (1, x))
        self.assertEqual(settled.clear_stations(rows, there), 0)

    def test_nothing_changes_the_second_time(self):
        island = band(-10, 10, -1.5, 1.5)
        district, life = town(trees=[[*at(0, 5), 8, 0], [*at(2, 1.4), 8, 0], [*at(20, 7.5), 8, 0]], islands=[island])
        forest = dict(records=[[0], [1], [2]])
        self.assertEqual(settled.correct(district, life, forest)["trees moved"], 2)
        trees = [t[:] for t in district["trees"]]
        self.assertEqual(settled.correct(district, life, forest)["trees moved"], 0)
        self.assertEqual(trees, district["trees"])


if __name__ == "__main__":
    unittest.main()
