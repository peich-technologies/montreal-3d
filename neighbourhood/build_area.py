"""Build everything that the viewer shows of one neighbourhood, from open data.

    AREA=petite-patrie python -m neighbourhood.build_area            the whole of it
    AREA=petite-patrie python -m neighbourhood.build_area --list     the steps, and which are due
    AREA=petite-patrie python -m neighbourhood.build_area roofs      up to and including one step

The area comes from street/app/villeray/areas.json. A step runs again when its code or a file that it
reads has changed. Several steps correct a file that an earlier one wrote, so each step's files are
kept as it left them, and a step starts from those instead of from its own last result.

Newly drawn homes change the height and the walls of a few homes. A step that ignores those (`views`) does
not run again for them: its last result gets the homes of today. `--whole` runs it all the same.
"""

import argparse
import ast
import gzip
import hashlib
import inspect
import json
import os
import re
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path
from typing import Callable

from neighbourhood import area, seam
from neighbourhood.area import AREA_RUNS, BESIDE, CITY, DATA, MAP, PHOTO, PLACE, PUBLIC, ROOT, WORK
from neighbourhood.drawn import CREDITS, DRAWN, carried, credits, earlier, undrawn, walled

GEO = ["geopandas", "rasterio", "scipy", "opencv-python-headless"]
STREET = WORK / "street"
AROUND = AREA_RUNS / "around"
# How many processes may work at once.
JOBS = int(os.environ.get("BUILD_JOBS") or os.cpu_count())
DISTRICT, GREENERY = PUBLIC / "district", PUBLIC / "greenery"
LANDMARKS = area.PARKS / "landmarks-osm.json"
# GeoPackage notes when a layer was written. With a day that stands still, the same layers are the same file.
STILL = {"OGR_CURRENT_DATE": "2000-01-01T00:00:00.000Z"}


@dataclass
class Step:
    name: str
    act: Callable
    version: str
    reads: list = field(default_factory=list)
    writes: list = field(default_factory=list)
    # What the step uses of a file, by path, where that is not all of it.
    views: dict = field(default_factory=dict)


@cache
def code_files(script):
    """A script and what it imports from this repository."""
    found, left = set(), [ROOT / script]
    while left:
        path = left.pop().resolve()
        if path in found or not path.is_file():
            continue
        found.add(path)
        text = path.read_text()
        if path.suffix == ".py":
            for node in ast.walk(ast.parse(text)):
                names = []
                if isinstance(node, ast.ImportFrom) and node.module:
                    names = [node.module, *(f"{node.module}.{a.name}" for a in node.names)]
                elif isinstance(node, ast.Import):
                    names = [a.name for a in node.names]
                left += [ROOT / (n.replace(".", "/") + ".py") for n in names if n.split(".")[0] in ("neighbourhood", "row")]
        elif path.suffix in (".mjs", ".ts", ".tsx"):
            for name in re.findall(r"""(?:from|import)\s*\(?["'](\.[^"']+)["']""", text):
                left += [path.parent / name, path.parent / (name + ".ts"), path.parent / (name + ".tsx")]
    return frozenset(found)


def placeless(argument):
    """An argument without the folder of this checkout or build, which has no influence on a result."""
    return str(argument).replace(str(WORK), "work").replace(str(ROOT), "")


def version(script, *arguments):
    digest = hashlib.sha256(repr(tuple(map(placeless, arguments))).encode())
    for path in sorted(code_files(script)):
        digest.update(path.read_bytes())
    return digest.hexdigest()


