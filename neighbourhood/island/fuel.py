"""Put every fuel station of the island on the light layer, with the plan that `neighbourhood/fuel.py` makes.

    python -m neighbourhood.island.fuel FOLDER montreal.osm.pbf uniteevaluationfonciere.zip limits.geojson

FOLDER keeps what is read from the sources: the province's register of stations, what OpenStreetMap has
around them and the lots of the property roll. All of them cover the whole island, the linked cities too.
The roofs, streets, sidewalks and water are those of the published tiles, which the page draws.

`fuelSeen.json` has what somebody read by eye in the aerial pictures of the province, where the other
sources do not settle it: canopies, open pumps, shops and entrances. A reading wins over every rule and goes
into `fuelRegister.json` with its station. A station takes its canopy from the first source that has one
(`canopy` in `fuelRegister.json`):

- `picture`: the outline read in the aerial picture, or `none` where the picture shows open pumps
- `area`: the plan that a detailed neighbourhood already has
- `openmap`: the outline in OpenStreetMap, moved to where the city's survey has it
- `survey`: the roof of the city's survey on the lot that looks most like a canopy, by its height and place
- `plan`: no outline anywhere, so a canopy of a usual size on the free part of the lot, along its street

Writes `street/public/fuel/<i>_<j>.json` for every near tile that a station touches, the list of those
tiles for the page, and `fuelRegister.json`: every open station of the register with its borough and its
tile, or the reason why it is not on the map.
"""

import gzip
import json
import math
import pickle
import shutil
import sys
from pathlib import Path

import numpy as np
import shapely as sh
from shapely import affinity

from neighbourhood import fuel
from neighbourhood.area import AREAS
from neighbourhood.island.buildings import STREET, YARD
from neighbourhood.island.frame import E, N, NEAR, ROOT
from neighbourhood.island.read_tiles import Tiles

PUBLIC = ROOT / "street/public"
OUT = PUBLIC / "fuel"
LISTED = ROOT / "street/app/villeray/island/fuelTiles.json"
SEEN = ROOT / "neighbourhood/island/fuelSeen.json"
REGISTER = ROOT / "neighbourhood/island/fuelRegister.json"
# Metres around a listed place in which the sources are kept, and in which a station may really lie.
AROUND, STRAY = 300, 260
# A canopy clears a truck, and a shop of one floor is lower. Metres above the ground, and square metres.
CANOPY_HEIGHTS, CANOPY_AREAS = (5, 6.2), (45, 760)
# The least width of a shop that shares its roof with the canopy, and the size from which a roof may be both.
SHOP_WIDTH, WHOLE = 10.6, 250
# Square metres from which a building is a shopping centre.
MALL = 10_000
# Length along the pumps and width of a canopy that nobody drew, the largest that fits first.
USUAL_CANOPIES = [(21, 9), (15, 8.5), (10, 7.5), (8, 6)]


def page(points):
    """From EPSG:2950 to the metres of the page."""
    return points[:, :2] * [1, -1] + [-E, N]


def readings():
    """What was read in the aerial pictures, by the address and the brand of a station."""
    return {(s["address"], s["brand"]): {k: v for k, v in s.items() if k not in ("address", "brand")} for s in json.loads(SEEN.read_text())["stations"]}


def seen_islands(lines):
    """Pump islands from their two ends: middle and way."""
    return [((x0 + x1) / 2, (z0 + z1) / 2, math.atan2(z1 - z0, x1 - x0)) for x0, z0, x1, z1 in lines]


def slab_under(pumps, shop):
    """The concrete that open pumps stand on, with room for a car to each side."""
    each = [affinity.rotate(sh.box(x - 4, z - 3.4, x + 4, z + 3.4), way, origin=(x, z), use_radians=True) for x, z, way in pumps]
    return fuel.largest(sh.union_all(each).convex_hull.difference(shop.buffer(1, join_style="mitre")))


