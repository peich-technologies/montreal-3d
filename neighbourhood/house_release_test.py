import contextlib
import gzip
import io
import tempfile
import unittest
from pathlib import Path

import shapely as sh

from neighbourhood import drawn
from neighbourhood import house_release as hr
from neighbourhood.house_drawing import draw
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_drawing_test import HOUSE, opening, reading

ROW = {"id": "f1", "roof": 1, "a": [8.0, 0.0], "b": [0.0, 0.0], "width": 8.0}


class HouseReleaseTest(unittest.TestCase):
    def compiled(self, x0, x1, bottom=-0.6):
        garage = opening("g", "garage", "garage", x0, x1, bottom, 1.4)
        plan = draw(HOUSE, reading(openings=[garage]))[0]["f1"]
        return compile_mesh(ROW, plan), plan

    def test_a_home_refused_beside_its_photo_is_left_out_with_its_sides(self):
        drawn = [{"name": "10 rue A"}, {"name": "12 rue A"}, {"name": "10 rue A", "side": True}]
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            left = hr.published(drawn, {"10 rue A": "wrong stairs", "99 rue B": "roof"})
        self.assertEqual(left, [{"name": "12 rue A"}])
        self.assertEqual(out.getvalue(), "1 refused beside their photos: 10 rue A\n")

    def test_a_stair_two_homes_share_is_drawn_once_when_both_are_on_the_map(self):
        alone = {"name": "1 a", "flight": []}
        both = {"name": "1 a", "flight": [1], "twin": {"of": {"3 a"}, "alone": alone}}
        other = {"name": "3 a", "flight": [1]}
        self.assertEqual(hr.once([both, other]), [alone, other])
        self.assertEqual(hr.once([both]), [{"name": "1 a", "flight": [1]}])
        self.assertEqual(hr.once([both, {"name": "3 a", "flight": []}])[0]["flight"], [1])

    def test_stair_ends_before_the_road(self):
        route = [[400, 500, 100], [300, 680, 200], [200, 860, 300]]
        self.assertEqual(hr.shortened(route, 320), route)
        self.assertEqual([p[2] for p in hr.shortened(route, 200)], [100, 150, 200])
        self.assertEqual(hr.shortened(route, 50)[-1][2], 160)

    def test_front_moves_before_the_mapped_volume(self):
        # Seen from the street, larger y is closer.
        roof = {"rings": [[[0, 0], [0, 5], [4, 5], [4, 6], [6, 6], [6, 5], [10, 5], [10, 0]]]}
        wall = {"a": [0, 5], "b": [10, 5]}
        street = hr.moved(wall, 1)["a"][1] - 5
        wall = wall if street > 0 else {"a": wall["b"], "b": wall["a"]}
        self.assertAlmostEqual(hr.ahead(wall, roof), 1, 5)
        self.assertAlmostEqual(hr.moved(wall, 1)["a"][1], 6)
        roof["rings"][0][3:5] = [[4, 5.1], [6, 5.1]]
        self.assertEqual(hr.ahead(wall, roof), 0)

    def test_home_with_half_its_front_hidden_is_left_out(self):
        def plan(*openings):
            return {"wall": [200, 0, 1200, 860], "openings": [["sash", a, 300, b, 400] for a, b in openings]}

        plans = {"a": plan((220, 300), (400, 500)), "b": plan((220, 300), (700, 800)), "b1": {**plan(), "hidden": True}}
        self.assertEqual(hr.half_read(plans, dict(a="a", b="b", b1="b")), {"a"})

    def test_driveway_sits_under_its_garage_door(self):
        d, plan = self.compiled(1, 3.4)
        hr.sink(d, plan)
        ((u, width, floor),) = d["drives"]
        # The photo's left end is wall end b, four metres left of the middle.
        self.assertAlmostEqual(u, 2.2 - 4, 1)
        self.assertAlmostEqual(width, 2.4, 1)
        self.assertAlmostEqual(floor, -0.6, 2)
        lowest = min(b[1] - b[4] / 2 for b in d["boxes"] if abs(b[0] - u) < 0.01 and b[2] < 0)
        self.assertAlmostEqual(lowest, floor, 2)

    def test_level_garage_needs_no_cut(self):
        d, plan = self.compiled(1, 3.4, 0)
        hr.sink(d, plan)
        self.assertNotIn("drives", d)

    def test_fronts_sharing_a_roof_split_it_between_them(self):
        rows = [
            {"a": [8, 0], "b": [0, 0], "height": 8, "wall": []},
            {"a": [16, 0], "b": [8, 0], "height": 10, "wall": []},
        ]
        roof = {"rings": [[[0, 0], [0, -12], [16, -12], [16, 0]]]}
        hr.sections(rows, roof)
        for row in rows:
            self.assertAlmostEqual(sh.Polygon(row["upper"][0]).area, 96, 0)
        self.assertEqual(sum(sh.Polygon(p[0]).area > 0.5 for p in rows[0]["remaining"]), 0)

    def test_a_roof_divided_again_keeps_nothing_of_an_earlier_division(self):
        roof = {"rings": [[[0, 0], [0, -12], [16, -12], [16, 0]]]}
        earlier = {"a": [16, 0], "b": [8, 0], "height": 10, "wall": [], "remaining": roof["rings"], "levels": [9], "upper": roof["rings"]}
        rows = [{"a": [8, 0], "b": [0, 0], "height": 8, "wall": []}, earlier]
        hr.sections(rows, roof)
        self.assertNotIn("remaining", earlier)
        self.assertNotIn("levels", earlier)
        self.assertAlmostEqual(sh.Polygon(earlier["upper"][0]).area, 96, 0)

    def test_rear_wing_joins_the_home_it_leans_on(self):
        rows = [
            {"a": [8, 0], "b": [0, 0], "height": 8, "wall": []},
            {"a": [16, 0], "b": [8, 0], "height": 10, "wall": []},
        ]
        deep = -hr.LOT - 6
        roof = {"rings": [[[0, 0], [0, deep], [6, deep], [6, -hr.LOT], [16, -hr.LOT], [16, 0]]]}
        hr.sections(rows, roof)
        self.assertEqual(rows[0]["remaining"], [])
        self.assertAlmostEqual(sh.Polygon(rows[0]["upper"][0]).area, 8 * hr.LOT + 36, 0)

    def test_a_sliver_along_the_next_front_is_no_roof(self):
        home = [[0, 0], [0, -12], [8, -12], [8, -0.005], [16, -0.005], [16, 0]]
        d = hr.without_slivers({"upper": [home], "remaining": [[[[0, 0], [9, 0], [9, 0.01], [0, 0.01]]], [[[0, 0], [0, 4], [4, 4], [4, 0]]]], "levels": [7, 8]})
        self.assertEqual([round(v, 6) for v in sh.Polygon(d["upper"][0]).bounds], [0, -12, 8, 0])
        self.assertEqual((len(d["remaining"]), d["levels"]), (1, [8]))
        # A clean outline keeps its corners.
        self.assertEqual(sorted(d["remaining"][0][0]), [[0, 0], [0, 4], [4, 0], [4, 4]])

    def test_a_millimetre_kink_is_no_corner_even_where_the_ring_begins(self):
        ring = [[2, 0.004], [4, 0], [4, 4], [3.996, 4.003], [0, 4], [0, 0]]
        self.assertEqual(len(hr.solid([ring])[0]), 4)

    def test_tour_goes_up_one_side_and_back_on_the_other(self):
        names = ["7400 rue A", "7401–7405 rue A", "7410 rue A", "7411 rue A"]
        self.assertEqual([n[:4] for n in sorted(names, key=hr.walk)], ["7401", "7411", "7410", "7400"])

    def test_credit_block_is_replaced_not_repeated(self):
        once = hr.attribution("Map\n", ["rue A"], {"12": "VdM", "7": "someone"})
        self.assertEqual(hr.attribution(once, ["rue A"], {"12": "VdM", "7": "someone"}), once)
        self.assertIn("(VdM) and someone on Mapillary", once)
        self.assertIn("pKey=7&focus=photo someone\n", once)

    def test_photos_of_homes_kept_from_an_earlier_reading_stay_credited(self):
        before = hr.attribution("Map\n", ["rue A"], {"12": "VdM", "7": "someone"})
        self.assertEqual(hr.credited(before), {"12": "VdM", "7": "someone"})
        self.assertEqual(hr.credited("Map\nhttps://www.mapillary.com/app/?pKey=3&focus=photo\n"), {})
        after = hr.attribution(before, ["rue B", "rue A"], hr.credited(before) | {"9": "other"})
        self.assertIn("(VdM) and other and someone on Mapillary", after)
        for line in ("pKey=12&focus=photo\n", "pKey=7&focus=photo someone\n", "pKey=9&focus=photo other\n"):
            self.assertEqual(after.count(line), 1)

    def test_a_second_reading_replaces_the_first_drawing_of_a_home(self):
        first = [{"name": "1 a", "v": 1}, {"name": "2 a", "v": 1}, {"name": "2 a", "v": 1, "side": 1}]
        again = [{"name": "2 a", "v": 2}]
        self.assertEqual(
            hr.replacing(first, again),
            [{"name": "1 a", "v": 1}, {"name": "2 a", "v": 1, "side": 1}, {"name": "2 a", "v": 2}],
        )
        # A reading that was held back draws nothing, so the first drawing stays.
        self.assertEqual(hr.replacing(first, []), first)
        # Unless its photos showed another home.
        self.assertEqual(hr.replacing(first, [], {"2 a"}), first[:1])

    def test_an_area_starts_without_drawn_homes(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "drawn.bin"
            self.assertEqual(drawn.earlier(path), [])
            self.assertEqual(drawn.credits(path).count("\n"), 1)
            path.write_bytes(gzip.compress(b'[{"name": "1 a"}]'))
            self.assertEqual(drawn.earlier(path), [{"name": "1 a"}])

    def test_a_hand_checked_drawing_stays_until_photos_replace_it(self):
        earlier = [{"name": "1 a"}, {"name": "2 a"}, {"name": "3 a", "read": True}, {"name": "4 a", "read": True}]
        stay = hr.kept(earlier, asked={"1 a", "2 a", "3 a"}, drawn={"1 a"})
        self.assertEqual([d["name"] for d in stay], ["2 a", "4 a"])

    def test_numbers_keep_a_tenth_of_a_millimetre(self):
        self.assertEqual(hr.rounded({"a": [1.23456789, 2.0, True, "x", None]}), {"a": [1.2346, 2, True, "x", None]})

    def test_a_colour_with_a_digit_too_many_keeps_its_first_six(self):
        self.assertEqual(hr.rounded(["#8387900", "#83879a", "#1 rue"]), ["#838790", "#83879a", "#1 rue"])

    def test_a_drawing_is_misplaced_when_its_main_photo_moved_or_went_unused(self):
        view = lambda **at: {"views": {n: {"id": i, "x": x} for n, (i, x) in at.items()}}
        first = view(front=("p", 1.0), left=("q", -6.0))
        self.assertFalse(hr.misplaced(first, view(left=("p", 1.4))))
        self.assertTrue(hr.misplaced(first, view(front=("p", 13.0))))
        self.assertTrue(hr.misplaced(first, view(front=("q", -6.0))))


if __name__ == "__main__":
    unittest.main()
