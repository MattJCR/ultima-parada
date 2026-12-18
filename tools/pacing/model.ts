/**
 * Simulador de ritmo: cuánto reloj de run cuesta cada cosa, con las reglas reales (horarios de
 * trenes, atajos, candados, requisitos de las salas, puzle) y las distancias de cada estación. No
 * juega: busca la ruta más corta en el tiempo y, aparte, modela a alguien que explora sin saber
 * dónde está nada. Los trayectos en vagón no cuentan para el reloj, como en el juego.
 *
 * Supuestos (todos ajustables en `ASSUMED`): los muebles no estorban, se conoce la ruta real de
 * cada tren (los paneles que mienten no engañan) y nadie se distrae con las anomalías.
 */
import { computeStationGeometry, connectorEdges } from '../../src/world/stationGeometry';
import { platformSpawn } from '../../src/world/trainMesh';
import { runSeed } from '../../src/core/prng';
import { newSave } from '../../src/core/save';
import { RUN_DURATION, TRAINS } from '../../src/core/tension';
import { PLAYER } from '../../src/player/controller';
import { CELL, FLOOR_H, cellKey, rotateCells } from '../../src/gen/geometry';
import { instanceGeometry } from '../../src/gen/layout';
import { FUSES_NEEDED, planFuses, type Pickup } from '../../src/gen/consumables';
import { DEPOT_PUZZLE, planDepotPuzzle, solveSequence } from '../../src/gen/puzzles';
import { parsePlatform, planArrivals, type TrainArrival } from '../../src/gen/trains';
import { generateWorld } from '../../src/gen/world';
import type { Connector } from '../../src/gen/modules';
import type { KeyId, Network, RunState, Station, StationId } from '../../src/gen/types';
import { checkDescend, checkKeyPickup, verticalEdge } from '../../src/systems/access';

/** Fracción del tiempo que se puede ir corriendo sin parar, con la resistencia del jugador. */
const running = 1 / PLAYER.recoverSeconds / (1 / PLAYER.runSeconds + 1 / PLAYER.recoverSeconds);

export const ASSUMED = {
  /** Velocidad de quien conoce el juego: corre siempre que puede (m/s de media). */
  expertSpeed: running * PLAYER.runSpeed + (1 - running) * PLAYER.walkSpeed,
  /** Quien explora va andando. */
  explorerSpeed: PLAYER.walkSpeed,
  /** Coger una llave, un fusible o usar el panel de salida (s). */
  pickupSeconds: 3,
  /** Cada giro de manivela del puzle, sabiendo la solución (s). */
  crankSeconds: 3,
  /** Lo que tarda en deducir el puzle quien no la sabe (s). Es una suposición, sin medir. */
  puzzleDiscoverySeconds: 180,
  /** Mirar cada sala al explorar (s). */
  lookSeconds: 4,
};

const KEYS: readonly KeyId[] = ['card_blue', 'lever_l2', 'pass_l4', 'card_red'];
const bit = (k: KeyId): number => 1 << KEYS.indexOf(k);
const heldKeys = (mask: number): KeyId[] => KEYS.filter((k) => mask & bit(k));

interface Point {
  x: number;
  /** Altura (m): dice en qué planta está. Sin ella, la de los andenes. */
  y?: number;
  z: number;
}

/** Planta de un punto: galería (−1), andenes (0) o vestíbulo (+1). */
const floorOf = (p: Point): number => Math.floor(((p.y ?? 0) + 1.5) / FLOOR_H);

