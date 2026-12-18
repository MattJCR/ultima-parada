import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { generateNetwork } from '../src/gen/network';
import { instanceGeometry } from '../src/gen/layout';
import { validateLayout } from '../src/gen/validate';
import {
  cellKey,
  connectorsMatch,
  rotCell,
  rotPoint,
  rotationToFace,
  worldConnector,
} from '../src/gen/geometry';
import { MAX_SPAN_CELLS } from '../src/gen/layout';
import { MODULES, ROOM_MODULE, getDef, moduleName, parseModuleName } from '../src/gen/modules';
import type { Network, Station } from '../src/gen/types';

const SEEDS = 1000;
const world = (seed: number): Network => generateWorld(seed).network;
const withStation = (net: Network, id: string, patch: (s: Station) => Station): Network => ({
  ...net,
  stations: net.stations.map((s) => (s.id === id ? patch(s) : s)),
});

describe('geometría', () => {
  it('cuatro giros devuelven el punto y la celda originales', () => {
    expect(rotPoint(2.5, 1, 4)).toEqual([2.5, 1]);
    expect(rotCell(3, 5, 4)).toEqual([3, 5]);
  });

  it('la celda girada contiene el punto central girado', () => {
    for (let k = 0; k < 4; k++) {
      const [ci, cj] = rotCell(2, 3, k);
      const [px, pz] = rotPoint(2.5, 3.5, k);
      expect(Math.floor(px)).toBe(ci);
      expect(Math.floor(pz)).toBe(cj);
    }
  });

  it('un conector girado hacia otro siempre casa con él', () => {
    const a = worldConnector({ x: 4, z: 1.5, dir: 1, span: 1 }, 0, [10, -3]);
    for (const def of MODULES) {
      for (const q of def.connectors.filter((c) => c.span === 1)) {
        const k = rotationToFace(q, a.dir);
        const m = worldConnector(q, k, [0, 0]);
        const placed = worldConnector({ ...q, level: 0 }, k, [a.x - m.x, a.z - m.z]);
        expect(connectorsMatch(a, placed)).toBe(true);
      }
    }
  });

  it('no produce -0 al girar', () => {
    expect(Object.is(rotPoint(0, 0, 1)[0], -0)).toBe(false);
    expect(Object.is(rotPoint(0, 0, 1)[1], -0)).toBe(false);
  });
});

describe('catálogo de módulos', () => {
  it('cada módulo es coherente: celdas únicas y contiguas, conectores en el borde de la huella', () => {
    for (const def of MODULES) {
      const tag = `${def.type}_${def.variant}`;
      const cells = new Set(def.cells.map(([i, j]) => cellKey(i, j)));
      expect(cells.size, `${tag}: celdas repetidas`).toBe(def.cells.length);

      // contigua: relleno desde la primera celda
      const seen = new Set([cellKey(...(def.cells[0] as [number, number]))]);
      const queue = [def.cells[0] as [number, number]];
      for (let q = 0; q < queue.length; q++) {
        const [i, j] = queue[q] as [number, number];
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const key = cellKey(i + di, j + dj);
          if (cells.has(key) && !seen.has(key)) {
            seen.add(key);
            queue.push([i + di, j + dj]);
          }
        }
      }
      expect(seen.size, `${tag}: huella no contigua`).toBe(cells.size);

      for (const c of def.connectors) {
        // abertura: `span` celdas dentro de la huella y la celda contigua de fuera libre
        const along = c.dir % 2 === 0 ? c.x : c.z; // eje a lo largo de la abertura
        const across = c.dir % 2 === 0 ? c.z : c.x; // coordenada del borde
        const spanCells =
          c.span === 1 ? [Math.floor(along)] : [Math.floor(along - 0.5), Math.floor(along + 0.5)];
        expect(Number.isInteger(across), `${tag}: borde fuera de la rejilla`).toBe(true);
        expect(
          c.span === 1 ? along % 1 === 0.5 : along % 1 === 0,
          `${tag}: abertura desalineada`,
        ).toBe(true);
        for (const a of spanCells) {
          const inside =
            c.dir === 0
              ? [a, across - 1]
              : c.dir === 2
                ? [a, across]
                : c.dir === 1
                  ? [across - 1, a]
                  : [across, a];
          const outside =
            c.dir === 0
              ? [a, across]
              : c.dir === 2
                ? [a, across - 1]
                : c.dir === 1
                  ? [across, a]
                  : [across - 1, a];
          expect(
            cells.has(cellKey(inside[0]!, inside[1]!)),
            `${tag}: conector sin celda dentro`,
          ).toBe(true);
          expect(
            cells.has(cellKey(outside[0]!, outside[1]!)),
            `${tag}: conector hacia dentro de la huella`,
          ).toBe(false);
        }
      }
    }
  });

  it('convención de nombres del GDD: mod_<nivel>_<tipo>_<variante>', () => {
    expect(moduleName(1, getDef('corridor_L', 'a'))).toBe('mod_l1_corridor_L_a');
    const parsed = parseModuleName('mod_l3_stairs_down_a');
    expect(parsed?.level).toBe(3);
    expect(parsed?.def.type).toBe('stairs_down');
    expect(parseModuleName('mod_l1_inexistente_a')).toBeNull();
    expect(parseModuleName('cualquier_cosa')).toBeNull();
  });

  it('todas las salas con función de juego tienen módulo', () => {
    for (const mod of Object.values(ROOM_MODULE)) expect(getDef(mod).rooms?.length).toBe(1);
  });

  it('conectores de 3 m y 6 m, y alturas del GDD (solo 1 o 2 celdas de ancho)', () => {
    for (const def of MODULES) for (const c of def.connectors) expect([1, 2]).toContain(c.span);
  });
});

