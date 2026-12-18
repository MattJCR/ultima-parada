import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { runSeed } from '../src/core/prng';
import { WORLD_ANOMALIES } from '../src/core/tension';
import {
  LOOP_MIN_LENGTH,
  loopBack,
  loopS,
  loopSpecOf,
  loopStep,
  planWorldAnomalies,
  type CorridorSpan,
  type LoopState,
  type WorldSpots,
} from '../src/gen/worldAnomalies';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { createWorldAnomalies, LATE_FAR, LATE_NEAR } from '../src/world/worldAnomalies';

const spotsOf = (seed: number, index = 0): WorldSpots & { id: string } => {
  const net = generateWorld(seed).network;
  const st = net.stations[index] as (typeof net.stations)[number];
  return {
    ...computeStationGeometry(st, { isStart: st.id === net.startStation }).spots,
    id: st.id,
  };
};

describe('anomalías de mundo: sorteo', () => {
  it('es determinista, no hay ninguna en la Calma y nunca más de 3', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const spots = spotsOf(seed);
      const rs = runSeed(seed, 1);
      expect(planWorldAnomalies(rs, spots.id, 0, spots)).toEqual([]);
      for (let phase = 0; phase < 5; phase++) {
        const a = planWorldAnomalies(rs, spots.id, phase, spots);
        expect(planWorldAnomalies(rs, spots.id, phase, spots)).toEqual(a);
        expect(a.length).toBeLessThanOrEqual(3);
        if (phase === 1) for (const x of a) expect(['door', 'writing']).toContain(x.kind);
      }
    }
  });

  it('cada anomalía cae en un sitio declarado libre, separadas entre sí, con un solo bucle y un solo apagón', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const spots = spotsOf(seed);
      for (let phase = 2; phase < 5; phase++) {
        const a = planWorldAnomalies(runSeed(seed, 2), spots.id, phase, spots);
        const walls = a.flatMap((x) => (x.kind === 'door' || x.kind === 'writing' ? [x.slot] : []));
        for (const w of walls) expect(spots.wallSlots).toContainEqual(w);
        walls.forEach((w, i) =>
          walls
            .slice(i + 1)
            .forEach((o) => expect(Math.hypot(w.x - o.x, w.z - o.z)).toBeGreaterThanOrEqual(4)),
        );
        expect(a.filter((x) => x.kind === 'loop').length).toBeLessThanOrEqual(1);
        expect(a.filter((x) => x.kind === 'blackout').length).toBeLessThanOrEqual(1);
        for (const x of a) {
          if (x.kind === 'loop') {
            expect(spots.corridors).toContainEqual(x.loop.corridor);
            expect(x.loop.length).toBeGreaterThanOrEqual(LOOP_MIN_LENGTH);
          }
          if (x.kind === 'blackout') {
            expect(['hall', 'platform']).not.toContain(x.zone.category);
            expect(spots.zones).toContainEqual(x.zone);
          }
        }
      }
    }
  });

  it('el número medio de anomalías sube con la fase', () => {
    const mean = (phase: number): number => {
      let total = 0;
      let n = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const spots = spotsOf(seed);
        for (let run = 1; run <= 3; run++) {
          total += planWorldAnomalies(runSeed(seed, run), spots.id, phase, spots).length;
          n++;
        }
      }
      return total / n;
    };
    const [m1, m2, m3, m4] = [mean(1), mean(2), mean(3), mean(4)];
    expect(m1).toBeLessThan(m2);
    expect(m2).toBeLessThan(m3);
    expect(m3).toBeLessThanOrEqual(m4 + 0.05);
    expect(m4).toBeGreaterThan(1);
  });
});

describe('anomalías de mundo: sitios en la geometría', () => {
  it('las paredes libres miran hacia dentro de una sala, y los pasillos tienen ambos extremos abiertos', () => {
    let slots = 0;
    let corridors = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const net = generateWorld(seed).network;
      for (const st of net.stations) {
        const geo = computeStationGeometry(st, { isStart: st.id === net.startStation });
        for (const s of geo.spots.wallSlots) {
          // Medio metro hacia dentro hay suelo de la estación, y medio metro hacia fuera no hay nada del mismo módulo
          const inside = geo.areaAt(s.x + s.nx * 0.5, s.z + s.nz * 0.5, s.y);
          expect(inside, `${seed}/${st.id}`).not.toBeNull();
          expect(['platform', 'vertical']).not.toContain(inside);
          // Lejos de donde despierta el jugador
          if (Math.abs((s.y ?? 0) - geo.spawn.y) < 1)
            expect(Math.hypot(s.x - geo.spawn.x, s.z - geo.spawn.z)).toBeGreaterThan(4);
          slots++;
        }
        for (const c of geo.spots.corridors) {
          expect(c.to).toBeGreaterThan(c.from);
          const mid = (c.from + c.to) / 2;
          const at = c.axis === 'z' ? [c.lateral, mid] : [mid, c.lateral];
          expect(geo.areaAt(at[0] as number, at[1] as number, c.y)).toBe('corridor');
          corridors++;
        }
      }
    }
    expect(slots).toBeGreaterThan(100);
    expect(corridors).toBeGreaterThan(5);
  });

  it('en 200 mundos hay pasillos largos donde puede salir un bucle', () => {
    let long = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const spots = spotsOf(seed);
      if (spots.corridors.some((c) => c.to - c.from >= LOOP_MIN_LENGTH)) long++;
    }
    expect(long).toBeGreaterThan(40);
  });
});

