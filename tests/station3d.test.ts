import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { CELL, FLOOR_H, cellKey, type Vec } from '../src/gen/geometry';
import { instanceGeometry } from '../src/gen/layout';
import type { Connector } from '../src/gen/modules';
import type { Network, Station } from '../src/gen/types';
import {
  computeStationGeometry,
  mergeCells,
  PIT_DEPTH,
  type StationGeometry,
  WALL_T,
  WELL,
} from '../src/world/stationGeometry';
import { createStationPhysics } from '../src/world/stationPhysics';
import { DIR_VEC } from '../src/gen/geometry';

/** Celdas de boca de túnel dentro de la huella del andén (donde tampoco hay luces). */
const TUNNEL_BLACK_CELLS = 2;

beforeAll(async () => {
  await RAPIER.init();
});

const world = (seed: number): Network => generateWorld(seed).network;
const c3 = (v: number): number => v * CELL;

/** Celdas dentro/fuera de una abertura, calculadas aquí de forma independiente al generador. */
function openingCells(c: Connector): { inside: Vec; outside: Vec }[] {
  const horizontal = c.dir % 2 === 0;
  const along = horizontal ? c.x : c.z;
  const across = horizontal ? c.z : c.x;
  const list =
    c.span === 1 ? [Math.floor(along)] : [Math.floor(along - 0.5), Math.floor(along + 0.5)];
  return list.map((a) => {
    if (c.dir === 0) return { inside: [a, across - 1], outside: [a, across] };
    if (c.dir === 2) return { inside: [a, across], outside: [a, across - 1] };
    if (c.dir === 1) return { inside: [across - 1, a], outside: [across, a] };
    return { inside: [across, a], outside: [across - 1, a] };
  });
}

interface Built {
  station: Station;
  geo: StationGeometry;
  w: RAPIER.World;
  physics: ReturnType<typeof createStationPhysics>;
}
function build(net: Network, station: Station): Built {
  const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
  const w = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const physics = createStationPhysics(RAPIER, w, geo);
  // Con la persiana del escondite abierta: cerrada solo tapa una sala sin salida (ver más abajo)
  physics.openGate();
  // Y las puertas de las salas, abiertas (cerradas se prueban aparte)
  physics.openDoors();
  w.step();
  return { station, geo, w, physics };
}
const ray = (
  w: RAPIER.World,
  o: [number, number, number],
  d: [number, number, number],
  max: number,
) =>
  w.castRay(
    new RAPIER.Ray({ x: o[0], y: o[1], z: o[2] }, { x: d[0], y: d[1], z: d[2] }),
    max,
    true,
  );
const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

