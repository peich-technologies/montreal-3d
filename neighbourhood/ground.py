"""Bake the ground from the 2018 aerial photograph and the city's outlines.

The photograph shows shadows, cars and tree crowns, which the viewer draws itself. Every
pixel they hide takes the colour of the same material around it, so that three pictures
come out: the colour of the ground, how far each spot is from the edge of a lawn, a street
and a roadway, and the colour of the lawns alone.
"""

import gzip
import json
import math
import sys
from pathlib import Path

import cv2 as cv
import numpy as np
import rasterio
import shapely as sh
from rasterio.enums import Resampling
from rasterio.windows import Window, from_bounds

from neighbourhood import area, hands
from neighbourhood.around import clear
from neighbourhood.district import OUT, E, H, N, W, in_view
from neighbourhood.outskirts import outskirts

PUBLIC = area.PUBLIC
PHOTO = area.PHOTO
# Metres on either side of an edge that the cover picture measures.
REACH = 3
# How far an opening for water stands out from the meeting of a lawn and a street.
MARGIN = 0.75
# Brightness of the photograph as the wider city uses it, and of the ground and the roofs here.
CITY = 1.4
GROUND = 0.92
ROOFS = 0.9
LAWN = np.array([0.072, 0.125, 0.040], "f")
# The middle colour of the lawns in the photograph. One for the whole city, so that areas agree where they meet.
PLAIN_LAWN = np.array([0.07805659, 0.0986892, 0.06772459], "f")
ASPHALT = np.array([0.088, 0.089, 0.092], "f")
CONCRETE = np.array([0.33, 0.315, 0.285], "f")
# What an unmapped lot, lane or yard may be made of, and how bright its photograph is then.
GRAVEL = np.array([0.245, 0.236, 0.215], "f")
EARTH = np.array([0.170, 0.132, 0.092], "f")
SAND = np.array([0.42, 0.35, 0.25], "f")
PALE = 0.19
SOIL = np.array([0.155, 0.118, 0.080], "f")
# How much of its bare earth a worn lawn shows in a good summer.
WORN = 0.33
# Paving in a park that no map outlines counts from this many square metres.
PLAZA = 40


def mask(geoms, dx=0, dz=0, scale=1):
    out = np.zeros((H * scale, W * scale), np.uint8)
    for g in geoms:
        for poly in sh.get_parts(g):
            points = []
            for ring in [poly.exterior, *poly.interiors]:
                xy = sh.get_coordinates(ring)
                xy[:, 0] += W / 2 - E + dx
                xy[:, 1] = N + H / 2 - xy[:, 1] + dz
                points.append(np.round(xy * scale * 16).astype(np.int32))
            cv.fillPoly(out, points, 255, cv.LINE_AA, shift=4)
    return out


def linear(rgb):
    return (rgb.astype("f") / 255) ** 2.2


