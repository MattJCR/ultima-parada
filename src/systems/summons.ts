import { SUMMONS } from '../core/tension';
import type { Random } from '../core/prng';
import type { StationId } from '../gen/types';

/**
 * «Si oye su nombre por megafonía, no acuda» (idea del usuario). De vez en cuando la megafonía
 * llama al jugador por su nombre para que acuda a una sala de la estación en la que está. Aquí solo
 * van las reglas: cuándo toca, a qué sala y si se ha acudido; lo que pasa después lo pone la Sombra.
 */

export interface CalledRoom {
  module: number;
  type: string;
  rect: { x0: number; x1: number; z0: number; z1: number };
  /** Suelo de la sala. */
  y: number;
}

/** `entered`: ha acudido a tiempo; `left`: sale de la sala donde le estaban esperando. */
export type SummonsEvent = 'entered' | 'left' | null;

/** Cuánto hay que meterse en la sala para dar por hecho que se ha acudido, y salirse para irse (m). */
const INSIDE = 0.4;
const OUTSIDE = 0.5;

export function inRoom(
  room: CalledRoom,
  at: { x: number; y: number; z: number },
  margin = INSIDE,
): boolean {
  const { x0, x1, z0, z1 } = room.rect;
  return (
    Math.abs(at.y - room.y) < 1.5 &&
    at.x > x0 + margin &&
    at.x < x1 - margin &&
    at.z > z0 + margin &&
    at.z < z1 - margin
  );
}

export class Summons {
  /** Segundos de juego hasta la siguiente llamada. */
  private next = 0;
  private pending: { station: StationId; room: CalledRoom; left: number } | null = null;
  private waiting: { station: StationId; room: CalledRoom } | null = null;

  constructor(private rng: Random) {
    this.reset();
  }

  /** Otra run: se vuelve a empezar. */
  reset(rng = this.rng): void {
    this.rng = rng;
    this.pending = null;
    this.waiting = null;
    this.next = this.rng.range(...SUMMONS.early);
  }

  /** La sala a la que se está llamando, si aún se puede acudir. */
  get called(): CalledRoom | null {
    return this.pending?.room ?? null;
  }

  /**
   * Cuenta atrás; `true` cuando toca llamar y se puede hablar. Con `active` a `false` (la Calma:
   * aún no hay nadie que acuda) ni se llama ni corre la cuenta, así que la primera llamada llega
   * `early` segundos después de que acabe.
   */
  due(dt: number, canSpeak: boolean, active = true): boolean {
    if (!active) return false;
    this.next -= dt;
    if (this.next > 0 || !canSpeak || this.pending || this.waiting) return false;
    this.next = this.rng.range(...SUMMONS.every);
    return true;
  }

  /** La sala de la llamada: una de las que tienen frase, y no en la que ya se está. */
  pick(
    rooms: readonly CalledRoom[],
    known: readonly string[],
    at: { x: number; y: number; z: number },
  ): CalledRoom | null {
    const fit = rooms.filter((r) => known.includes(r.type) && !inRoom(r, at, -OUTSIDE));
    return fit.length ? this.rng.pick(fit) : null;
  }

  call(station: StationId, room: CalledRoom): void {
    this.pending = { station, room, left: SUMMONS.answer };
  }

  /** Acudió, pero ella ya andaba por ahí: le esperará a la salida. */
  awaitExit(station: StationId, room: CalledRoom): void {
    this.waiting = { station, room };
  }

  update(dt: number, station: StationId, at: { x: number; y: number; z: number }): SummonsEvent {
    const p = this.pending;
    // Quien se ha ido a otra estación ya no tiene a quién acudir (y la llamada no se queda a medias
    // retrasando la siguiente)
    if (p && p.station !== station) this.pending = null;
    else if (p) {
      p.left -= dt;
      if (p.station === station && inRoom(p.room, at)) {
        this.pending = null;
        return 'entered';
      }
      if (p.left <= 0) this.pending = null;
    }
    const w = this.waiting;
    if (w && (w.station !== station || !inRoom(w.room, at, -OUTSIDE))) {
      this.waiting = null;
      // Si se ha ido en tren o por la escalera, se ha librado
      if (w.station === station) return 'left';
    }
    return null;
  }
}