def digest(path):
    """What tells a file, or a folder of files, from another one."""
    if path.is_dir():
        return hashlib.sha256("".join(p.name + digest(p) for p in sorted(path.iterdir())).encode()).hexdigest()
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def put(source, dest):
    """A copy that takes no room on the disk while both stay the same."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.is_dir() and not dest.is_symlink():
        shutil.rmtree(dest)
    else:
        dest.unlink(missing_ok=True)
    subprocess.run(["cp", "-cR" if sys.platform == "darwin" else "-R", str(source), str(dest)], check=True)


def unpacked(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def packed(data, ascii_=False):
    return gzip.compress(json.dumps(data, separators=(",", ":"), ensure_ascii=ascii_).encode(), 9, mtime=0)


class Build:
    def __init__(self, folder, steps, say=print, whole=False):
        self.folder, self.steps, self.say, self.whole = folder, steps, say, whole
        self.log = folder / "build.json"
        self.done = json.loads(self.log.read_text()) if self.log.exists() else {}
        self.sources = {}

    def kept(self, step, path):
        return self.folder / step.name / f"{step.writes.index(path)}-{path.name}"

    def writer(self, step, path):
        """The last step before this one that wrote a file."""
        before = self.steps[: self.steps.index(step)]
        return next((s for s in reversed(before) if path in s.writes), None)

    def source(self, step, path):
        if not path.exists():
            raise SystemExit(f"{step.name} needs {path}, which no step makes. street/README.md says where it comes from.")
        stat = path.stat()
        known = self.done.get("sources", {}).get(str(path))
        if not path.is_dir() and known and known[:2] == [stat.st_size, stat.st_mtime_ns]:
            print_of = known[2]
        else:
            print_of = digest(path)
        self.sources[str(path)] = [stat.st_size, stat.st_mtime_ns, print_of]
        return print_of

    def key(self, step):
        """What a result depends on: the code and every file read."""
        found = [step.version]
        for path in step.reads:
            maker = self.writer(step, path)
            print_of = self.done[maker.name]["files"][maker.writes.index(path)] if maker else self.source(step, path)
            if path in step.views and not self.whole:
                print_of = self.seen(step.views[path], self.kept(maker, path) if maker else path, print_of)
            found.append(print_of)
        return hashlib.sha256(json.dumps(found).encode()).hexdigest()

    def seen(self, view, path, print_of):
        """What tells the used part of a file from that of another one."""
        known = self.done.setdefault("views", {}).setdefault(view.__name__, {})
        if print_of not in known:
            known[print_of] = hashlib.sha256(json.dumps(view(unpacked(path))).encode()).hexdigest()
        return known[print_of]

    def before(self, step):
        """The files that a step corrects while it ignores a part of them, as they reach it."""
        found = {}
        for path in step.writes:
            maker = path in step.views and self.writer(step, path)
            if maker:
                found[path.name] = self.done[maker.name]["files"][maker.writes.index(path)]
        return found

    def carry(self, step):
        """Bring the ignored part of a step's results up to date. False where that cannot be done, so that the step has to run."""
        last = self.done[step.name]
        for path in step.writes:
            now = self.before(step).get(path.name)
            if not now or last.get("before", {}).get(path.name) == now:
                continue
            kept = self.kept(step, path)
            result = unpacked(kept)
            how = next((a for a in (False, True) if packed(result, a) == kept.read_bytes()), None)
            fresh = carried(result, unpacked(self.kept(self.writer(step, path), path)))
            if how is None or fresh is None:
                return False
            # A new file, since the old one may share its place on the disk.
            kept.unlink()
            kept.write_bytes(packed(fresh, how))
            last["files"][step.writes.index(path)] = digest(kept)
            last.setdefault("before", {})[path.name] = now
            self.save()
        return True

    def due(self, step):
        """Whether a step has to run, as far as the steps before it are done."""
        if any((maker := self.writer(step, p)) and maker.name not in self.done for p in step.reads):
            return True
        last = self.done.get(step.name)
        return not last or last["key"] != self.key(step) or not all(self.kept(step, p).exists() for p in step.writes)

    def save(self):
        self.done["sources"] = self.sources
        self.folder.mkdir(parents=True, exist_ok=True)
        self.log.write_text(json.dumps(self.done, indent=1))

    def perform(self, step):
        for path in {*step.reads, *step.writes}:
            maker = self.writer(step, path)
            if maker:
                put(self.kept(maker, path), path)
        for path in step.writes:
            path.parent.mkdir(parents=True, exist_ok=True)
        key, before, began = self.key(step), self.before(step), time.time()
        step.act()
        lost = [p for p in step.writes if not p.exists()]
        if lost:
            raise SystemExit(f"{step.name} did not write {', '.join(map(str, lost))}")
        for path in step.writes:
            put(path, self.kept(step, path))
        took = time.time() - began
        self.done[step.name] = {"key": key, "files": [digest(p) for p in step.writes], "seconds": round(took, 1), "before": before}
        self.save()
        self.say(f"{step.name}: {took:.0f} s, " + ", ".join(f"{p.name} {size(p) / 1000:,.0f} KB" for p in step.writes), flush=True)

    def run(self):
        for step in self.steps:
            if self.due(step) or not self.carry(step):
                self.perform(step)
        # Every file ends as the last step that wrote it left it.
        last = {path: step for step in self.steps for path in step.writes}
        for path, step in last.items():
            if not path.exists() or digest(path) != self.done[step.name]["files"][step.writes.index(path)]:
                put(self.kept(step, path), path)
        self.save()


