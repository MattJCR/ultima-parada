import { Random, subSeed } from '../core/prng';
import { CELL } from './geometry';
import { planFuses } from './consumables';
import { planControlRooms } from './controlRooms';
import { instanceGeometry } from './layout';
import { lootCells, planLoot } from './loot';
import { stationsOfLevel } from './graph';
import type { Network, Station, StationId } from './types';

/**
 * La llave física del GDD (no persiste): una llave de taquilla con su número en la chapa, que abre
 * una taquilla concreta solo en esta run. Micro (semilla de la run): la taquilla está en una
 * estación con vestuarios, cuarto de tripulación o consigna, y la llave en otra del mismo nivel.
 */

/** Salas que tienen bloques de taquillas. */
export const LOCKER_ROOMS: readonly string[] = ['lockers', 'crew_room', 'luggage'];

/** Numeración de las chapas. */
const LOCKERS = 48;

export interface LockerKey {
  number: number;
  /** Estación de la taquilla cerrada. */
  station: StationId;
  /** Dónde está tirada la llave. */
  at: { station: StationId; x: number; y: number; z: number };
}

const hasLockers = (station: Station): boolean =>
  station.modules.some((m) => LOCKER_ROOMS.includes(instanceGeometry(m)?.def.type ?? ''));

export function planLockerKey(net: Network, runSeed: number): LockerKey | null {
  const rng = new Random(subSeed(runSeed, 'lockerKey'));
  const number = rng.int(1, LOCKERS);
  const cellId = (station: StationId, p: { x: number; y: number; z: number }): string =>
    `${station}:${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)},${p.y}`;
  // Ni encima de un fusible, ni de la ficha o la manivela, ni de otro botín
  const taken = new Set([
    ...planFuses(net, runSeed).map((f) => cellId(f.station, f)),
    ...planControlRooms(net).flatMap((r) => (r.clue ? [cellId(r.clue.station, r.clue)] : [])),
    ...planLoot(net, runSeed).map((s) => cellId(s.station, s)),
  ]);
  const candidates = [1, 2, 3, 4, 5].flatMap((level) => {
    const stations = stationsOfLevel(net, level);
    return stations.filter(hasLockers).map((locker) => ({ locker, stations }));
  });
  for (const { locker, stations } of rng.shuffle(candidates)) {
    const others = stations.filter((s) => s.id !== locker.id);
    for (const where of [...rng.shuffle(others), locker]) {
      const cells = lootCells(where).filter((c) => !taken.has(cellId(where.id, c)));
      if (cells.length === 0) continue;
      const cell = rng.pick(cells);
      return {
        number,
        station: locker.id,
        at: { station: where.id, x: cell.x, y: cell.y, z: cell.z },
      };
    }
  }
  return null;
}
