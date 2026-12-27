"""Share the work of one step between processes.

`build_area` says in HANDS how many processes a step may keep busy. A script that somebody runs alone works alone.
"""

import os
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from multiprocessing import get_context


def many():
    return int(os.environ.get("HANDS") or 1)


def each(work, items, setup=None, *given):
    """What `work` makes of every item, in the order of the items.

    `setup(*given)` runs once in every process before its first item, to read what all of them need."""
    items = list(items)
    helpers = min(many(), len(items))
    if helpers < 2:
        if setup:
            setup(*given)
        return [work(item) for item in items]
    # Started afresh and not as copies, so that no library finds itself in the middle of something.
    with ProcessPoolExecutor(helpers, get_context("spawn"), setup, given) as pool:
        return list(pool.map(work, items, chunksize=max(1, len(items) // (16 * helpers))))


def together(work, items):
    """The same with threads, for work that numpy, OpenCV and GDAL do on large arrays in memory."""
    with ThreadPoolExecutor(many()) as pool:
        return list(pool.map(work, items))


def aside():
    """Somewhere to hand long work in plain Python, which threads cannot share: `with aside() as pool: pool.submit(...)`."""
    return ProcessPoolExecutor(many() - 1, get_context("spawn")) if many() > 1 else ThreadPoolExecutor(1)
