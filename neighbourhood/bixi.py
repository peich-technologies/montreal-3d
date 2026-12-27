"""Set the real BIXI stations along the streets of the district.

Usage: python -m neighbourhood.bixi FOLDER
FOLDER, or else the folder of the city, keeps the station lists of BIXI Montréal's open feed. The live feed only knows the stations
that stand today, so both networks come from dated copies: spring and autumn of 2026 for the season,
December for the winter one.

The feed gives one point, up to 25 m from the row. `bixi_seen.json` holds the rows that dated public
street photographs show, read against the city's kerbs. The others follow the rule that those rows
obey: a station stands on the street its name gives first, on the side of its point, from the corner
outwards. All coordinates are district metres: x grows east, z grows south.
"""

import gzip
import json
import math
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

import numpy as np
import shapely as sh

from neighbourhood import area

PUBLIC = area.PUBLIC / "district"
OUT = area.PLACE / "bixiStations.json"
FEED = "https://web.archive.org/web/{}id_/https://gbfs.velobixi.com/gbfs/en/station_information.json"
LISTS = {"spring": "20260622033936", "autumn": "20261106182028", "winter": "20261207163438"}

ROAD, WALK = 0, 1
# Metres from dock to dock, for the pay station and for the panel at the end. The first was
# measured on 14 to 32 m long rows of known size.
PITCH, KIOSK, PANEL = 0.76, 0.76, 0.9
# From the kerb to the middle of the docks, and what a bicycle needs behind them.
FROM_KERB, BIKE, BACK = 0.42, 1.55, 0.35


def length(docks):
    return docks * PITCH + KIOSK + PANEL


def footprint(row):
    """The ground that a station covers with its bicycles."""
    c, s = math.cos(row["heading"]), math.sin(row["heading"])
    half = length(row["docks"]) / 2
    corners = [(-BACK, -half), (BIKE, -half), (BIKE, half), (-BACK, half)]
    return sh.Polygon([(row["x"] + u * c + v * s, row["z"] - u * s + v * c) for u, v in corners])


def plain(name):
    text = unicodedata.normalize("NFD", name.casefold())
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"\bst(?=\b)", "saint", re.sub(r"[-'’.]", " ", text))
    return " ".join(text.split())


def streets_in(name):
    """The crossing streets in the name of a station, without the small words before them."""
    inner = re.search(r"\((.*/.*)\)", name)
    parts = (inner.group(1) if inner else name).split("/")
    return [re.sub(r"^((de|du|des|la|le|l|d) )+", "", plain(p)) for p in parts]


def same_street(short, full):
    return f" {short} " in f" {plain(full)} "


def newest(*lists):
    """Every station of a season, where it stood last."""
    found = {}
    for stations in lists:
        found.update(stations)
    return found


def unit(v):
    return np.asarray(v, float) / np.hypot(*v)


def right_of(d):
    return np.array([-d[1], d[0]])


class Axis:
    """One block of a street, with what `streetlife.bin` knows about its kerbs."""

    def __init__(self, row):
        points, right, left, a, b = row[:5]
        self.line = sh.LineString(points)
        self.kerbs = {1: right, -1: left}
        self.clear = (a or 0, b or self.line.length)

    def at(self, s):
        return np.array(self.line.interpolate(s).coords[0])

    def way(self, s):
        return unit(self.at(min(s + 1, self.line.length)) - self.at(max(s - 1, 0)))

    def beside(self, p):
        """Metres along the axis and to its right."""
        s = self.line.project(sh.Point(p))
        return s, float(np.dot(np.asarray(p) - self.at(s), right_of(self.way(s))))


