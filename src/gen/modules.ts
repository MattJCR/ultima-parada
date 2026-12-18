import { FLOOR_H, type Dir } from './geometry';
import type { Edge, RoomKind } from './types';

/**
 * Catálogo de módulos de estación (datos). Es la "interfaz" entre el generador y el arte:
 * cada entrada describe la huella, los conectores y las estructuras (escaleras, pasarelas,
 * tornos…) de un módulo. Mientras no haya módulos de Blender, el mundo se construye con cajas
 * a partir de estos datos.
 *
 * Unidades: celdas de 3 m (las estructuras admiten fracciones de celda). Conectores: punto medio
 * de la abertura sobre el borde del módulo (coordenadas locales), dirección de salida, anchura
 * (`span` 1 = 3 m, 2 = 6 m) y planta relativa (`level`, en pasos de `FLOOR_H`).
 *
 * Referencias de planta (normas de BART y del metro de Londres): vestíbulo partido en zona sin
 * billete y zona de pago por una línea de tornos, escaleras de unos 27–30°, pasillos de 2,4 m o
 * más, andenes de 3 m o más y cuartos de personal e instalaciones alrededor.
 */

export interface Connector {
  x: number;
  z: number;
  dir: Dir;
  span: 1 | 2;
  /** Planta respecto a la del módulo (0 si no se indica). */
  level?: number;
}

export type ModuleCategory =
  'hall' | 'corridor' | 'platform' | 'vertical' | 'stair' | 'room' | 'filler';

/** Tramo de escalera: rectángulo local que sube una planta hacia `dir` desde la planta `level`. */
export interface Flight {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  dir: Dir;
  level: number;
  /** Lados largos que llevan barandilla maciza (`lo` = menor x o z, `hi` = mayor). */
  rails?: ('lo' | 'hi')[];
}

/** Losa a la altura de la planta `level` (rellano alto, pasarela). */
export interface Deck {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  level: number;
}

/** Macizo de suelo a techo (pilonos entre la nave central y los andenes). */
export interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Barandilla recta (de punto a punto, en celdas) sobre el suelo de la planta `level`. */
export interface Rail {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  level: number;
}

export interface ModuleDef {
  /** Tipo según la convención de nombres: `mod_<nivel>_<tipo>_<variante>`. */
  type: string;
  variant: string;
  category: ModuleCategory;
  /** Celdas ocupadas (huella) en la planta del módulo, en coordenadas locales. */
  cells: [number, number][];
  connectors: Connector[];
  /** Altura del techo sobre el suelo (m). Si pasa de `FLOOR_H`, el módulo ocupa dos plantas. */
  height: number;
  /** Cuánto engordan sus paredes hacia dentro (m): pasillos más estrechos que la celda. */
  inset?: number;
  /**
   * Nave de cocheras: vías a ras de suelo que se pisan (`lanes`, x local en m) y un coche aparcado
   * sobre una de ellas (`car`: x y centro z, en m locales, a lo largo de z).
   */
  yard?: { lanes: readonly number[]; car: { x: number; z: number } };
  /** Cuántos andenes (líneas) aloja. */
  platformSlots?: number;
  /** Celdas de foso de vías (subconjunto de `cells`), 1,2 m por debajo del andén. */
  pit?: [number, number][];
  /** Vías, si no basta con separar el foso por grupos contiguos (dos vías pegadas). */
  tracks?: [number, number][][];
  /** Celdas de foso que son boca de túnel: paredes y techo negros. */
  tunnel?: [number, number][];
  /** Celdas reservadas sin geometría (túnel profundo): ahí no puede haber otro módulo. */
  reserve?: [number, number][];
  /** Celdas de la planta inferior (paso bajo las vías): ocupan sitio y tienen suelo y techo. */
  below?: { cells: [number, number][]; height: number };
  /** Celdas de la planta del módulo sin suelo (hueco de una escalera que baja). */
  voids?: [number, number][];
  flights?: Flight[];
  decks?: Deck[];
  rails?: Rail[];
  /** Línea de tornos entre las filas `gateRow − 1` (sin billete) y `gateRow` (zona de pago). */
  gateRow?: number;
  /** Fila donde se cruzan las vías a nivel. */
  crossingRow?: number;
  /** Naves que llevan bóveda si el estilo la tiene (el eje de la bóveda va en Z). */
  vaults?: Solid[];
  pylons?: Solid[];
  /** Salas con función de juego que contiene. */
  rooms?: RoomKind[];
  vertical?: { direction: 'down' | 'landing'; kind: Edge['kind'] };
  /** Texto de la placa de la puerta (sin tildes: la fuente no las lleva). */
  plate?: string;
}

