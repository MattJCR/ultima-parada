import { describe, expect, it } from 'vitest';
import { getDef } from '../src/gen/modules';
import { furnishRoom, SERVICE } from '../src/world/roomFurniture';

const RADIUS = 0.3;
const STEP = 0.1;
const CELL = 3;

/**
 * ¿Se llega andando desde la puerta hasta detrás del mostrador, sin atravesar muebles? `gate`: con la
 * puertecilla cerrada o abierta; `radius`: con uno pequeño se buscan rendijas en la línea.
 */
function staffSide(
  type: string,
  door: 0 | 1 | 2 | 3,
  seed: number,
  gate: 'open' | 'closed',
  radius = RADIUS,
) {
  const def = getDef(type);
  const w = Math.max(...def.cells.map((c) => c[0])) + 1;
  const d = Math.max(...def.cells.map((c) => c[1])) + 1;
  // La puerta al sur del módulo (z = 0), girada `door` veces
  const [sx, sz] = door % 2 === 0 ? [w * CELL, d * CELL] : [d * CELL, w * CELL];
  const [nx, nz] = (
    [
      [0, -1],
      [-1, 0],
      [0, 1],
      [1, 0],
    ] as const
  )[door];
  const rect = { x0: 0, x1: sx, z0: 0, z1: sz };
  const at = { x: sx / 2 + (nx * sx) / 2, z: sz / 2 + (nz * sz) / 2, nx, nz };
  const furniture = furnishRoom(type, `s:${seed}`, { rect, door: at, y: 0 });
  const solids = [...furniture.solids, ...(furniture.door?.[gate] ?? [])];
  const free = (x: number, z: number): boolean =>
    x > 0.15 + radius &&
    x < sx - 0.15 - radius &&
    z > 0.15 + radius &&
    z < sz - 0.15 - radius &&
    !solids.some((b) => {
      const dx = Math.max(Math.abs(x - b.x) - b.sx / 2, 0);
      const dz = Math.max(Math.abs(z - b.z) - b.sz / 2, 0);
      return dx * dx + dz * dz < radius * radius;
    });
  const seen = new Set<string>();
  const queue = [[Math.round((at.x - nx * 0.8) / STEP), Math.round((at.z - nz * 0.8) / STEP)]];
  const reached: [number, number][] = [];
  while (queue.length) {
    const [i, k] = queue.pop() as [number, number];
    const key = `${i},${k}`;
    if (seen.has(key) || !free(i * STEP, k * STEP)) continue;
    seen.add(key);
    reached.push([i * STEP, k * STEP]);
    queue.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
  }
  const counters = furniture.pieces.filter((p) => p.piece === SERVICE[type]!.unit.piece);
  // Detrás de un módulo: medio metro hacia el fondo desde su cara de atrás
  const behind = counters.filter((c) => {
    const x = c.x - Math.sin(c.yaw) * 0.75;
    const z = c.z - Math.cos(c.yaw) * 0.75;
    return reached.some(([rx, rz]) => Math.hypot(rx - x, rz - z) < 0.45);
  });
  return { counters: counters.length, behind: behind.length };
}

const all = (check: (type: string, door: 0 | 1 | 2 | 3, seed: number) => string | null): void => {
  const problems: string[] = [];
  for (const type of Object.keys(SERVICE))
    for (const door of [0, 1, 2, 3] as const)
      for (let seed = 0; seed < 25; seed++) {
        const problem = check(type, door, seed);
        if (problem) problems.push(`${type} puerta ${door} #${seed}: ${problem}`);
      }
  expect(problems.slice(0, 8)).toEqual([]);
};

describe('mostradores', () => {
  it('cierran de pared a pared: con la puertecilla cerrada no se pasa ni por una rendija', () => {
    all((type, door, seed) => {
      const r = staffSide(type, door, seed, 'closed', 0.06);
      return r.behind > 0 ? `se llega detrás de ${r.behind} módulos` : null;
    });
  });

  it('abriendo la puertecilla se pasa al puesto de quien atiende', () => {
    all((type, door, seed) => {
      const r = staffSide(type, door, seed, 'open');
      return r.counters < 1 || r.behind === 0 ? `${r.counters} módulos, ${r.behind}` : null;
    });
  });
});
