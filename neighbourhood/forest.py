"""Join public stems to historical canopy samples and locate plausible planting beds."""

import gzip
import json

import cv2
import numpy as np
import rasterio
from rasterio.warp import transform
from scipy.spatial import cKDTree

from neighbourhood import area
from neighbourhood import district as d
from neighbourhood.ground import mask

PUBLIC = area.PUBLIC


def year(value):
    y = int(value[:4]) if value else 0
    return y if 1700 < y <= 2026 else 0


def girth(diameter):
    """The width of a trunk in centimetres, and whether the city measured it. Without a measure it is a young street tree's, as in `district.py`."""
    width = float(diameter or 0)
    if not width > 0:
        return 14, False
    return int(width) if width.is_integer() else width, True


def compile_trees():
    rows = d.layer(
        "trees", "Essence_latin", "Essence_fr", "DHP", "Date_Releve", "Date_Plantation"
    )
    species = sorted({(r[2], r[3]) for r in rows})
    index = {name: i for i, name in enumerate(species)}
    pts = np.array([(r[0].x, r[0].y) for r in rows])
    # An older crown cannot belong to a later planting. Nearby stems share the raster.
    with (
        rasterio.open(area.DATA / "canopy.tif") as c,
        rasterio.open(area.DATA / "ground.tif") as terrain,
    ):
        east, north = transform("EPSG:2950", c.crs, *pts.T)
        y, x = rasterio.transform.rowcol(c.transform, east, north)
        v, u = rasterio.transform.rowcol(terrain.transform, *pts.T)
        ground = terrain.read(1)[v, u]
        tops = np.pad(c.read(1), 18, constant_values=c.nodata)
        scale = c.res[0]
    distance = cKDTree(pts).query(pts, k=2)[0][:, 1]
    zz, xx = np.mgrid[-16:17, -16:17]
    radius = np.hypot(xx, zz) * scale
    records = []
    for i, (_, _, latin, name, diameter, checked, planted) in enumerate(rows):
        dbh, measured = girth(diameter)
        slim = any(
            k in latin for k in ("Column", "Fastig", "Spire", "Pyramid", "Italica")
        )
        evergreen = latin.split()[0] in (
            "Pinus",
            "Picea",
            "Abies",
            "Thuja",
            "Larix",
            "Tsuga",
            "Juniperus",
        )
        small = latin.split()[0] in (
            "Malus",
            "Amelanchier",
            "Syringa",
            "Crataegus",
            "Prunus",
        )
        # Size priors bound ambiguous cells where crowns overlap or the trunk is offset.
        h = 2.2 + (10 if small else 23) * (1 - np.exp(-dbh / 57))
        r = min(10, 0.34 + 0.136 * dbh**0.945) * (
            0.48 if slim else 0.65 if evergreen else 1
        )
        supported = False
        if year(planted) <= 2015 and dbh >= 10 and ground[i] > 0:
            patch = tops[y[i] + 2 : y[i] + 35, x[i] + 2 : x[i] + 35] - ground[i]
            reach = min(3.2, 0.7 + r * 0.5, max(1.1, distance[i] * 0.48))
            good = patch[
                (radius <= reach)
                & (patch > h * 0.43)
                & (patch < h * 1.6)
                & (patch < 35)
            ]
            if len(good) >= 4:
                top = float(np.percentile(good, 90))
                h = 0.76 * top + 0.24 * h
                spread = np.count_nonzero(
                    (radius <= min(1.45 * r, max(distance[i] * 0.62, 0.85 * r)))
                    & (patch >= top * 0.52)
                    & (patch <= top * 1.3)
                )
                r = 0.55 * r + 0.45 * np.clip(
                    np.sqrt(spread / np.pi) * scale, 0.6 * r, 1.4 * r
                )
                supported = True
        records.append(
            [
                index[latin, name],
                dbh,
                year(checked),
                year(planted),
                round(float(h), 1),
                round(float(min(h * 0.54, r)), 2),
                int(supported),
                # An eighth entry says that nobody measured the trunk.
                *([] if measured else [1]),
            ]
        )
    return dict(species=species, records=records)


