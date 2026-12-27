import gzip
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from neighbourhood.build_area import Build, Step, call, code_files, digest
from neighbourhood.drawn import undrawn


class Chain(unittest.TestCase):
    """Three steps: one makes a list, one adds to it in place, one copies it."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.source, self.list, self.copy = (self.root / n for n in ("source.json", "list.json", "copy.json"))
        self.source.write_text("[1]")
        self.ran = []

        def step(name, act, reads, writes):
            return Step(name, lambda: (self.ran.append(name), act()), name, reads=reads, writes=writes)

        def add():
            self.list.write_text(json.dumps(json.loads(self.list.read_text()) + [self.extra]))

        self.extra = 2
        self.steps = [
            step("make", lambda: self.list.write_text(self.source.read_text()), [self.source], [self.list]),
            step("add", add, [self.list], [self.list]),
            step("copy", lambda: self.copy.write_text(self.list.read_text()), [self.list], [self.copy]),
        ]

    def build(self, **more):
        self.ran.clear()
        Build(self.root / "kept", self.steps, **more).run()
        return self.ran

    def test_runs_in_order_and_then_has_nothing_to_do(self):
        self.assertEqual(self.build(), ["make", "add", "copy"])
        self.assertEqual(self.copy.read_text(), "[1, 2]")
        self.assertEqual(self.build(), [])

    def test_a_changed_source_runs_what_depends_on_it(self):
        self.build()
        self.source.write_text("[5]")
        self.assertEqual(self.build(), ["make", "add", "copy"])
        self.assertEqual(self.copy.read_text(), "[5, 2]")

    def test_an_edit_in_place_starts_again_from_the_file_before_it(self):
        self.build()
        self.steps[1].version = "changed"
        self.extra = 3
        self.assertEqual(self.build(), ["add", "copy"])
        self.assertEqual(self.list.read_text(), "[1, 3]")

    def test_an_unchanged_result_spares_the_steps_after_it(self):
        self.build()
        self.steps[1].version = "same result"
        self.assertEqual(self.build(), ["add"])
        self.assertEqual(self.list.read_text(), "[1, 2]")

    def test_a_lost_file_comes_back(self):
        self.build()
        self.list.unlink()
        self.assertEqual(self.build(), [])
        self.assertEqual(self.list.read_text(), "[1, 2]")

    def test_says_which_source_is_missing(self):
        self.source.unlink()
        with self.assertRaisesRegex(SystemExit, "make needs .*source.json"):
            self.build()

    def test_says_when_a_step_left_no_file(self):
        self.steps[0].act = lambda: None
        with self.assertRaisesRegex(SystemExit, "make did not write .*list.json"):
            self.build()


class Drawings(unittest.TestCase):
    """A map with a height for each home, a step that uses all of it, and a slow one that adds a tree and ignores the homes."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.map, self.cars = self.root / "map.bin", self.root / "cars.json"
        self.homes, self.ran, self.told = [3], [], []
        town = lambda: {"buildings": [{"id": 1, "h": 9, "faces": [], "homes": self.homes}, {"id": 2, "h": 7, "faces": []}], "trees": self.trees}
        self.trees = [1]
        read = lambda: json.loads(gzip.decompress(self.map.read_bytes()))
        write = lambda data: self.map.write_bytes(gzip.compress(json.dumps(data, separators=(",", ":")).encode(), 9, mtime=0))

        def plant():
            data = read()
            self.cars.write_text(json.dumps([b["h"] for b in data["buildings"]]))
            write(data | {"trees": [*data["trees"], 2]} | self.more(data))

        self.more = lambda data: {}

        def step(name, act, reads, writes, **more):
            return Step(name, lambda: (self.ran.append(name), act()), name, reads=reads, writes=writes, **more)

        self.steps = [
            step("map", lambda: write(town()), [], [self.map]),
            step("plant", plant, [self.map], [self.map, self.cars], views={self.map: undrawn}),
            step("count", lambda: None, [self.map], []),
        ]

    def again(self, **more):
        self.ran.clear()
        self.steps[0].version += "."
        Build(self.root / "kept", self.steps, **more).run()
        return self.ran, self.map.read_bytes()

    def test_new_heights_pass_a_step_that_ignores_them_as_if_it_had_run(self):
        self.again()
        self.homes = [4, 5]
        ran, fast = self.again()
        self.assertEqual(ran, ["map", "count"])
        self.homes = [6]
        self.again()
        self.homes = [4, 5]
        ran, slow = self.again(whole=True)
        self.assertEqual(ran, ["map", "plant", "count"])
        self.assertEqual(fast, slow)

    def test_a_change_that_the_step_uses_runs_it(self):
        self.again()
        self.trees = [1, 1]
        self.assertEqual(self.again()[0], ["map", "plant", "count"])

    def test_a_step_that_changed_the_homes_after_all_runs(self):
        self.more = lambda data: {"buildings": data["buildings"][:1]}
        self.again()
        self.homes = [4]
        self.assertEqual(self.again()[0], ["map", "plant", "count"])