describe('geometría 3D', () => {
  it('mergeCells cubre exactamente las celdas dadas, sin solapes', () => {
    const cells: Vec[] = [
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [5, 5],
      [3, 1],
    ];
    const rects = mergeCells(cells);
    const covered = new Set<string>();
    for (const [i, j, w, d] of rects)
      for (let y = 0; y < d; y++)
        for (let x = 0; x < w; x++) {
          expect(covered.has(cellKey(i + x, j + y))).toBe(false);
          covered.add(cellKey(i + x, j + y));
        }
    expect([...covered].sort()).toEqual(cells.map(([i, j]) => cellKey(i, j)).sort());
  });

  it('todas las estaciones de 60 mundos generan geometría coherente', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const net = world(seed);
      for (const st of net.stations) {
        const geo = computeStationGeometry(st);
        // Suelo: la huella de cada módulo, más su paso inferior, menos los huecos de escalera
        const cells = st.modules.flatMap((m) => {
          const g = instanceGeometry(m)!;
          const holes = new Set(g.voids.map(([i, j]) => cellKey(i, j)));
          return [...g.cells.filter(([i, j]) => !holes.has(cellKey(i, j))), ...g.below];
        });
        const pit = st.modules.flatMap((m) => instanceGeometry(m)!.pit);
        // Área de suelo = celdas sin foso; área de foso = celdas de vía
        const area = (boxes: { sx: number; sz: number }[]) =>
          boxes.reduce((a, b) => a + b.sx * b.sz, 0);
        // Las dos rampas de cada paso a nivel no llevan losa
        const ramps =
          2 * st.modules.filter((m) => instanceGeometry(m)!.def.crossingRow !== undefined).length;
        // Ante las bajadas con escalera o rampa de verdad el suelo está abierto (ver `wells.test.ts`)
        const wells =
          geo.pieces.filter((p) => p.piece.endsWith('_deep')).length *
          CELL *
          (WALL_T / 2 + 0.005 + WELL.depth);
        expect(Math.round(area(geo.floors))).toBe(
          Math.round((cells.length - pit.length - ramps) * CELL * CELL - wells),
        );
        // Foso = celdas de vía + el túnel profundo tras cada boca
        const deep = geo.tunnels.reduce((a, t) => a + (t.across[1] - t.across[0]) * t.length, 0);
        expect(Math.round(area(geo.pitFloors))).toBe((pit.length + ramps) * CELL * CELL + deep);
        expect(geo.fixtures.length).toBeGreaterThanOrEqual(st.modules.length);
      }
    }
  });

  it('cada andén tiene su parada de tren, con andén al lado y su barrera', () => {
    let platforms = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const net = world(seed);
      for (const st of net.stations) {
        const geo = computeStationGeometry(st);
        expect(geo.trainStops.map((t) => t.platform).sort()).toEqual([...st.platforms].sort());
        const b = build(net, st);
        for (const stop of geo.trainStops) {
          platforms++;
          expect(geo.barriers.some((b) => b.platform === stop.platform)).toBe(true);
          expect(stop.trackLength).toBeGreaterThanOrEqual(CELL * 10); // andén de 8 celdas + túnel
          // Un punto a 3 m hacia el lado del andén es suelo transitable (rayo hacia abajo)
          const [dx, dz] = DIRS[stop.platformSide] as [number, number];
          const hit = ray(
            b.w,
            [stop.position.x + dx * CELL, 1.5, stop.position.z + dz * CELL],
            [0, -1, 0],
            3,
          );
          expect(hit?.timeOfImpact).toBeCloseTo(1.5, 1);
          // La vía en sí es foso
          const pitHit = ray(b.w, [stop.position.x, 1.5, stop.position.z], [0, -1, 0], 3);
          expect(pitHit?.timeOfImpact).toBeCloseTo(1.5 + PIT_DEPTH, 1);
        }
      }
    }
    expect(platforms).toBeGreaterThan(50);
  });

  it('las dos vías de un andén de 2 vías reciben andenes distintos y miran a lados opuestos', () => {
    let seen = 0;
    for (let seed = 1; seed <= 100 && seen < 5; seed++) {
      for (const st of world(seed).stations) {
        const two = st.modules.find((m) => m.platforms?.length === 2);
        if (!two) continue;
        const stops = computeStationGeometry(st).trainStops.filter((t) =>
          two.platforms!.includes(t.platform),
        );
        expect(stops).toHaveLength(2);
        expect(new Set(stops.map((s) => s.platform)).size).toBe(2);
        expect(stops[0]!.platformSide).not.toBe(stops[1]!.platformSide);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('la estación inicial tiene el banco y la de llegada de un enlace vertical su punto de aparición', () => {
    const net = world(42);
    const start = computeStationGeometry(
      net.stations.find((s) => s.id === net.startStation)!,
      { isStart: true },
    );
    expect(start.props.filter((p) => p.mat === 'prop')).toHaveLength(1);
    const landing = net.stations.find((s) =>
      s.modules.some((m) => m.vertical?.direction === 'landing'),
    )!;
    expect(computeStationGeometry(landing).landing).not.toBeNull();
  });

  it('cada sala con función de juego tiene su pedestal dentro de la sala, y las llaves y la salida existen', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const net = world(seed);
      for (const station of net.stations) {
        const geo = computeStationGeometry(station);
        const expected = station.modules.flatMap((m) => m.rooms ?? []);
        expect(geo.rooms.map((r) => r.kind).sort()).toEqual(expected.sort());
        for (const room of geo.rooms) {
          const i = Math.floor(room.pedestal.x / CELL);
          const j = Math.floor(room.pedestal.z / CELL);
          const inRoom = station.modules.some(
            (m) =>
              m.rooms?.[0] === room.kind &&
              instanceGeometry(m)!.cells.some(([ci, cj]) => ci === i && cj === j),
          );
          expect(inRoom, `${station.id} ${room.kind}`).toBe(true);
          const base = room.pedestal.y - room.pedestal.sy / 2;
          expect(room.item.y - base).toBeGreaterThan(room.pedestal.sy);
        }
      }
      // Cada llave y la salida están en una sala que existe en su estación
      const roomsOf = (id: string) =>
        computeStationGeometry(net.stations.find((s) => s.id === id)!).rooms.map((r) => r.kind);
      for (const k of net.keys) expect(roomsOf(k.station)).toContain(k.room);
      expect(roomsOf(net.exit!.station)).toContain('exit');
    }
  });
});

