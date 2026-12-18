/**
 * Lo propio de las estaciones ancla del -2 al -5 (la del -1 ya tiene su panel de salidas), según la
 * tabla de niveles del GDD:
 *  - **-2, Intercambiador:** un gran panel de pared con las líneas reales del nivel.
 *  - **-3, Andenes Profundos:** goteras sobre charcos y luces de emergencia.
 *  - **-4, Cocheras:** un puente grúa en la nave, con un eje colgando.
 *  - **-5, Estación Abandonada:** mosaicos antiguos, con velas al pie de uno.
 *
 * Aquí solo se decide dónde va cada cosa. Puro y determinista (sale del id de la estación).
 */
import { Random, hashString, subSeed } from '../core/prng';
import type { WallSlot } from '../gen/worldAnomalies';

export interface Point {
  x: number;
  y: number;
  z: number;
}

/** Algo pegado a una pared: `y` es el suelo, `yaw` hacia dónde mira. */
export interface WallSite extends Point {
  yaw: number;
}

export interface Leak {
  x: number;
  z: number;
  /** Suelo y altura de la que cae la gota. */
  floor: number;
  top: number;
  /** Cada cuánto cae una gota (s) y desfase. */
  period: number;
  phase: number;
}

/** El puente grúa: centro del puente a ras de suelo; las vías corren a lo largo de su z local. */
export interface CraneSite extends WallSite {
  railFrom: number;
  railTo: number;
}

export interface Landmarks {
  board: WallSite | null;
  mosaics: (WallSite & { subject: number })[];
  candles: Point[];
  lamps: WallSite[];
  leaks: Leak[];
  crane: CraneSite | null;
}

export const BOARD_SIZE = { w: 2.6, h: 1.46, centre: 1.62 } as const;
export const MOSAIC_SIZE = { w: 2.6, h: 1.65, centre: 1.58 } as const;
export const MOSAIC_SUBJECTS = 3;
/** Semiancho del puente grúa (m): de la pared de la nave a la vía del coche aparcado. */
export const CRANE_HALF = 3;

const LEAKS = 9;
const LAMPS = 4;

export const noLandmarks = (): Landmarks => ({
  board: null,
  mosaics: [],
  candles: [],
  lamps: [],
  leaks: [],
  crane: null,
});

/** ¿Le toca algo propio a esta estación? */
export const hasLandmarks = (station: { anchor: boolean; level: number }): boolean =>
  station.anchor && station.level >= 2;

const flat = (a: { x: number; z: number; y?: number }, b: Point): number =>
  Math.hypot(a.x - b.x, a.z - b.z) + (Math.abs((a.y ?? 0) - b.y) > 1 ? 100 : 0);

export function planLandmarks(input: {
  stationId: string;
  level: number;
  /** Paredes lisas y anchas donde todavía cabe algo. */
  slots: readonly WallSlot[];
  /** Paredes donde colgar una lámpara: valen casi todas. */
  lampSlots: readonly WallSlot[];
  /** Puntos de suelo libre, con la altura del techo encima. */
  floor: readonly (Point & { top: number })[];
  /** Por donde llega el jugador: lo primero se pone cerca. */
  near: Point;
  crane: CraneSite | null;
}): { landmarks: Landmarks; used: WallSlot[] } {
  const rng = new Random(subSeed(hashString(input.stationId), 'landmarks'));
  const out = noLandmarks();
  const used: WallSlot[] = [];

  /** Hasta `count` paredes: la más cercana a la llegada y luego otras separadas entre sí. */
  const walls = (count: number, apart: number, from = input.slots): WallSite[] => {
    const free = from.filter((s) => !used.includes(s));
    const taken: WallSlot[] = [];
    const first = [...free].sort((a, b) => flat(a, input.near) - flat(b, input.near))[0];
    if (first) taken.push(first);
    for (const s of rng.shuffle([...free])) {
      if (taken.length >= count) break;
      const clear = [...used, ...taken].every(
        (u) => (u.y ?? 0) !== (s.y ?? 0) || Math.hypot(u.x - s.x, u.z - s.z) >= apart,
      );
      if (clear) taken.push(s);
    }
    used.push(...taken);
    return taken.map((s) => ({ x: s.x, y: s.y ?? 0, z: s.z, yaw: Math.atan2(s.nx, s.nz) }));
  };

  if (input.level === 2) out.board = walls(1, 0)[0] ?? null;

  if (input.level === 3) {
    out.lamps = walls(LAMPS, 6, input.lampSlots);
    const spots = rng.shuffle(input.floor.filter((p) => flat(p, input.near) >= 2));
    // La primera, a la vista de quien llega
    spots.sort((a, b) => Number(flat(b, input.near) < 9) - Number(flat(a, input.near) < 9));
    const chosen: (Point & { top: number })[] = [];
    for (const p of spots) {
      if (chosen.length >= LEAKS) break;
      if (chosen.every((c) => Math.abs(c.y - p.y) > 1 || Math.hypot(c.x - p.x, c.z - p.z) >= 5))
        chosen.push(p);
    }
    out.leaks = chosen.map((p) => ({
      x: p.x + rng.range(-0.7, 0.7),
      z: p.z + rng.range(-0.7, 0.7),
      floor: p.y,
      top: p.top,
      period: rng.range(1.3, 3.2),
      phase: rng.float(),
    }));
  }

  if (input.level === 4) out.crane = input.crane;

  if (input.level === 5) {
    const subjects = rng.shuffle([...Array(MOSAIC_SUBJECTS).keys()]);
    out.mosaics = walls(MOSAIC_SUBJECTS, 8).map((w, i) => ({ ...w, subject: subjects[i]! }));
    const altar = out.mosaics[0];
    if (altar) {
      const [fx, fz] = [Math.sin(altar.yaw), Math.cos(altar.yaw)];
      out.candles = Array.from({ length: 7 }, (_, i) => {
        const along = (i - 3) * 0.24 + rng.range(-0.08, 0.08);
        const depth = rng.range(0.14, 0.4);
        return {
          x: altar.x + fx * depth + fz * along,
          y: altar.y,
          z: altar.z + fz * depth - fx * along,
        };
      });
    }
  }
  return { landmarks: out, used };
}
