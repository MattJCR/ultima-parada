import { describe, expect, it } from 'vitest';
import { arrivalSides, darkStations, gateSides, motorRoom } from '../src/gen/power';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry, type Box } from '../src/world/stationGeometry';
import { findPath, nearestNode } from '../src/world/navGraph';
import { withoutGates } from '../src/world/powerLights';
import { platformSpawn } from '../src/world/trainMesh';

const overlaps = (a: Box, b: Box, slack = 0.01): boolean =>
  Math.abs(a.x - b.x) < (a.sx + b.sx) / 2 - slack &&
  Math.abs(a.y - b.y) < (a.sy + b.sy) / 2 - slack &&
  Math.abs(a.z - b.z) < (a.sz + b.sz) / 2 - slack;

describe('electricidad y billetes', () => {
  it('con motor, siempre se llega a él sin cruzar tornos (1.000 semillas)', () => {
    let dark = 0;
    let total = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const isStart = station.id === net.startStation;
        const room = motorRoom(station, isStart);
        total++;
        if (room === null) continue;
        const arrivals = arrivalSides(station, isStart);
        expect(arrivals.size).toBe(1);
        expect(arrivals.has(gateSides(station)[room]!)).toBe(true);
      }
      const off = darkStations(net, seed * 7);
      dark += off.size;
      expect(off.has(net.startStation)).toBe(false);
      for (const id of off)
        expect(motorRoom(net.stations.find((s) => s.id === id)!)).not.toBeNull();
    }
    // Hay estaciones a oscuras, pero no todas
    expect(dark / total).toBeGreaterThan(0.1);
    expect(dark / total).toBeLessThan(0.5);
  }, 300_000);

  it('cada estación tiene una máquina de billetes a cada lado y el armario del motor donde toca', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const isStart = station.id === net.startStation;
        const g = computeStationGeometry(station, { isStart, hasControl: false });
        if (g.gates) {
          expect(g.gates.machines).toHaveLength(2);
          const [a, b] = g.gates.machines;
          expect(a!.z).toBeLessThan(g.gates.z);
          expect(b!.z).toBeGreaterThan(g.gates.z);
          // Delante de cada una hay sitio para ponerse
          for (const m of g.gates.machines) {
            const body: Box = { x: m.x, y: m.y + 0.9, z: m.z, sx: 0.5, sy: 1.6, sz: 0.5 };
            expect(g.solids.filter((s) => overlaps(s, body))).toEqual([]);
          }
        }
        const room = motorRoom(station, isStart);
        if (room === null) {
          expect(g.motor).toBeNull();
          continue;
        }
        // Toda sala de máquinas tiene sitio para su armario, y nada se le echa encima
        expect(g.motor, `${seed} ${station.id}`).not.toBeNull();
        const m = g.motor!;
        // Andando, desde cada llegada, sin pasar por los tornos
        const nav = withoutGates(g);
        const to = nearestNode(nav, { x: m.x + m.nx, y: m.y, z: m.z + m.nz });
        const arrivals = [
          ...g.trainStops.map((s) => platformSpawn(s).position),
          ...(g.landing ? [g.landing] : []),
          ...(isStart ? [g.spawn] : []),
        ];
        for (const from of arrivals)
          expect(
            findPath(nav, nearestNode(nav, from), to),
            `${seed} ${station.id} desde ${from.x},${from.z}`,
          ).not.toBeNull();
        const front: Box = {
          x: m.x + m.nx * 0.85,
          y: m.y + 0.9,
          z: m.z + m.nz * 0.85,
          sx: 0.5,
          sy: 1.6,
          sz: 0.5,
        };
        expect(
          g.solids.filter((s) => overlaps(s, front)),
          `${seed} ${station.id}`,
        ).toEqual([]);
      }
    }
  }, 300_000);
});
