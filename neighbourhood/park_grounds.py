"""Every park, playground, sports field, schoolyard and shared garden, from open data alone."""

import json
import math

import numpy as np
import rasterio
import shapely as sh
from rasterio.windows import from_bounds

from neighbourhood import area
from neighbourhood import park_games as games
from neighbourhood import park_shapes as shapes
from neighbourhood import parks as P
from neighbourhood.district import E, N, layer
from neighbourhood.measure import measure
from neighbourhood.park_shapes import offset

PHOTO = area.PHOTO
RECTANGLE = (-2048, -1792, 2048, 1792)
LAMPS_EVERY = 27
# Montréal's furniture codes: bench, picnic table, drinking fountain, bicycle rack, bin.
FURNITURE = {
    ("amenity", "bench"): "BNC",
    ("leisure", "picnic_table"): "TPN",
    ("amenity", "drinking_water"): "FAB",
    ("amenity", "bicycle_parking"): "SUV",
    ("amenity", "waste_basket"): "POU",
}


def metres(geom):
    return sh.transform(geom, lambda p: np.stack([p[:, 0] - E, N - p[:, 1]], 1))


def photograph(source, polygon, margin=14):
    """The aerial photograph around one shape."""
    x0, z0, x1, z1 = (math.floor(v) for v in polygon.buffer(margin).bounds)
    window = from_bounds(E + x0, N - z1, E + x1, N - z0, source.transform)
    size = 3, round((z1 - z0) / P.PIXEL), round((x1 - x0) / P.PIXEL)
    return P.Aerial(source.read([1, 2, 3], window=window, out_shape=size).transpose(1, 2, 0), (x0, z0))


def rounded(line, rounds=2):
    """Bends a mapped path gently where it was drawn with corners."""
    p = np.asarray(line, float)
    for _ in range(rounds):
        if len(p) < 3:
            return p
        step = np.diff(p, axis=0)
        # Corners are cut by two metres at most.
        cut = np.minimum(0.25, 2 / np.maximum(np.hypot(*step.T), 0.01))[:, None]
        inner = np.stack([p[:-1] + step * cut, p[1:] - step * cut], 1).reshape(-1, 2)
        p = np.vstack([p[:1], inner[1:-1], p[-1:]])
    return p