class Town:
    def __init__(self, axes, walks, plates, names, hydrants, houses=None, road=None, trees=(), standing=()):
        self.axes = [Axis(a) for a in axes]
        self.walks = sh.STRtree(walks)
        self.plates, self.names, self.hydrants = plates, names, hydrants
        self.houses = houses if houses is not None else sh.Polygon()
        self.road = road if road is not None else sh.Polygon()
        self.trees = sh.MultiPoint([t[:2] for t in trees])
        # Those, lamps and whatever else already stands in the ground.
        self.standing = sh.MultiPoint([t[:2] for t in (*trees, *standing)])

    def street(self, name, p):
        """The block that a station stands on: the nearest one of the street that its name gives first."""
        near = sorted(self.axes, key=lambda a: a.line.distance(sh.Point(p)))[:8]
        first = streets_in(name)[0]
        ways = [
            turn
            for x, z, a, u, b, v in self.plates
            for n, turn in ((a, u), (b, v))
            if math.hypot(x - p[0], z - p[1]) < 45 and same_street(first, self.names[n])
        ]
        if ways:
            along = np.array([math.cos(ways[0]), -math.sin(ways[0])])
            right = [a for a in near if abs(np.dot(a.way(a.beside(p)[0]), along)) > 0.9]
            if right and right[0].line.distance(sh.Point(p)) < 30:
                return right[0]
        return near[0]

    def kerb(self, axis, s, side):
        """How far the sidewalk is from the axis."""
        o, n = axis.at(s), right_of(axis.way(s)) * side
        ray = sh.LineString([o, o + n * 16])
        hits = [ray.intersection(self.walks.geometries[i]) for i in self.walks.query(ray, predicate="intersects")]
        return min((h.distance(sh.Point(o)) for h in hits), default=axis.kerbs[side] or math.nan)

    def kerbs(self, axis, s, side, long):
        return np.array([self.kerb(axis, np.clip(t, 0, axis.line.length), side) for t in np.arange(s - long / 2, s + long / 2 + 0.1, 1.0)])

    def free(self, axis, s, side, long):
        """Whether a row fits there: a straight kerb, clear of the corners and of hydrants."""
        lo, hi = s - long / 2, s + long / 2
        if lo < axis.clear[0] + 2 or hi > axis.clear[1] - 2:
            return False
        kerbs = self.kerbs(axis, s, side, long)
        if not np.isfinite(kerbs).all() or np.ptp(kerbs) > 0.6:
            return False
        for h in self.hydrants:
            t, off = axis.beside(h[:2])
            if lo - 1.5 < t < hi + 1.5 and abs(off * side - kerbs.mean()) < 3:
                return False
        # Where the kerb bends, the ends of a straight row would stand on the sidewalk.
        x, z, heading, *_ = self.at_kerb(axis, s, side, long, axis.way(s))
        ground = footprint({"x": x, "z": z, "heading": heading, "docks": round((long - KIOSK - PANEL) / PITCH)}).buffer(-0.3, join_style="mitre")
        return not len(self.walks.query(ground, predicate="intersects"))

    def place(self, name, p, docks, seen=None):
        """x, z, heading, the end with the panel, and whether it is on the road."""
        long = length(docks)
        if seen:
            first, last = np.array(seen["row"], float)
            middle, along = (first + last) / 2, unit(last - first)
            axis = min(self.axes, key=lambda a: a.line.distance(sh.Point(middle)))
            if "open" in seen:
                out = unit(np.array(seen["open"]) - along * np.dot(seen["open"], along))
                if seen["stands"] == "road":
                    return self.row(middle, out, -along, ROAD)
                return self.off_the_road(middle, out, -along, docks, seen=True)
            s, off = axis.beside(middle)
            return self.at_kerb(axis, s, int(math.copysign(1, off)), long, -along)
        axis = self.street(name, p)
        s, off = axis.beside(p)
        side = int(math.copysign(1, off))
        away = 1 if s < axis.line.length / 2 else -1
        if abs(off) > self.kerb(axis, s, side) + 2.2:
            return self.off_the_road(np.array(p, float), -right_of(axis.way(s)) * side, -axis.way(s) * away, docks)
        start = s + away * long / 2
        shifts = [0] + [sign * k for k in np.arange(0.5, 30, 0.5) for sign in (1, -1)]
        spot = next((start + away * k for k in shifts if self.free(axis, start + away * k, side, long)), None)
        if spot is None:
            spot = float(np.clip(start, long / 2, max(long / 2, axis.line.length - long / 2)))
            print("no free kerb for", name)
        return self.at_kerb(axis, spot, side, long, -axis.way(spot) * away)

    def off_the_road(self, at, out, corner, docks, seen=False):
        """The nearest place where its bicycles touch neither the road nor a house nor what stands there.

        A row that a photo shows only gives way to trees, and stays close by."""
        near = [(k, j) for k in np.arange(-4, 4.1, 0.25) for j in np.arange(-4, 4.1, 0.5)]
        far = [(k, j) for k in np.arange(-30, 31) for j in np.arange(-30, 31) if max(abs(k), abs(j)) > 4]
        standing = self.trees if seen else self.standing
        for k, j in [*sorted(near, key=lambda s: math.hypot(*s)), *([] if seen else sorted(far, key=lambda s: math.hypot(*s)))]:
            row = self.row(at + out * k + right_of(out) * j, out, corner, WALK)
            ground = footprint({"x": row[0], "z": row[1], "heading": row[2], "docks": docks})
            if ground.distance(self.road) > 0.2 and ground.distance(self.houses) > 1 and not ground.dwithin(standing, 0.3):
                return row
        print("no free ground at", at)
        return self.row(at, out, corner, WALK)

    def at_kerb(self, axis, s, side, long, corner):
        kerbs = self.kerbs(axis, s, side, long)
        way = axis.way(s)
        at = axis.at(s) + right_of(way) * side * (np.nanmin(kerbs) - FROM_KERB)
        return self.row(at, -right_of(way) * side, corner, ROAD)

    @staticmethod
    def row(at, out, corner, stands):
        heading = math.atan2(-out[1], out[0])
        panel = 1 if np.dot([math.sin(heading), math.cos(heading)], corner) > 0 else -1
        return float(at[0]), float(at[1]), heading, panel, stands


