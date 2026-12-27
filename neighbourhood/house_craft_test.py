import unittest

from neighbourhood import kit_public
from neighbourhood.block_architect import construct
from neighbourhood.house_release import sink


def plan(**extra):
    return {
        "wall": [200, 160, 800, 860], "trim": "#eeeeee", "iron": "#222222", "stone": "#c8bba6", "brick": "#884433",
        "door": "#334455", "leaf": "#334455", "plainLintel": True, "lintel": True, "mailboxes": False,
        "openings": [["pair", 260, 260, 380, 420], ["glazed", 500, 230, 600, 450], ["small", 500, 600, 600, 820]],
        "decks": [[450, 700, 450, 1.2, "plain"], [460, 640, 820, 0.7, "low"]], "approaches": [[550, 100, 2]],
        **extra,
    }


def drawn(p):
    face = {"roof": 1, "a": [6.0, 0.0], "b": [0.0, 0.0]}
    return kit_public.drawing(face, "1 Rue", 6.0, construct(p, 6.0))


class Parts(unittest.TestCase):
    def kinds(self, d):
        return [p[0] for p in d["parts"]]

    def test_every_opening_names_its_place_and_its_boxes(self):
        d = drawn(plan())
        window = next(p for p in d["parts"] if p[0] == "window")
        _, b0, b1, r0, r1, x, y, z, w, h, yaw, kind, frame, *_ = window
        self.assertEqual((kind, frame), ("pair", "#eeeeee"))
        self.assertLess(b0, b1)
        self.assertEqual(r0, r1)
        for got, want in zip((x, y, z, w, h, yaw), (-1.8, 5.2, 0, 1.2, 1.6, 0)):
            self.assertAlmostEqual(got, want, places=3)
        for bx, by, _, bw, bh, *_ in d["boxes"][b0:b1]:
            self.assertLess(abs(bx - x) + bw / 2, w / 2 + 0.25)
        self.assertEqual(self.kinds(d).count("door"), 2)
        self.assertEqual(self.kinds(d).count("head"), 3)

    def test_plain_railings_and_decks_are_named(self):
        d = drawn(plan())
        self.assertIn("deck", self.kinds(d))
        rail = next(p for p in d["parts"] if p[0] == "rail")
        self.assertGreater(rail[4], rail[3])
        self.assertEqual(len(rail[5:11]), 6)

    def test_parts_never_share_a_box(self):
        for extra in ({}, {"cornice": True}, {"heads": {"style": "brick_arch", "color": "#aabbcc"}, "lintel": False}):
            d = drawn(plan(**extra))
            seen = set()
            for p in d["parts"]:
                own = set(range(p[1], p[2]))
                self.assertFalse(own & seen)
                seen |= own
            self.assertLessEqual(max(seen), len(d["boxes"]) - 1)

    def test_a_cornice_has_its_own_colour_and_follows_the_bays_that_reach_the_roof(self):
        cornice = lambda **extra: [p for p in drawn(plan(cornice=True, openings=[], **extra))["parts"] if p[0] == "cornice"]
        self.assertEqual([p[-1] for p in cornice(corniceColor="#35313a")], ["#35313a"])
        bay = dict(left=440, right=780, top=150, projection=80, side=45, color="#884433")
        around = cornice(bays=[bay])
        self.assertEqual([round(p[8], 2) for p in around], [2.4, 0.92, 2.5, 0.92, 0.2])
        self.assertEqual([p[7] > 0.5 for p in around], [False, False, True, False, False])
        self.assertEqual([round(p[6], 2) for p in around], [7.0, 7.1, 7.1, 7.1, 7.0])
        self.assertEqual([p[10] != 0 for p in around], [False, True, False, True, False])
        # Over a bay that ends below the roof, the cornice stays on the wall.
        self.assertEqual([p[7] for p in cornice(bays=[{**bay, "top": 400}])], [0])

    def test_bricks_over_a_curved_top_belong_to_the_arch(self):
        opening = ["pair", 260, 260, 380, 420]
        look = {"frame": "#ddeeff", "leaf": "#334455", "head": "brick_arch", "head_color": "#775544", "rest": []}
        d = drawn(plan(
            arches=[dict(box=opening[1:], shape="curved", rise=30)], looks={tuple(opening): look}, lintel=False,
        ))
        self.assertNotIn("head", self.kinds(d))
        arch = next(p for p in d["parts"] if p[0] == "arch")
        self.assertEqual(arch[11:], ["curved", "#884433", 0, "#ddeeff", "#775544"])
        self.assertAlmostEqual(arch[6], 5.85)

    def test_part_indices_follow_boxes_cleared_from_a_driveway(self):
        p = plan(garageFloors=[[250, 400, 150]], garage="#111111")
        d = drawn(p)
        window = next(q for q in d["parts"] if q[0] == "window")
        before = d["boxes"][window[1]:window[2]]
        sink(d, p)
        window = next(q for q in d["parts"] if q[0] == "window")
        self.assertEqual(before, d["boxes"][window[1]:window[2]])


if __name__ == "__main__":
    unittest.main()
