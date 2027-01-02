"""Lay out the filling stations of the map: canopy, pumps, shop, forecourt, sign and entrances.

    python -m neighbourhood.fuel FOLDER [assessments.gpkg] [surface.tif ground.tif]

FOLDER keeps the two downloads, fetched when absent. The province's register of fuel prices
(CC BY 4.0) says which stations are open today, under which brand and at what price.
OpenStreetMap (ODbL) has the outlines of canopies and shops. The property roll gives the lot and the
city's survey the outlines of roofs, where the map has them. The survey draws a canopy as a roof like
any other, so `roofs` says what is left of each surveyed roof once the station is taken out of it.

Everything else follows one rule for all stations. All coordinates are district metres: x grows east,
z grows south.
"""

import gzip
import json
import math
import sys
import subprocess
from pathlib import Path

import numpy as np
import shapely as sh
from shapely import affinity

from neighbourhood import openmap
from neighbourhood.area import E, N, PLACE, PUBLIC

OUT = PLACE / "fuelStations.json"
REGISTER = "https://regieessencequebec.ca/stations.geojson.gz"
# How far from the middle of the map a visitor can go, and a little more.
REACH = (2790, 2540)

# Metres from kerb to kerb of a street that the map only has a line for.
WIDTHS = {"motorway": 16, "motorway_link": 8, "trunk": 14, "primary": 15, "secondary": 13, "tertiary": 11, "residential": 9, "unclassified": 9, "living_street": 7}
WALK = 2.2
# A forecourt without a lot of its own reaches so far around canopy and shop.
APRON = 9
# A strip thinner than this is where two outlines of one roof differ, not a building.
NARROWEST = 3
# A canopy wider than this has its pumps in rows across it.
WIDE = 12.6
# Metres that a car at a pump and the island beside it need along the canopy, and between two rows.
PITCH, ROWS = 7.2, 8.6
HOMES = ("apartments", "residential", "house", "detached", "terrace")
CANOPY_TOP, SHOP_TOP = 5.4, 4.2


def unit(v):
    return np.asarray(v, float) / math.hypot(*v)


def parts(shape):
    return [g for g in sh.get_parts(shape) if g.geom_type == "Polygon"]


def largest(shape):
    return max(parts(shape), key=lambda g: g.area, default=sh.Polygon())


def bearing(shape):
    """The way of the longest side of the box around a shape, as an angle from east to south."""
    box = np.array(sh.oriented_envelope(shape).exterior.coords)
    a, b = max(zip(box, box[1:]), key=lambda s: math.dist(*s))
    return math.atan2(*(b - a)[::-1])


def bays(shape, away=None, step=0.4):
    """The largest rectangle that fits in a canopy, square to it: (middle, way of its long side, long, wide).

    Of a canopy with a stem to the shop that is the bar over the pumps.
    """
    turn = bearing(shape)
    level = affinity.rotate(shape, -turn, origin=(0, 0), use_radians=True).buffer(0.25, join_style="mitre")
    x0, z0, x1, z1 = level.bounds
    xs, zs = np.arange(x0, x1, step), np.arange(z0, z1, step)
    gx, gz = np.meshgrid(xs + step / 2, zs + step / 2)
    grid = sh.contains_xy(level, gx, gz)
    best = (-1, None)
    heights = np.zeros(len(xs), int)
    for j, row in enumerate(grid):
        heights = np.where(row, heights + 1, 0)
        # What a rectangle can score at most that begins at each column, a hair more than exactly.
        most = heights * (len(xs) - np.arange(len(xs))) * step**2 * (1 if away is None else 1 + 25 / 60) * (1 + 1e-9)
        tall = list(heights)
        for i in range(len(xs)):
            if most[i] <= best[0]:
                continue
            least = 10**9
            for k in range(i, len(xs)):
                least = min(least, tall[k])
                if not least:
                    break
                wide, deep = (k - i + 1) * step, least * step
                score = wide * deep
                if away is not None and score > best[0] * 0.8:
                    # Between two that are nearly as large, the one farther from the shop.
                    spot = affinity.rotate(sh.Point(x0 + (i + k + 1) / 2 * step, z0 + (j + 1 - least / 2) * step), turn, origin=(0, 0), use_radians=True)
                    score *= 1 + min(spot.distance(away), 25) / 60
                if score > best[0]:
                    best = (score, (x0 + i * step, z0 + (j + 1 - least) * step, wide, deep))
    x, z, wide, deep = best[1]
    middle = affinity.rotate(sh.Point(x + wide / 2, z + deep / 2), turn, origin=(0, 0), use_radians=True)
    if deep > wide:
        return np.array(middle.coords[0]), turn + math.pi / 2, deep, wide
    return np.array(middle.coords[0]), turn, wide, deep


