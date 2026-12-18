import * as THREE from 'three';
import {
  BODY_BOTTOM,
  HALF_WIDTH,
  ROOF_LIMIT,
  noseSetback,
  type RollingStock,
} from './rollingStock';

/**
 * La carrocería de un coche: la sección de su modelo estirada a lo largo. Grupos de material:
 * costados, techo, bajos, testero de delante (+z) y testero de detrás (−z). Se subdivide cada metro:
 * con texturas afines, un panel de 18 m en un solo cuadrilátero haría bailar la librea.
 */

export const SHELL_SIDE = 0;
export const SHELL_ROOF = 1;
export const SHELL_UNDER = 2;
export const SHELL_FRONT = 3;
export const SHELL_BACK = 4;

/** Metros de costado que cubre una repetición de su textura, y alto que cubre (desde los bajos). */
export const SIDE_TEXTURE = { length: 6, height: 3.4 };
/** Alto que cubre la textura de un testero, desde los bajos. */
export const CAP_HEIGHT = ROOF_LIMIT - BODY_BOTTOM;

/**
 * Cortes de la pared (cada ≈ 40 cm, o los acanalados ondearían): el inicio del morro tiene que caer
 * en uno.
 */
const WALL_LEVELS = [BODY_BOTTOM, -0.57, -0.15, 0.28, 0.72, 1.08, 1.45, 1.82];
/** Columnas de cada testero. */
const CAP_COLUMNS = 4;

type Point = readonly [number, number];

/** Media sección (x ≥ 0), de abajo arriba. */
export function halfProfile(stock: RollingStock): Point[] {
  const wallTop = stock.roof.profile[0]![1];
  return [
    ...WALL_LEVELS.filter((y) => y < wallTop).map((y): Point => [HALF_WIDTH, y]),
    ...stock.roof.profile,
  ];
}

/** `head`: primer coche, con el morro de su modelo si lo tiene. */
export function shellGeometry(
  stock: RollingStock,
  length: number,
  head: boolean,
): THREE.BufferGeometry {
  const profile = halfProfile(stock);
  const wallTop = stock.roof.profile[0]![1];
  const groups: { position: number[]; uv: number[] }[] = Array.from({ length: 5 }, () => ({
    position: [],
    uv: [],
  }));
  const half = length / 2;
  const slices = Math.round(length);
  /** z de la estación `i` a la altura `y`: la última se retira con el morro. */
  const zAt = (i: number, y: number): number =>
    -half + (i * length) / slices - (head && i === slices ? noseSetback(stock, y) : 0);

  type V = [number, number, number, number, number]; // x, y, z, u, v
  const tri = (group: number, ...v: V[]): void => {
    const g = groups[group]!;
    for (const [x, y, z, u, w] of v) {
      g.position.push(x, y, z);
      g.uv.push(u, w);
    }
  };
  /** `a`, `b`, `c`, `d` en sentido antihorario visto desde fuera. */
  const quad = (group: number, a: V, b: V, c: V, d: V): void => {
    tri(group, a, b, c);
    tri(group, a, c, d);
  };

  let arc = 0;
  for (let k = 1; k < profile.length; k++) {
    const [px, py] = profile[k - 1]!;
    const [qx, qy] = profile[k]!;
    const roof = py >= wallTop - 1e-6;
    const run = Math.hypot(qx - px, qy - py);
    for (const s of [1, -1]) {
      for (let i = 0; i < slices; i++) {
        const at = (x: number, y: number, j: number, along: number): V => {
          const z = zAt(j, y);
          if (roof) return [s * x, y, z, z / 3, along / 1.2];
          // Cada costado se lee de izquierda a derecha visto desde fuera
          const u = (s > 0 ? half - z : z + half) / SIDE_TEXTURE.length;
          return [s * x, y, z, u, (y - BODY_BOTTOM) / SIDE_TEXTURE.height];
        };
        const low0 = at(px, py, i, arc);
        const low1 = at(px, py, i + 1, arc);
        const top1 = at(qx, qy, i + 1, arc + run);
        const top0 = at(qx, qy, i, arc + run);
        const group = roof ? SHELL_ROOF : SHELL_SIDE;
        if (s > 0) quad(group, low1, low0, top0, top1);
        else quad(group, low0, low1, top1, top0);
      }
    }
    if (roof) arc += run;
    // Testeros: una tira horizontal por cada tramo de la sección
    for (const front of [true, false]) {
      const i = front ? slices : 0;
      const cap = (x: number, y: number, column: number): V => {
        const t = column / CAP_COLUMNS;
        const at = (front ? 2 * t - 1 : 1 - 2 * t) * x;
        const u = ((front ? at : -at) + HALF_WIDTH) / (2 * HALF_WIDTH);
        return [at, y, zAt(i, y), u, (y - BODY_BOTTOM) / CAP_HEIGHT];
      };
      for (let c = 0; c < CAP_COLUMNS; c++)
        quad(
          front ? SHELL_FRONT : SHELL_BACK,
          cap(px, py, c),
          cap(px, py, c + 1),
          cap(qx, qy, c + 1),
          cap(qx, qy, c),
        );
    }
  }
  for (let i = 0; i < slices; i++) {
    const [z0, z1] = [zAt(i, BODY_BOTTOM), zAt(i + 1, BODY_BOTTOM)];
    const at = (x: number, z: number): V => [x, BODY_BOTTOM, z, x, z];
    quad(
      SHELL_UNDER,
      at(-HALF_WIDTH, z0),
      at(HALF_WIDTH, z0),
      at(HALF_WIDTH, z1),
      at(-HALF_WIDTH, z1),
    );
  }

  const geometry = new THREE.BufferGeometry();
  const position: number[] = [];
  const uv: number[] = [];
  groups.forEach((g, material) => {
    const start = position.length / 3;
    position.push(...g.position);
    uv.push(...g.uv);
    geometry.addGroup(start, g.position.length / 3, material);
  });
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}
