import { Random, subSeed } from '../core/prng';

/**
 * Puzles resolubles con reglas, no con texto. De momento uno: el cuadro de mandos de las
 * cocheras (Nivel -4, GDD: "Mecánico — girar manivelas para alinear compuertas").
 *
 * El panel tiene `gates` compuertas con `positions` posiciones cada una (0 = alineada) y una
 * manivela por compuerta. Cada giro de manivela mueve una posición **dos** compuertas a la vez
 * (la suya y otra), así que hay que deducir el orden probando. El estado inicial depende solo
 * de `worldSeed`: es el mismo en cada run, para que lo aprendido (la secuencia) se conserve
 * entre runs, como el resto del conocimiento del juego.
 */

export const DEPOT_PUZZLE = 'depot_panel';
export const GATES = 4;
export const POSITIONS = 5;

/** Giros mínimos de la solución que se permiten al elegir el estado inicial (ni trivial ni tedioso). */
const MIN_TURNS = 5;
const MAX_TURNS = 8;

export interface PanelPuzzle {
  /** `moves[manivela][compuerta]`: cuántas posiciones avanza cada compuerta con un giro. */
  moves: number[][];
  /** Estado inicial de cada run: posición de cada compuerta. */
  start: number[];
  /** Giros de la solución más corta desde `start`. */
  minTurns: number;
}

export const solvedState = (): number[] => new Array<number>(GATES).fill(0);

export function isAligned(state: readonly number[]): boolean {
  return state.every((p) => p === 0);
}

/** Un giro de manivela: devuelve el estado nuevo (no modifica el original). */
export function turnCrank(moves: number[][], state: readonly number[], crank: number): number[] {
  const row = moves[crank] as number[];
  return state.map((p, g) => (p + (row[g] as number)) % POSITIONS);
}

const keyOf = (s: readonly number[]): string => s.join(',');

/** Distancia (en giros) de cada estado alcanzable a la solución, por búsqueda hacia atrás. */
function turnsToSolve(moves: number[][]): Map<string, { state: number[]; turns: number }> {
  const dist = new Map<string, { state: number[]; turns: number }>();
  const start = solvedState();
  dist.set(keyOf(start), { state: start, turns: 0 });
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const t = queue[head] as number[];
    const turns = (dist.get(keyOf(t)) as { turns: number }).turns;
    for (let c = 0; c < moves.length; c++) {
      const row = moves[c] as number[];
      // Predecesor: el estado desde el que un giro de `c` llega a `t`
      const s = t.map((p, g) => (p - (row[g] as number) + POSITIONS * 4) % POSITIONS);
      if (dist.has(keyOf(s))) continue;
      dist.set(keyOf(s), { state: s, turns: turns + 1 });
      queue.push(s);
    }
  }
  return dist;
}

/** Secuencia de manivelas más corta que lleva `from` a la alineación (vacía si ya lo está). */
export function solveSequence(moves: number[][], from: readonly number[]): number[] | null {
  const seen = new Set([keyOf(from)]);
  let frontier: { state: number[]; path: number[] }[] = [{ state: [...from], path: [] }];
  while (frontier.length) {
    const next: typeof frontier = [];
    for (const { state, path } of frontier) {
      if (isAligned(state)) return path;
      for (let c = 0; c < moves.length; c++) {
        const s = turnCrank(moves, state, c);
        if (seen.has(keyOf(s))) continue;
        seen.add(keyOf(s));
        next.push({ state: s, path: [...path, c] });
      }
    }
    frontier = next;
  }
  return null;
}

/** El puzle de las cocheras de un mundo. Determinista según `worldSeed`. */
export function planDepotPuzzle(worldSeed: number): PanelPuzzle {
  const rng = new Random(subSeed(worldSeed, 'puzzle:depot'));
  // La manivela i mueve +1 la compuerta i y ±1 la siguiente (el signo lo decide el mundo)
  const moves = Array.from({ length: GATES }, (_, i) => {
    const row = new Array<number>(GATES).fill(0);
    row[i] = 1;
    row[(i + 1) % GATES] = rng.pick([1, POSITIONS - 1]);
    return row;
  });
  const candidates = [...turnsToSolve(moves).values()]
    .filter((c) => c.turns >= MIN_TURNS && c.turns <= MAX_TURNS)
    .sort((a, b) => keyOf(a.state).localeCompare(keyOf(b.state))); // orden estable
  const chosen = rng.pick(candidates);
  return { moves, start: chosen.state, minTurns: chosen.turns };
}
