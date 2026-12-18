import { CELL, FLOOR_H, rotPoint, turn, type Dir, type Vec } from '../gen/geometry';
import type { Box, TaggedBox, TiltedBox } from './stationGeometry';

/**
 * Escaleras, rampas, losas y barandillas, en coordenadas de mundo. Funciones puras: lo que se ve
 * (peldaños, pasamanos) y lo que colisiona (una rampa inclinada: el jugador sube andando).
 */

const STEP_RUN = 0.3;
const STEP_T = 0.32;
const RAMP_T = 0.3;
const RAIL_H = 1.1;
export const DECK_T = 0.2;

/** Rectángulo en el suelo, en metros. */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Pasa un rectángulo local de un módulo (en celdas) a metros de mundo. */
export function worldRect(r: Rect, k: number, offset: Vec): Rect {
  const [ax, az] = rotPoint(r.x0, r.z0, k);
  const [bx, bz] = rotPoint(r.x1, r.z1, k);
  return {
    x0: (Math.min(ax, bx) + offset[0]) * CELL,
    x1: (Math.max(ax, bx) + offset[0]) * CELL,
    z0: (Math.min(az, bz) + offset[1]) * CELL,
    z1: (Math.max(az, bz) + offset[1]) * CELL,
  };
}

export interface Built {
  /** Lo que se dibuja sin inclinar. */
  boxes: TaggedBox[];
  /** Cajas rectas con colisión (no se dibujan). */
  solids: Box[];
  /** Cajas inclinadas: colisión y, si no están ocultas, dibujo. */
  tilted: TiltedBox[];
}

const empty = (): Built => ({ boxes: [], solids: [], tilted: [] });

export function merge(into: Built, from: Built): void {
  into.boxes.push(...from.boxes);
  into.solids.push(...from.solids);
  into.tilted.push(...from.tilted);
}

export interface FlightSpec {
  rect: Rect;
  /** Hacia dónde sube. */
  dir: Dir;
  /** Altura del pie de la escalera y lo que sube (m). */
  y: number;
  rise: number;
  /** Lados largos con barandilla (`lo` = menor x o z). */
  rails?: readonly ('lo' | 'hi')[];
  /** Material de los peldaños. */
  mat: string;
}

/** Un tramo de escalera (o una rampa lisa con `steps: false`). */
export function flight(spec: FlightSpec, steps = true): Built {
  const out = empty();
  const { rect, dir, y, rise, mat } = spec;
  const alongZ = dir % 2 === 0;
  const sign = dir === 0 || dir === 1 ? 1 : -1;
  const [lo, hi] = alongZ ? [rect.z0, rect.z1] : [rect.x0, rect.x1];
  const [a0, a1] = alongZ ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
  const run = hi - lo;
  const start = sign > 0 ? lo : hi;
  const angle = Math.atan2(rise, run);
  const length = Math.hypot(run, rise);
  const mid = start + (sign * run) / 2;
  const across = (a0 + a1) / 2;
  const width = a1 - a0;

  /** Caja inclinada con la pendiente: `lift` se mide perpendicular a la rampa. */
  const tilted = (
    lateral: number,
    lift: number,
    w: number,
    h: number,
    boxMat: string,
    hidden: boolean,
  ): TiltedBox => {
    const along = mid - sign * Math.sin(angle) * lift;
    const cy = y + rise / 2 + Math.cos(angle) * lift;
    return {
      x: alongZ ? lateral : along,
      y: cy,
      z: alongZ ? along : lateral,
      sx: alongZ ? w : length,
      sy: h,
      sz: alongZ ? length : w,
      rotX: alongZ ? -sign * angle : 0,
      rotZ: alongZ ? 0 : sign * angle,
      mat: boxMat,
      hidden,
    };
  };

  out.tilted.push(tilted(across, -RAMP_T / 2, width, RAMP_T, mat, steps));

  if (steps) {
    const n = Math.max(1, Math.round(run / STEP_RUN));
    const tread = run / n;
    for (let i = 0; i < n; i++) {
      const s = start + sign * (i + 0.5) * tread;
      const top = y + ((i + 0.5) * rise) / n;
      out.boxes.push({
        x: alongZ ? across : s,
        y: top - STEP_T / 2,
        z: alongZ ? s : across,
        sx: alongZ ? width : tread,
        sy: STEP_T,
        sz: alongZ ? tread : width,
        mat,
      });
    }
  }

  for (const side of spec.rails ?? []) {
    const lateral = side === 'lo' ? a0 + 0.06 : a1 - 0.06;
    out.tilted.push(tilted(lateral, RAIL_H / 2, 0.08, RAIL_H, 'rail', true));
    out.tilted.push(tilted(lateral, RAIL_H, 0.09, 0.08, 'rail', false));
    out.tilted.push(tilted(lateral, RAIL_H * 0.55, 0.05, 0.05, 'rail', false));
    for (let s = 0.4; s < run; s += 1.5) {
      const at = start + sign * s;
      const base = y + (s / run) * rise;
      out.boxes.push({
        x: alongZ ? lateral : at,
        y: base + RAIL_H / 2,
        z: alongZ ? at : lateral,
        sx: 0.07,
        sy: RAIL_H,
        sz: 0.07,
        mat: 'rail',
      });
    }
  }
  return out;
}