const rect = (w: number, d: number): [number, number][] =>
  Array.from({ length: w * d }, (_, n) => [n % w, Math.floor(n / w)] as [number, number]);

/** Bloque de celdas i ∈ [i0, i1], j ∈ [j0, j1] (ambos extremos incluidos). */
const block = (i0: number, i1: number, j0: number, j1: number): [number, number][] =>
  Array.from({ length: (i1 - i0 + 1) * (j1 - j0 + 1) }, (_, n) => [
    i0 + (n % (i1 - i0 + 1)),
    j0 + Math.floor(n / (i1 - i0 + 1)),
  ]);

const door = (x = 0.5): Connector => ({ x, z: 0, dir: 2, span: 1 }); // puerta en el lado −Z
const west = (z: number, level = 0): Connector => ({ x: 0, z, dir: 3, span: 1, level });
const east = (x: number, z: number, level = 0): Connector => ({ x, z, dir: 1, span: 1, level });
const south = (x: number): Connector => ({ x, z: 0, dir: 2, span: 1 });
const north = (x: number, z: number): Connector => ({ x, z, dir: 0, span: 1 });

/** Alturas (m): techos bajos para que la estación apriete. */
export const HEIGHT = {
  hall: 3.2,
  platform: 4.1,
  twin: 7.2,
  corridor: 2.6,
  service: 2.6,
  room: 2.7,
  // En la planta -1, por encima de 2,95 el techo se mete en la losa del foso de las vías.
  tall: 2.9,
  low: 2.4,
  vertical: 2.95,
  stair: FLOOR_H + 2.7,
} as const;

/** Celdas de túnel profundo tras la boca de cada vía: 42 m, más que la distancia a la que aparece el tren. */
export const TUNNEL_CELLS = 14;

// --- Vestíbulos: sin billete delante (−Z), zona de pago detrás, con las escaleras a los andenes ---

function hall(
  variant: string,
  w: number,
  d: number,
  gateRow: number,
  connectors: Connector[],
): ModuleDef {
  return {
    type: 'vestibule',
    variant,
    category: 'hall',
    cells: rect(w, d),
    height: HEIGHT.hall,
    gateRow,
    connectors,
  };
}

const HALLS: ModuleDef[] = [
  hall('a', 4, 4, 2, [
    south(0.5),
    south(3.5),
    west(0.5),
    { x: 0, z: 3, dir: 3, span: 2 },
    east(4, 0.5),
    { x: 4, z: 3, dir: 1, span: 2 },
    { x: 2, z: 4, dir: 0, span: 2 },
    north(0.5, 4),
    north(3.5, 4),
  ]),
  hall('c', 6, 5, 2, [
    south(1.5),
    south(4.5),
    west(0.5),
    { x: 0, z: 3, dir: 3, span: 2 },
    west(4.5),
    east(6, 0.5),
    { x: 6, z: 4, dir: 1, span: 2 },
    { x: 3, z: 5, dir: 0, span: 2 },
    north(0.5, 5),
    north(5.5, 5),
  ]),
  hall('d', 5, 4, 2, [
    south(1.5),
    south(3.5),
    west(0.5),
    { x: 0, z: 3, dir: 3, span: 2 },
    east(5, 0.5),
    { x: 5, z: 3, dir: 1, span: 2 },
    { x: 2, z: 4, dir: 0, span: 2 },
    north(4.5, 4),
  ]),
];

// --- Pasillos: públicos (2,4 m libres) y de servicio (1,8 m) ---

