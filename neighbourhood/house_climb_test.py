import math
import unittest

import shapely as sh

from neighbourhood import house_climb

DECK = [200, 600, 500, 1.2, "access"]
FREE = [-math.inf, math.inf]


class Ruler:
    """A frame whose pixels are metres."""

    start, stretch = 0.0, 1.0

    def x(self, v):
        return v

    def y(self, v):
        return v


def stair(**change):
    return dict(side="right", course="curve", foot_seen=True, sure=True, foot_x=0, foot_y=0) | change


def seen(x, z, eye):
    """Where a foot at `x`, `z` metres before the wall shows on the plane of the wall."""
    t = eye["z"] / (eye["z"] - z)
    return dict(foot_x=eye["x_left"] + (x - eye["x_left"]) * t, foot_y=eye["h"] * (1 - t))


class ClimbTest(unittest.TestCase):
    eye = {"x_left": -3.0, "z": 10.0, "h": 2.4}
    wall = ["w", 0.0, 7.0, 0.0]

    def climb(self, x, z, ends=FREE, **change):
        s = stair(**seen(x, z, self.eye), **change)
        return house_climb.climb(DECK, 400, s, *house_climb.footing(s, Ruler(), self.eye, self.wall), 480, ends)

    def test_foot_height_in_the_photo_gives_the_distance_from_the_wall(self):
        at, z = house_climb.footing(stair(**seen(6.0, 2.0, self.eye)), Ruler(), self.eye, self.wall)
        self.assertAlmostEqual(z, 200 + house_climb.BIAS)
        self.assertAlmostEqual(at(200), 800)

    def test_stair_along_the_wall_stays_beside_it(self):
        made = self.climb(7.5, 0.9, course="along")
        count, _, route = made["flight"]
        self.assertEqual(made["access"], "right")
        self.assertGreater(route[-1][0], 880)
        self.assertLess(route[-1][2], 150)

    def test_bending_stair_ends_where_the_foot_was_seen(self):
        x, y, z = self.climb(6.0, 2.4)["flight"][2][-1]
        self.assertEqual(y, 860)
        self.assertLess(abs(x - 800), 60)
        self.assertLess(abs(z - 240), 60)

    def test_bend_seen_in_the_photo_stays_when_the_foot_measures_near_the_wall(self):
        route = self.climb(7.0, 1.0, sure=True)["flight"][2]
        self.assertGreaterEqual(route[-1][2] - route[0][2], 90)
        self.assertEqual(len(route), 7)

    def test_stair_from_the_middle_of_the_railing_runs_before_the_balcony(self):
        made = self.climb(6.0, 3.2, leaves="front")
        self.assertEqual(made["access"], [355, 445])
        route = made["flight"][2]
        self.assertAlmostEqual(route[0][0], 355)
        self.assertGreaterEqual(min(z for *_, z in route), 120 + house_climb.SPAN / 2)
        self.assertGreater(route[-1][0], 500)

    def test_stair_from_one_end_of_the_railing_can_run_back_before_the_balcony(self):
        s = stair(**seen(4.0, 3.2, self.eye), leaves="front")
        made = house_climb.climb(DECK, 245, s, *house_climb.footing(s, Ruler(), self.eye, self.wall), 480, FREE)
        self.assertEqual(made["access"], [200, 290])
        self.assertLess(made["flight"][2][-1][0], 600)

    def test_stair_along_the_wall_that_heads_for_the_far_end_runs_before_the_balcony(self):
        # Found on 6212-6214 Casgrain: it left the left end and headed right, and was drawn past the right end.
        for leaves, side, start, x in (("left_end", "right", 290, 5.0), ("right_end", "left", 510, 1.5)):
            s = stair(**seen(x, 1.8, self.eye), course="along", side=side, leaves=leaves, sure=False)
            made = house_climb.climb(DECK, start, s, *house_climb.footing(s, Ruler(), self.eye, self.wall), 480, FREE)
            self.assertEqual(made["access"], [start - 45, start + 45])
            route = made["flight"][2]
            self.assertGreaterEqual(min(z for *_, z in route), 120 + house_climb.SPAN / 2)
            self.assertGreater((route[-1][0] - route[0][0]) * (1 if side == "right" else -1), 0)

    def test_stair_from_a_long_gallery_leaves_where_it_was_seen(self):
        # Found on 6500-6520 Christophe-Colomb: four metres are less than a quarter of its gallery.
        gallery = [200, 2500, 500, 1.2, "access"]
        s = stair(**seen(21.0, 3.2, self.eye), leaves="front")
        made = house_climb.climb(gallery, 2100, s, *house_climb.footing(s, Ruler(), self.eye, self.wall), 480, FREE)
        self.assertEqual(made["access"], [2055, 2145])

    def test_one_stair_read_by_two_homes_belongs_to_the_one_whose_balcony_it_reaches(self):
        def spot(key, name, head, reach, **more):
            return dict(key=key, name=name, index=0, head=head, level=3.2, street=(0.0, 1.0), side="left", reach=reach) | more

        p, q = spot("p", "1 a", (10.0, 2.0), 0.4), spot("q", "3 a", (10.1, 2.1), 0.0, side="right")
        self.assertEqual(house_climb.twice([p, q]), {"p": {0: ("3 a", "left")}})
        self.assertEqual(house_climb.twice([p, spot("q", "3 a", (10.8, 2.0), 0.0)]), {})
        self.assertEqual(house_climb.twice([p, spot("q", "3 a", (10.0, 2.0), 0.0, level=6.0)]), {})
        self.assertEqual(house_climb.twice([p, spot("q", "3 a", (10.0, 2.0), 0.0, street=(0.0, -1.0))]), {})
        # A home read twice is no neighbour of itself.
        self.assertEqual(house_climb.twice([p, spot("q", "1 a", (10.0, 2.0), 0.0)]), {})

    def test_stair_keeps_to_the_end_where_the_yard_is_too_short_to_run_before_the_balcony(self):
        s = stair(**seen(7.5, 0.9, self.eye), course="along", leaves="front")
        made = house_climb.climb(DECK, 400, s, *house_climb.footing(s, Ruler(), self.eye, self.wall), 170, FREE)
        self.assertEqual(made["access"], "right")

    def test_stair_stays_on_its_own_side_of_a_line_it_shares_with_the_next(self):
        for course, z in (("curve", 2.4), ("corner", 2.9), ("out", 2.6), ("curve", 3.4)):
            for leaves in ("right_end", "front"):
                s = stair(**seen(8.0, z, self.eye), course=course, leaves=leaves)
                foot = house_climb.footing(s, Ruler(), self.eye, self.wall)
                made = house_climb.climb(DECK, 400, s, *foot, 480, FREE, lots=[-math.inf, 750])
                route = (made.get("flight") or made["landingFlight"])[2]
                self.assertLessEqual(max(x for x, *_ in route), 750 - house_climb.SPAN / 2, (course, leaves))

    def test_two_homes_with_a_stair_share_the_line_between_them(self):
        self.assertEqual(house_climb.shared([("p", [6, 0], [0, 0]), ("q", [12, 0], [6.1, 0]), ("r", [30, 0], [22, 0])]), {"p": {"right"}, "q": {"left"}})
        self.assertEqual(house_climb.lines({"width": 7.0, "shared": {"right"}}, self.wall), [-math.inf, 900])

    def test_stair_with_a_corner_turns_on_a_landing(self):
        head, turn, foot = self.climb(5.6, 2.9, course="corner")["landingFlight"][2]
        self.assertEqual((head[0], head[2]), (600, turn[2]))
        self.assertEqual((turn[0], turn[1]), (foot[0], 500))

    def test_stair_turns_before_a_part_of_the_house_that_stands_forward(self):
        walls = [self.wall, ["bay", 7.0, 9.0, 2.0]]
        ends = house_climb.free(walls, self.wall)
        self.assertEqual(ends, [-math.inf, 900])
        made = self.climb(8.5, 2.6, ends, course="corner")
        self.assertLessEqual(made["landingFlight"][2][1][0] + house_climb.SPAN / 2, 900)

    def test_stair_seen_too_short_to_climb_reaches_further_along_the_wall(self):
        s = stair(**seen(4.1, 1.0, self.eye))
        x, _, z = house_climb.climb(DECK, 400, s, lambda z: 610, 100, 200, FREE)["flight"][2][-1]
        self.assertGreater(x, 750)
        self.assertLessEqual(z, 170)

    def test_stair_blocked_at_the_side_leaves_from_the_front(self):
        made = house_climb.climb(DECK, 400, stair(), lambda z: 610, 300, 480, [-math.inf, 650])
        self.assertEqual(made["access"], [355, 445])

    def test_stair_without_room_is_refused(self):
        self.assertIsNone(house_climb.climb(DECK, 400, stair(), lambda z: 610, 100, 200, [-math.inf, 650]))


    def wind(self, x, z, level=120, yard=480, lots=FREE, **change):
        s = stair(**seen(x, z, self.eye), **change)
        deck = [200, 600, level, 1.2, "access"]
        return house_climb.climb(deck, 400, s, *house_climb.footing(s, Ruler(), self.eye, self.wall), yard, FREE, lots=lots)

    def turned(self, route):
        """How often a stair turns round, from the headings of its route."""
        ways = [math.atan2(r[2] - q[2], r[0] - q[0]) for q, r in zip(route, route[1:])]
        return abs(sum(math.remainder(q - p, 2 * math.pi) for p, q in zip(ways, ways[1:]))) / (2 * math.pi)

    def test_high_stair_with_its_foot_below_its_head_winds_round_a_pole(self):
        made = self.wind(2.1, 1.9, leaves="front")
        count, _, route = made["flight"]
        self.assertEqual(made["access"], [355, 445])
        self.assertEqual(count, 37)
        self.assertGreater(self.turned(route), 2.5)
        self.assertEqual((route[0][1], route[-1][1]), (120, 860))
        self.assertGreaterEqual(min(z for *_, z in route[2:]) - house_climb.SPAN / 2, 120)

    def test_winding_stair_at_the_end_of_the_balcony_stands_beside_it(self):
        made = self.wind(4.4, 1.0, leaves="right_end")
        route = made["flight"][2]
        self.assertEqual(made["access"], "right")
        self.assertGreater(self.turned(route), 2.5)
        self.assertGreaterEqual(min(x for x, *_ in route[2:]) - house_climb.SPAN / 2, 600)
        self.assertGreaterEqual(min(z for *_, z in route) - house_climb.SPAN / 2, 0)

    def test_stair_winds_only_from_high_up_and_with_its_foot_near(self):
        for made in (self.wind(4.4, 1.0, level=440, leaves="right_end"), self.wind(7.5, 1.0, leaves="right_end")):
            self.assertLess(self.turned(made["flight"][2]), 1)

    def test_winding_stair_without_room_beside_the_balcony_stands_before_its_end(self):
        s = stair(**seen(4.4, 1.0, self.eye), leaves="right_end")
        deck = [200, 600, 120, 1.2, "access"]
        made = house_climb.climb(deck, 555, s, *house_climb.footing(s, Ruler(), self.eye, self.wall), 480, FREE, lots=(-math.inf, 640))
        route = made["flight"][2]
        self.assertEqual(made["access"], [510, 600])
        self.assertGreater(self.turned(route), 2.5)
        self.assertLessEqual(max(x for x, *_ in route) + house_climb.SPAN / 2, 640)

    def test_winding_stair_keeps_to_its_own_yard(self):
        made = self.wind(4.4, 1.0, leaves="right_end", yard=200)
        self.assertFalse(made and self.turned(made["flight"][2]) > 1)

    def test_stair_that_turns_back_leaves_the_end_the_photo_shows(self):
        for leaves, x, way in (("left_end", 5.0, -1), ("right_end", 3.0, 1)):
            made = self.climb(x, 2.6, leaves=leaves, side="right" if way < 0 else "left")
            route = made["flight"][2]
            self.assertEqual(made["access"], leaves.partition("_")[0])
            edge = 200 if way < 0 else 600
            self.assertGreater(max((p[0] - edge) * way for p in route), 30)
            self.assertLess((route[-1][0] - edge) * way, 0)

    def test_stair_turns_back_only_where_there_is_room_beside_the_balcony(self):
        s = stair(**seen(5.0, 2.6, self.eye), leaves="left_end")
        made = house_climb.climb(DECK, 400, s, *house_climb.footing(s, Ruler(), self.eye, self.wall), 480, FREE, lots=[150, math.inf])
        self.assertEqual(made["access"], "right")

    def test_neighbour_standing_before_the_front_closes_that_side(self):
        # The street lies towards positive z, and `b` is the left end of a front.
        front = [("k", [0.0, 0.0], [-8.0, 0.0])]
        a, b = front[0][1:]
        self.assertEqual(house_climb.walled(front, [sh.box(-15, -9, -8, 3)]), {"k": {"left"}})
        self.assertEqual(house_climb.walled(front, [sh.box(-15, -9, -8, 0), sh.box(0, -9, 6, 0)]), {})

if __name__ == "__main__":
    unittest.main()
