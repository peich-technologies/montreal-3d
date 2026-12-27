"""Cut one neighbourhood out of the open data of the city: outlines, trees, spot heights and three grids.

    AREA=petite-patrie uv run --with geopandas --with rasterio python -m neighbourhood.extract

Each function names its source in the city's portal. Every feature that touches the
outline of the neighbourhood stays whole, so that a roof across the edge is not cut. The grids stop
at the outline. `--out` writes somewhere else, for a comparison.
"""

import argparse
import json
import re
import zipfile
from functools import cache
from pathlib import Path

import geopandas as gp
import numpy as np
import rasterio
import shapely as sh
from rasterio import features
from rasterio.transform import from_origin
from rasterio.windows import from_bounds

from neighbourhood.area import DATA, MAP, QUARTIER
from neighbourhood.city import fetch, fetch_borough
from neighbourhood.quarters import outlines, published, quarter_of

METRIC = 2950
# The grid that city files without a note about it are in.
OLD_METRIC = 32188
NONE = -32767
BUILDINGS = ("batiment-2d", "batiments_2d_2016_arrondissements.zip")
ROADS = "voirie-chaussee-intersection"
# Layer, dataset, file and the shape inside it.
OUTLINES = [
    ("elevations", *BUILDINGS, "CARTO-BAT-COTE.shp"),
    ("park_furniture", "mobilierurbaingp", "mobilierurbaingp.zip", None),
    ("parks", "grands-parcs-parcs-d-arrondissements-et-espaces-publics", "espace_vert.json", None),
    ("roads", ROADS, "voi_chaussee_s_c22_shp.zip", None),
    ("intersections", ROADS, "voi_intersection_s_n12_shp.zip", None),
    ("sidewalks", "voirie-trottoir-ilot", "voi_trottoir_s_t12_shp.zip", None),
]
TREES = ["EMP_NO", "Essence_latin", "Essence_fr", "DHP", "Date_Releve", "Date_Plantation", "CODE_PARC", "NOM_PARC", "Longitude", "Latitude"]
# A roof is measured this far within its outline, and with so many cells at least.
RIM, CELLS, LEAST = 1, 10, 2


def inside(path):
    """A file, or what is inside its archive, as the readers address it."""
    return f"/vsizip/{path}" if path.suffix == ".zip" else str(path)


def outline(name):
    """The outline of a quarter, or of a part of one, with what the city notes about the quarter."""
    known = outlines()
    if name not in known:
        raise SystemExit(f"{name} is not a neighbourhood of the city: {', '.join(sorted(known))}")
    areas = gp.read_file(published())
    found = areas[areas["Q_sociologique"] == quarter_of(name)].to_crs(METRIC).reset_index(drop=True)
    if name not in set(areas["Q_sociologique"]):
        found.geometry = [sh.multipolygons(sh.get_parts(known[name]))]
    return found


def repaired(shape):
    """A valid shape without the loose points and lines that a repair leaves behind."""
    if shape is None or shape.is_valid:
        return shape
    parts = [p for p in sh.get_parts(sh.make_valid(shape)) if p.area > 0]
    parts = [q for p in parts for q in sh.get_parts(p)]
    return parts[0] if len(parts) == 1 else sh.MultiPolygon(parts)


def whole(rows, area):
    """The features that touch the area, repaired where their outline crosses itself."""
    rows = rows.to_crs(METRIC)
    rows["geometry"] = [repaired(g) for g in rows.geometry]
    return rows[rows.intersects(area)].reset_index(drop=True)


def apart(rows):
    """Every piece of a shape as a row of its own. One roof in two pieces would make all others of the file multiple shapes too."""
    return rows.explode(index_parts=False).reset_index(drop=True)


def near(path, boundary):
    """The rows of a file around the boundary."""
    import pyogrio

    crs = pyogrio.read_info(path)["crs"] or OLD_METRIC
    rows = gp.read_file(path, bbox=tuple(boundary.buffer(5).to_crs(crs).total_bounds))
    return rows if rows.crs else rows.set_crs(OLD_METRIC)


