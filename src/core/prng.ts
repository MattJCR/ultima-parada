/**
 * PRNG determinista. Todo el código de generación debe usar esto, nunca Math.random()
 * (regla del GDD; ESLint lo impide). Permite reproducir errores y compartir semillas.
 */

export type Rng = () => number; // devuelve [0, 1)

/** mulberry32: PRNG de 32 bits, rápido y suficiente para el juego. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mezcla de enteros de 32 bits (estilo murmur3 finalizer). */
function mix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** hash(a, b, ...) → uint32. Orden relevante. */
export function hashSeed(...values: number[]): number {
  let h = 0x9e3779b9;
  for (const v of values) h = mix(h ^ mix((v | 0) + 0x7f4a7c15));
  return h >>> 0;
}

/** runSeed = hash(worldSeed, numeroDeRun) */
export function runSeed(worldSeed: number, runNumber: number): number {
  return hashSeed(worldSeed, runNumber);
}

/** Deriva una semilla para un subsistema concreto (p. ej. 'trenes') sin consumir el RNG principal. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return mix(h >>> 0);
}

export function subSeed(seed: number, label: string): number {
  return hashSeed(seed, hashString(label));
}

/** Utilidades sobre un Rng. */
export class Random {
  private readonly next: Rng;
  constructor(public readonly seed: number) {
    this.next = mulberry32(seed);
  }
  float(): number {
    return this.next();
  }
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
  /** Entero en [min, max] (ambos incluidos). */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('pick() sobre lista vacía');
    return items[Math.floor(this.next() * items.length)] as T;
  }
  /** Elección ponderada: weights[i] es el peso de items[i]. */
  weighted<T>(items: readonly T[], weights: readonly number[]): T {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i] ?? 0;
      if (r < 0) return items[i] as T;
    }
    return items[items.length - 1] as T;
  }
  /** Fisher-Yates; devuelve una copia. */
  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j] as T, out[i] as T];
    }
    return out;
  }
  /** Nuevo Random independiente derivado de esta semilla y una etiqueta. */
  fork(label: string): Random {
    return new Random(subSeed(this.seed, label));
  }
}
