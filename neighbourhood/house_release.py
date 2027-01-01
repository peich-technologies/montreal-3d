"""Add streets read by the house reader to the district viewer, after the existing tour."""

import argparse
import gzip
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely as sh

from neighbourhood import area, house_climb, house_lane, house_shapes
from neighbourhood.avenue_release import driveways, rings, upper_floor
from neighbourhood.avenue_seams import end_returns, footprint
from neighbourhood.blind_review import compile_mesh
from neighbourhood.home_heights import Survey
from neighbourhood.drawn import CREDITS, DRAWN, credits, earlier
from neighbourhood.house_check import doubts
from neighbourhood.house_corners import District, side_walls
from neighbourhood.house_drawing import DEPTH, DOORS, KINDS, LEVEL_WITH, Frame, eyes, nearer, unread
from neighbourhood.house_review import elevations
from neighbourhood.house_roofs import cover
from neighbourhood.house_trim import merged

# Homes reach the back of their lot, so each one keeps its own height to the lane.
LOT = 26
WING = 90
# The viewer draws a front this far before the mapped wall, so a shallower bump stays hidden.
PROUD = 0.2
# Half the width of a strip of roof too narrow to be one.
SLIVER = 0.05
KINK = 0.015
BUMP = 2.4
# Metres along the street within which two placements of one photo agree.
SAME_PLACE = 1.5
# How many places the viewer can open in the ground.
CUTS = 255
# The well before a basement door: how far it runs from the wall, and how much wider it is on either side.
WELL, BESIDE = 1.9, 0.12
CREDIT = "House reader · reconstructed façades"
CITY = "VdM"


def sink(d, plan):
    """Carry garage doors down to their floor and give the viewer the driveway to cut."""
    l, _, r, _ = plan["wall"]
    scale = math.dist(d["a"], d["b"]) / (r - l)
    drives = []
    for a, b, floor in plan.get("garageFloors", []):
        u, width, drop = (a + b - l - r) * scale / 2, (b - a) * scale, floor / 100
        drives.append([u, width, -drop])
        d["boxes"].append([u, -drop / 2, -0.12, width, drop, 0.12, plan["garage"]])
        for y in (0.012, drop * 0.5):
            d["boxes"].append([u, -y, -0.05, width, 0.03, 0.04, "#352f29"])
    for a, b, floor in plan.get("wells", []):
        u, width, drop = (a + b - l - r) * scale / 2, (b - a) * scale, floor / 100
        drives.append([u, width + 2 * BESIDE, -drop, WELL])
        d["boxes"].append([u, -drop / 2, -0.12, width, drop, 0.12, plan["door"]])
    if drives:
        d["drives"] = drives
        # Facing and steps in front of a lowered door would hang over the driveway.
        clear = []
        for box in d["boxes"]:
            x, y, z, w, h, depth, *_ = box
            across = [v for v in drives if abs(v[0] - x) < v[1] / 2 - 0.05]
            clear.append(not (across and z + depth / 2 > 0.03 and y + h / 2 < 0.4 and w <= across[0][1] + 0.1))
        kept = [i for i, keep in enumerate(clear) if keep]
        place = {old: new for new, old in enumerate(kept)}
        d["boxes"] = [d["boxes"][i] for i in kept]
        for part in d.get("parts", []):
            part[1:3] = [sum(clear[:i]) for i in part[1:3]]
        paths = [place[i] for i in [d.pop("path", -1), *d.pop("paths", [])] if i in place]
        if paths:
            d["path"] = paths[0]
        if paths[1:]:
            d["paths"] = paths[1:]


def solid(ring):
    """A roof outline without its slivers and millimetre kinks, which the viewer would raise as walls and trim."""
    poly = sh.Polygon(ring[0], ring[1:]).buffer(0)
    opened = poly.buffer(-SLIVER, join_style="mitre").buffer(SLIVER, join_style="mitre")
    parts = [p for p in sh.get_parts(opened) if p.geom_type == "Polygon" and p.area]
    if not parts:
        return None
    whole = max(parts, key=lambda p: p.area)
    # Two sides of a sliver a metre long; other outlines keep the corners they were given.
    if whole.length < sum(sh.Polygon(r).length for r in ring) - 2:
        ring = rings(whole)
    return [smooth(r) for r in ring]