def read(name):
    return json.loads(gzip.open(PUBLIC / f"{name}.bin").read())


def polygons(rows):
    return [sh.Polygon(r[0], r[1:]).buffer(0) for r in rows]


def published():
    plan, life = read("district"), read("streetlife")
    houses = sh.union_all(polygons([b["rings"] for b in plan["buildings"]]))
    road = sh.union_all(polygons(plan["road"]) + polygons(plan["junction"]))
    standing = [row for kind in ("hydrants", "lamps", "poles", "signals", "stops", "buses", "racks", "post") for row in life[kind]]
    return Town(life["axes"], polygons(plan["walk"]), life["plates"], life["names"], life["hydrants"], houses, road, plan["trees"], standing)


def archived(taken):
    request = urllib.request.Request(FEED.format(taken), headers={"User-Agent": "open-map-reader/1.0"})
    data = urllib.request.urlopen(request, timeout=90).read()
    return gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data


def lists(folder, city=area.CITY, archived=archived):
    """The stations of each date. The copies lie in the folder of the area or of the whole city, and are fetched when absent.

    Some networks cannot reach the archive. The feed of the day, which comes with the city's files, then stands in: in
    December it has the winter network, nearly all of which stands in summer too. The other summer stations are missing."""
    found = []
    for name, taken in LISTS.items():
        shared = city / f"bixi-{name}.json"
        path = next((p for p in (folder / f"stations-{name}.json", shared) if p.exists()), None)
        if not path:
            try:
                shared.write_bytes(archived(taken))
                path = shared
            except OSError as error:
                path = city / "bixi.json"
                if not path.exists():
                    raise SystemExit(f"No list of BIXI stations for {name}: {error}") from None
                print(f"The archive does not answer ({error}). The feed of the day stands in for {name}: stations that were away on that day are missing", flush=True)
        found.append({s["short_name"]: s for s in json.loads(path.read_text())["data"]["stations"]})
    return found


def build(folder):
    from pyproj import Transformer

    transform = Transformer.from_crs(4326, 2950, always_xy=True).transform
    spring, autumn, winter = lists(folder)
    town, seen = published(), area.hand("bixi_seen.json", {})
    # A few metres past the boundary, the other side of its last streets is still drawn.
    edge = sh.Polygon(read("district")["boundary"][0]).buffer(30)
    rows = []
    for season, stations in (("summer", newest(spring, autumn)), ("winter", winter)):
        for key, s in sorted(stations.items()):
            x, y = transform(s["lon"], s["lat"])
            p = area.local(x, y)
            if not edge.contains(sh.Point(p)):
                continue
            same = next((r for r in rows if r["id"] == key and math.dist(r["point"], p) < 3), None)
            if same:
                same[season] = True
                continue
            at_home = season == "summer" or key not in newest(spring, autumn) or math.dist(p, seen.get(key, {}).get("row", [p])[0]) < 40
            x, z, heading, panel, stands = town.place(s["name"], p, s["capacity"], seen.get(key) if at_home else None)
            rows.append({
                "id": key, "name": s["name"], "docks": s["capacity"], "x": round(x, 2), "z": round(z, 2),
                "heading": round(heading, 3), "panel": panel, "raised": stands == WALK and not town.road.contains(sh.Point(x, z)),
                "summer": season == "summer", "winter": season == "winter", "seen": bool(at_home and key in seen), "point": p,
            })
    return rows


if __name__ == "__main__":
    rows = build(Path(sys.argv[1]))
    for r in rows:
        del r["point"]
    OUT.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n")
    print(len(rows), "rows,", sum(r["summer"] for r in rows), "in summer,", sum(r["winter"] for r in rows), "in winter,", sum(r["docks"] for r in rows if r["summer"]), "docks")
