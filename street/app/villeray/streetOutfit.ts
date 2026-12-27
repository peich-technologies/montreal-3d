import * as T from "three";
import { emptySurface } from "./empty";
import { walkingOnly } from "./bustle/lights.ts";
import { Kit, type Vec } from "./kit";
import * as make from "./furniture";
import type { Chore, Chores } from "./chores";
import { joinPieces, kept, pieceOf, type Piece } from "./gathered";
import { Placards, type signFaces } from "./placards";
import { busPlate, faceAt, hangNames, hangSigns, parkBoard, type SignPlan } from "./signPosts";
import { sidewalkRise } from "./slabs";
import type { Reflections } from "./reflections";
import { beaded, weathered } from "./weathered";
import type { StreetThing, Spot as Place } from "./driving/loose";
import type { Tall } from "./driving/breaking";
import type { Crossing, Crossings } from "./crossings";
import { falls, type Fall } from "./driving/falling";
import { blank } from "./driving/patch";
import type { Knocked, Upright } from "./driving/posts";
import type { Part } from "./driving/rubble";

type Spot = [x: number, z: number, heading: number];
export type Outfit = {
  lamps: [...Spot, tall: number, led: number][];
  stops: Spot[];
  signals: [...Spot, main: number, go: number, ...walking: number[]][];
  names: string[];
  plates: [x: number, z: number, number, number, number, number][];
  hydrants: Spot[];
  /** The metres along the sidewalk from the post of a stop to the middle of its shelter, or 0. */
  buses: [...Spot, shelter: number][];
  racks: Spot[];
  post: Spot[];
  /** 0 blue or 1 green ones that bend, 2 black ones that stay all winter. */
  bollards: [x: number, z: number, kind: number][];
  /** Plates for riders: 0 a cycle lane, 1 a street that is shared. */
  bikeSigns: [...Spot, kind: number][];
  bins: [...Spot, kind: number][];
  poles: [...Spot, transformer: number][];
  /** Between two poles, or from a pole to a house at a height. */
  wires: ([number, number] | [number, number, number, number])[];
};

export const luckOf = (x: number, z: number) =>
  Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

