"""The published tiles of the light layer as outlines: what the page draws, to lay something out between it.

Places are in the metres of the page: x grows east and z south of the middle of Villeray's map.
"""

import gzip
import json
from functools import cached_property

import numpy as np
import shapely as sh

from neighbourhood.island.frame import NEAR, ROOT
from neighbourhood.island.tiles import GUEST, LISTS, MAGIC

PUBLIC = ROOT / "street/public/island"
VERSION = ROOT / "street/app/villeray/island/version.json"
CELLS, NODE = 64, 8
# Metres from kerb to kerb where nobody mapped the roadway, by the class of the street, as `cover.ts` has them.
USUAL = [9, 9, 9, 9, 9, 11, 12, 13, 15, 15]


def folder():
    return PUBLIC / json.loads(VERSION.read_text())["folder"]


def lists_of(content):
    """The lists of a file by name, with its steps added up."""
    bytes_ = gzip.decompress(content)
    head = np.frombuffer(bytes_, "<u4", 2 + len(LISTS))
    if head[0] != MAGIC or head[1] != len(LISTS):
        raise ValueError("Not a tile of the island, or one of another version")
    at, found = 4 * len(head), {}
    for (name, kind), many in zip(LISTS, head[2:]):
        values = np.frombuffer(bytes_, "<" + kind, many, at)
        at += values.nbytes + (-values.nbytes % 4)
        found[name] = np.cumsum(values.astype(int)) if name in ("x", "z") or name[-1] in "XZ" else values.astype(int)
    return found


class Square:
    """One near tile."""

    def __init__(self, i, j, lists):
        self.i, self.j, self.lists = i, j, lists
        self.corner = np.array([i * NEAR, j * NEAR], float)

    def rings(self, count, x, z):
        points = np.column_stack([x, z]) / 10 + self.corner
        return np.split(points, np.cumsum(count)[:-1]) if len(count) else []

    @cached_property
    def bodies(self):
        """Every building: its rings, the kind of each wall, its height above the mean ground and its middle."""
        t, out = self.lists, []
        rings = self.rings(t["corners"], t["x"], t["z"])
        faces = np.split(t["faces"], np.cumsum(t["corners"])[:-1]) if len(rings) else []
        ends = np.cumsum(t["rings"])
        for n, (end, many) in enumerate(zip(ends, t["rings"])):
            own = rings[end - many : end]
            out.append({"id": (self.i, self.j, n), "rings": [r.tolist() for r in own], "front": np.concatenate(faces[end - many : end]).tolist(), "tall": (t["tall"][n] + t["rise"][n]) / 10, "measured": bool(t["flags"][n] & 2), "low": t["low"][n] / 10})
        return out

    @cached_property
    def shapes(self):
        return np.array([sh.Polygon(b["rings"][0], [r for r in b["rings"][1:] if len(r) > 2]).buffer(0) for b in self.bodies], object)

    def ground(self, kind):
        """The outlines of one kind of ground, odd ones out."""
        rings = [r for r in self.rings(self.lists[f"{kind}Rings"], self.lists[f"{kind}X"], self.lists[f"{kind}Z"]) if len(r) > 2]
        whole = sh.Polygon()
        for ring in rings:
            whole = whole.symmetric_difference(sh.Polygon(ring).buffer(0))
        return whole

    @cached_property
    def grounds(self):
        return {kind: self.ground(kind) for kind in ("road", "walk", "water")}

    @cached_property
    def axes(self):
        """The middles of the streets that this tile holds: (line, class, width)."""
        t = self.lists
        lines = self.rings(t["axisPoints"], t["axisX"], t["axisZ"])
        return [(sh.LineString(p), int(c) % GUEST, w / 5 or USUAL[int(c) % GUEST]) for p, c, w in zip(lines, t["axisClass"], t["axisWidth"]) if len(p) > 1]

    @cached_property
    def trees(self):
        return np.column_stack([self.lists["treeX"], self.lists["treeZ"]]) / 10 + self.corner

    @cached_property
    def heights(self):
        """Metres above the zero of the map at every node, with a rim of one around the tile."""
        steps = self.lists["heights"].reshape(CELLS + 3, CELLS + 3)
        first = np.cumsum(steps[:, 0])
        return np.cumsum(np.column_stack([first, steps[:, 1:]]), 1) / 100


class Tiles:
    """The near tiles of a folder, each read once when something asks for it."""

    def __init__(self, source=None):
        self.source, self.known = source or folder(), {}

    def at(self, i, j):
        if (i, j) not in self.known:
            path = self.source / f"near/{i}_{j}.bin"
            self.known[i, j] = Square(i, j, lists_of(path.read_bytes())) if path.exists() else None
        return self.known[i, j]

    def around(self, shape):
        """The tiles that the box around a shape touches."""
        x0, z0, x1, z1 = np.floor(np.array(shape.bounds) / NEAR).astype(int)
        return [t for i in range(x0, x1 + 1) for j in range(z0, z1 + 1) if (t := self.at(i, j))]

    def level(self, x, z):
        """How high the ground is at a place."""
        tile = self.at(int(x // NEAR), int(z // NEAR))
        u, v = (x - tile.corner[0]) / NODE + 1, (z - tile.corner[1]) / NODE + 1
        i, j = int(u), int(v)
        a, b = u - i, v - j
        h = tile.heights
        return h[j, i] * (1 - a) * (1 - b) + h[j, i + 1] * a * (1 - b) + h[j + 1, i] * (1 - a) * b + h[j + 1, i + 1] * a * b
