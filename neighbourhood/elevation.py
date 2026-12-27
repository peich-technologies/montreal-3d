"""Build roof heights, colours and uncertainty from open municipal data."""

from collections import Counter
import csv
import json
import sqlite3
from pathlib import Path

import cv2 as cv
import numpy as np
from affine import Affine
import rasterio
from rasterio.enums import Resampling
from rasterio.warp import transform as reproject
from rasterio.windows import Window
import shapely as sh

from neighbourhood.area import DATA, E, MAP, N, PHOTO, PILOT, WORK

DEST = WORK / "elevation"


def covering_window(src, bounds):
    xmin, ymin, width, height = rasterio.windows.from_bounds(
        *bounds, src.transform
    ).flatten()
    x0, y0 = np.floor([xmin / 2, ymin / 2]).astype(int) * 2
    x1, y1 = np.ceil([(xmin + width) / 2, (ymin + height) / 2]).astype(int) * 2
    if x0 < 0 or y0 < 0 or x1 > src.width or y1 > src.height:
        raise ValueError("The photo does not cover the area")
    return x0, y0, x1, y1


def extract_aerial(dest, photo=PHOTO, ground=DATA / "ground.tif"):
    """The area at 40 cm, from its photo at 20 cm."""
    temp = dest.with_suffix(".part.tif")
    with rasterio.open(photo) as src, rasterio.open(ground) as area:
        x0, y0, x1, y1 = (int(v) for v in covering_window(src, area.bounds))
        place = src.transform @ Affine.translation(x0, y0) @ Affine.scale(2)
        look = dict(tiled=True, blockxsize=512, blockysize=512, compress="DEFLATE", predictor=2, photometric="RGB")
        with rasterio.open(temp, "w", driver="GTiff", count=3, width=(x1 - x0) // 2, height=(y1 - y0) // 2, crs=src.crs, transform=place, dtype="uint8", **look) as out:
            out.update_tags(SOURCE="© Gouvernement du Québec, 2018. CC BY 4.0. Cropped and resampled to 40 cm.")
            for y in range(y0, y1, 4096):
                deep, wide = min(4096, y1 - y), x1 - x0
                rgb = src.read([1, 2, 3], window=Window(x0, y, wide, deep), out_shape=(3, deep // 2, wide // 2), resampling=Resampling.average)
                out.write(rgb, window=Window(0, (y - y0) // 2, wide // 2, deep // 2))
    temp.replace(dest)


def layer(db, table, column):
    for blob, value in db.execute(f"SELECT geom,{column} FROM {table} ORDER BY fid"):
        header = 8 + [0, 32, 48, 48, 64][(blob[3] >> 1) & 7]
        yield sh.from_wkb(blob[header:]), value


def sample(geometry, transform, array, locations=False):
    """Sample observed pixel centres in the polygon, including holes."""
    xmin, ymin, xmax, ymax = geometry.bounds
    left, top = (~transform) @ (xmin, ymax)
    right, bottom = (~transform) @ (xmax, ymin)
    x = np.arange(max(0, int(left)), min(array.shape[1], int(right) + 1))
    y = np.arange(max(0, int(top)), min(array.shape[0], int(bottom) + 1))
    px = (x + 0.5) * transform.a + transform.c
    py = (y + 0.5) * transform.e + transform.f
    j, i = np.where(sh.contains_xy(geometry, px[None, :], py[:, None]))
    if locations:
        return array[y[j], x[i]], np.column_stack([px[i], py[j]])
    return array[y[j], x[i]]


def surface_height(values):
    valid = values[(values >= 1.5) & (values < 65)]
    if len(valid) < 3:
        return None, 0, None
    band = np.percentile(valid, [15, 50, 85])
    return round(float(band[1]), 3), len(valid), round(float(band[2] - band[0]), 2)


def roof_colour(patch):
    r, g, b = patch.astype(float).T
    keep = (g < 1.12 * r) | (g < 1.06 * b)
    keep &= (r + g + b > 102) & (r + g + b < 753)
    if keep.sum() < 8:
        return None, 1.0
    rgb = np.rint(np.median(patch[keep], axis=0)).astype(int)
    return "#%02x%02x%02x" % tuple(rgb), round(float(1 - keep.mean()), 3)


def fold_ids(ids):
    """Keep entire roofs in one test fold."""
    return np.asarray(ids, dtype="int64") % 5


def calibration(groups, refs, grid):
    """Median 2016 spot minus 2015 surface bias on the other four folds."""
    residual = refs - grid
    valid = np.isfinite(residual)
    return {g: float(np.median(residual[(groups != g) & valid])) for g in range(5)}


def decide(height, mark, pixels, marks, span, mark_span, occlusion):
    flags = []
    if height is None:
        flags.append("no LiDAR")
    elif pixels < 10:
        flags.append("sparse LiDAR")
    elif span > 2.0:
        flags.append("uneven roof")
    if mark is not None and height is not None and abs(height - mark) > 1.5:
        flags.append("elevation conflict")
    if marks >= 2 and mark_span > 1.8:
        flags.append("mixed elevations")
    if occlusion is None or occlusion > 0.6:
        flags.append("obscured colour")
    if mark is None and height is None:
        return None, "unobserved", "low", flags
    if mark is None:
        return height, "lidar", "medium" if not flags else "low", flags
    if height is None or pixels < 10 or "elevation conflict" in flags:
        return (
            mark,
            "spot",
            (
                "medium"
                if marks > 1 and len(flags) == 1 and "elevation conflict" not in flags
                else "low"
            ),
            flags,
        )
    result = (2 * mark + height) / 3
    confidence = (
        "high" if not flags and abs(height - mark) < 0.8 and pixels >= 20 else "medium"
    )
    if "mixed elevations" in flags or span > 4:
        confidence = "low"
    return result, "spot + lidar", confidence, flags


def assign_marks(db, geometries, ground, transform):
    points, values = zip(*layer(db, "elevations", "elevation"))
    xy = sh.get_coordinates(points)
    rows, cols = rasterio.transform.rowcol(transform, *xy.T)
    h = values - ground[rows, cols]
    pts, roofs = sh.STRtree(geometries).query(points, predicate="within")
    result = [[] for _ in geometries]
    for p, i in zip(pts, roofs):
        if 1.5 <= h[p] < 65:
            result[i].append(h[p])
    return result


def load_grids():
    with rasterio.open(DATA / "ground.tif") as ref, rasterio.open(
        DATA / "surface.tif"
    ) as src:
        if ref.crs != src.crs or ref.transform != src.transform:
            raise ValueError("Mismatched grids")
        ground = ref.read(1, masked=True).filled(np.nan)
        z = src.read(1, masked=True).filled(np.nan) - ground
        return ground, z, ref.transform


def evaluate(records, pitched):
    ids = np.array([row["id"] for row in records])
    groups = fold_ids(ids)
    grid = np.array([row["lidar"] for row in records], float)
    spot = np.array([row["spot"] for row in records], float)
    cal = calibration(groups, spot, grid)
    eligible = np.isfinite(spot) & np.isfinite(grid)
    residual = spot - grid
    adjusted = grid + np.array([cal[g] for g in groups])

    ridge = np.array([pitched.get(str(i), {}).get("ridge") for i in ids], float)
    paired = eligible & np.isfinite(ridge)
    combined = np.where(paired, ridge, adjusted)

    def stats(errors):
        if not len(errors):
            return None
        return dict(
            n=len(errors),
            mae=round(float(abs(errors).mean()), 3),
            median=round(float(np.median(abs(errors))), 3),
            p90=round(float(np.percentile(abs(errors), 90)), 3),
            within1=round(float((abs(errors) <= 1.0).mean()), 4),
        )

    return dict(
        bias=round(float(np.median(residual[eligible])), 3),
        raw=stats(residual[eligible]),
        same_roofs_flat=stats((spot - adjusted)[paired]),
        ridge=stats((spot - ridge)[paired]),
        combined=stats((spot - combined)[eligible]),
        held_out=stats((spot - adjusted)[eligible]),
        missing_spot=int(np.isnan(spot).sum()),
    )


def coverage(roofs):
    area = sum(r["area"] for r in roofs.values())
    summary = {"roofs": len(roofs), "area_share": {}}
    for field in ("confidence", "source", "colorSource"):
        count = Counter()
        totals = Counter()
        for r in roofs.values():
            count[r[field]] += 1
            totals[r[field]] += r["area"]
        summary[field] = dict(count)
        summary["area_share"][field] = {
            k: round(v / area, 5) for k, v in totals.items()
        }
    return summary


def priority_stops(roofs, sidewalks, limit=10):
    """Rank clusters of disputed elevations near a mapped public sidewalk."""
    candidates = {}
    index = sh.STRtree(sidewalks)
    for fid, row in roofs.items():
        flags = set(row["flags"])
        if row["area"] < 65 or not flags.intersection(
            {"mixed elevations", "elevation conflict"}
        ):
            continue
        center = sh.Point(row["xy"])
        sidewalk = sidewalks[index.nearest(center)]
        if center.distance(sidewalk) > 30:
            continue
        start = sh.shortest_line(center, sidewalk).coords[-1]
        candidates[fid] = (np.asarray(start), "elevation conflict" in flags)
    stops = []
    while candidates and len(stops) < limit:
        locations = np.array([p for p, _ in candidates.values()])
        points = sh.points(locations)
        origin, neighbor = sh.STRtree(points).query(
            points, predicate="dwithin", distance=65
        )
        conflicts = np.array([conflict for _, conflict in candidates.values()], int)
        i = np.argmax(np.bincount(origin, weights=1 + conflicts[neighbor]))
        nearby = np.sort(neighbor[origin == i])
        grouped = np.array(list(candidates))[nearby].tolist()
        x, y = locations[i]
        lon, lat = reproject(2950, 4326, [x], [y])
        stops.append(
            dict(
                x=round(x, 2),
                y=round(y, 2),
                latitude=round(lat[0], 6),
                longitude=round(lon[0], 6),
                count=len(grouped),
                conflicts=int(conflicts[nearby].sum()),
                roofs=" ".join(grouped),
            )
        )
        for fid in grouped:
            del candidates[fid]
    return stops


def pitched_roof(geom, xy, heights):
    """Fit symmetric slopes to the grid. Reserve validation and test cells separately."""
    usable = (heights >= 1.5) & (heights < 65)
    xy = xy[usable]
    z = heights[usable].astype(float)
    if len(z) < 45 or not 65 <= geom.area <= 600:
        return None
    fold = (np.floor(xy[:, 0]) + 2 * np.floor(xy[:, 1])) % 5
    training = fold >= 2
    validation = fold == 1
    test = fold == 0
    if min(training.sum(), validation.sum(), test.sum()) < 7:
        return None
    floor, median, peak = np.percentile(z[training], [8, 50, 94])
    if not 1.8 < peak - floor < 6.5:
        return None
    eave = max(2.65, floor)
    center = np.array(geom.minimum_rotated_rectangle.centroid.coords[0])
    box = np.array(geom.minimum_rotated_rectangle.exterior.coords)
    candidates = []
    for delta in np.diff(box[:3], axis=0):
        span = np.linalg.norm(delta)
        axis = delta / span
        cross = (xy - center) @ axis
        offsets, slopes = np.meshgrid(
            np.arange(-span * 0.23, span * 0.23 + 0.1, 0.35),
            np.arange(0.30, 1.31, 0.05),
        )
        offsets = offsets.ravel()
        slopes = slopes.ravel()
        drop = abs(cross[None, :] - offsets[:, None]) * slopes[:, None]
        ridge = np.median((z + drop)[:, training], axis=1)
        fit = np.maximum(eave, ridge[:, None] - drop)
        loss = np.mean(np.minimum(abs(fit - z)[:, training], 1.5), axis=1)
        i = np.argmin(loss)
        candidates.append(
            (
                loss[i],
                axis,
                cross - offsets[i],
                center + axis * offsets[i],
                slopes[i],
                ridge[i],
                fit[i],
            )
        )
    loss, axis, cross, center, slope, ridge, fit = min(
        candidates, key=lambda item: item[0]
    )
    if loss > 0.45 or not 1.75 < ridge - eave < 6.5:
        return None
    for sign in (1, -1):
        wing = (cross * sign > 0.5) & (fit > eave) & training
        if wing.sum() < 6 or np.ptp(fit[wing]) < 1:
            return None

    def error(mask, plane):
        return float(np.mean(abs(z[mask] - plane[mask])))

    flat = np.full(len(z), median)
    if error(validation, fit) > min(0.68, error(validation, flat) * 0.55):
        return None
    flip = np.array([1, -1])
    return dict(
        center=np.round((center - [E, N]) * flip, 2).tolist(),
        axis=np.round(axis * flip, 5).tolist(),
        ridge=round(float(ridge), 2),
        slope=round(float(slope), 3),
        eave=round(float(eave), 2),
        heldout=round(error(test, fit), 3),
        flat=round(error(test, flat), 3),
        cells=int(test.sum()),
    )


def build(dest):
    ground, surface, geo = load_grids()
    with sqlite3.connect(f"file:{MAP}?mode=ro", uri=True) as db:
        geometry, ids = zip(*layer(db, "roofs", "fid"))
        observed = assign_marks(db, geometry, ground, geo)
        sidewalks = [
            g for g, kind in layer(db, "sidewalks", "CATEGORIET") if kind == "Trottoir"
        ]
    with rasterio.open(dest / "aerial.tif") as src:
        photo = src.read().transpose(1, 2, 0)
        aerial = src.transform
    records = []
    pitched = {}
    for geom, ident, marks in zip(geometry, ids, observed):
        core = geom.buffer(-0.9)
        if core.area < 15 or core.area < 0.25 * geom.area:
            core = geom.buffer(-0.25)
        if core.area < 3:
            core = geom
        v, xy = sample(core, geo, surface, locations=True)
        profile = pitched_roof(geom, xy, v)
        if profile:
            pitched[str(ident)] = profile
        h, n, span = surface_height(v)
        rgb, occlusion = roof_colour(sample(core, aerial, photo))
        spot = round(float(np.median(marks)), 3) if marks else None
        mark_span = (
            round(float(np.ptp(np.percentile(marks, [15, 85]))), 2) if marks else None
        )
        records.append(
            dict(
                id=ident,
                area=round(geom.area, 1),
                xy=np.round(geom.representative_point().coords[0], 2).tolist(),
                lidar=h,
                pixels=n,
                spread=span,
                spot=spot,
                marks=len(marks),
                spot_spread=mark_span,
                rgb=rgb,
                occlusion=occlusion,
            )
        )
    metrics = evaluate(records, pitched)
    result = {}
    for r in records:
        corrected = r["lidar"] + metrics["bias"] if r["lidar"] is not None else None
        h, method, conf, flags = decide(
            corrected,
            r["spot"],
            r["pixels"],
            r["marks"],
            r["spread"],
            r["spot_spread"],
            r["occlusion"],
        )
        if h is None:
            h = 2.6 if r["area"] < 40 else 7.4
            flags.append("imputed height")
        color = r.pop("rgb")
        reason = (
            ", ".join(flags)
            if flags
            else (
                "consistent measurements"
                if method == "spot + lidar"
                else "single source"
            )
        )
        result[str(r.pop("id"))] = dict(
            height=round(h, 2),
            color=color or "#777777",
            confidence=conf,
            reason=reason,
            flags=flags,
            source=method,
            colorSource="aerial" if color else "fallback",
            **r,
        )
    metrics.update(coverage(result))
    stops = priority_stops(result, sidewalks)
    with (dest / "priority.csv").open("w", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "x",
                "y",
                "latitude",
                "longitude",
                "count",
                "conflicts",
                "roofs",
            ],
        )
        writer.writeheader()
        writer.writerows(stops)
    metrics["priority_roofs"] = sum(s["count"] for s in stops)
    if pitched:
        metrics["pitched"] = dict(
            count=len(pitched),
            cells=sum(r["cells"] for r in pitched.values()),
            **{
                field: round(float(np.mean([r[field] for r in pitched.values()])), 3)
                for field in ("heldout", "flat")
            },
        )
    for name, payload in [
        ("roofs", result),
        ("metrics", metrics),
        ("pitched", pitched),
    ]:
        file = dest / (name + ".part")
        file.write_text(json.dumps(payload, ensure_ascii=False, allow_nan=False))
        file.replace(dest / (name + ".json"))
    print(json.dumps(metrics))


if __name__ == "__main__":
    DEST.mkdir(parents=True, exist_ok=True)
    # Villeray keeps the one that it was drawn from.
    if not (PILOT and (DEST / "aerial.tif").exists()):
        extract_aerial(DEST / "aerial.tif")
    build(DEST)
