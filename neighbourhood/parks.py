"""Draw a park's fields, courts, pools and stands from open data.

Outlines come from OpenStreetMap and the city's list of outdoor facilities. The
aerial photograph then settles where the painted lines and the clay really are,
and the laser survey gives the stadium its stands.
"""

import gzip
import json
import math
from pathlib import Path

import cv2 as cv
import numpy as np
import rasterio
import shapely as sh
from pyproj import Transformer
from scipy.optimize import minimize

from neighbourhood import area
from neighbourhood import park_shapes as shapes
from neighbourhood.district import E, N, ROOT, layer
from neighbourhood.measure import measure
from neighbourhood.park_shapes import offset

WORK = area.PARKS
OUT = area.PUBLIC / "district/parks.bin"
STADIUM = ROOT / "street/app/villeray/landmarks/stadium.json"
PIXEL = 0.2
# The survey's level of the pond, on the scale of the district's heights.
WATER = 5.93
CELL = 8
PAINTS = ["white", "yellow", "blue"]


class Aerial:
    """The 2018 provincial photograph at 20 cm, in district metres."""

    def __init__(self, rgb, origin):
        self.rgb = rgb.astype("f")
        self.origin = np.array(origin, float)
        grey = self.rgb @ np.array([0.3, 0.6, 0.1], "f")
        # Capped, so a gleaming fence counts no more than paint.
        ridge = np.clip(grey - cv.blur(grey, (13, 13)), 0, 12)
        self.white = cv.GaussianBlur(ridge, (0, 0), 1.2)
        self.near_white = cv.GaussianBlur(ridge, (0, 0), 5)

    def sample(self, layer, points):
        p = ((np.asarray(points) - self.origin) / PIXEL).astype("f")
        # The library takes no more than 32,767 points at once.
        parts = [cv.remap(layer, q[:, 0], q[:, 1], cv.INTER_LINEAR).ravel() for q in np.array_split(p, len(p) // 30000 + 1)]
        return np.concatenate(parts)

    def mask(self, polygon, test):
        """Cleaned outlines of the pixels in `polygon` that pass `test`."""
        x0, z0, x1, z1 = polygon.bounds
        i0, j0 = (
            np.maximum(0, ((np.array([x0, z0]) - self.origin) / PIXEL).astype(int))
        )
        i1, j1 = ((np.array([x1, z1]) - self.origin) / PIXEL).astype(int) + 1
        part = cv.GaussianBlur(self.rgb[j0:j1, i0:i1], (0, 0), 2)
        ys, xs = np.mgrid[j0 : j0 + part.shape[0], i0 : i0 + part.shape[1]] * PIXEL
        xs, ys = xs + self.origin[0], ys + self.origin[1]
        hit = (test(part) & sh.contains_xy(polygon, xs, ys)).astype(np.uint8)
        hit = cv.morphologyEx(hit, cv.MORPH_OPEN, np.ones((7, 7), np.uint8))
        hit = cv.morphologyEx(hit, cv.MORPH_CLOSE, np.ones((15, 15), np.uint8))
        rings, _ = cv.findContours(hit, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE)
        found = [
            sh.Polygon(r[:, 0] * PIXEL + [xs[0, 0], ys[0, 0]])
            for r in rings
            if len(r) > 30
        ]
        return hit.astype(bool), xs, ys, sorted(found, key=lambda g: -g.area)


def clay(image):
    return image[..., 0] - image[..., 1] > 4


def sand(image):
    return (image[..., 0] - image[..., 1] > -2) & (image[..., 0] > 135)


def paving(image):
    return (image[..., 0] > 105) & (image[..., 1] - image[..., 0] < 6)


def plaza(image):
    """Grey, dry and bright: neither grass, bare earth nor a painted court."""
    r, g, b = np.moveaxis(image, -1, 0)
    return (g - (r + b) / 2 < 5) & (r - b < 14) & (r - g < 6) & (b - g < 12) & (g > 95)



def plazas(photo, region):
    """Wide paved ground that no map outlines."""
    hit, xs, ys, _ = photo.mask(region, plaza)
    # Parked cars and lines of paint leave small holes, lawns leave larger ones.
    rings, tree = cv.findContours(hit.astype(np.uint8), cv.RETR_CCOMP, cv.CHAIN_APPROX_NONE)
    shape = [
        sh.Polygon(r[:, 0] * PIXEL + [xs[0, 0], ys[0, 0]]) if len(r) > 30 else None
        for r in rings
    ]
    wide = [
        g.buffer(0).difference(
            sh.union_all([h.buffer(0) for h, t in zip(shape, tree[0]) if h and t[3] == i and h.area > 90])
        )
        for i, (g, t) in enumerate(zip(shape, tree[0]))
        if g and t[3] < 0 and g.area > 400
    ]
    return sh.union_all(wide).buffer(2, 4).buffer(-3.5, 4).buffer(1.5, 4).simplify(0.2)


def dense(lines, step=0.4):
    """Points every `step` metres along the given lines."""
    out = []
    for line in lines:
        for (a, b), (c, d) in zip(line, line[1:]):
            n = max(1, round(math.hypot(c - a, d - b) / step))
            t = (np.arange(n) + 0.5)[:, None] / n
            out.append(np.array([a, b]) * (1 - t) + np.array([c, d]) * t)
    return np.concatenate(out)


def place(site, points):
    p = np.asarray(points, float)
    return np.stack(offset(site, p[:, 0], p[:, 1]), 1)


def frame(polygon):
    """Centre, direction, length and width of the smallest box around a shape."""
    ring = np.array(sh.minimum_rotated_rectangle(polygon).exterior.coords)[:4]
    edges = np.roll(ring, -1, 0) - ring
    size = np.hypot(*edges.T)
    i = int(np.argmax(size[:2]))
    x, z = ring.mean(0)
    return (x, z, math.atan2(-edges[i][1], edges[i][0])), size[i], size[1 - i]


def fit(photo, polygon, template, fixed=None, slack=(3, 2), clear=0):
    """Slide a sport's lines over the white paint in the photograph.

    `slack` is how far inside the outline the paint may stop, in length and width,
    and `clear` how far it keeps from a fence on the outline.
    Returns the site, its size and how much whiter the lines are than the ground
    beside them, which is near zero where no paint can be seen.
    """
    (x, z, angle), length, width = frame(polygon)

    def score(p, step=0.5, paint=photo.white):
        size = fixed or (length - p[3], width - p[4])
        site = x + p[0], z + p[1], angle + p[2] / 50
        edge, *inner = template(*size)
        # The outer lines alone would also match the fence around them.
        return float(
            np.mean(
                [
                    photo.sample(paint, place(site, dense(lines, step))).mean()
                    for lines in ([edge], inner, inner)
                ]
            )
        )

    def middle(d):
        """The centre circle never changes size, so it finds the centre first."""
        ring = template(*(fixed or (length, width)))[2]
        spot = x + d[0], z + d[1], angle
        return photo.sample(photo.near_white, place(spot, dense([ring], 1))).mean()

    shifts = np.arange(-7, 7.1, 0.5) if clear else np.arange(-3, 3.1, 1.5)
    centres = [(dx, dz) for dx in shifts for dz in shifts]
    if clear:
        centres = sorted(centres, key=middle)[-2:]
    shrink = [np.arange(clear, s + 0.1, 1) if not fixed else [0] for s in slack]
    grid = [(*c, 0, a, b) for c in centres for a in shrink[0] for b in shrink[1]]
    ranked = sorted(grid, key=lambda p: -score(p, 1.5, photo.near_white))[:2]
    found = [
        minimize(
            lambda p: -score(p) + 99 * (not fixed and min(p[3:]) < clear),
            first,
            method="Nelder-Mead",
            options={
                "initial_simplex": np.vstack([first, first + np.diag([0.6] * 5)]),
                "maxiter": 220,
                "xatol": 0.02,
            },
        )
        for first in map(np.array, ranked)
    ]
    best = min(found, key=lambda f: f.fun)
    p = best.x
    site = x + p[0], z + p[1], angle + p[2] / 50
    size = fixed or (length - p[3], width - p[4])
    beside = np.mean([score(p + [d, e, 0, 0, 0]) for d, e in [(2, 1), (-2, -1)]])
    return site, size, -best.fun - beside


def home_corner(polygon, backstops):
    """Where the two straight foul fences would meet, by the city's backstop."""
    ring = np.array(polygon.simplify(1.0).exterior.coords)
    sides = [(a, b) for a, b in zip(ring, ring[1:]) if math.dist(a, b) > 14]
    best = None
    for i, (a, b) in enumerate(sides):
        for c, d in sides[i + 1 :]:
            u, v = b - a, d - c
            cross = u[0] * v[1] - u[1] * v[0]
            turn = abs(cross) / np.hypot(*u) / np.hypot(*v)
            if turn < 0.9:
                continue
            w = c - a
            p = a + u * (w[0] * v[1] - w[1] * v[0]) / cross
            miss = min(math.dist(p, q) for q in backstops)
            if best is None or miss < best[0]:
                far = [max(e, key=lambda q: math.dist(p, q)) - p for e in [(a, b), (c, d)]]
                best = miss, p, *(f / np.hypot(*f) for f in far)
    return best


def fenced_diamond(photo, polygon, backstops, test=clay):
    """Home plate, foul lines and clay inside a fenced baseball field."""
    _, p, a, b = home_corner(polygon, backstops)
    middle = (a + b) / np.hypot(*(a + b))
    turn = math.atan2(-middle[1], middle[0])
    reach = polygon.length / 5

    def lines(d, sway, twist):
        site = *(p + middle * d + np.array([-middle[1], middle[0]]) * sway), turn + twist
        return site, place(site, dense(shapes.diamond(reach, 20)[0]))

    # Foul lines run on the clay, clear of the fence.
    clear = polygon.buffer(-2.6)

    def paint(points):
        inside = sh.contains_xy(clear, points[:, 0], points[:, 1])
        return (photo.sample(photo.white, points) * inside).mean()

    best = max(
        (
            (paint(lines(d, s, t)[1]), d, s, t)
            for d in np.arange(1, 17, 0.5)
            for s in np.arange(-4, 4.1, 0.5)
            for t in np.radians(np.arange(-6, 6.1, 1))
        )
    )
    site, _ = lines(*best[1:])
    hit, xs, ys, _ = photo.mask(polygon, test)
    inside = sh.contains_xy(polygon, xs, ys)
    far = sh.distance(polygon.exterior, sh.points(xs, ys))

    def infield(d, r, track):
        cx, cz = offset(site, d, 0)
        return inside & ((np.hypot(xs - cx, ys - cz) < r) | (far < track))

    def overlap(p):
        guess = infield(*p)
        return (guess & hit).sum() / max(1, (guess | hit).sum())

    d, r, track = max(
        (
            (d, r, w)
            for d in range(0, 30, 3)
            for r in range(14, 34, 2)
            for w in (0.5, 2, 3, 4, 5, 6)
        ),
        key=overlap,
    )
    ground = sh.union_all(
        [
            polygon.intersection(sh.Point(offset(site, d, 0)).buffer(r, 32)),
            polygon.difference(polygon.buffer(-track)) if track > 1 else sh.Polygon(),
        ]
    )
    second = d + r
    base = 27.43 if second > 46 else 21.3 if second > 34 else 18.29
    return site, base, ground, overlap((d, r, track))


def smooth(polygon, reach=2.2):
    return polygon.buffer(reach).buffer(-2 * reach).buffer(reach).simplify(0.12)


class Park:
    def __init__(self, photo):
        self.photo = photo
        self.surfaces = []
        self.lines = []
        self.fences = []
        self.items = {}
        self.report = []
        # Mown fields and winter rinks: x, z, angle, length and width.
        self.pitches = []
        self.winter = []

    def surface(self, kind, polygon):
        """Later surfaces lie on earlier ones, so each piece of ground is drawn once."""
        self.surfaces = [
            (k, g.difference(polygon)) for k, g in self.surfaces if not g.is_empty
        ]
        self.surfaces.append((kind, polygon))

    def paint(self, site, lines, width=0.1, color="white"):
        for line in lines:
            self.lines.append((color, width, place(site, line)))

    def add(self, kind, *values):
        self.items.setdefault(kind, []).append([round(float(v), 3) for v in values])

    def fence(self, kind, height, points):
        self.fences.append((kind, height, np.asarray(points, float)))


def local_elements(source, bounds):
    """OpenStreetMap features inside `bounds`, in district metres."""
    to_metres = Transformer.from_crs(4326, 2950, always_xy=True)
    x0, z0, x1, z1 = bounds
    seen = set()
    for e in json.loads(source.read_text())["elements"]:
        key = e["type"], e["id"]
        points = e.get("geometry") or ([e] if "lon" in e else [])
        if key in seen or not points or "tags" not in e:
            continue
        seen.add(key)
        east, north = to_metres.transform(
            [p["lon"] for p in points], [p["lat"] for p in points]
        )
        p = np.stack([np.array(east) - E, N - np.array(north)], 1)
        x, z = p.mean(0)
        if x0 < x < x1 and z0 < z < z1:
            yield e["tags"], p


def triangles(polygon):
    """Split a surface along the terrain's own triangles, so it lies flat on them."""
    x0, z0, x1, z1 = polygon.bounds
    out = []
    sh.prepare(polygon)
    for i in range(math.floor(x0 / CELL), math.ceil(x1 / CELL)):
        for j in range(math.floor(z0 / CELL), math.ceil(z1 / CELL)):
            a, b, c, d = (
                (i * CELL, j * CELL),
                ((i + 1) * CELL, j * CELL),
                (i * CELL, (j + 1) * CELL),
                ((i + 1) * CELL, (j + 1) * CELL),
            )
            for tile in ([a, c, b], [b, c, d]):
                tile = sh.Polygon(tile)
                if not polygon.intersects(tile):
                    continue
                for part in sh.get_parts(polygon.intersection(tile)):
                    if part.geom_type != "Polygon" or part.area < 0.01:
                        continue
                    for t in sh.get_parts(sh.constrained_delaunay_triangles(part)):
                        ring = np.array(sh.orient_polygons(t).exterior.coords)[:3]
                        out.extend(np.round(ring * 100).astype(int).ravel().tolist())
    return out


PATHS = {"footway": 2.4, "path": 1.6, "cycleway": 3, "service": 5, "pedestrian": 4}
GROUND = {
    "concrete": "concrete",
    "paving_stones": "concrete",
    "fine_gravel": "gravel",
    "gravel": "gravel",
    "unpaved": "gravel",
    "ground": "gravel",
    "dirt": "gravel",
}
COURTS = {
    "tennis": (shapes.tennis, dict(fixed=(23.77, 10.97))),
    "basketball": (shapes.basketball, dict(slack=(3, 1.5))),
    "soccer": (shapes.soccer, dict(slack=(36, 20), clear=3.4)),
}


def rings(polygon):
    return [
        np.round(np.array(r.coords)[:-1], 2).tolist()
        for r in [polygon.exterior, *polygon.interiors]
    ]


def facing(polygon, target):
    """A stand's place, turned so its lowest row looks at the field."""
    (x, z, angle), length, depth = frame(polygon)
    ahead = offset((x, z, angle), 0, 1)
    toward = (ahead[0] - x) * (target[0] - x) + (ahead[1] - z) * (target[1] - z)
    return x, z, angle if toward > 0 else angle + math.pi, length, depth


def soccer_field(park, polygon, fence, spare):
    site, size, contrast = fit(park.photo, polygon, shapes.soccer, **COURTS["soccer"][1])
    park.report.append(("soccer", *np.round(size, 1), round(contrast, 1)))
    park.paint(site, shapes.soccer(*size), 0.11)
    if not fence:
        park.pitches.append([*np.round(site, 3).tolist(), *np.round(size, 1).tolist()])
    for side in (-1, 1):
        x, z = offset(site, side * size[0] / 2, 0)
        park.add("goal", x, z, site[2] + (math.pi if side > 0 else 0), 7.32, 2.44)
    # The city lists the portable goals too, which wait beside the field.
    for p in spare:
        gap = np.array(p) - site[:2]
        c, s = math.cos(site[2]), math.sin(site[2])
        u, v = c * gap[0] - s * gap[1], s * gap[0] + c * gap[1]
        if abs(v) > size[1] / 2 - 6 and abs(u) < size[0] / 2 - 4:
            park.add("goal", *p, site[2] + math.copysign(math.pi / 2, v), 5, 2)
    if fence:
        park.fence("mesh", 2.4, polygon.exterior.coords)
    return site, size


def court(park, polygon, sport):
    template, options = COURTS[sport]
    site, size, contrast = fit(park.photo, polygon, template, **options)
    park.report.append((sport, *np.round(size, 1), round(contrast, 1)))
    floor = sh.Polygon(place(site, shapes.box(-size[0] / 2, -size[1] / 2, size[0] / 2, size[1] / 2)))
    if sport == "tennis":
        park.surface("green court", polygon.union(floor.buffer(1.5, join_style="mitre")))
        park.surface("blue court", floor.buffer(0.12, join_style="mitre"))
        park.add("net", *site, size[1] + 1.8, 0.95)
    else:
        park.surface("red court", polygon.buffer(1.9, join_style="mitre"))
        park.surface("slate court", floor)
        for side in (-1, 1):
            end = side * size[0] / 2
            key = shapes.box(end, -2.45, end - side * 5.8, 2.45)
            park.surface("red court", sh.Polygon(place(site, key)))
            park.add("hoop", *offset(site, end + side * 0.4, 0), site[2] + (math.pi if side > 0 else 0))
        park.surface("red court", sh.Point(site[:2]).buffer(1.8))
    park.paint(site, template(*size), 0.06)


def foul_line(polygon, site, side):
    """How far a foul line runs from home plate before it meets the fence."""
    # Long enough to cross the fence of the largest field.
    reach = polygon.length * math.sqrt(0.5)
    ray = sh.LineString([site[:2], offset(site, reach, side * reach)])
    hit = ray.intersection(polygon.exterior)
    return max((sh.Point(site[:2]).distance(g) for g in sh.get_parts(hit) if not g.is_empty), default=60) - 0.5


def ballfield(park, polygon, backstops, kind="clay", test=clay):
    site, base, ground, agreement = fenced_diamond(park.photo, polygon, backstops, test)
    park.report.append(("baseball", base, round(agreement, 2)))
    park.surface(kind, ground)
    home = sh.Point(site[:2])
    ring = polygon.exterior
    behind = ring.intersection(home.buffer(13))
    sides = ring.difference(home.buffer(13))
    for part in sh.get_parts(sh.line_merge(behind)):
        park.fence("backstop", 6.5, part.coords)
    for part in sh.get_parts(sh.line_merge(sides)):
        near = part.intersection(home.buffer(34))
        for piece in sh.get_parts(sh.line_merge(near)):
            if piece.length > 1:
                park.fence("mesh", 3, piece.coords)
        for piece in sh.get_parts(sh.line_merge(part.difference(home.buffer(34)))):
            if piece.length > 1:
                park.fence("mesh", 1.6, piece.coords)
    for side in (-1, 1):
        far = foul_line(polygon, site, side)
        k = math.sqrt(0.5)
        park.paint(site, [[(1.6, side * 1.6), (far * k, side * far * k)]], 0.1)
        park.add("pole", *offset(site, far * k, side * far * k))
        # Players' benches stand against the fence beside each base line.
        near = offset(site, 11 * k, side * 11 * k)
        spot = ring.interpolate(ring.project(sh.Point(near)))
        inward = np.array(near) - np.array([spot.x, spot.y])
        inward /= np.hypot(*inward)
        run = site[2] - side * math.pi / 4
        park.add("bench", spot.x + inward[0] * 0.9, spot.y + inward[1] * 0.9, run, 5)
    _, bases, boxes = shapes.diamond(60, base)
    park.paint(site, boxes, 0.06)
    for b in bases:
        park.paint(site, [b], 0.14)


def sand_diamond(park, point, backstops):
    """An unfenced infield, whose outline the photograph shows against the lawn."""
    area = sh.Point(point).buffer(24)
    *_, found = park.photo.mask(area, sand)
    if not found:
        return False
    ground = smooth(found[0])
    middle = np.array(ground.centroid.coords[0])
    stop = min(backstops, key=lambda q: math.dist(q, middle))
    out = middle - stop
    turn = math.atan2(-out[1], out[0])
    x, z = np.array(stop) + out / np.hypot(*out) * 4.5
    park.surface("sand", ground)
    site = x, z, turn
    foul, bases, _ = shapes.diamond(48, 18.29)
    park.paint(site, foul, 0.08)
    for b in bases:
        park.paint(site, [b], 0.14)
    screen = [offset((*stop, turn), u, v) for u, v in [(4, -6), (0, -2.6), (0, 2.6), (4, 6)]]
    park.fence("backstop", 4, screen)
    park.report.append(("sand diamond", round(ground.area)))
    return True


def hockey(park, polygon):
    site, length, width = frame(polygon)
    park.surface("rink", polygon)
    park.fence("board", 1.07, polygon.exterior.coords)
    park.paint(site, shapes.rink(length, width), 0.1)
    for side in (-1, 1):
        x, z = offset(site, side * (length / 2 - 3.4), 0)
        park.add("goal", x, z, site[2] + (math.pi if side > 0 else 0), 1.83, 1.22)


def inferred_masts(polygon, count):
    (x, z, angle), length, width = frame(polygon)
    along = [-0.36, 0.36] if count == 4 else [-0.4, 0, 0.4]
    return [
        (*offset((x, z, angle), a * length, side * (width / 2 + 1.5)), angle + math.pi / 2)
        for a in along
        for side in (-1, 1)
    ]


def landmark_ground():
    """The hand-made stadium's walls, the ground it digs away, its paved yard and small roofs it replaces."""
    plan = json.loads(STADIUM.read_text())
    u, v, r = plan["round"]
    dug = sh.union_all([*(sh.box(*b) for b in plan["sunk"]), sh.Point(u, v).buffer(r, 32)])
    walls = sh.union_all([dug, *map(sh.Polygon, plan["closed"])])
    yard = sh.Polygon(plan["closed"][0]).buffer(9)
    walls, dug, yard = (sh.transform(g, lambda p: place(plan["site"], p)) for g in (walls, dug, yard))
    return walls, dug, yard, plan["replaced"]


def compile_park(name, bounds, photo, facilities, roofs):
    from neighbourhood.park_grounds import lamps, rounded

    park = Park(photo)
    features = list(local_elements(WORK / "osm.json", bounds))
    border = max(
        (sh.Polygon(p) for t, p in features if t.get("leisure") == "park" and t.get("name") == name),
        key=lambda g: g.area,
    )
    # A stadium leased inside the park is mapped as its own piece of land.
    leased = [
        sh.Polygon(p)
        for t, p in features
        if t.get("leisure") in ("stadium", "sports_centre")
        and len(p) > 3
        and np.allclose(p[0], p[-1])
        and sh.Polygon(p).distance(border) < 10
    ]
    near = sh.union_all([border, *leased]).buffer(4)
    shapes_of = [
        (t, p, sh.Polygon(p) if len(p) > 3 and np.allclose(p[0], p[-1]) else None)
        for t, p in features
        if near.contains(sh.Point(p.mean(0)))
    ]
    listed = json.loads((WORK / "sports.json").read_text())["features"]
    to_metres = Transformer.from_crs(4326, 2950, always_xy=True)
    plays = []
    for f in listed:
        if f["geometry"]:
            e, n = to_metres.transform(*f["geometry"]["coordinates"][:2])
            if near.contains(sh.Point(e - E, N - n)):
                plays.append((f["properties"]["NOM"], (e - E, N - n)))
    backstops = facilities["BSB"]

    known = json.loads(gzip.decompress((OUT.parent / "district.bin").read_bytes()))
    streets = sh.union_all(
        [
            sh.Polygon(r[0], r[1:]).buffer(0.05)
            for k in ("road", "walk", "junction")
            for r in known[k]
        ]
    )
    # The base map draws the older paths' true edges.
    drawn = sh.make_valid(
        sh.Polygon(known["jarry"]["paths"][0], known["jarry"]["paths"][1:])
    ).simplify(0.12)
    water = sh.Polygon(known["jarry"]["pond"][0], known["jarry"]["pond"][1:])
    arena, dug, yard, replaced = landmark_ground()
    homes = [sh.Polygon(r["rings"][0]) for r in known["buildings"] if near.intersects(sh.Point(r["center"]))]
    built = sh.union_all([g for g in homes if arena.intersection(g).area < 0.5 * g.area])
    pitches = [(t, p, g) for t, p, g in shapes_of if g and t.get("leisure") == "pitch"]
    fenced = [g for t, _, g in pitches if t.get("sport") in ("baseball", "tennis", "roller_hockey", "basketball", "soccer")]
    taken = sh.union_all([streets, water, built, *[g.buffer(0.3) for g in fenced]])

    walks = {}
    for t, p, g in shapes_of:
        kind = GROUND.get(t.get("surface"), "asphalt")
        if t.get("amenity") == "parking" and g:
            walks.setdefault(kind, []).append(g)
        elif t.get("leisure") == "stadium" and g:
            walks.setdefault("asphalt", []).append(g)
        elif t.get("highway") in PATHS and t.get("surface") not in ("grass", "tartan", "dirt"):
            if t.get("area") == "yes" and g:
                walks.setdefault(kind, []).append(g)
            elif t.get("footway") not in ("sidewalk", "crossing"):
                width = measure(t.get("width")) or PATHS[t["highway"]]
                walks.setdefault(kind, []).append(sh.LineString(rounded(p)).buffer(width / 2, 6))
    # A path keeps its drawn edge and takes the material that the map gives its middle.
    lit = []
    drawn = sh.union_all([drawn, yard]).difference(taken).buffer(-0.4, 2).buffer(0.4, 2)
    concrete = sh.union_all(walks.get("concrete", [])).buffer(2.2)
    park.surface("asphalt", drawn.difference(concrete))
    park.surface("concrete", drawn.intersection(concrete))
    for t, p, _ in shapes_of:
        if t.get("highway") in PATHS and t.get("lit") == "yes" and t.get("footway") not in ("sidewalk", "crossing"):
            lit.append(rounded(p))
    # Ground whose surface the map records keeps it.
    mapped = sh.union_all(
        [
            g.buffer(3)
            for t, _, g in shapes_of
            if g is not None and (t.get("amenity") == "parking" or t.get("sport") == "swimming")
        ]
        + [g.buffer(4) for g in fenced]
    )
    venue = sh.union_all(
        [g for t, _, g in shapes_of if g is not None and t.get("leisure") in ("stadium", "sports_centre")]
    )
    pools = sh.union_all([g for t, _, g in shapes_of if g is not None and t.get("sport") == "swimming"])
    around = venue.buffer(48)
    traced = area.hand("park_traced.json", {})
    outside = traced["stadium"]
    found = plazas(photo, near).difference(mapped).intersection(near).difference(sh.box(*outside["settled"]))
    walks.setdefault("asphalt", []).extend(g for g in sh.get_parts(found) if g.area > 200)
    for kind in ("gravel", "asphalt", "concrete"):
        if kind in walks:
            ground = sh.union_all(walks[kind]).intersection(near.union(around)).difference(taken)
            # What remains beside a drawn path is the same path, mapped a little to the side.
            ground = ground.difference(drawn.buffer(0.9)).buffer(-0.75, 2).buffer(1.75, 3)
            ground = sh.union_all([g for g in sh.get_parts(ground) if g.area > 18])
            park.surface(kind, ground.intersection(near.union(around)).difference(sh.union_all([drawn, taken])).simplify(0.06))
    # Around the stadium the edges of paving and lawns are straight, and drawn by hand.
    whole = sh.union_all([sh.Polygon(p) for p in outside["paved"]]).difference(taken).difference(pools)
    beds = sh.union_all([sh.Polygon(p) for p in outside["lawns"]])
    park.surface("asphalt", sh.make_valid(whole))
    park.surface("concrete", sh.Polygon(outside["terrace"]).difference(taken))
    park.surfaces = [(k, g.difference(beds)) for k, g in park.surfaces]
    for line in outside["kerbs"]:
        park.fence("kerb", 0.13, line)
    for kind, *site in outside["items"]:
        park.add(kind, *site)

    masts = [tuple(p[0]) for t, p, _ in shapes_of if t.get("man_made") == "mast"]
    lights = [(x, z, 0) for x, z in masts]
    for t, p, g in sorted(pitches, key=lambda r: -r[2].area):
        sport = t["sport"] if "sport" in t else ""
        middle = g.centroid.coords[0]
        if sport == "soccer":
            turf = t.get("surface") == "artificial_turf"
            if turf:
                park.surface("turf", g)
            goals = [q for q in facilities["SOC"] if g.buffer(4).contains(sh.Point(q))]
            soccer_field(park, g, turf, goals)
            if t.get("lit") == "yes":
                lights += inferred_masts(g, 6)
        elif sport == "baseball":
            ballfield(park, g, backstops)
        elif sport == "tennis":
            # The stadium draws its own two courts, and the fences and lights of the others.
            if not arena.contains(g):
                court(park, g, sport)
        elif sport == "basketball":
            park.fence("mesh", 2.4, g.buffer(1.8, join_style="mitre").exterior.coords)
            if t.get("lit") == "yes":
                lights += inferred_masts(g, 4)
            court(park, g, sport)
        elif sport == "roller_hockey":
            hockey(park, g)
            lights += inferred_masts(g, 4)
        elif sport == "cricket":
            site, length, width = frame(g)
            strip = shapes.box(-15, -1.5, 15, 1.5)
            park.surface("cricket mat", sh.Polygon(place(site, strip)))
            for side in (-1, 1):
                park.paint(site, [[(side * 10, -1.4), (side * 10, 1.4)], [(side * 8.8, -1.4), (side * 8.8, 1.4)]], 0.05)
                park.add("wicket", *offset(site, side * 10.06, 0), site[2])
        elif sport in ("boules", "beachvolleyball"):
            # An outline without a facility on the city's list has gone.
            if not any(math.dist(middle, q) < 26 for _, q in plays):
                continue
            park.surface("concrete", g.buffer(0.35, join_style="mitre"))
            park.surface("sand", g)
            if sport == "beachvolleyball":
                for x, z in facilities["VOL"]:
                    if g.buffer(3).contains(sh.Point(x, z)):
                        (_, _, angle), _, width = frame(g)
                        park.add("net", x, z, angle, min(width, 9.5), 2.4)
        elif sport == "batting_cage":
            park.surface("clay", g)
            park.fence("mesh", 3.6, g.exterior.coords)
            park.add("cage", *frame(g)[0], *frame(g)[1:])
    for title, point in plays:
        if title == "Balle" and not any(g.contains(sh.Point(point)) for _, _, g in pitches):
            sand_diamond(park, point, backstops)

    for t, p, g in shapes_of:
        leisure = t.get("leisure")
        if g is None or leisure not in ("playground", "swimming_pool", "bleachers", "sports_centre"):
            continue
        if leisure == "playground":
            park.surface("concrete", g.buffer(0.25, join_style="mitre"))
            park.surface("chips", g)
        elif leisure == "sports_centre" and t.get("sport") == "swimming" and g.area > 600:
            # The fence also takes in some lawn, which the photograph tells apart.
            *_, deck = photo.mask(g.difference(built), paving)
            edges = [
                q.buffer(2.6, join_style="mitre")
                for k, _, q in shapes_of
                if q is not None and k.get("leisure") == "swimming_pool" and q.intersects(g)
            ]
            decks = sh.union_all([*[smooth(d, 1) for d in deck[:3]], *edges])
            park.surface("concrete", decks.buffer(2).buffer(-3).buffer(1).intersection(g).difference(built))
            park.fence("picket", 1.8, g.exterior.coords)
        elif leisure == "bleachers":
            sport, target = min(((k.get("sport"), q) for k, _, q in pitches), key=lambda r: r[1].distance(g))
            if sport != "tennis":
                park.add("stand", *facing(g, target.centroid.coords[0]))
    for t, p, g in shapes_of:
        if g is not None and t.get("leisure") == "swimming_pool":
            park.surface("concrete", g.buffer(0.35, join_style="mitre"))
            park.surface("pool", g)
        if t.get("barrier") == "fence" and not any(
            f.buffer(3).contains(sh.LineString(p)) or f.exterior.distance(sh.LineString(p).centroid) < 2 for f in fenced
        ):
            line = sh.LineString(p).difference(built.buffer(0.3))
            line = line.intersection(near).difference(sh.union_all(fenced).buffer(1))
            for piece in sh.get_parts(sh.line_merge(line)):
                if piece.length > 2:
                    park.fence("mesh", 1.2, piece.coords)
        if t.get("leisure") == "dog_park":
            park.fence("mesh", 1.2, p)

    standing = sh.union_all([taken, venue, *[g for _, _, g in pitches]])
    posts = []
    for line in lit:
        lamps(park, line, posts)
    park.items["lamp"] = [q for q in park.items.get("lamp", []) if not standing.contains(sh.Point(q[:2]))]

    for kind, ring in traced["surfaces"]:
        park.surface(kind, sh.Polygon(ring))
    for h, line in traced["walls"]:
        park.fence("wall", h, line)
    for disk in traced["disks"]:
        park.add("disk", *disk)
    for kind, *rest in [*traced["ramps"], *traced["play"]]:
        park.add(kind, *rest)

    clear = sh.union_all([g for _, _, g in pitches])
    for x, z, angle in lights:
        # Only places kept free by the fields and courts themselves.
        if (x, z) in masts or not clear.buffer(-0.5).contains(sh.Point(x, z)):
            park.add("mast", x, z, angle, 17 if (x, z) in masts else 14)

    shelters = []
    for t, p, g in shapes_of:
        if g is not None and t.get("amenity") == "shelter" and g.area > 9:
            roof = min(known["buildings"], key=lambda r: math.dist(r["center"], g.centroid.coords[0]))
            if math.dist(roof["center"], g.centroid.coords[0]) < 6:
                shelters.append((roof["id"], roof["h"], roof["color"], rings(g)[0]))
    inside = [
        r["id"]
        for r in known["buildings"]
        if arena.intersection(sh.Polygon(r["rings"][0])).area > 0.5 * sh.Polygon(r["rings"][0]).area
    ]
    park.surfaces = [(k, g.difference(dug)) for k, g in park.surfaces]
    return park, shelters, arena, sorted({*replaced, *inside, *(s[0] for s in shelters)})


def build():
    from neighbourhood.park_grounds import PHOTO, compile_grounds

    facilities = {}
    for point, _, kind, active in layer("park_furniture", "Element", "Actif"):
        if active == "O":
            facilities.setdefault(kind, []).append((point.x - E, N - point.y))
    traced = area.hand("park_traced.json", {})
    if traced:
        # A large park that somebody also drew by hand.
        bounds = (-1010, 650, -10, 1500)
        photo = Aerial(cv.cvtColor(cv.imread(str(WORK / "aerial.png")), cv.COLOR_BGR2RGB), bounds[:2])
        park, shelters, arena, replaced = compile_park("Parc Jarry", bounds, photo, facilities, None)
    else:
        park, shelters, arena, replaced = Park(None), [], sh.Polygon(), []
    known = json.loads(gzip.decompress((OUT.parent / "district.bin").read_bytes()))
    with rasterio.open(PHOTO) as source:
        others, features = compile_grounds(park, known, source)
    ponds = []
    if area.SLUG == "le-plateau-mont-royal-1":
        from neighbourhood import la_fontaine

        ponds, levels, roofs = la_fontaine.draw(park, known, features)
        replaced.extend(roofs)
    shelters += others
    replaced = sorted({*replaced, *(s[0] for s in others)})
    merged = {}
    for kind, g in park.surfaces:
        merged.setdefault(kind, []).append(g)
    record = {
        "surfaces": {k: [t for g in sh.get_parts(sh.union_all(v)) if g.geom_type == "Polygon" for t in triangles(g)] for k, v in merged.items()},
        "outlines": {k: [rings(g) for g in sh.get_parts(sh.union_all(v).simplify(0.1)) if g.geom_type == "Polygon" and g.area > 1] for k, v in merged.items()},
        "lines": [[w, np.round(p, 2).ravel().tolist(), PAINTS.index(c)] for c, w, p in park.lines],
        "pitches": park.pitches,
        "winter": park.winter,
        "fences": [[k, h, np.round(p, 2).ravel().tolist()] for k, h, p in park.fences],
        "items": park.items,
        "shelters": shelters,
        "replaced": replaced,
        "shore": {"level": WATER, **{k: traced.get(k, []) for k in ("reeds", "stones")}},
    }
    if ponds:
        record["outlines"]["pond"] = ponds
        record["shore"]["levels"] = levels
    # No grass grows under the stadium either.
    record["outlines"]["arena"] = [rings(g) for g in sh.get_parts(arena.simplify(0.1)) if not g.is_empty]
    raw = json.dumps(record, separators=(",", ":"), allow_nan=False).encode()
    OUT.write_bytes(gzip.compress(raw, 9, mtime=0))
    for row in park.report:
        print(*row)
    print({k: len(v) // 6 for k, v in record["surfaces"].items()}, "triangles")
    print({k: len(v) for k, v in park.items.items()}, len(park.fences), "fences")
    print("shelters", [s[:3] for s in shelters], "replaced", replaced)
    print(len(OUT.read_bytes()) // 1000, "KB")


if __name__ == "__main__":
    build()
