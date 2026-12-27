import unittest

import numpy as np

from neighbourhood import city
from neighbourhood.island import elevation
from neighbourhood.island.frame import E, N, PARTS


class Elevation(unittest.TestCase):
    def test_every_part_has_one_file_of_each_kind(self):
        for part, name in PARTS.items():
            for dataset, *also in elevation.SOURCES.values():
                self.assertEqual(len(city.named(city.resources(dataset), name, *also)), 1, (part, dataset))

    def test_ground_lies_on_the_triangles(self):
        points = np.array([[0, 0, 0], [10, 0, 10], [0, 10, 0], [10, 10, 10.0]])
        faces = np.array([[0, 1, 2], [1, 3, 2]])
        ground = elevation.drape(points, faces, 0.0, 10.0, 1.0, 10, 12)
        np.testing.assert_allclose(ground[4, :10], np.arange(10) + 0.5, atol=1e-5)
        self.assertTrue(np.isnan(ground[:, 10:]).all())

    def test_nodes_lie_on_the_lattice_of_the_detailed_areas(self):
        left, top = E - 20.22, N + 20.36
        ground = np.arange(100 * 100).reshape(100, 100)
        level, first = elevation.nodes(ground, left, top)
        self.assertEqual(list(first), [-2, -2])
        # The cell of a metre that holds the node (-16, -16).
        self.assertEqual(level[0, 0], 4 * 100 + 4)


if __name__ == "__main__":
    unittest.main()
