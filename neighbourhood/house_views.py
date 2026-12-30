"""Prepare large views of one whole house: front, both sides, and a tree-reduced composite."""

import argparse
import json
import math
import multiprocessing
import os
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2 as cv
import numpy as np
import shapely as sh

from neighbourhood import block_projection as projection
from neighbourhood import photo_match
from neighbourhood.blind_inputs import DISTRICT, inventory
from neighbourhood.blind_planes import frame
from neighbourhood.camera_mounts import remounted
from neighbourhood.camera_track import drives, lent, located, workers
from neighbourhood.drive_match import matched
from neighbourhood.photo_reach import Reach
from neighbourhood.vision_cameras_pose import consensus as tilt_consensus

MARGIN = 2.5
BELOW = 0.7
ABOVE = 5
LIMIT = 24
PLANE = 0.45
STEP = 0.8
PORCH = 2.6
BESIDE = 0.2
FEW = 5  # chosen photos that make the others unnecessary
ENOUGH = 0.7  # share of the photos that settles which one the others follow
SHRUNK = 2  # photos are matched at half size
CAMERAS = "cameras.json"
ASTRAY = 10  # metres between the solved place of a photo and its GPS that leave both in doubt


def houses(rows):
    """Group every mapped wall of an address, longest wall first."""
    groups = defaultdict(list)
    for r in rows:
        groups[r.get("parent") or r["id"]].append(r)
    return {k: sorted(v, key=lambda r: r["id"] != k) for k, v in groups.items()}


def layout(walls):
    """Place walls along the main wall's axis, in metres from the house's left edge."""
    main = walls[0]
    origin, basis = frame(main)
    across = basis[:, 0]
    spans = []
    for r in walls:
        left, right = ((np.array(p) - origin) @ across for p in (r["b"], r["a"]))
        # Positive depth projects toward the street.
        depth = ((np.array(r["a"]) + r["b"]) / 2 - origin) @ basis[:, 1]
        spans.append([r["id"], float(left), float(right), float(depth)])
    start = min(s[1] for s in spans)
    end = max(s[2] for s in spans)
    return {
        "origin": start,
        "width": end - start,
        "height": max(r["height"] for r in walls),
        "walls": sorted(
            ([k, a - start, b - start, d] for k, a, b, d in spans), key=lambda s: s[1] + s[2]
        ),
    }


def backdrop(plan):
    """Depth of the brick behind a mapped bump, or None where the longest wall already is the front.

    City outlines follow the roofs, so the cover of a balcony reads as a wall one or two metres
    before the real one. Brick showing beside the bump gives that wall away.
    """
    spans = [(b - a, d) for _, a, b, d in plan["walls"]]
    levels = sorted({d for _, d in spans})
    for level in levels:
        beside = sum(w for w, d in spans if abs(d - level) <= PLANE)
        before = sum(w for w, d in spans if STEP <= d - level <= PORCH)
        if beside >= max(1, BESIDE * plan["width"]) and before >= 1:
            depth = sum(w * d for w, d in spans if abs(d - level) <= PLANE) / beside
            return round(depth, 3)
    return None


def set_back(wall, depth):
    """The wall moved along its own normal, toward the street where `depth` is positive."""
    _, basis = frame(wall)
    return {**wall, **{k: (np.array(wall[k]) + basis[:, 1] * depth).tolist() for k in "ab"}}


def room(walls, faces):
    """Free metres beside a house before another mapped wall, up to four on each side."""
    main = walls[0]
    origin, basis = frame(main)
    plan = layout(walls)
    start, end = plan["origin"], plan["origin"] + plan["width"]
    own = {(tuple(r["a"]), tuple(r["b"])) for r in walls}
    free = [4.0, 4.0]
    for f in faces:
        a, b = np.array(f["a"]), np.array(f["b"])
        length = math.dist(a, b)
        if (tuple(f["a"]), tuple(f["b"])) in own or length < 0.5:
            continue
        spots = [basis.T @ (p - origin) for p in (b, a)]
        facing = (spots[1][0] - spots[0][0]) / length
        if facing < 0.85 or max(abs(p[1]) for p in spots) > 4:
            continue
        low, high = spots[0][0], spots[1][0]
        if (low + high) / 2 < (start + end) / 2:
            free[0] = min(free[0], max(0, start - high))
        else:
            free[1] = min(free[1], max(0, low - end))
    # The neighbour may need the other half of a gap.
    return [round(float(v if v == 4 else v / 2), 2) for v in free]


