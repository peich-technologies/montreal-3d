"""python -m unittest neighbourhood.district_test"""

import tempfile
import unittest
from pathlib import Path

import numpy as np
import rasterio
import shapely as sh

from neighbourhood.district import E, N, cells, torn_down


class TornDown(unittest.TestCase):
    street = sh.STRtree([sh.box(0, -100, 9, 100)])

    def test_a_roof_that_a_street_now_runs_through_is_gone(self):
        self.assertTrue(torn_down(sh.box(-60, -20, 12, 20), self.street))

    def test_a_roof_whose_edge_hangs_over_the_street_stays(self):
        self.assertFalse(torn_down(sh.box(-60, -20, 3, 20), self.street))
        self.assertFalse(torn_down(sh.box(-60, -20, -5, 20), self.street))


class Cells(unittest.TestCase):
    def test_a_grid_is_not_known_past_its_rim(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "ground.tif"
            place = rasterio.transform.from_origin(E - 100, N + 60, 1, 1)
            with rasterio.open(path, "w", driver="GTiff", width=200, height=120, count=1, dtype="float32", crs="EPSG:2950", transform=place, nodata=-32767) as out:
                out.write(np.full((1, 120, 200), 7, "float32"))
            block, bad = cells(path, 8)
        middle = tuple(k // 2 for k in block.shape)
        self.assertEqual((block[middle], bad[middle]), (7, False))
        # 160 m to the east and 80 m to the north lie outside.
        self.assertTrue(bad[middle[0], middle[1] + 20] and bad[middle[0] - 10, middle[1]])


if __name__ == "__main__":
    unittest.main()
