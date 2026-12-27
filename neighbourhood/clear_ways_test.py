import unittest

import numpy as np
import shapely as sh

from neighbourhood import clear_ways as c

# A street that runs from the south-west to the north-east, as De Castelnau does.
U, V = (0.53, -0.85), (-0.85, -0.53)


def at(along, north):
    return [along * U[0] + north * V[0], along * U[1] + north * V[1]]


def band(a, b, near, far):
    return [[at(a, near), at(b, near), at(b, far), at(a, far)]]


def town(**extra):
    district = dict(
        road=[band(-60, 60, -6, 6)], junction=[], walk=[band(-60, 60, 6, 9), band(-60, 60, -9, -6)],
        buildings=[dict(rings=band(-60, 60, 11, 25))], trees=[], benches=[], stats={},
    )
    life = {k: [] for k in ("islands", "gaps", "paint", "drains", "holes", "cars", "bollards", "racks", "poles")}
    life |= {k: [] for k in c.FURNITURE}
    life["axes"] = [[[at(-60, 0), at(60, 0)], 6, 6, 1, 119, 0, 0]]
    return district | {k: v for k, v in extra.items() if k in district}, life | {k: v for k, v in extra.items() if k not in district}


def record(side="N", away="2", spot="TRottoir"):
    return dict(Rue_cote=side, Distance_pave=away, Emplacement=spot)