/**
 * La caja recta que encierra una caja inclinada. Para saber si algo pisa una escalera no vale la
 * caja tal cual (sin girar es una losa fina a media altura y deja «libres» el pie y la cabeza).
 */
export function tiltedBounds(t: TiltedBox): Box {
  const [cx, sx] = [Math.abs(Math.cos(t.rotX)), Math.abs(Math.sin(t.rotX))];
  const [cz, sz] = [Math.abs(Math.cos(t.rotZ)), Math.abs(Math.sin(t.rotZ))];
  return {
    x: t.x,
    y: t.y,
    z: t.z,
    // Cada tramo se inclina sobre un solo eje: el otro giro es cero
    sx: t.sx * cz + t.sy * sz,
    sy: (t.sy * cz + t.sx * sz) * cx + t.sz * sx,
    sz: t.sz * cx + t.sy * sx,
  };
}

/** Losa de un rellano o una pasarela: su cara de arriba queda a la altura `y`. */
export function deck(rect: Rect, y: number, mat: string): Built {
  const box: TaggedBox = {
    x: (rect.x0 + rect.x1) / 2,
    y: y - DECK_T / 2,
    z: (rect.z0 + rect.z1) / 2,
    sx: rect.x1 - rect.x0,
    sy: DECK_T,
    sz: rect.z1 - rect.z0,
    mat,
  };
  return { boxes: [box], solids: [box], tilted: [] };
}

/** Barandilla recta entre dos puntos (alineada con un eje), de pie sobre `y`. */
export function railing(from: Vec, to: Vec, y: number): Built {
  const out = empty();
  const alongX = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]);
  const length = alongX ? Math.abs(to[0] - from[0]) : Math.abs(to[1] - from[1]);
  const x = (from[0] + to[0]) / 2;
  const z = (from[1] + to[1]) / 2;
  const bar = (cy: number, h: number, t: number): TaggedBox => ({
    x,
    y: y + cy,
    z,
    sx: alongX ? length : t,
    sy: h,
    sz: alongX ? t : length,
    mat: 'rail',
  });
  out.boxes.push(bar(RAIL_H, 0.08, 0.09), bar(RAIL_H * 0.55, 0.05, 0.05));
  const posts = Math.max(1, Math.round(length / 1.2));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    out.boxes.push({
      x: from[0] + (to[0] - from[0]) * t,
      y: y + RAIL_H / 2,
      z: from[1] + (to[1] - from[1]) * t,
      sx: 0.07,
      sy: RAIL_H,
      sz: 0.07,
      mat: 'rail',
    });
  }
  const { sx, sz } = bar(0, 0, 0.1);
  out.solids.push({ x, y: y + RAIL_H / 2, z, sx, sy: RAIL_H, sz });
  return out;
}

/** Dirección local de un módulo girado `k` pasos. */
export const worldDir = (dir: Dir, k: number): Dir => turn(dir, k);

export const STAIR_RISE = FLOOR_H;
