"""Every building of the island with its height, storeys, roof, walls and colours.

    python -m neighbourhood.island.buildings

Outlines are the city's roofs of 2016. Where the city has none (most municipalities, newer houses) they
are OpenStreetMap's. A row under one roof is cut along the lots, so that each house has its own front.
Heights come from the laser survey of 2015. A building that the roll says is newer takes the height or
the storeys that OpenStreetMap or the roll gives. Writes `work/buildings.pickle`.
"""

import pickle
from collections import Counter

import numpy as np
import pandas as pd
import pyogrio
import rasterio
import shapely as sh
from numba import njit
from rasterio import features
from scipy import ndimage
from shapely import affinity

from neighbourhood import city
from neighbourhood.island import openmap
from neighbourhood.island.frame import PARTS, WORK

OUT = WORK / "buildings.pickle"
OUTLINES = WORK / "outlines.pickle"
LOTS = WORK / "lots.pickle"
ELEVATION = WORK / "elevation"
CITY = "/vsizip/" + str(city.CITY)
ROOFS = CITY + "/batiments_2d_2016_arrondissements.zip/CARTO-BAT-TOIT.shp"
ROLL = CITY + "/uniteevaluationfonciere.zip"
ROADS = [CITY + "/voi_chaussee_s_c22_shp.zip", CITY + "/voi_intersection_s_n12_shp.zip"]
QUARTERS = city.CITY / "quartiers-sociologiques.geojson"

# What a building looks like. The reader has the same list.
KINDS = ["row", "house", "walkup", "tower", "offices", "shop", "works", "school", "church", "shed", "old", "part"]
ROW, HOUSE, WALKUP, TOWER, OFFICES, SHOP, WORKS, SCHOOL, CHURCH, SHED, OLD, PART = range(len(KINDS))
HOMES = (ROW, HOUSE, WALKUP, TOWER)
SURVEY = 2015
# A roof is measured this far within its outline, and with so many cells at least.
RIM, CELLS = 1, 6
STOREY = 3.1
# What a wall faces, by corner that starts it: a neighbour's wall, the yard or the street.
BLANK, YARD, STREET = 0, 1, 2


def largest(shape):
    """The outline without crossings of its own line: the largest part that a repair leaves."""
    if shape is None:
        return sh.Polygon()
    if not shape.is_valid:
        shape = sh.make_valid(shape)
    parts = [p for g in sh.get_parts(shape) for p in sh.get_parts(g) if p.geom_type == "Polygon"]
    return max(parts, key=lambda p: p.area) if parts else sh.Polygon()


def boxes(shapes):
    """Middle, direction of the long side, length and width of the narrowest box around each shape."""
    out = np.zeros((len(shapes), 6))
    with np.errstate(all="ignore"):
        around = sh.oriented_envelope(shapes)
    for k, box in enumerate(around):
        if box is None or box.geom_type != "Polygon":
            continue
        c = sh.get_coordinates(box)
        a, b = c[1] - c[0], c[2] - c[1]
        if a @ a < b @ b:
            a, b = b, a
        long, wide = np.hypot(*a), np.hypot(*b)
        out[k] = [*(c[0] + c[2]) / 2, *(a / max(long, 1e-9)), long, wide]
    return out


def torn_down(shapes, roads):
    """Whether a street four metres wide runs through a roof: it was laid after the outline was drawn."""
    tree = sh.STRtree(roads)
    a, b = tree.query(shapes, predicate="intersects")
    cut = sh.buffer(sh.intersection(shapes[a], roads[b]), -2, quad_segs=1)
    out = np.zeros(len(shapes), bool)
    out[a[~sh.is_empty(cut)]] = True
    return out


def covered(shapes, by):
    """The share of each shape that lies under the others."""
    a, b = sh.STRtree(by).query(shapes, predicate="intersects")
    part = sh.area(sh.intersection(shapes[a], by[b]))
    return np.bincount(a, part, len(shapes)) / np.maximum(sh.area(shapes), 1e-9)


def roads_on_ground():
    found = []
    for path in ROADS:
        rows = pyogrio.read_dataframe(path, columns=["POSITION_R"])
        rows = rows[rows["POSITION_R"].str.contains("(5)", regex=False, na=False)]
        found.append(rows.to_crs(2950).geometry.values)
    shapes = np.concatenate(found)
    return np.where(sh.is_valid(shapes), shapes, sh.make_valid(shapes))


