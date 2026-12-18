import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry, type Box } from '../src/world/stationGeometry';
import { tiltedBounds } from '../src/world/structures';

const overlaps = (a: Box, b: Box, slack = 0.05): boolean =>
  Math.abs(a.x - b.x) < (a.sx + b.sx) / 2 - slack &&
  Math.abs(a.y - b.y) < (a.sy + b.sy) / 2 - slack &&
  Math.abs(a.z - b.z) < (a.sz + b.sz) / 2 - slack;

describe('escaleras', () => {
  it('la caja de una rampa inclinada llega del pie a la cabeza, no solo a media altura', () => {
    const angle = Math.atan2(4.5, 9);
    const ramp = { x: 0, y: 2.25, z: 4.5, sx: 3, sy: 0.3, sz: Math.hypot(9, 4.5), mat: 'stair' };
    const bounds = tiltedBounds({ ...ramp, rotX: -angle, rotZ: 0 });
    expect(bounds.sy).toBeGreaterThan(4.5);
    expect(bounds.sz).toBeCloseTo(9, 0);
    const turned = tiltedBounds({ ...ramp, sx: ramp.sz, sz: 3, rotX: 0, rotZ: angle });
    expect(turned.sy).toBeCloseTo(bounds.sy);
    expect(turned.sx).toBeCloseTo(bounds.sz);
  });

  it('nada del mobiliario, de la Sombra ni de las anomalías se mete en una escalera', () => {
    let flights = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const g = computeStationGeometry(station, {
          isStart: station.id === net.startStation,
          hasControl: true,
        });
        const ramps = g.tilted.filter((t) => t.mat !== 'rail').map(tiltedBounds);
        flights += ramps.length;
        const inStairs = (b: Box): boolean => ramps.some((r) => overlaps(b, r));
        const at = `${seed} ${station.id}`;
        expect(
          g.props.filter((p) => (p.mat === 'prop' || p.mat.startsWith('deco:')) && inStairs(p)),
          at,
        ).toEqual([]);
        expect(
          g.standing.filter((p) =>
            inStairs({ x: p.x, y: p.y + 0.9, z: p.z, sx: 0.5, sy: 1.6, sz: 0.5 }),
          ),
          at,
        ).toEqual([]);
        expect(
          g.spots.wallSlots.filter((s) =>
            inStairs({
              x: s.x + s.nx * 0.3,
              y: (s.y ?? 0) + 1.2,
              z: s.z + s.nz * 0.3,
              sx: 0.5,
              sy: 1.8,
              sz: 0.5,
            }),
          ),
          at,
        ).toEqual([]);
      }
    }
    expect(flights).toBeGreaterThan(0);
  }, 300_000);
});