class Code(unittest.TestCase):
    def test_a_step_is_the_same_in_another_folder(self):
        code = "from neighbourhood.build_area import steps; print([s.version for s in steps()])"
        found = {
            subprocess.run([sys.executable, "-c", code], env=os.environ | {"AREA": "petite-patrie"} | more, check=True, capture_output=True, text=True).stdout
            for more in ({}, {"BUILD_FOLDER": "/tmp/elsewhere"})
        }
        self.assertEqual(len(found), 1)

    def test_follows_the_imports_of_a_script(self):
        names = {p.name for p in code_files("neighbourhood/crown_sizes.py")}
        self.assertLessEqual({"crown_sizes.py", "yard_trees.py", "area.py"}, names)
        self.assertNotIn("roofs.py", names)
        self.assertIn("facades.ts", {p.name for p in code_files("street/homes.mjs")})


class Repeats(unittest.TestCase):
    def test_a_map_file_that_is_written_twice_has_the_same_bytes(self):
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        code = f"""
import time
import geopandas as gp
import shapely as sh
for name in ("one", "two"):
    gp.GeoDataFrame({{"a": [1]}}, geometry=[sh.box(0, 0, 1, 1)], crs=2950).to_file(f"{folder}/{{name}}.gpkg", layer="roofs", driver="GPKG")
    time.sleep(0.01)
"""
        call([sys.executable, "-c", code], log=folder)
        self.assertEqual(digest(folder / "one.gpkg"), digest(folder / "two.gpkg"))


class Publish(unittest.TestCase):
    """The step that carries drawn homes to the viewer, in an area and a folder of their own."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (self.root / "work/public").mkdir(parents=True)
        for name in ("district", "streets", "shops"):
            (self.root / f"work/public/{name}.bin").write_bytes(b"map")

    def published(self):
        code = "from neighbourhood.build_area import *; keep_drawn(); publish(); print(next(s.reads[-1].name for s in steps() if s.name == 'publish'))"
        env = os.environ | {"AREA": "petite-patrie", "BUILD_FOLDER": str(self.root)}
        last = subprocess.run([sys.executable, "-c", code], env=env, check=True, capture_output=True, text=True).stdout.strip()
        return json.loads(gzip.decompress((self.root / "public/district/facades.bin").read_bytes())), last

    def test_an_area_without_drawn_homes_gets_an_empty_list_and_a_place_for_credits(self):
        self.assertEqual(self.published(), ([], "shops.bin"))
        self.assertIn("La Petite-Patrie", (self.root / "public/district-sources.txt").read_text())

    def test_drawn_homes_and_their_credits_outlast_another_build(self):
        self.published()
        (self.root / "work/drawn.bin").write_bytes(gzip.compress(b'[{"name": "1 rue A"}]'))
        (self.root / "public/district-sources.txt").write_text("someone")
        self.assertEqual(self.published(), ([{"name": "1 rue A"}], "drawn.bin"))
        self.assertEqual((self.root / "public/district-sources.txt").read_text(), "someone")

    def test_homes_that_only_the_viewer_has_outlast_a_build_in_a_fresh_work_folder(self):
        self.published()
        (self.root / "public/district/facades.bin").write_bytes(gzip.compress(b'[{"name": "1 rue A"}]'))
        self.assertEqual(self.published(), ([{"name": "1 rue A"}], "drawn.bin"))


if __name__ == "__main__":
    unittest.main()
