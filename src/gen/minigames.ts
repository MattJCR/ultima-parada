import { Random } from '../core/prng';

/**
 * Minipuzles sencillos (empalmar cables, encender un cuadro…) que abren taquillas y persianas.
 * Solo reglas, sin pantalla: la dibuja `ui/minigamePanel.ts`. Todos se manejan igual —hay unos
 * cuantos objetivos y se «pulsa» uno— así que sirven con ratón, teclado y mando, y en las pruebas
 * se resuelven solos con `hint()`.
 */

export const MINIGAME_KINDS = [
  'cables',
  'switches',
  'pipes',
  'tune',
  'lock',
  'sequence',
  'order',
  'tickets',
] as const;
export type MinigameKind = (typeof MINIGAME_KINDS)[number];

/** Resultado de una pulsación: avanza, falla o no hace nada. */
export type Press = 'ok' | 'wrong' | 'none';

interface Base {
  readonly solved: boolean;
  press(target: number): Press;
  /** Paso del tiempo (solo lo usan los que se mueven). */
  update(dt: number): void;
  /** Una pulsación que acerca a la solución, o `null` si ahora toca esperar. */
  hint(): number | null;
}

// --- Empalmar cables --------------------------------------------------------------------------

/** Objetivos 0..3: cabos de la izquierda (color = índice). 4..7: bornes de la derecha. */
export class Cables implements Base {
  readonly kind = 'cables';
  /** `right[borne]` = color de ese borne. */
  readonly right: number[];
  readonly linked = [false, false, false, false];
  selected = -1;

  constructor(rng: Random) {
    this.right = rng.shuffle([0, 1, 2, 3]);
    if (this.right.every((c, i) => c === i)) this.right.reverse(); // que no salga recto
  }

  get solved(): boolean {
    return this.linked.every(Boolean);
  }

  press(t: number): Press {
    if (t < 4) {
      if (this.linked[t]) return 'none';
      this.selected = t;
      return 'ok';
    }
    if (this.selected < 0) return 'none';
    const match = this.right[t - 4] === this.selected;
    if (match) this.linked[this.selected] = true;
    this.selected = -1;
    return match ? 'ok' : 'wrong';
  }

  update(): void {}

  hint(): number | null {
    if (this.selected >= 0) return 4 + this.right.indexOf(this.selected);
    return this.linked.indexOf(false);
  }
}

// --- Cuadro de luces --------------------------------------------------------------------------

/** 3×3: cada interruptor cambia su luz y las vecinas. Hay que encenderlas todas. */
export class Switches implements Base {
  readonly kind = 'switches';
  readonly lights = Array.from({ length: 9 }, () => true);
  /** Los interruptores que quedan por pulsar para resolverlo (el orden da igual). */
  private readonly pending: Set<number>;

  constructor(rng: Random) {
    const cells = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, rng.int(3, 5));
    for (const c of cells) this.toggle(c);
    this.pending = new Set(cells);
    if (this.solved) this.press(rng.int(0, 8));
  }

  private toggle(t: number): void {
    const [x, y] = [t % 3, Math.floor(t / 3)];
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [a, b] = [x + dx, y + dy];
      if (a >= 0 && a < 3 && b >= 0 && b < 3) this.lights[b * 3 + a] = !this.lights[b * 3 + a];
    }
  }

  get solved(): boolean {
    return this.lights.every(Boolean);
  }

  press(t: number): Press {
    this.toggle(t);
    if (!this.pending.delete(t)) this.pending.add(t);
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    return this.pending.values().next().value ?? null;
  }
}

// --- Tuberías ---------------------------------------------------------------------------------

export const PIPE_W = 4;
export const PIPE_H = 3;
/** Bocas de un tubo: bits N, E, S, O. */
const N = 1;
const E = 2;
const S = 4;
const W = 8;
const rotate = (mask: number): number => ((mask << 1) | (mask >> 3)) & 15;
const STRAIGHT = W | E;
const ELBOW = N | E;
const DIRS = [
  [N, 0, -1, S],
  [E, 1, 0, W],
  [S, 0, 1, N],
  [W, -1, 0, E],
] as const;

/** Girar piezas (objetivo = celda) hasta que el agua pase de la entrada (izq.) a la salida (dcha.). */
export class Pipes implements Base {
  readonly kind = 'pipes';
  /** Bocas abiertas de cada celda, tal como está girada. */
  readonly cells: number[];
  readonly inRow: number;
  readonly outRow: number;
  /** Celdas del camino y las bocas que tienen que tener. */
  private readonly path: [number, number][] = [];

