/**
 * Dónde hay una radio: como mucho una por estación, sobre su banqueta contra una pared libre.
 * Puro y determinista (sale del id de la estación).
 */
import { Random, hashString, subSeed } from '../core/prng';
import type { WallSlot } from '../gen/worldAnomalies';
import type { Box } from './stationGeometry';

/** Probabilidad por nivel. */
const CHANCE = [0, 0.15, 0.3, 0.5, 0.7, 0.85];

export interface RadioSite {
  /** Origen de la pieza (suelo, contra la pared) y hacia dónde mira. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** De dónde sale la voz. */
  speaker: { x: number; y: number; z: number };
  solid: Box;
  slot: WallSlot;
}

export function planRadio(
  slots: readonly WallSlot[],
  stationId: string,
  level: number,
  /** La estación de un programa de radio: la hay sí o sí (`gen/programmes.ts`). */
  force = false,
): RadioSite | null {
  const rng = new Random(subSeed(hashString(stationId), 'radio'));
  // La tirada se hace siempre, para no cambiar lo que se sortea después
  const lucky = rng.chance(CHANCE[level] ?? 0);
  if ((!lucky && !force) || !slots.length) return null;
  const slot = rng.pick(slots);
  const y = slot.y ?? 0;
  const out = (d: number): { x: number; z: number } => ({
    x: slot.x + slot.nx * d,
    z: slot.z + slot.nz * d,
  });
  const along = Math.abs(slot.nz) > Math.abs(slot.nx);
  return {
    ...out(0.02),
    y,
    yaw: Math.atan2(slot.nx, slot.nz) + rng.range(-0.15, 0.15),
    speaker: { ...out(0.32), y: y + 0.62 },
    solid: {
      ...out(0.23),
      y: y + 0.38,
      sx: along ? 0.5 : 0.42,
      sy: 0.76,
      sz: along ? 0.42 : 0.5,
    },
    slot,
  };
}
