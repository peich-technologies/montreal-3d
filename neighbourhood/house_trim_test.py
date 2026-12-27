import unittest

from neighbourhood import house_drawing as hd
from neighbourhood import house_trim as ht
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_drawing_test import HOUSE, opening, px, py, reading
from neighbourhood.house_trim import forward

ROW = {"id": "f1", "roof": 1, "a": [8.0, 0.0], "b": [0.0, 0.0], "width": 8.0}
EMPTY = dict(
    roofline=dict(raised=[], piers=[], cap="#dddddd"), projecting=[], covers=[], shops=[], zones=[], bands=[],
    ornaments=[], heads=dict(style="none", color="#ffffff"), guard="pickets", portals=[], glazing=[],
)


def drawn(trim, **parts):
    plans, notes = hd.draw(HOUSE, reading(trim={**EMPTY, **trim}, **parts))
    compile_mesh(ROW, plans["f1"])
    return plans["f1"], notes


def seen(x, y, depth):
    """Pixel where a point in front of the wall appears from the front camera."""
    share = 15 / (15 - depth)
    return px(4 + (x - 4) * share), py(2.4 + (y - 2.4) * share)


class HouseTrimTest(unittest.TestCase):
    def test_perspective_is_undone_for_what_stands_forward(self):
        eye = {"x": 4, "z": 15, "h": 2.4}
        u, v = seen(6, 7, 1.5)
        x, y = forward(eye, u / 50 - hd.MARGIN, (515 - v) / 50, 1.5)
        self.assertAlmostEqual(x, 6)
        self.assertAlmostEqual(y, 7)

    def test_canopy_lands_over_its_balcony(self):
        left, front = seen(2, 6.9, 1.2)
        right, _ = seen(5, 6.9, 1.2)
        balcony = dict(left=px(2), right=px(5), level=py(4), raised_patio=False, front_corners={})
        cover = dict(over="balcony", kind="sloped", left=left, right=right, wall_y=py(7.4), front_y=front,
                     depth_m=1.2, posts=True, color="#eeeeee", post_color="#ffffff")
        plan, _ = drawn(dict(covers=[cover]), balconies=[balcony])
        (c,) = plan["covers"]
        self.assertAlmostEqual(c["left"], 400, delta=2)
        self.assertAlmostEqual(c["y"], 170, delta=2)
        self.assertAlmostEqual(c["rise"], 50, delta=3)
        self.assertEqual(c["floor"], plan["decks"][0][2])

    def test_shop_front_replaces_the_windows_inside_it(self):
        shop = dict(box=[px(1), py(3), px(6), py(0)], pane_width=75, sill=py(0.6), door_left=px(3), door_right=px(4),
                    door_recessed=True, frame="#222222", base="#444444", sign_top=py(3.9), sign_bottom=py(3.1), sign_color="#2244aa")
        parts = [opening("a", "large_window", "window", 1.2, 2.8, 0.6, 2.8), opening("b", "glass_door", "entrance", 6.8, 7.7, 0, 2.2)]
        plan, _ = drawn(dict(shops=[shop]), openings=parts)
        self.assertEqual(sorted(o[0] for o in plan["openings"]), ["glazed", "shop"])
        self.assertEqual(plan["shops"][0]["door"], [500, 600])

    def test_wall_between_the_windows_of_a_shop_front_is_kept(self):
        shop = dict(box=[px(1), py(3), px(7), py(0)], pane_width=75, sill=py(0.6), door_left=px(1), door_right=px(2),
                    door_recessed=False, frame="#222222", base="#444444", sign_top=None, sign_bottom=None, sign_color="#2244aa")
        parts = [
            opening("d", "glass_door", "entrance", 1, 2, 0, 2.8), opening("a", "shop_window", "window", 2.2, 4, 0.6, 2.8),
            opening("b", "shop_window", "window", 5, 7, 0.6, 2.8),
        ]
        plan, _ = drawn(dict(shops=[shop]), openings=parts)
        self.assertEqual(plan["shops"][0]["piers"], [[600, 700, plan["brick"]]])
        zone = dict(box=[px(0), py(3.5), px(8), py(0)], material="panel", color="#334455")
        plan, _ = drawn(dict(shops=[shop], zones=[zone]), openings=parts)
        self.assertEqual(plan["shops"][0]["piers"], [[600, 700, "#334455"]])
        plan, _ = drawn(dict(shops=[{**shop, "door_recessed": True}]), openings=parts)
        self.assertNotIn("piers", plan["shops"][0])

    def test_windows_above_a_low_bay_stay(self):
        parts = [opening("g", "window", "window", 1, 2, 1, 2.4), opening("u", "window", "window", 1, 2, 5, 6.5, floor=2)]
        section = dict(left=px(0.6), right=px(2.6), top=py(3.4), projection_m=0.7, color="#884433")
        plan, notes = drawn(dict(projecting=[section]), openings=parts)
        self.assertEqual(notes["dropped"], [])
        high = min(plan["openings"], key=lambda o: o[2])
        self.assertLess(high[4], plan["bays"][0]["top"])

    def test_projecting_section_never_cuts_a_window(self):
        parts = [opening("a", "window", "window", 2.8, 3.8, 1, 2.5)]
        section = dict(left=px(3), right=px(6), top=py(8), projection_m=0.5, color="#774433")
        plan, notes = drawn(dict(projecting=[section]), openings=parts)
        self.assertEqual(notes["dropped"], [])
        (bay,) = plan["bays"]
        (window,) = plan["openings"]
        self.assertTrue(window[3] <= bay["left"] or bay["left"] <= window[1])

    def test_one_canopy_is_drawn_once_on_a_stepped_front(self):
        house = {**HOUSE, "walls": [["f1", 0.0, 4.0, 0.0], ["f1p1", 4.0, 8.0, -1.0]]}
        cover = dict(over="door", kind="flat", left=px(2.5), right=px(4.9), wall_y=py(3), front_y=py(2.9),
                     depth_m=0.8, posts=False, color="#eeeeee", post_color="#ffffff")
        plans, _ = hd.draw(house, reading(trim={**EMPTY, "covers": [cover]}))
        self.assertEqual(sum(len(p.get("covers", [])) for p in plans.values()), 1)

    def test_pointed_section_takes_its_peak_from_the_roof_line_or_a_cover(self):
        section = dict(left=px(3), right=px(5), top=py(4), projection_m=0.5, color="#804030")
        raised = dict(left=px(3), right=px(5), top=py(8.5), shape="peak")
        cover = dict(over="door", kind="gable", left=px(3), right=px(5), wall_y=py(6), front_y=py(4), depth_m=0.5,
                     posts=False, color="#eeeeee", post_color="#ffffff")
        line = dict(raised=[raised], piers=[], cap="#dddddd")
        for trim, peak in ((dict(roofline=line), 8.5), (dict(covers=[cover]), 6)):
            plan, _ = drawn(dict(projecting=[section], **trim))
            (bay,) = plan["bays"]
            self.assertAlmostEqual((860 - bay["gable"]["top"]) / 100, peak, delta=0.3)
            self.assertAlmostEqual((860 - bay["gable"]["eave"]) / 100, 4, delta=0.2)
            self.assertFalse(plan.get("roofline", {}).get("steps") or plan.get("covers"))

    def test_a_peak_over_a_section_as_high_as_the_roof_belongs_to_the_section(self):
        section = dict(left=px(3), right=px(5), top=py(8), projection_m=1.4, color="#804030")
        line = dict(raised=[dict(left=px(3.1), right=px(4.5), top=py(8.6), shape="peak")], piers=[], cap="#dddddd")
        plan, _ = drawn(dict(projecting=[section], roofline=line))
        (bay,) = plan["bays"]
        self.assertGreater(bay["gable"]["eave"] - bay["gable"]["top"], 40)
        self.assertFalse(plan.get("roofline", {}).get("steps"))

    def test_a_cover_over_a_basement_door_hangs_above_it(self):
        door = opening("b", "solid_door", "entrance", 3, 4, -0.1, 1, 0)
        cover = dict(over="door", kind="gable", left=px(2.8), right=px(4.2), wall_y=py(1.5), front_y=py(1.05), depth_m=0.5,
                     posts=False, color="#eeeeee", post_color="#ffffff")
        plan, _ = drawn(dict(covers=[cover]), openings=[door])
        (made,), (low,) = plan["covers"], plan["openings"]
        self.assertEqual(made["y"], low[2] - 6)
        self.assertNotIn("covers", drawn(dict(covers=[cover]))[0])

    def test_a_balcony_on_a_projecting_section_stands_before_it(self):
        def depth(left, right, **extra):
            section = dict(left=px(2), right=px(6), top=py(8), projection_m=1.5, color="#804030")
            floor = dict(left=px(left), right=px(right), level=py(4), raised_patio=False, front_corners=dict(front=None, left=None, right=None))
            door = opening("d", "glass_door", "entrance", 3.4, 4.4, 4, 6.2, 2)
            plans, _ = hd.draw(HOUSE, {**reading(openings=[door], trim={**EMPTY, "projecting": [section]}), "balconies": [floor]})
            return plans["f1"]["decks"][0][3]

        self.assertAlmostEqual(depth(3, 5), hd.DEPTH + 1.5)
        # One that runs past the section is measured from the wall.
        self.assertAlmostEqual(depth(0.5, 7.5), hd.DEPTH)

    def test_a_cover_on_a_projecting_section_starts_at_its_front(self):
        section = dict(left=px(2), right=px(6), top=py(8), projection_m=0.8, color="#804030")
        def start(left, right, depth=0.5):
            cover = dict(over="door", kind="flat", left=px(left), right=px(right), wall_y=py(2.6), front_y=py(2.5), depth_m=depth,
                         posts=False, color="#eeeeee", post_color="#ffffff")
            plan, _ = drawn(dict(projecting=[section], covers=[cover]))
            return plan["covers"][0].get("start")

        self.assertEqual(start(3, 5), 80)
        # A roof wider than the section hangs on the wall beside it.
        self.assertIsNone(start(1, 7))
        # One that reaches well past the section was measured from the wall beside it too.
        self.assertIsNone(start(3, 5, 1.5))

    def test_slender_piers_over_a_cornice_are_its_finials(self):
        def colours(edge, *widths):
            piers = [dict(x=px(2 + i), width=px(w) - px(0), top=py(8.6)) for i, w in enumerate(widths)]
            told = reading(trim={**EMPTY, "roofline": dict(raised=[], piers=piers, cap="#dddddd")})
            told["finish"] = {**told["finish"], "roof_edge": edge, "roof_edge_color": "#667077"}
            plans, _ = hd.draw(HOUSE, told)
            return [p.get("color") for p in plans["f1"]["roofline"]["piers"]]

        self.assertEqual(colours("bracketed_cornice", 0.3, 0.5, 0.3), ["#667077"] * 3)
        self.assertEqual(colours("bracketed_cornice", 0.5, 0.5, 0.3), [None] * 3)
        self.assertEqual(colours("plain", 0.3, 0.3), [None] * 2)

    def test_a_low_porch_gable_stays_low_when_its_tip_is_measured_at_the_front(self):
        cover = dict(over="door", kind="gable", left=px(2), right=px(6), wall_y=py(3.8), front_y=py(3.4), depth_m=2,
                     posts=False, color="#eeeeee", post_color="#ffffff")
        plan, _ = drawn(dict(covers=[cover]))
        (made,) = plan["covers"]
        self.assertLess(made["rise"], 41)
        self.assertGreater(made["rise"], 25)

    def test_a_roof_gable_read_twice_is_drawn_once_in_the_colour_of_its_cover(self):
        raised = dict(left=px(3.6), right=px(4.4), top=py(8.5), shape="peak")
        cover = dict(over="roof_edge", kind="gable", left=px(3), right=px(5), wall_y=py(8.5), front_y=py(7.2), depth_m=0.5,
                     posts=False, color="#eeeeee", post_color="#ffffff")
        plan, _ = drawn(dict(roofline=dict(raised=[raised], piers=[], cap="#dddddd"), covers=[cover]))
        self.assertFalse(plan.get("covers"))
        (step,) = plan["roofline"]["steps"]
        self.assertAlmostEqual(step["right"] - step["left"], 200, delta=2)
        self.assertEqual(step["color"], "#eeeeee")

    def test_measured_gable_starts_at_its_own_uneven_feet(self):
        raised = dict(left=px(3), right=px(5), top=py(9), shape="peak")
        section = dict(left=px(3.2), right=px(4.8), top=py(8), projection_m=0.5, color="#804030")
        gable = dict(kind="wall_gable", apex=[px(3.8), py(9)], left_foot=[px(3), py(6)], right_foot=[px(5), py(7)],
                     edge="#eeeeee", face="#112233", sure=True)
        line = dict(raised=[raised], piers=[], cap="#dddddd")
        for sections, color in (([section], "#804030"), ([], reading()["finish"]["wall"])):
            plan, _ = drawn(dict(projecting=sections, roofline=line), gables=[gable])
            (bay,) = plan["bays"]
            slopes = bay["gable"]
            self.assertAlmostEqual((860 - slopes["eave"]) / 100, 6, delta=0.2)
            self.assertAlmostEqual((860 - slopes["eaves"][1]) / 100, 7, delta=0.2)
            self.assertAlmostEqual((slopes["peak"] - 200) / 100, 3.8, delta=0.1)
            self.assertEqual(bay["color"], color)
            self.assertEqual(slopes["face"], "#112233")
            self.assertFalse(plan.get("roofline", {}).get("steps"))

    def test_facing_of_a_gable_ends_at_its_feet(self):
        gable = dict(kind="wall_gable", apex=[px(4), py(9)], left_foot=[px(3), py(7)], right_foot=[px(5), py(7)],
                     edge="#eeeeee", face="#e4e4de", sure=True)
        siding = dict(box=[px(3), py(9), px(5), py(7)], material="stucco", color="#e0e0e0")
        for zones, material in (([siding], "stucco"), ([], "siding")):
            plan, _ = drawn(dict(zones=zones), gables=[gable])
            self.assertEqual(plan["bays"][0]["gable"]["material"], material)
            cells = compile_mesh(ROW, plan)["wall"]
            faced = [c for c in cells if c[4] == "#e4e4de"]
            self.assertTrue(faced)
            self.assertGreaterEqual(min(c[2] for c in faced), 6.8)
            self.assertIn(reading()["finish"]["wall"], {c[4] for c in cells if c[3] <= 7.2})

    def test_gable_in_the_colour_of_the_wall_is_of_the_same_brick(self):
        wall = reading()["finish"]["wall"]
        gable = dict(kind="wall_gable", apex=[px(4), py(9)], left_foot=[px(3), py(7)], right_foot=[px(5), py(7)],
                     edge="#eeeeee", face=wall, sure=True)
        plan, _ = drawn({}, gables=[gable])
        self.assertNotIn("face", plan["bays"][0]["gable"])

    def test_pointed_porch_ends_at_its_tip(self):
        porch = dict(door="d", left=300, right=400, top=500, depth_m=1.3, roof="gable", color="#804030")
        feet = dict(apex=[350, 500], left_foot=[295, 540], right_foot=[405, 544], edge="#eeeeee", face="#112233", sure=True)
        base = dict(trim=EMPTY, parts=dict(porches=[porch]))
        (guessed,) = ht.with_porch_gables(base)["parts"]["porches"]
        self.assertEqual(guessed["eave"], 532)
        (measured,) = ht.with_porch_gables({**base, "gables": [{**feet, "kind": "porch"}]})["parts"]["porches"]
        self.assertEqual(measured["eave"], 542)
        wall = ht.with_porch_gables({**base, "gables": [{**feet, "kind": "wall_gable"}]})
        self.assertEqual(wall["parts"]["porches"], [])
        self.assertEqual([s["projection_m"] for s in wall["trim"]["projecting"]], [1.3])

    def test_measured_parapet_stays_on_the_parapet(self):
        raised = dict(left=px(3), right=px(5), top=py(8.5), shape="peak")
        section = dict(left=px(3), right=px(5), top=py(4), projection_m=0.5, color="#804030")
        gable = dict(kind="parapet", apex=[px(4), py(8.5)], left_foot=[px(3), py(8)], right_foot=[px(5), py(8)],
                     edge="#eeeeee", face="#112233", sure=True)
        line = dict(raised=[raised], piers=[], cap="#dddddd")
        plan, _ = drawn(dict(projecting=[section], roofline=line), gables=[gable])
        self.assertNotIn("gable", plan["bays"][0])
        self.assertEqual(len(plan["roofline"]["steps"]), 1)

    def test_a_measured_edge_band_is_drawn_under_a_plain_roof_edge(self):
        # Found on 6765-6769 Christophe-Colomb: the cream edge was measured from top to bottom and lost.
        finish = {**reading()["finish"], "roof_edge_color": "#eeeadb", "roof_edge_bottom": py(7.2)}
        plan, _ = drawn({}, finish=finish)
        l, t, r, _ = plan["wall"]
        self.assertEqual(plan["bands"], [dict(left=l, right=r, top=t, bottom=860 - 720, color="#eeeadb")])
        # A line too thin to be more than the cap, or one that reaches the windows, is left as it is.
        self.assertNotIn("bands", drawn({}, finish={**finish, "roof_edge_bottom": py(7.95)})[0])
        window = opening("w", "window", "window", 3, 4, 6, 7.5, 2)
        self.assertNotIn("bands", drawn({}, finish=finish, openings=[window])[0])

    def test_the_front_of_a_porch_gable_takes_its_measured_colour(self):
        # Found on 5842 Christophe-Colomb: a white gable under a dark roof was drawn dark.
        cover = dict(over="balcony", kind="gable", left=px(3), right=px(5), wall_y=py(6), front_y=py(5), depth_m=1.5,
                     posts=False, color="#6a5654", post_color="#ffffff")
        gable = dict(kind="porch", apex=[px(4), py(6)], left_foot=[px(3), py(5)], right_foot=[px(5), py(5)],
                     edge="#ffffff", face="#d6d3cc", sure=True)
        plan, _ = drawn(dict(covers=[cover]), gables=[gable])
        self.assertEqual(plan["covers"][0]["face"], "#d6d3cc")
        d = compile_mesh(ROW, plan)
        self.assertIn("#d6d3cc", {color for color, _ in d["sheets"]})
        self.assertIn("#6a5654", {color for color, _ in d["sheets"]})

    def test_nothing_is_added_when_nothing_is_reported(self):
        plan, _ = drawn({})
        self.assertFalse({"covers", "bays", "roofline", "zones", "bands", "motifs", "shops", "heads"} & plan.keys())


if __name__ == "__main__":
    unittest.main()
