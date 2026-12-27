"""Give every home its own height where one mapped roof covers homes of unequal height.

The city's laser survey (2015) holds the roof height of each home, and its assessment roll the number
of floors. The roll follows later additions, so it corrects a survey that has become too low. A home
already drawn from photos keeps the height they showed.
"""

import argparse
import gzip
import json
import math
from collections import defaultdict

import numpy as np
import rasterio
import shapely as sh

from neighbourhood import area, hands
from neighbourhood.area import E, N
from neighbourhood.avenue_access import elevation

PUBLIC = area.PUBLIC / "district/district.bin"
SURVEYED = 2015
# A home of n floors is usually 1.75 + 2.8 n metres high here, give or take TOLERANCE.
BASE, FLOOR, TOLERANCE = 1.75, 2.8, 1.7
# Homes within this of the shared roof keep it, so an even row stays even.
STEP = 1.0
DEPTH = 14
# Ground heights in the district file count from this level.
LEVEL = 50


def usual(floors):
    return BASE + FLOOR * floors


def best(survey, rough, floors, year):
    """The height of a home from its surveyed roof, the roof's unevenness and the assessment roll."""
    if survey is None or survey < 2.2:
        return usual(floors) if floors else None
    if not floors:
        return survey
    expected = usual(floors)
    if rough > 1.5 and abs(survey - expected) > TOLERANCE:
        return expected
    if survey >= expected - TOLERANCE:
        return survey
    # Built again since the survey, or raised by a floor.
    return expected if year >= SURVEYED else min(expected, survey + FLOOR + 0.4)


def inward(face):
    a, b = np.array(face["a"], float), np.array(face["b"], float)
    along = (b - a) / np.linalg.norm(b - a)
    return a, b, np.array([-along[1], along[0]])


def grid(face, depths, columns):
    a, b, back = inward(face)
    return np.array([a + (b - a) * t + back * v for t in np.linspace(*columns) for v in depths])


class Survey:
    def __init__(self, root=area.DATA):
        with rasterio.open(root / "surface.tif") as f:
            self.transform, self.surface = f.transform, f.read(1).astype(float)
        with rasterio.open(root / "ground.tif") as f:
            self.ground = f.read(1).astype(float)
        for layer in (self.surface, self.ground):
            layer[layer < -1000] = np.nan

    def at(self, layer, points):
        row, col = rasterio.transform.rowcol(self.transform, points[:, 0] + E, N - points[:, 1])
        row, col = np.asarray(row), np.asarray(col)
        inside = (row >= 0) & (col >= 0) & (row < layer.shape[0]) & (col < layer.shape[1])
        found = layer[row[inside], col[inside]]
        return found[np.isfinite(found)]

    def home(self, face):
        """Height above the front yard, unevenness of the roof and level of the yard."""
        roof = self.at(self.surface, grid(face, np.arange(2, 9.1), (0.2, 0.8, 7)))
        yard = self.at(self.ground, grid(face, (-0.5, -1.5, -2.5), (0.5, 0.5, 1)))
        if not len(yard):
            return None, 9, None
        ground = float(np.median(yard))
        if len(roof) < 20:
            return None, 9, ground
        low, high = np.percentile(roof, [25, 75])
        return float(np.median(roof)) - ground, high - low, ground


