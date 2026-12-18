import { describe, expect, it } from 'vitest';
import { AcousticSpace, attenuation, type Range } from '../src/audio/acoustics';
import { generateWorld } from '../src/gen/world';
import { buildAcousticMap, type AcousticInput } from '../src/world/acousticMap';
import { computeStationGeometry } from '../src/world/stationGeometry';
import type { Dir } from '../src/gen/geometry';

const RANGE: Range = { ref: 3, rolloff: 1.3, max: 80 };

/**
 * Un plano de juguete a partir de celdas: cada letra es un módulo, el punto es vacío. Entre módulos
 * distintos hay pared, salvo en `openings`; `doors` pone una puerta en una de ellas.
 * La fila 0 es z = 0 y la columna 0, x = 0 (celdas de 3 m).
 */
function plan(
  rows: string[],
  openings: [number, number, Dir][] = [],
  doors: [number, number, Dir, string][] = [],
  closed: (door: string) => boolean = () => false,
): AcousticSpace {
  const letters = [...new Set(rows.join('').replace(/\./g, ''))];
  const cells: AcousticInput['cells'][number][] = [];
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch !== '.') cells.push({ i, j, f: 0, mod: letters.indexOf(ch), yf: 0, ceil: 2.7 });
    }),
  );
  const STEP = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const;
  const matches = (i: number, j: number, dir: Dir, oi: number, oj: number, od: Dir): boolean => {
    const [di, dj] = STEP[od];
    return (
      (i === oi && j === oj && dir === od) ||
      (i === oi + di && j === oj + dj && dir === (od + 2) % 4)
    );
  };
  const map = buildAcousticMap({
    cells,
    opening: (i, j, _f, dir) =>
      [...openings, ...doors].some(([oi, oj, od]) => matches(i, j, dir, oi, oj, od as Dir)),
    door: (i, j, _f, dir) => doors.find(([oi, oj, od]) => matches(i, j, dir, oi, oj, od))?.[3],
    modules: letters.map(() => ({ category: 'corridor' })),
    tunnels: [],
  });
  return new AcousticSpace(map, closed);
}

const at = (i: number, j: number, y = 1.6) => ({ x: (i + 0.5) * 3, y, z: (j + 0.5) * 3 });