def seen_gates(points, near):
    """Entrances with their way out, which is that to the nearest street of the open map."""
    streets = [g for t, g in near if t.get("highway") in fuel.WIDTHS and g.geom_type == "LineString"]
    found = []
    for p in points:
        (x, z), (u, v) = sh.shortest_line(sh.Point(p), min(streets, key=sh.Point(p).distance)).coords
        found.append((x, z, math.atan2(v - z, u - x)))
    return found


def kept(path, make):
    """What a slow step found, from the folder of the sources when it is there."""
    if not path.exists():
        path.write_bytes(pickle.dumps(make()))
    return pickle.loads(path.read_bytes())


def mapped(extract, spots):
    """Buildings, streets and fuel records of OpenStreetMap around some places: (tags, outline as WKB)."""
    import osmium
    from pyproj import Transformer
    from scipy.spatial import cKDTree

    to_map, back = Transformer.from_crs(4326, 2950, always_xy=True).transform, Transformer.from_crs(2950, 4326, always_xy=True).transform
    places = np.column_stack(back(spots[:, 0] + E, N - spots[:, 1]))
    tree = cKDTree(places * [0.7, 1])
    close = lambda lon, lat: tree.query([lon * 0.7, lat])[0] < AROUND / 111_000
    make, found = osmium.geom.WKBFactory(), []
    for thing in osmium.FileProcessor(str(extract)).with_locations().with_areas().with_filter(osmium.filter.KeyFilter("amenity", "building", "highway")):
        tags = dict(thing.tags)
        if thing.is_node() and tags.get("amenity") in ("fuel", "car_wash") and close(thing.lon, thing.lat):
            shape = sh.Point(thing.lon, thing.lat)
        elif thing.is_way() and "highway" in tags and any(close(n.lon, n.lat) for n in [*list(thing.nodes)[::3], thing.nodes[-1]]):
            shape = sh.from_wkb(bytes.fromhex(make.create_linestring(thing)))
        elif thing.is_area() and "highway" not in tags and ("building" in tags or tags.get("amenity") in ("fuel", "car_wash")):
            first = next((ring[0] for ring in thing.outer_rings()), None)
            if first is None or not close(first.lon, first.lat):
                continue
            shape = fuel.largest(sh.from_wkb(bytes.fromhex(make.create_multipolygon(thing))))
        else:
            continue
        found.append((tags, sh.to_wkb(sh.transform(shape, lambda p: page(np.column_stack(to_map(p[:, 0], p[:, 1])))))))
    return found


def rolled(roll, spots):
    """The lots of the property roll around some places: (use, outline as WKB)."""
    import pyogrio

    rows = pyogrio.read_dataframe(f"/vsizip/{roll}", columns=["CODE_UTILI"]).to_crs(2950)
    shapes = sh.transform(sh.force_2d(rows.geometry.values), page)
    near = np.unique(sh.STRtree(shapes).query(sh.points(spots), predicate="dwithin", distance=AROUND)[1])
    return [(str(rows["CODE_UTILI"].iloc[k]), sh.to_wkb(shapes[k])) for k in near]


def boroughs(limits):
    """The boroughs of Montréal and the linked cities by name."""
    import pyogrio

    rows = pyogrio.read_dataframe(limits).to_crs(2950)
    return dict(zip(rows["NOM"], sh.transform(sh.force_2d(rows.geometry.values), page)))


def shifted(s, dx, dz):
    """A station with all its places moved."""
    move = lambda ring: ring and [[round(x + dx, 2), round(z + dz, 2)] for x, z in ring]
    at = lambda spot: spot and [round(spot[0] + dx, 2), round(spot[1] + dz, 2), *spot[2:]]
    return {**s, "x": round(s["x"] + dx, 2), "z": round(s["z"] + dz, 2), **{k: move(s[k]) for k in ("canopy", "shop", "wash", "ground")}, "sign": at(s["sign"]), "islands": [at(i) for i in s["islands"]], "mouths": [at(m) for m in s["mouths"]]}