def outlines():
    """Every outline, where it comes from, and OpenStreetMap's tags about it."""
    if OUTLINES.exists():
        wkb, *rest = pickle.loads(OUTLINES.read_bytes())
        return sh.from_wkb(wkb), *rest
    own = np.array([largest(g) for g in pyogrio.read_dataframe(ROOFS, columns=[]).geometry.values], object)
    own = own[sh.area(own) > 8]
    own = own[~torn_down(own, roads_on_ground())]
    tags, shapes = openmap.load()["buildings"]
    real = [
        "building" in t and t["building"] not in ("no", "roof", "canopy", "tent", "ruins") and t.get("location") != "underground" and not t.get("layer", "0").startswith("-")
        for t in tags
    ]
    tags = [t for t, ok in zip(tags, real) if ok]
    shapes = np.array([largest(g) for g in shapes[real]], object)
    limits = agglomeration()
    sh.prepare(limits)
    inside = sh.contains_xy(limits, *sh.get_coordinates(sh.centroid(shapes)).T) & (sh.area(shapes) > 12)
    tags, shapes = [t for t, ok in zip(tags, inside) if ok], shapes[inside]
    more = covered(shapes, own) < 0.3
    # Tags of the drawn building that covers most of a city roof.
    a, b = sh.STRtree(shapes).query(own, predicate="intersects")
    share = sh.area(sh.intersection(own[a], shapes[b]))
    told = np.array([any(k in t for k in ("height", "building:levels", "amenity", "shop")) or t["building"] not in ("yes", "residential", "house") for t in tags])
    keep = told[b] & (share > 0.4 * sh.area(own[a]))
    said = dict(zip(a[keep], (tags[k] for k in b[keep])))
    found = np.concatenate([own, shapes[more]])
    source = np.r_[np.zeros(len(own), "u1"), np.ones(more.sum(), "u1")]
    notes = [said.get(k, {}) for k in range(len(own))] + [t for t, ok in zip(tags, more) if ok]
    OUTLINES.write_bytes(pickle.dumps((sh.to_wkb(found), source, notes), 4))
    return found, source, notes


def limits():
    return pyogrio.read_dataframe(WORK.parent / "raw/limits.geojson").to_crs(2950)


def agglomeration():
    return sh.union_all(limits().geometry.values)


def quarters():
    """The city's quarters by their number, from 1."""
    rows = pyogrio.read_dataframe(QUARTERS).to_crs(2950).sort_values("id")
    return rows["Q_sociologique"].tolist(), rows.geometry.values


def lots():
    """Each lot once, with what the roll says of all the units on it."""
    if LOTS.exists():
        table, wkb = pickle.loads(LOTS.read_bytes())
        return table, sh.from_wkb(wkb)
    columns = ["ETAGE_HORS", "NOMBRE_LOG", "ANNEE_CONS", "CODE_UTILI", "CATEGORIE_"]
    rows = pyogrio.read_dataframe(ROLL, columns=columns).to_crs(2950)
    wkb = sh.to_wkb(sh.set_precision(rows.geometry.values, 0.01, mode="pointwise"))
    rows["place"] = pd.factorize(pd.Series(wkb))[0]
    use = pd.to_numeric(rows["CODE_UTILI"], errors="coerce").fillna(0).astype(int)
    # Parking and storage units say nothing about the building.
    rows["use"] = use.where(~use.isin([1921, 1922, 1923, 4631, 4632]))
    rows["year"] = rows["ANNEE_CONS"].where(rows["ANNEE_CONS"].between(1650, 2027))
    condo = rows["CATEGORIE_"] == "Condominium"
    rows["floors"] = rows["ETAGE_HORS"].where(~condo & rows["ETAGE_HORS"].between(1, 75))
    group = rows.groupby("place")
    table = pd.DataFrame({
        "year": group["year"].median(), "floors": group["floors"].max(), "homes": group["NOMBRE_LOG"].sum(),
        "use": group["use"].agg(lambda v: Counter(v.dropna()).most_common(1)[0][0] if v.notna().any() else 0),
    }).fillna(0).astype(int)  # fmt: skip
    first = rows.drop_duplicates("place").sort_values("place")
    shapes = np.array([largest(g) for g in first.geometry.values], object)
    LOTS.write_bytes(pickle.dumps((table, sh.to_wkb(shapes)), 4))
    return table, shapes


def merged(pieces, homes, least=16, narrow=2.4):
    """Slivers join the piece that they share the longest edge with."""
    order = np.argsort([-p.area for p in pieces])
    kept, own = [], []
    for k in order:
        p = pieces[k]
        thin = p.area < least or p.buffer(-narrow / 2, quad_segs=1).is_empty
        if not kept or not thin:
            kept.append(p)
            own.append(homes[k])
            continue
        shared = [p.buffer(0.1, quad_segs=1).intersection(q).area for q in kept]
        j = int(np.argmax(shared))
        kept[j] = largest(sh.union_all([kept[j], p.buffer(0.02, join_style="mitre")]))
    return kept, own


