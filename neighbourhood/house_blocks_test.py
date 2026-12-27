import unittest

from neighbourhood import house_blocks as hb
from neighbourhood.blind_review import compile_mesh
from neighbourhood.block_architect import cells

ROW = {"id": "f1", "roof": 1, "a": [8.0, 0.0], "b": [0.0, 0.0], "width": 8.0}
PLAN = {
    "wall": [200, 60, 1000, 860], "trim": "#ffffff", "iron": "#222222", "stone": "#c8bba6",
    "brick": "#884433", "door": "#ffffff", "openings": [["sash", 300, 400, 400, 600]], "decks": [],
    "lintel": False,
}


def built(**parts):
    return compile_mesh(ROW, {**PLAN, **parts})


def area(walls):
    return sum((r - l) * (t - b) for l, r, b, t, *_ in walls)


class HouseBlocksTest(unittest.TestCase):
    def test_colour_zone_repaints_the_wall_without_covering_openings(self):
        plain = built()
        zone = dict(box=[250, 300, 600, 700], material="brick", color="#ddccaa")
        painted = built(zones=[zone])
        self.assertAlmostEqual(area(painted["wall"]), area(plain["wall"]))
        tinted = [w for w in painted["wall"] if w[4] == "#ddccaa"]
        self.assertAlmostEqual(area(tinted), 3.5 * 4 - 1 * 2)

    def test_projecting_section_carries_its_window_and_own_roof(self):
        bay = dict(left=250, right=500, top=0, projection=100, color="#995544")
        d = built(bays=[bay])
        ahead = [w for w in d["wall"] if len(w) > 5 and w[5] == 1.0]
        self.assertAlmostEqual(max(w[3] for w in ahead), 8.6)
        self.assertAlmostEqual(area(ahead), 2.5 * 8.6 - 2)
        self.assertEqual(d["height"], 8.0)
        flat = [b[2] for b in built()["boxes"]]
        self.assertGreater(max(b[2] for b in d["boxes"][5:] if b[1] > 2), max(z for z in flat if z < 2) + 0.5)

    def test_wall_above_a_low_bay_keeps_its_windows(self):
        above, below = ["sash", 300, 120, 400, 260], ["sash", 300, 500, 400, 700]
        for side in ({}, {"side": 40}):
            bay = dict(left=250, right=500, top=400, projection=100, color="#995544", **side)
            d = built(bays=[bay], openings=[above, below])
            back = [w for w in d["wall"] if w[2] >= 4.6 - 1e-6 and -3.5 <= w[0] and w[1] <= -1]
            self.assertAlmostEqual(area(back), 2.5 * 3.4 - 1.4)
            self.assertTrue(all(w[5] == 0 for w in back))
            self.assertIsNone(hb.slant_at({**PLAN, "bays": [bay]}, 260, 200))
            self.assertEqual(hb.face({**PLAN, "bays": [bay]}, 350, 190), 0)
            self.assertEqual(hb.face({**PLAN, "bays": [bay]}, 350, 600), 100)

    def test_the_coping_stops_where_the_wall_rises_above_the_roof(self):
        line = dict(steps=[dict(left=400, right=800, rise=60, shape="flat")], piers=[dict(x=960, width=80, rise=40)], cap="#dddddd")
        caps = [p for p in built(roofline=line)["parts"] if p[0] == "cap"]
        spans = [(round(p[5] - p[8] / 2, 1), round(p[5] + p[8] / 2, 1)) for p in caps]
        self.assertEqual(spans, [(-4.0, -2.0), (2.0, 3.2)])
        self.assertEqual(len([p for p in built()["parts"] if p[0] == "cap"]), 1)

    def test_an_interrupted_coping_keeps_its_depth_and_brings_no_ground_pad(self):
        line = dict(steps=[dict(left=400, right=800, rise=60, shape="flat")], piers=[], cap="#dddddd")
        d = built(roofline=line)
        caps = [b for b in d["boxes"] if abs(b[1] - 8.03) < 1e-6 and b[4] == 0.07]
        self.assertEqual([b[5] for b in caps], [0.96, 0.96])
        for front in (d, built(), built(gable=dict(left=200, right=1000, peak=600, eave=300, top=60))):
            self.assertFalse([b for b in front["boxes"] if b[5] == 4.5])

    def test_a_raised_wall_cuts_the_sloped_roof_band_and_a_peak_stands_before_it(self):
        band = [[200, 1000, 60, 35, 90, "#555555"]]
        flat = dict(steps=[dict(left=400, right=800, rise=60, shape="flat")], piers=[], cap="#dddddd")
        self.assertEqual([v[:2] for v in hb.bands({**PLAN, "eaves": band, "roofline": flat})], [[200, 400], [800, 1000]])
        peak = dict(steps=[dict(left=400, right=800, rise=60, shape="peak")], piers=[], cap="#dddddd")
        plan = {"eaves": band, "roofline": peak}
        self.assertEqual(hb.bands({**PLAN, **plan}), band)
        front = [w for w in built(**plan)["wall"] if len(w) > 5 and w[5] > 0.35]
        self.assertAlmostEqual(min(w[2] for w in front), 8 - 0.9)
        self.assertAlmostEqual(max(w[3] for w in front), 8 + 0.6, delta=0.1)

    def test_a_pier_past_the_end_of_a_roof_band_leaves_it_whole(self):
        halves = [[200, 480, 60, 35, 90, "#555555"], [700, 1000, 60, 35, 90, "#555555"]]
        piers = dict(steps=[], piers=[dict(x=960, width=80, rise=40), dict(x=600, width=60, rise=40)], cap="#dddddd")
        self.assertEqual([v[:2] for v in hb.bands({**PLAN, "eaves": halves, "roofline": piers})], [[200, 480], [700, 920]])

    def test_a_narrow_peak_over_a_roof_band_widens_to_its_foot(self):
        band = [[200, 1000, 60, 35, 90, "#555555"]]
        peak = dict(steps=[dict(left=570, right=630, rise=50, shape="peak", color="#eeeeee")], piers=[], cap="#dddddd")
        (step,) = hb.raised({**PLAN, "eaves": band, "roofline": peak})
        self.assertAlmostEqual((step["right"] - step["left"]) * hb.STEEP, step["rise"])
        self.assertEqual((step["left"] + step["right"]) / 2, 600)
        self.assertIn("#eeeeee", {w[4] for w in built(eaves=band, roofline=peak)["wall"]})

    def test_a_porch_gable_is_closed_in_front_and_covered_on_both_slopes(self):
        cover = dict(left=300, right=700, y=560, depth=200, rise=120, kind="gable", color="#443322", postColor="#ffffff")
        faces = built(covers=[cover])["sheets"]
        front = next(points for _, points in faces if len(points) == 3)
        self.assertTrue(all(abs(z - front[0][2]) < 1e-6 and 1.8 < z < 2 for _, _, z in front))
        self.assertAlmostEqual(max(p[1] for p in front) - min(p[1] for p in front), 1.2)
        self.assertEqual(len([points for _, points in faces if len(points) == 4]), 2)

    def test_gable_over_a_low_bay_narrows_to_its_point(self):
        gable = dict(left=300, right=500, peak=400, eave=450, top=200, color="#ffffff")
        bay = dict(left=300, right=500, top=200, projection=100, color="#804030", gable=gable)
        d = built(bays=[bay], openings=[])
        front = [w for w in d["wall"] if w[5] == 1.0]
        
        def wide(y):
            return sum(w[1] - w[0] for w in front if w[2] < y < w[3])

        self.assertAlmostEqual(wide(2), 2.0, places=2)
        self.assertAlmostEqual(wide((860 - 325) / 100), 1.0, delta=0.15)
        # The main wall closes both sides of the slopes.
        self.assertTrue(any(w[5] == 0 and w[0] < -2.9 < w[1] and w[2] < 6 < w[3] for w in d["wall"]))
        self.assertEqual([s for p in d["parts"] if p[0] == "crest" for s in ("up", "down") if s in p], ["up", "down"])

    def test_facing_is_cut_along_the_slopes_of_its_gable(self):
        bay = dict(left=300, right=500, gable=dict(left=300, right=500, peak=400, eave=450, top=200))
        strips = list(hb.pointed({"bays": [bay]}, [(300, 200, 500, 450)]))
        self.assertAlmostEqual(sum((r - l) * (b - t) for l, t, r, b in strips), 200 * 250 / 2, delta=1500)

    def test_roof_line_shapes_rise_by_the_given_amount(self):
        for shape in hb.SHAPES:
            step = dict(left=400, right=800, rise=50, shape=shape)
            d = built(roofline=dict(steps=[step], piers=[], cap="#dddddd"))
            peak = max(w[3] for w in d["wall"])
            self.assertTrue(8.4 < peak <= 8.501, (shape, peak))
            self.assertEqual(d["height"], 8.0)

    def test_cover_reaches_from_the_wall_to_its_front_edge(self):
        for kind in hb.COVERS:
            cover = dict(left=300, right=600, y=200, depth=130, rise=40, kind=kind, color="#eeeeee", postColor="#ffffff", floor=500)
            d = built(covers=[cover])
            posts = [r for r in d["rods"] if r[0][0] == r[1][0] and abs(r[0][2] - 1.2) < 1e-6]
            self.assertEqual(len(posts), 2, kind)
            self.assertAlmostEqual(abs(posts[0][0][1] - posts[0][1][1]), 3.0)

    def test_course_stops_at_windows(self):
        d = built(bands=[dict(left=200, right=1000, top=480, bottom=500, color="#fff0dd")])
        strips = [b for b in d["boxes"] if b[6] == "#fff0dd"]
        self.assertAlmostEqual(sum(b[3] for b in strips), 7.0)

    def test_shop_front_fills_its_opening(self):
        shop = dict(pane=150, sill=800, door=[700, 800], recessed=True, frame="#222222", base="#555555", sign=[420, 500, "#1133aa"])
        d = built(openings=[["shop", 300, 520, 900, 860]], shops=[shop])
        self.assertTrue(any(b[6] == "#1133aa" for b in d["boxes"]))
        glass = [b for b in d["boxes"] if b[6] == "#59646a"]
        self.assertGreaterEqual(len(glass), 4)
        self.assertTrue(all(-3.01 <= b[0] - b[3] / 2 - 0 and b[0] + b[3] / 2 <= 3.01 for b in glass))

    def test_a_wall_stands_between_the_windows_of_a_shop_front(self):
        shop = dict(pane=150, sill=800, door=None, recessed=False, frame="#222222", base="#555555", sign=None, piers=[[500, 600, "#884433"]])
        d = built(openings=[["shop", 300, 520, 900, 860]], shops=[shop])
        middle = lambda color: [b for b in d["boxes"] if b[6] == color and abs(b[0] + 0.5) < 0.45]
        self.assertFalse(middle("#59646a") + middle("#555555"))
        (pier,) = [b for b in d["boxes"] if b[6] == "#884433" and abs(b[4] - 3.4) < 0.01]
        self.assertAlmostEqual(pier[3], 1.0)

    def test_every_head_guard_and_ornament_compiles(self):
        deck = ["scroll", "plain"]
        for style in hb.HEADS:
            built(heads=dict(style=style, color="#eeddcc"))
        for style in hb.GUARDS:
            built(decks=[[500, 800, 500, 1.2, deck[1]]], guardStyle=style)
        for shape in hb.MOTIFS:
            built(motifs=[dict(x=700, y=300, size=40, shape=shape, color="#eeddcc")])

    def test_recess_opens_the_wall_and_sets_its_door_back(self):
        recess = dict(left=250, right=650, top=350, bottom=610, depth=150, color="#ccbbaa", ceiling="#eeeeee", guard=True, piers=[])
        door = ["glazed", 300, 400, 390, 610]
        d = built(openings=[door], insets=[recess])
        front = [w for w in d["wall"] if len(w) < 6 or w[5] == 0]
        self.assertAlmostEqual(area(front), 8 * 8 - 4 * 2.6)
        rear = [w for w in d["wall"] if len(w) > 5 and w[5] == -1.5]
        self.assertAlmostEqual(area(rear), 4 * 2.6 - 0.9 * 2.1)
        self.assertEqual({w[4] for w in rear}, {"#ccbbaa"})
        leaf = [b for b in d["boxes"] if abs(b[0] + 2.55) < 0.1 and b[1] > 2.6 and b[1] < 4.5 and b[4] > 0.5]
        self.assertTrue(leaf and all(b[2] < -1.3 for b in leaf), leaf)
        sides = [b for b in d["boxes"] if b[6] == hb.shade("#ccbbaa", 0.94)]
        self.assertEqual(len(sides), 2)
        for side in sides:
            self.assertLess(side[2] - side[5] / 2, -1.5)
        self.assertEqual(d["insets"], [[-3.5, 0.5, 2.5, 5.1, 1.5]])
        rails = [r for r in d["rods"] if r[0][0] != r[1][0]]
        self.assertTrue(rails and all(abs(r[0][2]) < 0.1 for r in rails))

    def test_piers_stand_in_the_front_of_a_recess(self):
        recess = dict(left=250, right=650, top=350, bottom=610, depth=150, color="#ccbbaa", ceiling="#eeeeee", guard=False, piers=[dict(x=450, width=40)])
        d = built(openings=[], insets=[recess])
        front = [w for w in d["wall"] if len(w) < 6 or w[5] == 0]
        self.assertAlmostEqual(area(front), 8 * 8 - 4 * 2.6 + 0.4 * 2.6)

    def test_course_stops_at_a_recess(self):
        recess = dict(left=250, right=650, top=350, bottom=610, depth=150, color="#ccbbaa", ceiling="#eeeeee", guard=False, piers=[])
        d = built(openings=[], insets=[recess], bands=[dict(left=200, right=1000, top=480, bottom=500, color="#fff0dd")])
        self.assertAlmostEqual(sum(b[3] for b in d["boxes"] if b[6] == "#fff0dd"), 4)

    def test_plans_without_new_parts_keep_their_wall_format(self):
        self.assertTrue(all(len(w) == 4 for w in built()["wall"]))
        self.assertEqual(len(list(cells(PLAN))), len(built()["wall"]))


if __name__ == "__main__":
    unittest.main()
