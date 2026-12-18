import { describe, expect, it } from 'vitest';
import { Random, hashSeed, hashString, mulberry32, runSeed, subSeed } from '../src/core/prng';

describe('mulberry32', () => {
  it('es determinista: misma semilla → misma secuencia', () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 1000; i++) expect(a()).toBe(b());
  });

  it('semillas distintas → secuencias distintas', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    const same = Array.from({ length: 20 }, () => a() === b()).filter(Boolean).length;
    expect(same).toBeLessThan(2);
  });

  it('devuelve valores en [0, 1)', () => {
    const r = mulberry32(99);
    for (let i = 0; i < 10000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('secuencia fija para la semilla 42 (regresión: no cambiar sin migrar partidas)', () => {
    const r = mulberry32(42);
    expect([r(), r(), r()].map((v) => v.toFixed(6))).toMatchInlineSnapshot(`
      [
        "0.601104",
        "0.448291",
        "0.852466",
      ]
    `);
  });

  it('distribución aproximadamente uniforme', () => {
    const r = mulberry32(7);
    const buckets = new Array(10).fill(0) as number[];
    const n = 100000;
    for (let i = 0; i < n; i++) buckets[Math.floor(r() * 10)]!++;
    for (const b of buckets) expect(Math.abs(b / n - 0.1)).toBeLessThan(0.01);
  });
});

describe('semillas derivadas', () => {
  it('runSeed depende de worldSeed y número de run, y es estable', () => {
    expect(runSeed(1, 1)).toBe(runSeed(1, 1));
    expect(runSeed(1, 1)).not.toBe(runSeed(1, 2));
    expect(runSeed(1, 1)).not.toBe(runSeed(2, 1));
  });

  it('hashSeed distingue el orden de los argumentos', () => {
    expect(hashSeed(1, 2)).not.toBe(hashSeed(2, 1));
  });

  it('runSeed no colisiona en 10.000 runs seguidas', () => {
    const seen = new Set<number>();
    for (let i = 1; i <= 10000; i++) seen.add(runSeed(777, i));
    expect(seen.size).toBe(10000);
  });

  it('subSeed y hashString son estables', () => {
    expect(hashString('trenes')).toBe(hashString('trenes'));
    expect(subSeed(5, 'trenes')).not.toBe(subSeed(5, 'anomalias'));
  });
});

describe('Random', () => {
  it('int() respeta los límites incluidos', () => {
    const r = new Random(3);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) seen.add(r.int(2, 5));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });

  it('shuffle conserva los elementos y no muta la entrada', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = new Random(9).shuffle(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort()).toEqual(input);
  });

  it('weighted() nunca elige un peso 0', () => {
    const r = new Random(11);
    for (let i = 0; i < 1000; i++) expect(r.weighted(['a', 'b'], [0, 1])).toBe('b');
  });

  it('fork() es determinista e independiente del consumo del padre', () => {
    const a = new Random(100);
    const b = new Random(100);
    a.float();
    a.float();
    expect(a.fork('x').float()).toBe(b.fork('x').float());
  });

  it('pick() sobre lista vacía lanza error', () => {
    expect(() => new Random(1).pick([])).toThrow();
  });
});
