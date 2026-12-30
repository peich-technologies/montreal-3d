"""The two levels of the Parc La Fontaine cascade and the grounds around them."""

import json
import math

import shapely as sh
from pyproj import Transformer

from neighbourhood import area, park_shapes, parks
from neighbourhood.district import layer
from neighbourhood.park_grounds import metres, rounded

# OSM relation and median ground height in metres, at least 9 m from shore.
BASINS = {14474534: -10.88, 14482536: -13.38}


def lakes():
    source = json.loads((area.AREA_RUNS / "around/water.json").read_text())
    project = Transformer.from_crs(4326, 2950, always_xy=True)
    relations = {e["id"]: e for e in source["elements"] if e["type"] == "relation"}
    for number in BASINS:
        lines = [
            [project.transform(p["lon"], p["lat"]) for p in part["geometry"]]
            for part in relations[number]["members"] if part["type"] == "way"
        ]
        # Keep the stage island dry, including the channel between stage and audience.
        yield metres(sh.build_area(sh.MultiLineString(lines)))


def draw(park, known, features):
    border = next(metres(g) for g, _, name in layer("parks", "Nom") if name == "La Fontaine")
    sh.prepare(border)
    upper, lower = lakes()
    water = sh.union_all([upper, lower])
    courts, trails, lamps = [], [], []
    for tags, points, shape in features:
        if not border.contains(shape.centroid):
            continue
        if tags.get("leisure") == "pitch" and tags.get("sport") == "tennis":
            site, _, _ = parks.frame(shape)
            courts.append(sh.Polygon(parks.place(site, park_shapes.box(-17.5, -7.1, 17.5, 7.1))))
            park.paint(site, park_shapes.tennis(), 0.06)
            park.add("net", *site, 12.77, 0.95)
        elif tags.get("sport") == "beachvolleyball":
            park.surface("sand", shape)
        elif tags.get("highway") == "street_lamp":
            lamps.append(points[0])
        elif tags.get("highway") in parks.PATHS and tags.get("surface") == "dirt":
            trails.append(sh.LineString(rounded(points)).buffer(0.75, 4))
        elif tags.get("leisure") == "bleachers" and tags.get("name") == "Théâtre de Verdure":
            park.items["stand"] = [p for p in park.items.get("stand", []) if not shape.contains(sh.Point(p[:2]))]

    # The light paving in the aerial follows the outside of the bends.
    north = sh.Polygon([(310, 438), (481, 455), (481, 530), (365, 507), (310, 510)])
    east = sh.Polygon([(562, 480), (735, 480), (735, 820), (660, 820), (647, 732), (548, 706), (550, 657), (605, 561)])
    walks = [lake.buffer(2.8).intersection(side) for lake, side in [(upper, north), (lower, east)]]
    park.surface("concrete", sh.union_all(walks).difference(water))
    if courts:
        park.surface("green court", sh.union_all(courts))
    if trails:
        occupied = sh.union_all([g.intersection(border) for _, g in park.surfaces if border.intersects(g)])
        park.surface("gravel", sh.union_all(trails).intersection(border).difference(occupied))
    park.surfaces = [(k, g.difference(water) if water.intersects(g) else g) for k, g in park.surfaces]

    if lamps:
        park.items["lamp"] = [p for p in park.items.get("lamp", []) if not border.contains(sh.Point(p[:2]))]
        for x, z in lamps:
            if not water.contains(sh.Point(x, z)) and math.dist((x, z), (498, 512)) > 11:
                park.add("lamp", x, z, 0)

    # The octagonal base of the jet is in the municipal roof inventory.
    centre = (371.6, 498.5)
    park.add("fountain", *centre, 0)
    replaced = [b["id"] for b in known["buildings"] if math.dist(b["center"], centre) < 1]
    return [parks.rings(upper), parks.rings(lower)], list(BASINS.values()), replaced