def size(path):
    return sum(size(p) for p in path.iterdir()) if path.is_dir() else path.stat().st_size


def call(command, folder=ROOT, env=None, log=WORK / "log"):
    log.mkdir(parents=True, exist_ok=True)
    name = next((c.rsplit(".", 1)[-1] for c in command if c.startswith("neighbourhood.")), Path(command[-1]).stem)
    with open(log / f"{name}.log", "w") as out:
        done = subprocess.run(command, cwd=folder, env=(env or os.environ) | STILL, stdout=out, stderr=subprocess.STDOUT)
    if done.returncode:
        tail = (log / f"{name}.log").read_text().splitlines()[-12:]
        raise SystemExit("\n".join([f"{name} stopped. The end of {log / f'{name}.log'}:", *(line[:300] for line in tail)]))


def python(module, *arguments, geo=False, hands=1):
    """How to run a module here with so many processes, or beside geopandas, which the project's Python lacks."""
    line = ["-m", f"neighbourhood.{module}", *map(str, arguments)]
    shared = os.environ | {"HANDS": str(hands)}
    if not geo:
        return lambda: call([sys.executable, *line], env=shared)
    alone = {k: v for k, v in shared.items() if k != "PYTHONPATH"}
    beside = [part for name in GEO for part in ("--with", name)]
    return lambda: call(["uv", "run", "--no-project", *beside, "python", *line], env=alone)


def node(script, *arguments):
    # `clashes/world.mjs` reads what stands across the edge.
    across = {**os.environ, "ACROSS": str(WORK / "beside.json")}
    return lambda: call(["node", script, *map(str, arguments)], ROOT / "street", across)


def keep_drawn():
    """Drawn homes that only the viewer's folder has, as in a fresh work folder, become the build's own again."""
    facades = DISTRICT / "facades.bin"
    if not DRAWN.exists() and earlier(facades):
        put(facades, DRAWN)


def publish():
    """The first form of the files that later steps correct, the homes drawn from photos and a place for their credits."""
    for name in ("district", "streets", "shops"):
        put(WORK / f"public/{name}.bin", DISTRICT / f"{name}.bin")
    if DRAWN.exists():
        put(DRAWN, DISTRICT / "facades.bin")
    else:
        (DISTRICT / "facades.bin").write_bytes(gzip.compress(b"[]", 9, mtime=0))
    CREDITS.write_text(credits())


