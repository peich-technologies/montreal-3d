"""Carry the files that git does not hold from one machine to another, as one archive.

    AREA=outremont .venv/bin/python -m neighbourhood.handover pack <file.zip>      what a contributor needs to build an area
    AREA=outremont .venv/bin/python -m neighbourhood.handover open <file.zip>      the same for a build from open data alone, without any street photo
    .venv/bin/python -m neighbourhood.handover city <file.zip>                     the open data of the whole city, for a machine that would fetch it anew each time
    .venv/bin/python -m neighbourhood.handover unpack <file.zip>                   put any of these in its place
    AREA=outremont .venv/bin/python -m neighbourhood.handover results <file.zip>   what a contributor sends back beside a pull request

The first holds what no public address gives in a usable form: the area's cut of the 2018 orthophoto, the drawings of
the parking signs, two days of street works, the worked examples for the reader and the built files of the
areas beside it. The second holds the built map and the readings. Neither holds a street photo at full size, and only
the first has small straightened ones: the worked examples (CC BY-SA 4.0, credited in district-sources.txt).
"""

import argparse
import gzip
import json
import re
import zipfile
from pathlib import Path, PurePosixPath

from neighbourhood import area
from neighbourhood.area import AREA_RUNS, AREAS, CITY, PHOTO, PUBLIC, ROOT, WORK

EXAMPLES = ROOT / "runs/reader/examples"
# Where an archive may write: only folders that git ignores.
PLACES = re.compile(r"runs/(areas|reader)/.+|street/public/(areas/[a-z0-9-]+/)?district/.+")
PICTURES = {".jpg", ".jpeg", ".png", ".webp", ".tif"}


def files(paths):
    """Every file at these places. One that is missing stops the pack."""
    found = []
    for path in paths:
        if not path.exists():
            raise SystemExit(f"{path} is missing")
        found += sorted(p for p in path.rglob("*") if p.is_file() and not p.name.startswith(".")) if path.is_dir() else [path]
    return found


def current(district):
    """The files of a built area, without the pieces of homes that earlier builds left."""
    version = json.loads(gzip.decompress((district / "homes.bin").read_bytes()))["version"]
    return [p for p in files([district]) if p.parent == district or p.name.startswith(f"{version}-")]


def neighbours():
    """The built areas that this one meets, and the first area, whose homes lend their drawings to every other."""
    from neighbourhood import seam

    own = seam.own()
    beside = [slug for slug, quarter in zip(seam.SLUGS, seam.quarters()) if quarter.distance(own) < seam.STRIP]
    folders = {slug: ROOT / f"street/public{AREAS[slug]['base']}/district" for slug in {*beside, next(iter(AREAS))} - {area.SLUG}}
    return [folder for folder in folders.values() if (folder / "homes.bin").exists()]


def edges(districts, root=ROOT):
    """What stands across the edges of built areas, which a build of the site reads (`make-room.mjs`)."""
    slugs = [d.parent.name if d.parent.name != "public" else next(iter(AREAS)) for d in districts]
    found = [root / f"runs/areas/{slug}/work/beside.json" for slug in slugs]
    return [p for p in found if p.exists()]


def needed(photos=True):
    """What a build of this area asks for and cannot fetch, and the worked examples for the reader unless `photos` is off."""
    return [CITY / "faces", CITY / "works", *([EXAMPLES] if photos else []), PHOTO, AREA_RUNS / "around/ortho.npz", *edges(neighbours()), *(p for folder in neighbours() for p in current(folder))]


def whole_city(city=CITY):
    """The open data that every area reads. Not the photo, nor the laser survey, which comes by borough."""
    borough = re.compile(r"mns|mnt|mnc|vcarto|sheet")
    top = [p for p in sorted(city.iterdir()) if p.is_file() and not p.name.startswith(".") and not borough.match(p.name)]
    return [*top, *files([city / "datasets", city / "terrarium"])]


def readings(reader):
    """What was read of every home, with its measured place, and none of the pictures."""
    kept = []
    for path in sorted(reader.rglob("*")):
        top = path.relative_to(reader).parts[0]
        batch = re.fullmatch(r"b\d+(-run)?", top) and "photos" not in path.parts
        if path.is_file() and path.suffix.lower() not in PICTURES and (batch or path.name == "refused.json"):
            kept.append(path)
    return kept


def pack(paths, out, root=ROOT):
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for path in paths:
            z.write(path, path.relative_to(root))
    print(f"{out}: {len(paths)} files, {out.stat().st_size / 1e6:.0f} MB")


def unpack(source, root=ROOT):
    with zipfile.ZipFile(source) as z:
        names = [i.filename for i in z.infolist() if not i.is_dir()]
        for name in names:
            if ".." in PurePosixPath(name).parts or not PLACES.fullmatch(name):
                raise SystemExit(f"{source} wants to write {name}, which is not a place for its files. Nothing was unpacked.")
        z.extractall(root, names)
    print(len(names), "files in place")
    return len(names)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=["pack", "open", "city", "unpack", "results"])
    parser.add_argument("file", type=Path)
    asked = parser.parse_args()
    if asked.what == "unpack":
        unpack(asked.file)
    elif asked.what == "city":
        pack(whole_city(), asked.file)
    elif area.PILOT:
        raise SystemExit("Set AREA=<slug>")
    elif asked.what in ("pack", "open"):
        pack(files(needed(photos=asked.what == "pack")), asked.file)
    else:
        drawn = [WORK / "drawn.bin"] if (WORK / "drawn.bin").exists() else []
        pack([*current(PUBLIC / "district"), *drawn, *readings(AREA_RUNS / "reader")], asked.file)
