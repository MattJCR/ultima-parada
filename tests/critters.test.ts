import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import {
  createCritterSim,
  HIDEOUTS,
  planCritters,
  walkable,
  type CritterKind,
} from '../src/systems/critters';
import { computeStationGeometry } from '../src/world/stationGeometry';

const DT = 1 / 30;

function* infested(worlds: number) {
  for (let seed = 1; seed <= worlds; seed++) {
    for (const station of generateWorld(seed).network.stations) {
      const geometry = computeStationGeometry(station);
      const plan = planCritters(geometry, seed, station.level);
      if (plan.critters.length) yield { seed, station, geometry, plan };
    }
  }
}

describe('bichos', () => {
  it('salen en unas estaciones sí y en otras no, las mismas con la misma semilla', () => {
    let total = 0;
    let some = 0;
    const kinds = new Set<CritterKind>();
    for (let seed = 1; seed <= 12; seed++) {
      for (const station of generateWorld(seed).network.stations) {
        const geometry = computeStationGeometry(station);
        const plan = planCritters(geometry, seed, station.level);
        expect(plan).toEqual(planCritters(geometry, seed, station.level));
        total++;
        if (plan.critters.length) some++;
        for (const c of plan.critters) kinds.add(c.kind);
      }
    }
    expect(some / total).toBeGreaterThan(0.35);
    expect(some / total).toBeLessThan(0.9);
    expect([...kinds].sort()).toEqual(['fly', 'rat', 'roach']);
  });

  it('perseguidos, solo desaparecen dentro de un mueble y no atraviesan paredes', () => {
    let chased = 0;
    let hid = 0;
    let stations = 0;
    for (const { geometry, plan, seed, station } of infested(6)) {
      const free = walkable(geometry);
      const sim = createCritterSim(plan, geometry);
      for (const target of sim.critters) {
        if (target.state === 'hidden') continue;
        chased++;
        // el jugador va a por él corriendo, sin más
        const player = { x: target.x + 3.5, y: Math.round(target.y / 0.1) * 0.1, z: target.z };
        if (target.kind !== 'fly') player.y = target.y;
        for (let t = 0; t < 8; t += DT) {
          const dx = target.x - player.x;
          const dz = target.z - player.z;
          const d = Math.hypot(dx, dz) || 1;
          const step = Math.min(4 * DT, d);
          player.x += (dx / d) * step;
          player.z += (dz / d) * step;
          const before = sim.critters.map((c) => ({ ...c }));
          sim.update(DT, player);
          sim.critters.forEach((c, k) => {
            const where = `${seed} ${station.id} ${c.kind} ${before[k]!.state}>${c.state} ${c.x.toFixed(2)},${c.z.toFixed(2)} from ${before[k]!.x.toFixed(2)},${before[k]!.z.toFixed(2)}`;
            // Metiéndose o saliendo está dentro del mueble; paseando o huyendo, en suelo libre
            if (c.visible && c.kind !== 'fly' && (c.state === 'roam' || c.state === 'flee'))
              expect(free(c.x, c.y, c.z), where).toBe(true);
            // Si ha desaparecido, ha sido dentro de un escondite
            if (before[k]!.visible && !c.visible)
              expect(
                plan.hides.some((h) => Math.hypot(h.inside.x - c.x, h.inside.z - c.z) < 0.05),
                where,
              ).toBe(true);
          });
          if (!target.visible) {
            hid++;
            break;
          }
        }
      }
      if (++stations >= 25) break;
    }
    expect(chased).toBeGreaterThan(40);
    expect(hid / chased).toBeGreaterThan(0.95);
  });

  it('solo se esconden en cosas cerradas por abajo', () => {
    for (const seat of ['bench', 'bench_double', 'table', 'chair', 'shelf', 'mop_cart', 'bed'])
      expect(HIDEOUTS[seat as keyof typeof HIDEOUTS], seat).toBeUndefined();
  });

  it('al rato de dejarlos en paz vuelven a asomar', () => {
    const { geometry, plan } = infested(6).next().value!;
    const sim = createCritterSim(plan, geometry);
    const first = sim.critters[0]!;
    sim.update(DT, { x: first.x + 0.2, y: first.y, z: first.z });
    for (let t = 0; t < 6; t += DT) sim.update(DT, { x: first.x, y: first.y, z: first.z });
    const far = { x: 999, y: 0, z: 999 };
    for (let t = 0; t < 45; t += DT) sim.update(DT, far);
    expect(sim.critters.every((c) => c.visible)).toBe(true);
  });
});
