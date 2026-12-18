import { Random, subSeed } from '../core/prng';
import { stationsOfLevel } from './graph';
import type { Edge, KeyId, Lock, Network, Requirement, RoomKind } from './types';

/**
 * Generación macro, pasos 2 y 3: candados y llaves (GDD, "Cadena de progresión v1").
 *
 * Modelo: pasar del nivel L al L+1 exige abrir un candado que cierra TODAS las conexiones
 * verticales de L. La llave de ese candado está en una sala de una estación del nivel L
 * (nunca en el ancla de llegada, para obligar a moverse). La sala puede tener su propio
 * requisito (otra llave, fusibles, un puzle). La salida está en el Nivel -5.
 *
 * Toda la cadena es datos (`CHAIN`): cambiar la progresión no toca el algoritmo.
 */

export interface ChainStep {
  /** Nivel donde se encuentra la llave y cuyo descenso cierra el candado. */
  level: number;
  lock: { id: string; kind: Lock['kind'] };
  key: KeyId;
  room: RoomKind;
  /** Requisito para abrir la sala donde está la llave. */
  roomRequires?: Requirement;
  /** Fuerza el tipo de las conexiones verticales de este paso (p. ej. el ascensor de carga). */
  edgeKind?: Edge['kind'];
}

export const CHAIN: readonly ChainStep[] = [
  {
    // Nivel -1: tarjeta azul en la oficina de taquillas; abre la puerta de servicio hacia el -2.
    level: 1,
    lock: { id: 'lock_door_blue', kind: 'card' },
    key: 'card_blue',
    room: 'ticket_office',
  },
  {
    // Nivel -2: la tarjeta azul abre la sala de control de agujas; su palanca maestra abre el paso al -3.
    level: 2,
    lock: { id: 'lock_switch_l2', kind: 'lever' },
    key: 'lever_l2',
    room: 'control_room',
    roomRequires: { type: 'key', key: 'card_blue' },
  },
  {
    // Nivel -3: 3 fusibles (en una run) alimentan el ascensor de carga; da el pase Línea 4.
    level: 3,
    lock: { id: 'lock_cargo_elevator', kind: 'linePass' },
    key: 'pass_l4',
    room: 'cargo_dock',
    roomRequires: { type: 'consumable', item: 'fuse', count: 3 },
    edgeKind: 'elevator',
  },
  {
    // Nivel -4: el puzle del cuadro de mandos de cocheras da la tarjeta roja.
    level: 4,
    lock: { id: 'lock_door_red', kind: 'card' },
    key: 'card_red',
    room: 'depot_panel',
    roomRequires: { type: 'puzzle', puzzle: 'depot_panel' },
  },
];

/** La salida del juego está en el último nivel. */
export const EXIT_LEVEL = 5;

/** Añade candados, llaves y salida a un grafo ya generado. No muta la entrada. */
export function applyProgression(net: Network, seed: number): Network {
  const level = new Map(net.stations.map((s) => [s.id, s.level]));

  const edges = net.edges.map((e): Edge => {
    if (e.line !== undefined) return e; // los túneles de línea no llevan candado
    const step = CHAIN.find((c) => c.level === level.get(e.from));
    return step ? { ...e, lock: step.lock.id, kind: step.edgeKind ?? e.kind } : e;
  });

  const locks: Lock[] = CHAIN.map((c) => ({
    id: c.lock.id,
    kind: c.lock.kind,
    key: c.key,
    level: c.level,
  }));

  const keys = CHAIN.map((c) => {
    const rng = new Random(subSeed(seed, `progression:key:${c.key}`));
    const station = rng.pick(stationsOfLevel(net, c.level).filter((s) => !s.anchor));
    return { key: c.key, station: station.id, room: c.room, requires: c.roomRequires };
  });

  const exitRng = new Random(subSeed(seed, 'progression:exit'));
  const exitStation = exitRng.pick(stationsOfLevel(net, EXIT_LEVEL).filter((s) => !s.anchor));

  return { ...net, edges, locks, keys, exit: { station: exitStation.id, room: 'exit' } };
}