  constructor(rng: Random) {
    this.inRow = rng.int(0, PIPE_H - 1);
    this.outRow = rng.int(0, PIPE_H - 1);
    const route = this.route(rng);
    this.cells = Array.from({ length: PIPE_W * PIPE_H }, () =>
      rng.chance(0.5) ? STRAIGHT : ELBOW,
    );
    let from = W;
    route.forEach((cell, n) => {
      const next = route[n + 1];
      const to = next === undefined ? E : this.direction(cell, next);
      const need = from | to;
      this.path.push([cell, need]);
      this.cells[cell] = need === (W | E) || need === (N | S) ? STRAIGHT : ELBOW;
      from = DIRS.find((d) => d[0] === to)![3];
    });
    // Girados al azar
    for (let i = 0; i < this.cells.length; i++)
      for (let k = rng.int(0, 3); k > 0; k--) this.cells[i] = rotate(this.cells[i]!);
    while (this.solved) this.press(route[0]!);
  }

  private direction(a: number, b: number): number {
    if (b === a + 1) return E;
    if (b === a - 1) return W;
    return b > a ? S : N;
  }

  /** Camino sin cruces desde la entrada hasta la salida, por las celdas. */
  private route(rng: Random): number[] {
    const goal = this.outRow * PIPE_W + PIPE_W - 1;
    const seen = new Set<number>();
    const walk = (cell: number): number[] | null => {
      if (cell === goal) return [cell];
      seen.add(cell);
      const [x, y] = [cell % PIPE_W, Math.floor(cell / PIPE_W)];
      for (const [, dx, dy] of rng.shuffle([...DIRS])) {
        const [a, b] = [x + dx, y + dy];
        const next = b * PIPE_W + a;
        if (a < 0 || a >= PIPE_W || b < 0 || b >= PIPE_H || seen.has(next)) continue;
        const rest = walk(next);
        if (rest) return [cell, ...rest];
      }
      return null;
    };
    return walk(this.inRow * PIPE_W)!;
  }

  /** Celdas a las que llega el agua. */
  wet(): Set<number> {
    const out = new Set<number>();
    const open = [this.inRow * PIPE_W];
    if (!(this.cells[open[0]!]! & W)) return out;
    while (open.length) {
      const cell = open.pop()!;
      if (out.has(cell)) continue;
      out.add(cell);
      const [x, y] = [cell % PIPE_W, Math.floor(cell / PIPE_W)];
      for (const [bit, dx, dy, back] of DIRS) {
        const [a, b] = [x + dx, y + dy];
        if (a < 0 || a >= PIPE_W || b < 0 || b >= PIPE_H) continue;
        const next = b * PIPE_W + a;
        if (this.cells[cell]! & bit && this.cells[next]! & back) open.push(next);
      }
    }
    return out;
  }

  get solved(): boolean {
    const goal = this.outRow * PIPE_W + PIPE_W - 1;
    return this.wet().has(goal) && (this.cells[goal]! & E) !== 0;
  }

  press(t: number): Press {
    this.cells[t] = rotate(this.cells[t]!);
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    return this.path.find(([cell, need]) => this.cells[cell] !== need)?.[0] ?? null;
  }
}

// --- Sintonizar la radio ----------------------------------------------------------------------

export const TUNE_FREQ = 8;
export const TUNE_AMP = 5;

/** Objetivos: 0/1 bajan/suben la frecuencia, 2/3 la amplitud. La onda debe calcar la de muestra. */
export class Tune implements Base {
  readonly kind = 'tune';
  readonly target: { freq: number; amp: number };
  freq: number;
  amp: number;

  constructor(rng: Random) {
    this.target = { freq: rng.int(1, TUNE_FREQ), amp: rng.int(1, TUNE_AMP) };
    this.freq = ((this.target.freq + rng.int(1, TUNE_FREQ - 2)) % TUNE_FREQ) + 1;
    this.amp = ((this.target.amp + rng.int(0, TUNE_AMP - 2)) % TUNE_AMP) + 1;
  }

  get solved(): boolean {
    return this.freq === this.target.freq && this.amp === this.target.amp;
  }

  press(t: number): Press {
    const step = t % 2 === 0 ? -1 : 1;
    const before = `${this.freq},${this.amp}`;
    if (t < 2) this.freq = Math.max(1, Math.min(TUNE_FREQ, this.freq + step));
    else this.amp = Math.max(1, Math.min(TUNE_AMP, this.amp + step));
    return before === `${this.freq},${this.amp}` ? 'none' : 'ok';
  }

  update(): void {}

  hint(): number | null {
    if (this.freq !== this.target.freq) return this.freq < this.target.freq ? 1 : 0;
    return this.amp < this.target.amp ? 3 : 2;
  }
}

// --- Cerradura de tres bombines ---------------------------------------------------------------

export const LOCK_PINS = 3;

/** Un marcador va y viene: hay que pulsar (objetivo 0) cuando está en la zona. Fallar retrocede. */
export class Lock implements Base {
  readonly kind = 'lock';
  readonly zones: { centre: number; width: number; speed: number }[];
  pin = 0;
  private t: number;

  constructor(rng: Random) {
    this.zones = [0.24, 0.2, 0.17].map((width, i) => ({
      centre: rng.range(width, 1 - width),
      width,
      speed: rng.range(0.55, 0.7) + i * 0.12,
    }));
    this.t = rng.range(0, 2);
  }

