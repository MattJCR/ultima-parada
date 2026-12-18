import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { CELL } from '../src/gen/geometry';
import { FLOOR_T, WELL, computeStationGeometry } from '../src/world/stationGeometry';

describe('bajadas con hueco', () => {
  it('donde bajan de verdad no queda suelo delante, y hay un tope en el borde', () => {
    let deep = 0;
    let flat = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const g = computeStationGeometry(station, { isStart: station.id === net.startStation });
        for (const v of g.verticals) {
          if (v.direction !== 'down' || v.kind === 'elevator') continue;
          const { x, z, nx, nz } = v.portal;
          const floor = v.box.y - 1;
          const piece = g.pieces.find((p) => p.x === x && p.z === z && p.y === floor)!.piece;
          if (!piece.endsWith('_deep')) {
            flat++;
            continue;
          }
          deep++;
          // Un punto en mitad del hueco, a la altura del suelo
          const mid = { x: x + nx * (WELL.depth / 2), z: z + nz * (WELL.depth / 2) };
          const covered = g.floors.some(
            (f) =>
              Math.abs(f.y - (floor - FLOOR_T / 2)) < 0.01 &&
              Math.abs(f.x - mid.x) < f.sx / 2 &&
              Math.abs(f.z - mid.z) < f.sz / 2,
          );
          expect(covered, `${seed} ${station.id}`).toBe(false);
          const edge = { x: x + nx * (WELL.depth - 0.07), z: z + nz * (WELL.depth - 0.07) };
          expect(
            g.props.some(
              (p) =>
                p.hidden &&
                Math.abs(p.x - edge.x) < p.sx / 2 &&
                Math.abs(p.z - edge.z) < p.sz / 2 &&
                Math.abs(p.y - (floor + 0.55)) < 0.01,
            ),
          ).toBe(true);
          for (const s of g.standing)
            if (Math.abs(s.y - floor) < 0.1)
              expect(Math.hypot(s.x - mid.x, s.z - mid.z)).toBeGreaterThan(CELL / 4);
        }
      }
    }
    console.log(`bajadas con hueco ${deep}, planas ${flat}`);
    expect(deep).toBeGreaterThan(flat);
  }, 300_000);
});
