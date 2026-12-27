import math
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np

from neighbourhood.street_signs import Streets, apart, beyond_kerb, bus_lines, facing, grouped, on_right

# One street that runs east, five metres to each kerb.
TWO_WAY = Streets([[[[0, 0], [100, 0]], 5, 5, 0, 0, 0, 0]])
ONE_WAY = Streets([[[[0, 0], [100, 0]], 5, 5, 0, 0, 0, 1]])
EAST, WEST = 0, math.pi


class StreetSigns(unittest.TestCase):
    def test_a_sign_faces_the_traffic_on_its_side(self):
        # Those who drive east keep to the south, which lies at positive z.
        south, north = np.array([50, 6]), np.array([50, -6])
        self.assertLess(apart(facing(TWO_WAY.beside(south, 16), south, None, "max30"), WEST), 0.01)
        self.assertLess(apart(facing(TWO_WAY.beside(north, 16), north, None, "max30"), EAST), 0.01)

    def test_one_way_streets_turn_their_signs_to_the_only_traffic(self):
        at = np.array([50, -6])
        near = ONE_WAY.beside(at, 16)
        self.assertLess(apart(facing(near, at, EAST + 1.4, "max30"), WEST), 0.01)
        self.assertLess(apart(facing(near, at, WEST - 1.4, "noEntry"), EAST), 0.01)

    def test_a_post_never_stands_on_the_road(self):
        spot = beyond_kerb(TWO_WAY, np.array([50, 3.5]))
        self.assertAlmostEqual(spot[1], 5.55)

    def test_signs_seen_twice_hang_once_and_use_the_post_that_is_there(self):
        found = [("max30", np.array([50, 6.0]), WEST, 9), ("max30", np.array([53, 6.0]), WEST, 4), ("school", np.array([50.5, 6.2]), WEST, 5)]
        posts = grouped(found, TWO_WAY, {"lamps": ([[51, 5.8, 0]], 4)})
        self.assertEqual(len(posts), 1)
        spot, on, hung = posts[0]
        self.assertEqual((list(spot), on, [k for k, _ in hung]), ([51, 5.8], "lamps", ["school", "max30"]))

    def test_the_side_of_a_sign_is_that_of_its_drivers(self):
        self.assertTrue(on_right(TWO_WAY, np.array([50, 6]), WEST))
        self.assertFalse(on_right(TWO_WAY, np.array([50, -6]), WEST))


class BusLines(unittest.TestCase):
    def archive(self):
        path = Path(self.enterContext(tempfile.TemporaryDirectory())) / "gtfs.zip"
        calls = lambda trip, stop, many: [f"{trip},08:00:00,08:00:00,{stop},1,0" for _ in range(many)]
        files = {
            "stops.txt": ["stop_id,stop_name,stop_lon,stop_lat", '7,"Jarry, coin Querbes",0,0', "07,Jarry,0,0", "8,Ball,100,0", "9,Far,5000,0"],
            "trips.txt": ["route_id,trip_id,trip_headsign", "80,a,Nord", "80,b,Sud", "365,c,Nord", "16,d,Graham", "92,e,Ouest"],
            "stop_times.txt": ["trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type", *calls("c", "07", 9), *calls("a", "07", 12), *calls("d", "07", 20), *calls("e", "07", 8), *calls("b", "8", 9), *calls("b", "9", 30)],
        }
        with zipfile.ZipFile(path, "w") as pack:
            for name, rows in files.items():
                pack.writestr(name, ("\ufeff" + "\r\n".join(rows) + "\r\n").encode())
        return path

    def test_the_lines_of_a_stop_come_from_the_timetable_day_lines_first(self):
        # Two stops lie at the same place: the first by its number counts. A line with eight trips is a detour.
        found = bus_lines(self.archive(), [[1, 2, 0], [99, 0, 0], [1000, 1000, 0]], lambda lon, lat: (lon, lat))
        self.assertEqual(found, [[1, 2, "16", "80 Nord", "365 Nord"], [99, 0, "80 Sud"]])


if __name__ == "__main__":
    unittest.main()
