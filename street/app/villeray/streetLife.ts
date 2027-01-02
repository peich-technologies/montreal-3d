import * as T from "three";
import { carFleet, type Car } from "./cars";
import { closedMedians } from "./closedMedians";
import { reflections } from "./reflections";
import { sidewalkRise } from "./slabs";
import type { Season } from "./seasons";
import type { Sky } from "./light";
import type { Sight } from "./sight";
import { inCar, clearing } from "./clearing";
import type { Point } from "./geo";
import { perhaps } from "./unpacked";
import { contactShadows, type Contact } from "./contacts";
import { carShade } from "./driving/shade";
import type { Pile } from "./driving/pile";
import { placeOf } from "./onfoot/seat";
import type { Ride } from "./driving/ride";
import type { Seat } from "./bustle/seats";
import { breath, inTurns } from "./breath";
import { mostFallen } from "./bustle/mishaps";
import { gathered, usual, type Bustle, type StreetsHere } from "./bustle/bustle";
import { bicycles, type Ridden } from "./bustle/bicycles";
import { mostOwn } from "./onfoot/bicyclist";
import { busService } from "./bustle/busTimes";
import { busSigns } from "./bustle/busSigns";
import { busLines, type BusLine, type LinesFile } from "./bustle/lines";
import { blind, walkLeft } from "./bustle/lights";
import type { Round } from "./bustle/traffic";
import { leavesCentre, streetsAround } from "./bustle/trafficArea";
import type { Passer } from "./driving/passing";
import { crowd, type Crowd } from "./bustle/crowd";
import { company, hero, type Company, type Dress, type Hero, type Person } from "./bustle/folk";
import { signalLamps } from "./bustle/lamps";
import { shining } from "./driving/faults";
import { aimBeams, bicycleLamps, carLights, type Lit } from "./carLights";
import { cityLamps } from "./cityLamps";
import type { Lamp, Spill } from "./lampField";
import { abroad } from "./hours";
import { viewScale, type Crossings } from "./crossings";
import type { Drivable } from "./driving/town";
import { light, tumble, type Light, type Spot } from "./driving/loose";
import type { Body } from "./driving/car";
import { areas } from "./place";
import { onGround } from "./stationPlan";
import { crews, type Crews } from "./works/crew";
import type { Job } from "./works/setup";
import { together } from "./works/passing";
import { close, type Outlook, type StreetSide } from "./streetSide";
import type { WholeGround } from "./wholeGround";

/** What the player puts on when it snows. */
const parka: Dress = { coat: [0.03, 0.045, 0.06, 0.028], quilted: true, warm: true };

/**
 * All that moves in the streets, and what the streets of all parts of the city have in common:
 * every car, those who drive, ride and walk, the crews, the light of the lamps and what is dark
 * under things. Parts of the city join with their street sides, and leave.
 */
