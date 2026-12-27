import math
import unittest

import numpy as np

from neighbourhood import cycle_lanes as cl


class Block:
    """A straight block that runs east, with its right kerb to the south."""

    def __init__(self, right=8.0, left=6.0, oneway=1, long=100.0, main=False):
        self.oneway, self.main, self.key = oneway, main, "k"
        self.usual = {1: right, -1: left}
        self.length = long

    def place(self, s):
        return np.array([float(s), 0.0])

    def heading(self, s):
        return np.array([1.0, 0.0])

    line = property(lambda self: self)


LANE = {"lines": [[2.0, 0.12, "white"]], "lane": [0, 2.0], "marks": ["diamond", "bicycle"]}
TWO = {"lines": [[3.4, 0.12, "white"]], "lane": [0, 3.4], "both": True, "marks": ["arrow"]}


def strokes(drawn, kind):
    return [p for p in drawn["paint"] if p[5] == cl.KINDS[kind]]


class SideTest(unittest.TestCase):
    def test_right_is_the_right_of_the_traffic(self):
        self.assertEqual(cl.side_of(Block(oneway=1), "right"), 1)
        self.assertEqual(cl.side_of(Block(oneway=-1), "right"), -1)

    def test_a_compass_side_does_not_depend_on_how_the_axis_was_drawn(self):
        # The right of a street that runs east lies south, where z grows.
        self.assertEqual(cl.side_of(Block(), "south"), 1)
        self.assertEqual(cl.side_of(Block(), "north"), -1)


def route(kind, name="Rue Neuve", subtype="Par défaut", direction="forward", points=((0, 0), (50, 0)), side="unknown"):
    return dict(id=1, kind=kind, name=name, subtype=subtype, direction=direction, points=points, side=side)


class SupposedTest(unittest.TestCase):
    forms = {"posts": {"posts": [2.3, "green", 11]}, "two-way": {**TWO, "posts": [4, "green", 9]}, "beside-parking": LANE}

    def test_a_street_keeps_its_layout_beyond_the_last_photograph(self):
        seen = [{"name": "Rue Boyer", "ids": [5, 6], "seen": "2024", "photo": "9", "left": "two-way"}]
        entry = cl.supposed(route("protected", "Rue Boyer", "Piste bidirectionnelle", "both"), seen, self.forms)
        self.assertEqual((entry["left"], entry["ids"], entry["seen"]), ("two-way", [1], "none"))
        painted = cl.supposed(route("painted", "Rue Boyer"), seen, self.forms)
        self.assertNotIn("left", painted)

    def test_a_lane_lies_on_the_right_of_its_riders(self):
        self.assertEqual(cl.supposed(route("painted"), [], self.forms)["south"], "beside-parking")
        self.assertEqual(cl.supposed(route("protected", direction="reverse"), [], self.forms)["north"], "posts")

    def test_a_lane_seen_on_one_carriageway_lends_its_form_and_not_its_side(self):
        seen = [{"name": "Rue Longue", "ids": [5], "seen": "2024", "photo": "9", "south": "posts"}]
        ways = lambda **more: {w: cl.supposed(route("protected", "Rue Longue", "Piste unidirectionnelle", **more), seen, self.forms).get(w) for w in ("both", "south", "north")}
        self.assertEqual(ways(direction="both"), {"both": "posts", "south": None, "north": None})
        self.assertEqual(ways(direction="forward"), {"both": None, "south": "posts", "north": None})
        self.assertEqual(ways(direction="reverse"), {"both": None, "south": None, "north": "posts"})

    def test_a_way_off_the_road_is_a_path(self):
        self.assertTrue(cl.supposed(route("offroad"), [], self.forms)["path"])


class DrawTest(unittest.TestCase):
    def test_lines_stand_at_their_distance_from_the_kerb(self):
        drawn = cl.draw(Block(), 1, LANE, 10, 90)
        z = {round(p[1], 2) for p in strokes(drawn, "white")}
        self.assertEqual(z, {6.0})
        self.assertAlmostEqual(min(p[0] for p in strokes(drawn, "white")), 10)
        self.assertAlmostEqual(max(p[2] for p in strokes(drawn, "white")), 90)

    def test_a_line_is_dashed_across_an_opening_and_posts_leave_it_free(self):
        form = {**LANE, "posts": [2.3, "green", 5]}
        drawn = cl.draw(Block(), 1, form, 10, 90, openings=[(40, 46)])
        inside = sum(max(0, min(p[2], 46) - max(p[0], 40)) for p in strokes(drawn, "white"))
        self.assertLess(inside, 4)
        self.assertGreater(inside, 1)
        self.assertTrue(drawn["posts"])
        self.assertFalse([p for p in drawn["posts"] if 39 < p[0] < 47])

    def test_a_lone_lane_follows_the_side_it_is_on(self):
        for side, way in ((1, 0), (-1, math.pi)):
            for p in strokes(cl.draw(Block(), side, LANE, 10, 90), "bicycle"):
                self.assertAlmostEqual(abs(math.remainder(p[2] - way, math.tau)), 0, places=2)

    def test_the_two_halves_of_a_path_run_against_each_other_and_keep_right(self):
        drawn = cl.draw(Block(), 1, TWO, 10, 90)
        east = [p for p in strokes(drawn, "arrow") if abs(p[2]) < 0.1]
        west = [p for p in strokes(drawn, "arrow") if abs(p[2]) > 3]
        self.assertTrue(east and west)
        self.assertTrue(all(e[1] > w[1] for e in east for w in west))
        self.assertTrue(strokes(drawn, "yellow"))

    def test_a_median_is_a_ring_broken_at_openings(self):
        form = {**LANE, "kerb": [2.4, 3.6]}
        drawn = cl.draw(Block(), 1, form, 10, 90, openings=[(40, 46)])
        self.assertEqual(len(drawn["islands"]), 2)
        for (ring,) in drawn["islands"]:
            for x, z in ring:
                self.assertFalse(40 < x < 46)
                self.assertTrue(8 - 3.61 <= z <= 8 - 2.39)

    def test_a_planted_median_keeps_a_kerb_around_its_ground(self):
        form = {**LANE, "kerb": [2.7, 5.0], "planted": True}
        ((outer, inner),) = cl.draw(Block(), 1, form, 10, 90)["islands"]
        self.assertTrue(strokes(cl.draw(Block(), 1, form, 10, 90), "ground"))
        self.assertTrue(cl.sh.Polygon(outer).buffer(-0.2).contains(cl.sh.Polygon(inner)))

    def test_a_bus_stop_replaces_the_separator(self):
        form = {**LANE, "bus": "island", "platform": [2.4, 4.4]}
        drawn = cl.draw(Block(), 1, form, 10, 90, buses=[(50, 1)])
        self.assertEqual(len(drawn["islands"]), 1)
        zig = cl.draw(Block(), 1, {**LANE, "bus": "zigzag"}, 10, 90, buses=[(50, 1)])
        self.assertGreater(len(strokes(zig, "yellow")), 4)


