"""Puts the shapes of a front into its reading: turrets, dormer tops, a shaped parapet, a steep roof and projecting bays.

Each part of `shapes` is in pixels of the front photo and replaces what the reading held there. A part that was not
looked for is missing and leaves the reading as it is. A bay without a colour wears that of the wall.
"""

FORMS = ("square", "angled", "round")
SAME = 0.4  # the share of the smaller of two windows that both cover when they are the same
MERLON = 20  # the least a raised part of a parapet measures, in centimetres
SIDE = 0.25  # how much of a round bay each of its curved sides takes, seen from the front


def crossing(a, b):
    return a["left"] < b["right"] and b["left"] < a["right"]


def covered(a, b):
    """The share of the smaller of two boxes that lies in the other."""
    w, h = min(a[2], b[2]) - max(a[0], b[0]), min(a[3], b[3]) - max(a[1], b[1])
    return max(0, w) * max(0, h) / max(1, min((v[2] - v[0]) * (v[3] - v[1]) for v in (a, b)))


def with_bays(reading, bays):
    """The sections of the front and the windows on them. Only windows that nobody had measured are added,
    and one that finds no room may stay away without holding back the home."""
    square, angled, openings = [], [], list(reading["openings"])
    for i, b in enumerate(bays):
        if b["form"] not in FORMS:
            raise ValueError("Invalid bay")
        color = b["color"] or reading["finish"]["wall"]
        part = {**{k: b[k] for k in ("left", "right", "top", "projection_m")}, "color": color}
        wide = b["right"] - b["left"]
        if b["form"] == "square":
            square.append(part)
        else:
            side = SIDE * wide if b["form"] == "round" else min(0.36 * wide, max(0.08 * wide, b["side"]))
            angled.append({**part, "side": side, "spire_top": None, "spire_color": color, "layered": True, **({"round": True} if b["form"] == "round" else {})})
        for j, box in enumerate(b["windows"]):
            if any(covered(box, o["box"]) > SAME for o in openings) or box[2] - box[0] < 8 or box[3] - box[1] < 15:
                continue
            level = (box[1] + box[3]) / 2
            near = min(reading["openings"], key=lambda o: abs((o["box"][1] + o["box"][3]) / 2 - level), default={"floor": 1})
            openings.append(dict(id=f"bay{i}-{j}", floor=max(1, near["floor"]), kind="window", role="window", box=box, seen="clear", spare=True))
    trim, site = reading["trim"], reading["site"]
    gables = [g for g in reading.get("gables") or [] if g["kind"] != "wall_gable"]
    return {
        **reading, "sectioned": True, "openings": openings, "trim": {**trim, "projecting": square},
        "site": {**site, "angled": angled}, **({"gables": gables} if "gables" in reading else {}),
    }


def standing(house, reading):
    """The home as one front on its main wall, where `reading` draws the sections that the map gives walls of their own.

    The map's volume then ends at the main wall, and the sections stand before it.
    """
    if not reading.get("sectioned") or len(house["walls"]) < 2 or house.get("flat"):
        return house
    return {**house, "flat": True, "plane": 0.0}


def reshaped(reading, shapes):
    """A reading with the `shapes` of its front: turrets, peaks, parapet, mansard and bays."""
    put = {**reading, **{k: shapes[k] for k in ("turrets", "peaks") if shapes.get(k)}}
    if shapes.get("bays"):
        put = with_bays(put, shapes["bays"])
    if shapes.get("parapet") is not None:
        raised = [{k: v for k, v in s.items() if v is not None} | {"least": MERLON} for s in shapes["parapet"]]
        trim = put["trim"]
        covers = [c for c in trim["covers"] if c["over"] != "roof_edge" or not any(crossing(c, s) for s in raised)]
        put["trim"] = {**trim, "covers": covers, "roofline": {**trim["roofline"], "raised": raised}}
    if steep := shapes.get("mansard"):
        put["finish"] = {**put["finish"], "roof_edge": "sloped_band", "roof_edge_bottom": steep["bottom"], "roof_edge_color": steep["color"]}
        put["edges"] = {**put["edges"], "roof": steep["top"]}
    return put