def steps():
    """Every step in its order, with the files it reads and those it writes."""
    surface, ground, canopy = (DATA / f"{n}.tif" for n in ("surface", "ground", "canopy"))
    lots = [WORK / "lots" / f"{n}.json" for n in ("addresses", "roofs", "fronts")]
    roll = WORK / "lots/assessments.gpkg"
    aerial = WORK / "elevation/aerial.tif"
    first = [WORK / f"public/{n}.bin" for n in ("district", "streets", "shops")]
    outlines = WORK / "public/district.json"
    district, streets, shops, facades, life, roofs, lanes, parks = (
        DISTRICT / f"{n}.bin" for n in ("district", "streets", "shops", "facades", "streetlife", "roofs", "lanes", "parks")
    )
    forest, yard_trees, yards = (GREENERY / f"{n}.bin" for n in ("forest", "yard-trees", "yards"))
    around, plain = PUBLIC / "around/around.bin", PUBLIC / "around/streets.bin"
    views = [PUBLIC / "around" / f"{n}.webp" for n in ("near", "near-phone", "far", "far-phone", "water")]
    zone, bikes, fuel = (PLACE / f"{n}.json" for n in ("zone", "bixiStations", "fuelStations"))
    wayside, across = PUBLIC / "signs/wayside.bin", WORK / "beside.json"
    wider = [AROUND / n for n in ("roads.json", "near.json", "motorway.json", "tall.json", "water.json", "dem.npz", "s2.npz", "ortho.npz")]
    parks_map, osm = area.PARKS / "district-osm.json", STREET / "osm.json"
    city = [STREET / f"{n}.json" for n in ("geolocalisation-des-bornes-fontaines", "puisards-egouts", "regards-egouts", "ruelles-vertes", "feux-tous", "indicateurs-de-condition-des-ruelles")]
    crossings, trees = CITY / "feux-pietons.json", STREET / "arbres-publics.csv"
    homes = [DISTRICT / n for n in ("homes.bin", "patterns.bin", "grounds.bin", "shells", "homes")]
    town = [district, shops, roofs, parks]
    signs = [PUBLIC / "signs" / n for n in ("faces.webp", "faces-phone.webp", "faces.json")]

    # An area that joins the list becomes a neighbour of others.
    listed = ROOT / "street/app/villeray/areas.json"

    found = []
    town_only = {district: undrawn}

    def step(name, reads, writes, act=None, arguments=(), geo=False, script=None, views={}, hands=1):
        hands = min(hands, JOBS)
        script = script or f"neighbourhood/{name}.py"
        run = act or (node(script.split("/", 1)[1], *arguments) if script.endswith(".mjs") else python(Path(script).stem, *arguments, geo=geo, hands=hands))
        code = hashlib.sha256(inspect.getsource(act).encode()).hexdigest() if act else version(script, *arguments)
        found.append(Step(name, run, code, reads, writes, views))

    step("extract", [], [MAP, surface, ground, canopy], geo=True)
    step("gather", [MAP], [PHOTO, osm, STREET / "features.json", STREET / "gtfs.zip", parks_map, LANDMARKS, *city, trees, crossings, *wider], geo=True)
    step("newer", [MAP, wider[1]], [MAP], geo=True)
    step("beside", [seam.QUARTERS, seam.PARTS, listed], [BESIDE], geo=True)
    step("elevation", [MAP, surface, ground], [aerial, WORK / "elevation/roofs.json"])
    step("lots", [MAP], [*lots, roll], geo=True)
    step("strip", [MAP, surface, ground, *lots, roll], [WORK / "strip/district.json"], arguments=["--surface"], geo=True)
    step("district", [MAP, surface, ground, canopy, *lots, WORK / "strip/district.json", WORK / "elevation/roofs.json"], [first[0], outlines])
    step("cycling", [MAP, BESIDE], [WORK / "cycling/routes.json"], geo=True)
    step("markings", [MAP, BESIDE], [WORK / "markings/markings.json"])
    step("signs", [MAP, BESIDE, WORK / "cycling/routes.json", WORK / "markings/markings.json"], [first[1]])
    step("shops", [outlines], [first[2]])
    step("publish", first + [DRAWN] * DRAWN.exists(), [district, streets, shops, facades], act=publish)
    step("street_names", [MAP, streets], [streets], geo=True)
    step("home_heights", [district, facades, surface, ground], [district], hands=4)
    step("side_walls", [district, facades], [district])
    step("parks", [district, parks_map, LANDMARKS, surface, ground, PHOTO], [parks], views=town_only)
    step("forest", [district, facades, canopy, ground, aerial], [forest, GREENERY / "cover.webp"])
    step("crown_sizes", [district, forest, canopy, ground, PHOTO], [forest], arguments=[DATA, PHOTO], views=town_only | {forest: undrawn}, hands=3)
    step("yard_trees", [MAP, district, forest, canopy, ground, PHOTO], [yard_trees], arguments=[DATA, PHOTO], views=town_only | {forest: undrawn}, hands=3)
    step("widen", [district, forest, BESIDE, ground], [district, forest])
    step("street_life", [MAP, *city, osm, parks_map, LANDMARKS, trees, PHOTO, district, streets, forest, yard_trees], [life, district, streets, forest, yard_trees], arguments=[STREET], views=town_only | {forest: undrawn}, hands=3)
    step("walking-signals", [life, district, crossings], [life], arguments=[crossings], script="street/walking-signals.mjs", views=town_only)
    step("street_signs", [life, STREET / "features.json", STREET / "gtfs.zip"], [wayside], arguments=[STREET])
    step("bixi", [district, life, streets], [bikes], arguments=[STREET / "bixi"], views=town_only)
    step("share", [seam.QUARTERS, seam.PARTS, listed, life, district, streets, forest, yard_trees, wayside], [life, district, streets, forest, yard_trees, wayside, across])
    step("roofs", [district, life, roll, PHOTO, surface, ground], [roofs], views={district: walled}, hands=3)
    step("lanes", [district, life, roll, STREET / "indicateurs-de-condition-des-ruelles.json"], [lanes], views=town_only)
    step("ground", [MAP, BESIDE, district, parks, surface, ground, PHOTO, wider[0]], [DISTRICT / n for n in ("ground.webp", "ground-phone.webp", "cover.webp", "cover-phone.webp", "turf.webp")], arguments=[AROUND], views=town_only, hands=3)
    step("forecourts", [district, aerial], [yards])
    step("around", [district, *wider], [around, *views], arguments=[AROUND], views=town_only, hands=3)
    step("zone", [district, around], [zone], arguments=[area.NAME], views=town_only)
    step("spots", [MAP], [PLACE / "spots.json"])
    step("plain_streets", [district, around, zone, wider[0]], [plain], arguments=[AROUND], views=town_only, hands=2)
    step("fuel", [district, plain, roll, surface, ground], [fuel], arguments=[STREET / "fuel", roll, surface, ground])
    for season, day in {"summer": "2025-08-08", "winter": "2026-12-25"}.items():
        lists = [CITY / "works" / season / f"{n}.csv" for n in ("permits", "impacts")]
        step(f"works {season}", lists, [PLACE / f"{season}.json"], arguments=[season, day, *lists], script="street/works.mjs")
    places = [bikes, fuel, PLACE / "summer.json", PLACE / "winter.json"]
    step("share_places", [seam.QUARTERS, seam.PARTS, listed, *places], places)
    step("homes", [facades, *town, fuel, bikes, zone], homes, script="street/homes.mjs")
    step("make-room", [*homes, *town, life, lanes, yard_trees, forest, yards, streets, wayside, fuel, bikes, zone, across], [life, lanes, yard_trees, forest], script="street/make-room.mjs")
    step("sign-faces", [life, streets, wayside, CITY / "faces"], signs, arguments=[CITY / "faces"], script="street/sign-faces.mjs")
    step("first-ground", [DISTRICT / "ground.webp", DISTRICT / "cover.webp"], [DISTRICT / "ground-first.webp", DISTRICT / "cover-first.webp"], script="street/first-ground.mjs")
    return found


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("last", nargs="?", help="stop after this step")
    parser.add_argument("--whole", action="store_true", help="also run the steps that ignore what changed")
    parser.add_argument("--list", action="store_true", help="show the steps and which are due")
    asked = parser.parse_args()
    if area.PILOT:
        # Its sources were gathered one by one, and its homes are drawn from photos.
        raise SystemExit("Villeray is built step by step: set BUILD_FOLDER and run one script at a time")
    keep_drawn()
    plan = steps()
    names = [s.name for s in plan]
    if asked.last:
        if asked.last not in names:
            raise SystemExit(f"No step {asked.last}. The steps are {', '.join(names)}")
        plan = plan[: names.index(asked.last) + 1]
    build = Build(WORK / "steps", plan, whole=asked.whole)
    if asked.list:
        for s in plan:
            print("due " if build.due(s) else "done", s.name)
    else:
        began = time.time()
        build.run()
        print(f"{area.NAME} is ready in {PUBLIC} after {time.time() - began:.0f} s")