describe('layout de estaciones', () => {
  it(`todas las estaciones de ${SEEDS} semillas son válidas`, () => {
    const failures: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const errors = validateLayout(world(seed));
      if (errors.length) failures.push(`semilla ${seed}: ${errors.slice(0, 3).join('; ')}`);
    }
    expect(failures).toEqual([]);
  });

  it('es determinista', () => {
    expect(world(42).stations).toEqual(world(42).stations);
  });

  it('el grafo y la progresión no cambian al añadir el layout', () => {
    const graph = generateNetwork(42);
    const full = world(42);
    expect(full.edges.map((e) => [e.from, e.to, e.line])).toEqual(
      graph.edges.map((e) => [e.from, e.to, e.line]),
    );
    expect(full.lines).toEqual(graph.lines);
  });

  it('el vestíbulo es siempre el primer módulo y tiene el nombre de su nivel', () => {
    for (const st of world(9).stations) {
      expect(st.modules[0]!.module).toMatch(new RegExp(`^mod_l${st.level}_vestibule_[a-z]$`));
    }
  });

  it('una estación con 3 líneas aloja sus 3 andenes en un módulo de 2 vías y otro de 1', () => {
    let found = 0;
    for (let seed = 1; seed <= 200 && found < 5; seed++) {
      for (const st of world(seed).stations.filter((s) => s.platforms.length === 3)) {
        const platforms = st.modules.filter((m) => m.platforms);
        expect(platforms.map((m) => m.platforms!.length).sort()).toEqual([1, 2]);
        found++;
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it('los andenes solo se unen a un vestíbulo, nunca entre sí', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const st of world(seed).stations) {
        for (const j of st.joints) {
          const a = instanceGeometry(st.modules[j.a]!)!.def.category;
          const b = instanceGeometry(st.modules[j.b]!)!.def.category;
          expect(!(a === 'platform' && b === 'platform')).toBe(true);
          const wide = instanceGeometry(st.modules[j.a]!)!.def.connectors[j.ca]!.span === 2;
          // Entre vestíbulo y andén puede haber escaleras: los pasos anchos unen esas tres cosas
          if (wide)
            for (const category of [a, b])
              expect(['hall', 'platform', 'stair']).toContain(category);
        }
      }
    }
  });

  it('las salas de llave y la salida están en la estación que dice la progresión', () => {
    const net = world(42);
    for (const k of net.keys) {
      const st = net.stations.find((s) => s.id === k.station)!;
      expect(st.modules.some((m) => m.rooms?.includes(k.room))).toBe(true);
    }
    const exit = net.stations.find((s) => s.id === net.exit!.station)!;
    expect(exit.modules.some((m) => m.rooms?.includes('exit'))).toBe(true);
  });

  it('hay variedad: todos los vestíbulos, andenes y giros aparecen', () => {
    const names = new Set<string>();
    const rotations = new Set<number>();
    for (let seed = 1; seed <= 100; seed++) {
      for (const st of world(seed).stations) {
        for (const m of st.modules) {
          names.add(m.module.replace(/^mod_l\d_/, ''));
          rotations.add(m.rotation);
        }
      }
    }
    for (const must of [
      'vestibule_a',
      'vestibule_c',
      'vestibule_d',
      'platform_1_a',
      'platform_2_a',
      'platform_twin_bridge',
      'platform_twin_underpass',
      'platform_twin_crossing',
      'platform_tube_a',
      'platform_pylon_a',
      'stair_main_a',
      'stair_service_a',
      'corridor_L_a',
      'corridor_L_b',
      'corridor_T_a',
      'restrooms_a',
      'storage_a',
    ]) {
      expect(names.has(must), must).toBe(true);
    }
    expect([...rotations].sort()).toEqual([0, 1, 2, 3]);
  });

  it('las estaciones son grandes pero acotadas: de 6 módulos a ≤ 50 celdas = 150 m de lado', () => {
    const counts: number[] = [];
    for (let seed = 1; seed <= 100; seed++) {
      for (const st of world(seed).stations) {
        const xs: number[] = [];
        const zs: number[] = [];
        for (const m of st.modules)
          for (const [x, z] of instanceGeometry(m)!.cells) {
            xs.push(x);
            zs.push(z);
          }
        expect(Math.max(...xs) - Math.min(...xs) + 1).toBeLessThanOrEqual(MAX_SPAN_CELLS);
        expect(Math.max(...zs) - Math.min(...zs) + 1).toBeLessThanOrEqual(MAX_SPAN_CELLS);
        expect(st.modules.length).toBeGreaterThanOrEqual(6);
        counts.push(st.modules.length);
      }
    }
    // Para explorar un rato: la mediana pasa de 12 módulos
    counts.sort((a, b) => a - b);
    expect(counts[counts.length >> 1]).toBeGreaterThanOrEqual(12);
  });

  it('hay vestíbulos pequeños, medios y grandes, y andenes cortos y largos', () => {
    const names = new Set<string>();
    for (let seed = 1; seed <= 60; seed++)
      for (const st of world(seed).stations)
        for (const m of st.modules) names.add(m.module.replace(/^mod_l\d+_/, ''));
    for (const must of [
      'vestibule_a',
      'vestibule_c',
      'vestibule_d',
      'platform_1_a',
      'platform_1_b',
      'platform_2_a',
      'platform_2_b',
      'station_office_a',
      'waiting_room_a',
      'workshop_a',
    ])
      expect(names.has(must), must).toBe(true);
  });
});