describe('controlador del jugador (Rapier)', () => {
  /** Frames sin avance al caminar 1.000 frames sobre un suelo liso y enorme. */
  function stalls(downWhenGrounded: number): number {
    const w = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const floor = w.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    w.createCollider(RAPIER.ColliderDesc.cuboid(40, 0.2, 40).setTranslation(0, -0.2, 0), floor);
    w.step();
    const c = makeCharacter(w, { x: -30, z: 0 });
    w.step();
    let count = 0;
    for (let n = 0; n < 1000; n++) {
      const t = c.body.translation();
      c.kcc.computeColliderMovement(c.collider, {
        x: STRIDE,
        y: c.kcc.computedGrounded() ? downWhenGrounded : -0.2,
        z: 0,
      });
      const m = c.kcc.computedMovement();
      if (n > 5 && m.x < 0.01) count++;
      c.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
      w.step();
    }
    return count;
  }

  it('estando en el suelo no se empuja hacia abajo: ningún frame sin avance', () => {
    expect(stalls(0)).toBe(0);
  });

  it('(regresión) empujar hacia abajo estando en el suelo provoca frames sin avance', () => {
    expect(stalls(-1 / 60)).toBeGreaterThan(5);
  });
});

describe('colisiones (Rapier)', () => {
  it('hay collider bajo cada celda transitable y en el fondo de cada foso, en su planta', () => {
    for (const seed of [3, 17, 42]) {
      const net = world(seed);
      for (const st of net.stations.slice(0, 8)) {
        const b = build(net, st);
        for (const m of st.modules) {
          const g = instanceGeometry(m)!;
          // Las escaleras y sus huecos se comprueban andándolos (más abajo)
          if (g.def.category === 'stair') continue;
          const pit = new Set(g.pit.map(([i, j]) => cellKey(i, j)));
          const holes = new Set(g.voids.map(([i, j]) => cellKey(i, j)));
          const wells = b.geo.pieces.filter((p) => p.piece.endsWith('_deep'));
          for (const [i, j] of g.cells) {
            if (holes.has(cellKey(i, j))) continue;
            // El hueco de una bajada: ahí no hay suelo que pisar
            if (
              wells.some(
                (p) =>
                  Math.abs(p.y - g.floor * FLOOR_H) < 0.1 &&
                  Math.hypot(
                    p.x + Math.sin(p.yaw) - c3(i + 0.5),
                    p.z + Math.cos(p.yaw) - c3(j + 0.5),
                  ) < 1,
              )
            )
              continue;
            // Las rampas del paso a nivel bajan el suelo del andén: también se andan
            if (g.def.crossingRow !== undefined && !pit.has(cellKey(i, j))) continue;
            const floor = g.floor * FLOOR_H - (pit.has(cellKey(i, j)) ? PIT_DEPTH : 0);
            const hit = ray(b.w, [c3(i + 0.5), floor + 0.05, c3(j + 0.5)], [0, -1, 0], 0.1);
            expect(hit, `${st.id} ${m.module} (${i},${j})`).not.toBeNull();
          }
        }
      }
    }
  });

  it('cada unión entre módulos es una abertura transitable a 1 m de altura', () => {
    let joints = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const net = world(seed);
      for (const st of net.stations) {
        const b = build(net, st);
        const geos = st.modules.map((m) => instanceGeometry(m)!);
        for (const j of st.joints) {
          joints++;
          const c = geos[j.a]!.connectors[j.ca]!;
          const y = (c.level ?? 0) * FLOOR_H + 1;
          for (const { inside, outside } of openingCells(c)) {
            const [dx, dz] = DIRS[c.dir] as [number, number];
            // A caballo del muro: 0,6 m a cada lado, sin contar los muebles de la sala
            const edge = [
              c3((inside[0] + outside[0]) / 2 + 0.5),
              c3((inside[1] + outside[1]) / 2 + 0.5),
            ] as const;
            const from: [number, number, number] = [edge[0] - dx * 0.6, y, edge[1] - dz * 0.6];
            expect(ray(b.w, from, [dx, 0, dz], 1.2), `${st.id} unión ${j.a}-${j.b}`).toBeNull();
          }
        }
      }
    }
    expect(joints).toBeGreaterThan(500);
  });

  it('las puertas sin unir están selladas con pared (o con la puerta de servicio)', () => {
    let sealed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const net = world(seed);
      for (const st of net.stations) {
        const b = build(net, st);
        const used = new Set(st.joints.flatMap((j) => [`${j.a}:${j.ca}`, `${j.b}:${j.cb}`]));
        st.modules.forEach((m, mi) => {
          instanceGeometry(m)!.connectors.forEach((c, ci) => {
            if (used.has(`${mi}:${ci}`)) return;
            sealed++;
            const y = (c.level ?? 0) * FLOOR_H + 1;
            for (const { inside, outside } of openingCells(c)) {
              const [dx, dz] = DIRS[c.dir] as [number, number];
              // La puerta de servicio (cerrada y con cerradura) puede caer justo en un conector libre
              const x = c3((inside[0] + outside[0]) / 2 + 0.5);
              const z = c3((inside[1] + outside[1]) / 2 + 0.5);
              const service = b.geo.doors.some(
                (d) =>
                  d.lock &&
                  Math.hypot(d.center.x - x, d.center.z - z) < 1 &&
                  Math.abs(d.center.y - (y - 1)) < 1,
              );
              if (service) continue;
              const from: [number, number, number] = [c3(inside[0] + 0.5), y, c3(inside[1] + 0.5)];
              const dist = Math.hypot(
                c3(outside[0] + 0.5) - from[0],
                c3(outside[1] + 0.5) - from[2],
              );
              expect(
                ray(b.w, from, [dx, 0, dz], dist),
                `${st.id} ${m.module} puerta ${ci}`,
              ).not.toBeNull();
            }
          });
        });
      }
    }
    expect(sealed).toBeGreaterThan(200);
  });

  // Una prueba por semilla: cada una cabe de sobra en el tiempo límite incluso en un CI lento
  it.each([5, 42, 99, 7, 123])(
    'un jugador (cápsula con el controlador del juego) llega andando a todos los módulos, subiendo y bajando escaleras (semilla %i)',
    (seed) => {
      const net = world(seed);
      const failures: string[] = [];
      for (const st of net.stations) {
        const failure = walkEverywhere(build(net, st));
        if (failure) failures.push(`semilla ${seed} ${st.id} (${st.style}): ${failure}`);
      }
      expect(failures).toEqual([]);
      expect(net.stations.length).toBeGreaterThan(10);
    },
    300_000,
  );

  it('con los tornos cerrados no se cruza, y se llega andando a un pulsador de emergencia', () => {
    let lines = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const net = world(seed);
      for (const st of net.stations) {
        const b = build(net, st);
        const line = b.geo.gates;
        if (!line) continue;
        lines++;
        let near = Infinity;
        let crossed = false;
        const side = Math.sign(b.geo.spawn.z - line.z);
        const from = Math.min(...line.lanes.map((l) => l.box.x));
        const to = Math.max(...line.lanes.map((l) => l.box.x));
        walkEverywhere(b, {
          turnstiles: 'closed',
          visit: (p) => {
            if (Math.abs(p.y - 0.9 - line.y) > 1) return;
            // Frente a los pasos, al otro lado de la línea: se ha colado
            const beyond = (line.z - p.z) * side;
            if (p.x > from && p.x < to && beyond > 0.8 && beyond < 4) crossed = true;
            for (const button of line.buttons)
              near = Math.min(near, Math.hypot(p.x - button.x, p.z - button.z));
          },
        });
        expect(near, `semilla ${seed} ${st.id}`).toBeLessThan(1.8);
        expect(crossed, `semilla ${seed} ${st.id}: se cuela`).toBe(false);
        if (lines >= 14) return;
      }
    }
    expect(lines).toBeGreaterThan(4);
  }, 300_000);

  it('el escondite: la persiana cierra el paso, y abierta se llega al premio y a la taquilla', () => {
    let gates = 0;
    let lockers = 0;
    let stations = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const net = world(seed);
      for (const st of net.stations) {
        stations++;
        const geo = computeStationGeometry(st, { isStart: st.id === net.startStation });
        const site = geo.cache;
        if (!site) continue;
        const w = new RAPIER.World({ x: 0, y: 0, z: 0 });
        const physics = createStationPhysics(RAPIER, w, geo);
        w.step();
        const { x: nx, z: nz } = site.normal;
        const where = `semilla ${seed} ${st.id}`;
        if (site.type === 'locker') {
          lockers++;
          // Delante de la taquilla no hay nada: se llega a ella
          const front = { x: site.x + nx * 0.9, z: site.z + nz * 0.9 };
          const from = { x: site.x + nx * 1.4, y: site.y, z: site.z + nz * 1.4 };
          const end = walk(w, from, front);
          expect(Math.hypot(end.x - front.x, end.z - front.z), where).toBeLessThan(0.3);
          continue;
        }
        gates++;
        const out = { x: site.x + nx * 1.4, y: site.y, z: site.z + nz * 1.4 };
        const through: [number, number, number] = [-nx, 0, -nz];
        expect(ray(w, [out.x, site.y + 1, out.z], through, 2.8), where).not.toBeNull();
        physics.openGate();
        w.step();
        expect(ray(w, [out.x, site.y + 1, out.z], through, 2.8), where).toBeNull();
        // Cruzando la puerta se llega a distancia de brazo del premio
        const state = makeCharacter(w, out);
        const inside = { x: site.x - nx * 1.4, z: site.z - nz * 1.4 };
        walk(w, out, inside, state);
        const t = state.body.translation();
        const end = walk(w, { x: t.x, z: t.z }, { x: site.item.x, z: site.item.z }, state);
        // (la mano llega a 2,6 m desde los ojos, unos 2,2 m en planta hasta algo en el suelo)
        expect(Math.hypot(end.x - site.item.x, end.z - site.item.z), where).toBeLessThan(2);
      }
    }
    expect(gates).toBeGreaterThan(50);
    expect(lockers).toBeGreaterThan(50);
    expect((gates + lockers) / stations).toBeGreaterThan(0.95);
  }, 300_000);

  it('en la sala de cocheras se llega andando delante de cada manivela y se ve sin nada por medio', () => {
    let rooms = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const net = world(seed);
      const key = net.keys.find((k) => k.room === 'depot_panel')!;
      const st = net.stations.find((s) => s.id === key.station)!;
      const b = build(net, st);
      const room = b.geo.rooms.find((r) => r.kind === 'depot_panel')!;
      const panel = room.panel!;
      expect(panel).toBeDefined();

      // La consola entera cae dentro de las celdas de la sala
      const m = st.modules.find((x) => x.rooms?.[0] === 'depot_panel')!;
      const g = instanceGeometry(m)!;
      const inRoom = (x: number, z: number): boolean =>
        g.cells.some(([i, j]) => Math.floor(x / CELL) === i && Math.floor(z / CELL) === j);
      for (const box of [panel.base, panel.board]) {
        for (const [x, z] of [
          [box.x - box.sx / 2, box.z - box.sz / 2],
          [box.x + box.sx / 2, box.z + box.sz / 2],
        ] as [number, number][]) {
          expect(inRoom(x, z), `semilla ${seed}`).toBe(true);
        }
      }

      // Entra por la puerta y se coloca delante de cada manivela
      const door = openingCells(g.connectors[0] as Connector)[0]!.inside;
      const base = g.floor * FLOOR_H;
      const state = makeCharacter(b.w, {
        x: c3(door[0] + 0.5),
        y: base,
        z: c3(door[1] + 0.5),
      });
      let at = { x: c3(door[0] + 0.5), z: c3(door[1] + 0.5) };
      for (const [n, h] of panel.handles.entries()) {
        const front = { x: h.x + panel.front.x * 0.9, z: h.z + panel.front.z * 0.9 };
        const end = walk(b.w, at, front, state);
        expect(
          Math.hypot(end.x - front.x, end.z - front.z),
          `semilla ${seed} manivela ${n}`,
        ).toBeLessThan(0.3);
        at = { x: end.x, z: end.z };
        // Desde ahí (ojos a 1,6 m) la manivela se ve: ningún obstáculo a más de 0,7 m de ella
        const eye: [number, number, number] = [end.x, base + 1.6, end.z];
        const to = [h.x - eye[0], h.y - eye[1], h.z - eye[2]] as [number, number, number];
        const dist = Math.hypot(...to);
        const dir = to.map((v) => v / dist) as [number, number, number];
        const hit = b.w.castRay(
          new RAPIER.Ray({ x: eye[0], y: eye[1], z: eye[2] }, { x: dir[0], y: dir[1], z: dir[2] }),
          dist,
          true,
          undefined,
          undefined,
          state.collider, // el propio jugador no tapa su mirada
        );
        expect(!hit || hit.timeOfImpact >= dist - 0.7, `semilla ${seed} manivela ${n}`).toBe(true);
      }
      rooms++;
    }
    expect(rooms).toBe(60);
  }, 300_000);

  it('no se puede caer a la vía desde el andén (barrera)', () => {
    const net = world(42);
    let tested = 0;
    for (const st of net.stations) {
      for (const stop of computeStationGeometry(st).trainStops) {
        const b = build(net, st);
        const [dx, dz] = DIRS[stop.platformSide] as [number, number];
        // Empieza en el andén y camina hacia la vía y mucho más allá
        const start = { x: stop.position.x + dx * CELL, z: stop.position.z + dz * CELL };
        const end = walk(b.w, start, {
          x: stop.position.x - dx * CELL * 2,
          z: stop.position.z - dz * CELL * 2,
        });
        expect(end.y).toBeGreaterThan(0.5); // sigue en el andén (centro de la cápsula a ~0,85)
        tested++;
      }
    }
    expect(tested).toBeGreaterThan(5);
  });

  it('quitar la barrera de un andén permite entrar en la vía (el sistema de trenes la abrirá)', () => {
    const net = world(42);
    const st = net.stations.find((s) => s.platforms.length > 0)!;
    const stop = computeStationGeometry(st).trainStops[0]!;
    const b = build(net, st);
    for (const c of b.physics.barriers.get(stop.platform) ?? []) b.w.removeCollider(c, true);
    b.w.step();
    const [dx, dz] = DIRS[stop.platformSide] as [number, number];
    const start = { x: stop.position.x + dx * CELL, z: stop.position.z + dz * CELL };
    const end = walk(b.w, start, { x: stop.position.x - dx * 0.5, z: stop.position.z - dz * 0.5 });
    expect(end.y).toBeLessThan(0.3); // cayó a la vía
  });
});

