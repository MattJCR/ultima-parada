import { describe, expect, it } from 'vitest';
import { Random, runSeed } from '../src/core/prng';
import { newSave } from '../src/core/save';
import { lockedRoom } from '../src/gen/caches';
import {
  CONTROL_KINDS,
  controlCode,
  Energy,
  KEYPAD,
  Observation,
  planControlRooms,
  StationOrder,
  CodePad,
  type ControlGame,
} from '../src/gen/controlRooms';
import { CELL, FLOOR_H, cellKey } from '../src/gen/geometry';
import { instanceGeometry } from '../src/gen/layout';
import { planLoot } from '../src/gen/loot';
import { expressStops, planArrivals, platformsOf } from '../src/gen/trains';
import { generateWorld } from '../src/gen/world';
import { controlPuzzle, grantMaster, mastersOf, orderLine } from '../src/systems/control';
import { computeStationGeometry } from '../src/world/stationGeometry';

/** Resuelve un puzle siguiendo sus propias pistas. */
function solve(game: Exclude<ControlGame, { kind: 'sector' }>): number {
  let presses = 0;
  while (!game.solved && presses < 30) {
    expect(game.press(game.hint()!)).toBe('ok');
    presses++;
  }
  expect(game.solved).toBe(true);
  return presses;
}

describe('salas de control', () => {
  it('en 1000 mundos hay una por nivel, sin tocar la salida ni el despertar', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const net = generateWorld(seed).network;
      const rooms = planControlRooms(net);
      expect(rooms.map((r) => r.kind)).toEqual([...CONTROL_KINDS]);
      for (const room of rooms) {
        const station = net.stations.find((s) => s.id === room.station)!;
        expect(station.level).toBe(room.level);
        expect(room.station).not.toBe(net.startStation);
        expect(room.station).not.toBe(net.exit!.station);
        expect(room.target).not.toBe(room.station);
        expect(net.stations.find((s) => s.id === room.target)!.level).toBe(room.level);
        expect(Boolean(room.clue)).toBe(room.kind === 'code' || room.kind === 'slot');
        if (!room.clue) continue;
        // La ficha y la manivela no quedan tras una persiana ni donde cae el botín suelto
        expect(room.clue.station).not.toBe(room.station);
        const where = net.stations.find((s) => s.id === room.clue!.station)!;
        const locked = lockedRoom(where);
        const cell = (x: number, z: number) => cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
        if (locked) {
          const g = instanceGeometry(where.modules[locked.module]!)!;
          if (room.clue.y === g.floor * FLOOR_H)
            expect(g.cells.map(([i, j]) => cellKey(i, j))).not.toContain(
              cell(room.clue.x, room.clue.z),
            );
        }
        for (const spot of planLoot(net, runSeed(seed, 1)))
          if (spot.station === where.id && spot.y === room.clue.y)
            expect(cell(spot.x, spot.z)).not.toBe(cell(room.clue.x, room.clue.z));
      }
    }
  }, 300_000);

  it('el panel cabe en la estación que le toca', () => {
    for (let seed = 1; seed <= 250; seed++) {
      const net = generateWorld(seed).network;
      for (const room of planControlRooms(net)) {
        const station = net.stations.find((s) => s.id === room.station)!;
        const g = computeStationGeometry(station, { hasControl: true });
        expect(g.control, `mundo ${seed}, ${room.station}`).not.toBeNull();
        // Ninguna anomalía cae encima del panel
        const c = g.control!;
        for (const slot of g.spots.wallSlots)
          if ((slot.y ?? 0) === c.y)
            expect(Math.hypot(slot.x - c.x, slot.z - c.z)).toBeGreaterThan(1.7);
      }
    }
  }, 300_000);

  it('todos los puzles se resuelven en cualquier mundo', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const net = generateWorld(seed).network;
      for (const room of planControlRooms(net)) {
        const game = controlPuzzle(net, room, runSeed(seed, 2));
        if (room.kind === 'slot') expect(game).toBeNull();
        else solve(game!);
      }
    }
  }, 300_000);

  it('el código es fijo por mundo y el teclado rechaza los demás', () => {
    const code = controlCode(42);
    expect(code).toMatch(/^\d{4}$/);
    expect(controlCode(42)).toBe(code);
    const pad = new CodePad(code);
    const wrong = code.replace(/./, (d) => String((Number(d) + 1) % 10));
    const press = (d: string) => pad.press(KEYPAD.indexOf(d as (typeof KEYPAD)[number]));
    for (const d of wrong.slice(0, 3)) expect(press(d)).toBe('ok');
    expect(press(wrong[3]!)).toBe('wrong');
    expect(pad.entered).toBe('');
    solve(pad);
  });

  it('las estaciones valen desde cualquier extremo y no en otro orden', () => {
    const net = generateWorld(8).network;
    const line = orderLine(net, 2)!;
    for (const stops of [line.names, [...line.names].reverse()]) {
      const game = new StationOrder(line.id, line.names, new Random(3));
      for (const name of stops) expect(game.press(game.names.indexOf(name))).toBe('ok');
      expect(game.solved).toBe(true);
    }
    const game = new StationOrder(line.id, line.names, new Random(3));
    expect(game.press(game.names.indexOf(line.names[1]!))).toBe('wrong');
  });

  it('el cuadro de energía solo admite tres fusibles', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const game = new Energy(new Random(seed));
      expect([game.press(0), game.press(1), game.press(2)]).not.toContain('wrong');
      if (!game.solved) expect(game.press(3)).toBe('wrong');
      solve(game);
      expect(game.used).toBe(3);
    }
  });

  it('en la observación solo una grabación no coincide con el parte', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const game = new Observation(new Random(seed));
      const differs = game.recordings.map((r) => r.join() !== game.official.join());
      expect(differs.filter(Boolean)).toHaveLength(1);
      expect(game.hint()).toBe(5 + differs.indexOf(true));
      expect(game.press(5 + ((differs.indexOf(true) + 1) % 4))).toBe('wrong');
      solve(game);
    }
  });

  it('la palanca maestra manda trenes directos a su destino, y solo esa', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = generateWorld(seed).network;
      const save = newSave(seed);
      grantMaster(save, 3);
      expect(mastersOf(save)).toEqual([3]);
      const room = planControlRooms(net)[2]!;
      const platform = platformsOf(net, room.station)[0]!;
      expect(expressStops(net, platform, [], mastersOf(save))).toEqual([
        { level: 3, to: room.target },
      ]);
      expect(expressStops(net, platform, [], [])).toEqual([]);
      const arrivals = planArrivals(net, runSeed(seed, 1), platform, [], [3]);
      const direct = arrivals.filter((a) => a.express);
      expect(direct.length).toBeGreaterThan(0);
      for (const a of direct) {
        expect(a.legs).toHaveLength(1);
        expect(a.legs[0]!.to).toBe(room.target);
        expect(platformsOf(net, room.target)).toContain(`${room.target}/${a.legs[0]!.line}`);
      }
      // Sin la palanca, ni un tren cambia
      expect(planArrivals(net, runSeed(seed, 1), platform).some((a) => a.express)).toBe(false);
    }
  });
});

