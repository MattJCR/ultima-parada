import { Random, hashString } from '../core/prng';
import type { StationId } from '../gen/types';
import type { WallSlot, WorldSpots } from '../gen/worldAnomalies';
import type { Box } from './stationGeometry';

/**
 * Dónde va el panel de la sala de control de una estación (`gen/controlRooms.ts`): un tramo de
 * pared lisa, de vestíbulo si lo hay, con sitio para el cuadro y para ponerse delante. Sin Three.js.
 */
export interface ControlSite {
  /** Sobre la cara del muro, al nivel del suelo. */
  x: number;
  y: number;
  z: number;
  /** Hacia fuera del muro. */
  nx: number;
  nz: number;
  /** Ancho (m) que ha cabido, si lo colgado puede ir más estrecho. */
  width?: number;
}

export const CONTROL_W = 1.2;
export const CONTROL_D = 0.14;
/** Alturas (m) entre las que hace falta pared, con el rótulo incluido. */
const FROM = 0.9;
const TO = 2.15;
/** Sitio libre que hace falta delante (m). */
const FRONT = 0.7;
/** Separación mínima (m) entre el panel y los sitios que quedan para las anomalías. */
const CLEAR_AROUND = 1.8;
/** En qué categorías de módulo se prefiere, de más a menos. */
const PREFERENCE = ['hall', 'filler', 'corridor'];

const inside = (b: Box, x: number, y: number, z: number): boolean =>
  Math.abs(b.x - x) < b.sx / 2 && Math.abs(b.y - y) < b.sy / 2 && Math.abs(b.z - z) < b.sz / 2;

/** Qué tamaño tiene lo que se cuelga de la pared y entre qué alturas hace falta muro. */
export interface WallSpec {
  width: number;
  from: number;
  to: number;
  /** En qué categorías de módulo se prefiere, de más a menos. */
  preference: readonly string[];
}

function fits(
  slot: WallSlot,
  solids: readonly Box[],
  props: readonly Box[],
  { width, from, to }: WallSpec,
): boolean {
  const { x, y = 0, z, nx, nz } = slot;
  for (const u of [-1, -0.5, 0, 0.5, 1]) {
    const px = x + nz * u * (width / 2 + 0.05);
    const pz = z - nx * u * (width / 2 + 0.05);
    for (const h of [from, (from + to) / 2, to]) {
      if (!solids.some((b) => inside(b, px - nx * 0.04, y + h, pz - nz * 0.04))) return false;
    }
    // Nada entre el panel y quien lo use, desde el suelo
    for (const h of [0.2, 0.7, 1.2, 1.7])
      for (let d = 0.04; d <= FRONT; d += 0.11) {
        const at = [px + nx * d, y + h, pz + nz * d] as const;
        if (solids.some((b) => inside(b, ...at)) || props.some((b) => inside(b, ...at)))
          return false;
      }
  }
  return true;
}

/** El primer tramo de pared que sirve, con un orden fijo por `seed`. */
export function findWall(
  seed: string,
  slots: readonly WallSlot[],
  solids: readonly Box[],
  props: readonly Box[],
  spec: WallSpec,
): WallSlot | undefined {
  const rank = (s: WallSlot): number => {
    const i = spec.preference.indexOf(s.category);
    return i < 0 ? spec.preference.length : i;
  };
  return new Random(hashString(seed))
    .shuffle([...slots])
    .sort((a, b) => rank(a) - rank(b))
    .find((s) => fits(s, solids, props, spec));
}

/** Los sitios de anomalía que siguen libres tras poner algo en `at`. */
export const clearOf = (spots: WorldSpots, at: WallSlot, radius: number): WorldSpots => ({
  ...spots,
  wallSlots: spots.wallSlots.filter(
    (s) => (s.y ?? 0) !== (at.y ?? 0) || Math.hypot(s.x - at.x, s.z - at.z) > radius,
  ),
});

export function placeControl(
  station: StationId,
  spots: WorldSpots,
  solids: readonly Box[],
  props: readonly Box[],
  /** Paredes de reserva, por si ninguna de `spots` sirve. */
  fallback: () => readonly WallSlot[],
): { site: ControlSite | null; solid: Box | null; spots: WorldSpots } {
  const spec = { width: CONTROL_W, from: FROM, to: TO, preference: PREFERENCE };
  const seed = `control:${station}`;
  const slot =
    findWall(seed, spots.wallSlots, solids, props, spec) ??
    findWall(seed, fallback(), solids, props, spec);
  if (!slot) return { site: null, solid: null, spots };
  const { x, y = 0, z, nx, nz } = slot;
  return {
    site: { x, y, z, nx, nz },
    solid: {
      x: x + nx * (CONTROL_D / 2),
      y: y + 1.35,
      z: z + nz * (CONTROL_D / 2),
      sx: nx !== 0 ? CONTROL_D : CONTROL_W,
      sy: 0.9,
      sz: nx !== 0 ? CONTROL_W : CONTROL_D,
    },
    spots: clearOf(spots, slot, CLEAR_AROUND),
  };
}
