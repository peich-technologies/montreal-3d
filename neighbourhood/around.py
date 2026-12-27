"""The city beyond the district: terrain, a photograph from above, and the buildings and trees seen from Villeray.

Terrain comes from the open elevation tiles, the photograph from the provincial
orthophoto and, farther out, Sentinel-2, and the buildings from OpenStreetMap. `prepare` writes one record and
two pictures for the viewer.
"""

import gzip
import heapq
import json
import math
import sys
from pathlib import Path

import cv2 as cv
import numpy as np
import shapely as sh
from pyproj import Transformer

from neighbourhood import area, hands
from neighbourhood.area import E, N
from neighbourhood.measure import lanes as lane_count
from neighbourhood.measure import measure

OUT = area.PUBLIC / "around"
INNER = (-2048, -1792, 2048, 1792)
# West, north, east and south ends of the two pictures, in district metres.
FAR = (-10000, -8900, 9500, 10600)
NEAR = (-4096, -3840, 4096, 4352)
STEP = 96
# What the air adds to every pixel of the orthophoto, in linear light. Its brightest greys are neutral.
HAZE = (0.003, 0.021, 0.022)


class Relief:
    """Elevation above the district's own zero."""

    def __init__(self, path, heights):
        d = np.load(path)
        self.H, self.x0, self.y0, self.z = d["H"], int(d["x0"]), int(d["y0"]), int(d["z"])
        # Raw tiles carry single wild samples over water.
        self.H = cv.medianBlur(np.clip(self.H, 0, 260).astype("f"), 5)
        self.to_degrees = Transformer.from_crs(2950, 4326, always_xy=True)
        self.base = 0.0
        x, z = np.meshgrid(np.arange(-1500, 1501, 100), np.arange(-1300, 1401, 100))
        self.base = float(np.median(self(x, z) - inner_height(heights, x, z)))

    def __call__(self, x, z):
        lon, lat = self.to_degrees.transform(np.asarray(x, float) + E, N - np.asarray(z, float))
        n = 2**self.z
        i = ((lon + 180) / 360 * n - self.x0) * 256 - 0.5
        j = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - self.y0) * 256 - 0.5
        value = cv.remap(self.H, np.atleast_2d(i).astype("f"), np.atleast_2d(j).astype("f"), cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)
        return value.reshape(np.shape(x)) - self.base


def inner_height(heights, x, z):
    grid = np.asarray(heights, "f").reshape(449, 513) / 100
    i, j = (np.asarray(x) + 2048) / 8, (np.asarray(z) + 1792) / 8
    return cv.remap(grid, np.atleast_2d(i).astype("f"), np.atleast_2d(j).astype("f"), cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE).reshape(np.shape(x))


def lines(low, high, inner):
    """Grid lines that include the edges of the inner rectangle, denser next to it."""
    result = {float(low), float(high), float(inner[0]), float(inner[1])}
    for a, b in ((low, inner[0]), (inner[1], high)):
        n = max(1, round((b - a) / STEP))
        result |= {round(a + (b - a) * k / n, 1) for k in range(n)}
    a, b = inner
    n = round((b - a) / 64)
    result |= {round(a + (b - a) * k / n, 1) for k in range(n)}
    return sorted(result)


def ground(relief, heights, x, z):
    """Terrain that starts from the district's own at its edge."""
    away = np.hypot(np.maximum(0, np.abs(x) - 2048), np.maximum(0, np.abs(z) - 1792))
    near = inner_height(heights, np.clip(x, -2048, 2048), np.clip(z, -1792, 1792))
    share = np.clip(away / 500, 0, 1)
    share = share * share * (3 - 2 * share)
    return near * (1 - share) + relief(x, z) * share


def terrain(relief, heights):
    xs, zs = lines(FAR[0], FAR[2], INNER[::2]), lines(FAR[1], FAR[3], INNER[1::2])
    return xs, zs, ground(relief, heights, *np.meshgrid(xs, zs))


def photograph(sheets, box, size):
    """One picture of a square from the prepared orthophoto sheets."""
    x0, z0, x1, z1 = box
    out = np.zeros((size, size, 3), np.uint8)
    known = np.zeros((size, size), np.uint8)
    for path in sheets:
        d = np.load(path)
        photo, (left, bottom, right, top) = d["a"].transpose(1, 2, 0), d["b"]
        h, w = photo.shape[:2]
        sx, sy = w / (right - left), h / (top - bottom)
        # Smoothed first when the picture is coarser than the sheet.
        ratio = (x1 - x0) / size * sx
        if ratio > 1.3:
            photo = cv.GaussianBlur(photo, (0, 0), 0.42 * ratio)
        u = (x0 + (np.arange(size) + 0.5) * (x1 - x0) / size + E - left) * sx - 0.5
        v = (top - (N - (z0 + (np.arange(size) + 0.5) * (z1 - z0) / size))) * sy - 0.5
        u, v = np.meshgrid(u.astype("f"), v.astype("f"))
        part = cv.remap(photo, u, v, cv.INTER_LINEAR)
        ok = (u > 1) & (v > 1) & (u < w - 2) & (v < h - 2) & (part.max(-1) > 0) & (known == 0)
        out[ok] = part[ok]
        known[ok] = 1
    return out, known


