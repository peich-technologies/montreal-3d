import { linkTo } from "./landing.ts";
import { areas, startOf, type Area } from "./place.ts";
import type { Point } from "./geo.ts";

export type StartingPoint = {
  area: Area;
  name: string;
  /** A place to take a car, in the common frame of the island. */
  seat: Point;
  image: string;
};

const [villeray, patrie] = areas;
const fontaine = areas.find((area) => area.slug === "le-plateau-mont-royal-1")!;
const mileEnd = areas.find((area) => area.slug === "le-plateau-mont-royal-2")!;
export const landmarks = [
  { area: villeray, name: "Église Sainte-Cécile", image: "cecile", seat: [292.73, 756.76] },
  { area: villeray, name: "Stade IGA", image: "stadium", seat: [-200.28, 1363.01] },
  { area: patrie, name: "Marché Jean-Talon", image: "market", seat: [526.08, 885.87] },
  { area: villeray, name: "Parc Jarry", image: "pond", seat: [-97.7, 1057.5] },
  { area: patrie, name: "Îlot Rosemont", image: "rose", seat: [1781.64, 1578.16] },
  { area: mileEnd, name: "Métro Mont-Royal", image: "metro-mont-royal", seat: startOf(mileEnd) },
  { area: fontaine, name: "La Banquise", image: "banquise", seat: startOf(fontaine) },
  { area: fontaine, name: "Parc La Fontaine", image: "la-fontaine", seat: [3886.28, 2273.81] },
  { area: mileEnd, name: "St-Viateur Bagel", image: "st-viateur", seat: [1542.94, 2468.14] },
] satisfies StartingPoint[];
export const startingPoints: StartingPoint[] = [
  { area: villeray, name: "Rue Saint-Denis", image: "saint-denis", seat: startOf(villeray) },
  { area: patrie, name: "Rue Beaubien Est", image: "beaubien", seat: startOf(patrie) },
  ...landmarks,
];

export const districts = [...new Set(startingPoints.map(({ area }) => area.name))];

export function startingAt(area: Area, search: string) {
  const image = new URLSearchParams(search).get("start");
  return landmarks.find((p) => p.area === area && p.image === image)
    ?? startingPoints.find((p) => p.area === area);
}

export function startLink(point: StartingPoint, href: string) {
  const url = new URL(linkTo(point.area, href));
  if (landmarks.includes(point)) url.searchParams.set("start", point.image);
  return url.href;
}
