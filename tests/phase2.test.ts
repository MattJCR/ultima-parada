import { describe, expect, it } from 'vitest';
import { NOISE } from '../src/core/tension';
import { generateWorld } from '../src/gen/world';
import { NoiseBus, type Noise } from '../src/systems/noise';
import { findPath, nearestNode } from '../src/world/navGraph';
import { computeStationGeometry } from '../src/world/stationGeometry';

describe('preparación para los enemigos', () => {
  it('el grafo de cada estación está conectado: desde donde se aparece se llega a todo', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const net = generateWorld(seed).network;
      for (const st of net.stations) {
        const geo = computeStationGeometry(st, { isStart: st.id === net.startStation });
        const { nav } = geo;
        const from = nearestNode(nav, geo.spawn);
        const seen = new Set([from]);
        for (const n of seen) for (const next of nav.links[n]!) seen.add(next);
        expect(nav.nodes.length - seen.size, `semilla ${seed} ${st.id}`).toBe(0);
        // Y hay camino paso a paso hasta el otro extremo
        const to = nav.nodes.length - 1;
        const path = findPath(nav, from, to)!;
        expect(path[0]).toBe(from);
        expect(path.at(-1)).toBe(to);
      }
    }
  });

  it('hay donde esconderse en la mayoría de las estaciones', () => {
    let with_ = 0;
    let total = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const net = generateWorld(seed).network;
      for (const st of net.stations) {
        total++;
        if (computeStationGeometry(st).hideSpots.length > 0) with_++;
      }
    }
    expect(with_ / total).toBeGreaterThan(0.5);
  });

  it('correr se oye más lejos que andar, y agachado no se oye', () => {
    const bus = new NoiseBus();
    const heard: Noise[] = [];
    bus.listen((n) => heard.push(n));
    const at = { x: 0, y: 0, z: 0 };
    const walk = (running: boolean, crouching: boolean, speed: number): void => {
      for (let t = 0; t < 2; t += 0.05) bus.steps(0.05, { speed, running, crouching }, at);
    };
    walk(false, true, 1.2);
    expect(heard).toHaveLength(0);
    walk(false, false, 2.2);
    walk(true, false, 4);
    expect(new Set(heard.map((n) => n.kind))).toEqual(new Set(['walk', 'run']));
    expect(NOISE.radius.run).toBeGreaterThan(NOISE.radius.walk);
  });
});
