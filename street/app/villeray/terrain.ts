import * as T from "three";
import { atOnce, type Chore } from "./chores.ts";
import { cellsOf, middleOf, step, type Heights } from "./grid.ts";
import { fade, fine, outline } from "./rim.ts";

const span = 32;

/** The corners of a square of `wide` by `high` cells of the grid, or of those among them that are `kept`. */
function cells(wide: number, high: number, stride: number, kept: (i: number, j: number) => boolean = () => true) {
  const index = new Uint32Array(wide * high * 6);
  let at = 0;
  for (let j = 0; j < high; j++)
    for (let i = 0; i < wide; i++) {
      if (!kept(i, j)) continue;
      const a = j * stride + i,
        b = a + stride;
      index[at++] = a;
      index[at++] = b;
      index[at++] = a + 1;
      index[at++] = b;
      index[at++] = b + 1;
      index[at++] = a + 1;
    }
  return index.subarray(0, at);
}

/**
 * The ground in tiles that share one grid, as far as it belongs to its map. Each reads it from its own first corner on, so the
 * same short list of corners serves them all.
 */
export function* laidTerrain(heights: Heights): Chore<T.BufferGeometry[]> {
  const [columns, rows] = cellsOf(heights),
    [east, south] = middleOf(heights),
    stride = columns + 1;
  const count = stride * (rows + 1);
  const position = new Float32Array(count * 3),
    uv = new Float32Array(count * 2);
  for (let j = 0, k = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++, k++) {
      position[3 * k] = east + (i - columns / 2) * step;
      position[3 * k + 1] = heights[k] / 100;
      position[3 * k + 2] = south + (j - rows / 2) * step;
      uv[2 * k] = i / columns;
      uv[2 * k + 1] = 1 - j / rows;
    }
    yield;
  }
  // Normals at the edges of a tile use the faces from both sides.
  const normal = new Float32Array(count * 3);
  // How far the ground rises to the east and to the south, over all the faces that meet at a corner.
  let u = 0,
    v = 0,
    faces = 0;
  const add = (east: number, south: number) => {
    u += east;
    v += south;
    faces++;
  };
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const k = j * stride + i,
        at = position[3 * k + 1];
      u = v = faces = 0;
      const west = i ? at - position[3 * k - 2] : 0,
        east = i < columns ? position[3 * k + 4] - at : 0,
        north = j ? at - position[3 * (k - stride) + 1] : 0,
        south = j < rows ? position[3 * (k + stride) + 1] - at : 0;
      if (i < columns && j < rows) add(east, south);
      if (i && j) add(west, north);
      if (i && j < rows) {
        const across = position[3 * (k + stride) - 2];
        add(west, across - position[3 * k - 2]);
        add(position[3 * (k + stride) + 1] - across, south);
      }
      if (i < columns && j) {
        const across = position[3 * (k - stride) + 4];
        add(across - position[3 * (k - stride) + 1], north);
        add(east, position[3 * k + 4] - across);
      }
      const long = Math.hypot(u, v, faces * step);
      normal[3 * k] = -u / long;
      normal[3 * k + 1] = (faces * step) / long;
      normal[3 * k + 2] = -v / long;
    }
    yield;
  }
  const shared = {
    position: new T.InterleavedBuffer(position, 3),
    uv: new T.InterleavedBuffer(uv, 2),
    normal: new T.InterleavedBuffer(normal, 3),
  };
  const corners = new T.BufferAttribute(Uint16Array.from(cells(span, span, stride)), 1);
  const tiles: T.BufferGeometry[] = [];
  const point = new T.Vector3();
  for (let z = 0; z < rows; z += span)
    for (let x = 0; x < columns; x += span) {
      const first = z * stride + x;
      const { own } = heights;
      let many = span * span;
      if (own) for (let j = many = 0; j < span; j++) for (let i = 0; i < span; i++) many += own[(z + j) * columns + x + i];
      if (!many) continue;
      const mine = many === span * span ? corners : new T.BufferAttribute(Uint16Array.from(cells(span, span, stride, (i, j) => own![(z + j) * columns + x + i] === 1)), 1);
      const tile = new T.BufferGeometry().setIndex(mine);
      for (const [name, buffer] of Object.entries(shared))
        tile.setAttribute(name, new T.InterleavedBufferAttribute(buffer, buffer.stride, first * buffer.stride));
      const bounds = new T.Box3();
      for (let j = 0; j <= span; j++)
        for (let i = 0; i <= span; i++)
          bounds.expandByPoint(point.fromBufferAttribute(tile.attributes.position, j * stride + i));
      // The points are those of the whole grid, so each tile says how far its own reach.
      tile.boundingBox = bounds;
      tile.boundingSphere = bounds.expandByScalar(0.001).getBoundingSphere(new T.Sphere());
      tiles.push(tile);
      yield;
    }
  return tiles;
}
export const terrainTiles = (heights: Heights) => atOnce(laidTerrain(heights));

/**
 * Has the ground end along the outline of its part of the city, where the plain city takes over,
 * instead of with whole cells. Gives what tells it how far inside each corner lies.
 */
export function endAtRim(material: T.Material, heights: Heights) {
  const [columns, rows] = cellsOf(heights);
  const rim = new T.DataTexture(new Uint8Array((columns + 1) * (rows + 1)).fill(255), columns + 1, rows + 1, T.RedFormat);
  rim.unpackAlignment = 1;
  rim.needsUpdate = true;
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.addEventListener("dispose", () => rim.dispose());
  material.customProgramCacheKey = () => `${key}/rim/${columns}/${rows}`;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.rim = { value: rim };
    shader.vertexShader =
      "uniform sampler2D rim;\nvarying float inland;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        inland = ( texelFetch( rim, ivec2( vec2( uv.x, 1. - uv.y ) * vec2( ${columns}., ${rows}. ) + .5 ), 0 ).r * 255. - ${outline}. ) / ${fine}.;`,
      );
    // Its edge is a little frayed, as no lawn or asphalt ends with a ruler.
    shader.fragmentShader =
      "varying float inland;\n" +
      shader.fragmentShader.replace(
        "void main() {",
        `void main() {
      if ( inland < ${fade[1].toFixed(1)} ) {
        float frayed = .5 + .25 * sin( groundPoint.x * 2.9 + 2. * sin( groundPoint.y * 1.3 ) ) + .25 * sin( groundPoint.y * 3.7 + 2. * sin( groundPoint.x * 1.7 ) );
        if ( inland < mix( ${fade[0].toFixed(1)}, ${fade[1].toFixed(1)}, frayed ) ) discard;
      }`,
      );
  };
  return (numbers: Uint8Array) => {
    (rim.image.data as Uint8Array).set(numbers);
    rim.needsUpdate = true;
  };
}