interface StationMap {
  station: Station;
  /** Metros andando entre dos puntos. */
  distance(a: Point, b: Point): number;
  /** Punto de cada andén (por línea): donde se sube y se baja. */
  platforms: Map<string, Point>;
  spawn: Point;
  landing: Point | null;
  /** Puertas que bajan, por estación de destino. */
  downs: Map<StationId, Point>;
  rooms: Map<string, Point>;
  /** Centro pisable de cada módulo: lo que hay que recorrer para verlo todo. */
  modules: Point[];
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** Rejilla pisable de una estación (celdas de 3 m por planta) y distancias andando. */
function mapStation(station: Station, isStart: boolean): StationMap {
  const geo = computeStationGeometry(station, { isStart });
  const geos = station.modules.map((m) => instanceGeometry(m)!);
  const key = (i: number, j: number, f: number): string => `${i},${j},${f}`;
  const walkable = new Map<string, number>(); // celda y planta → módulo
  /** Escaleras: celdas que suben de una planta a la de encima. */
  const climbs = new Set<string>();
  geos.forEach((g, mi) => {
    const k = station.modules[mi]!.rotation;
    const cellsOf = (r: { x0: number; x1: number; z0: number; z1: number }): [number, number][] => {
      const local: [number, number][] = [];
      for (let i = r.x0; i < r.x1; i++) for (let j = r.z0; j < r.z1; j++) local.push([i, j]);
      return rotateCells(local, k, g.offset) as [number, number][];
    };
    const open = (cells: readonly (readonly [number, number])[], f: number): void => {
      for (const [i, j] of cells) walkable.set(key(i, j, f), mi);
    };
    const pit = new Set(g.pit.map(([i, j]) => cellKey(i, j)));
    open(
      g.cells.filter(([i, j]) => !pit.has(cellKey(i, j))),
      g.floor,
    );
    open(g.below, g.floor - 1);
    for (const d of g.def.decks ?? []) open(cellsOf(d), g.floor + d.level);
    for (const flight of g.def.flights ?? []) {
      const cells = cellsOf(flight);
      const from = g.floor + flight.level;
      open(cells, from);
      open(cells, from + 1);
      for (const [i, j] of cells) climbs.add(key(i, j, from));
    }
    // El paso a nivel cruza las vías
    const row = g.def.crossingRow;
    if (row !== undefined) open(cellsOf({ x0: 2, x1: 4, z0: row, z1: row + 1 }), g.floor);
  });
  const openings = new Set<string>();
  for (const j of station.joints) {
    const c = geos[j.a]!.connectors[j.ca] as Connector;
    for (const e of connectorEdges(c)) openings.add(`${e.key}@${c.level ?? 0}`);
  }
  const edge = (i: number, j: number, di: number, dj: number): string =>
    di !== 0 ? `X:${di > 0 ? i + 1 : i}:${j}` : `Z:${i}:${dj > 0 ? j + 1 : j}`;

  const cellOf = (p: Point): string => {
    const [ci, cj] = [Math.floor(p.x / CELL), Math.floor(p.z / CELL)];
    const f = floorOf(p);
    for (let r = 0; r <= 2; r++)
      for (let di = -r; di <= r; di++)
        for (let dj = -r; dj <= r; dj++)
          if (walkable.has(key(ci + di, cj + dj, f))) return key(ci + di, cj + dj, f);
    throw new Error(`${station.id}: punto fuera de la estación (${p.x}, ${p.y}, ${p.z})`);
  };

  const cache = new Map<string, Map<string, number>>();
  const from = (source: string): Map<string, number> => {
    let dist = cache.get(source);
    if (dist) return dist;
    dist = new Map([[source, 0]]);
    const open = new Set([source]);
    const relax = (next: string, d: number): void => {
      if (d < (dist!.get(next) ?? Infinity)) {
        dist!.set(next, d);
        open.add(next);
      }
    };
    while (open.size) {
      let best = '';
      for (const c of open) if (!best || dist.get(c)! < dist.get(best)!) best = c;
      open.delete(best);
      const [i, j, f] = best.split(',').map(Number) as [number, number, number];
      const mod = walkable.get(best)!;
      const here = dist.get(best)!;
      // Subir o bajar un tramo de escalera cuesta lo que se anda por él
      if (climbs.has(best)) relax(key(i, j, f + 1), here + FLOOR_H);
      if (climbs.has(key(i, j, f - 1))) relax(key(i, j, f - 1), here + FLOOR_H);
      for (const [di, dj] of STEPS) {
        const next = key(i + di, j + dj, f);
        const other = walkable.get(next);
        if (other === undefined) continue;
        if (di !== 0 && dj !== 0) {
          // En diagonal solo dentro de una misma sala (sin cortar esquinas)
          if (other !== mod) continue;
          if (walkable.get(key(i + di, j, f)) !== mod) continue;
          if (walkable.get(key(i, j + dj, f)) !== mod) continue;
        } else if (other !== mod && !openings.has(`${edge(i, j, di, dj)}@${f}`)) continue;
        relax(next, here + CELL * Math.hypot(di, dj));
      }
    }
    cache.set(source, dist);
    return dist;
  };

  const platforms = new Map<string, Point>();
  for (const stop of geo.trainStops)
    platforms.set(parsePlatform(stop.platform).line, platformSpawn(stop).position);

  return {
    station,
    platforms,
    spawn: geo.spawn,
    landing: geo.landing,
    downs: new Map(
      geo.verticals
        .filter((v) => v.direction === 'down')
        .map((v) => [
          v.peer,
          { x: v.portal.x + v.portal.nx, y: v.box.y - 1, z: v.portal.z + v.portal.nz },
        ]),
    ),
    rooms: new Map(geo.rooms.map((r) => [r.kind, { x: r.item.x, y: r.item.y, z: r.item.z }])),
    modules: geos.map((g, mi) => {
      const own = g.cells.filter(([i, j]) => walkable.get(key(i, j, g.floor)) === mi);
      const ci = own.reduce((a, c) => a + c[0], 0) / own.length;
      const cj = own.reduce((a, c) => a + c[1], 0) / own.length;
      const [i, j] = own.reduce((a, c) =>
        Math.hypot(c[0] - ci, c[1] - cj) < Math.hypot(a[0] - ci, a[1] - cj) ? c : a,
      );
      return { x: (i + 0.5) * CELL, y: g.floor * FLOOR_H, z: (j + 0.5) * CELL };
    }),
    distance(a, b) {
      const [ca, cb] = [cellOf(a), cellOf(b)];
      if (ca === cb) return Math.hypot(a.x - b.x, a.z - b.z);
      const d = from(ca).get(cb);
      if (d === undefined) throw new Error(`${station.id}: no se puede ir de ${ca} a ${cb}`);
      return d;
    },
  };
}

export interface World {
  seed: number;
  net: Network;
  maps: Map<StationId, StationMap>;
}

export function loadWorld(seed: number): World {
  const net = generateWorld(seed).network;
  return {
    seed,
    net,
    maps: new Map(net.stations.map((s) => [s.id, mapStation(s, s.id === net.startStation)])),
  };
}

/** Situación del jugador simulado. `node`: `plat:<línea>`, `room:<sala>`, `fuse:<n>`… */
export interface State {
  station: StationId;
  node: string;
  keys: number;
  fuses: number;
  /** Acaba de bajarse de un tren: no puede volver al que ya estaba en ese andén. */
  fromTrain: boolean;
}

export interface Result {
  state: State;
  /** Reloj de run (s) y segundos en vagón (no cuentan). */
  clock: number;
  ride: number;
  /** De `clock`, cuánto es andar y cuánto esperar en el andén. */
  walked: number;
  waited: number;
  /** Reloj al conseguir cada llave. */
  got: Partial<Record<KeyId, number>>;
}

export interface Options {
  speed: number;
  /** Número de la primera run: cambia horarios y fusibles. */
  run: number;
  /** ¿Hay trenes directos (atajos)? */
  express: boolean;
  /**
   * Cuánto pesa un segundo de vagón frente a uno de reloj al elegir ruta: 0 = solo el reloj
   * (trayectos tan largos como haga falta); 1 = el menor tiempo real.
   */
  rideWeight?: number;
}

export function startState(world: World, keys: readonly KeyId[] = []): State {
  return {
    station: world.net.startStation,
    node: 'spawn',
    keys: keys.reduce((m, k) => m | bit(k), 0),
    fuses: 0,
    fromTrain: false,
  };
}

/**
 * Horario de un andén a partir de un instante. Acabada la run siguen los de la run siguiente,
 * para poder medir también lo que no cabe en una sola.
 */
function timetable(world: World, opts: Options) {
  const cache = new Map<string, TrainArrival[]>();
  return function* (platform: string, keys: KeyId[], after: number): Generator<TrainArrival> {
    for (let r = Math.floor(after / RUN_DURATION); r < 12; r++) {
      const id = `${r}:${platform}:${keys.join()}`;
      let list = cache.get(id);
      if (!list) {
        list = planArrivals(world.net, runSeed(world.seed, opts.run + r), platform, keys).map(
          (a) => ({ ...a, time: a.time + r * RUN_DURATION }),
        );
        cache.set(id, list);
      }
      yield* list;
    }
  };
}

/** Cola de prioridad mínima: reloj, más lo que pese el vagón. */
class Heap {
  private readonly items: Result[] = [];
  constructor(private readonly rideWeight: number) {}
  private cost(r: Result): number {
    return r.clock + this.rideWeight * r.ride;
  }
  get size(): number {
    return this.items.length;
  }
  push(item: Result): void {
    const a = this.items;
    let i = a.push(item) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cost(a[p]!) <= this.cost(item)) break;
      a[i] = a[p]!;
      i = p;
    }
    a[i] = item;
  }
  pop(): Result {
    const a = this.items;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && this.cost(a[c + 1]!) < this.cost(a[c]!)) c++;
        if (this.cost(a[c]!) >= this.cost(last)) break;
        a[i] = a[c]!;
        i = c;
      }
      a[i] = last;
    }
    return top;
  }
}

