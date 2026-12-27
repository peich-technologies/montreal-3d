import math
import unittest

import numpy as np
import shapely as sh

from neighbourhood import park_shapes as shapes
from neighbourhood import ground, park_games, park_grounds, parks


class ParkTest(unittest.TestCase):
    def photo(self, paint):
        photo = parks.Aerial.__new__(parks.Aerial)
        photo.origin = np.array([0.0, 0.0])
        photo.rgb = np.full((400, 500, 3), (70, 90, 60), "f")
        paint(photo.rgb)
        return photo

    def test_line_templates_have_the_official_sizes(self):
        size = np.ptp(np.array(shapes.tennis(23.77, 10.97)[0]), 0)
        self.assertAlmostEqual(max(size), 23.77, places=2)
        self.assertAlmostEqual(min(size), 10.97, places=2)

    def test_offset_matches_the_viewer(self):
        x, z = shapes.offset((5, 6, np.pi / 2), 2, 1)
        self.assertAlmostEqual(x, 6)
        self.assertAlmostEqual(z, 4)

    def test_a_foul_line_reaches_the_fence_of_a_large_field(self):
        for side in (40, 150):
            field = sh.box(0, 0, side, side)
            self.assertAlmostEqual(parks.foul_line(field, (2, side / 2, 0), 1), (side / 2) * math.sqrt(2) - 0.5, 1)

    def test_paving_keeps_a_lawn_but_covers_a_parked_car(self):
        def paint(rgb):
            rgb[50:350, 50:450] = (130, 130, 125)
            rgb[200:300, 100:200] = (70, 90, 60)
            rgb[100:115, 300:322] = (150, 40, 40)

        found = parks.plazas(self.photo(paint), sh.box(1, 1, 98, 78))
        self.assertTrue(found.contains(sh.Point(62, 21.5)))
        self.assertFalse(found.contains(sh.Point(30, 50)))
        self.assertTrue(found.contains(sh.Point(70, 60)))

    def test_a_small_grey_patch_is_not_a_plaza(self):
        def paint(rgb):
            rgb[100:150, 100:150] = (130, 130, 125)

        self.assertTrue(parks.plazas(self.photo(paint), sh.box(1, 1, 98, 78)).is_empty)

    def test_a_ground_under_a_roof_has_nothing_outdoors(self):
        hall = sh.box(0, 0, 40, 40)
        self.assertIsNone(park_grounds.outdoors(sh.box(5, 5, 20, 20), hall))
        self.assertAlmostEqual(park_grounds.outdoors(sh.box(30, 0, 60, 20), hall).area, 400)
        # A wall through the middle leaves the larger side.
        self.assertAlmostEqual(park_grounds.outdoors(sh.box(-10, 10, 60, 20), hall).area, 200)

    def test_surfaces_never_overlap(self):
        park = parks.Park(None)
        park.surface("asphalt", sh.box(0, 0, 10, 10))
        park.surface("clay", sh.box(5, 0, 12, 10))
        (_, a), (_, b) = park.surfaces
        self.assertLess(a.intersection(b).area, 1e-6)

    def test_triangles_cover_the_surface(self):
        t = np.array(parks.triangles(sh.box(1, 1, 20, 13))).reshape(-1, 3, 2) / 100
        self.assertAlmostEqual(sum(sh.Polygon(p).area for p in t), 19 * 12, delta=0.5)

    def test_the_stadium_keeps_its_ground_free(self):
        walls, dug, yard, replaced = parks.landmark_ground()
        u, v = parks.json.loads(parks.STADIUM.read_text())["rogers"]
        site = parks.json.loads(parks.STADIUM.read_text())["site"]
        for court in ((0, 0), (u, v)):
            spot = sh.Point(shapes.offset(site, *court))
            self.assertTrue(walls.contains(spot))
            self.assertTrue(dug.contains(spot))
        self.assertGreater(yard.difference(walls).area, 1500)
        self.assertGreater(walls.area, 20000)
        self.assertIn(2657, replaced)


class GroundsTest(unittest.TestCase):
    def test_a_path_is_rounded_but_keeps_its_ends(self):
        bent = park_grounds.rounded([(0, 0), (20, 0), (20, 20)])
        self.assertEqual(tuple(bent[0]), (0, 0))
        self.assertEqual(tuple(bent[-1]), (20, 20))
        self.assertGreater(len(bent), 5)
        self.assertLess(sh.LineString(bent).distance(sh.Point(20, 0)), 1.6)

    def test_lamps_keep_their_distance(self):
        park, taken = parks.Park(None), []
        for line in ([(0, 0), (100, 0)], [(0, 1), (100, 1)]):
            park_grounds.lamps(park, line, taken)
        posts = park.items["lamp"]
        self.assertEqual(len(posts), len(taken))
        self.assertLess(len(posts), 6)
        self.assertTrue(all(abs(p[1]) > 1 for p in posts))

    def test_football_has_a_line_every_five_yards(self):
        lines = shapes.football(137.2, 59.4)
        across = [l for l in lines if len(l) == 2 and l[0][0] == l[1][0] and abs(l[0][1] - l[1][1]) > 50]
        self.assertEqual(len(across), 23)

    def test_play_equipment_stays_apart_inside_its_area(self):
        park, area = parks.Park(None), sh.box(5, 5, 30, 25)
        photo = parks.Aerial.__new__(parks.Aerial)
        photo.origin, photo.rgb = np.array([0.0, 0.0]), np.full((200, 200, 3), (120, 110, 100), "f")
        park.photo = photo
        park_games.playground(park, area, 3)
        spots = [sh.Point(i[:2]) for items in park.items.values() for i in items]
        self.assertGreater(len(spots), 5)
        self.assertTrue(all(area.contains(p) for p in spots))
        self.assertGreater(min(a.distance(b) for a in spots for b in spots if a is not b), 1)


class BakeTest(unittest.TestCase):
    def test_edges_are_measured_in_metres_across_bands(self):
        inside = np.zeros((1200, 40), np.uint8)
        inside[:, 20:] = 255
        d = ground.edges(inside, 2)
        self.assertEqual(d.shape, (600, 20))
        self.assertTrue((d[:, 11] > 0).all() and (d[:, 8] < 0).all())
        self.assertLess(np.ptp(d, 0).max(), 0.05)

    def test_grey_ground_is_asphalt_and_bright_ground_gravel(self):
        photo = np.full((40, 120, 3), 90, np.uint8)
        photo[:, 60:] = 175
        made = ground.materials(photo)
        np.testing.assert_allclose(made[20, 10] / made[20, 10].mean(), ground.ASPHALT / ground.ASPHALT.mean(), atol=0.02)
        self.assertGreater(made[20, 110].mean(), 0.18)

    def test_spread_fills_what_is_hidden(self):
        colour = np.full((64, 64, 1), 0.3, "f")
        weight = np.ones((64, 64), "f")
        weight[20:40, 20:40] = 0
        colour[20:40, 20:40] = 9
        np.testing.assert_allclose(ground.spread(colour, weight, 2), 0.3, atol=0.01)


if __name__ == "__main__":
    unittest.main()
