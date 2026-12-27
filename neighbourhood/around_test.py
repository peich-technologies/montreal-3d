import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import shapely as sh
from pyproj import Transformer

from neighbourhood import around
from neighbourhood.district import E, N


def way(points, **tags):
    """An OpenStreetMap way through points given in district metres."""
    to_degrees = Transformer.from_crs(2950, 4326, always_xy=True)
    lon, lat = to_degrees.transform([p[0] + E for p in points], [N - p[1] for p in points])
    return {"type": "way", "tags": tags, "geometry": [{"lon": a, "lat": b} for a, b in zip(lon, lat)]}


class Around(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "ways.json"

    def save(self, *elements):
        self.path.write_text(json.dumps({"elements": elements}))
        return self.path

    def test_grid_lines_keep_the_edges_of_the_district(self):
        xs = around.lines(-10000, 9500, (-2048, 2048))
        self.assertTrue({-10000, -2048, 2048, 9500} <= set(xs))
        self.assertEqual(xs, sorted(xs))

    def test_ground_meets_the_district_at_its_edge(self):
        heights = np.full(449 * 513, 1200)
        level = lambda x, z: np.full(np.shape(x), 60.0)
        self.assertAlmostEqual(float(around.ground(level, heights, np.array([[2048.0]]), np.array([[0.0]]))[0, 0]), 12, 3)
        self.assertAlmostEqual(float(around.ground(level, heights, np.array([[3000.0]]), np.array([[0.0]]))[0, 0]), 60, 3)

    def test_heights_come_from_tags_first(self):
        self.assertEqual(around.storey_height({"height": "42.5 m"}, 500), 42.5)
        self.assertAlmostEqual(around.storey_height({"building:levels": "10"}, 500), 32.5)
        self.assertEqual(around.storey_height({"building": "garage"}, 200), 3)

    def test_buildings_inside_the_district_are_left_out(self):
        square = lambda x: [(x, 0), (x + 20, 0), (x + 20, 20), (x, 20), (x, 0)]
        path = self.save(way(square(0), building="yes"), way(square(500), building="yes"))
        photo = np.full((64, 64, 3), 120, np.uint8)
        rows = around.masses([(path, True)], sh.box(-100, -100, 100, 100), photo, 1000)
        self.assertEqual(len(rows), 1)
        self.assertAlmostEqual(rows[0][2] / 10, 500, delta=21)

    def test_a_building_that_stands_in_detail_across_the_border_is_not_there_twice(self):
        ring = [(500, 0), (520, 0), (520, 20), (500, 20), (500, 0)]
        path = self.save(way(ring, building="yes"))
        photo, district = np.full((8, 8, 3), 120, np.uint8), sh.box(-100, -100, 100, 100)
        self.assertEqual(len(around.masses([(path, True)], district, photo, 1000, [sh.box(515, -30, 560, 60)])), 1)
        self.assertEqual(around.masses([(path, True)], district, photo, 1000, [sh.box(490, -30, 560, 60)]), [])

    def test_a_plain_building_ends_where_one_in_detail_stands(self):
        ring = [(500, 0), (540, 0), (540, 20), (500, 20), (500, 0)]
        path = self.save(way(ring, building="yes"))
        photo, district = np.full((8, 8, 3), 120, np.uint8), sh.box(-100, -100, 100, 100)
        # A third of it lies under a large building, which reaches over the edge of the district.
        large = sh.box(400, -30, 513, 60)
        [(_, _, *steps)] = around.masses([(path, True)], district, photo, 1000, [large])
        shape = sh.Polygon(np.cumsum(np.array(steps).reshape(-1, 2), 0) / 10)
        self.assertLess(shape.intersection(large).area, 0.1)
        self.assertAlmostEqual(shape.area, 27 * 20, delta=30)

    def test_a_ramp_comes_down_where_its_bridge_ends(self):
        path = self.save(
            way([(0, 0), (400, 0)], highway="motorway", bridge="yes", lanes="3"),
            way([(400, 0), (500, 0)], highway="motorway", lanes="3"),
        )
        [(lanes, width, *rest)] = around.raised_roads(path, lambda x, z: np.zeros(np.shape(x)))
        points = np.array(rest).reshape(-1, 4) / 10
        self.assertEqual((lanes, width), (3, 132))
        self.assertAlmostEqual(points[0, 3], 8.4, 1)
        self.assertAlmostEqual(points[-1, 3], 0, 1)
        self.assertLess(np.max(np.abs(np.diff(points[:, 3])) / 12), 0.055)

    def test_an_island_stays_dry(self):
        ring = lambda r: way([(-r, -r), (r, -r), (r, r), (-r, r), (-r, -r)])["geometry"]
        river = {"type": "relation", "tags": {"natural": "water"}, "members": [{"role": "outer", "geometry": ring(400)}, {"role": "inner", "geometry": ring(100)}]}
        mask = around.water(self.save(river), (-500, -500, 500, 500), 100)
        self.assertEqual((mask[50, 50], mask[50, 80], mask[2, 2]), (0, 255, 0))


if __name__ == "__main__":
    unittest.main()
