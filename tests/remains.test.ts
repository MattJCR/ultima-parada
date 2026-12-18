import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import type { WallSlot } from '../src/gen/worldAnomalies';
import { BODIES, planRemains } from '../src/world/remains';
import { computeStationGeometry, type Box } from '../src/world/stationGeometry';

const slots: WallSlot[] = Array.from({ length: 14 }, (_, i) => ({
  x: i * 9,
  y: 0,
  z: 0,
  nx: 0,
  nz: 1,
  category: 'hall',
}));
const floor = Array.from({ length: 30 }, (_, i) => ({ x: i * 4, y: 0, z: 12 }));
const plan = (level: number, n: number) =>
  planRemains({ stationId: `s${level}_${n}`, level, slots, floor, taken: [] });
const isBody = (piece: string): boolean => piece in BODIES;

const overlaps = (a: Box, b: Box): boolean =>
  Math.abs(a.x - b.x) < (a.sx + b.sx) / 2 - 0.02 &&
  Math.abs(a.y - b.y) < (a.sy + b.sy) / 2 - 0.02 &&
  Math.abs(a.z - b.z) < (a.sz + b.sz) / 2 - 0.02;

describe('sangre y cuerpos', () => {
  it('crecen con la profundidad: arriba solo manchas, cuerpos a partir del −3', () => {
    const pieces = [0, 0, 0, 0, 0, 0];
    const bodies = [0, 0, 0, 0, 0, 0];
    for (let level = 1; level <= 5; level++)
      for (let n = 0; n < 200; n++) {
        const out = plan(level, n);
        expect(out).toEqual(plan(level, n));
        pieces[level]! += out.pieces.length;
        bodies[level]! += out.pieces.filter((p) => isBody(p.piece)).length;
      }
    expect(bodies[1]! + bodies[2]!).toBe(0);
    expect(bodies[3]).toBeGreaterThan(0);
    for (let level = 2; level <= 5; level++) {
      expect(pieces[level]).toBeGreaterThan(pieces[level - 1]!);
      expect(bodies[level]).toBeGreaterThanOrEqual(bodies[level - 1]!);
    }
    expect(plan(0, 1).pieces).toEqual([]);
  });

  it('en el mundo: ninguno al despertar y ningún cuerpo metido en un mueble', () => {
    let found = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const isStart = station.id === net.startStation;
        const g = computeStationGeometry(station, { isStart });
        const bodies = g.pieces.filter((p) => isBody(p.piece));
        found += bodies.length;
        if (isStart)
          expect(g.pieces.filter((p) => /^(body_|skeleton|severed_|blood_)/.test(p.piece))).toEqual(
            [],
          );
        for (const p of bodies) {
          const shape = BODIES[p.piece]!;
          const front = shape.z;
          const at: Box = {
            x: p.x + Math.sin(p.yaw) * front,
            y: p.y + 0.2,
            z: p.z + Math.cos(p.yaw) * front,
            sx: 0.3,
            sy: 0.3,
            sz: 0.3,
          };
          expect(
            g.props.filter((b) => b.mat.startsWith('deco:') && overlaps(b, at)),
            `${seed} ${station.id} ${p.piece}`,
          ).toEqual([]);
        }
      }
    }
    expect(found).toBeGreaterThan(0);
  }, 300_000);
});