def satellite(path, box, size):
    """The summer mosaic from space, which is in web Mercator."""
    d = np.load(path)
    x0, z0, x1, z1 = box
    k = np.arange(0, size + 32, 32)
    x, z = np.meshgrid(x0 + k * (x1 - x0) / size, z0 + k * (z1 - z0) / size)
    u, v = Transformer.from_crs(2950, 3857, always_xy=True).transform(x + E, N - z)
    left, bottom, right, top = d["b"]
    h, w = d["a"].shape[:2]
    grids = [cv.resize(g.astype("f"), None, fx=32, fy=32, interpolation=cv.INTER_LINEAR) for g in ((u - left) / (right - left) * w, (top - v) / (top - bottom) * h)]
    # Resizing samples cell centres, half a cell away from the grid points.
    u, v = (cv.warpAffine(g, np.float32([[1, 0, -15.5], [0, 1, -15.5]]), (size, size), borderMode=cv.BORDER_REPLICATE) for g in grids)
    return cv.remap(d["a"], u, v, cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE)


def clear(light, haze=HAZE):
    """Linear light without the veil of air over it and without the violet of blue-lit shadows."""
    c = np.maximum(light - np.float32(haze), 0.001)
    grey = c @ np.array([0.3, 0.6, 0.1], "f")
    shade = np.clip(1.6 - grey / 0.036, 0, 1)
    return c + (grey[..., None] * np.float32([0.95, 1.02, 0.82]) - c) * (0.85 * shade)[..., None]


def albedo(photo, haze=(0, 0, 0), gain=1.0):
    """Colours as the ground itself has them, with the survey's shadows opened up."""
    c = clear((photo.astype("f") / 255) ** 2.2, haze) * gain
    grey = c @ np.array([0.3, 0.6, 0.1], "f")
    local = cv.GaussianBlur(grey, (0, 0), 8)
    lift = np.clip((0.55 * local + 0.012) / (grey + 0.012), 1, 2.4)
    c *= lift[..., None]
    return np.round(255 * np.clip(c, 0, 1) ** (1 / 2.2)).astype(np.uint8)


def ways(path, least=3):
    to_metres = Transformer.from_crs(4326, 2950, always_xy=True)
    rows = [w for w in json.loads(Path(path).read_bytes())["elements"] if w["type"] == "way" and len(w.get("geometry", [])) > least]
    flat = np.array([(p["lon"], p["lat"]) for w in rows for p in w["geometry"]])
    e, n = to_metres.transform(flat[:, 0], flat[:, 1])
    points = np.stack([e - E, N - n], 1)
    at = 0
    for w in rows:
        k = len(w["geometry"])
        yield w["tags"], points[at : at + k]
        at += k


def water(path, box, size):
    """Rivers, lakes and basins as a mask over a picture, from OpenStreetMap."""
    to_metres = Transformer.from_crs(4326, 2950, always_xy=True)
    x0, z0, x1, z1 = box

    def pixels(points):
        e, n = to_metres.transform([p["lon"] for p in points], [p["lat"] for p in points])
        return np.stack([(np.asarray(e) - E - x0) / (x1 - x0), (N - np.asarray(n) - z0) / (z1 - z0)], 1) * size

    mask = np.zeros((size, size), np.uint8)
    for w in json.loads(Path(path).read_bytes())["elements"]:
        if "natural" not in w.get("tags", {}) or w["tags"]["natural"] != "water" or w["tags"].get("water") in ("wastewater", "swiming_pool"):
            continue
        parts = [("outer", w["geometry"])] if "geometry" in w else [(m["role"], m["geometry"]) for m in w["members"] if m.get("geometry")]
        for role, value in (("outer", 255), ("inner", 0)):
            edges = [sh.LineString(pixels(g)) for r, g in parts if (r or "outer") == role and len(g) > 1]
            for shape in sh.get_parts(sh.polygonize([sh.line_merge(sh.union_all(edges))])) if edges else []:
                cv.fillPoly(mask, [np.round(np.asarray(shape.exterior.coords)).astype(np.int32)], value)
    return mask


