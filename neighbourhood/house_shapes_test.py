import unittest

from neighbourhood import house_blocks as hb, house_drawing as hd, house_shapes as hs
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_drawing_test import HOUSE, opening, px, py, reading
from neighbourhood.house_trim_test import EMPTY, ROW
from neighbourhood.house_turrets_test import SITE, peak, turret


def base(**parts):
    return reading(trim=EMPTY, site=SITE, **parts)


def bay(**more):
    return dict(left=px(4), right=px(7), top=py(8), form="angled", side=40, projection_m=0.9, color="#998877", windows=[]) | more


def plan_of(r):
    plan = hd.draw(HOUSE, r)[0]["f1"]
    compile_mesh(ROW, plan)
    return plan


class HouseShapes(unittest.TestCase):
    def test_turrets_and_tops_go_in_as_they_were_read(self):
        r = hs.reshaped(base(), dict(turrets=[turret(1, 3, 8, 10)], peaks=[peak(5, 6, 7, 7.8)]))
        plan = plan_of(r)
        self.assertEqual((len(plan["turrets"]), len(plan["peaks"])), (1, 1))

    def test_a_steep_roof_takes_the_place_of_the_edge(self):
        plan = plan_of(hs.reshaped(base(), dict(mansard=dict(top=py(8), bottom=py(5.5), color="#556677"))))
        self.assertEqual(plan["slates"][0][5], "#556677")
        self.assertFalse(plan["cornice"])

    def test_the_outline_of_the_front_is_replaced_whole_but_keeps_its_end_piers(self):
        line = dict(raised=[dict(left=px(1), right=px(2), top=py(9), shape="peak")], piers=[dict(x=px(0.2), width=20, top=py(8.5))], cap="#dddddd")
        r = {**base(), "trim": {**EMPTY, "roofline": line}}
        plan = plan_of(hs.reshaped(r, dict(parapet=[dict(left=px(3), right=px(5), top=py(9), shape="scroll", color="#887766")])))
        (step,) = plan["roofline"]["steps"]
        self.assertEqual((step["shape"], step["color"], len(plan["roofline"]["piers"])), ("scroll", "#887766", 1))

    def test_a_scrolled_gable_is_highest_in_the_middle_and_low_at_its_ends(self):
        plan = plan_of(hs.reshaped(base(), dict(parapet=[dict(left=px(3), right=px(6), top=py(9.2), shape="scroll", color=None)])))
        rows = [(a, t) for (a, t, _, _), *_ in hb.outline(plan)]
        tops = [t for _, t in rows]
        middle = tops.index(min(tops))
        self.assertAlmostEqual(middle, len(tops) / 2, delta=1)
        foot = plan["wall"][1]
        self.assertLess(foot - tops[0], 0.35 * (foot - min(tops)))
        self.assertTrue(all(a >= b for a, b in zip(tops[: middle + 1], tops[1 : middle + 1])))

    def test_narrow_merlons_stay(self):
        merlons = [dict(left=px(i), right=px(i + 0.4), top=py(8.5), shape="flat", color=None) for i in range(1, 7)]
        self.assertEqual(len(plan_of(hs.reshaped(base(), dict(parapet=merlons)))["roofline"]["steps"]), 6)

    def test_a_bay_without_a_colour_wears_that_of_the_wall(self):
        self.assertEqual(plan_of(hs.reshaped(base(), dict(bays=[bay(color=None)])))["bays"][0]["color"], "#884433")

    def test_a_bay_takes_the_place_of_what_stood_there_and_brings_its_side_windows(self):
        old = dict(left=px(4.2), right=px(6.8), top=py(8), projection_m=0.3, color="#111111")
        r = {**base(openings=[opening("w", "window", "window", 5, 6, 1, 3)]), "trim": {**EMPTY, "projecting": [old]}}
        sides = [[px(4.1), py(3), px(4.6), py(1)], [px(5.05), py(3), px(5.95), py(1)], [px(6.4), py(3), px(6.9), py(1)]]
        plan = plan_of(hs.reshaped(r, dict(bays=[bay(windows=sides)])))
        (b,) = plan["bays"]
        self.assertEqual((b["projection"], b["color"], b["side"] > 0), (90, "#998877", True))
        self.assertEqual(len(plan["openings"]), 3)

    def test_a_side_window_without_room_holds_nothing_back(self):
        r = hs.reshaped(base(openings=[opening("w", "window", "window", 4.05, 6.9, 1, 3)]), dict(bays=[bay(windows=[[px(4.02), py(3.9), px(4.3), py(2.2)]])]))
        self.assertEqual(hd.draw(HOUSE, r)[1]["dropped"], [])

    def test_a_round_bay_and_a_square_one(self):
        self.assertIn("breaks", plan_of(hs.reshaped(base(), dict(bays=[bay(form="round")])))["bays"][0])
        square = plan_of(hs.reshaped(base(), dict(bays=[bay(form="square", side=0)])))["bays"][0]
        self.assertFalse(square.get("side"))

    def test_the_turned_sides_of_a_bay_wear_the_stone_of_the_ground_floor(self):
        r = base()
        r["finish"].update(lower_wall="#999999", lower_wall_top=py(3))
        d = compile_mesh(ROW, hd.draw(HOUSE, hs.reshaped(r, dict(bays=[bay()])))[0]["f1"])
        turned = [w for w in d["wall"] if len(w) > 7 and w[7]]
        self.assertEqual({w[4] for w in turned}, {"#999999", "#998877"})
        self.assertTrue(all(w[3] <= 3.05 for w in turned if w[4] == "#999999"))

    def test_sections_that_the_map_gives_walls_stand_before_one_front(self):
        house = {**HOUSE, "walls": [["f1", 0.0, 4.0, 0.0], ["f2", 4.0, 7.0, 0.9]]}
        self.assertIs(hs.standing(house, base()), house)
        put = hs.standing(house, hs.reshaped(base(), dict(bays=[bay()])))
        self.assertEqual((put["flat"], put["plane"]), (True, 0.0))

    def test_nothing_read_changes_nothing(self):
        r = base()
        self.assertEqual(hs.reshaped(r, {}), r)


if __name__ == "__main__":
    unittest.main()
