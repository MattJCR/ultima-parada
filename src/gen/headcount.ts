/**
 * El contador de viajeros sobre el banco del despertar: marca tu número (`core/traveller.ts`) y, al
 * rato, uno más, sin que haya entrado nadie. Es el primer hecho que no encaja (`docs/NARRATIVA.md`). Puro.
 */

import { Random, subSeed } from '../core/prng';

/** Se apunta en la run cuando ya ha cambiado. */
export const HEADCOUNT_FLAG = 'headcount';

/** Hasta dónde se oye y se ve cambiar (m). */
const NEAR = 14;
/** Cuánto se le espera al jugador lejos antes de cambiar igualmente (s). */
const PATIENCE = 70;
/** La primera run: segundo en el que cambia si no se ha leído la hoja del banco. */
const FIRST_RUN_AT = 100;
/** Cuánto después de cerrar la hoja (s). */
const AFTER_NOTE = 1.5;

/** En qué segundo de la run toca. Fijo la primera; después, cada vez en un momento. */
export function headcountDue(runSeed: number, run: number): number {
  if (run <= 1) return FIRST_RUN_AT;
  return new Random(subSeed(runSeed, HEADCOUNT_FLAG)).range(40, 150);
}

/**
 * ¿Cambia ya? `noteClosedAt`: cuándo se cerró la hoja del banco la primera run (si se ha leído);
 * `distance`: metros del jugador al contador.
 */
export function headcountFlips(
  elapsed: number,
  due: number,
  distance: number,
  noteClosedAt: number | null,
): boolean {
  if (noteClosedAt !== null && elapsed >= noteClosedAt + AFTER_NOTE && distance <= NEAR)
    return true;
  if (elapsed < due) return false;
  return distance <= NEAR || elapsed >= due + PATIENCE;
}