class ClearWaysTests(unittest.TestCase):
    def north(self, p):
        return p.x * V[0] + p.y * V[1]

    def test_pavement_on_an_island_belongs_to_no_block(self):
        nose, square = band(-10, 10, -1, 1), band(20, 50, -3, 3)
        district, life = town(walk=[*town()[0]["walk"], nose, square])
        district["road"] = [band(-60, 60, -6, 6) + nose + square]
        self.assertEqual(c.unwalked(district, life), [2, 3])
        # A house or a park makes it a block.
        district["parks"] = [["Square", *at(35, 0), 180]]
        self.assertEqual(c.unwalked(district, life), [2])
        # The shelter of a bus station in the middle of a boulevard does not: no house has room there.
        district["buildings"].append(dict(rings=band(-8, 8, -0.8, 0.8)))
        self.assertEqual(c.unwalked(district, life), [2])

    def test_a_house_makes_a_block_of_the_pavement_around_it(self):
        block = band(-20, 20, -10, 10)
        district, life = town(walk=[*town()[0]["walk"], [block[0], band(-18, 18, -8, 8)[0]]])
        district["road"] = [band(-60, 60, -14, 14) + block]
        self.assertEqual(c.unwalked(district, life), [2])
        district["buildings"].append(dict(rings=band(-15, 15, -6, 6)))
        self.assertEqual(c.unwalked(district, life), [])

    def test_a_crosswalk_halts_on_the_platform_of_a_bus_station(self):
        # Two painted halves that end on it, a metre and a half apart, as on Pie-IX.
        platform = band(-55, 10, -1.6, 1.6)
        district, life = town(paint=self.zebra(0, -5, -1.9) + self.zebra(0, 1.9, 5), walk=[*town()[0]["walk"], band(-3, 3, -1.4, 1.4)])
        district["road"] = [band(-60, 60, -6, 6) + platform]
        district["buildings"].append(dict(rings=band(-50, -20, -1.2, 1.2)))
        (line,) = c.crosswalks(district, life, dict(crossings=[]))
        self.assertEqual(sorted(round(self.north(sh.Point(p))) for p in line), [-6, 0, 6])

    def test_no_car_stands_on_an_island(self):
        _, life = town(islands=[band(-10, 10, -1, 1)], cars=[[*at(0, 0.6), 0.5, 0, 0, 0], [*at(0, 4), 0.5, 0, 0, 0]])
        self.assertEqual(c.clear_cars(life), 1)
        self.assertEqual(life["cars"], [[*at(0, 4), 0.5, 0, 0, 0]])

    def test_a_kerb_is_no_sidewalk(self):
        district, life = town(walk=[*town()[0]["walk"], band(-60, 60, 14, 14.4)])
        self.assertEqual(c.unwalked(district, life), [2])

    def test_the_quick_look_at_a_width_agrees_with_the_exact_circle(self):
        luck, answers = np.random.default_rng(3), set()
        for wide in np.r_[np.linspace(0.3, 1.6, 40), 0.88, 0.9, 0.92]:
            # A bent strip whose edges are not quite straight, and one with a wider end.
            line = np.c_[np.arange(0, 12, 3), luck.uniform(-1, 1, 4)]
            for shape in (sh.LineString(line).buffer(wide / 2, cap_style="flat"), sh.box(0, 0, 9, wide).union(sh.box(9, 0, 9 + 2 * wide, 1.4 * wide))):
                exact = 2 * sh.maximum_inscribed_circle(shape, tolerance=0.02).length < c.KERB
                self.assertEqual(c.narrow(shape), exact)
                answers.add(exact)
        self.assertEqual(answers, {True, False})

    def zebra(self, along, a, b, wide=0.6):
        """Stripes across the street from one side to the other."""
        count = round((b - a) / 1.2) + 1
        return [[*at(along - 1.45, a + 1.2 * i), *at(along + 1.45, a + 1.2 * i), wide, 0] for i in range(count)]

    def test_a_crosswalk_runs_from_pavement_to_pavement(self):
        district, life = town(paint=self.zebra(0, -4.8, 4.8) + [[*at(-20, 0), *at(20, 0), 0.6, 0]])
        (line,) = c.crosswalks(district, life, dict(crossings=[]))
        self.assertEqual([round(self.north(sh.Point(p))) for p in line], [-6, 6])

    def test_crosswalks_that_meet_at_a_corner_stay_two(self):
        turned = [[*at(1 + 1.2 * i, 4.4), *at(1 + 1.2 * i, 7.3), 0.6, 0] for i in range(6)]
        rows = c.painted_crosswalks(dict(paint=self.zebra(0, -4.8, 4.8) + turned), dict(crossings=[]))
        self.assertEqual(len(rows), 2)
        # Some lie along their row, as those of the crosswalk that they meet do.
        turned = [[*at(1.2 + 1.2 * i, 4.8), *at(-1.7 + 1.2 * i, 4.8), 0.6, 0] for i in range(6)]
        rows = c.painted_crosswalks(dict(paint=self.zebra(0, -4.8, 4.8) + turned), dict(crossings=[]))
        self.assertEqual(sorted(round(np.hypot(*(b - a))) for a, b in rows), [5, 10])

    def test_a_crosswalk_measured_on_a_photo_counts_once(self):
        painted = [[*at(-1.5, -5), *at(-1.5, 5), 0.3, 0], [*at(1.5, -5), *at(1.5, 5), 0.3, 0]]
        district, life = town(paint=painted)
        (line,) = c.crosswalks(district, life, dict(crossings=[dict(kind="parallel", lines=[p[:5] for p in painted])]))
        self.assertAlmostEqual(sh.LineString(line).distance(sh.Point(at(0, 0))), 0, delta=0.05)

    def test_a_crosswalk_halts_on_the_island_it_passes(self):
        median = band(-30, 1, -1, 1)
        # Mapped as one line over both carriageways, as one for each, and only as far as the island.
        for paint in (
            self.zebra(0, -4.8, 4.8),
            self.zebra(0, -5, -1.4) + self.zebra(0.5, 1.4, 5),
            self.zebra(0, 1.4, 5),
        ):
            district, life = town(paint=paint, islands=[median])
            (line,) = c.crosswalks(district, life, dict(crossings=[]))
            self.assertEqual(sorted(round(self.north(sh.Point(p))) for p in line), [-6, 0, 6])

    def test_a_tree_on_the_road_goes_where_its_record_says(self):
        ways = c.Ways(*town())
        for side, sign in (("N", 1), ("S", -1)):
            p = sh.Point(at(10, 1.1))
            self.assertEqual(ways.bad(p), "lane")
            q = c.place_tree(p, record(side), ways)
            self.assertAlmostEqual(self.north(q) * sign, 8, delta=0.15)
            self.assertAlmostEqual(q.x * U[0] + q.y * U[1], 10, delta=0.3)
            self.assertIsNone(ways.bad(q))

    def test_what_stands_well_stays(self):
        ways = c.Ways(*town())
        self.assertIsNone(ways.bad(sh.Point(at(0, 7))))

    def test_a_tree_on_an_island_stays(self):
        district, life = town(islands=[band(-10, 10, 3.6, 5.6) + band(-9, 9, 4, 5.2)])
        ways = c.Ways(district, life)
        self.assertIsNone(ways.bad(sh.Point(at(0, 4.6))))
        q = c.place_tree(sh.Point(at(0, 5.8)), record(spot="Terre-plein"), ways)
        self.assertTrue(ways.islands.contains(q))

    def test_a_planted_hole_in_the_road_is_an_island(self):
        life = town(gaps=[band(0, 6, 3.6, 5.6), band(20, 26, 3.6, 5.6)], cars=[[*at(3, 4.6), 0, 0, 0, 0]])[1]
        tree = [round(v, 1) for v in at(7, 4.6)]
        raised = c.raise_islands(life, [tree], {c.key(*tree): record(spot="Terre-plein Aménagé")}, sh.LineString())
        self.assertEqual((len(raised), len(life["gaps"]), len(life["islands"]), life["cars"]), (1, 1, 1, []))
        self.assertEqual(len(life["islands"][0]), 1)

    def test_no_tree_stays_in_a_lane_for_an_island_that_is_too_narrow_for_its_trunk(self):
        district, life = town(gaps=[band(0, 20, 2.9, 5.6)])
        tree = [*(round(v, 1) for v in at(10, 4.0)), 6, 0]
        records = {c.key(*tree[:2]): record(spot="Terre-plein Aménagé")}
        # What a lane at 3.6 m leaves of the hole is less than a metre wide.
        lane = sh.LineString([at(-50, 3.6), at(50, 3.6)])
        raised = c.raise_islands(life, [tree], records, lane)
        ways = c.Ways(district, life)
        ways.lanes = lane
        moved, out = c.clear_trees([tree], records, ways, raised)
        self.assertEqual(out, {})
        self.assertIn(0, moved)
        self.assertGreaterEqual(lane.distance(moved[0][1]), c.PASSING)

    def test_a_platform_joins_the_island_that_it_reaches_into(self):
        life = town(gaps=[band(0, 8, 3.6, 5.6)], islands=[band(6, 14, 3.6, 5.6)])[1]
        tree = [round(v, 1) for v in at(2, 4.6)]
        c.raise_islands(life, [tree], {c.key(*tree): record(spot="Terre-plein Aménagé")}, sh.LineString())
        self.assertEqual((len(life["gaps"]), len(life["islands"])), (0, 1))
        self.assertGreater(c.whole(life["islands"]).area, 25)

    def test_a_tree_goes_to_a_drawn_island_before_a_hole(self):
        life = town(gaps=[band(0, 6, 3.6, 5.6)], islands=[band(8, 14, 3.6, 5.6)])[1]
        tree = [round(v, 1) for v in at(7.5, 4.6)]
        found = c.raise_islands(life, [tree], {c.key(*tree): record(spot="Terre-plein Aménagé")}, sh.LineString())
        self.assertEqual((found, len(life["gaps"])), ([], 1))

    def test_a_tree_deep_in_a_building_is_left_out(self):
        district, life = town()
        district["buildings"] = [dict(rings=band(-60, 60, 11, 60))]
        ways = c.Ways(district, life)
        self.assertIsNone(c.place_tree(sh.Point(at(0, 40)), None, ways))

    def test_furniture_moves_to_the_sidewalk(self):
        ways = c.Ways(*town())
        kept, moved, out = c.clear_furniture([[*at(0, 5), 1.2, 1], [*at(0, 6.5), 0, 0]], 0.45, ways)
        self.assertEqual((len(kept), len(moved), len(out)), (2, 1, 0))
        self.assertAlmostEqual(self.north(sh.Point(kept[0][:2])), 6.45, delta=0.03)
        self.assertEqual(kept[0][2:], [1.2, 1])

    def test_lanes_lie_to_the_right_of_the_axis(self):
        line = c.lane([[[0, 0], [100, 0]], 6, 6, 0, 100, 0, 0], 2)
        self.assertAlmostEqual(line.centroid.y, 2)

    def test_opposite_streets_do_not_share_a_lane(self):
        one = [[[0, 0], [100, 0]], 6, 6, 0, 100, 1, 1, [-4, -0.6], [0, 0]]
        other = [[[100, -9], [0, -9]], 6, 6, 0, 100, 1, 1, [-4, -0.6], [0, 0]]
        alone = [[[0, 50], [100, 50]], 6, 6, 0, 100, 1, 1, [-1.7, 1.7], [0, 0]]
        self.assertEqual(c.single_lanes([one, other, alone], sh.Polygon()), 2)
        self.assertEqual((one[7], other[7], alone[7]), ([-0.6], [-0.6], [-1.7, 1.7]))


if __name__ == "__main__":
    unittest.main()
