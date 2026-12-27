"""Measure probable crosswalk bars in the Québec orthophoto on municipal approaches."""

from functools import lru_cache
from dataclasses import dataclass
import json
from pathlib import Path

import cv2 as cv
import numpy as np
import shapely as sh
import rasterio
from rasterio.windows import Window

from neighbourhood.area import PHOTO, PILOT
from neighbourhood.district import E, N, in_view, WORK, local

DEST = WORK / "markings"
SIZE = 240
STEP = 0.20


def crossings():
    geom, ids = zip(*in_view("intersections"))
    index = sh.STRtree(sh.point_on_surface(geom))
    entries = []
    with rasterio.open(PHOTO) as src:
        if src.crs.to_epsg() != 2950 or not np.allclose(src.res, [STEP, STEP]):
            raise ValueError("Expected 20 cm MTM8 image")
        for junction in sh.get_parts(sh.union_all(geom)):
            center = junction.centroid
            fids = sorted(ids[i] for i in index.query(junction, predicate="covers"))
            r, c = src.index(center.x, center.y)
            r, c = int(r) - SIZE // 2, int(c) - SIZE // 2
            px, py = src.xy(r, c)
            entries.append(
                dict(ids=fids, center=(center.x, center.y), row=r, col=c, px=px, py=py)
            )
    return sorted(entries, key=lambda r: r["ids"][0])


def point(entry, i, j):
    return round(float(entry["px"] + i * STEP), 3), round(
        float(entry["py"] - j * STEP), 3
    )


def photo(entry):
    return DEST / f"{entry['row']}-{entry['col']}.png"


def crop(entries):
    DEST.mkdir(parents=True, exist_ok=True)
    with rasterio.open(PHOTO) as src:
        for e in entries:
            if PILOT and photo(e).exists():
                continue
            # Beyond the photo there is nothing to see, and no bars are found on black.
            window = Window(e["col"], e["row"], SIZE, SIZE)
            image = src.read([3, 2, 1], window=window, boundless=True, fill_value=0)
            if not cv.imwrite(str(photo(e)), image.transpose(1, 2, 0)):
                raise IOError(photo(e))


@lru_cache(None)
def pavements():
    return sh.STRtree(
        [g for name in ("roads", "intersections") for g, _ in in_view(name)]
    )


def road_mask(e):
    mask = np.zeros((SIZE, SIZE), np.uint8)
    box = sh.box(*point(e, 0, SIZE), *point(e, SIZE, 0))
    for i in pavements().query(box):
        for g in sh.get_parts(pavements().geometries[i]):
            loops = []
            for r in [g.exterior, *g.interiors]:
                coordinates = (sh.get_coordinates(r) - [e["px"], e["py"]]) / [
                    STEP,
                    -STEP,
                ]
                loops.append(np.rint(coordinates * 16).astype("int32"))
            cv.fillPoly(mask, loops, 1, shift=4)
    return cv.erode(mask, np.ones((3, 3), np.uint8))


@dataclass
class Stroke:
    center: np.ndarray
    direction: np.ndarray
    length: float
    width: float

    def ends(self):
        d = self.direction * self.length / 2
        return self.center - d, self.center + d

    @property
    def normal(self):
        return np.array([-self.direction[1], self.direction[0]])


def zebras(img, mask):
    gray = cv.cvtColor(img, cv.COLOR_BGR2GRAY)
    response = cv.subtract(gray, cv.GaussianBlur(gray, (0, 0), 2.1))
    hot = (response > 14) & (gray > 95) & (np.ptp(img, axis=-1) < 40) & (mask > 0)
    _, labels, stats, _ = cv.connectedComponentsWithStats(hot.astype("uint8"))
    bars = []
    for i, (x, y, w, h, size) in enumerate(stats[1:], 1):
        if not 11 <= size <= 57:
            continue
        yy, xx = np.where(labels[y : y + h, x : x + w] == i)
        p = np.column_stack([xx + x, yy + y])
        center = p.mean(axis=0)
        _, vectors = np.linalg.eigh(np.cov(p.T))
        axis = vectors[:, 1]
        along = (p - center) @ axis
        length = np.ptp(along) + 1
        width = size / length
        if not 8.5 < length < 18 or not 1.1 < width < 3.6:
            continue
        bars.append(Stroke(center, axis, length, width))
    # Connected components of neighbours at the observed pitch of a row of bars.
    groups = []
    while bars:
        group = [bars.pop()]
        for seed in group:
            for i in reversed(range(len(bars))):
                other = bars[i]
                v = other.center - seed.center
                if (
                    abs(other.direction @ seed.direction) > 0.982
                    and abs(v @ seed.direction) < 1.7
                    and 3.2 < abs(v @ seed.normal) < 6.3
                    and abs(seed.length - other.length) < 3.8
                ):
                    group.append(bars.pop(i))
        if len(group) >= 5:
            groups.append(group)
    return groups


