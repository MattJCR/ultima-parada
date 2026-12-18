import { Random, subSeed } from '../core/prng';
import { ANNOUNCE } from '../core/tension';
import type { TrainPlanner } from '../gen/trains';
import type { Station, StationId } from '../gen/types';

/** Cuántas frases recientes se evitan. */
const RECENT = 14;

/**
 * Cuándo suena la megafonía (GDD: anuncios en las estaciones; la Calma es silenciosa y luego se
 * vuelve más frecuente). Solo lleva la cuenta atrás; qué se dice lo compone `gen/announcements.ts`.
 * El contenido de cada anuncio sale de la semilla de la run y del número de anuncio, no del reloj
 * de pared, así que una misma run dice las mismas cosas en el mismo orden.
 */
export class Announcer {
  private seed = 0;
  private timer: number | null = null;
  private count = 0;
  private rng = new Random(0);
  /** Las últimas frases dichas, para no repetirlas. */
  private heard: string[] = [];

  /** Empieza una run: borra la cuenta atrás y reinicia la secuencia. */
  reset(runSeed: number): void {
    this.seed = runSeed;
    this.rng = new Random(subSeed(runSeed, 'pa:schedule'));
    this.timer = null;
    this.count = 0;
    this.heard = [];
  }

  get recent(): readonly string[] {
    return this.heard;
  }

  remember(key: string): void {
    this.heard = [...this.heard, key].slice(-RECENT);
  }

  private arm(phase: number): void {
    const every = ANNOUNCE.every[phase];
    this.timer = every ? this.rng.range(every[0], every[1]) : null;
  }

  /**
   * Avanza `dt` s. Devuelve `true` cuando toca un anuncio. `quiet`: no se puede anunciar ahora
   * (en el tren, con otro sonando…); la cuenta atrás espera.
   */
  tick(dt: number, phase: number, quiet: boolean): boolean {
    const every = ANNOUNCE.every[phase];
    if (!every) {
      this.timer = null; // Calma: en silencio, y al entrar en una fase con megafonía se arma de nuevo
      return false;
    }
    if (this.timer === null) this.arm(phase);
    if (quiet || this.timer === null) return false;
    this.timer -= dt;
    if (this.timer > 0) return false;
    this.arm(phase);
    return true;
  }

  /** Generador del siguiente anuncio (uno distinto por número de anuncio). */
  nextRng(): Random {
    return new Random(subSeed(this.seed, `pa:${this.count++}`));
  }
}

/** Próximo tren que llega a un andén de `station` desde `elapsed` (s de run) y adónde va al final. */
export function nextTrainAt(
  planner: TrainPlanner,
  runSeed: number,
  station: Station,
  elapsed: number,
): { line: string; destination: StationId } | null {
  let best: { time: number; line: string; destination: StationId } | null = null;
  for (const platform of station.platforms) {
    const arrival = planner.arrivals(runSeed, platform).find((a) => a.time >= elapsed);
    const last = arrival?.legs[arrival.legs.length - 1];
    if (arrival && last && (!best || arrival.time < best.time)) {
      best = { time: arrival.time, line: arrival.line, destination: last.to };
    }
  }
  return best && { line: best.line, destination: best.destination };
}
