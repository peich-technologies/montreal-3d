"""The ground of the island: relief, streets, sidewalks, parks, water, rails, bridges and trees.

    python -m neighbourhood.island.land [relief|streets|trees|raised ...]

Streets and sidewalks are the city's outlines, which cover the municipalities too. Water, rails, bridges
and the parks of the municipalities are OpenStreetMap's. Beyond the river the relief comes from the open
elevation tiles. Each part writes one pickle in `work/`.
"""

import gzip
import heapq
import json
import math
import os
import pickle
import subprocess
import sys
import time
from functools import partial
from pathlib import Path

import cv2 as cv
import numpy as np
import pandas as pd
import pyogrio
import shapely as sh
from pyproj import Transformer
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely.ops import substring

from neighbourhood import city
from neighbourhood.area import AREAS, ROOT
from neighbourhood.island import buildings, openmap
from neighbourhood.island.frame import E, EAST, FAR, N, NODE, NORTH, PARTS, RUNS, SOUTH, WEST, WORK, ZERO

CITY = buildings.CITY
TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
ZOOM = 12
# First node of the relief and how many there are, down and across.
COL, ROW = WEST * FAR // NODE, NORTH * FAR // NODE
SHAPE = ((SOUTH - NORTH) * FAR // NODE + 1, (EAST - WEST) * FAR // NODE + 1)
FRAME = sh.box(E + WEST * FAR, N - SOUTH * FAR, E + EAST * FAR, N - NORTH * FAR)


def keep(name, value):
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / f"{name}.pickle").write_bytes(pickle.dumps(value, 4))


def kept(name):
    return pickle.loads((WORK / f"{name}.pickle").read_bytes())


def elevation_tiles():
    """Heights of the region from the open elevation tiles, one request every ten seconds."""
    folder = RUNS / "raw/terrarium"
    folder.mkdir(parents=True, exist_ok=True)
    to_degrees = Transformer.from_crs(2950, 4326, always_xy=True)
    x0, y0, x1, y1 = FRAME.bounds
    lon, lat = to_degrees.transform([x0, x1, x0, x1], [y0, y0, y1, y1])
    n = 2**ZOOM
    column = lambda v: int((v + 180) / 360 * n)
    row = lambda v: int((1 - math.asinh(math.tan(math.radians(v))) / math.pi) / 2 * n)
    i0, i1, j0, j1 = column(min(lon)), column(max(lon)), row(max(lat)), row(min(lat))
    out = np.zeros(((j1 - j0 + 1) * 256, (i1 - i0 + 1) * 256), "f")
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            path = folder / f"{i}_{j}.png"
            if not path.exists():
                subprocess.run(["curl", "-fsS", "-A", city.AGENT, "-o", str(path), TILES.format(z=ZOOM, x=i, y=j)], check=True)
                time.sleep(10)
            pixels = cv.imdecode(np.frombuffer(path.read_bytes(), "u1"), 1)[..., ::-1].astype("f")
            out[(j - j0) * 256 : (j - j0 + 1) * 256, (i - i0) * 256 : (i - i0 + 1) * 256] = pixels @ np.float32([256, 1, 1 / 256]) - 32768
    return cv.medianBlur(np.clip(out, -5, 300), 5), i0, j0


def region(step=8):
    """The open tiles at every `step`-th node, and between those by straight lines."""
    high, i0, j0 = elevation_tiles()
    x = np.arange(0, SHAPE[1] + step, step) + COL
    y = np.arange(0, SHAPE[0] + step, step) + ROW
    lon, lat = Transformer.from_crs(2950, 4326, always_xy=True).transform(*np.meshgrid(x * NODE + E, N - y * NODE))
    n = 2**ZOOM
    u = ((lon + 180) / 360 * n - i0) * 256 - 0.5
    v = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - j0) * 256 - 0.5
    coarse = cv.remap(high, u.astype("f"), v.astype("f"), cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)
    at = np.indices(SHAPE).astype("f") / step
    return cv.remap(coarse, at[1], at[0], cv.INTER_LINEAR)