def scale(plan):
    return min(70, 1500 / max(plan["width"] + 2 * MARGIN, plan["height"] + 3))


def crop(walls, plan, meta, image, s=None, margin=MARGIN, below=BELOW):
    """Straighten the photo on the main wall's plane, so balconies and stairs stay whole."""
    s = s or scale(plan)
    w = round((plan["width"] + 2 * margin) * s)
    h = round((plan["height"] + below + ABOVE) * s)
    origin, basis = frame(walls[0])
    x = plan["origin"] - margin + (np.arange(w) + 0.5) / s
    points = origin + x[:, None] * basis[:, 0]
    z = ((h - np.arange(h) - 0.5) / s - below)[:, None]
    pose, heading = projection.camera(meta)
    u, v = projection.project(points, z, pose, heading)
    return projection.look(image, u, v, meta)


def closest(walls, plan, meta, image, pixels=180):
    """A sharp patch from the middle of the wall, to judge what it is made of."""
    span, bottom, top = min(4.5, plan["width"]), 1.2, min(5.2, max(3.0, plan["height"] - 0.5))
    origin, basis = frame(walls[0])
    x = plan["origin"] + plan["width"] / 2 + (np.arange(round(span * pixels)) + 0.5) / pixels - span / 2
    z = top - (np.arange(round((top - bottom) * pixels)) + 0.5)[:, None] / pixels
    pose, heading = projection.camera(meta)
    u, v = projection.project(origin + x[:, None] * basis[:, 0], z, pose, heading)
    return projection.look(image, u, v, meta)


def oriented(paths):
    return oriented_records({k: json.loads(p.read_bytes()) for k, p in paths.items()})


def astray(meta):
    """Whether a photo was solved far from where its own GPS put it, as happens at street corners."""
    if "geometry" not in meta or not projection.solved(meta):
        return False
    recorded = projection.MTM.transform(*json.loads(meta["geometry"])["coordinates"])
    return math.dist(recorded, projection.MTM.transform(meta["lon"], meta["lat"])) > ASTRAY


def oriented_records(records):
    """Camera records, borrowing a tilt from the same drive where one is an outlier."""
    records = dict(records)
    pilots = {k: m for k, m in records.items() if m.get("model") == "Pilot Era"}
    tilts = {k: projection.camera_rotation(m) for k, m in pilots.items()}
    for key, m in pilots.items():
        if tilts[key][2, 2] <= 0.95:
            continue
        donor = tilt_consensus(
            {
                k: (float(n["computed_compass_angle"]), tilts[k])
                for k, n in pilots.items()
                if n["sequence"]
                and n["sequence"] == m["sequence"]
                and tilts[k][2, 2] < 0.9
                and abs(int(n["captured_at"]) - int(m["captured_at"])) <= 5000
            }
        )
        if donor:
            fields = ("computed_rotation", "computed_compass_angle")
            records[key] = {**m, **{f: pilots[donor][f] for f in fields}}
    return records | remounted(pilots)


def brighten(image):
    seen = image[image.any(axis=2)] if image.any() else image
    middle = np.clip(np.median(seen) / 255, 0.01, 0.99)
    gamma = np.clip(math.log(0.42) / math.log(middle), 0.35, 1)
    return cv.LUT(image, ((np.arange(256) / 255.0) ** gamma * 255).astype("uint8"))


def middle(stack):
    """The median picture of a home, out of the photos that show each spot."""
    unseen = ~stack.any(axis=-1)
    if unseen.mean() < 0.02:
        return np.median(stack, 0).astype("uint8")
    seen = np.where(unseen[..., None], np.nan, stack.astype("f"))
    seen[0][unseen.all(axis=0)] = 0
    return np.nanmedian(seen, 0).astype("uint8")


