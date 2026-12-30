import math
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np

from neighbourhood import street_signs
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

    def test_sign_posts_clear_buildings_and_traffic_without_moving_shared_hardware(self):
        band = lambda a, b: [[[0, a], [100, a], [100, b], [0, b]]]
        district = dict(road=[band(-6, 6)], junction=[], walk=[band(6, 8)], buildings=[dict(rings=band(8, 18))])
        life = dict(axes=[[[[0, 0], [100, 0]], 5, 5, 0, 0, 0, 0]], gaps=[], islands=[])
        rows = [[20, 9, "own", [["school", WEST]]], [50, 6, "lamps", [["max30", WEST]]], [80, 1.75, "own", [["pupils", WEST]]]]
        moved = street_signs.clear_posts(rows, district, life)
        self.assertEqual(moved[1], rows[1])
        for i in (0, 2):
            self.assertTrue(6.4 <= moved[i][1] < 8)
            self.assertEqual(moved[i][2:], rows[i][2:])
        self.assertEqual(street_signs.clear_posts(moved, district, life), moved)

    def test_a_directional_post_between_lanes_stays_on_its_divider(self):
        district = dict(road=[[[[0, -6], [100, -6], [100, 6], [0, 6]]]], junction=[], walk=[], buildings=[])
        life = dict(axes=[[[[0, 0], [100, 0]], 6, 6, 0, 0, 0, 0]], gaps=[], islands=[])
        rows = [[50, 0, "own", [["keepLeft", WEST]]]]
        self.assertEqual(street_signs.clear_posts(rows, district, life), rows)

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
            "stops.txt": [
                "stop_id,stop_name,stop_lon,stop_lat,location_type,stop_code",
                '7,"Jarry, coin Querbes",0,0,0,7', "07,Jarry,0,0,0,07",
                "8,Ball,100,0,0,12345", "9,Far,5000,0,0,9",
                "M,Métro,110,0,1,110", "E,Entrée,112,0,2,110",
            ],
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

    def test_a_metro_entrance_or_station_is_not_a_bus_stop(self):
        found = bus_lines(self.archive(), [[111, 0, 0]], lambda lon, lat: (lon, lat))
        self.assertEqual(found, [[111, 0, "80 Sud"]])

    def test_a_unique_stop_code_links_a_curb_to_a_displaced_timetable_point(self):
        node = lambda x, ref: {"type": "node", "lon": x, "lat": 0, "tags": {"highway": "bus_stop", "ref": ref}}
        buses = [[68, 0, 0], [120, 0, 0], [300, 0, 0], [4900, 0, 0]]
        nodes = [node(69, "12345"), node(119, "12345"), node(121, "07"), node(300, "12345"), node(4920, "9")]
        found = bus_lines(self.archive(), buses, lambda lon, lat: (lon, lat), nodes)
        self.assertEqual(found, [[68, 0, "80 Sud"]])


if __name__ == "__main__":
    unittest.main()
