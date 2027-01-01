import unittest

from neighbourhood import house_drawing as hd, house_spans as hs
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_drawing_test import HOUSE, opening, px, py, reading
from neighbourhood.house_inset_test import recess
from neighbourhood.house_trim_test import ROW


def span(x0, x1, y0, spring, top, kind="porch", **changes):
    return dict(left=px(x0), right=px(x1), top=py(top), spring=py(spring), bottom=py(y0), kind=kind, shape="round", ring="#ddccaa", back="#998877") | changes


def drawn(**parts):
    plan = hd.draw(HOUSE, reading(**parts))[0]["f1"]
    return plan, compile_mesh(ROW, plan)


class HouseSpans(unittest.TestCase):
    def test_an_arch_shapes_the_recess_behind_it(self):
        plan, _ = drawn(insets=[recess(2.3, 6, 0, 3.0)], spans=[span(2, 6, 0, 2.2, 3.4)])
        (n,) = plan["insets"]
        self.assertEqual((n["depth"], n["arch"]["shape"]), (150, "round"))
        self.assertAlmostEqual(n["top"], 860 - 340, delta=2)
        self.assertAlmostEqual(n["left"], 400, delta=2)
        self.assertAlmostEqual(n["arch"]["rise"] * (n["bottom"] - n["top"]), 120, delta=4)

    def test_doors_under_one_arch_step_back_together(self):
        doors = [opening(k, "glass_door", "entrance", a, b, 0.3, 2.6) for k, a, b in (("a", 3, 3.9), ("b", 4.1, 5))]
        plan, _ = drawn(openings=doors, spans=[span(2.8, 5.2, 0.3, 2.4, 3.2, "doors")])
        (n,) = plan["insets"]
        self.assertEqual(n["depth"], 35)
        self.assertEqual(sum(n["left"] < (o[1] + o[3]) / 2 < n["right"] for o in plan["openings"]), 2)

    def test_a_passage_nobody_read_as_a_recess_is_cut_into_the_wall(self):
        plan, d = drawn(spans=[span(5, 7, 0, 1.4, 2.4, "passage")])
        self.assertEqual(plan["insets"][0]["depth"], 300)
        self.assertEqual(len(d["insets"]), 1)

    def test_the_wall_closes_the_corners_and_stones_follow_the_curve(self):
        _, flat = drawn(insets=[recess(2, 6, 0, 3.4)])
        _, d = drawn(insets=[recess(2, 6, 0, 3.4)], spans=[span(2, 6, 0, 2.2, 3.4)])
        known = [str(b) for b in flat["boxes"]]
        new = [b for b in d["boxes"] if str(b) not in known]
        stones = [b for b in new if b[6] in ("#ddccaa", "#d2c2a2")]
        corners = [b for b in new if b[5] == 0.29]
        self.assertGreaterEqual(len(stones), hs.STONES)
        self.assertAlmostEqual(max(b[1] + b[4] / 2 for b in corners), 3.4, delta=0.03)
        self.assertGreater(min(b[1] - b[4] / 2 for b in corners), 2.2)
        middle = [b for b in corners if abs(b[0]) < 0.3]
        self.assertTrue(all(b[4] < 0.05 for b in middle))

    def test_an_arch_in_a_stone_ground_floor_has_its_colour(self):
        r = reading(spans=[span(2, 6, 0, 2.2, 3.2)])
        r["finish"].update(lower_wall="#999999", lower_wall_top=py(4))
        plan = hd.draw(HOUSE, r)[0]["f1"]
        self.assertEqual(hs.facing(plan, 600, 860 - 330)[0], "#999999")

    def test_a_broken_arch_is_refused(self):
        with self.assertRaises(ValueError):
            hs.recesses(dict(spans=[span(2, 6, 0, 3.4, 3.4)]))


if __name__ == "__main__":
    unittest.main()
