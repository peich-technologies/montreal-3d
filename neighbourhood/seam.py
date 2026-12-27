"""Which area each thing of the city belongs to, where two areas meet and where the detail ends.

1. A thing belongs to the area whose quarter holds its middle.
2. If no area of `areas.json` holds its middle but its outline touches one, it belongs to the one
   nearest to its middle. A sidewalk that sticks out over the edge stays whole that way.
3. Everything else belongs to nobody: only the light layer of the island draws it.

The quarters are the city's sociological neighbourhoods, which share their edges and cover the island. One that is
larger than a map counts as several (`quarters.py`).
Every area is built with a strip of its neighbours in view (`strip`), so that a street along the edge
has both its kerbs in either build, and keeps what is its own at the end (`share.py`).
Places are in EPSG:2950 here, except where a name says local.
"""

from functools import cache

import numpy as np
import shapely as sh

from neighbourhood import area
from neighbourhood.area import AREAS, E, N, SLUG
from neighbourhood.quarters import PARTS, QUARTERS, STRIP, outlines

# What a street keeps on its far side where no neighbour is built.
VERGE = 10
SLUGS = list(AREAS)
# The numbers of outlines that only the neighbours have start here.
FIRST = 1_000_000


@cache
def quarters():
    """The outline of every listed area, in the order of the list."""
    known = outlines()
    found = [known[a["quartier"]] for a in AREAS.values()]
    for q in found:
        sh.prepare(q)
    return found


def middle(shapes):
    """The point that says where a shape is: half way along a line, else the centre of its outline."""
    shapes = np.atleast_1d(np.asarray(shapes, object))
    out = sh.centroid(shapes)
    lines = np.isin(sh.get_type_id(shapes), (1, 2))
    out[lines] = sh.line_interpolate_point(shapes[lines], 0.5, normalized=True)
    return out


def nearest(points):
    """The place in the list of the area whose quarter holds each point, or is nearest to it."""
    shape, points = np.shape(points), np.ravel(np.asarray(points, object))
    found, away = np.zeros(len(points), int), np.full(len(points), np.inf)
    # The first of the list that holds a point has it, as nothing is nearer than that.
    for i, q in reversed(list(enumerate(quarters()))):
        held = sh.intersects(q, points)
        found[held], away[held] = i, 0
    left = np.flatnonzero(away)
    x, y = sh.get_coordinates(points[left]).T
    boxes = []
    for q in quarters():
        x0, y0, x1, y1 = q.bounds
        # A quarter is no nearer than its box, but for the last digits.
        boxes.append(np.hypot(np.maximum(0, np.maximum(x0 - x, x - x1)), np.maximum(0, np.maximum(y0 - y, y - y1))) - 1e-6)
    for i, (q, box) in enumerate(zip(quarters(), boxes)):
        close = np.flatnonzero(box <= away[left])
        far = sh.distance(q, points[left[close]])
        nearer = far < away[left[close]]
        found[left[close[nearer]]], away[left[close[nearer]]] = i, far[nearer]
    return found.reshape(shape)


def owner(shapes):
    """For each shape 1 + the place in the list of the area that it belongs to, or 0 for nobody."""
    shapes = np.atleast_1d(np.asarray(shapes, object))
    touched = np.any([sh.intersects(q, shapes) for q in quarters()], 0)
    return np.where(touched, nearest(middle(shapes)) + 1, 0)


def mine(shapes):
    """Which outlines are this area's."""
    return owner(shapes) == SLUGS.index(SLUG) + 1


def mine_local(rows):
    """Which places, given in metres from the middle of this area's map, are this area's.

    What stands on the far side of an area's own street belongs with the street, so a place that no
    quarter of the list holds goes to the nearest one."""
    if not len(rows):
        return np.zeros(0, bool)
    x, z = np.asarray(rows, float).reshape(len(rows), -1)[:, :2].T
    return nearest(sh.points(E + x, N - z)) == SLUGS.index(SLUG)


@cache
def own():
    return quarters()[SLUGS.index(SLUG)]


@cache
def strip():
    """The part of the neighbours' quarters that this area is built with."""
    around = own().buffer(STRIP)
    return sh.union_all([q.intersection(around) for i, q in enumerate(quarters()) if SLUGS[i] != SLUG])


@cache
def view():
    """This area's quarter and that strip."""
    return sh.union_all([own(), strip()], grid_size=0.001) if not strip().is_empty else own()


@cache
def reach():
    """The ground that streets are drawn on: the view, and the far side of the streets at its other edges."""
    return sh.union_all([own().buffer(VERGE), strip()])


def local(shape):
    return sh.transform(shape, lambda c: np.stack([c[:, 0] - area.E, area.N - c[:, 1]], 1))