def islands(middle, turn, long, wide):
    """Where the pump islands stand, and the way cars stop beside them."""
    along, across = np.array([math.cos(turn), math.sin(turn)]), np.array([-math.sin(turn), math.cos(turn)])

    def spread(count, pitch):
        return (np.arange(count) - (count - 1) / 2) * pitch

    if wide < WIDE:
        count = max(1, min(5, round((long - 1) / PITCH)))
        return [(*(middle + along * s), turn) for s in spread(count, min(PITCH + 0.8, long / count))]
    rows = max(2, round(long / ROWS))
    count = max(1, min(3, round((wide - 1) / PITCH)))
    return [(*(middle + along * r + across * s), turn + math.pi / 2) for r in spread(rows, long / rows) for s in spread(count, min(PITCH + 0.4, wide / count))]


def outer_row(middle, turn, long, wide, shop):
    """The islands of a canopy that is part of its shop: one row along the side where the cars pass."""
    ways = [(turn, long, wide), (turn + math.pi / 2, wide, long)]
    spots = []
    for way, along, across in ways:
        for side in (1, -1):
            out = np.array([-math.sin(way), math.cos(way)]) * side
            spots.append((sh.Point(middle + out * (across / 2 - 1)).distance(shop), along, tuple(middle + out * (across / 2 - 1)), way))
    gap, along, at, way = max(spots)
    count = max(1, min(3, round((along - 1) / PITCH)))
    step = np.array([math.cos(way), math.sin(way)]) * min(PITCH + 0.8, along / count)
    return [(*(np.array(at) + step * (i - (count - 1) / 2)), way) for i in range(count)] if gap > 2.6 else []


def edges(ring):
    points = np.array(ring)
    return [(points[i], points[(i + 1) % len(points)]) for i in range(len(points))]


def corners(shape):
    """A ring without its last point, clockwise as seen on the map with z to the south."""
    ring = sh.orient_polygons(sh.Polygon(shape.exterior), exterior_cw=False).exterior
    return [(round(x, 2), round(z, 2)) for x, z in list(ring.coords)[:-1]]


def front(shop, canopy):
    """The wall with the door: long, and turned to the pumps."""
    aim = np.array(canopy.centroid.coords[0])

    def worth(edge):
        a, b = edge
        way = unit(b - a)
        out = np.array([way[1], -way[0]])
        return math.dist(a, b) * max(0.02, out @ unit(aim - (a + b) / 2) + 0.15)

    ring = edges(corners(shop))
    return max(range(len(ring)), key=lambda i: worth(ring[i]))


def side_of(shop, spot, door):
    """The wall nearest to a spot that is wide enough for a car to drive in, other than the one with the door."""
    ring = edges(corners(shop))
    walls = [i for i, e in enumerate(ring) if i != door and math.dist(*e) > 5]
    return min(walls, key=lambda i: sh.LineString(ring[i]).distance(spot), default=None)


def fronts(lot, street, reach=4.5, least=6):
    """The sides of a lot along a street, as (from, to, way out)."""
    found = []
    ring = lot.exterior.simplify(0.6)
    near = street.buffer(reach)
    turn = 1 if ring.is_ccw else -1
    for a, b in edges(list(ring.coords)[:-1]):
        way = unit(b - a)
        for piece in sh.get_parts(sh.LineString([a, b]).intersection(near)):
            if piece.geom_type == "LineString" and piece.length >= least:
                p, q = (np.array(c) for c in (piece.coords[0], piece.coords[-1]))
                found.append((p, q, np.array([way[1], -way[0]]) * turn))
    return sorted(found, key=lambda s: -math.dist(*s[:2]))