def white_line(gray, mask, line):
    a, b = line.reshape(2, 2)
    length = float(np.linalg.norm(b - a))
    if length < 28:
        return
    axis = (b - a) / length
    normal = np.array([-axis[1], axis[0]])
    center = (a + b) / 2
    towards = center - SIZE / 2
    if abs(towards @ axis) > length * 0.52 or not 12 < abs(towards @ normal) < 105:
        return
    path = np.linspace(a, b, int(length))
    offsets = np.arange(-5, 5.1, 0.25)
    px = (path[:, None] + offsets[None, :, None] * normal).astype("float32")
    sample = cv.remap(
        gray, px, None, cv.INTER_LINEAR, borderMode=cv.BORDER_REPLICATE
    ).astype(float)
    contrast = sample[:, 10:-10] - np.maximum(sample[:, :-20], sample[:, 20:])
    best = np.argmax(np.median(contrast, axis=0))
    main = best + 10
    ij = np.rint(px[:, main]).astype(int).clip(0, SIZE - 1)
    if mask[ij[:, 1], ij[:, 0]].mean() < 0.92:
        return
    if np.median(sample[:, main]) < 119 or np.mean(contrast[:, best] > 12) < 0.8:
        return
    above = (
        sample[:, main, None]
        - np.maximum(sample[:, main - 10], sample[:, main + 10])[:, None]
    )
    width = (
        np.median(np.sum(sample > sample[:, main, None] - 0.5 * above, axis=1)) * 0.25
    )
    if not 0.5 < width <= 3.3:
        return
    return Stroke(center + offsets[main] * normal, axis, length, width)


def parallel(img, mask, scale=0.8, quant=2.0):
    gray = cv.cvtColor(img, cv.COLOR_BGR2GRAY)
    raw = cv.createLineSegmentDetector(cv.LSD_REFINE_STD, scale, 0.6, quant).detect(
        gray
    )[0]
    if raw is None:
        return []
    lines = []
    for segment in raw:
        p = white_line(gray, mask, segment)
        if p is None:
            continue
        if any(
            abs((q.center - p.center) @ p.normal) < 2
            and abs(q.direction @ p.direction) > 0.998
            for q in lines
        ):
            continue
        lines.append(p)
    pairs = []
    while lines:
        a = lines.pop()
        for i, b in enumerate(lines):
            delta = b.center - a.center
            if (
                abs(b.direction @ a.direction) > 0.998
                and 11.4 <= abs(delta @ a.normal) <= 19.5
                and abs(delta @ a.direction) < 0.2 * max(a.length, b.length)
                and min(a.length, b.length) > 0.67 * max(a.length, b.length)
            ):
                pairs.append([a, lines.pop(i)])
                break
    return pairs


@lru_cache(None)
def junctions():
    return {fid: geom for geom, fid in in_view("intersections")}


def segment(e, stroke):
    a, b = (local(*point(e, *p)) for p in stroke.ends())
    return [round(float(v), 3) for v in (*a, *b, stroke.width * STEP)]


def overlaps_pair(a, b):
    # A short result can sit at the far end of a longer line from another scale.
    delta = np.mean([s.center for s in a], axis=0) - np.mean(
        [s.center for s in b], axis=0
    )
    return (
        abs(a[0].direction @ b[0].direction) > 0.99
        and abs(delta @ a[0].normal) < 4
        and abs(delta @ a[0].direction) < 0.4 * (a[0].length + b[0].length)
    )


