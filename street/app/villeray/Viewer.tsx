"use client";
import { measureVisit } from "./visits";
import LanguageSwitch from "./LanguageSwitch";
import { useText } from "./language";
import Credits, { Project } from "./Credits";
import StartScreen from "./StartScreen";
import { startingAt, startLink, type StartingPoint } from "./startingPoints";
import { recall, takeSeat } from "./keepsake";
import contributors from "./contributors.json";
import {
  Fragment,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cornersOf } from "./corners";
import type { NamedStreet } from "./streetNames";
import { frontHeight, search, type Place, type Point } from "./geo";
import { frontDoor, linkTo } from "./landing";
import { areaOf, areas, plotOf, shown, startOf, type Area, type Whereabouts } from "./place";
import { unpacked } from "./unpacked";
import { gazeNow } from "./driving/gaze";
import Afoot from "./onfoot/Afoot";
import { isQuiet, setQuiet } from "./driving/quiet";
import { keptRadio, onRadio, turnRadio } from "./driving/radio/knob";
import { namesOf, type Part } from "./driving/faults";
import { start, type Helmed, type Scene } from "./scene";
import {
  evidenceLabel,
  loadTrial,
  trialStops,
  trialIndex,
  trialLink,
  type Trial,
} from "./trial";
import { arrow, separator, type Plate } from "./curb";
import {
  drawSign,
  plateDesign,
  plateHeight,
  plateUnits,
  plateWidth,
} from "./parkingSigns";
import { Clock, PausedHour, TimeOfDay } from "./TimeOfDay";
import { seasonalLink, seasons, seasonFrom, type Season } from "./seasons";
import s from "./map.module.css";

const CityMap = lazy(() => import("./chart/CityMap"));
const Radio = lazy(() => import("./driving/radio/Radio"));