def cut(shapes, places):
    """Outlines cut along lots: pieces, the outline each is of, and its lot or -1."""
    a, b = sh.STRtree(places).query(shapes, predicate="intersects")
    part = sh.intersection(shapes[a], places[b])
    size, whole = sh.area(part), sh.area(shapes)
    some = size > 0.5
    a, b, part, size = a[some], b[some], part[some], size[some]
    order = np.lexsort((-size, a))
    a, b, part, size = a[order], b[order], part[order], size[order]
    starts = np.searchsorted(a, np.arange(len(shapes) + 1))
    pieces, owner, lot = [], [], []
    for k in range(len(shapes)):
        mine = range(starts[k], starts[k + 1])
        # What a survey off by half a metre leaves on the next lot is no house.
        worth = [i for i in mine if size[i] > max(12, 0.02 * whole[k])]
        if len(worth) < 2 or size[mine[0]] > 0.94 * whole[k]:
            pieces.append(shapes[k])
            owner.append(k)
            lot.append(b[mine[0]] if len(mine) else -1)
            continue
        rest, bits, homes = shapes[k], [], []
        # Lots that lie on top of each other share the roof once, the smaller first.
        for i in sorted(worth, key=lambda i: places[b[i]].area):
            for bit in sh.get_parts(sh.intersection(part[i], rest)):
                if bit.geom_type == "Polygon" and bit.area > 0.5:
                    bits.append(bit)
                    homes.append(b[i])
            rest = sh.difference(rest, places[b[i]])
        for bit in sh.get_parts(rest):
            if bit.geom_type == "Polygon" and bit.area > 0.5:
                bits.append(bit)
                homes.append(-1)
        kept, own = merged(bits, homes)
        pieces += kept
        owner += [k] * len(kept)
        lot += own
    return np.array(pieces, object), np.array(owner), np.array(lot)


