import { Random, subSeed } from '../core/prng';
import type { CabSelector } from './cab';
import { lockedRoom } from './caches';
import { CELL, FLOOR_H } from './geometry';
import { stationsOfLevel } from './graph';
import { instanceGeometry } from './layout';
import type { Network, Station, StationId } from './types';

/**
 * Salas de control (GDD): el sitio donde el jugador cambia el mundo. Hay un panel por nivel, en
 * una pared de una estación, y cada uno se abre con un puzle distinto de los del GDD (código,
 * secuencia, energía, objeto en ranura y observación). Abierto, enseña el mapa del sector y tres
 * mandos: la luz, las persianas remotas y la palanca maestra (la única que persiste).
 *
 * Son opcionales: nunca forman parte de la cadena de llaves.
 *
 * Todo lo fijo (dónde está el panel, el código, las soluciones) sale de `worldSeed`, para que sea
 * conocimiento que se conserva entre runs. Las reglas no saben nada de gráficos.
 */

export const CONTROL_KINDS = ['code', 'stations', 'energy', 'slot', 'observe'] as const;
export type ControlKind = (typeof CONTROL_KINDS)[number];

/** Lo que hay que encontrar para abrir un panel: la ficha del código o la manivela. */
export interface Clue {
  station: StationId;
  x: number;
  /** Suelo de su planta (m). */
  y: number;
  z: number;
}

export interface ControlRoom {
  level: number;
  station: StationId;
  kind: ControlKind;
  /** A dónde llevan los trenes directos desde aquí con la palanca maestra bajada. */
  target: StationId;
  clue?: Clue;
}

/** Celdas de pasillos, vestíbulos y salas abiertas, donde se puede dejar algo en el suelo. */
function floorCells(station: Station): { x: number; y: number; z: number }[] {
  const locked = lockedRoom(station)?.module;
  const out: { x: number; y: number; z: number }[] = [];
  for (const [n, inst] of station.modules.entries()) {
    if (n === locked) continue;
    const g = instanceGeometry(inst);
    if (!g || ['platform', 'vertical', 'stair'].includes(g.def.category)) continue;
    for (const [i, j] of g.cells)
      out.push({ x: (i + 0.5) * CELL, y: g.floor * FLOOR_H, z: (j + 0.5) * CELL });
  }
  return out;
}

const cache = new WeakMap<Network, ControlRoom[]>();

/** La sala de control de cada nivel. Puro y fijo por mundo. */
export function planControlRooms(net: Network): ControlRoom[] {
  const known = cache.get(net);
  if (known) return known;
  const out: ControlRoom[] = [];
  CONTROL_KINDS.forEach((kind, i) => {
    const level = i + 1;
    const rng = new Random(subSeed(net.worldSeed, `control:${level}`));
    const stations = stationsOfLevel(net, level);
    const down = new Set(
      net.edges.filter((e) => e.line === undefined).map((e) => e.from as StationId),
    );
    // Ni donde se despierta, ni en la de la salida, ni (si se puede) en la que ya baja
    const open = stations.filter((s) => s.id !== net.startStation && s.id !== net.exit?.station);
    const away = open.filter((s) => !down.has(s.id));
    const fixed = away.filter((s) => !s.anchor);
    const pool = fixed.length ? fixed : away.length ? away : open;
    if (pool.length === 0) return;
    const station = rng.pick(pool).id;

    // La palanca maestra acerca a lo que hay que buscar en el nivel: el paso abajo o la salida
    const goals = [
      ...stations.filter((s) => down.has(s.id)).map((s) => s.id),
      ...(net.exit && stations.some((s) => s.id === net.exit!.station) ? [net.exit.station] : []),
      ...stations.map((s) => s.id),
    ];
    const target = goals.find((id) => id !== station)!;

    const room: ControlRoom = { level, station, kind, target };
    if (kind === 'code' || kind === 'slot') {
      const others = stations.filter((s) => s.id !== station && s.id !== net.startStation);
      const where = rng.pick(others.length ? others : stations);
      const cells = floorCells(where);
      if (cells.length) room.clue = { station: where.id, ...rng.pick(cells) };
    }
    out.push(room);
  });
  cache.set(net, out);
  return out;
}

export const controlRoomOf = (net: Network, station: StationId): ControlRoom | undefined =>
  planControlRooms(net).find((r) => r.station === station);

/** El código de cuatro cifras del panel. No cambia entre runs: se aprende y se apunta. */
export function controlCode(worldSeed: number): string {
  const rng = new Random(subSeed(worldSeed, 'control:code'));
  return Array.from({ length: 4 }, () => rng.int(0, 9)).join('');
}

// ---------------------------------------------------------------- los puzles de cada panel

