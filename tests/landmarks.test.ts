import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { controlRoomOf } from '../src/gen/controlRooms';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { CRANE_HALF, hasLandmarks, MOSAIC_SIZE } from '../src/world/landmarks';

const SEEDS = 25;

describe('lo propio de las estaciones ancla', () => {
  it('cada ancla del -2 al -5 tiene lo suyo y las demás estaciones, nada', () => {
    const short: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const geo = computeStationGeometry(station, {
          isStart: station.id === net.startStation,
          hasControl: controlRoomOf(net, station.id) !== undefined,
        });
        const { board, leaks, lamps, crane, mosaics, candles } = geo.landmarks;
        const got = [board ? 1 : 0, leaks.length, crane ? 1 : 0, mosaics.length];
        if (!hasLandmarks(station)) {
          expect(got, station.id).toEqual([0, 0, 0, 0]);
          continue;
        }
        const tag = `${seed}:${station.id}:-${station.level} → ${got.join(',')}`;
        if (station.level === 2 && !board) short.push(tag);
        if (station.level === 3 && (leaks.length < 5 || lamps.length < 2)) short.push(tag);
        if (station.level === 4 && !crane) short.push(tag);
        if (station.level === 5 && (mosaics.length < 2 || !candles.length)) short.push(tag);
      }
    }
    expect(short).toEqual([]);
  });

  it('es determinista y los mosaicos no se pisan entre sí ni con otras cosas colgadas', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const net = generateWorld(seed).network;
      const station = net.stations.find((s) => s.anchor && s.level === 5)!;
      const geo = computeStationGeometry(station);
      expect(computeStationGeometry(station).landmarks).toEqual(geo.landmarks);
      for (const [i, a] of geo.landmarks.mosaics.entries()) {
        for (const b of geo.landmarks.mosaics.slice(i + 1))
          if (a.y === b.y) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(MOSAIC_SIZE.w);
        const tv = geo.tvs.some(
          (t) =>
            Math.abs(t.solid.y - a.y) < 2 && Math.hypot(t.solid.x - a.x, t.solid.z - a.z) < 1.4,
        );
        expect(tv, `${seed}:${station.id}`).toBe(false);
        const exhibit = geo.exhibit;
        if (exhibit && Math.abs(exhibit.y - a.y) < 3)
          expect(Math.hypot(exhibit.x - a.x, exhibit.z - a.z)).toBeGreaterThan(1.4);
      }
    }
  });

  it('las goteras caen del techo al suelo, separadas entre sí', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const net = generateWorld(seed).network;
      const station = net.stations.find((s) => s.anchor && s.level === 3)!;
      for (const leak of computeStationGeometry(station).landmarks.leaks) {
        expect(leak.top - leak.floor).toBeGreaterThan(2);
        expect(leak.top - leak.floor).toBeLessThan(6);
        expect(leak.period).toBeGreaterThan(1);
      }
    }
  });

  it('el puente grúa queda dentro de la nave y sin tocar el coche aparcado', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const net = generateWorld(seed).network;
      const station = net.stations.find((s) => s.anchor && s.level === 4)!;
      const geo = computeStationGeometry(station);
      const crane = geo.landmarks.crane!;
      const car = geo.parked[0]!;
      expect(crane.yaw).toBe(car.yaw);
      // En los ejes de la nave, el coche queda a un lado del puente, fuera de sus vías
      const [dx, dz] = [car.x - crane.x, car.z - crane.z];
      const across = dx * Math.cos(crane.yaw) - dz * Math.sin(crane.yaw);
      const along = dx * Math.sin(crane.yaw) + dz * Math.cos(crane.yaw);
      expect(across - 1.2).toBeGreaterThan(CRANE_HALF + 0.3);
      expect(along).toBeGreaterThan(crane.railFrom);
      expect(along).toBeLessThan(crane.railTo);
    }
  });
});
