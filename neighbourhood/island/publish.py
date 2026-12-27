"""Moves the finished files of the light layer into a folder that carries a hash of them, and tells the page its name.

A folder never changes once it is there, so browsers may keep its files for good, and a page and the tiles
that it reads always belong together: the name is part of the page (`island/version.json`, in git).

    python -m neighbourhood.island.publish
"""

import hashlib
import json
import shutil

from neighbourhood.island.frame import DRAFT, ROOT

PUBLIC = ROOT / "street/public/island"
VERSION = ROOT / "street/app/villeray/island/version.json"
PARTS = ["index.json", "far.bin", "near", "middle", "places.json", "streets.bin"]


def named(folder):
    """A short hash of every file of a folder, with its place in it."""
    said = hashlib.sha256()
    for path in sorted(p for p in folder.rglob("*") if p.is_file()):
        said.update(f"{path.relative_to(folder).as_posix()} {hashlib.sha256(path.read_bytes()).hexdigest()}\n".encode())
    return said.hexdigest()[:12]


def publish(draft=DRAFT, public=PUBLIC, version=VERSION):
    missing = [name for name in PARTS if not (draft / name).exists()]
    extra = [p.name for p in draft.iterdir() if p.name not in PARTS]
    if missing or extra:
        raise SystemExit(f"{draft} is not whole: without {missing}, with {extra}")
    name = named(draft)
    public.mkdir(parents=True, exist_ok=True)
    if not (public / name).exists():
        shutil.copytree(draft, public / f"{name}.part", dirs_exist_ok=True)
        (public / f"{name}.part").rename(public / name)
    version.write_text(json.dumps({"folder": name}) + "\n")
    # Only the folder that the page reads goes out with it.
    for other in public.iterdir():
        if other.name != name:
            shutil.rmtree(other) if other.is_dir() else other.unlink()
    return name


if __name__ == "__main__":
    print(publish())