  /** Posición del marcador, 0..1. */
  get marker(): number {
    const u = this.t % 2;
    return u < 1 ? u : 2 - u;
  }

  get solved(): boolean {
    return this.pin >= LOCK_PINS;
  }

  press(): Press {
    const z = this.zones[this.pin];
    if (!z) return 'none';
    if (Math.abs(this.marker - z.centre) <= z.width / 2) {
      this.pin++;
      return 'ok';
    }
    this.pin = Math.max(0, this.pin - 1);
    return 'wrong';
  }

  update(dt: number): void {
    const z = this.zones[this.pin];
    if (z) this.t += dt * z.speed;
  }

  hint(): number | null {
    const z = this.zones[this.pin];
    return z && Math.abs(this.marker - z.centre) <= z.width / 3 ? 0 : null;
  }
}

// --- Botonera de secuencia --------------------------------------------------------------------

/** Segundos que dura cada paso de la muestra (encendido la mayor parte). */
export const SEQUENCE_STEP = 0.55;
const ROUNDS = [2, 3, 4];

/** Cuatro botones: se enciende una secuencia y hay que repetirla. Tres rondas, cada vez más larga. */
export class Sequence implements Base {
  readonly kind = 'sequence';
  readonly order: number[];
  round = 0;
  /** Cuántos se han repetido bien en esta ronda. */
  typed = 0;
  private showing = 0;

  constructor(rng: Random) {
    this.order = Array.from({ length: ROUNDS[ROUNDS.length - 1]! }, () => rng.int(0, 3));
  }

  get length(): number {
    return ROUNDS[Math.min(this.round, ROUNDS.length - 1)]!;
  }

  /** ¿Está enseñando la secuencia? Mientras tanto no se puede pulsar. */
  get playing(): boolean {
    return this.showing < (this.length + 1) * SEQUENCE_STEP;
  }

  /** Botón encendido ahora por la muestra, o -1. */
  get lit(): number {
    if (!this.playing) return -1;
    const step = this.showing / SEQUENCE_STEP - 1; // un paso en blanco antes de empezar
    return step >= 0 && step % 1 < 0.7 ? this.order[Math.floor(step)]! : -1;
  }

  get solved(): boolean {
    return this.round >= ROUNDS.length;
  }

  /** Vuelve a enseñar la ronda en curso (al reabrir el puzle). */
  replay(): void {
    this.typed = 0;
    this.showing = 0;
  }

  press(t: number): Press {
    if (this.playing || this.solved) return 'none';
    if (this.order[this.typed] !== t) {
      this.typed = 0;
      this.showing = 0;
      return 'wrong';
    }
    if (++this.typed === this.length) {
      this.round++;
      this.typed = 0;
      this.showing = 0;
    }
    return 'ok';
  }

  update(dt: number): void {
    this.showing += dt;
  }

  hint(): number | null {
    return this.playing ? null : this.order[this.typed]!;
  }
}

// --- Válvulas numeradas -----------------------------------------------------------------------

export const ORDER_COUNT = 10;

/** Diez válvulas numeradas y revueltas: hay que pulsarlas del 1 al 10. */
export class Order implements Base {
  readonly kind = 'order';
  /** `numbers[posición]` */
  readonly numbers: number[];
  next = 1;

  constructor(rng: Random) {
    this.numbers = rng.shuffle(Array.from({ length: ORDER_COUNT }, (_, i) => i + 1));
  }

  get solved(): boolean {
    return this.next > ORDER_COUNT;
  }

  press(t: number): Press {
    const n = this.numbers[t]!;
    if (n < this.next) return 'none';
    if (n !== this.next) {
      this.next = 1;
      return 'wrong';
    }
    this.next++;
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    return this.numbers.indexOf(this.next);
  }
}

// --- Clasificar billetes ----------------------------------------------------------------------

export const TICKET_COUNT = 7;

/** Salen billetes de uno en uno: cada uno va al cajón (objetivo 0..2) de su marca. */
export class Tickets implements Base {
  readonly kind = 'tickets';
  readonly queue: number[];
  done = 0;

  constructor(rng: Random) {
    this.queue = Array.from({ length: TICKET_COUNT }, () => rng.int(0, 2));
  }

  get solved(): boolean {
    return this.done >= TICKET_COUNT;
  }

  press(t: number): Press {
    if (this.solved) return 'none';
    if (this.queue[this.done] !== t) {
      this.done = 0;
      return 'wrong';
    }
    this.done++;
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    return this.queue[this.done] ?? null;
  }
}

export type Minigame = Cables | Switches | Pipes | Tune | Lock | Sequence | Order | Tickets;

const FACTORY: Record<MinigameKind, new (rng: Random) => Minigame> = {
  cables: Cables,
  switches: Switches,
  pipes: Pipes,
  tune: Tune,
  lock: Lock,
  sequence: Sequence,
  order: Order,
  tickets: Tickets,
};

export const createMinigame = (kind: MinigameKind, seed: number): Minigame =>
  new FACTORY[kind](new Random(seed));