def trees(boundary):
    import pandas as pd

    rows = pd.read_csv(fetch("arbres", "arbres-publics.csv"), usecols=TREES, low_memory=False)[TREES]
    x0, y0, x1, y1 = boundary.to_crs(4326).total_bounds
    rows = rows[rows["Longitude"].between(x0, x1) & rows["Latitude"].between(y0, y1)]
    return gp.GeoDataFrame(rows, geometry=gp.points_from_xy(rows["Longitude"], rows["Latitude"]), crs=4326)


def picture(path):
    """The one image in an archive."""
    names = [n for n in zipfile.ZipFile(path).namelist() if n.lower().endswith(".tif")]
    return f"/vsizip/{path}/{names[0]}"


def cut(path, boundary):
    """The cells of a grid within the boundary, on their own places."""
    with rasterio.open(path) as src:
        edge = boundary.to_crs(src.crs)
        x0, y0, x1, y1 = edge.total_bounds
        window = from_bounds(x0, y0, x1, y1, src.transform)
        left, top = np.floor([window.col_off, window.row_off]).astype(int)
        right = int(np.ceil(window.col_off + window.width))
        low = int(np.ceil(window.row_off + window.height))
        window = rasterio.windows.Window(left, top, right - left, low - top)
        cells = src.read(1, window=window, boundless=True, fill_value=src.nodata)
        place = src.window_transform(window)
        cells[~features.geometry_mask(edge.geometry, cells.shape, place, invert=True)] = NONE
        return cells, place, src.crs


@cache
def triangles(path):
    """Corners of the terrain as (east, north, height), and the three corners of every triangle."""
    with zipfile.ZipFile(path) as pack:
        text = pack.read(pack.namelist()[0])
    numbers = lambda found, kind: np.fromstring(b" ".join(found), kind, sep=" ")
    ids = numbers(re.findall(rb'<P id="(\d+)">', text), int)
    points = numbers(re.findall(rb'<P id="\d+">([^<]*)<', text), float).reshape(-1, 3)
    faces = numbers(re.findall(rb"<F>([^<]*)<", text), int).reshape(-1, 3)
    where = np.zeros(ids.max() + 1, int)
    where[ids] = np.arange(len(ids))
    return points[:, [1, 0, 2]], where[faces]


def draped(points, faces, shape, place):
    """The height of the terrain at the centre of every cell."""
    corner = points[faces]
    x0, y1 = place.c, place.f
    x1, y0 = x0 + shape[1] * place.a, y1 + shape[0] * place.e
    low, high = corner[..., :2].min(1), corner[..., :2].max(1)
    corner = corner[(high[:, 0] > x0) & (low[:, 0] < x1) & (high[:, 1] > y0) & (low[:, 1] < y1)]
    rings = sh.polygons(np.concatenate([corner[..., :2], corner[:, :1, :2]], 1))
    owner = features.rasterize(zip(rings, range(1, len(rings) + 1)), shape, transform=place, dtype="int32")
    v, u = np.nonzero(owner)
    a, b, c = corner[owner[v, u] - 1].transpose(1, 0, 2)
    x, y = place.c + (u + 0.5) * place.a, place.f + (v + 0.5) * place.e
    ab, ac = b - a, c - a
    flat = ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0]
    dx, dy = x - a[:, 0], y - a[:, 1]
    s = (dx * ac[:, 1] - dy * ac[:, 0]) / flat
    t = (dy * ab[:, 0] - dx * ab[:, 1]) / flat
    out = np.full(shape, NONE, "f")
    out[v, u] = a[:, 2] + s * ab[:, 2] + t * ac[:, 2]
    return out


