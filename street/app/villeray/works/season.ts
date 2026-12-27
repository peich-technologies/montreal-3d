import type { Surface } from "../roadworks";
import { breath } from "../breath.ts";
import { onGround } from "../stationPlan.ts";
import type { ZoneOutline } from "../zone.ts";
import { worksFor } from "./feed.ts";
import { aroundPosts, layout, type Worksite } from "./setup.ts";
import { sitesOf, type Named } from "./places.ts";
import type { Upright } from "../streetStands.ts";
import type { Listed } from "./records.ts";
import type { Area } from "../place.ts";
import type { Beyond } from "../beyond.ts";
import { zoneOf } from "../zone.ts";

export type SeasonWorks = {
  sites: Worksite[];
  /** Streets of the map that works on the next one close. */
  closed: number[];
  /** The day of the city's list, and whether it was read from the city just now. */
  date: string;
  live: boolean;
};
/** The works of the snowy or of the green streets, each set up in its own place. */
export async function worksOf(
  snowy: boolean,
  axes: Surface["axes"],
  names: readonly Named[],
  raised: (x: number, z: number) => boolean,
  area: Pick<Area, "base" | "origin" | "boroughs">,
  zone: Pick<ZoneOutline, "away">,
  signal: AbortSignal,
  /** Trees, lamps and whatever else stays where it is. */
  posts: readonly Upright[] = [],
  beyond: Pick<Beyond, "axes" | "names" | "zones" | "summer" | "winter"> = { axes: [], names: [], zones: [], summer: [], winter: [] },
): Promise<SeasonWorks> {
  const next = beyond.zones.map((outline) => zoneOf({ name: "", outline }));
  // A permit on a shared street has its point on either side of it.
  const within = (x: number, z: number) => {
    const away = zone.away(x, z);
    return away < 0 || (away < 150 && next.some((other) => other.away(x, z) < 0));
  };
  const kept = async (snowy: boolean): Promise<Listed> => {
    const file = await fetch(`${area.base}/place/${snowy ? "winter" : "summer"}.json`, { signal });
    const { date, permits }: Listed = file.ok ? await file.json() : { date: "", permits: [] };
    return { date, permits: [...permits, ...beyond[snowy ? "winter" : "summer"]] };
  };
  const { listed, live } = await worksFor(snowy, kept, area, within, signal);
  const turn = breath();
  await turn.take();
  const { sites, closed } = sitesOf(
    listed,
    axes,
    [...names, ...beyond.names],
    within,
    (x, z, room) => onGround(x, z, room, (s) => (snowy ? s.winter : s.summer)),
    raised,
    beyond.axes,
  );
  const placed: Worksite[] = [];
  for (const site of sites) {
    if (turn.due()) await turn.take();
    placed.push(aroundPosts(layout(site, [...axes, ...beyond.axes]), posts));
  }
  signal.throwIfAborted();
  return { sites: placed, closed, date: listed.date, live };
}