def drawn_by_areas():
    """The stations that a neighbourhood has a plan for, in the metres of the page, and whether visitors see that one."""
    found = []
    for area in AREAS.values():
        path = PUBLIC / area["base"].strip("/") / "place/fuelStations.json"
        if not path.exists():
            continue
        dx, dz = area["origin"][0] - E, N - area["origin"][1]
        for s in json.loads(path.read_text())["stations"]:
            found.append((shifted(s, dx, dz), area["slug"], bool(area.get("released"))))
    return found


def alike(a, b):
    """Whether two names of a brand say the same."""
    a, b = ("".join(c for c in (name or "").lower() if c.isalpha()) for name in (a, b))
    return bool(a and b) and (a in b or b in a)


def found_at(s, records, lots, taken):
    """Where a station of the register really is: there, or at the record of its brand in the open map close by."""
    spot = sh.Point(s["x"], s["z"])
    if any(g.distance(spot) < 6 for _, g in lots) or any(g.distance(spot) < 25 for _, g in records):
        return spot, False
    near = [g for t, g in records if alike(t.get("brand", t.get("name")), s["brand"]) and g.distance(spot) < STRAY and not any(g.distance(o) < 25 for o in taken)]
    return (min(near, key=spot.distance).centroid, True) if near else (spot, False)


def like_a_canopy(body, shape, lot, road, named):
    """How much a surveyed roof looks like the canopy of its lot. On 77 lots with both, the best was the canopy on 73."""
    # A canopy is a little over five metres high, stands free of the edges of its lot and near the street.
    height = min(2, abs(body["tall"] - 5.35) * 1.5) if body["measured"] else 0.75
    # Of two that are as good the wider one is the canopy: the shop of a small lot is a booth.
    wide = min(250, shape.area) / 1000
    return min(5, lot.exterior.distance(shape)) / 5 - height - min(30, shape.distance(road)) / 20 - (shape.intersection(named).area > 0.4 * shape.area) + wide


def parts_of(shape, built):
    """A surveyed roof, or the buildings that the open map has in its place where two touch."""
    parts = [g.intersection(shape) for _, g in built if g.intersection(shape).area > 0.85 * g.area]
    if len(parts) < 2 or shape.area < WHOLE or sh.union_all(parts).area < 0.8 * shape.area:
        return [shape]
    return [fuel.largest(g) for g in parts]


def surveyed_canopy(bodies, lot, road, built):
    """The roof on a lot that looks most like its canopy, without what the open map knows as the shop below it."""
    own = [(b, g) for b, g in bodies if g.area > 25 and g.intersection(lot).area > 0.5 * g.area]
    named = sh.union_all([g for t, g in built if t["building"] not in ("yes", "roof") or t.get("amenity") == "car_wash" or "shop" in t])
    likely = [(b, part) for b, g in own for part in parts_of(g, built) if CANOPY_AREAS[0] < part.area < CANOPY_AREAS[1]]
    if len(own) == 1:
        # Alone on its lot a roof is the shop, unless it is as high as canopies are.
        likely = [(b, g) for b, g in likely if b["measured"] and CANOPY_HEIGHTS[0] <= b["tall"] <= CANOPY_HEIGHTS[1]]
    if not likely:
        return None
    shape = max(likely, key=lambda one: like_a_canopy(*one, lot, road, named))[1]
    shops = [g for t, g in built if not fuel.is_roof(t) and 0.1 * shape.area < g.intersection(shape).area < 0.75 * shape.area]
    # A shop is wider than the bar over the pumps and the stem between them, where all three are one roof.
    thick = shape.buffer(-SHOP_WIDTH / 2, join_style="mitre").buffer(SHOP_WIDTH / 2, join_style="mitre").intersection(shape)
    bar = fuel.largest(shape.difference(thick.buffer(0.3, join_style="mitre")).buffer(-1, join_style="mitre").buffer(1, join_style="mitre"))
    if shape.area > WHOLE and 0.25 * shape.area < thick.area < 0.7 * shape.area and bar.area > CANOPY_AREAS[0] * 1.5:
        return bar
    if len(own) == 1 and shape.area > WHOLE and thick.area >= 0.7 * shape.area:
        return None
    if shops:
        open_ = fuel.largest(shape.difference(sh.union_all(shops).buffer(0.5, join_style="mitre")).buffer(-1, join_style="mitre").buffer(1, join_style="mitre"))
        return open_ if open_.area > CANOPY_AREAS[0] else None
    return shape


