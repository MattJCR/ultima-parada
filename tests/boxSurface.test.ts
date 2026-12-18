import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { COPLANAR, segment, stitch, visibleQuads, type Quad } from '../src/world/boxSurface';
import {
  computeStationGeometry,
  type StationGeometry,
  type TaggedBox,
} from '../src/world/stationGeometry';

const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: string) => ({
  x,
  y,
  z,
  sx,
  sy,
  sz,
  mat,
});

/** Parejas de trozos en el mismo plano, hacia el mismo lado y solapados: cada una parpadearía. */
function overlapping(quads: readonly Quad[]): string[] {
  const planes = new Map<string, Quad[]>();
  for (const q of quads) {
    const key = `${q.axis}|${q.sign}|${Math.floor(q.u0 / 6)}`;
    (planes.get(key) ?? planes.set(key, []).get(key)!).push(q);
  }
  const out: string[] = [];
  for (const list of planes.values()) {
    list.sort((a, b) => a.at - b.at);
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length && list[j]!.at - list[i]!.at <= COPLANAR; j++) {
        const [a, b] = [list[i]!, list[j]!];
        const du = Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0);
        const dv = Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0);
        if (du > 0.005 && dv > 0.005) out.push(`${a.mat}~${b.mat} eje ${a.axis} en ${a.at}`);
      }
  }
  return out;
}

const drawn = (g: StationGeometry): TaggedBox[] =>
  [
    ...g.floors,
    ...g.pitFloors,
    ...g.ceilings,
    ...g.walls,
    ...g.stripes,
    ...g.trims,
    ...g.props,
  ].filter((b) => !b.hidden);

describe('superficie visible de las cajas', () => {
  it('dos paredes que se cruzan no dejan caras superpuestas ni interiores', () => {
    const quads = visibleQuads([
      box(0, 1, 0, 3.3, 2, 0.3, 'wall'),
      box(1.5, 1, 1.5, 0.3, 2, 3.3, 'wall'),
      box(0, -0.1, 0, 6, 0.2, 6, 'floor'),
    ]).flatMap(segment);
    expect(overlapping(quads)).toEqual([]);
    // Nada de la tapa del suelo en mitad de una pared, lejos de sus bordes
    expect(quads.some((q) => q.axis === 1 && q.at === 0 && inside(q, 0, 0))).toBe(false);
  });

  it('una moldura se lleva el trozo de pared que tapa', () => {
    const quads = visibleQuads([
      box(0, 1.5, 0, 6, 3, 0.3, 'wall'),
      box(0, 1.2, 0, 6.02, 0.18, 0.324, 'band'),
    ]);
    const front = quads.filter((q) => q.axis === 2 && q.sign === 1 && q.mat === 'wall');
    // Solo queda pared por encima y por debajo (metida 2 cm bajo la moldura)
    expect(front.every((q) => q.v1 <= 1.11 + 0.021 || q.v0 >= 1.29 - 0.021)).toBe(true);
    expect(quads.some((q) => q.mat === 'band' && q.axis === 2 && q.sign === 1)).toBe(true);
  });

  it('cose las juntas: ningún vértice cae a mitad del lado de otra cara', () => {
    const net = generateWorld(1234).network;
    for (const station of net.stations.slice(0, 6)) {
      const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
      const quads = stitch(visibleQuads(drawn(geo)).flatMap(segment));
      expect(cracks(quads).slice(0, 5)).toEqual([]);
    }
  }, 300_000);

  it('en las estaciones generadas no queda ninguna cara superpuesta ni falta superficie', () => {
    const problems: string[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
        const boxes = drawn(geo);
        const quads = visibleQuads(boxes);
        const tag = `${seed}/${station.id}`;
        problems.push(
          ...overlapping(quads)
            .slice(0, 3)
            .map((p) => `${tag}: ${p}`),
        );
        problems.push(
          ...holes(boxes, quads)
            .slice(0, 3)
            .map((p) => `${tag}: hueco ${p}`),
        );
      }
    }
    expect(problems.slice(0, 10)).toEqual([]);
  }, 300_000);
});

/** Contorno de una cara en 3D. */
function outline(q: Quad): [number, number, number][] {
  const rim = q.rim ?? [
    [q.u0, q.v0],
    [q.u1, q.v0],
    [q.u1, q.v1],
    [q.u0, q.v1],
  ];
  return rim.map(([a, b]) => {
    const p: [number, number, number] = [0, 0, 0];
    p[q.axis] = q.at;
    p[(q.axis + 1) % 3] = a!;
    p[(q.axis + 2) % 3] = b!;
    return p;
  });
}

/** Lados (paralelos a un eje) con un vértice ajeno en medio: por ahí se abren rendijas. */
function cracks(quads: readonly Quad[]): string[] {
  const mm = (x: number): number => Math.round(x * 1000);
  const key = (d: number, p: number[]): string =>
    `${d},${mm(p[(d + 1) % 3]!)},${mm(p[(d + 2) % 3]!)}`;
  const lines = new Map<string, number[]>();
  for (const q of quads)
    for (const p of outline(q))
      for (const d of [0, 1, 2]) {
        const k = key(d, p);
        (lines.get(k) ?? lines.set(k, []).get(k)!).push(p[d]!);
      }
  const out: string[] = [];
  for (const q of quads) {
    const points = outline(q);
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]!;
      const d = [0, 1, 2].find((n) => Math.abs(a[n]! - b[n]!) > 1e-9)!;
      const [lo, hi] = [Math.min(a[d]!, b[d]!), Math.max(a[d]!, b[d]!)];
      if (lines.get(key(d, a))!.some((x) => x > lo + 0.003 && x < hi - 0.003))
        out.push(`${q.mat} eje ${d} en ${a.join(',')}`);
    });
  }
  return out;
}

const inside = (q: Quad, u: number, v: number): boolean =>
  u >= q.u0 && u <= q.u1 && v >= q.v0 && v <= q.v1;

/** Puntos de la tapa de cada suelo que nada cubre y en los que aun así no hay ninguna cara. */
function holes(boxes: readonly TaggedBox[], quads: readonly Quad[]): string[] {
  const tops = quads.filter((q) => q.axis === 1 && q.sign === 1);
  const out: string[] = [];
  for (const b of boxes) {
    if (!b.mat.startsWith('floor')) continue;
    const y = b.y + b.sy / 2;
    for (let x = b.x - b.sx / 2 + 0.77; x < b.x + b.sx / 2; x += 1.31)
      for (let z = b.z - b.sz / 2 + 0.77; z < b.z + b.sz / 2; z += 1.31) {
        const covered = boxes.some(
          (o) =>
            o !== b &&
            Math.abs(x - o.x) <= o.sx / 2 &&
            Math.abs(z - o.z) <= o.sz / 2 &&
            o.y - o.sy / 2 <= y + COPLANAR &&
            o.y + o.sy / 2 >= y - COPLANAR,
        );
        // En el eje y, `u` es z y `v` es x
        if (!covered && !tops.some((q) => Math.abs(q.at - y) <= COPLANAR && inside(q, z, x)))
          out.push(`${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`);
      }
  }
  return out;
}
