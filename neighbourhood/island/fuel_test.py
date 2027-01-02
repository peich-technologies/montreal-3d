"""python -m unittest neighbourhood.island.fuel_test"""

import json
import math
import unittest

import numpy as np
import shapely as sh

from neighbourhood.island import fuel
from neighbourhood.island.frame import NEAR
from neighbourhood.island.read_tiles import Tiles

ROOM = 80


def body(shape, tall=5.3, measured=True):
    return {"tall": tall, "measured": measured}, shape


class Canopies(unittest.TestCase):
    lot, road = sh.box(0, 0, 50, 40), sh.box(0, 42, 50, 52)

    def test_the_roof_as_high_as_a_canopy_and_near_the_street_is_the_canopy(self):
        canopy, shop = sh.box(12, 22, 32, 31), sh.box(5, 1, 25, 12)
        found = fuel.surveyed_canopy([body(shop, 4), body(canopy)], self.lot, self.road, [])
        self.assertTrue(found.equals(canopy))

    def test_of_two_roofs_as_good_the_wider_is_the_canopy(self):
        canopy, shop = sh.box(5, 20, 20, 34), sh.box(30, 27, 45, 35)
        found = fuel.surveyed_canopy([body(shop, 5.4), body(canopy, 5.4)], self.lot, self.road, [])
        self.assertTrue(found.equals(canopy))

    def test_one_low_roof_alone_on_its_lot_is_the_shop(self):
        self.assertIsNone(fuel.surveyed_canopy([body(sh.box(5, 1, 25, 12), 3.8)], self.lot, self.road, []))

    def test_a_roof_over_two_mapped_buildings_is_told_apart(self):
        canopy, shop = sh.box(10, 20, 36, 30), sh.box(10, 4, 20, 20)
        mapped = [({"building": "yes"}, canopy), ({"building": "yes"}, shop)]
        found = fuel.surveyed_canopy([body(canopy.union(shop), 5.4)], self.lot, self.road, mapped)
        self.assertGreater(found.intersection(canopy).area, 0.95 * canopy.area)
        self.assertLess(found.intersection(shop).area, 1)

    def test_the_bar_over_the_pumps_is_told_from_a_shop_under_the_same_roof(self):
        bar, stem, shop = sh.box(34, 2, 42, 32), sh.box(16, 13, 34, 21), sh.box(2, 5, 16, 25)
        found = fuel.surveyed_canopy([body(sh.union_all([bar, stem, shop]), 5.1)], self.lot, self.road, [])
        self.assertGreater(found.intersection(bar).area, 0.9 * bar.area)
        self.assertLess(found.intersection(shop).area, 0.1 * shop.area)

    def test_a_usual_canopy_stands_on_free_ground_along_the_street(self):
        shop = sh.box(5, 1, 25, 12)
        street = (sh.LineString([(-50, 47), (100, 47)]), 5, 9)
        found = fuel.usual_canopy(sh.Point(25, 25), self.lot, self.road, sh.Polygon(), [body(shop, 4)], [street])
        self.assertTrue(self.lot.contains(found))
        self.assertGreater(found.distance(shop), 3)
        self.assertGreater(found.distance(self.road), 3)
        x0, z0, x1, z1 = found.bounds
        self.assertGreater(x1 - x0, z1 - z0)


class Places(unittest.TestCase):
    def test_a_station_that_strayed_goes_to_the_free_record_of_its_brand(self):
        records = [({"brand": "Shell"}, sh.Point(80, 0)), ({"brand": "Esso"}, sh.Point(100, 0)), ({"brand": "Esso"}, sh.Point(180, 0))]
        s = {"x": 0, "z": 0, "brand": "Esso"}
        self.assertEqual(fuel.found_at(s, records, [], [])[0].x, 100)
        self.assertEqual(fuel.found_at(s, records, [], [sh.Point(101, 0)])[0].x, 180)

    def test_one_on_a_fuel_lot_stays(self):
        s = {"x": 3, "z": 0, "brand": "Esso"}
        self.assertEqual(fuel.found_at(s, [({"brand": "Esso"}, sh.Point(100, 0))], [("5533", sh.box(0, 0, 9, 9))], []), (sh.Point(3, 0), False))


