import math
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import rasterio
import shapely as sh

from neighbourhood.street_life import E, N, Line, Street, along_traffic, asphalt, bearing, islands, one_way_lanes, park, parking, rectangle, right_of


class StreetGeometryTest(unittest.TestCase):
    def test_bearing_turns_the_way_the_drawing_does(self):
        for h in (0.0, 0.7, -2.1):
            forward = np.array([math.cos(h), -math.sin(h)])
            self.assertAlmostEqual(bearing(forward), h)

    def test_the_right_hand_side_heading_east_is_south(self):
        np.testing.assert_allclose(right_of(np.array([1.0, 0.0])), [0, 1])

    def test_a_car_covers_its_own_size_along_its_heading(self):
        box = rectangle(np.array([10.0, 5.0]), math.pi / 2, 4.6, 1.8)
        x0, z0, x1, z1 = box.bounds
        self.assertAlmostEqual(x1 - x0, 1.8, delta=0.35)
        self.assertAlmostEqual(z1 - z0, 4.6, delta=0.35)

    def test_a_way_drawn_against_its_traffic_is_turned_around(self):
        way = dict(id=1, nodes=[7, 8, 9], track=np.array([[0.0, 0.0], [5.0, 0.0], [9.0, 1.0]]), tags={"highway": "residential", "oneway": "-1", "cycleway:left": "track", "sidewalk:both": "yes"})
        turned = along_traffic(way)
        self.assertEqual(turned["nodes"], [9, 8, 7])
        np.testing.assert_array_equal(turned["track"], [[9, 1], [5, 0], [0, 0]])
        self.assertEqual(turned["tags"], {"highway": "residential", "oneway": "yes", "cycleway:right": "track", "sidewalk:both": "yes"})
        straight = way | {"tags": {"highway": "residential", "oneway": "yes"}}
        self.assertIs(along_traffic(straight), straight)

    def test_a_boulevard_ends_at_its_median_and_nobody_parks_there(self):
        # Heading east: sidewalk 5 m to the right (south), asphalt ends 4 m to the left.
        walks = np.array([sh.box(0, 5, 100, 8)])
        street = Street(Line(np.array([[0.0, 0.0], [100.0, 0.0]])), {"highway": "secondary", "oneway": "yes"}, "k")
        street.measure(sh.STRtree(walks), walks, sh.box(0, -4, 100, 5))
        self.assertAlmostEqual(street.usual[1], 5, places=2)
        self.assertAlmostEqual(street.usual[-1], 4, places=2)
        self.assertEqual(street.medians, {-1})
        legal = parking(street, {1: [], -1: []}, {1: None, -1: None})
        self.assertEqual(set(legal), {1})

    def test_nobody_parks_at_the_kerb_of_the_other_carriageway(self):
        # Two carriageways of one street, 5.5 m apart, on one roadway: eastbound south of westbound.
        walks = np.array([sh.box(0, 5, 100, 8), sh.box(0, -13.5, 100, -10.5)])
        tags = {"highway": "secondary", "oneway": "yes", "name": "x"}
        east = Street(Line(np.array([[0.0, 0.0], [100.0, 0.0]])), tags, "e")
        west = Street(Line(np.array([[100.0, -5.5], [0.0, -5.5]])), tags, "w")
        crossing = Street(Line(np.array([[50.0, -40.0], [50.0, 40.0]])), tags, "c")
        onward = Street(Line(np.array([[100.0, 0.0], [200.0, 1.0]])), tags, "o")
        for street in (east, west):
            street.measure(sh.STRtree(walks), walks, sh.box(0, -10.5, 100, 5))
            street.part([east, west, crossing, onward])
        cars = []
        for street in (east, west):
            self.assertEqual((street.shares(1), street.shares(-1)), (False, True))
            self.assertAlmostEqual(asphalt(street, sh.box(0, -10.5, 100, 5))[-1], 2.75)
            legal = parking(street, {1: [], -1: []})
            self.assertTrue(np.isinf(street.apart[1]).all())
            self.assertTrue(legal[1][0])
            self.assertEqual(legal[-1][0], [])
            cars += park(street, legal)
        for x, z, heading, *_ in cars:
            self.assertGreater(math.cos(heading) * (1 if z > -2.75 else -1), 0.9)

    def test_nobody_parks_between_the_arms_of_a_loop(self):
        # One way east, around the end and back west, 6 m apart on one roadway.
        walks = np.array([sh.box(0, 4, 100, 7), sh.box(0, -13, 100, -10)])
        loop = Street(Line(np.array([[0.0, 0.0], [97.0, 0.0], [100.0, -3.0], [97.0, -6.0], [0.0, -6.0]])), {"highway": "residential", "oneway": "yes"}, "l")
        loop.measure(sh.STRtree(walks), walks, sh.box(0, -10, 104, 4))
        loop.part([loop])
        arms = np.abs(loop.d[:, 0]) > 0.99
        self.assertTrue(np.isfinite(loop.apart[-1][arms]).mean() > 0.9)
        self.assertTrue(np.isinf(loop.apart[1]).all())
        cars = park(loop, parking(loop, {1: [], -1: []}))
        self.assertGreater(len(cars), 5)
        for x, z, heading, *_ in cars:
            self.assertGreater(math.cos(heading) * (1 if z > -3 else -1), 0.9)

    def test_moving_cars_stay_clear_of_parked_ones(self):
        for right, left in ((4.6, 4.9), (4, 4), (7, 7), (5, 3.4)):
            for middle in one_way_lanes(right, left, True):
                self.assertLessEqual(middle + 0.95, right - 2.3)


class IslandsTest(unittest.TestCase):
    def found(self, road, walk=()):
        ring = lambda g: [list(map(list, r.coords[:-1])) for r in (g.exterior, *g.interiors)]
        with tempfile.TemporaryDirectory() as folder:
            place = rasterio.transform.from_origin(E - 60, N + 60, 0.4, 0.4)
            with rasterio.open(Path(folder) / "district.tif", "w", driver="GTiff", width=300, height=300, count=3, dtype="uint8", crs="EPSG:2950", transform=place) as out:
                out.write(np.full((3, 300, 300), 90, "uint8"))
                # Bright concrete between 0 and 4 m east, from 10 to 30 m south.
                out.write(np.full((3, 50, 10), 200, "uint8"), window=rasterio.windows.Window(150, 175, 10, 50))
            return islands(SimpleNamespace(map={"road": [ring(g) for g in road], "junction": [], "walk": [ring(g) for g in walk]}, folder=Path(folder)))

    def test_an_island_in_the_roadway_has_a_kerb(self):
        kerbed, bare = self.found([sh.box(-20, 0, 24, 40).difference(sh.box(0, 10, 4, 30))])
        self.assertEqual((len(kerbed), len(bare)), (1, 0))

    def test_a_dead_end_within_a_block_is_a_street_and_no_island(self):
        # The streets around a block, whose sidewalk also runs before the dead end and around it.
        block, end = sh.box(-30, -30, 30, 30), sh.box(-12, -5, 30, 5)
        streets = sh.box(-40, -40, 40, 40).difference(block)
        walk = sh.union_all([block.difference(block.buffer(-3)), end.buffer(2).intersection(block).difference(end)])
        self.assertEqual(self.found([streets, end.difference(walk)], sh.get_parts(walk)), ([], []))


if __name__ == "__main__":
    unittest.main()
