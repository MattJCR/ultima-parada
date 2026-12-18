import { DOOR_DRIFT } from '../core/tension';
import type { Random } from '../core/prng';

/**
 * Puertas que se cierran solas (GDD, fases de tiempo: desde «Deterioro»). Puro: decide cuál y
 * cuándo; la cierra `systems/stationInteractions.ts`, con su sonido desde donde está.
 *
 * Nunca delante de los ojos ni encima de alguien: solo una puerta abierta, a la espalda o al lado,
 * lo bastante cerca para oírla. Se oye el golpe y, al darte la vuelta, está cerrada.
 */

export interface DriftDoor {
  id: string;
  /** Centro del hueco, a ras de suelo. */
  x: number;
  y: number;
  z: number;
  open: boolean;
  /** Hay alguien en el umbral. */
  blocked: boolean;
}

export interface DriftViewer {
  x: number;
  y: number;
  z: number;
  /** Hacia dónde mira, unitario en XZ. */
  fx: number;
  fz: number;
}

/** ¿Puede cerrarse sin que se vea y de modo que se oiga? */
export function canDrift(door: DriftDoor, viewer: DriftViewer): boolean {
  if (!door.open || door.blocked || Math.abs(door.y - viewer.y) > 2) return false;
  const dx = door.x - viewer.x;
  const dz = door.z - viewer.z;
  const d = Math.hypot(dx, dz);
  if (d < DOOR_DRIFT.near || d > DOOR_DRIFT.far) return false;
  return (dx * viewer.fx + dz * viewer.fz) / d < DOOR_DRIFT.seenDot;
}

export class DoorDrift {
  /** Segundos que le faltan a cada puerta abierta para cerrarse, contando solo cuando puede. */
  private readonly left = new Map<string, number>();
  private rest = 0;

  constructor(private readonly rng: Random) {}

  /** La puerta que se cierra en este paso, o `null`. `phase`: fase de la run (0..4). */
  update(
    dt: number,
    phase: number,
    viewer: DriftViewer,
    doors: readonly DriftDoor[],
  ): string | null {
    this.rest = Math.max(0, this.rest - dt);
    const wait = DOOR_DRIFT.wait[phase];
    for (const door of doors) {
      if (!door.open) {
        this.left.delete(door.id); // al volver a abrirla se sortea otra espera
        continue;
      }
      if (!wait || !canDrift(door, viewer)) continue;
      const remaining = (this.left.get(door.id) ?? this.rng.range(wait[0], wait[1])) - dt;
      this.left.set(door.id, remaining);
      if (remaining > 0 || this.rest > 0) continue;
      this.left.delete(door.id);
      this.rest = DOOR_DRIFT.rest;
      return door.id;
    }
    return null;
  }
}
