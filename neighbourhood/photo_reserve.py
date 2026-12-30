"""Set aside validation cameras across all areas before cutting batches."""

from collections import defaultdict


def reserve(fronts, minimum=5):
    """Each front lists preferred camera IDs in order. Protect sparse neighbours first.

    Five aligned pictures are needed for a composite. A camera reserved for a
    front must stay out of the working photos of every front it can show.
    """
    neighbours = defaultdict(set)
    remaining = {}
    for front, cameras in fronts.items():
        remaining[front] = len(set(cameras))
        for camera in cameras:
            neighbours[camera].add(front)

    held = set()
    for front in sorted(fronts, key=remaining.get):
        cameras = fronts[front]
        if remaining[front] <= minimum or not held.isdisjoint(cameras):
            continue
        for camera in cameras:
            if all(remaining[other] > minimum for other in neighbours[camera]):
                held.add(camera)
                for other in neighbours[camera]:
                    remaining[other] -= 1
                break
    return held
