"""Read every flat roof from open data: whose roof it is, its colour and what stands on it.

Shared walls come from the assessment lots, colours and small objects from the provincial
photograph at 20 cm, and the large rooms on top of a roof from the laser survey. The photograph sees
tall roofs a little beside their walls, so each roof is first moved onto its own picture.
"""

import argparse
import gzip
import json
import math
import sqlite3
from collections import Counter
from pathlib import Path

import cv2 as cv
import numpy as np
import rasterio
import shapely as sh
import shapely.ops
from shapely.affinity import affine_transform, translate

from neighbourhood import area, hands
from neighbourhood.area import E, N, WORK
from neighbourhood.elevation import layer as records
from neighbourhood.roof_levels import cuts, partition
from neighbourhood.roof_rooms import candidates, judge, outlined

PHOTO = area.PHOTO
PUBLIC = area.PUBLIC / "district"
OUT = PUBLIC / "roofs.bin"
PIXEL = 0.2
GREY = np.array([0.3, 0.6, 0.1], "f")
# Shadows in the photograph fall this way, in x and z.
SHADOW = np.array([0.77, -0.64])
# How far the photograph moves a roof for each metre of its height, in x and z.
LEAN = np.array([0.085, -0.07])

KINDS = ["vent", "hood", "skylight", "hatch", "unit", "room"]
MATERIALS = ["gravel", "membrane", "shingle", "metal"]


def photograph(src, x0, z0, x1, z1):
    """The aerial photograph between two corners, on its own grid, and where that grid starts."""
    left, top = (~src.transform) @ (x0 + E, N - z0)
    right, bottom = (~src.transform) @ (x1 + E, N - z1)
    i, j, w, h = int(left), int(top), int(right - left) + 1, int(bottom - top) + 1
    if i < 0 or j < 0 or i + w > src.width or j + h > src.height:
        return None, None
    x, y = src.transform @ (i, j)
    rgb = src.read([1, 2, 3], window=rasterio.windows.Window(i, j, w, h))
    return rgb.transpose(1, 2, 0).astype("f"), np.array([x - E, N - y])


