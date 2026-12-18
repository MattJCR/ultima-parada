import type { WallSlot, WorldSpots } from '../gen/worldAnomalies';
import type { Box } from './stationGeometry';
import { clearOf, findWall, type ControlSite } from './controlSite';

/**
 * Dónde asoma el morro del tren de mantenimiento en la estación de cocheras: un tramo de pared de
 * su ancho, como una locomotora metida en su muelle. Sin Three.js.
 */
export type CabSite = ControlSite;

export const CAB_W = 2.3;
export const CAB_H = 2.45;
export const CAB_D = 0.3;

const SPEC = { width: CAB_W, from: 0.3, to: 2.3, preference: ['filler', 'hall', 'corridor'] };

export function placeCab(
  station: string,
  spots: WorldSpots,
  solids: readonly Box[],
  props: readonly Box[],
  fallback: () => readonly WallSlot[],
): { site: CabSite | null; solid: Box | null; spots: WorldSpots } {
  const seed = `cab:${station}`;
  // Si no cabe a todo lo ancho, el morro va más estrecho (lo encaja el dibujo)
  for (const width of [CAB_W, 1.7]) {
    const spec = { ...SPEC, width };
    const slot =
      findWall(seed, spots.wallSlots, solids, props, spec) ??
      findWall(seed, fallback(), solids, props, spec);
    if (!slot) continue;
    const { x, y = 0, z, nx, nz } = slot;
    return {
      site: { x, y, z, nx, nz, width },
      solid: {
        x: x + nx * (CAB_D / 2),
        y: y + CAB_H / 2,
        z: z + nz * (CAB_D / 2),
        sx: nx !== 0 ? CAB_D : width,
        sy: CAB_H,
        sz: nx !== 0 ? width : CAB_D,
      },
      spots: clearOf(spots, slot, 2.4),
    };
  }
  return { site: null, solid: null, spots };
}
