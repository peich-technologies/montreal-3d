import unittest

from neighbourhood.forest import girth


class GirthTest(unittest.TestCase):
    def test_a_measured_trunk_keeps_its_width(self):
        self.assertEqual(girth(35.0), (35, True))
        self.assertEqual(girth("7.5"), (7.5, True))

    def test_a_trunk_that_the_city_did_not_measure_gets_a_usual_width_and_says_so(self):
        for missing in (None, float("nan"), "", 0, 0.0):
            self.assertEqual(girth(missing), (14, False))


if __name__ == "__main__":
    unittest.main()
