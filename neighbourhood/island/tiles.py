"""Cut the island into the files that the viewer streams.

    python -m neighbourhood.island.tiles            all of them
    python -m neighbourhood.island.tiles near 3 -2  one square, for a look

`near/<i>_<j>.bin` holds 512 m with every building, `middle/` 2048 m with the houses of a block joined,
and `far.bin` the whole island. A file is gzip around little-endian lists that always come in the same
order: a word that names the format, how many lists there are, the length of each, then the lists, each
from a multiple of four bytes on. `street/app/villeray/island/tiles.ts` reads them.
"""

import gzip
import json
import shutil
import sys
import time

import cv2 as cv
import numpy as np
import shapely as sh

from neighbourhood.island import buildings, land
from neighbourhood.island.frame import DRAFT, E, EAST, FAR, N, NEAR, NODE, NORTH, SOUTH, WEST, WORK

MAGIC = 0x314C494D
# Drawn one over the other in this order.
GROUNDS = ["park", "paved", "bare", "path", "water", "walk", "road"]
# Name and type of every list, in the order of the file. The reader has the same.
LISTS = [
    ("heights", "i2"), ("quarter", "u1"), ("leaves", "u1"), ("built", "u1"),
    ("floor", "i2"), ("low", "i2"), ("tall", "u2"), ("rise", "u1"), ("angle", "u1"), ("kind", "u1"), ("wall", "u1"), ("roof", "u1"),
    ("storeys", "u1"), ("flags", "u1"), ("home", "u1"), ("touch", "u1"), ("rings", "u1"), ("corners", "u2"), ("x", "i2"), ("z", "i2"), ("faces", "u1"),
    *[(f"{g}{part}", kind) for g in GROUNDS for part, kind in (("Rings", "u2"), ("X", "i2"), ("Z", "i2"))],
    ("axisPoints", "u2"), ("axisX", "i2"), ("axisZ", "i2"), ("axisClass", "u1"), ("axisWay", "u1"), ("axisWidth", "u1"), ("axisName", "u2"), ("names", "u1"),
    ("deckPoints", "u2"), ("deckX", "i2"), ("deckZ", "i2"), ("deckY", "i2"), ("deckRise", "u1"), ("deckKind", "u1"), ("deckWidth", "u1"), ("deckHome", "u1"), ("deckTouch", "u1"),
    ("treeX", "i2"), ("treeZ", "i2"), ("treeTall", "u1"), ("treeKind", "u1"), ("treeHome", "u1"),
]  # fmt: skip
HIP, MEASURED, TRADE = 1, 2, 4
# Added to the class of a street whose middle lies in another tile, which lists it as well.
GUEST = 128
CELLS = 64
FAR_STEP = 128
# No roadway between two kerbs is taken for wider than that, in metres.
WIDEST = 30


def packed(lists):
    """One file from lists by name. A list that is not there is empty."""
    unknown = set(lists) - {n for n, _ in LISTS}
    if unknown:
        raise ValueError(f"No place for {unknown}")
    arrays = []
    for name, kind in LISTS:
        values = np.asarray(lists.get(name, []))
        limits = np.iinfo(kind)
        if values.size and (values.min() < limits.min or values.max() > limits.max):
            raise ValueError(f"{name} does not fit {kind}: {values.min()} to {values.max()}")
        arrays.append(np.round(values).astype("<" + kind).ravel())
    head = np.array([MAGIC, len(LISTS), *(len(a) for a in arrays)], "<u4")
    body = b"".join(a.tobytes() + b"\0" * (-a.nbytes % 4) for a in arrays)
    return gzip.compress(head.tobytes() + body, 9, mtime=0)


def steps(values):
    """Differences from one value to the next, which pack better. Each stretch goes on from the last."""
    return np.diff(np.asarray(values, int), prepend=0)


def outline_lists(shapes, corner, scale):
    """Corners of every ring of the shapes, as counts and steps."""
    rings = sh.get_rings(shapes)
    points = sh.get_coordinates(rings)
    count = sh.get_num_points(rings)
    last = np.cumsum(count) - 1
    keep = np.ones(len(points), bool)
    # The last corner of a ring is its first again.
    keep[last] = False
    p = points[keep]
    x = np.round((p[:, 0] - corner[0]) * scale).astype(int)
    z = np.round((corner[1] - p[:, 1]) * scale).astype(int)
    return count - 1, x, z