def smooth(ring):
    """The corners of a ring that stand out by more than a kink, wherever the ring begins."""
    for _ in range(2):
        poly = sh.Polygon(ring).simplify(KINK)
        if poly.geom_type != "Polygon" or poly.is_empty:
            return ring
        ring = list(poly.exterior.coords)[:-1]
        ring = ring[len(ring) // 2 :] + ring[: len(ring) // 2]
    return [list(p) for p in ring]


def without_slivers(d):
    """One drawing with only the parts of its roof that have some width."""
    if d.get("upper"):
        d["upper"] = solid(d["upper"]) or d["upper"]
    if d.get("remaining"):
        levels = d.get("levels") or [None] * len(d["remaining"])
        kept = [(ring, h) for ring, h in ((solid(r), h) for r, h in zip(d["remaining"], levels)) if ring]
        d["remaining"] = [ring for ring, _ in kept]
        if d.get("levels"):
            d["levels"] = [h for _, h in kept]
    return d


def finish_roofs(current, added):
    """A shared roof can be divided again. Other finished outlines must keep their vertices."""
    affected = {d["roof"] for d in added}
    return [without_slivers(d) if d["roof"] in affected else d for d in current + added]


def sections(rows, roof):
    """Give every front its own height where several share one mapped roof."""
    for d in rows:
        # A home kept from an earlier release carries its share of a division made for other homes.
        for share in ("upper", "remaining", "levels"):
            d.pop(share, None)
    plain = [{k: v for k, v in d.items() if k != "survey"} for d in rows]
    # A balcony roof in the city's outline is no room, so the shell ends at the brick behind it.
    outline = remaining = footprint([d for d in rows if d.get("covered")], roof)
    owned = {}
    for i, wall in enumerate(plain):
        found = upper_floor(end_returns(wall, roof, plain), roof, outline, LOT)
        if not found:
            continue
        section = sh.Polygon(found[0], found[1:]).intersection(remaining)
        parts = [p for p in sh.get_parts(section) if p.geom_type == "Polygon" and p.area > 1]
        if not parts:
            continue
        owned[i] = max(parts, key=lambda p: p.area)
        remaining = remaining.difference(owned[i])
    if not owned:
        return
    left = []
    for piece in sh.get_parts(remaining):
        if piece.geom_type != "Polygon" or piece.area < 1e-6:
            continue
        # Rear wings and slivers belong to the home they lean on. Larger parts face another street.
        i = max(owned, key=lambda k: piece.buffer(0.02).intersection(owned[k].boundary).length)
        joined = sh.union_all([piece.buffer(0.005, join_style="mitre"), owned[i]])
        if piece.area < WING and joined.geom_type == "Polygon":
            owned[i] = joined
        else:
            left.append(rings(piece))
    for i, portion in owned.items():
        rows[i]["upper"] = rings(portion)
        cover(rows[i], portion)
    parts = [(piece, h) for rest in left for piece, h in leveled(rest, roof)]
    rows[min(owned)]["remaining"] = [piece for piece, _ in parts]
    rows[min(owned)]["levels"] = [h for _, h in parts]


def leveled(rest, roof):
    """Divide a part of a mapped roof between the homes of unequal height below it."""
    if not roof.get("homes"):
        return [(rest, roof["h"])]
    area = sh.Polygon(rest[0], rest[1:]).buffer(0)
    found = []
    for home in roof["homes"]:
        shared = area.intersection(sh.Polygon(home["rings"][0], home["rings"][1:]).buffer(0))
        found += [(rings(p), home["h"]) for p in sh.get_parts(shared) if p.geom_type == "Polygon" and p.area > 0.5]
    return found or [(rest, roof["h"])]


def half_read(plans, groups):
    """Homes where the photos showed less than half of a front, better left to the base model."""
    return {
        groups[key]
        for key, plan in plans.items()
        if not plan.get("hidden")
        and unread(plan) > max(3, 0.5 * (plan["wall"][2] - plan["wall"][0]) / 100)
    }


def ahead(row, roof):
    """Metres the city's volume stands before a drawn front, where the photos show one plane."""
    a, b = np.array(row["a"]), np.array(row["b"])
    along = (a - b) / np.linalg.norm(a - b)
    street = np.array([-along[1], along[0]])
    start, end = b + along * 0.3, a - along * 0.3
    strip = sh.Polygon([p + street * v for p, v in ((start, 0.05), (end, 0.05), (end, BUMP), (start, BUMP))])
    depth = 0
    for part in sh.get_parts(strip.intersection(footprint([], roof))):
        corners = np.array(part.exterior.coords) - b if part.geom_type == "Polygon" else np.zeros((1, 2))
        if len(corners) and np.ptp(corners @ along) > 0.5:
            depth = max(depth, float((corners @ street).max()))
    return depth if depth > PROUD else 0


def moved(row, out):
    """The same wall, `out` metres closer to the street."""
    a, b = np.array(row["a"]), np.array(row["b"])
    along = (a - b) / np.linalg.norm(a - b)
    shift = np.array([-along[1], along[0]]) * out
    return {**row, "a": (a + shift).tolist(), "b": (b + shift).tolist()}


def shortened(route, limit):
    """The stair's route with its run squeezed to end `limit` cm from the wall."""
    start, end = route[0][2], max(p[2] for p in route)
    if end <= limit or end <= start:
        return route
    pace = (max(limit, start + 60) - start) / (end - start)
    return [[x, y, start + (z - start) * pace] for x, y, z in route]


def held_back(root, readings, rows, plans, notes, roofs, district):
    """Homes the automatic checks would rather not publish, with the reasons."""
    result = {}
    houses = {key: json.loads((root / key / "house.json").read_bytes()) for key in readings}
    for key, reading in readings.items():
        walls = [r for r in rows.values() if key in (r["id"], r.get("parent"))]
        row = next(r for r in walls if r["id"] == key)
        floors = max((f["floors"] or 0 for f in roofs[row["roof"]]["faces"] if f["address"] == row["name"]), default=0)
        shown = {r["id"]: plans[r["id"]] for r in walls if r["id"] in plans}
        reasons = doubts(reading, shown, notes[key], floors, bool(side_walls(row, district)), "side" in row)
        if reasons:
            result[key] = reasons
            print("held back:", houses[key]["name"], "|", ", ".join(reasons))
    return result


def drawings(root, readings, roofs, district=None, lanes={}, shared={}, usual={}, twice={}):
    """Compile one street in walking order, keyed to the mapped walls of the district.

    With a `district`, the automatic checks decide which homes to hold back. A home with a stair that the one next
    door draws, listed in `twice`, comes with a `twin`: its drawing without that stair and whose stair it is.
    """
    rows = {r["id"]: r for r in json.loads((root / "input.json").read_bytes())}
    plans, notes, shapes = elevations(root, readings, lanes, shared, usual)
    rows |= {key: shape for key, shape in shapes.items() if key not in rows}
    wings = {name for note in notes.values() for name in note["wings"]}
    skipped = half_read({k: p for k, p in plans.items() if "side" not in rows[k] and k not in wings}, {k: r.get("parent") or k for k, r in rows.items()})
    if district:
        skipped |= held_back(root, readings, rows, plans, notes, roofs, district).keys()
    if skipped:
        print("left out:", ", ".join(rows[k]["name"] for k in sorted(skipped)))
    result, blocked = [], set()

    def compiled(key, plan, shape):
        row = rows[key]
        owner = row.get("parent") or key
        home = house_shapes.standing(json.loads((root / owner / "house.json").read_bytes()), readings.get(owner, {}))
        covered = "plane" in home
        bump = 0 if covered or plan.get("hidden") or shape["width"] < 1 else ahead(shape, roofs[row["roof"]])
        if bump:
            shape = moved(shape, bump)
            plan["body"] = max(bump, plan.get("body", 0) + bump)
            limit = ((home.get("curb") or 9) - bump) * 100 - 40
            for stair in (plan, *plan.get("otherStairs", ())):
                for shape_of in {"flight", "landingFlight"} & stair.keys():
                    count, span, route = stair[shape_of]
                    stair[shape_of] = [count, span, shortened(route, limit)]
        d = compile_mesh(shape, plan) | {"name": row["name"]}
        if plan.get("hidden"):
            # Another front stands before this mapped wall, which only keeps its colour.
            d |= {"wall": [], "boxes": [], "rods": [], "parts": []}
        # The photos already show this home's own shop front, or that it has none.
        d["read"] = True
        if row.get("piece"):
            d["piece"] = True
        if row.get("side"):
            d["side"] = True
        if covered and not plan.get("hidden"):
            d["covered"] = True
        if shape["a"] != row["a"] or shape["b"] != row["b"]:
            d["survey"] = [row["a"], row["b"]]
        level = [
            v
            for v, garage in zip(
                driveways(plan, shape["width"]),
                [o for o in plan["openings"] if o[0] == "garage"],
                strict=True,
            )
            if not any(garage[1] == s[0] for s in plan["garageFloors"])
        ]
        if level:
            d["paving"] = level
        sink(d, plan)
        curb = home.get("curb")
        if district and "path" in d:
            _, _, z, _, _, length, *_ = d["boxes"][d["path"]]
            # A side wall on a lane has no sidewalk for its steps to reach.
            if z - length / 2 > (curb or (0 if row.get("side") else math.inf)) - bump:
                blocked.add((d["name"], "side" in d))
        return d

    leaving = {k: {i: side for i, (_, side) in stairs.items()} for k, stairs in twice.items() if k in readings}
    alone = elevations(root, readings, lanes, shared, usual, leaving) if leaving else ({}, {}, {})
    for key, plan in plans.items():
        home = rows[key].get("parent") or key
        if home in skipped:
            continue
        d = compiled(key, plan, shapes[key])
        if home in leaving and "accessDeck" in plan:
            d["twin"] = {"of": {name for name, _ in twice[home].values()}, "alone": compiled(key, alone[0][key], alone[2][key])}
        result.append(d)
    if blocked:
        print("held back, steps reach the road:", ", ".join(sorted(name for name, _ in blocked)))
        result = [d for d in result if (d["name"], "side" in d) not in blocked]
    return sorted(result, key=lambda d: walk(d["name"]))


def walk(name):
    """Up the odd side of the street, then back down the even side."""
    number = int(re.match(r"\d+", name)[0])
    return (0, number) if number % 2 else (1, -number)


def sources(root, keys):
    """Every photo behind these homes and who took it."""
    found = {}
    for key in keys:
        views = json.loads((root / key / "house.json").read_bytes())["views"]
        found.update({v["id"]: v.get("by", CITY) for v in views.values()})
    return found


def credited(text):
    """The photos that the credits already name for homes of this reader, each with its contributor."""
    found = re.findall(r"pKey=(\d+)&focus=photo(?: (.+))?", text.partition(CREDIT)[2])
    return {i: by or CITY for i, by in found}


def attribution(text, streets, ids):
    """Credit the photographers. `ids` maps each photo to its contributor."""
    if not ids or not all(i.isdigit() for i in ids):
        raise ValueError("Expected photo identifiers")
    return (
        text.split(CREDIT)[0].rstrip() + "\n\n" + CREDIT + "\n" + ", ".join(streets) + ". "
        + " and ".join(["Ville de Montréal (VdM)", *sorted(set(ids.values()) - {CITY})])
        + " on Mapillary, CC BY-SA 4.0. We used street photos "
        "to estimate walls, openings, balconies and stairs. These façade adaptations "
        "are available under the same licence.\n"
        "https://creativecommons.org/licenses/by-sa/4.0/\n"
        + "".join(
            f"https://www.mapillary.com/app/?pKey={i}&focus=photo{'' if ids[i] == CITY else ' ' + ids[i]}\n"
            for i in sorted(ids)
        )
    )


def misplaced(first, again):
    """Whether the main photo of a first reading stands elsewhere, or nowhere, in a later one."""
    front = first["views"]["front"]
    later = [v["x"] for v in again["views"].values() if v["id"] == front["id"]]
    return not later or abs(later[0] - front["x"]) > SAME_PLACE


def replacing(drawings, later, withdrawn=()):
    """Drawings with every front that a later reading drew again taken from that reading.

    A home the later reading could not draw keeps its drawing, unless it is `withdrawn`.
    """
    again = {d["name"] for d in later if not d.get("side")}
    return [
        d for d in drawings
        if d["name"] not in withdrawn and (d.get("side") or d["name"] not in again)
    ] + later


def rounded(value):
    """Numbers to a tenth of a millimetre and colours to six digits. More only makes the download longer."""
    if isinstance(value, float):
        return int(value) if value.is_integer() else round(value, 4)
    if isinstance(value, str) and re.fullmatch(r"#[0-9a-fA-F]{7,}", value):
        # The reader now and then writes a digit too many in a colour.
        return value[:7]
    if isinstance(value, dict):
        return {k: rounded(v) for k, v in value.items()}
    return [rounded(v) for v in value] if isinstance(value, (list, tuple)) else value


def published(drawings, refused):
    """The drawings, front and sides, of every home a reviewer has not turned down beside its photo."""
    out = sorted({d["name"] for d in drawings} & set(refused), key=walk)
    if out:
        print(len(out), "refused beside their photos:", ", ".join(out))
    return [d for d in drawings if d["name"] not in refused]


def kept(drawings, asked, drawn):
    """Earlier drawings that stay: homes nobody asked for, and hand-checked ones the photos could not replace."""
    return [d for d in drawings if d["name"] not in asked or not d.get("read") and d["name"] not in drawn]


def near_ends(house, reading):
    """The ends of a front that its upper stairs come near, and any end that was not seen."""
    frame = Frame(house, reading)
    feet = [s["foot_x"] for s in (reading["stairs"], *reading.get("other_stairs", ())) if s]
    stairs = [(frame.x(s["head_x"]), frame.x(s["foot_x"])) for s in reading["upper_stairs"]]
    stairs += [(frame.x(x), frame.x(x)) for x in feet]
    return house_climb.beside(stairs, house["width"]) | {k for k in ("left", "right") if reading["edges"][k] is None}


def climbing(root, readings):
    """Every home with an upper stair, the ends of its front and those that its stairs come near."""
    ends = defaultdict(list)
    for row in json.loads((root / "input.json").read_bytes()):
        ends[row.get("parent") or row["id"]].append(row)
    for key, reading in readings.items():
        if reading.get("stairs") and reading["upper_stairs"] and ends[key]:
            house = json.loads((root / key / "house.json").read_bytes())
            spans = {name: (left, right) for name, left, right, _ in house["walls"]}
            rows = [r for r in ends[key] if r["id"] in spans]
            if rows:
                last, first = max(rows, key=lambda r: spans[r["id"]][1]), min(rows, key=lambda r: spans[r["id"]][0])
                yield (root, key), last["a"], first["b"], near_ends(house, reading)


def heads(root, readings, lanes={}):
    """Where on the map the head of every upper stair stands, as `house_climb.twice` wants it."""
    rows = {r["id"]: r for r in json.loads((root / "input.json").read_bytes())}
    for key, reading in readings.items():
        home = json.loads((root / key / "house.json").read_bytes())
        main, start = rows.get(home["walls"][0][0]), home["walls"][0][1]
        if not reading["upper_stairs"] or not main or "side" in main:
            continue
        home = house_lane.corrected(home, lanes.get(key, 1))
        frame, eye = Frame(home, reading), eyes(home).get("front")
        eye = eye and {**eye, "x": (eye["x_left"] - frame.start) * frame.stretch}

        def ahead(px):
            """A mark on the front of a balcony, in metres from the left end of the home."""
            return (nearer(200 + frame.x(px) * 100, DEPTH * 100, eye) - 200) / 100

        a, b = np.array(main["a"], float), np.array(main["b"], float)
        along = (a - b) / np.linalg.norm(a - b)
        street = np.array([-along[1], along[0]])
        for i, stair in enumerate(reading["upper_stairs"]):
            level, x = stair["level"], ahead(stair["head_x"])
            near = LEVEL_WITH * frame.scale / 2
            spans = [(v["left"], v["right"]) for v in reading["balconies"] if abs(v["level"] - level) < near]
            spans += [o["box"][::2] for o in reading["openings"] if KINDS[o["kind"]] in DOORS and abs(o["box"][3] - level) < near]
            yield dict(
                key=(root, key), name=home["name"], index=i, head=tuple(b + along * (x - start) + street * DEPTH),
                level=frame.y(level), street=tuple(street), side="left" if x < home["width"] / 2 else "right",
                reach=min((max(ahead(l) - x, x - ahead(r)) for l, r in spans), default=math.inf),
            )


def once(drawings):
    """One stair for two homes that share it. A home whose neighbour is not on the map keeps its own."""
    climbed = {d["name"] for d in drawings if not d.get("side") and d.get("flight")}
    result = []
    for d in drawings:
        twin = d.pop("twin", None)
        result.append(twin["alone"] if twin and twin["of"] <= climbed else d)
    return result


def surveyed(roots):
    """Height of the roof over each address, where the laser survey saw it flat."""
    survey, result = Survey(), {}
    for root in roots:
        for row in json.loads((root / "input.json").read_bytes()):
            if row.get("parent") or row.get("side"):
                continue
            tall, rough, _ = survey.home(row)
            if tall and tall > 2.2 and rough < 0.8:
                result[row["name"]] = tall
    return result


def release(streets, refused=()):
    district = json.loads(gzip.decompress((area.PUBLIC / "district/district.bin").read_bytes()))
    roofs = {r["id"]: r for r in district["buildings"]}
    streetside = District(district)
    added, ids, names = [], {}, []
    fronts, houses = set(), {}
    read = {root: merged(run) for root, run in streets}
    homes = [
        ((root, key), json.loads((root / key / "house.json").read_bytes()), reading)
        for root, readings in read.items() for key, reading in readings.items()
    ]
    lanes = house_lane.true_lanes(homes, surveyed([root for root, _ in streets]))
    usual = house_lane.lanes(homes)
    ends = [v for root, readings in read.items() for v in climbing(root, readings)]
    shared = house_climb.shared(ends)
    twice = house_climb.twice([
        spot for root, readings in read.items() for spot in heads(root, readings, {k: v for (place, k), v in lanes.items() if place == root})
    ])
    volumes = [sh.Polygon(b["rings"][0], b["rings"][1:]).buffer(0) for b in district["buildings"]]
    for key, sides in house_climb.walled(ends, volumes).items():
        shared.setdefault(key, set()).update(sides)
    for root, run in streets:
        readings = read[root]
        placed = {}
        for key in readings:
            house = json.loads((root / key / "house.json").read_bytes())
            placed[house["name"]] = house
        # Homes read in one request had no second look, so the checks give it.
        drawn = drawings(root, readings, roofs, streetside if (run / "whole").exists() else None, *({key: v for (place, key), v in part.items() if place == root} for part in (lanes, shared, usual, twice)))
        again = {d["name"] for d in drawn if not d.get("side")}
        # Side walls are read on their own and say nothing about the front.
        facing = {r["name"] for r in json.loads((root / "input.json").read_bytes()) if "side" not in r}
        withdrawn = {
            n for n in (fronts & facing & placed.keys()) - again if misplaced(houses[n], placed[n])
        }
        if withdrawn:
            print("withdrawn, first read from misplaced photos:", ", ".join(sorted(withdrawn)))
        houses.update({n: placed[n] for n in again})
        fronts = fronts - withdrawn | again
        # A side wall only follows a front that is drawn, so list the sides last.
        added = replacing(
            added, [d for d in drawn if not d.get("side") or d["name"] in fronts], withdrawn
        )
        ids |= sources(root, readings)
    added = once(published(added, refused))
    groups = defaultdict(list)
    for d in added:
        # The front already claims the volume that a side wall closes.
        if not d.get("side"):
            groups[d["roof"]].append(d)
        road = d["name"].partition(" ")[2]
        if road not in names:
            names.append(road)
    asked = {
        r["name"] for root, _ in streets for r in json.loads((root / "input.json").read_bytes())
    }
    current = kept(earlier(), asked, {d["name"] for d in added})
    for d in current:
        if d["roof"] in groups:
            groups[d["roof"]].append(d)
    if stay := [d for d in current if d.get("read")]:
        # The credits do not say which photo shows which home, so all earlier ones stay with the homes that stay.
        ids = credited(credits()) | ids
        names = list(dict.fromkeys(names + [d["name"].partition(" ")[2] for d in stay]))
    for roof, rows in groups.items():
        # A mapped balcony cover stands before the walls, so such a roof keeps its outline.
        if not roofs[roof].get("pitch") and not any("projection" in d for d in rows):
            sections(rows, roofs[roof])
    for d in added:
        # A roof the city already measured as pitched keeps its own slopes.
        d.pop("pitched", None)
    cuts = sum(len(d.get("drives", ())) for d in current + added)
    if cuts > CUTS:
        raise ValueError(f"{cuts} driveways and wells below grade, and the viewer can cut {CUTS}")
    combined = json.dumps(rounded(finish_roofs(current, added)), allow_nan=False, separators=(",", ":")).encode()
    DRAWN.write_bytes(gzip.compress(combined, mtime=0))
    CREDITS.write_text(attribution(credits(), names, ids))
    print(len(current), "kept,", len(added), "walls added at", len({d["name"] for d in added}), "addresses")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("street", nargs="+", type=Path, help="prepared street folder; its run is beside it as <name>-run")
    parser.add_argument("--refused", type=Path, help="homes a reviewer turned down, each with the reason")
    args = parser.parse_args()
    refused = json.loads(args.refused.read_bytes()) if args.refused else ()
    release([(p, p.with_name(p.name + "-run")) for p in args.street], refused)
