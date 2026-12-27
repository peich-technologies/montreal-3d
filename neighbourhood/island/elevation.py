"""Heights of the ground, of every roof and of the trees, one borough or municipality at a time.

    python -m neighbourhood.island.elevation            what is not done yet
    python -m neighbourhood.island.elevation westmount  one part again

Three files of the city's laser survey of 2015 come for each part: the surface with buildings, the
ground as triangles and the canopy. They are deleted once `work/elevation/` holds what the island needs
of them, because together they take several gigabytes: `<part>.npz` with the ground at the nodes and the
crowns, and `<part>.tif` with the height of whatever is built, in decimetres on cells of a metre.
"""

import re
import sys
import time
import zipfile
from array import array

import numpy as np
import rasterio
from numba import njit
from scipy import ndimage

from neighbourhood import city
from neighbourhood.island.frame import E, N, NODE, PARTS, RUNS, WORK

OUT = WORK / "elevation"
RAW = RUNS / "raw"
NONE = -32767
SOURCES = {
    "surface": ("modele-numerique-de-surface-mns", "GeoTIFF"),
    "ground": ("modele-numerique-de-terrain-mnt", "2015", "XML"),
    "canopy": ("modele-numerique-de-canopee-mnc", "GeoTIFF"),
}
# What is lower than so many metres is no building.
LOW = 1.8
# A crown is the highest place within so many metres, and at least so tall.
CROWN, TALL = 4, 5


def triangles(path):
    """Corners of the terrain as (east, north, height), and the three corners of every triangle."""
    ids, points, faces = array("q"), array("d"), array("q")
    with zipfile.ZipFile(path) as pack, pack.open(next(n for n in pack.namelist() if n.lower().endswith(".xml"))) as f:
        for line in f:
            if b"<P " in line:
                ident, *values = re.findall(rb"-?[\d.]+", line)
                ids.append(int(ident))
                points.extend(map(float, values))
            elif b"<F" in line and b"</F>" in line:
                faces.extend(map(int, line[line.index(b">") + 1 : line.index(b"</F>")].split()[:3]))
    ids, points = np.frombuffer(ids, "q"), np.frombuffer(points, "d").reshape(-1, 3)
    where = np.zeros(ids.max() + 1, "q")
    where[ids] = np.arange(len(ids))
    return points[:, [1, 0, 2]], where[np.frombuffer(faces, "q")].reshape(-1, 3)


@njit(cache=True)
def drape(points, faces, left, top, step, height, width):
    """The height of the triangles at the middle of every cell, and NaN beside them."""
    out = np.full((height, width), np.nan, np.float32)
    for f in range(len(faces)):
        a, b, c = points[faces[f, 0]], points[faces[f, 1]], points[faces[f, 2]]
        flat = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if flat == 0:
            continue
        u0 = max(0, int(np.ceil((min(a[0], b[0], c[0]) - left) / step - 0.5)))
        u1 = min(width - 1, int(np.floor((max(a[0], b[0], c[0]) - left) / step - 0.5)))
        v0 = max(0, int(np.ceil((top - max(a[1], b[1], c[1])) / step - 0.5)))
        v1 = min(height - 1, int(np.floor((top - min(a[1], b[1], c[1])) / step - 0.5)))
        for v in range(v0, v1 + 1):
            for u in range(u0, u1 + 1):
                x, y = left + (u + 0.5) * step - a[0], top - (v + 0.5) * step - a[1]
                s = (x * (c[1] - a[1]) - y * (c[0] - a[0])) / flat
                t = (y * (b[0] - a[0]) - x * (b[1] - a[1])) / flat
                if s >= -1e-9 and t >= -1e-9 and s + t <= 1 + 1e-9:
                    out[v, u] = a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2])
    return out


def picture(path):
    names = [n for n in zipfile.ZipFile(path).namelist() if n.lower().endswith(".tif")]
    return f"/vsizip/{path}/{names[0]}"


