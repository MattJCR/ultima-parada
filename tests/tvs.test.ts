import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/prng';
import { TVS } from '../src/core/tension';
import { generateWorld } from '../src/gen/world';
import type { WallSlot } from '../src/gen/worldAnomalies';
import { screenAt, TvSim, TV_PICTURES, type TvInput } from '../src/systems/tvs';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { planTvs, type TvSet } from '../src/world/tvs';

const slots: WallSlot[] = Array.from({ length: 12 }, (_, i) => ({
  x: i * 9,
  y: 0,
  z: 0,
  nx: 0,
  nz: 1,
  category: 'hall',
}));

/** El primer grupo de teles que salga en ese nivel. */
function someSet(level: number): TvSet {
  for (let n = 0; ; n++) {
    const { sets } = planTvs(slots, `s${level}_${n}`, level);
    if (sets[0]) return sets[0];
  }
}

/** El jugador a 2 m delante de la primera pantalla, mirándola o de espaldas. */
function facing(set: TvSet, look: boolean, away = 2): TvInput {
  const at = screenAt(set.units[0]!);
  return { x: at.x, y: at.y, z: at.z + away, lookX: 0, lookZ: look ? -1 : 1, power: true };
}

describe('teles', () => {
  it('abajo hay muchas más que arriba, apiladas y sin pasarse de su hueco', () => {
    const count = [0, 0, 0, 0, 0, 0];
    for (let level = 1; level <= 5; level++)
      for (let n = 0; n < 200; n++) {
        const { sets, used } = planTvs(slots, `s${level}_${n}`, level);
        expect(used.length).toBe(sets.length);
        expect(planTvs(slots, `s${level}_${n}`, level).sets).toEqual(sets);
        for (const set of sets) {
          count[level]! += set.units.length;
          // El hueco libre de la pared: 0,95 m a cada lado y 0,7 de fondo
          expect(set.solid.sx).toBeLessThanOrEqual(1.95);
          expect(set.solid.sz).toBeLessThanOrEqual(0.7);
        }
      }
    for (let level = 2; level <= 5; level++)
      expect(count[level]).toBeGreaterThan(count[level - 1]!);
    expect(count[5]).toBeGreaterThan(count[1]! * 10);
  });

  it('en el mundo: contra una pared, fuera de la estación del despertar y sin tapar nada', () => {
    let deep = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const isStart = station.id === net.startStation;
        const g = computeStationGeometry(station, { isStart });
        if (isStart) expect(g.tvs).toEqual([]);
        if (station.level === 5) deep += g.tvs.length;
        for (const set of g.tvs)
          // Ningún sitio donde se plante la Sombra queda dentro del montón
          expect(
            g.standing.some(
              (p) =>
                Math.abs(p.y - (set.solid.y - set.solid.sy / 2)) < 0.5 &&
                Math.abs(p.x - set.solid.x) < set.solid.sx / 2 &&
                Math.abs(p.z - set.solid.z) < set.solid.sz / 2,
            ),
          ).toBe(false);
      }
    }
    expect(deep).toBeGreaterThan(0);
  }, 300_000);

  it('se cuela alguna imagen de su nivel y vuelve la estática', () => {
    const set = someSet(1);
    const sim = new TvSim([set], 1, new Random(3), 'Noa');
    const seen = new Set<string>();
    let flashes = 0;
    for (let t = 0; t < 200; t += 0.1) {
      flashes += sim.update(0.1, facing(set, false, 8)).filter((e) => e.kind === 'flash').length;
      const show = sim.units[0]!.show;
      seen.add(show.kind);
      if (show.kind === 'picture') expect(TV_PICTURES[1]).toContain(show.name);
    }
    expect(flashes).toBeGreaterThan(3);
    expect([...seen].sort()).toEqual(['picture', 'static']);
  });

  it('abajo, al acercarse a mirar un montón, todas enseñan lo mismo a la vez (una sola vez)', () => {
    const set = someSet(5);
    const sim = new TvSim([set], 5, new Random(3), 'Noa');
    const first = sim.update(0.1, facing(set, true));
    expect(first.filter((e) => e.kind === 'chorus')).toHaveLength(1);
    expect(new Set(sim.units.map((u) => JSON.stringify(u.show))).size).toBe(1);
    expect(sim.units[0]!.show.kind).toBe('picture');
    expect(sim.update(0.1, facing(set, true)).some((e) => e.kind === 'chorus')).toBe(false);
  });

  it('apagada a mano, vuelve a encenderse sola solo cuando no se la mira', () => {
    const set = someSet(2);
    const sim = new TvSim([set], 2, new Random(3), 'Noa');
    sim.switchOff(0);
    for (let t = 0; t < TVS.offFor[1] + 5; t += 0.1) sim.update(0.1, facing(set, true));
    expect(sim.units[0]!.show.kind).toBe('off');
    const events = sim.update(0.1, facing(set, false));
    expect(events.map((e) => e.kind)).toContain('on');
    expect(sim.units[0]!.show).toEqual({ kind: 'picture', name: 'sleeper' });
  });

  it('sin corriente se apagan las de arriba; las de abajo siguen encendidas', () => {
    const up = someSet(2);
    const dark = new TvSim([up], 2, new Random(3), 'Noa');
    dark.update(0.1, { ...facing(up, false), power: false });
    expect(dark.units[0]!.show.kind).toBe('off');
    expect(dark.update(0.1, facing(up, false)).map((e) => e.kind)).toContain('on');
    expect(dark.units[0]!.show.kind).toBe('static');

    const down = someSet(5);
    const lit = new TvSim([down], 5, new Random(3), 'Noa');
    lit.update(0.1, { ...facing(down, false), power: false });
    expect(lit.units[0]!.show.kind).not.toBe('off');
  });
});