def measure(e):
    img = cv.imread(str(photo(e)))
    mask = road_mask(e)
    junction = sh.union_all([junctions()[i] for i in e["ids"]])
    groups = []
    for kind, items in [
        ("zebra", zebras(img, mask)),
        (
            "parallel",
            parallel(img, mask)
            + parallel(img, mask, 0.70, 1.0)
            + parallel(img, mask, 1.0, 1.0),
        ),
    ]:
        centers = []
        accepted = []
        for g in sorted(items, key=lambda x: -sum(s.length for s in x)):
            center = np.mean([s.center for s in g], axis=0)
            if any(np.linalg.norm(c - center) < 12 for c in centers):
                continue
            if junction.distance(sh.Point(*point(e, *center))) > 3.0:
                continue
            if kind == "parallel" and any(overlaps_pair(g, a) for a in accepted):
                continue
            centers.append(center)
            accepted.append(g)
            groups.append(
                dict(id=e["ids"][0], kind=kind, lines=[segment(e, s) for s in g])
            )
    return groups


def road_agreement(groups):
    """Check stroke centre lines against vector roads after coordinate conversion."""
    fractions = []
    roads = pavements()
    for item in groups:
        for x, z, u, v, _ in item["lines"]:
            line = sh.LineString([(E + x, N - z), (E + u, N - v)])
            region = sh.union_all(roads.geometries[roads.query(line)])
            fractions.append(line.intersection(region).length / line.length)
    if not fractions:
        return None
    return dict(
        mean_fraction=round(float(np.mean(fractions)), 6),
        min_fraction=round(min(fractions), 6),
        at_least_98_percent=sum(q >= 0.98 for q in fractions),
    )


def audit(selection, prefix):
    for n in range(0, len(selection), 25):
        page = np.full((1200, 1200, 3), 15, np.uint8)
        for i, (e, groups) in enumerate(selection[n : n + 25]):
            image = cv.imread(str(photo(e)))
            overlay = image.copy()
            x0, z0 = local(e["px"], e["py"])
            for g in groups:
                colour = (10, 190, 255) if g["kind"] == "zebra" else (255, 190, 10)
                for x, z, u, v, w in g["lines"]:
                    a, b = np.rint(
                        (np.array([[x, z], [u, v]]) - [x0, z0]) / STEP
                    ).astype(int)
                    cv.line(overlay, tuple(a), tuple(b), colour, 2)
            image = cv.addWeighted(overlay, 0.68, image, 0.32, 0)
            for color, thick in [((0, 0, 0), 4), ((255, 255, 255), 1)]:
                cv.putText(
                    image,
                    str(e["ids"][0]),
                    (5, 21),
                    cv.FONT_HERSHEY_SIMPLEX,
                    0.65,
                    color,
                    thick,
                )
            x, y = (i % 5) * SIZE, (i // 5) * SIZE
            page[y : y + SIZE, x : x + SIZE] = image
        cv.imwrite(str(DEST / f"{prefix}-{n//25}.jpg"), page)


def build():
    entries = crossings()
    crop(entries)
    recorded = [(e, measure(e)) for e in entries]
    groups = [g for _, items in recorded for g in items]
    report = dict(
        source="Gouvernement du Québec, MOS_18_31H12_SE_20CM_F08, 2018 and Ville de Montréal, voirie. CC BY 4.0.",
        tested=len(entries),
        positive=sum(bool(g) for e, g in recorded),
    )
    for kind in ("zebra", "parallel"):
        selected = [g for g in groups if g["kind"] == kind]
        report[kind] = dict(
            groups=len(selected), strokes=sum(len(g["lines"]) for g in selected)
        )
    report["road_check"] = road_agreement(groups)
    audit([r for r in recorded if r[1]], "review")
    negative = [r for r in recorded if not r[1]]
    sample = np.random.default_rng(2018).choice(
        len(negative), min(36, len(negative)), replace=False
    )
    audit([negative[i] for i in sample], "no-detection")
    for name, content in [("metrics", report), ("markings", groups)]:
        target = DEST / (name + ".json")
        tmp = target.with_suffix(".part")
        tmp.write_text(
            json.dumps(
                content, ensure_ascii=False, separators=(",", ":"), allow_nan=False
            )
        )
        tmp.replace(target)
    print(report)


if __name__ == "__main__":
    build()