/** Resultado de una pulsación, como en los minipuzles. */
type Press = 'ok' | 'wrong' | 'none';

/** Teclado numérico: 1–9, borrar y 0. */
export const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'] as const;

export class CodePad {
  readonly kind = 'code';
  entered = '';
  solved = false;

  constructor(readonly code: string) {}

  press(t: number): Press {
    const key = KEYPAD[t];
    if (this.solved || key === undefined) return 'none';
    if (key === 'C') {
      if (!this.entered) return 'none';
      this.entered = '';
      return 'ok';
    }
    this.entered += key;
    if (this.entered.length < this.code.length) return 'ok';
    if (this.entered === this.code) {
      this.solved = true;
      return 'ok';
    }
    this.entered = '';
    return 'wrong';
  }

  update(): void {}

  hint(): number | null {
    return KEYPAD.indexOf(this.code[this.entered.length] as (typeof KEYPAD)[number]);
  }
}

/** Pulsar las estaciones de una línea en el orden del mapa (vale empezar por cualquier extremo). */
export class StationOrder {
  readonly kind = 'stations';
  /** Nombre de cada botón, barajados. */
  readonly names: string[];
  /** `rank[botón]` = puesto de esa estación en la línea. */
  private readonly rank: number[];
  readonly pressed: number[] = [];

  constructor(
    readonly line: string,
    stops: readonly string[],
    rng: Random,
  ) {
    let order = rng.shuffle(stops.map((_, i) => i));
    // Que no salgan ya en orden
    if (order.every((r, i) => r === i) || order.every((r, i) => r === stops.length - 1 - i))
      order = [...order.slice(1), order[0]!];
    this.rank = order;
    this.names = order.map((i) => stops[i]!);
  }

  get solved(): boolean {
    return this.pressed.length === this.rank.length;
  }

  /** El puesto que toca, según por qué extremo se haya empezado. */
  private expected(): number | null {
    const first = this.pressed[0];
    if (first === undefined) return null;
    return this.rank[first] === 0
      ? this.pressed.length
      : this.rank.length - 1 - this.pressed.length;
  }

  press(t: number): Press {
    if (this.solved || t < 0 || t >= this.rank.length || this.pressed.includes(t)) return 'none';
    const want = this.expected();
    const rank = this.rank[t]!;
    const fits = want === null ? rank === 0 || rank === this.rank.length - 1 : rank === want;
    if (!fits) {
      this.pressed.length = 0;
      return 'wrong';
    }
    this.pressed.push(t);
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    const want = this.expected() ?? 0;
    return this.solved ? null : this.rank.indexOf(want);
  }
}

export const CIRCUITS = 5;
export const LOADS = 4;
export const ENERGY_FUSES = 3;
const ALL_LOADS = (1 << LOADS) - 1;

const bits = (n: number): number => n.toString(2).split('1').length - 1;

/** Las combinaciones de 3 circuitos que encienden las 4 cargas. */
function energySolutions(masks: readonly number[]): number[] {
  const out: number[] = [];
  for (let set = 0; set < 1 << CIRCUITS; set++) {
    if (bits(set) !== ENERGY_FUSES) continue;
    if (masks.reduce((lit, m, i) => (set & (1 << i) ? lit ^ m : lit), 0) === ALL_LOADS)
      out.push(set);
  }
  return out;
}

/**
 * Repartir 3 fusibles entre 5 circuitos. Cada circuito cambia unas cuantas cargas (encendida ↔
 * apagada: dos que coinciden se anulan) y solo una combinación las deja las cuatro encendidas.
 */
export class Energy {
  readonly kind = 'energy';
  readonly masks: number[];
  /** Circuitos con fusible puesto. */
  set = 0;

  constructor(rng: Random) {
    let masks: number[];
    do masks = Array.from({ length: CIRCUITS }, () => rng.int(1, ALL_LOADS - 1));
    while (new Set(masks).size < CIRCUITS || energySolutions(masks).length !== 1);
    this.masks = masks;
  }

  /** Cargas con corriente (bits). */
  get lit(): number {
    return this.masks.reduce((lit, m, i) => (this.set & (1 << i) ? lit ^ m : lit), 0);
  }

  get used(): number {
    return bits(this.set);
  }

  get solved(): boolean {
    return this.used === ENERGY_FUSES && this.lit === ALL_LOADS;
  }