describe('túneles de las vías', () => {
  it('cada vía es pasante: túnel libre por detrás (de donde llega) y por delante (adonde se va), más largo que la niebla', () => {
    let stops = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const net = world(seed);
      for (const st of net.stations) {
        const b = build(net, st);
        expect(b.geo.tunnels.length).toBeGreaterThanOrEqual(b.geo.trainStops.length);
        for (const stop of b.geo.trainStops) {
          const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
          for (const [name, sign] of [
            ['detrás', -1],
            ['delante', 1],
          ] as const) {
            const hit = ray(
              b.w,
              [stop.position.x, 2, stop.position.z],
              [sign * dx, 0, sign * dz],
              300,
            );
            expect(hit, `${seed}/${stop.platform}: el túnel de ${name} no termina`).not.toBeNull();
            // El tren se pierde en la niebla (20 m como mucho) antes de llegar al fondo del túnel
            expect(
              hit!.timeOfImpact,
              `${seed}/${stop.platform}: túnel de ${name} corto`,
            ).toBeGreaterThan(40);
          }
          stops++;
        }
      }
    }
    expect(stops).toBeGreaterThan(50);
  });

  it('el túnel es negro: sus paredes, suelo y techo son de material «tunnel» y no hay luces dentro', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const net = world(seed);
      for (const st of net.stations) {
        const geo = computeStationGeometry(st);
        for (const t of geo.tunnels) {
          const [dx, dz] = DIR_VEC[t.dir] as readonly [number, number];
          const sign = dx + dz; // +1 hacia +X/+Z, −1 hacia −X/−Z
          const inside = (x: number, z: number) => {
            const along = dx !== 0 ? x : z;
            const across = dx !== 0 ? z : x;
            return (
              (along - t.mouth) * sign > -TUNNEL_BLACK_CELLS * 3 &&
              // solo el túnel (boca y tramo profundo); más allá puede haber otro módulo en línea
              (along - t.mouth) * sign < t.length &&
              across > t.across[0] &&
              across < t.across[1]
            );
          };
          for (const f of geo.fixtures.filter((f) => f.y > -PIT_DEPTH && f.y < FLOOR_H))
            expect(inside(f.x, f.z), `${seed}/${st.id}: luz en el túnel`).toBe(false);
        }
        const black = geo.walls.filter((w) => w.mat === 'tunnel');
        expect(black.length).toBeGreaterThanOrEqual(geo.tunnels.length * 3);
        expect(geo.pitFloors.some((f) => f.mat === 'tunnel')).toBe(true);
        expect(geo.ceilings.some((c) => c.mat === 'tunnel')).toBe(true);
      }
    }
  });
});