def measured(roofs, surface, ground, place):
    """Usable cells on each roof and the median height above the ground beneath it."""
    good = (surface != NONE) & (ground != NONE)
    height = np.where(good, surface - ground, np.nan)
    counts, medians = [], []
    for roof in roofs:
        core = roof.buffer(-RIM)
        values = np.empty(0)
        if not core.is_empty:
            x0, y0, x1, y1 = core.bounds
            u0, v0 = (max(0, int(k)) for k in ~place @ (x0, y1))
            u1, v1 = (max(0, int(k) + 1) for k in ~place @ (x1, y0))
            part = height[v0:v1, u0:u1]
            if part.size:
                x = place.c + (np.arange(u0, u0 + part.shape[1]) + 0.5) * place.a
                y = place.f + (np.arange(v0, v0 + part.shape[0]) + 0.5) * place.e
                values = part[sh.contains_xy(core, x[None], y[:, None])]
                values = values[np.isfinite(values)]
        middle = round(float(np.median(values)), 1) if len(values) >= CELLS else 0
        counts.append(len(values))
        medians.append(middle if middle >= LEAST else np.nan)
    return np.array(counts), np.array(medians, "f")


def save_grid(path, cells, place, crs):
    look = dict(driver="GTiff", tiled=True, blockxsize=256, blockysize=256, compress="deflate", predictor=1)
    with rasterio.open(path, "w", width=cells.shape[1], height=cells.shape[0], count=1, dtype=cells.dtype, crs=crs, transform=place, nodata=NONE, **look) as out:
        out.write(cells, 1)


def build(name, out, filename):
    out.mkdir(parents=True, exist_ok=True)
    boundary = outline(name)
    area, borough = boundary.geometry[0], boundary["Arrondissement"][0]
    surface, place, crs = cut(picture(fetch_borough("modele-numerique-de-surface-mns", borough, "GeoTIFF")), boundary)
    canopy, above, flat = cut(picture(fetch_borough("modele-numerique-de-canopee-mnc", borough, "GeoTIFF")), boundary)
    ground = draped(*triangles(fetch_borough("modele-numerique-de-terrain-mnt", borough, "2015", "XML")), surface.shape, place)
    ground[~features.geometry_mask([area], ground.shape, place, invert=True)] = NONE
    save_grid(out / "surface.tif", surface.astype("f"), place, crs)
    save_grid(out / "ground.tif", ground, place, crs)
    save_grid(out / "canopy.tif", canopy, above, flat)

    layers = {"boundary": boundary}
    for layer, dataset, file, member in OUTLINES:
        path = inside(fetch(dataset, file)) + (f"/{member}" if member else "")
        layers[layer] = whole(near(path, boundary), area)
    layers["trees"] = whole(trees(boundary), area)
    roofs = apart(whole(near(inside(fetch(*BUILDINGS)) + "/CARTO-BAT-TOIT.shp", boundary), area))
    roofs["samples"], roofs["height_m"] = measured(roofs.geometry, surface, ground, place)
    layers["roofs"] = roofs

    part = out / (filename + ".part.gpkg")
    part.unlink(missing_ok=True)
    for layer, rows in layers.items():
        rows.to_file(part, layer=layer, driver="GPKG")
    part.replace(out / filename)
    known = roofs["height_m"].notna()
    return {k: len(v) for k, v in layers.items()} | {
        "km2": round(area.area / 1e6, 2),
        "measured": int(known.sum()),
        "measured_area": round(float(roofs[known].area.sum() / roofs.area.sum()), 4),
        "without_ground": int(((surface != NONE) & (ground == NONE)).sum()),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=DATA)
    args = parser.parse_args()
    if args.out == DATA and MAP.name == "Villeray.gpkg":
        raise SystemExit("Villeray's own files stay as they are. Name another folder with --out to compare.")
    found = build(QUARTIER, args.out, MAP.name)
    (args.out / "extract.json").write_text(json.dumps(found, indent=1))
    print(found)
