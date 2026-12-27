"""Trees on private ground, which the city's inventory leaves out.

Crowns are the bumps of the laser-measured canopy that were still green in the
2018 photograph and that no roof or public tree explains.

    python -m neighbourhood.yard_trees <folder with canopy.tif and ground.tif> <orthophoto.tif>
"""

import gzip
import json
import sqlite3
import sys
from pathlib import Path

import cv2
import numpy as np
import rasterio
import shapely as sh
from rasterio.enums import Resampling
from rasterio.warp import reproject
from scipy.ndimage import distance_transform_edt

from neighbourhood import hands
from neighbourhood.area import E, MAP, N, PUBLIC, local
from neighbourhood.district import layer

PIXEL = 0.5
# West, north, east and south ends of the search in district metres, whole tens within the outline.
(_left, _low), (_right, _high) = [local(*p) for p in np.reshape(layer("boundary")[0][0].bounds, (2, 2))]
BOX = tuple(int(v / 10) * 10 for v in (_left, _high, _right, _low))
SHAPE = (int((BOX[3] - BOX[1]) / PIXEL), int((BOX[2] - BOX[0]) / PIXEL))


def grid(path, band=1, how=Resampling.bilinear):
    out = np.full(SHAPE, np.nan, "f")
    place = rasterio.transform.from_origin(E + BOX[0], N - BOX[1], PIXEL, PIXEL)
    with rasterio.open(path) as src:
        reproject(
            rasterio.band(src, band), out, dst_transform=place, dst_crs="EPSG:2950",
            src_nodata=src.nodata, dst_nodata=np.nan, resampling=how,
        )
    return out


def leafy(photo):
    """Dark or middling green, as crowns are, where lawns are pale and roofs are grey."""
    r, g, b = [photo[i] * k * 1.45 for i, k in enumerate((1.2, 1, 0.88))]
    grey = 0.3 * r + 0.6 * g + 0.1 * b
    return ((2 * g - r - b) > 0.09 * grey) & (grey < 150)


def paint(rings, value=1, canvas=None):
    canvas = np.zeros(SHAPE, np.uint8) if canvas is None else canvas
    for polygon in rings:
        pts = [np.round((np.array(r) - BOX[:2]) / PIXEL * 16).astype(np.int32) for r in polygon]
        cv2.fillPoly(canvas, pts, value, shift=4)
    return canvas


def crowns(height, open_, least=1.7):
    """Greedy: the highest free bump takes the ground around it, then the next one."""
    free = open_ & (height > least)
    smooth = cv2.GaussianBlur(np.where(free, height, 0).astype("f"), (0, 0), 1.6)
    peak = (smooth == cv2.dilate(smooth, np.ones((5, 5)))) & free
    v, u = np.nonzero(peak)
    order = np.argsort(-smooth[v, u])
    taken = np.zeros(SHAPE, bool)
    found = []
    for i in order:
        y, x = int(v[i]), int(u[i])
        if taken[y, x]:
            continue
        tall = float(height[max(0, y - 2) : y + 3, max(0, x - 2) : x + 3].max())
        reach = min(7, 0.9 + 0.36 * tall)
        k = int(reach / PIXEL) + 1
        y0, x0 = max(0, y - k), max(0, x - k)
        yy, xx = np.mgrid[y0 : min(SHAPE[0], y + k + 1), x0 : min(SHAPE[1], x + k + 1)]
        window = np.s_[y0 : y0 + yy.shape[0], x0 : x0 + yy.shape[1]]
        disc = np.hypot(yy - y, xx - x) * PIXEL <= reach
        own = disc & free[window] & ~taken[window] & (height[window] > 0.4 * tall)
        area = own.sum() * PIXEL**2
        if area < 2.2:
            continue
        r = float(np.clip(np.sqrt(area / np.pi) * 1.14, 0.9, reach))
        # The trunk stands under the middle of the leaves.
        cy, cx = yy[own].mean(), xx[own].mean()
        cy, cx = (cy + y) / 2, (cx + x) / 2
        taken[window] |= np.hypot(yy - cy, xx - cx) * PIXEL <= r * 0.92
        found.append((BOX[0] + (cx + 0.5) * PIXEL, BOX[1] + (cy + 0.5) * PIXEL, tall, r, int(cy), int(cx)))
    return found


