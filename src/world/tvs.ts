/**
 * Teles de tubo abandonadas: cuántas hay en cada estación, contra qué paredes y cómo se apilan.
 * Arriba es raro ver una; abajo hay montones. Puro y determinista (sale del id de la estación).
 */
import { Random, hashString, subSeed } from '../core/prng';
import type { WallSlot } from '../gen/worldAnomalies';
import type { Placement } from './kitSpec';
import type { Box } from './stationGeometry';

export const TV = {
  w: 0.62,
  h: 0.5,
  d: 0.5,
  /** Alto del carrito. */
  stand: 0.55,
  /** Centro y tamaño de la pantalla, en metros locales de la tele. */
  screen: { x: -0.06, y: 0.26, z: 0.446, w: 0.42, h: 0.32 },
} as const;

/** Una tele colocada: su origen (abajo, contra el fondo) y hacia dónde mira. */
export interface TvUnit {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface TvSet {
  id: string;
  units: TvUnit[];
  pieces: Placement[];
  /** Volumen que ocupa (colisión). */
  solid: Box;
}

/** Sitios del montón, en la pared: `u` a lo largo, `y` de alto. */
type Spot = readonly [u: number, y: number];
const PILES: Record<number, readonly Spot[]> = {
  1: [[0, TV.stand]],
  2: [
    [-0.36, 0],
    [0.34, TV.stand],
  ],
  3: [
    [-0.34, 0],
    [0.34, 0],
    [0, TV.h],
  ],
  4: [
    [-0.64, 0],
    [0, 0],
    [0.64, 0],
    [-0.06, TV.h],
  ],
  5: [
    [-0.64, 0],
    [0, 0],
    [0.64, 0],
    [-0.33, TV.h],
    [0.32, TV.h],
  ],
  6: [
    [-0.64, 0],
    [0, 0],
    [0.64, 0],
    [-0.33, TV.h],
    [0.32, TV.h],
    [0, TV.h * 2],
  ],
};

/** Por nivel: probabilidad de que haya teles, tamaños del primer grupo y sueltas de más. */
const BY_LEVEL: Record<number, { chance: number; size: [number, number]; extra: number }> = {
  1: { chance: 0.25, size: [1, 1], extra: 0 },
  2: { chance: 0.4, size: [1, 1], extra: 0 },
  3: { chance: 0.65, size: [1, 3], extra: 0.2 },
  4: { chance: 0.85, size: [3, 5], extra: 0.4 },
  5: { chance: 1, size: [5, 6], extra: 0.8 },
};

/** Separación mínima entre grupos (m). */
const APART = 5;

export function planTvs(
  slots: readonly WallSlot[],
  stationId: string,
  level: number,
  /** La estación de un programa de televisión: las hay sí o sí (`gen/programmes.ts`). */
  force = false,
): { sets: TvSet[]; used: WallSlot[] } {
  const spec = BY_LEVEL[level];
  const rng = new Random(subSeed(hashString(stationId), 'tvs'));
  const sets: TvSet[] = [];
  const used: WallSlot[] = [];
  if (!spec) return { sets, used };
  // La tirada se hace siempre, para no cambiar lo que se sortea después
  const lucky = rng.chance(spec.chance);
  if (!lucky && !force) return { sets, used };
  const sizes = [rng.int(...spec.size)];
  if (rng.chance(spec.extra)) sizes.push(1);
  const free = rng.shuffle([...slots]);
  for (const size of sizes) {
    const slot = free.find((s) =>
      used.every((u) => u.y !== s.y || Math.hypot(u.x - s.x, u.z - s.z) >= APART),
    );
    if (!slot) break;
    used.push(slot);
    sets.push(build(`tv:${stationId}:${sets.length}`, slot, size, rng));
  }
  return { sets, used };
}

function build(id: string, slot: WallSlot, size: number, rng: Random): TvSet {
  const yaw = Math.atan2(slot.nx, slot.nz);
  const y0 = slot.y ?? 0;
  /** De metros a lo largo (`u`) y hacia fuera (`w`) de la pared, a metros de mundo. */
  const at = (u: number, w: number): { x: number; z: number } => ({
    x: slot.x + u * slot.nz + w * slot.nx,
    z: slot.z - u * slot.nx + w * slot.nz,
  });
  const spots = PILES[size]!;
  const units: TvUnit[] = [];
  const pieces: Placement[] = [];
  let top = 0;
  let reach = TV.w / 2;
  for (const [u, y] of spots) {
    // Dejadas de cualquier manera: cada una algo girada (la del carrito, menos)
    const turn = y === TV.stand && size <= 2 ? rng.range(-0.1, 0.1) : rng.range(-0.16, 0.16);
    const p = at(u + rng.range(-0.015, 0.015), 0.03 + rng.range(0, 0.04));
    const unit = { x: p.x, y: y0 + y, z: p.z, yaw: yaw + turn };
    units.push(unit);
    pieces.push({ piece: 'crt_tv', ...unit });
    // Sobre el carrito, si no va apilada
    if (y === TV.stand && size <= 2)
      pieces.push({ piece: 'tv_stand', ...at(u, 0.02), y: y0, yaw: yaw + turn });
    top = Math.max(top, y + TV.h);
    reach = Math.max(reach, Math.abs(u) + TV.w / 2);
  }
  // Las antenas, en la de más arriba
  const highest = units.reduce((a, b) => (b.y > a.y ? b : a));
  if (rng.chance(0.6)) pieces.push({ piece: 'tv_antenna', ...highest, y: highest.y + TV.h });
  if (size >= 3) pieces.push({ piece: 'tv_cables', ...at(0, 0.02), y: y0, yaw });
  const depth = TV.d + 0.1;
  const mid = at(0, depth / 2);
  const along = reach * 2;
  const sideways = Math.abs(slot.nz) > Math.abs(slot.nx);
  return {
    id,
    units,
    pieces,
    solid: {
      x: mid.x,
      y: y0 + top / 2,
      z: mid.z,
      sx: sideways ? along : depth,
      sy: top,
      sz: sideways ? depth : along,
    },
  };
}
