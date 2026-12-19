import { describe, expect, it } from 'vitest';
import { MAX_MARKS, advanceLore, planBench } from '../src/gen/bench';
import { BENCH_LORE, getLore, loreOfLevel } from '../src/gen/lore';
import { wakeVariant } from '../src/systems/cinematics';

describe('el banco entre runs', () => {
  it('la primera run solo tiene la hoja de Marta y cada run añade una raya', () => {
    expect(planBench(1).marks).toBe(0);
    expect(planBench(1).items).toMatchObject([{ kind: 'lore', lore: 'bench-m1' }]);
    for (let run = 2; run < 200; run++)
      expect(planBench(run).marks).toBe(Math.min(MAX_MARKS, run - 1));
  });

  it('lo que aparece se queda y todos sus textos existen', () => {
    for (let run = 1; run < 30; run++) {
      const now = planBench(run).items;
      const next = planBench(run + 1).items;
      for (const item of now) expect(next).toContain(item);
      for (const item of now) if (item.kind === 'lore') expect(getLore(item.lore)).toBeDefined();
    }
    const placed = planBench(99).items.flatMap((i) => (i.kind === 'lore' ? [i.lore] : []));
    expect(placed.sort()).toEqual(BENCH_LORE.map((l) => l.id).sort());
  });

  it('cada run deja algo sin leer junto al banco mientras quede', () => {
    const read: string[] = [];
    let levels = 0;
    for (let run = 1; run < 100; run++) {
      const id = advanceLore(run * 977, read, new Set());
      if (id === null) break;
      expect(read).not.toContain(`lore:${id}`);
      // Primero lo de arriba
      expect(getLore(id)!.level).toBeGreaterThanOrEqual(levels);
      levels = getLore(id)!.level;
      read.push(`lore:${id}`);
    }
    expect(read).toHaveLength(
      [1, 2, 3, 4, 5].flatMap((l) => [...loreOfLevel(l, 'note'), ...loreOfLevel(l, 'object')])
        .length,
    );
    const first = advanceLore(1, [], new Set())!;
    expect(advanceLore(1, [], new Set([first]))).not.toBe(first);
  });

  it('el despertar va cambiando y siempre dice algo desde la segunda run', () => {
    expect(wakeVariant(1)).toMatchObject({ mirror: false, sound: null });
    expect(wakeVariant(1).line).toContain('banco');
    for (let run = 2; run < 60; run++) {
      expect(wakeVariant(run).line).not.toBe('');
      expect(wakeVariant(run).line).not.toBe(wakeVariant(run + 1).line);
    }
    expect(new Set([2, 3, 4, 5, 6].map((r) => wakeVariant(r).mirror)).size).toBe(2);
  });
});
