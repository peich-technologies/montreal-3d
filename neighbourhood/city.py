"""Fetch files from the open data portal of Montréal, politely, once for every area.

The portal refuses anonymous tools: requests carry an honest client name, one file at a time,
ten seconds apart. Files stay in `runs/areas/city`; delete one to fetch it again.
"""

import fcntl
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
from urllib.parse import urlparse

from neighbourhood.area import CITY

PORTAL = "https://donnees.montreal.ca/api/3/action/"
AGENT = "map-coverage-check/1.0"
CURL = ["curl", "-fsSL", "-A", AGENT, "--retry", "2", "--retry-delay", "15"]
APART = 10
# Words that the titles of the files add to the name of a borough, or leave out.
FILLER = {"la", "le", "l", "d", "de", "st", "saint"}


def words(name):
    letters = unicodedata.normalize("NFKD", name)
    plain = "".join(c for c in letters if not unicodedata.combining(c))
    return set(re.findall(r"[a-z0-9]+", plain.lower())) - FILLER


def named(resources, borough, *also):
    """The files about a borough whose titles or formats have all the words of `also`."""
    return [
        r
        for r in resources
        if words(borough) <= words(r["name"])
        and all(w.lower() in f"{r['name']} {r['format']}".lower() for w in also)
    ]


def wait():
    """Keep requests to the portal apart, also between programs that run at the same time."""
    CITY.mkdir(parents=True, exist_ok=True)
    stamp = CITY / ".last-request"
    try:
        # The first one of all has nobody to wait for. Only one program can be the one that makes the file.
        stamp.touch(exist_ok=False)
        os.utime(stamp, (0, 0))
    except FileExistsError:
        pass
    with open(stamp) as turn:
        # Whoever waits holds the others back, so that each counts from the request before its own.
        fcntl.flock(turn, fcntl.LOCK_EX)
        time.sleep(max(0, APART - (time.time() - stamp.stat().st_mtime)))
        os.utime(stamp)


def ask(action):
    wait()
    return json.loads(subprocess.check_output([*CURL, "--max-time", "60", PORTAL + action]))["result"]


def resources(dataset):
    kept = CITY / "datasets" / f"{dataset}.json"
    if not kept.exists():
        found = ask(f"package_show?id={dataset}")
        kept.parent.mkdir(parents=True, exist_ok=True)
        kept.write_text(json.dumps(found, ensure_ascii=False))
    return json.loads(kept.read_text())["resources"]


def download(url, dest):
    if urlparse(url).scheme != "https":
        raise ValueError(f"{url} is not a secure address")
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + ".part")
    wait()
    print("Fetching", dest.name, flush=True)
    subprocess.run([*CURL, "--proto-redir", "=https", "--max-time", "1200", "-o", str(part), url], check=True)
    part.replace(dest)
    return dest


def fetch(dataset, filename):
    """One file of a dataset, by the name it has on the portal."""
    dest = CITY / filename
    if dest.exists():
        return dest
    found = [r["url"] for r in resources(dataset) if r["url"].endswith("/" + filename)]
    if not found:
        raise SystemExit(f"The city no longer publishes {filename} under {dataset}")
    return download(found[0], dest)


def fetch_resource(dataset, ident, filename):
    """One file of a dataset by its number, where several have the same name."""
    dest = CITY / filename
    if dest.exists():
        return dest
    found = [r["url"] for r in resources(dataset) if r["id"] == ident]
    if not found:
        raise SystemExit(f"The city no longer publishes {filename} ({ident}) under {dataset}")
    return download(found[0], dest)


def fetch_borough(dataset, borough, *also):
    """The file of a dataset that covers one borough."""
    found = named(resources(dataset), borough, *also)
    if len(found) != 1:
        titles = ", ".join(r["name"] for r in found) or "none"
        raise SystemExit(f"{dataset} should have one file for {borough} ({' '.join(also)}): {titles}")
    return fetch(dataset, found[0]["url"].rsplit("/", 1)[1])


if __name__ == "__main__":
    print(fetch(*sys.argv[1:3]))