def mouths(sides, keep, wide=8.0, most=5):
    """Where cars drive in and out, clear of what is in `keep`: x, z, way out and width."""
    found = []
    for a, b, out in sides[:3]:
        long, way = math.dist(a, b), unit(b - a)
        for t in [0.5] if long < 19 else [0.24, 0.76] if long < 44 else [0.18, 0.5, 0.82]:
            size = min(wide, long * 0.62)
            for shift in (0, 1.5, -1.5, 3, -3, 4.5, -4.5):
                at = a + way * (long * t + shift)
                span = sh.LineString([at - way * size / 2, at + way * size / 2])
                if not span.intersects(keep) and all(math.dist(at, m[:2]) > (size + m[3]) / 2 + 1 for m in found):
                    found.append((*at, math.atan2(*out[::-1]), size))
                    break
    return found[:most]


def over(mouth, walks, most=9.0):
    """How far a car crosses the sidewalk at an entrance, in metres."""
    x, z, way = mouth[:3]
    across = sh.LineString([(x - math.cos(way) * 0.5, z - math.sin(way) * 0.5), (x + math.cos(way) * most, z + math.sin(way) * most)]).intersection(walks)
    parts = [g for g in getattr(across, "geoms", [across]) if g.length > 0.2]
    first = min(parts, key=lambda g: g.distance(sh.Point(x, z)), default=None)
    if first is None or first.distance(sh.Point(x, z)) > 1.5:
        return 0.0
    far = max(math.dist((x, z), p) for p in first.coords)
    return far if far < most - 0.1 else 0.0


def sign(lot, sides, taken):
    """The corner of the lot on two streets, or an end of its front, a little inside."""
    if not sides:
        return None
    room = lot.buffer(-1.5, join_style="mitre").difference(taken)
    spots = [(p, any(math.dist(p, q) < 7 and abs(s[2] @ o[2]) < 0.8 for o in sides if o is not s for q in o[:2]), math.dist(*s[:2]), s) for s in sides for p in s[:2]]
    centre = np.array(lot.centroid.coords[0])
    p, corner, _, side = max(spots, key=lambda s: (s[1], s[2], math.dist(s[0], centre)))
    if room.is_empty:
        return None
    at = sh.shortest_line(room, sh.Point(p)).coords[0]
    # It shows its sides to those who come along the longer street.
    way = max((s for s in sides if min(math.dist(p, s[0]), math.dist(p, s[1])) < 7), key=lambda s: math.dist(*s[:2]))
    along = unit(way[1] - way[0])
    return (*at, math.atan2(*along[::-1]))


def rest_of(roof, station, lot):
    """What a surveyed roof keeps once the station is taken out, with the wall that each edge had."""
    shape = sh.Polygon(roof["rings"][0], roof["rings"][1:]).buffer(0)
    own = station.union(shape.intersection(lot)) if lot is not None else station
    kept = [p for p in parts(shape.difference(own.buffer(0.3, join_style="mitre")).buffer(-0.6).buffer(0.6, join_style="mitre")) if p.area > 25 and not p.buffer(-NARROWEST / 2, join_style="mitre").is_empty]
    if not kept:
        return {"id": roof["id"], "rings": [], "front": [], "homes": []}
    before, k = [], 0
    for ring in roof["rings"]:
        for a, b in edges(ring):
            before.append((sh.LineString([a, b]), roof["front"][k] if k < len(roof["front"]) else -1))
            k += 1
    rings, front = [], []
    for ring in (r for p in kept for r in [sh.orient_polygons(p).exterior]):
        rings.append([(round(x, 2), round(z, 2)) for x, z in list(ring.coords)[:-1]])
        for a, b in edges(rings[-1]):
            middle = sh.Point((a + b) / 2)
            line, face = min(before, key=lambda e: e[0].distance(middle))
            front.append(face if line.distance(middle) < 0.12 else -1)
    whole = sh.union_all(kept)
    homes = []
    for home in roof.get("homes") or []:
        left = parts(sh.Polygon(home["rings"][0], home["rings"][1:]).buffer(0).intersection(whole))
        homes += [{"h": home["h"], "rings": [corners(p)]} for p in left if p.area > 8]
    return {"id": roof["id"], "rings": rings, "front": front, "homes": homes}


