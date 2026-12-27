"""What OpenStreetMap has on the island, as outlines and lines in EPSG:2950 with the tags that matter.

    python -m neighbourhood.island.openmap

Reads one extract of the region (ODbL, from download.bbbike.org) and writes `work/openmap.pickle`:
for each kind a list of tags and an array of shapes.
"""

import json
import pickle

import numpy as np
import osmium
import shapely as sh
from pyproj import Transformer

from neighbourhood.island.frame import E, EAST, FAR, N, NORTH, RUNS, SOUTH, WEST, WORK

EXTRACT = RUNS / "raw/montreal.osm.pbf"
OUT = WORK / "openmap.pickle"
TAGS = [
    "building", "building:levels", "height", "min_height", "roof:shape", "building:part", "start_date", "name", "amenity", "highway",
    "lanes", "oneway", "bridge", "tunnel", "layer", "service", "footway", "sidewalk", "railway", "natural", "water", "waterway", "landuse", "leisure",
    "man_made", "aeroway", "surface", "golf", "tourism", "historic", "width", "building:material", "building:colour", "location", "covered", "shop",
]  # fmt: skip
# What has a shop window on the street.
OPEN_TO_ALL = {"restaurant", "cafe", "fast_food", "bar", "pub", "bank", "pharmacy", "ice_cream", "nightclub", "cinema", "theatre", "bureau_de_change"}
WET = {"water", "wetland"}
GREEN = {"grass", "cemetery", "recreation_ground", "meadow", "village_green", "farmland", "forest", "orchard"}
OPEN = {"park", "pitch", "garden", "playground", "golf_course", "dog_park", "nature_reserve", "track", "stadium", "swimming_pool", "marina"}


def is_shop(tags):
    return tags.get("shop", "vacant") != "vacant" or tags.get("amenity") in OPEN_TO_ALL


def kind_of_area(tags):
    if "building" in tags or "building:part" in tags:
        return "buildings"
    if tags.get("natural") in WET or tags.get("waterway") in ("riverbank", "dock"):
        return "water"
    if tags.get("landuse") in GREEN or tags.get("leisure") in OPEN or tags.get("natural") in ("wood", "scrub", "sand", "beach", "grassland") or tags.get("golf") in ("green", "bunker", "fairway"):
        return "parks"
    if tags.get("amenity") == "parking":
        return "lots"
    if tags.get("landuse") in ("industrial", "railway", "port", "commercial", "retail", "quarry", "construction") or tags.get("aeroway") in ("aerodrome", "apron", "helipad"):
        return "yards"
    if tags.get("aeroway") in ("runway", "taxiway") or tags.get("highway") in ("pedestrian", "service") or tags.get("man_made") == "pier":
        return "squares"
    return None


def kind_of_line(tags):
    if "highway" in tags:
        return "ways"
    if tags.get("railway") in ("rail", "light_rail", "subway", "tram"):
        return "rails"
    if tags.get("aeroway") in ("runway", "taxiway"):
        return "strips"
    if tags.get("natural") == "coastline":
        return "coast"
    return None


def closed(lines, islands, known, frame):
    """Water whose outline leaves the extract: the faces between its lines and the frame that go on from known water."""
    inside = sh.get_parts(sh.intersection(lines, frame))
    faces = sh.get_parts(sh.polygonize([sh.node(sh.union_all([*inside, frame.boundary]))]))
    around, shores = sh.union_all(known), sh.union_all(islands)
    across = sh.union_all(inside).intersection(around.boundary)
    found = []
    for f in faces:
        # The land beyond the banks has lakes of its own, where a river has only reeds, and an island has no line but its shore.
        land = f.intersection(around).area > 0.07 * f.area or f.boundary.difference(shores.buffer(0.1)).length < 1
        if not land and f.boundary.intersection(across).length > 10:
            found.append(f)
    return found


def broken(path, frame, known, turn):
    """The large waters that have some of their lines outside the extract."""
    relations = {}
    for thing in osmium.FileProcessor(str(path), osmium.osm.RELATION):
        tags = dict(thing.tags)
        if tags.get("type") == "multipolygon" and kind_of_area(tags) == "water":
            relations[thing.id] = (tags, {m.ref: m.role for m in thing.members if m.type == "w"})
    wanted = {w for _, ways in relations.values() for w in ways}
    make, lines = osmium.geom.WKBFactory(), {}
    for thing in osmium.FileProcessor(str(path)).with_locations():
        if thing.is_way() and thing.id in wanted:
            try:
                lines[thing.id] = turn(sh.from_wkb(bytes.fromhex(make.create_linestring(thing))))
            except RuntimeError:
                continue
    out = []
    for ident, (tags, ways) in relations.items():
        there = {w: lines[w] for w in ways if w in lines}
        islands = np.array([g for w, g in there.items() if ways[w] == "inner"], object)
        if len(there) < len(ways) and there:
            out += [({k: tags[k] for k in TAGS if k in tags} | {"id": ident}, f) for f in closed(np.array([*there.values()]), islands, known, frame)]
    return out


def read(path=EXTRACT):
    to_metres = Transformer.from_crs(4326, 2950, always_xy=True)
    west, east = E + WEST * FAR, E + EAST * FAR
    south, north = N - SOUTH * FAR, N - NORTH * FAR
    found = {}
    make = osmium.geom.WKBFactory()

    def put(kind, tags, wkb, ident):
        found.setdefault(kind, []).append(({k: tags[k] for k in TAGS if k in tags} | {"id": ident}, bytes.fromhex(wkb)))

    for thing in osmium.FileProcessor(str(path)).with_areas().with_locations():
        try:
            if thing.is_area():
                tags = dict(thing.tags)
                if kind := kind_of_area(tags):
                    put(kind, tags, make.create_multipolygon(thing), thing.orig_id())
            elif thing.is_way():
                tags = dict(thing.tags)
                kind = kind_of_line(tags)
                if kind and not (thing.is_closed() and tags.get("area") == "yes"):
                    put(kind, tags, make.create_linestring(thing), thing.id)
            elif thing.is_node() and thing.tags.get("natural") == "tree":
                put("trees", dict(thing.tags), make.create_point(thing), thing.id)
            elif thing.is_node() and is_shop(thing.tags):
                put("shops", dict(thing.tags), make.create_point(thing), thing.id)
        except RuntimeError:
            # A way whose nodes lie outside the extract.
            continue
    out = {}
    for kind, rows in found.items():
        shapes = sh.transform(sh.from_wkb([w for _, w in rows]), lambda p: np.column_stack(to_metres.transform(p[:, 0], p[:, 1])))
        # Whole squares only: what touches the frame stays.
        some = sh.intersects(shapes, sh.box(west, south, east, north))
        out[kind] = ([t for (t, _), s in zip(rows, some) if s], shapes[some])
    turn = lambda g: sh.transform(g, lambda p: np.column_stack(to_metres.transform(p[:, 0], p[:, 1])))
    tags, shapes = out["water"]
    added = broken(path, sh.box(west, south, east, north), shapes[sh.area(shapes) > 60000], turn)
    out["water"] = (tags + [t for t, _ in added], np.concatenate([shapes, np.array([s for _, s in added], object)]))
    return out


def load():
    kinds = pickle.loads(OUT.read_bytes())
    return {k: (tags, sh.from_wkb(wkb)) for k, (tags, wkb) in kinds.items()}


if __name__ == "__main__":
    kinds = read()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(pickle.dumps({k: (tags, sh.to_wkb(s)) for k, (tags, s) in kinds.items()}, 4))
    print(json.dumps({k: len(t) for k, (t, _) in kinds.items()}))
