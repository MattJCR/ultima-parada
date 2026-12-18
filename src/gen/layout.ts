import { Random, subSeed } from '../core/prng';
import { BLUEPRINTS, type Blueprint } from './blueprints';
import {
  CELL,
  FLOOR_H,
  cellKey,
  rotateCells,
  rotationToFace,
  worldCells,
  worldConnector,
  type Dir,
  type Vec,
} from './geometry';
import {
  ROOM_MODULE,
  floorsOf,
  getDef,
  getDefByKey,
  moduleName,
  parseModuleName,
  type Connector,
  type ModuleDef,
} from './modules';
import type { Joint, ModuleInstance, Network, PlatformId, RoomKind, Station } from './types';

/**
 * Generación macro, paso 4: layout de estaciones (GDD, "Pipeline de generación").
 * Ensambla módulos del catálogo por sus conectores sobre una rejilla de 3 m y tres plantas, y
 * rechaza los solapamientos (ocupación de celdas por planta = cajas de colisión simples).
 *
 * Cada estación sigue el plano de su estilo (`blueprints.ts`): vestíbulo arriba con su línea de
 * tornos y las salas de atención al público; escaleras a los andenes, con los cuartos del personal
 * a su altura; y debajo la galería de instalaciones, por donde se sigue bajando.
 */

/** Lado máximo de una estación (celdas de 3 m): 64 = 192 m. Más sería un paseo, no una exploración. */
export const MAX_SPAN_CELLS = 64;
const STATION_ATTEMPTS = 80; // reintentos por estación antes de rendirse
const PLACE_ATTEMPTS = 80; // intentos por módulo antes de dar el intento de estación por perdido
const YARD_ATTEMPTS = 6; // tiradas para encajar la nave en cada estación ya montada
const YARD_SEARCH = 6; // con la estación ya resuelta, cuántas veces más se insiste en que quepa

/** Plantas: galería de servicio, andenes y vestíbulo. */
export const SERVICE_FLOOR = -1;
export const PLATFORM_FLOOR = 0;
export const HALL_FLOOR = 1;

type Extra = Pick<ModuleInstance, 'platforms' | 'rooms' | 'vertical'>;

interface Placed {
  def: ModuleDef;
  k: Dir;
  p: Vec; // desplazamiento en celdas
  floor: number;
  /** Conectores en coordenadas de estación; `level` es la planta absoluta. */
  conns: Connector[];
  /** Claves de las celdas que ocupa (y del túnel reservado). */
  keys: string[];
  used: boolean[];
  extra: Extra;
}

interface OpenConnector {
  mi: number;
  ci: number;
  conn: Connector;
}

const floorKey = (i: number, j: number, floor: number): string => `${i},${j},${floor}`;

/** Celdas (con su planta) que ocupa un módulo colocado, incluido el túnel reservado. */
function occupiedKeys(def: ModuleDef, k: number, p: Vec, floor: number): string[] {
  const out: string[] = [];
  const cells = worldCells(def, k, p);
  for (let f = 0; f < floorsOf(def); f++)
    for (const [i, j] of cells) out.push(floorKey(i, j, floor + f));
  for (const [i, j] of rotateCells(def.below?.cells ?? [], k, p))
    out.push(floorKey(i, j, floor - 1));
  for (const [i, j] of rotateCells(def.reserve ?? [], k, p)) out.push(floorKey(i, j, floor));
  return out;
}

class Builder {
  placed: Placed[] = [];
  occ = new Set<string>();
  joints: Joint[] = [];

  mark(): { m: number; j: number } {
    return { m: this.placed.length, j: this.joints.length };
  }

  rollback(mark: { m: number; j: number }): void {
    while (this.joints.length > mark.j) {
      const j = this.joints.pop() as Joint;
      const older = this.placed[j.a];
      if (older) older.used[j.ca] = false;
    }
    while (this.placed.length > mark.m) {
      const gone = this.placed.pop() as Placed;
      for (const key of gone.keys) this.occ.delete(key);
    }
  }

  /** Centro (en celdas) del primer módulo, el vestíbulo. */
  center(): Vec {
    const hall = this.placed[0];
    if (!hall) return [0, 0];
    const cells = worldCells(hall.def, hall.k, hall.p);
    return [
      cells.reduce((a, c) => a + c[0], 0) / cells.length + 0.5,
      cells.reduce((a, c) => a + c[1], 0) / cells.length + 0.5,
    ];
  }