def features(image):
    gray = cv.createCLAHE(3, (8, 8)).apply(cv.cvtColor(image, cv.COLOR_BGR2GRAY))
    return cv.SIFT_create(4000).detectAndCompute(gray, None)


def register(reference, other):
    """Affine move from another view onto the reference, or None without solid support."""
    (k1, d1), (k2, d2) = reference, other
    if d1 is None or d2 is None or min(len(d1), len(d2)) < 12:
        return None
    pairs = [
        p[0]
        for p in cv.BFMatcher().knnMatch(d2, d1, k=2)
        if len(p) == 2 and p[0].distance < 0.75 * p[1].distance
    ]
    if len(pairs) < 12:
        return None
    src = np.float32([k2[p.queryIdx].pt for p in pairs])
    dst = np.float32([k1[p.trainIdx].pt for p in pairs])
    move, inliers = cv.estimateAffine2D(src, dst, ransacReprojThreshold=5)
    if move is None or inliers.sum() < 12:
        return None
    skew = np.abs(move[:, :2] - np.eye(2))
    if max(skew[0, 0], skew[1, 1]) > 0.12 or max(skew[0, 1], skew[1, 0]) > 0.08:
        return None
    return move


def lay(reference, other):
    """The move from another photo of a home onto the reference, or None where they do not agree."""
    found = photo_match.similarity(*photo_match.pairs(reference, other), 6 / SHRUNK)
    if found is None or found[0] < 15 or not 0.85 < found[2] < 1.18:
        return None
    move = found[1]
    move[:, 2] *= SHRUNK
    return move


def consensus(moves, centre):
    """Camera positions err independently, so the median view sits closest to the map."""
    shifts = [m[:, :2] @ centre + m[:, 2] - centre for m in moves]
    return -np.median(shifts, axis=0)


def texture(image):
    gray = cv.GaussianBlur(cv.cvtColor(image, cv.COLOR_BGR2GRAY), (0, 0), 2)
    gx, gy = cv.Sobel(gray, cv.CV_32F, 1, 0), cv.Sobel(gray, cv.CV_32F, 0, 1)
    return np.hypot(gx, gy)


def likeness(image, target, box):
    """How much of the composite's structure is unobstructed in this one photograph."""
    l, t, r, b = box
    a, c = texture(image)[t:b, l:r].ravel(), texture(target)[t:b, l:r].ravel()
    return float(np.corrcoef(a, c)[0, 1])


def openness(image, box):
    """Straight building edges per metre of wall, discounted for leaves in the way."""
    l, t, r, b = box
    patch = image[t:b, l:r]
    leaves = np.mean(cv.inRange(cv.cvtColor(patch, cv.COLOR_BGR2HSV), (31, 45, 22), (88, 255, 255)) > 0)
    lines = cv.createLineSegmentDetector(cv.LSD_REFINE_NONE).detect(cv.cvtColor(patch, cv.COLOR_BGR2GRAY))[0]
    if lines is None:
        return 0.0
    x, y, u, v = lines.reshape(-1, 4).T
    lengths = np.hypot(x - u, y - v)
    tilt = np.abs((np.degrees(np.arctan2(y - v, x - u)) + 45) % 90 - 45)
    total = lengths[(lengths >= 20) & (tilt <= 8)].sum()
    return float(min(1, total * 12 / patch[..., 0].size) * (1 - leaves))


def filled(image, box):
    """The share of the wall that lies inside the photo."""
    l, t, r, b = box
    return float(image[t:b, l:r].any(axis=-1).mean())


def pick(views, extra=0):
    """The clearest front view, then the clearest view from each side, then the next clearest."""
    front = max(views, key=lambda v: v["clear"] - 0.25 * abs(v["angle"]))
    chosen = [("front", front)]
    for name, sign in (("left", -1), ("right", 1)):
        side = [
            v
            for v in views
            if v is not front and sign * (v["angle"] - front["angle"]) > 0.15
        ]
        if side:
            chosen.append(
                (name, max(side, key=lambda v: v["clear"] + 0.2 * min(abs(v["angle"]), 0.8)))
            )
    taken = [id(v) for _, v in chosen]
    rest = sorted((v for v in views if id(v) not in taken), key=lambda v: -v["clear"])
    return chosen + [(f"other{i + 1}", v) for i, v in enumerate(rest[:extra])]


