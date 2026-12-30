import unittest

from neighbourhood.photo_reserve import reserve


class ReserveTest(unittest.TestCase):
    def test_protects_every_view_of_sparse_neighbours_across_areas(self):
        fronts = {(1, "a"): list("abcdef"), (2, "b"): ["a"], (2, "c"): list("bghijk")}
        self.assertEqual(reserve(fronts), {"b"})

    def test_keeps_five_distinct_working_views(self):
        fronts = {"a": list("abcdef"), "b": list("bcdefg"), "c": list("ghijkk")}
        held = reserve(fronts)
        self.assertEqual(held, {"a"})
        for views in fronts.values():
            self.assertGreaterEqual(len(set(views) - held), min(5, len(set(views))))

    def test_an_empty_or_small_group_never_loses_a_photo(self):
        self.assertEqual(reserve({"a": [], "b": ["a", "b"], "c": list("ccdefg")}), set())


if __name__ == "__main__":
    unittest.main()