describe('validateLayout detecta layouts rotos', () => {
  const net = world(7);
  const target = net.stations.find((s) => s.modules.length >= 4)!;
  const patched = (patch: (s: Station) => Station) =>
    validateLayout(withStation(net, target.id, patch));

  it('el original es válido', () => {
    expect(validateLayout(net)).toEqual([]);
  });

  it('solape: un módulo encima de otro', () => {
    const errors = patched((s) => ({
      ...s,
      modules: s.modules.map((m, i) =>
        i === 1 ? { ...m, position: s.modules[0]!.position, rotation: 0 as const } : m,
      ),
    }));
    expect(errors.some((e) => e.includes('solape'))).toBe(true);
  });

  it('túnel pisado: un módulo colocado sobre el túnel profundo de un andén', () => {
    const errors = patched((s) => {
      const platform = s.modules.find((m) => parseModuleName(m.module)!.def.reserve)!;
      const reserve = instanceGeometry(platform)!.reserve[0]!;
      const filler = s.modules.find((m) => m.module.includes('corridor_straight'))!;
      return {
        ...s,
        modules: [
          ...s.modules,
          { ...filler, rotation: 0, position: [reserve[0] * 3, 0, reserve[1] * 3] },
        ],
      };
    });
    expect(errors.some((e) => e.includes('túnel'))).toBe(true);
  });

  it('unión desalineada: un módulo movido una celda', () => {
    const errors = patched((s) => ({
      ...s,
      modules: s.modules.map((m, i) =>
        i === s.modules.length - 1
          ? { ...m, position: [m.position[0] + 300, 0, m.position[2]] as [number, number, number] }
          : m,
      ),
    }));
    expect(errors.some((e) => e.includes('desalineada'))).toBe(true);
  });

  it('módulo girado sin mover: unión rota', () => {
    const errors = patched((s) => ({
      ...s,
      modules: s.modules.map((m, i) =>
        i === 1 ? { ...m, rotation: ((m.rotation + 1) % 4) as 0 | 1 | 2 | 3 } : m,
      ),
    }));
    expect(errors).not.toEqual([]);
  });

  it('módulos desconectados del vestíbulo', () => {
    const errors = patched((s) => ({ ...s, joints: s.joints.slice(0, -1) }));
    expect(errors.some((e) => e.includes('desconectados'))).toBe(true);
  });

  it('andén perdido', () => {
    const errors = patched((s) => ({
      ...s,
      modules: s.modules.map((m) => ({ ...m, platforms: undefined })),
    }));
    expect(errors.some((e) => e.includes('andenes'))).toBe(true);
  });

  it('sala con llave ausente', () => {
    const keyStation = net.stations.find((s) => s.id === net.keys[0]!.station)!;
    const errors = validateLayout(
      withStation(net, keyStation.id, (s) => ({
        ...s,
        modules: s.modules.filter((m) => !m.rooms),
        joints: [],
      })),
    );
    expect(errors.some((e) => e.includes('falta la sala'))).toBe(true);
  });

  it('enlace vertical ausente', () => {
    const edge = net.edges.find((e) => !e.line)!;
    const errors = validateLayout(
      withStation(net, edge.from, (s) => ({
        ...s,
        modules: s.modules.map((m) =>
          m.vertical?.direction === 'down' ? { ...m, vertical: undefined } : m,
        ),
      })),
    );
    expect(errors.some((e) => e.includes('falta'))).toBe(true);
  });

  it('nombre de módulo inválido y nivel equivocado', () => {
    expect(
      patched((s) => ({
        ...s,
        modules: s.modules.map((m, i) => (i === 1 ? { ...m, module: 'mod_l1_nada_a' } : m)),
      })).some((e) => e.includes('inválido')),
    ).toBe(true);
    expect(
      patched((s) => ({
        ...s,
        modules: s.modules.map((m, i) =>
          i === 1 ? { ...m, module: m.module.replace(/^mod_l\d/, 'mod_l9') } : m,
        ),
      })).some((e) => e.includes('nivel')),
    ).toBe(true);
  });

  it('fuera de la rejilla de 3 m', () => {
    expect(
      patched((s) => ({
        ...s,
        modules: s.modules.map((m, i) =>
          i === 1
            ? { ...m, position: [m.position[0] + 1, 0, m.position[2]] as [number, number, number] }
            : m,
        ),
      })).some((e) => e.includes('rejilla')),
    ).toBe(true);
  });

  it('un grafo sin layout no es válido', () => {
    expect(validateLayout(generateNetwork(7))).not.toEqual([]);
  });
});

