import { AcousticSpace } from '../audio/acoustics';
import type { AcousticMap } from './acousticMap';
import type { Box, Vec3 } from './stationGeometry';

/**
 * Luz horneada por vértice: cuánto recibe cada punto de la arquitectura y de las piezas fijas de
 * cada fluorescente (con las paredes y las losas tapando) y cuánto lo tapan las esquinas y los
 * objetos cercanos. Puro: se calcula una vez al cargar la estación. El brillo de cada tubo se pone
 * aparte, en cada fotograma, así que siguen parpadeando y apagándose uno a uno.
 */

/** Fluorescentes distintos que puede recordar un vértice. */
export const LAMPS_PER_VERTEX = 4;
/** Alcance de un tubo (m), el mismo que el de las luces de punto. */
const RANGE = 14;
/** Luz rebotada: llega sin mirar hacia dónde da la superficie (o los techos quedarían negros). */
const BOUNCE = 0.2;
/** A esta distancia (m) de la superficie se comprueba si el tubo está a la vista. */
const LIFT = 0.22;

export interface BakeInput {
  lamps: readonly Vec3[];
  acoustics: AcousticMap;
  /** Cajas que hacen sombra de contacto: muros, suelos, techos y objetos. */
  occluders: readonly Box[];
}

export interface Baked {
  /** `LAMPS_PER_VERTEX` índices de tubo y su peso por vértice. */
  index: Float32Array;
  weight: Float32Array;
  /** 1 = despejado … menor = metido en un rincón. */
  occlusion: Float32Array;
}

/** Rejilla para preguntar deprisa si un punto está dentro de alguna caja. */
function boxGrid(boxes: readonly Box[]): (x: number, y: number, z: number) => boolean {
  const SIZE = 1;
  const grid = new Map<number, Box[]>();
  const key = (i: number, j: number): number => (i + 1024) * 4096 + (j + 1024);
  for (const b of boxes) {
    const i1 = Math.floor((b.x + b.sx / 2) / SIZE);
    const j1 = Math.floor((b.z + b.sz / 2) / SIZE);
    for (let i = Math.floor((b.x - b.sx / 2) / SIZE); i <= i1; i++)
      for (let j = Math.floor((b.z - b.sz / 2) / SIZE); j <= j1; j++) {
        const k = key(i, j);
        (grid.get(k) ?? grid.set(k, []).get(k)!).push(b);
      }
  }
  return (x, y, z) => {
    const list = grid.get(key(Math.floor(x / SIZE), Math.floor(z / SIZE)));
    if (!list) return false;
    for (const b of list)
      if (
        Math.abs(y - b.y) < b.sy / 2 &&
        Math.abs(x - b.x) < b.sx / 2 &&
        Math.abs(z - b.z) < b.sz / 2
      )
        return true;
    return false;
  };
}

