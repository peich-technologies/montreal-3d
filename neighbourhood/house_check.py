"""Decide from a reading alone whether a home is sure enough to publish without a person looking."""

from collections import Counter

from neighbourhood import house_drawing, house_inset

# Share of the openings that may be guessed, and the share where both ends show and the width agrees this well
# with the map.
GUESSED, HALF_SEEN, AGREES = 0.2, 1 / 3, 0.12
STRETCH = 0.16
MISSING_END = 2.2
HALFWAY = 0.45
PER_STOREY = 2
EXTRA_STEPS = 4


def doubts(reading, plans, notes, floors=None, corner=False, side=False):
    """Reasons to hold a home back. An empty list lets it through.

    The `side` wall of a corner home may be mostly brick.
    """
    openings = reading["openings"]
    if not openings:
        return ["nothing read"]
    found = []
    seen = Counter(o["seen"] for o in openings)
    guessed = HALF_SEEN if notes["ends"] and abs(notes["stretch"] - 1) < AGREES else GUESSED
    if seen["inferred"] > guessed * len(openings):
        found.append("mostly hidden")
    entrances = [o for o in openings if o["role"] == "entrance"]
    # A corner home may have its door on the other street.
    if not entrances and not corner and not reading["trim"]["shops"]:
        found.append("no entrance")
    # Doors below the yard often have no room under the wall. The home still has its main door.
    if any(o["id"] in notes["dropped"] and o["floor"] for o in entrances):
        found.append("entrance does not fit")
    if "upper stair" in notes["dropped"]:
        found.append("stair does not fit")
    if len(notes["dropped"]) > max(1, 0.15 * len(openings)):
        found.append("openings do not fit")
    upstairs = [o for o in entrances if o["floor"] > 1]
    indoors = any(house_inset.indoors(s, reading["insets"]) for s in reading["upper_stairs"])
    if upstairs and not reading["upper_stairs"] and not indoors:
        found.append("upper door without a stair")
    # Mapped lot lines are sometimes off, for one home or a whole row. It is enough to agree before the lane
    # was corrected, or with the neighbours.
    seen = notes["stretch"] * notes.get("lane", 1)
    if all(abs(v - 1) > STRETCH for v in (notes["stretch"], seen, seen / notes.get("usual", 1))):
        found.append("width differs from the map")
    # The home next door is the nearer one from half a width.
    if not side and notes["aside"] > HALFWAY:
        found.append("may be the home next door")
    if notes["severed"]:
        found.append("an end cuts through a balcony")
    # Such a width agrees with the map because it was taken from there.
    if notes.get("marked"):
        found.append("its ends were not seen")
    # A home wider than its mapped wall is sure once both its ends show.
    if max(notes["extended"][:2]) > MISSING_END and not notes["ends"]:
        found.append("an end is out of sight")
    if reading["edges"]["left"] is None and reading["edges"]["right"] is None:
        found.append("no end in sight")
    # The drawing adds steps when the door sits higher than the ones counted in the photo.
    counts = [*reading["entrance_steps"], *reading.get("steps", {}).values()]
    counted = max((s["risers"] for s in counts), default=0)
    drawn = max((a[2] for p in plans.values() for a in p.get("approaches", [])), default=0)
    if counted and drawn - counted > EXTRA_STEPS:
        found.append("steps do not reach the door")
    if floors and abs(max(o["floor"] for o in openings) - floors) > 1:
        found.append("storeys differ from the city's records")
    # A window in a gable stands over the eaves, on no storey of its own.
    under = [o for o in openings if reading["edges"]["roof"] is None or o["box"][3] > reading["edges"]["roof"]]
    if any(o["id"] in notes["dropped"] and o not in under for o in openings):
        found.append("its gable is missing")
    storeys = max((o["floor"] for o in under), default=0)
    if not side and storeys > 1 and len(under) < PER_STOREY * storeys:
        found.append("too few openings")
    widest = max(plans.values(), key=lambda p: p["wall"][2] - p["wall"][0])
    if not side and not widest.get("hidden") and house_drawing.unread(widest) > max(3, (widest["wall"][2] - widest["wall"][0]) / 200):
        found.append("half the front is blank")
    return found