def usual_canopy(spot, lot, road, walks, bodies, axes):
    """A canopy of a usual size on the free part of a lot, along the street and before the shop."""
    yard = lot if lot is not None else spot.buffer(28)
    near = [a for a in axes if a[0].distance(yard) < 60]
    if not near:
        return None
    # It runs along the busiest street beside it.
    line = max(near, key=lambda a: a[2] - a[0].distance(yard) / 2)[0]
    at = line.project(spot)
    a, b = (np.array(line.interpolate(max(0, at + d)).coords[0]) for d in (-6, 6))
    turn = math.atan2(*(b - a)[::-1])
    solid = sh.union_all([g for _, g in bodies]) if bodies else sh.Polygon()
    for beside, off_road, off_walk in ((4.5, 3.5, 3), (1.5, 1.5, 0.5)):
        free = yard.difference(sh.union_all([solid.buffer(beside), road.buffer(off_road), walks.buffer(off_walk)]))
        found = placed_on(free, yard, spot, solid, turn)
        if found is not None:
            return found
    return None


def placed_on(free, yard, spot, solid, turn):
    """The largest usual canopy that fits on free ground, at the distance from the shop that cars need."""
    sh.prepare(free)
    x0, z0, x1, z1 = yard.intersection(spot.buffer(60)).bounds
    places = [(x, z) for x in np.arange(x0, x1, 1.5) for z in np.arange(z0, z1, 1.5) if free.contains(sh.Point(x, z))]
    for long, wide in USUAL_CANOPIES:
        fits = []
        for way in (turn, turn + math.pi / 2):
            box = affinity.rotate(sh.box(-long / 2, -wide / 2, long / 2, wide / 2), way, origin=(0, 0), use_radians=True)
            fits += [(abs(way - turn) * 6 + (min(abs(solid.distance(sh.Point(p)) - 13), 25) if not solid.is_empty else 0) + spot.distance(sh.Point(p)) / 4, box_) for p in places if free.contains(box_ := affinity.translate(box, *p))]
        if fits:
            return min(fits, key=lambda f: f[0])[1]
    return None


def tidied(shape, slack=0.15):
    return fuel.largest(shape.simplify(slack))


def to_the_street(lot, street, held, most=5):
    """A lot with the strip of public ground between it and its sidewalk, which belongs to no lot of the roll."""
    strip = lot.buffer(most, join_style="mitre").intersection(street.buffer(most)).difference(sh.union_all([lot, street.buffer(0.05), held.buffer(0.3)]))
    # Only what joins the two counts, and not the end of a lane or the back of the lot.
    joins = [g for g in fuel.parts(strip) if g.distance(street) < 0.2 and g.distance(lot) < 0.2 and g.buffer(0.3).intersection(lot.exterior).length > 4]
    return fuel.largest(sh.union_all([lot, *joins]).buffer(0.2, join_style="mitre").buffer(-0.2, join_style="mitre"))