def volumes(building, levels):
    """Divide a mapped roof between its homes, each at its own height."""
    outline = sh.Polygon(building["rings"][0], building["rings"][1:]).buffer(0)
    owners, taken = {}, []
    # Homes at a corner, or above each other, reach for the same ground. One takes all of its own
    # strip before the next, so that two homes never alternate: those that differ from the shared roof
    # go first, then the widest.
    fronts = [(math.dist(f["a"], f["b"]), f, h) for faces in levels.values() for f, h in faces]
    for wide, face, h in sorted(fronts, key=lambda front: (front[2] == building["h"], -front[0])):
        a, b, back = inward(face)
        spots = grid(face, np.arange(0.5, DEPTH, 1), (0.5 / wide, 1 - 0.5 / wide, max(2, round(wide))))
        free = np.ones(len(spots), bool)
        for strip in taken:
            free &= ~sh.contains_xy(strip, spots[:, 0], spots[:, 1])
        for p in spots[free]:
            owners[round(p[0], 1), round(p[1], 1)] = h
        taken.append(sh.Polygon([a, b, b + back * DEPTH, a + back * DEPTH]).buffer(0.1))
    cells = sh.get_parts(sh.voronoi_polygons(sh.MultiPoint(list(owners)), extend_to=outline.buffer(5)))
    tree, groups = sh.STRtree(cells), defaultdict(list)
    # A small overlap closes the seams between cells.
    wide = sh.buffer(cells, 0.01, join_style="mitre")
    for i, h in zip(tree.nearest(sh.points(list(owners))), owners.values()):
        groups[h].append(wide[i])
    result = []
    for h, parts in groups.items():
        for piece in sh.get_parts(sh.union_all(parts).intersection(outline)):
            if piece.geom_type == "Polygon" and piece.area > 1:
                piece = piece.simplify(0.12)
                rings = [list(r.coords)[:-1] for r in [piece.exterior, *piece.interiors]]
                result.append({"h": h, "rings": [[[round(x, 1), round(z, 1)] for x, z in r] for r in rings]})
    return result


def settle(building):
    """A home left without a roof of its own takes the height of the roof behind its front."""
    roofs = [(sh.Polygon(h["rings"][0], h["rings"][1:]), h["h"]) for h in building["homes"]]
    for face in building["faces"]:
        if "h" in face and all(h != face["h"] for _, h in roofs):
            behind = sh.Point(grid(face, [1.5], (0.5, 0.5, 1))[0])
            face["h"] = min(roofs, key=lambda roof: roof[0].distance(behind))[1]


def divided(building_and_levels):
    return volumes(*building_and_levels)


def measure(district, survey, drawn):
    changed, uneven = 0, []
    for building in district["buildings"]:
        building.pop("homes", None)
        for face in building["faces"]:
            face.pop("h", None)
        if building.get("pitch"):
            continue
        homes = defaultdict(list)
        for face in building["faces"]:
            if not face.get("side") and math.dist(face["a"], face["b"]) > 1.2:
                homes[face["address"]].append(face)
        base = LEVEL + elevation(district["heights"], *building["center"])
        levels, own = {}, False
        for address, faces in homes.items():
            main = max(faces, key=lambda f: math.dist(f["a"], f["b"]))
            tall, rough, ground = survey.home(main)
            h = drawn.get(address) or best(tall, rough, main["floors"], main["year"])
            if h is None or ground is None:
                h = building["h"]
            else:
                h = round((h + ground - base) * 2) / 2
            if abs(h - building["h"]) <= STEP:
                h = building["h"]
            else:
                own = True
                changed += 1
                for face in faces:
                    face["h"] = h
            levels[address] = [(f, h) for f in faces]
        if own:
            uneven.append((building, levels))
    for (building, _), homes in zip(uneven, hands.each(divided, uneven)):
        building["homes"] = homes
        settle(building)
    return changed


def save(district):
    raw = json.dumps(district, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    PUBLIC.write_bytes(gzip.compress(raw, 6, mtime=0))


if __name__ == "__main__":
    argparse.ArgumentParser(description=__doc__).parse_args()
    district = json.loads(gzip.decompress(PUBLIC.read_bytes()))
    drawings = json.loads(gzip.decompress(PUBLIC.with_name("facades.bin").read_bytes()))
    # A home's lower wings say nothing about the height of its main roof.
    drawn = {d["name"]: d["height"] for d in sorted(drawings, key=lambda d: not d.get("piece")) if not d.get("side")}
    print(measure(district, Survey(), drawn), "homes get their own height")
    save(district)