@njit(cache=True)
def shape_of(starts, order, values, across, along, steep):
    """For each roof: cells, 10th, 50th and 95th percentile, how it falls away from its middle lines, how evenly,
    and how steep it is at most of its cells, whatever way they fall."""
    out = np.zeros((len(starts) - 1, 8), np.float32)
    for k in range(len(starts) - 1):
        ids = order[starts[k] : starts[k + 1]]
        n = len(ids)
        out[k, 0] = n
        if n == 0:
            continue
        h, p, q = values[ids].astype(np.float64), across[ids].astype(np.float64), along[ids].astype(np.float64)
        s = np.sort(h)
        out[k, 1], out[k, 2], out[k, 3] = s[int(0.1 * n)], s[n // 2], s[min(n - 1, int(0.95 * n))]
        spread = h.std()
        for j, d in ((4, p), (5, q)):
            wide = d.std()
            if wide > 0:
                out[k, j] = -((h - h.mean()) * (d - d.mean())).mean() / wide**2
        if spread > 0 and p.std() > 0:
            r = ((h - h.mean()) * (p - p.mean())).mean() / (spread * p.std())
            out[k, 6] = r * r
        known = steep[ids]
        known = np.sort(known[known >= 0])
        if len(known) > 5:
            out[k, 7] = known[len(known) // 2]
    return out


def slopes(owner, above, v, u):
    """Rise per metre at each cell between its neighbours on the same roof, -1 where it has not all four."""
    fall, own = np.zeros(len(v), "f"), np.ones(len(v), bool)
    for dv, du in ((1, 0), (0, 1)):
        one = np.minimum(v + dv, above.shape[0] - 1), np.minimum(u + du, above.shape[1] - 1)
        two = np.maximum(v - dv, 0), np.maximum(u - du, 0)
        own &= (owner[one] == owner[v, u]) & (owner[two] == owner[v, u])
        fall += ((above[one] - above[two]) / 2) ** 2
    return np.where(own & np.isfinite(fall), np.sqrt(fall), -1).astype("f")


def measured(shapes, box, above, left, top):
    """The numbers of `shape_of` for the roofs that touch this grid of cells of a metre."""
    height, width = above.shape
    out = np.zeros((len(shapes), 8), "f")
    inside = np.flatnonzero((box[:, 0] > left) & (box[:, 0] < left + width) & (box[:, 1] < top) & (box[:, 1] > top - height))
    cores = sh.buffer(shapes[inside], -RIM, quad_segs=1)
    some = ~sh.is_empty(cores)
    inside, cores = inside[some], cores[some]
    if not len(inside):
        return out
    place = rasterio.transform.from_origin(left, top, 1, 1)
    owner = features.rasterize(zip(cores, range(1, len(inside) + 1)), above.shape, transform=place, dtype="int32")
    v, u = np.nonzero((owner > 0) & np.isfinite(above))
    own, values = owner[v, u] - 1, above[v, u]
    b = box[inside][own]
    x, y = left + u + 0.5 - b[:, 0], top - v - 0.5 - b[:, 1]
    along, across = np.abs(x * b[:, 2] + y * b[:, 3]), np.abs(y * b[:, 2] - x * b[:, 3])
    order = np.argsort(own, kind="stable")
    starts = np.searchsorted(own[order], np.arange(len(inside) + 1))
    out[inside] = shape_of(starts, order, values, across.astype("f"), along.astype("f"), slopes(owner, above, v, u))
    return out


def levels(shape, above, left, top, least, depth=3, step=5):
    """What rises from a roof by more than `step` metres, as (outline, from, to), and the height below it."""
    x0, y0, x1, y1 = shape.bounds
    u0, v0 = max(0, int(x0 - left)), max(0, int(top - y1))
    part = above[v0 : int(top - y0) + 2, u0 : int(x1 - left) + 2]
    if part.size == 0:
        return None, []
    place = rasterio.transform.from_origin(left + u0, top - v0, 1, 1)
    inside = features.geometry_mask([shape.buffer(-0.5, quad_segs=1)], part.shape, place, invert=True) & np.isfinite(part)
    if inside.sum() < 4 * least:
        return None, []
    found = []

    def climb(mask, floor, left_):
        values = np.sort(part[mask])
        low = float(values[int(0.3 * len(values))])
        # The widest gap between two neighbours in height tells the lower roof from the higher one.
        steps = values[:: max(1, len(values) // 400)]
        best, at = 0, None
        for h in np.arange(values[int(0.05 * len(values))] + step / 2, values[int(0.97 * len(values))], 1.5):
            below, over = steps[steps <= h], steps[steps > h]
            if len(below) < 3 or len(over) < 3:
                continue
            apart = len(below) * len(over) * (over.mean() - below.mean()) ** 2
            if over.mean() - below.mean() > step and apart > best:
                best, at = apart, h
        if at is None or left_ == 0:
            return float(np.median(values))
        high = ndimage.binary_opening(mask & (part > at), np.ones((3, 3)))
        label, n = ndimage.label(high)
        kept = [k for k in range(1, n + 1) if (label == k).sum() >= least]
        if not kept:
            return float(np.median(values))
        lower = mask & ~np.isin(label, kept)
        base = float(np.median(part[lower])) if lower.sum() > 0.08 * mask.sum() else None
        for k in kept:
            own = label == k
            if base is None:
                return climb(own, floor, left_ - 1)
            place_ = len(found)
            found.append(None)
            found[place_] = (tidy(own, place, shape), base, climb(own, base, left_ - 1))
        return base

    base = climb(inside, 0, depth)
    return base, [(g, a, b) for g, a, b in found if g is not None and b - a > step / 2]


def tidy(mask, place, within):
    """The outline of cells as an architect would have drawn it: a turned rectangle where one fits, or right
    angles along the walls of the building it stands on."""
    rings = [sh.geometry.shape(g) for g, v in features.shapes(mask.astype("u1"), mask, transform=place) if v]
    raw = max(rings, key=lambda g: g.area)
    box = raw.buffer(0.5, join_style="mitre").minimum_rotated_rectangle
    if raw.area > 0.78 * box.area:
        # A disc fills 79 % of the square around it, and its corners are what is missing.
        out = raw.buffer(-0.5).convex_hull.buffer(0.5).simplify(0.8) if raw.area < 0.9 * box.area and rounded(raw, box) else box
    elif raw.area > 0.88 * raw.convex_hull.area:
        # It fills its hull but not its box, so it is no angle or cross of wings but an oval or a polygon.
        out = raw.convex_hull.simplify(0.8)
    elif raw.area > 0.85 * within.area:
        out = within
    else:
        ends = sh.get_coordinates(within.minimum_rotated_rectangle)
        turn = np.arctan2(*(ends[1] - ends[0])[::-1])
        out = squared(affinity.rotate(raw, -turn, origin=(0, 0), use_radians=True))
        out = affinity.rotate(out, turn, origin=(0, 0), use_radians=True)
    if within.area:
        out = largest(out.intersection(within))
    return out if out.area > 9 else None


def rounded(raw, box):
    """Whether the outline stays away from all four corners of the box around it."""
    reach = 0.1 * (box.length / 4)
    return all(raw.distance(sh.Point(c)) > reach for c in box.exterior.coords[:4])


def squared(raw):
    """An outline of right angles alone: the squares of a coarse grid that are at least half covered."""
    x0, y0, x1, y1 = raw.bounds
    cell = max(2.5, raw.area**0.5 / 9)
    many = [max(1, round((b - a) / cell)) for a, b in ((x0, x1), (y0, y1))]
    x, y = np.linspace(x0, x1, many[0] + 1), np.linspace(y0, y1, many[1] + 1)
    grid = sh.box(*(a.ravel() for a in (*np.meshgrid(x[:-1], y[:-1]), *np.meshgrid(x[1:], y[1:]))))
    kept = grid[sh.area(sh.intersection(grid, raw)) > 0.5 * sh.area(grid)]
    return largest(sh.simplify(sh.union_all(kept, grid_size=0.01), 0.02)) if len(kept) else raw


def heights(shapes, box, least):
    """Stats of every roof, and what stands on the uneven ones."""
    stats, uneven = np.zeros((len(shapes), 8), "f"), {}
    for part in PARTS:
        with rasterio.open(ELEVATION / f"{part}.tif") as src:
            above, (left, top) = src.read(1).astype("f") / 10, (src.transform.c, src.transform.f)
        above[above < -1000] = np.nan
        found = measured(shapes, box, above, left, top)
        better = found[:, 0] > stats[:, 0]
        stats[better] = found[better]
        for k in np.flatnonzero(better & (found[:, 0] > 4 * least) & (found[:, 3] - found[:, 1] > 5)):
            base, masses = levels(shapes[k], above, left, top, least[k])
            uneven.pop(k, None)
            if masses:
                uneven[k] = (base, masses)
        print(part, int(better.sum()), len(uneven), flush=True)
    return stats, uneven


def number(text):
    try:
        return float(str(text).replace(",", ".").replace("m", " ").split(";")[0].split()[0])
    except (ValueError, IndexError):
        return 0.0


def kind_of(use, homes, floors, area, tall, attached, tags, year, wide):
    """What a building looks like, from the use on the roll, its size and OpenStreetMap's word for it."""
    said, amenity = tags.get("building", "yes"), tags.get("amenity", "")
    if said in ("church", "cathedral", "chapel") or amenity == "place_of_worship" and area > 150 or use == 6911 and area > 250:
        return CHURCH
    if said in ("garage", "garages", "shed", "carport", "greenhouse", "hut") or area < 45 or area < 75 and tall < 4.2:
        return SHED
    if said in ("industrial", "warehouse", "hangar", "manufacture", "storage_tank"):
        return WORKS
    if said in ("school", "university", "college", "hospital", "public", "civic", "government") or amenity in ("school", "university", "college", "hospital", "library", "townhall"):
        return SCHOOL
    if use == 0:
        if said in ("apartments", "dormitory"):
            return TOWER if tall > 24 else WALKUP
        if said in ("commercial", "office", "hotel"):
            return OFFICES if tall > 14 else SHOP
        if said in ("retail", "supermarket", "kiosk"):
            return SHOP
        if area > 1500:
            return OFFICES if tall > 20 else WORKS
        return HOUSE if area < 420 and not attached else ROW if area < 420 else WALKUP
    if use < 2000 or use == 9510:
        if year and year < 1880 and area < 900:
            return OLD
        if tall > 24:
            return TOWER
        if use in (1541, 1543, 1551) and area > 500:
            return SCHOOL
        if homes <= 2 and area < 600 and not attached and floors <= 3:
            return HOUSE
        return ROW if area < 420 and tall < 15 else WALKUP
    if use < 4000 or use in (5020, 6379, 6372) or 4100 <= use < 4300 or 6410 <= use < 6420:
        # A factory of several storeys in brick is a loft building.
        return OFFICES if tall > 14 and area < 4000 and year and year > 1960 else WORKS
    if use < 5000:
        return WORKS
    if 6510 <= use < 6540 or 6800 <= use < 7000 or 6700 <= use < 6800 or 7100 <= use < 7200:
        return SCHOOL if tall < 45 else OFFICES
    if year and year < 1880 and area < 900:
        return OLD
    if tall > 14 and (area > 400 or tall > 24):
        return OFFICES
    if year and year < 1945 and area < 420:
        return ROW
    return SHOP


def pitched(stats, box, kind, area):
    """Eaves, rise and whether the ends slope too, for roofs that fall away from a ridge."""
    n, low, _, high, fall, end, even, steep = stats
    if n < 12 or area > (2500 if kind == CHURCH else 700) or kind in (TOWER, OFFICES, SHOP, WORKS, PART):
        return None
    wide, long = box[5], box[4]
    plain = fall >= 0.17 and even >= 0.33
    # A roof with wings or several ridges slopes everywhere without falling away from one line.
    if not plain and not 0.14 <= steep <= 1.4:
        return None
    rise = min(fall * wide / 2 if plain else min(steep * wide / 2, 1.7 * (high - low)), wide * 0.7, 14 if kind == CHURCH else 5)
    if rise < 0.7:
        return None
    return max(2.0 if kind == SHED else 2.2, min(high, 4.2 if kind == SHED else high) + 0.1 - rise), rise, bool(not plain or end > 0.12 or long < 1.25 * wide)


def dice(x, y):
    """A number from 0 to 1 that belongs to a place."""
    a = np.sin(np.round(x) * 12.9898 + np.round(y) * 78.233) * 43758.5453
    return a - np.floor(a)


# Brick, stone, siding and glass. The reader has the same list, so only the number is stored.
WALLS = {
    "red": 0, "rust": 1, "brown": 2, "buff": 3, "dark": 4, "greystone": 5, "limestone": 6, "tan": 7, "cream": 8, "white": 9,
    "charcoal": 10, "concrete": 11, "pale concrete": 12, "blue glass": 13, "dark glass": 14, "green glass": 15, "sheet": 16, "rose": 17, "orange": 18,
}  # fmt: skip
ROOFS_ = {"gravel": 0, "tar": 1, "white": 2, "grey shingle": 3, "brown shingle": 4, "black shingle": 5, "copper": 6, "steel": 7, "slate": 8, "pale gravel": 9}
CHOICES = {
    "early": ["red", "red", "rust", "brown", "brown", "greystone", "buff", "dark"],
    "greystones": ["greystone", "greystone", "limestone", "red", "brown", "rust"],
    "forties": ["rust", "brown", "buff", "red", "buff", "tan", "brown", "dark"],
    "sixties": ["tan", "buff", "cream", "brown", "white", "tan", "rust", "orange"],
    "eighties": ["rose", "brown", "buff", "rust", "tan", "rose", "red", "brown"],
    "recent": ["charcoal", "brown", "white", "buff", "greystone", "dark", "red", "charcoal"],
    "suburb": ["tan", "rose", "white", "brown", "cream", "buff", "red", "greystone"],
    "towers": ["pale concrete", "concrete", "tan", "brown", "pale concrete", "cream"],
    "offices": ["concrete", "dark glass", "pale concrete", "blue glass", "brown", "dark glass"],
    "new towers": ["blue glass", "dark glass", "charcoal", "blue glass", "pale concrete", "green glass"],
    "works": ["sheet", "tan", "white", "concrete", "brown", "sheet"],
    "old works": ["red", "brown", "rust", "brown"],
    "schools": ["brown", "buff", "red", "tan", "rust", "greystone"],
}


def colours(kind, year, tall, pick, second, sloping):
    if kind == CHURCH or kind == OLD:
        wall = ["greystone", "limestone", "greystone", "limestone", "red" if kind == CHURCH else "greystone"][int(pick * 5)]
    else:
        if kind == OFFICES or kind == TOWER:
            name = "new towers" if year > 1998 and tall > 30 else "recent" if year > 1998 else "towers" if kind == TOWER else "offices" if tall > 24 or year > 1950 else "schools"
        elif kind == WORKS:
            name = "old works" if 0 < year < 1946 else "works"
        elif kind == SCHOOL:
            name = "schools"
        elif kind == HOUSE:
            name = "suburb" if year > 1950 or not year else "early"
        else:
            name = "sixties" if not year else "greystones" if year < 1906 else "early" if year < 1932 else "forties" if year < 1956 else "sixties" if year < 1978 else "eighties" if year < 2001 else "recent"
        wall = CHOICES[name][int(pick * len(CHOICES[name]))]
    if sloping:
        roof = "copper" if kind == CHURCH and second < 0.45 else "slate" if kind in (CHURCH, OLD) else ["grey shingle", "brown shingle", "black shingle", "grey shingle"][int(second * 4)]
    elif kind == SHED:
        roof = "black shingle" if second < 0.5 else "tar"
    else:
        roof = "white" if second < (0.3 if kind in (WORKS, SHOP) else 0.16) else ["gravel", "gravel", "tar", "pale gravel"][int(second * 97) % 4]
    return WALLS[wall], ROOFS_[roof]


def sides(shapes, roads):
    """For each corner of every outline, what the wall that starts there faces."""
    ring = [sh.get_coordinates(s) for s in sh.get_exterior_ring(shapes)]
    count = np.array([len(r) - 1 for r in ring])
    p = np.concatenate([r[:-1] for r in ring])
    q = np.concatenate([r[1:] for r in ring])
    owner = np.repeat(np.arange(len(shapes)), count)
    run = np.hypot(*(q - p).T)
    out = np.where((run < 1e-6)[:, None], 0, np.column_stack([(q - p)[:, 1], -(q - p)[:, 0]]) / np.maximum(run, 1e-9)[:, None])
    middle = (p + q) / 2
    face = np.full(len(p), YARD, "u1")
    beside = sh.points(middle + 0.5 * out)
    tree = sh.STRtree(shapes)
    a, b = tree.query(beside, predicate="within")
    face[a[owner[a] != b]] = BLANK
    ask = np.flatnonzero((face == YARD) & (run > 2.2))
    streets, near = sh.STRtree(roads), np.full(len(p), np.inf)
    for part in np.array_split(ask, max(1, len(ask) // 200000)):
        ray = sh.linestrings(np.stack([middle[part] + 0.3 * out[part], middle[part] + 32 * out[part]], 1))
        a, b = streets.query(ray, predicate="intersects")
        start = sh.points(middle[part])
        np.minimum.at(near, part[a], sh.distance(start[a], sh.intersection(ray[a], roads[b])))
        a, b = tree.query(ray, predicate="intersects")
        other = owner[part[a]] != b
        a, b = a[other], b[other]
        gap = sh.distance(start[a], sh.intersection(ray[a], shapes[b]))
        blocked = gap < near[part[a]]
        near[part[a[blocked]]] = np.inf
    face[np.isfinite(near)] = STREET
    return np.split(face, np.cumsum(count)[:-1])


def over_neighbours(shapes, faces, tall):
    """Walls that rise well above the building beside them are seen, and have windows."""
    count = np.array([len(f) for f in faces])
    owner, face = np.repeat(np.arange(len(shapes)), count), np.concatenate(faces)
    blank = np.flatnonzero(face == BLANK)
    starts = np.r_[0, np.cumsum(count)]
    ring = [sh.get_coordinates(s) for s in sh.get_exterior_ring(shapes)]
    k = owner[blank]
    p = np.array([ring[i][c] for i, c in zip(k, blank - starts[k])]).reshape(-1, 2)
    q = np.array([ring[i][c + 1] for i, c in zip(k, blank - starts[k])]).reshape(-1, 2)
    way = (q - p) / np.maximum(np.hypot(*(q - p).T), 1e-9)[:, None]
    a, b = sh.STRtree(shapes).query(sh.points((p + q) / 2 + 0.5 * np.column_stack([way[:, 1], -way[:, 0]])), predicate="within")
    other = k[a] != b
    beside = np.zeros(len(blank))
    np.maximum.at(beside, a[other], tall[b[other]])
    seen = (beside < 0.6 * tall[k]) & (tall[k] - beside > 6)
    face[blank[seen]] = YARD
    return np.split(face, starts[1:-1])


def belongs(shapes, areas):
    """The quarter that holds the middle of each shape, and another one that its outline touches. 0 for none."""
    tree = sh.STRtree(areas)
    home, touch = np.zeros(len(shapes), "u1"), np.zeros(len(shapes), "u1")
    a, b = tree.query(sh.centroid(shapes), predicate="intersects")
    home[a[::-1]] = b[::-1] + 1
    a, b = tree.query(shapes, predicate="intersects")
    other = home[a] != b + 1
    touch[a[other]] = b[other] + 1
    return home, touch


def in_yards(area, of, lot):
    """Small buildings that share their lot with a larger one: sheds and garages, which the roll does not describe."""
    order = np.lexsort((-area, lot))
    first = np.r_[True, np.diff(lot[order]) != 0]
    main = np.zeros(len(lot), int)
    main[order] = order[np.maximum.accumulate(np.where(first, np.arange(len(lot)), 0))]
    return (lot >= 0) & (area < 60) & (area < 0.6 * area[main]) & (of != of[main])


def with_shops(shapes, spots):
    """Which outlines hold a shop, or stand within 4 m of one that was put on the sidewalk."""
    out = np.zeros(len(shapes), bool)
    if len(spots):
        _, near = sh.STRtree(shapes).query_nearest(spots, max_distance=4, all_matches=False)
        out[near] = True
    return out


def build():
    shapes, source, notes = outlines()
    table, places = lots()
    print(len(shapes), "outlines", len(places), "lots", flush=True)
    home, touch = belongs(shapes, quarters()[1])
    pieces, of, lot = cut(shapes, places)
    pieces = np.array([largest(g) for g in sh.simplify(pieces, 0.25)], object)
    some = sh.area(pieces) > 8
    pieces, of, lot = sh.orient_polygons(pieces[some], exterior_cw=False), of[some], lot[some]
    print(len(pieces), "pieces", flush=True)
    box, area = boxes(pieces), sh.area(pieces)
    known = table.reindex(lot).fillna(0).astype(int).to_numpy()
    church = np.array([notes[k].get("amenity") == "place_of_worship" or notes[k].get("building") in ("church", "cathedral") for k in of]) | (known[:, 3] == 6911)
    stats, uneven = heights(pieces, box, np.where(church, 20, 70))
    faces = sides(pieces, roads_on_ground())
    yard = in_yards(area, of, lot)
    trade = with_shops(pieces, openmap.load()["shops"][1]) | np.array([openmap.is_shop(notes[k]) for k in of])
    rows = []
    for k, piece in enumerate(pieces):
        year, floors, homes, use = known[k]
        if yard[k]:
            floors = homes = 0
        tags = notes[of[k]]
        said = number(tags.get("height")) or STOREY * number(tags.get("building:levels")) and STOREY * number(tags.get("building:levels")) + 0.8
        told = 0.8 + STOREY * floors if floors else 0
        seen = stats[k, 2] if stats[k, 0] >= CELLS and stats[k, 2] > 1.9 else 0
        measured_ = bool(seen) and not (year > SURVEY and (said or told) > 1.35 * seen)
        tall = seen if measured_ else said or told or (3 if area[k] < 60 else 6.5 if area[k] < 300 else 8)
        attached = (faces[k] == BLANK).sum() > 0
        kind = SHED if yard[k] else kind_of(use, homes, floors or 2, area[k], tall, attached, tags, year, box[k, 5])
        if kind == SHED:
            # A tree above a shed, or the house beside it, makes it look taller than it is.
            tall, floors = min(tall, 2.8 if area[k] < 15 else 3.6 if area[k] < 30 else 5.5), 1
        slope = pitched(stats[k], box[k], kind, area[k]) if measured_ else None
        if not measured_ and kind == HOUSE:
            slope = (max(2.6, tall - 1.2), min(2.6, box[k, 5] * 0.22), True)
        masses = uneven.get(k) if measured_ and kind != HOUSE else None
        if masses and not slope:
            tall = max(2.5, masses[0])
        pick, second = dice(*box[k, :2]), dice(box[k, 1], box[k, 0])
        eaves, rise, hip = slope or (tall, 0, False)
        top = max([tall, *(b for _, _, b in masses[1])]) if masses and not slope else tall
        wall, roof = colours(kind, year, top, pick, second, bool(slope))
        storeys = floors if floors and 2.3 < eaves / floors < 5.5 else max(1, round((eaves - 0.5) / (STOREY if kind not in (WORKS, SHOP, CHURCH) else 4.6)))
        angle = np.arctan2(-box[k, 3], box[k, 2]) % np.pi
        common = {"home": home[of[k]], "touch": touch[of[k]], "year": year, "wall": wall, "roof": roof, "angle": angle, "measured": measured_, "source": source[of[k]], "trade": trade[k] and not yard[k]}
        rows.append(common | {"shape": piece, "faces": faces[k], "from": 0.0, "tall": eaves, "rise": rise, "hip": hip, "kind": kind, "storeys": storeys})
        for shape, low, high in masses[1] if masses and not slope else []:
            shape = sh.orient_polygons(shape, exterior_cw=False)
            n = len(shape.exterior.coords) - 1
            rows.append(common | {
                "shape": shape, "faces": np.full(n, STREET, "u1"), "from": low, "tall": high, "rise": 0.0, "hip": False, "trade": False,
                "kind": PART if kind not in (TOWER, OFFICES, CHURCH) else kind, "storeys": max(1, round((high - low) / STOREY)), "of": k,
            })  # fmt: skip
    found = pd.DataFrame(rows)
    found["of"] = found["of"].fillna(-1).astype(int)
    base = np.flatnonzero(found["of"] < 0)
    opened = over_neighbours(found["shape"].values[base], found["faces"].values[base], found["tall"].values[base])
    found["faces"] = found["faces"].where(found["of"] >= 0, pd.Series(opened, index=base, dtype=object))
    found["shape"] = sh.to_wkb(found["shape"].values)
    OUT.write_bytes(pickle.dumps(found, 4))
    print(len(found), "bodies", Counter(KINDS[k] for k in found["kind"]), "measured", found["measured"].mean())


def load():
    found = pickle.loads(OUT.read_bytes())
    return found, sh.from_wkb(found["shape"].values)


if __name__ == "__main__":
    build()