def surveyed():
    """The city's ground on the lattice, NaN where there is none."""
    out = np.full(SHAPE, np.nan, "f")
    for part in PARTS:
        with np.load(buildings.ELEVATION / f"{part}.npz") as d:
            level, (i, j) = d["ground"], d["first"]
        a, b = i - COL, j - ROW
        u0, v0 = max(0, -a), max(0, -b)
        level = level[v0 : SHAPE[0] - b, u0 : SHAPE[1] - a]
        there = out[b + v0 : b + v0 + level.shape[0], a + u0 : a + u0 + level.shape[1]]
        there[np.isnan(there)] = level[np.isnan(there)]
    return out


def without_spikes(level, most=5):
    """Single nodes far from everything around them are errors of the survey."""
    filled = np.where(np.isnan(level), -99, level)
    middle = cv.medianBlur(filled.astype("f"), 5)
    wild = np.isfinite(level) & (middle > -90) & (np.abs(level - middle) > most)
    few = ndimage.uniform_filter(wild.astype("f"), 5) < 0.3
    return np.where(wild & few, middle, level)


def drawn(shapes, values=1, corner=(E + COL * NODE, N - ROW * NODE), shape=SHAPE):
    """Which nodes lie within the shapes. `corner` is the place of the first node, west and north."""
    from rasterio import features
    from rasterio.transform import from_origin

    place = from_origin(corner[0] - NODE / 2, corner[1] + NODE / 2, NODE, NODE)
    return features.rasterize(((s, values) for s in shapes if not s.is_empty), shape, transform=place, dtype="u1") > 0


