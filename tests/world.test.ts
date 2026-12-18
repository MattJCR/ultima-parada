import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { generateNetwork } from '../src/gen/network';
import { applyProgression, CHAIN } from '../src/gen/progression';
import { simulatePlayer } from '../src/gen/simulate';
import { validateProgression, validateWorld } from '../src/gen/validate';
import { isLineEdge, stationsOfLevel } from '../src/gen/graph';
import type { Network } from '../src/gen/types';

const SEEDS = 1000;
const world = (seed: number): Network => generateWorld(seed).network;

describe('generateWorld', () => {
  it(`todas las semillas (${SEEDS}) tienen salida alcanzable, y los reintentos son raros`, () => {
    const failures: string[] = [];
    let retried = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const { network, attempts } = generateWorld(seed);
      const errors = validateWorld(network);
      if (attempts > 1) retried++;
      if (errors.length)
        failures.push(`semilla ${seed} (intentos ${attempts}): ${errors.join('; ')}`);
    }
    expect(failures).toEqual([]);
    // Los andenes pasantes (túnel por los dos extremos) reservan mucho sitio: algún layout no cabe y se
    // regenera con otra semilla derivada, pero tiene que ser la excepción.
    expect(retried).toBeLessThan(SEEDS * 0.05);
  });

  it('un jugador perfecto recoge las llaves en el orden de la cadena', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const sim = simulatePlayer(world(seed));
      expect(sim.collected).toEqual(CHAIN.map((c) => c.key));
      expect(sim.exitReached).toBe(true);
    }
  });

  it('es determinista y conserva el worldSeed', () => {
    expect(world(42)).toEqual(world(42));
    expect(world(42).worldSeed).toBe(42);
  });

  it('todas las conexiones verticales llevan el candado de su paso; los túneles ninguno', () => {
    const net = world(11);
    const levelOf = new Map(net.stations.map((s) => [s.id, s.level]));
    for (const e of net.edges) {
      if (isLineEdge(e)) expect(e.lock).toBeUndefined();
      else expect(e.lock).toBe(CHAIN.find((c) => c.level === levelOf.get(e.from))!.lock.id);
    }
  });

  it('las conexiones del -3 al -4 son ascensores (ascensor de carga)', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = world(seed);
      const down = net.edges.filter((e) => !isLineEdge(e) && e.from.startsWith('s3_'));
      expect(down.every((e) => e.kind === 'elevator')).toBe(true);
    }
  });

  it('llaves en su nivel y nunca en el ancla; salida en el -5 fuera del ancla', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const net = world(seed);
      for (const step of CHAIN) {
        const placed = net.keys.find((k) => k.key === step.key)!;
        const st = net.stations.find((s) => s.id === placed.station)!;
        expect(st.level).toBe(step.level);
        expect(st.anchor).toBe(false);
      }
      const exit = net.stations.find((s) => s.id === net.exit!.station)!;
      expect(exit.level).toBe(5);
      expect(exit.anchor).toBe(false);
    }
  });

  it('las llaves se reparten por estaciones distintas entre semillas', () => {
    const spots = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) spots.add(world(seed).keys[0]!.station);
    expect(spots.size).toBeGreaterThan(1);
  });
});

describe('simulación con llaves parciales', () => {
  const net = world(42);
  const maxLevel = (reached: Set<string>) =>
    Math.max(...net.stations.filter((s) => reached.has(s.id)).map((s) => s.level));

  it('sin llaves solo se alcanza el Nivel -1', () => {
    // simulatePlayer recoge la tarjeta azul sola; probamos el alcance sin ninguna llave colocada
    const noKeys = { ...net, keys: [] };
    expect(maxLevel(simulatePlayer(noKeys).reached)).toBe(1);
  });

  it('cada llave inicial abre exactamente un nivel más (sin recoger el resto)', () => {
    const noKeys = { ...net, keys: [] };
    const order = CHAIN.map((c) => c.key);
    order.forEach((_, i) => {
      expect(maxLevel(simulatePlayer(noKeys, order.slice(0, i + 1)).reached)).toBe(i + 2);
    });
  });

  it('sin la tarjeta azul no se puede coger la palanca, aunque se hayan visto las salas', () => {
    const sim = simulatePlayer(net);
    expect(sim.collected[0]).toBe('card_blue');
    const control = net.keys.find((k) => k.key === 'lever_l2')!;
    expect(control.requires).toEqual({ type: 'key', key: 'card_blue' });
  });
});

describe('validateProgression detecta mundos rotos', () => {
  const base = () => world(7);

  it('llave que falta', () => {
    const net = base();
    expect(
      validateProgression({ ...net, keys: net.keys.filter((k) => k.key !== 'card_red') }),
    ).not.toEqual([]);
  });

  it('llave en un nivel inferior al de su candado (inalcanzable)', () => {
    const net = base();
    const deep = stationsOfLevel(net, 4).find((s) => !s.anchor)!.id;
    const keys = net.keys.map((k) => (k.key === 'card_blue' ? { ...k, station: deep } : k));
    const errors = validateProgression({ ...net, keys });
    expect(errors.some((e) => e.includes('inalcanzable') || e.includes('nivel'))).toBe(true);
  });

  it('dependencia circular: la sala de la tarjeta azul exige la tarjeta azul', () => {
    const net = base();
    const keys = net.keys.map((k) =>
      k.key === 'card_blue'
        ? { ...k, requires: { type: 'key' as const, key: 'card_blue' as const } }
        : k,
    );
    expect(simulatePlayer({ ...net, keys }).exitReached).toBe(false);
    expect(validateProgression({ ...net, keys })).not.toEqual([]);
  });

  it('candado sin definir en `locks` = infranqueable', () => {
    const net = base();
    expect(simulatePlayer({ ...net, locks: [] }).exitReached).toBe(false);
  });

  it('candado en un túnel de línea', () => {
    const net = base();
    const edges = net.edges.map((e, i) => (i === 0 ? { ...e, lock: net.locks[0]!.id } : e));
    expect(validateProgression({ ...net, edges })).toContain('candado en un túnel de línea');
  });

  it('sin salida', () => {
    expect(validateProgression({ ...base(), exit: null })).toContain('no hay salida');
  });

  it('un grafo sin progresión aplicada no es válido', () => {
    expect(validateProgression(generateNetwork(7))).not.toEqual([]);
  });
});

describe('applyProgression', () => {
  it('no muta el grafo de entrada', () => {
    const graph = generateNetwork(5);
    const copy = structuredClone(graph);
    applyProgression(graph, 5);
    expect(graph).toEqual(copy);
  });

  it('regresión de la semilla 42 (si cambia, rompe partidas guardadas)', () => {
    const net = world(42);
    const text =
      net.keys.map((k) => `${k.key}@${k.station}/${k.room}`).join(' ') +
      ` exit@${net.exit!.station} ` +
      net.edges
        .filter((e) => e.lock)
        .map((e) => `${e.from}>${e.to}:${e.kind}:${e.lock}`)
        .join(' ');
    expect(text).toMatchInlineSnapshot(
      `"card_blue@s1_1/ticket_office lever_l2@s2_2/control_room pass_l4@s3_4/cargo_dock card_red@s4_2/depot_panel exit@s5_3 s1_4>s2_0:tunnel:lock_door_blue s1_3>s2_2:stairs:lock_door_blue s2_3>s3_0:stairs:lock_switch_l2 s2_1>s3_5:elevator:lock_switch_l2 s3_2>s4_0:elevator:lock_cargo_elevator s4_4>s5_0:tunnel:lock_door_red s4_2>s5_1:stairs:lock_door_red"`,
    );
  });
});
