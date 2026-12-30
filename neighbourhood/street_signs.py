"""Place the road signs that street photos show, and the lines that call at each bus stop.

Usage: python -m neighbourhood.street_signs [FOLDER]
FOLDER, the street folder of the area unless given, holds features.json, the map features that Mapillary found in street photos, and
gtfs.zip, the timetable of the STM. The streets and their posts come from streetlife.bin.
"""

import csv
import gzip
import io
import json
import math
from pathlib import Path
import sys
import zipfile

import numpy as np
import pandas as pd
import shapely as sh
from pyproj import Transformer

from neighbourhood import area, clear_ways
from neighbourhood.area import PUBLIC, WORK, hand

# What each class of detection really is on these streets, checked against the photos themselves.
KINDS = {
    "regulatory--maximum-speed-limit-30--g3": "max30",
    "regulatory--maximum-speed-limit-30--g1": "max30",
    "regulatory--truck-speed-limit-30--g1": "max30",
    "regulatory--maximum-speed-limit-40--g3": "max40",
    "regulatory--maximum-speed-limit-50--g3": "max50",
    "regulatory--maximum-speed-limit-50--g1": "max50",
    "regulatory--truck-speed-limit-50--g1": "max50",
    "warning--school-zone--g2": "school",
    "warning--children--g2": "pupils",
    "warning--playground--g1": "players",
    "warning--road-bump--g2": "bump",
    "warning--pedestrians-crossing--g4": "walkers",
    "warning--stop-ahead--g1": "stopAhead",
    "warning--traffic-signals--g3": "lightsAhead",
    "warning--vehicles-and-others--g1": "shareRoad",
    "regulatory--no-entry--g1": "noEntry",
    "regulatory--yield--g1": "yield",
    "regulatory--keep-right--g4": "keepRight",
    "complementary--obstacle-delineator--g3": "keepRight",
    "regulatory--keep-left--g3": "keepLeft",
    "regulatory--go-straight-or-turn-right--g3": "straightOrRight",
    "regulatory--go-straight-or-turn-left--g3": "straightOrLeft",
    "regulatory--no-straight-through--g2": "straightOnly",
    "regulatory--turn-left-or-right--g3": "leftOrRight",
    "regulatory--turn-right-ahead--g2": "rightOnly",
    "regulatory--turn-left-ahead--g2": "leftOnly",
    "regulatory--turn-left-ahead--g1": "leftOnly",
    "regulatory--no-left-turn--g1": "noLeft",
    "regulatory--no-u-turn--g1": "noTurnBack",
    "regulatory--no-pedestrians--g2": "noWalkers",
    "regulatory--no-heavy-goods-vehicles--g2": "noTrucks",
    # The bar over a lorry reads as one over a car.
    "regulatory--no-parking--g9": "noTrucks",
    "information--bike-route--g2": "bikeRoute",
}
# From the top of a post down.
ORDER = ["noEntry", "yield", "stopAhead", "school", "pupils", "walkers", "players", "bump", "shareRoad", "lightsAhead",
         "max30", "max40", "max50", "noWalkers", "noTurnBack", "noLeft", "noTrucks", "keepRight", "keepLeft",
         "straightOnly", "leftOnly", "rightOnly", "leftOrRight", "straightOrLeft", "straightOrRight", "bikeRoute"]
AGAIN = 9  # metres within which a second sign of a kind is the first one seen again
# The facing of a detection turns towards the camera, which always passes on the same side.
TOWARDS_CAMERA = 20


def apart(a, b):
    return abs(math.atan2(math.sin(a - b), math.cos(a - b)))


class Streets:
    def __init__(self, axes):
        self.parts = [
            (np.array(p), np.array(q), right, left, oneway)
            for points, right, left, _, _, _, oneway, *_ in axes
            for p, q in zip(points, points[1:])
        ]

    def beside(self, at, reach):
        """Distance, foot, heading, offset to the right, widths and direction of the streets near a place."""
        found = []
        for p, q, right, left, oneway in self.parts:
            d = q - p
            long = np.hypot(*d) or 1
            d = d / long
            t = min(max(float((at - p) @ d), 0), long)
            foot = p + d * t
            far = float(np.hypot(*(at - foot)))
            if far < reach:
                across = np.array([-d[1], d[0]])
                found.append((far, foot, d, float((at - foot) @ across), right, left, oneway, 0 < t < long))
        return sorted(found, key=lambda row: row[0])