def raised_roads(path, floor, reach=(2300, 2300), deck=8.4, slope=0.05):
    """Motorway decks and their ramps as points on the centre line, with the width and height above the ground.

    A deck comes down to the street at the steepest usual slope where its bridge ends.
    """
    rows = []
    for tags, line in ways(path, 1):
        if tags.get("highway") in ("motorway", "motorway_link") and tags.get("bridge") and (np.abs(line) < reach).all(1).any():
            rows.append((tags, line))
    grounded = {tuple(np.round(p)) for tags, line in ways(path, 1) if tags.get("highway") and not tags.get("bridge") for p in line[[0, -1]]}
    best = {}
    queue = []
    links = {}
    for _, line in rows:
        for a, b in zip(line, line[1:]):
            a, b, far = tuple(np.round(a)), tuple(np.round(b)), float(np.hypot(*(b - a)))
            links.setdefault(a, []).append((b, far))
            links.setdefault(b, []).append((a, far))
    queue = [(0.0, p) for p in links if p in grounded]
    while queue:
        far, p = heapq.heappop(queue)
        if p in best:
            continue
        best[p] = far
        for q, more in links[p]:
            if q not in best:
                heapq.heappush(queue, (far + more, q))
    result = []
    for tags, line in rows:
        lanes = lane_count(tags) or 1
        width = 3.6 * lanes + (2.4 if lanes > 1 else 2.6)
        along = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]
        t = np.linspace(0, along[-1], max(2, math.ceil(along[-1] / 12) + 1))
        x, z = np.interp(t, along, line[:, 0]), np.interp(t, along, line[:, 1])
        far = np.interp(t, along, [best.get(tuple(np.round(p)), 1e4) for p in line])
        rise = np.minimum(deck, far * slope)
        y = floor(x, z) + rise
        result.append([lanes, round(width * 10), *np.round(np.column_stack([x, y, z, rise]) * 10).astype(int).ravel().tolist()])
    return result


def storey_height(tags, area):
    """Metres from tags when there are any, otherwise what a building of this size usually has."""
    if tall := measure(tags.get("height")):
        return min(tall, 330)
    if levels := measure(tags.get("building:levels")):
        return 3.15 * min(levels, 75) + 1
    kind = tags.get("building")
    if kind in ("garage", "shed", "garages") or area < 45:
        return 3
    if area < 110:
        return 6.4
    if area < 420:
        return 8.6
    return 10.5 if kind in ("apartments", "residential", "school") else 8


def masses(sources, district, photo, near_only, roofs=()):
    """Building outlines as decimetres with a height and the colour of the roof.

    What mostly stands on one of `roofs` is there in detail already, across the border of the district.
    """
    result = {}
    detailed = sh.STRtree(roofs)
    hole = district.buffer(2)
    x0, z0, x1, z1 = NEAR
    for path, everywhere in sources:
        for tags, ring in ways(path):
            shape = sh.make_valid(sh.Polygon(ring))
            parts = [g for g in sh.get_parts(shape) if g.geom_type == "Polygon"]
            if not parts:
                continue
            shape = max(parts, key=lambda g: g.area).simplify(0.7)
            c = shape.centroid
            if shape.area < 28 or hole.contains(c) or not everywhere and district.distance(c) > near_only:
                continue
            tall = storey_height(tags, shape.area)
            under = [detailed.geometries[i] for i in detailed.query(shape, predicate="intersects")]
            if under:
                # Two buildings never stand in each other. The two maps draw one wall up to some decimetres apart.
                left = shape.difference(sh.union_all(under).buffer(0.1))
                if left.area < shape.area / 2:
                    continue
                left = [g for g in sh.get_parts(left.buffer(-0.5, join_style="mitre").buffer(0.5, join_style="mitre")) if g.area >= 28]
                if not left:
                    continue
                shape = max(left, key=lambda g: g.area)
            key = (round(c.x / 3), round(c.y / 3))
            if key in result:
                continue
            color = [122, 118, 112]
            if x0 < c.x < x1 and z0 < c.y < z1:
                j, i = (int((v - o) / (x1 - x0) * photo.shape[0]) for v, o in ((c.y, z0), (c.x, x0)))
                seen = np.median(photo[max(0, j - 1) : j + 2, max(0, i - 1) : i + 2].reshape(-1, 3), 0)
                # Gravel, tar and white membranes are close to grey once the sun is taken away.
                color = [int(v) for v in 0.5 * seen + 0.5 * seen.mean() * np.array([1.0, 0.99, 0.97])]
            points = np.round(np.asarray(sh.orient_polygons(shape).exterior.coords)[:-1] * 10).astype(int)
            steps = np.diff(points, axis=0, prepend=np.zeros((1, 2), int))
            result[key] = [round(tall * 10), color[0] << 16 | color[1] << 8 | color[2], *steps.ravel().tolist()]
    return list(result.values())


