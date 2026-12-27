"""Streets, lots and lawns around the district, drawn from OpenStreetMap's lines."""

import cv2 as cv
import numpy as np
import shapely as sh
from pyproj import Transformer

from neighbourhood.around import ways
from neighbourhood import seam
from neighbourhood.district import E, N
from neighbourhood.measure import lanes as lane_count

_LON, _LAT = Transformer.from_crs(2950, 4326, always_xy=True).transform(E, N)
# Latitudes and longitudes between which the saved files are complete: 3 km north and south of the
# middle of the map, 3.6 km east and west.
SOUTH, NORTH = round(_LAT - 0.0258, 3), round(_LAT + 0.0271, 3)
WEST, EAST = round(_LON - 0.0463, 3), round(_LON + 0.0467, 3)
# Metres from curb to curb, parked cars included, where the number of lanes is unknown.
WIDTHS = {
    "motorway": 11.5, "motorway_link": 6.5, "primary": 12, "primary_link": 6.5, "secondary": 10, "secondary_link": 6.5,
    "tertiary": 11, "tertiary_link": 6.5, "residential": 9.5, "unclassified": 9.5, "living_street": 8, "busway": 7,
    "service": 4.5, "cycleway": 2.4, "footway": 1.7, "path": 1.8, "pedestrian": 6, "steps": 1.8, "construction": 8,
}  # fmt: skip
LANE = {"motorway": 3.7, "primary": 3.4, "secondary": 3.3, "tertiary": 3.4}
WALKED = {"footway", "path", "pedestrian", "steps"}
PARKS = {"park", "garden", "pitch", "playground", "dog_park"}
MEADOWS = {"grass", "cemetery", "recreation_ground"}


def width(tags):
    kind = tags["highway"]
    if kind in LANE and (lanes := lane_count(tags)):
        # A lane of parked cars or a shoulder lies on either side.
        return LANE[kind] * lanes + 2.4
    if tags.get("service") == "parking_aisle":
        return 6.0
    if tags.get("service") == "driveway":
        return 3.6
    return WIDTHS.get(kind, 0)


def sort(rows):
    """Shapes of each kind of ground from tagged lines whose points are metres east and south."""
    out = {k: [] for k in ("drives", "walks", "lanes", "lots", "parks", "rails")}
    for tags, points in rows:
        xy = np.stack([points[:, 0] + E, N - points[:, 1]], 1)
        kind = tags.get("highway")
        if tags.get("tunnel") in ("yes", "building_passage") or tags.get("footway") == "crossing" or tags.get("bridge") == "yes" and kind == "footway":
            continue
        if kind:
            wide = width(tags)
            if not wide:
                continue
            into = "walks" if kind in WALKED else "lanes" if tags.get("service") == "alley" else "drives"
            out[into].append(sh.LineString(xy).buffer(wide / 2, cap_style="flat" if into == "walks" else "round"))
        elif tags.get("railway"):
            out["rails"].append(sh.LineString(xy).buffer(2.2))
        elif len(xy) > 3:
            area = sh.make_valid(sh.Polygon(xy))
            into = "lots" if tags.get("amenity") == "parking" else "parks" if tags.get("leisure") in PARKS or tags.get("landuse") in MEADOWS else None
            if into:
                out[into] += [g for g in sh.get_parts(area) if g.geom_type == "Polygon"]
    return out


def buildings(path):
    return [sh.Polygon(np.stack([p[:, 0] + E, N - p[:, 1]], 1)) for tags, p in ways(path) if "building" in tags]


def beyond(shapes):
    """What lies outside the district and the strip around it, whose streets and roofs the city has drawn."""
    district = seam.view()
    sh.prepare(district)
    shapes = np.array([g if g.is_valid else sh.make_valid(g) for g in shapes], object)
    shapes = shapes[~sh.contains(district, shapes)]
    over = sh.intersects(district, shapes)
    shapes[over] = sh.difference(shapes[over], district)
    return [p for g in sh.get_parts(shapes) for p in sh.get_parts(g) if p.geom_type == "Polygon"]


def mapped(work):
    """Every kind of ground, and the roofs, from the files saved in `work`."""
    return sort(ways(work / "roads.json", 1)) | {"roofs": buildings(work / "near.json")}


def outskirts(work):
    """The same around the district only."""
    found = mapped(work)
    return {kind: beyond(shapes) for kind, shapes in found.items()}


def complete():
    """Where the saved files hold every street."""
    corners = [(WEST, SOUTH), (EAST, SOUTH), (EAST, NORTH), (WEST, NORTH)]
    return sh.Polygon([Transformer.from_crs(4326, 2950, always_xy=True).transform(*c) for c in corners])


def drawn(shapes, box, size):
    """These shapes as a soft mask over a square picture of `box`."""
    x0, z0, x1, _ = box
    scale = size / (x1 - x0)
    out = np.zeros((size, size), np.uint8)
    for g in shapes:
        rings = [
            np.round(((sh.get_coordinates(r) - [E + x0, N - z0]) * [scale, -scale] - 0.5) * 16).astype(np.int32)
            for r in (g.exterior, *g.interiors)
        ]
        cv.fillPoly(out, rings, 255, cv.LINE_AA, shift=4)
    return out


def masks(work, box, size):
    """Every kind of ground from the files saved in `work`, as soft masks over a square picture of `box`."""
    return {kind: drawn(shapes, box, size) for kind, shapes in mapped(work).items()}
