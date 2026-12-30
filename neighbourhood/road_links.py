"""Join one-way arterials split across surveys using the original OSM ways.

Run after join-areas.mjs, before plots.mjs. Arguments are the source area,
the receiving area and the street/osm.json extract covering their shared edge.
"""

from collections import Counter, defaultdict
import gzip
import json
from math import dist
from pathlib import Path
import sys

from pyproj import Transformer
from shapely.geometry import Point, Polygon


def missing_links(axes, other, edges):
    """Follow a unique directed path from a loose end up to a mapped junction."""
    degree = Counter(p for row in axes + other for p in (row[0][0], row[0][-1]))
    junctions = {p for row in other for p in (row[0][0], row[0][-1])}
    graph = [defaultdict(set), defaultdict(set)]
    for a, b in edges:
        graph[0][a].add(b)
        graph[1][b].add(a)
    for line, right, left, _, _, main, direction, *rest in axes:
        if not main or direction != 1:
            continue
        for reverse, tip in enumerate((line[-1], line[0])):
            if degree[tip] != 1:
                continue
            segment = [tip]
            length = 0
            while len(graph[reverse][segment[-1]]) == 1:
                point, = graph[reverse][segment[-1]]
                length += dist(segment[-1], point)
                if length > 200 or point in segment:
                    break
                segment.append(point)
                if degree[point]:
                    if point in junctions:
                        if reverse:
                            segment.reverse()
                        yield [segment, right, left, 0, round(length, 2), main, direction, *rest[:2]]
                    break


def directed_edges(elements, origin):
    project = Transformer.from_crs(4326, 2950, always_xy=True).transform
    for way in elements:
        tags = way.get("tags", {})
        if tags.get("oneway") != "yes" or tags.get("highway") not in ("primary", "secondary", "tertiary"):
            continue
        line = []
        for p in way.get("geometry", []):
            x, y = project(p["lon"], p["lat"])
            line.append((round(x - origin[0], 2), round(origin[1] - y, 2)))
        yield from zip(line, line[1:])


def connect(source, destination, extract):
    street = Path(__file__).resolve().parents[1] / "street"
    areas = {a["slug"]: a for a in json.loads((street / "app/villeray/areas.json").read_text())}
    origin = areas[destination]["origin"]

    def read(slug, name):
        path = street / ("public" + areas[slug]["base"]) / "district" / (name + ".bin")
        return path, json.loads(gzip.decompress(path.read_bytes()))

    def axes(slug, data):
        x, y = areas[slug]["origin"]
        for line, *rest in data["axes"]:
            yield [[(round(a + x - origin[0], 2), round(b + origin[1] - y, 2)) for a, b in line], *rest]

    _, first = read(source, "streetlife")
    path, second = read(destination, "streetlife")
    _, district = read(destination, "district")
    rings = [Polygon(r) for r in district["boundary"]]
    edges = directed_edges(json.loads(Path(extract).read_text())["elements"], origin)
    added = []
    for row in missing_links(list(axes(source, first)), list(axes(destination, second)), edges):
        if all(any(r.covers(Point(p)) for r in rings) for p in row[0]):
            added.append(row)
            print(destination, row[0][0], row[0][-1], row[4], "m")
    if added:
        second["axes"].extend(added)
        path.write_bytes(gzip.compress(json.dumps(second, separators=(",", ":")).encode(), mtime=0))


if __name__ == "__main__":
    connect(*sys.argv[1:])