const icons = {
  summer:
    "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  spring: "M12 21v-6C4 16 3 10 3 8c6 0 9 3 9 7 0-8 4-11 10-11-.6 6-3.7 9-10 9",
  autumn: "M5 18C-1 5 14 8 20 3c1 12-4 19-15 15ZM3 21l11-10",
  winter:
    "M12 2v20 M3.34 7l17.32 10 M3.34 17 20.66 7 M9 4l3 3 3-3 M9 20l3-3 3 3 M4 11l4-1-1-4 M17 18l-1-4 4-1 M4 13l4 1-1 4 M17 6l-1 4 4 1",

  search: "M21 21l-5-5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0",
  layers: "m2 8 10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5",
  close: "M6 6l12 12M6 18 18 6",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  arrow: "M4 12h16 M14 6l6 6-6 6",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  left: "M3 5v6h6 M3 11a9 9 0 1 1 2.5 7.3",
  right: "M21 5v6h-6 M21 11a9 9 0 1 0-2.5 7.3",
  car: "M3 17v-4l2.2-5.4A2 2 0 0 1 7 6.3h10a2 2 0 0 1 1.8 1.3L21 13v4z M3 13h18 M5 17v2 M19 17v2 M7 15h.5 M16.5 15h.5",
  streets: "M12 21s6-5.6 6-10.500a6 6 0 0 0-12 0C6 15.400 12 21 12 21z M14.200 10.400a2.200 2.200 0 1 1-4.400 0 2.200 2.200 0 0 1 4.400 0",
  map: "M9 4 3 6.5v13.5L9 17.500l6 2.5 6-2.500V4l-6 2.500z M9 4v13.5 M15 6.500V20",
  leave: "M14 4h5v16h-5 M4 12h10 M10 8l4 4-4 4",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z M15.5 9a4.2 4.2 0 0 1 0 6 M18 6.5a7.8 7.8 0 0 1 0 11",
  silent: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z M16 9.5l5 5 M21 9.5l-5 5",
  radio: "M4 9h16v10.5H4z M7 9l9.5-5 M17 14.2a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0 M7 12.5h2.5 M7 16h2.5",
  view: "M3 8.5h11v9H3z M14 11.5l7-3v9l-7-3",
  pause: "M8 5v14 M16 5v14",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6 M12 7v.5",
};
function Icon({ id }: { id: keyof typeof icons }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={icons[id]} />
    </svg>
  );
}
function Panel({ plate }: { plate: Plate }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) drawSign(ctx, plate);
  }, [plate]);
  const height =
    (plateHeight(plateDesign(plate.text)) / plateWidth) * plateUnits;
  return (
    <div className={s.plate}>
      <canvas ref={ref} width={plateUnits} height={height} aria-hidden />
      <div>
        <small>
          {plate.code} {arrow(plate.arrow)}
        </small>
        <div lang="fr">
          {plate.text
            .replace(/^\\P\s*/, "Stationnement interdit · ")
            .replace(/^\\A\s*/, "Arrêt interdit · ")}
        </div>
      </div>
    </div>
  );
}
function BikeKey() {
  const t = useText();
  return (
    <div className={s.bikeKey}>
      <i />
      {t("Piste ou sentier", "Track or path")}
      <i />
      {t("Bande", "Painted")}
      <i />
      {t("Partagée", "Shared")}
    </div>
  );
}
/** Turns the sound off and on again. N does the same. */
function Hush() {
  const t = useText();
  const [quiet, hush] = useState(isQuiet);
  const flip = () => {
    setQuiet(!isQuiet());
    hush(isQuiet());
  };
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "n" || e.repeat || e.metaKey || e.ctrlKey) return;
      if (!(e.target as HTMLElement).closest?.("input,select,textarea")) flip();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
  const name = quiet ? t("Activer le son", "Sound on") : t("Couper le son", "Sound off");
  return (
    <button
      aria-label={name}
      title={name + " (N)"}
      onClick={(e) => {
        // The space bar is the handbrake.
        e.currentTarget.blur();
        flip();
      }}
    >
      <Icon id={quiet ? "silent" : "sound"} />
    </button>
  );
}
const signs = {
  cross: "M8.3 8.3l7.4 7.4M15.7 8.3l-7.4 7.4",
  circle: "M16.4 12a4.4 4.4 0 1 1-8.8 0 4.4 4.4 0 0 1 8.8 0",
  triangle: "M12 7l4.7 8.3H7.3z",
  square: "M8 8h8v8H8z",
  options: "M8 9h8M8 12h8M8 15h8",
};
/** A button of a controller, with the sign it carries there. */
function Button({ on, sign }: { on: Helmed["device"]; sign: string }) {
  const t = useText();
  const [name, there] = {
    door: ["triangle", "Y"],
    go: ["cross", "A"],
    leave: ["circle", "B"],
    jump: ["square", "X"],
    pause: ["options", "Menu"],
    map: ["touchpad", t("Affichage", "View")],
    brake: ["L2", "LT"],
    gas: ["R2", "RT"],
    view: ["R1", "RB"],
    back: ["L1", "LB"],
    radio: ["◂", "◂"],
    horn: ["L3", "LS"],
    behind: ["R3", "RS"],
  }[sign]!;
  if (on !== "playstation") return <kbd>{there}</kbd>;
  if (!(name in signs)) return <kbd>{name === "touchpad" ? t("Pavé tactile", name) : name}</kbd>;
  return (
    <kbd className={s.sign}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        role="img"
        aria-label={t({ cross: "Croix", circle: "Cercle", triangle: "Triangle", square: "Carré", options: "Options" }[name], name)}
      >
        <circle cx="12" cy="12" r="10.6" strokeWidth="1.2" opacity=".55" />
        <path d={signs[name as keyof typeof signs]} />
      </svg>
    </kbd>
  );
}
/** The still streets, with what each key or button does. */
function Pause({
  scene,
  device,
  gaze,
  hurt,
  canvas,
  afoot = false,
}: {
  scene: Scene;
  canvas: RefObject<HTMLCanvasElement | null>;
  device: Helmed["device"];
  gaze: Helmed["gaze"];
  hurt: boolean;
  afoot?: boolean;
}) {
  const t = useText();
  const held = device !== "keys";
  const deeds: [deed: string, keys: string[], sign: string][] = [
    [t("Accélérer", "Accelerate"), ["W"], "gas"],
    [t("Freiner et reculer", "Brake and reverse"), ["S"], "brake"],
    [t("Tourner", "Steer"), ["A", "D"], "left stick"],
    [t("Regarder autour", "Look around"), [t("Glisser", "Drag")], "right stick"],
    [t("Frein à main", "Handbrake"), [t("Espace", "Space")], "go"],
    [t("Changer de caméra", "Change camera"), ["V"], "view"],
    [t("Regarder derrière", "Look back"), ["C"], "behind"],
    [t("Klaxon", "Horn"), ["H"], "horn"],
    [t("Maintenir pour la radio", "Hold for the radio"), ["Q"], "radio"],
    [t("Carte de la ville", "City map"), ["M"], "map"],
    [t("Monter ou sortir", "Get in or out"), ["E"], "door"],
  ];
  /** What the same hands do on foot. */
  const strides: typeof deeds = [
    [t("Marcher et courir", "Walk and run"), ["W", "A", "S", "D"], "left stick"],
    [t("Regarder autour", "Look around"), [t("Glisser", "Drag")], "right stick"],
    [t("Sprinter", "Sprint"), [t("Maj", "Shift")], "go"],
    [t("Sauter", "Jump"), [t("Espace", "Space")], "jump"],
    [t("Changer de caméra", "Change camera"), ["V"], "view"],
    [t("Carte de la ville", "City map"), ["M"], "map"],
    [t("Monter ou descendre (auto, vélo)", "Get into a car, or on and off a bike"), ["E"], "door"],
  ];
  const paces: [Helmed["gaze"]["speed"], string][] = [
    ["slow", t("Lente", "Slow")],
    ["normal", t("Normale", "Normal")],
    ["fast", t("Rapide", "Fast")],
  ];
  return (
    <div className={s.pause} role="dialog" aria-label={t("En pause", "Paused")}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <h2>{t("En pause", "Paused")}</h2>
        <LanguageSwitch />
      </div>
      <dl>
        {(afoot ? strides : deeds).map(([deed, keys, sign]) => (
          <div key={sign} className={s.deed}>
            <dt>{deed}</dt>
            <dd>
              {!held ? (
                keys.map((k) => <kbd key={k}>{k}</kbd>)
              ) : sign.includes(" ") ? (
                t(sign === "left stick" ? "Levier gauche" : "Levier droit", sign[0].toUpperCase() + sign.slice(1))
              ) : (
                <Button on={device} sign={sign} />
              )}
            </dd>
          </div>
        ))}
        <div>
          <dt>
            {t("Rotation", "Look speed")} {held && <kbd aria-label={t("Flèches gauche et droite", "Left and right arrows")}>◂ ▸</kbd>}
          </dt>
          <dd className={s.paces} role="group" aria-label={t("Rotation", "Look speed")}>
            {paces.map(([speed, name]) => (
              <button
                key={speed}
                aria-pressed={gaze.speed === speed}
                onClick={() => scene.gaze({ speed })}
              >
                {name}
              </button>
            ))}
          </dd>
        </div>
        <div>
          <dt>
            {t("Inverser l’axe vertical", "Invert up and down")} {held && <kbd aria-label={t("Flèches haut et bas", "Up and down arrows")}>▴ ▾</kbd>}
          </dt>
          <dd className={s.paces}>
            <button
              role="switch"
              aria-label={t("Inverser l’axe vertical", "Invert up and down")}
              aria-checked={gaze.flipped}
              onClick={() => scene.gaze({ flipped: !gaze.flipped })}
            >
              {gaze.flipped ? t("Oui", "On") : t("Non", "Off")}
            </button>
          </dd>
        </div>
        <PausedHour
          canvas={canvas}
          scene={scene}
          sides={
            held ? (
              <>
                <Button on={device} sign="brake" />
                <Button on={device} sign="gas" />
              </>
            ) : (
              <kbd>T</kbd>
            )
          }
          middle={held && <Button on={device} sign="back" />}
        />
      </dl>
      <div className={s.choices}>
        <button autoFocus onClick={() => scene.pause(false)}>
          {held && <Button on={device} sign="go" />} {afoot ? t("Continuer", "Go on") : t("Reprendre", "Drive on")}
        </button>
        <button onClick={() => scene?.rise()}>
          {held && <Button on={device} sign="leave" />} {t("Voir la carte", "To the map")}
        </button>
        {hurt && (
          <button onClick={() => scene.repair()}>
            {held && <Button on={device} sign="view" />} {t("Réparer la voiture", "Repair the car")}
          </button>
        )}
      </div>
    </div>
  );
}
/** A small car from above with its hurt parts. */
const parts: Record<Part, string> = {
  engine: "moteur",
  steering: "direction",
  gearbox: "boîte de vitesses",
  brakes: "freins",
  "front left wheel": "roue avant gauche",
  "front right wheel": "roue avant droite",
  "rear left wheel": "roue arrière gauche",
  "rear right wheel": "roue arrière droite",
};
function Damage({ sign }: { sign: number }) {
  const t = useText();
  const hurt = namesOf(sign),
    how = (part: Part) => ({ "data-bad": hurt.find((h) => h.part === part)?.bad ?? 0 });
  return (
    <svg
      className={s.damage}
      viewBox="0 0 22 34"
      role="img"
      aria-label={t(
        `Dommages, ${hurt.map(({ part, bad }) => `${parts[part]} (${bad > 1 ? "hors service" : "dommages partiels"})`).join(", ")}`,
        `Damage: ${hurt.map(({ part, bad }) => `${part} ${bad > 1 ? "broken" : "hurt"}`).join(", ")}`,
      )}
    >
      <path d="M6.5 5.5Q7 2 11 2t4.5 3.5L16 11v18q0 3-5 3t-5-3V11Z" />
      <path d="M8 25.500h6M7.5 14.500q3.5-1.8 7 0" />
      <rect {...how("engine")} x="7.8" y="4.2" width="6.4" height="6.2" rx="1.6" />
      <path {...how("steering")} d="M3.5 7.800h3M15.5 7.800h3" />
      <path {...how("gearbox")} d="M11 16.500v7" />
      <path {...how("brakes")} d="M3.5 26h3M15.5 26h3" />
      <rect {...how("front left wheel")} x="1" y="5" width="3.2" height="6.6" rx="1.3" />
      <rect {...how("front right wheel")} x="17.8" y="5" width="3.2" height="6.6" rx="1.3" />
      <rect {...how("rear left wheel")} x="1" y="22.8" width="3.2" height="6.6" rx="1.3" />
      <rect {...how("rear right wheel")} x="17.8" y="22.8" width="3.2" height="6.6" rx="1.3" />
    </svg>
  );
}
/** What someone can still do in a car that will never run again. */
function Dead({ scene, device }: { scene: Scene; device: Helmed["device"] }) {
  const t = useText();
  const held = device !== "keys";
  return (
    <div className={s.dead} role="status">
      <strong>{t("Le moteur est en panne", "The engine is dead")}</strong>
      <button onClick={() => scene.door()}>
        {held ? <Button on={device} sign="door" /> : <kbd>E</kbd>} {t("Prendre une autre voiture", "Take another car")}
      </button>
      <button onClick={() => scene.repair()}>
        {held ? <Button on={device} sign="pause" /> : <kbd>P</kbd>} {t("Réparer la voiture", "Repair it")}
      </button>
    </div>
  );
}
/** The controls of a car: a pad for one thumb, pedals for the other, or a reminder of the keys. */
function Wheel({
  scene,
  helmed: { device, paused, charted, silent, gaze, hurt, dead },
  canvas,
  children,
}: {
  scene?: Scene;
  canvas: RefObject<HTMLCanvasElement | null>;
  helmed: Helmed;
  children: ReactNode;
}) {
  const t = useText();
  const start = useRef(0);
  const [turn, setTurn] = useState(0);
  // What is held before the car is there counts as soon as it is.
  const early = useRef({ keys: new Set<"w" | "s" | " " | "h">(), turn: 0 });
  useEffect(() => {
    for (const key of early.current.keys) scene?.hold(key, true);
    if (early.current.turn) scene?.steer(-early.current.turn);
  }, [scene]);
  const steer = (to: number) => {
    const turned = (early.current.turn = Math.max(-1, Math.min(1, to)));
    setTurn(turned);
    // The wheel turns to the left for a thumb that goes left, and finely near the middle.
    scene?.steer(-turned * (0.45 + 0.55 * Math.abs(turned)));
  };
  const hold = (key: "w" | "s" | " " | "h", on: boolean) => {
    if (on) early.current.keys.add(key);
    else early.current.keys.delete(key);
    scene?.hold(key, on);
  };
  const pedal = (key: "w" | "s" | " " | "h") => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      hold(key, true);
    },
    onLostPointerCapture: () => hold(key, false),
    onPointerCancel: () => hold(key, false),
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  });
  const held = device !== "keys";
  return (
    <>
      <div className={s.dash} data-pad={held}>
        {children}
      </div>
      {charted ? null : scene && paused ? (
        <Pause scene={scene} device={device} gaze={gaze} hurt={hurt} canvas={canvas} />
      ) : (
        <>
          <p className={s.keys} key={device} data-pad={held}>
            {held ? (
              <>
                <span>
                  <Button on={device} sign="brake" />
                  <Button on={device} sign="gas" /> {t("conduire", "drive")}
                </span>
                <span>
                  <Button on={device} sign="go" /> {t("frein à main", "handbrake")}
                </span>
                <span>
                  <Button on={device} sign="view" /> {t("caméra", "camera")}
                </span>
                <span>
                  <Button on={device} sign="radio" /> radio
                </span>
                <span>
                  <Button on={device} sign="map" /> {t("carte", "map")}
                </span>
                <span>
                  <Button on={device} sign="door" /> {t("sortir", "get out")}
                </span>
              </>
            ) : (
              <>
                <kbd>W</kbd>
                <kbd>A</kbd>
                <kbd>S</kbd>
                <kbd>D</kbd> {t("conduire", "drive")} <kbd>{t("Espace", "Space")}</kbd> {t("frein à main", "handbrake")} <kbd>V</kbd>{" "}
                {t("caméra", "camera")} <kbd>H</kbd> {t("klaxon", "horn")} <kbd>Q</kbd> radio <kbd>M</kbd> {t("carte", "map")} <kbd>E</kbd> {t("sortir", "get out")}
              </>
            )}
          </p>
          {scene && dead && <Dead scene={scene} device={device} />}
          {silent && (
            <p className={s.silent} role="status">
              {t("Touchez l’écran ou appuyez sur une touche pour entendre la voiture", "Tap the screen or press a key to hear the car")}
            </p>
          )}
        </>
      )}
      {!held && !paused && (
        <>
          <div
            className={s.pad}
            aria-label={t("Direction", "Steering")}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              start.current = e.clientX;
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                steer((e.clientX - start.current) / 52);
            }}
            onLostPointerCapture={() => steer(0)}
            onPointerCancel={() => steer(0)}
          >
            <i style={{ transform: `translateX(${turn * 44}px)` }} />
          </div>
          <div className={s.pedals}>
            <button aria-label={t("Frein à main", "Handbrake")} {...pedal(" ")}>
              {t("Déraper", "Drift")}
            </button>
            <button aria-label={t("Klaxon", "Horn")} {...pedal("h")}>
              {t("Klaxon", "Horn")}
            </button>
            <button aria-label={t("Freiner et reculer", "Brake and reverse")} {...pedal("s")}>
              {t("Frein", "Brake")}
            </button>
            <button aria-label={t("Accélérer", "Accelerate")} {...pedal("w")}>
              {t("Gaz", "Gas")}
            </button>
          </div>
        </>
      )}
    </>
  );
}
const descriptions: Record<string, [string, string]> = {
  protected: ["Piste cyclable sur rue", "On-street cycle track"],
  painted: ["Bande cyclable", "Painted bike lane"],
  offroad: ["Piste en site propre", "Off-road path"],
  shared: ["Chaussée partagée", "Shared street"],
  velorue: ["Vélorue", "Vélorue"],
};
const seasonNames: Record<Season, string> = {
  spring: "printemps",
  summer: "été",
  autumn: "automne",
  winter: "hiver",
};
const buildingUses: Record<string, string> = {
  residential: "résidentiel",
  commercial: "commercial",
  industrial: "industriel",
  public: "public",
  other: "autre",
};
/** The streets of an area, for whoever looks for one from elsewhere. */
type Abroad = { area: Area; streets: NamedStreet[] };
export default function Viewer() {
  useEffect(measureVisit, []);
  const t = useText();
  const seasonName = (key: Season) => t(seasonNames[key], key);
  const decimal = (value: number) => value.toFixed(1).replace(".", t(",", "."));
  const canvas = useRef<HTMLCanvasElement>(null),
    lettering = useRef<HTMLCanvasElement>(null);
  const pin = useRef<HTMLSpanElement>(null);
  const [departure, markDeparture] = useState<"visible" | "outside" | "none">("none");
  const compass = useRef<SVGSVGElement>(null);
  const [tour, setTour] = useState<{
    trial?: Trial;
    places: Place[];
    index: number;
    city: boolean;
  }>();
  const [season, setSeason] = useState<Season>("summer");
  // What someone hears on the way, for a few seconds. The number tells one from the next.
  const [notice, tell] = useState<[words: string, count: number]>();
  const [review, reviewing] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [flat, setFlat] = useState(false);
  const [scene, set] = useState<Scene>(),
    [panel, show] = useState(""),
    [query, write] = useState("");
  const [selection, pick] = useState<Place | null>(null),
    [walking, walk] = useState(false),
    [error, fail] = useState(false);
  const [driving, drive] = useState(false);
  // Once someone has driven, the streets are heard on foot as well.
  const [played, play] = useState(false);
  // The radio is only fetched for whoever turns it on, or left it on.
  const [tuned, tune] = useState(false);
  useEffect(() => {
    if (keptRadio()?.on) tune(true);
    return onRadio(() => tune(true));
  }, []);
  const dash = useRef<HTMLOutputElement>(null);
  const [helmed, setHelmed] = useState<Helmed>({
    device: "keys",
    paused: false,
    hurt: false,
    sign: 0,
    dead: false,
    silent: false,
    gaze: gazeNow(),
    charted: false,
    afoot: false,
    offered: "",
    riding: false,
  });
  // Whether someone plays, at the wheel or on foot.
  const playing = driving || helmed.afoot;
  const noCar = !walking && departure === "none";
  const driveLabel = noCar ? t("Aucune voiture à proximité", "No cars nearby") : t("Conduire", "Drive");
  const [bikes, ride] = useState(false),
    [parking, park] = useState(true),
    [markings, mark] = useState(true);
  const [retail, shops] = useState(true);
  const [green, trees] = useState(true);
  // Each loss of the graphics chip starts the view over, on a canvas of its own.
  const [attempt, startOver] = useState(0);
  const losses = useRef(0);
  // The area someone is in, and those that stand on the page.
  const [area, settleIn] = useState(areas[0]);
  // What the place is called where they are, which may be a borough around the areas.
  const [here, call] = useState(areas[0].name);
  const [there, stand] = useState<readonly Area[]>([]);
  const [abroad, lookAbroad] = useState<Abroad[]>([]);
  // Whether the streets of the rest of the city can be searched.
  const [, learnt] = useState(false);
  const [covered, cover] = useState(true);
  const [step, progress] = useState(0);
  const [menu, offer] = useState(false);
  const [destination, showDestination] = useState<StartingPoint>();
  const chooseStart = (point: StartingPoint) => {
    if (point === destination && !error) return;
    // Each location owns its graphics context, workers and in-flight texture uploads.
    progress(0);
    location.replace(startLink(point, location.href));
  };
  // Where the car stood when the graphics chip was lost.
  const seat = useRef<Point>(undefined);
  const chosen = useRef({ bikes, parking, markings, retail, green });
  chosen.current = { bikes, parking, markings, retail, green };
  useEffect(() => {
    const controller = new AbortController(),
      { signal } = controller;
    const params = new URLSearchParams(location.search);
    const root = document.documentElement;
    const kept = attempt || root.dataset.opening === "kept" ? recall(sessionStorage) : undefined;
    // A view that was kept may be one of another area.
    const resumed = kept && areaOf(new URL(kept.address, location.href).search) === areaOf(location.search) ? kept : undefined;
    const here = areaOf(location.search);
    settleIn(here);
    call(here.name);
    delete root.dataset.elsewhere;
    // Next writes the title of the page itself, now or a little later.
    const entitle = (place: Pick<Area, "name"> = here) => {
      if (place.name !== areas[0].name || attempt || place !== here) document.title = `Montréal 3D · ${place.name}`;
    };
    entitle();
    const point = startingAt(here, location.search);
    showDestination(point);
    takeSeat(sessionStorage);
    const waiting = seat.current ?? resumed?.seat ?? (!resumed && frontDoor(location) ? point?.seat ?? startOf(here) : undefined);
    seat.current = undefined;
    drive(Boolean(waiting));
    setSeason(resumed?.season ?? seasonFrom(params.get("season")));
    const choosing = Boolean(waiting && !attempt && !resumed);
    progress(0);
    offer(choosing);
    const uncover = () => {
      if (!choosing) cover(false);
    };
    canvas.current!.addEventListener("whole", () => entitle(), { once: true, signal });
    canvas.current!.addEventListener(
      "place",
      (e) => {
        const { detail } = e as CustomEvent<Whereabouts>;
        call(detail.name);
        entitle(detail);
        settleIn(detail.area);
        if (areaOf(location.search) !== detail.area) history.replaceState(history.state, "", linkTo(detail.area, location.href));
      },
      { signal },
    );
    canvas.current!.addEventListener("whole", () => {
      progress(8);
      uncover();
    }, { once: true, signal });
    canvas.current!.addEventListener(
      "helm",
      (e) => {
        const { detail } = e as CustomEvent<Helmed>;
        setHelmed(detail);
        if (detail.device !== "keys") uncover();
      },
      { signal },
    );
    canvas.current!.addEventListener(
      "notice",
      (e) => tell((last) => [(e as CustomEvent<string>).detail, (last?.[1] ?? 0) + 1]),
      { signal },
    );
    const lost = (at?: Point) => {
      seat.current = at;
      const again = () => {
        if (document.visibilityState === "hidden") return;
        document.removeEventListener("visibilitychange", again);
        if (signal.aborted) return;
        if (++losses.current > 4) return fail(true);
        set(undefined);
        startOver(attempt + 1);
      };
      root.dataset.opening = recall(sessionStorage) ? "kept" : "linked";
      cover(true);
      document.addEventListener("visibilitychange", again, { signal });
      again();
    };
    const city = params.get("model") !== "base";
    loadTrial(controller.signal)
      .then(async (trial) => {
        const api = await start(
          here,
          canvas.current!,
          lettering.current!,
          (p) => {
            show("");
            pick(p);
          },
          (a, flat, street, going, start) => {
            if (!street && pin.current) {
              markDeparture(!start ? "none" : start.screen ? "visible" : "outside");
              if (start?.screen) {
                const [left, top] = start.screen;
                pin.current.dataset.departure = [start.x, start.z].join();
                pin.current.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`;
              }
            }
            if (compass.current)
              compass.current.style.transform = "rotate(" + a + "rad)";
            setFlat(flat);
            walk(street);
            drive(going !== undefined);
            if (going !== undefined) play(true);
            else if (!street) play(false);
            if (!going || !dash.current) return;
            const { pace, gear, revs } = going;
            const [bar, speed, , cog] = dash.current.children;
            speed.textContent = String(Math.round(Math.abs(pace) * 3.6));
            cog.textContent = gear < 0 ? "R" : String(gear);
            (bar as HTMLElement).style.setProperty(
              "--revs",
              Math.min(1, revs).toFixed(3),
            );
          },
          controller.signal,
          trial?.observations,
          city,
          lost,
          resumed,
          waiting,
          { menu: choosing, progress },
        );
        if (!controller.signal.aborted) {
          // Only a visit of the façades keeps its stops: they hold on to the area they stand in.
          const visiting = !!trial || params.has("facades");
          const places = visiting ? trialStops(api.rows, trial?.examples ?? api.drawings) : [];
          if (places.length) {
            const index = trialIndex(params, places.length);
            setTour({ trial, places, index, city });
            if (!api.inspect(places[index]))
              throw Error("No comparison stop");
            reviewing(true);
          }
          if (attempt) {
            const { bikes, parking, markings, retail, green } = chosen.current;
            api.toggleBikes(bikes);
            if (!parking) api.toggleSigns(false);
            if (!markings) api.toggleMarkings(false);
            if (!retail) api.toggleShops(false);
            if (!green) api.canopy(false);
          } else ride(api.bikeView);
          set(api);
          if (choosing) canvas.current!.addEventListener("depart", () => {
            if (document.querySelector("dialog[open]")) return;
            api.depart("drive");
            cover(false);
          }, { signal });
          stand(api.areas);
          canvas.current!.addEventListener("parts", () => stand(api.areas), { signal });
          walk(!!places.length || api.startedWalking);
          for (const act of ["pointerdown", "wheel", "keydown"])
            window.addEventListener(act, uncover, { once: true, passive: true, signal });
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          console.error(e);
          controller.abort();
          fail(true);
        }
      });
    return () => controller.abort();
  }, [attempt]);
  const toggle = (name: string) => {
    show(panel === name ? "" : name);
    pick(null);
    write("");
  };
  const compare = (city: boolean, step?: number) => {
    if (!scene || !tour) return;
    const index =
      (tour.index + (step ?? 0) + tour.places.length) % tour.places.length;
    scene.municipal(city);
    if (step !== undefined) {
      scene.inspect(tour.places[index]);
      reviewing(true);
      walk(true);
      pick(null);
      show("");
    }
    setTour({ ...tour, index, city });
    history.replaceState(
      history.state,
      "",
      trialLink(
        tour.trial
          ? location.href
          : seasonalLink(
              location.origin + location.pathname + "?facades=1",
              season,
            ).href,
        index,
        city,
      ),
    );
  };
  const current = tour?.places[tour.index];
  const observed = tour?.trial?.observations.find(
    (row) => row.address === current?.name,
  )?.openings.length;
  const imageId = current && tour?.trial?.sources[current.name];
  const jump = (p: Place) => {
    reviewing(false);
    if (p.shop && !retail) {
      shops(true);
      scene?.toggleShops(true);
    }
    scene?.go(p);
    walk(false);
    show("");
    write("");
  };
  const endTour = () => {
    reviewing(false);
    if (!tour || tour.trial) return;
    scene?.municipal(true);
    setTour({ ...tour, city: true });
    history.replaceState(
      history.state,
      "",
      seasonalLink(location.origin + location.pathname, season),
    );
  };
  useEffect(() => {
    if (review && !walking) endTour();
  }, [walking]);
  const shop = selection?.shop,
    tree = selection?.tree,
    route = selection?.route,
    roof = selection?.roof,
    face = selection?.face;
  const buildingUse = face?.use || roof?.use || "";
  const explore = scene?.explore ?? [];
  const results = query.trim()
    ? [...(scene?.corners(query) ?? []), ...search(scene?.rows ?? [], query)]
    : [...explore, ...(scene?.samples ?? [])];
  // Houses and corners of the other areas. Their streets are found with all others of the island.
  const [, number = "", wanted = ""] = query.trim().match(/^(\d+\S*\s+)?(.*)$/) ?? [];
  const elsewhere =
    wanted.length > 2
      ? abroad.filter(({ area }) => !there.includes(area)).flatMap(({ area, streets }) =>
          [
            ...cornersOf(streets, query).map(({ name }) => ({ area, name })),
            ...(number ? search(streets, wanted).map(({ name }) => ({ area, name: number + name })) : []),
          ].slice(0, 4),
        )
      : [];
  useEffect(() => {
    if (panel !== "search" || abroad.length) return;
    const others = shown.filter((a) => !there.includes(a)).map(async (other): Promise<Abroad[]> => {
      const file = await fetch(plotOf(other).base + "/district/streets.bin");
      if (!file.ok) return [];
      const { names }: { names: Abroad["streets"] } = await unpacked(file);
      return [{ area: other, streets: names }];
    });
    Promise.allSettled(others).then((found) =>
      lookAbroad(found.flatMap((f) => (f.status === "fulfilled" ? f.value : []))),
    );
  }, [panel, there]);
  useEffect(() => {
    if (panel === "search") scene?.learnStreets().then(() => learnt(true), () => {});
  }, [panel, scene]);
  const beyond = query.trim() ? (scene?.soughtBeyond(query) ?? []) : [];
  // The street that was asked for comes before the shops on it.
  const streets = beyond.filter(({ asked }) => asked).slice(0, 4),
    others = beyond.filter((place) => !streets.includes(place));
  const placed = (found: typeof beyond) =>
    found.map((p) => (
      <button key={p.where + p.name} className={s.result} onClick={() => jump(p)}>
        <span>
          {p.name} <small>{p.where}</small>
        </span>
        <Icon id="arrow" />
      </button>
    ));
  /** Goes to an address in another area. */
  const travel = (to: Area, name: string) => {
    const url = new URL(linkTo(to, location.href));
    url.searchParams.set("q", name);
    history.pushState(null, "", url);
    void scene?.travel(to, name);
    show("");
    write("");
  };
  const controls = (
    <>
      <button
        title={t("Changer de caméra (V)", "Change camera (V)")}
        aria-label={t("Changer de caméra", "Change camera")}
        disabled={!scene}
        onClick={(e) => {
          e.currentTarget.blur();
          scene?.changeView();
        }}
      >
        <Icon id="view" />
      </button>
      {/* A finger has no key for it, and finds the map behind it. */}
      <button
        className={s.halt}
        aria-label="Pause"
        disabled={!scene}
        onClick={() => scene?.pause(true)}
      >
        <Icon id="pause" />
        <span>Pause</span>
      </button>
      <button
        className={s.above}
        title={t("Voir le quartier d’en haut", "See the neighbourhood from above")}
        aria-label={t("Carte", "Map")}
        disabled={!scene}
        onClick={() => {
          pick(null);
          show("");
          scene?.rise();
        }}
      >
        <Icon id="map" />
        <span>{t("Carte", "Map")}</span>
      </button>
    </>
  );
  return (
    <>
    <div
      inert={covered || error}
      className={s.map}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setPhoto(false);
          show("");
          pick(null);
        }
      }}
    >
      <canvas key={attempt} ref={canvas} aria-label={t(`Carte 3D de ${area.name}`, `${area.name} 3D map`)} />
      <canvas ref={lettering} className={s.lettering} aria-hidden />
      <span
        id="drive-pin"
        ref={pin}
        className={s.departure}
        hidden={!scene || playing || review || walking || departure !== "visible"}
      >
        <Icon id="car" />
        {t("Départ", "Start")}
      </span>
      <div className={s.brand}>
        <svg width="39" height="36" viewBox="0 0 39 36" aria-hidden>
          <path
            fill="#b95330"
            d="M1 15 17 5v8L1 23zm20-5 10-6 7 4-17 11zM1 26l16-10v9L1 35zm20-4 17-11v9L21 31z"
          />
        </svg>
        <div>
          <h1>Montréal 3D</h1>
          <small data-long={here.length > 10 || undefined}>
            <span className={s.here}>{here}</span> <Clock canvas={canvas} scene={scene} />
          </small>
        </div>
      </div>
      <div className={s.tools}>
        <button
          aria-label={t("Rechercher une adresse", "Search addresses")}
          aria-expanded={panel === "search"}
          onClick={() => toggle("search")}
        >
          <Icon id="search" />
          <span>{t("Chercher", "Search")}</span>
        </button>
        <label className={s.season} data-season={season} title={t("Changer de saison", "Change season")}>
          <Icon id={season} />
          <span>{seasonName(season)}</span>
          <Icon id="down" />
          <select
            aria-label={t("Saison", "Season")}
            disabled={!scene}
            value={season}
            onChange={(event) => {
              const next = seasonFrom(event.currentTarget.value);
              scene?.setSeason(next);
              setSeason(next);
              history.replaceState(
                history.state,
                "",
                seasonalLink(location.href, next),
              );
            }}
          >
            {seasons.map((key) => (
              <option key={key} value={key}>
                {seasonName(key)[0].toUpperCase() + seasonName(key).slice(1)}
              </option>
            ))}
          </select>
        </label>
        <button
          aria-label={t("Couches de la carte", "Map layers")}
          aria-expanded={panel === "layers"}
          onClick={() => toggle("layers")}
        >
          <Icon id="layers" />
        </button>
        <button
          aria-label={t("À propos du modèle", "About the model")}
          aria-expanded={panel === "about"}
          onClick={() => toggle("about")}
        >
          <Icon id="info" />
        </button>
      </div>
      {notice && walking && (
        <p
          key={notice[1]}
          className={s.notice}
          role="status"
          onAnimationEnd={() => tell(undefined)}
        >
          {notice[0]}
        </p>
      )}
      {tour && current && review && !panel && !selection && (
        <div className={s.review} aria-label={t("Visite des façades", "Façade tour")}>
          <button
            aria-label={t("Façade précédente", "Previous façade")}
            onClick={() => compare(tour.city, -1)}
          >
            <Icon id="arrow" />
          </button>
          <button
            className={s.stop}
            title={t("Recentrer sur cette façade", "Recenter on this façade")}
            onClick={() => compare(tour.city, 0)}
          >
            <small>
              {tour.index + 1} / {tour.places.length} ·{" "}
              {!tour.trial && tour.city
                ? t("Ébauche", "Draft")
                : evidenceLabel(
                    tour.city,
                    !!observed,
                    scene?.inferred(current) ?? 0,
                  )}
            </small>
            <b aria-live="polite">{current.name}</b>
          </button>
          <button
            aria-label={t("Façade suivante", "Next façade")}
            onClick={() => compare(tour.city, 1)}
          >
            <Icon id="arrow" />
          </button>
          <button aria-label={t("Quitter la visite", "Exit tour")} onClick={endTour}>
            <Icon id="close" />
          </button>
        </div>
      )}
      {panel && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label={t("Fermer", "Close")}
            onClick={() => show("")}
          >
            <Icon id="close" />
          </button>
          {panel === "search" ? (
            <>
              <input
                aria-label={t("Commerce, adresse ou parc", "Business, street address or park")}
                placeholder={t("Adresse, coin de rue, lieu", "Address, corner, shop or park")}
                autoFocus
                value={query}
                onChange={(e) => write(e.target.value)}
                onKeyDown={(e) => {
                  const first = streets[0] ?? results[0] ?? (elsewhere.length ? undefined : others[0]);
                  if (e.key === "Enter" && first) jump(first);
                }}
              />
              <small>{query ? t("Résultats", "Matches") : t("Lieux à découvrir", "Places to explore")}</small>
              {placed(streets)}
              {results.map((p, i) => (
                <div key={i}>
                  {!query && i === explore.length && (
                    <small className={s.samples}>
                      {t("Devantures avec photos de référence", "Storefronts with photo references")}
                    </small>
                  )}
                  <button className={s.result} key={i} onClick={() => jump(p)}>
                    {!query.trim() && p.shop ? p.shop.name : p.name}
                    <Icon id="arrow" />
                  </button>
                </div>
              ))}
              {elsewhere.map(({ area, name }) => (
                <button key={area.slug + name} className={s.result} onClick={() => travel(area, name)}>
                  <span>
                    {name} <small>{area.name}</small>
                  </span>
                  <Icon id="arrow" />
                </button>
              ))}
              {placed(others)}
              {!results.length && !elsewhere.length && !beyond.length && (
                <p>{t("Essayez le nom de la rue ou le numéro seul.", "Try just the street name or civic number.")}</p>
              )}
            </>
          ) : panel === "layers" ? (
            <>
              <h2>{t("Couches de la carte", "Map layers")}</h2>
              {scene && <TimeOfDay canvas={canvas} scene={scene} />}
              {tour?.trial && (
                <button
                  className={s.nearest}
                  onClick={() => compare(tour.city, 0)}
                >
                  {t("Reprendre l’étude des façades", "Resume façade study")} <Icon id="arrow" />
                </button>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={retail}
                  onChange={() => {
                    shops(!retail);
                    scene?.toggleShops(!retail);
                  }}
                />
                {t("Enseignes", "Storefront signs")} · {scene?.shopCount}
              </label>
              {retail && (
                <button
                  className={s.nearest}
                  onClick={() => {
                    scene?.nearestShop();
                    walk(false);
                  }}
                >
                  {t("Devanture la plus proche", "Nearest storefront")} <Icon id="arrow" />
                </button>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={bikes}
                  onChange={() => {
                    ride(!bikes);
                    scene?.toggleBikes(!bikes);
                  }}
                />
                {t("Réseau cyclable", "Bike network")}{scene && ` · ${decimal(scene.bikeLength / 1000)} km`}
              </label>
              {bikes && (
                <>
                  <BikeKey />
                  <p className={s.credits}>
                    {t("Les voies saisonnières sont incluses. Le tracé est approximatif.", "Includes seasonal routes. Lane positions are approximate.")}
                  </p>
                </>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={parking}
                  onChange={() => {
                    park(!parking);
                    scene?.toggleSigns(!parking);
                  }}
                />
                {t("Panneaux de stationnement", "Parking signs")}
              </label>
              {parking && (
                <button
                  className={s.nearest}
                  onClick={() => {
                    scene?.nearest();
                    walk(false);
                  }}
                >
                  {t("Lire les panneaux du poteau le plus proche", "Read nearest pole")} <Icon id="arrow" />
                </button>
              )}
              {!!scene?.crossingCount && (
                <label>
                  <input
                    type="checkbox"
                    checked={markings}
                    onChange={() => {
                      mark(!markings);
                      scene?.toggleMarkings(!markings);
                    }}
                  />
                  {t("Passages piétons · Vue aérienne de 2018 (extrait)", "Crosswalks · 2018 aerial sample")}
                </label>
              )}
              <hr className={s.divider} />
              <label>
                <input
                  type="checkbox"
                  checked={green}
                  onChange={() => {
                    trees(!green);
                    scene?.canopy(!green);
                  }}
                />
                {t("Arbres, jardins et bancs", "Trees, gardens and benches")}
              </label>
              {green && (
                <button
                  className={s.nearest}
                  onClick={() => {
                    reviewing(false);
                    scene?.nearestTree();
                    walk(false);
                  }}
                >
                  {t("Identifier l’arbre le plus proche", "Identify nearest tree")} <Icon id="arrow" />
                </button>
              )}
            </>
          ) : (
            <>
              <h2>{t("À propos du modèle", "About this model")}</h2>
              <div style={{ display: "flex", gap: 12 }}>
                <LanguageSwitch />
                <Credits />
              </div>
              {tour?.trial && (
                <p>
                  {t(
                    <>
                      L’étude de quatre rues s’appuie sur les panoramas de
                      la Ville de Montréal sur Mapillary pour estimer la
                      position des portes et fenêtres et la couleur des
                      murs. Changez de modèle pour comparer les façades
                      sous le même angle. Touchez l’adresse pour revenir à
                      cette vue. Des arbres ou des voitures peuvent cacher
                      des entrées. Le modèle mixte estime les ouvertures
                      manquantes. Le mode couleur seule garde la
                      disposition de base.
                    </>,
                    <>
                      The four-street study estimates openings and wall colours from
                      Ville de Montréal panoramas on Mapillary. Switch models to
                      compare the same camera angle. Tap the address to return to
                      it. Foliage and parked cars can hide entrances. Mixed layouts
                      fill gaps with inferred openings. Colour only keeps the
                      standard layout.
                    </>,
                  )}
                </p>
              )}
              <p>
                {scene &&
                  t(
                    `${area.name} couvre ${scene.stats.area.toFixed(2).replace(".", ",")} km². On y compte ${scene.stats.roofs.toLocaleString("fr-CA")} contours de toit et ${scene.stats.trees.toLocaleString("fr-CA")} arbres. `,
                    `${area.name} covers ${scene.stats.area.toFixed(2)} km², with ${scene.stats.roofs.toLocaleString("en")} roof outlines and ${scene.stats.trees.toLocaleString("en")} trees. `,
                  )}
                {t(
                  <>
                    Des cartes publiques, des photos aériennes et des
                    relevés laser nous ont servi à reproduire le relief,
                    la couleur des toits et leur hauteur.
                  </>,
                  <>
                    Terrain, roof colours and heights come from public
                    maps, aerial photographs and laser surveys.
                  </>,
                )}
              </p>
              <p>
                {scene &&
                  scene.drawings.length > 99 &&
                  t(
                    `Nous avons dessiné les façades d’environ ${(Math.round(scene.drawings.length / 100) * 100).toLocaleString("fr-CA")} logements à partir des panoramas de la Ville. `,
                    `We drew the façades of about ${(Math.round(scene.drawings.length / 100) * 100).toLocaleString("en")} homes from city panoramas. `,
                  )}
                {t("Il manque des entrées et des escaliers. D’autres sont mal placés.", "Some entrances and stairs are missing or misplaced.")}
              </p>
              <p>
                {t(
                  <>
                    Plusieurs logements peuvent partager un toit. En
                    dehors des rues reconstituées, nous avons imaginé les
                    fenêtres, les balcons, les portes et la couleur des
                    murs. Touchez un arbre public à proximité pour
                    consulter sa fiche. Nous avons estimé la hauteur des
                    arbres et la largeur de leur houppier à partir du
                    diamètre du tronc et, quand c’était possible, du
                    relevé de la canopée de 2015. Les photos aériennes
                    situent les pelouses et les plates-bandes. Les plantes
                    sont là pour le décor.
                  </>,
                  <>
                    Roofs can span several homes. Outside the reconstructed streets,
                    windows, balconies, doors and wall colours are illustrative.
                    Tree crowns are approximate. Tap a nearby public tree to see its
                    inventory record. We estimated heights and crown widths using
                    trunk diameters and the 2015 canopy survey where available.
                    Aerial imagery guides the placement of grass and garden beds.
                    Individual garden plants are illustrative.
                  </>,
                )}{" "}
                {scene?.about.join(" ")}{" "}
                {t(
                  <>
                    La forme et l’orientation des jeux, des lampadaires et
                    du mobilier urbain sont approximatives. La plupart des
                    relevés du mobilier datent de 2013. Nous avons imaginé
                    les voitures garées, l’intérieur des commerces, les
                    terrasses, les cabanons et les clôtures. Les
                    stations-service figurent à leur emplacement réel,
                    avec leurs marques et leurs prix. Les pompes,
                    boutiques et enseignes sont fictives. Nous avons
                    modélisé à la main les églises, les entrées du métro
                    et quelques édifices publics à partir de photos.
                  </>,
                  <>
                    Playground pieces and light masts are approximate. Most
                    furniture records date to 2013. Shapes and orientations are
                    estimates. Parked cars, shop interiors, terraces, sheds and
                    fences are illustrative. Fuel stations stand where they are,
                    with their brands and prices. Their pumps, shops and signs are
                    illustrative. Churches, métro entrances and a few
                    public buildings are modelled by hand from photos.
                  </>,
                )}
              </p>
              <p>
                {t(
                  <>
                    Faites glisser la carte pour vous déplacer. Utilisez
                    la molette, pincez l’écran ou touchez-le deux fois
                    pour zoomer. Glissez deux doigts vers le haut pour
                    incliner la vue, vers le bas pour voir la ville du
                    dessus. Tournez deux doigts pour pivoter. À la souris,
                    faites glisser en maintenant le bouton droit ou la
                    touche Maj pour incliner la vue et la faire pivoter.
                    Déplacez-vous avec W, A, S et D. Touchez la boussole
                    pour revenir au nord ou un bâtiment pour voir sa
                    fiche.
                  </>,
                  <>
                    Drag to pan. Scroll, pinch or double-tap to zoom. Slide two
                    fingers up to tilt or down for a bird’s-eye view. Twist to
                    rotate. With a mouse, right-drag or Shift-drag to tilt and
                    rotate. Move with the W, A, S and D keys. Tap the compass to
                    face north. Select a building for details.
                  </>,
                )}
              </p>
              <p>
                {t(
                  <>
                    Choisissez « Conduire » pour prendre la voiture la
                    plus proche. Conduisez avec W, A, S et D ou les
                    flèches. Utilisez la barre d’espace pour le frein à
                    main, V pour changer de caméra, H pour klaxonner et E
                    pour sortir. À pied, courez avec les mêmes touches.
                    Appuyez sur Maj pour sprinter, sur la barre d’espace
                    pour sauter et sur E près d’une voiture ou d’un vélo
                    pour monter. P met le jeu en pause et affiche les
                    commandes. Sur téléphone, glissez le pouce sur le pavé
                    pour tourner. Maintenez Q ou la flèche gauche de la
                    manette pour écouter la radio de Montréal en direct.
                    Pour jouer avec une manette PS5 ou Xbox, branchez-la
                    et appuyez sur un bouton. M ou le pavé tactile ouvre
                    la carte. N coupe ou rétablit le son. En voiture, vous
                    croiserez des automobilistes, des cyclistes et des
                    piétons fictifs. Les rues, les feux et les panneaux
                    viennent de données réelles.
                  </>,
                  <>
                    Press Drive to take the nearest parked car. Use W, A, S and D or
                    the arrow keys, the space bar for the handbrake, V for another
                    camera and H for the horn. E gets you out. On foot, run with the
                    same keys, Shift to sprint and the space bar to jump, and press
                    E beside any car to drive it, or beside a parked bike to ride
                    it. P pauses and shows every key. On a phone, slide a thumb on
                    the pad to steer. Hold Q, or the left arrow of a controller, for
                    live radio from Montréal. A PS5 or Xbox controller works too:
                    connect it and press any button. M, or the touchpad of the
                    controller, opens the map. N turns the sound off and on.
                    Traffic, cyclists and people come out while you drive. They are
                    invented; the streets, lights and signs are not.
                  </>,
                )}
              </p>
              <p>
                {t(
                  <>
                    Ces ébauches adaptent les photos de rue de la Ville de
                    Montréal et de bénévoles sur Mapillary sous licence
                  </>,
                  <>
                    These drafts use street photos by the Ville de Montréal and
                    volunteers on Mapillary, adapted under
                  </>,
                )}{" "}
                <a href="https://creativecommons.org/licenses/by-sa/4.0/">
                  CC BY-SA 4.0
                </a>
                {t(". Consultez les", ". See the")} <a href="/district-sources.txt">{t("crédits photo", "image credits")}</a>
                {area.base && (
                  <>
                    {" "}
                    {t("et", "and")}{" "}
                    <a href={`${area.base}/district-sources.txt`}>
                      {t("ceux du secteur", "those of")} {area.name}
                    </a>
                  </>
                )}
                .
              </p>
              <p className={s.credits}>
                {t(
                  <>
                    Images de 2018 adaptées des données de la Ville de
                    Montréal, de la CMM et du gouvernement du Québec
                    (© Gouvernement du Québec).
                    Les stations-service et les prix du 26 décembre
                    2026 (1ᵉʳ janvier 2027 ailleurs dans l’île)
                    proviennent de la Régie de l’énergie du Québec. Pour
                    les grands parcs, l’autoroute, les stations-service et
                    la ville au-delà du secteur {area.name}, nous avons
                    utilisé les données ©
                  </>,
                  <>
                    Adapted from Ville de Montréal, CMM and © Gouvernement du
                    Québec, 2018 imagery. Fuel stations and their prices on 26
                    December 2026 (1 January 2027 elsewhere on the island): Régie de l’énergie du Québec. Large parks, the
                    motorway, the fuel stations and the city beyond {area.name} contain
                    data ©
                  </>,
                )}{" "}
                <a href="https://www.openstreetmap.org/copyright">
                  {t("contributeurs d’OpenStreetMap", "OpenStreetMap contributors")}
                </a>
                {t(". Horizon :", ". Horizon:")} <a href="https://s2maps.eu">Sentinel-2 cloudless</a>{" "}
                {t(
                  <>
                    par EOX IT Services GmbH (données Copernicus Sentinel
                    de 2016 et 2017 modifiées).
                  </>,
                  <>
                    by EOX IT Services GmbH (contains modified Copernicus Sentinel
                    data 2016 &amp; 2017).
                  </>,
                )}{" "}
                <a
                  href="/district-sources.txt"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("Sources et licences", "Sources & licences")}
                </a>
              </p>
              <p className={s.credits}>
                <Project />.{" "}
                <a href="https://github.com/peich-technologies/montreal-3d">
                  {t("Le code de Montréal 3D est libre", "Montréal 3D is open source")}
                </a>
                {t(". Vous pouvez aussi dessiner la ville. Une création de", ", and you can help draw the city. Made by")}{" "}
                {contributors.map(({ name, github, built }, i) => (
                  <Fragment key={github}>
                    {i > 0 && ", "}
                    <a href={`https://github.com/${github}`}>{name}</a>
                    {built.length > 0 && ` (${built.join(", ")})`}
                  </Fragment>
                ))}
                .
              </p>
            </>
          )}
        </div>
      )}
      {tree && selection && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label={t("Fermer la fiche de l’arbre", "Dismiss tree")}
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>
            {t("Arbre public", "Public tree")}{tree.year ? t(" · Recensé en ", " · Surveyed ") + tree.year : ""}
          </small>
          <h2>{tree.name}</h2>
          <em>{tree.latin}</em>
          <p>
            {tree.diameter === undefined ? t("Tronc non mesuré", "Trunk not measured") : <>{t("Diamètre du tronc mesuré", "Recorded trunk diameter")} <strong>{tree.diameter} cm</strong></>}
            {tree.planted ? t(" · Planté en ", " · Planted ") + tree.planted : ""}
          </p>
          <div className={s.figures}>
            <div>
              <strong>{decimal(tree.height)} m</strong>{t("Hauteur estimée", "Est. height")}
            </div>
            <div>
              <strong>{decimal(tree.radius * 2)} m</strong>{t("Largeur estimée du houppier", "Est. crown width")}
            </div>
          </div>
          <p className={s.credits}>
            {t("Données de l’", "From the ")}
            <a
              href="https://donnees.montreal.ca/fr/dataset/arbres"
              target="_blank"
              rel="noreferrer"
            >
              {t("inventaire municipal", "city inventory")}
            </a>
            .{" "}
            {tree.canopy
              ? t("Les estimations tiennent compte du relevé de la canopée de 2015.", "Estimates include the 2015 canopy survey.")
              : t(
                  `Dimensions estimées selon l’espèce${tree.diameter === undefined ? "" : " et le diamètre du tronc"}.`,
                  `Size estimated from the tree type${tree.diameter === undefined ? "" : " and trunk diameter"}.`,
                )}
          </p>
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              {t("Centrer", "Focus")}
            </button>
            <button onClick={() => pick(null)}>{t("Retour à la carte", "Back to map")}</button>
          </div>
        </div>
      )}
      {route && selection && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label={t("Fermer la fiche de la voie cyclable", "Dismiss route")}
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>{t("Réseau cyclable", "Bike network")} · {Math.round(route.length)} m</small>
          <h2>{route.name}</h2>
          <strong>{route.kinds.map((k) => descriptions[k] ? t(...descriptions[k]) : k).join(" / ")}</strong>
          <p>
            {route.season === "seasonal"
              ? t("Voie saisonnière", "Seasonal route")
              : t("Réseau quatre saisons", "Four-season network")}
            {route.separator && " · " + separator(route.separator)}
          </p>
          <p className={s.credits}>
            {t(
              <>
                Le tracé est approximatif. La Ville situe de nombreuses
                voies au centre de la rue. Cette carte ne montre pas les
                conditions en temps réel.
              </>,
              <>
                Approximate alignment. The city maps many routes along the street
                centre. This layer does not show live conditions.
              </>,
            )}
          </p>
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              {t("Centrer", "Focus")}
            </button>
            <button onClick={() => pick(null)}>{t("Retour à la carte", "Back to map")}</button>
          </div>
        </div>
      )}
      {selection?.works && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label={t("Fermer la fiche des travaux", "Dismiss street works")}
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>{t("Travaux de voirie", "Street works")}</small>
          <h2 lang="fr">{selection.works.street}</h2>
          <strong>{selection.works.what}</strong>
          <p>{selection.works.when}</p>
          {selection.works.by && <p lang="fr">{selection.works.by}</p>}
          {selection.works.closes && <p>{selection.works.closes}</p>}
          {selection.works.between && <p lang="fr">{selection.works.between}</p>}
          <p className={s.credits}>
            {selection.works.guessed &&
              t("La Ville ne précise pas la nature des travaux. Nous l’avons déduite du nom de l’entreprise. ", "The city does not say what kind of work it is; the name of the firm suggests this. ")}
            {selection.works.permits.length > 1 ? t("Permis ", "Permits ") : t("Permis ", "Permit ")}
            {selection.works.permits.join(", ")}{t(", source", ", from")}{" "}
            <a
              href="https://donnees.montreal.ca/dataset/info-travaux"
              target="_blank"
              rel="noreferrer"
            >
              {t("Ville de Montréal, travaux de voirie", "Ville de Montréal, street works")}
            </a>{" "}
            (CC BY 4.0){t(" : ", ": ")}{selection.works.source}.{" "}
            {t(
              <>
                La Ville précise le lieu, les dates et les entraves. Nous
                avons imaginé les équipes, les engins et leur disposition.
              </>,
              <>
                Place, dates and closure are
                the city&apos;s. The people, the machines and how they stand are
                invented.
              </>,
            )}
          </p>
          <div className={s.actions}>
            <button onClick={() => pick(null)}>{t("Retour à la carte", "Back to map")}</button>
          </div>
        </div>
      )}
      {selection?.station && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label={t("Fermer la fiche de la station", "Dismiss station")}
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>BIXI · Station {selection.station.id}</small>
          <h2 lang="fr">{selection.station.name}</h2>
          <strong>{selection.station.docks} {t("bornes", "docks")}</strong>
          <p>
            {!selection.station.winter
              ? t("Du printemps à l’automne", "Here from spring to autumn")
              : selection.station.summer
                ? t("Toute l’année", "Here all year")
                : t("En hiver seulement", "Here in winter only")}
          </p>
          <p className={s.credits}>
            {t(
              <>
                Le nom, le nombre de bornes et l’emplacement proviennent
                des données ouvertes de BIXI Montréal de 2026. Les vélos
                aux bornes sont fictifs.
              </>,
              <>
                Name, size and place from BIXI Montréal&apos;s open feed of 2026.
                The bicycles in the docks are invented.
              </>,
            )}
          </p>
          <div className={s.actions}>
            <button onClick={() => pick(null)}>{t("Retour à la carte", "Back to map")}</button>
          </div>
        </div>
      )}
      {selection?.pole && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label={t("Fermer la fiche des panneaux", "Dismiss signs")}
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>{t("Inventaire municipal · Poteau", "City inventory · Pole")} {selection.pole.id}</small>
          <h2>{t("Panneaux de stationnement", "Parking signs")}</h2>
          {selection.pole.signs.map((plate) => (
            <Panel key={plate.id} plate={plate} />
          ))}
          <details className={s.inventory}>
            <summary>{t("Fiches originales de la Ville", "Original municipal records")}</summary>
            {selection.pole.signs.map((plate) => (
              <div key={plate.id}>
                <small>
                  {t("Panneau", "Panel")} {plate.id} · {t("Flèche", "Arrow")} {plate.arrow}
                </small>
                <div lang="fr">{plate.text}</div>
              </div>
            ))}
            <a
              href="https://donnees.montreal.ca/fr/dataset/stationnement-sur-rue-signalisation-courant"
              target="_blank"
              rel="noreferrer"
            >
              Montréal · {scene?.date} UTC ↗
            </a>
          </details>
          <p className={s.credits}>
            {t(
              <>
                Les panneaux reprennent les données et les modèles du
                catalogue municipal. Leur position est approximative.
              </>,
              <>
                Municipal records drawn on the city&apos;s catalogue plates.
                Position is approximate.
              </>,
            )}{" "}
            {selection.pole.signs.some((p) => p.sector) &&
              t("Les secteurs de vignette proviennent de la carte de l’arrondissement. ", "Permit sectors come from the borough’s map. ")}
            {t("Vérifiez la signalisation sur place avant de stationner.", "Check the posted signs before parking.")}
          </p>
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              {t("Centrer", "Focus")}
            </button>
            <button onClick={() => pick(null)}>{t("Retour à la carte", "Back to map")}</button>
          </div>
        </div>
      )}
      {selection && shop && (
        <div className={`${s.card} ${s.storefront}`}>
          <button
            className={s.close}
            aria-label={t("Fermer la fiche du commerce", "Dismiss storefront")}
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>
            {shop.photoDate ? t("Photo de référence", "Photo reference") : t("Apparence estimée", "Estimated design")}
          </small>
          <h2>{shop.name}</h2>
          <strong>{shop.address}</strong>
          <details key={shop.key}>
            <summary>{t("Modélisation de l’enseigne", "How we modelled this sign")}</summary>
            <p>
              {shop.photoDate
                ? t("La forme et les couleurs de l’enseigne sont estimées à partir d’une photo.", "Sign shape and colours estimated from a photograph.")
                : t("Le nom vient du relevé des commerces de 2025. Les couleurs, le lettrage et la position sont approximatifs.", "Name from the 2025 commercial survey. Colours, lettering and placement are illustrative.")}{" "}
              {shop.food && t("Le nom figure aussi au registre alimentaire.", "Name also matched the food register.")}
            </p>
            <p className={s.credits}>
              {shop.photoDate && (
                <>
                  {shop.reference ? (
                    <a target="_blank" rel="noreferrer" href={shop.reference}>
                      {t("Référence", "Reference")} · {shop.photoDate} ↗
                    </a>
                  ) : (
                    <>{t("Photo privée", "Private photograph")}</>
                  )}
                  <br />
                </>
              )}
              <a
                target="_blank"
                rel="noreferrer"
                href="https://donnees.montreal.ca/fr/dataset/locaux-commerciaux"
              >
                {t("Relevé de Montréal", "Montréal survey")} ↗
              </a>{" "}
              {t("· Le commerce a pu changer.", "· Occupancy may have changed.")}
            </p>
          </details>
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              {t("Centrer", "Focus")}
            </button>
            <button onClick={() => pick(null)}>{t("Retour à la carte", "Back to map")}</button>
          </div>
        </div>
      )}
      {roof && selection && !shop && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label={t("Fermer la fiche du bâtiment", "Dismiss building")}
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>
            {t(buildingUses[buildingUse] ?? buildingUse, buildingUse)} ·{" "}
            {face?.year || roof.year || t("année inconnue", "year unknown")}
          </small>
          <h2>{selection.name}</h2>
          <div className={s.figures}>
            <div>
              <strong>
                {decimal(roof.pitch?.ridge ?? frontHeight(roof, face))} m
              </strong>
              {t("Hauteur du toit", "Roof height")}
            </div>
            {face && (
              <div>
                <strong>
                  {face.setback ? decimal(face.setback) + " m" : t("Chevauchement", "Overlap")}
                </strong>
                {t("Distance du toit au trottoir", "Roof to sidewalk")}
              </div>
            )}
          </div>
          <p>
            {t(
              `Fiabilité de la hauteur estimée : ${{ high: "élevée", medium: "moyenne", low: "faible" }[roof.confidence]}. `,
              `${roof.confidence[0].toUpperCase() + roof.confidence.slice(1)} height confidence. `,
            )}
            {roof.addresses.length > 1 ? t("Plusieurs adresses partagent ce toit. ", "Shared roof outline. ") : ""}
            {face?.projected ? t("La correspondance avec le lot est approximative. ", "Estimated parcel match. ") : ""}
            {scene?.drawings.includes(selection.name)
              ? t("Ébauche d’après les panoramas de la Ville. Il manque peut-être des entrées et des escaliers.", "Draft from city panoramas. Some entrances and stairs may be missing.")
              : t("Les détails de la façade sont estimés.", "Façade details are inferred.")}
          </p>
        </div>
      )}
      {tour?.trial && review && (
        <div className={s.nav}>
          <button aria-pressed={!tour.city} onClick={() => compare(false)}>
            {t("Modèle de base", "Base model")}
          </button>
          <button aria-pressed={tour.city} onClick={() => compare(true)}>
            {t("Ville à 360°", "City 360°")}
          </button>
          {imageId && (
            <button
              aria-pressed={photo}
              onClick={() => {
                show("");
                pick(null);
                setPhoto(!photo);
              }}
            >
              Photo
            </button>
          )}
        </div>
      )}
      {tour && review && photo && imageId && !panel && !selection && (
        <div className={s.reference}>
          <img
            key={imageId}
            src={"/district/views/" + (tour.index + 1) + ".webp"}
            alt={t("Photo de la Ville, ", "Municipal view of ") + current?.name}
          />
          <a
            target="_blank"
            rel="noreferrer"
            href={
              "https://www.mapillary.com/app/?pKey=" + imageId + "&focus=photo"
            }
          >
            Montréal · Mapillary ↗
          </a>
        </div>
      )}
      {scene && !playing && !review && !walking && departure === "outside" && (
        <button className={s.locate} onClick={() => scene.showDeparture()}>
          {t("Voir le départ", "Show start")}
        </button>
      )}
      {scene && !playing && !review && (
        <button
          className={s.drive}
          title={noCar ? driveLabel : t("Monter dans la voiture la plus proche", "Get into the nearest car")}
          aria-label={driveLabel}
          aria-describedby={!walking && departure === "visible" ? "drive-pin" : undefined}
          disabled={noCar}
          onClick={(e) => {
            // The space bar is about to be the handbrake.
            e.currentTarget.blur();
            show("");
            void scene.drive();
          }}
        >
          {helmed.device === "keys" ? (
            <Icon id="car" />
          ) : (
            <Button on={helmed.device} sign="door" />
          )}
          {driveLabel}
        </button>
      )}
      {driving && !error && (
        <Wheel scene={scene} helmed={helmed} canvas={canvas}>
          <output
            className={s.speed}
            aria-label={t("Vitesse", "Speed")}
            aria-busy={!scene}
            ref={dash}
          >
            <i aria-hidden />
            <b>0</b>
            <small>{scene ? "km/h" : t("Chargement…", "Loading…")}</small>
            <em aria-label={t("Rapport", "Gear")}>1</em>
          </output>
          {helmed.sign > 0 && <Damage sign={helmed.sign} />}
          {controls}
          <button
            title={t("Sortir (E)", "Get out (E)")}
            aria-label={t("Sortir", "Get out")}
            disabled={!scene}
            onClick={() => scene?.door()}
          >
            <Icon id="leave" />
            <span>{t("Sortir", "Get out")}</span>
          </button>
          <Hush />
        </Wheel>
      )}
      {scene && helmed.afoot && !driving && !error && (
        <>
          <div className={s.dash} data-pad={helmed.device !== "keys"} data-afoot>
            {controls}
            <Hush />
          </div>
          {helmed.charted ? null : helmed.paused ? (
            <Pause scene={scene} canvas={canvas} device={helmed.device} gaze={helmed.gaze} hurt={false} afoot />
          ) : (
            <Afoot
              scene={scene}
              helmed={helmed}
              sign={(name) => <Button on={helmed.device} sign={name} />}
            />
          )}
        </>
      )}
      {scene && helmed.charted && (
        <Suspense>
          <CityMap
            whereabouts={scene.whereabouts}
            hands={scene.hands}
            held={helmed.device !== "keys"}
            close={() => scene.chart(false)}
            sign={(name) => <Button on={helmed.device} sign={name} />}
          />
        </Suspense>
      )}
      {scene && (driving || helmed.afoot) && !error && !helmed.paused && (
        <button
          className={s.chart}
          data-alone={!driving}
          title={t("Carte de la ville (M)", "City map (M)")}
          aria-label={t("Carte de la ville", "City map")}
          onClick={(e) => {
            e.currentTarget.blur();
            scene.chart(true);
          }}
        >
          <Icon id="streets" />
        </button>
      )}
      {driving && scene && !error && !helmed.paused && (
        <button
          className={s.radio}
          title={t("Radio (maintenir Q)", "Radio (hold Q)")}
          aria-label="Radio"
          onClick={(e) => {
            e.currentTarget.blur();
            turnRadio("show");
          }}
        >
          <Icon id="radio" />
        </button>
      )}
      {tuned && (
        <Suspense>
          <Radio
            driving={driving && Boolean(scene) && !helmed.paused}
            held={helmed.device !== "keys"}
            sign={(name) => <Button on={helmed.device} sign={name} />}
          />
        </Suspense>
      )}
      <div className={s.zoom} hidden={playing} data-map={!walking}>
        {!walking && (
          <>
            <button aria-label={t("Zoom avant", "Zoom in")} title={t("Zoom avant", "Zoom in")} onClick={() => scene?.zoom(true)}>
              <Icon id="plus" />
            </button>
            <button aria-label={t("Zoom arrière", "Zoom out")} title={t("Zoom arrière", "Zoom out")} onClick={() => scene?.zoom(false)}>
              <Icon id="minus" />
            </button>
            <button aria-label={t("Tourner à gauche", "Rotate left")} title={t("Tourner à gauche", "Rotate left")} onClick={() => scene?.rotate(false)}>
              <Icon id="left" />
            </button>
            <button aria-label={t("Tourner à droite", "Rotate right")} title={t("Tourner à droite", "Rotate right")} onClick={() => scene?.rotate(true)}>
              <Icon id="right" />
            </button>
            <button
              aria-label={t("Orienter vers le nord", "Reset north")}
              title={t("Orienter vers le nord", "Reset north")}
              onClick={() => scene?.resetNorth()}
            >
              <svg
                ref={compass}
                width="26"
                height="30"
                viewBox="0 0 26 30"
                aria-hidden
              >
                <path fill="#bc4628" d="M13 1L20 18 13 15 6 18Z" />
                <path fill="#65827a" d="M13 29L6 18 13 15 20 18Z" />
              </svg>
            </button>
            <button
              aria-label={flat ? t("Incliner la carte en 3D", "Tilt to 3D") : t("Vue du dessus", "View from above")}
              className={s.tilt}
              onClick={() => scene?.toggleTilt()}
            >
              {flat ? "3D" : "2D"}
            </button>
          </>
        )}
        {walking && played && !driving && <Hush />}
        {walking &&
          [1, -1].map((direction) => (
            <button
              key={direction}
              aria-label={direction > 0 ? t("Avancer", "Forward") : t("Reculer", "Back")}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                scene?.move(direction);
              }}
              onLostPointerCapture={() => scene?.move(0)}
              onPointerCancel={() => scene?.move(0)}
            >
              <Icon id={direction > 0 ? "up" : "down"} />
            </button>
          ))}
      </div>
      {bikes && !selection && !panel && (
        <div className={s.legend}>
          <small>{t("Réseau cyclable · tracé approximatif", "Bike network · approximate")}</small>
          <BikeKey />
        </div>
      )}
    </div>
    {(covered || error) && (
      <StartScreen
        destination={menu ? destination : undefined}
        choose={chooseStart}
        failed={error}
        step={step}
        enter={menu && scene && step === 8 ? (mode) => {
          scene.depart(mode);
          cover(false);
        } : undefined}
      />
    )}
    </>
  );
}