  open(span: 1 | 2, floor: number): OpenConnector[] {
    const out: OpenConnector[] = [];
    this.placed.forEach((pl, mi) =>
      pl.conns.forEach((conn, ci) => {
        if (!pl.used[ci] && conn.span === span && conn.level === floor) out.push({ mi, ci, conn });
      }),
    );
    return out;
  }

  /**
   * Coloca `def` uniendo su conector `qi` al conector abierto `target` (o en el origen, en la
   * planta `floor`, si no hay). Devuelve el módulo colocado o null si se solapa con algo.
   */
  place(
    def: ModuleDef,
    qi: number,
    target: OpenConnector | null,
    extra: Extra = {},
    floor = 0,
  ): Placed | null {
    let k = 0;
    let p: Vec = [0, 0];
    const q = def.connectors[qi] as Connector;
    if (target) {
      if (q.span !== target.conn.span) return null;
      k = rotationToFace(q, target.conn.dir);
      const m = worldConnector(q, k, [0, 0]);
      p = [target.conn.x - m.x, target.conn.z - m.z];
      if (!Number.isInteger(p[0]) || !Number.isInteger(p[1])) return null;
      floor = (target.conn.level ?? 0) - (q.level ?? 0);
    }
    const keys = occupiedKeys(def, k, p, floor);
    if (keys.some((key) => this.occ.has(key))) return null;
    for (const key of keys) this.occ.add(key);

    const conns = def.connectors.map((c) => {
      const w = worldConnector(c, k, p);
      return { ...w, level: floor + (c.level ?? 0) };
    });
    const placed: Placed = {
      def,
      k: k as Dir,
      p,
      floor,
      conns,
      keys,
      used: conns.map(() => false),
      extra,
    };
    this.placed.push(placed);
    if (target) {
      const b = this.placed.length - 1;
      (this.placed[target.mi] as Placed).used[target.ci] = true;
      placed.used[qi] = true;
      this.joints.push({ a: target.mi, ca: target.ci, b, cb: qi });
    }
    return placed;
  }
}

interface Demand {
  def: ModuleDef;
  extra: Extra;
}

interface Demands {
  platforms: Demand[];
  /** La nave de cocheras (-4): en la planta de andenes si cabe y, si no, en la galería. */
  yard: Demand | null;
  /** Lo que va en cada planta. */
  hall: Demand[];
  platformFloor: Demand[];
  service: Demand[];
}

/** Semilla del plano de las estaciones ancla: no depende de la partida. */
const ANCHOR_LAYOUT_SEED = 0x1a57;

/** Qué hay que meter en la estación, según su plano, el grafo y la progresión. */
function buildDemands(net: Network, station: Station, rng: Random): Demands {
  const plan = BLUEPRINTS[station.style];
  // Andenes: ≤ 2 módulos. 3 líneas → 2 vías + 1 vía.
  const ids: PlatformId[] = rng.shuffle(station.platforms);
  const pickDef = (options: Blueprint['single']): ModuleDef =>
    getDefByKey(
      rng.weighted(
        options,
        options.map((o) => o[1]),
      )[0],
    );
  const platforms: Demand[] =
    ids.length === 1
      ? [{ def: pickDef(plan.single), extra: { platforms: ids } }]
      : ids.length === 2
        ? [{ def: pickDef(plan.double), extra: { platforms: ids } }]
        : [
            { def: pickDef(plan.double), extra: { platforms: ids.slice(0, 2) } },
            { def: pickDef(plan.single), extra: { platforms: ids.slice(2) } },
          ];

  const out: Demands = { platforms, yard: null, hall: [], platformFloor: [], service: [] };
  const room = (type: string): Demand => ({ def: getDef(type), extra: {} });
  const some = (types: readonly string[], n: number): Demand[] =>
    rng.shuffle(types).slice(0, n).map(room);

  const family = { stairs: 'stairs', elevator: 'elevator', tunnel: 'ramp' } as const;
  for (const e of net.edges.filter((x) => x.line === undefined)) {
    // Se llega desde arriba al vestíbulo y se sigue bajando desde la galería de servicio
    if (e.from === station.id) {
      out.service.push({
        def: getDef(`${family[e.kind]}_down`),
        extra: { vertical: { direction: 'down', kind: e.kind, peer: e.to } },
      });
    }
    if (e.to === station.id) {
      out.hall.push({
        def: getDef(`${family[e.kind]}_landing`),
        extra: { vertical: { direction: 'landing', kind: e.kind, peer: e.from } },
      });
    }
  }
  const keyRooms: RoomKind[] = net.keys.filter((x) => x.station === station.id).map((k) => k.room);
  if (net.exit?.station === station.id) keyRooms.push('exit');
  for (const kind of keyRooms) {
    const demand: Demand = { def: getDef(ROOM_MODULE[kind]), extra: { rooms: [kind] } };
    if (kind === 'ticket_office' || kind === 'control_room') out.hall.push(demand);
    else out.service.push(demand);
  }

  // Aseos y cuadro eléctrico siempre; el resto, según el plano del estilo y distinto en cada una
  out.hall.push(room('restrooms'), ...some(plan.publicRooms, rng.int(2, 4)));
  // Cocheras (GDD, -4): cada estación del nivel tiene su nave, y se coloca antes que lo pequeño
  if (station.level === 4) out.yard = room('depot_bay');
  out.platformFloor.push(...some(plan.staffRooms, rng.int(2, 3)));
  out.service.push(
    room('electrical'),
    ...some(
      plan.technicalRooms.filter((t) => t !== 'electrical'),
      rng.int(2, 4),
    ),
  );
  return out;
}