function corridors(prefix: string, inset: number, height: number): ModuleDef[] {
  const straight = (variant: string, len: number): ModuleDef => ({
    type: `${prefix}_straight`,
    variant,
    category: 'corridor',
    cells: rect(1, len),
    height,
    inset,
    connectors: [door(), north(0.5, len)],
  });
  return [
    straight('a', 3),
    straight('b', 2),
    straight('c', 5),
    straight('d', 7),
    {
      type: `${prefix}_L`,
      variant: 'a',
      category: 'corridor',
      cells: [
        [0, 0],
        [0, 1],
        [1, 1],
      ],
      height,
      inset,
      connectors: [door(), east(2, 1.5)],
    },
    {
      type: `${prefix}_L`,
      variant: 'b',
      category: 'corridor',
      cells: [
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      height,
      inset,
      connectors: [door(1.5), west(1.5)],
    },
    {
      type: `${prefix}_T`,
      variant: 'a',
      category: 'corridor',
      cells: [
        [0, 0],
        [1, 0],
        [2, 0],
        [1, 1],
      ],
      height,
      inset,
      connectors: [west(0.5), east(3, 0.5), north(1.5, 2)],
    },
  ];
}

const JUNCTION: ModuleDef = {
  type: 'junction',
  variant: 'a',
  category: 'corridor',
  cells: rect(2, 2),
  height: HEIGHT.corridor,
  connectors: [south(0.5), north(1.5, 2), west(1.5), east(2, 0.5)],
};

// --- Escaleras interiores: rellano, tramo de 9 m y rellano alto ---

function stair(type: string, w: 1 | 2, inset: number): ModuleDef {
  return {
    type,
    variant: 'a',
    category: 'stair',
    cells: rect(w, 5),
    height: HEIGHT.stair,
    inset,
    connectors: [
      { x: w / 2, z: 0, dir: 2, span: w, level: 0 },
      { x: w / 2, z: 5, dir: 0, span: w, level: 1 },
    ],
    flights: [{ x0: 0, x1: w, z0: 1, z1: 4, dir: 0, level: 0 }],
    decks: [{ x0: 0, x1: w, z0: 4, z1: 5, level: 1 }],
  };
}

// --- Andenes: el tren entra por un extremo del túnel y sale por el otro (nunca da marcha atrás) ---

const deep = (i0: number, i1: number, from: number): [number, number][] =>
  block(i0, i1, from, from + TUNNEL_CELLS - 1);

/** Andén lateral de 1 vía: 6 m de andén junto a 6 m de foso. `len` = celdas de andén. */
function sidePlatform(variant: string, len: number): ModuleDef {
  const first = 2; // el andén empieza tras la boca de túnel
  const last = first + len - 1;
  return {
    type: 'platform_1',
    variant,
    category: 'platform',
    cells: [...block(0, 1, first, last), ...block(2, 3, 0, last + 2)],
    height: HEIGHT.platform,
    platformSlots: 1,
    pit: block(2, 3, 0, last + 2),
    tunnel: [...block(2, 3, 0, 1), ...block(2, 3, last + 1, last + 2)],
    reserve: [...block(2, 3, -TUNNEL_CELLS, -1), ...deep(2, 3, last + 3)],
    vaults: [{ x0: 0, x1: 4, z0: first, z1: last + 1 }],
    connectors: [
      { x: 0, z: first + len / 2, dir: 3, span: 2 },
      west(first + 1.5),
      west(last - 0.5),
    ],
  };
}

/** Isla entre dos vías en sentidos contrarios, con un paso corto entre los túneles de entrada. */
function islandPlatform(variant: string, len: number): ModuleDef {
  const first = 4;
  const last = first + len - 1;
  const pitFrom = first - 2;
  const pitTo = last + 2;
  const pits = (j0: number, j1: number): [number, number][] => [
    ...block(0, 1, j0, j1),
    ...block(4, 5, j0, j1),
  ];
  return {
    type: 'platform_2',
    variant,
    category: 'platform',
    cells: [...block(2, 3, 0, last), ...pits(pitFrom, pitTo)],
    height: HEIGHT.platform,
    platformSlots: 2,
    pit: pits(pitFrom, pitTo),
    tunnel: [...pits(pitFrom, pitFrom + 1), ...pits(pitTo - 1, pitTo)],
    reserve: [
      ...pits(pitFrom - TUNNEL_CELLS, pitFrom - 1),
      ...deep(0, 1, pitTo + 1),
      ...deep(4, 5, pitTo + 1),
    ],
    vaults: [{ x0: 0, x1: 6, z0: first, z1: last + 1 }],
    connectors: [{ x: 3, z: 0, dir: 2, span: 2 }],
  };
}

/**
 * Metro profundo: cada vía va en su propio túnel con un andén de 3 m, y los dos se comunican por
 * pasos transversales. Se entra por el corredor central.
 */
function tubePlatform(variant: string, len: number): ModuleDef {
  const first = 2;
  const last = first + len - 1;
  const trackA = block(0, 0, 0, last + 2);
  const trackB = block(4, 4, 0, last + 2);
  const passages = [first + 1, first + Math.floor(len / 2), last - 1, last];
  return {
    type: 'platform_tube',
    variant,
    category: 'platform',
    cells: [
      ...trackA,
      ...block(1, 1, first, last),
      ...block(2, 2, 0, first),
      ...passages.map((j) => [2, j] as [number, number]),
      ...block(3, 3, first, last),
      ...trackB,
    ],
    height: HEIGHT.platform,
    platformSlots: 2,
    pit: [...trackA, ...trackB],
    tracks: [trackA, trackB],
    tunnel: [0, 4].flatMap((i) => [...block(i, i, 0, 1), ...block(i, i, last + 1, last + 2)]),
    reserve: [0, 4].flatMap((i) => [...block(i, i, -TUNNEL_CELLS, -1), ...deep(i, i, last + 3)]),
    vaults: [
      { x0: 0, x1: 2, z0: first, z1: last + 1 },
      { x0: 3, x1: 5, z0: first, z1: last + 1 },
    ],
    connectors: [
      { x: 2.5, z: 0, dir: 2, span: 1 },
      { x: 2.5, z: last + 1, dir: 0, span: 1 },
    ],
  };
}

/**
 * Estación de pilonos (Moscú): una nave central y un andén a cada lado, separados por pilonos
 * gruesos con pasos entre ellos.
 */
function pylonPlatform(variant: string, len: number): ModuleDef {
  const first = 2;
  const last = first + len - 1;
  const trackA = block(0, 0, 0, last + 2);
  const trackB = block(5, 5, 0, last + 2);
  const pylons: Solid[] = [];
  for (let j = first + 1; j + 1.4 <= last; j += 3)
    for (const x of [2, 4]) pylons.push({ x0: x - 0.22, x1: x + 0.22, z0: j, z1: j + 1.4 });
  return {
    type: 'platform_pylon',
    variant,
    category: 'platform',
    cells: [...trackA, ...block(1, 4, first, last), ...trackB],
    height: HEIGHT.platform,
    platformSlots: 2,
    pit: [...trackA, ...trackB],
    tracks: [trackA, trackB],
    tunnel: [0, 5].flatMap((i) => [...block(i, i, 0, 1), ...block(i, i, last + 1, last + 2)]),
    reserve: [0, 5].flatMap((i) => [...block(i, i, -TUNNEL_CELLS, -1), ...deep(i, i, last + 3)]),
    vaults: [
      { x0: 0, x1: 2, z0: first, z1: last + 1 },
      { x0: 2, x1: 4, z0: first, z1: last + 1 },
      { x0: 4, x1: 6, z0: first, z1: last + 1 },
    ],
    pylons,
    connectors: [{ x: 3, z: first, dir: 2, span: 2 }],
  };
}

/**
 * Dos andenes enfrentados con las dos vías en medio. Se pasa de uno a otro por una pasarela, por
 * un paso inferior o cruzando las vías a nivel.
 */
function twinPlatform(variant: 'bridge' | 'underpass' | 'crossing', len: number): ModuleDef {
  const first = 2;
  const last = first + len - 1;
  const mid = first + Math.floor(len / 2);
  const trackA = block(2, 2, 0, last + 2);
  const trackB = block(3, 3, 0, last + 2);
  const base: ModuleDef = {
    type: 'platform_twin',
    variant,
    category: 'platform',
    cells: [...block(0, 1, first, last), ...trackA, ...trackB, ...block(4, 5, first, last)],
    height: HEIGHT.platform,
    platformSlots: 2,
    pit: [...trackA, ...trackB],
    tracks: [trackA, trackB],
    tunnel: [...block(2, 3, 0, 1), ...block(2, 3, last + 1, last + 2)],
    reserve: [...block(2, 3, -TUNNEL_CELLS, -1), ...deep(2, 3, last + 3)],
    vaults: [{ x0: 0, x1: 6, z0: first, z1: last + 1 }],
    connectors: [],
  };
  if (variant === 'bridge') {
    const jb = first + 1; // fila de la pasarela
    const flight = (x0: number, rail: 'lo' | 'hi'): Flight => ({
      x0,
      x1: x0 + 1,
      z0: jb + 1,
      z1: jb + 4,
      dir: 2,
      level: 0,
      rails: [rail],
    });
    return {
      ...base,
      height: HEIGHT.twin,
      connectors: [west(jb + 0.5, 1), east(6, jb + 0.5, 1), west(last - 0.5), east(6, last - 0.5)],
      flights: [flight(0, 'hi'), flight(5, 'lo')],
      decks: [{ x0: 0, x1: 6, z0: jb, z1: jb + 1, level: 1 }],
      rails: [
        { x0: 0, z0: jb, x1: 6, z1: jb, level: 1 },
        { x0: 1, z0: jb + 1, x1: 5, z1: jb + 1, level: 1 },
      ],
    };
  }
  const entrance: Connector = { x: 0, z: mid, dir: 3, span: 2 };
  if (variant === 'underpass') {
    const ju = first + 1; // fila del paso inferior
    const wells = [...block(0, 0, ju + 1, ju + 3), ...block(5, 5, ju + 1, ju + 3)];
    const flight = (x0: number): Flight => ({
      x0,
      x1: x0 + 1,
      z0: ju + 1,
      z1: ju + 4,
      dir: 0,
      level: -1,
    });
    return {
      ...base,
      connectors: [
        entrance,
        east(6, last - 0.5),
        west(last - 0.5),
        west(ju + 0.5, -1),
        east(6, ju + 0.5, -1),
      ],
      below: { cells: [...block(0, 5, ju, ju), ...wells], height: HEIGHT.service },
      voids: wells,
      flights: [flight(0), flight(5)],
      rails: [
        { x0: 1, z0: ju + 1, x1: 1, z1: ju + 4, level: 0 },
        { x0: 0, z0: ju + 1, x1: 1, z1: ju + 1, level: 0 },
        { x0: 5, z0: ju + 1, x1: 5, z1: ju + 4, level: 0 },
        { x0: 5, z0: ju + 1, x1: 6, z1: ju + 1, level: 0 },
      ],
    };
  }
  return {
    ...base,
    connectors: [entrance, east(6, first + 1.5), east(6, mid + 0.5), west(first + 1.5)],
    crossingRow: last,
  };
}

// --- Enlaces verticales: cabecera que baja y zona de llegada, por tipo de conexión ---

function vertical(
  type: string,
  w: number,
  d: number,
  direction: 'down' | 'landing',
  kind: Edge['kind'],
): ModuleDef {
  return {
    type,
    variant: 'a',
    category: 'vertical',
    cells: rect(w, d),
    height: HEIGHT.vertical,
    connectors: [door()],
    vertical: { direction, kind },
  };
}

// --- Salas: todas con una puerta en el lado −Z ---

function room(
  type: string,
  w: number,
  d: number,
  plate: string,
  height: number = HEIGHT.room,
  kind?: RoomKind,
): ModuleDef {
  return {
    type,
    variant: 'a',
    category: kind ? 'room' : 'filler',
    cells: rect(w, d),
    height,
    plate,
    connectors: [door(w % 2 === 0 ? 0.5 : w / 2)],
    ...(kind ? { rooms: [kind] } : {}),
  };
}

export const MODULES: readonly ModuleDef[] = [
  ...HALLS,
  ...corridors('corridor', 0.3, HEIGHT.corridor),
  ...corridors('service', 0.6, HEIGHT.service),
  JUNCTION,
  stair('stair_main', 2, 0),
  stair('stair_service', 1, 0.55),

  sidePlatform('a', 8),
  sidePlatform('b', 12),
  sidePlatform('c', 16),
  islandPlatform('a', 8),
  islandPlatform('b', 12),
  twinPlatform('bridge', 10),
  twinPlatform('underpass', 12),
  twinPlatform('crossing', 10),
  tubePlatform('a', 9),
  tubePlatform('b', 12),
  pylonPlatform('a', 10),
  pylonPlatform('b', 13),

  vertical('stairs_down', 1, 3, 'down', 'stairs'),
  vertical('stairs_landing', 1, 2, 'landing', 'stairs'),
  vertical('elevator_down', 2, 2, 'down', 'elevator'),
  vertical('elevator_landing', 2, 2, 'landing', 'elevator'),
  vertical('ramp_down', 1, 4, 'down', 'tunnel'),
  vertical('ramp_landing', 1, 3, 'landing', 'tunnel'),

  // Salas con función de juego (una por tipo de RoomKind)
  room('ticket_office', 3, 2, 'TAQUILLAS', HEIGHT.room, 'ticket_office'),
  room('control_room', 2, 2, 'PUESTO DE MANDO', HEIGHT.room, 'control_room'),
  room('cargo_dock', 3, 3, 'MUELLE DE CARGA', HEIGHT.tall, 'cargo_dock'),
  room('depot_panel', 3, 2, 'COCHERAS', HEIGHT.room, 'depot_panel'),
  room('exit_room', 2, 3, 'SALIDA', HEIGHT.room, 'exit'),

  room('restrooms', 3, 2, 'ASEOS', 2.6),
  room('station_office', 2, 2, 'JEFE DE ESTACIÓN'),
  room('waiting_room', 3, 2, 'SALA DE ESPERA'),
  room('cafe', 3, 2, 'CAFETERÍA', 2.8),
  room('kiosk', 2, 2, 'QUIOSCO'),
  room('lost_property', 2, 2, 'OBJETOS PERDIDOS'),
  room('luggage', 2, 3, 'CONSIGNA'),
  room('infirmary', 2, 2, 'ENFERMERÍA'),
  room('police', 3, 2, 'POLICÍA'),
  room('janitor', 1, 2, 'LIMPIEZA', HEIGHT.low),
  room('crew_room', 2, 2, 'CONDUCTORES'),
  room('break_room', 3, 2, 'PERSONAL'),
  room('lockers', 2, 3, 'VESTUARIOS'),
  room('relay_room', 2, 3, 'ENCLAVAMIENTOS'),
  room('storage', 2, 2, 'ALMACÉN'),
  room('comms_room', 2, 2, 'COMUNICACIONES'),
  room('electrical', 2, 2, 'CUADRO ELÉCTRICO', 2.6),
  room('substation', 3, 3, 'ALTA TENSION', HEIGHT.tall),
  room('battery_room', 2, 2, 'BATERÍAS', 2.6),
  room('ventilation', 3, 2, 'VENTILACIÓN', HEIGHT.tall),
  room('pump_room', 3, 2, 'BOMBAS'),
  room('generator', 2, 3, 'GRUPO ELECTRÓGENO'),
  room('lift_machine', 2, 2, 'MAQUINARIA', HEIGHT.low),
  room('workshop', 2, 3, 'TALLER'),
  room('dormitory', 3, 3, 'DORMITORIO'),
  room('civil_defense', 2, 2, 'DEFENSA CIVIL'),

  // Cocheras (-4): la nave donde duermen los trenes. Cuatro celdas de ancho por ocho de fondo
  {
    ...room('depot_bay', 4, 8, 'NAVE DE COCHERAS', HEIGHT.platform),
    yard: { lanes: [3, 8.2], car: { x: 8.2, z: 13 } },
  },
];

/** Módulo de cada sala con función de juego. */
export const ROOM_MODULE: Record<RoomKind, string> = {
  ticket_office: 'ticket_office',
  control_room: 'control_room',
  cargo_dock: 'cargo_dock',
  depot_panel: 'depot_panel',
  exit: 'exit_room',
};

const byKey = new Map(MODULES.map((m) => [`${m.type}_${m.variant}`, m]));

export const getDef = (type: string, variant = 'a'): ModuleDef => {
  const found = byKey.get(`${type}_${variant}`);
  if (!found) throw new Error(`módulo desconocido: ${type}_${variant}`);
  return found;
};

/** `tipo_variante`, como en los planos de cada estilo. */
export const getDefByKey = (key: string): ModuleDef => {
  const found = byKey.get(key);
  if (!found) throw new Error(`módulo desconocido: ${key}`);
  return found;
};

export const defsOfType = (type: string): ModuleDef[] => MODULES.filter((m) => m.type === type);

/** Plantas que ocupa un módulo hacia arriba (1 o 2). */
export const floorsOf = (def: ModuleDef): number => Math.ceil(def.height / FLOOR_H - 1e-9);

/** `mod_l1_corridor_L_a` — convención del GDD: mod_<nivel>_<tipo>_<variante>. */
export const moduleName = (level: number, def: ModuleDef): string =>
  `mod_l${level}_${def.type}_${def.variant}`;

export function parseModuleName(name: string): { level: number; def: ModuleDef } | null {
  const m = /^mod_l(\d+)_(.+)_([a-z]+)$/.exec(name);
  if (!m) return null;
  const found = byKey.get(`${m[2]}_${m[3]}`);
  return found ? { level: Number(m[1]), def: found } : null;
}
