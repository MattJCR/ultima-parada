import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { runSeed } from '../src/core/prng';
import { TRAINS } from '../src/core/tension';
import { newSave } from '../src/core/save';
import {
  SHORTCUTS,
  expressPlatform,
  parsePlatform,
  planArrivals,
  platformsOf,
  TrainPlanner,
} from '../src/gen/trains';
import { isLineEdge } from '../src/gen/graph';
import type { KeyId, Network } from '../src/gen/types';
import { mapView, travelExpress } from '../src/systems/map';
import { shortcutNote } from '../src/systems/shortcuts';
import { Trip } from '../src/systems/trip';
import { resolve } from '../src/i18n';

const world = (seed: number): Network => generateWorld(seed).network;
const ALL: readonly KeyId[] = SHORTCUTS.map((s) => s.key);

/** Estaciones alcanzables desde `from` por líneas y bajando, con todas las llaves. */
function reachable(net: Network, from: string): Set<string> {
  const seen = new Set([from]);
  const queue = [from];
  for (const at of queue) {
    for (const e of net.edges) {
      const next = e.from === at ? e.to : isLineEdge(e) && e.to === at ? e.from : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

describe('atajos entre niveles', () => {
  it('en 1.000 semillas los trenes directos bajan a un andén que existe y desde el que se llega a la salida', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const net = world(seed);
      const platform = expressPlatform(net);
      expect(parsePlatform(platform).station).toBe(net.startStation);
      const direct = planArrivals(net, runSeed(seed, 1), platform, ALL).filter((a) => a.express);
      expect(new Set(direct.map((a) => a.express))).toEqual(new Set([3, 4]));
      for (const a of direct) {
        expect(a.legs).toHaveLength(1);
        const leg = a.legs[0]!;
        const to = net.stations.find((s) => s.id === leg.to)!;
        expect(to.level).toBe(a.express);
        expect(to.anchor).toBe(true);
        expect(platformsOf(net, to.id)).toContain(`${to.id}/${leg.line}`);
        expect(leg.sign).toBe('real');
      }
      for (const a of direct.slice(0, 2))
        expect(reachable(net, a.legs[0]!.to).has(net.exit!.station)).toBe(true);
    }
  }, 300_000);

  it('cada llave abre solo su atajo y sin llaves no hay ninguno', () => {
    const net = world(42);
    const p = expressPlatform(net);
    const levels = (keys: readonly KeyId[]): Set<number | undefined> =>
      new Set(planArrivals(net, runSeed(42, 1), p, keys).map((a) => a.express));
    expect(levels([])).toEqual(new Set([undefined]));
    expect(levels(['card_blue', 'card_red'])).toEqual(new Set([undefined]));
    expect(levels(['lever_l2'])).toEqual(new Set([undefined, 3]));
    expect(levels(['pass_l4'])).toEqual(new Set([undefined, 4]));
    // El primer directo es el primer tren del andén: está ahí nada más empezar la run
    const first = planArrivals(net, runSeed(42, 1), p, ALL).find((a) => a.express)!;
    expect(first.index).toBe(0);
    expect(first.express).toBe(4);
    expect(first.time).toBeLessThanOrEqual(TRAINS.firstArrival[1]);
  });

  it('no mueve los horarios, no toca otros andenes y los trenes normales conservan la garantía de vuelta', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = world(seed);
      const rs = runSeed(seed, 1);
      for (const line of net.lines) {
        for (const station of line.stops) {
          const p = `${station}/${line.id}`;
          const base = planArrivals(net, rs, p);
          const open = planArrivals(net, rs, p, ALL);
          if (p !== expressPlatform(net)) {
            expect(open).toEqual(base);
            continue;
          }
          expect(open.map((a) => [a.time, a.cars])).toEqual(base.map((a) => [a.time, a.cars]));
          const regular = open.filter((a) => !a.express);
          expect(regular.map((a) => a.legs)).toEqual(
            base.slice(0, regular.length).map((a) => a.legs),
          );
        }
      }
    }
  }, 300_000);

  it('el planificador se entera de una llave cogida a mitad de run', () => {
    const net = world(42);
    const keys: KeyId[] = [];
    const planner = new TrainPlanner(net, () => keys);
    const p = expressPlatform(net);
    expect(planner.arrivals(1, p).some((a) => a.express)).toBe(false);
    keys.push('lever_l2');
    expect(planner.arrivals(1, p).some((a) => a.express)).toBe(true);
  });

  it('el viaje directo es un solo tramo que acaba en el nivel de destino', () => {
    const net = world(42);
    const arrival = planArrivals(net, runSeed(42, 1), expressPlatform(net), ALL).find(
      (a) => a.express,
    )!;
    const trip = new Trip(arrival);
    const events: string[] = [];
    for (let t = 0; t < 120 && !events.includes('terminus'); t += 0.1) {
      const ev = trip.update(0.1);
      if (ev) events.push(ev);
    }
    expect(events).toEqual(['braking', 'stopped', 'terminus']);
  });

  it('el mapa dibuja el atajo solo después de recorrerlo', () => {
    const net = world(42);
    const save = newSave(42);
    expect(mapView(net, save).links).toEqual([]);
    expect(travelExpress(save, 's1_0', 's3_0')).toBe(true);
    expect(travelExpress(save, 's1_0', 's3_0')).toBe(false);
    const v = mapView(net, save);
    expect(v.links).toEqual([expect.objectContaining({ from: 's1_0', to: 's3_0', express: true })]);
    expect(v.nodes.map((n) => n.id)).toEqual(['s1_0', 's3_0']);
  });

  it('las llaves con atajo dejan un apunte en el diario; las demás no', () => {
    const net = world(42);
    expect(resolve(shortcutNote(net, 'card_blue')!.ref, '.text')).toContain('SERVICIO');
    expect(shortcutNote(net, 'card_red')).toBeNull();
    const note = shortcutNote(net, 'pass_l4')!;
    expect(note.id).toBe('shortcut:pass_l4');
    const text = resolve(note.ref, '.text');
    expect(text).toContain('DIRECTO -4');
    expect(text).toContain('Estación Central');
  });
});
