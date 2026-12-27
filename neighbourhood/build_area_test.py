import gzip
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

from neighbourhood.build_area import ROOT, Build, Step, call, code_files, digest, quarters_listed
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

    def test_what_reads_a_file_that_a_step_did_not_write_yet_is_due(self):
        """`--list` asks this of every step after an update of the code gave one of them another file to write."""
        self.build()
        extra = self.root / "extra.json"
        self.steps[0].writes.append(extra)
        self.steps[2].reads.append(extra)
        self.assertTrue(Build(self.root / "kept", self.steps).due(self.steps[2]))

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


class Fetched(unittest.TestCase):
    """Two steps that read a file of the whole city, which the first of them fetches."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.shared, self.ran, self.asked = self.root / "city.csv", [], 0

        def fetch():
            if not self.shared.exists():
                self.asked += 1
                threading.Event().wait(0.05)
                self.shared.write_text("city")

        def step(name):
            out = self.root / f"{name}.json"
            return Step(name, lambda: (self.ran.append(name), fetch(), out.write_text(name)), name, writes=[out], optional=[self.shared])

        self.steps = [step("one"), step("two")]

    def build(self):
        self.ran.clear()
        Build(self.root / "kept", self.steps, say=lambda *a, **k: None, jobs=4, memory=12).run()
        return self.ran

    def test_a_file_is_asked_for_once_and_does_not_count_as_a_change(self):
        self.assertEqual(self.build(), ["one", "two"])
        self.assertEqual(self.asked, 1)
        self.assertEqual(self.build(), [])

    def test_a_newer_copy_runs_the_steps_that_read_it(self):
        self.build()
        self.shared.write_text("city of today")
        self.assertEqual(sorted(self.build()), ["one", "two"])

    def test_a_copy_that_was_deleted_is_fetched_by_the_first_that_needs_it(self):
        self.build()
        self.shared.unlink()
        # It comes back as it was, so the second step has nothing to do.
        self.assertEqual(self.build(), ["one"])
        self.assertEqual(self.build(), [])


class Declared(unittest.TestCase):
    """What the steps of an area say that they depend on."""

    def shown(self, code, **env):
        line = [sys.executable, "-c", "from neighbourhood.build_area import *; plan = {s.name: s for s in steps()}; " + code]
        done = subprocess.run(line, env=os.environ | {"AREA": "petite-patrie"} | env, check=True, capture_output=True, text=True)
        return done.stdout.strip()

    def test_every_step_reads_its_own_place_and_which_areas_are_listed(self):
        versions = [self.shown("print([s.version for s in plan.values() if s.act is not publish])", **env) for env in ({}, {"LISTED": "villeray petite-patrie"}, {"AREA": "rosemont-2"})]
        one, fewer, other = (v.split(", ") for v in versions)
        self.assertFalse(set(one) & set(fewer) or set(one) & set(other))

    def test_only_the_quarters_of_the_other_areas_count(self):
        listed = json.loads((Path(__file__).parents[1] / "street/app/villeray/areas.json").read_text())
        start = [a | {"start": [0, 0], "boroughs": []} for a in listed]
        self.assertEqual(quarters_listed(listed), quarters_listed(start))
        self.assertNotEqual(quarters_listed(listed), quarters_listed(listed[:-1]))

    def test_a_script_of_the_viewer_knows_only_the_facts_that_its_step_declares(self):
        code = "import './here.mjs'; import { fuelStations } from './app/villeray/fuelPlan.ts'; console.log(fuelStations.length > 0)"
        found = [
            subprocess.run(["node", "--input-type=module", "-e", code], cwd=ROOT / "street", env=os.environ | {"AREA": "petite-patrie"} | env, capture_output=True, text=True).stdout.split()
            for env in ({}, {"FACTS": ""}, {"FACTS": "fuelStations"})
        ]
        self.assertEqual(found, [["true"], ["false"], ["true"]])
        self.assertEqual(self.shown("print(facts(plan['homes'].reads)); print(facts(plan['walking-signals'].reads))").splitlines(), ["fuelStations bixiStations zone"])


class AtOnce(unittest.TestCase):
    """Steps that do not depend on each other run together, and those that share a file keep their order."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.town = self.root / "town.json"
        self.order, self.running, self.most = [], set(), 0
        self.lock = threading.Lock()

    def step(self, name, reads=(), writes=(), act=lambda: None, meet=None, **more):
        """`meet` is a barrier that only opens when all of its steps run at the same time."""

        def run():
            with self.lock:
                self.running.add(name)
                self.most = max(self.most, len(self.running))
            if meet:
                meet.wait(5)
            act()
            for path in writes:
                if not path.exists() or path not in reads:
                    path.write_text(name)
            with self.lock:
                self.running.remove(name)
                self.order.append(name)

        return Step(name, run, name, reads=list(reads), writes=list(writes), **more)

    def build(self, *steps, **more):
        Build(self.root / "kept", list(steps), say=lambda *a, **k: None, **{"jobs": 4, "memory": 12, **more}).run()

    def test_steps_without_a_common_file_run_together(self):
        meet = threading.Barrier(2)
        self.build(self.step("one", writes=[self.root / "1"], meet=meet), self.step("two", writes=[self.root / "2"], meet=meet))
        self.assertEqual(sorted(self.order), ["one", "two"])

    def test_two_that_read_the_same_file_run_together(self):
        meet = threading.Barrier(2)
        self.build(
            self.step("make", writes=[self.town]),
            self.step("one", [self.town], [self.root / "1"], meet=meet),
            self.step("two", [self.town], [self.root / "2"], meet=meet),
        )

    def test_a_step_that_corrects_a_file_waits_for_those_that_read_it_before(self):
        seen = []
        read = lambda: (threading.Event().wait(0.1), seen.append(self.town.read_text()))
        self.build(
            self.step("make", writes=[self.town]),
            self.step("read", [self.town], [self.root / "1"], read),
            self.step("correct", [self.town], [self.town], lambda: self.town.write_text("corrected")),
            self.step("read again", [self.town], [self.root / "2"], read),
        )
        self.assertEqual(seen, ["make", "corrected"])
        self.assertEqual(self.order, ["make", "read", "correct", "read again"])

    def test_no_more_run_together_than_the_processes_allow(self):
        self.build(*(self.step(str(n), writes=[self.root / str(n)], act=lambda: threading.Event().wait(0.02)) for n in range(5)), jobs=2)
        self.assertEqual(self.most, 2)

    def test_two_that_need_more_memory_than_there_is_wait_for_each_other(self):
        self.build(*(self.step(str(n), writes=[self.root / str(n)], act=lambda: threading.Event().wait(0.02), room=7) for n in range(3)))
        self.assertEqual(self.most, 1)

    def test_a_step_that_asks_for_more_than_there_is_still_runs_alone(self):
        self.build(self.step("large", writes=[self.root / "1"], room=40, hands=9), self.step("small", writes=[self.root / "2"]))
        self.assertEqual((sorted(self.order), self.most), (["large", "small"], 1))

    def test_what_most_others_wait_for_goes_first(self):
        a, b, c = (self.root / n for n in "abc")
        self.build(
            self.step("end", writes=[self.root / "end"]), self.step("a", writes=[a]), self.step("b", [a], [b]), self.step("c", [b], [c]), jobs=1,
        )
        self.assertEqual(self.order, ["a", "b", "end", "c"])

    def test_when_one_fails_the_others_that_run_are_kept(self):
        meet = threading.Barrier(2)

        def fail():
            raise SystemExit("bad stopped")

        good = self.step("good", writes=[self.root / "1"], meet=meet)
        with self.assertRaisesRegex(SystemExit, "bad stopped"):
            self.build(self.step("bad", writes=[self.root / "2"], act=fail, meet=meet), good, self.step("later", [self.root / "2"]))
        self.assertEqual(self.order, ["good"])
        self.assertFalse(Build(self.root / "kept", [good]).due(good))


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