def lawns():
    with rasterio.open(d.WORK / "elevation/aerial.tif") as src:
        photo = src.read(
            out_shape=(3, round(src.height * 0.4), round(src.width * 0.4)),
            resampling=rasterio.enums.Resampling.average,
        ).astype("f")
        left = round(src.bounds.left - d.E + d.W / 2)
        top = round(d.N - src.bounds.top + d.H / 2)
    r, g, b = photo
    cover = np.zeros((d.H, d.W), np.uint8)
    cover[top : top + g.shape[0], left : left + g.shape[1]] = np.clip(
        (2 * g - r - b - 4) * 10, 0, 255
    )
    cover = cv2.GaussianBlur(cover, (3, 3), 0.65)
    keep = mask(g for g, _ in d.layer("boundary"))
    for name in ("roads", "sidewalks", "intersections", "roofs"):
        keep[mask(g for g, _ in d.layer(name)) > 80] = 0
    cover[keep < 150] = 0
    return cover


def entrance_clear(b, f, drawing, p, length):
    if drawing:
        a, end = np.array(drawing["a"]), np.array(drawing["b"])
        across = (a - end) / np.linalg.norm(a - end)
        delta = p - (a + end) / 2
        u = delta @ across
        v = delta @ [-across[1], across[0]] - 0.21
        for x, y, z, w, h, depth, *_ in drawing["boxes"]:
            if (
                y - h / 2 <= 1.05
                and abs(u - x) < (length + w) / 2 + 0.22
                and abs(v - z) < depth / 2 + 0.48
            ):
                return False
        for start, end in drawing["flight"]:
            if (
                min(start[1], end[1]) < 1.6
                and abs(u - (start[0] + end[0]) / 2) < length / 2 + 0.8
                and v > min(start[2], end[2]) - 0.42
            ):
                return False
        return True
    # Match the entrance bay and projected stair run in the procedural façade kit.
    seed = 1
    for ch in f["address"] or str(b["id"]):
        seed = (31 * seed + ord(ch)) % 104729
    a, end = np.array(f["a"]), np.array(f["b"])
    w = np.linalg.norm(end - a)
    bay = w / max(1, int(w / 2.55 + 0.5))
    offset = (p - (a + end) / 2) @ ((end - a) / w)
    door = (w - bay) * (0.5 if seed % 2 else -0.5)
    return abs(offset - door) > length / 2 + 1.0 and (
        f["setback"] < 4.6
        or w < 5.5
        or seed % 4 == 0
        or abs(offset - (door - np.sign(door) * 1.64)) > length / 2 + 0.77
    )


def beds(cover):
    """Use the green end of a residential frontage, leaving the approach clear."""
    with gzip.open(PUBLIC / "district/district.bin") as src:
        data = json.load(src)
    with gzip.open(PUBLIC / "district/facades.bin") as src:
        drawings = {row["name"]: row for row in json.load(src)}
    result = []
    for b in data["buildings"]:
        for f in b["faces"]:
            if f["use"] != "residential" or not 1.9 <= f["setback"] < 13:
                continue
            a, end = np.array(f["a"]), np.array(f["b"])
            width = np.linalg.norm(end - a)
            if not 4.1 <= width < 27:
                continue
            along = (end - a) / width
            front = np.array([along[1], -along[0]])
            for sign in [-1, 1]:
                w = round(min(width * 0.22, 2.7), 2)
                c = (a + end) / 2 + along * sign * (width * 0.5 - w * 0.5 - 0.35)
                for depth in np.arange(f["setback"] - 0.92, 0.97, -0.56):
                    p = c + front * depth
                    x, z = [round(float(n), 2) for n in p]

                    def green(dx, dz):
                        u, v = d.pixel(*(np.array([x, z]) + along * dx + front * dz))
                        return cover[int(v), int(u)] > 70

                    if entrance_clear(b, f, drawings.get(f["address"]), p, w) and all(
                        green(dx, dz)
                        for dx in (-w * 0.42, 0, w * 0.42)
                        for dz in (-0.22, 0, 0.22)
                    ):
                        result.append(
                            [
                                x,
                                z,
                                round(float(np.arctan2(along[1], along[0])), 3),
                                float(w),
                            ]
                        )
                        break
    return result


if __name__ == "__main__":
    out = PUBLIC / "greenery"
    out.mkdir(exist_ok=True)
    data = compile_trees()
    cover = lawns()
    data["beds"] = beds(cover)
    print(len(data["beds"]), "planting strips")
    (out / "forest.bin").write_bytes(
        gzip.compress(
            json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode(),
            mtime=0,
        )
    )
    cover = cv2.resize(cover, (2048, 1792), interpolation=cv2.INTER_AREA)
    assert cv2.imwrite(str(out / "cover.webp"), cover, [cv2.IMWRITE_WEBP_QUALITY, 85])
    print(
        len(data["records"]),
        len(data["species"]),
        sum(r[-1] for r in data["records"]),
        np.count_nonzero(cover > 85),
    )