function pointOf(map: StationMap, node: string, fuses: readonly Pickup[]): Point {
  const [kind, arg] = node.split(':') as [string, string];
  if (kind === 'spawn') return map.spawn;
  if (kind === 'landing') return map.landing!;
  if (kind === 'plat') return map.platforms.get(arg)!;
  if (kind === 'down') return map.downs.get(arg)!;
  if (kind === 'room') return map.rooms.get(arg)!;
  if (kind === 'fuse') return fuses[Number(arg)]!;
  return map.modules[Number(arg)]!;
}

const count = (mask: number): number => (mask ? (mask & 1) + count(mask >> 1) : 0);

/** La forma más rápida (en reloj de run) de llegar a cumplir `goal`, o `null` si no hay. */
export function solve(
  world: World,
  from: State,
  goal: (s: State) => boolean,
  opts: Options,
  start: { clock: number; ride: number } = { clock: 0, ride: 0 },
): Result | null {
  const { net, maps } = world;
  const arrivals = timetable(world, opts);
  const fuses = planFuses(net, runSeed(world.seed, opts.run));
  const puzzle = planDepotPuzzle(net.worldSeed);
  const turns = solveSequence(puzzle.moves, puzzle.start)!.length;

  const seen = new Set<string>();
  const heap = new Heap(opts.rideWeight ?? 0.05); // a igual reloj, menos vagón
  heap.push({ state: from, ...start, walked: 0, waited: 0, got: {} });

  while (heap.size) {
    const here = heap.pop();
    const s = here.state;
    const id = `${s.station}|${s.node}|${s.keys}|${s.fuses}|${s.fromTrain}`;
    if (seen.has(id)) continue;
    seen.add(id);
    if (goal(s)) return here;

    const map = maps.get(s.station)!;
    const at = pointOf(map, s.node, fuses);
    const walk = (node: string): void => {
      if (node === s.node) return;
      const seconds = map.distance(at, pointOf(map, node, fuses)) / opts.speed;
      heap.push({
        ...here,
        state: { ...s, node, fromTrain: false },
        clock: here.clock + seconds,
        walked: here.walked + seconds,
      });
    };

    for (const line of map.platforms.keys()) walk(`plat:${line}`);
    for (const peer of map.downs.keys()) walk(`down:${peer}`);
    for (const room of map.rooms.keys()) walk(`room:${room}`);
    const wantsFuses = !(s.keys & bit('pass_l4')) && count(s.fuses) < FUSES_NEEDED;
    if (wantsFuses)
      fuses.forEach((f, n) => {
        if (f.station === s.station && !(s.fuses & (1 << n))) walk(`fuse:${n}`);
      });

    const [kind, arg] = s.node.split(':') as [string, string];
    const save = newSave(world.seed);
    save.persistentUnlocks = heldKeys(s.keys).map((k) => `key:${k}`);

    if (kind === 'fuse' && wantsFuses) {
      const n = Number(arg);
      if (!(s.fuses & (1 << n)))
        heap.push({
          ...here,
          state: { ...s, fuses: s.fuses | (1 << n) },
          clock: here.clock + ASSUMED.pickupSeconds,
        });
    }
    if (kind === 'room') {
      const placed = net.keys.find((k) => k.station === s.station && k.room === arg);
      if (placed && !(s.keys & bit(placed.key))) {
        const run: RunState = {
          runNumber: opts.run,
          runSeed: 0,
          elapsed: here.clock,
          inventory: Array.from({ length: count(s.fuses) }, () => 'fuse'),
          collected: [],
          puzzleState: {},
          solved: placed.requires?.type === 'puzzle' ? [DEPOT_PUZZLE] : [],
        };
        if (checkKeyPickup(placed, save, run).ok) {
          const work =
            ASSUMED.pickupSeconds +
            (placed.requires?.type === 'puzzle' ? turns * ASSUMED.crankSeconds : 0);
          heap.push({
            ...here,
            state: { ...s, keys: s.keys | bit(placed.key) },
            clock: here.clock + work,
            got: { ...here.got, [placed.key]: here.clock + work },
          });
        }
      }
    }
    if (kind === 'down') {
      const e = verticalEdge(net, s.station, arg);
      if (e && checkDescend(e, net, save).ok)
        heap.push({
          ...here,
          state: { ...s, station: arg, node: 'landing', fromTrain: false },
          clock: here.clock + 1,
        });
    }
    if (kind === 'plat') {
      const keys = opts.express ? heldKeys(s.keys) : [];
      let looked = 0;
      for (const a of arrivals(`${s.station}/${arg}`, keys, here.clock)) {
        const doorsOpen = a.time + TRAINS.arriveSeconds + 1;
        const doorsClose = a.time + TRAINS.arriveSeconds + TRAINS.dwellSeconds - 1;
        if (doorsClose < here.clock || (s.fromTrain && a.time <= here.clock)) continue;
        const board = Math.max(here.clock, doorsOpen);
        let ride = 0;
        a.legs.forEach((leg, n) => {
          ride += leg.seconds + (n > 0 ? TRAINS.carDwellSeconds : 0);
          heap.push({
            ...here,
            state: {
              ...s,
              station: leg.to,
              node: `plat:${leg.line ?? a.line}`,
              fromTrain: true,
            },
            clock: board,
            ride: here.ride + ride,
            waited: here.waited + (board - here.clock),
          });
        });
        if (++looked === 12) break; // de sobra para que salga cada destino de la línea
      }
    }
  }
  return null;
}