  press(t: number): Press {
    if (this.solved || t < 0 || t >= CIRCUITS) return 'none';
    const bit = 1 << t;
    if (!(this.set & bit) && this.used >= ENERGY_FUSES) return 'wrong'; // no quedan fusibles
    this.set ^= bit;
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    if (this.solved) return null;
    const want = energySolutions(this.masks)[0]!;
    // Primero quitar lo que sobra y luego poner lo que falta
    for (let i = 0; i < CIRCUITS; i++) if (this.set & (1 << i) && !(want & (1 << i))) return i;
    for (let i = 0; i < CIRCUITS; i++) if (!(this.set & (1 << i)) && want & (1 << i)) return i;
    return null;
  }
}

/** El parte oficial y sus versiones cambiadas, sin tildes (la fuente de la pantalla no las pinta). */
const BULLETINS: readonly { lines: string[]; changes: [number, string][] }[] = [
  {
    lines: ['ULTIMO TREN A LAS 00.42.', 'NO SE QUEDE EN EL ANDEN.', 'REVISE SU BILLETE.'],
    changes: [
      [0, 'ULTIMO TREN A LAS 00.24.'],
      [1, 'NO SE QUEDE EN EL BANCO.'],
      [2, 'GUARDE SU BILLETE.'],
    ],
  },
  {
    lines: ['TREN SIN PARADA POR VÍA 2.', 'MANTÉNGANSE TRAS LA LÍNEA', 'HASTA QUE PASE.'],
    changes: [
      [0, 'TREN SIN PARADA POR VIA 3.'],
      [1, 'MANTÉNGANSE SOBRE LA LÍNEA'],
      [2, 'HASTA QUE PARE.'],
    ],
  },
  {
    lines: ['LA ESTACION CIERRA EN BREVE.', 'SALGAN POR EL VESTIBULO.', 'NO DEJEN NADA AL IRSE.'],
    changes: [
      [0, 'LA ESTACION CIERRA EN BREVES.'],
      [1, 'BAJEN POR EL VESTIBULO.'],
      [2, 'NO DEJEN NADIE AL IRSE.'],
    ],
  },
];

export const RECORDINGS = 4;

/**
 * Detectar qué grabación ha cambiado respecto al parte oficial: ese es el andén de verdad.
 * Objetivos: 0 = oír el parte; 1–4 = oír la grabación de cada andén; 5–8 = elegir andén.
 */
export class Observation {
  readonly kind = 'observe';
  readonly official: string[];
  readonly recordings: string[][];
  /** Lo que se está oyendo ahora (vacío al abrir). */
  playing: string[] = [];
  /** Cuál de las grabaciones suena (0 = el parte, 1–4). */
  channel = -1;
  solved = false;
  private readonly real: number;

  constructor(rng: Random) {
    const bulletin = rng.pick(BULLETINS);
    const [at, changed] = rng.pick(bulletin.changes);
    this.official = [...bulletin.lines];
    this.real = rng.int(0, RECORDINGS - 1);
    this.recordings = Array.from({ length: RECORDINGS }, (_, i) =>
      bulletin.lines.map((l, k) => (i === this.real && k === at ? changed : l)),
    );
  }

  press(t: number): Press {
    if (this.solved || t < 0 || t > RECORDINGS * 2) return 'none';
    if (t <= RECORDINGS) {
      this.channel = t;
      this.playing = t === 0 ? this.official : this.recordings[t - 1]!;
      return 'ok';
    }
    if (t - RECORDINGS - 1 !== this.real) {
      this.channel = -1;
      this.playing = [];
      return 'wrong';
    }
    this.solved = true;
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    return this.solved ? null : RECORDINGS + 1 + this.real;
  }
}

// ---------------------------------------------------------------- la sala abierta

export const SECTOR_SWITCHES = ['LUZ', 'PERSIANAS', 'PALANCA MAESTRA'] as const;

export interface SectorStation {
  id: StationId;
  name: string;
  here: boolean;
  /** Si es a donde lleva la palanca maestra. */
  target: boolean;
}

export interface SectorInfo {
  level: number;
  stations: SectorStation[];
  /** Cada línea del sector: puestos (en `stations`) de sus paradas. */
  lines: number[][];
  /** Qué mandos están accionados ahora. */
  state(): boolean[];
  /** Acciona el mando `i`; no se pueden deshacer. */
  throw(i: number): void;
}

/** El mapa del sector con sus luces y los tres mandos. No se «resuelve»: se cierra al salir. */
export class SectorBoard {
  readonly kind = 'sector';
  readonly solved = false;

  constructor(readonly info: SectorInfo) {}

  press(t: number): Press {
    if (t < 0 || t >= SECTOR_SWITCHES.length || this.info.state()[t]) return 'none';
    this.info.throw(t);
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    const next = this.info.state().indexOf(false);
    return next < 0 ? null : next;
  }
}

export type ControlGame = CodePad | StationOrder | Energy | Observation | SectorBoard | CabSelector;
