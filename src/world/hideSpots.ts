import type { PieceName, Placement } from './kitSpec';

/**
 * Dónde cabe una persona escondida (`systems/hiding.ts`). Salen de las piezas colocadas: dentro de
 * taquillas y cabinas, o debajo de camas y literas (los bloques de taquillas son demasiado
 * pequeños). Puro.
 */
export interface HideSpot {
  x: number;
  y: number;
  z: number;
  /** Hacia dónde mira la salida. */
  yaw: number;
  kind: 'locker' | 'stall' | 'bed' | 'bunk';
}

const HIDES: Partial<Record<PieceName, HideSpot['kind']>> = {
  locker: 'locker',
  stall: 'stall',
  bed: 'bed',
  bunk: 'bunk',
};

/** La puerta, cerrada, de una taquilla alta que no es la del candado (la bisagra, a un lado). */
export function lockerDoor(p: Placement): Placement {
  const [cos, sin] = [Math.cos(p.yaw), Math.sin(p.yaw)];
  const [lx, lz] = [-0.435, 0.445];
  return {
    piece: 'locker_door',
    x: p.x + lx * cos + lz * sin,
    y: p.y,
    z: p.z - lx * sin + lz * cos,
    yaw: p.yaw,
  };
}

export const hideSpotsOf = (pieces: readonly Placement[]): HideSpot[] =>
  pieces.flatMap((p) => {
    const kind = HIDES[p.piece];
    return kind ? [{ x: p.x, y: p.y, z: p.z, yaw: p.yaw, kind }] : [];
  });
