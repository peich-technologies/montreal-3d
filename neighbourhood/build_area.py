"""Build everything that the viewer shows of one neighbourhood, from open data.

    AREA=petite-patrie python -m neighbourhood.build_area            the whole of it
    AREA=petite-patrie python -m neighbourhood.build_area --list     the steps, and which are due
    AREA=petite-patrie python -m neighbourhood.build_area roofs      up to and including one step

The area comes from street/app/villeray/areas.json. A step runs again when its code or a file that it
reads has changed. Several steps correct a file that an earlier one wrote, so each step's files are
kept as it left them, and a step starts from those instead of from its own last result.

Newly drawn homes change the height and the walls of a few homes. A step that ignores those (`views`) does
not run again for them: its last result gets the homes of today. `--whole` runs it all the same.

Steps that do not depend on each other run at the same time. BUILD_JOBS says with how many processes (all that the
machine has) and BUILD_MEMORY how many gigabytes they may take together (12).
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
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path
from typing import Callable

from neighbourhood import area, seam
from neighbourhood import city as city_files
from neighbourhood.area import AREA_RUNS, BESIDE, CITY, DATA, MAP, PHOTO, PLACE, PUBLIC, ROOT, WORK
from neighbourhood.quarters import quarter_of
from neighbourhood.drawn import CREDITS, DRAWN, carried, credits, earlier, undrawn, walled

GEO = ["geopandas", "rasterio", "scipy", "opencv-python-headless"]
STREET = WORK / "street"
AROUND = AREA_RUNS / "around"
# How many processes may work at once, and how many gigabytes they may take together.
JOBS, MEMORY = int(os.environ.get("BUILD_JOBS") or os.cpu_count()), float(os.environ.get("BUILD_MEMORY") or 12)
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
    # Files that need not be there: what it asks a server for where it is missing, and notes that somebody made by
    # hand. A function may name them, for those that only the city's lists know.
    optional: list = field(default_factory=list)
    # Gigabytes of memory at its largest, and how many processes it keeps busy by itself.
    room: float = 1
    hands: int = 1


def named(step):
    """The optional files of a step, by what is known now."""
    return [path for each in step.optional for path in (each() if callable(each) else [each])]


@cache
def imports(path):
    """The files of this repository that a file of code names."""
    text, left = path.read_text(), []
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
    return [found for p in left if (found := p.resolve()).is_file()]


@cache
def code_files(script):
    """A script and what it imports from this repository."""
    found, left = set(), [(ROOT / script).resolve()]
    while left:
        path = left.pop()
        if path not in found:
            found.add(path)
            left += imports(path)
    return frozenset(found)


def placeless(argument):
    """An argument without the folder of this checkout or build, which has no influence on a result."""
    return str(argument).replace(str(WORK), "work").replace(str(ROOT), "")


# What every script takes from the list of areas about its own, and which of them this build knows.
PLACE_OF = [area.HERE[k] for k in ("slug", "name", "quartier", "origin", "size", "base")] + [os.environ.get("LISTED", "")]


def quarters_listed(areas):
    """What the list of areas says about where one of them ends and the next begins."""
    return [[a["slug"], a["quartier"], a["origin"]] for a in areas]


def version(script, *arguments):
    digest = hashlib.sha256(repr((*map(placeless, arguments), PLACE_OF)).encode())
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
    data = path.read_bytes()
    return json.loads(gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data)


def packed(data, ascii_=False):
    return gzip.compress(json.dumps(data, separators=(",", ":"), ensure_ascii=ascii_).encode(), 9, mtime=0)


class Build:
    def __init__(self, folder, steps, say=print, whole=False, jobs=JOBS, memory=MEMORY):
        self.folder, self.steps, self.say, self.whole = folder, steps, say, whole
        self.jobs, self.memory = jobs, memory
        self.log = folder / "build.json"
        self.done = json.loads(self.log.read_text()) if self.log.exists() else {}
        self.sources = {}
        # Whose form of a file lies in its place now, by path.
        self.placed = {}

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
        """What a result depends on: the code, every file read and what was fetched."""
        return self.sealed(step, self.used(step))

    def sealed(self, step, used):
        """The key of a step that is done, as what it fetches lies there only then."""
        return hashlib.sha256(json.dumps([*used, *(self.source(step, p) if p.exists() else None for p in named(step))]).encode()).hexdigest()

    def used(self, step):
        found = [step.version]
        for path in step.reads:
            maker = self.writer(step, path)
            print_of = self.done[maker.name]["files"][maker.writes.index(path)] if maker else self.source(step, path)
            if path in step.views and not self.whole:
                print_of = self.seen(step.views[path], self.kept(maker, path) if maker else path, print_of)
            found.append(print_of)
        return found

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
        # An earlier version of a step may have left fewer files.
        if any((maker := self.writer(step, p)) and len(self.done.get(maker.name, {}).get("files", [])) <= maker.writes.index(p) for p in step.reads):
            return True
        last = self.done.get(step.name)
        return not last or last["key"] != self.key(step) or not all(self.kept(step, p).exists() for p in step.writes)

    def save(self):
        self.done["sources"] = self.sources
        self.folder.mkdir(parents=True, exist_ok=True)
        self.log.write_text(json.dumps(self.done, indent=1))

    def waits(self, step):
        """The names of the steps that have to be done before this one starts.

        Those that wrote what it uses, for a file that it corrects also those that read the form before, and whoever
        is going to fetch a file that it needs too."""
        before = self.steps[: self.steps.index(step)]
        makers = {maker.name for path in {*step.reads, *step.writes} if (maker := self.writer(step, path))}
        needed = {p for p in {*step.reads, *named(step)} if not p.exists()}
        return makers | {s.name for s in before if set(s.reads) & set(step.writes) or needed & set(named(s))}

    def chains(self, waits):
        """For every step how many others wait for each other behind it. The longest chain decides when a build ends."""
        found = {}
        for step in reversed(self.steps):
            found[step.name] = 1 + max((found[s] for s in found if step.name in waits[s]), default=0)
        return found

    def fits(self, step, running):
        """Whether a step has room beside those that run. One alone always has."""
        return not running or (
            sum(s.hands for s in running) + step.hands <= self.jobs and sum(s.room for s in running) + step.room <= self.memory
        )

    def begin(self, step):
        """Puts every file in the form in which a step expects it, and says what its result will depend on."""
        for path in {*step.reads, *step.writes}:
            maker = self.writer(step, path)
            if maker and self.placed.get(path) != maker.name:
                put(self.kept(maker, path), path)
                self.placed[path] = maker.name
        for path in step.writes:
            path.parent.mkdir(parents=True, exist_ok=True)
        return {"used": self.used(step), "before": self.before(step)}

    def perform(self, step):
        """Runs a step and keeps its files. This happens beside other steps, so it touches nothing that they share."""
        began = time.time()
        step.act()
        lost = [p for p in step.writes if not p.exists()]
        if lost:
            raise SystemExit(f"{step.name} did not write {', '.join(map(str, lost))}")
        for path in step.writes:
            put(path, self.kept(step, path))
        return {"files": [digest(p) for p in step.writes], "seconds": round(time.time() - began, 1)}

    def end(self, step, found):
        self.placed |= {path: step.name for path in step.writes}
        self.done[step.name] = {"key": self.sealed(step, found.pop("used")), **found}
        self.save()
        self.say(f"{step.name}: {found['seconds']:.0f} s, " + ", ".join(f"{p.name} {size(p) / 1000:,.0f} KB" for p in step.writes), flush=True)

    def run(self):
        waits = {step.name: self.waits(step) for step in self.steps}
        chains = self.chains(waits)
        left, due, ended, running, failed = list(self.steps), set(), set(), {}, None
        with ThreadPoolExecutor(len(self.steps)) as pool:
            while running or left and not failed:
                for step in [] if failed else sorted(left, key=lambda s: -chains[s.name]):
                    if not waits[step.name] <= ended:
                        continue
                    if step.name not in due and not self.due(step) and self.carry(step):
                        ended.add(step.name)
                        left.remove(step)
                        continue
                    due.add(step.name)
                    if self.fits(step, [s for s, _ in running.values()]):
                        left.remove(step)
                        known = self.begin(step)
                        running[pool.submit(self.perform, step)] = step, known
                for work in wait(running, return_when=FIRST_COMPLETED).done if running else ():
                    step, known = running.pop(work)
                    if work.exception():
                        failed = failed or work.exception()
                    else:
                        self.end(step, known | work.result())
                        ended.add(step.name)
        if failed:
            raise failed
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


def facts(reads):
    """The names of the facts about the place among some files."""
    return " ".join(p.stem for p in reads if p.parent == PLACE)


def node(script, *arguments, knows=""):
    # `clashes/world.mjs` reads what stands across the edge, also from a folder of its own, and `here.mjs` the facts that the step declares.
    given = {**os.environ, "ACROSS": str(WORK / "beside.json"), "FACTS": knows}
    return lambda: call(["node", script, *map(str, arguments)], ROOT / "street", given)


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


def surveyed(boroughs, *kinds):
    """The files of the laser survey of some boroughs, as far as the lists of the city are here to name them."""
    found = []
    for dataset, *also in kinds:
        listed = CITY / "datasets" / f"{dataset}.json"
        found.append(listed)
        if listed.exists():
            files = json.loads(listed.read_text())["resources"]
            found += [CITY / r["url"].rsplit("/", 1)[1] for b in boroughs for r in city_files.named(files, b, *also)]
    return found


def own_borough():
    """The borough of the area, once the city's file of its quarters is here."""
    if not seam.QUARTERS.exists():
        return []
    quarter = quarter_of(area.QUARTIER)
    return [f["properties"]["Arrondissement"] for f in json.loads(seam.QUARTERS.read_text())["features"] if f["properties"]["Q_sociologique"] == quarter]