/**
 * Teletransporte correcto de un cuerpo cinemático: hay que fijar también la traslación pendiente
 * (si no, el siguiente step lo devuelve) y dar un step para que el collider adopte la nueva posición
 * antes de calcular movimientos con el controlador.
 */
function teleport(
  w: RAPIER.World,
  body: RAPIER.RigidBody,
  p: { x: number; y: number; z: number },
): void {
  body.setTranslation(p, true);
  body.setNextKinematicTranslation(p);
  w.step();
}

const STRIDE = 2.2 / 60; // metros por frame al caminar

/** Mueve una cápsula como la del juego (60 fps, caminando a 2,2 m/s) hacia `to`. Devuelve su posición final. */
function walk(
  w: RAPIER.World,
  from: { x: number; y?: number; z: number },
  to: { x: number; z: number },
  state?: {
    body: RAPIER.RigidBody;
    collider: RAPIER.Collider;
    kcc: RAPIER.KinematicCharacterController;
  },
): { x: number; y: number; z: number } {
  const s = state ?? makeCharacter(w, from);
  if (state) {
    teleport(w, s.body, { x: from.x, y: s.body.translation().y, z: from.z });
  }
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.ceil(dist / STRIDE) + 30;
  for (let n = 0; n < steps; n++) {
    const t = s.body.translation();
    const left = Math.hypot(to.x - t.x, to.z - t.z);
    const stride = Math.min(STRIDE, left);
    const vx = left > 1e-6 ? ((to.x - t.x) / left) * stride : 0;
    const vz = left > 1e-6 ? ((to.z - t.z) / left) * stride : 0;
    s.kcc.computeColliderMovement(s.collider, {
      x: vx,
      y: s.kcc.computedGrounded() ? 0 : -0.2,
      z: vz,
    });
    const m = s.kcc.computedMovement();
    s.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    w.step();
  }
  return s.body.translation();
}

