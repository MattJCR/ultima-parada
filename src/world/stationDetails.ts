import { CELL, DIR_VEC, type Dir } from '../gen/geometry';
import type { Placement } from './kitSpec';
import type { StationGeometry, TaggedBox, TrainStop } from './stationGeometry';

/**
 * Detalles solo visuales de una estación (no colisionan ni ocupan sitio): vías, vigas, marcos de
 * puerta y molduras de pared. Funciones puras sobre la geometría ya calculada.
 */

const TRACK_SEGMENT = 3; // m, largo de la pieza `track`
/** Ancho mínimo del foso (m) para que quepa una segunda vía, sin servicio, junto a la del tren. */
const SECOND_TRACK_WIDTH = 6;

/** Vías bajo cada parada de tren, de punta a punta de sus dos túneles. */
export function trackPieces(
  stops: readonly TrainStop[],
  tunnels: StationGeometry['tunnels'],
  floorY: number,
): Placement[] {
  const out: Placement[] = [];
  for (const stop of stops) {
    const alongX = stop.arriveDir % 2 === 1;
    const lateral = alongX ? stop.position.z : stop.position.x;
    const centre = alongX ? stop.centre.x : stop.centre.z;
    const own = tunnels.filter(
      (t) => t.dir % 2 === stop.arriveDir % 2 && lateral > t.across[0] && lateral < t.across[1],
    );
    // Direcciones 0 y 1: el túnel sigue hacia coordenadas mayores; 2 y 3, menores
    const ahead = own.filter((t) => t.dir < 2 && t.mouth >= centre);
    const behind = own.filter((t) => t.dir >= 2 && t.mouth <= centre);
    const hi = ahead.length
      ? Math.min(...ahead.map((t) => t.mouth + t.length))
      : centre + stop.trackLength / 2;
    const lo = behind.length
      ? Math.max(...behind.map((t) => t.mouth - t.length))
      : centre - stop.trackLength / 2;

    const [sx, sz] = DIR_VEC[stop.platformSide] as readonly [number, number];
    const side = alongX ? sz : sx; // hacia dónde queda el andén, en el eje transversal
    // El tercer carril va en el lado contrario al andén (+x local de la pieza)
    const yaw = alongX ? (side > 0 ? Math.PI / 2 : -Math.PI / 2) : side > 0 ? Math.PI : 0;
    const lanes = [lateral];
    if (stop.trackWidth >= SECOND_TRACK_WIDTH) lanes.push(lateral - side * CELL);
    for (const lane of lanes)
      for (let s = lo; s < hi - 0.01; s += TRACK_SEGMENT) {
        const mid = s + TRACK_SEGMENT / 2;
        out.push({
          piece: 'track',
          x: alongX ? mid : lane,
          y: floorY,
          z: alongX ? lane : mid,
          yaw,
        });
      }
  }
  return out;
}

export interface BeamCell {
  i: number;
  j: number;
  /** Altura del techo (m). */
  h: number;
}

/**
 * Vigas de techo cada dos celdas, a lo ancho del módulo y entre las filas de lámparas (que van en
 * las celdas pares). `cells`: las de un vestíbulo o un andén, sin bocas de túnel.
 */
export function beamPieces(cells: readonly BeamCell[]): Placement[] {
  if (cells.length === 0) return [];
  const extent = (values: number[]) => Math.max(...values) - Math.min(...values);
  const longZ = extent(cells.map((c) => c.j)) >= extent(cells.map((c) => c.i));
  return cells
    .filter((c) => (longZ ? c.j : c.i) % 2 !== 0)
    .map((c) => ({
      piece: 'beam' as const,
      x: (c.i + 0.5) * CELL,
      y: c.h,
      z: (c.j + 0.5) * CELL,
      yaw: longZ ? 0 : Math.PI / 2,
    }));
}

/** Marco de un paso entre módulos: `dir` del conector y ancho en celdas. */
export function framePiece(x: number, z: number, dir: Dir, span: 1 | 2, y = 0): Placement {
  return {
    piece: span === 2 ? 'doorframe6' : 'doorframe3',
    x: x * CELL,
    y,
    z: z * CELL,
    yaw: dir % 2 === 0 ? 0 : Math.PI / 2,
    // En las esquinas se cruzan dos marcos: los que van a lo largo quedan unos milímetros más
    // altos para que las tapas no coincidan en el mismo plano y parpadeen
    ...(dir % 2 === 0 ? {} : { sy: 1.0015 }),
  };
}

/** Rodapié, franja de color y cornisa a lo largo de las paredes que llegan al suelo. */
export function wallTrims(walls: readonly TaggedBox[]): TaggedBox[] {
  const out: TaggedBox[] = [];
  for (const w of walls) {
    const floor = w.trim;
    const top = w.y + w.sy / 2;
    if (floor === undefined || (w.mat !== 'wall' && w.mat !== 'pylon') || top < floor + 2) continue;
    const thinX = w.sx < w.sz;
    /** Una moldura que sobresale `out` por cada cara del muro (y 1 cm por las puntas). */
    const trim = (y0: number, y1: number, proud: number, mat: string): TaggedBox => ({
      x: w.x,
      y: (y0 + y1) / 2,
      z: w.z,
      sx: w.sx + (thinX ? proud * 2 : 0.02),
      sy: y1 - y0,
      sz: w.sz + (thinX ? 0.02 : proud * 2),
      mat,
    });
    // 17,5 cm: a 18 coincidía con la tapa de zócalos de muebles y marcos
    out.push(trim(floor, floor + 0.175, 0.024, 'skirting'));
    out.push(trim(floor + 1.1, floor + 1.28, 0.012, 'band'));
    out.push(trim(top - 0.14, top, 0.04, 'cornice'));
  }
  return out;
}
