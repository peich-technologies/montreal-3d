import unittest
from unittest.mock import patch

import numpy as np
import shapely as sh

from neighbourhood import graft, seam, share

# Three quarters around one corner. The third is in the list like the others, with nothing about it in the code.
QUARTERS = [sh.box(0, 0, 100, 100), sh.box(100, 0, 200, 100), sh.box(0, 100, 200, 200)]
SLUGS = ["one", "two", "three"]


def as_area(slug):
    """The rule as the build of an area of that name sees it, on a map whose middle is 0, 0."""
    for name in ("own", "strip", "view", "reach"):
        getattr(seam, name).cache_clear()
    return patch.multiple(seam, quarters=lambda: QUARTERS, SLUGS=SLUGS, SLUG=slug, E=0, N=0)


class Rule(unittest.TestCase):
    def tearDown(self):
        as_area("one")
        graft.edge.cache_clear()

    def test_a_thing_belongs_to_the_quarter_that_holds_its_middle(self):
        with as_area("one"):
            across = [sh.box(90, 10, 105, 20), sh.box(95, 10, 110, 20), sh.LineString([(50, 90), (50, 140)])]
            self.assertEqual(list(seam.owner(across)), [1, 2, 3])

    def test_an_outline_that_only_touches_a_quarter_belongs_to_the_nearest(self):
        with as_area("one"):
            self.assertEqual(list(seam.owner([sh.box(-30, 10, 5, 20), sh.box(190, 190, 260, 260)])), [1, 3])

    def test_what_touches_no_quarter_belongs_to_nobody(self):
        with as_area("one"):
            self.assertEqual(list(seam.owner([sh.Point(-5, 50), sh.box(-20, 0, -10, 10)])), [0, 0])

    def test_the_nearest_quarter_is_the_first_of_the_shortest_distances(self):
        spots = sh.points(np.random.default_rng(2).uniform(-300, 500, (40, 30, 2)))
        spots[0, :3] = sh.points([(100, 50), (100, 100), (250, 100)])
        with as_area("one"):
            plain = np.stack([sh.distance(q, spots) for q in QUARTERS]).argmin(0)
            np.testing.assert_array_equal(seam.nearest(spots), plain)
            self.assertEqual(seam.nearest(sh.points(np.zeros((0, 2)))).tolist(), [])

    def test_every_place_belongs_to_exactly_one_area(self):
        spots = np.random.default_rng(1).uniform(-20, 220, (500, 2)) * [1, -1]
        kept = []
        for slug in SLUGS:
            with as_area(slug):
                kept.append(seam.mine_local(spots))
        self.assertTrue((np.sum(kept, 0) == 1).all())

    def test_an_area_looks_over_its_edges_and_not_where_nobody_is_built(self):
        with as_area("one"):
            self.assertTrue(seam.view().contains(sh.box(0, 0, 200, 200)))
            self.assertAlmostEqual(seam.reach().bounds[0], -seam.VERGE)


def life(**lists):
    empty = {name: [] for name in [*share.PLACES, "wires", "names", "unwalked"]}
    return empty | lists


class Streets(unittest.TestCase):
    def tearDown(self):
        as_area("one")
        graft.edge.cache_clear()

    def test_lists_keep_pointing_at_the_same_things(self):
        streets = life(
            poles=[[150, -50], [90, -50], [80, -50]],
            wires=[[1, 2], [0, 1], [2, 85, -40, 6], [0, 160, -50, 6]],
            names=["Bélanger", "Boyer", "Drolet"],
            plates=[[150, -10, 0, 0, 1, 1], [50, -10, 2, 0, 0, 1]],
        )
        with as_area("one"):
            own, other = share.share_life(streets)
        self.assertEqual((own["poles"], own["wires"]), ([[90, -50], [80, -50]], [[0, 1], [1, 85, -40, 6]]))
        self.assertEqual((own["names"], own["plates"]), (["Bélanger", "Drolet"], [[50, -10, 1, 0, 0, 1]]))
        self.assertEqual(other["poles"], [[150, -50]])

    def test_two_neighbours_share_out_a_street_with_nothing_lost_or_twice(self):
        cars = [[x, -y, 0, 0, 0, 0] for x in range(5, 200, 10) for y in range(5, 200, 10)]
        found = []
        for slug in SLUGS:
            with as_area(slug):
                found += share.share_life(life(cars=cars))[0]["cars"]
        self.assertEqual(sorted(found), sorted(cars))

    def test_a_graft_changes_a_published_street_only_along_the_edge(self):
        published = life(cars=[[10, -50, 0], [95, -50, 0], [105, -50, 0], [160, -50, 0]], poles=[[20, -50], [90, -50]], wires=[[0, 1]])
        build = life(cars=[[12, -50, 0], [94, -50, 0]], poles=[[21, -50], [90, -50], [92, -50]], wires=[[1, 2], [0, 1]])
        with as_area("one"), patch.multiple(graft, E=0, N=0):
            graft.edge.cache_clear()
            out = graft.graft_life(published, build)
        self.assertEqual(out["cars"], [[10, -50, 0], [94, -50, 0]])
        self.assertEqual(out["poles"], [[20, -50], [90, -50], [92, -50]])
        self.assertEqual(out["wires"], [[0, 1], [1, 2]])


if __name__ == "__main__":
    unittest.main()