function makeCharacter(w: RAPIER.World, at: { x: number; y?: number; z: number }) {
  const body = w.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, (at.y ?? 0) + 0.9, at.z),
  );
  const collider = w.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.3), body);
  const kcc = w.createCharacterController(0.02);
  kcc.setSlideEnabled(true);
  kcc.enableAutostep(0.3, 0.1, false);
  kcc.enableSnapToGround(0.2);
  return { body, collider, kcc };
}

/** Paso (m) de la rejilla de exploración: pasa por el centro de las celdas y de las puertas. */
const GRID = 1.5;

/**
 * Explora la estación andando desde donde se aparece (sin mapa: solo la física), con los tornos
 * abiertos. Devuelve los módulos a los que no se ha llegado, o `null`.
 */
function walkEverywhere(
  b: Built,
  opts: { turnstiles?: 'closed'; visit?: (p: { x: number; y: number; z: number }) => void } = {},
): string | null {
  const geos = b.station.modules.map((m) => instanceGeometry(m)!);
  if (opts.turnstiles !== 'closed') b.physics.openTurnstiles();
  b.w.step();
  const spawn = b.geo.spawn;
  const state = makeCharacter(b.w, spawn);
  b.w.step();
  const key = (p: { x: number; y: number; z: number }): string =>
    `${Math.round(p.x / GRID)},${Math.round((p.y - 0.9) / 1.5)},${Math.round(p.z / GRID)}`;
  const start = { x: spawn.x, y: spawn.y + 0.9, z: spawn.z };
  const seen = new Set([key(start)]);
  const queue = [start];
  const reached = new Set<number>();
  const cells = new Map<string, number[]>();
  geos.forEach((g, mi) => {
    const add = (i: number, j: number, f: number): void => {
      const k = `${i},${f},${j}`;
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(mi);
    };
    for (const [i, j] of g.cells) add(i, j, g.floor);
    for (const [i, j] of g.below) add(i, j, g.floor - 1);
    // Las escaleras ocupan dos alturas
    if (g.def.category === 'stair') for (const [i, j] of g.cells) add(i, j, g.floor + 1);
  });
  const note = (p: { x: number; y: number; z: number }): void => {
    opts.visit?.(p);
    const f = Math.floor((p.y - 0.9 + 1.5) / FLOOR_H);
    for (const mi of cells.get(`${Math.floor(p.x / CELL)},${f},${Math.floor(p.z / CELL)}`) ?? [])
      reached.add(mi);
  };
  note(start);

  for (let q = 0; q < queue.length && reached.size < geos.length; q++) {
    const at = queue[q]!;
    for (const [dx, dz] of DIRS) {
      const to = {
        x: (Math.round(at.x / GRID) + dx) * GRID,
        z: (Math.round(at.z / GRID) + dz) * GRID,
      };
      teleport(b.w, state.body, at);
      let p = at;
      for (let n = 0; n < 8; n++) {
        const t = state.body.translation();
        const left = Math.hypot(to.x - t.x, to.z - t.z);
        if (left < 0.05) break;
        const stride = Math.min(0.25, left);
        state.kcc.computeColliderMovement(state.collider, {
          x: ((to.x - t.x) / left) * stride,
          // Como el jugador: la gravedad solo en el aire
          y: state.kcc.computedGrounded() ? 0 : -0.25,
          z: ((to.z - t.z) / left) * stride,
        });
        const m = state.kcc.computedMovement();
        const next = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z };
        state.body.setNextKinematicTranslation(next);
        b.w.step();
        p = next;
      }
      const k = key(p);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push(p);
      note(p);
    }
  }
  const missing = geos.flatMap((g, mi) =>
    reached.has(mi) ? [] : [`${b.station.modules[mi]!.module} (planta ${g.floor})`],
  );
  return missing.length ? `sin llegar a ${missing.join(', ')}` : null;
}