def lamps(park, line, taken, every=LAMPS_EVERY, aside=2.1):
    """Lamp posts beside a lit path, none closer than half their spacing to another."""
    path = sh.LineString(line)
    count = int(path.length // every) + 1
    for i in range(count):
        d = (i + 0.5) * path.length / count
        a, b = path.interpolate(max(0, d - 0.5)), path.interpolate(d + 0.5)
        turn = math.atan2(-(b.y - a.y), b.x - a.x)
        x, z = offset(((a.x + b.x) / 2, (a.y + b.y) / 2, turn), 0, aside)
        if all(math.dist((x, z), t) > every * 0.55 for t in taken):
            taken.append((x, z))
            park.add("lamp", x, z, turn)


def furniture(park, features, walks, border, blocked):
    """Benches and tables where they are mapped. Seats look at the nearest path."""
    lines = sh.union_all(walks) if walks else None
    for tags, points, shape in features:
        kind = next((v for (k, name), v in FURNITURE.items() if tags.get(k) == name), None)
        middle = sh.Point(shape.centroid)
        if kind is None or not border.contains(middle) or blocked.contains(middle):
            continue
        x, z = middle.x, middle.y
        angle = 0.0
        if lines is not None and lines.distance(middle) < 14:
            near = lines.interpolate(lines.project(middle)) if lines.geom_type == "LineString" else (
                sh.shortest_line(lines, middle).interpolate(0)
            )
            gap = near.x - x, near.y - z
            if math.hypot(*gap) > 0.05:
                angle = math.atan2(gap[0], gap[1])
                if math.hypot(*gap) < 1.9:
                    # Set back from the pavement it is mapped on.
                    back = (1.9 - math.hypot(*gap)) / math.hypot(*gap)
                    x, z = x - gap[0] * back, z - gap[1] * back
        park.add(kind, x, z, angle)


def small_goals(park, site, size):
    width, height = (7.32, 2.44) if size[1] > 42 else (5, 2) if size[1] > 24 else (3, 2)
    for side in (-1, 1):
        x, z = offset(site, side * size[0] / 2, 0)
        park.add("goal", x, z, site[2] + (math.pi if side > 0 else 0), width, height)


def soccer(park, polygon, hard, winter):
    slack = dict(slack=(10, 6), clear=1) if polygon.area < 3500 else P.COURTS["soccer"][1]
    site, size, contrast = P.fit(park.photo, polygon, shapes.soccer, **slack)
    if contrast < 1.2:
        # No paint shows in the photograph, so the lines follow the mapped outline.
        site, length, width = P.frame(polygon)
        size = length - 3, width - 3
    park.report.append(("soccer", *np.round(size, 1), round(contrast, 1)))
    if hard:
        park.surface("asphalt", polygon)
    else:
        park.pitches.append([*np.round(site, 3).tolist(), *np.round(size, 1).tolist()])
    park.paint(site, shapes.soccer(*size), 0.06 if hard else 0.1)
    small_goals(park, site, size)
    if winter:
        park.winter.append([*np.round(site, 3).tolist(), 56, 26])


def football(park, polygon, turf, artificial):
    """Canadian football in yellow, with soccer in white over it when the field is wide enough."""
    site, length, width = P.frame(polygon)
    size = min(137.2, length - 4), min(59.4, width - 4)
    if artificial:
        park.surface("turf", polygon)
        park.fence("mesh", 2.4, polygon.exterior.coords)
    else:
        park.pitches.append([*np.round(site, 3).tolist(), *np.round(size, 1).tolist()])
    park.paint(site, shapes.football(*size), 0.1, games.YELLOW if artificial else "white")
    goal = min(55 * 0.9144, size[0] / 2 - 6 * 0.9144)
    for side in (-1, 1):
        park.add("uprights", *offset(site, side * goal, 0), site[2] + (math.pi if side > 0 else 0))
    if artificial:
        field = min(100, length - 6), min(64, width - 5)
        park.paint(site, shapes.soccer(*field), 0.1)
        small_goals(park, site, field)
    park.report.append(("football", *np.round(size, 1)))


def baseball(park, polygon):
    """The infield shows where home plate is: at the fence corner it lies closest to."""
    hit, xs, ys, found = park.photo.mask(polygon.buffer(-0.5), P.sand)
    if not found:
        park.report.append(("baseball", "no infield"))
        return
    middle = found[0].centroid.coords[0]
    corner = P.home_corner(polygon, [middle])
    if corner is None:
        park.report.append(("baseball", "no corner"))
        return
    P.ballfield(park, polygon, [tuple(corner[1])], "sand", P.sand)


def hoops(park, polygon):
    """A full court, two courts side by side or a half court, as large as the ground allows."""
    site, length, width = P.frame(polygon)
    floor = games.court_paint(park.photo, polygon)
    park.surface(floor, polygon)
    line = "white"
    if length > 17 and width > 2 * 13 and length < 1.6 * width:
        courts = [((*offset(site, 0, side * width / 4), site[2] ), (min(26, length - 3), width / 2 - 2)) for side in (-1, 1)]
    elif length > 17:
        courts = [(site, (min(28, length - 2), min(15, width - 1.6)))]
    else:
        courts = []
        size = min(14, length - 1), min(15, width - 1)
        park.paint(site, shapes.half_court(*size), 0.06, line)
        park.add("hoop", *offset(site, size[0] / 2 + 0.3, 0), site[2] + math.pi)
    for place, size in courts:
        park.paint(place, shapes.basketball(*size), 0.06, line)
        for side in (-1, 1):
            park.add("hoop", *offset(place, side * (size[0] / 2 + 0.4), 0), place[2] + (math.pi if side > 0 else 0))


def wading_pool(park, polygon):
    park.surface("concrete", polygon.buffer(3.2))
    park.surface("pool", polygon)
    park.fence("picket", 1.2, polygon.buffer(3.4, 4).exterior.coords)


def outdoors(shape, built):
    """The largest part of a ground that no building covers. None for one that lies wholly under a roof, such as a garden in a hall."""
    left = shape.difference(built)
    return None if left.is_empty else max(sh.get_parts(left), key=lambda g: g.area)


def compile_grounds(park, known, source):
    """Adds to `park` all the grounds that lie outside the ones it already has."""
    boundary = metres(sh.union_all([g for g, _ in layer("boundary")]))
    kept = sh.union_all([g for _, g in park.surfaces]).convex_hull.buffer(15)
    greens = [metres(g) for g, _ in layer("parks")]
    greens = [g for g in greens if g.intersection(kept).area < g.area * 0.4]
    border = sh.union_all(greens)
    features = []
    for tags, points in P.local_elements(P.WORK / "district-osm.json", RECTANGLE):
        shape = (
            sh.make_valid(sh.Polygon(points))
            if len(points) > 3 and np.allclose(points[0], points[-1])
            else sh.LineString(points) if len(points) > 1 else sh.Point(points[0])
        )
        if boundary.contains(sh.Point(shape.centroid)) and not kept.contains(sh.Point(shape.centroid)):
            features.append((tags, points, shape))
    streets = sh.union_all(
        [sh.Polygon(r[0], r[1:]).buffer(0.05) for k in ("road", "walk", "junction") for r in known[k]]
    )
    built = sh.union_all([sh.Polygon(r["rings"][0]) for r in known["buildings"]])
    sh.prepare(built)
    blocked = sh.union_all([streets, built.buffer(0.2)])
    beside = built.buffer(0.3)
    yards = [g for t, _, g in features if t.get("leisure") == "schoolyard" and g.geom_type == "Polygon"]
    land = sh.union_all([border, *yards]).buffer(1.5)

    walks, lit, paths = {}, [], []
    for tags, points, shape in features:
        kind = P.GROUND.get(tags.get("surface"), "gravel" if tags.get("surface") == "compacted" else "asphalt")
        if tags.get("highway") not in P.PATHS or tags.get("surface") in ("grass", "tartan", "dirt"):
            continue
        if tags.get("footway") in ("sidewalk", "crossing") or not land.intersects(shape):
            continue
        if tags.get("area") == "yes" and shape.geom_type == "Polygon":
            walks.setdefault(kind, []).append(shape)
            continue
        line = rounded(points)
        width = measure(tags.get("width")) or P.PATHS[tags["highway"]]
        walks.setdefault(kind, []).append(sh.LineString(line).buffer(width / 2, 6))
        paths.append(sh.LineString(points))
        if tags.get("lit") == "yes":
            lit.append(line)
    for i, yard in enumerate(yards):
        park.photo = photograph(source, yard)
        games.schoolyard(park, yard.difference(blocked).buffer(-0.3).buffer(0.3), 40 + i)
    for kind in ("gravel", "asphalt", "concrete"):
        if kind in walks:
            ground = sh.union_all(walks[kind]).intersection(land).difference(blocked)
            park.surface(kind, ground.buffer(-0.4, 3).buffer(0.8, 3).buffer(-0.4, 3).simplify(0.05))

    rinks = [g for t, _, g in features if t.get("leisure") == "ice_rink" and t.get("seasonal") == "winter"]
    plays = [
        r for r in features
        if r[0].get("leisure") in ("pitch", "playground", "swimming_pool", "dog_park", "garden", "bleachers", "splash_pad")
        or r[0].get("playground") == "splash_pad"
    ]
    fields = []
    # Wide fields first, so that what stands on their edge is drawn over them.
    for i, (tags, points, shape) in enumerate(sorted(plays, key=lambda r: -r[2].area)):
        sport = tags.get("sport", "")
        leisure = tags.get("leisure")
        if shape.geom_type == "Point":
            if sport == "table_tennis" and tags.get("surface") != "wood":
                if not any(g.contains(shape) for t, _, g in plays if g.area > 1):
                    park.add("pingpong", shape.x, shape.y, 0.4)
            continue
        if shape.geom_type != "Polygon" or tags.get("access") in ("private", "customers"):
            continue
        if leisure == "swimming_pool" and not border.contains(shape.centroid):
            continue
        shape = outdoors(shape, beside) if leisure != "dog_park" else shape
        if shape is None:
            continue
        park.photo = photograph(source, shape)
        if leisure == "pitch":
            fields.append(shape)
        if tags.get("playground") == "splash_pad":
            games.splash_pad(park, shape, i)
        elif leisure == "playground":
            if shape.area > 24:
                games.playground(park, shape, i)
        elif leisure == "swimming_pool":
            wading_pool(park, shape)
        elif leisure == "dog_park":
            park.surface("gravel", shape.buffer(-0.1))
            park.fence("mesh", 1.5, shape.exterior.coords)
        elif leisure == "garden" and tags.get("garden:type") == "community":
            games.community_garden(park, shape, i)
        elif leisure == "bleachers" and fields:
            target = min(fields, key=lambda q: q.distance(shape)).centroid
            park.add("stand", *P.facing(shape, target.coords[0]))
        elif "football" in sport:
            football(park, shape, "turf", tags.get("surface") == "artificial_turf")
        elif sport == "soccer":
            hard = tags.get("surface") == "asphalt" or shape.area < 250
            soccer(park, shape, hard, any(shape.contains(r.centroid) for r in rinks))
        elif sport == "baseball":
            baseball(park, shape)
        elif sport == "basketball":
            hoops(park, shape)
        elif sport.startswith("boules"):
            games.boules(park, shape)
        elif sport == "table_tennis":
            if shape.area > 40:
                park.surface("concrete", shape)
            games.table_tennis(park, shape)
        elif sport == "skateboard":
            games.skate_spot(park, shape)
        if tags.get("lit") == "yes" and shape.area > 1800:
            for spot in P.inferred_masts(shape, 6 if shape.area > 6000 else 4):
                park.add("mast", *spot, 15)

    standing = sh.union_all([built, streets, *fields])
    sh.prepare(standing)
    taken = []
    for line in lit:
        lamps(park, line, taken)
    park.items["lamp"] = [p for p in park.items.get("lamp", []) if land.contains(sh.Point(p[:2])) and not standing.contains(sh.Point(p[:2]))]
    furniture(park, features, paths, land, standing)
    for tags, points, shape in features:
        if tags.get("man_made") == "mast" and shape.geom_type == "Point" and border.contains(shape):
            park.add("mast", shape.x, shape.y, 0, 15)
        if tags.get("barrier") == "fence" and land.contains(sh.Point(shape.centroid)):
            line = sh.LineString(points)
            if any(f.exterior.distance(line.centroid) < 2 for f in fields):
                continue
            # Railway fences are drawn right across the streets that pass over or under the tracks.
            for piece in sh.get_parts(sh.line_merge(line.difference(blocked).difference(beside))):
                if piece.length > 2:
                    park.fence("mesh", 1.2, piece.coords)
    shelters = []
    for tags, points, shape in features:
        if tags.get("amenity") == "shelter" and shape.geom_type == "Polygon" and border.contains(shape.centroid):
            middle = shape.centroid.coords[0]
            roof = min(known["buildings"], key=lambda r: math.dist(r["center"], middle))
            if math.dist(roof["center"], middle) < 6:
                shelters.append((roof["id"], roof["h"], roof["color"], P.rings(shape)[0]))
    return shelters, [P.rings(g) for g in sh.get_parts(border)]
