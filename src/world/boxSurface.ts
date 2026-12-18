import type { TaggedBox } from './stationGeometry';

/**
 * De las cajas de la arquitectura, solo la superficie que se ve. Dibujar las cajas enteras dejaba
 * miles de caras superpuestas en el mismo plano (esquinas, molduras sobre la pared, foso contra
 * túnel, pasarelas sobre muros) que parpadeaban, más aún con el temblor de vértices. Aquí a cada
 * cara se le quita lo que queda tapado por otra caja y, cuando dos caras coinciden en un plano,
 * solo se queda la del material que manda. Puro: no depende de Three.js.
 */

/** Trozo rectangular de cara. `u` y `v` son los ejes que siguen a `axis` (x→y,z · y→z,x · z→x,y). */
export interface Quad {
  mat: string;
  axis: 0 | 1 | 2;
  sign: 1 | -1;
  /** Coordenada del plano en `axis`. */
  at: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /**
   * Contorno (u, v) cuando un vecino apoya un vértice a mitad de un lado (ver `stitch`): las cuatro
   * esquinas y esos vértices, en orden antihorario visto desde +axis.
   */
  rim?: [number, number][];
}

/** Dos caras paralelas más juntas que esto se consideran en el mismo plano (m). */
export const COPLANAR = 0.006;
/**
 * Cuánto se mete una cara bajo lo que la tapa (m): con el temblor de vértices, un borde que acabe
 * justo en la junta deja ver píxeles sueltos del fondo.
 */
const TUCK = 0.02;
/** Separación máxima entre vértices: las texturas afines se deforman en caras grandes (m). */
const SEGMENT = 1;
const HASH = 6;

/** Qué material se ve cuando dos caras coinciden: gana el número mayor. */
function priority(mat: string): number {
  switch (mat) {
    case 'cornice':
      return 9;
    case 'band':
      return 8;
    case 'skirting':
      return 7;
    case 'stripe':
      return 6;
    case 'planks':
    case 'deck':
    case 'stair':
    case 'escalator':
    case 'rail':
      return 5;
    case 'ceil':
      return 3.5;
    case 'wall':
    case 'pylon':
      return 3;
    case 'pit':
      return 2;
    case 'tunnel':
      return 1;
    default:
      return 4; // suelos, incluidos los de cada tipo de sala
  }
}

interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/**
 * Mete la cara un poco bajo lo que la tapa (ver `TUCK`), pero solo en los bordes que caen dentro
 * de ella: donde lo que tapa llega hasta el borde de la cara no hay junta que disimular.
 */
function tucked(face: Rect, cut: Rect): Rect {
  const tu = cut.u1 - cut.u0 > TUCK * 3 ? TUCK : 0;
  const tv = cut.v1 - cut.v0 > TUCK * 3 ? TUCK : 0;
  return {
    u0: cut.u0 > face.u0 + TUCK ? cut.u0 + tu : cut.u0,
    u1: cut.u1 < face.u1 - TUCK ? cut.u1 - tu : cut.u1,
    v0: cut.v0 > face.v0 + TUCK ? cut.v0 + tv : cut.v0,
    v1: cut.v1 < face.v1 - TUCK ? cut.v1 - tv : cut.v1,
  };
}

/** `r` sin lo que solape con `cut`: hasta cuatro trozos. */
function subtract(r: Rect, cut: Rect, out: Rect[]): void {
  if (cut.u0 >= r.u1 || cut.u1 <= r.u0 || cut.v0 >= r.v1 || cut.v1 <= r.v0) {
    out.push(r);
    return;
  }
  const u0 = Math.max(r.u0, cut.u0);
  const u1 = Math.min(r.u1, cut.u1);
  if (cut.u0 > r.u0) out.push({ u0: r.u0, u1: cut.u0, v0: r.v0, v1: r.v1 });
  if (cut.u1 < r.u1) out.push({ u0: cut.u1, u1: r.u1, v0: r.v0, v1: r.v1 });
  if (cut.v0 > r.v0) out.push({ u0, u1, v0: r.v0, v1: cut.v0 });
  if (cut.v1 < r.v1) out.push({ u0, u1, v0: cut.v1, v1: r.v1 });
}

const AXES = ['x', 'y', 'z'] as const;
const SIZES = ['sx', 'sy', 'sz'] as const;
const lo = (b: TaggedBox, a: number): number => b[AXES[a]!] - b[SIZES[a]!] / 2;
const hi = (b: TaggedBox, a: number): number => b[AXES[a]!] + b[SIZES[a]!] / 2;

/** Índice por celdas en planta para no comparar cada caja con todas. */
function spatialHash(boxes: readonly TaggedBox[]): (b: TaggedBox) => number[] {
  const cells = new Map<string, number[]>();
  const each = (b: TaggedBox, fn: (key: string) => void): void => {
    for (let i = Math.floor((lo(b, 0) - 0.05) / HASH); i <= (hi(b, 0) + 0.05) / HASH; i++)
      for (let k = Math.floor((lo(b, 2) - 0.05) / HASH); k <= (hi(b, 2) + 0.05) / HASH; k++)
        fn(`${i},${k}`);
  };
  boxes.forEach((b, n) =>
    each(b, (key) => (cells.get(key) ?? cells.set(key, []).get(key)!).push(n)),
  );
  return (b) => {
    const out = new Set<number>();
    each(b, (key) => cells.get(key)?.forEach((n) => out.add(n)));
    return [...out];
  };
}

