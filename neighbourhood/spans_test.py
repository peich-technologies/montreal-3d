"""python -m unittest neighbourhood.spans_test"""

import unittest

import numpy as np
import shapely as sh

from neighbourhood.spans import at, levelled, spans

X, Y, STEP = 1000, 2000, 8


def grid(ground):
    """A square of 400 m whose heights a function of east and south gives."""
    x, z = np.meshgrid(np.arange(0, 401, STEP), np.arange(0, 401, STEP))
    return ground(x, z).astype("f")


def line(*points):
    return sh.LineString([(X + x, Y - z) for x, z in points])


def profile(block, *points):
    path = line(*points)
    spots = sh.get_coordinates(sh.line_interpolate_point(path, np.arange(0, path.length, 2)))
    return at(spots, block, np.zeros(block.shape, bool), X, Y, STEP)


class Spans(unittest.TestCase):
    # A railway from north to south on a bank 7 m above a street that comes from the west in a cut.
    bank = staticmethod(lambda x, z: np.where((np.abs(z - 200) < 12) & (np.abs(x - 200) > 22), 20.0, 27.0))
    # An expressway in a trench 6 m deep, which a street crosses on a bridge.
    trench = staticmethod(lambda x, z: np.where(np.abs(x - 200) < 20, 14.0, 20 + x / 100))

    def test_a_street_under_a_railway_stays_low(self):
        roads = [({"highway": "secondary", "tunnel": "yes", "lanes": "2"}, line((176, 200), (224, 200)))]
        block = grid(self.bank)
        self.assertGreater(profile(block, (100, 200), (300, 200)).max(), 26)
        after = levelled(block, np.zeros(block.shape, bool), X, Y, STEP, spans(roads))
        np.testing.assert_allclose(profile(after, (100, 200), (300, 200)), 20, atol=0.01)
        # The bank beside the street stays.
        self.assertEqual(after[10, 25], 27)

    def test_one_side_is_enough_where_the_survey_ends(self):
        roads = [({"highway": "secondary", "tunnel": "yes"}, line((176, 200), (224, 200)))]
        block = grid(self.bank)
        bad = np.zeros(block.shape, bool)
        bad[:, 27:] = True
        after = levelled(block, bad, X, Y, STEP, spans(roads))
        np.testing.assert_allclose(profile(after, (100, 200), (220, 200)), 20, atol=0.01)
        # The street goes on behind the bank, where the ground was only filled in from the bank.
        block = np.where(bad, 27, block)
        after = levelled(block, bad, X, Y, STEP, spans(roads))
        np.testing.assert_allclose(profile(after, (100, 200), (250, 200)), 20, atol=0.01)
        # What the survey saw beside the street stays as it is.
        self.assertTrue((after[~bad] == levelled(block, bad, X, Y, STEP, spans(roads))[~bad]).all())
        self.assertEqual(after[21, 30], 27)

    def test_two_halves_side_by_side_give_the_same_ground_in_any_order(self):
        # Two areas get the same ways from the map, one after the other and drawn from either end.
        tags = {"highway": "secondary", "tunnel": "yes"}
        one, two = line((176, 198), (224, 198)), line((224, 204), (176, 204))
        block = grid(lambda x, z: self.bank(x, z) + np.where(z > 201, 0.3, 0))
        known = np.zeros(block.shape, bool)
        a = levelled(block, known, X, Y, STEP, spans([(tags, one), ({**tags, "name": "B"}, two)]))
        b = levelled(block, known, X, Y, STEP, spans([({**tags, "name": "B"}, two.reverse()), (tags, one.reverse())]))
        np.testing.assert_array_equal(a, b)

    def test_a_bridge_carries_its_street_over_a_trench(self):
        # In two pieces, as they often come.
        tags = {"highway": "tertiary", "bridge": "yes", "name": "Boulevard Gouin"}
        roads = [(tags, line((170, 200), (200, 200))), (tags, line((200, 200), (230, 200)))]
        block = grid(self.trench)
        after = levelled(block, np.zeros(block.shape, bool), X, Y, STEP, spans(roads))
        steps = np.abs(np.diff(profile(after, (100, 200), (300, 200)))) / 2
        self.assertLess(steps.max(), 0.06)
        self.assertEqual(after[5, 25], 14)

    def test_a_bridge_over_a_street_that_the_map_draws_does_not_close_it(self):
        over = ({"highway": "tertiary", "bridge": "yes"}, line((170, 200), (230, 200)))
        below = ({"highway": "residential"}, line((200, 100), (200, 300)))
        self.assertEqual(spans([over, below]), [])
        # One that only starts where the bridge ends does not lie below it.
        self.assertEqual(len(spans([over, ({"highway": "residential"}, line((230, 200), (230, 300)))])), 1)

    def test_level_streets_and_long_tunnels_are_left_alone(self):
        flat = grid(lambda x, z: 20 + 0 * x)
        known = np.zeros(flat.shape, bool)
        short = spans([({"highway": "secondary", "tunnel": "yes"}, line((176, 200), (224, 200)))])
        np.testing.assert_array_equal(levelled(flat, known, X, Y, STEP, short), flat)
        self.assertEqual(spans([({"highway": "motorway", "tunnel": "yes"}, line((0, 200), (390, 200)))]), [])
        self.assertEqual(spans([({"highway": "footway", "tunnel": "yes"}, line((0, 200), (39, 200)))]), [])


if __name__ == "__main__":
    unittest.main()