def settled(canopy, roof):
    """A canopy moved by up to 3 m to where the survey has it."""
    moves = [(dx, dz) for dx in np.arange(-3, 3.1, 0.25) for dz in np.arange(-3, 3.1, 0.25)]
    dx, dz = max(moves, key=lambda m: affinity.translate(canopy, *m).intersection(roof).area - 0.02 * math.hypot(*m))
    return affinity.translate(canopy, dx, dz)


def fetch(path, url):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        # curl trusts what the system trusts, which includes the province's certificate.
        found = subprocess.run(["curl", "-fsSL", "--max-time", "120", "-A", "open-map-reader/1.0", url], capture_output=True, check=True).stdout
        path.write_bytes(gzip.decompress(found) if found[:2] == b"\x1f\x8b" else found)
    return json.loads(path.read_text())


def register(folder, within=lambda x, z: abs(x) < REACH[0] and abs(z) < REACH[1]):
    """The stations that sell fuel today, where the province has them."""
    from pyproj import Transformer

    to_map = Transformer.from_crs(4326, 2950, always_xy=True).transform
    record = fetch(folder / "register.json", REGISTER)
    found = []
    for f in record["features"]:
        lon, lat = f["geometry"]["coordinates"][:2]
        x, y = to_map(lon, lat)
        x, z = x - E, N - y
        own = f["properties"]
        if within(x, z) and own["Status"] == "En opération":
            prices = [next((float(p["Price"].rstrip("¢")) for p in own["Prices"] if p["GasType"] == kind and p["Price"]), None) for kind in ("Régulier", "Super", "Diesel")]
            found.append({"x": x, "z": z, "lon": lon, "lat": lat, "brand": own["brand"], "address": " ".join(own["Address"].split(",")[0].split()), "prices": prices})
    return record["metadata"]["generated_at"][:10], sorted(found, key=lambda s: (s["z"], s["x"]))


def surroundings(folder, stations):
    """Buildings, streets and fuel records of OpenStreetMap around the stations: (tags, shape)."""
    from pyproj import Transformer

    to_map = Transformer.from_crs(4326, 2950, always_xy=True).transform
    lines = "".join(f'way(around:75,{s["lat"]:.6f},{s["lon"]:.6f})["building"];way(around:75,{s["lat"]:.6f},{s["lon"]:.6f})["highway"];nwr(around:75,{s["lat"]:.6f},{s["lon"]:.6f})["amenity"~"fuel|car_wash"];' for s in stations)
    path = folder / "surroundings.json"
    if not path.exists():
        path.write_bytes(openmap.ask(f"[out:json][timeout:100];({lines});out tags geom;"))
    record = json.loads(path.read_text())
    found = []
    for e in record["elements"]:
        points = [e] if e["type"] == "node" else e.get("geometry") or []
        points = [(x - E, N - y) for x, y in (to_map(p["lon"], p["lat"]) for p in points)]
        tags = e.get("tags", {})
        if len(points) == 1:
            found.append((tags, sh.Point(points[0])))
        elif len(points) > 3 and points[0] == points[-1] and "highway" not in tags:
            found.append((tags, sh.Polygon(points).buffer(0)))
        elif len(points) > 1:
            found.append((tags, sh.LineString(points)))
    return found


def lots(path):
    """The lots of the property roll, with their use."""
    import sqlite3

    if not path:
        return []
    found = []
    for blob, use in sqlite3.connect(path).execute("select geom, CODE_UTILI from assessments"):
        head = 8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[blob[3] >> 1 & 7]
        found.append((str(use), sh.transform(sh.from_wkb(blob[head:]), lambda p: p * [1, -1] + [-E, N])))
    return found