def noted(name, slug=area.SLUG):
    """Where `area.hand` finds what somebody noted about a place."""
    return ROOT / "neighbourhood" / name if slug == "villeray" else ROOT / "neighbourhood/areas" / slug / name


def steps():
    """Every step in its order, with the files it reads and those it writes.

    A step may run beside others, so what it opens has to stand here: `opened.py` lists what does not."""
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

    routes, pitched, notes = WORK / "cycling/routes.json", WORK / "elevation/pitched.json", ROOT / "street/app/villeray/ground-materials.json"
    # An area that joins the list becomes a neighbour of others.
    listed = ROOT / "street/app/villeray/areas.json"
    border = [seam.QUARTERS, seam.PARTS, listed]
    # Homes that the first area lends to all, and what every area shares.
    lent = [ROOT / "street/public/district" / f"{n}.bin" for n in ("district", "shops", "facades")] if not area.PILOT else []
    portraits, cars = ROOT / "street/shop-portraits.bin", ROOT / "street/public/cars/models.bin"
    maps = [CITY / n for n in ("arbres-publics.csv", "batiments_2d_2016_arrondissements.zip", "espace_vert.json", "mobilierurbaingp.zip", "voi_chaussee_s_c22_shp.zip", "voi_intersection_s_n12_shp.zip", "voi_trottoir_s_t12_shp.zip")]
    survey = [("modele-numerique-de-surface-mns", "GeoTIFF"), ("modele-numerique-de-terrain-mnt", "2015", "XML")]
    records = "stationnement-sur-rue-signalisation-courant"

    found = []
    town_only = {district: undrawn}

    def step(name, reads, writes, act=None, arguments=(), geo=False, script=None, views={}, optional=(), room=1, hands=1):
        hands = min(hands, JOBS)
        script = script or f"neighbourhood/{name}.py"
        run = act or (node(script.split("/", 1)[1], *arguments, knows=facts(reads)) if script.endswith(".mjs") else python(Path(script).stem, *arguments, geo=geo, hands=hands))
        code = hashlib.sha256(inspect.getsource(act).encode()).hexdigest() if act else version(script, *arguments)
        found.append(Step(name, run, code, reads, writes, ({listed: quarters_listed} if listed in reads else {}) | views, list(optional), room, hands))

    step("extract", [seam.PARTS, listed], [MAP, surface, ground, canopy], geo=True, room=2, optional=[seam.QUARTERS, *maps, lambda: surveyed(own_borough(), *survey, ("modele-numerique-de-canopee-mnc", "GeoTIFF"))])
    step("gather", [MAP], [PHOTO, osm, STREET / "features.json", STREET / "gtfs.zip", parks_map, LANDMARKS, *city, trees, crossings, *wider], geo=True)
    step("newer", [MAP, wider[1]], [MAP], geo=True)
    step("beside", [seam.PARTS, listed], [BESIDE], geo=True, room=3, hands=3, optional=[seam.QUARTERS, *maps, lambda: surveyed(area.HERE["boroughs"], *survey)])
    step("elevation", [MAP, PHOTO, surface, ground], [aerial, WORK / "elevation/roofs.json", pitched])
    step("lots", [MAP], [*lots, roll], geo=True, optional=[WORK / "lots/addresses_source.json", CITY / "uniteevaluationfonciere.zip"])
    step("strip", [MAP, surface, ground, *lots, roll], [WORK / "strip/district.json"], arguments=["--surface"], geo=True)
    step("district", [MAP, BESIDE, ground, canopy, *lots[1:], WORK / "strip/district.json", WORK / "elevation/roofs.json", pitched, *border], [first[0], outlines])
    step("cycling", [MAP, BESIDE, *border], [routes], geo=True, optional=[folder / n for n in ("geobase.zip", "reseau_cyclable.geojson") for folder in (CITY, WORK / "cycling")])
    step("markings", [MAP, BESIDE, PHOTO], [WORK / "markings/markings.json"])
    step("signs", [MAP, BESIDE, routes, WORK / "markings/markings.json", *border], [first[1]], optional=[CITY / "signalisation_stationnement.csv", CITY / "datasets" / f"{records}.json", *(WORK / "curb" / n for n in ("permit_segments.json", "permit_zones.json", "signalisation_stationnement.csv", "survey.json"))])
    step("shops", [outlines, MAP], [first[2]], optional=[noted("shops_seen.json"), *(folder / f"{n}.csv" for n in ("locaux-commerciaux0", "locaux-commerciaux1", "etablissements-alimentaires0") for folder in (CITY, WORK / "shops"))])
    step("publish", first + [DRAWN] * DRAWN.exists(), [district, streets, shops, facades], act=publish)
    step("street_names", [streets, *border], [streets], geo=True, optional=[CITY / "geobase.zip", WORK / "cycling/geobase.zip"])
    step("home_heights", [district, facades, surface, ground], [district], hands=4)
    step("side_walls", [district, facades], [district])
    ponds = [AROUND / "water.json"] if area.SLUG == "le-plateau-mont-royal-1" else []
    step("parks", [MAP, district, parks_map, PHOTO, *ponds], [parks], views=town_only, optional=[noted("park_traced.json")])
    step("forest", [MAP, district, facades, canopy, ground, aerial], [forest, GREENERY / "cover.webp"])
    step("crown_sizes", [MAP, district, forest, canopy, ground, PHOTO], [forest], arguments=[DATA, PHOTO], views=town_only | {forest: undrawn}, hands=3)
    step("yard_trees", [MAP, district, forest, canopy, ground, PHOTO], [yard_trees], arguments=[DATA, PHOTO], views=town_only | {forest: undrawn}, hands=3)
    step("widen", [district, forest, BESIDE, ground, *border], [district, forest])
    step("street_life", [*city, osm, parks_map, LANDMARKS, trees, PHOTO, routes, *border, district, streets, forest, yard_trees], [life, district, streets, forest, yard_trees], arguments=[STREET], views=town_only | {forest: undrawn}, hands=3, optional=[noted("cycling_seen.json", slug) for slug in area.AREAS])
    step("walking-signals", [life, district, crossings], [life], arguments=[crossings], script="street/walking-signals.mjs", views=town_only)
    step("street_signs", [district, life, osm, STREET / "features.json", STREET / "gtfs.zip"], [wayside], arguments=[STREET], views=town_only, optional=[noted("boards_seen.json")])
    step("bixi", [district, life], [bikes], arguments=[STREET / "bixi"], views=town_only, optional=[noted("bixi_seen.json"), *(STREET / "bixi" / f"stations-{n}.json" for n in ("spring", "autumn", "winter"))])
    step("share", [*border, life, district, streets, forest, yard_trees, wayside], [life, district, streets, forest, yard_trees, wayside, across])
    step("settled", [district, life, forest, bikes], [district, forest, bikes])
    step("roofs", [district, life, roll, PHOTO, surface, ground], [roofs], views={district: walled}, room=2, hands=3)
    step("lanes", [MAP, BESIDE, district, life, roll], [lanes], views=town_only)
    step("ground", [MAP, BESIDE, district, parks, surface, ground, PHOTO, *wider[:2], *border], [DISTRICT / n for n in ("ground.webp", "ground-phone.webp", "cover.webp", "cover-phone.webp", "turf.webp")], arguments=[AROUND], views=town_only, room=2, hands=3, optional=[noted("park_traced.json")])
    step("forecourts", [district, aerial, notes], [yards])
    step("around", [district, *wider], [around, *views], arguments=[AROUND], views=town_only, room=6, hands=3)
    step("zone", [MAP, BESIDE, district, around], [zone], arguments=[area.NAME], views=town_only)
    step("spots", [MAP], [PLACE / "spots.json"])
    step("plain_streets", [district, around, zone, wider[0]], [plain], arguments=[AROUND], views=town_only)
    step("fuel", [district, plain, roll, surface, ground], [fuel], arguments=[STREET / "fuel", roll, surface, ground], optional=[STREET / "fuel" / f"{n}.json" for n in ("register", "surroundings")])
    for season, day in {"summer": "2025-08-08", "winter": "2026-12-25"}.items():
        lists = [CITY / "works" / season / f"{n}.csv" for n in ("permits", "impacts")]
        step(f"works {season}", [*lists, zone], [PLACE / f"{season}.json"], arguments=[season, day, *lists], script="street/works.mjs")
    places = [bikes, fuel, PLACE / "summer.json", PLACE / "winter.json"]
    step("share_places", [*border, *places], places)
    step("homes", [facades, *town, life, fuel, bikes, zone, across, portraits, *lent], homes, script="street/homes.mjs", room=2.5)
    step("make-room", [*(h for h in homes if h.name != "grounds.bin"), *town, life, lanes, yard_trees, forest, streets, wayside, fuel, bikes, zone, across, cars], [life, lanes, yard_trees, forest], script="street/make-room.mjs", room=2.5)
    step("sign-faces", [life, wayside, CITY / "faces"], signs, arguments=[CITY / "faces"], script="street/sign-faces.mjs")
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
