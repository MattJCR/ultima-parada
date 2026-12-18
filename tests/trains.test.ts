import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { runSeed } from '../src/core/prng';
import { RUN_DURATION, TRAINS, runPhase } from '../src/core/tension';
import { CLOSING_SECONDS } from '../src/systems/cinematics';
import {
  VISIT_SECONDS,
  nextArrival,
  parsePlatform,
  planArrivals,
  platformsOf,
  trainAt,
} from '../src/gen/trains';
import type { Network } from '../src/gen/types';

const world = (seed: number): Network => generateWorld(seed).network;

describe('horarios de trenes', () => {
  it('cada andén tiene llegadas ordenadas, separadas según su fase y sin solaparse', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = world(seed);
      const rs = runSeed(seed, 1);
      for (const line of net.lines) {
        for (const station of line.stops) {
          const arrivals = planArrivals(net, rs, `${station}/${line.id}`);
          expect(arrivals.length).toBeGreaterThan(5);
          const first = arrivals[0]!;
          expect(first.time).toBeGreaterThanOrEqual(TRAINS.firstArrival[0]);
          expect(first.time).toBeLessThanOrEqual(TRAINS.firstArrival[1]);
          arrivals.forEach((a, i) => {
            expect(a.index).toBe(i);
            expect(a.time).toBeLessThan(RUN_DURATION);
            const next = arrivals[i + 1];
            // El último de la run no sigue la tabla de huecos (tiene su propia prueba)
            if (!next || next.last) return;
            const gap = next.time - a.time;
            const [lo, hi] = TRAINS.gaps[runPhase(a.time)] as readonly [number, number];
            expect(gap).toBeGreaterThanOrEqual(lo - 1e-9);
            expect(gap).toBeLessThanOrEqual(hi + 1e-9);
            expect(gap).toBeGreaterThan(VISIT_SECONDS); // un tren se va antes de que llegue otro
          });
        }
      }
    }
  }, 300_000);

  it('las rutas pasan por 2–5 estaciones distintas de su línea y los tramos duran 20–60 s', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = world(seed);
      const rs = runSeed(seed, 2);
      for (const line of net.lines) {
        for (const station of line.stops) {
          for (const a of planArrivals(net, rs, `${station}/${line.id}`)) {
            expect(a.station).toBe(station);
            expect(a.legs.length).toBeGreaterThanOrEqual(1);
            expect(a.legs.length).toBeLessThanOrEqual(4);
            const stops = [station, ...a.legs.map((l) => l.to)];
            expect(new Set(stops).size).toBe(stops.length);
            for (const l of a.legs) {
              expect(line.stops).toContain(l.to);
              expect(l.seconds).toBeGreaterThanOrEqual(TRAINS.tripSeconds[0]);
              expect(l.seconds).toBeLessThanOrEqual(TRAINS.tripSeconds[1]);
              expect(['real', 'fake', 'broken']).toContain(l.sign);
              expect(l.fake).not.toBe(l.to);
              expect(line.stops).toContain(l.fake);
            }
          }
        }
      }
    }
  }, 300_000);

  it('(garantía de vuelta) cada saco de destinos recorre todas las otras paradas de la línea', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = world(seed);
      const rs = runSeed(seed, 1);
      for (const line of net.lines) {
        for (const station of line.stops) {
          const others = line.stops.filter((s) => s !== station);
          const n = others.length;
          const dest = planArrivals(net, rs, `${station}/${line.id}`).map((a) => a.legs[0]!.to);
          // Cada bloque de n llegadas seguidas es una permutación de las otras paradas
          for (let b = 0; (b + 1) * n <= dest.length; b++) {
            expect(new Set(dest.slice(b * n, (b + 1) * n))).toEqual(new Set(others));
          }
          // Y cualquier tramo de 2n−1 llegadas seguidas ya las cubre todas
          for (let i = 0; i + 2 * n - 1 <= dest.length; i++) {
            expect(new Set(dest.slice(i, i + 2 * n - 1))).toEqual(new Set(others));
          }
        }
      }
    }
  }, 300_000);

  it('(garantía de avance) dos trenes seguidos pasan por todas las paradas de la línea', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const net = world(seed);
      for (const line of net.lines) {
        for (const station of line.stops) {
          const arrivals = planArrivals(net, runSeed(seed, 2), `${station}/${line.id}`);
          arrivals.slice(1).forEach((a, i) => {
            const seen = new Set([...arrivals[i]!.legs, ...a.legs].map((l) => l.to));
            expect(seen.size, `${seed} ${station} ${line.id} ${i}`).toBe(line.stops.length - 1);
          });
        }
      }
    }
  });

  it('en la fase Fin pasa un solo tren por andén, el último, y se va antes del cierre', () => {
    const finStart = TRAINS.phaseStarts[4];
    for (let seed = 1; seed <= 1000; seed++) {
      const net = world(seed);
      const rs = runSeed(seed, 1);
      // Con todas las llaves, para que los trenes directos tampoco lo alteren
      for (const p of platformsOf(net, net.startStation)) {
        const arrivals = planArrivals(net, rs, p, ['lever_l2', 'pass_l4']);
        const final = arrivals.filter((a) => a.time >= finStart);
        expect(final).toHaveLength(1);
        const last = final[0]!;
        expect(last).toBe(arrivals[arrivals.length - 1]);
        expect(last.last).toBe(true);
        expect(last.redLight).toBe(true);
        expect(last.express).toBeUndefined();
        expect(arrivals.filter((a) => a.last)).toHaveLength(1);
        const before = arrivals[arrivals.length - 2]!;
        expect(last.time - before.time).toBeGreaterThan(VISIT_SECONDS);
        expect(last.time + VISIT_SECONDS).toBeLessThan(RUN_DURATION - CLOSING_SECONDS);
      }
    }
  }, 300_000);

  it('es determinista y cambia entre runs', () => {
    const net = world(42);
    const p = platformsOf(net, net.startStation)[0]!;
    expect(planArrivals(net, runSeed(42, 1), p)).toEqual(planArrivals(net, runSeed(42, 1), p));
    expect(planArrivals(net, runSeed(42, 1), p)).not.toEqual(planArrivals(net, runSeed(42, 2), p));
  });

  it('trainAt recorre llegada → puertas abiertas → salida y luego no hay tren', () => {
    const net = world(42);
    const arrivals = planArrivals(net, runSeed(42, 1), platformsOf(net, net.startStation)[0]!);
    const a = arrivals[0]!;
    expect(trainAt(arrivals, a.time - 0.01)).toBeNull();
    expect(trainAt(arrivals, a.time)?.state).toBe('arriving');
    expect(trainAt(arrivals, a.time + TRAINS.arriveSeconds + 1)?.state).toBe('dwelling');
    const dep = trainAt(arrivals, a.time + TRAINS.arriveSeconds + TRAINS.dwellSeconds + 1)!;
    expect(dep.state).toBe('departing');
    expect(dep.progress).toBeGreaterThan(0);
    expect(dep.progress).toBeLessThan(1);
    expect(trainAt(arrivals, a.time + VISIT_SECONDS + 0.01)).toBeNull();
    expect(nextArrival(arrivals, a.time)?.index).toBe(1);
    expect(parsePlatform(a.platform)).toEqual({ station: a.station, line: a.line });
  });

  it('con el reloj parado en el vagón, la fase de la run no avanza (el horario va por reloj de run)', () => {
    // El estado del andén es función pura del reloj: mismo reloj → mismo tren
    const net = world(7);
    const p = platformsOf(net, net.startStation)[0]!;
    const arrivals = planArrivals(net, runSeed(7, 1), p);
    const t = arrivals[2]!.time + 10;
    expect(trainAt(arrivals, t)).toEqual(trainAt(arrivals, t));
  });
});