def linear(rgb):
    c = np.asarray(rgb, float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def encoded(light):
    c = np.clip(light, 0, 1)
    c = np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
    return "#%02x%02x%02x" % tuple(np.rint(c * 255).astype(int))


# What the air adds to every pixel of the photograph. Its brightest greys are neutral.
HAZE = np.array([0.003, 0.021, 0.022])


def albedo(rgb):
    """The share of light a surface reflects: asphalt about 0.06 and a new white membrane 0.8."""
    clean = np.maximum(linear(rgb) - HAZE, 0.001)
    grey = clean @ GREY
    # The colour of small roofs is uncertain, so it is kept a little short of what was read.
    return 0.98 * (grey + 0.85 * (clean - grey)) ** 1.05


def clip(shape, x0, z0, size):
    """The pixels of a window that lie inside `shape`."""
    mask = np.zeros(size, np.uint8)
    for part in sh.get_parts(shape):
        if part.geom_type != "Polygon" or part.is_empty:
            continue
        rings = [
            np.rint((sh.get_coordinates(r) - [x0, z0]) / PIXEL * 16 - 8).astype(np.int32)
            for r in [part.exterior, *part.interiors]
        ]
        cv.fillPoly(mask, rings, 1, cv.LINE_8, 4)
    return mask.astype(bool)


def leafy(rgb):
    r, g, b = np.moveaxis(rgb.astype("f"), -1, 0)
    return (2 * g - r - b > 13) & (g < 170)


def lean(grey, lines, x0, z0, usual):
    """How far the picture of a roof stands from its walls, where its edges are sharpest."""
    gx, gz = cv.Sobel(grey, cv.CV_32F, 1, 0), cv.Sobel(grey, cv.CV_32F, 0, 1)
    points, normals = [], []
    for a, b in lines:
        run = np.hypot(*(b - a))
        if run < 2:
            continue
        t = (np.arange(int(run / 0.4)) + 0.5) * 0.4 / run
        points.append(a + t[:, None] * (b - a))
        normals.append(np.repeat([[-(b - a)[1] / run, (b - a)[0] / run]], len(t), 0))
    if not points:
        return usual, 0
    p, n = np.concatenate(points), np.concatenate(normals)
    best, found = -1, usual
    for du in np.arange(-1.6, 1.61, 0.2):
        for dv in np.arange(-1.6, 1.61, 0.2):
            q = ((p + [du, dv] + usual - [x0, z0]) / PIXEL - 0.5).astype("f")
            edge = np.minimum(
                90,
                abs(
                    cv.remap(gx, q[:, 0], q[:, 1], cv.INTER_LINEAR).ravel() * n[:, 0]
                    + cv.remap(gz, q[:, 0], q[:, 1], cv.INTER_LINEAR).ravel() * n[:, 1]
                ),
            )
            s = edge.mean() - 2.5 * math.hypot(du, dv)
            if s > best:
                best, found = s, usual + [du, dv]
    return found, len(p)


def colour(pixels):
    """The commonest colour of the sunlit pixels of a roof, and how much of the roof that is."""
    if len(pixels) < 40:
        return None, 0
    level = pixels @ GREY
    bare = ~leafy(pixels) & (level > 62)
    if bare.mean() < 0.12 or bare.sum() < 40:
        return None, bare.mean()
    level, pixels = level[bare], pixels[bare]
    count, edges = np.histogram(level, bins=64, range=(0, 256))
    count = np.convolve(count, [1, 2, 3, 2, 1], "same")
    mode = edges[count.argmax()] + 2
    near = abs(level - mode) < 14
    return np.median(pixels[near], axis=0), bare.mean()


def material(rgb, pitched):
    light = albedo(rgb)
    r, g, _ = light
    if pitched:
        return "shingle"
    if g > 1.25 * r and light.mean() < 0.4:
        return "metal"
    return "membrane" if light.mean() > 0.3 else "gravel"


def patches(rgb, inside, tone, corner, area):
    """Large stains, repairs and lower roofs whose colour differs from the rest, with their outlines."""
    least = 6 if area < 320 else 25
    soft = cv.medianBlur(rgb.astype(np.uint8), 5)
    soft = cv.blur(soft, (5, 5)).astype("f")
    grey, level = soft @ GREY, float(tone @ GREY)
    usable = inside & (grey > 66) & ~leafy(soft)
    gap = 26 if level < 170 else 32
    found = []
    for hit in [usable & (grey > level + gap), usable & (grey < level - gap)]:
        m = cv.morphologyEx(hit.astype(np.uint8), cv.MORPH_OPEN, np.ones((5, 5), np.uint8))
        m = cv.morphologyEx(m, cv.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        rings, _ = cv.findContours(m, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE)
        for ring in rings:
            size = cv.contourArea(ring) * PIXEL**2
            if size < least or size > 0.8 * area:
                continue
            ring = cv.approxPolyDP(ring, 2.2, True)
            if len(ring) < 3:
                continue
            own = np.zeros(m.shape, np.uint8)
            cv.fillPoly(own, [ring], 1)
            shape = sh.Polygon((ring[:, 0] + 0.5) * PIXEL + corner)
            if shape.is_valid:
                found.append((np.median(rgb[(own > 0) & hit], axis=0), shape))
    found.sort(key=lambda f: -f[1].area)
    return found[:12]


def objects(rgb, inside, base, small):
    """Compact things that stand out from their roof, as pixels boxes with their brightness."""
    grey = cv.GaussianBlur(rgb @ GREY, (0, 0), 0.6)
    if inside.sum() < 200:
        return []
    ground = grey.copy()
    ground[~inside] = np.median(grey[inside])
    # The roof without anything narrower than two metres.
    smooth = cv.medianBlur(np.clip(ground, 0, 255).astype(np.uint8), 21 if small else 41).astype("f")
    off = np.where(inside, ground - smooth, 0)
    noise = 1.48 * np.median(abs(off[inside]))
    limit = max(15, 4.5 * noise)
    hit = (abs(off) > limit).astype(np.uint8)
    if hit[inside].mean() > 0.16:
        return None
    n, label, stats, centre = cv.connectedComponentsWithStats(cv.dilate(hit, np.ones((2, 2), np.uint8)))
    found = []
    for i in range(1, n):
        x, y, w, h, _ = stats[i]
        part = (label[y : y + h, x : x + w] == i) & (hit[y : y + h, x : x + w] > 0)
        count = int(part.sum())
        if count < 5:
            continue
        values = off[y : y + h, x : x + w]
        ys, xs = np.nonzero(part)
        bright = values[part] > limit
        dark = ~bright
        ((_, _), (p, q), turn) = cv.minAreaRect(np.column_stack([xs, ys]).astype("f"))
        p, q = (p + 1) * PIXEL, (q + 1) * PIXEL
        # Seams, flashings and cables are long and thin.
        if max(p, q) > 3.5 * min(p, q) and max(p, q) > 1.6:
            continue
        if count * PIXEL**2 < 0.35 * p * q or max(p, q) > 9:
            continue
        core = np.column_stack([xs, ys])[bright] if bright.mean() > 0.25 else None
        if core is not None:
            at = core.mean(0)
            size = np.ptp(core, axis=0).max() + 1
        else:
            # Only its shadow shows: it stands at the end towards the sun.
            reach = np.column_stack([xs, ys]) @ SHADOW
            at = np.column_stack([xs, ys])[reach <= np.percentile(reach, 30)].mean(0)
            size = min(p, q) / PIXEL
        found.append(
            {
                "at": np.array([x, y]) + at,
                "p": float(p),
                "q": float(q),
                "size": float(size * PIXEL),
                "bright": float(bright.mean()),
                "contrast": float(abs(values[part]).mean()),
                "shade": float(np.ptp(np.column_stack([xs, ys])[dark] @ SHADOW) * PIXEL) if dark.any() else 0,
            }
        )
    return found


def kind(o, base, area):
    """What an object most likely is, from its size and brightness. None for a passing shape."""
    long, short = max(o["p"], o["q"]), min(o["p"], o["q"])
    if o["bright"] > 0.25:
        if o["size"] <= 0.5:
            return "vent"
        if o["size"] <= 1.35:
            return "hood"
        if area > 320:
            return "unit" if short > 1.2 else "skylight"
        return "skylight" if short > 0.7 and long < 3.4 else None
    if long < 1.3 or short < 0.65:
        return "vent" if long < 2 else None
    if long < 2.6:
        # A flat lid throws hardly any shadow, a machine throws a long one.
        return "hatch" if base < 150 else "skylight"
    return "unit" if area > 320 and short > 1.2 else None


def coping(part, corner, shown):
    """The colour of the metal on top of the walls, just inside the outline of the roof."""
    ring = shown.buffer(-0.12)
    if ring.geom_type != "Polygon" or ring.is_empty:
        return None
    line = ring.exterior
    points = sh.get_coordinates(line.interpolate(np.arange(0, line.length, 0.4)))
    p = ((points - corner) / PIXEL - 0.5).astype("f")
    rgb = cv.remap(part, p[:, 0], p[:, 1], cv.INTER_LINEAR).reshape(-1, 3)
    grey = rgb @ GREY
    rgb = rgb[~leafy(rgb) & (grey > 60)]
    if len(rgb) < 20:
        return None
    # The bright side of the median, since the wall below is in the shade.
    order = np.argsort(rgb @ GREY)
    return np.median(rgb[order[len(order) // 2 :]], axis=0)


def rooms(footprint, homes, fronts, residential, surface, geo, part, corner, tally):
    """Rooms on a large roof that both the laser survey of 2015 and the photograph of 2018 show."""
    x0, z0, x1, z1 = footprint.bounds
    xs, zs = np.arange(math.floor(x0), x1) + 0.5, np.arange(math.floor(z0), z1) + 0.5

    def height(x, z):
        r, c = rasterio.transform.rowcol(geo, x + E, N - z)
        return surface[r, c] if 0 <= r < surface.shape[0] and 0 <= c < surface.shape[1] else np.nan

    gx, gz = np.meshgrid(xs, zs)
    r, c = rasterio.transform.rowcol(geo, gx.ravel() + E, N - gz.ravel())
    inside = (r >= 0) & (r < surface.shape[0]) & (c >= 0) & (c < surface.shape[1])
    h = np.full(gx.size, np.nan, surface.dtype)
    h[inside] = surface[r[inside], c[inside]]
    h = h.reshape(gx.shape)
    core = sh.contains_xy(footprint.buffer(-1.2), gx, gz) & np.isfinite(h)
    if core.sum() < 60:
        return []
    grey = cv.GaussianBlur((part @ GREY).astype("f"), (0, 0), 1)
    found = []
    for room in candidates(core, h, xs, zs):
        # The photograph leans with height.
        sharp = lambda q: outlined(q, grey, corner, LEAN * min(q[5], 20))
        kept, reason = judge(room, footprint, homes, fronts, height, sharp, residential)
        tally[f"room: {reason or 'kept'}"] += 1
        if kept:
            found.append(kept)
    return found


def towards(shed, lanes):
    """The direction from a small building to the back lane beside it."""
    c = shed.centroid
    i = lanes.query_nearest(shed, max_distance=7)
    if not len(i):
        return None
    p = sh.ops.nearest_points(shed, lanes.geometries[i[0]])[1]
    # Straight out of the wall that faces the lane, not towards its nearest corner.
    away = math.atan2(p.y - c.y, p.x - c.x)
    turn = axis(shed)
    return turn + round((away - turn) / (math.pi / 2)) * math.pi / 2


def axis(shape):
    """The direction of the longest wall."""
    p = sh.get_coordinates(sh.orient_polygons(shape).exterior)
    d = np.diff(p, axis=0)
    a = np.arctan2(d[:, 1], d[:, 0]) % (math.pi / 2)
    w = np.hypot(*d.T)
    # Walls at right angles count together.
    v = np.sum(w * np.exp(4j * a))
    return float(np.angle(v) / 4)


def prepare(photo):
    """What every roof is read against, once in each process."""
    global READING
    with sqlite3.connect(f"file:{WORK}/lots/assessments.gpkg?mode=ro", uri=True) as db:
        flip = [1, 0, 0, -1, -E, N]
        lots = sh.STRtree([affine_transform(g, flip) for g, _ in records(db, "assessments", "fid")])
    with rasterio.open(area.DATA / "surface.tif") as f, rasterio.open(area.DATA / "ground.tif") as g:
        surface = f.read(1, masked=True).filled(np.nan) - g.read(1, masked=True).filled(np.nan)
        geo = f.transform
    life = json.loads(gzip.decompress((PUBLIC / "streetlife.bin").read_bytes()))
    lanes = sh.STRtree([sh.Polygon(a[3]).buffer(0) for a in life["alleys"]])
    READING = rasterio.open(photo), lots, surface, geo, lanes
    if hands.many() > 1:
        # The processes share the processor already.
        cv.setNumThreads(1)


def read(b):
    """One roof: its number, what the viewer draws of it, how its picture leans, and a count of what was found."""
    src, lots, surface, geo, lanes = READING
    tally, leaning = Counter(), None
    g = sh.Polygon(b["rings"][0], b["rings"][1:]).buffer(0)
    if g.is_empty:
        return None
    near = [lots.geometries[i] for i in lots.query(g, predicate="intersects")]
    parts = partition(g, cuts(g, near)) if not b.get("pitch") and g.area > 60 else [g]
    parts = [p for p in parts if p.geom_type == "Polygon" and p.area > 1]
    gx0, gz0, gx1, gz1 = g.bounds
    part, corner = photograph(src, gx0 - 8, gz0 - 8, gx1 + 8, gz1 + 8)
    seen = part is not None
    units = []
    turn = axis(g)
    if seen:
        coords = [sh.get_coordinates(p.exterior) for p in parts]
        lines = [(a, c) for ring in coords for a, c in zip(ring, ring[1:])]
        usual = LEAN * min(b["h"], 20)
        move, _ = lean(cv.GaussianBlur(part @ GREY, (0, 0), 1), lines, *corner, usual)
        leaning = [*g.centroid.coords[0], b["h"], *move]
        metal = coping(part, corner, translate(g, *move))
    for p in parts:
        unit = {"r": np.rint((sh.get_coordinates(p.exterior)[:-1] - b["center"]) * 20).astype(int).ravel().tolist()}
        tone, share, things = None, 0, []
        if seen:
            shown = translate(p, *move)
            inside = clip(shown.buffer(-1.1 if p.area > 60 else -0.5), *corner, part.shape[:2])
            tone, share = colour(part[inside])
        if tone is not None:
            level = float(tone @ GREY)
            unit["c"] = encoded(albedo(tone))
            unit["m"] = MATERIALS.index(material(tone, bool(b.get("pitch"))))
            if share > 0.3 and not b.get("pitch") and p.area > 45:
                unit["p"] = [
                    [encoded(albedo(c)), *np.rint((sh.get_coordinates(q.exterior)[:-1] - move - b["center"]) * 20).astype(int).ravel().tolist()]
                    for c, q in patches(part, clip(shown.buffer(-0.6), *corner, part.shape[:2]), tone, corner, p.area)
                ]
                tally["patch"] += len(unit["p"])
                if not unit["p"]:
                    del unit["p"]
            if share > 0.55 and not b.get("pitch") and p.area > 45:
                raw = objects(part, clip(shown.buffer(-0.75), *corner, part.shape[:2]), level, p.area < 700)
                if raw is not None:
                    unit["seen"] = 1
                    for o in raw:
                        name = kind(o, level, p.area)
                        if name is None:
                            continue
                        at = corner + (o["at"] + 0.5) * PIXEL - move - b["center"]
                        things.append([KINDS.index(name), *np.rint(at * 20).astype(int).tolist(), round(o["p"] * 10), round(o["q"] * 10)])
                        tally[name] += 1
        tally["read" if tone is not None else "unread"] += 1
        if things:
            unit["o"] = things
        units.append(unit)
    entry = {"a": round(turn, 3), "u": units}
    if seen and metal is not None:
        entry["k"] = encoded(albedo(metal))
    if seen and g.area > 350 and not b.get("pitch"):
        fronts = [(f["a"], f["b"]) for f in b["faces"]]
        large = rooms(g, parts, fronts, b["use"] == "residential", surface, geo, part, corner, tally)
        if large:
            # Middle, sides, turn, rise above the roof, and the level of that roof above the ground.
            entry["rooms"] = [
                [round(x - b["center"][0], 1), round(z - b["center"][1], 1), round(w, 1), round(d, 1), round(t, 3), round(h, 1), round(low, 1)]
                for x, z, w, d, t, h, low in large
            ]
    if b["h"] < 4.3 and g.area < 90:
        way = towards(g, lanes)
        if way is not None:
            entry["g"] = round(way, 2)
    return b["id"], entry, leaning, tally


def build(photo, out):
    data = json.loads(gzip.decompress((PUBLIC / "district.bin").read_bytes()))
    result, tally, leans = {}, Counter(), []
    for ident, entry, leaning, seen in filter(None, hands.each(read, data["buildings"], prepare, photo)):
        result[ident] = entry
        tally.update(seen)
        if leaning:
            leans.append(leaning)
    text = json.dumps(result, separators=(",", ":"))
    out.write_bytes(gzip.compress(text.encode(), 9, mtime=0))
    print(dict(tally), len(result), out.stat().st_size)
    return np.array(leans)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--photo", type=Path, default=PHOTO)
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    build(args.photo, args.out)