/** Piezas de unión que se intercalan para alejar o redirigir una puerta, según la planta. */
function connectorPieces(prefix: string): { def: ModuleDef; weight: number }[] {
  return [
    { def: getDef(`${prefix}_straight`, 'a'), weight: 3 },
    { def: getDef(`${prefix}_straight`, 'b'), weight: 3 },
    { def: getDef(`${prefix}_straight`, 'c'), weight: 3 },
    { def: getDef(`${prefix}_straight`, 'd'), weight: 1 },
    { def: getDef(`${prefix}_L`, 'a'), weight: 2 },
    { def: getDef(`${prefix}_L`, 'b'), weight: 2 },
    { def: getDef(`${prefix}_T`, 'a'), weight: 2 },
    { def: getDef('junction'), weight: 1 },
  ];
}
const PUBLIC_PIECES = connectorPieces('corridor');
const SERVICE_PIECES = connectorPieces('service');

/**
 * Prefiere puertas cerca del vestíbulo, pero poco: las estaciones son ramificadas, con ramas que
 * explorar.
 */
function pickCompact(open: OpenConnector[], rng: Random, center: Vec): OpenConnector {
  const weights = open.map(
    (o) => 1 / (1 + 0.25 * Math.hypot(o.conn.x - center[0], o.conn.z - center[1])),
  );
  return rng.weighted(open, weights);
}

/**
 * Coloca un módulo por una puerta estrecha de la planta `floor`, con 0–2 piezas de pasillo
 * intercaladas. `level`: planta relativa del conector del módulo por el que se une.
 */
function attachNarrow(b: Builder, rng: Random, demand: Demand, floor: number, level = 0): boolean {
  const pool = floor === HALL_FLOOR ? PUBLIC_PIECES : SERVICE_PIECES;
  const entries = demand.def.connectors
    .map((c, i) => (c.span === 1 && (c.level ?? 0) === level ? i : -1))
    .filter((i) => i >= 0);
  for (let attempt = 0; attempt < PLACE_ATTEMPTS; attempt++) {
    const mark = b.mark();
    const open = b.open(1, floor);
    if (open.length === 0) return false;
    let cur: OpenConnector | null = pickCompact(open, rng, b.center());

    const pieces = rng.weighted([0, 1, 2], [0.4, 0.4, 0.2]);
    for (let n = 0; n < pieces && cur; n++) {
      const piece: ModuleDef = rng.weighted(
        pool,
        pool.map((c) => c.weight),
      ).def;
      const placed: Placed | null = b.place(piece, rng.int(0, piece.connectors.length - 1), cur);
      if (!placed) {
        cur = null;
        break;
      }
      const mi = b.placed.length - 1;
      const free: OpenConnector[] = placed.conns
        .map((conn, ci) => ({ mi, ci, conn }))
        .filter((o) => !placed.used[o.ci]);
      cur = free.length ? rng.pick(free) : null;
    }
    if (cur && b.place(demand.def, rng.pick(entries), cur, demand.extra)) return true;
    b.rollback(mark);
  }
  return false;
}