def facing(streets, at, seen, kind):
    """The heading of a sign: along one of the streets beside it, towards the traffic it speaks to."""
    choices = []
    for _, _, d, off, _, _, oneway, _ in streets[:6]:
        ahead = math.atan2(-d[1], d[0])
        for turn in (0, math.pi):
            h = ahead + turn
            cost = apart(h, seen) if seen is not None else 1
            # Drivers come towards the face, except towards a street they may not enter.
            comes = turn == math.pi
            if oneway and comes == (kind == "noEntry"):
                cost += 1.2
            if not oneway and kind not in ("noEntry", "keepRight", "keepLeft") and (off > 0) != comes:
                cost += 0.35
            choices.append((cost, h))
    return min(choices)[1] if choices else seen


def grouped(found, streets, stands):
    """Signs on posts: rows of x, z, the kind of post they hang on, and each sign with its heading."""
    kept = []
    for kind, at, seen, times in sorted(found, key=lambda f: -f[3]):
        near = streets.beside(at, 16)
        if not near:
            continue
        heading = facing(near, at, seen, kind)
        if any(k == kind and np.hypot(*(a - at)) < AGAIN and apart(h, heading) < 0.8 for k, a, h in kept):
            continue
        kept.append((kind, at, heading))
    posts = []
    for kind, at, heading in sorted(kept, key=lambda k: ORDER.index(k[0])):
        # A sign hangs on what already stands there.
        reached = [(np.hypot(p[0] - at[0], p[1] - at[1]) / reach, name, p) for name, (rows, reach) in stands.items() for p in rows]
        share, name, p = min(reached, key=lambda r: r[0], default=(9, "", None))
        if share < 1:
            spot, own = np.array(p[:2]), name
        else:
            spot, own = beyond_kerb(streets, at), "own"
            if spot is None:
                continue
        for post in posts:
            if np.hypot(*(post[0] - spot)) < (0.1 if own != "own" else 1.6) and sum(apart(h, heading) < 0.8 for _, h in post[2]) < 3:
                if all(k != kind for k, _ in post[2]):
                    post[2].append((kind, heading))
                    break
        else:
            posts.append((spot, own, [(kind, heading)]))
    return posts


def on_right(streets, spot, heading):
    """Whether a sign stands to the right of the drivers it speaks to."""
    far, foot, d, *_ = streets.beside(spot, 20)[0]
    ahead = -np.array([math.cos(heading), -math.sin(heading)])
    return float((spot - foot) @ np.array([-ahead[1], ahead[0]])) > 0


def beyond_kerb(streets, at):
    """The nearest place on a sidewalk, clear of every road."""
    spot = np.array(at, float)
    for _ in range(3):
        for far, foot, d, off, right, left, _, inside in streets.beside(spot, 16):
            if not inside:
                continue
            side = 1 if off > 0 else -1
            least = (right if side > 0 else left) + 0.55
            if far < least:
                spot = foot + np.array([-d[1], d[0]]) * side * least
    inside = [far < (right if off > 0 else left) + 0.3 for far, _, _, off, right, left, _, through in streets.beside(spot, 16) if through]
    return None if any(inside) or np.hypot(*(spot - at)) > 6 else spot


def clear_posts(signs, district, life):
    """Clear buildings and traffic lanes. A divider can carry a sign on pavement."""
    ways = clear_ways.Ways(district, life)
    posts = []
    for row in signs:
        if row[2] == "own" and ways.bad(sh.Point(row[:2])) in ("building", "lane"):
            kept, _, _ = clear_ways.clear_furniture([row], 0.45, ways)
            posts.extend(kept)
        else:
            posts.append(row)
    return posts


