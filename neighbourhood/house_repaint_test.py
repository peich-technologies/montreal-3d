import copy
import unittest

from neighbourhood import house_repaint as rp

READING = {
    "finish": {"wall": "#a09080", "trim": "#FFFFFF", "railing": "#202020", "roof_edge": "plain", "roof_edge_color": "#806040",
               "roof_edge_bottom": None, "balcony_posts": False},
    "surfaces": {"wall": "cut_stone", "lower_wall": "none"},
    "trim": {"zones": [{"box": [1, 2, 3, 4], "material": "panel", "color": "#806040"}]},
}


class Repaint(unittest.TestCase):
    def test_a_new_colour_goes_wherever_the_old_one_was(self):
        put = rp.repainted(READING, {"colors": {"#806040": "#505058"}})
        self.assertEqual(put["finish"]["roof_edge_color"], "#505058")
        self.assertEqual(put["trim"]["zones"][0]["color"], "#505058")
        self.assertEqual(put["finish"]["wall"], "#a09080")

    def test_colours_change_places_without_running_into_each_other(self):
        put = rp.repainted(READING, {"colors": {"#ffffff": "#202020", "#202020": "#ffffff"}})
        self.assertEqual((put["finish"]["trim"], put["finish"]["railing"]), ("#202020", "#ffffff"))

    def test_the_roof_edge_takes_its_kind_foot_and_colour(self):
        edge = {"kind": "sloped_band", "bottom": 340, "color": "#505058"}
        finish = rp.repainted(READING, {"colors": {}, "edge": edge})["finish"]
        self.assertEqual((finish["roof_edge"], finish["roof_edge_bottom"], finish["roof_edge_color"]), ("sloped_band", 340, "#505058"))

    def test_walls_and_posts_change_only_where_that_is_said(self):
        before = copy.deepcopy(READING)
        put = rp.repainted(READING, {"colors": {}, "surfaces": {"wall": "smooth_brick"}, "posts": True})
        self.assertEqual(put["surfaces"], {"wall": "smooth_brick", "lower_wall": "none"})
        self.assertTrue(put["finish"]["balcony_posts"])
        self.assertEqual(READING, before)
        self.assertEqual(rp.repainted(READING, {"colors": {}}), READING)

    def test_every_colour_is_listed_once_with_the_parts_that_wear_it(self):
        listed = dict(rp.worn(READING))
        self.assertEqual(set(listed), {"#a09080", "#ffffff", "#202020", "#806040"})
        self.assertIn("finish roof_edge_color", listed["#806040"])
        self.assertIn("zones panel at 1,2,3,4", listed["#806040"])


if __name__ == "__main__":
    unittest.main()
