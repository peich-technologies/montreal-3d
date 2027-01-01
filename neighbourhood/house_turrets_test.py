import unittest

from neighbourhood import house_blocks as hb, house_drawing as hd, house_turrets as ht
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_drawing_test import HOUSE, opening, platform, px, py, reading
from neighbourhood.house_trim_test import EMPTY, ROW

FLAT = dict(kind="flat", eave_y=None, peak_y=None, peak_x=None, overhang_m=0, color="#333333", trim="#333333")
SITE = dict(roof=FLAT, angled=[], steps=[], chimneys=[], yard=[])


def turret(x0, x1, foot, top, **more):
    return dict(
        left=px(x0), right=px(x1), foot=py(foot), top=py(top), tip_width=0.3 * (px(x1) - px(x0)), plan="square",
        profile="straight", out_m=0.5, cresting=False, posts=False, color="#556677", trim="#ddccbb",
    ) | more


def peak(x0, x1, foot, top, **more):
    return dict(left=px(x0), right=px(x1), foot=py(foot), top=py(top), shape="pointed", face="#eeddcc", color="#445566") | more


def drawn(**parts):
    plan = hd.draw(HOUSE, reading(trim=parts.pop("trim", EMPTY), site=parts.pop("site", SITE), **parts))[0]["f1"]
    return plan, compile_mesh(ROW, plan)


def points(d, color):
    return [p for c, face in d.get("sheets", []) if c == color for p in face]


class HouseTurrets(unittest.TestCase):
    def test_a_turret_roof_narrows_from_its_foot_to_its_flat_top(self):
        _, d = drawn(turrets=[turret(1, 3, 8, 10)])
        found = points(d, "#556677")
        low = min(p[1] for p in found)
        high = max(p[1] for p in found)
        self.assertAlmostEqual(low, 7.8, delta=0.25)
        self.assertAlmostEqual(high, 10.1, delta=0.3)
        width = lambda y: (lambda xs: max(xs) - min(xs))([p[0] for p in found if abs(p[1] - y) < 0.01])
        self.assertAlmostEqual(width(low), 2, delta=0.1)
        self.assertAlmostEqual(width(high), 0.6, delta=0.05)
        self.assertAlmostEqual(max(p[2] for p in found), 0.5, delta=0.01)

    def test_the_front_edge_of_a_flat_top_is_where_the_photo_shows_it(self):
        def height(tip):
            _, d = drawn(turrets=[turret(1, 3, 8, 10, tip_width=tip * (px(3) - px(1)))])
            return max(p[1] for p in points(d, "#556677"))
        # Almost upright, the edge stands before the wall, so it is lower than the line of the wall it covers in the photo.
        self.assertLess(height(0.95), 10)
        self.assertGreater(height(0), height(0.95) + 0.2)

    def test_few_faces_even_for_a_dome(self):
        for profile, most in (("straight", 10), ("flared", 14), ("dome", 55), ("bell", 55)):
            _, d = drawn(turrets=[turret(1, 3, 8, 10, profile=profile, plan="round" if most > 20 else "square")])
            self.assertLessEqual(len(d["sheets"]), most, profile)

    def test_a_dome_is_wider_halfway_than_a_pyramid(self):
        def width(profile):
            _, d = drawn(turrets=[turret(1, 3, 8, 10, tip_width=0, profile=profile)])
            return max(abs(p[0] + 2) for p in points(d, "#556677") if p[1] > 8.6)
        self.assertGreater(width("dome"), 0.5)
        self.assertLess(width("straight"), 0.5)

    def test_what_was_read_in_the_place_of_a_turret_goes(self):
        line = dict(raised=[dict(left=px(1.1), right=px(2.9), top=py(9.8), shape="flat"), dict(left=px(5), right=px(7), top=py(8.6), shape="arch")],
                    piers=[dict(x=px(1.3), width=8, top=py(10.1))], cap="#dddddd")
        site = {**SITE, "chimneys": [dict(x=px(2), width=40, top=py(10), base_y=py(8), color="#aa5544")]}
        plan, _ = drawn(trim={**EMPTY, "roofline": line}, site=site, turrets=[turret(1, 3, 8, 10)])
        self.assertEqual([s["shape"] for s in plan["roofline"]["steps"]], ["arch"])
        self.assertEqual(plan["roofline"]["piers"], [])
        self.assertNotIn("chimneys", plan)

    def test_a_turret_follows_the_bay_under_it_and_the_bay_rises_to_its_foot(self):
        bay = dict(left=px(1), right=px(4), side=40, top=py(7.6), projection_m=0.9, spire_top=py(9), color="#998877", spire_color="#111111")
        plan, d = drawn(site={**SITE, "angled": [bay]}, turrets=[turret(0.9, 4.1, 9, 11, tip_width=0)])
        (b,) = plan["bays"]
        self.assertNotIn("spire", b)
        self.assertAlmostEqual(b["top"], 860 - 860, delta=8)
        front = max(p[2] for p in points(d, "#556677"))
        self.assertAlmostEqual(front, 0.9, delta=0.2)
        self.assertEqual(len({(round(p[0], 2), round(p[2], 2)) for p in points(d, "#556677") if p[1] < 9}), 6)

    def test_wall_closes_the_gap_between_the_roof_line_and_a_higher_turret(self):
        plan, d = drawn(turrets=[turret(1, 3, 9, 11)])
        wall = points(d, plan["brick"])
        self.assertAlmostEqual(min(p[1] for p in wall), 8, delta=0.06)
        self.assertGreater(max(p[1] for p in wall), 8.6)

    def test_posts_carry_a_turret_over_a_balcony(self):
        balcony = platform(1, 3, 3.6, 1.0)
        plan, _ = drawn(balconies=[balcony], turrets=[turret(1, 3, 7, 10, posts=True, out_m=1.0)])
        rows = plan["columns"]
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(c["bottom"] == plan["decks"][0][2] for c in rows))
        self.assertTrue(all(abs(c["top"] - 160) < 40 for c in rows))

    def test_a_turret_stays_between_the_ends_of_its_home(self):
        _, d = drawn(turrets=[turret(-1, 1.5, 8, 10)])
        self.assertLessEqual(max(p[0] for p in points(d, "#556677")), 4.001)
        self.assertGreaterEqual(min(p[0] for p in points(d, "#556677")), -4.001)

    def test_pointed_and_arched_tops_stand_over_their_window(self):
        for shape, most in (("pointed", 12), ("arched", 24)):
            plan, d = drawn(peaks=[peak(2, 3, 7, 7.9, shape=shape)])
            face = points(d, "#eeddcc")
            self.assertAlmostEqual(max(p[1] for p in face), 7.9, delta=0.1)
            self.assertAlmostEqual(min(p[1] for p in face), 7, delta=0.1)
            self.assertGreater(min(p[2] for p in face), 0.05)
            self.assertLessEqual(len(d["sheets"]), most)

    def test_a_top_sits_on_the_dormer_that_stands_in_the_slates(self):
        r = dict(openings=[opening("w", "window", "window", 2.1, 2.9, 5.6, 7.1)], peaks=[peak(1.9, 3.1, 7.4, 8.6)])
        read = reading(trim=EMPTY, site=SITE, **r)
        read["finish"].update(roof_edge="sloped_band", roof_edge_bottom=py(5.2), roof_edge_color="#667788")
        plan = hd.draw(HOUSE, read)[0]["f1"]
        (p,) = plan["peaks"]
        from neighbourhood import house_slates
        (dormer,) = house_slates.dormers(plan)
        self.assertEqual(p["foot"], dormer["top"])
        self.assertGreater(p["out"], dormer["out"])

    def test_a_home_without_turrets_is_untouched(self):
        r = reading(trim=EMPTY, site=SITE)
        self.assertIs(ht.cleared(r), r)

    def test_a_broken_reading_is_refused(self):
        for bad in (turret(1, 3, 8, 7), turret(3, 1, 8, 10), turret(1, 3, 8, 10, profile="onion")):
            with self.assertRaises(ValueError):
                drawn(turrets=[bad])


