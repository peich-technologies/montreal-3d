import gzip
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

from neighbourhood import handover


def written(root, *names):
    for name in names:
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(name)


class HandoverTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def test_what_is_packed_comes_out_at_the_same_place(self):
        here, there, pack = self.root / "here", self.root / "there", self.root / "pack.zip"
        written(here, "runs/areas/city/works/summer/permits.csv", "street/public/district/facades.bin")
        handover.pack(handover.files([here / "runs/areas/city", here / "street/public/district"]), pack, here)
        there.mkdir()
        self.assertEqual(handover.unpack(pack, there), 2)
        self.assertEqual((there / "street/public/district/facades.bin").read_text(), "street/public/district/facades.bin")

    def test_a_neighbour_comes_without_the_pieces_of_earlier_builds(self):
        district = self.root / "district"
        written(district, "facades.bin", "homes/aaa-1.bin", "homes/bbb-1.bin", "shells/aaa-1.bin", "shells/bbb-1.bin")
        (district / "homes.bin").write_bytes(gzip.compress(b'{"version": "bbb"}'))
        found = {str(p.relative_to(district)) for p in handover.current(district)}
        self.assertEqual(found, {"facades.bin", "homes.bin", "homes/bbb-1.bin", "shells/bbb-1.bin"})

    def test_the_city_comes_without_the_photo_and_the_files_of_boroughs(self):
        written(self.root, "arbres-publics.csv", "sheet-2018.tif", "sheet/0-0.tif", "mnt2015x.zip", "datasets/a.json", "terrarium/13/1/2.png", ".last-request", "faces/x.svg")
        found = {str(p.relative_to(self.root)) for p in handover.whole_city(self.root)}
        self.assertEqual(found, {"arbres-publics.csv", "datasets/a.json", "terrarium/13/1/2.png"})

    def test_a_pack_of_open_data_holds_no_street_photo(self):
        with mock.patch.object(handover, "neighbours", return_value=[]):
            self.assertIn(handover.EXAMPLES, handover.needed())
            self.assertNotIn(handover.EXAMPLES, handover.needed(photos=False))

    def test_a_neighbour_comes_with_what_stands_across_its_edge(self):
        written(self.root, "runs/areas/villeray/work/beside.json")
        found = handover.edges([self.root / "street/public/district", self.root / "street/public/areas/x/district"], self.root)
        self.assertEqual(found, [self.root / "runs/areas/villeray/work/beside.json"])

    def test_a_missing_input_stops_the_pack(self):
        with self.assertRaises(SystemExit):
            handover.files([self.root / "nowhere"])

    def test_nothing_is_written_outside_the_folders_that_stay_out_of_git(self):
        for name in ("../up.txt", "/tmp/x.txt", "neighbourhood/area.py", "runs/../neighbourhood/area.py", "street/public/areas/x/place/zone.json"):
            pack = self.root / "bad.zip"
            with zipfile.ZipFile(pack, "w") as z:
                z.writestr(name, "x")
            with self.assertRaises(SystemExit, msg=name):
                handover.unpack(pack, self.root)

    def test_results_hold_the_readings_and_no_picture(self):
        reader = self.root / "runs/areas/x/reader"
        written(
            reader, "b01/input.json", "b01/f000/house.json", "b01/f000/front.jpg", "b01/photos/1.jpg", "b01/photos/1.json",
            "b01-run/whole/f000.json", "b01-run/usage.jsonl", "b01-sharp/f000/front.jpg", "records.json", "refused.json", "b01/REPORT.md",
        )
        found = {str(p.relative_to(reader)) for p in handover.readings(reader)}
        self.assertEqual(found, {"b01/input.json", "b01/f000/house.json", "b01-run/whole/f000.json", "b01-run/usage.jsonl", "refused.json", "b01/REPORT.md"})


if __name__ == "__main__":
    unittest.main()