class Lots(unittest.TestCase):
    def test_a_lot_reaches_over_the_public_strip_to_its_sidewalk_and_not_into_its_neighbour(self):
        lot, walk, neighbour = sh.box(0, 0, 30, 30), sh.box(-20, 33, 60, 35), sh.box(30, 0, 60, 30)
        found = fuel.to_the_street(lot, walk, neighbour)
        self.assertGreater(found.intersection(sh.box(0, 30, 30, 33)).area, 80)
        self.assertLess(found.intersection(neighbour).area, 0.5)
        self.assertLess(found.intersection(walk).area, 0.5)
        self.assertLess(found.intersection(sh.box(-9, -9, 30, 0)).area, 0.5)


class Published(unittest.TestCase):
    """The files that the page reads, against the tiles that it draws."""

    @classmethod
    def setUpClass(cls):
        cls.tiles = Tiles()
        cls.rows = json.loads(fuel.REGISTER.read_text())["stations"]
        cls.plots = {p.stem: json.loads(p.read_text()) for p in fuel.OUT.glob("*.json")}
        cls.stations = [s for p in cls.plots.values() for s in p["stations"]]

    def test_every_open_station_is_on_the_map_or_has_a_reason(self):
        drawn = {(s["address"], s["brand"]) for s in self.stations}
        missing = [n for n in self.rows if "missing" in n]
        for n in self.rows:
            self.assertNotEqual("missing" in n, (n["address"], n["brand"]) in drawn, n["address"])
        self.assertTrue(all(n["missing"] for n in missing))
        self.assertLess(len(missing), 5)
        self.assertEqual(len(self.rows) - len(missing), len(self.stations))

    def test_each_stands_near_its_place_in_the_register(self):
        for n in self.rows:
            if "at" in n:
                self.assertLess(math.dist(n["at"], (n["x"], n["z"])), fuel.STRAY + 60 if "moved" in n["how"] else 75, n["address"])

    def test_none_stands_on_a_road_or_in_water(self):
        for s in self.stations:
            self.assertIsNone(fuel.clashes(s, self.tiles, [], False), s["address"])

    def test_none_stands_in_another(self):
        shapes = [sh.union_all(fuel.own_parts(s)) for s in self.stations]
        pairs = sh.STRtree(shapes).query(shapes, predicate="intersects")
        self.assertEqual([(self.stations[a]["address"], self.stations[b]["address"]) for a, b in pairs.T if a < b], [])

    def test_no_building_of_the_plain_city_is_left_in_one(self):
        for s in self.stations:
            whole = sh.union_all(fuel.own_parts(s)[:1])
            for tile in self.tiles.around(whole.buffer(ROOM)):
                plot = self.plots.get(f"{tile.i}_{tile.j}", {"gone": [], "rest": []})
                gone = {tuple(c) for c in plot["gone"]}
                for b, g in zip(tile.bodies, tile.shapes):
                    first = tuple(round(v * 10) for v in np.array(b["rings"][0][0]) - tile.corner)
                    if first not in gone and g.intersects(whole):
                        self.assertLess(g.intersection(whole).area, max(3, 0.1 * g.area), s["address"])
                for part in (p for parts in plot["rest"] for p in parts):
                    ring = sh.Polygon([(x / 10 + tile.corner[0], z / 10 + tile.corner[1]) for x, z in part["ring"]]).buffer(0)
                    self.assertLess(ring.intersection(whole).area, 2, s["address"])

    def test_what_goes_is_known_by_one_corner(self):
        for name, plot in self.plots.items():
            tile = self.tiles.at(*map(int, name.split("_")))
            firsts = [tuple(round(v * 10) for v in np.array(b["rings"][0][0]) - tile.corner) for b in tile.bodies]
            gone = {tuple(c) for c in plot["gone"]}
            self.assertEqual(len(plot["gone"]), sum(f in gone for f in firsts), name)

    def test_a_tile_knows_every_station_that_reaches_it(self):
        listed = set(json.loads(fuel.LISTED.read_text()))
        self.assertEqual(listed, set(self.plots))
        for s in self.stations:
            x0, z0, x1, z1 = (int(v // NEAR) for v in sh.Polygon(s["ground"]).bounds)
            for i in range(x0, x1 + 1):
                for j in range(z0, z1 + 1):
                    if self.tiles.at(i, j):
                        known = self.plots[f"{i}_{j}"]
                        self.assertIn((s["x"], s["z"]), [(o["x"], o["z"]) for o in known["stations"] + known["guests"]])


if __name__ == "__main__":
    unittest.main()
