import math
import unittest

from neighbourhood import house_drawing as hd
from neighbourhood.block_architect import construct
from neighbourhood.house_review import cut

HOUSE = {
    "origin": -4.0,
    "width": 8.0,
    "height": 8.0,
    "scale": 50,
    "walls": [["f1", 0.0, 8.0, 0.0]],
    "views": {
        "front": {"x": 0.0, "z": 15.0, "h": 2.4},
        "left": {"x": -9.0, "z": 15.0, "h": 2.4},
        "right": {"x": 9.0, "z": 15.0, "h": 2.4},
    },
}


def px(x):
    return (x + hd.MARGIN) * 50


def py(y):
    return 515 - y * 50


def opening(key, kind, role, x0, x1, y0, y1, floor=1):
    box = [px(x0), py(y1), px(x1), py(y0)]
    return dict(id=key, floor=floor, kind=kind, role=role, box=box, seen="clear")


def reading(**changes):
    base = {
        "edges": {"left": px(0), "right": px(8), "roof": py(8), "ground": py(0)},
        "openings": [],
        "balconies": [],
        "entrance_steps": [],
        "upper_stairs": [],
        "finish": dict(
            wall="#884433", lower_wall=None, lower_wall_top=None, foundation=None, foundation_top=None, trim="#ffffff",
            railing="#222222", door="#ffffff", stone_lintels=True, garage=None,
            roof_edge="plain", roof_edge_color="#444444", roof_edge_bottom=None, open_steps=False, balcony_posts=False,
        ),
        "hidden": "",
    }
    return {**base, **changes}


def platform(x0, x1, level, depth, patio=False):
    corners = {
        name: [px(x + (x - eye["x"] - 4) * depth / (15 - depth)) for x in (x0, x1)]
        for name, eye in HOUSE["views"].items()
    }
    return dict(left=px(x0), right=px(x1), level=py(level), raised_patio=patio, front_corners=corners)


