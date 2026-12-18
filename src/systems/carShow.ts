/**
 * Pone en escena los sucesos del vagón (`carEvents`): lleva el reloj del tramo, hace parpadear los
 * tubos y pide a quien lo usa que suene lo que toque.
 */
import { Random, subSeed } from '../core/prng';
import type { CarGeometry } from '../world/trainCarGeometry';
import type { Vec3 } from '../world/stationGeometry';
import { planCarEvents, type CarEvent, type PassengerEvent } from './carEvents';

const FLICKER_SECONDS = 1.3;

export interface CarShowDeps {
  lights: { killFraction(fraction: number): void; restoreAll(): void };
  /** Ha terminado un apagón: hay que volver a aplicar lo que hubiera. */
  relight(): void;
  announce(kind: 'next' | 'service' | 'strange'): void;
  knock(at: Vec3): void;
  /** Un rastro de pasajero. */
  haunt(kind: PassengerEvent): void;
}

export interface CarShow {
  /** Empieza un tramo de `seconds` segundos de marcha. */
  startLeg(leg: number, seconds: number, phase: number): void;
  update(dt: number): void;
  /** Quita todo (al bajar del tren). */
  clear(): void;
  /** Lo que queda por pasar en este tramo (para depuración). */
  readonly pending: readonly CarEvent[];
  /** Depuración: hace pasar algo ya. */
  trigger(kind: CarEvent['kind']): void;
}

export function createCarShow(deps: CarShowDeps, geometry: CarGeometry, seed: number): CarShow {
  const rng = new Random(subSeed(seed, 'car:show'));
  let events: CarEvent[] = [];
  let clock = 0;
  let flicker = 0;
  let nextToggle = 0;
  let dark = false;

  const run = (kind: CarEvent['kind']): void => {
    if (kind === 'next' || kind === 'service' || kind === 'strange') deps.announce(kind);
    else if (kind === 'phone' || kind === 'luggage' || kind === 'handprint' || kind === 'breath')
      deps.haunt(kind);
    else if (kind === 'flicker') {
      flicker = FLICKER_SECONDS;
      nextToggle = 0;
    } else {
      const mine = geometry.layout[geometry.index] as { z: number; length: number };
      deps.knock({
        x: rng.chance(0.5) ? -1.4 : 1.4,
        y: 1.3,
        z: mine.z + rng.range(-0.4, 0.4) * mine.length,
      });
    }
  };

  return {
    get pending() {
      return events;
    },
    trigger: run,
    startLeg(leg, seconds, phase) {
      events = planCarEvents(seed, leg, seconds, phase);
      clock = 0;
    },
    update(dt) {
      clock += dt;
      while (events.length && (events[0] as CarEvent).at <= clock) {
        const next = events.shift() as CarEvent;
        run(next.kind);
      }
      if (flicker > 0) {
        flicker -= dt;
        nextToggle -= dt;
        if (flicker <= 0) {
          dark = false;
          deps.lights.restoreAll();
          deps.relight();
        } else if (nextToggle <= 0) {
          dark = !dark;
          if (dark) deps.lights.killFraction(0.9);
          else deps.lights.restoreAll();
          nextToggle = rng.range(0.05, 0.22);
        }
      }
    },
    clear() {
      events = [];
      flicker = 0;
    },
  };
}
