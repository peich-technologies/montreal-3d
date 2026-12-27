import unittest

import numpy as np
import shapely as sh

from neighbourhood.island import openmap


class OpenMap(unittest.TestCase):
    def test_a_river_that_leaves_the_map_is_closed_and_its_island_is_not_water(self):
        # A river 20 m wide that runs on from a lake to the end of the frame, with an island in it.
        banks = [sh.LineString([(130, 40), (50, 40), (50, 60)]), sh.LineString([(50, 60), (130, 60)])]
        island = sh.LinearRing([(70, 45), (80, 45), (80, 55), (70, 55)])
        lakes = np.array([sh.box(0, 10, 50, 90), sh.box(60, 80, 80, 90), sh.box(60, 10, 80, 20)])
        found = openmap.closed(np.array([*banks, sh.LineString(island)]), np.array([island]), lakes, sh.box(0, 0, 100, 100))
        self.assertEqual([f.area for f in found], [50 * 20 - 100])


    def test_the_outline_of_a_bridge_is_no_ground(self):
        said = [{"man_made": "bridge", "layer": "1"}, {"man_made": "pier"}, {"highway": "pedestrian"}]
        self.assertEqual([openmap.kind_of_area(t) for t in said], [None, "squares", "squares"])

    def test_an_empty_shop_is_no_shop(self):
        said = [{"shop": "books"}, {"shop": "vacant"}, {"amenity": "cafe"}, {"amenity": "bench"}, {}]
        self.assertEqual([openmap.is_shop(t) for t in said], [True, False, True, False, False])


if __name__ == "__main__":
    unittest.main()
