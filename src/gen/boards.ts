/**
 * Qué hay clavado en cada tablón: dos o tres papeles de los de su nivel. Dos tablones de la misma
 * estación nunca repiten, y de una estación a otra se va corriendo la tanda. Puro y fijo por mundo.
 */

import { subSeed } from '../core/prng';
import { BOARD_LORE } from './lore';

export function planBoard(
  worldSeed: number,
  level: number,
  /** Puesto de la estación entre las de su nivel. */
  station: number,
  /** Puesto del tablón entre los de la estación. */
  board: number,
): string[] {
  const pool = BOARD_LORE.filter((e) => e.level === level);
  const count = 2 + ((station + board) % 2);
  const shift = subSeed(worldSeed, `boards:${level}`) % pool.length;
  const start = shift + station * 4 + board * 3;
  return Array.from({ length: count }, (_, i) => pool[(start + i) % pool.length]!.id);
}
