"""Place cars, lamps, poles, signs, paint and covers on the streets of the district.

Usage: python -m neighbourhood.street_life FOLDER
FOLDER keeps the open data that `gather` fetches once: OpenStreetMap, the city's
hydrants, drains, manholes, lanes, green lanes and traffic lights.
All coordinates are district metres: x grows east, z grows south.
Afterwards, `node walking-signals.mjs` in street/ puts up the signals for people on foot.
"""

import gzip
import json
import math
from pathlib import Path
import sys

import numpy as np
import shapely as sh
import shapely.ops

from neighbourhood import area, clear_ways, cycle_lanes, hands, seam
from neighbourhood.area import E, N
from neighbourhood.measure import lanes as lane_count

PUBLIC = area.PUBLIC / "district"
DRIVEN = {"residential", "tertiary", "secondary", "primary", "unclassified", "living_street"}
# Length and width in metres, and share of the parked fleet.
MODELS = [
    ("hatch", 4.2, 1.77, 0.22),
    ("sedan", 4.62, 1.8, 0.25),
    ("crossover", 4.42, 1.83, 0.25),
    ("suv", 4.78, 1.92, 0.12),
    ("minivan", 5.12, 1.97, 0.05),
    ("pickup", 5.75, 2.0, 0.035),
    ("van", 5.9, 2.03, 0.025),
    ("citycar", 3.92, 1.76, 0.05),
]
# White, black, dark grey, silver, mid grey, blue, red, navy, green, beige, orange.
PAINTS = [0.27, 0.2, 0.13, 0.115, 0.09, 0.065, 0.06, 0.035, 0.012, 0.018, 0.005]


def noise(*key):
    """A repeatable number from 0 to 1 for a place."""
    n = 2166136261
    for k in key:
        for byte in str(k).encode():
            n = (n ^ byte) * 16777619 & 0xFFFFFFFF
    n ^= n >> 15
    n = n * 2246822519 & 0xFFFFFFFF
    n ^= n >> 13
    return n / 2**32


def pick(shares, value):
    total = sum(shares) * value
    for i, share in enumerate(shares):
        total -= share
        if total < 0:
            return i
    return len(shares) - 1


def polygons(rows):
    shapes = [sh.Polygon(r[0], r[1:]) for r in rows]
    return [p if p.is_valid else p.buffer(0) for p in shapes]


class Line:
    """A street axis that can be read by distance along it."""

    def __init__(self, points):
        p = np.asarray(points, float)
        keep = np.r_[True, np.hypot(*np.diff(p, axis=0).T) > 0.01]
        self.points = p[keep]
        steps = np.hypot(*np.diff(self.points, axis=0).T)
        self.at = np.r_[0, np.cumsum(steps)]
        self.length = float(self.at[-1])

    def place(self, s):
        s = np.clip(np.asarray(s, float), 0, self.length)
        return np.stack([np.interp(s, self.at, self.points[:, i]) for i in (0, 1)], -1)

    def heading(self, s, reach=1.5):
        d = self.place(np.asarray(s) + reach) - self.place(np.asarray(s) - reach)
        return d / np.maximum(1e-9, np.linalg.norm(d, axis=-1, keepdims=True))

    def station(self, p):
        line = sh.LineString(self.points)
        q = sh.Point(p)
        return float(line.project(q)), float(line.distance(q))


def right_of(d):
    """The right-hand side of a direction, seen from above with north up."""
    d = np.asarray(d)
    return np.stack([-d[..., 1], d[..., 0]], -1)


def asphalt(street, paved):
    """Distance to the end of the roadway on the sides that have no sidewalk near: a boulevard's middle."""
    edges = {}
    for side in (1, -1):
        rays = sh.linestrings(np.stack([street.p, street.p + right_of(street.d) * side * 16], 1))
        found = street.roadside(rays, paved)
        if np.isfinite(found).mean() > 0.4 and np.nanmedian(found) < street.usual[side] - 3:
            edges[side] = float(np.nanmedian(found))
        # The kerb across both carriageways of a boulevard belongs to the other one.
        if street.oneway and (street.shares(side) or street.usual[side] > street.usual[-side] + 6):
            edges[side] = min(edges.get(side, 99), street.usual[-side])
        if street.shares(side):
            edges[side] = min(edges[side], float(np.median(street.apart[side])) / 2)
    return edges


class Sources:
    def __init__(self, folder):
        from pyproj import Transformer

        self.folder = folder
        self.transform = Transformer.from_crs(4326, 2950, always_xy=True).transform
        read = lambda n: json.loads(gzip.open(PUBLIC / f"{n}.bin").read())
        self.map, self.streets = read("district"), read("streets")
        self.edge = seam.local(seam.reach())
        # The same ground with 300 m around it, in metres and in degrees.
        x0, z0, x1, z1 = self.edge.bounds
        self.metres = E + x0 - 300, N - z1 - 300, E + x1 + 300, N - z0 + 300
        self.degrees = Transformer.from_crs(2950, 4326, always_xy=True).transform_bounds(*self.metres)
        self.osm = json.loads((folder / "osm.json").read_text())["elements"]
        self.foot = json.loads(
            (area.PARKS / "district-osm.json").read_text()
        )["elements"]

    def local(self, lon, lat):
        x, y = self.transform(lon, lat)
        return np.stack([*area.local(np.asarray(x), np.asarray(y))], -1)

    def track(self, way):
        g = way["geometry"]
        return self.local([p["lon"] for p in g], [p["lat"] for p in g])

    def city(self, name, metric=False):
        """Features in the district as (shape, properties)."""
        rows = []
        west, south, east, north = self.metres if metric else self.degrees
        for f in json.loads((self.folder / f"{name}.json").read_text())["features"]:
            if not f["geometry"]:
                continue
            # Most of the city lies elsewhere, and a look at the numbers of a point is enough to tell.
            if f["geometry"]["type"] == "Point":
                x, y = f["geometry"]["coordinates"][:2]
                if not (west < x < east and south < y < north):
                    continue
            g = sh.geometry.shape(f["geometry"])
            move = (
                (lambda c: np.c_[c[:, 0] - E, N - c[:, 1]])
                if metric
                else (lambda c: self.local(c[:, 0], c[:, 1]))
            )
            g = sh.transform(sh.force_2d(g), move)
            if g.intersects(self.edge):
                rows.append((g, f["properties"]))
        return rows

    def nodes(self, key, *values):
        return [
            (self.local(e["lon"], e["lat"]), e["tags"])
            for e in self.osm
            if e["type"] == "node"
            and e.get("tags", {}).get(key) in values
            and self.edge.contains(sh.Point(self.local(e["lon"], e["lat"])))
        ]