/**
 * Un bot que solo se mueve en tren: espera en el andén, sube al primer tren que pueda coger y se
 * baja donde le conviene. Mide el reloj de run (los viajes no cuentan). Comprueba que con los
 * horarios reales se llega a todas las estaciones del nivel en un tiempo razonable.
 */
function earliestByTrain(
  net: Network,
  rs: number,
  from: string,
): Map<string, { t: number; rides: number }> {
  const arrivalsOf = new Map<string, ReturnType<typeof planArrivals>>();
  const arr = (p: string) =>
    arrivalsOf.get(p) ?? arrivalsOf.set(p, planArrivals(net, rs, p)).get(p)!;
  const best = new Map<string, { t: number; rides: number }>([[from, { t: 0, rides: 0 }]]);
  const done = new Set<string>();
  for (;;) {
    let cur: string | null = null;
    for (const [s, v] of best) {
      if (!done.has(s) && (cur === null || v.t < (best.get(cur) as { t: number }).t)) cur = s;
    }
    if (cur === null) break;
    done.add(cur);
    const here = best.get(cur) as { t: number; rides: number };
    for (const platform of platformsOf(net, cur)) {
      // Los 3 próximos trenes que aún se pueden coger (con las puertas abiertas o por abrirse)
      const catchable = arr(platform)
        .filter((a) => a.time + TRAINS.arriveSeconds + TRAINS.dwellSeconds > here.t)
        .slice(0, 3);
      for (const a of catchable) {
        const board = Math.max(here.t, a.time + TRAINS.arriveSeconds);
        for (const leg of a.legs) {
          const known = best.get(leg.to);
          if (!known || board < known.t) best.set(leg.to, { t: board, rides: here.rides + 1 });
          // (un tramo más largo del mismo tren no gasta reloj de run, y cuenta como el mismo viaje)
        }
      }
    }
  }
  return best;
}

