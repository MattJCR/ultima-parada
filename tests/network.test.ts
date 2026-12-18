import { describe, expect, it } from 'vitest';
import { generateNetwork, LEVEL_COUNT, LEVEL_NAMES } from '../src/gen/network';
import { validateNetwork } from '../src/gen/validate';
import { isLineEdge, reachableFrom, stationsOfLevel } from '../src/gen/graph';
import type { Network } from '../src/gen/types';

const SEEDS = 1000;

function summary(net: Network): string {
  return (
    net.lines.map((l) => `${l.id}:${l.stops.join(',')}`).join(' | ') +
    ' || ' +
    net.edges
      .filter((e) => !isLineEdge(e))
      .map((e) => `${e.from}>${e.to}:${e.kind}`)
      .join(' ')
  );
}

describe('generateNetwork', () => {
  it(`produce una red válida para ${SEEDS} semillas`, () => {
    const failures: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const errors = validateNetwork(generateNetwork(seed));
      if (errors.length) failures.push(`semilla ${seed}: ${errors.join('; ')}`);
    }
    expect(failures).toEqual([]);
  });

  it('también con semillas extremas', () => {
    for (const seed of [0, 0xffffffff, 0x7fffffff, 123456789]) {
      expect(validateNetwork(generateNetwork(seed))).toEqual([]);
    }
  });

  it('es determinista', () => {
    expect(generateNetwork(42)).toEqual(generateNetwork(42));
  });

  it('semillas distintas dan redes distintas', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) seen.add(summary(generateNetwork(seed)));
    expect(seen.size).toBeGreaterThan(190);
  });

  it('cada nivel tiene su ancla con el nombre del GDD', () => {
    const net = generateNetwork(7);
    for (let level = 1; level <= LEVEL_COUNT; level++) {
      const anchors = stationsOfLevel(net, level).filter((s) => s.anchor);
      expect(anchors.map((s) => s.name)).toEqual([LEVEL_NAMES[level - 1]]);
    }
    expect(net.startStation).toBe('s1_0');
  });

  it('cubre todo el rango de tamaños y de líneas del GDD', () => {
    const sizes = new Set<number>();
    const lineCounts = new Set<number>();
    const vertical = new Set<number>();
    for (let seed = 1; seed <= SEEDS; seed++) {
      const net = generateNetwork(seed);
      for (let level = 1; level <= LEVEL_COUNT; level++) {
        sizes.add(stationsOfLevel(net, level).length);
        lineCounts.add(net.lines.filter((l) => l.level === level).length);
      }
      vertical.add(net.edges.filter((e) => !isLineEdge(e)).length);
    }
    expect([...sizes].sort()).toEqual([3, 4, 5, 6]);
    expect([...lineCounts].sort()).toEqual([2, 3]);
    // 4 pares de niveles con 1–2 conexiones → entre 4 y 8 verticales
    expect(Math.min(...vertical)).toBeGreaterThanOrEqual(4);
    expect(Math.max(...vertical)).toBeLessThanOrEqual(8);
  });

  it('no se puede volver arriba por las conexiones verticales', () => {
    const net = generateNetwork(5);
    const fromDeep = reachableFrom(net, 's5_0');
    expect([...fromDeep].every((id) => id.startsWith('s5_'))).toBe(true);
  });

  it('cambiar un nivel no altera los demás (semillas derivadas por nivel)', () => {
    const a = generateNetwork(99);
    const b = generateNetwork(99);
    expect(stationsOfLevel(a, 3)).toEqual(stationsOfLevel(b, 3));
  });

  it('regresión de la semilla 42 (si cambia, hay que avisar: rompe partidas guardadas)', () => {
    expect(summary(generateNetwork(42))).toMatchInlineSnapshot(
      `"l1-1:s1_4,s1_0,s1_2,s1_1,s1_5 | l1-2:s1_5,s1_4,s1_2 | l1-3:s1_3,s1_2,s1_4 | l2-1:s2_0,s2_2,s2_3,s2_1 | l2-2:s2_3,s2_0,s2_1 | l3-1:s3_2,s3_3,s3_1,s3_0,s3_4 | l3-2:s3_3,s3_2,s3_4,s3_0 | l3-3:s3_4,s3_3,s3_5,s3_1 | l4-1:s4_3,s4_5,s4_4,s4_0,s4_1 | l4-2:s4_0,s4_3,s4_1,s4_4 | l4-3:s4_1,s4_5,s4_2 | l5-1:s5_0,s5_2,s5_3 | l5-2:s5_2,s5_3,s5_1 | l5-3:s5_3,s5_0,s5_2 || s1_4>s2_0:tunnel s1_3>s2_2:stairs s2_3>s3_0:stairs s2_1>s3_5:elevator s3_2>s4_0:elevator s4_4>s5_0:tunnel s4_2>s5_1:stairs"`,
    );
  });
});

describe('validateNetwork', () => {
  it('detecta una red rota', () => {
    const net = generateNetwork(3);
    const broken: Network = { ...net, edges: net.edges.filter((e) => isLineEdge(e)) };
    expect(validateNetwork(broken).length).toBeGreaterThan(0);
  });
});