def ground_lists(shapes, box, corner, scale, slack, least):
    """One kind of ground within a square, as rings that are filled together, odd ones out."""
    part = sh.intersection(sh.make_valid(shapes), box)
    part = part[~sh.is_empty(part)]
    if not len(part):
        return [], [], []
    whole = sh.union_all(part, grid_size=0.01)
    whole = sh.simplify(whole.buffer(slack / 2, join_style="mitre").buffer(-slack / 2, join_style="mitre"), slack)
    # Corners taken out one by one can make two outlines cross.
    whole = sh.intersection(sh.make_valid(whole), box)
    parts = [p for g in sh.get_parts(whole) for p in sh.get_parts(g) if p.geom_type == "Polygon" and p.area > least]
    if not parts:
        return [], [], []
    parts = [sh.Polygon(p.exterior, [r for r in p.interiors if sh.Polygon(r).area > least]) for p in parts]
    count, x, z = outline_lists(np.array(parts, object), corner, scale)
    return count, steps(x), steps(z)


class Island:
    def __init__(self):
        self.level, self.wet, _ = land.kept("relief")
        bodies, self.shapes = buildings.load()
        self.bodies = {c: bodies[c].to_numpy() for c in bodies if c != "faces" and c != "shape"}
        self.faces = bodies["faces"].tolist()
        self.floors()
        grounds, axes = land.kept("streets")
        self.grounds = {k: sh.from_wkb(v) for k, v in grounds.items()}
        self.grounds["road"] = np.concatenate([self.grounds["road"], sh.from_wkb(land.kept("hidden"))])
        self.trees_of = {k: sh.STRtree(v) for k, v in self.grounds.items()}
        axes["shape"] = sh.from_wkb(axes["shape"])
        self.axes = axes
        self.tree_of_axes = sh.STRtree(axes["shape"])
        self.axis_middle = sh.get_coordinates(sh.line_interpolate_point(axes["shape"], 0.5, normalized=True))
        self.trees = land.kept("trees")
        self.decks = land.kept("raised")
        widths = np.minimum(np.where(axes["width"] > 0, axes["width"], np.where(axes["class"] >= 5, 11, 8)), WIDEST)
        for _, wide, points in self.decks:
            points[over_road(points, wide, self.trees_of["road"], self.tree_of_axes, widths), 3] = 0
        lines = np.array([sh.LineString(p[:, :2]) for _, _, p in self.decks], object)
        self.deck_middle = sh.get_coordinates(sh.line_interpolate_point(lines, 0.5, normalized=True))
        areas = buildings.quarters()[1]
        self.areas = areas
        middle = sh.points(self.deck_middle)
        home, _ = buildings.belongs(middle, areas)
        _, touch = buildings.belongs(sh.buffer(lines, 1), areas)
        self.deck_home, self.deck_touch = home, np.where(touch == home, 0, touch)
        self.middle = sh.get_coordinates(sh.centroid(self.shapes))
        self.quarter = self.cells_of_quarters()
        self.leaves = self.canopy()

    def ground(self, points):
        u, v = (points[:, 0] - E) / NODE - land.COL, (N - points[:, 1]) / NODE - land.ROW
        out = [cv.remap(self.level, a.astype("f")[None], b.astype("f")[None], cv.INTER_LINEAR)[0] for a, b in zip(np.array_split(u, len(u) // 30000 + 1), np.array_split(v, len(v) // 30000 + 1))]
        return np.concatenate(out)

    def floors(self):
        """Where each body stands: its walls start below the lowest corner, its height counts from the mean."""
        rings = sh.get_exterior_ring(self.shapes)
        points, owner = sh.get_coordinates(rings, return_index=True)
        ground = self.ground(points)
        count = np.bincount(owner)
        mean = np.bincount(owner, ground) / count
        lowest = np.full(len(rings), np.inf)
        np.minimum.at(lowest, owner, ground)
        # What stands on a roof counts from the same ground as the house below it.
        of = self.bodies["of"]
        base = np.flatnonzero(of < 0)
        up = of >= 0
        mean[up] = mean[base[of[up]]]
        self.floor = mean
        self.low = np.where(up, self.bodies["from"], lowest - 0.6 - mean)

    def cells_of_quarters(self):
        """The quarter that holds the middle of each cell of the relief."""
        from rasterio import features
        from rasterio.transform import from_origin

        place = from_origin(E + WEST * FAR, N - NORTH * FAR, NODE, NODE)
        size = (land.SHAPE[0] - 1, land.SHAPE[1] - 1)
        return features.rasterize(zip(self.areas, range(1, len(self.areas) + 1)), size, transform=place, dtype="u1")

    def canopy(self):
        out = np.zeros((land.SHAPE[0] - 1, land.SHAPE[1] - 1), "u1")
        for part in buildings.PARTS:
            with np.load(buildings.ELEVATION / f"{part}.npz") as d:
                share, (i, j) = d["share"], d["corner"]
            a, b = i - land.COL, j - land.ROW
            there = out[b : b + share.shape[0], a : a + share.shape[1]]
            np.maximum(there, share[: there.shape[0], : there.shape[1]], out=there)
        return out

    def relief(self, i, j, size):
        """Nodes of a square: 65 by 65, whatever its size, and one more beyond every edge."""
        step = size // CELLS // NODE
        nodes = np.arange(-1, CELLS + 2) * step
        u = np.clip(nodes + i * size // NODE - land.COL, 0, land.SHAPE[1] - 1)
        v = np.clip(nodes + j * size // NODE - land.ROW, 0, land.SHAPE[0] - 1)
        level = np.round(self.level[np.ix_(v, u)] * 100).astype(int)
        return np.diff(level, axis=1, prepend=np.r_[0, level[:-1, 0]][:, None])

    def bodies_in(self, which, corner, scale, shapes=None, faces=None):
        b = self.bodies
        shapes = self.shapes[which] if shapes is None else shapes
        count, x, z = outline_lists(shapes, corner, scale)
        rings = sh.get_num_interior_rings(shapes) + 1
        outer = np.r_[0, np.cumsum(rings)[:-1]]
        starts = np.r_[0, np.cumsum(count)]
        sides = np.full(len(x), buildings.YARD, "u1")
        for r, f in zip(outer, faces if faces is not None else (self.faces[k] for k in which)):
            sides[starts[r] : starts[r + 1]] = f
        return {
            "floor": np.round(self.floor[which] * 10), "low": np.round(self.low[which] * 10), "tall": np.round(b["tall"][which] * 10),
            "rise": np.minimum(255, np.round(b["rise"][which] * 10)), "angle": np.round(b["angle"][which] / np.pi * 256).astype(int) % 256,
            "kind": b["kind"][which], "wall": b["wall"][which], "roof": b["roof"][which], "storeys": np.minimum(255, b["storeys"][which]),
            "flags": b["hip"][which] * HIP + b["measured"][which] * MEASURED + b["trade"][which] * TRADE, "home": b["home"][which], "touch": b["touch"][which],
            "rings": rings, "corners": count, "x": steps(x), "z": steps(z), "faces": sides,
        }  # fmt: skip

    def grounds_in(self, box, corner, scale, slack, least, kinds=GROUNDS):
        out = {}
        for kind in kinds:
            found = self.trees_of[kind].query(box, predicate="intersects")
            count, x, z = ground_lists(self.grounds[kind][found], box, corner, scale, slack, least)
            out |= {f"{kind}Rings": count, f"{kind}X": x, f"{kind}Z": z}
        return out

    def axes_in(self, square, corner, scale, slack, named=True, least=0, guests=False):
        a = self.axes
        own = within(self.axis_middle, square) & (a["class"] >= least)
        which = np.flatnonzero(own)
        if guests:
            crossing = np.sort(self.tree_of_axes.query(sh.box(*square), predicate="intersects"))
            which = np.r_[which, crossing[~own[crossing]]]
        lines = sh.simplify(a["shape"][which], slack)
        points = sh.get_coordinates(lines)
        out = {
            "axisPoints": sh.get_num_points(lines), "axisX": steps(np.round((points[:, 0] - corner[0]) * scale)), "axisZ": steps(np.round((corner[1] - points[:, 1]) * scale)),
            "axisClass": a["class"][which] + GUEST * ~own[which], "axisWay": a["oneway"][which] + 1, "axisWidth": np.minimum(255, np.round(a["width"][which] * 5)),
        }  # fmt: skip
        if named:
            names, index = np.unique([a["name"][k] for k in which] or [""], return_inverse=True)
            out |= {"axisName": index if len(which) else [], "names": np.frombuffer("\n".join(names).encode(), "u1")}
        return out

    def decks_in(self, where, corner, scale, kinds=(0, 1, 2, 3)):
        which = [k for k in np.flatnonzero(where) if self.decks[k][0] in kinds]
        points = np.concatenate([self.decks[k][2] for k in which]) if which else np.zeros((0, 4))
        return {
            "deckPoints": [len(self.decks[k][2]) for k in which], "deckX": steps(np.round((points[:, 0] - corner[0]) * scale)),
            "deckZ": steps(np.round((corner[1] - points[:, 1]) * scale)), "deckY": np.round(points[:, 2] * 10), "deckRise": np.minimum(255, np.round(points[:, 3] * 5)),
            "deckKind": [self.decks[k][0] for k in which], "deckWidth": [min(255, round(self.decks[k][1] * 5)) for k in which],
            "deckHome": self.deck_home[which], "deckTouch": self.deck_touch[which],
        }  # fmt: skip

    def near(self, i, j):
        square = square_of(i, j, NEAR)
        corner, box = (square[0], square[3]), sh.box(*square)
        which = np.flatnonzero(within(self.middle, square))
        # From one side to the other, so that neighbours follow each other in the file.
        which = which[np.lexsort((self.middle[which, 0], self.middle[which, 1] // 64))]
        u, v = i * CELLS - land.COL, j * CELLS - land.ROW
        t = self.trees
        spots = np.flatnonzero(within(t["at"], square))
        at = t["at"][spots]
        order = np.lexsort((at[:, 0], at[:, 1] // 32))
        spots, at = spots[order], at[order]
        return {
            "heights": self.relief(i, j, NEAR), "quarter": self.quarter[v : v + CELLS, u : u + CELLS],
            **self.bodies_in(which, corner, 10), **self.grounds_in(box, corner, 10, 0.2, 2),
            **self.axes_in(square, corner, 10, 0.3, guests=True), **self.decks_in(within(self.deck_middle, square), corner, 10),
            "treeX": steps(np.round((at[:, 0] - corner[0]) * 10)), "treeZ": steps(np.round((corner[1] - at[:, 1]) * 10)),
            "treeTall": np.clip(np.round(t["tall"][spots] * 5), 0, 255), "treeKind": t["conifer"][spots] + 2 * t["listed"][spots], "treeHome": t["home"][spots],
        }  # fmt: skip

    def middle_tile(self, i, j):
        square = square_of(i, j, FAR)
        corner, box = (square[0], square[3]), sh.box(*square)
        which = np.flatnonzero(within(self.middle, square))
        which, shapes, faces = self.joined(which)
        u, v = i * CELLS * 4 - land.COL, j * CELLS * 4 - land.ROW
        cells = lambda grid: grid[v : v + CELLS * 4, u : u + CELLS * 4]
        return {
            "heights": self.relief(i, j, FAR), "quarter": cells(self.quarter)[2::4, 2::4],
            "leaves": np.round(cells(self.leaves).reshape(CELLS, 4, CELLS, 4).mean((1, 3))),
            **self.bodies_in(which, corner, 10, shapes, faces), **self.grounds_in(box, corner, 10, 2.5, 300, ["park", "paved", "water"]),
            **self.axes_in(square, corner, 10, 2, False), **self.decks_in(within(self.deck_middle, square), corner, 10, (0, 1, 2)),
        }  # fmt: skip

    def joined(self, which):
        """Houses of a row that are about as high become one body. What is tall, sloping or alone stays."""
        b = self.bodies
        area = sh.area(self.shapes[which])
        tall, rise = b["tall"][which], b["rise"][which]
        big = which[(area > 60) & (tall < 18) & (rise == 0) & (b["of"][which] < 0) & (b["kind"][which] != buildings.SHED)]
        alone = which[((tall >= 18) | (rise > 0)) & (area > 60) | (b["of"][which] >= 0) & (area > 150) & (tall > 14)]
        found, shapes = list(alone), []
        for k in alone:
            s = self.shapes[k]
            box = s.minimum_rotated_rectangle
            shapes.append(box if s.area > 0.8 * box.area else buildings.largest(sh.Polygon(s.exterior).simplify(1.5)))
        band = np.round(b["tall"][big] / 3).astype(int)
        for key in {(h, q) for h, q in zip(band, b["home"][big])}:
            own = big[(band == key[0]) & (b["home"][big] == key[1])]
            whole = sh.union_all(sh.buffer(self.shapes[own], 0.5, join_style="mitre", mitre_limit=2)).buffer(-0.5, join_style="mitre", mitre_limit=2)
            tree = sh.STRtree(sh.centroid(self.shapes[own]))
            for part in sh.get_parts(whole):
                if part.geom_type != "Polygon" or part.area < 60:
                    continue
                inside = own[tree.query(part, predicate="intersects")]
                if not len(inside):
                    continue
                best = inside[np.argmax(sh.area(self.shapes[inside]))]
                part = sh.Polygon(part.exterior, [r for r in part.interiors if sh.Polygon(r).area > 150]).simplify(1.5)
                if part.is_empty or part.geom_type != "Polygon":
                    continue
                found.append(best)
                shapes.append(part)
        shapes = sh.orient_polygons(np.array(shapes, object), exterior_cw=False) if shapes else np.array([], object)
        return np.array(found, int), shapes, [np.full(len(s.exterior.coords) - 1, buildings.STREET, "u1") for s in shapes]

    def far(self):
        corner = (E + WEST * FAR, N - NORTH * FAR)
        step = FAR_STEP // NODE
        level = np.round(self.level[::step, ::step] * 100).astype(int)
        cells = lambda grid: grid[: grid.shape[0] // step * step, : grid.shape[1] // step * step].reshape(grid.shape[0] // step, step, grid.shape[1] // step, step).mean((1, 3))
        b = self.bodies
        area = sh.area(self.shapes)
        which = np.flatnonzero((b["tall"] >= 28) & (area > 120))
        boxes = sh.orient_polygons(sh.minimum_rotated_rectangle(self.shapes[which]), exterior_cw=False)
        faces = [np.full(len(s.exterior.coords) - 1, buildings.STREET, "u1") for s in boxes]
        roofs = land.drawn(self.shapes[area > 60])[:-1, :-1]
        # Bridges that no nearer tile has: the far half of those over the river.
        beyond = ~np.any([within(self.deck_middle, square_of(i, j, FAR)) for i, j in squares(FAR, buildings.agglomeration())], 0)
        # Tenths of a metre do not fit 45 km, so places here count in steps of two metres.
        return {
            "heights": np.diff(level, axis=1, prepend=np.r_[0, level[:-1, 0]][:, None]), "quarter": self.quarter[step // 2 :: step, step // 2 :: step],
            "leaves": np.round(cells(self.leaves)), "built": np.round(cells(roofs.astype("f")) * 255), **self.bodies_in(which, corner, 0.5, boxes, faces),
            **self.grounds_in(land.FRAME, corner, 0.5, 16, 20000, ["park", "water"]), **self.axes_in(land.FRAME.bounds, corner, 0.5, 12, False, 5),
            **self.decks_in(beyond, corner, 0.5, (0, 1, 2)),
        }  # fmt: skip


def over_road(points, wide, roads, lines, widths):
    """Points of a deck whose pillars would stand on a roadway below, which is mapped as a surface or only as
    a line that crosses the deck. The page sets them half way to the sides of a wide one."""
    way = np.gradient(points[:, :2], axis=0)
    way = way / np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    side = np.column_stack([-way[:, 1], way[:, 0]])
    out = np.zeros(len(points), bool)
    for off in (-0.55, 0.55) if wide > 9 else (0,):
        at = sh.points(points[:, :2] + off * wide / 2 * side)
        out[roads.query(sh.buffer(at, 0.6), predicate="intersects")[0]] = True
        k, n = lines.query(at, predicate="dwithin", distance=WIDEST / 2 + 0.6)
        near = sh.distance(at[k], lines.geometries[n]) < widths[n] / 2 + 0.6
        k, n = k[near], n[near]
        along = sh.line_locate_point(lines.geometries[n], at[k])
        a, b = (sh.get_coordinates(sh.line_interpolate_point(lines.geometries[n], np.maximum(0, along + d))) for d in (-3, 3))
        turn = b - a
        # The street that the deck itself carries runs along it.
        out[k[np.abs(np.sum(turn * side[k], 1)) > 0.42 * np.hypot(*turn.T)]] = True
    return out


def square_of(i, j, size):
    """West, south, east and north ends of a tile in EPSG:2950."""
    return E + i * size, N - (j + 1) * size, E + (i + 1) * size, N - j * size


def within(points, square):
    x0, y0, x1, y1 = square
    return (points[:, 0] >= x0) & (points[:, 0] < x1) & (points[:, 1] > y0) & (points[:, 1] <= y1)


def squares(size, limits):
    """The tiles that touch the island."""
    ratio = FAR // size
    all_ = [(i, j) for j in range(NORTH * ratio, SOUTH * ratio) for i in range(WEST * ratio, EAST * ratio)]
    boxes = sh.box(*np.array([square_of(i, j, size) for i, j in all_]).T)
    return [t for t, ok in zip(all_, sh.intersects(limits, boxes)) if ok]


def build():
    island = Island()
    limits = buildings.agglomeration()
    index = {"origin": [E, N], "zero": 50, "node": NODE, "quarters": buildings.quarters()[0], "corner": [WEST * FAR, NORTH * FAR], "farStep": FAR_STEP, "farCells": [(EAST - WEST) * FAR // FAR_STEP, (SOUTH - NORTH) * FAR // FAR_STEP]}
    for name, size, make in (("near", NEAR, island.near), ("middle", FAR, island.middle_tile)):
        folder = DRAFT / f"{name}.part"
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        began, rows = time.time(), []
        for i, j in squares(size, limits):
            lists = make(i, j)
            content = packed(lists)
            (folder / f"{i}_{j}.bin").write_bytes(content)
            top = np.cumsum(np.asarray(lists["heights"])[:, 0])[:, None] + np.cumsum(np.asarray(lists["heights"])[:, 1:], 1)
            high = max([0, *(np.asarray(lists["floor"]) + np.asarray(lists["tall"]) + np.asarray(lists["rise"]))]) / 10
            rows.append([i, j, len(content), int(np.floor(top.min() / 100)), int(np.ceil(max(top.max() / 100, high)))])
        shutil.rmtree(DRAFT / name, ignore_errors=True)
        folder.rename(DRAFT / name)
        index[name] = {"size": size, "tiles": rows}
        sizes = np.array([r[2] for r in rows]) / 1000
        print(name, len(rows), "tiles", f"{sizes.sum() / 1000:.1f} MB, middle one {np.median(sizes):.0f} KB, largest {sizes.max():.0f} KB, {time.time() - began:.0f} s", flush=True)
    (DRAFT / "far.bin").write_bytes(packed(island.far()))
    (DRAFT / "index.json").write_text(json.dumps(index, separators=(",", ":"), ensure_ascii=False))
    print("far", (DRAFT / "far.bin").stat().st_size // 1000, "KB")


if __name__ == "__main__":
    if len(sys.argv) > 3:
        kind, i, j = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
        island = Island()
        content = packed(island.near(i, j) if kind == "near" else island.middle_tile(i, j))
        (DRAFT / kind).mkdir(parents=True, exist_ok=True)
        (DRAFT / kind / f"{i}_{j}.bin").write_bytes(content)
        print(len(content))
    else:
        build()