class Street:
    """One block of one street, from crossing to crossing, with its two kerbs."""

    step = 0.5

    def __init__(self, line, tags, key):
        self.line, self.tags, self.key = line, tags, key
        self.name = tags.get("name", "")
        self.oneway = int(tags.get("oneway") == "yes")
        self.main = tags["highway"] in ("primary", "secondary", "tertiary")
        self.s = np.arange(0, line.length + 1e-6, self.step)
        self.p = line.place(self.s)
        self.d = line.heading(self.s)
        self.kerb = {}
        self.usual = {}
        # Sides where the roadway ends without a sidewalk, as at the middle of a boulevard.
        self.medians = set()
        # How far away the axis of another carriageway lies, where one runs before the kerb of a side.
        self.apart = {side: np.full(len(self.s), np.inf) for side in (1, -1)}

    def measure(self, tree, walks, paved):
        for side in (1, -1):
            normal = right_of(self.d) * side
            rays = sh.linestrings(np.stack([self.p, self.p + normal * 16], 1))
            i, j = tree.query(rays, predicate="intersects")
            near = sh.distance(sh.points(self.p[i]), sh.intersection(rays[i], walks[j]))
            k = np.full(len(rays), np.nan)
            np.fmin.at(k, i, near)
            if np.isfinite(k).mean() < 0.3:
                edge = self.roadside(rays, paved)
                if np.isfinite(edge).mean() > 0.4 and np.nanmedian(edge) > 2:
                    k = np.fmin(k, edge)
                    self.medians.add(side)
            self.kerb[side] = k
            self.usual[side] = float(np.nanmedian(k)) if np.isfinite(k).any() else None

    def roadside(self, rays, paved):
        """How far the asphalt reaches along each ray, where it ends at all."""
        found = np.full(len(rays), np.nan)
        for n, part in enumerate(sh.intersection(rays, paved)):
            start = sh.Point(self.p[n])
            for g in sh.get_parts(part):
                if g.geom_type == "LineString" and g.distance(start) < 0.05 and g.length < 15.5:
                    found[n] = g.length
        return found

    def part(self, streets):
        """Finds where the kerb of a side belongs to a carriageway that runs along this one."""
        for other in streets:
            # A loop runs along itself, and its other arm is a carriageway like any other.
            line = sh.LineString(other.line.points)
            for side in (1, -1):
                k = np.nan_to_num(self.kerb[side], nan=self.usual[side] or 0)
                # From 2 m on, clear of the next block of the same street, which starts where this one ends.
                reach = right_of(self.d)[:, None] * side * np.stack([np.minimum(k, 2), k], 1)[..., None]
                rays = sh.linestrings(self.p[:, None] + reach)
                for n in np.flatnonzero(sh.intersects(rays, line)):
                    hit = sh.intersection(rays[n], line).centroid
                    if abs(np.dot(other.line.heading(float(line.project(hit))), self.d[n])) > 0.7:
                        self.apart[side][n] = min(self.apart[side][n], hit.distance(sh.Point(self.p[n])))

    def shares(self, side):
        """Whether the kerb of a one-way street on this side is that of the other carriageway."""
        return bool(self.oneway) and np.isfinite(self.apart[side]).mean() > 0.5

    def travel(self, side):
        """+1 when traffic beside this kerb follows the axis, -1 against it."""
        return self.oneway or side

    def at(self, s, side, offset):
        """A point `offset` metres into the road from the kerb, and the axis direction there."""
        i = min(len(self.s) - 1, int(round(s / self.step)))
        k = self.kerb[side][i]
        if not np.isfinite(k):
            k = self.usual[side]
        d = self.line.heading(s)
        return self.line.place(s) + right_of(d) * side * (k - offset), d


def along_traffic(way):
    """The way with its points in the order in which cars drive along them, where they may drive one way only."""
    if way["tags"].get("oneway") != "-1":
        return way
    other = {"left": "right", "right": "left", "forward": "backward", "backward": "forward"}
    tags = {":".join(other.get(w, w) for w in key.split(":")): value for key, value in way["tags"].items()}
    return way | {"nodes": way["nodes"][::-1], "track": way["track"][::-1], "tags": tags | {"oneway": "yes"}}


def blocks(ways):
    """Joins the ways of one street and cuts them where another street meets them."""
    names, degree = {}, {}
    for w in ways:
        ends = {w["nodes"][0], w["nodes"][-1]}
        for n in w["nodes"]:
            names.setdefault(n, set()).add(w["tags"].get("name", w["id"]))
            degree[n] = degree.get(n, 0) + (1 if n in ends else 2)
    cut = {n for n in names if len(names[n]) > 1 or degree[n] > 2}
    pieces = []
    for w in ways:
        run = [0]
        for i in range(1, len(w["nodes"])):
            run.append(i)
            if w["nodes"][i] in cut or i == len(w["nodes"]) - 1:
                pieces.append(([w["nodes"][k] for k in run], w["track"][run], w["tags"]))
                run = [i]
    # A way often ends in the middle of a block, where a tag changes.
    by_end = {}
    for k, (ids, _, tags) in enumerate(pieces):
        for n in (ids[0], ids[-1]):
            by_end.setdefault(n, []).append(k)
    done, joined = set(), []
    for k, piece in enumerate(pieces):
        if k in done:
            continue
        done.add(k)
        ids, track, tags = list(piece[0]), piece[1], piece[2]
        for front in (False, True):
            while True:
                n = ids[0] if front else ids[-1]
                follow = [q for q in by_end[n] if q not in done]
                if n in cut or not follow:
                    break
                other, more, extra = pieces[follow[0]]
                if extra.get("name") != tags.get("name") or extra.get("oneway") != tags.get("oneway"):
                    break
                done.add(follow[0])
                if (other[0] == n) == front:
                    if extra.get("oneway") == "yes":
                        break
                    other, more = other[::-1], more[::-1]
                if front:
                    ids, track = list(other[:-1]) + ids, np.r_[more[:-1], track]
                else:
                    ids, track = ids + list(other[1:]), np.r_[track, more[1:]]
        joined.append((ids, track, tags))
    return joined, cut


def spans(mask, step):
    """Start and end distances of the runs of true values."""
    edges = np.flatnonzero(np.diff(np.r_[False, mask, False].astype(int)))
    return [(a * step, (b - 1) * step) for a, b in edges.reshape(-1, 2) if b - a > 1]


def parking(street, blocked, beside=None):
    """Where the law lets cars stand: per side, spans along the axis and distance from the kerb.

    `beside` gives that distance for each side where cars stand along a cycle lane.
    """
    found = {}
    usual = [street.usual[s] for s in (1, -1)]
    if None in usual:
        return found
    width = sum(usual)
    sides = (1, -1)
    if width < 5.6:
        return found
    if beside is not None:
        sides = tuple(beside)
    elif width < 7.7:
        sides = (1,) if noise(street.name, "side") < 0.5 else (-1,)
    for side in sides:
        if side in street.medians:
            continue
        k = street.kerb[side]
        ok = np.isfinite(k) & (np.abs(np.nan_to_num(k) - usual[0 if side == 1 else 1]) < 0.55) & np.isinf(street.apart[side])
        # A parking spot keeps five metres from a corner, less from a lane or a planted bulge.
        clear = np.zeros(len(ok), bool)
        for a, b in spans(ok, street.step):
            corner = [5.0 if a < 18 else 1.6, 5.0 if b > street.line.length - 18 else 1.6]
            clear |= (street.s >= a + corner[0]) & (street.s <= b - corner[1])
        for a, b in blocked[side]:
            clear &= ~((street.s > a) & (street.s < b))
        found[side] = (spans(clear, street.step), (beside or {}).get(side, 0.0))
    return found


