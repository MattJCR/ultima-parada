import { Random, subSeed } from '../core/prng';
import { POWER } from '../core/tension';
import { lockedRoom } from './caches';
import { CELL } from './geometry';
import { instanceGeometry } from './layout';
import type { Network, Station, StationId } from './types';

/**
 * La electricidad de las estaciones (idea del usuario). En algunas, al llegar, el motor de la sala
 * de máquinas está parado: casi todo a oscuras, y ni tornos ni máquinas ni puzles hasta
 * arrancarlo. Los trenes siguen pasando, así que nunca se queda nadie encerrado.
 *
 * Los tornos no se abren sin corriente, así que el motor tiene que alcanzarse sin cruzarlos desde
 * cualquier punto de llegada (andén, escalera de arriba o banco del despertar). Una estación donde
 * eso no se puede cumplir tiene siempre corriente.
 */

/** Lado de la línea de tornos: sin billete o zona de pago. */
export type GateSide = 'unpaid' | 'paid';

/** De qué lado de los tornos cuelga cada módulo (`null`: el vestíbulo, que tiene los dos). */
export function gateSides(station: Station): (GateSide | null)[] {
  const out: (GateSide | null)[] = station.modules.map(() => null);
  const hall = station.modules[0] ? instanceGeometry(station.modules[0]) : null;
  if (!hall) return out;
  const front = Math.min(...hall.cells.map((c) => c[1]));
  const gateZ = (front + (hall.def.gateRow ?? 0)) * CELL;
  const queue: number[] = [];
  const visit = (module: number, side: GateSide): void => {
    if (module === 0 || out[module] !== null) return;
    out[module] = side;
    queue.push(module);
  };
  for (const j of station.joints) {
    if (j.a !== 0 && j.b !== 0) continue;
    const door = hall.connectors[j.a === 0 ? j.ca : j.cb]!;
    visit(j.a === 0 ? j.b : j.a, door.z * CELL < gateZ ? 'unpaid' : 'paid');
  }
  for (const m of queue)
    for (const j of station.joints) {
      if (j.a === m) visit(j.b, out[m]!);
      else if (j.b === m) visit(j.a, out[m]!);
    }
  return out;
}

/** Los lados por los que se puede entrar en la estación. */
export function arrivalSides(station: Station, isStart: boolean): Set<GateSide> {
  const sides = gateSides(station);
  const out = new Set<GateSide>(isStart ? ['paid'] : []);
  station.modules.forEach((m, i) => {
    const side = sides[i];
    if (side && (m.platforms || m.vertical?.direction === 'landing')) out.add(side);
  });
  return out;
}

/** Qué salas hacen mejor de sala de máquinas, de la primera a la última. */
const MOTOR_ROOMS = [
  'generator',
  'electrical',
  'substation',
  'pump_room',
  'ventilation',
  'lift_machine',
  'battery_room',
  'workshop',
  'relay_room',
  'storage',
  'janitor',
  'crew_room',
  'break_room',
  'comms_room',
] as const;

/**
 * Módulo de la sala de máquinas, o `null` si la estación no puede quedarse sin corriente. Nunca es
 * una sala con llave ni la de la persiana del escondite.
 */
export function motorRoom(station: Station, isStart = false): number | null {
  const arrivals = arrivalSides(station, isStart);
  if (arrivals.size !== 1) return null;
  const [side] = arrivals;
  const sides = gateSides(station);
  const shuttered = lockedRoom(station)?.module;
  let best: number | null = null;
  let rank: number = MOTOR_ROOMS.length;
  station.modules.forEach((m, i) => {
    if (sides[i] !== side || m.rooms?.length || i === shuttered) return;
    const type = instanceGeometry(m)?.def.type;
    const own = (MOTOR_ROOMS as readonly string[]).indexOf(type ?? '');
    if (own >= 0 && own < rank) {
      best = i;
      rank = own;
    }
  });
  return best;
}

/**
 * Estaciones que en esta run tienen el motor parado: ninguna en la del despertar (allí el primer
 * recado es el billete), pocas arriba y más cuanto más abajo.
 */
export function darkStations(net: Network, runSeed: number): Set<StationId> {
  const out = new Set<StationId>();
  for (const s of net.stations) {
    if (s.id === net.startStation || motorRoom(s) === null) continue;
    const chance = POWER.darkChance[s.level - 1] ?? 0;
    if (new Random(subSeed(runSeed, `power:${s.id}`)).chance(chance)) out.add(s.id);
  }
  return out;
}

/** Marca de `run.solved`: el motor de esa estación ya se ha arrancado. */
export const motorFlag = (station: StationId): string => `motor:${station}`;

/** Marca de `run.solved`: ya se ha sacado el billete de esta run. */
export const TICKET_FLAG = 'ticket';
