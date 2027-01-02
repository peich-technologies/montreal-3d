import { gameStarted } from "./visits";
import { text } from "./locale";
import { tourFrames } from "./trial";
import { addressOf, forget, keep, live, remember, type Resumed, type Stance } from "./keepsake";
import { seasonFrom, type Season } from "./seasons";
import { foliage } from "./foliage";
import { pickTree } from "./forest";
import { daylight } from "./light";
import { skyDome } from "./sky";
import { daytime } from "./daytime";
import { clockFace, hourFrom } from "./hours";
import type { Told } from "./TimeOfDay";
import { Sight } from "./sight";
import { castHidden, fixtures, screenOff } from "./screened";
import { breath, inTurns, spare } from "./breath";
import { atOnce, chores } from "./chores";
import { crossings } from "./crossings";
import { trimmed } from "./lean";
import { lighten, sender } from "./uploads";
import { cadence, frameMeter, speck } from "./cadence";
import { countsDown, facing as counting, leaning, turns } from "./depths";
import { film, pixelRatio } from "./film";
import { fineness, hideUnseen, knowingIn } from "./pieces";
import { mountainGrounds } from "./mountainGrounds";
import { openCity, type OpenCity } from "./openCity";
import island from "./island/version.json";
import { areaOf, areas, plotOf, plots, startOf, type Area, type Plot, type Whereabouts } from "./place";
import { nextArea, zonesOf, type ZoneThere } from "./neighbours";
import { boundary } from "./zoneWall";
import { filesOf, quarter, type Quarter, type Stage, type View } from "./quarter";
import { soil as soilOf } from "./soil";
import { wholeGround } from "./wholeGround";
import { letGoOf, materialsOf } from "./discard";
import { gestures, glide } from "./navigation";
import { watchOver } from "./survival";
import { shopRange, signTarget } from "./shops";
import { signSheet, pickPole } from "./streetFurniture";
import { streetLife } from "./streetLife";
import type { StreetSide } from "./streetSide";
import { tell } from "./works/tell";
import type { Breakables, Breaker } from "./driving/breaking";
import { wreckage } from "./driving/wreckage";
import { body, pedals } from "./driving/car";
import { scars, type Scars } from "./driving/scars";
import type { Broken } from "./driving/strength";
import { pickRoute, routeCenter, type Pole } from "./curb";
import { fallout } from "./driving/fallout";
import { wholeWoods } from "./driving/lumber";
import { knockedOver } from "./driving/loose";
import { pileup, type Pile } from "./driving/pile";
import { carToTake, ride, roofAt, type Fleet, type Ride } from "./driving/ride";
import { notches, radio, roughen, turnRadio } from "./driving/radio/knob";
import { carSound, noSound, type CarSound } from "./driving/sound";
import { views, type Bulk, type Shot } from "./driving/follower";
import { turnBetween } from "./driving/springs";
import type { Knock } from "./bustle/mishaps";
import { floors } from "./onfoot/floors";
import { flow, sights } from "./onfoot/over";
import type { Cycle } from "./onfoot/bicyclist";
import { player, type Player } from "./onfoot/player";
import { takes } from "./onfoot/seat";
import type { Box, Ways, Wish } from "./onfoot/stroll";
import { beside, gazedAt, gazeNow, setGaze, type Gaze } from "./driving/gaze";
import {
  curved,
  gazed,
  motorsOf,
  pads,
  strolled,
  rumble,
  shakeOf,
  type Hands,
  type Make,
} from "./driving/pad";
import { whirl } from "./driving/whirl";
import { aftermath, type Aftermath } from "./driving/aftermath";
import { sparks, type Sparks } from "./driving/sparks";
import { bySquare, covers, drivenTown, wholeTown, yard, type WholeTown } from "./driving/town";
import { obstacles } from "./driving/obstacles";
import * as T from "three";
import { hangPictures, Pictures } from "./pictures.ts";
import { raise } from "./gardens";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { atStreet, entranceView, frontHeight, height, inside, search, type Place, type Point } from "./geo";
import { merged, placeLabels, type Candidates, type Label } from "./streetNames";
import { wallSurfaces } from "./surfaces";
import { mainFace, framing, type Observation } from "./observations";
/** What the hands are on, and what the driver sees of it. */
export type Helmed = {
  device: Make | "keys";
  paused: boolean;
  /** The simplified map lies over the still streets. */
  charted: boolean;
  /** The browser plays no sound before a key, a click or a tap. */
  silent: boolean;
  /** The game is paused, and the car has been in a crash. */
  hurt: boolean;
  /** The hurt parts of the car as one number, and whether it will never run again. */
  sign: number;
  dead: boolean;
  gaze: Gaze;
  /** The player goes on foot, and what there is to get into or onto. */
  afoot: boolean;
  offered: "" | "car" | "bicycle";
  /** The player sits on a bicycle. */
  riding: boolean;
};
/** The dials of the car: speed in metres per second, the gear and the share of the red line. */
export type Dials = { pace: number; gear: number; revs: number };
type Departure = { x: number; z: number; screen?: Point };
/** Shows the city from an area on, until the signal. Other areas come up and go as the viewer moves. */
export async function start(
  area: Area,
  canvas: HTMLCanvasElement,
  lettering: HTMLCanvasElement,
  select: (p: Place | null) => void,
  /** Hears about each new view. Whoever drives also has dials. */
  position: (angle: number, flat: boolean, street: boolean, dials?: Dials, departure?: Departure) => void,
  signal: AbortSignal,
  records: Observation[] = [],
  municipalOn = true,
  /** Hears that the graphics chip was lost, and where someone was driving. */
  lost: (at?: Point) => void = () => {},
  resumed?: Resumed,
  /** Where to wait at the wheel of a parked car, for whoever asks for nothing else. */
  seat?: Point,
  arrival?: { menu: boolean; progress: (step: number) => void },
) {
  // What nobody misses in the first picture then comes after it.
  const hasty = Boolean(seat);
  let atMenu = Boolean(arrival?.menu);
  let startPlay: (() => void) | undefined;
  const playingFrom = atMenu ? new Promise<void>((done) => (startPlay = done)) : Promise.resolve();
  const progress = (step: number) => {
    if (!signal.aborted) arrival?.progress(step);
  };
  progress(1);
  const keys = new Set<string>();
  const phone = Math.min(screen.width, screen.height) < 600;
  // Some people get sick from a picture that shakes.
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { frail, falter } = watchOver(sessionStorage, document, window, signal);
  live(sessionStorage, window, signal);
  raise(signal);
  // Asked for at once, so that nothing waits for something it does not need.
  const controls = new Map<string, AbortController>();
  /** Ends what is under way for a part of the city, when that or the page goes. */
  const untilGone = (plot: Plot) => {
    const control = new AbortController();
    controls.set(plot.slug, control);
    return AbortSignal.any([signal, control.signal]);
  };
  const start = plotOf(area),
    whileThere = untilGone(start),
    // Safari keeps what an async function names for as long as its functions last, so what must go again has no name.
    asked = [filesOf(start, records, phone, whileThere)];
  const [bark, facing] = await Promise.all([
    new Pictures().loadAsync("/greenery/bark.webp").then((map) => {
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.repeat.set(1, 3);
      return map;
    }),
    wallSurfaces().catch(() => undefined),
    asked[0].all,
  ]);
  signal.throwIfAborted();
  progress(2);
  const params = new URLSearchParams(location.search);
  const world = new T.Scene();
  world.matrixWorldAutoUpdate = world.matrixAutoUpdate = false;
  const render = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
    reversedDepthBuffer: true,
  });
  const downward = countsDown(render);
  const upright = leaning(render.getContext() as WebGL2RenderingContext, downward);
  // The first to hear of the end, while the materials still know what they are drawn with.
  signal.addEventListener("abort", () => {
    // Work that is still under way draws nothing any more.
    render.render = render.compile = () => new Set<T.Material>();
    // three.js keeps a table for the whole page, as some parts of the city do with their patterns.
    // Each of those refers to every chip that has a copy, and through it to all that was drawn.
    const pictures = new Set<T.Texture>();
    world.traverse((m) => {
      if (!(m instanceof T.Mesh)) return;
      for (const material of [m.material, m.customDepthMaterial ?? []].flat()) {
        const { uniforms = {} } = render.properties.get(material) as { uniforms?: Record<string, T.IUniform> };
        for (const { value } of Object.values(uniforms)) for (const one of [value].flat()) if (one instanceof T.Texture) pictures.add(one);
      }
    });
    for (const picture of pictures) picture.dispose();
  }, { once: true });
  const order = turns(downward);
  if (order) {
    render.setOpaqueSort(order.opaque);
    render.setTransparentSort(order.clear);
  }
  // A shader's `flat` values come from the last corner of a triangle, where Apple's chips take the
  // first. Unless told that either will do, the browser writes the triangles of every such drawing
  // anew in each frame, and holds on to a gigabyte of them.
  const corner = render.getContext().getExtension("WEBGL_provoking_vertex");
  corner?.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL);
  // The shapes live on the graphics chip alone, so a lost chip means starting over.
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      falter();
      const at = me();
      lost(at ? [at.x, at.z] : opening ? seat : undefined);
    },
    { signal },
  );
  // Asking about each program's log makes the page wait for the graphics chip.
  render.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  const hanging = hangPictures(render);
  render.shadowMap.enabled = true;
  render.shadowMap.type = T.PCFShadowMap;
  render.shadowMap.autoUpdate = false;
  const sight = new Sight();
  spare.share = 1;
  const camera = counting(new T.PerspectiveCamera(48, 1, 0.2, 9500), downward);
  // Whether the last frame moved. What is built in the background then makes way.
  const motion = { moving: false };
  let ready = false,
    // Whether something came or changed since the last picture.
    changed = true,
    // The reflection needs the shadows of a first full picture.
    lit = false,
    // Whether everything around the first view stands.
    whole = false,
    // Whether the first picture is still being put together.
    opening = true,
    frames = 0;
  const light = daylight(frail ? 1024 : phone ? 2048 : 4096, downward);
  castHidden(render, light.cast);
  const lens = film(render, phone);
  const poised = (part: T.Object3D) => {
    part.traverse((o) => {
      if (o instanceof T.Mesh && !o.userData.poles) trimmed(o.geometry);
    });
    return lens.prepare(part, camera, part === world ? world : light.group);
  };
  world.add(light.group);
  // Fine ironwork is thinner than a phone's pixel well before a desktop's.
  const [near, middle] = frail ? [40, 100] : phone ? [60, 160] : [90, 240];
  const work = chores(),
    takeovers = crossings();
  const changes = (shadows: boolean) => {
    if (shadows) light.renew();
    refresh();
  };
  const soil = soilOf(refresh),
    { snow } = soil,
    land = wholeGround();
  soil.bikes = params.get("bikes") === "1";
  const dome = skyDome(phone, refresh);
  world.add(dome);
  const plateSheet = signSheet();
  const shown: Stage["shown"] = {
    municipal: municipalOn,
    shops: true,
    signs: true,
    trees: true,
    season: resumed?.season ?? seasonFrom(params.get("season")),
  };
  const life = streetLife(render, land, snow, phone, changes, poised, takeovers, signal, light.direction);
  world.add(life);
  if (atMenu) void life.readyPlayer();
  const stage: Stage = {
    render,
    camera,
    light,
    sky: dome.uniforms,
    soil,
    life,
    land,
    skyline: sight.skyline,
    crossings: takeovers,
    work,
    motion,
    phone,
    near,
    middle,
    records,
    foliage: foliage(bark, phone),
    facing,
    plates: plateSheet,
    shown,
    changed: changes,
    poised,
  };
  let uncover!: () => void;
  const begun = hasty ? new Promise<void>((done) => (uncover = done)) : Promise.resolve();
  const poisedEarly = [lens.develop(camera), poised(world)];
  // The parts of the city that stand. There is always one.
  const up: Quarter[] = [await quarter(stage, asked.pop()!, whileThere, { first: seat, shown: begun, hurry: true })];
  signal.throwIfAborted();
  progress(3);
  up[0].group.add(...up[0].parts);
  world.add(up[0].group);
  poisedEarly.push(...up[0].early);
  /** The part whose map knows a place, or else the first. */
  const partAt = (x: number, z: number) => up.find((q) => q.zone.away(x, z) <= 0) ?? up.find((q) => q.holds(x, z)) ?? up[0];
  // The plain city beyond the parts, once it is there.
  let city: OpenCity | undefined;
  const y = (x: number, z: number) => {
    const part = up.find((q) => q.holds(x, z));
    return part ? height(part.data.heights, x, z) : land.beyond(x, z);
  };
  /** Whether one can go there. */
  const within = (x: number, z: number) => up.some((q) => q.holds(x, z)) || Boolean(city && !city.closed(x, z));
  const orbit = new OrbitControls(camera, canvas);
  orbit.disconnect();
  orbit.minDistance = 4;
  orbit.maxDistance = 12500;
  orbit.maxPolarAngle = Math.PI * 0.477;

  let walking = false,
    yaw = 0,
    pitch = 0,
    lensAngle = 0,
    dirty = true,
    last = 0,
    frame = 0,
    forward = 0;
  // Someone at the wheel. They count as walking, with their eye behind the car.
  let wheel: { at: Ride; sound: CarSound; mute: boolean } | undefined,
    // Where the player stands or runs. They count as walking too, with their eye behind the shoulder.
    foot: Player | undefined,
    // The driver brakes to get out.
    stopping = 0,
    // Where the last picture of the game was taken from, and the way from there into the next car.
    lastShot: Shot | undefined,
    joining: ReturnType<typeof flow> | undefined,
    // How far the camera still has to come round behind that car.
    astern = 0,
    // The car that is offered to someone on foot, and when that was last looked at.
    offer: number | undefined,
    // The bicycle that is offered instead, when that is closer.
    cycle: Cycle | undefined,
    offered = 0,
    // What a thumb on the glass asks for on foot: aside, ahead and whether to sprint.
    stride: { aside: number; ahead: number; sprint: boolean } = { aside: 0, ahead: 0, sprint: false },
    // What is heard in the streets, from the first drive until the game ends.
    heard: CarSound | undefined,
    // A thumb on the wheel, from -1 to the right to 1 to the left.
    thumb = 0,
    paused = false,
    charted = false,
    lookingBack = false,
    trail: ReturnType<typeof whirl> | undefined,
    // What a car does to trees and shrubs.
    timber: ReturnType<typeof wholeWoods> | undefined,
    air: ReturnType<typeof fallout> | undefined,
    roads: WholeTown | undefined,
    pile: Pile | undefined,
    // What crashes throw about.
    embers: Sparks | undefined,
    debris: Aftermath | undefined,
    wreck: ReturnType<typeof wreckage> | undefined,
    wounds: Scars | undefined;
  /** Where the player is, at the wheel or on foot. */
  const me = () => wheel?.at.me ?? foot?.me;
  // A controller is only known by asking it, over and over.
  const inHand = () =>
    [...(navigator.getGamepads?.() ?? [])] as (Gamepad | null)[];
  const controller = pads(inHand);
  const motors = rumble(() =>
    controller.chosen === undefined
      ? undefined
      : motorsOf(inHand().find((p) => p?.index === controller.chosen)),
  );
  // Whether a button holds the radio open, and how slowly time runs meanwhile.
  let tuning = false,
    lull = 1;
  const leaned = notches(),
    pedalled = notches();
  /** The radio follows the hands: the arrow to the left holds it open, as in Grand Theft Auto. */
  function tuneBy(now: Hands | undefined) {
    const held = Boolean(wheel && !paused && now && now.cross[0] < 0);
    if (held !== tuning) turnRadio((tuning = held) ? "hold" : "letGo");
    const turned = leaned(radio.open && now ? now.right[0] : 0);
    if (turned) turnRadio(turned);
  }
  let hands: Hands | undefined,
    listening = 0,
    told = "";
  const helmed: Helmed = {
    device: "keys",
    paused: false,
    charted: false,
    silent: false,
    hurt: false,
    sign: 0,
    dead: false,
    gaze: gazeNow(),
    afoot: false,
    offered: "",
    riding: false,
  };
  /** Whether nobody has clicked, tapped or pressed a key yet, before which a browser plays nothing. A controller does not count. */
  const untouched = () => navigator.userActivation?.hasBeenActive === false;
  /** What someone on foot could take now. */
  const offering = () => (!foot || foot.doing || foot.riding ? "" : cycle ? "bicycle" : offer !== undefined ? "car" : "");
  /** Tells the page which signs to show, when that changes. */
  function tellHelm(device = helmed.device) {
    helmed.device = device;
    helmed.paused = paused;
    helmed.charted = charted;
    helmed.hurt = paused && Boolean(wheel && life.street()?.fleet.marks?.harm(wheel.at.car));
    helmed.sign = wheel?.at.sign ?? 0;
    helmed.dead = wheel?.at.dead ?? false;
    helmed.gaze = gazeNow();
    helmed.afoot = Boolean(foot);
    helmed.offered = offering();
    helmed.riding = Boolean(foot?.riding);
    helmed.silent = device !== "keys" && (untouched() || Boolean(wheel?.sound.held));
    const now = JSON.stringify(helmed);
    if (now === told) return;
    told = now;
    canvas.dispatchEvent(new CustomEvent<Helmed>("helm", { detail: { ...helmed } }));
  }
  /** Changes how the camera turns in the hand. */
  function gaze(to: Partial<Gaze>) {
    setGaze(to);
    tellHelm();
  }
  /** Asks the controller what the hands do, and acts on what was pressed. */
  function attend() {
    // Behind another window the browser may go on telling what was held last.
    if (!document.hasFocus()) {
      hands = undefined;
      return;
    }
    const had = hands;
    hands = controller.read();
    if (!hands) {
      if (!had) return;
      motors.stop();
      tuneBy(undefined);
      if (me() && helmed.device !== "keys") pause(true);
      tellHelm("keys");
      turn();
      return;
    }
    if (atMenu) {
      if (whole && (hands.presses.includes("cross") || hands.presses.includes("pause")))
        canvas.dispatchEvent(new Event("depart"));
      return;
    }
    if (hands.busy) {
      if (wheel?.mute && !untouched()) speak();
      tellHelm(hands.make);
    }
    tuneBy(hands);
    for (const press of hands.presses)
      if (press === "map" && me()) chart(!charted);
      else if (charted) {
        if (press === "circle" || press === "pause") chart(false);
      } else if (press === "door") {
        if (paused) pause(false);
        else if (me()) door();
        else void drive(walking ? 6 : 60);
      } else if (!me()) continue;
      else if (press === "pause") pause(!paused);
      else if (radio.open) {
        if (press === "back") turnRadio("previous");
        else if (press === "view") turnRadio("next");
        else if (press === "cross") turnRadio("flip");
      }
      else if (press === "view" && !paused) changeView();
      else if (press === "view" && paused) repair();
      else if (press === "jump" && !paused) foot?.jump();
      else if (press === "cross" && paused) pause(false);
      else if (press === "circle" && paused) rise();
      else if (paused && (press === "less" || press === "more"))
        gaze({ speed: beside(gazeNow().speed, press === "less" ? -1 : 1) });
      else if (paused && (press === "up" || press === "down"))
        gaze({ flipped: !gazeNow().flipped });
      else if (paused && press === "back") hour.hold(!day.clock.still);
    // While the streets stand still, the pedals turn the clock.
    const pressed = pedalled(paused && !charted ? hands.gas - hands.brake : 0);
    if (pressed) hour.turn(pressed === "next" ? 1 : -1);
    if (hands.busy || had?.busy) turn();
  }
  // While one is there, the page listens to it even when nothing needs drawing.
  function listen() {
    listening = 0;
    if (signal.aborted || document.visibilityState === "hidden") return;
    if (ready) attend();
    if (inHand().some(Boolean)) listening = requestAnimationFrame(listen);
  }
  const beginListening = () => {
    listening ||= requestAnimationFrame(listen);
  };
  for (const event of ["gamepadconnected", "gamepaddisconnected"])
    window.addEventListener(event, beginListening, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState === "hidden") motors.stop();
      else if (inHand().some(Boolean)) beginListening();
    },
    { signal },
  );
  if (inHand().some(Boolean)) beginListening();
  // Whether the view changed since a picture of it was kept.
  let unkept = true;
  const day = daytime(light, dome, lens.look, hourFrom(params.get("hour")) ?? resumed?.hour);
  day.clock.still = params.get("clock") === "off";
  let minute = "";
  /** Tells the page the time in the streets, each minute of it. */
  function tellHour() {
    life.keepHours(day.clock.hour, day.clock.day);
    const now = clockFace(day.clock.hour) + day.clock.still;
    if (now === minute) return;
    minute = now;
    canvas.dispatchEvent(new CustomEvent<Told>("hour", { detail: hour.now() }));
  }
  const hour = {
    now: (): Told => ({ hour: day.clock.hour, still: day.clock.still }),
    choose(to: number) {
      day.choose(to);
      light.renew();
      tellHour();
      refresh();
    },
    /** Goes some hours on or back, to a full one. */
    turn(by: number) {
      const at = day.clock.hour;
      this.choose(by > 0 ? Math.floor(at + 1e-6) + by : Math.ceil(at - 1e-6) + by);
    },
    /** Stops the clock or lets it run. */
    hold(still: boolean) {
      day.clock.still = still;
      tellHour();
    },
  };
  function setSeason(season: Season) {
    shown.season = season;
    day.set(season);
    tellHour();
    center = [Infinity, Infinity];
    snow.value = season === "winter" ? 1 : 0;
    for (const part of up) part.setSeason(season);
    city?.setSeason(season);
    life.setSeason(season, day.sky);
    const turf = soil.grassTint.value;
    if (season === "autumn") turf.setRGB(1.16, 0.96, 0.82);
    else if (season === "spring") turf.setRGB(0.97, 1.08, 0.95);
    else turf.setRGB(1, 1, 1);
    light.renew();
    refresh();
  }
  const outside = (x: number, z: number) => !city?.near(x, z).some(({ rings }) => inside([x, z], rings)) && up.every((q) => q.open(x, z));
  // A roof well above the line of sight covers this point of the road.
  function covered(x: number, z: number) {
    const dx = camera.position.x - x,
      dz = camera.position.z - z,
      range = Math.hypot(dx, dz),
      rise = (camera.position.y - y(x, z)) / range;
    for (let d = 3; d < Math.min(range, 160) && d * rise < 22; d += 2) {
      const p: Point = [x + (dx / range) * d, z + (dz / range) * d];
      if (up.some((q) => q.over(...p).some(({ b }) => b.h + 1.2 > d * rise && inside(p, b.rings)))) return true;
    }
    return false;
  }
  const pen = lettering.getContext("2d")!;
  const lettersFont = getComputedStyle(canvas).fontFamily;
  // Each name is drawn once, then stamped along its street on every frame.
  const stamps = new Map<string, { image: HTMLCanvasElement; width: number }>();
  const lettersRatio = Math.min(devicePixelRatio, 2);
  function stamp(name: string, rank: number) {
    const known = stamps.get(name);
    if (known) return known;
    const image = document.createElement("canvas"),
      ink = image.getContext("2d")!;
    const font = `${rank ? 620 : 540} ${rank ? 13 : 12}px ${lettersFont}`;
    ink.font = font;
    const width = ink.measureText(name).width;
    image.width = Math.ceil((width + 8) * lettersRatio);
    image.height = Math.ceil(24 * lettersRatio);
    ink.scale(lettersRatio, lettersRatio);
    ink.font = font;
    ink.textBaseline = "middle";
    ink.lineJoin = "round";
    ink.lineWidth = 2.5;
    ink.strokeStyle = "#3b403e99";
    ink.fillStyle = "#d3d6d1";
    ink.strokeText(name, 4, 12);
    ink.fillText(name, 4, 12);
    const made = { image, width };
    stamps.set(name, made);
    return made;
  }
  let labels: Label[] = [];
  // Metres from the camera where a street name starts to fade, then disappears.
  const nameFade = 170,
    nameLimit = 250;
  let named: { from: readonly (readonly Candidates[])[]; all: Candidates[] } = { from: [], all: [] };
  /** The names of all streets that are close enough to be read. */
  function streetsNamed() {
    const { x, z } = target();
    const from = [...up.map(({ names }) => names), ...(city ? [city.names(x, z, nameLimit)] : [])];
    if (from.length !== named.from.length || from.some((list, k) => list !== named.from[k])) named = { from, all: merged(from) };
    return named.all;
  }
  function letter() {
    if (walking) {
      if (lettering.width) lettering.width = 0;
      labels.length = 0;
      return;
    }
    const width = canvas.clientWidth,
      height = canvas.clientHeight,
      ratio = lettersRatio;
    if (
      lettering.width !== Math.round(width * ratio) ||
      lettering.height !== Math.round(height * ratio)
    ) {
      lettering.width = Math.round(width * ratio);
      lettering.height = Math.round(height * ratio);
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    const v = new T.Vector3();
    labels = placeLabels(
      streetsNamed(),
      {
        width,
        height,
        project: (x, z) => {
          v.set(x, y(x, z), z);
          if (v.distanceTo(camera.position) > nameLimit) return;
          v.project(camera);
          if (v.z < 0 || v.z > 1) return;
          return [((v.x + 1) * width) / 2, ((1 - v.y) * height) / 2];
        },
        measure: (name, rank) => stamp(name, rank).width,
        hidden: covered,
      },
      labels,
    );
    for (const label of labels) {
      pen.save();
      pen.translate(label.x, label.y);
      pen.rotate(label.angle);
      const { image } = stamp(label.name, label.rank);
      const [px, pz] = label.at;
      const away = v.set(px, y(px, pz), pz).distanceTo(camera.position);
      pen.globalAlpha = T.MathUtils.clamp(
        (nameLimit - away) / (nameLimit - nameFade),
        0,
        1,
      );
      const w = image.width / ratio,
        h = image.height / ratio;
      pen.drawImage(image, -w / 2, -h / 2, w, h);
      pen.restore();
    }
  }
  const target = () => (walking ? camera.position : orbit.target);
  const notice = (words: string) =>
    canvas.dispatchEvent(new CustomEvent<string>("notice", { detail: words }));
  let atTheEnd = false;
  // Where each area lies that is built in detail.
  let zones: ZoneThere[] = plots.filter(({ area: a }) => a === area).map((plot) => ({ plot, zone: up[0].zone }));
  let edge: ReturnType<typeof boundary> | undefined;
  function raiseEdge({ plot, zone }: ZoneThere) {
    if (edge) work.give(`edge ${plot.slug}`, edge.build(zone, land.at, world));
  }
  const beyondZone = (x: number, z: number) => up.every(({ zone }) => zone.away(x, z) > 0);
  // The area someone is in, or was in last, and what they call the place where they are.
  let place = area,
    called = area.name;
  /** Tells when someone comes to another part of the city, and where the map ends. */
  function watchPlace() {
    const eye = me() ?? target();
    // The street between two areas belongs to both, so nobody goes to and fro in it.
    const holding = zones.filter(({ zone }) => zone.contains(eye.x, eye.z)),
      here = (holding.find(({ plot }) => plot.area === place) ?? holding[0])?.plot.area;
    const name = here?.name ?? city?.place(eye.x, eye.z) ?? called;
    if (!opening && ((here && here !== place) || name !== called)) {
      place = here ?? place;
      called = name;
      canvas.dispatchEvent(new CustomEvent<Whereabouts>("place", { detail: { area: place, name } }));
    }
    const at = me() ?? (walking ? camera.position : undefined);
    const crossed = edge?.follow(at, y);
    if (crossed) {
      heard?.pass(crossed.out);
      if (crossed.tell) notice(crossed.out
        ? text("Vous quittez la zone détaillée. Les bâtiments sont plus simples ici.", "You’re leaving the detailed area. Buildings are simpler here.")
        : text("Vous revenez dans la zone détaillée.", "You’re back in the detailed area."));
    }
    if (!city || !at) return;
    const ends = [-8, 8].some((d) => !city!.on(at.x + d, at.z) || !city!.on(at.x, at.z + d));
    if (ends && !atTheEnd) notice(text("La carte s’arrête ici pour l’instant", "The map ends here for now"));
    atTheEnd = ends;
  }
  // The parts that are on their way, and the one that someone wants to visit.
  const rising = new Map<string, Promise<Quarter | undefined>>();
  let visited: string | undefined;
  // Those that still give back what they took.
  const leaving = new Map<string, Promise<void>>();
  /** Puts up a part of the city beside those that stand, while the page goes on drawing. */
  function raisePart(plot: Plot) {
    const standing = up.find((q) => q.slug === plot.slug);
    if (standing) return Promise.resolve(standing);
    const known = rising.get(plot.slug);
    if (known) return known;
    const coming = (async () => {
      await leaving.get(plot.slug);
      const whileThere = untilGone(plot);
      const part = await quarter(stage, filesOf(plot, records, phone, whileThere), whileThere);
      up.push(part);
      const areaEdge = zones.find((item) => item.plot === plot);
      if (areaEdge) raiseEdge(areaEdge);
      part.group.visible = true;
      world.add(part.group);
      for (const one of part.parts) {
        // Each brings much to the graphics chip, so it gets there a little at a time first.
        lighten(one);
        for (const _ of sendOff(one, atATime)) await new Promise((next) => setTimeout(next, 40));
        signal.throwIfAborted();
        part.group.add(one);
        refresh();
        await new Promise((next) => setTimeout(next, 40));
        signal.throwIfAborted();
      }
      if (Number.isFinite(center[0])) {
        part.dress(...center);
        part.surround(...aimed, false);
        part.furnish(...furnished);
      }
      if (roads) await enterPart(part);
      await part.furnishFar(false);
      unscreened = true;
      changes(true);
      tellParts();
      return part;
    })();
    rising.set(plot.slug, coming);
    return coming
      .catch((error) => {
        if (!signal.aborted) console.warn(`${plot.area.name} unavailable`, error);
        return undefined;
      })
      .finally(() => rising.delete(plot.slug));
  }
  /** Takes a part of the city down: out of sight at once, and off the page and the chip a little at a time. */
  function takeDown(part: Quarter) {
    up.splice(up.indexOf(part), 1);
    surfaces.delete(part);
    lastX = NaN;
    controls.get(part.slug)?.abort();
    controls.delete(part.slug);
    for (const [one, of] of unasked) if (of === part) unasked.delete(one);
    world.remove(part.group);
    part.side.visible = false;
    leaving.set(
      part.slug,
      new Promise((left) =>
        work.give(`leaving ${part.slug}`, (function* () {
          wreck?.leave(part.slug, materialsOf(world.children.filter((one) => one !== wreck)));
          yield;
          yield* part.leave(world);
          leaving.delete(part.slug);
          left();
        })()),
      ),
    );
    unscreened = true;
    changes(true);
    tellParts();
  }
  function tellParts() {
    canvas.dispatchEvent(new Event("parts"));
    city?.detail(up.map(({ plot, data, edge }) => ({ quarter: city!.quarter(plot.area.quartier), heights: data.heights, edge })));
    openStreets();
  }
  /** Has the areas come up that someone gets close to, and those go that they left behind. */
  function tend(x: number, z: number) {
    if (rising.size || leaving.size) return;
    const { vx, vz } = wheel?.at.me ?? { vx: 0, vz: 0 };
    const range = walking ? 0 : orbit.getDistance();
    const { raise, leave } = nextArea(zones, up.map((q) => q.slug), { x, z, vx, vz, range, phone }, visited);
    if (leave) takeDown(up.find((q) => q.slug === leave)!);
    if (raise) void raisePart(zones.find(({ plot }) => plot.slug === raise)!.plot);
  }
  type Seen = Parameters<typeof tell>[0];
  const toldPlace = (works: Seen) => ({ x: works.site.x, z: works.site.z, name: works.site.site.permits[0].impact.street, works: tell(works) });
  let center: Point = [Infinity, Infinity];
  /** Moves everything that is only there close by to a new place, a little in each frame. */
  function dress(x: number, z: number) {
    for (const part of up) part.dress(x, z);
    furnish(x, z);
  }
  /** Rooms behind shop windows only show from close by, so more of them are furnished ahead. */
  function furnish(x: number, z: number) {
    const ahead = Math.min(20, Math.max(0, lead));
    for (const part of up) part.furnish(x - Math.sin(yaw) * ahead, z - Math.cos(yaw) * ahead);
    furnished = [x, z];
  }
  /**
   * The first way down to the street would wait for every program it draws with. While the view
   * rests high above, what stands there is put up out of sight, so that its programs are ready.
   */
  async function rehearse() {
    const t = target().clone();
    const high = () => !signal.aborted && !Number.isFinite(center[0]);
    for (const step of [
      () => dress(t.x, t.z),
      () => life.follow(camera, sight, t.x, t.z, 100),
      () => up.forEach(({ lanes }) => lanes.follow(t.x, t.z, 100)),
      () => void lens.prepare(world, camera),
    ]) {
      do await new Promise((next) => setTimeout(next, 120));
      while (high() && performance.now() - last < 400);
      if (!high()) return;
      step();
      while (work.waiting() && !signal.aborted) {
        work.advance(6);
        await new Promise((next) => setTimeout(next));
      }
      for (const part of up) part.rest();
      changed = true;
    }
  }
  const sendOff = sender(render),
    // Bytes that go to the graphics chip at once.
    atATime = phone ? 1 << 20 : 1 << 21;
  let sending: ReturnType<typeof sendOff> | undefined,
    newer = false;
  /** Has the graphics chip get what no picture showed yet, a little at a time, once the city stands. */
  function sendSoon() {
    if (!city || sending) return void (newer = true);
    newer = false;
    sending = sendOff(world, atATime);
    const step = () => {
      if (signal.aborted) return;
      if (!sending!.next().done) return void setTimeout(step, 40);
      sending = undefined;
      if (newer) sendSoon();
    };
    setTimeout(step, 40);
  }
  function proceed() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  /** Something in the world changed, or came. */
  function refresh() {
    changed = true;
    turn();
  }
  /** The view of it changed. */
  function turn() {
    if (!ready || signal.aborted) return;
    dirty = true;
    proceed();
  }
  // Keeps a moved map inside the district and level with its ground.
  function settle() {
    const t = orbit.target;
    // The rectangle around the whole city, or around what stands of it so far.
    const all = up.map(({ plot: { middle: [x, z], size: [w, d] } }) => ({ west: x - w / 2 + 40, east: x + w / 2 - 40, north: z - d / 2 + 40, south: z + d / 2 - 40 }));
    if (city) all.push(city.bounds);
    const [west, north] = (["west", "north"] as const).map((side) => Math.min(...all.map((one) => one[side]))),
      [east, south] = (["east", "south"] as const).map((side) => Math.max(...all.map((one) => one[side])));
    const x = T.MathUtils.clamp(t.x, west, east),
      z = T.MathUtils.clamp(t.z, north, south);
    const h = y(x, z) + Math.min(4, orbit.getDistance() * 0.08);
    camera.position.add(new T.Vector3(x - t.x, h - t.y, z - t.z));
    t.set(x, h, z);
    orbit.update();
    camera.updateMatrixWorld();
    turn();
  }
  const navigation = gestures(
    canvas,
    camera,
    orbit.target,
    () => !walking,
    settle,
    signal,
    () => {
      const { x, z } = target();
      orbitAt(x, z, 65, yaw, 1);
    },
  );
  const walkingAngle = () => (camera.aspect < 0.8 ? 94 : 71);
  // Whether the last frame drew a shadow map.
  let cast = false;
  let knowing = knowingIn(world);
  // What stays in place and may be hidden by the houses.
  const solids = () => [...up.flatMap((q) => q.solids), ...(city ? [city.group] : [])];
  let fixed = fixtures(solids());
  // Whether that has to be asked again.
  let unscreened = true,
    overdue = false;
  // How far ahead of the viewer the fronts are drawn in full, and around which place.
  let lead = 0,
    aimed: Point = [Infinity, Infinity],
    furnished: Point = [Infinity, Infinity];
  // For how many frames something that came has not been looked through, and how long the chores have paused.
  let tended = 0;
  let untidy = 0,
    idled = 0;
  const stood = new T.Vector3(),
    faced = new T.Quaternion();
  // How long the page worked on the last frame, in milliseconds.
  let busy = 0;
  const beat = cadence();
  const meter = params.get("fps") === "1" ? frameMeter(canvas, signal) : undefined;
  const stir = speck(canvas, signal);
  // When the place of whoever plays is written down next. A page that dies before that opens on the menu.
  let noting = Infinity;
  /** A phone short of memory ends the page without a word, so it always knows where to go on. */
  function noteSeat(time: number) {
    const at = me();
    if (!whole || atMenu || !at) return void (noting = Infinity);
    noting = Math.min(noting, time + 8000);
    if (time < noting) return;
    noting = time + 2000;
    remember(sessionStorage, { address: addressOf(location), season: shown.season, hour: day.clock.hour, stance: stance(), seat: [at.x, at.z] });
  }
  function draw(time: number) {
    const began = performance.now();
    frame = 0;
    if (atMenu && whole) return;
    if (!beat.due(time, Boolean(me()) && !paused && !opening, lens.softest || busy > 10)) {
      stir();
      return proceed();
    }
    const real = Math.min(0.075, (time - last) / 1000);
    last = time;
    takeovers.step(time);
    // Whoever looks for a station keeps some of their eyes on the road.
    lull += ((wheel && radio.open ? 0.4 : 1) - lull) * Math.min(1, real * 9);
    const dt = real * lull;
    const key = (s: string) => Number(keys.has(s));
    if (wheel) {
      if (!paused) driveOn(wheel, dt);
    } else if (foot) {
      if (!paused) walkOn(foot, dt);
    } else if (walking) {
      const [across, down] = hands ? strolled(hands) : [0, 0],
        [around, over] = gazedAt(...gazed(hands?.right ?? [0, 0]));
      const travel =
        T.MathUtils.clamp(
          forward + key("w") + key("arrowup") - key("s") - key("arrowdown") - down,
          -1,
          1,
        ) *
        dt *
        4.4;
      const side =
        T.MathUtils.clamp(key("d") - key("a") + across, -1, 1) * dt * 4.4;
      yaw +=
        dt *
        (1.5 * (key("arrowleft") - key("arrowright")) - 2.6 * around);
      pitch = T.MathUtils.clamp(pitch - dt * 1.7 * over, -1.25, 1.25);
      const p = camera.position;
      const x = p.x - travel * Math.sin(yaw) + side * Math.cos(yaw),
        z = p.z - travel * Math.cos(yaw) - side * Math.sin(yaw);
      if (
        (travel || side) &&
        within(x, z) &&
        outside(x, z)
      )
        p.set(x, y(x, z) + 1.67, z);
      // Setting off from a framed front opens the lens to the walking view.
      if (lensAngle && (travel || side)) {
        const usual = walkingAngle();
        lensAngle += (usual - lensAngle) * Math.min(1, dt * 2.5);
        if (usual - lensAngle < 0.3) lensAngle = 0;
      }
      camera.rotation.set(pitch, yaw, 0, "YXZ");
      if (forward || keys.size || hands?.busy) turn();
    } else {
      const [across, down] = hands ? strolled(hands) : [0, 0];
      const ahead = key("w") - key("s") - curved(down),
        right = key("d") - key("a") + curved(across);
      if (ahead || right) {
        // As fast on the screen from any height.
        const step = dt * orbit.getDistance() * 0.8;
        glide(camera, orbit.target, ahead * step, right * step);
        settle();
      }
    }
    if (life.playing() && !paused) bustle(dt);
    watchPlace();
    if (!opening && (tended += real) > 0.4) {
      tended = 0;
      const { x, z } = target();
      tend(x, z);
      city?.follow(x, z, walking ? 0 : orbit.getDistance());
    }
    const t = target(),
      r = walking ? 0 : orbit.getDistance();
    // Whether the viewer reached a new place, which is then dressed a little in each frame.
    let arrived = false,
      mirroring = false;
    if (r < 165 && Math.hypot(t.x - center[0], t.z - center[1]) > 32) {
      dress(t.x, t.z);
      arrived = true;
      center = [t.x, t.z];
      light.renew();
    } else if (walking && !wheel && Math.hypot(t.x - furnished[0], t.z - furnished[1]) > 14) furnish(t.x, t.z);
    // Fronts take a moment to make, and nobody in a car looks back at them: most of those drawn in
    // full lie ahead. While the car waits they stay where they are.
    const pace = wheel ? wheel.at.pace : 0;
    if (!wheel) lead = 0;
    else if (Math.abs(pace) > 4) lead = near * (pace > 0 ? 0.4 : -0.3);
    const aim: Point = [t.x - Math.sin(yaw) * lead, t.z - Math.cos(yaw) * lead];
    if (arrived || (r < 165 && Math.hypot(aim[0] - aimed[0], aim[1] - aimed[1]) > 32)) {
      for (const part of up) part.surround(...aim, opening);
      aimed = aim;
    }
    const view: View = { x: t.x, z: t.z, range: r, walking };
    let building = false;
    for (const part of up) {
      const now = part.show(view, arrived);
      building ||= now.building;
      unscreened ||= now.parked;
      if (now.renewed) light.renew();
    }
    camera.updateMatrixWorld();
    for (const { far } of up) if (far?.monuments.view(camera.position)) light.renew();
    light.follow(t.x, t.y, t.z, walking ? 20 : r);
    camera.fov = me()
      ? gameLens
      : walking
        ? lensAngle || walkingAngle()
        : 48;
    lens.look.haze(r + 900, r * 2.6 + 7000);
    lens.look.corners = T.MathUtils.clamp(r * 0.022, 1.1, 14);
    camera.near = walking ? 0.07 : Math.max(0.35, r / 100);
    camera.far = Math.max(4000, r * 3 + 3000);
    camera.updateProjectionMatrix();
    const shining = edge?.view(camera, walking, r, canvas.height / render.getPixelRatio(), dt, time, dirty && !paused);
    // The lawns on both sides of an edge look the same in both maps, so one part grows the grass for all.
    const below = partAt(camera.position.x, camera.position.z);
    for (const { paths } of up) {
      if (paths === below.paths) paths.grass.follow(camera, y(camera.position.x, camera.position.z));
      else paths.grass.visible = false;
    }
    const turned = sight.update(camera, walking && shown.municipal);
    unscreened ||= turned;
    if (turned) city?.look(sight, camera.far);
    motion.moving =
      !camera.position.equals(stood) || !camera.quaternion.equals(faced);
    stood.copy(camera.position);
    faced.copy(camera.quaternion);
    // A view that comes to rest gets back the parts a moving one can spare.
    const share = lens.detail(dirty, Boolean(wheel || foot)),
      settled = share !== fineness.share;
    fineness.share = share;
    const pixel = (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / render.domElement.height;
    for (const part of up) part.look(sight, pixel, dirty, turned || changed || arrived || building || settled);
    // The light of the lamps has its own small share of a frame, as it leaves no shadow to renew.
    // From high up a part of the city without its light is plain to see, so it gets more there.
    if (life.lightUp(t.x, t.z, opening || !whole ? 8 : day.light.lamps > 0 ? (r > 500 ? 4 : 1.2) : 0.5, r)) lens.reset();
    if (dirty) {
      // The fronts and the street are dressed in turns, each within a frame.
      if (!arrived) {
        life.follow(camera, sight, t.x, t.z, r, wheel || foot ? lens.resolution : 1);
        for (const { lanes } of up) lanes.follow(t.x, t.z, r);
        // What stands on the street is built in the time a frame can spare.
        // A frame that sorts the view anew has none, unless that goes on for long.
        idled = motion.moving && !opening && turned && idled < 3 ? idled + 1 : 0;
        if (!idled && work.advance(opening ? 24 : motion.moving ? 4 : 9)) {
          light.renew();
          changed = true;
        }
      }
      // Nothing in the world moves by itself, so only what came needs its place worked out.
      if (changed || arrived || building) {
        world.updateMatrixWorld();
        untidy ||= 1;
        changed = false;
      } else if (untidy && (!turned || ++untidy > 6)) {
        // The rest of what goes with it can wait for a quieter frame.
        lighten(world);
        sendSoon();
        knowing = knowingIn(world);
        fixed = fixtures(solids());
        unscreened = true;
        untidy = 0;
      }
      // Nobody sees the frames under the cover, so they only gather what the first picture shows.
      if (opening) return proceed();
      // The margin of the view lasts until the frame after it was sorted anew.
      if (unscreened && (!turned || sight.abrupt || !motion.moving || overdue)) {
        screenOff(fixed, sight);
        unscreened = overdue = false;
      } else overdue = unscreened;
      lens.reset();
      const others = [...up.flatMap(({ paths, bikeRoutes }) => [paths.grass, bikeRoutes]), ...(edge?.walls.values() ?? [])];
      mirroring = lit && up.map(({ far }) => Boolean(far?.water?.reflect(render, world, camera, others, walking))).some(Boolean);
    }
    lit = true;
    const casting = light.refresh(render, work.waiting(), motion.moving || (life.playing() && !paused));
    if (casting) lens.reset();
    if (dirty || casting || cast) hideUnseen(knowing, camera, casting);
    cast = casting;
    const flowing = up.map(({ far }) => far?.water?.flow(camera, time, dirty) ?? false).some(Boolean) || Boolean(shining);
    for (const { far } of up) far?.water?.frame(lens.taken);
    const improving = lens.take(world, camera, light.frame, flowing, dirty, busy, beat.span);
    if (dirty) unkept = true;
    // Copying the picture waits for the chip, so it is left until there is nothing more to draw.
    else if (unkept && whole && (!improving || (flowing && lens.taken > 12))) {
      unkept = false;
      keep(sessionStorage, canvas, {
        address: addressOf(location),
        season: shown.season,
        hour: day.clock.hour,
        stance: stance(),
      });
    }
    if (improving) {
      if (flowing) setTimeout(proceed, up.find(({ far }) => far?.water)?.far!.water!.beat ?? 1000 / 30);
      else proceed();
    }
    canvas.dataset.frames = String(lens.taken);
    meter?.(whole && !atMenu && !paused && Boolean(wheel || foot));
    noteSeat(time);
    const waiting =
      up.some(({ architecture, blocks }) => architecture.waiting() || blocks.waiting(90)) || work.waiting();
    // Something missing right beside the viewer is worth telling apart.
    const bare = waiting && up.some(({ architecture, blocks }) => !architecture.settled(30) || blocks.waiting(30));
    canvas.dataset.waiting = bare ? "beside" : waiting ? "yes" : "no";
    frames++;
    // The streets around a car never come to rest.
    if (!whole && (hasty ? frames > 1 : !waiting && lens.taken > 1)) {
      whole = true;
      if (hasty) {
        // Keep the large ground textures and distant blocks off the first two frames.
        uncover();
        up[0].surround(target().x, target().z, false);
      }
      canvas.dispatchEvent(new Event("whole"));
      if (!phone && !Number.isFinite(center[0])) rehearse();
    }
    if (dirty) {
      canvas.dataset.range = r.toFixed(2);
      const heading = walking ? yaw : orbit.getAzimuthalAngle();
      canvas.dataset.center = [t.x, t.z, heading]
        .map((n) => n.toFixed(3))
        .join();
      letter();
      lettering.dataset.names = labels.map((l) => l.name).join("|");
      position(
        heading,
        !walking && orbit.getPolarAngle() < 0.05,
        walking,
        wheel && {
          pace: wheel.at.pace,
          gear: wheel.at.gauges.gear,
          revs: wheel.at.gauges.turns / wheel.at.gauges.redline,
        },
        walking ? undefined : preview(t.x, t.z, time),
      );
      dirty = false;
    }
    if (up.some(({ architecture }) => architecture.eager()) || arrived || turned || untidy || unscreened || mirroring || work.waiting() || takeovers.busy || (day.light.lamps > 0 && life.unlit())) turn();
    busy = performance.now() - began;
  }
  /** What was not asked yet for what gives way in it, and the part of the city it belongs to. */
  const unasked = new Map<(breaker: Breaker) => Breakables | undefined, Quarter>();
  /** Puts what gives way in the path of the cars as soon as each part of the scene knows its own. */
  function gatherBreakables() {
    for (const [ask, part] of unasked) {
      const { roads } = part;
      const found = roads && ask(wreck!.breaker(part.slug));
      if (!found) continue;
      unasked.delete(ask);
      roads.fence(found.walls ?? []);
      for (const post of found.posts ?? []) roads.post(post);
      if (found.near) roads.ask(found.near);
      wreck!.expect(found.samples);
      void poised(wreck!);
    }
  }
  /** What cars that ran into a house since the last frame took off it. They leave a scar on its wall. */
  function runInto() {
    const taken: Broken[] = [];
    for (let i = 0; i < pile!.clashing; i++) {
      const { x, z, nx, nz, vx, vz, hard, a, b } = pile!.clashes[i];
      if (b >= 0 || hard < 2.5) continue;
      const out: Point = [nx, nz],
        floor = roads!.level(x, z);
      const mass = wheel?.at.car === a ? wheel.at.me.mass : 1.5;
      const by = { ...body(x + nx * 1.5, z + nz * 1.5, 0, 2, 1, 1.4, mass), vx, vz };
      const blow = { at: [x, z] as Point, floor, out, hard, by };
      for (const { slug, architecture, fronts } of up) for (const part of [architecture.trims, fronts]) taken.push(...part.smash(blow, wreck!.breaker(slug)));
      if (hard < 5 || roads!.solid.house([x + nx * 0.4, z + nz * 0.4], [x - nx * 0.6, z - nz * 0.6]) === 1) continue;
      const [u, w] = up.map(({ architecture }) => architecture.trims.front([x, z], out)).find(Boolean) ?? [x, z];
      wounds!.leave([u + nx * 0.02, floor + 0.62, w + nz * 0.02], out, hard);
      wreck!.crumbs([u, floor + 0.7, w], out, hard);
      for (let k = 0; k < (phone ? 3 : 6); k++)
        trail!.puff({ kind: "dust", at: [u + nx * 0.3, floor + 0.3 + k * 0.2, w + nz * 0.3], way: [nx * 1.2 + (k % 3) - 1, 0.7, nz * 1.2 + (k % 2) - 0.5], strength: Math.min(1, hard * 0.07) });
    }
    return taken;
  }
  /** What was broken flies about and comes to rest. */
  function crumble(dt: number) {
    if (unasked.size) gatherBreakables();
    if (wheel) for (const { architecture, trims } of up) architecture.trims.follow(wheel.at.me.x, wheel.at.me.z, 80, trims);
    const blow = wreck!.strike([...roads!.solid.broken(), ...runInto()], snow.value > 0.5);
    if (blow) {
      heard?.breaks(blow.stuff, blow.hard);
      if (!calm) wheel?.at.camera.shake(Math.min(9, blow.hard * 0.45));
      changed = true;
    }
    if (wreck!.advance(dt)) light.renew();
    for (const at of up.flatMap(({ side }) => side.torn())) embers!.fly(phone ? 18 : 40, at, [0, 0.6, 0], 2.4, roads!.level(at[0], at[2]));
  }
  /** Someone was hit: it is heard, and felt by whoever did it or was hit. */
  function feel(knock: Knock) {
    const { what, vx, vz, speed, car } = knock;
    if (what === "player") {
      if (!foot || foot.doing === "fall") return;
      foot.fall({ vx, vz, high: 0.55 });
    }
    heard?.struck(knock);
    if (what === "shoulder") foot?.bump();
    else if (what !== "player" && car !== wheel?.at.me) return;
    if (!calm) wheel?.at.camera.shake(Math.min(5, speed * 0.4));
    const hard = Math.min(1, speed / 13);
    if (helmed.device !== "keys") motors.shake({ strong: 0.2 + 0.6 * hard, weak: 0.3 + 0.4 * hard, length: 110 + 160 * hard });
  }
  /** The traffic and the people go on for a moment. */
  function bustle(dt: number) {
    const { x, z } = me() ?? camera.position;
    // A car that someone jumped out of rolls on.
    if (!wheel) {
      if (pile!.advance(dt).length) light.renew();
      trail!.drift(dt);
    }
    embers!.drift(dt);
    debris!.advance(dt, x, z, wheel?.at);
    crumble(dt);
    walker?.tend(dt);
    for (let i = 0; i < pile!.clashing; i++) {
      const clash = pile!.clashes[i];
      if (clash.a !== wheel?.at.car && clash.b !== wheel?.at.car) heard?.clash(clash, clash.hard);
    }
    if (!wheel && timber?.advance(dt)) light.renew();
    const honks = life.advance(dt, wheel?.at, x, z, sight, light, pile!, here(), wreck!.lying(), walker?.cycles());
    for (const by of honks) heard?.honk(by);
    for (const knock of life.knocks()) feel(knock);
    heard?.around(dt, { x: camera.position.x, z: camera.position.z, yaw }, {
      passers: life.passers(),
      season: shown.season,
      night: day.light.night,
      crossing: life.crossing(x, z),
      foot: wheel || foot?.doing === "enter" ? undefined : roads!.under(x, z),
      steps: foot?.footfalls,
    });
    if (day.advance(dt)) tellHour();
    turn();
  }
  let gameLens = 54;
  const carMiddle = new T.Vector3();
  /** Looks at the player from somewhere. */
  function take(shot: Shot) {
    lastShot = shot;
    const { eye, at, lens: angle, lean } = shot;
    gameLens = angle;
    camera.position.fromArray(eye);
    const [dx, dy, dz] = at.map((v, i) => v - eye[i]);
    yaw = Math.atan2(-dx, -dz);
    pitch = Math.atan2(dy, Math.hypot(dx, dz));
    camera.rotation.set(pitch, yaw, lean, "YXZ");
  }
  /** The player as others see them, once their shape is there. */
  function here() {
    if (foot) return foot.person;
    const at = wheel && rouse()?.drive(wheel.at.car, wheel.at.me.steer);
    if (at) at.unseen = wheel!.at.camera.view === "bonnet" && !joining;
    return at;
  }
  const treads = floors((x, z) => roads!.footLevel(x, z));
  /** Benches, and the steps of stairs that are there so far. */
  const seats = (x: number, z: number, room: number) => up.flatMap((q) => q.seats(x, z, room)).concat(city?.seats(x, z, room) ?? []);
  const climb = (x: number, z: number) => up.forEach((q) => q.climb(x, z, treads));
  let walker: Player | undefined;
  /** Readies the one who walks. Says no until their shape has come. */
  function rouse() {
    const star = life.star(),
      street = life.street();
    if (walker || !star || !street) return walker;
    const { fleet } = street;
    const ways: Ways = {
      hold: roads!.solid.hold,
      shut: roads!.shut,
      floor: treads.under,
      blocked: treads.blocked,
      cars: (x, z) =>
        fleet.nearby(x, z, 4).map((n): Box => {
          const [u, , v, heading, model] = fleet.row(n);
          return [u, v, heading, ...fleet.halves[Math.floor(model)]];
        }),
    };
    return (walker = player(
      star.moves,
      star.shape,
      ways,
      { sight: (from, to) => roads!.solid.sight(from, to, true), posts: roads!.solid.posts, open: treads.open },
      {
        fleet,
        cabin: life.cabin,
        open: life.open,
        speed: (car) => {
          const slid = pile?.awake.get(car);
          return slid ? [slid.vx, slid.vz] : (life.speedOf(car) ?? [0, 0]);
        },
      },
      roads!.footLevel,
      (x, z, reach) => up.flatMap((q) => q.cycles(x, z, reach)),
    ));
  }
  /** What the hands ask of someone on foot. */
  function wished(way: number): Wish {
    const key = (...names: string[]) => Number(names.some((name) => keys.has(name)));
    const [across, down] = hands ? strolled(hands) : [0, 0];
    const ahead = key("w", "arrowup") - key("s", "arrowdown") - down + stride.ahead,
      right = key("d", "arrowright") - key("a", "arrowleft") + across + stride.aside;
    const one = (v: number) => T.MathUtils.clamp(v, -1, 1);
    return {
      way: way + Math.atan2(-right, ahead),
      push: Math.min(1, Math.hypot(ahead, right)),
      sprint: keys.has("shift") || Boolean(hands?.sprint) || stride.sprint,
      ahead: one(ahead + (hands ? hands.gas - hands.brake : 0)),
      aside: one(hands ? curved(right) : right),
    };
  }
  /** One frame on foot. */
  function walkOn(who: Player, dt: number) {
    const { fleet } = life.street()!;
    const { x, z } = who.me;
    roads!.approach(x, z);
    climb(x, z);
    const [around, over] = gazed(hands?.right ?? [0, 0]);
    who.camera.lean(...gazedAt(-around, over));
    if (down) who.camera.look(0, 0);
    const before = who.doing;
    const { shot, seated } = who.advance(dt, wished(who.camera.way), camera.aspect < 0.8, () => {
      const { x, z } = who.me;
      return fleet.nearby(x, z, 9).map((n): Bulk => {
        const [u, , v, heading, model] = fleet.row(n),
          m = Math.floor(model);
        return [u, v, heading, ...fleet.halves[m], fleet.heights![m]];
      });
    });
    take(shot);
    lens.look.follow(carMiddle.set(who.me.x, who.me.y + 1, who.me.z));
    if (before === "walk" && who.doing === "enter" && offer !== undefined) {
      // Whoever sat there gets out behind the open door.
      const [u, , v, heading] = fleet.row(offer),
        { x, z } = who.me;
      life.oust(offer, [x - Math.cos(heading) * 1.1, z + Math.sin(heading) * 1.1]);
      heard?.open();
      if (Math.hypot(u - x, v - z) < 9) light.renew();
    }
    if (seated !== undefined) {
      sit(seated, heard ?? noSound(), !heard);
      joining = flow(shot, 1.1);
      const { camera, me } = wheel!.at;
      astern = turnBetween(who.camera.way, me.heading);
      camera.look(-astern, 0);
    } else {
      if (!who.doing && (offered += dt) > 0.15) {
        offered = 0;
        offer = who.near();
        // Whatever is closest is meant.
        cycle = who.cycleNear(offer === undefined ? 2 : 1.3);
      }
      if (helmed.offered !== offering() || helmed.riding !== who.riding) tellHelm();
    }
    turn();
  }
  /** What someone at a door does: gets out of the car or off the bicycle, or takes the one at hand. */
  function door() {
    if (paused) return;
    if (wheel) return getOut();
    if (foot?.riding) return void foot.dismount();
    if (!foot || foot.doing) return;
    // Without anything at hand it is the nearest a few steps away.
    if (!cycle && offer === undefined && foot.near(5) === undefined) cycle = foot.cycleNear(5);
    if (cycle && foot.mount(cycle)) {
      cycle = undefined;
      return tellHelm();
    }
    if (offer === undefined || (life.street()?.fleet.marks?.harm(offer)?.faults.engine ?? 0) >= 1) offer = foot.near(5);
    if (offer !== undefined && foot.enter(offer)) life.halt(offer);
  }
  /** One frame at the wheel. */
  function driveOn({ at, sound }: NonNullable<typeof wheel>, dt: number) {
    const held = (...names: string[]) =>
      Number(names.some((name) => keys.has(name)));
    const typed = held("a", "arrowleft") - held("d", "arrowright");
    const stick = hands ? -curved(hands.left[0]) : 0;
    const controls = {
      pedal: pedals(
        Math.max(held("w", "arrowup"), hands?.gas ?? 0),
        Math.max(held("s", "arrowdown"), hands?.brake ?? 0),
        at.pace,
      ),
      wheel: thumb || typed || stick,
      handbrake: keys.has(" ") || Boolean(hands?.handbrake && !radio.open),
      direct: Boolean(thumb || (!typed && stick)),
      press: hands?.gas ? ("trigger" as const) : phone ? ("thumb" as const) : ("key" as const),
    };
    if (stopping) {
      Object.assign(controls, { pedal: at.pace > 0.6 ? -1 : 0, handbrake: true, wheel: 0 });
      if ((stopping += dt) > 5 || (Math.hypot(at.me.vx, at.me.vz) < 0.25 && !at.pushed.has(at.car))) return stepOut();
    }
    climb(at.me.x, at.me.z);
    const { knock, rested } = at.advance(dt, controls);
    if (at.sign !== helmed.sign || at.dead !== helmed.dead) tellHelm();
    roughen(Math.round((life.street()?.fleet.marks?.harm(at.car)?.faults.radio ?? 0) * 4) / 4);
    const { gauges } = at,
      winter = snow.value > 0.5;
    let hit = knock;
    const loose = up.flatMap(({ side, things }) => [...(things?.struck(at.me) ?? []), ...side.struck(at.me)].map((one): [StreetSide, ...typeof one] => [side, ...one]));
    for (const [side, kind, row] of loose) {
      life.knockOver(side, kind, row, at.me);
      sound.fell(kind, at.pace);
      hit = Math.max(hit, knockedOver(kind, at.me));
      changed = true;
    }
    const felt = timber!.hit(roads!.solid.struck(), at.me);
    if (felt.broke) sound.snap(felt.broke, at.pace);
    else if (felt.rustle) sound.rustle(felt.rustle);
    hit = Math.max(hit, felt.jolt);
    const fallen = life.tumble(dt),
      felled = timber!.advance(dt);
    if (rested.length || fallen || felled) light.renew();
    sound.follow(gauges, {
      honking: keys.has("h") || Boolean(hands?.horn),
      build: at.build,
    });
    sound.knock(knock);
    if (hit > knock && !calm) at.camera.shake(hit * 0.7);
    if (helmed.device !== "keys") {
      const shake = shakeOf({ ...gauges, knock: hit }, winter);
      if (shake) motors.shake(shake);
    }
    trail?.follow(dt, at, winter);
    const [around, over] = gazed((!radio.open && hands?.right) || [0, 0]);
    at.camera.lean(...gazedAt(-around, over));
    // It waits for as long as the picture is held.
    if (down) at.camera.look(0, 0);
    at.camera.behind(lookingBack || Boolean(hands?.behind));
    const from = camera.position.clone();
    if (astern) {
      const by = Math.abs(astern) < 0.01 ? astern : astern * (1 - Math.exp(-3.2 * dt));
      at.camera.look(by, 0);
      astern -= by;
    }
    let shot = at.chase(dt, camera.aspect < 0.8);
    if (joining) {
      shot = joining.to(shot, dt);
      if (joining.done) joining = undefined;
    }
    lens.look.follow(carMiddle.set(at.me.x, at.height + 0.6, at.me.z));
    take(shot);
    if (
      at.moving ||
      joining ||
      stopping ||
      keys.size ||
      thumb ||
      hands?.busy ||
      fallen !== undefined ||
      felled !== undefined ||
      from.distanceTo(camera.position) > 0.001
    )
      turn();
  }
  /** Stops the world while someone plays, or lets it go on. */
  function pause(on: boolean) {
    if (!me() || paused === on) return;
    paused = on;
    if (!on) charted = false;
    turnRadio("close");
    keys.clear();
    motors.stop();
    stride = { aside: 0, ahead: 0, sprint: false };
    (wheel?.sound ?? heard)?.pause(on);
    tellHelm();
    turn();
  }
  /** Opens the simplified map over the still streets, or closes it and goes on. */
  function chart(on: boolean) {
    if (!me() || charted === on) return;
    if (!on) return pause(false);
    charted = true;
    if (paused) tellHelm();
    else pause(true);
  }
  /** Makes the car at hand whole, and drives on. */
  function repair() {
    if (!wheel) return;
    pile!.mend(wheel.at.car);
    pause(false);
  }
  /** Leaves the game for the map above. */
  function rise() {
    const { x, z } = target();
    orbitAt(x, z, 365, yaw, 0.91);
    remember(sessionStorage, { address: addressOf(location), season: shown.season, hour: day.clock.hour, stance: stance() });
  }
  /** Goes on to the next place to watch from. */
  function changeView() {
    if (foot) {
      const { camera } = foot;
      camera.view = sights[(sights.indexOf(camera.view) + 1) % sights.length];
      return turn();
    }
    if (!wheel) return;
    const { camera } = wheel.at;
    camera.view = views[(views.indexOf(camera.view) + 1) % views.length];
    turn();
  }
  /** Browsers play nothing before the first touch, so a car that waits at the start is heard from then on. */
  function speak() {
    if (!wheel || atMenu) return;
    if (wheel.mute) Object.assign(wheel, { sound: (heard ??= carSound()), mute: false });
    else wheel.sound.wake();
  }
  for (const act of ["pointerdown", "pointerup", "click", "keydown"])
    window.addEventListener(act, speak, { capture: true, passive: true, signal });
  let equipped: Promise<void> | undefined;
  /** Readies what a car can meet and break, a little at a time. */
  async function equip(roads: WholeTown, street: NonNullable<ReturnType<typeof life.street>>) {
    await breath().take();
    air = fallout(phone);
    timber = wholeWoods(() => up, air);
    await poised(air);
    world.add(air);
    wreck = wreckage(phone, roads.level, air, () => embers, {
      level: (x, z) => roads.level(x, z) + roofAt(street.fleet, x, z),
      wall: ([x, z], [u, v], reach) => roads.solid.house([x, z], [x + u * reach, z + v * reach]) * reach,
    });
    wounds = scars(phone);
    await poised(wounds);
    world.add(wounds);
    wreck.expect([up[0].architecture.sample(), ...(city?.samples() ?? [])]);
    await poised(wreck);
    world.add(wreck);
    await Promise.all(up.map(enterPart));
    gatherBreakables();
    changed = true;
  }
  const entered = new WeakMap<Quarter, Promise<void>>();
  /** Readies the streets of a part of the city for someone who plays, once. Before there is anything to break, `equip` still has all of them ahead. */
  async function enterPart(part: Quarter) {
    if (!wreck) return;
    if (!entered.has(part)) entered.set(part, readyPart(part));
    await entered.get(part);
  }
  async function readyPart(part: Quarter) {
    const { fleet } = life.street()!;
    // There are as many trees to ask for as cars, so the cars are sorted by the square they stand in.
    const cars = bySquare(fleet.nearby(0, 0, Infinity), (n) => [fleet.row(n)[0], fleet.row(n)[2]]),
      room = 3.2;
    const taken = (x: number, z: number) => {
      for (let u = Math.floor((x - room) / yard); u <= Math.floor((x + room) / yard); u++)
        for (let v = Math.floor((z - room) / yard); v <= Math.floor((z + room) / yard); v++)
          if (cars(u, v).some((n) => Math.abs(fleet.row(n)[0] - x) < room && Math.abs(fleet.row(n)[2] - z) < room)) return true;
      return false;
    };
    await part.enter(roads!, { air: air!, breaker: wreck!.breaker(part.slug), level: roads!.level, taken });
    if (up.includes(part)) for (const ask of part.breakables()) unasked.set(ask, part);
  }
  // Before play only the pavement outlines are needed to choose a car.
  const surfaces = new Map<Quarter, { walk: ReturnType<typeof covers>; road: ReturnType<typeof covers> }>();
  function onRoad(x: number, z: number) {
    if (roads && !surfaces.size) return roads.under(x, z) === "road";
    let road = false;
    for (const part of up) {
      let ground = surfaces.get(part);
      if (!ground) {
        const { walk, road, junction } = part.data;
        ground = { walk: covers(walk), road: covers([...road, ...junction]) };
        surfaces.set(part, ground);
      }
      if (ground.walk(x, z)) return false;
      road ||= ground.road(x, z);
    }
    return road || Boolean(city && beyondZone(x, z));
  }
  function departure(fleet: Fleet, x: number, z: number, reach: number) {
    const car = carToTake(fleet, x, z, reach, onRoad) ??
      (reach < 60 ? undefined : carToTake(fleet, x, z, 500, onRoad));
    if (car === undefined) return;
    const [u, , v] = fleet.row(car);
    return { car, x: u, z: v };
  }
  // A streamed block can leave and its car numbers be reused.
  function stillParked(fleet: Fleet, at: { car: number; x: number; z: number }) {
    const row = fleet.row(at.car);
    return row[0] === at.x && row[2] === at.z;
  }
  let marked: ReturnType<typeof departure>;
  let lastX = NaN, lastZ = NaN, checked = 0;
  const pin = new T.Vector3();
  function preview(x: number, z: number, time: number): Departure | undefined {
    const fleet = life.street()?.fleet;
    if (!fleet) return;
    if (x !== lastX || z !== lastZ || time - checked > 350 ||
        (marked && !stillParked(fleet, marked))) {
      marked = departure(fleet, x, z, 60);
      lastX = x;
      lastZ = z;
      checked = time;
    }
    if (!marked) return;
    const [u, h, v] = fleet.row(marked.car);
    pin.set(u, h + 1, v).project(camera);
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const left = (1 + pin.x) * width / 2, top = (1 - pin.y) * height / 2;
    if (pin.z > 1 || pin.z < 0 || left < 56 || left > width - 56 ||
        top < 124 || top > height - 75 || (left > width - 178 && top > height - 174))
      return marked;
    return { ...marked, screen: [left, top] };
  }
  /** Gets into the nearest parked car. Says whether there was one. */
  async function drive(reach = 60, mute = false) {
    if (me()) return true;
    // Keep the selection from the tap while audio and the streets start.
    const chosen = !walking && !opening && reach === 60 ? marked : undefined;
    // Phones only play what was started by the tap itself.
    const sound = mute ? noSound() : (heard ??= carSound());
    sound.wake();
    /** Nobody drives after all. */
    const silence = () => {
      if (life.playing()) return;
      sound.stop();
      heard = undefined;
    };
    await up[0].side.bikes;
    if (opening) progress(4);
    // Starting the sound takes the browser a while, so the streets wait for the next turn.
    await breath().take();
    const street = life.street(),
      { x, z } = target();
    if (!street || signal.aborted || wheel) {
      silence();
      return Boolean(wheel);
    }
    await enliven(street);
    if (opening) progress(5);
    const car = chosen
      ? stillParked(street.fleet, chosen) ? chosen.car : undefined
      : departure(street.fleet, x, z, reach)?.car;
    if (car === undefined) {
      lastX = NaN;
      turn();
      silence();
      return false;
    }
    // The first car of a visit is looked at the longest.
    if (opening) street.fleet.spruce?.(car);
    const [u, , v] = street.fleet.row(car);
    await life.wake(roads!, u, v, car, seats, playingFrom);
    if (signal.aborted || wheel) {
      silence();
      return Boolean(wheel);
    }
    sit(car, sound, mute);
    return true;
  }
  let leaveOpen: (() => void) | undefined;
  /** The plain city is a map without any ground of its own, which stands beside the others and is told anew when one of them comes or goes. */
  function openStreets() {
    if (!roads) return;
    leaveOpen?.();
    const heights = Object.assign([], { cells: [-9, -9] as Point });
    const plain = drivenTown({ heights, walk: [], road: [], junction: [] }, (x, z) => city?.near(x, z) ?? [], [], undefined, undefined, undefined, roads.solid);
    plain.ask((i, j) => {
      const posts = city?.posts(i, j, 80);
      return posts && Promise.resolve({ posts });
    });
    leaveOpen = roads.join({ town: plain, heights, closed: () => false });
  }
  /** Readies the streets for someone who plays. */
  async function enliven(street: NonNullable<ReturnType<typeof life.street>>) {
    if (!roads) {
      roads = wholeTown(obstacles(), () => city && { ground: city.ground, closed: city.closed, holds: beyondZone });
      openStreets();
    }
    await (equipped ??= equip(roads, street));
    surfaces.clear();
    if (!trail) {
      trail = whirl(phone);
      trail.add((embers = sparks(phone)));
      await poised(trail);
      world.add(trail);
      changed = true;
    }
  }
  // Snow and ice take half of the grip.
  const hold = () => (snow.value > 0.5 ? 0.5 : 1);
  /** What crashes do from now on. */
  function brace({ fleet }: NonNullable<ReturnType<typeof life.street>>) {
    pile ??= pileup(fleet, roads!, hold, life.speedOf);
    debris ??= aftermath(fleet, pile, air!, embers!, roads!.level, trail!.puff);
  }
  /** Someone is at the wheel of a car from now on. */
  function sit(car: number, sound: CarSound, mute: boolean) {
    const street = life.street()!;
    radio.cars++;
    foot = offer = cycle = undefined;
    stopping = 0;
    navigation.cancel();
    // At the start of a visit someone may already hold a key.
    if (!opening) keys.clear();
    forward = thumb = 0;
    paused = charted = false;
    trail!.lift();
    brace(street);
    walking = true;
    orbit.enabled = false;
    wheel = {
      at: ride(street.fleet, car, roads!, hold, life.speedOf, pile),
      sound,
      mute,
    };
    canvas.dataset.start = [wheel.at.me.x, wheel.at.me.z].join();
    marked = undefined;
    lastX = NaN;
    wheel.at.camera.calm = calm;
    forget(sessionStorage);
    select(null);
    light.renew();
    tellHelm();
    refresh();
  }
  /** Leaves the car where it is, whose door falls shut after so many seconds. */
  function leaveCar(shut?: number) {
    if (!wheel) return;
    turnRadio("close");
    wheel.sound.park(shut);
    wheel.at.leave();
    motors.stop();
    lens.look.follow(undefined);
    wheel = undefined;
    thumb = 0;
    paused = lookingBack = false;
    stopping = 0;
    joining = undefined;
    astern = 0;
    tellHelm();
    keys.clear();
    // Nothing stays in the air.
    while (life.tumble(0.05) !== undefined);
    light.renew();
  }
  /** Ends the game: the streets are as quiet as before. */
  function goHome() {
    leaveCar();
    if (foot) {
      foot = offer = cycle = undefined;
      paused = charted = false;
      lens.look.follow(undefined);
      life.open(-1, 0);
      tellHelm();
    }
    heard?.stop();
    heard = undefined;
    roads?.solid.stand();
    wreck?.mend();
    wounds?.clear();
    if (timber?.stand()) light.renew();
    if (!life.playing()) return;
    pile?.end();
    walker?.tidy();
    life.hush();
    trail?.clear();
    embers?.clear();
    light.renew();
  }
  /** Stops the car to get out of it. */
  function getOut() {
    if (wheel && !stopping) {
      stopping = 1e-3;
      pause(false);
      turn();
    }
  }
  /** Gets out of the car that stands, and goes on beside it. */
  function stepOut() {
    if (!wheel) return;
    const { at } = wheel,
      { car, me } = at,
      from = lastShot!,
      way = yaw + Math.PI / 2;
    const free = (x: number, z: number) => outside(x, z) && Math.hypot(...roads!.solid.hold(x, z, 0.3).map((v, i) => v - [x, z][i])) < 0.05;
    const spot = at.door(free),
      who = rouse();
    // It stands on its wheels again, however it leaned as it stopped.
    life.street()!.fleet.row(car).set(at.footing);
    leaveCar(takes.leave * 0.9);
    if (who) {
      foot = who;
      if (!who.leave(car, from, way)) who.land(spot, me.heading, from);
      tellHelm();
    } else {
      yaw = me.heading - Math.PI / 2;
      pitch = lensAngle = 0;
      camera.position.set(spot[0], y(...spot) + 1.67, spot[1]);
    }
    refresh();
  }
  function orbitAt(
    x: number,
    z: number,
    r: number,
    angle = -0.38,
    tilt = 0.75,
  ) {
    navigation.cancel();
    goHome();
    walking = false;
    orbit.enabled = true;
    keys.clear();
    forward = 0;
    orbit.target.set(x, y(x, z) + Math.min(4, r * 0.08), z);
    camera.position.setFromSphericalCoords(r, tilt, angle).add(orbit.target);
    orbit.update();
    turn();
  }
  const stance = (): Stance =>
    foot
      ? { eye: [foot.me.x, foot.me.y + 1.67, foot.me.z], yaw, pitch: 0 }
      : walking
      ? { eye: camera.position.toArray(), yaw, pitch }
      : { eye: camera.position.toArray(), target: orbit.target.toArray() };
  function resume(to: Stance) {
    const [x, , z] = to.eye;
    if ("yaw" in to) {
      orbitAt(x, z, 20, to.yaw);
      walk();
      life.land([x, z]);
      ({ yaw, pitch } = to);
    } else {
      orbitAt(x, z, 20);
      orbit.target.fromArray(to.target);
    }
    camera.position.fromArray(to.eye);
    if (!walking) orbit.update();
    turn();
  }
  function inspect(p: Pole) {
    select({ x: p.x, z: p.z, name: text("Poteau ", "Pole ") + p.id, pole: p });
  }
  function focusPole(p: Pole) {
    orbit.minDistance = 4;
    orbitAt(p.x, p.z, 6.7, Math.atan2(p.normal[0], p.normal[1]), 1.46);
    orbit.target.y = y(p.x, p.z) + 2.32;
    camera.position.y = orbit.target.y + 0.38;
    orbit.update();
    inspect(p);
  }
  function go(row: Place) {
    if (row.tree) {
      orbitAt(row.x, row.z, row.scale!, -0.38, 0.24);
      return;
    }
    if (row.route) {
      orbitAt(row.x, row.z, 83, -0.74, 0.65);
      select(row);
      return;
    }
    if (row.pole) {
      focusPole(row.pole);
      return;
    }
    const f = row.face;
    if (f) {
      const [x, z] = atStreet(f.a, f.b, 0),
        [u, v] = atStreet(f.a, f.b, 1);
      if (row.shop) {
        const w = Math.hypot(f.a[0] - f.b[0], f.a[1] - f.b[1]);
        orbit.minDistance = 4;
        const range = shopRange(w, camera.aspect);
        const [sx, sz] = signTarget(row.shop, camera.aspect);
        orbitAt(
          sx,
          sz,
          range,
          Math.atan2(u - x, v - z) +
            (row.shop.style === "projecting" ? -0.72 : 0.08),
          1.41,
        );
        orbit.target.y = y(sx, sz) + 2.07;
        camera.position.y = orbit.target.y + 1.0;
        orbit.update();
        select(row);
        return;
      }
      orbitAt(
        x,
        z,
        Math.max(26, (row.roof?.h ?? 8) * 2.7),
        Math.atan2(u - x, v - z),
        1.02,
      );
    } else orbitAt(row.x, row.z, row.scale ?? 55);
    select(row.roof ? row : null);
  }
  /** The nearest place to one where someone can stand, or the same if there is none. */
  function openAt(x: number, z: number): Point {
    if (outside(x, z)) return [x, z];
    for (let r = 1; r < 90; r++)
      for (let a = 0; a < 6.28; a += 0.32) {
        const at: Point = [x + r * Math.cos(a), z + r * Math.sin(a)];
        if (outside(...at)) return at;
      }
    return [x, z];
  }
  /** Stands a viewer around the detailed areas on the ground anew, which gets finer as they come close to it. */
  function standAgain() {
    const { x, z } = target();
    if (me() || up.some((q) => q.holds(x, z))) return;
    if (!walking) return settle();
    const [u, v] = openAt(x, z);
    camera.position.set(u, y(u, v) + 1.67, v);
  }
  function walk(place?: Place | null) {
    const t = target(),
      px = t.x,
      pz = t.z;
    if (place?.roof && inspectFront(place)) return;
    let x = px,
      z = pz;
    const f = place?.face ?? (place?.roof ? partAt(x, z).nearestFace(place.roof, x, z) : up.map((q) => q.frontAt(x, z)).find(Boolean));
    lensAngle = 0;
    yaw = orbit.getAzimuthalAngle();
    pitch = 0.08;
    if (f) {
      const [a, c] = atStreet(f.a, f.b, 0);
      [x, z] = atStreet(f.a, f.b, f.setback + 1);
      yaw = Math.atan2(x - a, z - c) + (place?.face ? 0.19 : 1.09);
      pitch = place?.face ? 0.29 : 0.04;
    }
    if (!outside(x, z)) {
      const atPond = up.some(({ data }) => inside([x, z], data.jarry.pond));
      const [u, v] = openAt(x, z);
      if (atPond && (u !== x || v !== z)) {
        yaw = Math.atan2(u - x, v - z);
        pitch = -0.09;
      }
      [x, z] = [u, v];
    }
    navigation.cancel();
    goHome();
    walking = true;
    orbit.enabled = false;
    camera.position.set(x, y(x, z) + 1.67, z);
    life.land([x, z], place && f ? [f.a, f.b] : undefined);
    select(null);
    refresh();
  }
  function inspectFront(row: Place) {
    const roof = row.roof;
    if (!roof) return false;
    // A shop is looked at by itself, not with the whole wall it is part of.
    const face =
      (!row.shop && mainFace(roof, row.name)) ||
      row.face ||
      partAt(row.x, row.z).nearestFace(roof, row.x, row.z);
    if (!face) return false;
    const part = partAt(row.x, row.z),
      fit = row.shop ? undefined : part.drawings.get(row.name);
    const f = fit ? { ...face, a: fit.a, b: fit.b } : face;
    const h = row.shop ? 4.6 : (fit?.height ?? frontHeight(roof, face));
    const eye = part.eyeFor(f, h, camera.aspect, outside);
    if (!eye) return false;
    navigation.cancel();
    goHome();
    walking = true;
    orbit.enabled = false;
    keys.clear();
    forward = 0;
    const base = fit ? y(...atStreet(f.a, f.b, 0)) : y(...roof.center),
      level = y(eye.x, eye.z) + 1.7;
    yaw = eye.yaw;
    const top = Math.atan2(base + h - level, eye.range),
      foot = Math.atan2(base - level, eye.range);
    pitch = (top + foot) / 2;
    lensAngle = framing(
      top,
      -foot,
      Math.hypot(f.a[0] - f.b[0], f.a[1] - f.b[1]),
      eye.range,
      camera.aspect,
      walkingAngle(),
    );
    camera.position.set(eye.x, level, eye.z);
    life.land([eye.x, eye.z], [f.a, f.b]);
    select(null);
    refresh();
    return true;
  }
  function overview() {
    const { middle } = plotOf(place);
    orbitAt(
      middle[0] - 30,
      middle[1],
      Math.max(3820, Math.min(12500, 4380 / camera.aspect)),
      0,
      0.025,
    );
    select(null);
  }
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    camera.aspect = width / height;
    render.setDrawingBufferSize(width, height, pixelRatio(width, height, devicePixelRatio, phone));
    refresh();
  };
  const options = { signal };
  window.addEventListener("resize", resize, options);
  orbit.addEventListener("change", turn);
  const ray = new T.Raycaster();
  let tapped: { x: number; y: number; time: number } | undefined;
  let down:
    { x: number; y: number; dx: number; dy: number; id: number } | undefined;
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (down || e.button !== 0) {
        down = undefined;
        return;
      }
      down = {
        x: e.clientX,
        y: e.clientY,
        dx: e.clientX,
        dy: e.clientY,
        id: e.pointerId,
      };
      if (walking) canvas.setPointerCapture(e.pointerId);
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!walking || down?.id !== e.pointerId) return;
      const hung = wheel?.at.camera ?? foot?.camera;
      if (hung) {
        hung.look(
          ...gazedAt((down.dx - e.clientX) * 0.005, (e.clientY - down.dy) * 0.004),
        );
        down.dx = e.clientX;
        down.dy = e.clientY;
        turn();
        return;
      }
      yaw -= (e.clientX - down.dx) * 0.005;
      pitch = T.MathUtils.clamp(
        pitch - (e.clientY - down.dy) * 0.005,
        -1.25,
        1.25,
      );
      down.dx = e.clientX;
      down.dy = e.clientY;
      turn();
    },
    options,
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      down = undefined;
    },
    options,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      const p = down;
      down = undefined;
      if (
        me() ||
        p?.id !== e.pointerId ||
        Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6
      )
        return;
      if (!walking) {
        const time = performance.now();
        if (
          tapped &&
          time - tapped.time < 340 &&
          Math.hypot(p.x - tapped.x, p.y - tapped.y) < 22
        ) {
          tapped = undefined;
          select(null);
          navigation.doubleTap([p.x, p.y]);
          return;
        }
        tapped = { x: p.x, y: p.y, time };
      }
      ray.setFromCamera(
        new T.Vector2(
          (p.x / canvas.clientWidth) * 2 - 1,
          1 - (p.y / canvas.clientHeight) * 2,
        ),
        camera,
      );
      const [hit] = up.flatMap((q) => q.hit(ray.ray) ?? []).sort((a, b) => a.distance - b.distance);
      for (const { poles } of up) {
        if (!poles?.visible) continue;
        const pole = pickPole(ray, poles, camera, canvas.clientWidth, canvas.clientHeight, hit?.distance ?? Infinity);
        if (pole) {
          inspect(pole);
          return;
        }
      }
      const works = up.map(({ side }) => side.works(ray.ray, hit?.distance ?? Infinity)).find(Boolean);
      if (works) {
        select(toldPlace(works));
        return;
      }
      const station = up.map(({ side }) => side.rented(ray.ray, hit?.distance ?? Infinity)).find(Boolean);
      if (station) {
        select({ x: station.x, z: station.z, name: station.name, station });
        return;
      }
      if (hit) {
        const { x, y, z } = hit;
        const shop = up.map(({ fronts }) => fronts.visible && fronts.at(x, y, z)).find(Boolean);
        if (shop) {
          select(shop);
          return;
        }
      }
      if (shown.trees && (walking || orbit.getDistance() < 155))
        for (const part of up) {
          const index = pickTree(part.data.trees, part.forest, ray.ray, y, hit?.distance ?? Infinity);
          if (index === undefined) continue;
          select(part.publicTree(index, camera.aspect));
          return;
        }
      if (soil.bikes) {
        const result = pickRoute([p.x, p.y], up.flatMap(({ streets }) => streets.routes), ([x, z]) => {
          const pos = new T.Vector3(x, y(x, z) + 0.16, z).project(camera);
          if (pos.z < 0 || pos.z > 1) return;
          return [
            ((pos.x + 1) * canvas.clientWidth) / 2,
            ((1 - pos.y) * canvas.clientHeight) / 2,
          ];
        });
        if (result) {
          select(result);
          return;
        }
      }
      if (!hit) {
        select(null);
        return;
      }
      const { roof, x, z } = hit;
      const face = partAt(x, z).nearestFace(roof, x, z);
      const name = face?.address || roof.addresses[0] || "Roof " + roof.id;
      select({ x, z, name, face, roof });
    },
    options,
  );
  // A finger only counts as a touch of the page once it is lifted.
  for (const event of ["pointerdown", "pointerup"])
    window.addEventListener(
      event,
      () => {
        wheel?.sound.wake();
        tellHelm();
      },
      options,
    );
  window.addEventListener(
    "keydown",
    (e) => {
      if (atMenu) return;
      // A Mac never tells that a key was let go while Command is down.
      if (e.metaKey) keys.clear();
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.metaKey ||
        e.ctrlKey
      )
        return;
      const key = e.key.toLowerCase();
      tellHelm("keys");
      wheel?.sound.wake();
      if (key === "e" && !e.repeat && walking) {
        if (me()) door();
        else void drive(6);
        return;
      }
      if (me() && (key === "p" || key === "escape")) {
        if (!e.repeat) pause(!paused);
        return;
      }
      if (me() && key === "m") {
        if (!e.repeat) chart(!charted);
        return;
      }
      if (charted) return;
      if (key === "t") return hour.turn(e.shiftKey ? -1 : 1);
      if (paused) return;
      if (me() && key === "v") {
        if (!e.repeat) changeView();
        return;
      }
      if (wheel && key === "q") {
        if (!e.repeat) turnRadio("hold");
        return;
      }
      if (radio.open && ["arrowleft", "arrowright", "enter"].includes(key)) {
        e.preventDefault();
        if (key !== "enter") turnRadio(key === "arrowleft" ? "previous" : "next");
        else if (!e.repeat) turnRadio("flip");
        return;
      }
      if (key === "c") lookingBack = true;
      // The space bar is the handbrake, never a press on the last button.
      if (me() && key === " ") e.preventDefault();
      if (foot && key === " ") {
        if (!e.repeat) foot.jump();
        return;
      }
      keys.add(key);
      turn();
    },
    options,
  );
  window.addEventListener(
    "keyup",
    (e) => {
      const key = e.key.toLowerCase();
      keys.delete(key);
      if (key === "q") turnRadio("letGo");
      if (key === "c") lookingBack = false;
    },
    options,
  );
  window.addEventListener(
    "blur",
    () => {
      keys.clear();
      forward = thumb = 0;
      stride = { aside: 0, ahead: 0, sprint: false };
      lookingBack = tuning = false;
      turnRadio("close");
      motors.stop();
    },
    options,
  );
  resize();
  /** The place that some words ask for in a part of the city. Not every number of a street is on the map. */
  const sought = (part: Quarter, query: string) => [query, query.replace(/^\s*\d+\S*\s+/, "")].flatMap((words) => [...part.corners(words), ...search(part.rows, words)])[0] as Place | undefined;
  const query = params.get("q");
  const [middleX, middleZ] = up[0].plot.middle;
  const result = query ? sought(up[0], query) : undefined;
  const specific = up[0].streets.poles.find(
    (p) => p.id === Number(params.get("pole")),
  );
  const crossing = up[0].streets.crossings.find(
    (m) => String(m.id) === params.get("crossing"),
  );
  const route = up[0].streets.routes.find(
    (r) => r.id === Number(params.get("route")),
  );
  const destination = up[0].shops.find((s) => s.shop.key === params.get("shop"));
  const locationKey = params.get("tree");
  const [treeX, treeZ] = (locationKey ?? "").split(",").map(Number);
  const treeIndex = locationKey
    ? up[0].data.trees.findIndex(([x, z]) => Math.hypot(x - middleX - treeX, z - middleZ - treeZ) < 0.01)
    : -1;
  // A shared view: x, z, distance, direction and tilt, or an eye at street level.
  const stand = (params: URLSearchParams) => {
    const view = params.get("at")?.split(",").map(Number);
    if (!view || view.length < 3 || !view.every(Number.isFinite)) return false;
    const [u, v, range, angle = -0.38, tilt = 0.75] = view,
      { middle } = plotOf(areaOf(params.toString()));
    const [x, z] = [u + middle[0], v + middle[1]];
    if (params.get("view") === "street") {
      orbitAt(x, z, 20, angle);
      walk();
      // Nobody is set down in a building: they stay in front of it.
      if (outside(x, z)) {
        camera.position.set(x, y(x, z) + 1.67, z);
        life.land([x, z]);
        yaw = angle;
      }
    } else orbitAt(x, z, range, angle, tilt);
    return true;
  };
  // Back and forward return to the view of each address.
  window.addEventListener(
    "popstate",
    () => {
      const params = new URLSearchParams(location.search);
      if (!stand(params) && params.get("q")) void travel(areaOf(location.search), params.get("q")!);
    },
    { signal },
  );
  /** Goes to a place in an area, which may have to come up first. */
  async function travel(to: Area, words: string) {
    visited = to.slug;
    if (!up.some((q) => q.slug === to.slug)) notice(`${to.name}…`);
    const part = await raisePart(plotOf(to));
    if (visited !== to.slug || signal.aborted) return;
    visited = undefined;
    const found = part && sought(part, words);
    if (!found) return notice(text(
      `« ${words} » est introuvable sur la carte de ${to.name}`,
      `${words} is not on the map of ${to.name}`,
    ));
    go(found);
  }
  if (seat) {
    const [x, z] = seat;
    orbitAt(x, z, 20);
    walking = true;
    orbit.enabled = false;
    camera.position.set(x, y(x, z) + 1.67, z);
  } else if (resumed?.stance) resume(resumed.stance);
  else if (stand(params)) refresh();
  else if (treeIndex >= 0) {
    const tree = up[0].publicTree(treeIndex, camera.aspect);
    go(tree);
    select(tree);
  } else if (destination) go(destination);
  else if (route) {
    soil.bikes = true;
    const [x, z] = routeCenter(route);
    go({ name: route.name, x, z, route });
  } else if (specific) focusPole(specific);
  else if (crossing)
    orbitAt(crossing.lines[0][0], crossing.lines[0][1], 44, -0.45, 0.51);
  else if (result) {
    go(result);
    if (params.get("view") === "street") {
      walk(result);
      if (walking && result.face && params.get("look") === "entrance") {
        const {
          eye: [x, z],
          target: [u, v],
        } = entranceView(result.face);
        if (outside(x, z)) {
          camera.position.set(x, land.at(x, z) + 1.72, z);
          life.land([x, z], [result.face.a, result.face.b]);
          yaw = Math.atan2(x - u, z - v);
          pitch = -0.19;
          lensAngle = 0;
        }
      }
    }
  } else if (location.hash === "#overview") overview();
  else orbitAt(...startOf(area), 365, -0.7, 0.91);
  signal.addEventListener("abort", () => {
    heard?.stop();
    motors.stop();
    cancelAnimationFrame(listening);
    cancelAnimationFrame(frame);
    orbit.dispose();
    plateSheet.texture.dispose();
    soil.dispose();
    stage.foliage.dispose();
    for (const { texture, paths, far, trees, fronts } of up) {
      texture.dispose();
      paths.dispose();
      far?.water?.drain();
      trees.dispose();
      fronts.dispose();
    }
    world.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.geometry.dispose();
        m.material.map?.dispose();
        m.material.dispose();
        if (m instanceof T.InstancedMesh) m.dispose();
      }
    });
    lens.dispose();
    hanging.dispose();
    render.dispose();
    // A browser may keep the canvas that was last touched, and with it all that this refers to.
    upright();
    // The chip gives back what it holds at once, not when the page tidies up some day.
    render.forceContextLoss();
  }, { once: true });
  setSeason(shown.season);
  // Every shader is asked for before the first picture, which then need not wait for any.
  const prepared = Promise.all([...poisedEarly, poised(world)]);
  if (hasty) {
    ready = true;
    draw(performance.now());
    const [seated] = await Promise.all([drive(60, true), prepared]);
    if (!seated && atMenu) throw Error("No starting car available");
    progress(6);
    // The street close by has to stand before anyone sees it.
    while (
      !up[0].architecture.settled(near) ||
      up[0].blocks.check(60) ||
      work.waiting()
    ) {
      await new Promise((next) => setTimeout(next, 16));
      signal.throwIfAborted();
    }
  } else {
    up[0].blocks.approach(target().x, target().z, walking ? 0 : orbit.getDistance());
    await Promise.all([up[0].blocks.first(), up[0].furnishFar(true), up[0].sharpened, prepared]);
  }
  signal.throwIfAborted();
  progress(7);
  await lens.prepare(world, camera);
  signal.throwIfAborted();
  opening = false;
  spare.share = 0.33;
  ready = true;
  if (hasty) {
    // Whoever touched the page while it loaded did so before there was a car to hear.
    if (navigator.userActivation?.hasBeenActive) speak();
  }
  document.fonts.ready.then(() => {
    stamps.clear();
    refresh();
  });
  changed = dirty = true;
  if (!frame) draw(performance.now());
  up[0].side.bikes.then(refresh);
  // The rest of the city follows the first picture.
  const beyond = async () => {
    if (hasty) {
      await begun;
      await new Promise((next) => setTimeout(next, 400));
      signal.throwIfAborted();
      await up[0].furnishFar(false);
    }
    zones = await zonesOf(async (path) => {
      const file = await fetch(path, { signal });
      return file.ok ? file.json() : undefined;
    });
    signal.throwIfAborted();
    return openCity("/island/" + island.folder, { stage, grounds: mountainGrounds, snow, phone, signal, poised, changed: cityChanged, park: life.parkBeyond, light: life.lightBeyond, mirror: life.stage.mirror, wreck: () => wreck });
  };
  function cityChanged(shadows: boolean) {
    if (city) standAgain();
    changes(shadows);
  }
  const around = beyond();
  let streetsBeyond: Awaited<ReturnType<OpenCity["learn"]>> | undefined;
  /** What some words ask for in the city around the areas that are built in detail, once its streets are learnt. */
  const soughtBeyond = (words: string) =>
    streetsBeyond?.(words, [target().x, target().z], (x, z) => zones.some(({ zone }) => zone.away(x, z) <= 0)) ?? [];
  const learnStreets = async () => {
    streetsBeyond = await (await around).learn();
  };
  around
    .then(async (beyond) => {
      city = beyond;
      land.surround(city.ground);
      city.detail(up.map(({ plot, data, edge }) => ({ quarter: beyond.quarter(plot.area.quartier), heights: data.heights, edge })));
      world.add(city.group);
      if (zones.length === plots.length) {
        edge = boundary(zones.map(({ zone }) => zone), phone);
        for (const item of zones) raiseEdge(item);
      }
      const { x, z } = target();
      city.follow(x, z, walking ? 0 : orbit.getDistance());
      openStreets();
      standAgain();
      for (const part of up) part.side.settle();
      canvas.dataset.city = "";
      changes(true);
      // A link may ask for a street that the area it opens with does not have.
      if (!query || result) return;
      await learnStreets();
      const [found] = soughtBeyond(query);
      if (found) go(found);
    })
    .catch((error) => {
      if (!signal.aborted) console.warn("City beyond unavailable", error);
    })
    // Then come the models of cars that are rare enough to wait.
    .then(() => life.complete())
    .then(refresh, (error) => {
      if (!signal.aborted) console.warn("Some cars unavailable", error);
    });
  return {
    /** Starts the simulation on the frame after the player chooses a view. */
    depart(mode: "drive" | "walk" | "fly") {
      if (!atMenu || !whole) return;
      gameStarted(mode);
      atMenu = false;
      startPlay?.();
      last = performance.now();
      keys.clear();
      if (mode === "fly") rise();
      else {
        speak();
        if (mode === "walk") getOut();
      }
      refresh();
    },
    setSeason,
    /** The areas that stand, whose places can be searched. */
    get areas() {
      return up.map(({ plot }) => plot.area);
    },
    get rows() {
      return up.flatMap(({ rows }) => rows);
    },
    /** The street corners that some words ask for. */
    corners: (words: string) => up.flatMap((q) => q.corners(words)),
    travel,
    learnStreets,
    soughtBeyond,
    /** Places worth a look, for whoever searches for nothing yet. */
    get explore() {
      return up.flatMap(({ explore }) => explore);
    },
    /** Where the drawing of particular places comes from. */
    get about() {
      return up.flatMap(({ about }) => about);
    },
    /** Metres of bike routes. */
    get bikeLength() {
      return up.flatMap(({ streets }) => streets.routes).reduce((sum, r) => sum + r.length, 0);
    },
    drawings: [...up[0].drawings.keys()],
    go,
    startedWalking: walking,
    inspect: inspectFront,
    inferred: (row: Place) => partAt(row.x, row.z).inferred(row) ?? 0,
    municipal: (on: boolean) => {
      shown.municipal = on;
      center = [Infinity, Infinity];
      refresh();
    },
    get stats() {
      return partAt(target().x, target().z).data.stats;
    },
    get samples() {
      return up.flatMap(({ shops }) => shops).filter((s) => s.shop.style !== "inferred");
    },
    get shopCount() {
      return up.reduce((sum, { shops }) => sum + shops.length, 0);
    },
    nearestShop: () => {
      const { x, z } = target();
      const nearest = up
        .flatMap(({ shops }) => shops)
        .sort(
          (a, b) => Math.hypot(x - a.x, z - a.z) - Math.hypot(x - b.x, z - b.z),
        )[0];
      if (nearest) go(nearest);
    },
    toggleShops: (on: boolean) => {
      shown.shops = on;
      center = [Infinity, Infinity];
      refresh();
    },
    bikeView: soil.bikes,
    date: up[0].streets.date,
    get crossingCount() {
      return up.reduce((sum, { streets }) => sum + streets.crossings.length, 0);
    },
    toggleBikes: (on: boolean) => {
      soil.bikes = on;
      if (Number.isFinite(center[0])) work.give("ground", soil.painting(...center));
      refresh();
    },
    toggleSigns: (on: boolean) => {
      shown.signs = on;
      light.renew();
      refresh();
    },
    toggleMarkings: (on: boolean) => {
      for (const { side } of up) side.setPaint(on);
      refresh();
    },
    nearest: () => {
      const { x, z } = target(),
        p = partAt(x, z).nearestPole(x, z);
      if (p) focusPole(p);
    },
    drive,
    door,
    /** What a thumb on the glass asks for on foot, from -1 to 1 aside and ahead. */
    stride: (to: Partial<typeof stride>) => {
      Object.assign(stride, to);
      turn();
    },
    jump: () => foot?.jump(),
    pause,
    chart,
    /** Where the player is and which way they look, and what they do with a controller now. */
    whereabouts: () => {
      const { x, z, heading } = me() ?? { ...target(), heading: yaw + Math.PI / 2 };
      return { x, z, heading, boundary: () => edge?.trace() };
    },
    hands: () => hands,
    repair,
    gaze,
    hour,
    rise,
    changeView,
    /** Holds a control of the car or lets it go, named after its key. */
    hold: (key: "w" | "s" | " " | "h", on: boolean) => {
      if (on) keys.add(key);
      else keys.delete(key);
      turn();
    },
    /** Turns the wheel, from -1 to the right to 1 to the left. */
    steer: (to: number) => {
      thumb = to;
      turn();
    },
    move: (d: number) => {
      forward = d;
      turn();
    },
    zoom: navigation.zoom,
    rotate: navigation.rotate,
    showDeparture: () => {
      if (marked) orbitAt(marked.x, marked.z, 85, orbit.getAzimuthalAngle(), 0.7);
    },
    resetNorth: () =>
      orbitAt(
        orbit.target.x,
        orbit.target.z,
        orbit.getDistance(),
        0,
        orbit.getPolarAngle(),
      ),
    toggleTilt: () =>
      orbitAt(
        orbit.target.x,
        orbit.target.z,
        orbit.getDistance(),
        orbit.getAzimuthalAngle(),
        orbit.getPolarAngle() < 0.05 ? 0.88 : 0.001,
      ),
    nearestTree() {
      const { x, z } = target();
      const part = partAt(x, z);
      let index = 0,
        distance = Infinity;
      part.data.trees.forEach(([u, v], i) => {
        const d = Math.hypot(u - x, v - z);
        if (d < distance) {
          index = i;
          distance = d;
        }
      });
      const tree = part.publicTree(index, camera.aspect);
      go(tree);
      select(tree);
    },
    canopy: (on: boolean) => {
      shown.trees = on;
      light.renew();
      refresh();
    },
  };
}
export type Scene = Awaited<ReturnType<typeof start>>;
