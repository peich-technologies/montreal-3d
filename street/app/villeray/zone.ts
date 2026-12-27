import { inside, type Point } from "./geo.ts";

/** A part of the city that is built in detail, and the closed line around it. */
export type Zone = { name: string; outline: Point[] };

/** The zone with what one may ask about a place. */
export function zoneOf({ name, outline }: Zone) {
  return {
    name,
    outline,
    /** Metres to the outline, below zero inside. */
    away(x: number, z: number) {
      let least = Infinity;
      outline.forEach(([ax, az], i) => {
        const [bx, bz] = outline[(i + 1) % outline.length];
        const ex = bx - ax,
          ez = bz - az;
        const t = Math.max(
          0,
          Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)),
        );
        least = Math.min(least, Math.hypot(ax + ex * t - x, az + ez * t - z));
      });
      return inside([x, z], [outline]) ? -least : least;
    },
  };
}
export type ZoneOutline = ReturnType<typeof zoneOf>;
/** The zone of the area. */
export let zone = zoneOf({ name: "", outline: [] });
/** Puts the zone of an area in the place of that of another. Without an outline it is the whole map. */
export function outlineHere(area: { name: string; size: Point }, drawn?: Zone) {
  zone = outlineOf(area, drawn);
}
/** The zone of an area as it was drawn, or else its whole map around `middle`. */
export function outlineOf({ name, size: [w, h] }: { name: string; size: Point }, drawn?: Zone, [x, z]: Point = [0, 0]) {
  const [u, v] = [w / 2, h / 2];
  return zoneOf(drawn ?? { name, outline: [[x - u, z - v], [x + u, z - v], [x + u, z + v], [x - u, z + v]] });
}

/** Whoever goes this far from the outline has really left, or really come. */
const settled = 45,
  // A longer step than this is a jump to another place.
  jump = 30;

/** Notices when someone crosses the outline of a zone. */
export function border(zone: Pick<ZoneOutline, "away">) {
  let last: { x: number; z: number; away: number } | undefined,
    strayed = Infinity;
  return {
    /** Where someone is now, or nothing while they look from above. */
    follow(x?: number, z?: number) {
      if (x === undefined || z === undefined) {
        last = undefined;
        return;
      }
      const before = last;
      if (before && before.x === x && before.z === z) return;
      const away = zone.away(x, z);
      last = { x, z, away };
      strayed = Math.max(strayed, Math.abs(away));
      if (!before || Math.hypot(x - before.x, z - before.z) > jump) return;
      if (away > 0 === before.away > 0) return;
      // Nobody needs to hear the same twice for turning around at the wall.
      const tell = strayed > settled;
      if (tell) strayed = 0;
      return { out: away > 0, tell };
    },
    /** Metres to the outline from where someone was last, below zero inside. */
    get away() {
      return last?.away;
    },
  };
}