class RoundBays(unittest.TestCase):
    def bay(self, **more):
        return dict(left=px(1), right=px(4), side=45, top=py(8), projection_m=0.9, spire_top=None, color="#998877", spire_color="#111111", round=True) | more

    def test_a_round_bay_bows_out_in_a_few_flat_pieces(self):
        plan, _ = drawn(site={**SITE, "angled": [self.bay()]}, openings=[opening("w", "window", "window", 2.1, 2.9, 1, 3)])
        parts = [s for s in hb.segments(plan) if s[3]]
        self.assertTrue(4 <= len(parts) <= 6)
        turned = hb.slants(plan)
        self.assertEqual(len(turned), len(parts))
        out = [t.place(t.length, 0)[1] for t in turned]
        self.assertAlmostEqual(max(out), 90, delta=9)
        self.assertAlmostEqual(out[-1], 0, delta=1)
        for a, b in zip(turned, turned[1:]):
            self.assertAlmostEqual(a.place(a.length, 0)[1], b.place(0, 0)[1], delta=0.01)

    def test_no_window_is_cut_by_the_joints_of_a_round_bay(self):
        rows = [opening(k, "window", "window", a, b, 1, 3) for k, a, b in (("a", 1.2, 1.7), ("b", 1.9, 3.1), ("c", 3.3, 3.8))]
        plan, notes = drawn(site={**SITE, "angled": [self.bay()]}, openings=rows)[0], None
        self.assertEqual(len(plan["openings"]), 3)
        for _, a, _, b, _ in plan["openings"]:
            self.assertTrue(any(s[0] <= a and b <= s[1] for s in hb.segments(plan)))


if __name__ == "__main__":
    unittest.main()
