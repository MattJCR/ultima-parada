import { describe, expect, it } from 'vitest';
import {
  GATES,
  POSITIONS,
  isAligned,
  planDepotPuzzle,
  solveSequence,
  solvedState,
  turnCrank,
} from '../src/gen/puzzles';

describe('puzle de las cocheras', () => {
  it('en 1.000 mundos tiene solución de 5 a 8 giros y no empieza resuelto', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const p = planDepotPuzzle(seed);
      expect(p.start).toHaveLength(GATES);
      expect(p.start.every((v) => Number.isInteger(v) && v >= 0 && v < POSITIONS)).toBe(true);
      expect(isAligned(p.start), `semilla ${seed}`).toBe(false);
      expect(p.minTurns).toBeGreaterThanOrEqual(5);
      expect(p.minTurns).toBeLessThanOrEqual(8);
      // La secuencia más corta que encuentra el solucionador coincide y de verdad alinea
      const seq = solveSequence(p.moves, p.start);
      expect(seq, `semilla ${seed}`).not.toBeNull();
      expect(seq).toHaveLength(p.minTurns);
      let state = p.start;
      for (const c of seq!) state = turnCrank(p.moves, state, c);
      expect(isAligned(state)).toBe(true);
    }
  });

  it('es determinista, y los mundos no siempre comparten el mismo estado', () => {
    expect(planDepotPuzzle(42)).toEqual(planDepotPuzzle(42));
    const starts = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) starts.add(planDepotPuzzle(seed).start.join());
    expect(starts.size).toBeGreaterThan(3);
  });

  it('cada manivela mueve dos compuertas y volver a la posición inicial lleva una vuelta entera', () => {
    const p = planDepotPuzzle(7);
    for (let c = 0; c < GATES; c++) {
      const once = turnCrank(p.moves, solvedState(), c);
      expect(once.filter((v) => v !== 0)).toHaveLength(2);
      let s = solvedState();
      for (let i = 0; i < POSITIONS; i++) s = turnCrank(p.moves, s, c);
      expect(s).toEqual(solvedState());
    }
  });

  it('no modifica el estado que recibe', () => {
    const p = planDepotPuzzle(3);
    const before = [...p.start];
    turnCrank(p.moves, p.start, 0);
    expect(p.start).toEqual(before);
  });
});