def bus_lines(archive, buses, local, osm=()):
    """Rows of x, z and the calls at each stop: line and direction, day lines first."""
    pack = zipfile.ZipFile(archive)
    rows = lambda name: csv.DictReader(io.TextIOWrapper(pack.open(name), "utf-8-sig"))
    stops, codes = {}, {}
    for r in rows("stops.txt"):
        if r.get("location_type") not in (None, "", "0"):
            continue
        stops[r["stop_id"]] = local(float(r["stop_lon"]), float(r["stop_lat"]))
        if r.get("stop_code"):
            codes.setdefault(r["stop_code"], set()).add(r["stop_id"])
    if not stops:
        return []
    posts = [
        (local(e["lon"], e["lat"]), e["tags"].get("ref"))
        for e in osm
        if e["type"] == "node" and e.get("tags", {}).get("highway") == "bus_stop"
    ]
    near, places = {}, np.array(list(stops.values()))
    for x, z, *_ in buses:
        # Street furniture moves to the curb. A unique nearby post can still
        # name a timetable point farther along the same corner by its STM code.
        refs = [ref for point, ref in posts if math.dist(point, (x, z)) < 8]
        if len(refs) == 1:
            matches = [k for k in codes.get(refs[0], ()) if math.dist(stops[k], (x, z)) < 40]
            if len(matches) == 1:
                near[(x, z)] = matches[0]
                continue
        away = np.hypot(*(places - (x, z)).T)
        far, stop = min((float(d), k) for d, k in zip(away, stops) if d == away.min())
        if far < 15:
            near[(x, z)] = stop
    trips = {r["trip_id"]: (r["route_id"], r["trip_headsign"].split(" ")[0]) for r in rows("trips.txt")}
    calls = {stop: {} for stop in near.values()}
    # Six million rows, of which a few thousand are at these stops.
    for part in pd.read_csv(pack.open("stop_times.txt"), usecols=["trip_id", "stop_id"], dtype=str, keep_default_na=False, encoding="utf-8-sig", chunksize=1_000_000):
        part = part[part["stop_id"].isin(list(calls))]
        for trip, stop in zip(part["trip_id"], part["stop_id"]):
            call = trips[trip]
            calls[stop][call] = calls[stop].get(call, 0) + 1
    out = []
    for (x, z), stop in near.items():
        # A handful of trips is a detour, not a line on the plate.
        usual = [c for c, n in calls[stop].items() if n > 8]
        usual.sort(key=lambda c: (c[0].startswith("3") and len(c[0]) == 3, int(c[0])))
        said = [f"{line} {way}" if way in ("Nord", "Sud", "Est", "Ouest") else line for line, way in usual]
        if said:
            out.append([x, z, *dict.fromkeys(said)])
    return out


def build(folder):
    to_metres = Transformer.from_crs(4326, 2950, always_xy=True)

    def local(lon, lat):
        x, y = to_metres.transform(lon, lat)
        return area.local(x, y)

    life = json.loads(gzip.decompress((PUBLIC / "district/streetlife.bin").read_bytes()))
    streets = Streets(life["axes"])
    found = []
    for f in json.loads((folder / "features.json").read_text()):
        kind = KINDS.get(f["object_value"])
        if not kind:
            continue
        a = f.get("aligned_direction")
        seen = None if a is None else math.radians(90 - (a - TOWARDS_CAMERA))
        at = np.array(local(*f["geometry"]["coordinates"]))
        # The city's record of cycle routes already has this one.
        if kind == "bikeRoute" and any(np.hypot(x - at[0], z - at[1]) < AGAIN for x, z, _, route in life["bikeSigns"] if route):
            continue
        found.append((kind, at, seen, f["seen"] if "seen" in f else len(f.get("images", {}).get("data", []))))
    stands = {"signals": (life["signals"], 4.5), "lamps": (life["lamps"], 4), "poles": (life["poles"], 3.5)}
    # The arrow below the sign of a bump points at the road.
    named = lambda kind, spot, h: "bumpLeft" if kind == "bump" and not on_right(streets, spot, h) else kind
    signs = [
        [round(float(spot[0]), 2), round(float(spot[1]), 2), own, [[named(k, spot, h), round(h, 2)] for k, h in hung]]
        for spot, own, hung in grouped(found, streets, stands)
    ]
    boards = []
    # The board that names a park, where a photo shows its words: longitude, latitude and its face.
    for lon, lat, face in hand("boards_seen.json", []):
        at = np.array(local(lon, lat))
        _, foot, d, off, right, left, *_ = streets.beside(at, 120)[0]
        # The photo was placed in the middle of the park, but shows the edge of a street beside it.
        # On the grass, across the sidewalk, and read by who walks along the street.
        spot = foot + np.array([-d[1], d[0]]) * (right + 4.2 if off > 0 else -left - 4.2)
        boards.append([round(float(spot[0]), 2), round(float(spot[1]), 2), round(math.atan2(-d[1], d[0]), 2), face])
    district = json.loads(gzip.decompress((PUBLIC / "district/district.bin").read_bytes()))
    signs = clear_posts(signs, district, life)
    osm = json.loads((folder / "osm.json").read_text())["elements"]
    return {"signs": signs, "boards": boards, "lines": bus_lines(folder / "gtfs.zip", life["buses"], local, osm)}


if __name__ == "__main__":
    data = build(Path(sys.argv[1]) if sys.argv[1:] else WORK / "street")
    out = PUBLIC / "signs/wayside.bin"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(gzip.compress(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0))
    print({k: len(v) for k, v in data.items()}, out.stat().st_size, "bytes")