/** Objetivo: estar en la sala de la salida. */
export const atExit =
  (world: World) =>
  (s: State): boolean =>
    s.station === world.net.exit!.station && s.node === 'room:exit';

export const holding =
  (key: KeyId) =>
  (s: State): boolean =>
    (s.keys & bit(key)) !== 0;

/**
 * Los fusibles cambian de sitio en cada run: ni quien conoce el juego sabe dónde están. Segundos
 * de reloj que se pierden buscándolos (recorriendo salas del Nivel -3, corriendo) frente a ir
 * directo a ellos, desde la llegada al nivel hasta tener el pase de la Línea 4.
 */
export function fuseSearchPenalty(world: World, run: number): number {
  const { net, maps } = world;
  const opts: Options = { speed: ASSUMED.expertSpeed, run, express: false };
  const fuses = planFuses(net, runSeed(world.seed, run));
  const entry = [...maps.values()].find((m) => m.station.level === 3 && m.landing)!;
  const keys = bit('card_blue') | bit('lever_l2');
  const start: State = {
    station: entry.station.id,
    node: 'landing',
    keys,
    fuses: 0,
    fromTrain: false,
  };
  const known = solve(world, start, holding('pass_l4'), opts)!.clock;

  const visited = new Set<StationId>();
  let map = entry;
  let at: Point = entry.landing!;
  let clock = 0;
  let collected = 0;
  while (collected < FUSES_NEEDED) {
    visited.add(map.station.id);
    // Solo las salas donde puede haber fusibles (ni andenes ni enlaces)
    const pending = map.modules
      .map((p, n) => ({ p, cells: instanceGeometry(map.station.modules[n]!)! }))
      .filter((m) => !['platform', 'vertical', 'stair'].includes(m.cells.def.category));
    while (pending.length && collected < FUSES_NEEDED) {
      let best = 0;
      for (let i = 1; i < pending.length; i++)
        if (map.distance(at, pending[i]!.p) < map.distance(at, pending[best]!.p)) best = i;
      const { p, cells } = pending.splice(best, 1)[0]!;
      clock += map.distance(at, p) / opts.speed;
      at = p;
      for (const f of fuses)
        if (
          f.station === map.station.id &&
          floorOf(f) === cells.floor &&
          cells.cells.some(([i, j]) => i === Math.floor(f.x / CELL) && j === Math.floor(f.z / CELL))
        ) {
          collected++;
          clock += ASSUMED.pickupSeconds;
        }
    }
    if (collected >= FUSES_NEEDED) break;
    const here: State = { ...start, station: map.station.id, node: nearestPlatform(map, at) };
    clock += map.distance(at, pointOf(map, here.node, fuses)) / opts.speed;
    const next = solve(
      world,
      here,
      (s) => s.node.startsWith('plat:') && !visited.has(s.station),
      opts,
      { clock, ride: 0 },
    )!;
    clock = next.clock;
    map = maps.get(next.state.station)!;
    at = pointOf(map, next.state.node, fuses);
  }

  // Con los fusibles encima, al muelle de carga
  const dock = net.keys.find((k) => k.key === 'pass_l4')!.station;
  const here: State = { ...start, station: map.station.id, node: nearestPlatform(map, at) };
  // Las casillas 0..2 marcadas: ya se llevan tres fusibles
  here.fuses = (1 << FUSES_NEEDED) - 1;
  const end =
    map.station.id === dock
      ? clock + map.distance(at, map.rooms.get('cargo_dock')!) / opts.speed + ASSUMED.pickupSeconds
      : solve(world, here, holding('pass_l4'), opts, {
          clock: clock + map.distance(at, pointOf(map, here.node, fuses)) / opts.speed,
          ride: 0,
        })!.clock;
  return Math.max(0, end - known);
}