class StripTest(unittest.TestCase):
    def test_the_ground_of_a_lane_reaches_from_its_edge_to_its_edge(self):
        (strip,) = cl.strips(Block(), 1, {**LANE, "lane": [2.2, 3.9]}, 10, 90)
        self.assertAlmostEqual(strip.bounds[1], 8 - 3.9)
        self.assertAlmostEqual(strip.bounds[3], 8 - 2.2)
        self.assertAlmostEqual(strip.area, 80 * 1.7)


class RoomTest(unittest.TestCase):
    def test_traffic_keeps_clear_of_lanes_and_parked_cars(self):
        room = cl.room(Block(8, 6), {1: {**LANE, "parking": 2.7}}, {1, -1})
        self.assertAlmostEqual(room["hi"], 8 - 2.7 - cl.BAY)
        self.assertAlmostEqual(room["lo"], -6 + cl.BAY)
        (middle,) = room["middles"]
        self.assertAlmostEqual(middle, (room["hi"] + room["lo"]) / 2)

    def test_two_way_traffic_is_split_where_the_room_is(self):
        room = cl.room(Block(8, 10, oneway=0), {-1: {**LANE, "lane": [0, 5], "lines": [[5, 0.1, "white"]]}}, set())
        self.assertAlmostEqual(room["centre"], (8 - cl.EDGE - 10 + 5.1) / 2)
        self.assertEqual(len(room["middles"]), 2)

    def test_parking_goes_where_two_lanes_would_not_fit(self):
        narrow = Block(6, 6, oneway=0)
        self.assertEqual(cl.standing(narrow, {1: {**LANE, "parking": 2.2}}), {-1: 0.0})
        self.assertEqual(cl.standing(Block(9, 9, oneway=0), {1: {**LANE, "parking": 2.2}}), {1: 2.2, -1: 0.0})

    def test_no_car_stands_across_the_middle_of_a_boulevard(self):
        self.assertEqual(cl.standing(Block(6, 15), {}, {-1: 6.3}), {1: 0.0})

    def test_cars_that_shelter_behind_a_lane_stay_when_the_road_is_narrow(self):
        beside = {"lines": [[2.2, 0.1, "white"], [5.2, 0.1, "white"]], "lane": [2.8, 4.7], "parking": 0}
        self.assertEqual(cl.standing(Block(3.3, 7.6, oneway=0), {-1: beside}), {-1: 0.0})

    def test_no_car_stands_where_the_lane_has_no_bay(self):
        self.assertNotIn(1, cl.standing(Block(), {1: {**LANE, "parking": None}}))


class CrossingTest(unittest.TestCase):
    def test_marks_lead_from_one_block_to_the_next(self):
        ends = [
            dict(node=1, name="A", out=False, p=(0, 0), d=(1, 0)),
            dict(node=1, name="A", out=True, p=(18, 1), d=(1, 0)),
            dict(node=1, name="B", out=True, p=(9, 9), d=(0, 1)),
        ]
        marks = cl.crossings(ends)
        self.assertEqual([p[5] for p in marks], [cl.KINDS["sharrow"]] * 2)
        self.assertTrue(all(0 < p[0] < 18 for p in marks))


class EvidenceTest(unittest.TestCase):
    def test_every_route_of_the_map_has_a_known_form_and_a_dated_look(self):
        forms, seen = cl.evidence()
        known = {i for g in seen for i in g["ids"]}
        for g in seen:
            for key in ("right", "left", "north", "south", "both", "centre_of"):
                if key in g:
                    self.assertIn(g[key], forms)
            self.assertRegex(g["seen"], r"^20\d\d-\d\d-\d\d$|^none$")
        missing = [r["id"] for r in cl.routes() if r["id"] not in known]
        self.assertEqual(missing, [])


if __name__ == "__main__":
    unittest.main()
