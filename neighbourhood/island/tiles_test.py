import gzip
import unittest

import numpy as np
import shapely as sh

from neighbourhood.area import ROOT
from neighbourhood.island import buildings, tiles

FIXTURE = ROOT / "street/island-example.bin"


def example():
    """A square with two houses, a street through its middle, a pond, a bridge and a tree."""
    corner = (1000, 2000)
    homes = sh.orient_polygons(np.array([sh.box(1010, 1950, 1018, 1962), sh.box(1018, 1950, 1030, 1960)]), exterior_cw=False)
    count, x, z = tiles.outline_lists(homes, corner, 10)
    box = sh.box(1000, 1488, 1512, 2000)
    road, x1, z1 = tiles.ground_lists(np.array([sh.box(900, 1900, 1600, 1910)]), box, corner, 10, 0.2, 2)
    pond, x2, z2 = tiles.ground_lists(np.array([sh.box(1300, 1600, 1400, 1700).difference(sh.box(1340, 1640, 1360, 1660))]), box, corner, 10, 0.2, 2)
    level = np.round(np.arange(-1, 66)[None] * np.ones((67, 1)) * 10).astype(int)
    return {
        "heights": np.diff(level, axis=1, prepend=np.r_[0, level[:-1, 0]][:, None]), "quarter": np.repeat([[0] * 32 + [5] * 32], 64, 0),
        "floor": [10, 12], "low": [-8, -8], "tall": [70, 60], "rise": [0, 25], "angle": [0, 0], "kind": [buildings.ROW, buildings.HOUSE], "wall": [0, 5], "roof": [0, 3],
        "storeys": [2, 2], "flags": [2, 6], "home": [0, 5], "touch": [5, 0], "rings": [1, 1], "corners": count, "x": tiles.steps(x), "z": tiles.steps(z), "faces": [2, 0, 1, 1] * 2,
        "roadRings": road, "roadX": x1, "roadZ": z1, "waterRings": pond, "waterX": x2, "waterZ": z2,
        "axisPoints": [2], "axisX": tiles.steps([0, 5120]), "axisZ": tiles.steps([950, 950]), "axisClass": [6], "axisWay": [1], "axisWidth": [50], "axisName": [0], "names": np.frombuffer("Rue Émile".encode(), "u1"),
        "deckPoints": [3], "deckX": tiles.steps([100, 600, 1100]), "deckZ": tiles.steps([3000, 3000, 3000]), "deckY": [20, 80, 20], "deckRise": [0, 28, 0], "deckKind": [0], "deckWidth": [60], "deckHome": [0], "deckTouch": [0],
        "treeX": [500], "treeZ": [700], "treeTall": [60], "treeKind": [2], "treeHome": [0],
    }  # fmt: skip


class Tiles(unittest.TestCase):
    def test_the_example_that_the_reader_is_tested_with_is_what_this_writes(self):
        made = tiles.packed(example())
        self.assertTrue(FIXTURE.exists(), "Write it with python -m neighbourhood.island.tiles_test write")
        self.assertEqual(gzip.decompress(made), gzip.decompress(FIXTURE.read_bytes()))

    def test_what_does_not_fit_is_refused(self):
        with self.assertRaises(ValueError):
            tiles.packed({"tall": [70000]})
        with self.assertRaises(ValueError):
            tiles.packed({"colour": [1]})

    def test_no_pillar_stands_on_a_roadway(self):
        deck = np.array([[0, 0, 8, 7], [30, 0, 8, 7], [60, 0, 8, 7.0]])
        roads = sh.STRtree([sh.box(26, 2, 34, 50)])
        nowhere = sh.STRtree([sh.LineString([(0, 900), (9, 900)])])
        self.assertEqual(tiles.over_road(deck, 12, roads, nowhere, np.array([10])).tolist(), [False, True, False])
        self.assertEqual(tiles.over_road(deck, 3, roads, nowhere, np.array([10])).tolist(), [False, False, False])

    def test_no_pillar_stands_on_a_street_that_is_only_a_line(self):
        deck = np.array([[0, 0, 8, 7], [30, 0, 8, 7], [60, 0, 8, 7.0]])
        surfaces = sh.STRtree([sh.box(0, 900, 1, 901)])
        crossing, own = sh.LineString([(34, -50), (34, 50)]), sh.LineString([(-20, 0), (90, 0)])
        said = lambda width: tiles.over_road(deck, 3, surfaces, sh.STRtree([own, crossing]), np.array([12, width])).tolist()
        self.assertEqual(said(10), [False, True, False])
        # A narrow one passes beside the pillar, and the street on the deck itself counts for nothing.
        self.assertEqual(said(5), [False, False, False])

    def test_ground_is_joined_and_clipped(self):
        box = sh.box(0, 0, 512, 512)
        count, x, z = tiles.ground_lists(np.array([sh.box(-50, 10, 100, 20), sh.box(100, 10, 700, 20)]), box, (0, 512), 10, 0.2, 2)
        self.assertEqual(list(count), [4])
        self.assertEqual((np.cumsum(x).min(), np.cumsum(x).max()), (0, 5120))
        self.assertEqual((np.cumsum(z).min(), np.cumsum(z).max()), (4920, 5020))


if __name__ == "__main__":
    import sys

    if sys.argv[1:] == ["write"]:
        FIXTURE.write_bytes(tiles.packed(example()))
    else:
        unittest.main()
