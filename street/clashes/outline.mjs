// How deep a place lies in an outline with holes. The same outlines are asked many million times.

/** Numbers of a wall: its start, how far it goes east and south, the square of its length, and where it ends to the south. */
const wide = 6;

/** The walls of an outline and its holes. */
export function edgesOf(rings) {
  const edges = new Float64Array(wide * rings.reduce((sum, ring) => sum + ring.length, 0));
  let n = 0;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = ring[j],
        [c, d] = ring[i];
      edges.set([a, b, c - a, d - b, (c - a) ** 2 + (d - b) ** 2 || 1, d], n);
      n += wide;
    }
  return edges;
}

/** Metres from a place to the nearest wall around it, and 0 outside. */
export function sunkIn(edges, x, z) {
  let within = false;
  for (let n = 0; n < edges.length; n += wide) {
    const b = edges[n + 1];
    if (b > z !== edges[n + 5] > z && x < (edges[n + 2] * (z - b)) / edges[n + 3] + edges[n]) within = !within;
  }
  if (!within) return 0;
  let least = Infinity,
    // The square of that, a hair wider, so that only a wall that may be nearer gets its exact distance.
    near = Infinity;
  for (let n = 0; n < edges.length; n += wide) {
    const a = edges[n],
      b = edges[n + 1],
      along = edges[n + 2],
      down = edges[n + 3];
    const t = Math.min(1, Math.max(0, ((x - a) * along + (z - b) * down) / edges[n + 4]));
    const u = a + along * t - x,
      v = b + down * t - z,
      square = u * u + v * v;
    if (square > near) continue;
    const away = Math.hypot(u, v);
    if (away < least) {
      least = away;
      near = away * away * (1 + 1e-12);
    }
  }
  return least;
}