def heights(surface, ground):
    """How far the highest part of a shape stands above the ground, by the city's laser survey."""
    if not surface:
        return lambda shape: None
    import rasterio
    from rasterio.features import geometry_mask

    top, low = rasterio.open(surface), rasterio.open(ground)

    def tall(shape):
        flipped = sh.transform(shape, lambda p: p * [1, -1] + [E, N])
        window = top.window(*flipped.bounds).round_offsets().round_lengths(op="ceil")
        a, b = (d.read(1, window=d.window(*flipped.bounds).round_offsets().round_lengths(op="ceil"), masked=True, boundless=True) for d in (top, low))
        if not a.size or a.shape != b.shape:
            return None
        mask = geometry_mask([flipped], a.shape, top.window_transform(window))
        rise = np.ma.masked_array(a - b, mask).compressed()
        rise = rise[np.isfinite(rise) & (rise > 2)]
        return float(np.median(rise)) if len(rise) > 12 else None

    return tall


def read(path):
    return json.loads(gzip.open(PUBLIC / path).read())


def polygon(rings):
    return sh.Polygon(rings[0], rings[1:]).buffer(0)


def followed(steps):
    return np.cumsum(np.array(steps).reshape(-1, 2), 0) / 10


def between(value, low, high, usual):
    return usual if value is None else round(min(high, max(low, value)), 2)


def is_roof(tags):
    return tags["building"] == "roof" or tags.get("amenity") == "fuel" or tags.get("layer") == "1"


def counter(building, canopy, wide=13):
    """The shop in a building much larger than itself: a front on the wall nearest to the pumps."""
    at = np.array(sh.shortest_line(building.exterior, canopy.centroid).coords[0])
    a, b = min(edges(corners(building)), key=lambda e: sh.LineString(e).distance(sh.Point(at)))
    way, long = unit(b - a), math.dist(a, b)
    half = min(wide, long - 1) / 2
    middle = a + way * min(long - half, max(half, (at - a) @ way))
    out = np.array([way[1], -way[0]])
    return sh.Polygon([middle + way * u + out * v for u, v in ((-half, -2), (half, -2), (half, 0.4), (-half, 0.4))])


def spot(place):
    """x, z, the heading as the viewer turns things, and whatever else is known of a place."""
    x, z, way, *rest = (float(v) for v in place)
    return [round(x, 2), round(z, 2), round(-way, 3), *(round(v, 1) for v in rest)]


def gated(ground, gates, pumps, street, others):
    """A forecourt with a way to each entrance that was seen, and those entrances at the edge of it."""
    lanes = [sh.LineString([gate[:2], sh.shortest_line(sh.Point(gate[:2]), pumps).coords[1]]).buffer(4, cap_style="square") for gate in gates]
    ground = largest(sh.union_all([ground, *lanes]).difference(street.buffer(0.05)).difference(others.buffer(0.3, join_style="mitre")).buffer(-0.8, join_style="mitre").buffer(0.8, join_style="mitre")).simplify(0.15)
    found = []
    for x, z, way in gates:
        out = np.array([math.cos(way), math.sin(way)])
        ray = sh.LineString([np.array([x, z]) - out * 14, np.array([x, z]) + out * 14]).intersection(ground)
        ends = [p for g in sh.get_parts(ray) for p in g.coords]
        at = max(ends, key=lambda p: np.array(p) @ out, default=(x, z))
        found.append((*at, way, 8.0))
    return ground, found