def straightened(walls, cameras, sources, records):
    """The home cut from every photo, on the plane of its brick."""
    cv.setNumThreads(1)
    plan = layout(walls)
    if (plane := backdrop(plan)) is not None:
        walls = [set_back(walls[0], plane), *walls[1:]]
    images = []
    for c in cameras:
        pano = cv.imread(str(sources[c["id"]].with_suffix(".jpg")))
        images.append(brighten(crop(walls, plan, records[c["id"]], pano)))
    return images


def agreed(images):
    """The photos of a home that show the same wall, each with its move onto one of them."""
    points = [photo_match.features(cv.resize(i, None, fx=1 / SHRUNK, fy=1 / SHRUNK, interpolation=cv.INTER_AREA)) for i in images]
    best = (0, {0: np.eye(2, 3)})
    for i in range(min(5, len(images))):
        if len(best[1]) > ENOUGH * len(images):
            break
        moves = {i: np.eye(2, 3)}
        for j in range(len(images)):
            if j != i and (m := lay(points[i], points[j])) is not None:
                moves[j] = m
        if len(moves) > len(best[1]):
            best = (i, moves)
    return best[1]


def prepare(key, walls, cameras, images, moves, sources, records, out):
    """Write the pictures of one home, from its photos and the moves that lay them on each other."""
    cv.setNumThreads(1)
    plan = layout(walls)
    plane = backdrop(plan)
    if plane is not None:
        walls = [set_back(walls[0], plane), *walls[1:]]
    h, w = images[0].shape[:2]
    s = scale(plan)
    shift = consensus(list(moves.values()), np.array([w, h]) / 2)
    aligned = {}
    for j, m in moves.items():
        m = np.array(m, dtype=float)
        m[:, 2] += shift
        aligned[j] = cv.warpAffine(images[j], m, (w, h))
    stack = np.stack(list(aligned.values()))
    composite = middle(stack)
    box = [
        round(MARGIN * s),
        round(ABOVE * s),
        round((MARGIN + plan["width"]) * s),
        round((ABOVE + plan["height"]) * s),
    ]
    pool = aligned if len(aligned) >= 5 else {**dict(enumerate(images)), **aligned}
    views = [
        {
            "index": j,
            "id": cameras[j]["id"],
            "angle": cameras[j]["x"] / cameras[j]["z"],
            "clear": (likeness(i, composite, box) if len(aligned) >= 5 else openness(i, box)) * filled(i, box),
        }
        for j, i in pool.items()
    ]
    folder = out / key
    folder.mkdir(parents=True, exist_ok=True)
    record = {
        **plan,
        "name": walls[0]["name"],
        "scale": s,
        "size": [w, h],
        "candidates": len(cameras),
        "aligned": len(aligned),
        "shift": [float(v) / s for v in shift],
        "views": {},
    }
    if walls[0].get("side"):
        record["side"] = walls[0]["side"]
    if plane is not None:
        record |= {"flat": True, "plane": plane}
    for name, v in pick(views, 0 if len(aligned) >= 5 else 2):
        cv.imwrite(str(folder / f"{name}.jpg"), ticks(pool[v["index"]], box), [1, 88])
        record["views"][name] = {
            **{k: v[k] for k in ("id", "angle", "clear")},
            **{k: cameras[v["index"]][k] for k in ("x", "z", "h")},
            "by": json.loads(records[v["id"]]["creator"])["username"],
            "drive": records[v["id"]].get("sequence"),
        }
    near = min(record["views"].values(), key=lambda v: abs(v["angle"]) - 0.4 * v["clear"])["id"]
    sharp = closest(walls, plan, records[near], cv.imread(str(sources[near].with_suffix(".jpg"))))
    cv.imwrite(str(folder / "close.jpg"), brighten(sharp), [1, 88])
    if len(aligned) >= 5:
        cv.imwrite(str(folder / "merged.jpg"), ticks(composite, box), [1, 88])
    (folder / "house.json").write_text(json.dumps(record, indent=1, ensure_ascii=False))
    return key, len(cameras), len(aligned), list(record["views"])


