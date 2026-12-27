import * as T from "three";

/** A small part of a drawing, in exactly as many bytes as it takes, to be laid beside others. */
export type Piece = { points: number; lists: Record<string, Float32Array>; index?: Uint16Array };

/** Takes a piece out of the lists it was written into: so many numbers for each point of every kind. */
export function pieceOf(lists: Record<string, [numbers: number[], each: number]>, index?: number[]): Piece {
  const [[first, each]] = Object.values(lists);
  return {
    points: first.length / each,
    lists: Object.fromEntries(Object.entries(lists).map(([name, [numbers]]) => [name, Float32Array.from(numbers)])),
    index: index && Uint16Array.from(index),
  };
}

/** One shape of many pieces, written into its final room at once. */
export function joinPieces(pieces: readonly Piece[], kinds: Record<string, number>) {
  const points = pieces.reduce((sum, p) => sum + p.points, 0),
    corners = pieces.reduce((sum, p) => sum + (p.index?.length ?? 0), 0);
  const shape = new T.BufferGeometry();
  for (const [name, each] of Object.entries(kinds)) {
    const all = new Float32Array(points * each);
    let at = 0;
    for (const { lists } of pieces) {
      all.set(lists[name], at);
      at += lists[name].length;
    }
    shape.setAttribute(name, new T.BufferAttribute(all, each));
  }
  if (pieces.some(({ index }) => index)) {
    const all = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
    let at = 0,
      from = 0;
    for (const { index, points } of pieces) {
      for (let i = 0; i < (index?.length ?? 0); i++) all[at + i] = index![i] + from;
      at += index?.length ?? 0;
      from += points;
    }
    shape.setIndex(new T.BufferAttribute(all, 1));
  }
  return shape;
}

/**
 * What was drawn around the last place and is still right around the next one, so that only what is
 * new there gets drawn. Things are known by their record, and by whatever else their drawing depends on.
 */
export function kept<V>() {
  let known = new Map<unknown, { how: unknown; value: V }>(),
    next: typeof known = new Map();
  return {
    find(key: unknown, how: unknown) {
      const one = known.get(key) ?? next.get(key);
      if (!one || one.how !== how) return;
      next.set(key, one);
      return one.value;
    },
    keep(key: unknown, how: unknown, value: V) {
      next.set(key, { how, value });
      return value;
    },
    /** Lets go of all that nobody asked for since the last time. */
    turn() {
      known = next;
      next = new Map();
    },
  };
}