def lay(station, canopy, shop, lot, street, walks, lines, others, roofs, tall, washes, bay, pumps=None, gates=()):
    """Everything about one station that the viewer draws.

    `pumps` are islands that stand open on the slab `canopy`, and `gates` entrances with their way out,
    where a picture shows them.
    """
    if shop is None:
        # Pay at a booth under the end of the canopy.
        middle, turn, long, _ = bays(canopy)
        at = middle + np.array([math.cos(turn), math.sin(turn)]) * (long / 2 - 1.6)
        shop = affinity.rotate(sh.box(at[0] - 1.4, at[1] - 2.6, at[0] + 1.4, at[1] + 2.6), turn, use_radians=True)
        booth = True
    else:
        booth = False
    middle, turn, long, wide = bays(canopy, shop)
    if booth:
        long -= 3.6
        middle = middle - np.array([math.cos(turn), math.sin(turn)]) * 1.8
    open_ = pumps is not None
    if open_:
        middle = np.mean([p[:2] for p in pumps], 0)
    pumps = pumps or [p for p in islands(middle, turn, long, wide) if sh.Point(p[:2]).distance(shop) > (5 if not booth else 2.6)] or outer_row(middle, turn, long, wide, shop)
    if lot is None:
        hull = sh.union_all([canopy, shop]).convex_hull.buffer(APRON, join_style="mitre")
        lot = hull
    # A long lot is a forecourt only around its pumps.
    lot = lot.intersection(sh.union_all([canopy, shop]).buffer(24))
    ground = largest(lot.difference(street.buffer(0.05)).difference(others.buffer(0.3, join_style="mitre")).buffer(-0.8, join_style="mitre").buffer(0.8, join_style="mitre")).simplify(0.15)
    if gates:
        ground, gates = gated(ground, gates, canopy, street, others)
    sides = fronts(ground, walks) or fronts(ground, lines, 7)
    taken = sh.union_all([canopy.buffer(1), shop.buffer(1.5), *(sh.Point(p[:2]).buffer(4.5) for p in pumps)])
    pole = sign(ground, sides, taken)
    bed = affinity.rotate(sh.box(pole[0] - 2, pole[1] - 1, pole[0] + 2, pole[1] + 1), pole[2], use_radians=True) if pole else sh.Polygon()
    wash = next((largest(w) for w in washes), None)
    return {
        "brand": station["brand"], "address": station["address"], "prices": station["prices"],
        "x": round(float(middle[0]), 2), "z": round(float(middle[1]), 2),
        "canopy": corners(canopy.simplify(0.1)), "top": between(tall(canopy), 4.9, 6.2, CANOPY_TOP),
        "islands": [spot(p) for p in pumps],
        "shop": corners(shop.simplify(0.25)), "front": front(shop.simplify(0.25), canopy), "eaves": between(tall(shop) if not booth else 3, 3.2, 5.2, SHOP_TOP),
        "booth": booth,
        "bay": side_of(shop.simplify(0.25), bay, front(shop.simplify(0.25), canopy)) if bay is not None else None,
        "wash": corners(wash.simplify(0.25)) if wash is not None else None,
        "ground": corners(ground), "sign": spot(pole) if pole else None,
        "mouths": [spot((*m, over(m, walks))) for m in gates or mouths(sides, bed.buffer(0.8))],
        "roofs": roofs, **({"open": True} if open_ else {}),
    }  # fmt: skip


def canopy_of(built, spot, reach=22):
    """The canopy that the open map has at a station, and whether it is mapped there as a building."""
    canopies = [g for t, g in built if is_roof(t) and g.area > 55 and g.distance(spot) < reach]
    if not canopies:
        return None, False
    canopy = min(canopies, key=lambda g: g.distance(spot) - g.area / 100)
    return canopy, next(t for t, g in built if g.equals(canopy))["building"] != "roof"


def shop_of(canopy, solid, built, near, surveyed, lot):
    """The shop of a station, its car washes that stand by themselves, and where its shop has the door of one."""
    if surveyed is not None and lot is not None:
        shops = [p for p in parts(surveyed.intersection(lot).difference(canopy.buffer(0.7, join_style="mitre")).buffer(-1.2, join_style="mitre").buffer(1.2, join_style="mitre")) if p.area > 25]
    else:
        standing = [(t, largest(g.difference(canopy.buffer(0.02)))) for t, g in built if not g.equals(canopy) and t["building"] not in ("roof", *HOMES) and t.get("layer") != "1"]
        fits = [(t, g) for t, g in standing if g.area > 25 and (lot is None or g.intersection(lot).area > 0.5 * g.area)]
        shops = [g for t, g in fits if t.get("amenity") == "fuel"] or [g for _, g in fits if g.area < 420]
        # A canopy mapped as a building has its own booth, and does not borrow the neighbour's house.
        if solid and not any(t.get("amenity") == "fuel" for t, _ in fits):
            shops = [g for g in shops if g.distance(canopy) < 3]
        elif not any(g.distance(canopy) < 24 for g in shops):
            shops = [counter(g, canopy) for _, g in fits if g.area >= 420 and g.distance(canopy) < 14]
    shops = [g for g in shops if g.distance(canopy) < 24]
    washing = [g for t, g in near if t.get("amenity") == "car_wash"]
    washed = [any(w.distance(g) < 1 for w in washing) for g in shops]
    shop = min(shops, key=lambda g: g.distance(canopy) - g.area / 40 + (12 if len(shops) > 1 and washed[shops.index(g)] else 0), default=None)
    wash = [g for g, wet in zip(shops, washed) if wet and g is not shop]
    bay = next((w.centroid for w in washing if shop is not None and w.distance(shop) < 4), None) if not wash else None
    return shop, wash, bay