def trees(photo, district, seed=7):
    """Where the photograph shows dark, textured green, trees stand as thick as it does."""
    x0, z0, x1, z1 = NEAR
    size = photo.shape[0]
    metres = (x1 - x0) / size
    c = photo.astype("f")
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    grey = 0.3 * r + 0.6 * g + 0.1 * b
    rough = cv.blur(np.abs(grey - cv.blur(grey, (5, 5))), (5, 5))
    green = (g > r * 1.03) & (g > b * 1.02) & (grey < 118) & (rough > 3)
    cover = cv.blur(green.astype("f"), (3, 3))
    rng = np.random.default_rng(seed)
    n = round(((x1 - x0) / 7.5) ** 2)
    cells = np.stack(np.meshgrid(np.arange(round(n**0.5)), np.arange(round(n**0.5))), -1).reshape(-1, 2)
    p = (cells + rng.random(cells.shape)) * 7.5
    j, i = np.minimum(size - 1, (p[:, 1] / metres).astype(int)), np.minimum(size - 1, (p[:, 0] / metres).astype(int))
    keep = cover[j, i] > 0.45
    p = p[keep] + (x0, z0)
    # Farther out the photograph alone shows them.
    away = sh.distance(sh.points(p), district)
    keep = (away > 3) & (away < 700)
    tall = 7 + 7 * rng.random(keep.sum())
    return np.round(np.column_stack([p[keep], tall * 10])).astype(int)


def prepare(work):
    # Both use this module's own helpers.
    from neighbourhood.outskirts import masks
    from neighbourhood.painted import painted

    OUT.mkdir(exist_ok=True)
    data = json.loads(gzip.decompress((area.PUBLIC / "district/district.bin").read_bytes()))
    district = sh.union_all([sh.Polygon(p) for p in data["boundary"]])
    relief = Relief(work / "dem.npz", data["heights"])
    xs, zs, y = terrain(relief, data["heights"])
    sheets = [p for p in [work / "ortho.npz"] if p.exists()]
    save = lambda name, img, quality: cv.imwrite(str(OUT / f"{name}.webp"), img, [cv.IMWRITE_WEBP_QUALITY, quality])

    def both(name, shown, quality):
        """A picture as large as it is, and at half its size for phones."""
        for suffix, scale in (("", 1), ("-phone", 2)):
            img = cv.resize(shown, None, fx=1 / scale, fy=1 / scale, interpolation=cv.INTER_AREA)
            save(name + suffix, img[..., ::-1], quality)

    with hands.aside() as pool:
        streets = pool.submit(masks, work, NEAR, 4096)
        photo, known = photograph(sheets, NEAR, 4096)
        near = np.where(known[..., None] > 0, albedo(photo, HAZE, 1.4), albedo(satellite(work / "s2.npz", NEAR, 4096)))
        homes = [sh.Polygon(b["rings"][0]).buffer(0) for b in data["buildings"]]
        tall = pool.submit(masses, [(work / "tall.json", True), (work / "near.json", False)], district, near, 1700, homes)

        def close():
            shown = np.where(known[..., None] > 0, painted(photo, near, streets.result(), NEAR), near)
            a, b = (round((v - NEAR[0]) / 2) for v in (-2040, 2040))
            c, d = (round((v - NEAR[1]) / 2) for v in (-1784, 1784))
            shown[c:d, a:b] = (96, 100, 84)
            both("near", shown, 58)

        # None of these waits for another one.
        *_, woods = hands.together(lambda make: make(), [
            close,
            lambda: both("far", albedo(satellite(work / "s2.npz", FAR, 2048)), 80),
            lambda: save("water", water(work / "water.json", FAR, 2048), 60),
            lambda: trees(near, district),
        ])  # fmt: skip
        buildings = tall.result()
    order = np.lexsort((woods[:, 0], woods[:, 1] // 200))
    woods = woods[order]
    record = {
        "xs": xs, "zs": zs, "heights": np.round(y * 10).astype(int).ravel().tolist(), "near": NEAR, "far": FAR,
        "buildings": buildings,
        "roads": raised_roads(work / "motorway.json", lambda x, z: ground(relief, data["heights"], x, z)),
        "trees": np.diff(woods, axis=0, prepend=np.zeros((1, 3), int)).ravel().tolist(),
    }
    (OUT / "around.bin").write_bytes(gzip.compress(json.dumps(record, separators=(",", ":")).encode(), 9, mtime=0))
    print(len(xs), len(zs), "grid", len(buildings), "buildings", len(woods), "trees", "base", round(relief.base, 1), "top", y.max())
    for p in sorted(OUT.iterdir()):
        print(p.name, p.stat().st_size // 1000, "KB")


if __name__ == "__main__":
    prepare(Path(sys.argv[1]))