def spread(level, known, sigma=(6, 24, 96, 384)):
    """Known heights carried over the rest, from near ones where there are any."""
    out, done = np.where(known, level, 0).astype("f"), known.copy()
    for s in sigma:
        # Coarser for wider reaches, which need no detail.
        k = max(1, s // 6)
        a = cv.resize(np.where(known, level, 0).astype("f"), None, fx=1 / k, fy=1 / k, interpolation=cv.INTER_AREA)
        w = cv.resize(known.astype("f"), None, fx=1 / k, fy=1 / k, interpolation=cv.INTER_AREA)
        a, w = (cv.GaussianBlur(v, (0, 0), s / k) for v in (a, w))
        value = cv.resize(a / np.maximum(w, 1e-9), SHAPE[::-1], interpolation=cv.INTER_LINEAR)
        weight = cv.resize(w, SHAPE[::-1], interpolation=cv.INTER_LINEAR)
        new = ~done & (weight > 1e-3)
        out[new] = value[new]
        done |= new
    return out


def published():
    """The map of every released area that is built: its quarter, and the heights at its nodes above the zero.

    ISLAND_AREAS is the public folder to read them from, where that is not this checkout's.
    """
    folder = Path(os.environ.get("ISLAND_AREAS", ROOT / "street/public"))
    names, outlines = buildings.quarters()
    for a in AREAS.values():
        if not a.get("released"):
            continue
        path = folder / a["base"].strip("/") / "district/district.bin"
        if not path.exists():
            continue
        (w, h), (east, north) = a["size"], a["origin"]
        heights = np.array(json.loads(gzip.decompress(path.read_bytes()))["heights"], "f") / 100
        yield outlines[names.index(a["quartier"])], (east - w / 2, north + h / 2), heights.reshape(h // NODE + 1, w // NODE + 1)


def agreed(level, areas, corner):
    """The relief with every area's own heights within its quarter and along the edge, where the two meet.
    `corner` is the place of the first node, west and north."""
    out = level.copy()
    for quarter, (west, north), heights in areas:
        rows, cols = heights.shape
        x, y = np.meshgrid(west + np.arange(cols) * NODE, north - np.arange(rows) * NODE)
        own = sh.dwithin(quarter, sh.points(x, y), 1.5 * NODE) & np.isfinite(heights)
        r, c = round((corner[1] - north) / NODE), round((west - corner[0]) / NODE)
        out[r : r + rows, c : c + cols][own] = heights[own]
    return out


def profile(line, level, roads, corner, step=4, wide=88, wall=1.0):
    """The height of a street along its middle, every `step` metres, as (metres, heights).

    Only nodes on the roadway count where there are some, since the next one may lie on top of a wall. Where
    a bridge passes over the street the survey has its deck or its bank: a rise with a wall, shorter than
    `wide`. The street goes on below it.
    """
    along = np.linspace(0, line.length, max(2, round(line.length / step) + 1))
    p = sh.get_coordinates(sh.line_interpolate_point(line, along))
    u, v = ((p[:, 0] - corner[0]) / NODE).astype("f"), ((corner[1] - p[:, 1]) / NODE).astype("f")
    look = lambda grid: cv.remap(grid, u[None], v[None], cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)[0]
    a, b = max(0, int(u.min()) - 1), max(0, int(v.min()) - 1)
    cut = np.s_[b : int(v.max()) + 3, a : int(u.max()) + 3]
    u, v = u - a, v - b
    own = roads[cut].astype("f")
    share = look(own)
    high = np.where(share > 0.2, look(level[cut] * own) / np.maximum(share, 0.2), look(level[cut]))
    many = min(len(high), round(wide / step))
    low = ndimage.grey_opening(high, many, mode="nearest") if many > 1 else high
    above, count = ndimage.label(high - low > 0.3)
    jumps = np.abs(np.diff(high))
    for k, (run,) in enumerate(ndimage.find_objects(above), 1):
        # A hill rises slowly and keeps its top.
        if jumps[max(0, run.start - 1) : run.stop].max(initial=0) > wall:
            high[run] = low[run]
    return along, high


def below_bridges(level, lines, widths, deep, roads, corner, longest=90, more=1, dip=1.5):
    """The roadway where a bridge hides it from the map of the city: gaps in the roadways along a street,
    with `more` metres at both ends. Where the ground dips in between, the street itself is the bridge."""
    lines, widths = lines[~deep], widths[~deep]
    line, road = sh.STRtree(roads).query(lines, predicate="intersects")
    pieces = []
    for k, own in zip(*grouped(line)):
        gone = sh.get_parts(sh.difference(lines[k], sh.union_all(roads[road[own]])))
        for gap in gone[(sh.length(gone) > 1) & (sh.length(gone) < longest)]:
            a, b = sorted(sh.line_locate_point(lines[k], [sh.Point(gap.coords[0]), sh.Point(gap.coords[-1])]))
            if a < 0.1 or b > lines[k].length - 0.1:
                continue
            along = np.linspace(a, b, max(3, round((b - a) / 4)))
            p = sh.get_coordinates(sh.line_interpolate_point(lines[k], along))
            high = height(level, p, corner)
            if (np.linspace(high[0], high[-1], len(high)) - high).max() < dip:
                pieces.append(sh.buffer(substring(lines[k], a - more, b + more), widths[k] / 2, cap_style="flat"))
    return np.array(pieces, object)


def height(level, p, corner=(E + COL * NODE, N - ROW * NODE)):
    """The ground at some places, given as east and north. `corner` is the place of the first node."""
    u, v = (p[:, 0] - corner[0]) / NODE, (corner[1] - p[:, 1]) / NODE
    return cv.remap(level, u.astype("f")[None], v.astype("f")[None], cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)[0]


def beside_streets(level, roads, lines, widths, deep, corner, reach=NODE, play=0.5):
    """The relief with every street about level from side to side, and as far as `reach` beside it.

    With a node every 8 m, a wall beside a roadway comes out as a slope across the roadway. This moves its foot
    away. A slope of up to `play` metres stays, and what is more than twice as far off is a wall. `roads` tells which nodes lie
    on a roadway, `corner` where the first node is, west and north. `deep` marks the motorways: what is nearer
    to them than to a street is theirs. Ground rises only on the roadway of a street.
    """
    tree = sh.STRtree(lines)
    near = drawn(sh.buffer(lines, widths / 2 + reach + 1, quad_segs=2), corner=corner, shape=level.shape)
    v, u = np.nonzero(near)
    spots = sh.points(corner[0] + u * NODE, corner[1] - v * NODE)
    node, line = tree.query(spots, predicate="dwithin", distance=widths.max() / 2 + reach)
    beyond = sh.distance(spots[node], lines[line]) - widths[line] / 2
    node, line, beyond = (part[beyond <= reach] for part in (node, line, beyond))
    height = np.full(len(node), np.inf)
    for k, own in zip(*grouped(line)):
        if deep[k]:
            continue
        height[own] = np.interp(sh.line_locate_point(lines[k], spots[node[own]]), *profile(lines[k], level, roads, corner))
    # On a roadway the lowest street counts, and beside one the nearest.
    on = beyond <= 0
    order = np.lexsort((height, np.where(on & ~deep[line], -np.inf, beyond), node))
    first = order[np.r_[True, np.diff(node[order]) > 0]] if len(order) else order
    first = first[np.isfinite(height[first])]
    # A bank that falls away beside a street stays, and so does a trench that a bridge of the street spans.
    fills = np.zeros(len(u), bool)
    fills[node[on & ~deep[line]]] = True
    fills[node[on & deep[line]]] = False
    at = node[first]
    old = level[v[at], u[at]]
    off = old - height[first]
    new = height[first] + np.sign(off) * np.clip(2 * play - np.abs(off), 0, np.abs(off))
    new = np.where(fills[at], new, np.minimum(old, new))
    out = level.copy()
    out[v[at], u[at]] = new
    return out


def streets_of(axes):
    """Middle lines of the streets, whole ones where the city cuts them up, with their widths and whether each
    is a motorway. Drives and paths whose roadway is not mapped do not count."""
    shapes, names, kind, wide = sh.from_wkb(axes["shape"]), np.array(axes["name"]), axes["class"], np.minimum(axes["width"], 30)
    deep = kind == 8
    wide = np.where(wide > 0, wide, np.select([(kind >= 5) & (kind <= 8), kind == 0], [11, 8], 0))
    lines, widths, motorway = [], [], []
    keys = np.unique(np.array([f"{n}|{d}" for n, d in zip(names, deep)]), return_inverse=True)[1]
    for _, own in zip(*grouped(np.where(wide > 0, keys, -1))):
        if wide[own[0]] <= 0:
            continue
        found = sh.get_parts(sh.line_merge(sh.union_all(shapes[own])))
        # Each stretch is as wide as the pieces it is made of are on the whole.
        piece, of = sh.STRtree(found).query(sh.line_interpolate_point(shapes[own], 0.5, normalized=True), predicate="dwithin", distance=0.1)
        most = np.zeros(len(found))
        np.maximum.at(most, of, wide[own][piece])
        lines += list(found)
        widths += list(most)
        motorway += [deep[own[0]]] * len(found)
    return np.array(lines, object), np.array(widths), np.array(motorway)


def grouped(values):
    """Every value once, and where in the list it is."""
    order = np.argsort(values, kind="stable")
    found, starts = np.unique(values[order], return_index=True)
    return found, np.split(order, starts[1:])


def relief():
    """The ground at every node, the river flat at the height of its banks."""
    level = without_spikes(surveyed())
    tags, shapes = openmap.load()["water"]
    wide = shapes[sh.area(shapes) > 60000]
    wet = drawn(wide)
    land = np.isfinite(level) & ~wet
    # The river stands as high as the lowest ground on its bank.
    bank = land & ndimage.binary_dilation(wet, iterations=6)
    lowest = -ndimage.maximum_filter(np.where(bank, -level, -999), 25)
    known = bank & (level < lowest + 0.4)
    river = spread(level, known)
    beyond = region()
    # The open tiles count from another zero and are smooth, so they start from the known ground.
    some = land & ndimage.binary_erosion(land, iterations=3)
    off = float(np.median((level - beyond)[some]))
    out = np.where(wet, river, np.where(land, level, np.maximum(beyond + off, river + 0.8)))
    hole = ~land & ~wet
    near = ndimage.distance_transform_edt(hole & ndimage.binary_dilation(land, iterations=40))
    edge = hole & (near > 0) & (near < 40)
    share = np.clip(near / 40, 0, 1)
    out = np.where(edge, spread(level, land) * (1 - share) + out * share, out)
    corner = FRAME.bounds[0:4:3]
    banks = (out - ZERO).astype("f")
    grounds, axes = kept("streets")
    roads, ways = sh.from_wkb(grounds["road"]), streets_of(axes)
    out = beside_streets(banks, drawn(roads), *ways, corner)
    hidden = below_bridges(out, *ways, roads, corner)
    banks, out = (np.round(agreed(level, published(), corner), 2).astype("f") for level in (banks, out))
    keep("relief", (out, wet, land))
    keep("banks", banks)
    keep("hidden", sh.to_wkb(hidden))
    return {"land": int(land.sum()), "wet": int(wet.sum()), "low": float(out.min()), "high": float(out.max()), "off": off, "below bridges": len(hidden)}


def grounded(path, columns=("POSITION_R",)):
    rows = pyogrio.read_dataframe(path, columns=list(columns))
    rows = rows[rows["POSITION_R"].str.contains("(5)", regex=False, na=False)].to_crs(2950).reset_index(drop=True)
    shapes = rows.geometry.values
    return rows, np.where(sh.is_valid(shapes), shapes, sh.make_valid(shapes))


def flat_parts(shapes):
    parts = sh.get_parts(sh.get_parts(np.asarray(shapes, object)))
    return parts[(sh.get_type_id(parts) == 3) & (sh.area(parts) > 0.5)]


def width_of(lines, roads):
    """Metres from kerb to kerb across the middle of every line, or 0 where no roadway is mapped."""
    half = sh.length(lines) / 2
    p, q = (sh.get_coordinates(sh.line_interpolate_point(lines, half + d)) for d in (-0.5, 0.5))
    way = (q - p) / np.maximum(np.hypot(*(q - p).T), 1e-9)[:, None]
    middle, side = (p + q) / 2, np.column_stack([-way[:, 1], way[:, 0]])
    across = sh.linestrings(np.stack([middle - 24 * side, middle + 24 * side], 1))
    a, b = sh.STRtree(roads).query(across, predicate="intersects")
    bits = sh.intersection(across[a], roads[b])
    # Only the pieces that the middle lies on, or right beside it, belong to this street.
    near = sh.distance(sh.points(middle)[a], bits) < 0.6
    return np.bincount(a[near], sh.length(bits)[near], len(lines))


def streets():
    rows, roads = grounded(buildings.ROADS[0], ["POSITION_R", "CATEGORIEC"])
    crossings = grounded(buildings.ROADS[1])[1]
    walks, shapes = grounded(CITY + "/voi_trottoir_s_t12_shp.zip", ["POSITION_R", "CATEGORIET"])
    walks = shapes[(walks["CATEGORIET"] == "Trottoir").to_numpy()]
    lines = pyogrio.read_dataframe(CITY + "/geobase.zip").to_crs(2950)
    lines = lines[lines.geometry.notna()].explode(index_parts=False).reset_index(drop=True)
    all_roads = np.concatenate([roads, crossings])
    wide = width_of(lines.geometry.values, all_roads)
    axes = {
        "shape": lines.geometry.values, "name": lines["ODONYME"].fillna("").tolist(), "class": lines["CLASSE"].fillna(0).astype(int).to_numpy(),
        "oneway": lines["SENS_CIR"].fillna(0).astype(int).to_numpy(), "width": wide,
    }  # fmt: skip
    kinds = openmap.load()
    tags, ways = kinds["ways"]
    # Lanes between parked cars and private roads, which the city does not map.
    private = np.array([t["highway"] == "service" and t.get("service") != "alley" and t.get("tunnel") != "building_passage" and "bridge" not in t for t in tags])
    aisles = sh.buffer(ways[private], [1.5 if t.get("service") == "driveway" else 2.8 for t, ok in zip(tags, private) if ok], cap_style="flat")
    paths = np.array([t["highway"] in ("footway", "path", "cycleway", "pedestrian", "track", "steps") and t.get("footway") not in ("sidewalk", "crossing") and "bridge" not in t and "tunnel" not in t for t in tags])
    paths = sh.buffer(ways[paths], 1.2, cap_style="flat")
    table, places = buildings.lots()
    use = table["use"].to_numpy()
    # Shops, works and offices stand on pavement. Of those numbers 624 are cemeteries.
    paved = ((use >= 2000) & (use < 5000) | (use >= 5000) & (use < 6700) & (use // 10 != 624)) & (table["year"].to_numpy() > 0)
    paved = places[paved]
    parks = pyogrio.read_dataframe(str(city.CITY / "espace_vert.json"), columns=[]).to_crs(2950).geometry.values
    green = [t.get("leisure") not in ("swimming_pool", "marina", "stadium", "track") and t.get("natural") not in ("sand", "beach") and t.get("golf") != "bunker" for t in kinds["parks"][0]]
    sandy = [t.get("natural") in ("sand", "beach") or t.get("golf") == "bunker" or t.get("surface") in ("clay", "sand", "dirt") for t in kinds["parks"][0]]
    rails = kinds["rails"]
    said, yards = kinds["yards"]
    aprons = np.array([t.get("aeroway") in ("apron", "helipad") for t in said])
    dug = np.array([t.get("landuse") in ("quarry", "construction", "railway") for t in said])
    on_ground = np.array([t["railway"] == "rail" and "tunnel" not in t and "bridge" not in t for t in rails[0]])
    found = {
        "road": flat_parts(all_roads),
        "walk": flat_parts(walks),
        "paved": flat_parts(np.concatenate([paved, kinds["lots"][1], yards[aprons], aisles, sh.buffer(kinds["strips"][1], [22 if t.get("aeroway") == "runway" else 11 for t in kinds["strips"][0]], cap_style="flat")])),
        "park": flat_parts(np.concatenate([parks, kinds["parks"][1][np.array(green)]])),
        "water": flat_parts(kinds["water"][1]),
        "bare": flat_parts(np.concatenate([sh.buffer(rails[1][on_ground], 2.3, cap_style="flat"), kinds["parks"][1][np.array(sandy)], yards[dug]])),
        "path": flat_parts(np.concatenate([paths, kinds["squares"][1]])),
    }
    keep("streets", ({k: sh.to_wkb(sh.make_valid(v)) for k, v in found.items()}, axes | {"shape": sh.to_wkb(axes["shape"])}))
    return {k: len(v) for k, v in found.items()} | {"axes": len(wide), "with width": float((wide > 0).mean())}


CONIFERS = "Picea|Pinus|Thuja|Abies|Larix|Tsuga|Juniperus|Pseudotsuga|Metasequoia|Taxus"


def trees():
    """Public trees with the height of the crown above them, and the crowns that nobody has listed."""
    rows = pd.read_csv(city.CITY / "arbres-publics.csv", usecols=["Essence_latin", "DHP", "Longitude", "Latitude"], low_memory=False).dropna(subset=["Longitude", "Latitude"])
    x, y = Transformer.from_crs(4326, 2950, always_xy=True).transform(rows["Longitude"].to_numpy(), rows["Latitude"].to_numpy())
    own = np.column_stack([x, y])
    conifer = rows["Essence_latin"].fillna("").str.contains(CONIFERS).to_numpy()
    trunk = pd.to_numeric(rows["DHP"], errors="coerce").fillna(14).to_numpy()
    crowns = []
    for part in PARTS:
        with np.load(buildings.ELEVATION / f"{part}.npz") as d:
            crowns.append(d["crowns"])
    crowns = np.concatenate(crowns)
    away, which = cKDTree(crowns[:, :2]).query(own)
    guess = 2.8 + np.minimum(trunk * 0.26, 14)
    seen = crowns[which, 2]
    tall = np.where((away < 3.5) & (seen < 2.2 * guess + 4), 0.62 * seen + 0.38 * guess, guess)
    alone = cKDTree(own).query(crowns[:, :2])[0] > 5
    others = crowns[alone]
    points = np.concatenate([own, others[:, :2]])
    tall = np.concatenate([tall, others[:, 2]])
    kind = np.concatenate([conifer, np.zeros(len(others), bool)])
    listed = np.arange(len(points)) < len(own)
    ground, _ = kept("streets")
    shapes, _, _ = buildings.outlines()
    spots = sh.points(points)
    taken = np.zeros(len(points), bool)
    for hard in (sh.from_wkb(ground["road"]), shapes, sh.from_wkb(ground["water"])):
        taken[sh.STRtree(hard).query(spots, predicate="within")[0]] = True
    fine = ~taken & sh.contains_xy(FRAME, points)
    home, _ = buildings.belongs(spots[fine], buildings.quarters()[1])
    keep("trees", {"at": points[fine], "tall": tall[fine], "conifer": kind[fine], "home": home, "listed": listed[fine]})
    return {"listed": int(listed[fine].sum()), "crowns": int((~listed[fine]).sum()), "dropped": int(taken.sum())}


CARRIED = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "residential", "unclassified", "living_street", "service", "footway", "cycleway", "pedestrian", "path"}
WIDTHS = {"motorway": 11.5, "trunk": 11, "primary": 13, "secondary": 12, "tertiary": 11, "residential": 9.5, "unclassified": 9.5, "footway": 3, "cycleway": 3.5, "path": 2.5, "pedestrian": 5, "service": 5}


def deck_heights(lines, layers, floor, bank=None, clear=5.6, slope=0.045, step=14):
    """Points along bridges that start and end on the ground and pass above what lies between.

    Bridges that meet end to end are one: only an end that no other bridge continues stands on the ground,
    or on the `bank` where the ground below has been cut away for a street.
    """
    ends, links = {}, {}
    keys = [(tuple(np.round(c[0])), tuple(np.round(c[-1]))) for c in lines]
    for k, (c, pair) in enumerate(zip(lines, keys)):
        far = np.hypot(*np.diff(c, axis=0).T).sum()
        for a, b in (pair, pair[::-1]):
            ends.setdefault(a, []).append(k)
            links.setdefault(a, []).append((b, far))
    queue = [(0.0, a, (bank or floor)(np.array([a], float))[0]) for a, own in ends.items() if len(own) == 1]
    heapq.heapify(queue)
    # For each joint: how far the ground is and how high it lies there.
    best = {}
    while queue:
        far, a, level = heapq.heappop(queue)
        if a in best:
            continue
        best[a] = (far, level)
        for b, more in links[a]:
            if b not in best:
                heapq.heappush(queue, (far + more, b, level))
    out = []
    for c, layer, (a, b) in zip(lines, layers, keys):
        along = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
        t = np.linspace(0, along[-1], max(2, math.ceil(along[-1] / step) + 1))
        p = np.column_stack([np.interp(t, along, c[:, i]) for i in (0, 1)])
        ground = floor(p)
        (fa, ha), (fb, hb) = best.get(a, (1e4, ground[0])), best.get(b, (1e4, ground[-1]))
        far = np.minimum(fa + t, fb + along[-1] - t)
        straight = ha + (hb - ha) * t / max(along[-1], 1e-9)
        over = np.minimum(clear * layer, far * slope)
        y = np.maximum(straight, ground + over)
        out.append(np.column_stack([p, y, np.maximum(0, y - ground)]))
    return out


def lengths(points, longest=400):
    """A deck in stretches no longer than that, each from the last corner of the one before."""
    gone = np.r_[0, np.cumsum(np.hypot(*np.diff(points[:, :2], axis=0).T))]
    ends = np.unique(np.r_[0, np.searchsorted(gone, np.arange(longest, gone[-1], longest)), len(points) - 1])
    return [points[a : b + 1] for a, b in zip(ends[:-1], ends[1:])]


def raised():
    """Every bridge with its deck: motorways, streets, rails and paths."""
    kinds = openmap.load()
    found = []
    for name in ("ways", "rails"):
        tags, shapes = kinds[name]
        for t, s in zip(tags, shapes):
            way = t.get("highway")
            if t.get("bridge", "no") == "no" or s.length < 4 or (name == "ways" and way not in CARRIED) or t.get("railway") == "subway":
                continue
            lanes = int(t["lanes"]) if t.get("lanes", "").isdigit() else 0
            base = (way or "").removesuffix("_link")
            wide = 5.0 if name == "rails" else 3.6 * lanes + 2.6 if lanes and base in ("motorway", "trunk", "primary", "secondary", "tertiary") else 7.0 if way.endswith("_link") else WIDTHS.get(base, 9)
            kind = 2 if name == "rails" else 0 if base in ("motorway", "trunk") else 3 if base in ("footway", "cycleway", "path", "pedestrian") else 1
            layer = int(t["layer"]) if t.get("layer", "").lstrip("-").isdigit() else 1
            found.append((kind, wide, max(1, min(layer, 4)), sh.get_coordinates(s)))
    points = deck_heights([f[3] for f in found], [f[2] for f in found], partial(height, kept("relief")[0]), partial(height, kept("banks")))
    keep("raised", [(kind, wide, part) for (kind, wide, _, _), p in zip(found, points) for part in lengths(p)])
    return {"bridges": len(found), "km": round(sum(np.hypot(*np.diff(p[:, :2], axis=0).T).sum() for p in points) / 1000, 1)}


if __name__ == "__main__":
    for name in sys.argv[1:] or ["streets", "relief", "trees", "raised"]:
        began = time.time()
        print(name, globals()[name](), f"{time.time() - began:.0f} s", flush=True)
