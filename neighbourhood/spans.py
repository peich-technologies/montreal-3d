"""Level the ground where a street passes under a railway or over an expressway.

The terrain of the city is the bare ground: the top of the embankment above an underpass, and the bottom of
the trench below a bridge. A street that follows it climbs over the tracks or drops onto the expressway. The
map has one height for every place, so a street that goes under something gets an open cut there, and a street
on a bridge gets firm ground up to its deck. OpenStreetMap says where these are, and the ground before and
behind says how high.
"""

import json

import numpy as np
import shapely as sh
import shapely.ops
from pyproj import Transformer

from neighbourhood.measure import lanes

STREETS = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street"}
# Whose roadways the city's outlines hold too, so that they are drawn under what crosses them.
FAST = {"motorway", "trunk", *(f"{k}_link" for k in ("motorway", "trunk", "primary", "secondary", "tertiary"))}
# A longer one is a real tunnel, or a bridge over the river.
LONG = 250
# Metres beyond its ends in which the ground says how high a street lies there.
BEYOND = (6, 9, 12, 16)
# Metres before a span in which the slope of the bank already begins on a grid as coarse as this one.
MOUTH = 5
# Metres that a street goes on at its level where the survey ends behind the span.
PAST = 45
# The ground is left alone where it is no further off than this.
OFF = 1.5
# Metres beside the roadway for sidewalks, and beside those until the nearest node of the grid.
WALK, ROOM = 2, 5


def ways(elements):
    """Every road as (tags, line in EPSG:2950)."""
    rows = [w for w in elements if w["type"] == "way" and "highway" in w.get("tags", {}) and len(w.get("geometry", [])) > 1]
    if not rows:
        return []
    x, y = Transformer.from_crs(4326, 2950, always_xy=True).transform(*np.array([(p["lon"], p["lat"]) for w in rows for p in w["geometry"]]).T)
    lines = np.split(np.stack([x, y], 1), np.cumsum([len(w["geometry"]) for w in rows])[:-1])
    return [(w["tags"], sh.LineString(p)) for w, p in zip(rows, lines)]


def spans(roads):
    """The streets that go under or over something, as (-1 or 1, line, metres to either side)."""
    groups = {}
    for tags, line in roads:
        kind = tags["highway"]
        under = tags.get("tunnel") == "yes" and kind in STREETS | FAST
        over = tags.get("bridge") not in (None, "no") and kind in STREETS
        if under or over:
            wide = 3.5 * (lanes(tags) or 2) / 2 + WALK
            groups.setdefault((-1 if under else 1, kind, tags.get("name")), []).append((line, wide))
    beneath = [line for tags, line in roads if tags["highway"] in STREETS and tags.get("bridge") in (None, "no")]
    tree = sh.STRtree(beneath)
    found = []
    for (way, *_), parts in groups.items():
        # One bridge often comes in pieces.
        for line in sh.get_parts(sh.line_merge(sh.union_all([p for p, _ in parts]))):
            if line.length > LONG:
                continue
            inner = sh.ops.substring(line, min(3, line.length / 3), max(line.length - 3, line.length * 2 / 3))
            # Firm ground would close a street below. That one is drawn too, so the bridge stays as it is.
            if way > 0 and len(tree.query(inner, predicate="intersects")):
                continue
            found.append((way, line, max(wide for p, wide in parts if p.distance(line) < 0.1)))
    return found


def at(points, block, bad, x0, y1, step):
    """The ground at some places, between the nodes of a grid, or nothing where one of them is not known."""
    u, v = (points[:, 0] - x0) / step, (y1 - points[:, 1]) / step
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    out = np.full(len(points), np.nan)
    ok = (i >= 0) & (j >= 0) & (i < block.shape[1] - 1) & (j < block.shape[0] - 1)
    i, j, s, t = i[ok], j[ok], (u - i)[ok], (v - j)[ok]
    known = ~(bad[j, i] | bad[j, i + 1] | bad[j + 1, i] | bad[j + 1, i + 1])
    value = (block[j, i] * (1 - s) + block[j, i + 1] * s) * (1 - t) + (block[j + 1, i] * (1 - s) + block[j + 1, i + 1] * s) * t
    out[ok] = np.where(known, value, np.nan)
    return out


def ends(line, way, *grid):
    """How high the street lies before and behind the span: the lowest of a cut, the highest beside a trench."""
    points = np.asarray(line.coords)
    levels = []
    for a, b in ((points[0], points[1]), (points[-1], points[-2])):
        out = (a - b) / max(1e-9, np.hypot(*(a - b)))
        near = at(a + out * np.array(BEYOND)[:, None], *grid)
        near = near[np.isfinite(near)]
        levels.append((near.max() if way > 0 else near.min()) if len(near) else np.nan)
    return levels


def onward(line, start, end):
    """The line, drawn on straight by so many metres before its start and past its end."""
    points = np.asarray(line.coords)
    ahead = lambda a, b, far: a + (a - b) / max(1e-9, np.hypot(*(a - b))) * far
    return sh.LineString([*([ahead(points[0], points[1], start)] if start else []), *points, *([ahead(points[-1], points[-2], end)] if end else [])])


def levelled(block, bad, x0, y1, step, found):
    """The heights at the nodes of a grid from `x0` east and `y1` south, with every span at the level of its street."""
    out, done = block.copy(), np.zeros(block.shape, int)
    # A cut comes last: where a bridge crosses an underpass, the street below is the one that must get through.
    # Two areas may get the ways in another order, so nothing depends on it.
    for way, line, wide in sorted(((w, g.normalize(), r) for w, g, r in found), key=lambda s: (-s[0], s[1].wkb)):
        low, high = ends(line, way, block, bad, x0, y1, step)
        unseen = np.isnan([low, high])
        if unseen.all():
            continue
        # Past the edge of the survey nothing is known, and the street stays as high as on the other side.
        low, high = (high if unseen[0] else low), (low if unseen[1] else high)
        along = np.arange(0, line.length, 4)
        now = at(sh.get_coordinates(sh.line_interpolate_point(line, along)), block, np.zeros_like(bad), x0, y1, step)
        off = way * (low + (high - low) * along / line.length - now)
        if not np.nanmax(off, initial=0) > OFF:
            continue
        own = onward(line, MOUTH, MOUTH).buffer(wide + ROOM, cap_style="flat")
        reach = onward(line, *np.where(unseen, PAST, MOUTH)).buffer(wide + ROOM, cap_style="flat")
        left, bottom, right, top = reach.bounds
        i = np.arange(max(0, int((left - x0) / step)), min(block.shape[1], int((right - x0) / step) + 2))
        j = np.arange(max(0, int((y1 - top) / step)), min(block.shape[0], int((y1 - bottom) / step) + 2))
        x, y = np.meshgrid(x0 + i * step, y1 - j * step)
        held = sh.contains_xy(own, x, y) | (sh.contains_xy(reach, x, y) & bad[np.ix_(j, i)])
        t = sh.line_locate_point(line, sh.points(x[held], y[held])) / line.length
        v, u = np.nonzero(held)
        nodes, height = (j[v], i[u]), low + (high - low) * t
        # Where two halves of one street overlap, the lower cut and the higher bridge hold.
        both = np.maximum if way > 0 else np.minimum
        out[nodes] = np.where(done[nodes] == way, both(out[nodes], height), height)
        done[nodes] = way
    return out


def level(path, block, bad, x0, y1, step):
    """The same with the bridges and underpasses of a saved answer of OpenStreetMap."""
    return levelled(block, bad, x0, y1, step, spans(ways(json.loads(path.read_bytes())["elements"])))
