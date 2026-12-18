/** Estructuras de datos clave del GDD (sección "Generación procedural"). */

import type { MsgRef } from '../i18n/format';
import type { StyleId } from './styles';

export type StationId = string;
export type PlatformId = string;
export type LockId = string;
export type ItemId = string;

export interface ModuleInstance {
  /** Nombre del módulo según la convención del GDD: `mod_<nivel>_<tipo>_<variante>`, p. ej. `mod_l1_corridor_L_a`. */
  module: string;
  /**
   * Posición en metros dentro de la estación (x, z múltiplos de 3; y = planta × 4,5). Es el desplazamiento del
   * origen del módulo (esquina mínima de su huella) DESPUÉS de girarlo: mundo = giro(local) + posición.
   */
  position: [number, number, number];
  /** Giro en pasos de 90°. Cada paso lleva la dirección +Z → +X → −Z → −X (ver `gen/geometry.ts`). */
  rotation: 0 | 1 | 2 | 3;
  /** Andenes de la estación que aloja este módulo. */
  platforms?: PlatformId[];
  /** Salas con función de juego que contiene. */
  rooms?: RoomKind[];
  /** Enlace vertical que representa: `down` = cabecera que baja; `landing` = donde se llega desde arriba. */
  vertical?: {
    direction: 'down' | 'landing';
    kind: 'tunnel' | 'stairs' | 'elevator';
    peer: StationId;
  };
}

/** Unión entre dos módulos de la misma estación: conector `ca` del módulo `a` con `cb` del `b` (índices). */
export interface Joint {
  a: number;
  ca: number;
  b: number;
  cb: number;
}

export interface Station {
  id: StationId;
  /** Nombre visible (placeholder: el metro ficticio o real sigue sin decidir). */
  name: string;
  /** Nivel de profundidad 1..5 (-1 a -5). */
  level: number;
  /** Tipo de metro que imita (aspecto y rotulación); lo asigna `applyStyles`. */
  style: StyleId;
  /** Estación "ancla" fija hecha a mano (una por nivel). */
  anchor: boolean;
  /** Módulos ensamblados; el primero es el vestíbulo central. Vacío hasta aplicar el layout. */
  modules: ModuleInstance[];
  joints: Joint[];
  platforms: PlatformId[];
}

export interface Edge {
  from: StationId;
  to: StationId;
  kind: 'tunnel' | 'stairs' | 'elevator';
  lock?: LockId;
  /**
   * Presente en las aristas de una línea (mismo nivel, se recorren en tren, ambos sentidos).
   * Ausente en las conexiones verticales: van siempre de `from` a `to` (hacia abajo; pilar
   * "descenso inevitable") y `to` está en el nivel siguiente.
   */
  line?: string;
}

/** Línea de metro: camino de estaciones dentro de un nivel. */
export interface Line {
  /** `l<nivel>-<n>`, p. ej. `l2-1`. */
  id: string;
  level: number;
  stops: StationId[];
}

/** Llaves persistentes de la cadena de progresión (v1). */
export type KeyId = 'card_blue' | 'lever_l2' | 'pass_l4' | 'card_red';

/** Salas con función de juego que el layout deberá incluir en la estación indicada. */
export type RoomKind = 'ticket_office' | 'control_room' | 'cargo_dock' | 'depot_panel' | 'exit';

/** Candado puesto en conexiones verticales. Se abre teniendo `key`. */
export interface Lock {
  id: LockId;
  kind: 'card' | 'lever' | 'linePass';
  key: KeyId;
  /** Nivel de la estación de origen de las conexiones que cierra (el candado cierra el paso a `level + 1`). */
  level: number;
}

/** Qué hace falta para abrir la sala donde está una llave. */
export type Requirement =
  | { type: 'key'; key: KeyId }
  /** Consumible por run (fusibles…). Se asume que el generador micro garantiza que hay suficientes en el nivel. */
  | { type: 'consumable'; item: 'fuse'; count: number }
  /** Puzle del nivel, resoluble con conocimiento (no depende de llaves). */
  | { type: 'puzzle'; puzzle: string };

export interface KeyPlacement {
  key: KeyId;
  station: StationId;
  room: RoomKind;
  requires?: Requirement;
}

export interface ExitPlacement {
  station: StationId;
  room: 'exit';
}

/** Resultado de la generación macro: se fija al empezar la partida y no cambia entre runs. */
export interface Network {
  worldSeed: number;
  stations: Station[];
  edges: Edge[];
  lines: Line[];
  /** Estación donde se despierta en cada run (ancla del Nivel -1). */
  startStation: StationId;
  /** Candados (vacío hasta aplicar la progresión). */
  locks: Lock[];
  /** Dónde está cada llave. */
  keys: KeyPlacement[];
  /** La salida del juego (Nivel -5). `null` hasta aplicar la progresión. */
  exit: ExitPlacement | null;
}

export interface TrainRoute {
  line: string;
  stops: StationId[];
  /** Segundos entre salidas. */
  departEvery: number;
}

export interface RunState {
  runNumber: number;
  runSeed: number;
  /** Segundos transcurridos. */
  elapsed: number;
  inventory: ItemId[];
  /** Objetos sueltos ya recogidos en esta run (`fuse:0`…). Se reinicia con cada run. */
  collected: string[];
  /** Estado actual de cada puzle con piezas móviles (id → posiciones). Se reinicia con la run. */
  puzzleState: Record<string, number[]>;
  /** Puzles resueltos en esta run. Se reinicia con la run (el estado de las puertas no persiste). */
  solved: string[];
}

export interface JournalEntry {
  id: string;
  kind: 'note' | 'code' | 'hint';
  /** Título y texto tal como se leyeron (primera línea = título). */
  text: string;
  /**
   * Si la nota es un texto del catálogo (`<clave>.title` y `<clave>.text`), cuál y con qué
   * variables: así el diario se lee en el idioma vigente y no en el de cuando se apuntó.
   */
  ref?: MsgRef;
  runDiscovered: number;
}

export interface SaveData {
  /** Versión del esquema; incrementar al cambiar el formato y migrar en `core/save.ts`. */
  version: number;
  worldSeed: number;
  runNumber: number;
  persistentUnlocks: string[];
  journal: JournalEntry[];
  /** Estaciones en las que se ha estado o por las que se ha pasado en tren. Alimenta el mapa. */
  discoveredStations: StationId[];
  /**
   * Conexiones recorridas (`linkKey` en `systems/map.ts`). El mapa solo traza una conexión una
   * vez recorrida (GDD, "Interfaz").
   */
  travelledLinks: string[];
  /** Lo que cuenta el final: acumulado de todas las runs de esta partida. */
  stats: SaveStats;
}

export interface SaveStats {
  /** Segundos de reloj de las runs ya terminadas (el viaje en tren no cuenta, como en el reloj). */
  seconds: number;
  /** Veces que la Sombra te ha cogido (o un tren te ha pasado por encima). */
  caught: number;
}