def crowns(path, ground, left, top):
    """East, north and height of every large crown, in metres, and the share of 8 m squares under leaves."""
    with rasterio.open(path) as src:
        high = src.read(1)
        nothing, place = src.nodata, src.transform
    rows, cols = high.shape
    y = np.clip((top - (place.f + (np.arange(rows) + 0.5) * place.e)).astype(int), 0, ground.shape[0] - 1)
    x = np.clip((place.c + (np.arange(cols) + 0.5) * place.a - left).astype(int), 0, ground.shape[1] - 1)
    tall = np.zeros(high.shape, "f")
    for part in range(0, rows, 2000):
        some = slice(part, part + 2000)
        top_ = high[some].astype("f")
        top_[high[some] == nothing] = np.nan
        tall[some] = np.nan_to_num(top_ - ground[y[some]][:, x])
    tall[(tall < 2) | (tall > 45)] = 0
    smooth = ndimage.gaussian_filter(tall, 1.5)
    size = 2 * round(CROWN / place.a) + 1
    peak = (smooth == ndimage.maximum_filter(smooth, size)) & (tall > TALL)
    v, u = np.nonzero(peak)
    points = np.column_stack([place.c + (u + 0.5) * place.a, place.f + (v + 0.5) * place.e, tall[v, u]])
    v, u = np.nonzero(tall)
    squares = np.stack([
        np.floor((place.c + (u + 0.5) * place.a - E) / NODE).astype(int),
        np.floor((N - place.f - (v + 0.5) * place.e) / NODE).astype(int),
    ])  # fmt: skip
    corner = squares.min(1, initial=0)
    size = squares.max(1, initial=0) - corner + 1
    count = np.bincount((squares[1] - corner[1]) * size[0] + squares[0] - corner[0], minlength=size[0] * size[1])
    share = np.minimum(255, count.reshape(size[1], size[0]) * place.a**2 / NODE**2 * 255).astype("u1")
    return points.astype("f8"), share, corner


def nodes(ground, left, top):
    """The ground at the nodes of the island's lattice, and where the first of them lies."""
    height, width = ground.shape
    i0, i1 = int(np.ceil((left - E) / NODE)), int((left + width - 1e-6 - E) // NODE)
    j0, j1 = int(np.ceil((N - top) / NODE)), int((N - top + height - 1e-6) // NODE)
    u = (np.arange(i0, i1 + 1) * NODE + E - left).astype(int)
    v = (np.arange(j0, j1 + 1) * NODE + top - N).astype(int)
    return ground[np.ix_(v, u)], np.array([i0, j0])


def save_built(path, above, left, top):
    path.parent.mkdir(parents=True, exist_ok=True)
    cells = np.where(above > LOW, np.minimum(above, 3000) * 10, 0)
    cells[np.isnan(above)] = NONE
    look = dict(driver="GTiff", tiled=True, blockxsize=256, blockysize=256, compress="deflate", predictor=2)
    place = rasterio.transform.from_origin(left, top, 1, 1)
    with rasterio.open(path, "w", width=above.shape[1], height=above.shape[0], count=1, dtype="int16", crs=2950, transform=place, nodata=NONE, **look) as out:
        out.write(np.rint(cells).astype("int16"), 1)


def download(part):
    files = {}
    for kind, (dataset, *also) in SOURCES.items():
        found = city.named(city.resources(dataset), PARTS[part], *also)
        if len(found) != 1:
            raise SystemExit(f"{dataset} should have one file for {PARTS[part]}: {[r['name'] for r in found]}")
        name = found[0]["url"].rsplit("/", 1)[1]
        kept, own = city.CITY / name, RAW / name
        if not kept.exists() and not own.exists():
            city.download(found[0]["url"], own)
        files[kind] = kept if kept.exists() else own
    return files


def reduce(part):
    files = download(part)
    with rasterio.open(picture(files["surface"])) as src:
        surface, place, nothing = src.read(1).astype("f"), src.transform, src.nodata
    surface[surface == nothing] = np.nan
    surface[(surface < -20) | (surface > 500)] = np.nan
    left, top = place.c, place.f
    points, faces = triangles(files["ground"])
    ground = drape(points, faces, left, top, place.a, *surface.shape)
    del points, faces
    # The triangles run on beyond the part, across water and the next part.
    ground[np.isnan(surface)] = np.nan
    above = surface - ground
    del surface
    save_built(OUT / f"{part}.tif", above, left, top)
    built = int((above > LOW).sum())
    del above
    level, first = nodes(ground, left, top)
    points, share, corner = crowns(picture(files["canopy"]), ground, left, top)
    np.savez_compressed(OUT / f"{part}.npz", ground=level, first=first, crowns=points, share=share, corner=corner)
    for path in files.values():
        if path.parent == RAW:
            path.unlink()
    return {"built": built, "crowns": len(points), "nodes": int(np.isfinite(level).sum()), "low": float(np.nanmin(level)), "high": float(np.nanmax(level))}


if __name__ == "__main__":
    for part in sys.argv[1:] or [p for p in PARTS if not (OUT / f"{p}.npz").exists()]:
        began = time.time()
        print(part, reduce(part), f"{time.time() - began:.0f} s", flush=True)