def planned(s, spot, lot, near, bodies, tiles, axes, how, held, seen):
    """The whole plan of a station, or the reason why there is none. What was `seen` in a picture comes first."""
    area = spot.buffer(95)
    squares = tiles.around(area)
    road, walks, water = (sh.union_all([t.grounds[kind].intersection(area) for t in squares]) for kind in ("road", "walk", "water"))
    built = [(t, g) for t, g in near if "building" in t and g.geom_type == "Polygon" and g.area > 12]
    pumps = seen_islands(seen["islands"]) if "islands" in seen else None
    ring = lambda key: sh.Polygon(seen[key]) if seen.get(key) else None
    if pumps:
        canopy, solid, how["canopy"] = slab_under(pumps, sh.union_all([g for _, g in bodies])), False, "none"
    elif seen.get("canopy"):
        canopy, solid, how["canopy"] = ring("canopy"), False, "picture"
    else:
        canopy, solid = fuel.canopy_of(built, spot)
        how["canopy"] = "openmap"
    if canopy is None and lot is not None:
        canopy, solid = fuel.canopy_of([(t, g) for t, g in built if g.intersection(lot).area > 0.6 * g.area], spot, 60)
    if canopy is not None and how["canopy"] == "openmap" and canopy.intersection(road).area > 2:
        canopy = None
    if canopy is None:
        solid, how["canopy"] = False, "survey"
        canopy = surveyed_canopy([(b, g) for b, g in bodies if g.distance(spot) < 60], lot, road, built) if lot is not None else None
    if canopy is None:
        how["canopy"] = "plan"
        canopy = usual_canopy(spot, lot or how["yard"], road, walks, [(b, g) for b, g in bodies if g.distance(spot) < 90], axes)
    if canopy is None:
        inside = any(g.area > MALL and g.contains(spot) for _, g in bodies)
        return "the register has it inside a shopping centre, and no other map shows it" if inside else "no free place for a canopy"
    canopy = tidied(canopy)
    # The city's own outlines of the roofs that touch it win over the open map.
    roofs = [(b, g) for b, g in bodies if g.distance(spot) < 60 and (g.intersection(canopy).area > 8 or lot is not None and g.intersection(lot).area > 0.6 * g.area)]
    surveyed = sh.union_all([g for _, g in roofs]) if roofs else None
    if how["canopy"] == "openmap" and surveyed is not None and surveyed.intersection(canopy).area > 0.5 * canopy.area:
        moved = fuel.settled(canopy, surveyed)
        canopy = canopy if moved.intersection(road).area > 2 else moved
    shop, wash, bay = fuel.shop_of(canopy, solid, built, near, surveyed, lot)
    wash = [ring("wash")] if seen.get("wash") else wash
    if seen.get("shop"):
        shop = tidied(ring("shop").difference(canopy.buffer(0.02)))
        bay = next((g.centroid for t, g in near if t.get("amenity") == "car_wash" and g.distance(shop) < 4), None) if not wash else None
    if shop is not None and shop.intersection(road).area > 2:
        shop = None
    # The front of a shop inside a larger building is a thin strip along its wall, and the building stays.
    counter = shop is not None and lot is None and any(g.area > 420 and g.intersection(shop).area > 0.3 * shop.area for _, g in built if not g.equals(canopy)) and shop.area < 40
    lines = fuel.lines_of(near)
    street, ways = road.union(walks), walks
    if street.distance(canopy) > 25:
        street = ways = lines
        how["street"] = "openmap"
    station = sh.union_all([canopy, *([shop] if shop is not None else []), *wash])
    others = sh.union_all([water, *(g.difference(station.buffer(0.8)) for _, g in bodies if g.distance(spot) < 95)])
    heights = {id(g): b["tall"] for b, g in bodies if b["measured"]}

    def tall(shape):
        over = max(((g.intersection(shape).area, heights[id(g)]) for _, g in bodies if id(g) in heights), default=(0, None))
        return over[1] if over[0] > 0.5 * shape.area else None

    if lot is not None:
        lot = to_the_street(lot, street, held)
    row = fuel.lay(s, canopy, shop, lot, street, ways, lines, others, [], tall, wash, bay, pumps, seen_gates(seen.get("mouths", []), near))
    if not row["islands"]:
        return "no room for pumps"
    if row["sign"] is None:
        row["sign"] = corner_sign(row, road if not road.is_empty else lines, station)
        how["sign"] = "nearest corner"
    how["counter"] = counter
    return row


