import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from "three";
import type { Point } from "./geo";

export function groundPoint(
  camera: PerspectiveCamera,
  target: Vector3,
  [x, y]: Point,
) {
  const ray = new Vector3(x, y, 0.5)
    .unproject(camera)
    .sub(camera.position)
    .normalize();
  // Near the horizon an unconstrained ray can pan past the whole district.
  const distance = Math.min(
    camera.position.distanceTo(target) * 3,
    (camera.position.y - target.y) / Math.max(0.001, -ray.y),
  );
  return ray.multiplyScalar(distance).add(camera.position);
}
export function transformMap(
  camera: PerspectiveCamera,
  target: Vector3,
  from: Point,
  to: Point,
  scale: number,
  spin: number,
  tilt: number,
) {
  const p = groundPoint(camera, target, from);
  const s = new Spherical().setFromVector3(camera.position.clone().sub(target));
  s.theta += spin;
  s.phi = MathUtils.clamp(s.phi + tilt, 0.001, 1.5);
  s.radius = MathUtils.clamp(s.radius * scale, 4, 12500);
  camera.position.setFromSpherical(s).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const shift = p.sub(groundPoint(camera, target, to));
  shift.y = 0;
  target.add(shift);
  camera.position.add(shift);
  camera.updateMatrixWorld();
}
/** Moves the map in metres, ahead and to the right of where the camera faces. */
export function glide(
  camera: PerspectiveCamera,
  target: Vector3,
  ahead: number,
  right: number,
) {
  const { x, z } = target.clone().sub(camera.position).setY(0).normalize();
  const shift = new Vector3(x * ahead - z * right, 0, z * ahead + x * right);
  target.add(shift);
  camera.position.add(shift);
}
export function zoomScale(delta: number, mode: number) {
  return Math.exp(
    MathUtils.clamp(
      delta * (mode === 1 ? 0.062 : mode === 2 ? 0.7 : 0.0035),
      -0.69,
      0.69,
    ),
  );
}

type Pair = [Point, Point];

function measure([a, b]: Pair) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  return {
    midpoint: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Point,
    dx,
    dy,
    distance: Math.max(8, Math.hypot(dx, dy)),
    angle: Math.atan2(dy, dx),
  };
}

export function gestures(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  target: Vector3,
  enabled: () => boolean,
  update: () => void,
  signal: AbortSignal,
  zoomedOut: () => void,
) {
  const points = new Map<number, Point>();
  const options = { signal };
  const ndc = ([x, y]: Point): Point => [
    (x * 2) / canvas.clientWidth - 1,
    1 - (y * 2) / canvas.clientHeight,
  ];
  const center: Point = [0, 0];
  let wheel = 0,
    rotation = 0,
    anchor = center,
    frame = 0;
  let pair: Pair | undefined, mode: "tilt" | "transform" | undefined;
  let touchFrame = 0;
  // Outward zoom gathered while the map is off, which leaves street level.
  let outward = 0;
  function zoomOut(amount: number) {
    outward = Math.max(0, outward + amount);
    if (outward < 0.25) return;
    cancel();
    zoomedOut();
  }
  function resetPair() {
    cancelAnimationFrame(touchFrame);
    touchFrame = 0;
    mode = undefined;
    pair =
      points.size === 2 ? (Array.from(points.values()) as Pair) : undefined;
  }

  // A browser reports each finger separately. Compare both positions once per frame.
  function movePair() {
    touchFrame = 0;
    if (!pair || !enabled()) return;
    const next = Array.from(points.values()) as Pair;
    const a = measure(pair),
      b = measure(next);
    const dx = b.midpoint[0] - a.midpoint[0],
      dy = b.midpoint[1] - a.midpoint[1];
    if (!mode) {
      // Wait for a clear shared motion or a change in finger separation.
      const difference = Math.hypot(b.dx - a.dx, b.dy - a.dy);
      if (Math.max(Math.hypot(dx, dy), difference / 2) < 7) return;
      mode =
        Math.abs(dy) > Math.max(Math.abs(dx), difference * 0.8)
          ? "tilt"
          : "transform";
    }
    if (mode === "tilt") {
      transformMap(camera, target, center, center, 1, 0, -dy * 0.006);
    } else {
      transformMap(
        camera,
        target,
        ndc(a.midpoint),
        ndc(b.midpoint),
        a.distance / b.distance,
        b.angle - a.angle,
        0,
      );
    }
    pair = next;
    update();
  }
  function cancel() {
    cancelAnimationFrame(frame);
    frame = 0;
    wheel = rotation = 0;
    outward = 0;
    points.clear();
    resetPair();
  }
  function step() {
    frame = 0;
    if (!enabled()) return cancel();
    const fraction = Math.abs(wheel) < 0.003 ? wheel : wheel * 0.36;
    const spin = Math.abs(rotation) < 0.003 ? rotation : rotation * 0.36;
    wheel -= fraction;
    rotation -= spin;
    transformMap(camera, target, anchor, anchor, Math.exp(fraction), spin, 0);
    update();
    if (wheel || rotation) frame = requestAnimationFrame(step);
  }
  function zoom(scale: number, at = center) {
    anchor = at;
    wheel = MathUtils.clamp(wheel + Math.log(scale), -2.4, 2.4);
    if (!frame) frame = requestAnimationFrame(step);
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const scale = zoomScale(e.deltaY * (e.ctrlKey ? 3 : 1), e.deltaMode);
      if (enabled()) zoom(scale, ndc([e.clientX, e.clientY]));
      else zoomOut(Math.log(scale));
    },
    { signal, passive: false },
  );
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), options);
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (points.size === 0) cancel();
      points.set(e.pointerId, [e.clientX, e.clientY]);
      resetPair();
      canvas.setPointerCapture(e.pointerId);
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const prev = points.get(e.pointerId);
      if (!prev) return;
      const p: Point = [e.clientX, e.clientY];
      if (!enabled()) {
        if (points.size !== 2) {
          points.set(e.pointerId, p);
          return;
        }
        const before = measure(Array.from(points.values()) as Pair).distance;
        points.set(e.pointerId, p);
        const after = measure(Array.from(points.values()) as Pair).distance;
        zoomOut(Math.log(before / after));
        return;
      }
      points.set(e.pointerId, p);
      if (points.size === 2) {
        if (!touchFrame) touchFrame = requestAnimationFrame(movePair);
        return;
      } else if (points.size === 1) {
        if (e.buttons === 2 || e.shiftKey || e.ctrlKey)
          transformMap(
            camera,
            target,
            center,
            center,
            1,
            (prev[0] - p[0]) * 0.006,
            (prev[1] - p[1]) * 0.005,
          );
        else transformMap(camera, target, ndc(prev), ndc(p), 1, 0, 0);
      }
      update();
    },
    options,
  );
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    canvas.addEventListener(
      type,
      (e) => {
        if (!points.has(e.pointerId)) return;
        if (touchFrame && type === "pointerup") {
          cancelAnimationFrame(touchFrame);
          movePair();
        }
        points.delete(e.pointerId);
        resetPair();
      },
      options,
    );
  signal.addEventListener("abort", cancel, { once: true });
  return {
    cancel,
    doubleTap: (p: Point) => zoom(0.5, ndc(p)),
    zoom: (closer: boolean) => zoom(closer ? 1 / 1.6 : 1.6),
    rotate: (right: boolean) => {
      rotation += (right ? 1 : -1) * Math.PI / 6;
      zoom(1);
    },
  };
}