describe('desvíos entre líneas', () => {
  it('solo con las agujas accionadas, sin perder paradas y con llegada a un andén que existe', () => {
    let detours = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const net = generateWorld(seed).network;
      for (const line of net.lines) {
        const station = line.stops[0]!;
        const platform = `${station}/${line.id}` as const;
        const rs = runSeed(seed, 1);
        // El andén de los trenes directos reparte los destinos de otra manera: aquí no
        if (expressStops(net, platform, [], [line.level]).length) continue;
        const before = planArrivals(net, rs, platform);
        const after = planArrivals(net, rs, platform, [], [line.level]);
        expect(before.every((a) => a.legs.every((l) => l.line === undefined))).toBe(true);
        after.forEach((a, k) => {
          if (a.express) return;
          const own = before[k]!.legs;
          expect(a.legs.slice(0, own.length)).toEqual(own);
          expect(a.legs.length).toBeLessThanOrEqual(4);
          const extra = a.legs[own.length];
          if (!extra) return;
          detours++;
          const other = net.lines.find((l) => l.id === extra.line)!;
          expect(other.id).not.toBe(line.id);
          expect(other.level).toBe(line.level);
          expect(other.stops).toContain(own[own.length - 1]!.to);
          expect(other.stops).toContain(extra.to);
        });
      }
    }
    expect(detours).toBeGreaterThan(100);
  });
});
