import json
import math
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import shapely as sh

from neighbourhood import bixi

# An avenue that runs east along z = 0, with kerbs 5 m to its right (south) and 4 m to its left.
AVENUE = [[[0, 0], [100, 0]], 5, 4, 8, 92, 0, 1]
CROSS = [[[0, -60], [0, 60]], 5, 5, 0, 120, 0, 0]
WALKS = [sh.box(6, 5, 100, 8), sh.box(6, -7, 100, -4)]
PLATES = [[4, 6, 0, 0.0, 1, 1.57]]
NAMES = ["Rue Drolet", "Rue Jarry Est"]


def town(hydrants=()):
    return bixi.Town([AVENUE, CROSS], WALKS, PLATES, NAMES, list(hydrants), road=sh.box(0, -4, 100, 5))


class StationTest(unittest.TestCase):
    def test_the_street_named_first_is_the_one_it_stands_on(self):
        self.assertEqual(bixi.streets_in("Métro Jarry (Lajeunesse / Jarry)"), ["lajeunesse", "jarry"])
        self.assertEqual(bixi.streets_in("de Gaspé / St-Denis"), ["gaspe", "saint denis"])
        self.assertTrue(bixi.same_street("lajeunesse", "Rue Lajeunesse"))
        self.assertTrue(bixi.same_street("saint denis", "Rue Saint-Denis"))
        self.assertFalse(bixi.same_street("jarry", "Rue Jean-Talon Est"))

    def test_the_row_stands_on_the_road_along_the_nearer_kerb(self):
        row = town().place("Drolet / Jarry", [12, 3], 15)
        x, z, heading, _, stands = row
        self.assertEqual(stands, bixi.ROAD)
        self.assertAlmostEqual(z, 5 - bixi.FROM_KERB, places=2)
        # Bicycles back out towards the road, which is north of this kerb.
        self.assertAlmostEqual(-math.sin(heading), -1, places=5)
        self.assertGreater(x - bixi.length(15) / 2, 10)

    def test_the_panel_stands_at_the_corner(self):
        for point in ([12, 3], [88, 3]):
            x, z, heading, panel, _ = town().place("Drolet / Jarry", point, 15)
            end = x + math.sin(heading) * panel * bixi.length(15) / 2
            corner = 0 if point[0] < 50 else 100
            self.assertLess(abs(end - corner), abs(x - corner))

    def test_a_hydrant_moves_the_row_along(self):
        free = town().place("Drolet / Jarry", [12, 3], 15)[0]
        moved = town([[free, 5.6]]).place("Drolet / Jarry", [12, 3], 15)[0]
        self.assertGreater(moved - bixi.length(15) / 2, free + 1.4)

    def test_what_a_photograph_shows_wins(self):
        seen = {"stands": "road", "row": [[60, -4.4], [46, -4.4]]}
        x, z, _, _, _ = town().place("Drolet / Jarry", [12, 3], 15, seen)
        self.assertAlmostEqual(x, 53)
        self.assertAlmostEqual(z, -4 + bixi.FROM_KERB, places=2)

    def test_a_point_far_behind_the_kerb_is_on_a_square(self):
        x, z, _, _, stands = town().place("Drolet / Jarry", [50, 12], 15)
        self.assertEqual(stands, bixi.WALK)
        self.assertAlmostEqual(z, 12)

    def test_bicycles_on_a_square_stay_off_the_road(self):
        x, z, heading, _, stands = town().place("Drolet / Jarry", [50, 7.3], 15)
        ground = bixi.footprint({"x": x, "z": z, "heading": heading, "docks": 15})
        self.assertEqual(stands, bixi.WALK)
        self.assertGreater(ground.bounds[1], 5)

    def test_the_newest_place_of_each_station_counts(self):
        old = {"1": {"name": "a", "capacity": 3}, "2": {"name": "b", "capacity": 5}}
        new = {"2": {"name": "c", "capacity": 7}}
        self.assertEqual({k: v["name"] for k, v in bixi.newest(old, new).items()}, {"1": "a", "2": "c"})


class PublishedTest(unittest.TestCase):
    def setUp(self):
        self.rows = json.loads(bixi.OUT.read_text())

    def test_no_two_stations_of_a_season_share_ground(self):
        for season in ("summer", "winter"):
            prints = [bixi.footprint(r) for r in self.rows if r[season]]
            for i, a in enumerate(prints):
                self.assertFalse(any(a.intersects(b) for b in prints[i + 1 :]))

    def test_none_stands_in_a_house(self):
        town = bixi.published()
        for r in self.rows:
            self.assertFalse(bixi.footprint(r).buffer(-0.2).intersects(town.houses), r["name"])


class ListsTest(unittest.TestCase):
    """Three dated copies of the feed, or what there is of them."""

    def setUp(self):
        self.city = Path(self.enterContext(TemporaryDirectory()))
        self.own = self.city / "own"

    def write(self, name, *stations):
        (self.city / name).write_text(json.dumps({"data": {"stations": [{"short_name": s} for s in stations]}}))

    def refuse(self, _):
        raise ConnectionResetError("reset by peer")

    def test_copies_of_the_city_folder_serve_every_area(self):
        for name in bixi.LISTS:
            self.write(f"bixi-{name}.json", name)
        self.assertEqual([list(s) for s in bixi.lists(self.own, self.city, self.refuse)], [["spring"], ["autumn"], ["winter"]])

    def test_a_copy_that_is_fetched_is_kept_for_the_next_area(self):
        copy = json.dumps({"data": {"stations": [{"short_name": "6003"}]}}).encode()
        bixi.lists(self.own, self.city, lambda taken: copy)
        self.assertEqual(len(bixi.lists(self.own, self.city, self.refuse)[0]), 1)

    def test_where_the_archive_is_out_of_reach_the_feed_of_the_day_stands_in(self):
        self.write("bixi.json", "6003")
        self.assertEqual([list(s) for s in bixi.lists(self.own, self.city, self.refuse)], [["6003"]] * 3)

    def test_without_any_list_the_step_stops(self):
        with self.assertRaisesRegex(SystemExit, "reset by peer"):
            bixi.lists(self.own, self.city, self.refuse)


if __name__ == "__main__":
    unittest.main()
