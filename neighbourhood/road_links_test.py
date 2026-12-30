import unittest

from neighbourhood.road_links import missing_links


class Crossing(unittest.TestCase):
    def test_follow_only_the_missing_direction_to_the_next_junction(self):
        axes = [[[(0, 0), (50, 0)], 4, 5, 4, 47, 1, 1]]
        edges = [((50, 0), (80, 5)), ((80, 5), (122, 7))]
        next_streets = [[[(122, 7), (180, 7)], 8, 8, 3, 52, 1, 0]]
        added = list(missing_links(axes, next_streets, edges))
        self.assertEqual([row[0] for row in added], [[(50, 0), (80, 5), (122, 7)]])
        self.assertEqual(list(missing_links(axes, next_streets + added, edges)), [])
        self.assertEqual(list(missing_links(axes, next_streets, edges[:1])), [])
        self.assertEqual(list(missing_links(axes, next_streets, [(b, a) for a, b in edges])), [])