describe('propagación del sonido', () => {
  it('más lejos suena más flojo y con menos agudos', () => {
    const space = plan(['aaaaaaaaaa']);
    const near = space.propagate(at(0, 0), at(1, 0), RANGE);
    const far = space.propagate(at(0, 0), at(9, 0), RANGE);
    expect(far.gain).toBeLessThan(near.gain * 0.4);
    expect(far.cutoff).toBeLessThan(near.cutoff);
    expect(far.wet).toBeGreaterThan(near.wet);
    expect(near.gain).toBeCloseTo(attenuation(3 - 0.25, RANGE), 2);
  });

  it('detrás de una pared llega mucho más flojo y sordo que a la vista', () => {
    const wall = plan(['aa', 'bb']);
    const open = plan(['aa', 'aa']);
    const hidden = wall.propagate(at(0, 0), at(0, 1), RANGE);
    const seen = open.propagate(at(0, 0), at(0, 1), RANGE);
    expect(hidden.gain).toBeLessThan(seen.gain * 0.2);
    expect(hidden.cutoff).toBeLessThan(600);
    expect(seen.cutoff).toBeGreaterThan(8000);
  });

  it('una puerta cerrada apaga; abierta deja pasar', () => {
    let shut = true;
    const space = plan(['a', 'b'], [], [[0, 0, 0, 'd']], () => shut);
    const closed = space.propagate(at(0, 0), at(0, 1), RANGE);
    shut = false;
    const open = space.propagate(at(0, 0), at(0, 1), RANGE);
    expect(closed.gain).toBeLessThan(open.gain * 0.45);
    expect(closed.cutoff).toBeLessThan(900);
    expect(open.cutoff).toBeGreaterThan(8000);
  });

  it('al doblar la esquina llega desde la esquina, con la distancia del camino', () => {
    // Un pasillo en L: el oyente al fondo de un brazo y la fuente al fondo del otro
    const space = plan(['aaaaa', '....a', '....a', '....a', '....a']);
    const listener = at(0, 0);
    const source = at(4, 4);
    const heard = space.propagate(listener, source, RANGE);
    const straight = Math.hypot(source.x - listener.x, source.z - listener.z);
    expect(heard.distance).toBeGreaterThan(straight * 1.15);
    expect(heard.gain).toBeLessThan(attenuation(straight, RANGE));
    // Parece venir del brazo en el que está el oyente (casi solo en +X), no en diagonal
    const angle = Math.atan2(heard.apparent.z - listener.z, heard.apparent.x - listener.x);
    expect(angle).toBeLessThan(Math.PI / 8);
  });

  it('mide las paredes de alrededor para los rebotes', () => {
    const space = plan(['aaaaaaa']);
    const room = space.probe(at(0, 0))!;
    expect(room.walls[0]).toBeCloseTo(1.5); // +Z
    expect(room.walls[1]).toBeCloseTo(19.5); // +X: el pasillo entero
    expect(room.walls[3]).toBeCloseTo(1.5); // −X
    expect(room.up).toBeCloseTo(1.1);
    expect(room.rt60).toBeGreaterThan(0.35);
  });

  it('moverse junto a una puerta cerrada nunca la hace sonar como abierta', () => {
    let checked = 0;
    const leaks: string[] = [];
    for (let seed = 1; seed <= 2; seed++)
      for (const station of generateWorld(seed).network.stations) {
        const geo = computeStationGeometry(station);
        const shut = new AcousticSpace(geo.acoustics, () => true);
        const free = new AcousticSpace(geo.acoustics, () => false);
        for (const d of geo.doors) {
          if (d.kind === 'counter') continue;
          const y = d.center.y + 1.6;
          const source = { x: d.center.x - d.out.x * 2.2, y, z: d.center.z - d.out.z * 2.2 };
          const along = { x: d.out.z !== 0 ? 1 : 0, z: d.out.z !== 0 ? 0 : 1 };
          // Toda la franja de fuera: pegado al muro, junto a las jambas y delante del hueco
          for (let a = -2.4; a <= 2.4; a += 0.3)
            for (let o = 0.35; o <= 3; o += 0.3) {
              const listener = {
                x: d.center.x + d.out.x * o + along.x * a,
                y,
                z: d.center.z + d.out.z * o + along.z * a,
              };
              if (!shut.cellAt(listener) || !shut.cellAt(source)) continue;
              const open = free.propagate(listener, source, RANGE);
              const closed = shut.propagate(listener, source, RANGE);
              checked++;
              if (closed.gain > open.gain * 0.5 && closed.gain > 0.12)
                leaks.push(`${station.id} ${d.id} ${a.toFixed(1)} ${o.toFixed(1)}`);
            }
        }
      }
    expect(checked).toBeGreaterThan(10_000);
    expect(leaks).toEqual([]);
  }, 300_000);

  it('en estaciones de verdad siempre da valores sanos y nunca más fuerte que sin paredes', () => {
    let checked = 0;
    for (let seed = 1; seed <= 6; seed++)
      for (const station of generateWorld(seed).network.stations) {
        const geo = computeStationGeometry(station);
        const space = new AcousticSpace(geo.acoustics, () => true);
        const spots = geo.standing;
        for (let n = 0; n < 12; n++) {
          const a = spots[(n * 37 + seed) % spots.length]!;
          const b = spots[(n * 101 + 11) % spots.length]!;
          const listener = { x: a.x, y: a.y + 1.6, z: a.z };
          const source = { x: b.x + 0.4, y: b.y + 1.2, z: b.z - 0.3 };
          const heard = space.propagate(listener, source, RANGE);
          const straight = Math.hypot(
            source.x - listener.x,
            source.y - listener.y,
            source.z - listener.z,
          );
          for (const v of [heard.gain, heard.cutoff, heard.wet, heard.apparent.x, heard.apparent.z])
            expect(Number.isFinite(v)).toBe(true);
          expect(heard.gain).toBeLessThanOrEqual(
            attenuation(Math.max(0, straight - 0.3), RANGE) * 1.05,
          );
          expect(heard.cutoff).toBeGreaterThan(100);
          checked++;
        }
        expect(
          space.probe({ x: geo.spawn.x, y: geo.spawn.y + 1.6, z: geo.spawn.z }),
        ).not.toBeNull();
      }
    expect(checked).toBeGreaterThan(1000);
  }, 300_000);
});
