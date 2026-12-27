"""Cut the strip of the neighbours that an area is built with out of the open data of the city.

    AREA=petite-patrie uv run --with geopandas --with rasterio python -m neighbourhood.beside

`seam.py` says how wide it is. `map.gpkg` gets the outlines there that do not touch the area itself, whose
own extract has the others. Their numbers go on far above those of the area. `ground-<slug>.tif` and
`surface-<slug>.tif` hold the grids of each neighbour within the strip, on the cells of its own extract,
and those of the area itself along the edge.
Without a neighbour in the list there is nothing to cut, and the folder stays empty.
"""

import geopandas as gp
import numpy as np
import shapely as sh
from rasterio import features
from rasterio.windows import Window, from_bounds, transform

from neighbourhood import hands, seam
from neighbourhood.area import AREAS, BESIDE
from neighbourhood.city import fetch, fetch_borough
from neighbourhood.seam import FIRST
from neighbourhood.extract import apart, BUILDINGS, METRIC, NONE, OUTLINES, cut, draped, inside, near, outline, picture, save_grid, trees, triangles, whole

# Metres of the area's own ground along the edge that are cut again.
RIM = 30


def outlines(strip, own):
    """Every layer of the city within the strip, without what touches the area itself."""
    edge = gp.GeoDataFrame(geometry=[strip], crs=METRIC)
    files = {name: inside(fetch(dataset, file)) + (f"/{member}" if member else "") for name, dataset, file, member in OUTLINES}
    files["roofs"] = inside(fetch(*BUILDINGS)) + "/CARTO-BAT-TOIT.shp"
    found = {name: whole(near(path, edge), strip) for name, path in files.items()} | {"trees": whole(trees(edge), strip)}
    for name, rows in found.items():
        rows = rows[~rows.intersects(own)].reset_index(drop=True)
        rows.index = rows.index + FIRST
        rows.index.name = "fid"
        found[name] = rows
    # Homes are measured by the build of their own area. Here they only take their room.
    found["roofs"] = apart(found["roofs"])
    found["roofs"]["height_m"] = np.nan
    return found


def grids(slug, strip):
    """Surface and ground of a neighbour within the strip, as its own extract has them."""
    boundary = outline(AREAS[slug]["quartier"])
    borough = boundary["Arrondissement"][0]
    surface, place, crs = cut(picture(fetch_borough("modele-numerique-de-surface-mns", borough, "GeoTIFF")), boundary)
    window = from_bounds(*strip.intersection(boundary.geometry[0]).bounds, place)
    left, top = max(0, int(window.col_off)), max(0, int(window.row_off))
    right = min(surface.shape[1], int(np.ceil(window.col_off + window.width)))
    low = min(surface.shape[0], int(np.ceil(window.row_off + window.height)))
    part = np.s_[top:low, left:right]
    place = transform(Window(left, top, right - left, low - top), place)
    shape = (low - top, right - left)
    ground = draped(*triangles(fetch_borough("modele-numerique-de-terrain-mnt", borough, "2015", "XML")), shape, place)
    ground[~features.geometry_mask([boundary.geometry[0]], shape, place, invert=True)] = NONE
    return surface[part].astype("f"), ground, place, crs


def ground_of(slug_and_strip):
    return grids(*slug_and_strip)


def build():
    BESIDE.mkdir(parents=True, exist_ok=True)
    for old in BESIDE.iterdir():
        old.unlink()
    strip = seam.strip()
    if strip.is_empty:
        return {}
    layers = outlines(strip, seam.own())
    part = BESIDE / "part.gpkg"
    for name, rows in layers.items():
        rows.to_file(part, layer=name, driver="GPKG", index=True)
    part.replace(BESIDE / "map.gpkg")
    # Along the edge the area's own grids too, cut the way its neighbours cut them.
    sight = sh.union_all([strip, seam.own().intersection(strip.buffer(RIM))])
    met = [(slug, sight) for slug, quarter in zip(seam.SLUGS, seam.quarters()) if sh.intersection(quarter, sight).area > 0]
    for (slug, _), (surface, ground, place, crs) in zip(met, hands.each(ground_of, met)):
        save_grid(BESIDE / f"surface-{slug}.tif", surface, place, crs)
        save_grid(BESIDE / f"ground-{slug}.tif", ground, place, crs)
    return {k: len(v) for k, v in layers.items()}


if __name__ == "__main__":
    print(build())
