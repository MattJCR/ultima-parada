/**
 * Dónde cuelga un cartel, una foto o un cuadro: como mucho uno por estación, en una pared libre.
 * Puro y determinista (sale del id de la estación).
 */
import { Random, hashString, subSeed } from '../core/prng';
import { EXHIBITS, type Exhibit, type ExhibitShape } from '../gen/exhibits';
import type { WallSlot } from '../gen/worldAnomalies';

/** Probabilidad por nivel. */
const CHANCE = [0, 0.35, 0.45, 0.55, 0.65, 0.75];

/** Tamaño de la imagen colgada (m) y altura de su centro. */
export const EXHIBIT_SIZE: Record<ExhibitShape, { w: number; h: number }> = {
  poster: { w: 0.5, h: 0.69 },
  photo: { w: 0.36, h: 0.3 },
  painting: { w: 0.72, h: 0.54 },
};
export const EXHIBIT_HEIGHT = 1.55;

export interface ExhibitSite {
  entry: Exhibit;
  /** Centro de la imagen, pegado a la pared, y hacia dónde mira. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Cuánto está torcido (radianes). */
  tilt: number;
  slot: WallSlot;
}

export function planExhibit(
  slots: readonly WallSlot[],
  stationId: string,
  level: number,
): ExhibitSite | null {
  const rng = new Random(subSeed(hashString(stationId), 'exhibit'));
  const entries = EXHIBITS.filter((e) => e.level === level);
  if (!rng.chance(CHANCE[level] ?? 0) || !slots.length || !entries.length) return null;
  const slot = rng.pick(slots);
  return {
    entry: rng.pick(entries),
    x: slot.x,
    y: (slot.y ?? 0) + EXHIBIT_HEIGHT,
    z: slot.z,
    yaw: Math.atan2(slot.nx, slot.nz),
    tilt: rng.range(-0.05, 0.05),
    slot,
  };
}
