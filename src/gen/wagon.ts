import { Random, subSeed } from '../core/prng';
import { trainLoreOfLevel } from './lore';
import type { PlatformId } from './types';

/**
 * Lo que alguien se dejó en un vagón (GDD, "Trenes"): a veces, sobre un banco del coche al que se
 * sube, hay un objeto de pasajero, una nota, una pila o —muy rara vez— una bengala. Se decide con la
 * semilla de la run y el tren concreto: volver a mirar el mismo tren da lo mismo.
 *
 * Nunca hay llaves ni fusibles: subir a un tren sigue siendo cosa de moverse, no de buscar.
 */

export type WagonKind = 'battery' | 'flare' | 'lore';

export interface WagonFind {
  /** Único por run: `wagon:<andén>:<tren>`. */
  id: string;
  kind: WagonKind;
  /** Para notas y objetos: entrada del catálogo (`gen/lore.ts`). */
  lore?: string;
  /** Sitio donde está: se reduce módulo el número de plazas del coche. */
  seat: number;
  /** Giro (rad) con el que quedó apoyado. */
  turn: number;
}

/** Probabilidad de que un vagón tenga algo. */
export const WAGON_CHANCE = 0.3;
/** Reparto de lo que hay: casi siempre una nota u objeto. */
export const WAGON_WEIGHT = { lore: 6, battery: 3, flare: 1 } as const;
/** Del −3 para abajo (GDD): antes no hay bengalas. */
export const WAGON_FLARE_LEVEL = 3;
/** Giro máximo (rad): más, y lo que hay se saldría del asiento o se metería en el respaldo. */
export const WAGON_TURN = 0.45;

export function planWagon(
  runSeed: number,
  train: { platform: PlatformId; index: number },
  level: number,
): WagonFind | null {
  const id = `wagon:${train.platform}:${train.index}`;
  const rng = new Random(subSeed(runSeed, id));
  if (!rng.chance(WAGON_CHANCE)) return null;
  const kinds: WagonKind[] =
    level >= WAGON_FLARE_LEVEL ? ['lore', 'battery', 'flare'] : ['lore', 'battery'];
  const kind = rng.weighted(
    kinds,
    kinds.map((k) => WAGON_WEIGHT[k]),
  );
  const lore = kind === 'lore' ? rng.pick(trainLoreOfLevel(level)).id : undefined;
  return {
    id,
    kind,
    ...(lore && { lore }),
    seat: rng.int(0, 63),
    turn: rng.range(-WAGON_TURN, WAGON_TURN),
  };
}