def display(light):
    return np.round(np.clip(light, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)


def edges(inside, scale=1, band=512):
    """Metres to the nearest edge, positive inside, for a mask drawn at `scale` pixels a metre.

    Goes band by band, and keeps one value a metre."""
    rows, apart = inside.shape[0], (REACH + 2) * scale
    out = np.empty((rows // scale, inside.shape[1] // scale), "f")
    for top in range(0, rows, band):
        first = max(0, top - apart)
        near = measure(inside[first : top + band + apart], scale)
        part = near[top - first : top - first + band][::scale, ::scale]
        out[top // scale : top // scale + len(part)] = part
    return out


def measure(inside, scale):
    on = (inside > 127).astype(np.uint8)
    d = cv.distanceTransform(on, cv.DIST_L2, 5) - cv.distanceTransform(1 - on, cv.DIST_L2, 5)
    d = np.clip(d / scale, -REACH, REACH)
    # A partly covered pixel says where the edge crosses it.
    rim = (inside > 2) & (inside < 253) & (np.abs(d) < 1.5 / scale)
    d[rim] = (inside[rim].astype("f") / 255 - 0.5) / scale
    return d


def coded(distance):
    return np.clip(np.round(128 + distance * 127 / REACH), 0, 255).astype(np.uint8)


def spread(colour, weight, sigma, levels=6):
    """Average `colour` where it has weight, and carry it on over places that have none."""
    out = np.zeros_like(colour)
    left = np.ones(weight.shape, "f")
    small, w = colour * weight[..., None], weight
    for i in range(levels):
        a, b = cv.GaussianBlur(small, (0, 0), sigma).reshape(small.shape), cv.GaussianBlur(w, (0, 0), sigma)
        size = weight.shape[::-1]
        if i:
            full, b = cv.resize(a, size).reshape(colour.shape), cv.resize(b, size)
        else:
            full = a
        found = full / np.maximum(b, 1e-6)[..., None]
        share = left * np.clip(b * 8, 0, 1)
        out += found * share[..., None]
        left = left - share
        w = cv.resize(w, None, fx=0.5, fy=0.5, interpolation=cv.INTER_AREA)
        small = cv.resize(small, None, fx=0.5, fy=0.5, interpolation=cv.INTER_AREA)
        small = small.reshape(*w.shape, -1)
    return out + left[..., None] * (colour * weight[..., None]).sum((0, 1)) / max(1, weight.sum())


def greenness(light):
    """Above zero where plants grow, in light and in shade alike."""
    r, g, b = np.moveaxis(light, -1, 0)
    return (2 * g - r - b) / (r + g + b + 0.012)


def opened(light, sigma=16):
    """Brings the shade nearer to the light around it, as the wider city does."""
    grey = light @ np.array([0.3, 0.6, 0.1], "f")
    local = cv.GaussianBlur(grey, (0, 0), sigma)
    return light * np.clip((0.55 * local + 0.012) / (grey + 0.012), 1, 2.4)[..., None]


def photograph(src, x0, z0, x1, z1, scale):
    window = from_bounds(E + x0, N - z1, E + x1, N - z0, src.transform)
    shape = (3, round((z1 - z0) * scale), round((x1 - x0) * scale))
    rgb = src.read([1, 2, 3], window=window, out_shape=shape, resampling=Resampling.average)
    return clear(linear(rgb.transpose(1, 2, 0)))


def crowns():
    """Where the laser survey found something tall, on the ground picture's own metres."""
    out = np.zeros((H, W), np.uint8)
    for folder, tail in [(area.DATA, ""), *((area.BESIDE, p.stem.removeprefix("ground")) for p in sorted(area.BESIDE.glob("ground-*.tif")) if p.stem != f"ground-{area.SLUG}")]:
        with (
            rasterio.open(folder / f"surface{tail}.tif") as top,
            rasterio.open(folder / f"ground{tail}.tif") as low,
        ):
            x = round(top.bounds.left - E + W / 2)
            z = round(N - top.bounds.top + H / 2)
            across = slice(max(0, -x), min(top.width, W - x))
            for row in range(max(0, -z), min(top.height, H - z), 256):
                window = Window(across.start, row, across.stop - across.start, min(256, top.height - row, H - z - row))
                part = (top.read(1, window=window) - low.read(1, window=window)) > 2.2
                put = np.s_[z + row : z + row + part.shape[0], x + across.start : x + across.stop]
                out[put] |= part
    return out


def survey(streets, roofs, parks, tall, tile=512, margin=48):
    """The colours of lawns and of hard ground, and how surely each metre is a lawn."""
    lawn, hard, seen = (np.zeros((H, W, 3), np.uint8) for _ in range(3))
    green = np.zeros((H, W), np.uint8)

    def square(at):
        """One tile of all four pictures. It writes to no place that another one writes to."""
        j, i = at
        with rasterio.Env(GDAL_CACHEMAX=128), rasterio.open(PHOTO) as src:
            j0, j1 = max(0, j - margin), min(H, j + tile + margin)
            i0, i1 = max(0, i - margin), min(W, i + tile + margin)
            cut = np.s_[j0:j1, i0:i1]
            fine = photograph(src, i0 - W / 2, j0 - H / 2, i1 - W / 2, j1 - H / 2, 2)
            light = cv.resize(fine, None, fx=0.5, fy=0.5, interpolation=cv.INTER_AREA)
            level = light @ np.array([0.3, 0.6, 0.1], "f")
            shaded = cv.dilate((level < 0.055).astype("f"), np.ones((3, 3)))
            plant = greenness(cv.GaussianBlur(light, (0, 0), 0.8))
            covered = np.maximum(tall[cut], cv.dilate(roofs[cut], np.ones((3, 3), np.uint8)) // 255)
            paved = streets[cut] > 100
            open_ = (1 - shaded) * (1 - covered) * ~paved
            likely = np.clip((plant - 0.04) / 0.07, 0, 1)
            # Under crowns and in shade the ground is what lies open around it, or a park's lawn.
            trust = open_ + 0.12 * (1 - covered) * shaded * ~paved
            around = spread(likely[..., None], trust, 1.0)[..., 0]
            hidden = 1 - np.clip(trust * 2, 0, 1)
            wooded = tall[cut] * (roofs[cut] < 128)
            guess = np.maximum(around, np.where(parks[cut] > 128, 0.9, 0.42 * wooded + around * 0.6))
            sure = likely * (1 - hidden) + guess * hidden
            sure = cv.GaussianBlur(sure, (0, 0), 0.9)
            sure[paved] = 0
            keep = np.s_[j - j0 : j - j0 + tile, i - i0 : i - i0 + tile]
            put = np.s_[j : j + tile, i : i + tile]
            green[put] = np.round(sure * 255)[keep]
            lawn[put] = display(spread(light, open_ * (plant > 0.10), 4)[keep])
            bare = open_ * (plant < 0.045)
            # The middle value over a few metres leaves out cars and painted lines.
            calm = np.dstack([cv.medianBlur(c, 5) for c in np.moveaxis(light.astype("f"), -1, 0)])
            hard[put] = display(spread(calm, bare, 1.3)[keep])
            seen[put] = display(opened(light * CITY)[keep])

    hands.together(square, [(j, i) for j in range(0, H, tile) for i in range(0, W, tile)])
    print("surveyed")
    return lawn, hard, green, seen


def openings():
    """The pond and the pools, whose water lies lower than the ground around it."""
    data = json.loads(gzip.decompress((PUBLIC / "district/district.bin").read_bytes()))
    fields = json.loads(gzip.decompress((PUBLIC / "district/parks.bin").read_bytes()))
    pond = data.get("jarry", {}).get("pond")
    rings = [*([pond] if pond else []), *fields["outlines"].get("pond", []), *fields["outlines"].get("pool", [])]
    return [
        sh.Polygon(np.array(r[0]) * [1, -1] + [E, N], [np.array(h) * [1, -1] + [E, N] for h in r[1:]])
        for r in rings
    ]


def parks_drawn():
    return json.loads(gzip.decompress((PUBLIC / "district/parks.bin").read_bytes()))


def traced():
    """What was drawn by hand over the photograph."""
    return area.hand("park_traced.json", {})


def shortcuts():
    """Bare lines that feet have worn across the lawns."""
    return [sh.LineString(np.array(line) * [1, -1] + [E, N]).buffer(0.55) for line in traced().get("worn", [])]


def drawn_mask(geoms, scale=1):
    """A mask whose pixels stand for the middle of their square metre, as in the photograph."""
    return mask(geoms, -0.5, -0.5, scale)


def surfaces(*kinds):
    """What the parks draw themselves over their lawns: these kinds, or everything."""
    fields = parks_drawn()
    found = []
    for shape in (s for k, shapes in fields["outlines"].items() if not kinds or k in kinds for s in shapes):
        outer, *holes = (np.array(ring) * [1, -1] + [E, N] for ring in shape)
        found.append(sh.make_valid(sh.Polygon(outer, holes)))
    return [g for f in found for g in sh.get_parts(f) if g.geom_type == "Polygon"]


def materials(hard):
    """Unmapped ground as asphalt, gravel or earth, which the photograph only tints."""
    broad = cv.GaussianBlur(linear(hard), (0, 0), 2.2) * GROUND
    level = broad @ np.array([0.3, 0.6, 0.1], "f")
    pale = np.clip((level - PALE) / 0.03 + 0.5, 0, 1)[..., None]
    warm = (broad[..., 0] - broad[..., 2]) / np.maximum(level, 0.02)
    brown = np.clip((warm - 0.3) / 0.12, 0, 1)[..., None]
    even = cv.GaussianBlur(level, (0, 0), 5)[..., None]
    dark = ASPHALT * np.clip(even / 0.1, 0.8, 1.35)
    light = GRAVEL * np.clip(even / 0.3, 0.8, 1.12)
    stone = dark * (1 - pale) + light * pale
    return stone * (1 - brown) + EARTH * np.clip(even / 0.15, 0.8, 1.25) * brown


def mown(pitches):
    """Lighter and darker bands that a mower leaves along every playing field."""
    out = np.ones((H, W), "f")
    for x, z, angle, length, width in pitches:
        reach = math.hypot(length, width) / 2 + 3
        x0, x1 = (int(np.clip(x + s * reach + W / 2, 0, W)) for s in (-1, 1))
        z0, z1 = (int(np.clip(z + s * reach + H / 2, 0, H)) for s in (-1, 1))
        dx, dz = np.meshgrid(np.arange(x0, x1) + 0.5 - W / 2 - x, np.arange(z0, z1) + 0.5 - H / 2 - z)
        c, s = math.cos(angle), math.sin(angle)
        u, v = c * dx - s * dz, s * dx + c * dz
        band = length / max(2, 2 * round(length / 11))
        shade = 1 + 0.085 * np.clip(np.sin(u * math.pi / band) * 3, -1, 1)
        inside = (np.abs(u) < length / 2 + 1.5) & (np.abs(v) < width / 2 + 1.5)
        out[z0:z1, x0:x1][inside] = shade[inside]
    return out


def tended(green, hard, parks, drawn, built, known):
    """Lawn over all of a park but its paving, and where that lawn is worn down to the earth.

    `known` ground has no paving but what is drawn on it."""
    light = linear(hard)
    level = light @ np.array([0.3, 0.6, 0.1], "f")
    earthy = np.clip((light[..., 0] - light[..., 2]) / np.maximum(level, 0.01) * 2.2 - 0.35, 0, 1)
    bare = 1 - green.astype("f") / 255
    inside = parks > 128
    # What is grey on a playing field is dry earth.
    grey = inside & ~known & (bare > 0.5) & (earthy < 0.2) & (cv.dilate(drawn, np.ones((7, 7), np.uint8)) < 128)
    grey = cv.morphologyEx(grey.astype(np.uint8), cv.MORPH_OPEN, np.ones((3, 3), np.uint8))
    _, label, stats, _ = cv.connectedComponentsWithStats(grey, connectivity=4)
    paved = (label > 0) & (stats[:, cv.CC_STAT_AREA] > PLAZA)[label]
    kept = np.where(inside, np.where(paved, 0, 255), green).astype(np.uint8)
    kept[inside & (built > 200)] = 0
    # Paths and fields bring an exact edge of their own.
    kept[drawn > 127] = 255
    worn = cv.GaussianBlur(np.where(inside & ~paved, bare * earthy, 0).astype("f"), (0, 0), 1.2)
    return kept, np.round(worn * 255).astype(np.uint8)


def bake(work, destination=OUT):
    around = outskirts(work)
    lanes = [g for g, _, t in in_view("roads", "CATEGORIEC") if t == "Ruelle"]
    drives = [g for g, _, t in in_view("roads", "CATEGORIEC") if t != "Ruelle"]
    drives += [g for g, _ in in_view("intersections")] + around["drives"] + around["lots"]
    walks = [g for g, _ in in_view("sidewalks")] + around["walks"]
    lanes += around["lanes"]
    roofs = drawn_mask([*(g for g, _ in in_view("roofs")), *around["roofs"]])
    streets = drawn_mask([*drives, *walks, *lanes])
    parks = drawn_mask([*(g for g, _ in in_view("parks")), *around["parks"]])
    lawn, hard, green, seen = survey(streets, roofs, parks, crowns())

    # Small scraps of lawn or of pavement are flowerpots, cars and noise.
    on = (green > 127).astype(np.uint8)
    for value in (1, 0):
        _, label, stats, _ = cv.connectedComponentsWithStats((on == value).astype(np.uint8), connectivity=4)
        on[(stats[:, cv.CC_STAT_AREA] < 9)[label] & (on == value)] = 1 - value
    del label
    np.maximum(green, 130, out=green, where=on > 0)
    np.minimum(green, 125, out=green, where=on == 0)
    ours = surfaces()
    stripes = mown(parks_drawn()["pitches"])
    known = stripes != 1
    if "stadium" in traced():
        # Around the stadium every paved spot is outlined, so what else looks grey is a tent.
        x0, z0, x1, z1 = traced()["stadium"]["settled"]
        known[z0 + H // 2 : z1 + H // 2, x0 + W // 2 : x1 + W // 2] = True
    green, worn = tended(green, hard, parks, drawn_mask(ours), roofs, known)
    trodden = cv.GaussianBlur(drawn_mask(shortcuts()), (0, 0), 0.6)
    fine = lambda geoms: edges(drawn_mask(geoms, scale=2), 2)
    own, road, street, holes = hands.together(fine, [ours, [*drives, *lanes], [*drives, *walks, *lanes], openings()])
    away, road, holes = np.minimum(coded(edges(green)), 255 - coded(own)), coded(road), coded(holes + MARGIN)
    # Nothing is a lawn and a street at once, so where both are set the ground is open for water.
    cover = np.dstack([np.maximum(away, holes), np.maximum(coded(street), holes), road])

    drives, walks, lanes = drawn_mask(drives), drawn_mask(walks), drawn_mask(lanes)
    # Roofs stay clear of the ground beside their walls.
    covered = cv.erode(roofs, np.ones((7, 7), np.uint8))
    # The parks' own paving, so that nothing else shows along its edge.
    laid = [
        (drawn_mask(surfaces(*kinds)), colour)
        for kinds, colour in ((("asphalt",), ASPHALT), (("concrete",), CONCRETE), (("gravel",), GRAVEL), (("sand",), SAND))
    ]
    ground, turf = np.empty((H, W, 3), np.uint8), np.empty((H // 8, W // 8, 3), "f")

    def strip(top):
        row = np.s_[top : top + 256]
        part = lambda m: m[row][..., None].astype("f") / 255
        grass = LAWN * np.clip(linear(lawn[row]) / PLAIN_LAWN, 0.45, 2.2) ** 0.7
        turf[top // 8 : top // 8 + 32] = cv.resize(grass, (W // 8, 32), interpolation=cv.INTER_AREA)
        grass = grass * stripes[row][..., None]
        grass = grass * (1 - WORN * part(worn)) + SOIL * WORN * part(worn)
        grass = grass * (1 - 0.8 * part(trodden)) + SOIL * 0.8 * part(trodden)
        above, below = max(0, top - 24), min(H, top + 280)
        light = materials(hard[above:below])[top - above :][:256]
        tone = np.clip((linear(hard[row]) @ np.array([0.3, 0.6, 0.1], "f")) / 0.13, 0.8, 1.25)[..., None]
        photo = linear(seen[row])
        for share, colour in (
            (part(drives), ASPHALT),
            (part(walks), CONCRETE),
            (part(lanes), ASPHALT * 1.12 * tone),
            (np.clip((away[row].astype("f") - 120) / 16, 0, 1)[..., None] * (part(streets) < 0.4), grass),
            *((part(m), colour) for m, colour in laid),
            (part(covered), photo * (ROOFS / CITY)),
        ):
            light = light * (1 - share) + colour * share
        ground[row] = display(light)

    hands.together(strip, range(0, H, 256))

    def save(picture):
        name, image, half, quality = picture
        if half:
            image = cv.resize(image, (W // 2, H // 2), interpolation=cv.INTER_AREA)
        file = destination / f"{name}{'-phone' if half else ''}.webp"
        assert cv.imwrite(str(file), image[:, :, ::-1], [cv.IMWRITE_WEBP_QUALITY, quality])
        return file.name, image.shape, file.stat().st_size // 1000, "KB"

    pictures = [("ground", ground, False, 68), ("cover", cover, False, 82), ("ground", ground, True, 68), ("cover", cover, True, 82), ("turf", display(turf), False, 90)]
    for told in hands.together(save, pictures):
        print(*told)


if __name__ == "__main__":
    bake(Path(sys.argv[1]), PUBLIC / "district")
