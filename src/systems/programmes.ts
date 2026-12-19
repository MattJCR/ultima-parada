/**
 * Por dónde va cada programa largo en la run. Sin sonido ni gráficos: se oye línea a línea
 * mientras se esté cerca; al alejarse se corta y, al volver (a esa radio o a otra del nivel), se
 * repite la línea que se había quedado a medias. Se olvida todo al acabar la run.
 */

import type { SaveData } from '../gen/types';

export type ProgrammeStep =
  /** Toca decir esta línea (llamar a `hold` con lo que dura). */
  | { kind: 'line'; index: number }
  /** Se ha oído entero. */
  | { kind: 'done' }
  /** Se ha dejado de oír a medias: callar. */
  | { kind: 'cut' }
  | null;

/** Silencio entre una línea y la siguiente (s). */
export const PROGRAMME_PAUSE = 0.7;
/** Lo que tarda en empezar (o en retomarse) al llegar (s). */
export const PROGRAMME_LEAD = 1.5;

export class Programmes {
  /** Nivel → siguiente línea por decir. */
  private readonly next = new Map<number, number>();
  private readonly done = new Set<number>();
  private playing: number | null = null;
  private wait = 0;

  reset(): void {
    this.next.clear();
    this.done.clear();
    this.playing = null;
    this.wait = 0;
  }

  /** Se corta sin más (se cambia de sitio): la línea a medias se volverá a decir. */
  interrupt(): boolean {
    if (this.playing === null) return false;
    const at = this.next.get(this.playing) ?? 0;
    this.next.set(this.playing, Math.max(0, at - 1));
    this.playing = null;
    return true;
  }

  /** ¿Se ha oído entero en esta run? */
  heard(level: number): boolean {
    return this.done.has(level);
  }

  /** La línea que se está diciendo (para lo que enseña la tele), o `null`. */
  current(level: number): number | null {
    const next = this.next.get(level) ?? 0;
    return this.playing === level && next > 0 ? next - 1 : null;
  }

  /** ¿Está sonando ahora? */
  get active(): boolean {
    return this.playing !== null;
  }

  /** Cuánto dura la línea que acaba de empezar. */
  hold(seconds: number): void {
    this.wait = seconds + PROGRAMME_PAUSE;
  }

  /**
   * `level`: el programa que se puede oír aquí (`null` si ninguno); `audible`: si el aparato está
   * encendido y el jugador lo bastante cerca; `length`: cuántas líneas tiene.
   */
  update(dt: number, level: number | null, audible: boolean, length: number): ProgrammeStep {
    const here = level !== null && audible && !this.done.has(level) ? level : null;
    if (this.playing !== null && this.playing !== here) {
      this.interrupt();
      return { kind: 'cut' };
    }
    if (here === null) return null;
    if (this.playing === null) {
      this.playing = here;
      this.wait = PROGRAMME_LEAD;
    }
    this.wait -= dt;
    if (this.wait > 0) return null;
    const index = this.next.get(here) ?? 0;
    if (index >= length) {
      this.done.add(here);
      this.playing = null;
      return { kind: 'done' };
    }
    this.next.set(here, index + 1);
    // Hasta saber cuánto dura el clip no se pasa a la siguiente
    this.wait = 60;
    return { kind: 'line', index };
  }
}

/** Lo que se anota de la radio y solo vale para la run en que se oyó: la llave y las luces. */
const RUN_HINTS: ReadonlySet<string> = new Set(['lore:programme:1', 'lore:programme:3']);

/** Al empezar otra run, fuera del diario: ya no dice la verdad. `true` si había algo. */
export function forgetRunHints(save: SaveData): boolean {
  const before = save.journal.length;
  save.journal = save.journal.filter((e) => !RUN_HINTS.has(e.id));
  return save.journal.length < before;
}
