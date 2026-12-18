import { describe, expect, it } from 'vitest';
import { TRAINS } from '../src/core/tension';
import { STYLE_IDS } from '../src/gen/styles';
import { Trip } from '../src/systems/trip';
import type { TrainArrival } from '../src/gen/trains';
import { buildCrossingTrain } from '../src/world/outside/crossingTrain';
import { ROLLING_STOCK, type StockId } from '../src/world/rollingStock';
import type { Painter } from '../src/world/outside/painter';
import {
  legDistance,
  planStretches,
  SCENERY_SPEED,
  SEG_M,
  STATION_HALF,
  stationSegments,
  STRETCH_PARTS,
  type Stretch,
} from '../src/world/outside/plan';
import { buildStationHalf, STATION_VARIANTS } from '../src/world/outside/station';
import { buildTunnelHalf, VARIANTS } from '../src/world/outside/tunnel';
import {
  CAR_DOOR_Z,
  CAR_LENGTH,
  CAR_LENGTH_LONG,
  computeCarGeometry,
  DOOR_W,
  WIN_Y0,
  WIN_Y1,
  windowSpans,
} from '../src/world/trainCarGeometry';

const walk = (seed: number, upTo: number): Stretch[] => {
  const plan = planStretches(seed);
  const out: Stretch[] = [];
  for (let g = 0; g < upTo;) {
    const st = plan(g);
    out.push(st);
    g = st.start + st.parts;
  }
  return out;
};

describe('paisaje por tramos', () => {
  it('es determinista, encaja sin huecos y sale de la estación con luz', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const a = walk(seed, 600);
      expect(walk(seed, 600)).toEqual(a);
      expect(a[0]).toMatchObject({ kind: 'lit', start: 0 });
      a.forEach((st, i) => {
        if (i > 0) {
          expect(st.start).toBe(a[i - 1]!.start + a[i - 1]!.parts);
          expect(st.kind).not.toBe(a[i - 1]!.kind);
        }
        const [lo, hi] = STRETCH_PARTS[st.kind];
        expect(st.parts).toBeGreaterThanOrEqual(lo);
        expect(st.parts).toBeLessThanOrEqual(hi);
        if (st.kind === 'crossing') expect(a[i + 1]?.kind ?? 'dark').toBe('dark');
      });
    }
  });

  it('antes del primer segmento sigue siendo el primer tramo', () => {
    expect(planStretches(5)(-3)).toEqual(planStretches(5)(0));
  });

  it('la distancia de un tramo de viaje es la que de verdad se recorre', () => {
    for (let seconds = TRAINS.tripSeconds[0]; seconds <= TRAINS.tripSeconds[1]; seconds += 5) {
      const trip = new Trip({
        legs: [{ to: 's1_1', seconds, sign: 'real', fake: 's1_2' }],
      } as unknown as TrainArrival);
      let meters = 0;
      const dt = 1 / 120;
      while (trip.phase !== 'stopped') {
        trip.update(dt);
        meters += SCENERY_SPEED * trip.motion * dt;
      }
      expect(Math.abs(meters - legDistance(seconds))).toBeLessThan(0.5);
    }
  });

  it('la estación cubre lo que se ve a cada lado al parar', () => {
    for (const at of [0, 190.3, 655.5]) {
      const [first, last] = stationSegments(at);
      expect(first * SEG_M).toBeLessThanOrEqual(at - STATION_HALF);
      expect((last + 1) * SEG_M).toBeGreaterThanOrEqual(at + STATION_HALF);
    }
  });
});

/** Vértices metidos en el volumen que ocupa el propio tren (con su holgura). */
function intrusions(painter: Painter): number {
  let n = 0;
  for (const { position } of painter.build().values())
    for (let i = 0; i < position.length; i += 3) {
      const x = position[i]!;
      const y = position[i + 1]!;
      if (Math.abs(x) < 1.72 && y > -0.35 && y < 2.95) n++;
    }
  return n;
}

const triangles = (painter: Painter): number =>
  [...painter.build().values()].reduce((n, b) => n + b.position.length / 9, 0);

describe('geometría del exterior', () => {
  it('el túnel no se mete en el tren y cada medio segmento es barato', () => {
    for (const kind of Object.keys(VARIANTS) as (keyof typeof VARIANTS)[])
      for (const side of [-1, 1] as const)
        for (let v = 0; v < VARIANTS[kind]; v++) {
          const { painter } = buildTunnelHalf(kind, side, v);
          expect(intrusions(painter), `${kind} ${side} ${v}`).toBe(0);
          expect(triangles(painter), `${kind} ${side} ${v}`).toBeLessThan(8000);
        }
  });

  it('las estaciones tampoco, con cualquier estilo', () => {
    for (const style of STYLE_IDS)
      for (const side of [-1, 1] as const)
        for (const part of ['first', 'mid', 'last'] as const)
          for (let v = 0; v < STATION_VARIANTS; v++) {
            const { painter } = buildStationHalf(style, side, part, v);
            expect(intrusions(painter), `${style} ${side} ${part} ${v}`).toBe(0);
            expect(triangles(painter)).toBeLessThan(12000);
          }
  });

  it('el tren que cruza pasa sin rozar', () => {
    for (const stock of Object.keys(ROLLING_STOCK) as StockId[])
      expect(intrusions(buildCrossingTrain(stock))).toBe(0);
  });
});

describe('ventanas del vagón', () => {
  it('no pisan las puertas ni se salen del coche', () => {
    for (const L of [CAR_LENGTH, CAR_LENGTH_LONG]) {
      const spans = windowSpans(L);
      expect(spans.length).toBeGreaterThan(5);
      spans.forEach(([a, b], i) => {
        expect(b - a).toBeGreaterThan(0.6);
        expect(a).toBeGreaterThan(-L / 2);
        expect(b).toBeLessThan(L / 2);
        if (i > 0) expect(a).toBeGreaterThan(spans[i - 1]![1]);
        for (const door of [-CAR_DOOR_Z, CAR_DOOR_Z])
          expect(b <= door - DOOR_W / 2 || a >= door + DOOR_W / 2).toBe(true);
      });
    }
  });

  it('las paredes laterales tienen de verdad el hueco', () => {
    const geo = computeCarGeometry({ cars: 3, index: 1 });
    for (const w of geo.windows) {
      const covering = geo.walls.filter(
        (b) =>
          Math.sign(b.x) === w.side &&
          Math.abs(b.z - w.box.z) < b.sz / 2 - 1e-6 &&
          Math.abs(b.y - (WIN_Y0 + WIN_Y1) / 2) < b.sy / 2 - 1e-6 &&
          Math.abs(b.x) > 1.3,
      );
      expect(covering).toEqual([]);
    }
  });
});
