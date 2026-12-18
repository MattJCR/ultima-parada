import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { runSeed } from '../src/core/prng';
import { CELL, cellKey } from '../src/gen/geometry';
import { instanceGeometry } from '../src/gen/layout';
import { FUSE_LEVEL, FUSES_NEEDED, FUSES_PER_RUN, planFuses } from '../src/gen/consumables';
import { reachableFrom } from '../src/gen/graph';

describe('fusibles por run', () => {
  it('hay fusibles de sobra, todos en el Nivel -3, alcanzables y en celdas de suelo', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const net = generateWorld(seed).network;
      for (const run of [1, 2, 3]) {
        const fuses = planFuses(net, runSeed(seed, run));
        expect(fuses).toHaveLength(FUSES_PER_RUN);
        expect(FUSES_PER_RUN).toBeGreaterThanOrEqual(FUSES_NEEDED);
        expect(new Set(fuses.map((f) => f.id)).size).toBe(fuses.length);

        // El nivel entero es alcanzable por línea desde cualquiera de sus estaciones
        const level3 = net.stations.filter((s) => s.level === FUSE_LEVEL);
        const reach = reachableFrom(net, (level3[0] as { id: string }).id, () => true);
        const cellsUsed = new Set<string>();
        for (const f of fuses) {
          const st = net.stations.find((s) => s.id === f.station);
          expect(st?.level).toBe(FUSE_LEVEL);
          expect(reach.has(f.station)).toBe(true);
          // La posición está dentro de una celda de un módulo que no es andén ni enlace vertical
          const i = Math.floor(f.x / CELL);
          const j = Math.floor(f.z / CELL);
          const inCell = st!.modules.some((m) => {
            const g = instanceGeometry(m)!;
            return (
              g.def.category !== 'platform' &&
              g.def.category !== 'vertical' &&
              g.cells.some(([ci, cj]) => ci === i && cj === j)
            );
          });
          expect(inCell).toBe(true);
          const k = `${f.station}:${cellKey(i, j)}`;
          expect(cellsUsed.has(k)).toBe(false);
          cellsUsed.add(k);
        }
      }
    }
  });

  it('es determinista y cambia con la run', () => {
    const net = generateWorld(42).network;
    const a = planFuses(net, runSeed(42, 1));
    expect(planFuses(net, runSeed(42, 1))).toEqual(a);
    expect(planFuses(net, runSeed(42, 2))).not.toEqual(a);
  });
});