export function visibleQuads(boxes: readonly TaggedBox[]): Quad[] {
  const near = spatialHash(boxes);
  const quads: Quad[] = [];
  boxes.forEach((box, i) => {
    const others = near(box).filter((j) => j !== i);
    const mine = priority(box.mat);
    for (const axis of [0, 1, 2] as const) {
      const u = (axis + 1) % 3;
      const v = (axis + 2) % 3;
      for (const sign of [-1, 1] as const) {
        const at = sign > 0 ? hi(box, axis) : lo(box, axis);
        const face: Rect = { u0: lo(box, u), u1: hi(box, u), v0: lo(box, v), v1: hi(box, v) };
        let parts: Rect[] = [face];
        for (const j of others) {
          const o = boxes[j]!;
          // Alturas de `o` medidas hacia fuera de la cara
          const back = sign > 0 ? lo(o, axis) - at : at - hi(o, axis);
          const front = sign > 0 ? hi(o, axis) - at : at - lo(o, axis);
          let cut: Rect;
          if (back <= COPLANAR && front > COPLANAR) {
            // `o` está delante: tapa la cara
            cut = tucked(face, { u0: lo(o, u), u1: hi(o, u), v0: lo(o, v), v1: hi(o, v) });
          } else if (Math.abs(front) <= COPLANAR) {
            // Caras en el mismo plano y hacia el mismo lado: se queda una sola
            const theirs = priority(o.mat);
            if (theirs < mine || (theirs === mine && j > i)) continue;
            cut = { u0: lo(o, u), u1: hi(o, u), v0: lo(o, v), v1: hi(o, v) };
          } else continue;
          const next: Rect[] = [];
          for (const r of parts) subtract(r, cut, next);
          parts = next;
          if (parts.length === 0) break;
        }
        for (const r of parts)
          if (r.u1 - r.u0 > 0.002 && r.v1 - r.v0 > 0.002)
            quads.push({ mat: box.mat, axis, sign, at, ...r });
      }
    }
  });
  return quads;
}

/**
 * Trocea los rectángulos en una rejilla de 1 m alineada con el mundo: así los vecinos de un mismo
 * plano comparten vértices y el temblor no abre rendijas entre ellos.
 */
export function segment(q: Quad): Quad[] {
  const cuts = (a: number, b: number): number[] => {
    const out = [a];
    for (let s = Math.floor(a / SEGMENT + 1) * SEGMENT; s < b - 0.05; s += SEGMENT)
      if (s > a + 0.05) out.push(s);
    out.push(b);
    return out;
  };
  const us = cuts(q.u0, q.u1);
  const vs = cuts(q.v0, q.v1);
  const out: Quad[] = [];
  for (let i = 0; i + 1 < us.length; i++)
    for (let k = 0; k + 1 < vs.length; k++)
      out.push({ ...q, u0: us[i]!, u1: us[i + 1]!, v0: vs[k]!, v1: vs[k + 1]! });
  return out;
}

/**
 * Cose las juntas: donde una cara termina a mitad del lado de otra, esa otra recibe también el
 * vértice. Sin ello el temblor de vértices abre ahí una fila de píxeles sueltos por los que se ve el
 * fondo. Hay que darle a la vez todas las caras que se tocan, sean del material que sean.
 */
export function stitch(quads: Quad[]): Quad[] {
  // Vértices agrupados por la recta (paralela a un eje) en la que están, a milímetros
  const mm = (x: number): number => Math.round(x * 1000);
  const lines = new Map<string, Set<number>>();
  const corner = (q: Quad, a: number, b: number): [number, number, number] => {
    const p: [number, number, number] = [0, 0, 0];
    p[q.axis] = q.at;
    p[(q.axis + 1) % 3] = a;
    p[(q.axis + 2) % 3] = b;
    return p;
  };
  const key = (d: number, p: readonly number[]): string =>
    `${d},${mm(p[(d + 1) % 3]!)},${mm(p[(d + 2) % 3]!)}`;
  for (const q of quads) {
    for (const p of [
      corner(q, q.u0, q.v0),
      corner(q, q.u1, q.v0),
      corner(q, q.u1, q.v1),
      corner(q, q.u0, q.v1),
    ]) {
      for (const d of [0, 1, 2]) {
        const k = key(d, p);
        (lines.get(k) ?? lines.set(k, new Set()).get(k)!).add(p[d]!);
      }
    }
  }
  for (const q of quads) {
    const u = (q.axis + 1) % 3;
    const v = (q.axis + 2) % 3;
    /** Vértices ajenos estrictamente dentro del lado que va por `d` desde `from`. */
    const between = (d: number, from: [number, number], a: number, b: number): number[] =>
      [...(lines.get(key(d, corner(q, ...from))) ?? [])]
        .filter((x) => x > a + 0.001 && x < b - 0.001)
        .sort((x, y) => x - y)
        .filter((x, i, all) => i === 0 || x - all[i - 1]! > 0.001);
    const bottom = between(u, [q.u0, q.v0], q.u0, q.u1);
    const right = between(v, [q.u1, q.v0], q.v0, q.v1);
    const top = between(u, [q.u0, q.v1], q.u0, q.u1).reverse();
    const left = between(v, [q.u0, q.v0], q.v0, q.v1).reverse();
    if (!bottom.length && !right.length && !top.length && !left.length) continue;
    q.rim = [
      [q.u0, q.v0],
      ...bottom.map((a): [number, number] => [a, q.v0]),
      [q.u1, q.v0],
      ...right.map((b): [number, number] => [q.u1, b]),
      [q.u1, q.v1],
      ...top.map((a): [number, number] => [a, q.v1]),
      [q.u0, q.v1],
      ...left.map((b): [number, number] => [q.u0, b]),
    ];
  }
  return quads;
}