/** Cables thinner than a pixel keep a pixel's width and turn fainter instead. */
export function cableMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { view: { value: new T.Vector2(1, 1) } },
    vertexShader: `
      attribute vec4 along; varying float ink;
      uniform vec2 view;
      void main(){
        vec4 p=viewMatrix*vec4(position,1.);
        vec3 d=normalize(mat3(viewMatrix)*along.xyz);
        vec3 side=normalize(cross(d,normalize(p.xyz)));
        float pixel=-p.z*2./(projectionMatrix[1][1]*view.y);
        float thick=abs(along.w);
        float wide=max(thick,pixel*1.1);
        ink=min(1.,thick/wide);
        p.xyz+=side*wide*.5*sign(along.w);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `varying float ink; void main(){ gl_FragColor=vec4(vec3(.018,.018,.02),ink); }`,
  });
}

/** Hanging cables, as ribbons that the material turns towards the eye. */
export class Strands {
  private positions: number[] = [];
  private along: number[] = [];
  private index: number[] = [];
  /** How many points there are by now. */
  get many() {
    return this.positions.length / 3;
  }
  hang(a: Vec, b: Vec, sag: number, thick: number, steps: number, floor?: (x: number, z: number) => number) {
    const { positions, along, index } = this;
    const at = positions.length / 3;
    const point = (t: number): Vec => {
      const [x, z] = [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t],
        y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t);
      return [x, floor ? Math.max(y, floor(x, z) + 0.03) : y, z];
    };
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        p = point(t),
        q = point(t + 0.01),
        o = point(t - 0.01);
      for (const s of [1, -1]) {
        positions.push(...p);
        along.push(q[0] - o[0], q[1] - o[1], q[2] - o[2], s * thick);
      }
      if (i) {
        const k = at + i * 2;
        index.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
      }
    }
  }
  /** How many numbers of each kind a point has. */
  static readonly kinds = { position: 3, along: 4 };
  /** What was hung, to be laid beside other pieces. */
  piece() {
    return pieceOf({ position: [this.positions, 3], along: [this.along, 4] }, this.index);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("along", new T.Float32BufferAttribute(this.along, 4));
    g.setIndex(this.index);
    return g;
  }
}

/** How far the lean of a pole carries whatever hangs `y` metres up. */
export const leaning = (p: readonly number[], y: number) =>
  ((luckOf(p[0], p[1]) - 0.5) * make.poleLean * y) / make.poleTop;

/** Service wires that another part of the scene hangs on the same poles. */
export type Wiring = {
  /** Where the wires of the pole at a place meet the houses: x, z and how high. */
  dropsAt(x: number, z: number): Vec[];
  /** Leaves them to whoever moves them, or takes them back. */
  loosen(x: number, z: number, loose: boolean): void;
};

/** Draws one of the light things where the kit stands. */
const lightThings = ({ tabs }: SignPlan): Record<
  StreetThing,
  (kit: Kit, plates: Placards, row: Place, turn: number, fine: boolean) => void
> => ({
  bins: (kit, _, [x, z, , kind]) => make.bin(kit, kind, luckOf(x, z)),
  bollards: (kit, _, [, , kind], __, fine) => make.bollard(kit, kind, fine),
  stops(kit, plates, row, turn) {
    make.post(kit, 2.92);
    faceAt(plates, kit.world([0.042, 2.55, 0]), turn, "stop");
    const tab = tabs.get(row);
    if (tab) faceAt(plates, kit.world([0.042, 2.02, 0]), turn, "stops " + tab);
  },
  bikeSigns(kit, plates, [, , , kind], turn) {
    make.post(kit, 2.75);
    faceAt(plates, kit.world([0.042, 2.4, 0]), turn, kind ? "bikeRoute" : "bikeLane");
  },
});

/** A pole that still stands, for the cables that are measured before it moves. */
const upright = falls({ foot: [0, 0, 0], tall: 1, way: [1, 0], hard: 0, lean: 0 });
/** The roof of a bus stop is known apart from its post, which has the same record. */
const roofs = new WeakMap<object, object>();
function roofOf(row: object) {
  if (!roofs.has(row)) roofs.set(row, {});
  return roofs.get(row)!;
}

/** Lamps, poles, signs, bins and the rest, built around the viewer. */
export function outfit(
  data: Outfit,
  { faces, plan }: { faces: Awaited<ReturnType<typeof signFaces>>; plan: SignPlan },
  ground: (x: number, z: number) => number,
  snow: { value: number },
  mirror: Reflections,
  phone: boolean,
  work: Chores,
  crossings: Crossings,
) {
  const group = new T.Group();
  const solid = mirror.use(
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  solid.shadowSide = T.DoubleSide;
  weathered(solid, snow);
  const objects = new T.Mesh(emptySurface(), solid);
  objects.castShadow = objects.receiveShadow = true;
  const placards = new T.Mesh(
    emptySurface(),
    beaded(new T.MeshLambertMaterial({ map: faces.map })),
  );
  placards.receiveShadow = true;
  const cable = cableMaterial();
  const wires = new T.Mesh(new T.BufferGeometry(), cable);
  wires.renderOrder = 4;
  wires.onBeforeRender = (render) => {
    render.getDrawingBufferSize(cable.uniforms.view.value);
  };
  const swinging = new T.Mesh(new T.BufferGeometry(), cable);
  swinging.renderOrder = 4;
  swinging.onBeforeRender = wires.onBeforeRender;
  const pane = mirror.use(
    new T.MeshStandardMaterial({
      color: "#0d1212",
      roughness: 0.04,
      transparent: true,
      opacity: 0.24,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  const panes = new T.Mesh(emptySurface(), pane);
  for (const m of [objects, placards, wires, panes, swinging]) {
    m.frustumCulled = false;
    group.add(m);
  }
  const lightly = lightThings(plan);
  const reach = phone ? 85 : 125,
    far = phone ? 170 : 260;
  // What was knocked over stands here no more.
  const felled = new Set<unknown>(),
    roofless = new Set<object>();
  // A pole's index in the wire list and its neighbours.
  const spans = data.wires;
  // Poles that lean or lie, whose cables follow them in a drawing of their own.
  const askew = new Map<readonly number[], Fall>();
  let wiring: Wiring | undefined;
  const sparked: Vec[] = [],
    snapped = new Set<unknown>();
  /** One thing of the street: its body, its plates and its panes. */
  type Drawing = { solid: Piece; flat: Piece; clear: Piece };
  const around = kept<Drawing>(),
    cables = kept<Piece>();
  /** What is in one drawing: whose points start where. */
  type Seat = [key: unknown, from: number, plates: number];
  let seats: Seat[] = [],
    lines: [span: Outfit["wires"][number], from: number, to: number][] = [];
  const pointsOf = (mesh: T.Mesh) => mesh.geometry.attributes.position as T.BufferAttribute | undefined;
  /** Takes something out of the drawing at once, before the next one is ready. */
  function vanish(key: unknown) {
    // It must not stay in what the last drawing leaves.
    passing?.finish();
    seats.forEach(([own, from, plate], i) => {
      if (own !== key) return;
      for (const [mesh, start, end] of [
        [objects, from, seats[i + 1]?.[1]],
        [placards, plate, seats[i + 1]?.[2]],
      ] as const) {
        const points = pointsOf(mesh);
        if (points) blank(points, start, (end ?? points.count) - start);
      }
    });
  }
  function unhang() {
    const points = pointsOf(wires);
    if (!points) return;
    for (const [span, from, to] of lines) if (loosened(span)) blank(points, from, to - from);
  }
  const loosened = (span: Outfit["wires"][number]) =>
    askew.size > 0 && (askew.has(data.poles[span[0]]) || (span.length === 2 && askew.has(data.poles[span[1]])));

  /** The shelter beside the post of a bus stop. Its panes go to a list of corners. */
  function busShelter(kit: Kit, plates: Placards, s: Place, glass: number[]) {
    // Behind the sidewalk's middle, open to the road.
    kit.stand(...kit.world([-0.55, 0, s[3]!]), s[2]);
    for (const q of make.shelter(kit))
      for (const i of [0, 1, 2, 0, 2, 3]) glass.push(...q[i]);
    for (const side of [1, -1])
      plates.plate(kit.world([-0.72, 1.2, 1.82 + side * 0.075]), s[2] - (side * Math.PI) / 2, "poster");
  }
  /** The bicycle that leans on a rack, on some of them. */
  function parked(kit: Kit, r: Place, winter: boolean) {
    const luck = luckOf(r[1], r[0]);
    if (luck >= (winter ? 0.12 : 0.5)) return;
    const colour = ["#17191b", "#23486e", "#7c1a1c", "#c9ccca", "#2f4f42", "#5c5f62"][Math.floor(luck * 97) % 6];
    kit.stand(...kit.world([0.1, 0, luck < 0.25 ? 0.1 : -0.2]), r[2] + ((luck * 40) % 0.25));
    make.bicycle(kit, { colour, rough: 0.35, metal: 0.2 }, false, 0.12);
  }
  const paned = (glass: Piece[]) => {
    const g = joinPieces(glass, { position: 3 });
    g.computeVertexNormals();
    return g;
  };

  let passing: Crossing | undefined;
  /** Gives meshes other shapes, which take over from those they had. */
  function renew(shapes: [T.Mesh, T.BufferGeometry][]) {
    passing?.finish();
    const former = shapes.map(([{ geometry, material, renderOrder, receiveShadow, onBeforeRender }]) => {
      const mesh = new T.Mesh(geometry, material);
      Object.assign(mesh, { renderOrder, receiveShadow, onBeforeRender, frustumCulled: false });
      return mesh;
    });
    group.add(...former);
    for (const [mesh, shape] of shapes) mesh.geometry = shape;
    passing = crossings.start(former, shapes.map(([mesh]) => mesh), () => {
      for (const mesh of former) {
        mesh.geometry.dispose();
        group.remove(mesh);
      }
    });
  }

  function* build(
    cx: number,
    cz: number,
    hidden?: (x: number, z: number) => boolean,
  ): Chore {
    const winter = snow.value > 0.5;
    let kit = new Kit(),
      plates = new Placards(faces.list),
      glass: number[] = [];
    const solids: Piece[] = [],
      flats: Piece[] = [],
      clear: Piece[] = [];
    const away = (x: number, z: number) => Math.hypot(x - cx, z - cz);
    const near = <R extends number[]>(rows: R[], limit = reach) =>
      rows
        .filter(([x, z]) => away(x, z) < limit && !hidden?.(x, z))
        .filter((row) => !felled.has(row));
    const drawn: Seat[] = [];
    let points = 0,
      corners = 0,
      open: { key: unknown; how: unknown } | undefined;
    const lay = (key: unknown, thing: Drawing) => {
      drawn.push([key, points, corners]);
      points += thing.solid.points;
      corners += thing.flat.points;
      solids.push(thing.solid);
      flats.push(thing.flat);
      if (thing.clear.points) clear.push(thing.clear);
    };
    /** What was drawn since `begin` is one thing. */
    const close = () => {
      if (!open) return;
      const thing = { solid: kit.piece(), flat: plates.piece(), clear: pieceOf({ position: [glass, 3] }) };
      lay(open.key, open.key ? around.keep(open.key, open.how, thing) : thing);
      open = undefined;
      [kit, plates, glass] = [new Kit(), new Placards(faces.list), []];
    };
    /** What follows belongs to this one. */
    const begin = (key: unknown, how: unknown = 0) => {
      close();
      open = { key, how };
    };
    /** Lays down what is known of something from the last place. Says whether there was anything. */
    const known = (key: unknown, how: unknown = 0) => {
      close();
      const thing = around.find(key, how);
      if (thing) lay(key, thing);
      return Boolean(thing);
    };
    const stand = (row: number[], how: unknown = 0, rise = sidewalkRise, key: unknown = row) => {
      const [x, z, h = 0] = row;
      begin(key, how);
      return kit.stand(x, ground(x, z) + rise, z, h);
    };
    for (const [rows, kind] of [[data.lamps, "metal"], [data.signals, "metal"], [data.poles, "wood"]] as const)
      for (const row of rows as number[][])
        if (felled.has(row) && askew.get(row)?.stays !== true && away(row[0], row[1]) < reach) {
          begin(undefined);
          kit.stand(row[0], ground(row[0], row[1]) + (kind === "wood" ? 0 : sidewalkRise), row[1], row[2]);
          make.stump(kit, kind, luckOf(row[0], row[1]));
        }

    for (const l of near(data.lamps, far)) {
      const fine = away(l[0], l[1]) < 100;
      if (known(l, fine)) continue;
      yield;
      stand(l, fine);
      make.lamp(kit, l[3] > 0, l[4] > 0, fine);
    }
    for (const p of near(data.poles, far)) {
      const fine = away(p[0], p[1]) < 110;
      if (known(p, fine)) continue;
      yield;
      stand(p, fine, 0);
      make.hydroPole(kit, p[3] > 0, luckOf(p[0], p[1]), fine);
    }
    for (const s of near(data.signals)) {
      const fine = away(s[0], s[1]) < 90;
      if (known(s, fine)) continue;
      yield;
      stand(s, fine);
      make.signalPole((heading) => kit.stand(s[0], ground(s[0], s[1]) + sidewalkRise, s[1], heading), s, fine);
    }
    for (const s of near(data.stops)) {
      if (known(s)) continue;
      yield;
      stand(s);
      lightly.stops(kit, plates, s, s[2], true);
    }
    const beside = ([x, z]: number[]) => away(x, z) < reach && !hidden?.(x, z);
    for (const post of plan.names.filter((n) => beside(n.at) && !felled.has(n))) {
      const fine = away(...post.at) < 70;
      if (known(post, fine)) continue;
      yield;
      stand([...post.at, 0], fine, sidewalkRise, post);
      hangNames(kit, plates, post, fine);
    }
    for (const sign of plan.signs.filter((s) => beside([s[0], s[1]]) && !felled.has(s))) {
      if (known(sign)) continue;
      yield;
      const [x, z, on] = sign;
      stand([x, z, 0], 0, sidewalkRise, sign);
      hangSigns(kit, plates, sign, housingOf(on, x, z));
    }
    for (const board of plan.boards.filter((b) => beside([b[0], b[1]]) && !felled.has(b))) {
      if (known(board)) continue;
      yield;
      const [x, z, facing, face] = board;
      stand([x, z, facing], 0, sidewalkRise, board);
      parkBoard(kit, plates, facing, face);
    }
    // Ploughs need the room of the posts that bend, so those spend the winter indoors.
    for (const b of near(data.bollards)) {
      if (winter && b[2] !== 2) continue;
      const fine = away(b[0], b[1]) < 60;
      if (known(b, fine)) continue;
      yield;
      stand([b[0], b[1]], fine, b[2] === 2 ? sidewalkRise : 0, b);
      lightly.bollards(kit, plates, b, 0, fine);
    }
    for (const s of near(data.bikeSigns)) {
      if (known(s)) continue;
      yield;
      stand(s);
      lightly.bikeSigns(kit, plates, s, s[2], true);
    }
    for (const h of near(data.hydrants)) {
      if (known(h)) continue;
      yield;
      stand(h);
      make.hydrant(kit);
    }
    for (const s of near(data.buses)) {
      if (known(s)) continue;
      yield;
      stand(s);
      busPlate(kit, plates, plan.calls.get(s) ?? [], s[2]);
    }
    for (const s of data.buses.filter((s) => s[3] && beside(s) && !roofless.has(s))) {
      if (known(roofOf(s))) continue;
      yield;
      stand(s, 0, sidewalkRise, roofOf(s));
      busShelter(kit, plates, s, glass);
    }
    for (const r of near(data.racks, reach * 0.8)) {
      if (known(r, winter)) continue;
      yield;
      stand(r, winter);
      make.rack(kit);
      parked(kit, r, winter);
    }
    for (const p of near(data.post)) {
      if (known(p)) continue;
      yield;
      stand(p);
      make.mailbox(kit);
    }
    for (const b of near(data.bins, reach * 0.7)) {
      if (known(b)) continue;
      yield;
      stand(b, 0, 0.02);
      lightly.bins(kit, plates, b, b[2], true);
    }
    close();
    const { shape: strands, hung } = yield* strung(cx, cz);
    yield;
    const [furniture, lettered] = [joinPieces(solids, Kit.kinds), joinPieces(flats, Placards.kinds)];
    yield;
    renew([[objects, furniture], [placards, lettered], [panes, clear.length ? paned(clear) : emptySurface()], [wires, strands]]);
    around.turn();
    seats = drawn;
    lines = hung;
    // What fell while this was in the making.
    for (const [key] of drawn) if (felled.has(key)) vanish(key);
    for (const row of roofless) vanish(roofOf(row));
    unhang();
  }

  /** Where a cable leaves a pole: so far beside its middle and so high, wherever the pole went. */
  function tied(pole: readonly number[], out: number, y: number): Vec {
    const reach = out + leaning(pole, y);
    const at: Vec = [pole[0] + Math.cos(pole[2]) * reach, ground(pole[0], pole[1]) + y, pole[1] - Math.sin(pole[2]) * reach];
    return askew.get(pole)?.carry(at) ?? at;
  }
  type Cable = { key: string; from: Vec; to: Vec; sag: number; thick: number; steps: number };
  /** The cables of one span: from pole to pole, or from a pole to a house. */
  function* cablesOf(w: Outfit["wires"][number]): Generator<Cable> {
    const p = data.poles[w[0]];
    if (w.length === 4) {
      const [, x, z, h] = w,
        end = ground(x, z) + h;
      yield { key: w + " power", from: tied(p, 0.17, 8.28), to: [x, end, z], sag: 0.25, thick: 0.016, steps: 8 };
      if (luckOf(p[0], p[1]) >= 0.5)
        yield { key: w + " phone", from: tied(p, 0.2, 6.5), to: [x, end - 0.35, z], sag: 0.3, thick: 0.009, steps: 8 };
      return;
    }
    const q = data.poles[w[1]];
    for (const { y, out, thick, sag } of make.cables)
      yield { key: `${w} ${y}`, from: tied(p, out, y), to: tied(q, out, y), sag, thick, steps: 10 };
  }
  function* strung(cx: number, cz: number): Chore<{ shape: T.BufferGeometry; hung: typeof lines }> {
    const pieces: Piece[] = [],
      hung: typeof lines = [];
    let from = 0;
    for (const w of spans) {
      const p = data.poles[w[0]];
      if (Math.hypot(p[0] - cx, p[1] - cz) > far || loosened(w)) continue;
      let piece = cables.find(w, 0);
      if (!piece) {
        yield;
        const strands = new Strands();
        for (const { from: a, to: b, sag, thick, steps } of cablesOf(w)) strands.hang(a, b, sag, thick, steps);
        piece = cables.keep(w, 0, strands.piece());
      }
      pieces.push(piece);
      hung.push([w, from, (from += piece.points)]);
    }
    cables.turn();
    return { shape: joinPieces(pieces, Strands.kinds), hung };
  }
  // How long each loose cable was before its pole moved.
  const lengths = new Map<string, number>();
  const longOf = ({ from, to }: Cable) => Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  let byPole: Map<readonly number[], Outfit["wires"]> | undefined;
  /** The spans that each pole holds, worked out when the first one is hit. */
  function spansOf() {
    if (byPole) return byPole;
    byPole = new Map(data.poles.map((pole) => [pole, []]));
    for (const w of spans) for (const n of w.length === 2 ? w : [w[0]]) byPole.get(data.poles[n])!.push(w);
    return byPole;
  }
  /** Every cable on a pole that leans or lies, those of the lanes too. */
  function* looseCables(): Generator<Cable> {
    const own = spansOf();
    for (const w of new Set([...askew.keys()].flatMap((pole) => own.get(pole) ?? []))) yield* cablesOf(w);
    for (const pole of askew.keys())
      for (const [x, z, high] of wiring?.dropsAt(pole[0], pole[1]) ?? [])
        yield { key: `${x},${z} drop`, from: tied(pole, 0.17, 8.1), to: [x, ground(x, z) + high, z], sag: 0.35, thick: 0.014, steps: 8 };
  }
  /** Draws the cables of the poles that moved as they hang now. One that is pulled too far breaks. */
  function swing() {
    const strands = new Strands();
    for (const cable of looseCables()) {
      const { key, from, to, sag, thick, steps } = cable,
        long = longOf(cable);
      if (!lengths.has(key)) lengths.set(key, long);
      if (!snapped.has(key) && long > lengths.get(key)! * 1.12) {
        snapped.add(key);
        sparked.push(from);
      }
      if (!snapped.has(key)) {
        // What comes closer hangs lower.
        strands.hang(from, to, sag + Math.max(0, lengths.get(key)! - long) * 0.6, thick, steps, ground);
        continue;
      }
      // Each end hangs down from what holds it, and its tip lies on the ground.
      for (const [end, other] of [[to, from], [from, to]]) {
        const flat = Math.hypot(other[0] - end[0], other[2] - end[2]) || 1,
          high = end[1] - ground(end[0], end[2]);
        if (high < 1) continue;
        const reach = Math.min(flat * 0.45, 0.8 + high * 0.35) / flat;
        const [x, z] = [end[0] + (other[0] - end[0]) * reach, end[2] + (other[2] - end[2]) * reach];
        strands.hang(end, [x, ground(x, z) + 0.03, z], high * 0.12, thick, steps, ground);
      }
    }
    swinging.geometry.dispose();
    swinging.geometry = strands.geometry();
    swinging.visible = strands.many > 0;
  }
  /** A pole moved, or stands again. */
  function moved(pole: readonly number[], fall?: Fall) {
    if (!fall) {
      askew.delete(pole);
      wiring?.loosen(pole[0], pole[1], false);
      if (!askew.size) {
        snapped.clear();
        lengths.clear();
      }
    } else if (askew.get(pole) !== fall) {
      if (!askew.has(pole)) {
        // Measured while it still stands.
        askew.set(pole, upright);
        for (const cable of looseCables()) if (!lengths.has(cable.key)) lengths.set(cable.key, longOf(cable));
        unhang();
        wiring?.loosen(pole[0], pole[1], true);
      }
      askew.set(pole, fall);
    }
    swing();
  }
  /** The signs that hang on something at a place. */
  const signsAt = (x: number, z: number) => plan.signs.filter((s) => s[0] === x && s[1] === z);

  const housingOf = (on: string, x: number, z: number) => {
    const signal = on === "signals" && data.signals.find((s) => s[0] === x && s[1] === z);
    return signal ? signal[2] - Math.PI / 2 : 0;
  };
  let centre = [Infinity, Infinity, 0],
    hiding: ((x: number, z: number) => boolean) | undefined;
  return Object.assign(group, {
    /** Has what stands around a point built, unless it is there already. */
    focus(x: number, z: number, hidden?: (x: number, z: number) => boolean) {
      if (
        Math.hypot(x - centre[0], z - centre[1]) < 32 &&
        centre[2] === snow.value &&
        hiding === hidden
      )
        return;
      centre = [x, z, snow.value];
      hiding = hidden;
      work.give("furniture", build(x, z, hidden));
    },
    /** Takes a light thing off its place, and hands it over to be moved about. */
    loosen(kind: StreetThing, row: Place) {
      felled.add(row);
      vanish(row);
      centre[0] = Infinity;
      const kit = new Kit(),
        plates = new Placards(faces.list);
      const turn = kind === "bollards" ? 0 : row[2];
      lightly[kind](kit.stand(0, 0, 0, turn), plates, row, turn, true);
      const mesh = new T.Mesh(kit.geometry(), solid);
      const signs = new T.Mesh(plates.geometry(), placards.material);
      for (const m of [mesh, signs]) m.castShadow = m.receiveShadow = true;
      return mesh.add(signs);
    },
    /** A lamp, a signal or a pole, which falls over its foot with the signs on it. */
    upright(kind: Upright, row: Place): Omit<Tall, "key"> {
      const [x, z, heading] = row,
        foot: Vec = [x, ground(x, z) + (kind === "poles" ? 0 : sidewalkRise), z],
        signs = signsAt(x, z);
      const draw: Record<Upright, (kit: Kit) => void> = {
        lamps: (kit) => make.lamp(kit, row[3]! > 0, row[4]! > 0, true, false),
        signals: (kit) => make.signalPole((h) => kit.stand(...foot, h), row, true, true),
        poles: (kit) => make.hydroPole(kit, row[3]! > 0, luckOf(x, z), true),
      };
      return {
        foot,
        tall: kind === "lamps" ? (row[3]! > 0 ? 9 : 7.4) : kind === "poles" ? make.poleTop : walkingOnly(row) ? make.walkingTop : make.signalTop,
        // The lights of a signal hang to the right of the way it faces.
        arm: kind === "lamps" ? heading : kind === "signals" ? heading! - Math.PI / 2 : undefined,
        parts() {
          const kit = new Kit().stand(...foot, heading),
            plates = new Placards(faces.list);
          draw[kind](kit);
          for (const sign of signs) hangSigns(kit.stand(...foot), plates, sign, housingOf(sign[2], x, z));
          return [
            { material: solid, shape: kit.geometry() },
            ...(plates.positions.length ? [{ material: placards.material as T.Material, shape: plates.geometry() }] : []),
          ];
        },
        show(on) {
          for (const key of [row, ...signs])
            if (on) felled.delete(key);
            else {
              felled.add(key);
              vanish(key);
            }
          centre[0] = Infinity;
        },
        moved: kind === "poles" ? (fall) => moved(row, fall) : undefined,
      };
    },
    /** Moves the wires that others hang on the same poles along with them. */
    wired(others: Wiring) {
      wiring = others;
    },
    /** Where cables tore since this was last asked. */
    torn: () => sparked.splice(0),
    /** A thing of the sidewalk that breaks, as shapes that can fly, and a way to hide it. */
    knock(kind: Exclude<Knocked, Upright>, row: Place): { parts: () => Part[]; show: (on: boolean) => void } {
      const [x, z] = row;
      const at = ([u, w]: readonly unknown[]) => u === x && w === z;
      const post = kind === "signs" ? plan.names.find((n) => at(n.at)) : undefined,
        sign = kind === "signs" ? plan.signs.find(at) : undefined,
        board = kind === "signs" ? plan.boards.find(at) : undefined;
      const gone = kind === "shelters" ? roofless : felled,
        keys = [row, post, sign, board].filter((key) => key !== undefined);
      return {
        parts() {
          const found: Part[] = [];
          /** Each of these flies by itself. */
          const piece = (draw: (kit: Kit, plates: Placards) => void) => {
            const kit = new Kit(),
              plates = new Placards(faces.list);
            draw(kit.stand(x, ground(x, z) + sidewalkRise, z, row[2] ?? 0), plates);
            const [stiff, lettered] = [kit.geometry(), plates.geometry()];
            if (stiff.attributes.position.count) found.push({ material: solid, shape: stiff });
            if (lettered.attributes.position.count) found.push({ material: placards.material as T.Material, shape: lettered });
          };
          if (kind === "hydrants") piece((kit) => make.hydrant(kit));
          else if (kind === "post") piece((kit) => make.mailbox(kit));
          else if (kind === "buses") piece((kit, plates) => busPlate(kit, plates, plan.calls.get(row as Outfit["buses"][number]) ?? [], row[2]));
          else if (kind === "shelters") piece((kit, plates) => busShelter(kit, plates, row, []));
          else if (kind === "racks") {
            piece((kit) => make.rack(kit));
            piece((kit) => parked(kit, row, snow.value > 0.5));
          } else
            piece((kit, plates) => {
              if (post) hangNames(kit, plates, post, true);
              if (sign) hangSigns(kit, plates, sign);
              if (board) parkBoard(kit.stand(x, ground(x, z) + sidewalkRise, z, board[2]), plates, board[2], board[3]);
            });
          return found;
        },
        show(on) {
          for (const key of keys)
            if (on) gone.delete(key);
            else {
              gone.add(key);
              vanish(kind === "shelters" ? roofOf(row) : key);
            }
          centre[0] = Infinity;
        },
      };
    },
    /** One piece of each material that breaks. */
    samples(): Part[] {
      const plates = new Placards(faces.list);
      plates.plate([0, 0, 0], 0, "stop");
      return [
        { material: solid, shape: new Kit().box([0, 0, 0], [1, 1, 1]).geometry() },
        { material: placards.material as T.Material, shape: plates.geometry() },
      ];
    },
    /** Whether something was knocked over at this very place. */
    gone: (x: number, z: number) =>
      felled.size > 0 &&
      [...felled].some((row) => Array.isArray(row) && row[0] === x && row[1] === z),
    dispose() {
      faces.map.dispose();
    },
  });
}