def parks():
    """Outlines of the public parks, where the inventory already has every tree."""
    with sqlite3.connect(f"file:{MAP}?mode=ro", uri=True) as db:
        shapes = [
            sh.from_wkb(blob[8 + [0, 32, 48, 48, 64][(blob[3] >> 1) & 7] :])
            for (blob,) in db.execute("select geom from parks")
        ]
    return [
        [[(x - E, N - y) for x, y, *_ in ring.coords] for ring in (p.exterior, *p.interiors)]
        for shape in shapes
        for p in getattr(shape, "geoms", [shape])
    ]


def prepare(data, photograph):
    with gzip.open(PUBLIC / "district/district.bin") as f:
        district = json.load(f)
    with gzip.open(PUBLIC / "greenery/forest.bin") as f:
        records = json.load(f)["records"]
    ground = grid(data / "ground.tif")
    height = grid(data / "canopy.tif") - ground
    height = np.where(np.isfinite(height) & (height < 28), height, 0).astype("f")
    photo = np.stack(hands.together(lambda band: grid(photograph, band, Resampling.average), (1, 2, 3)))
    green = cv2.GaussianBlur(leafy(photo).astype("f"), (0, 0), 1.4) > 0.3
    inside = paint([[p[0]] if isinstance(p[0][0], list) else [p] for p in district["boundary"]]) > 0
    inside = cv2.dilate(inside.astype(np.uint8), np.ones((41, 41))) > 0
    inside &= paint(parks()) == 0
    roofs = paint([b["rings"] for b in district["buildings"]]) > 0
    # Lanes have no sidewalk, and yard trees lean over them. Over a street, a crown hangs from a
    # front garden close by, or from a public tree that has been felled since.
    walks = sh.union_all([sh.Polygon(p[0]).buffer(0) for p in district["walk"]])
    sh.prepare(walks)
    avenues, lanes = [], []
    for p in district["road"]:
        shape = sh.Polygon(p[0]).buffer(0)
        beside = shape.buffer(2.5).intersection(walks).area / shape.length
        (avenues if beside > 0.3 else lanes).append(p)
    street = paint(avenues + district["walk"] + district["junction"])
    street = cv2.dilate(street, np.ones((5, 5))) > 0
    paved = (paint(lanes) > 0) | cv2.dilate(roofs.astype(np.uint8), np.ones((3, 3))).astype(bool)
    soil = distance_transform_edt(paved, return_distances=False, return_indices=True)
    ahead, garden = distance_transform_edt(paved | street, return_indices=True)
    trunks = np.array([t[:2] for t in district["trees"]])
    wide = np.array([r[5] for r in records])
    known = np.zeros(SHAPE, np.uint8)
    for (x, z, *_), r in zip(district["trees"], records):
        at = np.round((np.array([x, z]) - BOX[:2]) / PIXEL * 16).astype(int)
        cv2.circle(known, tuple(int(n) for n in at), int(max(1.6, r[5] * 1.05) / PIXEL * 16), 1, -1, shift=4)
    open_ = inside & green & (known == 0) & ~(cv2.erode(roofs.astype(np.uint8), np.ones((5, 5))) > 0)
    rows = []
    for x, z, tall, r, v, u in crowns(height, open_):
        if not (0 <= v < SHAPE[0] and 0 <= u < SHAPE[1]):
            continue
        if street[v, u] and (ahead[v, u] * PIXEL > min(3.5, 0.7 * r) or np.hypot(*(trunks - (x, z)).T).min() < max(3, 0.75 * r)):
            continue
        # A trunk stands on the nearest open ground.
        y, w = (garden if street[v, u] else soil)[:, v, u]
        x, z = x + (w - u) * PIXEL, z + (y - v) * PIXEL
        away = np.hypot(*(trunks - (x, z)).T)
        if (away < np.maximum(2.8, wide * 0.85 + r * 0.45)).any():
            continue
        patch = photo[:, max(0, v - 2) : v + 3, max(0, u - 2) : u + 3].mean((1, 2)) * (1.74, 1.45, 1.28)
        shade = float(patch @ (0.3, 0.6, 0.1))
        slim = r < 0.21 * tall
        rows.append([round(x * 10), round(z * 10), round(tall * 10), round(r * 10), round(shade), int(slim)])
    return rows


if __name__ == "__main__":
    rows = prepare(Path(sys.argv[1]), sys.argv[2])
    out = PUBLIC / "greenery/yard-trees.bin"
    out.write_bytes(gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), 9, mtime=0))
    a = np.array(rows)
    print(len(rows), "trees", out.stat().st_size // 1000, "KB", np.percentile(a[:, 2:5], [5, 25, 50, 75, 95], axis=0))