def whole(key, walls, cameras, sources, records, out):
    """Take one home from its photos to its pictures in a single process."""
    images = straightened(walls, cameras, sources, records)
    return prepare(key, walls, cameras, images, agreed(images), sources, records, out)


def ticks(image, box):
    result = image.copy()
    for x in box[::2]:
        for y in (0, image.shape[0] - 18):
            cv.line(result, (x, y), (x, y + 18), (0, 235, 255), 3)
    return result


def curb(walls, walk):
    """Metres from the main wall to the road side of its sidewalk, or None without a sidewalk."""
    origin, basis = frame(walls[0])
    line = sh.LineString([origin + basis[:, 1] * 0.05, origin + basis[:, 1] * 12])
    crossed = sorted(
        (sh.Point(line.coords[0]).distance(part), part)
        for ring in walk
        if (part := ring.intersection(line)).length > 0.3
    )
    end = None
    for near, part in crossed:
        if end is not None and near > end + 0.3:
            break
        end = max(end or 0, near + part.length)
    return None if end is None else round(end + 0.05, 2)


def record_room(rows, out):
    """Note the free space beside each house and in front of it, up to the road."""
    district = json.loads(DISTRICT.read_bytes())
    faces = [f for b in district["buildings"] for f in b["faces"]]
    walk = [sh.make_valid(sh.Polygon(r[0], r[1:])) for r in district["walk"]]
    for key, walls in houses(rows).items():
        path = out / key / "house.json"
        if path.exists():
            x, y = walls[0]["a"]
            near = [f for f in faces if math.dist(f["a"], (x, y)) < 40]
            house = json.loads(path.read_bytes())
            house["room"] = room(walls, near)
            house["curb"] = curb(walls, [w for w in walk if w.distance(sh.Point(x, y)) < 20])
            path.write_text(json.dumps(house, indent=1, ensure_ascii=False))


def placed(rows, groups, paths, saved=None):
    """Camera records near the wanted homes, each in the best place that can be measured for it.

    What was measured for other homes of the list is read from `saved`, and what is measured now joins it.
    """
    level = lent(oriented(paths))
    reach = Reach(level)
    near = {c["id"] for w in groups.values() for c in reach.near(w[0])}
    known = json.loads(saved.read_bytes()) if saved and saved.exists() else {}
    unmatched = saved.with_suffix(".unmatched.json") if saved else None
    if unmatched and unmatched.exists() and saved.exists():
        # A flat drive is matched as a whole. A different set of sources can supply missing matches.
        if known.keys() | set(json.loads(unmatched.read_bytes())) == level.keys():
            return known
    known = {k: m for k, m in known.items() if k in level}
    panoramas = {k: m for k, m in level.items() if m["camera_type"] == "spherical"}
    near -= known.keys()
    if not near:
        return panoramas | known
    records = measured(rows, level, reach, near, paths)
    if saved:
        # A drive is measured whole, and flat photos all at once.
        whole = any(level[k]["camera_type"] != "spherical" for k in near)
        if whole:
            known = records
        else:
            done = near | {
                f["id"] for part in drives(panoramas) if any(f["id"] in near for f in part) for f in part
            }
            known |= {k: records[k] for k in done}
        saved.parent.mkdir(parents=True, exist_ok=True)
        saved.write_text(json.dumps(known))
        if whole:
            unmatched.write_text(json.dumps(sorted(level.keys() - known.keys())))
    return panoramas | known if saved else records


def measured(rows, level, reach, near, paths):
    """The records, moved where the houses or other photos around a camera say it stood elsewhere."""
    flat = {k: m for k, m in level.items() if m["camera_type"] != "spherical"}
    walls = [w[0] for w in houses(rows).values()]
    around = near | ({c["id"] for w in walls for c in reach.near(w)} - flat.keys() if near & flat.keys() else set())
    if len(flat) == len(level):
        return {}
    records = located({k: m for k, m in level.items() if k not in flat}, paths, around)
    if not near & flat.keys():
        return records
    known = {k: records[k] for k in around if k in records}
    return records | matched(flat, paths, known, paths, walls)