def lines_of(near):
    """The streets of the open map around a station with their sidewalks, as wide as such streets usually are."""
    return sh.union_all([g.buffer(WIDTHS[t["highway"]] / 2 + WALK) for t, g in near if t.get("highway") in WIDTHS and t.get("tunnel") != "yes"])


def build(folder, roll=None, surface=None, terrain=None):
    day, stations = register(folder)
    found = surroundings(folder, stations)
    roll, tall = lots(roll), heights(surface, terrain)
    plan, plain = read("district/district.bin"), read("around/streets.bin")
    survey = [(b, polygon(b["rings"])) for b in plan["buildings"]]
    paved = sh.union_all([polygon(r) for kind in ("walk", "road", "junction") for r in plan[kind]])
    beyond, footways = (sh.union_all([sh.Polygon(followed(r[0]), [followed(h) for h in r[1:]]).buffer(0) for kind in kinds for r in plain[kind]]) for kinds in (("walks", "roads"), ("walks",)))
    footways = footways.union(sh.union_all([polygon(r) for r in plan["walk"]]))
    tree = sh.STRtree([g for _, g in found])
    rows = []
    for s in stations:
        spot = sh.Point(s["x"], s["z"])
        near = [found[i] for i in tree.query(spot.buffer(75), predicate="intersects")]
        built = [(t, g) for t, g in near if "building" in t and g.geom_type == "Polygon" and g.area > 12]
        own = [g for use, g in roll if use.startswith("553") and g.distance(spot) < 6]
        lot = max(own, key=lambda g: g.area) if own else None
        canopy, solid = canopy_of(built, spot)
        if canopy is None:
            print("no canopy for", s["brand"], s["address"], round(s["x"]), round(s["z"]))
            continue
        # The city's own outlines of the roofs that touch it win over the open map.
        roofs = [(b, g) for b, g in survey if g.distance(spot) < 40 and (g.intersection(canopy).area > 8 or lot is not None and g.intersection(lot).area > 0.6 * g.area)]
        surveyed = sh.union_all([g for _, g in roofs]) if roofs else None
        if surveyed is not None and surveyed.intersection(canopy).area > 0.5 * canopy.area:
            canopy = settled(canopy, surveyed)
        shop, wash, bay = shop_of(canopy, solid, built, near, surveyed, lot)
        lines = lines_of(near)
        street = sh.union_all([g.intersection(spot.buffer(95)) for g in (paved, beyond)])
        # Where the map draws no street at all, the lines of the open map tell where it is.
        walks = footways
        if street.distance(canopy) > 25:
            street = walks = lines
        station = sh.union_all([canopy, *([shop] if shop is not None else []), *wash])
        others = sh.union_all([g for t, g in built if t["building"] != "roof" and g.intersection(station).area < 0.3 * g.area] + [g.difference(station.buffer(0.8)) for _, g in survey if g.distance(spot) < 60 and not (lot is not None and g.intersection(lot).area > 0.6 * g.area)])
        rest = [rest_of(b, station, lot) for b, _ in roofs]
        rows.append(lay(s, canopy, shop, lot, street.intersection(spot.buffer(95)), walks.intersection(spot.buffer(95)), lines, others, rest, tall, wash, bay))
        if not rows[-1]["islands"]:
            print("no room for pumps at", s["brand"], s["address"])
            rows.pop()
    return day, rows


if __name__ == "__main__":
    day, rows = build(Path(sys.argv[1]), *sys.argv[2:])
    OUT.write_text(json.dumps({"day": day, "stations": rows}, ensure_ascii=False, separators=(",", ":")).replace('{"brand"', '\n{"brand"') + "\n")
    print(len(rows), "stations,", sum(len(r["islands"]) for r in rows), "islands,", sum(r["booth"] for r in rows), "booths,", sum(r["wash"] is not None for r in rows), "washes,", OUT.stat().st_size, "bytes")