/**
 * La nave pide mucho sitio: se prueba junto a los andenes y, si no cabe, un piso más abajo. Es más
 * alta que la galería, así que allí solo vale donde no haya nada encima (se metería en los fosos).
 */
function attachYard(b: Builder, rng: Random, demand: Demand): boolean {
  if (ensureFloor(b, rng, PLATFORM_FLOOR) && attachNarrow(b, rng, demand, PLATFORM_FLOOR))
    return true;
  const mark = b.mark();
  if (!ensureFloor(b, rng, SERVICE_FLOOR) || !attachNarrow(b, rng, demand, SERVICE_FLOOR))
    return false;
  const yard = b.placed[b.placed.length - 1]!;
  const above = worldCells(yard.def, yard.k, yard.p).map(([i, j]) =>
    floorKey(i, j, PLATFORM_FLOOR),
  );
  if (!above.some((key) => b.occ.has(key))) return true;
  b.rollback(mark);
  return false;
}

/** Deja al menos una puerta libre en la planta `floor`, bajando por una escalera de servicio. */
function ensureFloor(b: Builder, rng: Random, floor: number): boolean {
  if (b.open(1, floor).length > 0) return true;
  if (floor >= HALL_FLOOR) return false;
  if (!ensureFloor(b, rng, floor + 1)) return false;
  return attachNarrow(b, rng, { def: getDef('stair_service'), extra: {} }, floor + 1, 1);
}

/**
 * Un andén: desde el vestíbulo, por una escalera hasta su entrada (ancha, la principal; estrecha,
 * una de 3 m). El de la pasarela entra directamente por ella, a la altura del vestíbulo.
 */
function attachPlatform(b: Builder, rng: Random, demand: Demand): boolean {
  if (demand.def.variant === 'bridge') return attachNarrow(b, rng, demand, HALL_FLOOR, 1);
  const entry = demand.def.connectors.findIndex((c) => (c.level ?? 0) === 0);
  const span = demand.def.connectors[entry]!.span;
  const stair = getDef(span === 2 ? 'stair_main' : 'stair_service');
  const top = stair.connectors.findIndex((c) => c.level === 1);
  for (const target of rng.shuffle(b.open(span, HALL_FLOOR))) {
    const mark = b.mark();
    const placed = b.place(stair, top, target);
    if (!placed) continue;
    const mi = b.placed.length - 1;
    const ci = 1 - top;
    if (b.place(demand.def, entry, { mi, ci, conn: placed.conns[ci]! }, demand.extra)) return true;
    b.rollback(mark);
  }
  return false;
}

const norm = (v: number): number => v + 0; // -0 → 0

function layoutStation(
  net: Network,
  station: Station,
  seed: number,
): { modules: ModuleInstance[]; joints: Joint[] } | null {
  const halls = BLUEPRINTS[station.style].halls;
  // Si en ningún intento cabe la nave de cocheras, se queda el primero que salió sin ella
  let spare: { modules: ModuleInstance[]; joints: Joint[] } | null = null;
  for (let attempt = 0; attempt < STATION_ATTEMPTS * (spare ? YARD_SEARCH : 1); attempt++) {
    // La ancla se monta siempre igual: su plano solo cambia si cambian sus líneas o enlaces
    const own = station.anchor ? ANCHOR_LAYOUT_SEED : seed;
    const rng = new Random(subSeed(own, `layout:${station.id}:${attempt}`));
    const demands = buildDemands(net, station, rng);
    const b = new Builder();
    const hall = rng.weighted(
      halls,
      halls.map((h) => h[1]),
    )[0];
    b.place(getDef('vestibule', hall), 0, null, {}, HALL_FLOOR);

    let ok = demands.platforms.every((d) => attachPlatform(b, rng, d));
    for (const d of demands.hall) ok = ok && attachNarrow(b, rng, d, HALL_FLOOR);
    for (const d of demands.platformFloor)
      ok = ok && ensureFloor(b, rng, PLATFORM_FLOOR) && attachNarrow(b, rng, d, PLATFORM_FLOOR);
    for (const d of demands.service)
      ok = ok && ensureFloor(b, rng, SERVICE_FLOOR) && attachNarrow(b, rng, d, SERVICE_FLOOR);
    if (!ok || !fits(b)) continue;
    if (!demands.yard) return built(b, station.level);

    // La nave se coloca al final y con su propio dado: no cambia nada de lo anterior
    spare ??= built(b, station.level);
    const yard = new Random(subSeed(own, `yard:${station.id}:${attempt}`));
    for (let n = 0; n < YARD_ATTEMPTS; n++) {
      const mark = b.mark();
      if (attachYard(b, yard, demands.yard) && fits(b)) return built(b, station.level);
      b.rollback(mark);
    }
  }
  return spare;
}

