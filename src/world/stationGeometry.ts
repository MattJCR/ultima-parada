import { LANG_OF, PLATE_WORDS } from '../gen/signLang';
import { t } from '../i18n';
import { roomName, secondLine } from './drawnText';
import {
  CELL,
  DIR_VEC,
  FLOOR_H,
  cellKey,
  rotPoint,
  rotateCells,
  turn,
  type Dir,
  type Vec,
} from '../gen/geometry';
import { BLUEPRINTS } from '../gen/blueprints';
import { fareGates, type GateLine } from './fareGates';
import { casingPiece, roomDoor, type DoorParts, type RoomDoor } from './roomDoors';
import { CHAIN } from '../gen/progression';
import { findServiceDoor } from './serviceDoor';
import { buildNavGraph, type NavGraph } from './navGraph';
import { hideSpotsOf, lockerDoor, type HideSpot } from './hideSpots';
import { CAB_D, placeCab, type CabSite } from './cabSite';
import { furnishRoom } from './roomFurniture';
import {
  deck,
  flight,
  merge,
  railing,
  worldRect,
  type Built,
  type Rect,
  tiltedBounds,
} from './structures';
import { instanceGeometry } from '../gen/layout';
import { placeDecor } from './stationProps';
import { planTvs, type TvSet } from './tvs';
import { planRemains } from './remains';
import { planRadio, type RadioSite } from './radios';
import { planExhibit, type ExhibitSite } from './exhibits';
import {
  hasLandmarks,
  noLandmarks,
  planLandmarks,
  type CraneSite,
  type Landmarks,
} from './landmarks';
import { lockedRoom } from '../gen/caches';
import { motorRoom } from '../gen/power';
import { placeControl, type ControlSite } from './controlSite';
import { placeCache, type CacheSite } from './cacheSite';
import { buildAcousticMap, type AcousticMap } from './acousticMap';
import { beamPieces, framePiece, trackPieces, wallTrims, type BeamCell } from './stationDetails';
import { type PieceName, lampFor, type Placement } from './kitSpec';
import { TUNNEL_CELLS, floorsOf, type ModuleDef } from '../gen/modules';
import { GATES, POSITIONS } from '../gen/puzzles';
import type { Connector, ModuleCategory } from '../gen/modules';
import type { PlatformId, RoomKind, Station, StationId } from '../gen/types';
import { SIGN_FRAME, SIGN_HANG, SIGN_ROD_AT, SIGN_SIZE, type SignSpec } from '../gen/signs';
import { exitText, planWallSigns } from './wallSigns';
import type { CorridorSpan, WallSlot, WorldSpots, Zone } from '../gen/worldAnomalies';

/**
 * Geometría 3D de una estación a partir de su layout, con cajas (sin Three.js ni Rapier, para
 * poder probarla en Node). La arquitectura (suelos, paredes, techos, escaleras) sale de aquí, con
 * la misma huella y los mismos conectores que el catálogo; el detalle son piezas del kit
 * (`kitSpec.ts`), de las que aquí se decide dónde van.
 *
 * Unidades: metros. Eje Y hacia arriba. Una estación tiene hasta tres plantas separadas
 * `FLOOR_H` (4,5 m): vestíbulo (y = 4,5), andenes (y = 0) y galería de servicio (y = −4,5).
 */

export const WALL_T = 0.3;
export const FLOOR_T = 0.2;
export const CEIL_T = 0.15;
export const PIT_DEPTH = 1.2;
/** El hueco ante una bajada: cuánto se mete desde la pared y cuánto baja (ver `kit.py`). */
export const WELL = { depth: 1.5, drop: 1.2 };
/**
 * Hasta dónde llega la cabeza del tren: el centro del primer coche queda a este distancia del final
 * del andén (9 m de medio coche + 2 m de margen), así el convoy se alinea con el andén hacia atrás.
 */
export const STOP_BEFORE_END = 11;
/** Distancia de seguridad (m) entre lo que se ve de un tren y el fondo de su túnel. */
export const TRAIN_MARGIN = 1.5;
export const BARRIER_H = 1.1;
/** Techo de los túneles (m), como el de los andenes. */
const TUNNEL_H = 4.1;
/** Ancho del hueco de la puerta de una sala y altura de su dintel (m). */
export const DOOR_W = 1.4;
export const DOOR_H = 2.3;
/** Pedestal de las salas con función de juego (m): alto, y desplazamiento desde el centro. */
export const PEDESTAL_H = 0.9;
const PEDESTAL_OFFSET = 0.8;
/** Consola del puzle de cocheras (m): separación entre manivelas y altura de la consola. */
const PANEL_PITCH = 0.36;
const PANEL_H = 0.95;
/** Distancia (m) del centro de la consola a la pared de detrás. */
const PANEL_FROM_WALL = 0.9;
/** Altura a la que flota un objeto recogible sobre su soporte. */
export const ITEM_HOVER = 0.3;

/** Lado (m) del hueco que el mobiliario deja en el centro de cada celda de una sala. */
const LOOT_CLEAR = 0.62;

/** Caja alineada con los ejes: centro y tamaño. */
export interface Box {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}
export interface TaggedBox extends Box {
  /** Material: 'wall' | 'floor' | 'ceil' | 'pit' | 'stripe' | 'stair' | 'rail' | `room:<tipo>`… */
  mat: string;
  /** Solo ocupa sitio (y puede colisionar): lo que se ve es una pieza del kit. */
  hidden?: boolean;
  /** Si es una pared que llega al suelo, altura de ese suelo (para las molduras). */
  trim?: number;
}

/** Caja girada sobre X o Z (rampas de escalera, pasamanos): colisiona y, si no está oculta, se ve. */
export interface TiltedBox extends TaggedBox {
  rotX: number;
  rotZ: number;
}

/** Bóveda de una nave: visual, por encima de la altura de los trenes. */
export interface Vault extends Rect {
  /** Eje a lo largo del que corre la bóveda. */
  axis: 'x' | 'z';
  /** Arranque y clave (altura absoluta, m). */
  spring: number;
  crown: number;
  /** Casetones (nervios). */
  coffered: boolean;
}

/** Paso a nivel: rampas al fondo del foso y barreras que se cierran cuando viene un tren. */
export interface Crossing {
  platforms: PlatformId[];
  /** Zona peligrosa: el paso entre las dos barreras. */
  area: Box;
  /** Collider de cada barrera (se activa al cerrar). */
  arms: Box[];
}

/** Algo que se puede usar en una sala: rearmar las luces o consultar el horario. */
export interface RoomService extends Vec3 {
  kind: 'breaker' | 'schedule';
}