def trusted(cameras, records):
    """The photos in a sure place, or all of them where a home has no such photo."""
    return [c for c in cameras if not astray(records[c["id"]])] or cameras


def preferred(cameras, listed):
    """The photos listed for a home, or all in reach where too few of the listed ones turn out to show it."""
    kept = [c for c in cameras if c["id"] in listed]
    return kept if len(kept) >= min(FEW, len(cameras), len(listed) or FEW) else cameras


def cameras(root, paths, wanted):
    """Camera records in their measured places, as the pictures of the homes in `root` were cut with."""
    saved = root / CAMERAS
    records = json.loads(saved.read_bytes()) if saved.exists() else {}
    if wanted <= records.keys():
        return records
    # Neighbouring photos correct a camera's tilt and place, so every record takes part.
    return located(oriented(paths), paths, wanted)


def run(rows, folders, out, only=None):
    _, paths = inventory(folders)
    groups = {k: w for k, w in houses(rows).items() if not only or k in only}
    records = placed(rows, groups, paths, out / CAMERAS)
    reach = Reach(records)
    held = {r["reserved"]["id"] for r in rows if r["reserved"]}
    failures = {}
    views = {
        k: preferred(
            trusted([c for c in reach.views(w[0]) if c["id"] not in held], records), {v["id"] for v in w[0]["views"]}
        )[:LIMIT]
        for k, w in groups.items()
    }
    seen = [k for k in groups if views[k]]
    for k in groups.keys() - set(seen):
        failures[k] = "No working camera"
        print(k, "failed", failures[k], flush=True)
    ending = {}

    def given(k):
        """What the last steps of a home need to know of its photos."""
        known = {c["id"]: records[c["id"]] for c in views[k]}
        return {i: paths[i] for i in known}, known

    def close(k):
        try:
            print(*ending.pop(k).result(), flush=True)
        except (ValueError, cv.error) as err:
            failures[k] = str(err)
            print(k, "failed", err, flush=True)

    if photo_match.device() == "cpu":
        # Without a graphics chip matching takes most of the time and leaves cores idle, so several homes go at once.
        # Torch keeps its number of threads: another number gives slightly other points, and so other pictures.
        # Its threads do not survive a fork, so every process starts afresh. A thread that waits has to leave its core
        # to the other homes, which each new process learns from this variable.
        os.environ.setdefault("OMP_WAIT_POLICY", "passive")
        fresh = multiprocessing.get_context("spawn")
        with ProcessPoolExecutor(workers(min(6, os.cpu_count() or 1)), fresh) as pool:
            for k in seen:
                ending[k] = pool.submit(whole, k, groups[k], views[k], *given(k), out)
            for k in seen:
                close(k)
    else:
        one_by_one(seen, groups, views, given, ending, close, failures, out)
    record_room([w for walls in groups.values() for w in walls], out)
    return failures


def one_by_one(seen, groups, views, given, ending, close, failures, out):
    """Match on the graphics chip, one home after the other, while other processes cut the pictures."""
    jobs, count = {}, workers(6)
    with ProcessPoolExecutor(count) as pool:
        # Only a few homes are under way at any moment, so their pictures never fill the memory.
        for n, k in enumerate(seen):
            for ahead in seen[n : n + count + 1]:
                if ahead not in jobs:
                    jobs[ahead] = pool.submit(straightened, groups[ahead], views[ahead], *given(ahead))
            try:
                images = jobs[k].result()
            except (ValueError, cv.error) as err:
                failures[k] = str(err)
                print(k, "failed", err, flush=True)
                continue
            finally:
                jobs[k] = None
            moves = agreed(images)
            photo_match.release()
            ending[k] = pool.submit(prepare, k, groups[k], views[k], images, moves, *given(k), out)
            if len(ending) >= count:
                close(next(iter(ending)))
        for k in list(ending):
            close(k)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--images", type=Path, action="append", required=True)
    parser.add_argument("--only", nargs="*")
    args = parser.parse_args()
    listed = json.loads(args.input.read_bytes())
    run(listed, args.images, args.out, args.only)
    (args.out / "input.json").write_text(json.dumps(listed, indent=1, ensure_ascii=False))
