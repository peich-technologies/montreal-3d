import copy
import unittest
from collections import defaultdict

from neighbourhood import house_blocks as hb, house_drawing as hd, house_parts, house_slates as hs
from neighbourhood.block_architect import construct
from neighbourhood.house_drawing_test import HOUSE, opening, py, reading

PLAN = {
    "wall": [200, 60, 1000, 860], "trim": "#ffffff", "iron": "#222222", "stone": "#c8bba6", "brick": "#884433",
    "door": "#ffffff", "openings": [["sash", 300, 150, 380, 300], ["sash", 600, 500, 700, 700]], "decks": [],
    "lintel": False, "slates": [[200, 1000, 60, 30, 300, "#555560"]],
}
GABLET = dict(x=340, width=130, top=90, bottom=140, color="#eeeedd")


def built(**parts):
    return construct(copy.deepcopy(PLAN) | parts, 8)


class HouseSlates(unittest.TestCase):
    def steep(self, bottom, **parts):
        r = reading(openings=[opening("a", "window", "window", 1, 2, 5.6, 7)], **parts)
        r["finish"].update(roof_edge="sloped_band", roof_edge_bottom=py(bottom), roof_edge_color="#555560")
        return hd.draw(HOUSE, r)[0]["f1"]

    def test_a_steep_storey_reaches_the_foot_that_was_read(self):
        plan = self.steep(5)
        self.assertNotIn("eaves", plan)
        (left, right, top, out, drop, color), = plan["slates"]
        self.assertEqual((left, right, top, color), (200, 1000, 60, "#555560"))
        self.assertAlmostEqual(drop, 300, delta=2)
        self.assertTrue(20 <= out <= 40)

    def test_a_low_band_stays_a_band(self):
        plan = self.steep(7.2)
        self.assertNotIn("slates", plan)
        self.assertEqual(len(plan["eaves"]), 1)

    def test_a_low_band_with_windows_standing_in_it_is_a_storey_of_slates(self):
        # Found on a brick house of avenue du Mont-Royal, where the wall showed between the band and its dormers.
        def banded(top):
            r = reading(openings=[opening("a", "window", "window", 1, 2, 5.6, top)])
            r["finish"].update(roof_edge="sloped_band", roof_edge_bottom=py(6.6), roof_edge_color="#555560")
            return hd.draw(HOUSE, r)[0]["f1"]

        self.assertAlmostEqual(banded(7.4)["slates"][0][4], 140, delta=2)
        self.assertNotIn("slates", banded(6.7))

    def test_a_steep_roof_never_reaches_the_ground_floor(self):
        (row,) = self.steep(0.5)["slates"]
        self.assertLessEqual(row[2] + row[4], 860 - hs.GROUND_STOREY)

    def test_slates_leave_windows_free_and_lean_out_to_their_foot(self):
        rows = list(hs.courses(PLAN))
        self.assertAlmostEqual(sum((x1 - x0) * (y1 - y0) for (x0, y0, x1, y1), *_ in rows) / 1e4, 8 * 3 - 0.8 * 1.5, places=2)
        fronts = [front for _, front, _ in rows]
        self.assertEqual(fronts, sorted(fronts))
        self.assertAlmostEqual(fronts[-1], 30 + hs.SKIN)
        self.assertGreater(len({tone for *_, tone in rows}), 1)
        self.assertIn(0.32, [w[5] for w in built()["wallCells"]])

    def test_a_window_in_the_slates_stands_in_a_dormer_before_them(self):
        dormer, = hs.dormers(PLAN)
        self.assertGreater(dormer["out"], 30 * (300 - 60) / 300)
        self.assertEqual(hb.face(PLAN, 340, 200), dormer["out"])
        self.assertEqual(hb.face(PLAN, 650, 600), 0)
        self.assertGreater(max(b[2] for b in built()["boxes"]), max(b[2] for b in built(slates=[])["boxes"] if b[1] > 5))

    def test_two_windows_side_by_side_share_one_dormer(self):
        near = [["sash", 300, 150, 380, 300], ["sash", 395, 150, 475, 300], ["sash", 700, 150, 780, 300]]
        self.assertEqual([len(d["windows"]) for d in hs.dormers({**PLAN, "openings": near})], [2, 1])

    def test_the_little_roof_of_a_dormer_stands_on_its_window(self):
        dormer, = hs.dormers({**PLAN, "dormers": [GABLET]})
        self.assertEqual(dormer["color"], "#eeeedd")
        gable, = house_parts.gablets({**PLAN, "dormers": [GABLET]})
        self.assertEqual(gable["y"], dormer["top"])
        self.assertAlmostEqual(gable["y"] - gable["rise"], 90)
        self.assertGreater(gable["depth"], dormer["out"])

    def test_a_dormer_read_on_the_slates_is_kept(self):
        parts = defaultdict(list, dormers=[GABLET], corner_stones=dict(left=False, right=False, color="#fff"))
        plan = copy.deepcopy(PLAN)
        house_parts.fit(plan, parts, lambda v: v, lambda v: v, None, {}, lambda v: True)
        self.assertEqual(len(plan["dormers"]), 1)

    def test_the_little_roof_may_rise_over_the_top_of_the_slates(self):
        parts = defaultdict(list, dormers=[{**GABLET, "top": 30}], corner_stones=dict(left=False, right=False, color="#fff"))
        plan = copy.deepcopy(PLAN)
        house_parts.fit(plan, parts, lambda v: v, lambda v: v, None, {}, lambda v: True)
        self.assertTrue(hs.dormers(plan)[0]["roof"])

    def test_a_tower_over_the_slates_wears_them_and_does_not_cut_them(self):
        line = dict(steps=[dict(left=500, right=700, rise=120, shape="flat")], piers=[], cap="#dddddd")
        plan = {**PLAN, "roofline": line}
        self.assertEqual({c for *_, c in hb.outline(plan)}, {"#555560"})
        self.assertEqual(len(list(hs.courses(plan))), len(list(hs.courses(PLAN))))


if __name__ == "__main__":
    unittest.main()