export function streetLife(
  render: T.WebGLRenderer,
  land: WholeGround,
  snow: { value: number },
  phone: boolean,
  changed: (shadows: boolean) => void,
  /** Readies the programs of a part before it is shown. */
  poised: (part: T.Object3D) => Promise<void>,
  crossings: Crossings,
  signal: AbortSignal,
  sun = new T.Vector3(0, 1, 0),
) {
  const group = new T.Group();
  const ground = land.at;
  const kerb = (x: number, z: number) => ground(x, z) + sidewalkRise;
  const mirror = reflections(render, () => changed(false));
  const eye = new T.Vector3(),
    facing = new T.Vector3();
  let sight: Sight | undefined,
    enlarged = 1;
  type Fleet = Awaited<ReturnType<typeof carFleet>>;
  let cars: Fleet | undefined, fetching: Promise<Fleet> | undefined;
  const sides = new Set<StreetSide>();
  // Cars whose part of the city is gone, but which are still on their way.
  let left: number[] = [];
  // Where the viewer looks, and from how far; nothing is known before the first view.
  let view: Outlook | undefined;
  const contacts = contactShadows(phone ? 500 : 1400);
  let flying: { shape: T.Mesh; way: ReturnType<typeof tumble> }[] = [];
  const axis = new T.Vector3();
  // The car that someone drives, and what is dark under it and under those it pushes.
  let ridden: Ride | undefined;
  const beneath = contactShadows(160),
    shade = carShade(64);
  // The traffic and the people, who only go about while someone plays.
  let about: Bustle | undefined,
    folk: Company | undefined,
    // The one whom the player moves on foot, and where they are.
    star: Hero | undefined,
    self: Person | undefined,
    lamps: ReturnType<typeof signalLamps> | undefined,
    playing = false;
  const most = usual(phone),
    many = { ...most },
    beams = carLights(80, snow),
    lit = cityLamps(ground, sidewalkRise);
  beams.visible = false;
  const bikesAbout = bicycles(most.bicycles + mostFallen + mostOwn);
  bikesAbout.visible = false;
  const signs = busSigns(phone ? 4 : 8);
  signs.visible = false;
  beneath.visible = shade.visible = false;
  // Where a walker was set down, and what is kept out of that first picture.
  let landed: ReturnType<typeof clearing> | undefined;
  /** A tall car with a slower engine. */
  const isVan = (car: number) =>
    cars!.heights[Math.floor(cars!.fleet.row(car)[4])] > 1.8;
  // Someone on foot never stands inside a car.
  const crowded = (x: number, z: number, heading: number) =>
    // Nor does the player, who walks around it.
    !(self && !self.within) &&
    // The one that is driven stays, even with the eye above its bonnet.
    !(ridden && Math.hypot(x - ridden.me.x, z - ridden.me.z) < 0.5) &&
    inCar(eye, x, z, heading);
  function arrange() {
    if (!view) return;
    const walking = view.range === 0;
    if (landed && (!walking || landed.left(eye.x, eye.z))) landed = undefined;
    if (sight)
      cars?.follow(
        sight,
        eye,
        landed?.car ??
          // A car left behind at speed is out of the way by itself.
          (walking && Math.abs(ridden?.pace ?? 0) < 4 ? crowded : undefined),
        enlarged,
      );
    Object.assign(view, { lead: (ridden?.pace ?? 0) > 4 ? 20 : 0, landed });
    for (const side of sides) side.follow(view);
    gather();
    touch(view.x, view.z);
  }
  function underCar(c: Float32Array, strength: number): Contact {
    const [long, wide] = cars!.halves[Math.floor(c[4])];
    return [
      ...c.slice(0, 4),
      long - 0.12,
      wide - 0.06,
      c[6],
      c[7],
      0.86 * strength,
      0.34,
    ];
  }
  let touched = "";
  // Where things meet the ground near the viewer. It reaches far enough to stay for some metres.
  function touch(x: number, z: number) {
    contacts.visible = Boolean(cars) && view!.range < close * 1.6;
    if (!cars || !contacts.visible) return;
    const now = [Math.round(x / 6), Math.round(z / 6), cars.stirs(), snow.value, flying.length, landed ? 1 : 0, came].join();
    if (now === touched) return;
    touched = now;
    const reach = phone ? 70 : 130;
    const strength = 1 - 0.3 * snow.value;
    contacts.set([
      ...(gangs?.figures(x, z, reach * 0.6) ?? []).map((w): Contact => [w.x, w.y, w.z, w.heading, 0.2, 0.14, 0, 0, 0.55 * strength, 0.2]),
      ...cars.around(x, z, reach).map((c) => underCar(c, strength)),
      ...[...sides].flatMap((side) =>
        side.contacts().flatMap((feet) =>
          feet.filter(
            ([u, , v]) =>
              Math.abs(u - x) < reach * 0.6 &&
              Math.abs(v - z) < reach * 0.6 &&
              !landed?.thing(u, v) &&
              !side.gone(u, v),
          ),
        ),
      ),
    ]);
  }
  let around: Drivable | undefined,
    sitting: ((x: number, z: number, room: number) => readonly Seat[]) | undefined;
  // Those who work in the streets, fetched when someone first comes near.
  let bodies: Promise<void> | undefined,
    workers: Crowd<Job> | undefined,
    gangs: Crews | undefined,
    // How often some of them came or went, and the time by which they do.
    came = 0,
    oclock = 12;
  const sites = () => [...sides].flatMap((side) => side.yards?.sites() ?? []);
  /** Draws the crews near the eye, who only move while someone plays. */
  function gather() {
    if (!sight || !view) return;
    const seen = view.range < close * 1.6 && [...sides].some((side) => side.yards?.around(eye.x, eye.z, workersFar).length);
    if (workers) {
      workers.visible = seen;
      if (seen) workers.draw(gangs!.figures(eye.x, eye.z, workersFar), eye, sight, sun);
      return;
    }
    if (!seen) return;
    bodies ??= crowd<Job>(phone, signal, ["crew", "crew"])
      .then(async (made) => {
        await poised(made);
        signal.throwIfAborted();
        group.add((workers = made));
        gangs = crews(made.models, (x, z, raised) => (raised ? kerb : ground)(x, z));
        gangs.keepHours(oclock, () => false);
        gangs.send(sites());
        came++;
        gather();
        changed(false);
      })
      .catch((e) => {
        if (!signal.aborted) console.warn("Street crews unavailable", e);
      });
  }
  const workersFar = phone ? 90 : 150;
  const last: { x: number; z: number; car?: number } = { x: 0, z: 0 };
  let snowy: boolean | undefined;
  /** Shows the works of the season in a part of the city, once its streets are there. */
  function dress(side: StreetSide) {
    if (snowy === undefined) return;
    side
      .dress(snowy, (car) => car === ridden?.car)
      .then((others) => {
        if (!others || !sides.has(side)) return;
        gangs?.send(sites());
        touched = "";
        worked.set(side, (worked.get(side) ?? 0) + 1);
        if (about || laying) live().catch(aside);
        arrange();
        changed(true);
      })
      .catch((e) => {
        // One that went away in the meantime needs none.
        if (!signal.aborted && sides.has(side)) console.warn("Street works unavailable", e);
      });
  }
  const aside = (e: unknown) => {
    if (!signal.aborted) console.warn("The streets stay empty", e);
  };
  /** The streets that are being worked out, and whether they changed since that began. */
  let laying: Promise<void> | undefined,
    stale = false;
  /** Routes load when play begins. Each nearby line brings its own schedule. */
  let lines: readonly BusLine[] | undefined;
  const findLines = async () => {
    try {
      const file: LinesFile | undefined = await perhaps("/map/buses.bin", signal);
      lines = file ? busLines(file) : [];
      if (file) many.service = busService(file.calendar, async (number) => {
        try {
          return (await perhaps(`/map/times/${number}.bin`, signal)) ?? [];
        } catch (e) {
          if (!signal.aborted) console.warn("Bus timetable unavailable", number, e);
          return [];
        }
      });
    } catch (e) {
      signal.throwIfAborted();
      lines = [];
      console.warn("Bus lines unavailable", e);
    }
  };
  /** Sets everyone on the streets as they are now, while the page goes on drawing. */
  function live() {
    stale = true;
    return (laying ??= lay().finally(() => (laying = undefined)));
  }
  /** How often the works of a part of the city were set up. */
  const worked = new WeakMap<StreetSide, number>();
  /** The parts of the city that have ground within some metres of a street, and which of their works stand there. */
  const besides = (points: readonly Point[], sides: readonly StreetSide[]) =>
    sides
      .filter((side) =>
        [points[0], points[points.length >> 1], points[points.length - 1]].some(([x, z]) =>
          [[0, 0], [32, 0], [-32, 0], [0, 32], [0, -32]].some(([u, v]) => side.holds(x + u, z + v)),
        ),
      )
      .map((side) => side.slug + (worked.get(side) ?? 0))
      .join(" ");
  // The centre whose lanes are ready, even as the next ones come up.
  let centre = { x: Infinity, z: Infinity };
  function streetsHere(x: number, z: number) {
    const lives = [...sides].filter(({ life }) => life);
    const all = <K extends Exclude<keyof StreetsHere, "beside" | "closed" | "lines">>(key: K) => lives.flatMap(({ life }) => life![key] as unknown[]) as unknown as StreetsHere[K];
    const city: StreetsHere = { axes: all("axes"), signals: all("signals"), stops: all("stops"), crosswalks: all("crosswalks"), buses: all("buses"), islands: all("islands"), closed: closedMedians(areas[0]), lines };
    const nothing = { takes: () => false, at: () => false, shut: () => false, barred: () => false };
    const works = together(lives.map(({ life, yards }) => ({ works: yards?.passing() ?? nothing, streets: life!.axes.length })));
    const local = streetsAround(city, works, x, z);
    local.plan.beside = local.plan.axes.map(([points]) => besides(points, lives));
    return local;
  }
  async function lay() {
    if (!lines) await findLines();
    while (stale) {
      stale = false;
      const { x, z } = last;
      const { plan, works } = streetsHere(x, z);
      if (about) {
        const now = about;
        // A little at a time, since the city goes on meanwhile.
        const step = await inTurns(now.relay(plan, works, last.x, last.z), signal, 4);
        if (stale) continue;
        step();
      } else {
        const restless = [...sides].flatMap((side) => side.restless);
        const made = await inTurns(
          gathered(plan, cars!.fleet, restless, around!, many, () => snow.value > 0.5, Math.random, onGround, (...at) => sitting?.(...at) ?? [], works),
          signal,
        );
        await inTurns(made.settle(last.x, last.z), signal);
        if (stale) continue;
        if (folk) made.populateWith(folk.shapes, folk.lies);
        about = made;
      }
      centre = { x, z };
      darken();
    }
  }
  /** Signals that lie on the ground make their crossings everyone's turn to stop. */
  function darken() {
    if (!about) return;
    about.darken(new Set([...sides].flatMap((side) => [...side.signalsOut])));
    lamps?.lay(about.turns.values());
  }
  /** Cars without a part of the city go as soon as they are not on their way any more. */
  function clearAway(numbers: number[]) {
    const busy = new Set(about ? about.release(numbers) : []);
    if (ridden) busy.add(ridden.car);
    left = numbers.filter((n) => busy.has(n));
    cars?.remove(numbers.filter((n) => !busy.has(n)));
  }
  let ready = () => {};
  /** The fleet, once the first part of the city has brought it. */
  const stabled = new Promise<void>((done) => (ready = done));
  /**
   * Parks cars that belong to no part of the city that stands in detail, as soon as there is a fleet.
   * Gives a way to take some of them away again.
   */
  function parkBeyond(list: Car[]) {
    const kept = new Map<Car, number | undefined>(list.map((car) => [car, undefined]));
    void stabled.then(() => {
      if (signal.aborted) return;
      const waiting = [...kept.keys()];
      cars!.add(waiting).forEach((n, k) => kept.set(waiting[k], n));
      touched = "";
      arrange();
    });
    return (which: (car: Car) => boolean) => {
      const gone: number[] = [];
      for (const [car, n] of kept) {
        if (!which(car)) continue;
        kept.delete(car);
        if (n !== undefined) gone.push(n);
      }
      if (gone.length) clearAway([...left, ...gone]);
    };
  }
  /** Gives cars their numbers in the city. The first bring the fleet along. */
  async function park(list: Car[]) {
    if (!fetching) {
      fetching = carFleet(list, ground, snow, mirror, phone, crossings, signal);
      const made = await fetching;
      const parts = [made, contacts, beneath, shade, bikesAbout, signs, beams, lit];
      await Promise.all(parts.map(poised));
      signal.throwIfAborted();
      group.add(...parts);
      cars = made;
      ready();
      arrange();
      return { cars: made, numbers: list.map((_, n) => n) };
    }
    const made = await fetching;
    const numbers: number[] = [],
      turn = breath();
    for (let k = 0; k < list.length; k += 300) {
      if (turn.due()) await turn.take();
      numbers.push(...made.add(list.slice(k, k + 300)));
    }
    return { cars: made, numbers };
  }
  signal.addEventListener("abort", () => {
    (cars as Fleet | undefined)?.dispose();
    workers?.dispose();
    mirror.dispose();
    folk?.dispose();
    star?.dispose();
    lamps?.dispose();
    bikesAbout.dispose();
    signs.dispose();
    beams.dispose();
    lit.dispose();
  }, { once: true });
  let player: Promise<void> | undefined;
  async function preparePlayer() {
    const one = await hero(phone, signal);
    await poised(one);
    signal.throwIfAborted();
    group.add(one);
    one.visible = false;
    star = one;
  }
  /** The person at the wheel can get out before anyone else arrives. */
  function readyPlayer() {
    return player ??= preparePlayer().catch((e) => {
      if (!signal.aborted) console.warn("Player unavailable", e);
    });
  }
  async function invite(playingFrom: Promise<void>) {
    await playingFrom;
    if (!star || signal.aborted) return;
    const mine = await company(phone, star.moves, signal);
    await poised(mine);
    signal.throwIfAborted();
    group.add(mine);
    mine.visible = playing;
    folk = mine;
    about?.populateWith(mine.shapes, mine.lies);
  }
  return Object.assign(group, {
    /** What the street sides of each part of the city draw on. */
    stage: { snow, phone, mirror, crossings, park, lamps: lit, outer: land.beyond, changed, poised },
    /** The streets of a part of the city come up. Gives a way to take them down again. */
    join(side: StreetSide) {
      sides.add(side);
      group.add(side);
      let there = false;
      side.onDarkened(darken);
      side.bikes.then((came) => {
        if (!came || !sides.has(side)) return;
        there = true;
        touched = "";
        about?.enlist(side.restless);
        if (about || laying) live().catch(aside);
        dress(side);
        arrange();
        changed(true);
      });
      return () => {
        sides.delete(side);
        group.remove(side);
        touched = "";
        gangs?.send(sites());
        clearAway([...left, ...side.numbers]);
        if (there && (about || laying)) live().catch(aside);
      };
    },
    /** Moves the detail to the viewer. Called before each new view is drawn. */
    follow(
      camera: T.PerspectiveCamera,
      seen: Sight,
      x: number,
      z: number,
      range: number,
      resolution = 1,
    ) {
      eye.copy(camera.position);
      camera.getWorldDirection(facing).setY(0).normalize();
      sight = seen;
      enlarged = viewScale(render.domElement.height / render.getPixelRatio(), camera.fov, resolution);
      view = { eye, facing, x, z, range, lead: 0, landed };
      arrange();
    },
    /** Keeps the sight clear from where a walker is set down to the front they came for. */
    land(at: Point, front?: [Point, Point]) {
      landed = clearing(at, front, eye);
    },
    parkBeyond,
    /** Lights the lamps of streets that are on no detailed map. Gives a way to put them out. */
    lightBeyond(lamps: Lamp[], spills: readonly Spill[] = []) {
      const { leave } = lit.join(lamps, spills, true);
      return leave;
    },
    /** The cars of the whole city, once they are there. */
    street: () => (cars && { fleet: cars.fleet }),
    /** Sends something light flying before a car. */
    knockOver(side: StreetSide, kind: Light, row: Spot, by: Body) {
      const shape = side.loosen(kind, row);
      if (!shape) return;
      group.add(shape);
      flying.push({
        shape,
        way: tumble(by, row[0], row[1], light[kind].thick),
      });
    },
    /** Moves on what flies. Says how many things came to rest, or nothing without any. */
    tumble(dt: number) {
      const before = flying.length;
      if (!before) return;
      flying = flying.filter(({ shape, way }) => {
        const moving = way.advance(dt);
        axis.set(Math.sin(way.way), 0, Math.cos(way.way));
        shape.position.set(
          way.x,
          ground(way.x, way.z) + 0.02 + way.lift,
          way.z,
        );
        shape.quaternion.setFromAxisAngle(axis, -way.tilt);
        shape.updateMatrixWorld(true);
        return moving;
      });
      return before - flying.length;
    },
    /** Fetches what the streets could begin without. */
    async complete() {
      await cars?.complete();
    },
    readyPlayer,
    /** Fills the streets around a place with traffic and people, who then go about by themselves. */
    async wake(
      town: Drivable,
      x: number,
      z: number,
      car: number,
      /** Where people can sit within so many metres. */
      seats: (x: number, z: number, room: number) => readonly Seat[],
      playingFrom: Promise<void>,
    ) {
      if (!cars || playing) return;
      around = town;
      sitting = seats;
      Object.assign(last, { x, z, car });
      if (!about || leavesCentre(centre, x, z)) await live();
      if (!lamps) {
        const signals = signalLamps(kerb, phone ? 40 : 60);
        signals.lay(about!.turns.values());
        signals.visible = false;
        lamps = signals;
        await poised(signals);
        signal.throwIfAborted();
        group.add(signals);
        await readyPlayer();
        invite(playingFrom).catch((e) => {
          if (!signal.aborted) console.warn("People unavailable", e);
        });
      }
      playing = true;
      about!.start(x, z, car);
      lamps!.visible = bikesAbout.visible = signs.visible = beams.visible = true;
      if (folk) folk.visible = true;
    },
    /** The recordings and the shape of the one whom the player moves, once they are there. */
    star: () => star,
    /** What the shape of a car says about its seats, and its doors. */
    cabin: (car: number) => cars!.cabin(car),
    open: (...to: Parameters<NonNullable<typeof cars>["open"]>) => cars!.open(...to),
    /** A car in the traffic waits for the player, and is theirs once they open its door. */
    halt: (car: number) => about?.halt(car),
    oust: (car: number, spot: Point) => about?.oust(car, spot),
    /** Whether the streets are alive. */
    playing: () => playing,
    /** The cars on their way, for the ear. */
    passers(): Passer[] {
      if (!about || !cars || !playing) return [];
      return [...about.movers].flatMap(({ kind, slot, x, z, heading, pace }) =>
        kind === "car"
          ? {
              id: slot,
              x,
              z,
              vx: Math.cos(heading) * pace,
              vz: -Math.sin(heading) * pace,
              van: isVan(slot),
            }
          : [],
      );
    },
    isVan,
    /** The nearest signals with a green light for people on foot. */
    crossing(x: number, z: number) {
      if (!about || !playing) return;
      let least = 45,
        best: { x: number; z: number } | undefined;
      for (const turn of about.turns.values())
        for (const [u, v, , , group] of turn.signals) {
          const away = Math.hypot(u - x, v - z);
          if (away > least || blind(turn) || walkLeft(turn, group, about.clock()) < 6) continue;
          least = away;
          best = { x: u, z: v };
        }
      return best;
    },
    /** Who was hit since the last question. */
    knocks: () => about?.knocks() ?? [],
    /** How fast a car goes that someone else drives. */
    speedOf: (car: number) => about?.speedOf(car),
    /** Sends everyone home. */
    hush() {
      if (!playing) return;
      playing = false;
      about?.rest();
      cars!.steer(-1, []);
      beneath.visible = shade.visible = bikesAbout.visible = signs.visible = beams.visible = false;
      aimBeams();
      lamps!.visible = false;
      cars!.open(-1, 0);
      self = undefined;
      if (star) star.visible = false;
      if (folk) folk.visible = false;
    },
    /**
     * Moves everyone on around the viewer, with the car that they drive if they do. Says who honks
     * or rings.
     */
    advance(
      dt: number,
      ride: Ride | undefined,
      x: number,
      z: number,
      seen: Sight,
      { direction: sun, share }: { direction: T.Vector3; share: number },
      /** The cars that were hit and slide. */
      pile: Pile,
      /** The player, on foot or at the wheel. */
      who?: Person,
      /** What fell over and lies about. */
      lying: readonly Round[] = [],
      /** The bicycles that the player rides or left somewhere. */
      cycles: readonly Ridden[] = [],
    ) {
      for (const side of sides) side.flicker(dt);
      if (!cars || !about || !playing) return [];
      ridden = ride;
      Object.assign(last, { x, z, car: ride?.car });
      if (!laying && leavesCentre(centre, x, z)) live().catch(aside);
      self = who;
      if (ride || who) landed = undefined;
      const honks = about.advance(dt, x, z, ride, (...at) => seen.sees(...at), pile, lying);
      const going = [
        ...new Set([
          ...(ride ? [ride.car] : []),
          ...pile.awake.keys(),
          ...about.moving(),
        ]),
      ];
      cars.steer(ride?.car ?? -1, going, ride?.helm);
      const { fleet, halves, heights } = cars;
      const near = going
        .map((n) => (ride && n === ride.car ? ride.footing : (pile.awake.get(n)?.footing ?? fleet.row(n))))
        .filter((row) => Math.hypot(row[0] - x, row[2] - z) < (phone ? 70 : 130));
      shade.lay(
        near.map((row) => {
          const model = Math.floor(row[4]);
          return [row, halves[model], heights[model]];
        }),
        sun,
        share,
      );
      const strength = 1 - 0.3 * snow.value;
      const figures = about.figures();
      const riders = [...(folk ? about.bicycles() : []), ...cycles];
      beneath.set([
        ...near.map((row) => underCar(row, strength)),
        ...figures.map(({ x, y, z, heading, move }) =>
          move === "ride"
            ? [x, y, z, heading, 0.8, 0.02, 0, 0, 0.45 * strength, 0.16]
            : [x, y, z, heading, 0.17, 0.13, 0, 0, 0.6 * strength, 0.2],
        ),
        // Bicycles that lie in the street.
        ...riders
          .filter(({ roll = 0 }) => Math.abs(roll) > 1)
          .map(({ x, y, z, heading, roll = 0 }): Contact => {
            const aside = Math.sign(roll) * 0.4;
            return [x + Math.sin(heading) * aside, y, z + Math.cos(heading) * aside, heading, 0.75, 0.3, 0, 0, 0.4 * strength, 0.25];
          }),
        ...(who && !who.within && !who.unseen
          ? [
              (who.riding
                ? [who.x, who.y, who.z, who.heading, 0.8, 0.02, 0, 0, 0.45 * strength, 0.16]
                : [who.x, who.y, who.z, who.heading, 0.17, 0.13, 0, 0, 0.6 * strength, 0.2]) as Contact,
            ]
          : []),
      ]);
      // Beyond this nobody sees through the windows who drives.
      const driven = [...about.driven()].flatMap((car) => {
        const row = pile.awake.get(car)?.footing ?? fleet.row(car);
        if (car === ride?.car || !cars!.itself(car) || Math.hypot(row[0] - eye.x, row[2] - eye.z) > (phone ? 30 : 55)) return [];
        return [{ car, row, hips: placeOf(cars!.cabin(car)).hips }];
      });
      folk?.draw(figures, about.dogs(), driven, dt, eye, seen, sun, around?.level);
      signs.show(
        about
          .buses()
          .filter(({ car }) => cars!.itself(car))
          .map(({ car, line }) => ({ row: pile.awake.get(car)?.footing ?? fleet.row(car), number: line?.number ?? "", name: line?.name ?? "En transit" }))
          .filter(({ row }) => Math.hypot(row[0] - eye.x, row[2] - eye.z) < (phone ? 70 : 110))
          .sort((a, b) => Math.hypot(a.row[0] - eye.x, a.row[2] - eye.z) - Math.hypot(b.row[0] - eye.x, b.row[2] - eye.z)),
      );
      gangs?.advance(dt, ride?.me);
      gather();
      if (star) {
        star.visible = Boolean(who);
        if (who) {
          who.dress = snow.value > 0.5 ? parka : undefined;
          star.draw([who], eye, seen, sun);
        }
      }
      bikesAbout.draw(riders);
      const own = ride?.footing;
      const now = about.clock();
      const carLit = (row: Float32Array, car: number): Lit => {
        const broken = fleet.marks?.harm(car)?.faults.lamps;
        const braking = row === own ? Boolean(ride!.helm.braking) : Math.floor(row[5] / 32) === 1;
        return { x: row[0], y: row[1], z: row[2], heading: row[3], slope: row[6], lean: row[7], lamps: cars!.lampsOf(Math.floor(row[4])), braking, own: row === own, shine: broken?.map((f) => shining(f, now)) };
      };
      beams.draw([
        ...going.map((n) => carLit(ride && n === ride.car ? ride.footing : (pile.awake.get(n)?.footing ?? fleet.row(n)), n)),
        ...riders.filter(({ idle }) => !idle).map(({ x, y, z, heading, slope }): Lit => ({ x, y, z, heading, slope, lean: 0, lamps: bicycleLamps, braking: false })),
      ]);
      aimBeams(own && carLit(own, ride!.car));
      lamps!.show(x, z, phone ? 85 : 125, about.clock());
      return honks.map(({ kind, slot, x, z }) => ({ id: slot, x, z, bell: kind === "bicycle" }));
    },
    /** Rolls out the light of the street lamps around the viewer. Says whether more of it shows. */
    lightUp: (x: number, z: number, most: number, away: number) => lit.follow(x, z, most, away),
    /** Whether some of that light is still missing. */
    unlit: () => lit.waiting(),
    /** Fewer people and cars are about late at night. */
    keepHours(hour: number, day: number) {
      many.now = day * 86400 + Math.floor(hour * 3600);
      oclock = hour;
      // Crews are out of sight at some metres beyond where they are drawn.
      const seen = (x: number, z: number) => Math.hypot(x - eye.x, z - eye.z) < workersFar && Boolean(sight?.sees(x, ground(x, z) + 1, z, 1));
      if (gangs?.keepHours(hour, seen)) {
        came++;
        gather();
        changed(false);
      }
      many.late = hour >= 22 || hour < 5;
      const share = abroad(hour);
      many.cars = Math.round(most.cars * share.cars);
      many.people = Math.round(most.people * share.people);
      many.bicycles = Math.round(most.bicycles * share.bicycles);
    },
    setSeason(season: Season, sky: Sky) {
      mirror
        .show(sky, season === "winter" ? 1 : 0)
        .catch(() => console.warn("Reflections unavailable"));
      const winter = season === "winter";
      if (winter === snowy) return;
      snowy = winter;
      for (const side of sides) if (side.life) dress(side);
    },
  });
}
export type StreetLife = ReturnType<typeof streetLife>;