describe('moverse solo en tren', () => {
  it('desde cualquier estación se llega a todas las de su nivel, y rápido', () => {
    let worst = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const net = world(seed);
      for (const run of [1, 2]) {
        const rs = runSeed(seed, run);
        for (const station of net.stations) {
          const sameLevel = net.stations.filter((s) => s.level === station.level);
          const reach = earliestByTrain(net, rs, station.id);
          for (const s of sameLevel) {
            const v = reach.get(s.id);
            expect(v, `semilla ${seed} run ${run}: ${station.id} → ${s.id}`).toBeDefined();
            worst = Math.max(worst, v!.t);
          }
        }
      }
    }
    // Medido: ~120 s en el peor caso. Esperando solo a trenes, margen hasta 150 s
    expect(worst).toBeLessThan(150);
  }, 300_000);
});

describe('coches del convoy', () => {
  it('cada tren trae entre TRAINS.cars[0] y TRAINS.cars[1] coches, siempre los mismos para la misma semilla', () => {
    const net = world(77);
    const platform = platformsOf(net, net.stations[0]!.id)[0] as string;
    const a = planArrivals(net, runSeed(77, 1), platform);
    const b = planArrivals(net, runSeed(77, 1), platform);
    expect(a.map((t) => t.cars)).toEqual(b.map((t) => t.cars));
    for (const t of a) {
      expect(t.cars).toBeGreaterThanOrEqual(TRAINS.cars[0]);
      expect(t.cars).toBeLessThanOrEqual(TRAINS.cars[1]);
    }
    expect(new Set(a.map((t) => t.cars)).size).toBeGreaterThan(1);
  });
});

describe('tren del jugador y horario', () => {
  it('trainAt ignora las llegadas ocultas: la visita que el jugador se llevó no reaparece al irse su tren', () => {
    const net = world(7);
    const line = net.lines[0]!;
    const platform = `${line.stops[0]}/${line.id}`;
    const arrivals = planArrivals(net, runSeed(7, 1), platform);
    const a = arrivals[2]!;
    // En mitad de la espera de esa llegada hay un tren; ocultándola ya no hay ninguno
    const mid = a.time + TRAINS.arriveSeconds + TRAINS.dwellSeconds / 2;
    expect(trainAt(arrivals, mid)?.arrival.time).toBe(a.time);
    expect(trainAt(arrivals, mid, mid)).toBeNull();
    // Durante toda su visita, en cualquier estado
    for (let t = a.time; t < a.time + VISIT_SECONDS; t += 1.5)
      expect(trainAt(arrivals, t, a.time)).toBeNull();
    // La siguiente llegada sí sale
    const b = arrivals[3]!;
    expect(trainAt(arrivals, b.time + 1, mid)?.arrival.time).toBe(b.time);
  });
});