def corner_sign(row, street, station):
    """A price sign at the corner of the forecourt nearest to the street, where its front touches no sidewalk."""
    ground = sh.Polygon(row["ground"])
    pumps = sh.union_all([sh.Point(p[:2]).buffer(4.5) for p in row["islands"]])
    room = ground.buffer(-1.5, join_style="mitre").difference(sh.union_all([station.buffer(1.5), pumps]))
    if room.is_empty:
        return None
    at, to = (np.array(c) for c in sh.shortest_line(room, street).coords)
    along = (to - at)[::-1] * [-1, 1]
    return fuel.spot((*at, math.atan2(along[1], along[0])))


def own_parts(s):
    return [sh.Polygon(ring) for ring in (s["canopy"], s["shop"], s["wash"]) if ring]


def cleared(stations, tiles, counters):
    """What the plain city loses to the stations: by tile, the buildings that go and the outlines of what is left of others."""
    found = {}
    for k, s in enumerate(stations):
        whole = sh.union_all([g for g in own_parts(s)[: 1 if k in counters else 3]]).buffer(0)
        for tile in tiles.around(whole.buffer(80)):
            for n in sh.STRtree(tile.shapes).query(whole, predicate="intersects"):
                body, shape = tile.bodies[n], tile.shapes[n]
                over = shape.intersection(whole).area
                if over < 3 and over < 0.1 * shape.area:
                    continue
                own = found.setdefault((tile.i, tile.j), {})
                before = own.get(n, [(body["rings"], body["front"])])
                own[n] = []
                for rings, front in before:
                    rest = fuel.rest_of({"id": 0, "rings": rings, "front": [f + 1 for f in front]}, whole, None)
                    at = 0
                    for ring in rest["rings"]:
                        faces = [STREET if f < 0 else f - 1 for f in rest["front"][at : at + len(ring)]]
                        at += len(ring)
                        own[n].append(([ring], faces))
    return found


