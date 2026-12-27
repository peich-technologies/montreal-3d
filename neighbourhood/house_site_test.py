import math
import unittest

from neighbourhood import house_blocks, house_drawing as hd, house_site
from neighbourhood.blind_review import compile_mesh
from neighbourhood.block_architect import construct, landing_flight
from neighbourhood.house_drawing_test import HOUSE, opening, platform, px, py, reading
from neighbourhood.house_trim_test import EMPTY, ROW

FLAT = dict(kind="flat", eave_y=None, peak_y=None, peak_x=None, overhang_m=0.4, color="#665544", trim="#ffffff")
BARE = dict(roof=FLAT, angled=[], steps=[], chimneys=[], yard=[])
DOOR = opening("d", "solid_door", "entrance", 3, 3.9, 1, 3.1)
STEPS = [dict(door="d", risers=6, steps_x=px(3.45), landing_left=px(2), landing_right=px(5))]
TOLD = dict(door="d", leaves="front", walls=False, wall_color="#999999", under="solid", under_color="#eeeeee")


def drawn(site, **parts):
    plans, _ = hd.draw(HOUSE, reading(site={**BARE, **site}, trim=EMPTY, **parts))
    return plans["f1"], compile_mesh(ROW, plans["f1"])


class HouseSiteTest(unittest.TestCase):
    def test_street_gable_keeps_the_window_inside_it(self):
        roof = {**FLAT, "kind": "gable_to_street", "eave_y": py(5), "peak_y": py(8), "peak_x": px(4)}
        window = opening("w", "window", "window", 3.5, 4.5, 5.2, 6.4, 2)
        plan, d = drawn(dict(roof=roof), openings=[window])
        self.assertEqual(len(plan["openings"]), 1)
        self.assertAlmostEqual(d["height"], 5, 1)
        area = sum((r - l) * (t - b) for l, r, b, t, *_ in d["wall"])
        self.assertAlmostEqual(area, 8 * 5 + 8 * 3 / 2 - 1.2, delta=0.4)

    def test_hip_roof_ends_the_wall_at_its_eave(self):
        plan, d = drawn(dict(roof={**FLAT, "kind": "hip", "eave_y": py(4), "peak_y": py(5.5)}))
        self.assertAlmostEqual(d["height"], 4, 1)
        # The ridge stands behind the wall, so it is higher than it looks from 15 m away.
        self.assertAlmostEqual(d["pitched"]["rise"], 2.4 + 3.1 * 20 / 15 - 4, 1)

    def test_angled_bay_turns_its_side_windows_with_the_wall(self):
        bay = dict(left=px(2), right=px(5), side=50 * 0.8, top=py(8), projection_m=0.8, spire_top=py(9.4), color="#774433", spire_color="#333333")
        parts = [opening("m", "window", "window", 3.1, 3.9, 3, 4.5), opening("s", "window", "window", 4.35, 4.75, 3, 4.5)]
        plan, d = drawn(dict(angled=[bay]), openings=parts)
        self.assertEqual(len(plan["openings"]), 2)
        self.assertEqual(len({round(w[7], 2) for w in d["wall"] if len(w) > 7}), 2)
        turned = [b for b in d["boxes"] if len(b) > 8]
        self.assertTrue(turned and all(b[8] > 0 for b in turned))
        self.assertTrue(all(0 < b[2] < 1 for b in turned), [b[2] for b in turned])
        self.assertGreater(max(y for _, p in d["sheets"] for _, y, _ in p), 9)

    def test_a_side_window_seen_edge_on_gets_the_width_it_has_on_its_own_wall(self):
        bay = dict(left=px(0.2), right=px(3.2), side=50 * 0.8, top=py(8), projection_m=0.9, spire_top=None, color="#774433", spire_color="#333333")
        parts = [opening("f", "window", "window", 0.5, 0.64, 3, 4.5), opening("m", "window", "window", 1.2, 2.2, 3, 4.5)]
        widths = []
        for x in (0, 6):
            house = {**HOUSE, "views": {k: {**v, "x": v["x"] + x} for k, v in HOUSE["views"].items()}}
            plans, notes = hd.draw(house, reading(site={**BARE, "angled": [bay]}, trim=EMPTY, openings=parts))
            self.assertEqual(notes["dropped"], [])
            o = min(plans["f1"]["openings"], key=lambda o: o[1])
            widths.append(o[3] - o[1])
        self.assertGreater(widths[0], 16)
        self.assertGreater(widths[1], 1.8 * widths[0])

    def test_two_doors_on_one_landing_keep_the_side_steps_at_both_ends(self):
        doors = [opening(k, "solid_door", "entrance", x, x + 0.9, 1, 3.1) for k, x in (("l", 2.5), ("r", 4.5))]
        steps = [dict(door=k, risers=6, steps_x=px(x), landing_left=px(2), landing_right=px(6)) for k, x in (("l", 1.8), ("r", 6.2))]
        told = [{**TOLD, "door": "l", "leaves": "left"}, {**TOLD, "door": "r", "leaves": "right"}]
        plan, _ = drawn(dict(steps=told), openings=doors, entrance_steps=steps)
        low = [d for d in plan["decks"] if d[4] == "low"]
        self.assertEqual(plan["stepSides"], ["left", "right"])
        self.assertEqual(len(low), 2)
        self.assertEqual(low[0][1], low[1][0])

    def test_side_steps_leave_the_landing_along_the_wall(self):
        _, front = drawn(dict(steps=[TOLD]), openings=[DOOR], entrance_steps=STEPS)
        plan, d = drawn(dict(steps=[{**TOLD, "leaves": "left"}]), openings=[DOOR], entrance_steps=STEPS)
        self.assertEqual(plan["stepSides"], ["left"])
        landing = min(x for x in plan["decks"][0][:2])
        treads = [b for b in construct(plan, 8)["boxes"] if b[6] == "#c7bcaa"]
        self.assertTrue(treads and all(8 / 2 - b[0] + 4 for b in treads))
        self.assertLess(min(b[0] - b[3] / 2 for b in d["boxes"] if b[6] == "#c7bcaa"), (landing - 200) / 100 - 4)
        self.assertNotEqual(front["path"], None)
        self.assertLess(d["boxes"][d["path"]][0], front["boxes"][front["path"]][0])
        self.assertLess(max(abs(b[0]) for b in d["boxes"]), 8)

    def test_lattice_fills_under_the_landing(self):
        plan, d = drawn(dict(steps=[{**TOLD, "under": "lattice", "under_color": "#fafafa"}]), openings=[DOOR], entrance_steps=STEPS)
        self.assertEqual(plan["skirt"]["style"], "lattice")
        slats = [r for r in d["rods"] if r[3] == "#fafafa"]
        self.assertGreater(len(slats), 20)
        self.assertTrue(all(-0.01 <= p[1] <= 1.01 for r in slats for p in r[:2]))

    def test_turning_stair_has_a_level_square_landing(self):
        for turn, foot in (([500, 500, 100], [500, 860, 300]), ([-100, 500, 100], [-100, 860, 300])):
            rows = landing_flight([18, 90, [[200, 500, 100], turn, foot]])
            heights = [r[0][1] for r in rows]
            self.assertEqual(heights, sorted(heights, reverse=True))
            self.assertAlmostEqual(heights[-1], 0)
            flat = [i for i in range(1, len(rows)) if math.isclose(heights[i], heights[i - 1])]
            self.assertEqual(len(flat), 2)
            for a, b in rows:
                self.assertAlmostEqual(math.dist(a, b), 0.9 if abs(a[0] - b[0]) < 1e-6 or abs(a[2] - b[2]) < 1e-6 else 0.9 * 2**0.5, 5)

    def test_turning_stair_replaces_the_curved_one(self):
        stair = dict(level=py(3), head_x=px(5), foot_x=px(7), shape="turning", foot_direction="toward_street")
        plan, _ = drawn({}, balconies=[platform(2, 5, 3, 1.2)], upper_stairs=[stair])
        self.assertIn("landingFlight", plan)
        self.assertEqual(plan["access"], "right")

    def test_fence_is_moved_from_the_photo_to_the_sidewalk(self):
        fence = dict(kind="iron_fence", left=px(1), right=px(7), height_m=1.1, from_wall_m=5, color="#222222")
        plan, d = drawn(dict(yard=[fence]))
        (part,) = plan["yard"]
        # Seen from 15 m, something 5 m ahead looks half as large again.
        self.assertAlmostEqual(part["right"] - part["left"], 400, delta=3)
        self.assertEqual(d["yard"][0][0], "iron_fence")

    def test_tower_is_not_drawn_twice(self):
        bay = dict(left=px(2), right=px(5), side=40, top=py(8), projection_m=0.8, spire_top=py(9.4), color="#774433", spire_color="#333333")
        step = dict(left=px(2.2), right=px(4.8), top=py(9.4), shape="peak")
        trim = {**EMPTY, "roofline": dict(raised=[step], piers=[], cap="#dddddd")}
        plans, _ = hd.draw(HOUSE, reading(site={**BARE, "angled": [bay]}, trim=trim))
        self.assertNotIn("roofline", plans["f1"])

    def test_a_small_angled_entrance_does_not_replace_the_section_it_stands_on(self):
        # Found on 6240-6260 Christophe-Colomb: the taller middle of the block was gone.
        block = dict(left=px(2), right=px(7), top=py(9), projection_m=1.8, color="#774d45")
        entrance = dict(left=px(3.5), right=px(5.5), side=20, top=py(3), projection_m=0.7, spire_top=None, color="#774d45", spire_color="#333333")
        site = {**BARE, "angled": [entrance]}
        self.assertEqual(house_site.angled(site, {**EMPTY, "projecting": [block]}, py(0))["projecting"], [block])
        same = {**block, "right": px(5.6), "left": px(3.4), "top": py(3.2)}
        self.assertEqual(house_site.angled(site, {**EMPTY, "projecting": [same]}, py(0))["projecting"], [entrance])

    def test_a_dormer_read_in_a_wall_gable_is_that_gable(self):
        # Found on 6665 Christophe-Colomb: a second roof stood behind the gable.
        roof = {**FLAT, "kind": "hip", "eave_y": py(5), "peak_y": py(8)}
        gable = dict(kind="wall_gable", apex=[px(3), py(8)], left_foot=[px(1), py(5)], right_foot=[px(5), py(5)],
                     edge="#eeeeee", face="#e4e4de", sure=True)
        dormers = [dict(x=px(x), width=60, top=py(7), bottom=py(5.6), color="#eeeeee") for x in (3, 6.5)]
        parts = dict(arches=[], pilasters=[], columns=[], fins=[], porches=[], signs=[], dormers=dormers, corner_stones=dict(left=False, right=False, color="#fff"))
        plan, _ = drawn(dict(roof=roof), gables=[gable], parts=parts)
        self.assertEqual([d["x"] for d in plan["dormers"]], [850])

    def test_a_pitched_roof_stands_over_a_front_with_a_narrow_strip_beside_it(self):
        # Found on 6664 Christophe-Colomb: 60 cm of mapped wall beside the front made its roof flat.
        house = {**HOUSE, "walls": [["f0", 0.0, 0.6, -2.0], ["f1", 0.6, 8.0, 0.0]]}
        roof = {**FLAT, "kind": "hip", "eave_y": py(4), "peak_y": py(5.5)}
        plans, _ = hd.draw(house, reading(site={**BARE, "roof": roof}, trim=EMPTY))
        self.assertIn("roof", plans["f1"])
        self.assertNotIn("roof", plans["f0"])
        self.assertEqual(plans["f0"]["wall"][1], plans["f1"]["wall"][1])
        halves = {**HOUSE, "walls": [["f0", 0.0, 3.0, -2.0], ["f1", 3.0, 8.0, 0.0]]}
        plans, _ = hd.draw(halves, reading(site={**BARE, "roof": roof}, trim=EMPTY))
        self.assertNotIn("roof", plans["f1"])

    def test_a_section_stands_on_a_front_with_strips_unless_a_strip_is_the_same_section(self):
        # Found on 5855 Christophe-Colomb, and on 5874-5878, where the map draws part of the bay as a strip.
        section = dict(left=px(5), right=px(7.2), top=py(8), projection_m=1.3, color="#774433")
        trim = {**EMPTY, "projecting": [section]}
        for left, right, out, count in ((0.0, 0.6, 1.5, 1), (0.0, 0.6, -1.5, 1), (7.0, 8.0, -1.5, 1), (7.0, 8.0, 1.5, 0)):
            main = ["f1", 0.6, 8.0, 0.0] if left == 0 else ["f1", 0.0, 7.0, 0.0]
            strip = ["f0", left, right, out]
            walls = [strip, main] if left == 0 else [main, strip]
            plans, _ = hd.draw({**HOUSE, "walls": walls}, reading(site=BARE, trim=trim))
            self.assertEqual(len(plans["f1"].get("bays", [])), count, strip)
            self.assertNotIn("bays", plans["f0"])

    def test_nothing_changes_for_a_plain_house(self):
        plan, d = drawn({})
        self.assertFalse({"roof", "gable", "yard", "chimneys", "skirt", "stepSides"} & plan.keys())
        self.assertFalse({"sheets", "yard", "pitched"} & d.keys())
        self.assertEqual(house_blocks.outside(plan, []), {"surface": 0})


if __name__ == "__main__":
    unittest.main()
