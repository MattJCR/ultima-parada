import { Random, subSeed } from '../core/prng';
import {
  CodePad,
  controlCode,
  Energy,
  Observation,
  StationOrder,
  type ControlGame,
  type ControlRoom,
} from '../gen/controlRooms';
import { stationsOfLevel } from '../gen/graph';
import type { Network, SaveData } from '../gen/types';

/** Lo que las salas de control dejan escrito en la run y en la partida, sin nada de 3D. */

export const controlFlag = (level: number): string => `control:${level}`;
export const lightFlag = (level: number): string => `sector-light:${level}`;
export const gatesFlag = (level: number): string => `sector-gates:${level}`;
const masterKey = (level: number): string => `master:${level}`;

export const hasMaster = (save: SaveData, level: number): boolean =>
  save.persistentUnlocks.includes(masterKey(level));

/** La palanca maestra persiste entre runs: el que llama guarda la partida. */
export function grantMaster(save: SaveData, level: number): void {
  if (!hasMaster(save, level)) save.persistentUnlocks.push(masterKey(level));
}

/** Niveles con la palanca maestra bajada. */
export const mastersOf = (save: SaveData): number[] =>
  [1, 2, 3, 4, 5].filter((l) => hasMaster(save, l));

/** La línea cuyo orden pide el panel de secuencia: una de las más largas del nivel. */
export function orderLine(net: Network, level: number): { id: string; names: string[] } | null {
  const lines = net.lines.filter((l) => l.level === level);
  if (lines.length === 0) return null;
  const longest = Math.max(...lines.map((l) => l.stops.length));
  const rng = new Random(subSeed(net.worldSeed, `control:line:${level}`));
  const line = rng.pick(lines.filter((l) => l.stops.length === longest));
  const names = new Map(stationsOfLevel(net, level).map((s) => [s.id, s.name]));
  return { id: line.id, names: line.stops.map((s) => names.get(s) ?? '?') };
}

/** El puzle que abre el panel de `room`, o `null` si se abre con un objeto (la manivela). */
export function controlPuzzle(
  net: Network,
  room: ControlRoom,
  runSeed: number,
): Exclude<ControlGame, { kind: 'sector' }> | null {
  switch (room.kind) {
    case 'code':
      return new CodePad(controlCode(net.worldSeed));
    case 'stations': {
      const line = orderLine(net, room.level);
      return (
        line && new StationOrder(line.id, line.names, new Random(subSeed(runSeed, 'control:order')))
      );
    }
    case 'energy':
      // Las conexiones del cuadro son las mismas siempre: se aprenden
      return new Energy(new Random(subSeed(net.worldSeed, 'control:energy')));
    case 'observe':
      return new Observation(new Random(subSeed(runSeed, 'control:observe')));
    case 'slot':
      return null;
  }
}

/** Lo que se apunta en el diario al dar con un panel que no se sabe abrir. */
export const CONTROL_HINTS: Record<ControlRoom['kind'], string> = {
  code: 'El panel pide cuatro cifras. Alguien las tendrá apuntadas en alguna parte de este nivel.',
  stations:
    'El panel quiere las estaciones de una línea en su orden. El orden se aprende viajando: el mapa del diario lo va dibujando.',
  energy:
    'Cinco circuitos y solo tres fusibles. Cada circuito cambia unas luces: hay que dejar las cuatro encendidas.',
  slot: 'Falta la manivela en su eje. Tiene que estar en otra estación de este nivel.',
  observe:
    'Cuatro grabaciones y un parte oficial. Una no dice lo mismo: esa es la del andén de verdad.',
};
