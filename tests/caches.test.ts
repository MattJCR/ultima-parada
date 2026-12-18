import { describe, expect, it } from 'vitest';
import { runSeed } from '../src/core/prng';
import { lockedRoom, planCaches } from '../src/gen/caches';
import { planFuses } from '../src/gen/consumables';
import { CELL, FLOOR_H, cellKey } from '../src/gen/geometry';
import { instanceGeometry } from '../src/gen/layout';
import { planLoot } from '../src/gen/loot';
import { MINIGAME_KINDS } from '../src/gen/minigames';
import { generateWorld } from '../src/gen/world';

const WORLDS = 1000;

describe('escondites con minipuzle', () => {
  it(`en ${WORLDS} mundos no cierran salas de juego ni esconden fusibles`, () => {
    let gates = 0;
    let stations = 0;
    for (let seed = 1; seed <= WORLDS; seed++) {
      const net = generateWorld(seed).network;
      const fuses = planFuses(net, runSeed(net.worldSeed, 1));
      for (const st of net.stations) {
        stations++;
        const room = lockedRoom(st);
        if (!room) continue;
        gates++;
        const m = st.modules[room.module]!;
        const g = instanceGeometry(m)!;
        expect(g.def.category).toBe('filler');
        expect(m.rooms ?? []).toEqual([]); // nada de llaves ni la salida
        expect(m.vertical).toBeUndefined();
        // Es un callejón sin salida: cerrarla no corta el paso a ningún otro sitio
        expect(st.joints.filter((j) => j.a === room.module || j.b === room.module)).toHaveLength(1);
        const inside = new Set(g.cells.map(([i, j]) => cellKey(i, j)));
        for (const f of fuses.filter((x) => x.station === st.id && x.y === g.floor * FLOOR_H))
          expect(inside.has(cellKey(Math.floor(f.x / CELL), Math.floor(f.z / CELL)))).toBe(false);
      }
    }
    expect(gates / stations).toBeGreaterThan(0.15);
    expect(gates / stations).toBeLessThan(0.85);
  }, 300_000);

  it('uno por estación; en el escondite está lo que no ha salido por el suelo', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = generateWorld(seed).network;
      const rs = runSeed(net.worldSeed, 1);
      const caches = planCaches(net, rs);
      expect(planCaches(net, rs)).toEqual(caches);
      expect(caches.map((c) => c.station).sort()).toEqual(net.stations.map((s) => s.id).sort());
      const floor = new Set(planLoot(net, rs).flatMap((s) => (s.lore ? [s.lore] : [])));
      const hidden = caches.flatMap((c) => (c.reward.kind === 'battery' ? [] : [c.reward.lore]));
      expect(new Set(hidden).size).toBe(hidden.length);
      for (const id of hidden) expect(floor.has(id), `semilla ${seed} ${id}`).toBe(false);
      // Variedad: salen todos los puzles
      expect(new Set(caches.map((c) => c.game)).size).toBe(MINIGAME_KINDS.length);
    }
  });

  it('cambian de una run a otra', () => {
    const net = generateWorld(42).network;
    const a = planCaches(net, runSeed(net.worldSeed, 1));
    const b = planCaches(net, runSeed(net.worldSeed, 2));
    expect(a.map((c) => c.game)).not.toEqual(b.map((c) => c.game));
  });
});
