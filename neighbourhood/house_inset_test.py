import unittest

from neighbourhood import house_drawing as hd
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_drawing_test import HOUSE, opening, platform, px, py, reading
from neighbourhood.house_trim_test import ROW, seen


def recess(x0, x1, y0, y1, depth=1.5, **changes):
    base = dict(
        why="", left=px(x0), right=px(x1), top=py(y1), bottom=py(y0), depth_m=depth, piers=[],
        back_color="#ccbbaa", ceiling_color="#eeeeee", projects_m=0, guarded=True,
    )
    return {**base, **changes}


def behind(key, kind, x0, x1, y0, y1, depth):
    """An opening that really stands `depth` metres behind the wall, as the photo shows it."""
    (l, b), (r, t) = seen(x0, y0, -depth), seen(x1, y1, -depth)
    return dict(id=key, floor=2, kind=kind, role="balcony", box=[l, t, r, b], seen="clear")


def drawn(insets, **parts):
    plans, _ = hd.draw(HOUSE, reading(insets=insets, **parts))
    compile_mesh(ROW, plans["f1"])
    return plans["f1"]


class HouseInsetTest(unittest.TestCase):
    def test_door_keeps_its_true_size_on_the_back_wall(self):
        door = behind("d", "glass_door", 3, 3.9, 3, 5.1, 1.5)
        plan = drawn([recess(2, 6, 3, 5.5)], openings=[door], balconies=[platform(2, 6, 3, 0.4)])
        (o,) = plan["openings"]
        self.assertAlmostEqual(o[1], 500, delta=3)
        self.assertAlmostEqual(o[3], 590, delta=3)
        self.assertAlmostEqual(o[2], 350, delta=4)
        self.assertEqual(o[4], plan["insets"][0]["bottom"])

    def test_flush_balcony_loses_its_platform_and_keeps_a_railing(self):
        plan = drawn([recess(2, 6, 3, 5.5)], balconies=[platform(2, 6, 3, 1.2)])
        self.assertEqual(plan["decks"], [])
        self.assertTrue(plan["insets"][0]["guard"])

    def test_balcony_that_sticks_out_keeps_the_reported_part(self):
        plan = drawn([recess(2, 6, 3, 5.5, projects_m=0.8)], balconies=[platform(2, 6, 3, 1.2)])
        self.assertEqual(plan["decks"][0][3], 0.8)
        self.assertFalse(plan["insets"][0]["guard"])

    def test_a_recess_the_map_already_sets_back_is_not_set_back_twice(self):
        # Found on 6000 Christophe-Colomb: the court between two wings lost its windows and its entrance.
        court = [recess(3, 5, 0, 7.5, 3.8, guarded=False)]
        walls = [["f1", 0.0, 3.0, 0.0], ["f2", 3.0, 5.0, -3.9], ["f3", 5.0, 8.0, 0.0]]
        plans, _ = hd.draw({**HOUSE, "walls": walls}, reading(insets=court))
        self.assertNotIn("insets", plans["f2"])
        walls[1][3] = -1.0
        plans, _ = hd.draw({**HOUSE, "walls": walls}, reading(insets=court))
        self.assertAlmostEqual(plans["f2"]["insets"][0]["depth"], 280)

    def test_a_door_half_hidden_in_a_recess_goes_down_to_its_floor(self):
        # Found on 7661-7675 Saint-Denis: a railing hid the lower half of the doors of a loggia.
        # Where the recess itself was read from the railing up, the door looks lower than it is behind it.
        for sill, floor, head in ((4.1, 3, 5.2), (4.35, 3, 5.2), (4.1, 4.05, 5.1)):
            door = opening("d", "glass_door", "balcony", 3, 4, sill, head, 2)
            plan = drawn([recess(2, 6, floor, 5.5)], openings=[door])
            (o,) = plan["openings"]
            self.assertEqual((o[0], o[4]), ("glazed", plan["insets"][0]["bottom"]))

    def test_recess_gives_way_to_windows_of_the_front_wall(self):
        window = opening("w", "window", "window", 1.2, 2.2, 3.4, 5, 2)
        plan = drawn([recess(2, 6, 3, 5.5)], openings=[window])
        self.assertGreater(plan["insets"][0]["left"], plan["openings"][0][3])

    def test_stair_inside_a_passage_is_not_drawn_on_the_street(self):
        stair = dict(level=py(3), head_x=px(4), foot_x=px(4.2), shape="straight")
        passage = recess(3.4, 5, 0, 2.6, 2.4, guarded=False)
        plan = drawn([recess(2, 6, 3, 5.5), passage], balconies=[platform(2, 6, 3, 1.2)], upper_stairs=[stair])
        self.assertNotIn("flight", plan)
        self.assertEqual(plan["decks"], [])
        outside = drawn([recess(2, 6, 3, 5.5)], balconies=[platform(2, 6, 3, 1.2)], upper_stairs=[stair])
        self.assertIn("flight", outside)

    def test_door_beside_the_edge_slides_into_the_recess(self):
        door = opening("d", "solid_door", "entrance", 0.3, 1.2, 0, 2.1)
        plan = drawn([recess(0.4, 3, 0, 2.6, guarded=False)], openings=[door])
        (o,) = plan["openings"]
        self.assertGreater(o[3] - o[1], 88)

    def test_doors_pushed_together_by_the_edge_stay_apart(self):
        pair = [opening("a", "solid_door", "entrance", 0.3, 1.2, 0, 2.1), opening("b", "solid_door", "entrance", 1.25, 2.15, 0, 2.1)]
        plan = drawn([recess(0.4, 3, 0, 2.6, guarded=False)], openings=pair)
        first, second = sorted(plan["openings"], key=lambda o: o[1])
        self.assertLess(first[3], second[1])

    def test_shallow_reveal_changes_nothing(self):
        self.assertNotIn("insets", drawn([recess(2, 6, 3, 5.5, 0.15)]))


if __name__ == "__main__":
    unittest.main()
