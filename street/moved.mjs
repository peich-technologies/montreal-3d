// Moves the map files of an area to another frame of reference: the page has one for the whole city, and each area counts its metres
// from an origin of its own. Every kind of file says here which of its numbers are places.
import { isSymbol } from "./app/villeray/strokes.ts";

/** Moves the places of one file by `east` and `south` metres. */
export function movedBy(east, south) {
  const by = [east, south],
    // The files hold no more than a tenth of a millimetre.
    neat = (v) => Math.round(v * 1e4) / 1e4;
  const point = ([x, z, ...rest]) => [neat(x + east), neat(z + south), ...rest],
    points = (list) => list.map(point),
    rings = (list) => list.map(points),
    many = (list) => list.map(rings);
  /** A list of numbers in which places begin at those positions. */
  const at = (...from) => (row) => {
    const moved = row.slice();
    for (const i of from) for (const k of [0, 1]) moved[i + k] = neat(row[i + k] + by[k]);
    return moved;
  };
  /** A list of numbers that is one place after the other from there on, in units of `size` metres. */
  const run = (row, from = 0, size = 1) => row.map((v, i) => (i < from ? v : size === 1 ? neat(v + by[(i - from) % 2]) : v + by[(i - from) % 2] / size));
  const spot = (o) => ({ ...o, x: neat(o.x + east), z: neat(o.z + south) });
  /** The named parts of a record, each in its own way. What is not there stays away. */
  const parts = (ways) => (o) => {
    const moved = { ...o };
    for (const [name, way] of Object.entries(ways)) if (moved[name] !== undefined && moved[name] !== null) moved[name] = way(moved[name]);
    return moved;
  };
  const each = (way) => (list) => list.map(way),
    values = (way) => (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, way(v)]));
  const items = values(points);
  const face = parts({ a: point, b: point });
  const building = parts({
    center: point,
    rings,
    sites: points,
    faces: each(face),
    homes: each(parts({ rings })),
    pitch: parts({ center: point }),
  });
  const grounds = { outlines: values(many), shore: parts({ reeds: rings, stones: rings }) };
  const line = parts({ points, displayPoints: points });
  return {
    "district/district": (d) => ({
      ...parts({
        buildings: each(building),
        trees: points,
        benches: points,
        parks: each(at(1)),
        boundary: rings,
        road: many,
        walk: many,
        junction: many,
        jarry: parts({ pond: rings, paths: rings, items }),
      })(d),
      // Where the middle of the grid of heights lies.
      middle: point(d.middle ?? [0, 0]),
    }),
    "district/shops": each(parts({ a: point, b: point, faceA: point, faceB: point })),
    "district/facades": each(parts({ a: point, b: point, survey: points, hedges: points, upper: rings, remaining: many })),
    "district/roofs": (r) => r,
    "district/streets": parts({
      poles: each(spot),
      routes: each(line),
      crossings: each(parts({ lines: each(at(0, 2)) })),
      names: each(parts({ lines: rings })),
    }),
    "district/streetlife": parts({
      ...Object.fromEntries(
        "cars lamps stops signals plates hydrants buses racks post bins poles drains holes bollards bikeSigns".split(" ").map((name) => [name, points]),
      ),
      // From one pole to another, or from a pole to a place.
      wires: each((row) => (row.length > 2 ? at(1)(row) : row)),
      paint: each((row) => (isSymbol(row[5]) ? at(0) : at(0, 2))(row)),
      alleys: each(([a, b, c, ring]) => [a, b, c, points(ring)]),
      axes: each(([line, ...rest]) => [points(line), ...rest]),
      lots: rings,
      islands: many,
      gaps: many,
      crosswalks: rings,
    }),
    "district/lanes": parts({ fences: each(at(0, 2)), edges: each(at(0, 2)), things: points, walls: each(at(0, 2)), drops: each(at(0, 3)) }),
    "district/parks": parts({
      ...grounds,
      // In hundredths of a metre.
      surfaces: values((row) => run(row, 0, 0.01)),
      lines: each(([wide, row, ...rest]) => [wide, run(row), ...rest]),
      pitches: points,
      winter: points,
      fences: each(([kind, tall, row, ...rest]) => [kind, tall, run(row), ...rest]),
      items,
      shelters: each(([id, h, color, ring, ...rest]) => [id, h, color, points(ring), ...rest]),
    }),
    "greenery/forest": parts({ beds: points }),
    // In tenths of a metre.
    "greenery/yard-trees": each((row) => [row[0] + east * 10, row[1] + south * 10, ...row.slice(2)]),
    "greenery/yards": each(([kind, rise, x, z, more, outline, ...rest]) => [kind, rise, ...point([x, z]), more, rings(outline), ...rest]),
    "signs/wayside": parts({ signs: points, boards: points, lines: points }),
    "place/zone": parts({ outline: points }),
    "place/bixiStations": each(spot),
    "place/fuelStations": parts({
      stations: each((s) =>
        parts({
          canopy: points,
          islands: points,
          shop: points,
          wash: points,
          ground: points,
          sign: point,
          mouths: points,
          roofs: each(parts({ rings, homes: each(parts({ rings })) })),
        })(spot(s)),
      ),
    }),
    "place/spots": parts({ explore: each(spot), also: each(spot) }),
    "place/summer": parts({ permits: each(spot) }),
    "place/winter": parts({ permits: each(spot) }),
  };
}