class HouseDrawingTest(unittest.TestCase):
    def test_stairs_land_before_the_road(self):
        stair = dict(head_x=px(4), level=py(3.2), foot_x=px(7), shape="straight", foot_direction="right")
        deck = platform(2, 5, 3.2, 1.2)
        for curb, foot in ((None, 395), (3.1, 270)):
            plans, _ = hd.draw({**HOUSE, "curb": curb}, reading(balconies=[deck], upper_stairs=[stair]))
            self.assertEqual(plans["f1"]["flight"][2][-1][2], foot)

    def test_a_stair_drawn_next_door_leaves_this_balcony_open_towards_it(self):
        stair = dict(head_x=px(0.2), level=py(3.2), foot_x=px(0), shape="straight", foot_direction="toward_street")
        read = reading(balconies=[platform(0.6, 4, 3.2, 1.2)], upper_stairs=[stair])
        plan = hd.draw({**HOUSE, "yields": {0: "left"}}, read)[0]["f1"]
        self.assertNotIn("flight", plan)
        self.assertEqual((plan["access"], plan["accessDeck"][0]), ("left", 200))
        self.assertIsNone(construct(plan, 8.0)["flight"])
        self.assertIn("flight", hd.draw(HOUSE, read)[0]["f1"])

    def test_a_step_in_the_map_that_a_window_straddles_is_no_step(self):
        # Found on 6545 Christophe-Colomb, where a column of wide windows crosses the joint.
        def house(*strip, main=(0.0, 7.0, 0.0), **more):
            return {**HOUSE, "walls": [["f1", *main], ["f2", *strip]], **more}

        wide = reading(openings=[opening("w", "window", "window", 6, 7.8, 1, 2.2)])
        narrow = reading(openings=[opening("w", "window", "window", 5, 6.8, 1, 2.2)])
        self.assertTrue(hd.one_front(house(7.0, 8.0, -1.5), wide))
        self.assertFalse(hd.one_front(house(7.0, 8.0, -1.5), narrow))
        # A wide part may stand back even where its joint lies a little off, and so may one the photos measured.
        self.assertFalse(hd.one_front(house(6.5, 8.0, -1.5, main=(0.0, 6.5, 0.0)), wide))
        self.assertFalse(hd.one_front(house(7.0, 8.0, -1.5, measured={"f2": {}}), wide))
        # No door is as wide as the wall it stands in. Found on 5809-5813 De Lorimier and 1279-1283 Beaubien Est.
        filled = reading(openings=[opening("d", "glass_door", "entrance", 7.1, 7.95, 0, 2.1)])
        self.assertTrue(hd.one_front(house(7.0, 8.0, -1.4), filled))
        self.assertFalse(hd.one_front(house(6.8, 8.0, -1.4, main=(0.0, 6.8, 0.0)), filled))
        # A strip that stands forward may be a small porch around its door.
        self.assertFalse(hd.one_front(house(7.0, 8.0, 0.6), filled))
        # Far before the front, the strip may be anything.
        self.assertFalse(hd.one_front(house(7.0, 8.0, 3.0), wide))
        # A balcony cannot run into a wall that stands before it, but it may run past one set back.
        rail = reading(balconies=[platform(5, 7.8, 3.2, 1.2)])
        self.assertTrue(hd.one_front(house(7.0, 8.0, 1.4), rail))
        self.assertFalse(hd.one_front(house(7.0, 8.0, -1.4), rail))

    def test_a_landing_on_a_recessed_wall_leaves_the_next_walls_balcony_in_place(self):
        house = {**HOUSE, "walls": [["entry", 0, 2.5, -0.65], ["f1", 2.5, 8, 0]]}
        doors = [opening("a", "glass_door", "entrance", .9, 1.9, 1.5, 3.6),
                 opening("b", "sliding_door", "balcony", 3.1, 4.8, 1.5, 3.6)]
        steps = [dict(door="a", risers=9, steps_x=px(1.4), landing_left=px(.6), landing_right=px(2.1))]
        patio = platform(2.9, 5, 1.5, .5, patio=True)
        plans, notes = hd.draw(house, reading(openings=doors, entrance_steps=steps, balconies=[patio]))
        self.assertEqual(notes["dropped"], [])
        self.assertEqual([d[4] for d in plans["entry"]["decks"]], ["low"])
        self.assertEqual([d[4] for d in plans["f1"]["decks"]], ["plain"])

    def test_visible_unrailed_steps_keep_their_open_sides(self):
        from neighbourhood.house_craft_fit_test import detail

        for count, style, sure, bare in [(3, "none", True, True), (3, "plain", True, False),
                                          (3, "none", False, False), (6, "none", True, False)]:
            door = opening("d", "glass_door", "entrance", 3.5, 4.5, .17 * count, 2.1 + .17 * count)
            steps = [dict(door="d", risers=count, steps_x=px(4), landing_left=px(3), landing_right=px(5))]
            close = {"d": dict(door="d", kind="steps", left=px(3), right=px(5), risers=count, sure=sure)}
            seen = detail(openings=[])
            seen["ironwork"]["style"] = style
            plan = hd.draw(HOUSE, reading(openings=[door], entrance_steps=steps, steps=close, detail=seen))[0]["f1"]
            self.assertEqual((plan["railFree"], plan["unrailedSteps"]), (bare, bare))
            self.assertEqual(plan["approaches"][0][2], count)

    def test_steps_wider_than_usual_count_when_the_reader_is_sure(self):
        # Found on 6450 Christophe-Colomb, whose steps are 5.6 m wide.
        door = opening("d", "double_door", "entrance", 3.4, 4.6, 1.5, 3.7)
        steps = [dict(door="d", risers=9, steps_x=px(4), landing_left=px(2), landing_right=px(6))]
        for sure, width in ((True, 430), (False, 114)):
            close = {"d": dict(door="d", kind="steps", left=px(1.4), right=px(6.6), risers=9, sure=sure)}
            plan = hd.draw(HOUSE, reading(openings=[door], entrance_steps=steps, steps=close))[0]["f1"]
            self.assertGreaterEqual(plan["approaches"][0][1], width)
            self.assertEqual(plan["approaches"][0][1] > 200, sure)

    def test_an_upper_door_half_hidden_by_a_parapet_shows_its_glass(self):
        # Found on 6979-6981 Christophe-Colomb, where a parapet hides the foot of the terrace doors.
        for kind, name in (("glass_door", "sash"), ("sliding_door", "pair")):
            door = opening("t", kind, "balcony", 3, 4, 6.4, 7.3, 3)
            plans, notes = hd.draw(HOUSE, reading(openings=[door]))
            self.assertEqual((plans["f1"]["openings"], notes["dropped"]), ([[name, 500, 130, 600, 220]], []))
        # Over a balcony the door goes down to it, and an entrance has to be a door.
        deck = platform(2, 5, 5.6, 1.2)
        plans, _ = hd.draw(HOUSE, reading(openings=[opening("t", "glass_door", "balcony", 3, 4, 6.4, 7.3, 3)], balconies=[deck]))
        self.assertEqual(plans["f1"]["openings"], [["glazed", 500, 130, 600, 300]])
        _, notes = hd.draw(HOUSE, reading(openings=[opening("t", "glass_door", "entrance", 3, 4, 6.4, 7.3, 3)]))
        self.assertEqual(notes["dropped"], ["t"])

    def test_two_doors_on_one_landing_stand_on_the_same_floor(self):
        # Found on 7094-7102 Christophe-Colomb, whose second door is read down to its glass only.
        doors = [opening("a", "glass_door", "entrance", 3, 3.9, 0.8, 2.9), opening("b", "glass_door", "entrance", 4.4, 5.2, 1.4, 2.9)]
        step = dict(risers=5, steps_x=px(4), landing_left=px(2), landing_right=px(6))
        plan = hd.draw(HOUSE, reading(openings=doors, entrance_steps=[{**step, "door": d} for d in "ab"]))[0]["f1"]
        self.assertEqual({o[4] for o in plan["openings"]}, {780})
        self.assertEqual(len([d for d in plan["decks"] if d[4] == "low"]), 1)
        apart = [{**step, "door": "a", "landing_right": px(4)}, {**step, "door": "b", "landing_left": px(4.2)}]
        plan = hd.draw(HOUSE, reading(openings=doors, entrance_steps=apart))[0]["f1"]
        self.assertEqual({o[4] for o in plan["openings"]}, {780, 720})

    def test_ends_set_on_the_marks_of_the_map_are_noted_when_leaves_hide_the_front(self):
        # Found on 6973 Christophe-Colomb, where scaffolding hides the ends and the reader takes the ticks of the map.
        def marked(clear, right=8.0):
            views = {**HOUSE["views"], "front": {**HOUSE["views"]["front"], **({} if clear is None else {"clear": clear})}}
            read = reading()
            read["edges"] = {**read["edges"], "right": px(right)}
            return hd.draw({**HOUSE, "views": views}, read)[1]["marked"]

        self.assertTrue(marked(0.3))
        self.assertFalse(marked(0.6) or marked(None) or marked(0.3, 8.1))

    def test_a_door_inside_a_garage_door_stays_inside_it(self):
        # Found on 5633-5635 Christophe-Colomb.
        garage = opening("g", "garage", "garage", 2, 5, 0, 3)
        door = opening("d", "glass_door", "entrance", 2.4, 3.3, 0, 2.1)
        plans, notes = hd.draw(HOUSE, reading(openings=[garage, door]))
        self.assertEqual([o[:4:2] + [o[3]] for o in plans["f1"]["openings"]], [["garage", 560, 700]])
        self.assertEqual(plans["f1"]["wickets"], [[440, 650, 530, 860]])
        self.assertEqual(notes["dropped"], [])
        plain = construct({**plans["f1"], "wickets": []}, 8.0)
        self.assertGreater(len(construct(plans["f1"], 8.0)["boxes"]), len(plain["boxes"]))

    def test_a_front_far_from_the_mapped_width_keeps_the_photo_size_and_says_how_far(self):
        narrow = reading(openings=[opening("w", "window", "window", 1, 2, 1, 2.2)])
        narrow["edges"] = {**narrow["edges"], "right": px(5)}
        plans, notes = hd.draw(HOUSE, narrow)
        self.assertAlmostEqual(notes["stretch"], 1.6)
        self.assertEqual(plans["f1"]["openings"][0][1:4:2], [300, 400])

    def test_photo_decides_the_height_under_a_shared_roof(self):
        low = reading(openings=[opening("w", "window", "window", 1, 2, 1, 2.2)])
        low["edges"] = {**low["edges"], "roof": py(4)}
        plans, _ = hd.draw({**HOUSE, "height": 12.0}, low)
        self.assertEqual(plans["f1"]["wall"][1], 460)

    def test_flat_front_covers_the_mapped_steps(self):
        house = {**HOUSE, "origin": -3.0, "walls": [["f1p1", 0.0, 3.0, -2.0], ["f1", 3.0, 8.0, 0.0]]}
        main = dict(id="f1", a=[5.0, 0.0], b=[0.0, 0.0], width=5.0)
        house["origin"] = -5.5
        step = dict(id="f1p1", parent="f1", a=[0.0, -2.0], b=[-3.0, -2.0], width=3.0)
        flat, front, hidden = hd.flattened(house, [main, step])
        self.assertEqual(flat["walls"], [["f1", 0.0, 8.0, 0.0]])
        self.assertEqual((front["a"], front["b"], front["width"]), ([5.0, 0.0], [-3.0, 0.0], 8.0))
        self.assertEqual(hidden, [step])

    def test_stair_leaves_the_balcony_it_touches(self):
        decks = [platform(0.5, 3, 3.2, 1.2), platform(4.5, 7, 3.2, 1.2)]
        stair = dict(head_x=px(6.8), level=py(3.2), foot_x=px(9), shape="straight", foot_direction="right")
        plans, _ = hd.draw(HOUSE, reading(balconies=decks, upper_stairs=[stair]))
        access = next(d for d in plans["f1"]["decks"] if d[4] == "access")
        self.assertGreater(access[0], 600)

    def test_a_stair_to_a_door_beside_the_balcony_lands_at_that_door(self):
        doors = [opening("u", "solid_door", "entrance", 1, 2, 3, 5.1, floor=2), opening("e", "solid_door", "entrance", 5, 6, 0, 2.1)]
        stair = dict(level=py(3), head_x=px(1.5), foot_x=px(1), shape="straight", foot_direction="toward_street")
        plans, _ = hd.draw(HOUSE, reading(openings=doors, balconies=[platform(2.3, 6, 3, 1.2)], upper_stairs=[stair]))
        landing = plans["f1"]["accessDeck"]
        self.assertAlmostEqual(landing[0], 300, delta=2)
        self.assertAlmostEqual(plans["f1"]["flight"][2][0][0], 350, delta=5)

    def test_railing_on_the_wall_is_not_a_balcony(self):
        door = opening("d", "sliding_door", "balcony", 2, 4, 3.2, 5.4, 2)
        plans, _ = hd.draw(HOUSE, reading(openings=[door], balconies=[platform(1.8, 4.2, 3.2, 0.05)]))
        self.assertEqual(plans["f1"]["decks"][0][3], hd.FLUSH)

    def test_opening_past_the_end_of_its_wall_moves_instead_of_being_cut(self):
        kept, dropped = hd.fitted([("a", ["slider", 60, 300, 260, 500])], [100, 0, 600, 860])
        self.assertEqual((kept[0][1][1:4:2], dropped), ([104, 304], []))

    def test_sunken_garage_keeps_its_floor_below_the_yard(self):
        garage = opening("g", "garage", "garage", 1, 3.4, -0.6, 1.4)
        plans, _ = hd.draw(HOUSE, reading(openings=[garage]))
        (left, right, floor), = plans["f1"]["garageFloors"]
        self.assertEqual(floor, 60)
        self.assertEqual(plans["f1"]["openings"][0][4], 860)
        self.assertEqual((left, right), tuple(plans["f1"]["openings"][0][1:4:2]))

    def test_a_basement_window_under_the_yard_line_moves_up_whole(self):
        plans, info = hd.draw(HOUSE, reading(openings=[opening("b", "window", "window", 1, 2, -0.3, 0.2, 0)]))
        self.assertEqual((plans["f1"]["openings"], info["dropped"]), ([["sash", 300, 806, 400, 856]], []))

    def test_a_glass_door_in_a_well_shows_the_part_above_the_yard(self):
        deep = lambda kind: hd.draw(HOUSE, reading(openings=[opening("b", kind, "entrance", 1, 2, -1.3, 0.8, 0)]))
        plans, info = deep("glass_door")
        self.assertEqual((plans["f1"]["openings"], info["dropped"]), ([["sash", 300, 780, 400, 856]], []))
        self.assertEqual(deep("solid_door")[1]["dropped"], ["b"])

    def test_a_low_basement_door_that_stands_on_the_ground_stays_a_door(self):
        for kind, name in (("glass_door", "glazed"), ("solid_door", "small")):
            low = opening("b", kind, "entrance", 1, 2, -0.1, 1, 0)
            plans, info = hd.draw(HOUSE, reading(openings=[low]))
            self.assertEqual((plans["f1"]["openings"], info["dropped"]), ([[name, 300, 710, 400, 860]], []))
            # It stays below the window over it, and gives way where that leaves too little.
            for sill, head in ((1.45, 730), (1.2, None)):
                over = opening("w", "window", "window", 1, 2, sill, 3)
                plans, _ = hd.draw(HOUSE, reading(openings=[low, over]))
                doors = [o[2] for o in plans["f1"]["openings"] if o[0] == name]
                self.assertEqual(doors, [head] if head else [])
        # A sliver of glass is a window.
        plans, _ = hd.draw(HOUSE, reading(openings=[opening("b", "glass_door", "unsure", 1, 1.4, -0.1, 1, 0)]))
        self.assertEqual(plans["f1"]["openings"][0][0], "sash")

    def test_a_basement_door_stands_on_the_ground_of_a_home_below_its_street(self):
        self.assertEqual(hd.low_door(760, 930, 0, 930), 710)
        self.assertIsNone(hd.low_door(760, 930, 0, 860))

    def test_measured_size_reaches_the_drawing(self):
        plans, _ = hd.draw(HOUSE, reading(openings=[opening("a", "window", "window", 1, 1.7, 1, 2.8)]))
        self.assertEqual(plans["f1"]["openings"], [["sash", 300, 580, 370, 760]])

    def test_visible_edges_correct_the_map_offset(self):
        shifted = reading(openings=[opening("a", "window", "window", 2, 3, 1, 2)])
        shifted["edges"].update(left=px(1), right=px(9))
        plans, info = hd.draw(HOUSE, shifted)
        self.assertAlmostEqual(info["shift"], 1)
        self.assertEqual(plans["f1"]["openings"][0][1], 300)

    def test_balcony_depth_comes_from_the_shift_between_photos(self):
        for d in (0.9, 1.8):
            _, info = hd.draw(HOUSE, reading(balconies=[platform(2, 5, 3, d)]))
            self.assertAlmostEqual(info["depths"][0], d, places=1)

    def test_ground_floor_balcony_door_gets_no_public_steps(self):
        r = reading(
            openings=[
                opening("patio", "sliding_door", "balcony", 1, 2.5, 0.9, 3),
                opening("main", "glass_door", "entrance", 4, 5, 0.9, 3),
            ],
            balconies=[platform(0.8, 2.8, 0.9, 1.2, patio=True)],
            entrance_steps=[dict(door="main", risers=5, steps_x=None, landing_left=None, landing_right=None)],
        )
        plan = hd.draw(HOUSE, r)[0]["f1"]
        self.assertEqual([a[0] for a in plan["approaches"]], [650])
        self.assertEqual([d[4] for d in plan["decks"]], ["plain", "low"])
        self.assertEqual(len(hd.upper_balconies(plan)["decks"]), 1)
        construct(plan, 8)

    def test_entrance_landing_above_a_garage_is_not_an_upper_balcony(self):
        r = reading(
            openings=[opening("d", "glass_door", "entrance", 3, 4, 2.5, 4.6)],
            balconies=[platform(2, 5, 2.5, 1.2)],
            entrance_steps=[dict(door="d", risers=6, steps_x=px(4.4), landing_left=None, landing_right=None)],
        )
        plan = hd.draw(HOUSE, r)[0]["f1"]
        self.assertEqual([d[4] for d in plan["decks"]], ["low"])
        self.assertEqual(plan["approaches"][0][0], 640)
        # Six risers cannot climb 2.5 m, so the height decides.
        self.assertEqual(plan["approaches"][0][2], 14)

    def test_stone_ground_floor_leaves_openings_clear(self):
        r = reading(openings=[opening("a", "window", "window", 1, 2, 1, 2.5)])
        r["finish"].update(lower_wall="#999999", lower_wall_top=py(3), roof_edge="sloped_band")
        plan = hd.draw(HOUSE, r)[0]["f1"]
        area = sum(d[2] * d[3] for d in plan["details"])
        self.assertAlmostEqual(area / 1e4, 8 * 3 - 1.5, places=1)
        self.assertEqual(len(plan["eaves"]), 1)
        construct(plan, 8)

    def test_house_wider_than_its_mapped_wall_grows_into_free_space(self):
        house = {**HOUSE, "width": 5.0, "walls": [["f1", 0.0, 5.0, 0.0]], "room": [0, 4]}
        r = reading(openings=[opening("a", "window", "window", 6, 7, 1, 2.5)])
        plans, info = hd.draw(house, r)
        self.assertEqual(plans["f1"]["wall"][2], 1000)
        self.assertEqual(plans["f1"]["openings"][0][1], 800)
        row = {"id": "f1", "a": [5, 0], "b": [0, 0], "width": 5.0}
        self.assertEqual(hd.extended(row, info["extended"])["a"], [8, 0])

    def test_neighbours_share_the_yard_level(self):
        sunk = reading(openings=[opening("g", "garage", "garage", 1, 3.5, 0, 2)])
        sunk["edges"]["ground"] = py(-1)
        house = {**HOUSE, "size": [650, 515 + 35]}
        level = hd.street_level({"a": house, "b": house}, {"a": reading(), "b": sunk})
        self.assertAlmostEqual(level, 0)
        self.assertEqual(hd.draw(house, sunk, level)[0]["f1"]["wall"][1], 60)

    def test_a_home_entered_at_ground_level_stands_on_its_own_ground(self):
        house = {**HOUSE, "size": [650, 515 + 35]}
        door = opening("d", "glass_door", "entrance", 3, 4, 1.2, 3.3)
        window = opening("w", "window", "window", 5, 6, 2, 3.3)

        def foot(risers, *more):
            steps = [dict(door="d", risers=risers, steps_x=None, landing_left=None, landing_right=None)]
            plan = hd.draw(house, reading(openings=[door, window, *more], entrance_steps=steps), 0)[0]["f1"]
            return plan["openings"][0][4], plan["wall"][1], len(plan["decks"])

        self.assertEqual(foot(0), (860, 180, 0))
        self.assertEqual(foot(6)[1], 60)
        self.assertEqual(foot(0, opening("b", "window", "window", 6.5, 7.2, 0.3, 0.9, 0))[1], 60)

    def test_overlapping_marks_are_separated_and_the_door_keeps_its_place(self):
        r = reading(
            openings=[
                opening("w", "window", "window", 1, 2.1, 4, 5.5, 2),
                opening("d", "solid_door", "balcony", 2, 2.9, 3.3, 5.5, 2),
            ]
        )
        plan = hd.draw(HOUSE, r)[0]["f1"]
        door, window = (next(o for o in plan["openings"] if o[0] == k) for k in ("small", "sash"))
        self.assertEqual(door[1], 400)
        self.assertLess(window[3], 400)

    def test_outside_stair_connects_landing_to_ground(self):
        r = reading(
            openings=[opening("d", "glass_door", "entrance", 3, 3.9, 3.2, 5.4, 2)],
            balconies=[platform(2, 5, 3.2, 1.2)],
            upper_stairs=[
                dict(head_x=px(2.2), level=py(3.2), foot_x=px(0.5), shape="curved", foot_direction="left")
            ],
        )
        plan = hd.draw(HOUSE, r)[0]["f1"]
        self.assertEqual(plan["decks"][0][4], "access")
        x, y, z = plan["flight"][2][-1]
        # The foot is seen at 0.5 m, by a camera at 4 m that stands 15 m from the wall.
        self.assertEqual(y, 860)
        self.assertAlmostEqual((x - 200) / 100, 4 - 3.5 * (1 - z / 100 / 15))
        construct(plan, 8)

    def test_steps_stand_before_the_projecting_section_that_holds_the_door(self):
        plan = dict(
            wall=[200, 60, 1000, 860], openings=[["glazed", 500, 600, 600, 800]],
            bays=[dict(left=400, right=700, top=100, projection=150, color="#884433")],
            decks=[[470, 630, 800, 1.05, "low"]], approaches=[[550, 114, 3]],
        )
        hd.meet_doors(plan, 460, {})
        self.assertEqual(plan["decks"], [[470, 630, 800, 2.55, "low"]])

    def test_a_raised_entrance_without_steps_receives_them(self):
        def plan(*decks):
            return dict(wall=[200, 60, 1000, 860], openings=[["glazed", 500, 500, 600, 720]], decks=[list(d) for d in decks])

        bare = plan()
        hd.meet_doors(bare, 460, {id(bare["openings"][0]): 0})
        self.assertEqual(bare["decks"], [[473, 627, 720, 1.05, "low"]])
        self.assertEqual(bare["approaches"], [[550, 114, 8]])
        served = plan([450, 700, 720, 1.2, "plain"])
        hd.meet_doors(served, 460, {id(served["openings"][0]): 0})
        self.assertEqual(len(served["decks"]), 1)
        patio = plan()
        hd.meet_doors(patio, 460, {})
        self.assertEqual(patio["decks"], [])

    def test_added_steps_end_before_the_road(self):
        def plan(foot):
            return dict(wall=[200, 60, 1000, 860], openings=[["glazed", 500, 500, 600, foot]], decks=[],
                        bays=[dict(left=400, right=700, top=100, projection=150, color="#884433")])

        near, far = plan(780), plan(660)
        hd.meet_doors(near, 270, {id(near["openings"][0]): 0})
        ((*_, out, _),), ((_, _, count),) = near["decks"], near["approaches"]
        self.assertLessEqual(out * 100 + 17 * (count - 1), 270)
        hd.meet_doors(far, 270, {id(far["openings"][0]): 0})
        self.assertEqual(far["decks"], [])
        door = opening("d", "glass_door", "entrance", 3, 4, 1.3, 3.4)
        steps = [dict(door="d", risers=0, steps_x=None, landing_left=None, landing_right=None)]
        for curb, count in ((1.8, 0), (6, 1)):
            low = opening("b", "window", "window", 5, 6, 0.3, 0.8, 0)
            plans, _ = hd.draw({**HOUSE, "curb": curb}, reading(openings=[door, low], entrance_steps=steps))
            self.assertEqual(len(plans["f1"]["decks"]), count)

    def test_a_door_read_as_level_with_the_ground_reaches_it(self):
        plan = dict(wall=[200, 60, 1000, 860], openings=[["glazed", 500, 600, 600, 822]], decks=[])
        hd.meet_doors(plan, 460, {id(plan["openings"][0]): 0})
        self.assertEqual(plan["openings"][0][4], 860)
        self.assertEqual(plan["decks"], [])
        recess = dict(left=450, right=650, top=580, bottom=822, depth=60, color="#884433")
        within = dict(wall=[200, 60, 1000, 860], openings=[["glazed", 500, 600, 600, 822]], decks=[], insets=[recess])
        hd.meet_doors(within, 460, {id(within["openings"][0]): 0})
        self.assertEqual((within["openings"][0][4], recess["bottom"]), (860, 860))

    def test_an_entrance_right_on_the_sidewalk_is_level_with_it(self):
        def plan():
            return dict(wall=[200, 60, 1000, 860], openings=[["glazed", 500, 500, 600, 797]], decks=[])

        unseen, seen = plan(), plan()
        hd.meet_doors(unseen, 260, {id(unseen["openings"][0]): 0}, 209)
        self.assertEqual((unseen["openings"][0][4], unseen["decks"]), (860, []))
        hd.meet_doors(seen, 260, {id(seen["openings"][0]): 4}, 209)
        self.assertEqual((seen["openings"][0][4], len(seen["decks"])), (797, 1))

    def test_open_steps_match_the_stair_and_solid_ones_stay_concrete(self):
        porch = dict(entrance_steps=[dict(door="d", risers=5, steps_x=px(3.4), landing_left=px(2.5), landing_right=px(5))])
        for open_steps, stairs, expected in ((True, dict(treads="#333333"), "#333333"), (True, None, hd.PLANK), (False, None, None)):
            home = reading(openings=[opening("d", "glass_door", "entrance", 3, 3.9, 0.9, 3.1, 1)], **porch)
            home["finish"] = {**home["finish"], "open_steps": open_steps}
            plan = hd.draw(HOUSE, {**home, **({"stairs": stairs} if stairs else {})})[0]["f1"]
            self.assertEqual(plan.get("tread"), expected)
            colours = {b[6] for b in construct(plan, 8)["boxes"] if len(b) > 6}
            self.assertEqual("#c7bcaa" in colours, not open_steps)

    def test_a_stair_keeps_its_own_colour_beside_the_railing(self):
        stair = dict(head_x=px(4.6), level=py(3.2), foot_x=px(6.5), shape="straight", foot_direction="right")
        close = dict(foot_x=px(6.5), foot_y=py(-0.1), foot_seen=True, course="along", side="right", leaves="right_end",
                     bend=0, treads="#777777", closed=False, sure=True)
        for found, colour in (({"rails": "#101010"}, "#101010"), ({}, "#222222")):
            home = reading(balconies=[platform(2, 5, 3.2, 1.2)], upper_stairs=[stair], stairs={**close, **found})
            plan = hd.draw(HOUSE, home)[0]["f1"]
            self.assertEqual(plan["stair"], ["#777777", False, colour])

    def test_curved_stair_leaves_the_balcony_sideways_and_lands_towards_the_street(self):
        stair = dict(head_x=px(5), level=py(3.2), foot_x=px(7.6), shape="curved", foot_direction="toward_street")
        plan = hd.draw(HOUSE, reading(balconies=[platform(2, 5, 3.2, 1.2)], upper_stairs=[stair]))[0]["f1"]
        self.assertEqual(plan["access"], "right")
        count, _, route = plan["flight"]
        self.assertEqual(route[0][0], plan["decks"][0][1])
        (x0, _, z0), (x1, _, z1) = route[:2]
        self.assertGreater(x1 - x0, 3 * (z1 - z0))
        (x0, _, z0), (x1, _, z1) = route[-2:]
        self.assertGreater(z1 - z0, 3 * (x1 - x0))
        self.assertEqual(route[-1][1], 860)
        self.assertLess(route[-1][0], 200 + 760)
        construct(plan, 8)

    def test_curved_stair_widens_when_its_foot_is_cut_off_by_the_edge_of_the_photo(self):
        eye = {"x": -8.0, "z": 12.3, "h": 1.6}
        deck = [106, 541, 330, 2.5, "access"]
        end, (count, _, route) = hd.sweeping(deck, 829, eye, 480)
        run = sum(math.dist((a[0], a[2]), (b[0], b[2])) for a, b in zip(route, route[1:]))
        self.assertEqual(end, "right")
        self.assertGreaterEqual(run, count * 13)
        self.assertLessEqual(route[-1][0] - 541, 260)
        self.assertLessEqual(route[-1][2], 450)

    def test_set_back_wall_receives_marks_seen_beyond_its_edge(self):
        house = {**HOUSE, "walls": [["f1", 0.0, 5.0, 0.0], ["f1p1", 5.0, 8.0, -3.0]]}
        r = reading(openings=[opening("a", "window", "window", 6, 7, 1, 2)])
        plan = hd.draw(house, r)[0]["f1p1"]
        # Seen at 6 m from a camera at 4 m, a wall 3 m further back is really at 6.4 m.
        self.assertEqual(plan["openings"][0][1], 200 + 140)

    def test_railing_colour_falls_back_to_black_iron(self):
        r = reading()
        r["finish"]["railing"] = "none"
        self.assertEqual(hd.draw(HOUSE, r)[0]["f1"]["iron"], "#222224")


