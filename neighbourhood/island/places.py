"""What places on the island are called: its boroughs and towns, its streets and their house numbers.

    python -m neighbourhood.island.places

`places.json` tells the borough or town of every square of 64 m, row by row from the north-west corner, as
pairs of how many squares follow and which name they carry (0 is water). `streets.bin` is gzip around JSON:
for each street of a borough its name, the borough's number, its class, its lines and a few of its house
numbers with where on it they are, enough to find the others between them. Lines and numbers count in metres, each
from the one before it. Streets come from the city's Géobase, numbers from the lots of its property roll.
"""

import gzip
import json
import re
import unicodedata
from collections import defaultdict

import numpy as np
import pandas as pd
import pyogrio
import shapely as sh

from neighbourhood.island import buildings, land
from neighbourhood.island.frame import DRAFT, E, EAST, FAR, N, NORTH, SOUTH, WEST

STEP = 64
# Between two house numbers that are kept, the others lie at most so many metres from the line.
SLACK = 25
# Where one borough unites places whose own names carry hyphens, a dash stands between them.
UNITED = {
    "Côte-des-Neiges-Notre-Dame-de-Grâce": "Côte-des-Neiges–Notre-Dame-de-Grâce",
    "L'Île-Bizard-Sainte-Geneviève": "L'Île-Bizard–Sainte-Geneviève",
    "Mercier-Hochelaga-Maisonneuve": "Mercier–Hochelaga-Maisonneuve",
    "Rivière-des-Prairies-Pointe-aux-Trembles": "Rivière-des-Prairies–Pointe-aux-Trembles",
    "Rosemont-La Petite-Patrie": "Rosemont–La Petite-Patrie",
    "Villeray-Saint-Michel-Parc-Extension": "Villeray–Saint-Michel–Parc-Extension",
}


def plain(name):
    """A street's name as the roll and the Géobase share it: without the towns in brackets, accents and hyphens."""
    bare = unicodedata.normalize("NFD", re.sub(r"\(.*\)", "", name).replace("’", "'"))
    return " ".join(re.sub(r"[^a-z0-9']+", " ", "".join(c for c in bare if not unicodedata.combining(c)).lower()).split())


def runs(values):
    """Pairs of how many times a value follows itself, and the value."""
    values = np.asarray(values).ravel()
    starts = np.flatnonzero(np.r_[True, values[1:] != values[:-1]])
    return np.column_stack([np.diff(np.r_[starts, len(values)]), values[starts]]).ravel().tolist()


def thinned(rows, slack=SLACK):
    """The house numbers from which all others follow within `slack` metres. Rows of number, x and z in rising order."""
    rows = np.asarray(rows, float)
    keep = np.zeros(len(rows), bool)
    keep[[0, -1]] = True
    parts = [(0, len(rows) - 1)]
    while parts:
        a, b = parts.pop()
        if b - a < 2:
            continue
        between = rows[a + 1 : b]
        share = (between[:, 0] - rows[a, 0]) / max(rows[b, 0] - rows[a, 0], 1e-9)
        off = np.hypot(*(between[:, 1:] - rows[a, 1:] - share[:, None] * (rows[b, 1:] - rows[a, 1:])).T)
        worst = int(np.argmax(off))
        if off[worst] <= slack:
            continue
        middle = a + 1 + worst
        keep[middle] = True
        parts += [(a, middle), (middle, b)]
    return rows[keep]


def is_house(number):
    """The roll fills the field with 99999 and the like where a lot has no number. The highest real one is near 22,100."""
    return 0 < number < 90000


def numbers():
    """House numbers of the roll with the middles of their lots, by street."""
    rows = pyogrio.read_dataframe(buildings.ROLL, columns=["CIVIQUE_DE", "NOM_RUE"]).to_crs(2950)
    rows["number"] = pd.to_numeric(rows["CIVIQUE_DE"], errors="coerce")
    rows = rows[rows["number"].map(is_house) & rows["NOM_RUE"].notna()]
    middle = sh.get_coordinates(sh.centroid(rows.geometry.values))
    return pd.DataFrame({"street": [plain(n) for n in rows["NOM_RUE"]], "number": rows["number"].astype(int).to_numpy(), "x": middle[:, 0], "y": middle[:, 1]}).drop_duplicates(["street", "number"])


def whole(values):
    """Metres, each from the one before."""
    return np.diff(np.round(np.asarray(values)).astype(int), axis=0, prepend=0).ravel().tolist()


def build():
    from rasterio import features
    from rasterio.transform import from_origin

    limits = buildings.limits().sort_values("NOM")
    names = [UNITED.get(n, n) for n in limits["NOM"]]
    shapes = limits.geometry.values
    wide, deep = (EAST - WEST) * FAR // STEP, (SOUTH - NORTH) * FAR // STEP
    grid = features.rasterize(zip(shapes, range(1, len(names) + 1)), (deep, wide), transform=from_origin(E + WEST * FAR, N - NORTH * FAR, STEP, STEP), dtype="u1")
    (DRAFT / "places.json").write_text(json.dumps({"names": names, "corner": [WEST * FAR, NORTH * FAR], "step": STEP, "wide": wide, "runs": runs(grid)}, ensure_ascii=False, separators=(",", ":")))

    _, axes = land.kept("streets")
    lines = sh.from_wkb(axes["shape"])
    tree = sh.STRtree(shapes)
    home = np.zeros(len(lines), int)
    line, place = tree.query(sh.line_interpolate_point(lines, 0.5, normalized=True), predicate="within")
    home[line] = place + 1
    groups = defaultdict(list)
    for k, name in enumerate(axes["name"]):
        if name and home[k]:
            groups[name, home[k]].append(k)
    found = numbers()
    line, place = tree.query(sh.points(found[["x", "y"]].to_numpy()), predicate="within")
    found = found.iloc[line].assign(home=place + 1)
    known = {key: rows for key, rows in found.sort_values("number").groupby(["street", "home"])}
    streets, matched = [], 0
    for (name, where), members in sorted(groups.items()):
        merged = sh.simplify(sh.get_parts(sh.line_merge(sh.union_all(lines[members]))), 5)
        paths = [np.column_stack([p[:, 0] - E, N - p[:, 1]]) for p in map(sh.get_coordinates, merged)]
        rows = known.get((plain(name), where))
        lots = []
        if rows is not None:
            # A lot whose middle lies far from its street says little about the number.
            street, middles = sh.multilinestrings(list(merged)), sh.points(rows[["x", "y"]].to_numpy())
            close = sh.distance(middles, street) < 90
            if close.any():
                matched += close.sum()
                # Both sides of the street count along its middle.
                at = sh.get_coordinates(sh.shortest_line(street, middles[close]))[::2]
                lots = whole(thinned(np.column_stack([rows["number"][close], at[:, 0] - E, N - at[:, 1]])))
        streets.append([name, int(where), int(np.bincount(axes["class"][members]).argmax()), [whole(p) for p in paths], lots])
    body = gzip.compress(json.dumps(streets, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0)
    (DRAFT / "streets.bin").write_bytes(body)
    print(len(names), "places,", (DRAFT / "places.json").stat().st_size // 1000, "KB;", len(streets), "streets,", sum(len(s[4]) // 3 for s in streets), "numbers kept of", matched, "matched among", len(found), "-", len(body) // 1000, "KB")


if __name__ == "__main__":
    build()
