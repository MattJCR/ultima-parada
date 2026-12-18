/**
 * Lo que pasa dentro del tren mientras va de una parada a otra: avisos de megafonía, apagones y
 * golpes. Qué pasa y cuándo sale de la semilla de la run, así que es el mismo viaje para la misma
 * semilla. Sin THREE ni audio: aquí solo se decide; `main.ts` lo enseña y lo hace sonar.
 */
import { Random, subSeed } from '../core/prng';
import { CAR_EVENTS } from '../core/tension';

/** Rastros de pasajeros que no están (`systems/carHaunts.ts`). */
export const PASSENGER_EVENTS = ['phone', 'luggage', 'handprint', 'breath'] as const;
export type PassengerEvent = (typeof PASSENGER_EVENTS)[number];

export type CarEventKind = 'next' | 'service' | 'strange' | 'flicker' | 'knock' | PassengerEvent;

export interface CarEvent {
  /** Segundos desde que arrancó el tramo. */
  at: number;
  kind: CarEventKind;
}

/** Margen al arrancar y antes de frenar en el que no empieza nada (s). */
const FIRST = 4;
const LAST = 8;

/** Los sucesos de un tramo de `seconds` segundos, en orden. `seed` es el del viaje. */
export function planCarEvents(
  seed: number,
  leg: number,
  seconds: number,
  phase: number,
): CarEvent[] {
  const rng = new Random(subSeed(seed, `car:${leg}`));
  const p = Math.max(0, Math.min(CAR_EVENTS.next.length - 1, phase));
  const end = Math.max(FIRST + 1, seconds - LAST);
  const out: CarEvent[] = [];
  const maybe = (kind: CarEventKind, chance: number, from: number, to: number): void => {
    const roll = rng.float();
    const at = rng.range(from, Math.max(from + 0.5, to));
    if (roll < chance) out.push({ at, kind });
  };
  // La próxima parada se anuncia cerca del final del tramo
  maybe('next', CAR_EVENTS.next[p] as number, end - 4, end);
  // Un solo aviso más por tramo, y que no pise al de la parada
  if (rng.float() < (CAR_EVENTS.strange[p] as number)) maybe('strange', 1, FIRST, end - 14);
  else maybe('service', CAR_EVENTS.service[p] as number, FIRST, end - 14);
  maybe('flicker', CAR_EVENTS.flicker[p] as number, FIRST, end);
  maybe('knock', CAR_EVENTS.knock[p] as number, FIRST, end);
  // Lo último, para no mover de sitio lo de arriba: antes del final, que dé tiempo a verlo
  maybe(rng.pick(PASSENGER_EVENTS), CAR_EVENTS.passenger[p] as number, FIRST, end - 6);
  return out.sort((a, b) => a.at - b.at);
}