/** ¿Cabe la estación en el lado máximo? */
function fits(b: Builder): boolean {
  const cs = b.placed.flatMap((pl) => worldCells(pl.def, pl.k, pl.p));
  return ([0, 1] as const).every(
    (axis) =>
      Math.max(...cs.map((c) => c[axis])) - Math.min(...cs.map((c) => c[axis])) < MAX_SPAN_CELLS,
  );
}

/** La estación montada, como la guarda el mundo (copia: el montaje puede seguir creciendo). */
function built(b: Builder, level: number): { modules: ModuleInstance[]; joints: Joint[] } {
  return {
    modules: b.placed.map((pl) => ({
      module: moduleName(level, pl.def),
      position: [norm(pl.p[0] * CELL), norm(pl.floor * FLOOR_H), norm(pl.p[1] * CELL)],
      rotation: pl.k,
      ...pl.extra,
    })),
    joints: [...b.joints],
  };
}

/** Ensambla todas las estaciones. Devuelve null si alguna no se pudo (el mundo se regenera). */
export function applyLayout(net: Network, seed: number): Network | null {
  const stations: Station[] = [];
  for (const s of net.stations) {
    const result = layoutStation(net, s, seed);
    if (!result) return null;
    stations.push({ ...s, modules: result.modules, joints: result.joints });
  }
  return { ...net, stations };
}

/** Separa las celdas de foso en vías (componentes contiguos), ordenadas por su menor `i` local. */
function splitTracks(pit: readonly [number, number][]): [number, number][][] {
  const left = new Map(pit.map(([i, j]) => [cellKey(i, j), [i, j] as [number, number]]));
  const tracks: [number, number][][] = [];
  for (const start of [...pit].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    if (!left.has(cellKey(start[0], start[1]))) continue;
    const track: [number, number][] = [];
    const queue = [start];
    left.delete(cellKey(start[0], start[1]));
    for (let q = 0; q < queue.length; q++) {
      const [i, j] = queue[q] as [number, number];
      track.push([i, j]);
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const next = left.get(cellKey(i + di, j + dj));
        if (next) {
          left.delete(cellKey(i + di, j + dj));
          queue.push(next);
        }
      }
    }
    tracks.push(track);
  }
  return tracks;
}

/** Geometría de un módulo ya colocado: def, celdas y conectores en coordenadas de estación. */
export function instanceGeometry(inst: ModuleInstance): {
  level: number;
  def: ModuleDef;
  /** Planta del módulo (−1 galería, 0 andenes, 1 vestíbulo). */
  floor: number;
  /** Desplazamiento en celdas. */
  offset: Vec;
  cells: Vec[];
  /** Celdas de la planta inferior. */
  below: Vec[];
  /** Celdas sin suelo. */
  voids: Vec[];
  /** Celdas de foso de vías (subconjunto de `cells`). */
  pit: Vec[];
  /** Celdas reservadas (túnel profundo) en coordenadas de estación. */
  reserve: Vec[];
  /** Una vía por grupo, en el orden en que se asignan a `ModuleInstance.platforms`. */
  tracks: Vec[][];
  /** `level` es la planta absoluta. */
  connectors: Connector[];
} | null {
  const parsed = parseModuleName(inst.module);
  if (!parsed) return null;
  const def = parsed.def;
  const p: Vec = [inst.position[0] / CELL, inst.position[2] / CELL];
  const floor = Math.round(inst.position[1] / FLOOR_H);
  const at = (cells: readonly (readonly [number, number])[]): Vec[] =>
    rotateCells(cells, inst.rotation, p);
  return {
    level: parsed.level,
    def,
    floor,
    offset: p,
    cells: worldCells(def, inst.rotation, p),
    below: at(def.below?.cells ?? []),
    voids: at(def.voids ?? []),
    pit: at(def.pit ?? []),
    reserve: at(def.reserve ?? []),
    tracks: (def.tracks ?? splitTracks(def.pit ?? [])).map(at),
    connectors: def.connectors.map((c) => {
      const w = worldConnector(c, inst.rotation, p);
      return { ...w, level: floor + (c.level ?? 0) };
    }),
  };
}
