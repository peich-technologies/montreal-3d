import unittest

from neighbourhood import house_drawing as hd
from neighbourhood.house_check import doubts
from neighbourhood.house_drawing_test import HOUSE, opening, px, py, reading


def whole(**changes):
    r = reading(**changes)
    return {"trim": {"shops": []}, "insets": [], **r}


def check(r, **facts):
    plans, notes = hd.draw(HOUSE, {k: v for k, v in r.items() if k not in ("trim", "insets")})
    return doubts(r, plans, notes, **facts)


ROW = [
    opening("d", "solid_door", "entrance", 1, 2, 0, 2.1),
    opening("w", "window", "window", 3, 4.5, 1, 2.2),
    opening("v", "window", "window", 5.5, 7, 1, 2.2),
]


class CheckTest(unittest.TestCase):
    def test_width_may_agree_with_the_map_before_the_lane_or_with_the_neighbours(self):
        plans, notes = hd.draw(HOUSE, reading(openings=ROW))
        for change, held in (
            ({"stretch": 0.8}, True), ({"stretch": 0.8, "lane": 1.1}, False), ({"stretch": 0.8, "usual": 0.85}, False),
            ({"stretch": 0.8, "lane": 0.9}, True),
        ):
            self.assertEqual("width differs from the map" in doubts(whole(openings=ROW), plans, {**notes, **change}), held, change)

    def test_a_home_halfway_to_its_neighbour_may_be_the_one_next_door(self):
        def moved(metres, width=8, **house):
            r = whole(openings=[{**o, "box": [px(metres), o["box"][1], px(metres + 1), o["box"][3]]} for o in ROW])
            r["edges"] = {**r["edges"], "left": px(metres), "right": px(metres + width)}
            plans, notes = hd.draw({**HOUSE, **house}, {k: v for k, v in r.items() if k not in ("trim", "insets")})
            return "may be the home next door" in doubts(r, plans, notes)

        self.assertFalse(moved(3))
        self.assertTrue(moved(4))
        self.assertTrue(moved(-4))
        # A home wider than its mapped wall reaches over one end.
        self.assertFalse(moved(0, 15, room=[4, 4]))

    def test_an_end_through_both_a_door_and_its_balcony_belongs_to_two_homes(self):
        def cut(door, porch):
            seen = lambda x: px(4 + (x - 4) * 15 / (15 - 1.2))
            corners = dict(front=[seen(porch), seen(3)], left=[None, None], right=[None, None])
            deck = dict(left=px(0), right=px(3), level=py(3), raised_patio=False, front_corners=corners)
            up = opening("u", "glass_door", "balcony", door, door + 1, 3, 5.1, floor=2)
            return "an end cuts through a balcony" in check(whole(openings=[*ROW, up], balconies=[deck]))

        self.assertTrue(cut(-0.5, -1.5))
        self.assertFalse(cut(0.2, -1.5))
        self.assertFalse(cut(-0.5, -0.5))

    def test_a_wall_grown_far_beyond_the_map_needs_both_ends_in_the_picture(self):
        r = whole(openings=ROW)
        for right, held in ((10.3, False), (10.45, True), (None, True)):
            edges = {**r["edges"], "right": right and px(right)}
            far = {**r, "edges": edges, "openings": [*ROW, opening("x", "window", "window", 9.5, 10.2, 1, 2.2)]}
            plans, notes = hd.draw({**HOUSE, "room": [0, 4], "size": [650, 700]}, {k: v for k, v in far.items() if k not in ("trim", "insets")})
            self.assertEqual("an end is out of sight" in doubts(far, plans, notes), held, right)

    def test_a_home_whose_ends_were_taken_from_the_map_is_held_back(self):
        plans, notes = hd.draw(HOUSE, reading(openings=ROW))
        self.assertEqual(doubts(whole(openings=ROW), plans, {**notes, "marked": True}), ["its ends were not seen"])

    def test_a_plain_home_passes(self):
        self.assertEqual(check(whole(openings=ROW), floors=1), [])

    def test_hidden_openings_hold_a_home_back(self):
        hidden = [{**o, "seen": "inferred"} for o in ROW]
        self.assertEqual(check(whole(openings=hidden)), ["mostly hidden"])

    def test_up_to_a_third_may_be_guessed_where_the_width_agrees_with_the_map(self):
        third = whole(openings=[ROW[0], ROW[1], {**ROW[2], "seen": "inferred"}])
        self.assertEqual(check(third), [])
        short = {**third, "edges": {**third["edges"], "right": px(7.05)}}
        self.assertEqual(check(short), ["mostly hidden"])
        cut = {**third, "edges": {**third["edges"], "right": None}}
        self.assertIn("mostly hidden", check(cut))

    def test_openings_seen_through_leaves_still_count(self):
        partly = [{**o, "seen": "partly"} for o in ROW]
        self.assertEqual(check(whole(openings=partly)), [])

    def test_a_home_needs_a_way_in_unless_it_stands_on_a_corner(self):
        r = whole(openings=ROW[1:])
        self.assertIn("no entrance", check(r))
        self.assertNotIn("no entrance", check(r, corner=True))

    def test_a_window_in_the_gable_over_the_eaves_is_not_a_storey(self):
        upper = [opening("a", "window", "window", 1, 2, 4, 5.2, floor=2), opening("b", "window", "window", 5, 6, 4, 5.2, floor=2)]
        gable = opening("g", "window", "window", 3, 4, 8.5, 9.5, floor=3)
        self.assertNotIn("too few openings", check(whole(openings=[*ROW[:2], *upper, gable])))
        below = {**gable, "box": opening("g", "window", "window", 3, 4, 6.5, 7.5)["box"]}
        self.assertIn("too few openings", check(whole(openings=[*ROW[:2], *upper, below])))

    def test_a_window_over_the_eaves_waits_for_its_gable(self):
        plans, notes = hd.draw(HOUSE, reading(openings=ROW))
        gable = opening("g", "window", "window", 3, 4, 8.5, 9.5, floor=2)
        for dropped, held in ((["g"], True), ([], False)):
            found = doubts(whole(openings=[*ROW, gable]), plans, {**notes, "dropped": dropped})
            self.assertEqual("its gable is missing" in found, held)

    def test_an_upper_front_door_needs_a_stair(self):
        up = opening("u", "solid_door", "entrance", 3, 4, 3.4, 5.4, floor=2)
        self.assertIn("upper door without a stair", check(whole(openings=[*ROW, up])))

    def test_a_storey_with_a_lone_window_was_not_fully_seen(self):
        up = opening("u", "window", "window", 3, 4, 3.4, 5.4, floor=2)
        self.assertIn("too few openings", check(whole(openings=[*ROW[:2], up])))
        self.assertEqual(check(whole(openings=[*ROW, up])), [])

    def test_the_side_of_a_corner_home_may_be_mostly_brick(self):
        up = opening("u", "window", "window", 3, 4, 3.4, 5.4, floor=2)
        self.assertEqual(check(whole(openings=[up]), corner=True, side=True), [])

    def test_storeys_two_away_from_the_records(self):
        self.assertIn("storeys differ from the city's records", check(whole(openings=ROW), floors=3))

    def test_a_front_with_neither_end_in_sight(self):
        r = whole(openings=ROW)
        self.assertEqual(check({**r, "edges": {**r["edges"], "right": None}}), [])
        self.assertIn("no end in sight", check({**r, "edges": {**r["edges"], "left": None, "right": None}}))

    def test_a_door_far_higher_than_its_steps_reach(self):
        high = opening("d", "solid_door", "entrance", 1, 2, 2.6, 4.7)
        step = {"door": "d", "risers": 5, "steps_x": None, "landing_left": None, "landing_right": None}
        self.assertIn("steps do not reach the door", check(whole(openings=[high, *ROW[1:]], entrance_steps=[step])))
        fits = {**step, "risers": 12}
        self.assertNotIn("steps do not reach the door", check(whole(openings=[high, *ROW[1:]], entrance_steps=[fits])))


if __name__ == "__main__":
    unittest.main()
