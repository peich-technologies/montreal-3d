import unittest

import numpy as np

from neighbourhood.island import places


class Places(unittest.TestCase):
    def test_the_roll_and_the_map_write_a_street_the_same_way(self):
        self.assertEqual(places.plain("boulevard Henri-Bourassa Est  (ANJ+MTE+MTL+MTN)"), places.plain("Boulevard Henri-Bourassa Est"))
        self.assertEqual(places.plain("rue de l'Église"), "rue de l'eglise")

    def test_numbers_that_only_fill_a_field_are_no_houses(self):
        self.assertEqual([places.is_house(n) for n in (0, 1, 21670, 99999, 99483)], [False, True, True, False, False])

    def test_runs_give_back_the_row(self):
        row = [0, 0, 3, 3, 3, 1]
        said = places.runs(row)
        self.assertEqual(said, [2, 0, 3, 3, 1, 1])
        self.assertEqual(np.repeat(said[1::2], said[::2]).tolist(), row)

    def test_a_straight_street_keeps_its_ends_and_a_bent_one_its_corner(self):
        straight = [[n, n * 2.0, 0] for n in range(100, 200, 4)]
        self.assertEqual(places.thinned(straight)[:, 0].tolist(), [100, 196])
        bent = [[n, min(n, 150) * 2.0, max(0, n - 150) * 2.0] for n in range(100, 202, 2)]
        kept = places.thinned(bent)
        self.assertIn(150, kept[:, 0].tolist())
        rows = np.array(bent)
        for column in (1, 2):
            self.assertLessEqual(np.abs(np.interp(rows[:, 0], kept[:, 0], kept[:, column]) - rows[:, column]).max(), places.SLACK)


if __name__ == "__main__":
    unittest.main()