describe('regresión', () => {
  it('layout de la estación inicial con la semilla 42 (si cambia, hay que avisar)', () => {
    const st = world(42).stations.find((s) => s.id === 's1_0')!;
    const text = st.modules
      .map((m) => `${m.module}@${m.position.join(',')}r${m.rotation}`)
      .join(' ');
    expect(text).toMatchInlineSnapshot(
      `"mod_l1_vestibule_a@0,4.5,0r0 mod_l1_stair_main_a@-15,0,12r1 mod_l1_platform_1_a@-15,0,27r2 mod_l1_corridor_straight_a@0,4.5,0r3 mod_l1_restrooms_a@-9,4.5,-3r3 mod_l1_corridor_T_a@18,4.5,-3r3 mod_l1_corridor_straight_a@15,4.5,-12r0 mod_l1_infirmary_a@18,4.5,-12r2 mod_l1_corridor_straight_a@9,4.5,-9r0 mod_l1_corridor_L_b@6,4.5,-9r1 mod_l1_station_office_a@6,4.5,-15r3 mod_l1_junction_a@3,4.5,0r2 mod_l1_police_a@3,4.5,0r1 mod_l1_junction_a@15,4.5,12r1 mod_l1_lost_property_a@21,4.5,9r1 mod_l1_service_T_a@-6,0,3r2 mod_l1_crew_room_a@-6,0,3r1 mod_l1_storage_a@-15,0,18r1 mod_l1_service_straight_c@-9,0,-3r2 mod_l1_break_room_a@-6,0,-18r2 mod_l1_stair_service_a@3,0,27r2 mod_l1_stair_service_a@3,-4.5,42r2 mod_l1_service_straight_a@3,-4.5,51r2 mod_l1_service_straight_a@0,-4.5,51r0 mod_l1_electrical_a@0,-4.5,60r0 mod_l1_corridor_straight_b@9,4.5,12r0 mod_l1_corridor_straight_b@9,4.5,18r0 mod_l1_stair_service_a@12,0,39r2 mod_l1_service_straight_c@12,0,54r2 mod_l1_stair_service_a@12,-4.5,69r2 mod_l1_service_L_b@6,-4.5,69r0 mod_l1_generator_a@6,-4.5,72r3 mod_l1_stair_service_a@-3,0,-21r0 mod_l1_service_L_a@3,0,-27r3 mod_l1_stair_service_a@18,-4.5,-27r3 mod_l1_service_straight_c@18,-4.5,-24r1 mod_l1_substation_a@33,-4.5,-21r1 mod_l1_stair_service_a@21,0,27r2 mod_l1_service_L_b@24,0,27r3 mod_l1_stair_service_a@39,-4.5,30r3 mod_l1_service_straight_a@39,-4.5,33r1 mod_l1_service_straight_b@54,-4.5,30r3 mod_l1_pump_room_a@54,-4.5,36r1"`,
    );
  });
});
