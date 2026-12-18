import type { PieceName, Placement } from './kitSpec';

/**
 * Dónde cabe una persona escondida (preparación para la fase 2: hoy no hay nada de qué esconderse).
 * Salen de las piezas colocadas: dentro de taquillas y cabinas, o debajo de camas y literas. Puro.
 */
export interface HideSpot {
  x: number;
  y: number;
  z: number;
  /** Hacia dónde mira la salida. */
  yaw: number;
  kind: 'locker' | 'stall' | 'bed';
}

const HIDES: Partial<Record<PieceName, HideSpot['kind']>> = {
  locker: 'locker',
  locker_bank: 'locker',
  stall: 'stall',
  bed: 'bed',
  bunk: 'bed',
};

export const hideSpotsOf = (pieces: readonly Placement[]): HideSpot[] =>
  pieces.flatMap((p) => {
    const kind = HIDES[p.piece];
    return kind ? [{ x: p.x, y: p.y, z: p.z, yaw: p.yaw, kind }] : [];
  });
