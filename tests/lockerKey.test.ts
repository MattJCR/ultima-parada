import { describe, expect, it } from 'vitest';
import { runSeed } from '../src/core/prng';
import { CELL } from '../src/gen/geometry';
import { instanceGeometry } from '../src/gen/layout';
import { LOCKER_ROOMS, planLockerKey } from '../src/gen/lockerKey';
import { lootCells, planLoot } from '../src/gen/loot';
import { generateWorld } from '../src/gen/world';
import { planLockedLocker, planStashes } from '../src/world/props';
import { computeStationGeometry } from '../src/world/stationGeometry';

describe('llave de taquilla', () => {
  it('cada run tiene una taquilla cerrada y su llave en otro sitio del mismo nivel', () => {
    let apart = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const net = generateWorld(seed).network;
      const rs = runSeed(seed, 1);
      const plan = planLockerKey(net, rs)!;
      expect(plan, `semilla ${seed}`).not.toBeNull();
      expect(planLockerKey(net, rs)).toEqual(plan);
      expect(plan.number).toBeGreaterThanOrEqual(1);
      const station = net.stations.find((s) => s.id === plan.station)!;
      const where = net.stations.find((s) => s.id === plan.at.station)!;
      expect(where.level).toBe(station.level);
      if (where.id !== station.id) apart++;
      const rooms = station.modules.map((m) => instanceGeometry(m)!.def.type);
      expect(rooms.some((t) => LOCKER_ROOMS.includes(t))).toBe(true);
      // La llave está en una celda de botín libre
      const cell = (p: { x: number; z: number }) =>
        `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
      expect(lootCells(where).some((c) => cell(c) === cell(plan.at) && c.y === plan.at.y)).toBe(
        true,
      );
      const loot = planLoot(net, rs).filter((s) => s.station === where.id && s.y === plan.at.y);
      expect(loot.map(cell)).not.toContain(cell(plan.at));

      // Y en la estación de la taquilla hay de verdad un bloque de taquillas que cerrar
      const geo = computeStationGeometry(station);
      const locker = planLockedLocker(geo.pieces, geo.services, rs);
      expect(locker, `semilla ${seed} ${station.id}`).not.toBeNull();
      const here = planLoot(net, rs).filter((s) => s.station === station.id);
      const stashes = planStashes(here, geo.pieces, geo.services, rs, locker!.door);
      expect([...stashes.values()].map((s) => s.door)).not.toContain(locker!.door);
    }
    expect(apart).toBeGreaterThan(30);
  });
});