def bearing(d):
    """Rotation about the vertical that turns a model facing +x to face `d`."""
    return math.atan2(-d[1], d[0])


def park(street, places):
    cars = []
    fill = 0.62 + 0.22 * noise(street.key, "fill")
    if street.main:
        fill -= 0.1
    for side, (runs, shift) in places.items():
        for a, b in runs:
            s = a + 0.4 * noise(street.key, side, a)
            n = 0
            while True:
                n += 1
                key = (street.key, side, a, n)
                model = pick([m[3] for m in MODELS], noise(*key, "model"))
                length, wide = MODELS[model][1:3]
                if s + length > b:
                    # A small car takes the last gap.
                    model = 7 if s + MODELS[7][1] <= b else -1
                    if model < 0:
                        break
                    length, wide = MODELS[model][1:3]
                if noise(*key, "empty") > fill:
                    s += 5.2
                    continue
                gap = 0.18 + 0.22 * noise(*key, "gap")
                p, d = street.at(s + length / 2, side, shift + gap + wide / 2)
                face = d * street.travel(side)
                turn = math.radians(2.6 * (noise(*key, "turn") - 0.5))
                cars.append((*p, bearing(face) + turn, model, pick(PAINTS, noise(*key, "paint")), 0))
                s += length + 0.45 + 1.1 * noise(*key, "space") ** 2
    return cars


def one_way_lanes(right, left, main):
    """Middles of the lanes of a one-way street, clear of the cars parked along it."""
    a, b = max(-1.8, 3.3 - left), min(1.8, right - 3.3)
    if not main:
        return [0.0]
    return [a, b] if b - a > 2.8 else [(a + b) / 2]


def driving(street, stops, middles=None):
    """Cars waiting at a stop line, and a few on the way. `middles` are those of the lanes, right of the axis."""
    cars = []
    for side in (1, -1):
        way = side if not street.oneway else street.oneway
        if street.oneway and side == -1:
            continue
        key = (street.key, side, "drive")
        half = street.usual[side]
        if half is None or street.line.length < 45:
            continue
        lane = 0.0
        if not street.oneway:
            lane = 1.75 if half < 7 else 1.9
        end = street.line.length if way > 0 else 0
        s, busy = None, 0.5 if street.main else 0.09
        if way in stops:
            if noise(*key, "queue") < busy:
                s = stops[way]
                waiting = 1 + int(noise(*key, "n") * (4 if street.main else 1))
            else:
                waiting = 0
        else:
            waiting = 0
        spots = [s - way * (2.9 + 6.6 * i + noise(*key, i) * 0.9) for i in range(waiting)] if waiting else []
        every = 85 if street.main else 520
        t = noise(*key, "first") * every + 25
        while t < street.line.length - 45:
            spots.append(t if way > 0 else street.line.length - t)
            t += every * (0.5 + noise(*key, t))
        for i, t in enumerate(spots):
            if not 8 < t < street.line.length - 8:
                continue
            if any(abs(t - u) < 6.5 for u in spots[:i]):
                continue
            model = pick([m[3] for m in MODELS], noise(*key, i, "model"))
            d = street.line.heading(t)
            aside = lane
            if street.oneway:
                lanes = middles or one_way_lanes(street.usual[1], street.usual[-1], street.main)
                aside = lanes[i % len(lanes)]
            elif middles:
                aside = side * middles[-1 if side == 1 else 0]
            p = street.line.place(t) + right_of(d) * side * aside
            cars.append((*p, bearing(d * way), model, pick(PAINTS, noise(*key, i, "paint")), 1))
    return cars


def rectangle(p, angle, length, width):
    c, s = math.cos(angle), -math.sin(angle)
    u, v = np.array([c, s]) * length / 2, np.array([-s, c]) * width / 2
    return sh.Polygon([p + u + v, p + u - v, p - u - v, p - u + v])