describe('pasillo que se repite', () => {
  const corridor = (length: number): CorridorSpan => ({
    id: 'c',
    axis: 'z',
    from: 30,
    to: 30 + length,
    lateral: 1.5,
  });

  it('devuelve un múltiplo de 6 m, y como mucho `loopMax` veces: después deja pasar', () => {
    for (const length of [18, 24, 30]) {
      for (const dir of [1, -1] as const) {
        const spec = loopSpecOf(corridor(length), dir);
        expect(spec.back % 6).toBe(0);
        expect(spec.back).toBe(loopBack(length));
        const st: LoopState = { armed: false, count: 0 };
        let returns = 0;
        // El jugador entra por el principio y camina hasta el final a 0,1 m por paso
        let s = 0;
        for (let steps = 0; steps < 5000 && s < length; steps++) {
          s += 0.1;
          const back = loopStep(spec, st, s);
          if (back !== null) {
            returns++;
            s -= back;
            // Tras volver sigue dentro del pasillo, lejos de la entrada
            expect(s).toBeGreaterThan(3);
          }
        }
        expect(returns).toBe(WORLD_ANOMALIES.loopMax);
        expect(s).toBeGreaterThanOrEqual(length); // y al final sale
      }
    }
  });

  it('no actúa si se entra por el otro extremo, ni se arma hasta haber pasado por la entrada', () => {
    const spec = loopSpecOf(corridor(24), 1);
    const st: LoopState = { armed: false, count: 0 };
    // Entra por el final (s = 24) y camina hacia la entrada
    for (let s = 24; s > 0; s -= 0.1) expect(loopStep(spec, st, s)).toBeNull();
    // Ya en la entrada, se arma: de vuelta hacia el final sí devuelve
    let back: number | null = null;
    for (let s = 0; s < 24 && back === null; s += 0.1) back = loopStep(spec, st, s);
    expect(back).toBe(12);
  });

  it('loopS mide desde la entrada según el sentido', () => {
    const c = corridor(24);
    expect(loopS(loopSpecOf(c, 1), 40)).toBe(10);
    expect(loopS(loopSpecOf(c, -1), 40)).toBe(14);
  });
});

describe('lo que antes no estaba', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });
  const slot = { x: 0, y: 0, z: 0, nx: 0, nz: 1, category: 'corridor' };
  const make = (revisit: boolean) => {
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const parent = new THREE.Group();
    const anomalies = createWorldAnomalies({
      R: RAPIER,
      world,
      parent,
      anomalies: [{ id: 'wa0:door', kind: 'door', slot, late: true }],
      revisit,
    });
    /** ¿Choca un rayo contra la puerta? */
    const solid = (): boolean => {
      world.step();
      const ray = new RAPIER.Ray({ x: 0, y: 1, z: 2 }, { x: 0, y: 0, z: -1 });
      return world.castRay(ray, 3, true) !== null;
    };
    const door = () => parent.children[0]!.children[0]!;
    return { anomalies, solid, door };
  };
  const at = (z: number, y = 0) => ({ x: 0, y, z });

  it('no está hasta haber pasado por delante y haberse alejado', () => {
    const { anomalies, solid, door } = make(false);
    anomalies.update(at(LATE_FAR + 3)); // sin haber visto la pared, nada
    expect(door().visible).toBe(false);
    anomalies.update(at(LATE_NEAR - 1));
    anomalies.update(at(LATE_FAR - 1));
    expect([door().visible, solid(), anomalies.sources.length]).toEqual([false, false, 0]);
    anomalies.update(at(LATE_FAR + 1));
    expect([door().visible, solid(), anomalies.sources.length]).toEqual([true, true, 1]);
  });

  it('cambiar de planta también vale, y al volver a la estación ya está', () => {
    const first = make(false);
    first.anomalies.update(at(2));
    first.anomalies.update(at(2, -4.5));
    expect(first.door().visible).toBe(true);
    const again = make(true);
    expect([again.door().visible, again.solid(), again.anomalies.sources.length]).toEqual([
      true,
      true,
      1,
    ]);
  });

  it('el sorteo marca como tardías parte de las puertas y pintadas', () => {
    const spots = {
      wallSlots: Array.from({ length: 12 }, (_, i) => ({ ...slot, x: i * 6 })),
      corridors: [],
      zones: [],
    };
    const late = { yes: 0, no: 0 };
    for (let seed = 1; seed <= 300; seed++)
      for (const a of planWorldAnomalies(seed, 's1_0', 3, spots))
        if (a.kind === 'door' || a.kind === 'writing') late[a.late ? 'yes' : 'no']++;
    expect(late.yes).toBeGreaterThan(50);
    expect(late.no).toBeGreaterThan(50);
  });
});