/**
 * Alguien que no sabe dónde está nada: recorre cada estación entera antes de coger un tren a otra
 * que no haya visto, hasta dar con lo que necesita del nivel y con una bajada. Devuelve los
 * segundos de reloj que le cuesta cada nivel (la primera vez, sin conocimiento previo).
 */
export function explore(world: World, run: number): number[] {
  const { net, maps } = world;
  const opts: Options = { speed: ASSUMED.explorerSpeed, run, express: false };
  const fuses = planFuses(net, runSeed(world.seed, run));
  const times: number[] = [];

  for (let level = 1; level <= 5; level++) {
    const keys = KEYS.slice(0, level - 1);
    const wanted = level < 5 ? KEYS[level - 1]! : null;
    const entry =
      level === 1
        ? maps.get(net.startStation)!
        : [...maps.values()].find((m) => m.station.level === level && m.landing)!;

    const visited = new Set<StationId>();
    let map = entry;
    let at: Point = level === 1 ? map.spawn : map.landing!;
    let clock = 0;
    let collected = 0;
    let found = false; // la sala de la llave (o la salida)
    let dock: StationId | null = null; // muelle de carga visto sin fusibles suficientes
    const downs: StationId[] = [];

    for (;;) {
      visited.add(map.station.id);
      if (map.downs.size) downs.push(map.station.id);
      // Recorrido de la estación: siempre al módulo sin ver más cercano
      const pending = map.modules.map((p, n) => ({ p, n }));
      while (pending.length) {
        let best = 0;
        for (let i = 1; i < pending.length; i++)
          if (map.distance(at, pending[i]!.p) < map.distance(at, pending[best]!.p)) best = i;
        const { p, n } = pending.splice(best, 1)[0]!;
        clock += map.distance(at, p) / opts.speed + ASSUMED.lookSeconds;
        at = p;
        const module = map.station.modules[n]!;
        for (const f of fuses)
          if (
            level === 3 &&
            f.station === map.station.id &&
            floorOf(f) === instanceGeometry(module)!.floor &&
            !['platform', 'vertical', 'stair'].includes(instanceGeometry(module)!.def.category) &&
            instanceGeometry(module)!.cells.some(
              ([i, j]) => i === Math.floor(f.x / CELL) && j === Math.floor(f.z / CELL),
            )
          ) {
            collected++;
            clock += ASSUMED.pickupSeconds;
          }
        const room = module.rooms?.[0];
        const placed = net.keys.find((k) => k.station === map.station.id && k.room === room);
        if (level === 5 && room === 'exit') found = true;
        if (placed && placed.key === wanted) {
          if (placed.requires?.type === 'consumable' && collected < FUSES_NEEDED)
            dock = map.station.id;
          else {
            found = true;
            if (placed.requires?.type === 'puzzle') clock += ASSUMED.puzzleDiscoverySeconds;
          }
        }
        if (found && (level === 5 || downs.length)) break;
      }
      if (found && (level === 5 || downs.length)) break;

      // A la siguiente estación: la sin ver a la que antes se llegue (o de vuelta al muelle)
      const back = dock && collected >= FUSES_NEEDED ? dock : null;
      const here: State = {
        station: map.station.id,
        node: nearestPlatform(map, at),
        keys: keys.reduce((m, k) => m | bit(k), 0),
        fuses: 0,
        fromTrain: false,
      };
      clock += map.distance(at, pointOf(map, here.node, fuses)) / opts.speed;
      const next = solve(
        world,
        here,
        (s) => s.node.startsWith('plat:') && (back ? s.station === back : !visited.has(s.station)),
        opts,
        { clock, ride: 0 },
      );
      if (!next) throw new Error(`semilla ${world.seed}: nivel ${level} sin salida al explorar`);
      clock = next.clock;
      map = maps.get(next.state.station)!;
      at = pointOf(map, next.state.node, fuses);
      if (back) {
        found = true;
        dock = null; // ya recogido: después, a buscar bajada por donde falte
      }
      if (found && (level === 5 || downs.length)) break;
    }

    // Hasta la puerta de bajada más cercana de las que ha visto
    if (level < 5) {
      const here: State = {
        station: map.station.id,
        node: nearestPlatform(map, at),
        keys: KEYS.slice(0, level).reduce((m, k) => m | bit(k), 0),
        fuses: 0,
        fromTrain: false,
      };
      const down = solve(
        world,
        here,
        (s) => s.node.startsWith('down:') && downs.includes(s.station),
        opts,
        { clock: clock + map.distance(at, pointOf(map, here.node, fuses)) / opts.speed, ride: 0 },
      );
      clock = down!.clock;
    }
    times.push(clock);
  }
  return times;
}

function nearestPlatform(map: StationMap, at: Point): string {
  let best = '';
  let bestD = Infinity;
  for (const [line, p] of map.platforms) {
    const d = map.distance(at, p);
    if (d < bestD) [best, bestD] = [`plat:${line}`, d];
  }
  return best;
}