def lot(area, solid, trees, key):
    """Rows of stalls on both sides of each aisle, along the longest edge."""
    box = sh.minimum_rotated_rectangle(area)
    if box.geom_type != "Polygon":
        return [], []
    c = np.array(box.exterior.coords)
    e = np.diff(c, axis=0)[:2]
    size = np.hypot(*e.T)
    i = int(np.argmax(size))
    u, v = e[i] / size[i], e[1 - i] / size[1 - i]
    long, wide = size[i], size[1 - i]
    rows = []
    if wide < 5:
        return [], []
    if wide < 10.5:
        rows = [(2.65, 1)]
    else:
        n = max(1, int(wide // 16.2))
        for k in range(n):
            mid = wide * (k + 0.5) / n
            rows += [(mid - 5.9, 1), (mid + 5.9, -1)]
    cars, lines = [], []
    inner = area.buffer(-0.15)
    for r, (off, face) in enumerate(rows):
        for m in range(int(long // 2.65)):
            p = c[0] + u * (m + 0.5) * 2.65 + v * off
            stall = rectangle(p, bearing(v), 5.2, 2.6)
            if not inner.contains(stall):
                continue
            if len(solid.query(stall, predicate="intersects")):
                continue
            if len(trees.query(stall.buffer(0.3), predicate="intersects")):
                continue
            for q in (p - u * 1.325, p + u * 1.325):
                lines.append((*(q - v * 2.5), *(q + v * 2.5)))
            if noise(key, r, m) < 0.52:
                model = pick([x[3] for x in MODELS], noise(key, r, m, "model"))
                out = face if noise(key, r, m, "way") < 0.72 else -face
                p = p + v * (noise(key, r, m, "in") - 0.5) * 0.5
                turn = math.radians(3 * (noise(key, r, m, "turn") - 0.5))
                cars.append((*p, bearing(-v * out) + turn, model, pick(PAINTS, noise(key, r, m, "paint")), 0))
    return cars, sorted(set(tuple(round(float(x), 2) for x in l) for l in lines))


r2 = lambda *p: [round(float(v), 2) for v in p]


def islands(src):
    """What stands in the holes of the roadway: kerbed islands, or nothing at all.

    The summer photo of the city tells grass and concrete from plain asphalt.
    """
    import rasterio
    from rasterio.features import geometry_mask
    from rasterio.windows import from_bounds

    shapes = lambda rows: sh.union_all([sh.Polygon(r[0], r[1:]).buffer(0) for r in rows])
    road = shapes(src.map["road"] + src.map["junction"]).buffer(0.02)
    walk = shapes(src.map["walk"]).buffer(0.05)
    around_road = road.buffer(0.15)
    kerbed, bare = [], []
    with rasterio.open(src.folder / "district.tif") as photo:
        def tones(shape):
            x0, z0, x1, z1 = shape.bounds
            box = (E + x0, N - z1, E + x1, N - z0)
            window = from_bounds(*box, photo.transform).round_offsets().round_lengths(op="ceil")
            image = photo.read(window=window, indexes=[1, 2, 3]).astype(float)
            flat = sh.transform(shape, lambda p: np.stack([E + p[:, 0], N - p[:, 1]], -1))
            inside = ~geometry_mask([flat], image.shape[1:], photo.window_transform(window))
            return image[:, inside] if inside.sum() > 6 else None

        for hole in (sh.Polygon(h) for g in sh.get_parts(road) for h in g.interiors):
            for part in sh.get_parts(hole.difference(walk)):
                if part.geom_type != "Polygon" or not 0.02 < part.area < 600:
                    continue
                ring = [r2(*c) for c in sh.get_coordinates(part.simplify(0.06).exterior)[:-1]]
                if len(ring) < 3:
                    continue
                wide = 2 * sh.maximum_inscribed_circle(part).length
                beside = part.exterior.intersection(around_road).length / part.exterior.length
                if beside < 0.7 or part.area < 0.3:
                    # A sliver between the roadway and a kerb is asphalt too.
                    if wide < 1 and beside > 0.25:
                        bare.append([ring])
                    continue
                inner = tones(part.buffer(-0.25)) if wide >= 1 else None
                around = tones(part.buffer(2.5).difference(part.buffer(0.6)).intersection(road))
                if inner is None or around is None:
                    bare.append([ring])
                    continue
                # Shares of the light, so that shade does not hide the grass.
                tint = lambda c: np.median((c[1] * 1.04 - c[[0, 2]].mean(0)) / c.mean(0))
                green = tint(inner) - tint(around)
                bright = np.median(inner.mean(0)) / np.median(around.mean(0))
                # A narrow strip that looks green lies under the crown of a tree.
                if green > 0.03 and wide > 1.95:
                    grass = sh.get_parts(part.buffer(-0.9 if wide > 3.2 else -0.4))
                    rings = [ring] + [
                        [r2(*c) for c in sh.get_coordinates(g.simplify(0.05).exterior)[:-1]]
                        for g in grass
                        if g.area > 1
                    ]
                    kerbed.append(rings)
                elif bright > 1.125:
                    kerbed.append([ring])
                elif part.area < 110:
                    bare.append([ring])
    return kerbed, bare


def planted_gaps(gaps, trees, records):
    """Road openings containing a trunk that the city lists on a median."""
    trunks = sh.STRtree([
        sh.Point(p[:2]) for p in trees
        if records.get(clear_ways.key(*p[:2]), {}).get("Emplacement", "").lower().startswith("terre-plein")
    ])
    return sh.STRtree([
        bed for bed in (clear_ways.outline(g[:1]) for g in gaps)
        if bed.area >= 5 and len(trunks.query(bed, predicate="contains"))
    ])


def cycle_traffic(street, sides, edges, planted):
    """Parking and through lanes between the bicycle lanes of a block."""
    parked = cycle_lanes.standing(street, sides, edges)
    flow = cycle_lanes.room(street, sides, set(parked), edges)
    if street.oneway or len(flow["middles"]) != 2 or len(sides) != 2:
        return parked, flow
    line = sh.LineString(street.line.points)
    hits = planted.query(line, predicate="intersects")
    if not len(hits):
        return parked, flow
    # A median halfway along a block constrains both through lanes, even if
    # all the kerb on one side is marked as available for parking.
    points = sh.get_coordinates(planted.geometries[hits])
    along = sh.line_locate_point(line, sh.points(points))
    # An island that extends into the crossing may belong to the other street.
    if min(along.min(), line.length - along.max()) < max(street.usual.values()):
        return parked, flow
    across = np.sum((points - street.line.place(along)) * right_of(street.line.heading(along)), axis=1)
    left, right = float(across.min()), float(across.max())
    width = cycle_lanes.ONE_LANE
    keep = {
        side: bay for side, bay in parked.items()
        if (flow["hi"] - right if side == 1 else left - flow["lo"]) >= width
    }
    room = cycle_lanes.room(street, sides, set(keep), edges)
    if len(room["middles"]) != 2:
        return parked, flow
    # The island is trimmed to the space left by the lanes. A trunk on the
    # axis needs room to its kerb on either side.
    lo, hi = room["lo"], room["hi"]
    if min(-lo, hi) < width + clear_ways.TRUNK:
        return parked, flow
    room["middles"] = [max(lo + width / 2, (lo + left) / 2), min(hi - width / 2, (hi + right) / 2)]
    return keep, room


def boarding(street, side, form, flow):
    """Fit the bus platform between the cycle track and the nearest lane."""
    if form.get("bus") != "island":
        return form
    near, far = form["platform"]
    middle = max(side * offset for offset in flow["middles"])
    edge = street.usual[side] - middle - cycle_lanes.ONE_LANE / 2
    # Where passengers have less than a metre to stand, mark the stop in paint.
    if edge - near < 1:
        return form | {"bus": "zigzag"}
    return form | {"platform": [near, min(far, edge)]}


def build(folder, records):
    src = Sources(folder)
    data = src.map
    walks = np.array(polygons(data["walk"]))
    tree = sh.STRtree(walks)
    walk = sh.union_all(walks)
    road = polygons(data["road"] + data["junction"])
    road_tree = sh.STRtree(road)
    paved = sh.union_all(road).buffer(0.05)
    sh.prepare(paved)
    houses = np.array(polygons([b["rings"] for b in data["buildings"]]))
    house_tree = sh.STRtree(houses)
    trunks = sh.points(np.array([t[:2] for t in data["trees"]], float))
    trunk_tree = sh.STRtree(trunks)

    ways, lanes, drives = [], [], []
    for e in src.osm:
        t = e.get("tags", {})
        if e["type"] != "way" or "highway" not in t:
            continue
        track = src.track(e)
        if len(track) < 2 or not sh.LineString(track).intersects(src.edge):
            continue
        row = dict(id=e["id"], nodes=e["nodes"], tags=t, track=track)
        if t["highway"] in DRIVEN:
            ways.append(along_traffic(row))
        elif t.get("service") == "alley":
            lanes.append(row)
        elif t["highway"] == "service":
            drives.append(row)
    pieces, cut = blocks(ways)
    streets = []
    for ids, track, tags in pieces:
        line = Line(track)
        if line.length < 12:
            continue
        s = Street(line, tags, f"{ids[0]}-{ids[-1]}")
        s.ends = ids[0], ids[-1]
        streets.append(s)
    hands.together(lambda s: s.measure(tree, walks, paved), streets)
    axis_tree = sh.STRtree([sh.LineString(s.line.points) for s in streets])

    for i, s in enumerate(streets):
        near = axis_tree.query(axis_tree.geometries[i], predicate="dwithin", distance=16)
        s.part([streets[j] for j in near])

    def beside(p, reach=14):
        """The street next to a point: street, station, side."""
        q = sh.Point(p)
        near = axis_tree.query(q, predicate="dwithin", distance=reach)
        if not len(near):
            return None
        i = min(near, key=lambda i: axis_tree.geometries[i].distance(q))
        s = streets[i]
        at, _ = s.line.station(p)
        off = np.dot(np.asarray(p) - s.line.place(at), right_of(s.line.heading(at)))
        side = 1 if off > 0 else -1
        return (s, at, side) if s.usual[side] is not None else None

    blocked = {id(s): {1: [], -1: []} for s in streets}
    openings = {id(s): {1: [], -1: []} for s in streets}
    halting = {id(s): {1: [], -1: []} for s in streets}

    def block(p, before, after, reach=14):
        hit = beside(p, reach)
        if hit:
            s, at, side = hit
            way = s.travel(side)
            lo, hi = (at - before, at + after) if way > 0 else (at - after, at + before)
            blocked[id(s)][side].append((lo, hi))
        return hit

    hydrants = []
    for g, p in src.city("geolocalisation-des-bornes-fontaines"):
        q = np.array(g.coords[0])
        hit = block(q, 3.2, 3.2)
        d = hit[0].line.heading(hit[1]) if hit else np.array([1.0, 0])
        if len(house_tree.query(g, predicate="intersects")) or paved.contains(g):
            continue
        out = -right_of(d) * (hit[2] if hit else 1)
        hydrants.append(r2(*q, bearing(out)))
    stops = []
    for q, t in src.nodes("highway", "bus_stop"):
        hit = block(q, 21, 5)
        if hit is None:
            continue
        s, at, side = hit
        halting[id(s)][side].append((at, s.travel(side)))
        out = -right_of(s.line.heading(at)) * side
        kerb, _ = s.at(at, side, -0.55)
        stops.append(r2(*kerb, bearing(out)) + [3.4 if t.get("shelter") == "yes" else 0])
    for c in drives + lanes:
        line = sh.LineString(c["track"])
        for i in axis_tree.query(line.buffer(12), predicate="intersects"):
            s = streets[i]
            for side in (1, -1):
                if s.usual[side] is None:
                    continue
                edge = sh.LineString(s.p + right_of(s.d) * side * (s.usual[side] + 0.6))
                for q in sh.get_parts(sh.intersection(edge, line)):
                    if q.geom_type == "Point":
                        at, _ = s.line.station((q.x, q.y))
                        blocked[id(s)][side].append((at - 2.4, at + 2.4))
                        openings[id(s)][side].append((at - 2.4, at + 2.4))

    # A sign with an arrow rules the kerb up to the next pole on that side.
    signs = {}
    for pole in src.streets["poles"]:
        hit = beside((pole["x"], pole["z"]))
        if hit:
            signs.setdefault((id(hit[0]), hit[2]), []).append((hit[1], hit[0], pole))
    for (key, side), row in signs.items():
        row.sort(key=lambda r: r[0])
        for i, (at, s, pole) in enumerate(row):
            for plate in pole["signs"]:
                text = plate["text"]
                if not (text.endswith("EN TOUT TEMPS") and text[0] == "\\") and "TAXIS" not in text:
                    continue
                n = np.array(pole["normal"])
                # The reader faces the plate, so its right is seen against the normal.
                right = right_of(-n)
                along = np.sign(np.dot(right, s.line.heading(at))) or 1
                ways_ = {2: [-along], 3: [along], 8: [1, -1]}.get(plate["arrow"], [])
                for w in ways_:
                    j = i + int(w)
                    end = row[j][0] if 0 <= j < len(row) else at + w * 25
                    end = at + w * min(45, abs(end - at))
                    blocked[key][side].append((min(at, end), max(at, end)))
                if not ways_:
                    blocked[key][side].append((at - 6, at + 6))

    # Which ends of a block have lights or a stop.
    lights = [np.array(g.coords[0]) for g, _ in src.city("feux-tous")]
    halts = [q for q, _ in src.nodes("highway", "stop")]
    ends = {}
    for s in streets:
        for e, n in enumerate(s.ends):
            if n in cut:
                ends.setdefault(n, []).append((s, e))
    controls = {}
    for n, arms in ends.items():
        s, e = arms[0]
        p = s.line.place(0 if e == 0 else s.line.length)
        lit = any(np.hypot(*(q - p)) < 24 for q in lights)
        for s, e in arms:
            at = 0 if e == 0 else s.line.length
            inward = -1 if e == 0 else 1
            if s.oneway and s.oneway != inward:
                continue
            here = [s.line.place(at + (-inward) * k) for k in (0, 7, 14)]
            stop = any(np.hypot(*(q - h)) < 6.5 for q in halts for h in here)
            if lit or stop:
                controls[id(s), inward] = "light" if lit else "stop"

    def cross_edge(s, inward):
        """Where the pavement of the crossing street begins, seen along the axis."""
        k = np.fmin(
            np.abs(np.nan_to_num(s.kerb[1], nan=99) - (s.usual[1] or 50)),
            np.abs(np.nan_to_num(s.kerb[-1], nan=99) - (s.usual[-1] or 50)),
        )
        good = np.flatnonzero(k < 2.5)
        if not len(good):
            return None
        return float(s.s[good[-1 if inward > 0 else 0]])

    # Zebra crossings: measured on the photograph, otherwise mapped by volunteers.
    paint, zebra_at = [], []
    WHITE, YELLOW, GREEN = (cycle_lanes.KINDS[k] for k in ("white", "yellow", "green"))
    for m in src.streets["crossings"]:
        for u, v, a, b, w in m["lines"]:
            paint.append(r2(u, v, a, b, w) + [WHITE])
            zebra_at.append((u + a) / 2 + 1j * (v + b) / 2)
    zebra_at = np.array(zebra_at)
    schools = [
        src.local(e["lon"], e["lat"]) if e["type"] == "node" else src.track(e).mean(0)
        for e in json.loads((area.PARKS / "landmarks-osm.json").read_text())["elements"]
        if e.get("tags", {}).get("amenity") == "school" and ("lat" in e or "geometry" in e)
    ]
    crossings = []
    for e in src.foot:
        t = e.get("tags", {})
        if e["type"] != "way" or t.get("footway") != "crossing":
            continue
        kind = t.get("crossing:markings")
        if kind in (None, "no") and t.get("crossing") != "traffic_signals":
            continue
        track = sh.LineString(src.track(e))
        inside = sh.intersection(track, paved)
        parts = [g for g in sh.get_parts(inside) if g.geom_type == "LineString" and not g.is_empty]
        if not parts or not track.intersects(src.edge):
            continue
        c = np.array(max(parts, key=lambda g: g.length).coords)
        a, b = c[0], c[-1]
        long = float(np.hypot(*(b - a)))
        if not 4 < long < 32:
            continue
        mid = (a + b) / 2
        crossings.append((a, b))
        if len(zebra_at) and np.abs(zebra_at - (mid[0] + 1j * mid[1])).min() < 5:
            continue
        u = (b - a) / long
        n = right_of(u)
        hit = axis_tree.query(sh.Point(mid), predicate="dwithin", distance=6)
        if len(hit):
            s = streets[min(hit, key=lambda i: axis_tree.geometries[i].distance(sh.Point(mid)))]
            n = s.line.heading(s.line.station(mid)[0])
            n = n * np.sign(np.dot(n, right_of(u)) or 1)
        if kind in ("zebra", "ladder", "yes") or (kind == "surface"):
            near = any(np.hypot(*(q - mid)) < 130 for q in schools)
            color = YELLOW if near else WHITE
            count = int((long - 0.5) // 1.2)
            for i in range(count):
                p = a + u * (long / 2 + (i - (count - 1) / 2) * 1.2)
                paint.append(r2(*(p - n * 1.45), *(p + n * 1.45), 0.6) + [color])
        else:
            for w in (-1.35, 1.35):
                paint.append(r2(*(a + u * 0.3 + n * w), *(b - u * 0.3 + n * w), 0.2) + [WHITE])
    crossing_tree = sh.STRtree([sh.LineString(c) for c in crossings])

    cars, lamps, posts, signals, plates = [], [], [], [], []
    axes, bollards, bike_signs, medians, lane_ends, lane_ground = [], [], [], [], [], []
    kerbed, bare = islands(src)
    planted = planted_gaps(kerbed + bare, data["trees"], records)
    rides = cycle_lanes.layouts([s for s in streets if None not in s.usual.values()])
    ridden = [s for s in streets if id(s) in rides]
    paved_to = dict(zip(map(id, ridden), hands.together(lambda s: asphalt(s, paved), ridden)))
    for s in streets:
        if None in s.usual.values():
            continue
        ride = rides.get(id(s))
        sides = ride["sides"] if ride else {}
        edges = {k: v for k, v in paved_to[id(s)].items() if k not in sides} if ride else {}
        beside_lanes, flow = cycle_traffic(s, sides, edges, planted) if ride else (None, None)
        legal = parking(s, blocked[id(s)], beside_lanes)
        cars += park(s, legal)
        width = sum(s.usual.values())
        lines = {}
        for inward in (1, -1):
            kind = controls.get((id(s), inward))
            if not kind:
                continue
            edge = cross_edge(s, inward)
            if edge is None:
                continue
            at = edge - inward * 0.6
            p = s.line.place(at)
            # Behind the crosswalk when there is one.
            for i in crossing_tree.query(sh.LineString([p - s.line.heading(at) * 9, p + s.line.heading(at) * 9]), predicate="intersects"):
                q = np.array(crossing_tree.geometries[i].interpolate(0.5, normalized=True).coords[0])
                t = s.line.station(q)[0] - inward * 2.9
                if abs(t - edge) < 12 and (t - at) * inward < 0:
                    at = t
            if not 6 < at < s.line.length - 6 and s.line.length > 30:
                at = float(np.clip(at, 6, s.line.length - 6))
            lines[inward] = at
            d = s.line.heading(at)
            r = right_of(d) * inward
            c = s.line.place(at)
            mine = s.usual[inward]
            bay = lambda side: (2.3 if side in legal else 0.35) + (legal[side][1] if side in legal else 0)
            left = -s.usual[-inward] + bay(-inward) if s.oneway else 0.25
            right = mine - bay(inward)
            if flow:
                left, right = sorted(inward * v for v in (flow["lo"], flow["hi"]))
                left = left if s.oneway else inward * flow["centre"] + 0.25
            if right - left > 1.8:
                paint.append(r2(*(c + r * left), *(c + r * right), 0.45 if kind == "stop" else 0.55) + [WHITE])
            if kind == "stop":
                post, _ = s.at(min(max(at + inward * 1.2, 0), s.line.length), inward, -0.6)
                posts.append(r2(*post, bearing(-d * inward)))
        cars += driving(s, lines, flow and flow["middles"])
        # Painted lines along the street.
        a = cross_edge(s, -1)
        b = cross_edge(s, 1)
        if a is not None and b is not None and b - a > 25:
            a, b = lines.get(-1, a + 1), lines.get(1, b - 1)
            count = lane_count(s.tags)

            def along(offset, wide, color, dash=0, gap=0):
                t = a
                while t < b:
                    e = min(b, t + (dash or 12))
                    if e - t > 0.4:
                        p, q = (s.line.place(x) + right_of(s.line.heading(x)) * offset for x in (t, e))
                        paint.append(r2(*p, *q, wide) + [color])
                    t = e + gap
                    if not dash:
                        t = e

            if flow:
                parted = ride["entry"].get("centre", "double" if width > 13 else "dash")
                if s.oneway:
                    parted = None
                elif not s.main and "centre" not in ride["entry"]:
                    parted = None
                if parted == "double":
                    along(flow["centre"] - 0.12, 0.11, YELLOW)
                    along(flow["centre"] + 0.12, 0.11, YELLOW)
                elif parted:
                    along(flow["centre"], 0.12, YELLOW, *((3, 6) if parted == "dash" else ()))
                ways_ = flow["middles"]
                for u, v in zip(ways_, ways_[1:]):
                    if s.oneway or (u < flow["centre"]) == (v < flow["centre"]):
                        along((u + v) / 2, 0.12, WHITE, 3, 6)
            elif s.main and not s.oneway:
                if count >= 4 or width > 13:
                    along(-0.12, 0.11, YELLOW)
                    along(0.12, 0.11, YELLOW)
                else:
                    along(0, 0.12, YELLOW, 3, 6)
            if not flow and s.main and count >= (2 if s.oneway else 3):
                if s.oneway:
                    lo, hi = -s.usual[-1] + (2.3 if -1 in legal else 0.3), s.usual[1] - (2.3 if 1 in legal else 0.3)
                    n = max(2, round((hi - lo) / 3.3))
                    for i in range(1, n):
                        along(lo + (hi - lo) * i / n, 0.12, WHITE, 3, 6)
                elif count >= 4:
                    for side in (1, -1):
                        along(side * min(3.3, (s.usual[side] - 0.3) / 2), 0.12, WHITE, 3, 6)
            for side, form in sides.items():
                form = boarding(s, side, form, flow)
                drawn = cycle_lanes.draw(
                    s, side, form, a, b, openings[id(s)][side], halting[id(s)][side],
                    legal[side][0] if side in legal else (),
                )
                paint += [r2(*p[:5]) + [p[5]] for p in drawn["paint"]]
                bollards += [r2(*p[:2]) + [p[2]] for p in drawn["posts"]]
                medians += [[[r2(*c) for c in ring] for ring in rings] for rings in drawn["islands"]]
                lane_ends += cycle_lanes.ends(s, side, form, a, b)
                lane_ground += cycle_lanes.strips(s, side, form, a, b)
            if ride and ride["entry"].get("street"):
                paint += [r2(*p[:5]) + [p[5]] for p in (
                    cycle_lanes.shared(s, flow, a, b, 30, 0) if ride["entry"]["street"] == "velorue" else cycle_lanes.shared(s, flow, a, b)
                )]
                if ride["entry"]["street"] == "velorue":
                    for at, inner in ((flow["lo"] + 0.25, 0.2), (flow["hi"] - 0.25, -0.2)):
                        along(at, 0.12, WHITE)
                        along(at + inner, 0.12, GREEN)
            if ride:
                bike_signs += [r2(*p[:3]) + [p[3]] for p in cycle_lanes.signs(s, sides, a, b)]
            axes.append([[r2(*p) for p in sh.get_coordinates(sh.LineString(s.line.points).simplify(0.1))],
                         *r2(edges.get(1, s.usual[1]), edges.get(-1, s.usual[-1]), a, b), int(s.main), s.oneway]
                        + ([r2(*flow["middles"]), cycle_lanes.cleared(ride)] if ride else []))
        # Lamps on one side of a small street and on both sides of a wide one.
        every = 34 if width < 13 else 38
        for side in (1, -1) if width > 12.5 else ((1,) if noise(s.name, "lamp") < 0.5 else (-1,)):
            t = 12 + (every / 2 if side == -1 and width > 12.5 else 0)
            while t < s.line.length - 9:
                for nudge in (0, 2, -2, 4, -4, 6, -6):
                    p, d = s.at(t + nudge, side, -0.5)
                    q = sh.Point(p)
                    if any(lo - 0.3 < t + nudge < hi + 0.3 for lo, hi in blocked[id(s)][side] if hi - lo < 5):
                        continue
                    if len(trunk_tree.query(q, predicate="dwithin", distance=2.2)) or not walk.contains(q):
                        continue
                    if len(house_tree.query(q, predicate="dwithin", distance=0.4)):
                        continue
                    lamps.append(r2(*p, bearing(-right_of(d) * side)) + [int(s.main), int(noise(s.name, "led") < 0.62)])
                    break
                t += every

    paint += [r2(*p[:5]) + [p[5]] for p in cycle_lanes.crossings(lane_ends) + cycle_lanes.turn_boxes()]
    for route, side, form in cycle_lanes.plazas():
        s = Street(Line(route["points"]), {"highway": "pedestrian", "name": route["name"]}, str(route["id"]))
        s.measure(tree, walks, paved)
        if s.usual[side] is not None:
            drawn = cycle_lanes.draw(s, side, form, 5, s.line.length - 5)
            paint += [r2(*p[:5]) + [p[5]] for p in drawn["paint"]]
    for route in cycle_lanes.own_paths():
        paint += [r2(*p[:5]) + [p[5]] for p in cycle_lanes.path_lines(route)]

    # Lights stand on the far corners, facing the traffic that arrives.
    sidewalk = walk.buffer(-0.45)
    name_rows = []
    names = sorted({s.name for s in streets if s.name})
    for n, arms in ends.items():
        s, e = arms[0]
        centre = s.line.place(0 if e == 0 else s.line.length)
        if not src.edge.contains(sh.Point(centre)):
            continue
        for s, e in arms:
            inward = -1 if e == 0 else 1
            if controls.get((id(s), inward)) != "light" or None in s.usual.values():
                continue
            end = 0 if e == 0 else s.line.length
            d = s.line.heading(end) * inward
            others = [max(filter(None, o.usual.values()), default=5) for o, _ in arms if o.name != s.name]
            far = max(others, default=5)
            for right, main in ((s.usual[inward], 1), (-s.usual[-inward], 0)):
                target = sh.Point(centre + d * (far + 1.5) + right_of(d) * (right + math.copysign(1.2, right)))
                spot = sh.ops.nearest_points(sidewalk, target)[0]
                if spot.distance(target) > 5:
                    continue
                signals.append(r2(spot.x, spot.y, bearing(-d)) + [int(main and s.main), int(noise(n, "phase") < 0.5) ^ int(abs(math.sin(bearing(d) - bearing(arms[0][0].line.heading(0)))) > 0.7)])
        cross = {}
        for s, e in arms:
            if s.name:
                cross.setdefault(s.name, s.line.heading(0 if e == 0 else s.line.length))
        if len(cross) >= 2:
            (na, da), (nb, db) = list(cross.items())[:2]
            wa = max((max(filter(None, s.usual.values()), default=5) for s, _ in arms if s.name == na))
            wb = max((max(filter(None, s.usual.values()), default=5) for s, _ in arms if s.name == nb))
            for sign in (1, -1):
                ra, rb = right_of(da), right_of(db)
                target = sh.Point(centre + (ra * wa * np.sign(np.dot(ra, db) or 1) + db * 1.3) * sign * np.sign(1) + rb * 0 + da * np.sign(np.dot(da, rb) or 1) * (wb + 1.3) * sign)
                spot = sh.ops.nearest_points(sidewalk, target)[0]
                if spot.distance(target) < 6:
                    name_rows.append(r2(spot.x, spot.y) + [names.index(na), round(bearing(da), 2), names.index(nb), round(bearing(db), 2)])

    # Real covers; drains sit in the gutter.
    drains, holes = [], []
    for g, _ in src.city("puisards-egouts"):
        q = np.array(g.coords[0])
        hit = beside(q, 12)
        if hit and hit[0].usual[hit[2]] is not None:
            s, at, side = hit
            p, d = s.at(at, side, 0.34)
            if np.hypot(*(p - q)) < 2.2 and paved.contains(sh.Point(p)):
                drains.append(r2(*p, bearing(d)))
                continue
        if paved.contains(g):
            drains.append(r2(*q, 0))
    for g, _ in src.city("regards-egouts"):
        if paved.contains(g):
            holes.append(r2(*g.coords[0]))

    # Back lanes: surface, poles, wires, bins and the cars behind the houses.
    green = [g for g, _ in src.city("ruelles-vertes")]
    green_tree = sh.STRtree(green)
    alleys = []
    for g, p in src.city("indicateurs-de-condition-des-ruelles", metric=True):
        kind = (p["type_surface"] or "Asphalte").strip()
        poor = {"Très bon": 0, "Bon": 1, "bon": 1, "Passable": 2, "Mauvais": 3}.get(p["condition_surface"], 1)
        leafy = bool(p["amenagement_vert"]) or any(
            green[i].intersection(g).area > 0.3 * g.area for i in green_tree.query(g, predicate="intersects")
        )
        for part in sh.get_parts(g.buffer(0).intersection(src.edge)):
            if part.geom_type == "Polygon" and part.area > 8:
                ring = sh.get_coordinates(part.simplify(0.08).exterior)[:-1]
                alleys.append([int(kind != "Béton"), poor, int(leafy), [r2(*c) for c in ring]])
    lane_area = sh.union_all([sh.Polygon(a[3]).buffer(0) for a in alleys]) if alleys else sh.Polygon()
    lane_edge = sh.STRtree(sh.get_parts(lane_area))
    poles, wires, bins = [], [], []
    joined, forks = blocks([dict(l, tags={"name": "lane"}) for l in lanes])
    for ids, track, _ in joined:
        line = Line(track)
        if line.length < 22:
            continue
        key = f"{ids[0]}-{ids[-1]}"
        side = 1 if noise(key, "side") < 0.5 else -1
        count = max(1, round(line.length / 31))
        row = []
        for i in range(count + 1):
            t = np.clip(2.5 + (line.length - 5) * i / count, 0, line.length)
            for nudge in (0, 1.5, -1.5, 3, -3):
                s = float(np.clip(t + nudge, 1, line.length - 1))
                p, d = line.place(s), line.heading(s)
                for off in (2.65, 2.9, 3.2):
                    q = p + right_of(d) * side * off
                    spot = sh.Point(q)
                    if not (
                        len(house_tree.query(spot, predicate="dwithin", distance=0.25))
                        or len(trunk_tree.query(spot, predicate="dwithin", distance=0.9))
                        or walk.contains(spot)
                    ):
                        break
                else:
                    continue
                # Not in the middle of the street that the lane opens on.
                hit = beside(q, 9)
                if hit and hit[0].usual[hit[2]] and hit[0].line.station(q)[1] < hit[0].usual[hit[2]] + 0.5:
                    continue
                poles.append(r2(*q, bearing(right_of(d) * -side)) + [int(noise(key, i, "box") < 0.3 and 0 < i < count)])
                row.append(len(poles) - 1)
                near = house_tree.query(spot, predicate="dwithin", distance=17)
                targets = []
                for h in near:
                    c = sh.ops.nearest_points(houses[h], spot)[0]
                    high = data["buildings"][h]["h"]
                    v = np.array([c.x, c.y]) - q
                    if high < 3.5 or np.hypot(*v) < 2.5:
                        continue
                    if all(abs(math.remainder(math.atan2(v[1], v[0]) - o, math.tau)) > 0.5 for o, *_ in targets):
                        targets.append((math.atan2(v[1], v[0]), c.x, c.y, min(7.2, high - 0.5)))
                for _, x, z, y in targets[:4]:
                    wires.append([len(poles) - 1, *r2(x, z, y)])
                break
        for i, j in zip(row, row[1:]):
            wires.append([i, j])
        # Bins stand in small groups against the yards.
        t = 6 + 9 * noise(key, "bins")
        while t < line.length - 6:
            for flank in (1, -1):
                if noise(key, t, flank) < 0.42:
                    continue
                kinds = [k for k in range(3) if noise(key, t, flank, k) < (0.75, 0.6, 0.5)[k]]
                p, d = line.place(t), line.heading(t)
                for m, kind in enumerate(kinds):
                    q = p + right_of(d) * flank * (2.75 + 0.2 * noise(key, t, m)) + d * m * 0.72
                    spot = sh.Point(q)
                    if len(house_tree.query(spot, predicate="dwithin", distance=0.4)) or len(
                        trunk_tree.query(spot, predicate="dwithin", distance=0.6)
                    ) or lane_area.contains(spot.buffer(0.2)) or paved.contains(spot):
                        continue
                    turn = (noise(key, t, m, "turn") - 0.5) * 0.5
                    bins.append(r2(*q, bearing(-right_of(d) * flank) + turn) + [kind])
            t += 7 + 12 * noise(key, t)
        # Cars parked nose in, behind the houses.
        t = 8 + 6 * noise(key, "yard")
        while t < line.length - 8:
            for flank in (1, -1):
                if noise(key, t, flank, "yard") > 0.3:
                    continue
                d = line.heading(t)
                n = right_of(d) * flank
                model = pick([0.3, 0.3, 0.25, 0.1, 0.05, 0, 0, 0], noise(key, t, flank, "model"))
                p = line.place(t) + n * (2.9 + MODELS[model][1] / 2 + 0.4)
                spot = rectangle(p, bearing(n), MODELS[model][1] + 0.3, 2.3)
                if len(house_tree.query(spot, predicate="intersects")) or len(
                    trunk_tree.query(spot.buffer(0.7), predicate="intersects")
                ) or len(road_tree.query(spot, predicate="intersects")) or walk.intersects(spot):
                    continue
                out = n if noise(key, t, flank, "way") < 0.6 else -n
                cars.append((*p, bearing(out) + 0.06 * (noise(key, t, "a") - 0.5), model, pick(PAINTS, noise(key, t, flank, "paint")), 0))
            t += 6.5
    lots = []
    for e in src.osm:
        t = e.get("tags", {})
        if e["type"] != "way" or t.get("amenity") != "parking" or t.get("parking") in ("underground", "multi-storey", "street_side", "rooftop"):
            continue
        ground = sh.Polygon(src.track(e)).buffer(0)
        if ground.geom_type != "Polygon" or not src.edge.contains(ground.centroid) or ground.area < 60:
            continue
        found, lines = lot(ground, house_tree, trunk_tree, e["id"])
        cars += found
        paint += [[*l, 0.1, WHITE] for l in lines]
        lots.append([r2(*c) for c in sh.get_coordinates(ground.simplify(0.15).exterior)[:-1]])

    # No two cars share the same ground, wherever they came from.
    clear = []
    within = seam.local(seam.view())
    prints = [rectangle(np.array(c[:2]), c[2], MODELS[c[3]][1], MODELS[c[3]][2]) for c in cars]
    print_tree = sh.STRtree(prints)
    # Nor does one stand or drive on a cycle lane; a mirror may hang over its line.
    dropped = set(print_tree.query([g.buffer(-0.25) for g in lane_ground], predicate="intersects")[1].tolist())
    for i, c in enumerate(cars):
        if i in dropped:
            continue
        for j in print_tree.query(prints[i], predicate="intersects"):
            if j > i:
                dropped.add(int(j))
        if len(house_tree.query(prints[i], predicate="intersects")):
            continue
        if not (within.contains(sh.Point(c[:2])) or paved.contains(prints[i])):
            continue
        clear.append([*r2(*c[:2]), round(math.remainder(c[2], math.tau), 3), *c[3:]])

    racks = [r2(*q) for q, t in src.nodes("amenity", "bicycle_parking") if not len(house_tree.query(sh.Point(q), predicate="intersects"))]
    for row in racks:
        hit = beside(row, 14)
        row.append(round(bearing(hit[0].line.heading(hit[1])), 2) if hit else 0)
    boxes = []
    for q, _ in src.nodes("amenity", "post_box"):
        hit = beside(q)
        if hit:
            boxes.append(r2(*q, bearing(-right_of(hit[0].line.heading(hit[1])) * hit[2])))
    inside = src.edge
    sh.prepare(inside)
    drawn = lambda rows: [r for r in rows if inside.contains(sh.Point(r[:2]))]
    return dict(
        cars=clear, lamps=drawn(lamps), stops=drawn(posts), signals=drawn(signals), names=names, plates=drawn(name_rows),
        hydrants=drawn(hydrants), buses=drawn(stops), racks=drawn(racks), post=boxes, bins=bins,
        poles=poles, wires=wires, drains=drawn(drains), holes=drawn(holes), paint=drawn(paint), alleys=alleys,
        axes=axes, lots=lots, islands=kerbed + medians, gaps=bare,
        bollards=drawn(bollards), bikeSigns=drawn(bike_signs),
    )


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    records = clear_ways.inventory(folder)
    life = build(folder, records)
    raw = json.dumps(life, separators=(",", ":"), ensure_ascii=False).encode()
    out = PUBLIC / "streetlife.bin"
    out.write_bytes(gzip.compress(raw, 9, mtime=0))
    print({k: len(v) for k, v in life.items()}, out.stat().st_size // 1024, "KB")
    clear_ways.main(records)
