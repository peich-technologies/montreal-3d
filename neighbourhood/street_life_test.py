import math
import unittest

import numpy as np
import shapely as sh

from neighbourhood import clear_ways, cycle_lanes, street_life
from neighbourhood.street_life import Line, Street, along_traffic, asphalt, bearing, one_way_lanes, park, parking, rectangle, right_of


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


class MedianTest(unittest.TestCase):
    def setUp(self):
        self.street = Street(Line([[0, 0], [220, 0]]), {"highway": "secondary"}, "k")
        self.street.usual = {1: 9.2, -1: 8.9}
        self.sides = {side: {"lines": [[4.95, 0.12, "white"]], "parking": 5.1} for side in (1, -1)}
        self.gap = [[[85, -1.6], [115, -1.6], [115, 1.4], [85, 1.4]]]
        self.trees = [[89, 0.5], [95, -0.2], [111, 0.3]]
        self.records = {clear_ways.key(*p): {"Emplacement": "Terre-plein Aménagé"} for p in self.trees}

    def test_two_lanes_leave_the_tree_bed_between_them(self):
        planted = street_life.planted_gaps([self.gap], self.trees, self.records)
        parking, flow = street_life.cycle_traffic(self.street, self.sides, {}, planted)
        self.assertEqual(parking, {})
        left, right = flow["middles"]
        self.assertGreaterEqual(min(left - flow["lo"], flow["hi"] - right), 1.25)
        axis = [self.street.line.points, 9.2, 8.9, 8, 212, 1, 0, flow["middles"]]
        lanes = sh.union_all([clear_ways.lane(axis, v) for v in clear_ways.middles(axis)])
        life = dict(gaps=[self.gap], islands=[], cars=[], paint=[], bollards=[], drains=[], holes=[])
        (bed,) = clear_ways.raise_islands(life, self.trees, self.records, lanes)
        self.assertEqual(bed[1], [0, 1, 2])
        for p in self.trees:
            self.assertTrue(bed[0].buffer(-clear_ways.TRUNK).contains(sh.Point(p)))
            self.assertGreaterEqual(lanes.distance(sh.Point(p)), clear_ways.PASSING)

    def test_a_side_island_or_a_tree_without_a_median_record_keeps_the_parking(self):
        for z, spot in [(5, "Terre-plein Aménagé"), (0, "Trottoir")]:
            gap = [[[x, v + z] for x, v in self.gap[0]]]
            planted = street_life.planted_gaps([gap], [[95, z]], {clear_ways.key(95, z): {"Emplacement": spot}})
            parking, flow = street_life.cycle_traffic(self.street, self.sides, {}, planted)
            self.assertEqual(parking, {1: 5.1})
            self.assertEqual(flow, cycle_lanes.room(self.street, self.sides, {1}))

    def test_a_crossing_island_does_not_part_the_whole_street(self):
        gap = [[[x - 85, y] for x, y in self.gap[0]]]
        planted = street_life.planted_gaps([gap], [[4, 0]], {clear_ways.key(4, 0): {"Emplacement": "Terre-plein"}})
        parked, _ = street_life.cycle_traffic(self.street, self.sides, {}, planted)
        self.assertEqual(parked, {1: 5.1})

    def test_a_kerbed_median_routes_traffic_clear_of_the_boarding_platforms(self):
        planted = street_life.planted_gaps([self.gap + [[[88, -1], [112, -1], [112, 1], [88, 1]]]], self.trees, self.records)
        _, flow = street_life.cycle_traffic(self.street, self.sides, {}, planted)
        for side, middle in zip((-1, 1), flow["middles"]):
            form = self.sides[side] | {"bus": "island", "platform": [3.9, 7.2]}
            fitted = street_life.boarding(self.street, side, form, flow)
            near, far = fitted["platform"]
            self.assertGreater(far - near, 1)
            self.assertGreaterEqual(self.street.usual[side] - far - side * middle, 1.25)
            self.assertEqual(form["platform"], [3.9, 7.2])

    def test_a_bus_platform_stops_before_the_lane_even_without_a_centre_island(self):
        _, flow = street_life.cycle_traffic(self.street, self.sides, {}, sh.STRtree([]))
        form = self.sides[-1] | {"bus": "island", "platform": [3.9, 7.2], "lane": [0.3, 3.5]}
        fitted = street_life.boarding(self.street, -1, form, flow)
        drawn = cycle_lanes.draw(self.street, -1, fitted, 8, 212, buses=[(190, -1)])
        left = sh.LineString([[0, flow["middles"][0]], [220, flow["middles"][0]]])
        self.assertEqual(len(drawn["islands"]), 1)
        self.assertGreater(left.distance(clear_ways.whole(drawn["islands"])), 1.3)

    def test_a_stop_with_no_room_for_a_platform_gets_a_painted_marking(self):
        form = {"bus": "island", "platform": [3.9, 7.2]}
        flow = {"middles": [-3.9, 3.9]}
        self.assertEqual(street_life.boarding(self.street, -1, form, flow)["bus"], "zigzag")

    def test_a_platform_beside_a_one_way_street_uses_its_only_lane(self):
        self.street.oneway = 1
        self.street.usual = {1: 5.8, -1: 3.61}
        form = {"bus": "island", "platform": [3.9, 7.2]}
        fitted = street_life.boarding(self.street, 1, form, {"middles": [-1.28]})
        self.assertAlmostEqual(fitted["platform"][1], 5.73)

    def test_a_street_with_no_room_beside_a_median_keeps_its_traffic_lanes(self):
        self.street.usual = {1: 6.8, -1: 10.6}
        planted = street_life.planted_gaps([self.gap], self.trees, self.records)
        parked, flow = street_life.cycle_traffic(self.street, self.sides, {}, planted)
        self.assertEqual(parked, {})
        self.assertEqual(flow, cycle_lanes.room(self.street, self.sides, set()))


if __name__ == "__main__":
    unittest.main()