/** Placa de puerta. */
export interface Plate {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Rótulo en el idioma de la estación y, si difiere, su traducción. */
  text: string;
  sub?: string;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * A qué distancia del centro de la vía se aparece al bajar del tren (y donde no se ponen columnas):
 * con las puertas al alcance y con ángulo para apuntarlas sin agacharse.
 */
export const spawnFromTrack = (trackWidth: number): number => Math.max(trackWidth / 2 + 0.5, 2.9);
/** Distancia a lo largo del tren del centro a cada puerta (como `DOOR_OFFSET` del tren). */
const DOOR_ALONG = 3.6;

/** Dónde para un tren junto a un andén. El sistema de trenes lo usará para colocar y mover el tren. */
export interface TrainStop {
  platform: PlatformId;
  /** Centro de la vía en el punto de parada (y = nivel del andén): donde queda el centro del primer coche. */
  position: Vec3;
  /** Centro de la vía a lo largo del andén (para colgar el cartel). */
  centre: Vec3;
  /** Dirección en la que avanza el tren al llegar (0 = +Z, 1 = +X, 2 = −Z, 3 = −X). */
  arriveDir: Dir;
  /** Lado del andén respecto a la vía, donde se abren las puertas. */
  platformSide: Dir;
  /** Metros de vía disponibles contando el túnel. */
  trackLength: number;
  /** Ancho de la vía (m): el foso entre los dos andenes. El tren va centrado en él. */
  trackWidth: number;
  /**
   * Tramo de vía donde puede verse el tren: metros `[atrás, delante]` desde `position`, medidos en
   * `arriveDir`. Acaba `TRAIN_MARGIN` antes del fondo de cada túnel: más allá hay salas y pasillos.
   */
  corridor: [number, number];
  /** Tramo con andén al lado, en las mismas coordenadas: solo ahí se puede subir. */
  platformSpan: [number, number];
}

/** El banco en el que se despierta: su centro y hacia dónde da (unitario, de la pared a la sala). */
/** A cuánto del centro del banco, a lo largo del muro, van los papeles (m). */
export const BOARD_ALONG = 1.75;

export interface WakeBench {
  x: number;
  z: number;
  nx: number;
  nz: number;
  /** Altura del suelo. */
  floor: number;
  /** Donde se queda de pie (el `spawn` de la estación). */
  spawn: Vec3;
  /**
   * A qué lado del banco hay pared para los papeles (`world/progressBoard.ts`): el signo de la
   * distancia a lo largo de la pared; `null` si no hay sitio a ninguno.
   */
  board: 1 | -1 | null;
}

/** Un coche aparcado en la nave de cocheras: centro a ras de suelo, con el largo sobre su z local. */
export interface ParkedCar {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
/** Lo que ocupa: el largo y ancho de un coche de `trainMesh.ts`, y su techo sobre las vías. */
export const PARKED_LENGTH = 18;
export const PARKED_WIDTH = 2.4;
export const PARKED_HEIGHT = 3.85;

export interface MotorSite {
  /** Pie del armario, a ras de la pared, y hacia dónde mira. */
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  module: number;
}

export interface RoomArea {
  module: number;
  /** Tipo de sala del catálogo (`gen/modules.ts`). */
  type: string;
  rect: Rect;
  /** Suelo de la sala. */
  y: number;
}

export interface StationGeometry {
  stationId: StationId;
  parked: ParkedCar[];
  /** Fase 2: por dónde andar y dónde esconderse. */
  nav: NavGraph;
  hideSpots: HideSpot[];
  floors: TaggedBox[];
  pitFloors: TaggedBox[];
  ceilings: TaggedBox[];
  walls: TaggedBox[];
  stripes: TaggedBox[];
  props: TaggedBox[];
  /** Molduras de pared (`skirting`, `band`, `cornice`): solo visuales. */
  trims: TaggedBox[];
  /** Piezas de arte colocadas. */
  pieces: Placement[];
  /** Cajas con colisión: suelos, foso, paredes, dinteles y props. */
  solids: Box[];
  /** Cajas inclinadas (escaleras, rampas, pasamanos): colisionan. */
  tilted: TiltedBox[];
  vaults: Vault[];
  /** Línea de tornos del vestíbulo. */
  gates: GateLine | null;
  crossing: Crossing | null;
  plates: Plate[];
  /** Puertas de las salas, cerradas al entrar (la del escondite es la persiana). */
  doors: RoomDoor[];
  services: RoomService[];
  /** La radio de la estación, si la hay (ver `world/radios.ts`). */
  radio: RadioSite | null;
  /** El cartel, la foto o el cuadro que cuelga de una pared (ver `world/exhibits.ts`). */
  exhibit: ExhibitSite | null;
  /** Lo propio de las anclas del -2 al -5 (ver `world/landmarks.ts`). */
  landmarks: Landmarks;
  /** Teles abandonadas contra las paredes (ver `world/tvs.ts`). */
  tvs: TvSet[];
  /** Cuadro de arranque del motor de la sala de máquinas (ver `gen/power.ts`). */
  motor: MotorSite | null;
  /** Las salas de la estación: la megafonía cita a alguna (ver `systems/summons.ts`). */
  roomAreas: RoomArea[];
  /** Barreras invisibles a lo largo del borde de cada vía; se abren cuando para un tren. */
  barriers: { platform: PlatformId; box: Box }[];
  trainStops: TrainStop[];
  /** Túneles profundos tras la boca de cada vía (visuales, con colisión por si alguien baja al foso). */
  tunnels: { dir: Dir; mouth: number; across: [number, number]; length: number }[];
  /** Posiciones de los fluorescentes. */
  fixtures: Vec3[];
  /** Carteles colgados del techo (ver `gen/signs.ts`): `y` es la altura del techo donde cuelgan. */
  signs: SignSpec[];
  /** Sitios libres para las anomalías de mundo (ver `gen/worldAnomalies.ts`). */
  spots: WorldSpots;
  /** Zonas de enlace vertical (se bajará/llegará por ellas). */
  verticals: {
    direction: 'down' | 'landing';
    kind: string;
    peer: StationId;
    box: Box;
    /** Las puertas, en la pared de enfrente de la entrada: punto a ras de muro y hacia dónde miran. */
    portal: { x: number; z: number; nx: number; nz: number };
  }[];
  /**
   * Salas con función de juego. Cada una lleva un pedestal (con colisión) donde está su objeto:
   * la llave, o el panel de la salida. `item` es el punto donde flota el objeto, sobre el pedestal.
   */
  rooms: { kind: RoomKind; item: Vec3; pedestal: Box; panel?: PanelLayout }[];
  /** Centros de celda libres, donde puede plantarse la Sombra. */
  standing: Vec3[];
  /** Escondite con minipuzle: persiana o taquilla (ver `gen/caches.ts`). */
  cache: CacheSite | null;
  /** Panel de la sala de control del nivel, si le toca a esta estación. */
  control: ControlSite | null;
  /** El morro del tren de mantenimiento (solo en la estación de cocheras). */
  cab: CabSite | null;
  /** Dónde aparece el jugador al despertar (vestíbulo) y al llegar por un enlace vertical. */
  spawn: Vec3;
  /** Solo en la estación inicial. */
  wakeBench: WakeBench | null;
  landing: Vec3 | null;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Por dónde se propaga el sonido (ver `audio/acoustics.ts`). */
  acoustics: AcousticMap;
  /** Categoría del módulo en el punto (x, y, z), o `null` fuera de la estación. Para el audio. */
  areaAt(x: number, z: number, y?: number): ModuleCategory | null;
}

/**
 * Cuadro de mandos de las cocheras: una consola con una manivela por compuerta y, detrás, un
 * tablero con una rejilla de luces (una columna por compuerta, una fila por posición; la fila 0,
 * la de abajo, es la alineada). Las luces sobresalen del tablero por los dos lados, así que se
 * ven desde cualquier lado; las manivelas están delante (`front`) y se usan desde ahí.
 */
export interface PanelLayout {
  base: Box;
  board: Box;
  /** Hacia dónde mira la consola (vector unitario en XZ): hacia la puerta de la sala. */
  front: { x: number; z: number };
  /** Manivelas, una por compuerta (puntos de interacción). */
  handles: Vec3[];
  /** `lamps[compuerta][posición]` */
  lamps: Vec3[][];
}

interface CellInfo {
  mod: number;
  i: number;
  j: number;
  /** Planta (−1, 0, 1). */
  f: number;
  /** Suelo de la planta (m). */
  yf: number;
  /** Hasta dónde llegan sus paredes dentro de esta planta (m). */
  top: number;
  /** Altura del techo, o `null` si sigue abierta por arriba. */
  ceil: number | null;
  /** Tiene losa de suelo. */
  floor: boolean;
  pit: boolean;
  /** Boca de túnel: paredes y techo negros. */
  tunnel: boolean;
  /** Paso a nivel: rebajada hasta el fondo del foso. */
  sunk: boolean;
  tag: string;
  /** Plataforma a la que pertenece la vía, si es foso. */
  platform?: PlatformId;
}

const SIDES: readonly (readonly [Dir, number, number])[] = [
  [0, 0, 1],
  [1, 1, 0],
  [2, 0, -1],
  [3, -1, 0],
];

interface EdgeRef {
  key: string;
  orient: 'X' | 'Z'; // Z: arista paralela al eje X (entre celdas con distinta z); X: paralela al eje Z
  across: number; // coordenada del borde (en celdas)
  along: number; // índice de celda a lo largo de la arista
}

function edgeOf(i: number, j: number, dir: Dir): EdgeRef {
  switch (dir) {
    case 0:
      return { key: `Z:${i}:${j + 1}`, orient: 'Z', across: j + 1, along: i };
    case 2:
      return { key: `Z:${i}:${j}`, orient: 'Z', across: j, along: i };
    case 1:
      return { key: `X:${i + 1}:${j}`, orient: 'X', across: i + 1, along: j };
    default:
      return { key: `X:${i}:${j}`, orient: 'X', across: i, along: j };
  }
}

/** Aristas que cubre una abertura (conector) de 1 o 2 celdas. */
export function connectorEdges(c: Connector): EdgeRef[] {
  const horizontal = c.dir % 2 === 0; // abertura a lo largo del eje X
  const along = horizontal ? c.x : c.z;
  const across = horizontal ? c.z : c.x;
  const cells =
    c.span === 1 ? [Math.floor(along)] : [Math.floor(along - 0.5), Math.floor(along + 0.5)];
  return cells.map((a) =>
    horizontal
      ? { key: `Z:${a}:${across}`, orient: 'Z' as const, across, along: a }
      : { key: `X:${across}:${a}`, orient: 'X' as const, across, along: a },
  );
}

/** Agrupa celdas en rectángulos (relleno voraz por filas). Devuelve [i0, j0, ancho, fondo]. */
export function mergeCells(cells: Iterable<Vec>): [number, number, number, number][] {
  const left = new Set<string>();
  const list: Vec[] = [];
  for (const [i, j] of cells) {
    left.add(cellKey(i, j));
    list.push([i, j]);
  }
  list.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const out: [number, number, number, number][] = [];
  for (const [i, j] of list) {
    if (!left.has(cellKey(i, j))) continue;
    let w = 1;
    while (left.has(cellKey(i + w, j))) w++;
    let d = 1;
    for (;;) {
      let full = true;
      for (let x = 0; x < w; x++) if (!left.has(cellKey(i + x, j + d))) full = false;
      if (!full) break;
      d++;
    }
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) left.delete(cellKey(i + x, j + y));
    out.push([i, j, w, d]);
  }
  return out;
}

interface Segment {
  orient: 'X' | 'Z';
  across: number;
  along: number;
  bottom: number;
  top: number;
  mat: string;
  thickness: number;
  trim?: number;
}

/** Une segmentos contiguos de una misma pared en cajas largas. Las puntas se alargan para cerrar esquinas. */
function wallRuns(segments: Iterable<Segment>): TaggedBox[] {
  const groups = new Map<string, Segment[]>();
  for (const s of segments) {
    const key = `${s.orient}|${s.across}|${s.bottom}|${s.top}|${s.mat}|${s.thickness}|${s.trim}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(s);
  }
  const out: TaggedBox[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => a.along - b.along);
    let start = 0;
    for (let n = 1; n <= list.length; n++) {
      const prev = list[n - 1] as Segment;
      if (n < list.length && (list[n] as Segment).along === prev.along + 1) continue;
      const first = list[start] as Segment;
      const length = (prev.along - first.along + 1) * CELL + first.thickness;
      const mid = ((first.along + prev.along + 1) / 2) * CELL;
      const y = (first.bottom + first.top) / 2;
      const sy = first.top - first.bottom;
      out.push(
        first.orient === 'Z'
          ? {
              x: mid,
              y,
              z: first.across * CELL,
              sx: length,
              sy,
              sz: first.thickness,
              mat: first.mat,
              trim: first.trim,
            }
          : {
              x: first.across * CELL,
              y,
              z: mid,
              sx: first.thickness,
              sy,
              sz: length,
              mat: first.mat,
              trim: first.trim,
            },
      );
      start = n;
    }
  }
  return out;
}

const boxFromCells = (i: number, j: number, w: number, d: number, y: number, sy: number): Box => ({
  x: ((i + (i + w)) / 2) * CELL,
  y,
  z: ((j + (j + d)) / 2) * CELL,
  sx: w * CELL,
  sy,
  sz: d * CELL,
});

/** Cuánto sobresale del muro algo pegado a él, y cuánto ocupa a lo largo (m), para ver si el sitio está libre. */
const SLOT_DEPTH = 0.7;
const SLOT_HALF_WIDTH = 0.95;

type Geo = NonNullable<ReturnType<typeof instanceGeometry>>;

const cellAt = (i: number, j: number, f: number): string => `${i},${j},${f}`;
const openingKey = (edge: string, f: number): string => `${edge}@${f}`;

const isRoom = (def: ModuleDef): boolean => def.category === 'room' || def.category === 'filler';

/** Suelo de cada tipo de sala. */
const FLOOR_TAGS: Record<string, string> = {
  restrooms: 'floor:tile',
  infirmary: 'floor:tile',
  lockers: 'floor:tile',
  janitor: 'floor:tile',
  cafe: 'floor:check',
  station_office: 'floor:wood',
  break_room: 'floor:wood',
  waiting_room: 'floor:wood',
  lost_property: 'floor:wood',
  electrical: 'floor:metal',
  substation: 'floor:metal',
  battery_room: 'floor:metal',
  ventilation: 'floor:metal',
  pump_room: 'floor:metal',
  generator: 'floor:metal',
  lift_machine: 'floor:metal',
};

function computeSpots(
  station: Station,
  geos: readonly Geo[],
  cells: ReadonlyMap<string, CellInfo>,
  openings: ReadonlySet<string>,
  props: readonly Box[],
  spawn: Vec3,
  /** Admite también paredes de celdas junto a un hueco (para el panel de control). */
  nearDoors = false,
  /** Contar también las paredes de los andenes (para las señales de salida). */
  platforms = false,
): WorldSpots {
  const doorish = (i: number, j: number, f: number): boolean => {
    for (const [di, dj] of [[0, 0], ...SIDES.map((s) => [s[1], s[2]])] as [number, number][])
      for (const [dir] of SIDES)
        if (openings.has(openingKey(edgeOf(i + di, j + dj, dir).key, f))) return true;
    return false;
  };
  const wallSlots: WallSlot[] = [];
  for (const c of cells.values()) {
    const def = geos[c.mod]?.def;
    const cat = def?.category ?? '';
    if (!c.floor || c.pit || c.tunnel || !c.tag.startsWith('floor')) continue;
    if ((cat === 'platform' && !platforms) || cat === 'vertical' || cat === 'stair') continue;
    const { i, j, f, yf } = c;
    const cx = (i + 0.5) * CELL;
    const cz = (j + 0.5) * CELL;
    if (Math.abs(spawn.y - yf) < 1 && Math.hypot(cx - spawn.x, cz - spawn.z) < 5) continue;
    if (!nearDoors && doorish(i, j, f)) continue;
    const face = WALL_T / 2 + (def?.inset ?? 0);
    for (const [dir, di, dj] of SIDES) {
      const n = cells.get(cellAt(i + di, j + dj, f));
      // Pared lisa: no hay celda al otro lado, o es de otro módulo sin unión
      if (n && (n.mod === c.mod || openings.has(openingKey(edgeOf(i, j, dir).key, f)))) continue;
      const nx = -di;
      const nz = -dj;
      // Cara interior del muro: la arista menos medio grosor hacia dentro
      const x = di !== 0 ? (di > 0 ? i + 1 : i) * CELL + nx * face : cx;
      const z = dj !== 0 ? (dj > 0 ? j + 1 : j) * CELL + nz * face : cz;
      // Libre de objetos: nada de más de 0,3 m de alto en el rectángulo pegado al muro
      const free = props.every((b) => {
        if (b.y + b.sy / 2 < yf + 0.3 || b.y - b.sy / 2 > yf + 2.2) return true;
        const along = nx !== 0 ? Math.abs(b.z - z) - b.sz / 2 : Math.abs(b.x - x) - b.sx / 2;
        const depth = nx !== 0 ? (b.x - x) * nx : (b.z - z) * nz;
        const half = nx !== 0 ? b.sx / 2 : b.sz / 2;
        return along > SLOT_HALF_WIDTH || depth - half > SLOT_DEPTH || depth + half < -0.05;
      });
      if (free) wallSlots.push({ x, y: yf, z, nx, nz, category: cat });
    }
  }

  const corridors: CorridorSpan[] = [];
  const zones: Zone[] = [];
  geos.forEach((g, mi) => {
    const is = g.cells.map((c) => c[0]);
    const js = g.cells.map((c) => c[1]);
    const [minI, maxI] = [Math.min(...is), Math.max(...is)];
    const [minJ, maxJ] = [Math.min(...js), Math.max(...js)];
    const y = g.floor * FLOOR_H;
    if (!['platform', 'vertical', 'stair'].includes(g.def.category))
      zones.push({
        mod: mi,
        category: g.def.category,
        y,
        minX: minI * CELL,
        maxX: (maxI + 1) * CELL,
        minZ: minJ * CELL,
        maxZ: (maxJ + 1) * CELL,
      });
    if (!g.def.type.endsWith('_straight')) return;
    // Recto y de una celda de ancho, con una unión en cada extremo
    const open = (i: number, j: number, dir: Dir): boolean =>
      openings.has(openingKey(edgeOf(i, j, dir).key, g.floor));
    if (minI === maxI && g.cells.length === maxJ - minJ + 1) {
      if (open(minI, minJ, 2) && open(minI, maxJ, 0))
        corridors.push({
          id: `${station.id}:c${mi}`,
          axis: 'z',
          y,
          from: minJ * CELL,
          to: (maxJ + 1) * CELL,
          lateral: (minI + 0.5) * CELL,
        });
    } else if (minJ === maxJ && g.cells.length === maxI - minI + 1) {
      if (open(minI, minJ, 3) && open(maxI, minJ, 1))
        corridors.push({
          id: `${station.id}:c${mi}`,
          axis: 'x',
          y,
          from: minI * CELL,
          to: (maxI + 1) * CELL,
          lateral: (minJ + 0.5) * CELL,
        });
    }
  });
  return { wallSlots, corridors, zones };
}

/** Quita de los suelos a la altura `y` el rectángulo (en planta) de `hole`. */
function cutFloor(floors: TaggedBox[], hole: Box, y: number): void {
  const [hx0, hx1] = [hole.x - hole.sx / 2, hole.x + hole.sx / 2];
  const [hz0, hz1] = [hole.z - hole.sz / 2, hole.z + hole.sz / 2];
  for (let n = floors.length - 1; n >= 0; n--) {
    const f = floors[n]!;
    const [x0, x1] = [f.x - f.sx / 2, f.x + f.sx / 2];
    const [z0, z1] = [f.z - f.sz / 2, f.z + f.sz / 2];
    if (Math.abs(f.y - y) > 0.01 || x1 <= hx0 || x0 >= hx1 || z1 <= hz0 || z0 >= hz1) continue;
    const rest: TaggedBox[] = [];
    const keep = (ax: number, bx: number, az: number, bz: number): void => {
      if (bx - ax > 0.001 && bz - az > 0.001)
        rest.push({ ...f, x: (ax + bx) / 2, sx: bx - ax, z: (az + bz) / 2, sz: bz - az });
    };
    keep(x0, hx0, z0, z1);
    keep(hx1, x1, z0, z1);
    keep(Math.max(x0, hx0), Math.min(x1, hx1), z0, hz0);
    keep(Math.max(x0, hx0), Math.min(x1, hx1), hz1, z1);
    floors.splice(n, 1, ...rest);
  }
}

/** Centros de celda de andén, sala o pasillo sin nada a la altura del cuerpo. */
function standingPoints(
  cells: ReadonlyMap<string, CellInfo>,
  solids: readonly Box[],
  tilted: readonly Box[],
): Vec3[] {
  const out: Vec3[] = [];
  const all = [...solids, ...tilted];
  for (const c of cells.values()) {
    if (!c.floor || c.pit || c.tunnel || c.sunk) continue;
    const x = (c.i + 0.5) * CELL;
    const z = (c.j + 0.5) * CELL;
    const blocked = all.some(
      (b) =>
        Math.abs(b.x - x) < b.sx / 2 + 0.3 &&
        Math.abs(b.z - z) < b.sz / 2 + 0.3 &&
        b.y - b.sy / 2 < c.yf + 1.8 &&
        b.y + b.sy / 2 > c.yf + 0.2,
    );
    if (!blocked) out.push({ x, y: c.yf, z });
  }
  return out;
}

/** Altura de la bóveda en un punto (la clave, fuera de ella). */
export function vaultHeight(v: Vault, x: number, z: number): number {
  const [p, lo, hi] = v.axis === 'z' ? [x, v.x0, v.x1] : [z, v.z0, v.z1];
  const u = Math.min(1, Math.abs((p - (lo + hi) / 2) / ((hi - lo) / 2)));
  return v.spring + (v.crown - v.spring) * Math.sqrt(1 - u * u);
}

const inside = (r: Rect, x: number, z: number): boolean =>
  x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** La superficie de techo más baja sobre (x, z) a partir de la altura `from`. */
export function ceilingAbove(
  ceilings: readonly Box[],
  vaults: readonly Vault[],
  x: number,
  z: number,
  from: number,
): { shell: number; low: number } {
  let shell = Infinity;
  let low = Infinity;
  for (const b of ceilings) {
    if (Math.abs(x - b.x) > b.sx / 2 || Math.abs(z - b.z) > b.sz / 2) continue;
    const y = b.y - b.sy / 2;
    if (y < from) continue;
    shell = Math.min(shell, y);
    low = Math.min(low, y);
  }
  for (const v of vaults) {
    if (x < v.x0 || x > v.x1 || z < v.z0 || z > v.z1) continue;
    const y = vaultHeight(v, x, z) - 0.04;
    if (y < from) continue;
    shell = Math.min(shell, y);
    low = Math.min(low, v.coffered ? y - 0.07 : y); // los casetones cuelgan por debajo
  }
  return { shell, low };
}

/** Ajusta la altura de cuelgue de un cartel y anota hasta dónde llega cada varilla. */
function hang(sign: SignSpec, ceilings: readonly Box[], vaults: readonly Vault[]): void {
  const [w] = SIGN_SIZE[sign.kind];
  const above = (offset: number) =>
    ceilingAbove(
      ceilings,
      vaults,
      sign.x + (sign.axis === 'z' ? offset : 0),
      sign.z + (sign.axis === 'z' ? 0 : offset),
      sign.y - 0.7,
    );
  // El canto superior del marco queda 2 cm por debajo de lo más bajo que haya en todo su ancho
  const half = w / 2 + SIGN_FRAME;
  for (const k of [-1, -0.5, 0, 0.5, 1])
    sign.y = Math.min(sign.y, above(k * half).low - 0.02 + SIGN_HANG - SIGN_FRAME);
  const rod = (side: number): number => {
    const y = above(side * w * SIGN_ROD_AT).shell;
    return Number.isFinite(y) ? y : sign.y;
  };
  sign.rods = [rod(-1), rod(1)];
}

const roomRect = (cells: readonly (readonly [number, number])[]): Rect => {
  const is = cells.map((c) => c[0]);
  const js = cells.map((c) => c[1]);
  return {
    x0: Math.min(...is) * CELL,
    x1: (Math.max(...is) + 1) * CELL,
    z0: Math.min(...js) * CELL,
    z1: (Math.max(...js) + 1) * CELL,
  };
};

/** Armario de arranque: ancho, fondo y alto de su colisión (pieza `motor_starter`). */
const MOTOR = { w: 1.1, d: 0.44, h: 1.86, top: 2.72 } as const;

/**
 * Dónde va el armario: en la pared de enfrente de la puerta, que es lo primero que se ve; si allí
 * no cabe (un panel, una puerta de servicio), en una de los lados. `keep` es lo que los muebles no
 * pueden pisar: el armario y el sitio para ponerse delante.
 */
function motorSpot(
  rect: Rect,
  door: { x: number; z: number; nx: number; nz: number },
  y: number,
  reserved: readonly Box[],
): { at: Omit<MotorSite, 'module'>; body: Box; keep: Box } | null {
  const inner = { x0: rect.x0 + 0.15, x1: rect.x1 - 0.15, z0: rect.z0 + 0.15, z1: rect.z1 - 0.15 };
  const [fx, fz] = [-door.nx, -door.nz];
  const walls: [number, number][] = [
    [-fx, -fz],
    [-fz, fx],
    [fz, -fx],
  ];
  const overlaps = (a: Box, b: Box): boolean =>
    Math.abs(a.x - b.x) < (a.sx + b.sx) / 2 && Math.abs(a.z - b.z) < (a.sz + b.sz) / 2;
  const doorway: Box = {
    x: door.x + fx * 0.85,
    y,
    z: door.z + fz * 0.85,
    sx: 1.7,
    sy: 2,
    sz: 1.7,
  };
  for (const [nx, nz] of walls) {
    const alongX = nz !== 0;
    const [lo, hi] = alongX ? [inner.x0, inner.x1] : [inner.z0, inner.z1];
    const face = alongX ? (nz > 0 ? inner.z0 : inner.z1) : nx > 0 ? inner.x0 : inner.x1;
    for (const off of [0, 1.1, -1.1, 2, -2]) {
      const c = (lo + hi) / 2 + off;
      if (c - MOTOR.w / 2 < lo || c + MOTOR.w / 2 > hi) continue;
      const slab = (depth: number, h: number): Box => ({
        x: alongX ? c : face + (nx * depth) / 2,
        y: y + h / 2,
        z: alongX ? face + (nz * depth) / 2 : c,
        sx: alongX ? MOTOR.w : depth,
        sy: h,
        sz: alongX ? depth : MOTOR.w,
      });
      const keep = slab(1.25, MOTOR.h);
      if (overlaps(keep, doorway) || reserved.some((r) => overlaps(keep, r))) continue;
      return {
        at: { x: alongX ? c : face, y, z: alongX ? face : c, nx, nz },
        body: slab(MOTOR.d, MOTOR.h),
        keep,
      };
    }
  }
  return null;
}

export function computeStationGeometry(
  station: Station,
  opts: {
    isStart?: boolean;
    hasControl?: boolean;
    /** Aquí suena un programa largo: tiene que haber su aparato. */
    programme?: 'radio' | 'tv';
  } = {},
): StationGeometry {
  const plan = BLUEPRINTS[station.style];
  const lang = LANG_OF[station.style];
  const geos = station.modules.map((m) => {
    const g = instanceGeometry(m);
    if (!g) throw new Error(`módulo inválido ${m.module}`);
    return g;
  });

  // --- Celdas (una por planta que ocupa cada módulo) ---
  const cells = new Map<string, CellInfo>();
  geos.forEach((g, mi) => {
    const m = station.modules[mi]!;
    const def = g.def;
    const room = m.rooms?.[0];
    const tag = room
      ? `room:${room}`
      : def.category === 'vertical'
        ? 'vertical'
        : (FLOOR_TAGS[def.type] ?? 'floor');
    const set = (list: readonly (readonly [number, number])[]) =>
      new Set(rotateCells(list, m.rotation, g.offset).map(([i, j]) => cellKey(i, j)));
    const tunnelCells = set(def.tunnel ?? []);
    const voidCells = new Set(g.voids.map(([i, j]) => cellKey(i, j)));
    const sunk =
      def.crossingRow === undefined
        ? new Set<string>()
        : set([
            [1, def.crossingRow],
            [4, def.crossingRow],
          ]);
    const trackOf = new Map<string, PlatformId | undefined>();
    g.tracks.forEach((track, t) =>
      track.forEach(([i, j]) => trackOf.set(cellKey(i, j), m.platforms?.[t])),
    );
    const base = g.floor * FLOOR_H;
    const bands = floorsOf(def);
    for (const [i, j] of g.cells) {
      const k = cellKey(i, j);
      const pit = trackOf.has(k);
      const tunnel = tunnelCells.has(k);
      const ceil = base + (tunnel ? TUNNEL_H : def.height);
      const layers = tunnel ? 1 : bands;
      for (let b = 0; b < layers; b++) {
        const yf = base + b * FLOOR_H;
        cells.set(cellAt(i, j, g.floor + b), {
          mod: mi,
          i,
          j,
          f: g.floor + b,
          yf,
          top: Math.min(ceil, yf + FLOOR_H),
          ceil: b === layers - 1 ? ceil : null,
          floor: b === 0 && !pit && !voidCells.has(k) && !sunk.has(k),
          pit: b === 0 && pit,
          tunnel,
          sunk: b === 0 && sunk.has(k),
          tag,
          platform: trackOf.get(k),
        });
      }
    }
    // Paso inferior: la planta de abajo; bajo los huecos de escalera no hay techo
    for (const [i, j] of g.below) {
      const yf = base - FLOOR_H;
      const open = voidCells.has(cellKey(i, j));
      const top = open ? base : yf + (def.below?.height ?? 2.6);
      cells.set(cellAt(i, j, g.floor - 1), {
        mod: mi,
        i,
        j,
        f: g.floor - 1,
        yf,
        top,
        ceil: open ? null : top,
        floor: true,
        pit: false,
        tunnel: false,
        sunk: false,
        tag: 'floor',
      });
    }
  });

  // --- Aberturas: las aristas cubiertas por una unión entre módulos ---
  const openings = new Set<string>();
  /** Aberturas que son puertas de sala: hueco estrecho con dintel y placa. */
  const doors = new Map<string, number>();
  const plates: Plate[] = [];
  /** Puertas de sala, por índice de módulo. */
  const roomDoors = new Map<number, DoorParts>();
  for (const j of station.joints) {
    const c = geos[j.a]!.connectors[j.ca] as Connector;
    const level = c.level ?? 0;
    const roomMod = isRoom(geos[j.b]!.def) ? j.b : isRoom(geos[j.a]!.def) ? j.a : null;
    for (const e of connectorEdges(c)) {
      openings.add(openingKey(e.key, level));
      if (roomMod !== null) doors.set(openingKey(e.key, level), roomMod);
    }
    if (roomMod === null) continue;
    const def = geos[roomMod]!.def;
    const own = geos[roomMod]!.connectors[roomMod === j.a ? j.ca : j.cb] as Connector;
    const [ox, oz] = DIR_VEC[own.dir] as readonly [number, number];
    const center = { x: own.x * CELL, y: level * FLOOR_H, z: own.z * CELL };
    const parts = roomDoor(`door:${roomMod}`, `door:${station.id}:${roomMod}`, def.type, center, {
      x: ox,
      z: oz,
    });
    // La sala de la llave que pide tarjeta lleva el lector en la puerta (GDD: «puerta azul»)
    const needs = CHAIN.find((c) => c.room === def.type)?.roomRequires;
    if (needs?.type === 'key' && needs.key === 'card_blue')
      parts.door.lock = { kind: 'card', side: { x: ox, z: oz } };
    roomDoors.set(roomMod, parts);
    if (!def.plate) continue;
    // La placa, sobre el dintel y por fuera de la sala
    const local = plan.local[def.type];
    plates.push({
      x: own.x * CELL + ox * (WALL_T / 2 + 0.02),
      y: level * FLOOR_H + DOOR_H + 0.16,
      z: own.z * CELL + oz * (WALL_T / 2 + 0.02),
      yaw: Math.atan2(ox, oz),
      text: local ?? def.plate,
      sub: secondLine(local ?? def.plate, roomName(def.type)),
    });
  }

  // --- La puerta de servicio: un atajo abierto en una pared (la última de las aberturas) ---
  const shut = lockedRoom(station)?.module;
  const allowed = (mod: number): boolean => {
    const def = geos[mod]!.def;
    const plain = def.category === 'corridor' || def.category === 'filler';
    return plain && !def.inset && !station.modules[mod]!.rooms?.length && mod !== shut;
  };
  const walkCells = [...cells.values()].map((c) => ({
    mod: c.mod,
    i: c.i,
    j: c.j,
    f: c.f,
    door: c.floor && !c.pit && !c.sunk && !c.tunnel && c.ceil !== null && allowed(c.mod),
    platform: geos[c.mod]!.def.category === 'platform' && !c.pit,
  }));
  const service = findServiceDoor({
    station: station.id,
    cells: walkCells,
    open: (c, dir) => openings.has(openingKey(edgeOf(c.i, c.j, dir).key, c.f)),
  });
  let serviceKey = '';
  let serviceParts: DoorParts | null = null;
  if (service) {
    const { from, dir, lock } = service;
    const [ox, oz] = DIR_VEC[dir] as readonly [number, number];
    const y = from.f * FLOOR_H;
    const center = {
      x: (from.i + 0.5 + ox * 0.5) * CELL,
      y,
      z: (from.j + 0.5 + oz * 0.5) * CELL,
    };
    // La hoja abre hacia la sala de relleno, si hay una en alguno de los dos lados
    const other = cells.get(cellAt(from.i + ox, from.j + oz, from.f))!;
    const flip = !isRoom(geos[from.mod]!.def) && isRoom(geos[other.mod]!.def);
    serviceKey = openingKey(edgeOf(from.i, from.j, dir).key, from.f);
    openings.add(serviceKey);
    doors.set(serviceKey, flip ? other.mod : from.mod);
    serviceParts = roomDoor('shortcut', `shortcut:${station.id}`, 'service', center, {
      x: flip ? -ox : ox,
      z: flip ? -oz : oz,
    });
    serviceParts.door.lock = lock;
    if (lock.kind === 'card')
      for (const s of [1, -1])
        plates.push({
          x: center.x + s * ox * (WALL_T / 2 + 0.02),
          y: y + DOOR_H + 0.16,
          z: center.z + s * oz * (WALL_T / 2 + 0.02),
          yaw: Math.atan2(s * ox, s * oz),
          text: PLATE_WORDS[lang].service,
          sub: secondLine(PLATE_WORDS[lang].service, t('plate.maintenance')),
        });
  }

  // --- Paredes, dinteles y bordes de vía ---
  const segments = new Map<string, Segment>();
  const pitFaces = new Map<string, Segment>();
  const barrierSegs: { platform: PlatformId; seg: Segment }[] = [];
  const stripeSegs: { edge: EdgeRef; towards: Dir }[] = [];
  const jambs: TaggedBox[] = [];
  const linings: TaggedBox[] = [];
  /** Bocas de túnel: la arista sin pared por donde sale la vía. */
  const mouths: { mod: number; cell: Vec; dir: Dir; edge: EdgeRef }[] = [];
  const lowest = (c: CellInfo): number => c.yf - (c.pit || c.sunk ? PIT_DEPTH : 0);

  for (const c of cells.values()) {
    const { i, j, f } = c;
    const def = geos[c.mod]!.def;
    for (const [dir, di, dj] of SIDES) {
      const n = cells.get(cellAt(i + di, j + dj, f));
      const edge = edgeOf(i, j, dir);
      const key = openingKey(edge.key, f);
      if (n && n.mod === c.mod) {
        if (c.pit && !n.pit && !n.sunk) {
          // Borde entre la vía y el andén del mismo módulo
          pitFaces.set(key, {
            ...edge,
            bottom: c.yf - PIT_DEPTH,
            top: c.yf,
            mat: c.tunnel ? 'tunnel' : 'pit',
            thickness: WALL_T,
          });
          // Junto a un túnel (p. ej. al lado del pasillo de la isla) no hay andén: ni barrera ni franja
          if (c.platform && !c.tunnel) {
            barrierSegs.push({
              platform: c.platform,
              seg: {
                ...edge,
                bottom: c.yf,
                top: c.yf + BARRIER_H,
                mat: 'barrier',
                thickness: 0.2,
              },
            });
            stripeSegs.push({ edge, towards: dir });
          }
        } else if (c.sunk && !n.sunk && !n.pit) {
          pitFaces.set(key, {
            ...edge,
            bottom: c.yf - PIT_DEPTH,
            top: c.yf,
            mat: 'pit',
            thickness: WALL_T,
          });
        } else if (c.top > n.top) {
          // Techos de distinta altura dentro del mismo módulo (bocas de pozo, túneles altos)
          segments.set(key, {
            ...edge,
            bottom: n.top,
            top: c.top,
            mat: n.tunnel ? 'tunnel' : 'wall',
            thickness: WALL_T,
          });
        }
        continue;
      }
      if (openings.has(key)) {
        const top = Math.max(c.top, n?.top ?? c.top);
        const room = doors.get(key);
        if (room !== undefined) {
          // Puerta de sala: jambas y dintel (una sola vez, desde el lado de la sala)
          if (c.mod !== room) continue;
          const side = (CELL - DOOR_W) / 2;
          const alongX = edge.orient === 'Z';
          const piece = (from: number, len: number, y0: number, y1: number): TaggedBox => {
            const along = edge.along * CELL + from + len / 2;
            const across = edge.across * CELL;
            return {
              x: alongX ? along : across,
              y: (y0 + y1) / 2,
              z: alongX ? across : along,
              sx: alongX ? len : WALL_T,
              sy: y1 - y0,
              sz: alongX ? WALL_T : len,
              mat: 'wall',
              trim: y0 === c.yf ? c.yf : undefined,
            };
          };
          jambs.push(
            piece(0, side, c.yf, top),
            piece(CELL - side, side, c.yf, top),
            piece(side, DOOR_W, c.yf + DOOR_H, top),
          );
        } else if (n && n.top !== c.top) {
          // Dintel entre techos de distinta altura
          segments.set(key, {
            ...edge,
            bottom: Math.min(n.top, c.top),
            top,
            mat: 'wall',
            thickness: WALL_T,
          });
        }
        continue;
      }
      // La boca del túnel no tiene pared: la vía sigue en un túnel profundo y negro
      const mouthDir = turn(0, station.modules[c.mod]!.rotation);
      // El túnel se abre por los dos extremos de la vía: el tren entra por uno y sale por el otro
      if (c.tunnel && c.pit && !n && (dir === mouthDir || dir === turn(2, mouthDir))) {
        mouths.push({ mod: c.mod, cell: [i, j], dir, edge });
        continue;
      }
      const bottom = n ? Math.min(lowest(c), lowest(n)) : lowest(c);
      const top = Math.max(c.top, n?.top ?? c.top);
      const mat = c.tunnel || n?.tunnel ? 'tunnel' : 'wall';
      segments.set(key, {
        ...edge,
        bottom,
        top,
        mat,
        thickness: WALL_T,
        trim: c.floor && bottom >= c.yf - 0.01 ? c.yf : undefined,
      });
      // Forro interior: pasillos más estrechos que la celda
      const inset = def.inset ?? 0;
      if (inset > 0) {
        const alongX = edge.orient === 'Z';
        const along = (edge.along + 0.5) * CELL;
        const inwards = dir === 0 || dir === 1 ? -1 : 1;
        const across = edge.across * CELL + inwards * (WALL_T / 2 + inset / 2);
        linings.push({
          x: alongX ? along : across,
          y: (c.yf + c.top) / 2,
          z: alongX ? across : along,
          sx: alongX ? CELL : inset,
          sy: c.top - c.yf,
          sz: alongX ? inset : CELL,
          mat: 'wall',
          trim: c.floor ? c.yf : undefined,
        });
      }
    }
  }

  const walls = [
    ...wallRuns(segments.values()),
    ...wallRuns(pitFaces.values()),
    ...jambs,
    ...linings,
  ];

  // Barreras: una caja por segmento agrupada por andén
  const barriers: StationGeometry['barriers'] = [];
  const byPlatform = new Map<PlatformId, Segment[]>();
  for (const b of barrierSegs)
    (byPlatform.get(b.platform) ?? byPlatform.set(b.platform, []).get(b.platform)!).push(b.seg);
  for (const [platform, segs] of byPlatform)
    for (const box of wallRuns(segs)) barriers.push({ platform, box });

  // Franja amarilla de seguridad en el lado del andén
  const stripes: TaggedBox[] = stripeSegs.map(({ edge, towards }) => {
    const off = 0.3; // hacia el andén
    const dx = towards === 1 ? off : towards === 3 ? -off : 0;
    const dz = towards === 0 ? off : towards === 2 ? -off : 0;
    return edge.orient === 'Z'
      ? {
          x: (edge.along + 0.5) * CELL + dx,
          y: 0.011,
          z: edge.across * CELL + dz,
          sx: CELL,
          sy: 0.02,
          sz: 0.4,
          mat: 'stripe',
        }
      : {
          x: edge.across * CELL + dx,
          y: 0.011,
          z: (edge.along + 0.5) * CELL + dz,
          sx: 0.4,
          sy: 0.02,
          sz: CELL,
          mat: 'stripe',
        };
  });

  // --- Suelos, foso y techos (agrupados por altura y material) ---
  const groups = new Map<string, { kind: string; y: number; mat: string; cells: Vec[] }>();
  const group = (kind: string, y: number, mat: string, cell: Vec): void => {
    const key = `${kind}|${y}|${mat}`;
    (groups.get(key) ?? groups.set(key, { kind, y, mat, cells: [] }).get(key)!).cells.push(cell);
  };
  for (const c of cells.values()) {
    const cell: Vec = [c.i, c.j];
    if (c.pit || c.sunk)
      group('pit', c.yf - PIT_DEPTH - FLOOR_T / 2, c.tunnel ? 'tunnel' : 'pit', cell);
    else if (c.floor) group('floor', c.yf - FLOOR_T / 2, c.tag, cell);
    if (c.ceil !== null) group('ceil', c.ceil + CEIL_T / 2, c.tunnel ? 'tunnel' : 'ceil', cell);
  }
  const floors: TaggedBox[] = [];
  const pitFloors: TaggedBox[] = [];
  const ceilings: TaggedBox[] = [];
  for (const g of groups.values()) {
    const out = g.kind === 'floor' ? floors : g.kind === 'pit' ? pitFloors : ceilings;
    const t = g.kind === 'ceil' ? CEIL_T : FLOOR_T;
    for (const [i, j, w, d] of mergeCells(g.cells))
      out.push({ ...boxFromCells(i, j, w, d, g.y, t), mat: g.mat });
  }

  // --- Túneles profundos: cada boca sigue `TUNNEL_CELLS` celdas más, sin luz, hasta perderse en la niebla ---
  const tunnels: StationGeometry['tunnels'] = [];
  {
    const byMouth = new Map<string, typeof mouths>();
    for (const m of mouths)
      (
        byMouth.get(`${m.mod}:${m.edge.across}`) ??
        byMouth.set(`${m.mod}:${m.edge.across}`, []).get(`${m.mod}:${m.edge.across}`)!
      ).push(m);
    for (const list of byMouth.values()) {
      // Una vía por grupo de celdas contiguas a lo ancho
      const first = list[0] as (typeof mouths)[number];
      const zAxis = first.dir % 2 === 0; // la vía corre a lo largo de Z
      const across = (m: (typeof mouths)[number]) => (zAxis ? m.cell[0] : m.cell[1]);
      const sorted = [...list].sort((a, b) => across(a) - across(b));
      let start = 0;
      for (let n = 1; n <= sorted.length; n++) {
        if (n < sorted.length && across(sorted[n]!) === across(sorted[n - 1]!) + 1) continue;
        const a0 = across(sorted[start]!);
        const a1 = across(sorted[n - 1]!) + 1;
        start = n;
        const sign = first.dir === 0 || first.dir === 1 ? 1 : -1;
        const from = first.edge.across * CELL; // coordenada de la boca
        const len = TUNNEL_CELLS * CELL;
        const mid = from + (sign * len) / 2;
        const width = (a1 - a0) * CELL;
        const mid2 = ((a0 + a1) / 2) * CELL;
        const wallY = (TUNNEL_H - PIT_DEPTH) / 2;
        const wallH = TUNNEL_H + PIT_DEPTH;
        const box = (u: number, y: number, v: number, du: number, sy: number, dv: number): Box =>
          zAxis ? { x: v, y, z: u, sx: dv, sy, sz: du } : { x: u, y, z: v, sx: du, sy, sz: dv };
        pitFloors.push({
          ...box(mid, -PIT_DEPTH - FLOOR_T / 2, mid2, len, FLOOR_T, width),
          mat: 'tunnel',
        });
        ceilings.push({
          ...box(mid, TUNNEL_H + CEIL_T / 2, mid2, len, CEIL_T, width),
          mat: 'tunnel',
        });
        // Algo más finos que un muro: donde el túnel linda con un pasillo comparten plano, y así
        // manda la cara de la pared (si no, parpadean rayas negras)
        for (const edge of [a0, a1])
          walls.push({
            ...box(mid, wallY, edge * CELL, len + WALL_T, wallH, WALL_T - 0.04),
            mat: 'tunnel',
          });
        walls.push({
          ...box(from + sign * len, wallY, mid2, WALL_T, wallH, width + WALL_T),
          mat: 'tunnel',
        });
        tunnels.push({ dir: first.dir, mouth: from, across: [a0 * CELL, a1 * CELL], length: len });
      }
    }
  }

  // --- Escaleras, rellanos, barandillas, pilonos, bóvedas y paso a nivel ---
  const structures: Built = { boxes: [], solids: [], tilted: [] };
  const vaults: Vault[] = [];
  let crossing: Crossing | null = null;
  /** Extremos de cada escalera, para el grafo de navegación. */
  const stairLinks: [number[], number[]][] = [];
  /** Celdas que se pisan sobre un rellano o una pasarela, sin losa propia. */
  const decked = new Set<string>();
  /** El paso a nivel: rampas y cruce de las vías, con el eje (0 = z, 1 = x) por el que se recorre. */
  const crossings = new Map<string, 0 | 1>();
  geos.forEach((g, mi) => {
    const row = g.def.crossingRow;
    if (row === undefined) return;
    const turns = station.modules[mi]!.rotation;
    const cellsOfRow = [1, 2, 3, 4].map((i) => [i, row] as const);
    for (const [i, j] of rotateCells(cellsOfRow, turns, g.offset))
      crossings.set(cellAt(i, j, g.floor), turns % 2 === 0 ? 1 : 0);
  });
  geos.forEach((g, mi) => {
    const m = station.modules[mi]!;
    const def = g.def;
    const base = g.floor * FLOOR_H;
    const rect = (r: { x0: number; x1: number; z0: number; z1: number }): Rect =>
      worldRect(r, m.rotation, g.offset);
    const stairMat = station.style === 'soviet' ? 'escalator' : 'stair';
    for (const s of def.flights ?? []) {
      // Para el grafo de navegación: de la celda del pie a la de arriba, a lo ancho del tramo
      const r = rect(s);
      const d = turn(s.dir, m.rotation);
      const alongX = d % 2 === 1;
      const up = d === 0 || d === 1;
      const [lo, hi] = alongX ? [r.x0, r.x1] : [r.z0, r.z1];
      const [from, to] = alongX ? [r.z0, r.z1] : [r.x0, r.x1];
      const foot = Math.round(up ? lo / CELL - 1 : hi / CELL);
      const head = Math.round(up ? hi / CELL : lo / CELL - 1);
      const f = g.floor + s.level;
      for (let a = Math.round(from / CELL); a < Math.round(to / CELL); a++)
        stairLinks.push(
          alongX
            ? [
                [foot, a, f],
                [head, a, f + 1],
              ]
            : [
                [a, foot, f],
                [a, head, f + 1],
              ],
        );
      merge(
        structures,
        flight({
          rect: rect(s),
          dir: turn(s.dir, m.rotation),
          y: base + s.level * FLOOR_H,
          rise: FLOOR_H,
          // Al girar el módulo, «lo» y «hi» pueden cambiar de lado
          rails: s.rails?.map((side) => flipSide(side, s.dir, m.rotation)),
          mat: stairMat,
        }),
      );
    }
    for (const d of def.decks ?? []) {
      const r = rect(d);
      for (let i = Math.round(r.x0 / CELL); i < Math.round(r.x1 / CELL); i++)
        for (let j = Math.round(r.z0 / CELL); j < Math.round(r.z1 / CELL); j++)
          decked.add(cellAt(i, j, g.floor + d.level));
      merge(structures, deck(rect(d), base + d.level * FLOOR_H, 'deck'));
    }
    for (const r of def.rails ?? []) {
      const [ax, az] = rotPoint(r.x0, r.z0, m.rotation);
      const [bx, bz] = rotPoint(r.x1, r.z1, m.rotation);
      const at = (x: number, z: number): Vec => [
        (x + g.offset[0]) * CELL,
        (z + g.offset[1]) * CELL,
      ];
      merge(structures, railing(at(ax, az), at(bx, bz), base + r.level * FLOOR_H));
    }
    for (const p of def.pylons ?? []) {
      const r = rect(p);
      walls.push({
        x: (r.x0 + r.x1) / 2,
        y: base + def.height / 2,
        z: (r.z0 + r.z1) / 2,
        sx: r.x1 - r.x0,
        sy: def.height,
        sz: r.z1 - r.z0,
        mat: 'pylon',
        trim: base,
      });
    }
    if (plan.vault === 'barrel' || plan.vault === 'coffered') {
      const tall = def.height > FLOOR_H;
      const twin = def.type === 'platform_twin';
      for (const v of def.vaults ?? [])
        vaults.push({
          ...rect(v),
          axis: m.rotation % 2 === 0 ? 'z' : 'x',
          spring: base + (tall ? 6.3 : twin ? 3.4 : 2.9),
          crown: base + def.height,
          coffered: plan.vault === 'coffered',
        });
    }
    if (def.crossingRow !== undefined) {
      const row = def.crossingRow;
      const span = (x0: number, x1: number): Rect => rect({ x0, x1, z0: row, z1: row + 1 });
      // Rampas del andén al nivel de las vías, a cada lado
      for (const [x0, x1, dir] of [
        [1, 2, 3],
        [4, 5, 1],
      ] as const)
        merge(
          structures,
          flight(
            {
              rect: span(x0, x1),
              dir: turn(dir, m.rotation),
              y: base - PIT_DEPTH,
              rise: PIT_DEPTH,
              mat: 'stair',
            },
            false,
          ),
        );
      // Tablones entre los carriles, a ras de la cabeza del carril
      const walk = span(2, 4);
      const planks: TaggedBox = {
        x: (walk.x0 + walk.x1) / 2,
        y: base - PIT_DEPTH + 0.02,
        z: (walk.z0 + walk.z1) / 2,
        sx: walk.x1 - walk.x0,
        sy: 0.04,
        sz: walk.z1 - walk.z0,
        mat: 'planks',
      };
      structures.boxes.push(planks);
      // Vallas invisibles: desde el paso no se baja a caminar por la vía
      for (const z of [row, row + 1]) {
        const r = rect({ x0: 2, x1: 4, z0: z, z1: z });
        structures.solids.push({
          x: (r.x0 + r.x1) / 2,
          y: base - PIT_DEPTH + 0.9,
          z: (r.z0 + r.z1) / 2,
          sx: Math.max(0.2, r.x1 - r.x0),
          sy: 1.8,
          sz: Math.max(0.2, r.z1 - r.z0),
        });
      }
      const arms = [1, 5].map((x): Box => {
        const r = rect({ x0: x, x1: x, z0: row, z1: row + 1 });
        return {
          x: (r.x0 + r.x1) / 2,
          y: base + 0.6,
          z: (r.z0 + r.z1) / 2,
          sx: Math.max(0.12, r.x1 - r.x0),
          sy: 1.2,
          sz: Math.max(0.12, r.z1 - r.z0),
        };
      });
      const zone = span(1, 5);
      crossing = {
        platforms: m.platforms ?? [],
        area: {
          x: (zone.x0 + zone.x1) / 2,
          y: base,
          z: (zone.z0 + zone.z1) / 2,
          sx: zone.x1 - zone.x0,
          sy: 2.4,
          sz: zone.z1 - zone.z0,
        },
        arms,
      };
    }
  });

  // --- Fluorescentes: una rejilla de 6 m, y al menos uno por módulo y planta ---
  const fixtures: Vec3[] = [];
  const lightAt = (x: number, z: number, ceil: number): number => {
    const v = vaults.find((w) => inside(w, x, z) && Math.abs(w.crown - ceil) < 0.3);
    return (v ? vaultHeight(v, x, z) : ceil) - 0.05;
  };
  {
    const byModule = new Map<string, CellInfo[]>();
    for (const c of cells.values()) {
      if (c.ceil === null) continue;
      const key = `${c.mod}:${c.f}`;
      (byModule.get(key) ?? byModule.set(key, []).get(key)!).push(c);
    }
    for (const list of byModule.values()) {
      const own = list.filter((c) => c.i % 2 === 0 && c.j % 2 === 0);
      const lit = own.filter((c) => !c.tunnel); // la boca del túnel va a oscuras
      // En un módulo alto, la planta de abajo solo tiene techo en las bocas: ahí no hay luz
      const fallback = list.find((c) => !c.tunnel);
      for (const c of lit.length ? lit : fallback ? [fallback] : []) {
        const x = (c.i + 0.5) * CELL;
        const z = (c.j + 0.5) * CELL;
        fixtures.push({ x, y: lightAt(x, z, c.ceil as number), z });
      }
    }
    // Bajo las pasarelas
    geos.forEach((g, mi) => {
      if (g.def.category !== 'platform') return;
      for (const d of g.def.decks ?? []) {
        const r = worldRect(d, station.modules[mi]!.rotation, g.offset);
        const y = g.floor * FLOOR_H + d.level * FLOOR_H - 0.25;
        const wide = r.x1 - r.x0 > r.z1 - r.z0;
        for (const t of [0.2, 0.8])
          fixtures.push({
            x: r.x0 + (r.x1 - r.x0) * (wide ? t : 0.5),
            y,
            z: r.z0 + (r.z1 - r.z0) * (wide ? 0.5 : t),
          });
      }
    });
  }

  // --- Paradas de tren: una por vía, a la altura de su andén (el túnel queda fuera del tramo) ---
  const trainStops: TrainStop[] = [];
  station.modules.forEach((m, mi) => {
    const g = geos[mi] as (typeof geos)[number];
    if (!m.platforms) return;
    const own = new Set(g.cells.map(([i, j]) => cellKey(i, j)));
    g.tracks.forEach((track, t) => {
      const platform = m.platforms?.[t];
      if (!platform) return;
      const inTrack = new Set(track.map(([i, j]) => cellKey(i, j)));
      // El lado del andén es la dirección en la que más celdas de la vía tienen andén al lado
      const counts = SIDES.map(([dir, di, dj]) => ({
        dir,
        cells: track.filter(
          ([i, j]) =>
            own.has(cellKey(i + di, j + dj)) &&
            !inTrack.has(cellKey(i + di, j + dj)) &&
            !cells.get(cellAt(i + di, j + dj, g.floor))?.pit,
        ),
      }));
      const best = counts.reduce((a, c) => (c.cells.length > a.cells.length ? c : a));
      const along = best.cells;
      const cx = along.reduce((a, c) => a + c[0], 0) / along.length + 0.5;
      const cz = along.reduce((a, c) => a + c[1], 0) / along.length + 0.5;
      const span = (axis: 0 | 1) => new Set(track.map((c) => c[axis])).size;
      // Sentido de la marcha: las vías de una isla van en sentidos contrarios (la primera hacia +Z del
      // módulo, la segunda hacia −Z). El tren llega por el túnel de atrás, para con la cabeza junto
      // al final del andén (el resto del convoy queda detrás) y sigue de largo por el túnel de delante.
      const travel = turn(t % 2 === 0 ? 0 : 2, m.rotation);
      const [tx, tz] = DIR_VEC[travel] as readonly [number, number];
      const proj = (x: number, z: number) => x * tx + z * tz;
      const frontEdge =
        Math.max(...along.map(([i, j]) => proj((i + 0.5) * CELL, (j + 0.5) * CELL))) + CELL / 2;
      const backEdge =
        Math.min(...along.map(([i, j]) => proj((i + 0.5) * CELL, (j + 0.5) * CELL))) - CELL / 2;
      const headTo = frontEdge - STOP_BEFORE_END;
      const shift = headTo - proj(cx * CELL, cz * CELL);
      const position = { x: cx * CELL + tx * shift, y: 0, z: cz * CELL + tz * shift };
      // El corredor va de fondo a fondo de los dos túneles de esta vía (los de su misma línea de celdas)
      const zAxis = travel % 2 === 0;
      const lateral = zAxis ? position.x : position.z;
      const mouthsAhead = tunnels
        .filter(
          (u) => (u.dir % 2 === 0) === zAxis && lateral > u.across[0] && lateral < u.across[1],
        )
        .map((u) => ({
          s: (u.mouth - (zAxis ? position.z : position.x)) * (zAxis ? tz : tx),
          length: u.length,
        }));
      const ahead = mouthsAhead.filter((u) => u.s > 0).sort((a, c) => a.s - c.s)[0];
      const behind = mouthsAhead.filter((u) => u.s < 0).sort((a, c) => c.s - a.s)[0];
      const platformSpan: [number, number] = [backEdge - headTo, frontEdge - headTo];
      trainStops.push({
        platform,
        position,
        corridor: [
          behind ? behind.s - behind.length + TRAIN_MARGIN : platformSpan[0],
          ahead ? ahead.s + ahead.length - TRAIN_MARGIN : platformSpan[1],
        ],
        platformSpan,
        centre: {
          x: cx * CELL + tx * ((frontEdge + backEdge) / 2 - proj(cx * CELL, cz * CELL)),
          y: 0,
          z: cz * CELL + tz * ((frontEdge + backEdge) / 2 - proj(cx * CELL, cz * CELL)),
        },
        arriveDir: travel,
        platformSide: best.dir,
        trackLength: Math.max(span(0), span(1)) * CELL,
        trackWidth: Math.min(span(0), span(1)) * CELL,
      });
    });
  });

  // --- Enlaces verticales ---
  /** Huecos en el suelo ante las bajadas (volumen que nada ocupa), sus topes y sus celdas. */
  const wells: Box[] = [];
  const wellBarriers: TaggedBox[] = [];
  const wellCells = new Set<string>();
  const verticals: StationGeometry['verticals'] = [];
  let landing: Vec3 | null = null;
  const portals: Placement[] = [];
  station.modules.forEach((m, mi) => {
    if (!m.vertical) return;
    const g = geos[mi]!;
    const yf = g.floor * FLOOR_H;
    const is = g.cells.map((c) => c[0]);
    const js = g.cells.map((c) => c[1]);
    const box = boxFromCells(
      Math.min(...is),
      Math.min(...js),
      Math.max(...is) - Math.min(...is) + 1,
      Math.max(...js) - Math.min(...js) + 1,
      yf + 1,
      2,
    );
    const door = g.connectors[0];
    const [fx, fz] = door ? (DIR_VEC[door.dir] as readonly [number, number]) : [0, 1];
    const off = WALL_T / 2 + 0.005;
    const portal = {
      x: box.x - fx * (box.sx / 2 - off),
      z: box.z - fz * (box.sz / 2 - off),
      nx: fx,
      nz: fz,
    };
    const down = {
      stairs: 'portal_stairs',
      elevator: 'portal_elevator',
      tunnel: 'portal_ramp',
    } as const;
    let piece: PieceName = m.vertical.direction === 'down' ? down[m.vertical.kind] : 'shutter';

    // La escalera y la rampa bajan de verdad: fuera el suelo delante del portal, si debajo no hay
    // nada (ni sala ni túnel) donde se fuera a meter
    if (m.vertical.direction === 'down' && m.vertical.kind !== 'elevator') {
      const reach = off + WELL.depth;
      const at = (u: number): { x: number; z: number } => ({
        x: portal.x + fx * (u - off),
        z: portal.z + fz * (u - off),
      });
      const span = (u: number, du: number, y: number, sy: number): Box => ({
        ...at(u),
        y,
        sx: fx !== 0 ? du : box.sx,
        sy,
        sz: fx !== 0 ? box.sz : du,
      });
      const hole = span(reach / 2, reach, yf - (WELL.drop + FLOOR_T) / 2, WELL.drop + FLOOR_T);
      const cell = at(CELL / 2);
      const [ci, cj] = [Math.floor(cell.x / CELL), Math.floor(cell.z / CELL)];
      const below = cells.get(cellAt(ci, cj, g.floor - 1));
      const overlaps = (b: Box): boolean =>
        Math.abs(b.x - hole.x) < (b.sx + hole.sx) / 2 - 0.2 &&
        Math.abs(b.z - hole.z) < (b.sz + hole.sz) / 2 - 0.2 &&
        b.y - b.sy / 2 < yf - FLOOR_T - 0.05 &&
        b.y + b.sy / 2 > yf - WELL.drop - FLOOR_T;
      if (!(below && below.top > yf - WELL.drop - FLOOR_T - 0.05) && !ceilings.some(overlaps)) {
        cutFloor(floors, hole, yf - FLOOR_T / 2);
        piece = m.vertical.kind === 'stairs' ? 'portal_stairs_deep' : 'portal_ramp_deep';
        wellCells.add(cellAt(ci, cj, g.floor));
        wells.push(span(reach / 2, reach, yf + 0.9, 1.8));
        // Tope invisible en el borde: se mira abajo, no se cae
        wellBarriers.push({
          ...span(reach - 0.07, 0.14, yf + 0.55, 1.1),
          mat: 'prop',
          hidden: true,
        });
      }
    }
    portals.push({
      piece,
      x: portal.x,
      y: yf,
      z: portal.z,
      yaw: Math.atan2(fx, fz),
    });
    verticals.push({
      direction: m.vertical.direction,
      kind: m.vertical.kind,
      peer: m.vertical.peer,
      box,
      portal,
    });
    if (m.vertical.direction === 'landing') landing = { x: box.x, y: yf + 0.02, z: box.z };
  });

  // --- Vestíbulo: tornos y el banco donde se despierta ---
  // El vestíbulo es el primer módulo y siempre va sin girar.
  const hall = geos[0]!;
  const hallY = hall.floor * FLOOR_H;
  const hi = hall.cells.map((c) => c[0]);
  const hj = hall.cells.map((c) => c[1]);
  const hallRect: Rect = {
    x0: Math.min(...hi) * CELL,
    x1: (Math.max(...hi) + 1) * CELL,
    z0: Math.min(...hj) * CELL,
    z1: (Math.max(...hj) + 1) * CELL,
  };
  const centerX = (hallRect.x0 + hallRect.x1) / 2;
  const centerZ = (hallRect.z0 + hallRect.z1) / 2;
  const gateZ = hallRect.z0 + (hall.def.gateRow ?? 2) * CELL;
  const props: TaggedBox[] = [...wellBarriers];
  const pieces: Placement[] = [...portals];
  const solids: Box[] = [...floors, ...pitFloors, ...walls, ...structures.solids, ...wellBarriers];
  /** Cuántas de las primeras cajas sólidas son arquitectura (la decoración no las esquiva). */
  const architecture = floors.length + pitFloors.length + walls.length;
  const stairVolumes = [...structures.tilted.map(tiltedBounds), ...wells];

  const gateSet = hall.def.gateRow
    ? fareGates(station.id, plan.gate, hallRect, gateZ, hallY)
    : null;
  if (gateSet) {
    props.push(...gateSet.boxes);
    solids.push(...gateSet.solids);
    pieces.push(...gateSet.pieces);
  }

  let spawn: Vec3 = { x: centerX, y: hallY + 0.02, z: (gateZ + hallRect.z1) / 2 };
  let wakeBench: WakeBench | null = null;
  if (opts.isStart) {
    // El banco, contra un tramo de pared sin puertas de la zona de pago, lo más lejos de los tornos
    const open = (i: number, j: number, dir: Dir): boolean =>
      openings.has(openingKey(edgeOf(i, j, dir).key, hall.floor));
    /** Pared seguida al lado del banco: hacia `s` (±1) a lo largo del muro `dir` de (i, j). */
    const wallBeside = (i: number, j: number, dir: Dir, s: number): boolean => {
      const [, di, dj] = SIDES[dir]!;
      const [ni, nj] = dir % 2 === 0 ? [i + s, j] : [i, j + s];
      return (
        nj * CELL >= gateZ &&
        cells.get(cellAt(ni, nj, hall.floor))?.mod === 0 &&
        cells.get(cellAt(ni + di, nj + dj, hall.floor))?.mod !== 0 &&
        !open(ni, nj, dir)
      );
    };
    const spots: { i: number; j: number; dir: Dir; score: number }[] = [];
    for (const [i, j] of hall.cells) {
      if (j * CELL < gateZ) continue;
      for (const [dir, di, dj] of SIDES) {
        if (cells.get(cellAt(i + di, j + dj, hall.floor))?.mod === 0) continue;
        if (open(i, j, dir)) continue;
        const [si, sj] = dir % 2 === 0 ? [1, 0] : [0, 1];
        const clear = [-1, 1].every((s) => !open(i + s * si!, j + s * sj!, dir));
        const room = [-1, 1].some((s) => wallBeside(i, j, dir, s));
        spots.push({ i, j, dir, score: j + (clear ? 100 : 0) + (room ? 50 : 0) });
      }
    }
    const spot = spots.sort((a, b) => b.score - a.score)[0];
    if (spot) {
      const [, di, dj] = SIDES[spot.dir]!;
      const [nx, nz] = [0 - di, 0 - dj];
      const wx = (spot.i + 0.5) * CELL + di * (CELL / 2 - WALL_T / 2);
      const wz = (spot.j + 0.5) * CELL + dj * (CELL / 2 - WALL_T / 2);
      const bench: TaggedBox = {
        x: wx + nx * 0.3,
        y: hallY + 0.25,
        z: wz + nz * 0.3,
        sx: nx !== 0 ? 0.5 : 2,
        sy: 0.5,
        sz: nx !== 0 ? 2 : 0.5,
        mat: 'prop',
      };
      props.push({ ...bench, hidden: true });
      solids.push(bench);
      pieces.push({
        piece: 'bench',
        x: wx + nx * 0.03,
        y: hallY,
        z: wz + nz * 0.03,
        yaw: Math.atan2(nx, nz),
        sx: 2 / 1.8,
      });
      spawn = { x: wx + nx * 1.4, y: hallY + 0.02, z: wz + nz * 1.4 };
      // A lo largo del muro, en el mismo sentido que usa el banco para lo que pone encima
      const [tx, tz] = [-nz, nx];
      const side = [-1, 1].find((s) => wallBeside(spot.i, spot.j, spot.dir, s));
      const board =
        side === undefined
          ? null
          : (Math.sign(spot.dir % 2 === 0 ? side * tx : side * tz) as 1 | -1);
      if (board !== null) {
        // Nada delante que los tape
        const along = board * BOARD_ALONG;
        props.push({
          x: wx + tx * along + nx * 0.25,
          y: hallY + 1.2,
          z: wz + tz * along + nz * 0.25,
          sx: nx !== 0 ? 0.5 : 1.3,
          sy: 2.4,
          sz: nx !== 0 ? 1.3 : 0.5,
          // Ni mueble del kit ni sólido: solo aparta lo demás (tampoco da sombra)
          mat: 'board',
          hidden: true,
        });
      }
      wakeBench = { x: bench.x, z: bench.z, nx, nz, floor: hallY, spawn, board };
    }
  }

  // --- Lo que solo tiene Estación Central (la ancla del -1, hecha a mano): el panel de salidas.
  // Colgado: no estorba el paso ---
  if (station.anchor && station.level === 1)
    pieces.push({
      piece: 'departures',
      x: centerX,
      y: hallY + 2.8,
      z: (hallRect.z0 + gateZ) / 2,
      yaw: 0,
    });

  // --- Pedestales y cuadro de mandos de las salas con función de juego ---
  // Van en una esquina de la sala, no en el centro: así no cortan el paso entre puertas.
  const rooms: StationGeometry['rooms'] = [];
  const reserved = new Map<number, Box[]>();
  station.modules.forEach((m, mi) => {
    const kind = m.rooms?.[0];
    if (!kind) return;
    const g = geos[mi]!;
    const yf = g.floor * FLOOR_H;
    const cx = g.cells.reduce((a, c) => a + c[0], 0) / g.cells.length + 0.5;
    const cz = g.cells.reduce((a, c) => a + c[1], 0) / g.cells.length + 0.5;
    const pedestal: Box = {
      x: cx * CELL + PEDESTAL_OFFSET,
      y: yf + PEDESTAL_H / 2,
      z: cz * CELL + PEDESTAL_OFFSET,
      sx: 0.5,
      sy: PEDESTAL_H,
      sz: 0.5,
    };
    props.push({ ...pedestal, mat: 'prop', hidden: true });
    solids.push(pedestal);
    pieces.push({ piece: 'pedestal', x: pedestal.x, y: yf, z: pedestal.z, yaw: 0 });
    const keep: Box[] = [{ ...pedestal, sx: 1.5, sz: 1.5 }];
    reserved.set(mi, keep);

    // El cuadro de mandos va contra la pared opuesta a la puerta, de cara a ella: no estorba al
    // entrar y se ve nada más cruzar. Se calcula con una base (delante `f`, a lo ancho `lat`)
    // para que valga con la sala girada de cualquier manera.
    let panel: PanelLayout | undefined;
    if (kind === 'depot_panel') {
      const door = g.connectors[0];
      const f = door ? (DIR_VEC[door.dir] as readonly [number, number]) : ([0, 1] as const);
      const alongX = f[0] !== 0;
      const is = g.cells.map((c) => c[0]);
      const js = g.cells.map((c) => c[1]);
      const [x0, x1] = [Math.min(...is) * CELL, (Math.max(...is) + 1) * CELL];
      const [z0, z1] = [Math.min(...js) * CELL, (Math.max(...js) + 1) * CELL];
      const wall = alongX ? (f[0] > 0 ? x0 : x1) : f[1] > 0 ? z0 : z1;
      const fwdCenter = wall + (alongX ? f[0] : f[1]) * PANEL_FROM_WALL;
      const latCenter = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
      /** Punto a `lat` m a lo ancho y `fwd` m hacia delante del centro de la consola. */
      const at = (lat: number, fwd: number, y: number): Vec3 =>
        alongX
          ? { x: fwdCenter + f[0] * fwd, y: yf + y, z: latCenter + lat }
          : { x: latCenter + lat, y: yf + y, z: fwdCenter + f[1] * fwd };
      const slab = (fwd: number, depth: number, y: number, h: number, width: number): Box => {
        const c = at(0, fwd, y);
        return { ...c, sx: alongX ? depth : width, sy: h, sz: alongX ? width : depth };
      };
      const width = GATES * PANEL_PITCH + 0.16;
      const lat = (g: number): number => (g - (GATES - 1) / 2) * PANEL_PITCH;
      const base = slab(0, 0.5, PANEL_H / 2, PANEL_H, width);
      const board = slab(-0.2, 0.08, PANEL_H + 0.525, 1.05, width);
      panel = {
        base,
        board,
        front: { x: f[0], z: f[1] },
        handles: Array.from({ length: GATES }, (_, i) => at(lat(i), 0.1, PANEL_H + 0.1)),
        lamps: Array.from({ length: GATES }, (_, i) =>
          Array.from({ length: POSITIONS }, (_, p) => at(lat(i), -0.2, 1.12 + p * 0.19)),
        ),
      };
      for (const b of [base, board]) {
        props.push({ ...b, mat: 'prop' });
        solids.push(b);
        keep.push({ ...b, sx: b.sx + 1, sz: b.sz + 1 });
      }
    }
    rooms.push({
      kind,
      pedestal,
      panel,
      item: { x: pedestal.x, y: yf + PEDESTAL_H + ITEM_HOVER, z: pedestal.z },
    });
  });

  // Delante de la puerta de servicio no va nada, por los dos lados
  if (serviceParts) {
    const { center, out } = serviceParts.door;
    for (const s of [1, -1]) {
      const x = center.x + s * out.x * 0.8;
      const z = (center.z ?? 0) + s * out.z * 0.8;
      const mod = cells.get(
        cellAt(Math.floor(x / CELL), Math.floor(z / CELL), Math.round((center.y ?? 0) / FLOOR_H)),
      )?.mod;
      if (mod === undefined) continue;
      const keep: Box = { x, y: (center.y ?? 0) + 1, z, sx: 1.7, sy: 2, sz: 1.7 };
      reserved.set(mod, [...(reserved.get(mod) ?? []), keep]);
    }
  }

  // --- Sala de máquinas: el armario de arranque va contra la pared antes que los muebles ---
  let motor: MotorSite | null = null;
  const motorModule = motorRoom(station, opts.isStart);
  if (motorModule !== null) {
    const g = geos[motorModule]!;
    const door = g.connectors[0]!;
    const [nx, nz] = DIR_VEC[door.dir] as readonly [number, number];
    const site = motorSpot(
      roomRect(g.cells),
      { x: door.x * CELL, z: door.z * CELL, nx, nz },
      g.floor * FLOOR_H,
      reserved.get(motorModule) ?? [],
    );
    if (site) {
      motor = { ...site.at, module: motorModule };
      // Los tubos de los cables suben bastante más que el armario
      const top = MOTOR.top;
      props.push({
        ...site.body,
        y: motor.y + top / 2,
        sy: top,
        mat: 'deco:motor_starter',
        hidden: true,
      });
      solids.push(site.body);
      pieces.push({
        piece: 'motor_starter',
        x: motor.x,
        y: motor.y,
        z: motor.z,
        yaw: Math.atan2(motor.nx, motor.nz),
      });
      reserved.set(motorModule, [...(reserved.get(motorModule) ?? []), site.keep]);
    }
  }

  // --- Mobiliario de las salas ---
  const roomAreas: RoomArea[] = [];
  const services: RoomService[] = [];
  /** Puertecillas de los mostradores. */
  const counterDoors: RoomDoor[] = [];
  geos.forEach((g, mi) => {
    if (!isRoom(g.def)) return;
    const door = g.connectors[0]!;
    const [nx, nz] = DIR_VEC[door.dir] as readonly [number, number];
    const rect = roomRect(g.cells);
    roomAreas.push({ module: mi, type: g.def.type, rect, y: g.floor * FLOOR_H });
    const furniture = furnishRoom(
      g.def.type,
      `${station.id}:${mi}`,
      {
        rect,
        door: { x: door.x * CELL, z: door.z * CELL, nx, nz },
        y: g.floor * FLOOR_H,
      },
      [
        ...(reserved.get(mi) ?? []),
        // El centro de cada celda queda libre: ahí caen el botín y los fusibles
        ...g.cells.map(([i, j]): Box => ({
          x: (i + 0.5) * CELL,
          y: g.floor * FLOOR_H,
          z: (j + 0.5) * CELL,
          sx: LOOT_CLEAR,
          sy: 0.1,
          sz: LOOT_CLEAR,
        })),
      ],
    );
    props.push(...furniture.boxes);
    solids.push(...furniture.solids);
    pieces.push(...furniture.pieces);
    if (furniture.door) counterDoors.push({ ...furniture.door, id: `counter:${mi}` });
    const use =
      g.def.type === 'electrical'
        ? ({ kind: 'breaker', piece: 'electric_panel', out: 0.55, y: 1.3 } as const)
        : g.def.type === 'station_office'
          ? ({ kind: 'schedule', piece: 'desk', out: 0.95, y: 0.95 } as const)
          : null;
    const own = use && furniture.pieces.find((p) => p.piece === use.piece);
    if (use && own)
      services.push({
        kind: use.kind,
        x: own.x + Math.sin(own.yaw) * use.out,
        y: own.y + use.y,
        z: own.z + Math.cos(own.yaw) * use.out,
      });
  });

  // --- Objetos de vestíbulo, pasillos y andenes: bancos, máquinas, papeleras, carteles y columnas ---
  const keepOut = [{ x: spawn.x, y: spawn.y, z: spawn.z, r: 4 }];
  // Junto a la puerta de servicio tampoco va nada en las paredes: su hoja se abre contra ellas
  if (serviceParts) {
    const { x, y = 0, z = 0 } = serviceParts.door.center;
    keepOut.push({ x, y, z, r: 2.6 });
  }
  if (gateSet)
    for (let x = hallRect.x0 + 1; x < hallRect.x1; x += 2)
      keepOut.push({ x, y: hallY, z: gateZ, r: 2.2 });
  for (const stop of trainStops) {
    const [ax, az] = DIR_VEC[stop.arriveDir] as readonly [number, number];
    const [sx, sz] = DIR_VEC[stop.platformSide] as readonly [number, number];
    const d = spawnFromTrack(stop.trackWidth);
    for (const along of [-DOOR_ALONG, 0, DOOR_ALONG])
      keepOut.push({
        x: stop.position.x + sx * d + ax * along,
        y: stop.position.y,
        z: stop.position.z + sz * d + az * along,
        r: 0.9,
      });
  }
  const decor = placeDecor({
    stationId: station.id,
    cells: [...cells.values()].filter((c) => c.floor),
    pits: new Set([...cells.values()].filter((c) => c.pit).map((c) => cellAt(c.i, c.j, c.f))),
    modules: geos.map((g) => ({
      category: g.def.category,
      type: g.def.type,
      variant: g.def.variant,
      inset: g.def.inset ?? 0,
      height: g.def.height,
    })),
    owner: (i, j, f) => cells.get(cellAt(i, j, f))?.mod,
    open: (i, j, f, dir) => openings.has(openingKey(edgeOf(i, j, dir).key, f)),
    wallThickness: WALL_T,
    style: station.style,
    pillars: plan.vault === 'beams' || plan.vault === 'flat',
    bunks: plan.bunks ?? false,
    keepOut,
    blocked: [...solids.slice(architecture), ...stairVolumes],
    level: station.level,
  });
  props.push(...decor.boxes);
  solids.push(...decor.solids);
  pieces.push(...decor.pieces);

  const allI = [...cells.values()].map((c) => c.i);
  const allJ = [...cells.values()].map((c) => c.j);
  // --- Carteles: uno en el vestíbulo, uno por andén (sobre la vía) y uno por enlace que baja ---
  const signs: SignSpec[] = [
    {
      id: `${station.id}:hall`,
      kind: 'hall',
      x: centerX,
      y: hallY + hall.def.height,
      z: centerZ,
      axis: 'z',
    },
  ];
  for (const t of trainStops) {
    signs.push({
      id: `${station.id}:plat:${t.platform}`,
      kind: 'platform',
      x: t.centre.x,
      // Bajo bóveda, a la altura de la bóveda en ese punto
      y: lightAt(t.centre.x, t.centre.z, 4.1) + 0.05,
      z: t.centre.z,
      axis: t.arriveDir % 2 === 0 ? 'z' : 'x',
      platform: t.platform,
    });
  }
  station.modules.forEach((m, mi) => {
    if (m.vertical?.direction !== 'down') return;
    const v = verticals.find((w) => w.peer === m.vertical?.peer && w.direction === 'down');
    if (!v) return;
    signs.push({
      id: `${station.id}:down:${mi}`,
      kind: 'down',
      x: v.box.x,
      y: geos[mi]!.floor * FLOOR_H + geos[mi]!.def.height,
      z: v.box.z,
      axis: 'z',
      peer: m.vertical.peer,
      link: m.vertical.kind,
    });
  });
  // Ningún cartel flota ni se mete en el techo: se cuelga del que tiene de verdad encima
  for (const sign of signs) hang(sign, ceilings, vaults);

  // --- Detalles visuales: vías, vigas, marcos de puerta, lámparas y molduras ---
  pieces.push(...trackPieces(trainStops, tunnels, -PIT_DEPTH));
  geos.forEach((g, mi) => {
    const beamed =
      g.def.category === 'hall' || (g.def.category === 'platform' && plan.vault === 'beams');
    if (!beamed) return;
    const own: BeamCell[] = [];
    for (const [i, j] of g.cells) {
      const c = cells.get(cellAt(i, j, g.floor));
      if (c && c.mod === mi && !c.tunnel && c.ceil !== null) own.push({ i, j, h: c.ceil });
    }
    pieces.push(...beamPieces(own));
  });
  const frames: Placement[] = [];
  /** Dos pasos pegados en la misma pared: un solo marco, que si no se atraviesan. */
  const clashes = (f: Placement): boolean =>
    frames.some((o) => {
      const reach = (p: Placement): number => (p.piece === 'doorframe6' ? 3 : 1.5);
      const along = f.yaw === 0 ? Math.abs(f.x - o.x) : Math.abs(f.z - o.z);
      const across = f.yaw === 0 ? Math.abs(f.z - o.z) : Math.abs(f.x - o.x);
      return o.yaw === f.yaw && o.y === f.y && across < 0.4 && along < reach(f) + reach(o) - 0.2;
    });
  for (const joint of station.joints) {
    const a = geos[joint.a]!;
    const b = geos[joint.b]!;
    // Marco solo donde cabe entero y no hay puerta de sala
    if (Math.min(a.def.height, b.def.height) < 3 || isRoom(a.def) || isRoom(b.def)) continue;
    const c = a.connectors[joint.ca] as Connector;
    const frame = framePiece(c.x, c.z, c.dir, c.span, (c.level ?? 0) * FLOOR_H);
    if (clashes(frame)) continue;
    frames.push(frame);
    pieces.push(frame);
  }
  const lamp = lampFor(station.style);
  for (const f of fixtures) pieces.push({ piece: lamp, x: f.x, y: f.y, z: f.z, yaw: 0 });

  // --- Escondite con minipuzle (persiana en una sala sin salida, o una taquilla libre) y sitios
  // para las anomalías de mundo: paredes lisas libres, pasillos largos y módulos con luces ---
  // La puertecilla de un mostrador necesita su hueco: ahí no va la taquilla ni una anomalía
  // Lo que barren las hojas de las puertas y lo que ocupan las escaleras: ahí no se pone nada
  const swings = [...counterDoors.flatMap((d) => [...d.closed, ...d.open]), ...stairVolumes];
  const cache = placeCache(
    station,
    geos,
    props,
    computeSpots(station, geos, cells, openings, [...props, ...swings], spawn),
    [...solids, ...swings],
  );
  // Las taquillas altas del mobiliario, cerradas (la del candado lleva su puerta aparte, que se abre)
  pieces.push(...pieces.filter((p) => p.piece === 'locker').map(lockerDoor));
  if (cache.solid) {
    props.push({ ...cache.solid, mat: 'deco:locker', hidden: true });
    solids.push(cache.solid);
    const s = cache.site!;
    pieces.push({ piece: 'locker', x: s.x, y: s.y, z: s.z, yaw: s.yaw });
  }

  // --- Cocheras: las vías de la nave, que se pisan, y el coche aparcado sobre una de ellas ---
  const parked: ParkedCar[] = [];
  let crane: CraneSite | null = null;
  geos.forEach((g, mi) => {
    const yard = g.def.yard;
    if (!yard) return;
    const turns = station.modules[mi]!.rotation;
    const y = g.floor * FLOOR_H;
    /** De metros locales del módulo a metros de mundo. */
    const world = (x: number, z: number): { x: number; z: number } => {
      const [rx, rz] = rotPoint(x / CELL, z / CELL, turns);
      return { x: (rx + g.offset[0]) * CELL, z: (rz + g.offset[1]) * CELL };
    };
    const yaw = (turns * Math.PI) / 2;
    const depth = (Math.max(...g.def.cells.map(([, j]) => j)) + 1) * CELL;
    for (const lane of yard.lanes)
      for (let z = 1.5; z < depth; z += CELL)
        pieces.push({ piece: 'track', ...world(lane, z), y, yaw });
    // En la ancla del -4, un puente grúa sobre la vía libre (el coche aparcado queda al lado)
    const bridge = 9;
    crane = {
      ...world(3.2, bridge),
      y,
      yaw,
      railFrom: 0.4 - bridge,
      railTo: depth - 0.4 - bridge,
    };
    const at = world(yard.car.x, yard.car.z);
    const alongX = turns % 2 !== 0;
    const solid: Box = {
      x: at.x,
      y: y + PARKED_HEIGHT / 2,
      z: at.z,
      sx: alongX ? PARKED_LENGTH : PARKED_WIDTH,
      sy: PARKED_HEIGHT,
      sz: alongX ? PARKED_WIDTH : PARKED_LENGTH,
    };
    solids.push(solid);
    props.push({ ...solid, mat: 'deco:parked_car', hidden: true });
    parked.push({ x: at.x, y, z: at.z, yaw });
  });

  // --- Panel de la sala de control, en la única estación del nivel que lo tiene ---
  const control = opts.hasControl
    ? placeControl(
        station.id,
        cache.spots,
        solids,
        [...props, ...swings],
        // Si no queda ninguna pared lisa de las buenas, vale una junto a una puerta
        () =>
          computeSpots(station, geos, cells, openings, [...props, ...swings], spawn, true)
            .wallSlots,
      )
    : { site: null, solid: null, spots: cache.spots };
  if (control.solid) {
    props.push({ ...control.solid, mat: 'prop', hidden: true });
    solids.push(control.solid);
    const s = control.site!;
    plates.push({
      x: s.x + s.nx * 0.02,
      y: s.y + 2,
      z: s.z + s.nz * 0.02,
      yaw: Math.atan2(s.nx, s.nz),
      text: PLATE_WORDS[lang].control,
      sub: secondLine(PLATE_WORDS[lang].control, t('plate.sector', { level: station.level })),
    });
  }

  // --- El morro del tren de mantenimiento, en la estación de cocheras ---
  const cab = station.modules.some((m) => m.rooms?.[0] === 'depot_panel')
    ? placeCab(
        station.id,
        control.spots,
        solids,
        [...props, ...swings],
        () =>
          computeSpots(station, geos, cells, openings, [...props, ...swings], spawn, true)
            .wallSlots,
      )
    : { site: null, solid: null, spots: control.spots };
  if (cab.solid) {
    props.push({ ...cab.solid, mat: 'prop', hidden: true });
    solids.push(cab.solid);
  }

  if (cab.site)
    plates.push({
      x: cab.site.x + cab.site.nx * (CAB_D + 0.02),
      y: cab.site.y + 2.2,
      z: cab.site.z + cab.site.nz * (CAB_D + 0.02),
      yaw: Math.atan2(cab.site.nx, cab.site.nz),
      text: 'M-4',
      sub: t('plate.maintenance'),
    });

  // --- Señales de pared: el directorio del vestíbulo y la «SALIDA» de cada planta de andenes ---
  const middle = (mods: readonly number[], f: number) => {
    const own = [...cells.values()].filter((c) => mods.includes(c.mod) && c.f === f);
    return {
      x: (own.reduce((s, c) => s + c.i + 0.5, 0) / own.length) * CELL,
      z: (own.reduce((s, c) => s + c.j + 0.5, 0) / own.length) * CELL,
      f,
    };
  };
  const cellFloors = (mod: number): number[] => [
    ...new Set([...cells.values()].filter((c) => c.mod === mod).map((c) => c.f)),
  ];
  const directory = station.modules
    .map((m, mi) => ({ kind: m.rooms?.[0], mi }))
    .filter((r) => r.kind !== undefined)
    .sort((a, b) => Number(b.kind === 'exit') - Number(a.kind === 'exit'))
    .flatMap(({ mi }) => {
      const { plate, type } = geos[mi]!.def;
      if (!plate) return [];
      const label = plan.local[type] ?? plate;
      return [{ ...middle([mi], cellFloors(mi)[0]!), text: label }];
    });
  const stairs = geos.flatMap((g, mi) => {
    if (g.def.category !== 'stair') return [];
    // Desde la planta de abajo de la escalera se sube
    const own = cellFloors(mi);
    return own.length > 1 ? [middle([mi], Math.min(...own))] : [];
  });
  const wallSigns = planWallSigns({
    stationId: station.id,
    slots: computeSpots(station, geos, cells, openings, [...props, ...swings], spawn, false, true)
      .wallSlots,
    floorOf: (y) => Math.round(y / FLOOR_H),
    hall: { x: centerX, z: centerZ, f: hall.floor },
    rooms: directory,
    platforms: trainStops.map((t) => ({
      x: t.centre.x,
      z: t.centre.z,
      f: geos[station.modules.findIndex((m) => m.platforms?.includes(t.platform))]?.floor ?? 0,
    })),
    stairs,
    exit: exitText(station.style),
    taken: (s) =>
      pieces.some((p) => {
        const floor = s.y ?? 0;
        if (p.y < floor + 1 || p.y > floor + 3.4) return false;
        const along = s.nx !== 0 ? Math.abs(p.z - s.z) : Math.abs(p.x - s.x);
        const depth = s.nx !== 0 ? (p.x - s.x) * s.nx : (p.z - s.z) * s.nz;
        return along < 1.3 && depth > -0.2 && depth < 0.8;
      }) ||
      plates.some(
        (p) => Math.hypot(p.x - s.x, p.z - s.z) < 1.2 && Math.abs(p.y - (s.y ?? 0) - 2.4) < 1,
      ),
  });
  signs.push(...wallSigns.signs);
  const unsigned = cab.spots.wallSlots.filter(
    (s) => !wallSigns.used.some((u) => u.y === s.y && Math.hypot(u.x - s.x, u.z - s.z) < 1.5),
  );

  // --- Lo propio de las anclas del -2 al -5: se queda con las mejores paredes libres ---
  /** Sin paredes retranqueadas: en ellas no cabe nada ancho. */
  const roomWide = (s: WallSlot): boolean => {
    const i = Math.floor((s.x + s.nx * 0.5) / CELL);
    const j = Math.floor((s.z + s.nz * 0.5) / CELL);
    const cell = cells.get(cellAt(i, j, Math.round((s.y ?? 0) / FLOOR_H)));
    return cell !== undefined && !geos[cell.mod]!.def.inset;
  };
  const wide = unsigned.filter(roomWide);
  /** ¿Se puede colgar algo grande aquí? Nada puesto delante ni al lado en la misma pared. */
  const bare = (s: WallSlot): boolean => {
    const floor = s.y ?? 0;
    const beside = (p: { x: number; y: number; z: number }): boolean => {
      if (p.y < floor - 0.1 || p.y > floor + 3.2) return false;
      const along = s.nx !== 0 ? Math.abs(p.z - s.z) : Math.abs(p.x - s.x);
      const depth = s.nx !== 0 ? (p.x - s.x) * s.nx : (p.z - s.z) * s.nz;
      return along < 1.7 && depth > -0.2 && depth < 0.8;
    };
    return !pieces.some(beside) && !plates.some(beside);
  };
  /** Para lo grande valen también las paredes de los andenes, como los mosaicos de verdad. */
  const hangable = (): WallSlot[] => [
    ...wide,
    ...computeSpots(
      station,
      geos,
      cells,
      openings,
      [...props, ...swings],
      spawn,
      false,
      true,
    ).wallSlots.filter(
      (s) =>
        s.category === 'platform' &&
        roomWide(s) &&
        !wallSigns.used.some((u) => u.y === s.y && Math.hypot(u.x - s.x, u.z - s.z) < 2.5),
    ),
  ];
  const special = hasLandmarks(station)
    ? planLandmarks({
        stationId: station.id,
        level: station.level,
        slots: hangable().filter(bare),
        lampSlots: unsigned,
        floor: standingPoints(cells, solids, stairVolumes).flatMap((p) => {
          const i = Math.floor(p.x / CELL);
          const j = Math.floor(p.z / CELL);
          const cell = cells.get(cellAt(i, j, Math.round(p.y / FLOOR_H)));
          if (!cell || cell.ceil === null) return [];
          const vault = vaults.find(
            (v) =>
              p.x > v.x0 &&
              p.x < v.x1 &&
              p.z > v.z0 &&
              p.z < v.z1 &&
              // La de su planta, no la de abajo ni la de arriba
              v.spring > p.y + 1.5 &&
              v.spring < p.y + FLOOR_H,
          );
          return [{ ...p, top: vault ? vaultHeight(vault, p.x, p.z) : cell.ceil }];
        }),
        near: landing ?? spawn,
        crane,
      })
    : { landmarks: noLandmarks(), used: [] };
  for (const leak of special.landmarks.leaks)
    pieces.push({
      piece: 'puddle',
      x: leak.x,
      y: leak.floor + 0.004,
      z: leak.z,
      yaw: leak.phase * 6,
    });
  const roomy = wide.filter((s) => !special.used.includes(s));

  // --- Teles abandonadas: contra paredes libres que no sean de pasillo estrecho ---
  // Con un programa que dar, si no queda pared amplia sirve cualquiera libre
  const firstFree = (lists: (typeof roomy)[], taken: typeof roomy): typeof roomy =>
    lists
      .map((list) =>
        list.filter(
          (s) =>
            !special.used.includes(s) &&
            taken.every((u) => u.y !== s.y || Math.hypot(u.x - s.x, u.z - s.z) > 1.5),
        ),
      )
      .find((list) => list.length) ?? [];
  const roomFor = (forced: boolean): typeof roomy =>
    forced && roomy.length === 0 ? firstFree([wide, unsigned], []) : roomy;
  const forceTv = opts.programme === 'tv';
  const tvs = opts.isStart
    ? { sets: [], used: [] }
    : planTvs(roomFor(forceTv), station.id, station.level, forceTv);
  for (const set of tvs.sets) {
    props.push({ ...set.solid, mat: 'prop', hidden: true });
    solids.push(set.solid);
    pieces.push(...set.pieces);
  }

  // --- La radio, lejos de las teles para que se oiga ella ---
  const forceRadio = opts.programme === 'radio';
  const quiet = roomFor(forceRadio).filter((s) =>
    tvs.used.every((u) => u.y !== s.y || Math.hypot(u.x - s.x, u.z - s.z) > 8),
  );
  // La radio de un programa la hay aunque las teles se hayan quedado con las paredes buenas
  const radioSlots =
    quiet.length || !forceRadio ? quiet : firstFree([roomy, wide, unsigned], tvs.used);
  const radio = opts.isStart ? null : planRadio(radioSlots, station.id, station.level, forceRadio);
  if (radio) {
    props.push({ ...radio.solid, mat: 'prop', hidden: true });
    solids.push(radio.solid);
    pieces.push({ piece: 'radio', x: radio.x, y: radio.y, z: radio.z, yaw: radio.yaw });
  }

  // --- Sangre y cuerpos, en lo que queda libre (nunca donde se despierta) ---
  const remains = planRemains({
    stationId: station.id,
    level: opts.isStart ? 0 : station.level,
    slots: roomy.filter((s) => !tvs.used.includes(s) && s !== radio?.slot),
    floor: standingPoints(cells, solids, stairVolumes),
    taken: [...tvs.used, ...(radio ? [radio.slot] : [])].map((s) => ({
      x: s.x,
      y: s.y ?? 0,
      z: s.z,
    })),
  });
  for (const box of remains.reserved) props.push({ ...box, mat: 'prop', hidden: true });
  solids.push(...remains.solids);
  pieces.push(...remains.pieces);
  // --- Algo colgado que se puede examinar, en una pared que siga libre ---
  const free = (s: WallSlot): boolean =>
    !tvs.used.includes(s) && !remains.used.includes(s) && s !== radio?.slot;
  const exhibit = opts.isStart ? null : planExhibit(roomy.filter(free), station.id, station.level);
  if (exhibit && exhibit.entry.shape !== 'poster') {
    const piece = exhibit.entry.shape === 'painting' ? 'exhibit_frame' : 'exhibit_photo_frame';
    pieces.push({ piece, x: exhibit.x, y: exhibit.y, z: exhibit.z, yaw: exhibit.yaw });
  }
  const spots: WorldSpots = {
    ...cab.spots,
    wallSlots: unsigned.filter((s) => free(s) && s !== exhibit?.slot && !special.used.includes(s)),
  };

  // Puertas de sala: marco siempre; la hoja no en la del escondite, que ya cierra con persiana
  const shuttered = cache.site?.type === 'gate' ? lockedRoom(station)?.module : undefined;
  const doorList: RoomDoor[] = [...counterDoors];
  for (const [mi, parts] of roomDoors) {
    if (mi === shuttered) {
      pieces.push(casingPiece(parts.door.center, parts.door.out));
      continue;
    }
    doorList.push(parts.door);
    pieces.push(...parts.pieces);
    solids.push(...parts.solids);
    for (const box of parts.solids) props.push({ ...box, mat: 'deco:door_side', hidden: true });
  }

  if (serviceParts) {
    doorList.push(serviceParts.door);
    pieces.push(...serviceParts.pieces);
    solids.push(...serviceParts.solids);
    for (const box of serviceParts.solids)
      props.push({ ...box, mat: 'deco:door_side', hidden: true });
  }

  // --- Acústica: qué se comunica con qué y por qué puertas ---
  /** Puerta (o persiana) de cada arista de sala. */
  const soundDoor = (i: number, j: number, f: number, dir: Dir): string | undefined => {
    const edge = openingKey(edgeOf(i, j, dir).key, f);
    if (edge === serviceKey) return 'shortcut';
    const room = doors.get(edge);
    if (room === undefined) return undefined;
    return room === shuttered ? 'gate' : `door:${room}`;
  };
  const acoustics = buildAcousticMap({
    cells: [...cells.values()],
    opening: (i, j, f, dir) => openings.has(openingKey(edgeOf(i, j, dir).key, f)),
    door: soundDoor,
    modules: geos.map((g) => ({ category: g.def.category })),
    tunnels,
  });

  return {
    stationId: station.id,
    acoustics,
    spots,
    tvs: tvs.sets,
    radio,
    exhibit,
    landmarks: special.landmarks,
    cache: cache.site,
    control: control.site,
    cab: cab.site,
    standing: standingPoints(cells, solids, stairVolumes),
    nav: buildNavGraph(
      [...cells.values()].map((c) => ({
        mod: c.mod,
        i: c.i,
        j: c.j,
        f: c.f,
        walk:
          (c.floor && !c.pit && !c.tunnel && !wellCells.has(cellAt(c.i, c.j, c.f))) ||
          decked.has(cellAt(c.i, c.j, c.f)) ||
          crossings.has(cellAt(c.i, c.j, c.f)),
        only: crossings.get(cellAt(c.i, c.j, c.f)),
        point: {
          x: (c.i + 0.5) * CELL,
          y: c.sunk || (c.pit && crossings.has(cellAt(c.i, c.j, c.f))) ? c.yf - PIT_DEPTH : c.yf,
          z: (c.j + 0.5) * CELL,
        },
      })),
      (c, dir) => openings.has(openingKey(edgeOf(c.i, c.j, dir).key, c.f)),
      stairLinks,
    ),
    hideSpots: hideSpotsOf(pieces),
    signs,
    floors,
    pitFloors,
    ceilings,
    walls,
    stripes,
    props: [...props, ...structures.boxes],
    trims: wallTrims(walls),
    pieces,
    solids,
    tilted: structures.tilted,
    vaults,
    gates: gateSet?.line ?? null,
    crossing,
    plates,
    doors: doorList,
    services,
    motor,
    roomAreas,
    barriers,
    trainStops,
    parked,
    tunnels,
    fixtures,
    verticals,
    rooms,
    spawn,
    wakeBench,
    landing,
    areaAt: (x, z, y = 0) => {
      const f = Math.floor((y + PIT_DEPTH + 0.3) / FLOOR_H);
      const info = cells.get(cellAt(Math.floor(x / CELL), Math.floor(z / CELL), f));
      return info ? (geos[info.mod]?.def.category ?? null) : null;
    },
    bounds: {
      minX: Math.min(...allI) * CELL,
      maxX: (Math.max(...allI) + 1) * CELL,
      minZ: Math.min(...allJ) * CELL,
      maxZ: (Math.max(...allJ) + 1) * CELL,
    },
  };
}

/** Barandilla de un tramo girado: cambia de lado si al girar se invierte el eje transversal. */
function flipSide(side: 'lo' | 'hi', dir: Dir, k: number): 'lo' | 'hi' {
  const [x, z] = dir % 2 === 0 ? [1, 0] : [0, 1];
  const [rx, rz] = rotPoint(x, z, k);
  return rx + rz > 0 ? side : side === 'lo' ? 'hi' : 'lo';
}