def files(stations, tiles, counters):
    """What every tile that a station touches has to know: {(i, j): content}."""
    gone = cleared(stations, tiles, counters)
    out = {}
    blank = lambda: {"stations": [], "guests": [], "gone": [], "rest": []}
    for s in stations:
        home = (int(s["x"] // NEAR), int(s["z"] // NEAR))
        out.setdefault(home, blank())["stations"].append(s)
        # A car parks up to three metres off, and an entrance reaches over the sidewalk.
        reach = sh.union_all([sh.Polygon(s["ground"]), *own_parts(s), *(sh.Point(m[:2]).buffer(m[4] + 6) for m in s["mouths"])]).buffer(3)
        for tile in tiles.around(reach):
            if (tile.i, tile.j) != home:
                out.setdefault((tile.i, tile.j), blank())["guests"].append({k: s[k] for k in ("x", "z", "canopy", "shop", "wash", "ground", "mouths")})
    for key, bodies in gone.items():
        tile, content = tiles.at(*key), out.setdefault(key, blank())
        for n, rest in sorted(bodies.items()):
            # A building is known by its first corner, which holds when others before it in the file change.
            first = [round(v * 10) for v in np.array(tile.bodies[n]["rings"][0][0]) - tile.corner]
            content["gone"].append(first)
            content["rest"].append([{"ring": [[round((x - tile.corner[0]) * 10), round((z - tile.corner[1]) * 10)] for x, z in rings[0]], "faces": faces} for rings, faces in rest])
    return out


def clashes(row, tiles, others, counter):
    """Why a plan cannot stand where it is, or nothing. Two surveys of one kerb differ by up to a hundredth of a station."""
    shapes = own_parts(row)
    whole = sh.union_all(shapes)
    squares = tiles.around(whole)
    for kind, room in (("road", max(2, whole.area / 100)), ("water", 0.5)):
        if sum(t.grounds[kind].intersection(whole).area for t in squares) > room:
            return f"its plan would stand on the {kind}"
    if any(sh.union_all(own_parts(o)).intersects(whole) for o in others):
        return "its plan would stand in another station"
    return None


def build(folder, extract, roll, limits):
    names = boroughs(limits)
    whole = sh.union_all(list(names.values()))
    sh.prepare(whole)
    day, register = fuel.register(folder, lambda x, z: sh.contains_xy(whole, x, z))
    spots = np.array([(s["x"], s["z"]) for s in register])
    near_map = [(t, sh.from_wkb(g)) for t, g in kept(folder / "openmap.pickle", lambda: mapped(extract, spots))]
    near_lots = [(use, sh.from_wkb(g)) for use, g in kept(folder / "lots.pickle", lambda: rolled(roll, spots))]
    tree, tree_of_lots = sh.STRtree([g for _, g in near_map]), sh.STRtree([g for _, g in near_lots])
    around = lambda shape: [near_map[k] for k in tree.query(shape, predicate="intersects")]
    tiles, known, seen_at = Tiles(), drawn_by_areas(), readings()
    rows, notes, counters, taken = [], [], set(), []
    # Those that lie in their place first, so that one that strayed does not take the place of another.
    strayed, places = [], {}
    for k, s in enumerate(register):
        spot = sh.Point(s["x"], s["z"])
        records = [(t, g) for t, g in around(spot.buffer(STRAY)) if t.get("amenity") == "fuel"]
        fuels = [near_lots[n] for n in tree_of_lots.query(spot, predicate="dwithin", distance=6) if near_lots[n][0].startswith("553")]
        places[k] = (spot, records, fuels)
        at, far = found_at(s, records, fuels, [])
        (strayed if far else taken).append(k if far else at)
    for k in [*(k for k in range(len(register)) if k not in strayed), *strayed]:
        s, (spot, records, fuels) = register[k], places[k]
        note = {"address": s["address"], "brand": s["brand"], "place": min(names, key=lambda n: names[n].distance(spot)), "x": round(s["x"], 1), "z": round(s["z"], 1)}
        notes.append(note)
        how = {}
        at, far = found_at(s, records, fuels, taken) if k in strayed else (spot, False)
        if far:
            how["moved"] = round(at.distance(spot))
            taken.append(at)
        seen = seen_at.get((s["address"], s["brand"]), {})
        outline = seen.get("canopy") or [end for i in seen.get("islands", []) for end in (i[:2], i[2:])]
        if outline:
            at = sh.MultiPoint(outline).centroid
            if at.distance(spot) > 60:
                how["moved"] = round(at.distance(spot))
        drawn = min((d for d in known if not ({"canopy", "mouths"} & set(seen)) and math.dist((d[0]["x"], d[0]["z"]), (s["x"], s["z"])) < 45 and d[0]["address"] == s["address"]), key=lambda d: not d[2], default=None)
        if drawn:
            row, how["canopy"], how["area"] = {**drawn[0], "roofs": []}, "area", drawn[1]
            counter = False
            if row["sign"] is None:
                beside = sh.union_all([t.grounds["road"] for t in tiles.around(at.buffer(95))])
                row["sign"], how["sign"] = corner_sign(row, beside, sh.union_all(own_parts(row))), "nearest corner"
        else:
            near = around(at.buffer(75))
            lots = [g for g in (near_lots[n][1] for n in tree_of_lots.query(at, predicate="dwithin", distance=6) if near_lots[n][0].startswith("553"))]
            lot = max(lots, key=lambda g: g.area) if lots else None
            if lot is not None and lot.geom_type != "Polygon":
                lot = fuel.largest(lot)
            beside = sh.union_all([near_lots[n][1] for n in tree_of_lots.query(at.buffer(100), predicate="intersects") if lot is None or near_lots[n][1].intersection(lot).area < 0.5 * near_lots[n][1].area])
            held = [near_lots[n][1] for n in tree_of_lots.query(at, predicate="dwithin", distance=3)]
            how["yard"] = fuel.largest(max(held, key=lambda g: g.area).intersection(at.buffer(45))) if held else None
            if lot is None:
                how["lot"] = "apron"
            squares = tiles.around(at.buffer(100))
            bodies = [(b, g) for t in squares for b, g in zip(t.bodies, t.shapes) if g.area > 0 and g.distance(at) < 100]
            row = planned(s, at, lot, near, bodies, tiles, [a for t in squares for a in t.axes if 3 < a[1] < 9 or a[1] == 0], how, beside, seen)
            counter = how.pop("counter", False)
        how.pop("yard", None)
        reason = row if isinstance(row, str) else clashes(row, tiles, rows, counter)
        note["how"] = how
        if seen:
            note["seen"] = seen
        if reason:
            note["missing"] = reason
            continue
        if counter:
            counters.add(len(rows))
        row["roofs"] = []
        note["tile"] = f"{int(row['x'] // NEAR)}_{int(row['z'] // NEAR)}"
        note["at"] = [row["x"], row["z"]]
        rows.append(row)
    return day, rows, sorted(notes, key=lambda n: (n["place"], n["address"])), files(rows, tiles, counters)


def lent(rows):
    """Gives each released neighbourhood the stations on its ground that its own list lacks, with what is left of its roofs."""
    for area in AREAS.values():
        base = PUBLIC / area["base"].strip("/")
        if not area.get("released") or not (base / "district/district.bin").exists():
            continue
        plan, path = json.loads(gzip.decompress((base / "district/district.bin").read_bytes())), base / "place/fuelStations.json"
        shapes = [sh.Polygon(b["rings"][0], b["rings"][1:]).buffer(0) for b in plan["buildings"]]
        ground = sh.union_all([sh.Polygon(r) for r in plan["boundary"]])
        listed = json.loads(path.read_text())
        have = {s["address"] for s in listed["stations"]}
        dx, dz = E - area["origin"][0], area["origin"][1] - N
        for s in rows:
            if s["address"] in have or not ground.contains(sh.Point(s["x"] + dx, s["z"] + dz)):
                continue
            own = shifted(s, dx, dz)
            whole = sh.union_all(own_parts(own))
            touched = [b for b, g in zip(plan["buildings"], shapes) if g.intersection(whole).area > max(3, 0.02 * g.area)]
            own["roofs"] = [fuel.rest_of(b, whole, None) for b in touched]
            listed["stations"].append(own)
            print("lent to", area["slug"], own["address"], [r["id"] for r in own["roofs"]])
        if len(listed["stations"]) > len(have):
            path.write_text(json.dumps(listed, ensure_ascii=False, separators=(",", ":"), default=float).replace('{"brand"', '\n{"brand"') + "\n")


def written(day, notes, contents):
    tight = {"ensure_ascii": False, "separators": (",", ":"), "default": float}
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    for (i, j), content in contents.items():
        (OUT / f"{i}_{j}.json").write_text(json.dumps(content, **tight) + "\n")
    LISTED.write_text(json.dumps(sorted(f"{i}_{j}" for i, j in contents)) + "\n")
    lines = ",\n".join(json.dumps(n, ensure_ascii=False, default=float) for n in notes)
    REGISTER.write_text(f'{{"day": "{day}", "stations": [\n{lines}\n]}}\n')


if __name__ == "__main__":
    day, rows, notes, contents = build(Path(sys.argv[1]), *sys.argv[2:])
    written(day, notes, contents)
    lent(rows)
    sizes = [p.stat().st_size for p in OUT.iterdir()]
    print(len(notes), "open stations,", len(rows), "placed in", len(contents), "tiles,", sum(sizes), "bytes, largest", max(sizes))
    for n in notes:
        if "missing" in n:
            print("not placed:", n["brand"], n["address"], n["place"], n["missing"])
