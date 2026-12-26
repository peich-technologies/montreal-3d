import unittest

from neighbourhood.measure import lanes, measure


class Measure(unittest.TestCase):
    def test_a_plain_number(self):
        self.assertEqual([measure("3"), measure("2.5"), measure("2,5"), measure(4)], [3, 2.5, 2.5, 4])

    def test_a_unit_after_the_number_is_left_out(self):
        self.assertEqual([measure("2.5m"), measure("146 m"), measure("2ç")], [2.5, 146, 2])

    def test_a_range_is_its_middle(self):
        self.assertEqual([measure("1-2"), measure("2 - 3"), measure("2 et 3")], [1.5, 2.5, 2.5])

    def test_of_a_list_the_first_counts(self):
        self.assertEqual(measure("4;-3"), 4)

    def test_feet_become_metres(self):
        self.assertAlmostEqual(measure("10'"), 3.048)
        self.assertAlmostEqual(measure("10 ft"), 3.048)
        self.assertAlmostEqual(measure("5'6\""), 1.6764)

    def test_what_says_no_size_is_none(self):
        self.assertEqual([measure(t) for t in (None, "", "inconnu", "0", "-3")], [None] * 5)

    def test_lanes_are_counted_however_they_are_written(self):
        self.assertEqual([lanes({"lanes": t}) for t in ("4", "3;2", "2.0", "2-3")], [4, 3, 2, 2])
        self.assertEqual([lanes(t) for t in ({}, {"lanes": ""}, {"lanes": "oui"}, {"lanes": "0"})], [0] * 4)


if __name__ == "__main__":
    unittest.main()
