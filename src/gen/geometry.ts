import type { ModuleDef, Connector } from './modules';

/**
 * Geometría de rejilla de los módulos. Unidades: celdas de 3 m.
 *
 * Direcciones: 0 = +Z, 1 = +X, 2 = −Z, 3 = −X. Un giro de un paso lleva cada dirección a la
 * siguiente (0→1→2→3→0). La celda (i, j) cubre x ∈ [i, i+1], z ∈ [j, j+1].
 * Un módulo se coloca como: mundo = giro(local, k) + desplazamiento entero (en celdas).
 */

export type Dir = 0 | 1 | 2 | 3;
export type Vec = [number, number];

export const CELL = 3; // metros
/** Separación entre plantas de una estación (m): galería (−1), andenes (0) y vestíbulo (+1). */
export const FLOOR_H = 4.5;

const neg = (v: number): number => (v === 0 ? 0 : -v); // evita el -0

/** Vector (x, z) de cada dirección: 0 = +Z, 1 = +X, 2 = −Z, 3 = −X. */
export const DIR_VEC: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;
export const turn = (d: Dir, k: number): Dir => ((((d + k) % 4) + 4) % 4) as Dir;

/** Gira un punto (en unidades de celda) k pasos: (x, z) → (z, −x). */
export function rotPoint(x: number, z: number, k: number): Vec {
  let px = x;
  let pz = z;
  for (let n = 0; n < ((k % 4) + 4) % 4; n++) [px, pz] = [pz, neg(px)];
  return [px, pz];
}

/** Gira una celda k pasos: (i, j) → (j, −i−1). */
export function rotCell(i: number, j: number, k: number): Vec {
  let ci = i;
  let cj = j;
  for (let n = 0; n < ((k % 4) + 4) % 4; n++) [ci, cj] = [cj, neg(ci) - 1];
  return [ci, cj];
}

export const cellKey = (i: number, j: number): string => `${i},${j}`;

export function rotateCells(
  cells: readonly (readonly [number, number])[],
  k: number,
  p: Vec,
): Vec[] {
  return cells.map(([i, j]) => {
    const [ri, rj] = rotCell(i, j, k);
    return [ri + p[0], rj + p[1]];
  });
}

export function worldCells(def: ModuleDef, k: number, p: Vec): Vec[] {
  return rotateCells(def.cells, k, p);
}

export function worldConnector(c: Connector, k: number, p: Vec): Connector {
  const [x, z] = rotPoint(c.x, c.z, k);
  return { x: x + p[0], z: z + p[1], dir: turn(c.dir, k), span: c.span, level: c.level ?? 0 };
}

/** ¿Dos conectores en coordenadas de mundo forman una unión válida? */
export function connectorsMatch(a: Connector, b: Connector): boolean {
  return (
    a.span === b.span &&
    a.dir === opposite(b.dir) &&
    a.x === b.x &&
    a.z === b.z &&
    (a.level ?? 0) === (b.level ?? 0)
  );
}

/** Giro necesario para que el conector local `q` quede enfrentado a un conector de mundo de dirección `worldDir`. */
export function rotationToFace(q: Connector, worldDir: Dir): number {
  return (worldDir + 2 - q.dir + 8) % 4;
}
