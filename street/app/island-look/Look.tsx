"use client";
import * as T from "three";
import { useEffect, useRef } from "react";
import { daylight } from "../villeray/light";
import { daytime } from "../villeray/daytime";
import { countsDown } from "../villeray/depths";
import { film } from "../villeray/film";
import { skyDome } from "../villeray/sky";
import { paint } from "../villeray/island/cover";
import { dressing } from "../villeray/island/dressing";
import { buildingLook, crowns, dressingLook, geometryOf, groundLook } from "../villeray/island/looks";
import { bodies, decks, ground, levelAt, plans, shownParts, type Plan, type Shape } from "../villeray/island/shapes";
import { tileOf, unzipped, type Index } from "../villeray/island/tiles";
import version from "../villeray/island/version.json";

const folder = `/island/${version.folder}/`;

async function show(canvas: HTMLCanvasElement) {
  const params = new URLSearchParams(location.search);
  const [x, z, range, angle, tilt] = (params.get("at") ?? "0,0,600,-0.7,0.9").split(",").map(Number);
  const street = params.has("street"),
    phone = params.has("phone"),
    winter = params.get("season") === "winter";
  const detailed = new Set((params.get("detailed") ?? "").split(",").filter(Boolean).map(Number));
  const reach = Number(params.get("near") ?? (phone ? 700 : 1100)),
    wide = Number(params.get("middle") ?? (phone ? 3000 : 7000));
  const index: Index = await (await fetch(folder + "index.json")).json();
  const render = new T.WebGLRenderer({ canvas, antialias: false, reversedDepthBuffer: true });
  render.setPixelRatio(phone ? 1.65 : 1);
  render.setSize(innerWidth, innerHeight);
  render.shadowMap.enabled = true;
  render.shadowMap.type = T.PCFShadowMap;
  render.shadowMap.autoUpdate = false;
  render.info.autoReset = false;
  const world = new T.Scene();
  const light = daylight(phone ? 2048 : 4096, countsDown(render)),
    lens = film(render, phone);
  let again = 0;
  const dome = skyDome(phone, () => again++);
  world.add(light.group, dome);
  const hour = params.get("hour");
  const day = daytime(light, dome, lens.look, hour ? Number(hour) : undefined);
  day.set(winter ? "winter" : "summer");
  const snow = { value: Number(winter) };
  const look = buildingLook(snow),
    dressed = dressingLook(snow);
  const counted = { near: 0, middle: 0, bytes: 0, nearBytes: 0, triangles: { near: 0, middle: 0, far: 0 }, buildings: 0, slowest: 0 };
  const picture = (tile: ReturnType<typeof tileOf>, plan: Plan, high: number, across: number) => {
    const sheet = new OffscreenCanvas(across, high);
    // The graphics chip would count four points in each square, and kerbs would wave.
    paint(sheet.getContext("2d", { willReadFrequently: true })!, tile, plan, across, high);
    const map = new T.CanvasTexture(sheet);
    map.flipY = false;
    map.colorSpace = T.NoColorSpace;
    map.anisotropy = 8;
    return map;
  };
  const add = (shape: Shape, material: T.Material, corner: [number, number], kind: "near" | "middle" | "far", replaced?: Set<number>) => {
    const geometry = geometryOf(shape);
    for (const [start, count] of shownParts(shape.parts, detailed, replaced)) {
      geometry.addGroup(start, count, 0);
      counted.triangles[kind] += count / 3;
    }
    const mesh = new T.Mesh(geometry, [material]);
    mesh.position.set(corner[0], 0, corner[1]);
    mesh.scale.set(...shape.scale);
    mesh.castShadow = material === look || material === dressed;
    mesh.receiveShadow = true;
    world.add(mesh);
  };
  const leafy = ({ leaves, built }: ReturnType<typeof tileOf>, w: number, h: number) => {
    const shares = new Uint8Array(w * h * 2);
    for (let i = 0; i < w * h; i++) shares.set([leaves[i], built[i] ?? 0], i * 2);
    const map = new T.DataTexture(shares, w, h, T.RGFormat);
    map.magFilter = map.minFilter = T.LinearFilter;
    map.unpackAlignment = 1;
    map.needsUpdate = true;
    return map;
  };
  const away = (i: number, j: number, size: number) =>
    Math.hypot(Math.max(0, i * size - x, x - (i + 1) * size), Math.max(0, j * size - z, z - (j + 1) * size));
  const nearHere = index.near.tiles.filter(([i, j]) => away(i, j, 512) < reach),
    middleHere = index.middle.tiles.filter(([i, j]) => away(i, j, 2048) < wide);
  let standing = 0;
  const load = async (kind: "near" | "middle", [i, j, bytes]: number[]) => {
    const file = await unzipped(await fetch(`${folder}${kind}/${i}_${j}.bin`));
    const began = performance.now();
    const plan = plans[kind],
      tile = tileOf(file);
    const corner: [number, number] = [i * plan.size[0], j * plan.size[1]];
    const replaced = new Set(
      kind === "near" ? [] : nearHere.filter(([a, b]) => a >> 2 === i && b >> 2 === j).map(([a, b]) => (a & 3) + 4 * (b & 3)),
    );
    // The kerbs underfoot need a finer picture than those a few streets away.
    const sheet = kind === "near" ? (phone ? 512 : 1024) * (away(i, j, 512) < 60 ? 2 : 1) : 1024;
    add(ground(tile, plan), groundLook(picture(tile, plan, sheet, sheet), plan, snow, kind === "middle" ? leafy(tile, 64, 64) : undefined), corner, kind, replaced);
    add(bodies(tile, plan), look, corner, kind, replaced);
    // Bridges of a middle tile belong to no part of it, so they stay unless all of it is replaced.
    if (tile.deckPoints.length && (kind === "near" || !replaced.size)) add(decks(tile, plan), look, corner, kind);
    if (kind === "near") {
      if (away(i, j, 512) < (phone ? 60 : 260)) add(dressing(tile, plan), dressed, corner, kind);
      const wood = crowns(tile, (u, v) => levelAt(tile, plan, u, v), snow, (home) => !detailed.has(home), phone ? 2 : 1, away(i, j, 512) < (phone ? 40 : 160));
      wood.position.set(corner[0], 0, corner[1]);
      wood.castShadow = wood.receiveShadow = true;
      counted.triangles.near += (wood.count * wood.geometry.attributes.position.count) / 3;
      world.add(wood);
      counted.nearBytes += bytes;
      counted.buildings += tile.floor.length;
      if (Math.floor(x / 512) === i && Math.floor(z / 512) === j) standing = levelAt(tile, plan, x - corner[0], z - corner[1]);
    }
    counted[kind]++;
    counted.bytes += bytes;
    counted.slowest = Math.max(counted.slowest, performance.now() - began);
  };
  for (const tile of nearHere) await load("near", tile);
  for (const tile of middleHere) await load("middle", tile);
  if (!params.has("nofar")) {
    const [w, h] = index.farCells;
    const tile = tileOf(await unzipped(await fetch(folder + "far.bin")), w + 1);
    const replaced = new Set(middleHere.map(([i, j]) => i - index.corner[0] / 2048 + (j - index.corner[1] / 2048) * (w / 16)));
    add(ground(tile, plans.far), groundLook(picture(tile, plans.far, Math.round((4096 * h) / w), 4096), plans.far, snow, leafy(tile, w, h)), index.corner, "far", replaced);
    add(bodies(tile, plans.far), look, index.corner, "far", replaced);
    if (tile.deckPoints.length) add(decks(tile, plans.far), look, index.corner, "far");
  }
  const camera = new T.PerspectiveCamera(street ? 62 : 48, innerWidth / innerHeight, street ? 0.2 : Math.max(0.5, range / 100), 60000);
  const target = new T.Vector3(x, standing + (street ? 1.65 : 0), z);
  if (street) {
    camera.position.copy(target);
    camera.lookAt(x + Math.sin(angle), target.y + Math.tan(tilt || 0), z - Math.cos(angle));
  } else {
    camera.position.set(x + range * Math.sin(tilt) * Math.sin(angle), target.y + range * Math.cos(tilt), z + range * Math.sin(tilt) * Math.cos(angle));
    camera.lookAt(target);
  }
  camera.updateMatrixWorld();
  const r = street ? 20 : range;
  lens.look.haze(r + 900, r * 2.6 + 9000);
  lens.look.corners = T.MathUtils.clamp(r * 0.022, 1.1, 14);
  await render.compileAsync(world, camera);
  let settled = 0,
    known = -1;
  function frame() {
    light.follow(target.x, target.y, target.z, r);
    if (light.refresh(render) || known !== again) lens.reset();
    known = again;
    render.info.reset();
    const improving = lens.take(world, camera, light.frame);
    if (!improving && ++settled > 2) {
      Object.assign(canvas.dataset, { ready: "yes", counted: JSON.stringify({ ...counted, slowest: Math.round(counted.slowest), calls: render.info.render.calls, drawn: render.info.render.triangles }) });
      return;
    }
    requestAnimationFrame(frame);
  }
  frame();
}

export default function Look() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    show(canvas.current!).catch((error) => {
      canvas.current!.dataset.ready = "failed: " + error;
      throw error;
    });
  }, []);
  return <canvas ref={canvas} style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh" }} />;
}