export function createLightBaker(
  input: BakeInput,
): (position: ArrayLike<number>, normal: ArrayLike<number>) => Baked {
  const space = new AcousticSpace(input.acoustics);
  const solid = boxGrid(input.occluders);

  // Tubos por zona, para no probar los de la otra punta de la estación
  const near = new Map<number, number[]>();
  const zone = (x: number, z: number): number =>
    (Math.floor(x / RANGE) + 512) * 1024 + (Math.floor(z / RANGE) + 512);
  input.lamps.forEach((l, i) => {
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const k = zone(l.x + dx * RANGE, l.z + dz * RANGE);
        (near.get(k) ?? near.set(k, []).get(k)!).push(i);
      }
  });

  /** Qué tubos se ven desde cada punto de una rejilla de 0,75 m (vecinos comparten la respuesta). */
  const seen = new Map<number, Map<number, number>>();
  const visibility = (x: number, y: number, z: number, lamp: number): number => {
    const q = (v: number): number => Math.round(v / 0.75);
    const key = ((q(x) + 4096) * 8192 + (q(z) + 4096)) * 64 + (q(y) + 32);
    let lamps = seen.get(key);
    if (!lamps) seen.set(key, (lamps = new Map()));
    let v = lamps.get(lamp);
    if (v === undefined) {
      const l = input.lamps[lamp]!;
      // El tubo mide más de un metro: se mira a sus dos puntas y la sombra sale suave
      const from = { x, y, z };
      v = 0;
      for (const end of [-0.55, 0.55])
        if (space.trace(from, { x: l.x + end, y: l.y - 0.1, z: l.z }).walls === 0) v += 0.5;
      lamps.set(lamp, v);
    }
    return v;
  };

  const snap = (v: number): number => Math.round(v * 100) + 20000;

  return (position, normal) => {
    const count = position.length / 3;
    const index = new Float32Array(count * LAMPS_PER_VERTEX);
    const weight = new Float32Array(count * LAMPS_PER_VERTEX);
    const occlusion = new Float32Array(count);
    const bestI = [0, 0, 0, 0];
    const bestW = [0, 0, 0, 0];
    /** Vértices ya calculados (misma posición y normal): las mallas repiten las esquinas. */
    const done = new Map<number, number>();
    for (let v = 0; v < count; v++) {
      const x = position[v * 3]!;
      const y = position[v * 3 + 1]!;
      const z = position[v * 3 + 2]!;
      const nx = normal[v * 3]!;
      const ny = normal[v * 3 + 1]!;
      const nz = normal[v * 3 + 2]!;
      const facingCode = (Math.round(nx) + 1) * 9 + (Math.round(ny) + 1) * 3 + (Math.round(nz) + 1);
      // Las normales inclinadas (piezas del kit) se redondean: solo se comparten en el mismo punto
      const key = ((snap(x) * 40000 + snap(z)) * 40000 + snap(y)) * 27 + facingCode;
      const same = done.get(key);
      if (same !== undefined) {
        const from = same * LAMPS_PER_VERTEX;
        for (let k = 0; k < LAMPS_PER_VERTEX; k++) {
          index[v * LAMPS_PER_VERTEX + k] = index[from + k]!;
          weight[v * LAMPS_PER_VERTEX + k] = weight[from + k]!;
        }
        occlusion[v] = occlusion[same]!;
        continue;
      }
      done.set(key, v);
      const sx = x + nx * LIFT;
      const sy = y + ny * LIFT;
      const sz = z + nz * LIFT;

      // --- Los cuatro tubos que más le dan ---
      bestW.fill(0);
      bestI.fill(0);
      let rest = 0;
      for (const i of near.get(zone(x, z)) ?? []) {
        const l = input.lamps[i]!;
        const dx = l.x - x;
        const dy = l.y - y;
        const dz = l.z - z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= RANGE * RANGE) continue;
        const d = Math.sqrt(d2) || 1;
        const facing = Math.max(0, (nx * dx + ny * dy + nz * dz) / d);
        const window = Math.max(0, 1 - (d2 * d2) / RANGE ** 4) ** 2;
        let w = (facing / Math.max(d2, 0.8) + BOUNCE / (d2 + 3)) * window;
        if (w <= 0.0008) continue;
        w *= visibility(sx, sy, sz, i);
        if (w <= 0) continue;
        let slot = 0;
        for (let k = 1; k < LAMPS_PER_VERTEX; k++) if (bestW[k]! < bestW[slot]!) slot = k;
        if (w > bestW[slot]!) {
          rest += bestW[slot]!;
          bestW[slot] = w;
          bestI[slot] = i;
        } else rest += w;
      }
      // Lo que sobra se reparte entre los elegidos: no se pierde luz
      const kept = bestW[0]! + bestW[1]! + bestW[2]! + bestW[3]!;
      const boost = kept > 0 ? 1 + rest / kept : 1;
      for (let k = 0; k < LAMPS_PER_VERTEX; k++) {
        index[v * LAMPS_PER_VERTEX + k] = bestI[k]!;
        weight[v * LAMPS_PER_VERTEX + k] = bestW[k]! * boost;
      }

      // --- Sombra de contacto: qué hay a mano alrededor de la normal ---
      // Dos ejes del plano de la superficie
      const flat = Math.abs(ny) > 0.7;
      const ux = flat ? 1 : -nz;
      const uz = flat ? 0 : nx;
      const vy = flat ? 0 : 1;
      const vz = flat ? 1 : 0;
      let blocked = 0;
      for (const reach of [0.22, 0.6]) {
        const k = reach === 0.22 ? 1.3 : 0.7;
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const px = x + (nx * 0.6 + ux * a * 0.8) * reach;
          const py = y + (ny * 0.6 + vy * b * 0.8) * reach;
          const pz = z + (nz * 0.6 + (uz * a + vz * b) * 0.8) * reach;
          if (solid(px, py, pz)) blocked += k;
        }
      }
      occlusion[v] = 1 - Math.min(0.6, blocked * 0.11);
    }
    return { index, weight, occlusion };
  };
}
