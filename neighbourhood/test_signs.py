import csv
import unittest

import shapely as sh

from neighbourhood import signs


class SignsTests(unittest.TestCase):
    def test_remove_inactive_and_offstreet(self):
        with signs.survey()[0].open(encoding="utf-8-sig") as f:
            samples = [r for _, r in zip(range(3000), csv.DictReader(f))]
        valid = [item for item in samples if signs.installed(item)]
        self.assertTrue(valid)
        self.assertEqual({r["DESCRIPTION_REP"] for r in valid}, {"Réel"})
        self.assertFalse(any(r["PAS_SUR_RUE"] == "1" for r in valid))
        self.assertFalse(any("Enlever" in r["DESCRIPTION_RAC"] for r in valid))

    def test_drolet(self):
        data = signs.build()
        pole = next(row for row in data if row["id"] == 35702)
        self.assertAlmostEqual(pole["x"], 94.87, delta=0.12)
        self.assertAlmostEqual(pole["z"], 632.02, delta=0.12)
        self.assertEqual({s["code"] for s in pole["signs"]}, {"SU-PT-A", "R-PE"})
        signs_by_code = {s["code"]: s for s in pole["signs"]}
        self.assertEqual(
            signs_by_code["SU-PT-A"]["text"], r"\P 13h30-15h30 JEUDI 1 AVRIL AU 1 DEC"
        )
        self.assertEqual(signs_by_code["R-PE"]["arrow"], 2)
        self.assertLess(pole["normal"][1], -0.65)
        self.assertTrue(all(len(p["signs"]) >= 1 for p in data))
        ids = [s["id"] for p in data for s in p["signs"]]
        self.assertGreater(len(ids), 4500)
        self.assertEqual(len(ids), len(set(ids)))

    def test_public_pack(self):
        data = signs.transport()
        self.assertTrue(any(r["id"] == 22336 for r in data["routes"]))
        self.assertGreater(len(data["poles"]), 3500)
        self.assertEqual(len(data["poles"]), len({p["id"] for p in data["poles"]}))
        for p in data["poles"]:
            for item in p["signs"]:
                self.assertIn(item["arrow"], [0, 2, 3, 8])
                self.assertTrue(
                    item["text"].startswith(("P ", chr(92) + "P", chr(92) + "A"))
                )


class PermitSectorTest(unittest.TestCase):
    def test_resident_sectors_use_the_number_in_the_borough_label(self):
        self.assertEqual(signs.sector_number({"SECTEUR_NO": "Secteur 20"}), 20)
        self.assertEqual(signs.sector_number({"Description": "Secteur 01"}), 1)
        with self.assertRaises(ValueError):
            signs.sector_number({"Description": "Zone 02"})

    def test_sidewalk_poles_can_stand_just_outside_the_zone_of_their_parking_lane(self):
        zones = [(sh.box(0, 1, 10, 8), 19)]
        point = sh.Point(5, 0)
        # The sign faces the road to the north (negative z).
        self.assertEqual(signs.permit_sector(point, [], zones, [0, -1]), 19)
        self.assertIsNone(signs.permit_sector(point, [], zones, [0, 1]))
        self.assertIsNone(signs.permit_sector(sh.Point(5, -5), [], zones, [0, -1]))
        zones.append((sh.box(0, 1.5, 10, 9), 20))
        self.assertIsNone(signs.permit_sector(point, [], zones, [0, -1]))

    def test_segment_beside_the_pole_wins_over_the_zone(self):
        segments = [(sh.box(0, 0, 10, 2), 383)]
        zones = [(sh.box(-50, -50, 50, 50), 20), (sh.box(40, -50, 90, 50), 33)]
        self.assertEqual(signs.permit_sector(sh.Point(5, 4), segments, zones), 383)
        self.assertEqual(signs.permit_sector(sh.Point(5, 30), segments, zones), 20)
        self.assertIsNone(signs.permit_sector(sh.Point(45, 30), segments, zones))
        self.assertIsNone(signs.permit_sector(sh.Point(200, 0), segments, zones))