class EntranceStepsTest(unittest.TestCase):
    def test_two_doors_on_one_landing_keep_both_flights_of_steps(self):
        doors = [opening(k, "solid_door", "entrance", x, x + 1, 0.9, 3) for k, x in (("l", 2), ("r", 5))]

        def drawn(*feet):
            steps = [dict(door=k, risers=5, steps_x=px(x), landing_left=px(1.5), landing_right=px(6.5)) for k, x in zip("lr", feet)]
            read = {k: dict(door=k, kind="steps", left=px(x - 0.5), right=px(x + 0.5), low_left=0, low_right=0, risers=5, sure=True) for k, x in zip("lr", feet)}
            return hd.draw(HOUSE, reading(openings=doors, entrance_steps=steps, steps=read))[0]["f1"]

        plan = drawn(2.5, 5.5)
        low = [d for d in plan["decks"] if d[4] == "low"]
        self.assertEqual(len(low), 2)
        self.assertEqual(low[0][1], low[1][0])
        self.assertEqual(len(plan["approaches"]), 2)
        self.assertGreater(plan["approaches"][1][0] - plan["approaches"][0][0], 250)
        construct(plan, 8)
        one = drawn(4, 4.05)
        self.assertEqual(len([d for d in one["decks"] if d[4] == "low"]), 1)
        self.assertEqual(len(one["approaches"]), 1)

    def test_steps_are_as_wide_as_measured(self):
        door = opening("d", "solid_door", "entrance", 3.5, 4.5, 0.9, 3)
        base = dict(openings=[door], entrance_steps=[dict(door="d", risers=5, steps_x=px(4), landing_left=px(3), landing_right=px(5))])
        # Half a step from the camera axis, one metre before the wall, seen from 15 m.
        ends = [px(4 + v * 15 / 13.95) for v in (-1.1, 0.9)]
        measured = dict(door="d", kind="steps", left=ends[0], right=ends[1], low_left=0, low_right=0, risers=6, sure=True)
        plain, _ = hd.draw(HOUSE, reading(**base))
        wide, _ = hd.draw(HOUSE, reading(**base, steps={"d": measured}))
        self.assertEqual(plain["f1"]["approaches"][0][1:], [114, 5])
        x, width, count = wide["f1"]["approaches"][0]
        self.assertAlmostEqual(width, 200, delta=3)
        self.assertAlmostEqual(x, 590, delta=3)
        self.assertEqual(count, 6)
        deck = next(d for d in wide["f1"]["decks"] if d[4] == "low")
        self.assertLessEqual(deck[0], x - width / 2)
        self.assertGreaterEqual(deck[1], x + width / 2)


    def garage_beside(self, **wing):
        found = [
            opening("w", "window", "window", 1, 2, 4, 5.4, 2), opening("g", "garage", "garage", 6, 7.6, 0, 2.2),
        ]
        wing = {"left": px(5.6), "right": px(8), "top": py(3.2), "band": None, "band_bottom": None, **wing}
        return hd.draw(HOUSE, reading(openings=found, wings=[wing]))

    def test_lower_wing_has_a_wall_and_a_roof_of_its_own(self):
        plans, notes = self.garage_beside(band="#aa4433")
        self.assertEqual(notes["wings"], ["f1w0"])
        self.assertEqual([w[0] for w in notes["walls"]], ["f1", "f1w0"])
        self.assertEqual(plans["f1"]["wall"], [200, 60, 760, 860])
        self.assertEqual(plans["f1w0"]["wall"], [200, 540, 440, 860])
        self.assertEqual([o[0] for o in plans["f1w0"]["openings"]], ["garage"])
        self.assertEqual([o[0] for o in plans["f1"]["openings"]], ["sash"])
        self.assertEqual(plans["f1w0"]["eaves"][0][5], "#aa4433")
        self.assertNotIn("eaves", plans["f1"])

    def test_wing_never_cuts_its_own_door(self):
        plans, _ = self.garage_beside(top=py(1))
        self.assertLessEqual(plans["f1w0"]["wall"][1], 860 - 240)

    def test_mapped_wall_is_cut_where_its_wing_begins(self):
        _, notes = self.garage_beside()
        parts = cut(dict(id="f1", a=[8.0, 0.0], b=[0.0, 0.0], width=8.0, roof=1, name="x"), notes)
        self.assertEqual((parts["f1"]["b"], parts["f1"]["a"]), ([0.0, 0.0], [5.6, 0.0]))
        self.assertEqual((parts["f1w0"]["a"], parts["f1w0"]["parent"], parts["f1w0"]["piece"]), ([8.0, 0.0], "f1", True))

    def test_home_without_a_wing_keeps_its_wall(self):
        _, notes = hd.draw(HOUSE, reading())
        self.assertEqual(cut(dict(id="f1", a=[8.0, 0.0], b=[0.0, 0.0]), notes), {})

    def test_two_balconies_each_get_their_stair(self):
        decks = [platform(0.6, 2.4, 3.2, 1.2), platform(5.6, 7.4, 3.2, 1.2)]
        stairs = [dict(head_x=px(x), level=py(3.2), foot_x=px(f), shape="straight", foot_direction="right") for x, f in ((2, 3.4), (6, 5))]
        close = dict(foot_x=px(3.4), foot_y=py(-0.2), foot_seen=True, course="along", side="right", leaves="right_end", bend=0, treads="#888888", rails="#222222", closed=False, sure=True)
        plans, _ = hd.draw(HOUSE, reading(balconies=decks, upper_stairs=stairs, stairs=close))
        plan = plans["f1"]
        self.assertEqual((plan["access"], plan["otherStairs"][0]["access"]), ("right", "left"))
        steps = construct(plan, 8)["flight"]
        jumps = [i for i in range(1, len(steps)) if steps[i][0][1] > steps[i - 1][0][1] + 0.01]
        self.assertEqual(len(jumps), 1)
        self.assertAlmostEqual(steps[jumps[0]][0][1], 3.2, delta=0.1)

    def test_every_stair_of_one_long_balcony_is_drawn(self):
        stairs = [dict(head_x=px(x), level=py(3.2), foot_x=px(f), shape="straight", foot_direction="toward_street") for x, f in ((0.8, 0.4), (4, 4.3), (7.2, 7.6))]
        close = dict(foot_x=px(0.4), foot_y=py(-0.2), foot_seen=True, course="out", side="ahead", leaves="front", bend=0, treads="#888888", rails="#222222", closed=False, sure=True)
        plans, notes = hd.draw(HOUSE, reading(balconies=[platform(0.4, 7.6, 3.2, 1.2)], upper_stairs=stairs, stairs=close))
        plan = plans["f1"]
        self.assertEqual(notes["dropped"], [])
        ways = [plan["access"], *(s["access"] for s in plan["otherStairs"])]
        self.assertEqual(len(ways), 3)
        for (_, end), (start, _) in zip(ways, ways[1:]):
            self.assertGreater(start - end, 100)
        steps = construct(plan, 8)["flight"]
        self.assertEqual(sum(q[0][1] > p[0][1] + 0.01 for p, q in zip(steps, steps[1:])), 2)

    def test_stairs_to_balconies_a_few_steps_apart_are_of_one_storey(self):
        level = lambda y: dict(head_x=px(1), level=py(y), foot_x=px(1), shape="straight", foot_direction="toward_street")
        self.assertEqual(len(hd.climbs([level(3.2), level(4), level(6.2)], 50)), 2)

    def test_a_flight_to_a_lower_balcony_ends_there_in_whatever_order_it_was_read(self):
        # Found on 6749-6755 Boyer and 6701-6705 Boyer. The second lists the upper flight first.
        house = {**HOUSE, "height": 11.0}
        decks = [platform(1, 6, 3.2, 1.2), platform(1, 6, 6, 1.2)]
        ground = dict(head_x=px(1.5), level=py(3.2), foot_x=px(1.2), shape="straight", foot_direction="toward_street")
        above = dict(head_x=px(5), level=py(6), foot_x=px(2.5), shape="curved", foot_direction="left")
        close = dict(foot_x=px(1.2), foot_y=py(-0.2), foot_seen=True, course="out", side="ahead", leaves="front", bend=0, treads="#888888", rails="#222222", closed=False, sure=True)
        edges = {"left": px(0), "right": px(8), "roof": py(9), "ground": py(0)}
        for order in ([ground, above], [above, ground]):
            plans, notes = hd.draw(house, reading(edges=edges, balconies=decks, upper_stairs=order, stairs=close))
            plan = plans["f1"]
            self.assertEqual(notes["dropped"], [])
            self.assertEqual(plan["accessDeck"][2], 540)
            (other,) = plan["otherStairs"]
            self.assertEqual((other["accessDeck"][2], other["flight"][2][-1][1]), (260, 540))
            steps = construct(plan, 8)["flight"]
            jumps = [i for i in range(1, len(steps)) if steps[i][0][1] > steps[i - 1][0][1] + 0.01]
            self.assertEqual(len(jumps), 1)
            self.assertAlmostEqual(steps[jumps[0] - 1][0][1], 0, delta=0.01)
            self.assertAlmostEqual(steps[-1][0][1], 3.2, delta=0.01)

    def test_flights_stacked_over_three_balconies_each_land_on_the_next(self):
        # Found on 5790 Cartier, with an iron stair in the middle of its balconies.
        house = {**HOUSE, "height": 14.0}
        decks = [platform(1, 6, y, 1.2) for y in (3.2, 6, 8.8)]
        stairs = [dict(head_x=px(5.5), level=py(3.2), foot_x=px(7), shape="straight", foot_direction="toward_street")]
        stairs += [dict(head_x=px(5), level=py(y), foot_x=px(2.5), shape="curved", foot_direction="left") for y in (6, 8.8)]
        edges = {"left": px(0), "right": px(8), "roof": py(12), "ground": py(0)}
        plan = hd.draw(house, reading(edges=edges, balconies=decks, upper_stairs=stairs))[0]["f1"]
        low, high = plan["otherStairs"]
        self.assertEqual([s["accessDeck"][2] for s in (low, high)], [260, -20])
        depth = {d[2]: d[3] * 100 for d in plan["decks"]}
        for stair, above, below in ((low, 260, 540), (high, -20, 260)):
            _, span, route = stair["flight"]
            self.assertGreaterEqual(route[0][2] - span / 2, depth[above])
            self.assertLessEqual(route[0][2] + span / 2, depth[below])

    def test_stairs_that_meet_share_their_last_run(self):
        first = {"landingFlight": [16, 80, [[250, 500, 75], [420, 500, 75], [420, 860, 300]]]}
        other = {"landingFlight": [16, 80, [[640, 500, 75], [460, 500, 75], [460, 860, 280]]]}
        hd.meeting(first, other, 400)
        self.assertEqual(other["landingFlight"][2], [[640, 500, 75], [420, 500, 75], [420, 860, 300]])

    def test_stairs_that_would_cross_come_down_as_one(self):
        # Found on 6351-6357 and 6517-6523 De Chateaubriand.
        curve = lambda x0, x1: [18, 80, [[x0, 494, 60], [(x0 + x1) / 2, 650, 80], [x1, 860, 200]]]
        first, other = {"access": "right", "flight": curve(450, 630)}, {"access": "left", "flight": curve(730, 565)}
        hd.meeting(first, other, 400)
        self.assertNotIn("flight", first)
        for stair, head in ((first, 450), (other, 730)):
            start, turn, foot = stair["landingFlight"][2]
            self.assertEqual((start[0], turn[0], foot[0]), (head, 598, 598))
            # They come down about as far as they run.
            self.assertGreater(140 + foot[2] - turn[2], 0.8 * (860 - 494))
        self.assertEqual(first["landingFlight"][2][1:], other["landingFlight"][2][1:])

    def test_stairs_that_stay_apart_keep_their_own_feet(self):
        first, other = {"flight": [18, 80, [[450, 494, 60], [500, 860, 200]]]}, {"flight": [18, 80, [[900, 494, 60], [800, 860, 200]]]}
        was = str((first, other))
        hd.meeting(first, other, 400)
        self.assertEqual(str((first, other)), was)

    def test_a_stair_between_two_balconies_serves_both(self):
        # Found on 5941-5947 and 6278-6284 De Chateaubriand.
        decks = [platform(0.2, 3.2, 3.2, 1.2), platform(4.8, 7.8, 3.2, 1.2)]
        stairs = [dict(head_x=px(4), level=py(3.2), foot_x=px(4), shape="straight", foot_direction="toward_street")]
        close = dict(foot_x=px(4), foot_y=py(-0.2), foot_seen=True, course="out", side="ahead", leaves="front", bend=0, treads="#888888", rails="#222222", closed=False, sure=True)
        plans, notes = hd.draw(HOUSE, reading(balconies=decks, upper_stairs=stairs, stairs=close))
        plan = plans["f1"]
        self.assertEqual(notes["dropped"], [])
        left, bridge, right = sorted((d for d in plan["decks"] if d[4] != "low"), key=lambda d: d[0])
        self.assertEqual((left[1], bridge[1], bridge[4]), (bridge[0], right[0], "access"))
        self.assertAlmostEqual(plan["flight"][2][0][0], (left[1] + right[0]) / 2, delta=10)
        # Nothing closes the way from the stair to either side.
        sides = [r for r in construct(plan, 8)["rods"] if abs(r[0][0] - r[1][0]) < 0.01 and abs(r[0][2] - r[1][2]) > 0.3 and max(r[0][2], r[1][2]) <= bridge[3]]
        inner = [r for r in sides if (left[1] - 610) / 100 < r[0][0] < (right[0] - 590) / 100]
        self.assertEqual(inner, [])

    def test_door_at_the_foot_of_steps_keeps_its_height_below_the_yard(self):
        found = [opening("b", "solid_door", "entrance", 1, 2, -1.3, 0.7, 0)]
        plans, info = hd.draw(HOUSE, reading(openings=found, wells=["b"]))
        self.assertEqual((plans["f1"]["openings"], info["dropped"]), ([["small", 300, 790, 400, 860]], []))
        self.assertEqual(plans["f1"]["wells"], [[300, 400, 130]])
        steps = [dict(door="m", risers=5, steps_x=px(1.4), landing_left=None, landing_right=None)]
        plans, _ = hd.draw(HOUSE, reading(openings=found, wells=["b"], entrance_steps=steps))
        self.assertNotIn("wells", plans["f1"])

if __name__ == "__main__":
    unittest.main()
