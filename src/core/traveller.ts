/**
 * El número de viajero: al azar la primera vez y después siempre el mismo para ese navegador. Va
 * aparte de la partida (`core/save.ts`), así que empezar de cero no da otro, y sobrevive a los
 * despliegues. Con cuatro cifras: antes que tú entraron muchos (`docs/NARRATIVA.md`).
 */

import { Random, subSeed } from './prng';

const KEY = 'ultima-parada:viajero';
export const TRAVELLER_MIN = 1000;
/** Uno menos que el tope de las cuatro fichas: el contador aún tiene que subir una vez. */
export const TRAVELLER_MAX = 9998;

/**
 * `entropy` solo cuenta la primera vez. Sin almacenamiento (o si falla), se da un número que solo
 * dura lo que la llamada.
 */
export function travellerNumber(
  storage: Storage | undefined = globalThis.localStorage,
  entropy: number = Date.now(),
): number {
  try {
    const saved = Number(storage?.getItem(KEY));
    if (Number.isInteger(saved) && saved >= TRAVELLER_MIN && saved <= TRAVELLER_MAX) return saved;
  } catch {
    // Almacenamiento bloqueado: se sortea igual
  }
  const number = new Random(subSeed(entropy >>> 0, KEY)).int(TRAVELLER_MIN, TRAVELLER_MAX);
  try {
    storage?.setItem(KEY, String(number));
  } catch {
    // Lleno o bloqueado: la partida tampoco se podrá guardar
  }
  return number;
}
