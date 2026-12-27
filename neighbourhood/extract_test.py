"""uv run --with geopandas --with rasterio python -m unittest neighbourhood.extract_test"""

import tempfile
import unittest
import zipfile
from pathlib import Path

import geopandas as gp
import numpy as np
import shapely as sh
from rasterio.transform import from_origin

from neighbourhood.extract import NONE, apart, draped, measured, repaired, triangles

PLACE = from_origin(100, 200, 1, 1)


class Grids(unittest.TestCase):
    def test_the_terrain_is_read_at_the_centre_of_each_cell(self):
        # A slope that rises one metre per metre to the east, over two triangles.
        points = np.array([[100, 190, 0], [110, 190, 10], [110, 200, 10], [100, 200, 0]], float)
        out = draped(points, np.array([[0, 1, 2], [0, 2, 3]]), (10, 12), PLACE)
        np.testing.assert_allclose(out[:, 0], 0.5, atol=1e-5)
        np.testing.assert_allclose(out[:, 9], 9.5, atol=1e-5)
        self.assertTrue((out[:, 10:] == NONE).all())

    def test_the_corners_and_triangles_of_a_terrain_file_go_by_their_numbers(self):
        path = Path(self.enterContext(tempfile.TemporaryDirectory())) / "terrain.zip"
        lines = ['<P id="7">5041733.800 294004.170 52.120</P>', '<P id="2">5041733.9 294004.25 -0.5</P>', '<P id="4">5041730 294000 1</P>', "<F>2 7 4</F>"]
        with zipfile.ZipFile(path, "w") as pack:
            pack.writestr("terrain.xml", "<Pnts>\r\n" + "\r\n".join(lines))
        points, faces = triangles(path)
        self.assertEqual(points.tolist(), [[294004.17, 5041733.8, 52.12], [294004.25, 5041733.9, -0.5], [294000, 5041730, 1]])
        self.assertEqual(faces.tolist(), [[1, 0, 2]])

    def test_a_roof_is_measured_within_its_rim(self):
        ground = np.full((20, 20), 50, "f")
        surface = ground.copy()
        surface[4:14, 4:14] = 57.26
        # The parapet is higher and does not count.
        surface[4, 4:14] = surface[13, 4:14] = 70
        roof = sh.box(104, 186, 114, 196)
        shed = sh.box(100, 181, 103, 184)
        counts, heights = measured([roof, shed], surface, ground, PLACE)
        self.assertEqual(counts.tolist(), [64, 1])
        self.assertAlmostEqual(float(heights[0]), 7.3, places=4)
        self.assertTrue(np.isnan(heights[1]))

    def test_a_repair_leaves_one_outline_without_loose_points(self):
        crossed = sh.Polygon([(0, 0), (10, 0), (10, 10), (0, 10), (0, 5), (-3, 5), (0, 5)])
        self.assertFalse(crossed.is_valid)
        mended = repaired(crossed)
        self.assertEqual(mended.geom_type, "Polygon")
        self.assertAlmostEqual(mended.area, 100)

    def test_a_roof_in_two_pieces_becomes_two(self):
        two = sh.MultiPolygon([sh.box(0, 0, 4, 3), sh.box(6, 0, 10, 3)])
        rows = gp.GeoDataFrame({"fid_source": [1, 2]}, geometry=[sh.box(20, 0, 30, 9), two], crs=2950)
        found = apart(rows)
        self.assertEqual([g.geom_type for g in found.geometry], ["Polygon"] * 3)
        self.assertEqual((list(found.index), list(found["fid_source"])), ([0, 1, 2], [1, 2, 2]))

    def test_cells_without_ground_do_not_count(self):
        ground = np.full((20, 20), NONE, "f")
        counts, heights = measured([sh.box(104, 186, 114, 196)], np.full((20, 20), 60, "f"), ground, PLACE)
        self.assertEqual(counts[0], 0)
        self.assertTrue(np.isnan(heights[0]))


if __name__ == "__main__":
    unittest.main()
