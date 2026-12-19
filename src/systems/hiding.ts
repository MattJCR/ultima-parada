import type { HideSpot } from '../world/hideSpots';

/**
 * Meterse en un escondite (`world/hideSpots.ts`): adónde se apunta, desde dónde se mira una vez
 * dentro y dónde se plantaría quien se asomara. Solo geometría, para poder probarlo.
 */

interface Vec {
  x: number;
  y: number;
  z: number;
}

export interface HidePose {
  /** Donde se apunta para meterse. */
  aim: Vec;
  /** Los ojos, ya dentro. */
  eyes: Vec;
  /** Hacia dónde se mira desde dentro (yaw del jugador). */
  yaw: number;
  /** Delante de la salida. */
  front: Vec;
}

/** Distancias desde el origen de la pieza hacia su frente, y alturas (m). */
const POSES: Record<
  HideSpot['kind'],
  { aim: [number, number]; eyes: [number, number]; front: number }
> = {
  // De pie dentro de la taquilla. Los ojos, a ras de la puerta: la rejilla la pone la interfaz y
  // así la hoja, si está cerrada, no tapa lo de fuera
  locker: { aim: [0.45, 1.1], eyes: [0.48, 1.5], front: 2.1 },
  // Sentado en el aseo, pegado a la rendija de la puerta (lo mismo)
  stall: { aim: [0.75, 0.9], eyes: [1.06, 1.15], front: 2.7 },
  // Debajo del colchón, mirando hacia los pies
  bed: { aim: [1.3, 0.45], eyes: [0.9, 0.22], front: 2.8 },
  // Debajo de la litera de abajo, mirando hacia fuera
  bunk: { aim: [0.6, 0.35], eyes: [0.42, 0.18], front: 2.1 },
};

export function hidePose(spot: HideSpot): HidePose {
  const fx = Math.sin(spot.yaw);
  const fz = Math.cos(spot.yaw);
  const pose = POSES[spot.kind];
  const at = (out: number, up: number): Vec => ({
    x: spot.x + fx * out,
    y: spot.y + up,
    z: spot.z + fz * out,
  });
  return {
    aim: at(...pose.aim),
    eyes: at(...pose.eyes),
    // El jugador mira hacia (-sin, -cos): para mirar al frente de la pieza, media vuelta más
    yaw: spot.yaw + Math.PI,
    front: at(pose.front, 0),
  };
}

/** ¿Está el jugador (a la altura de sus pies) delante del escondite, no al otro lado del muro? */
export function canReach(spot: HideSpot, player: Vec): boolean {
  const [fx, fz] = [Math.sin(spot.yaw), Math.cos(spot.yaw)];
  const [dx, dz] = [player.x - spot.x, player.z - spot.z];
  const out = dx * fx + dz * fz;
  const aside = Math.abs(dx * fz - dz * fx);
  return out > 0.3 && aside < 1.6 && Math.abs(player.y - spot.y) < 1.2;
}

/** A menos de esto de los ojos (m) quien se asoma no dejaría ver nada. */
const TOO_CLOSE = 1.4;

/**
 * El punto del suelo de `standing` más cercano a `front` en su planta, sin echarse encima de
 * `eyes`; `front` si no hay ninguno.
 */
export function standingNear(
  front: Vec,
  standing: readonly { x: number; y?: number; z: number }[],
  eyes: Vec,
): Vec {
  let best: Vec = front;
  let distance = 2.5;
  for (const s of standing) {
    const y = s.y ?? 0;
    const d = Math.hypot(s.x - front.x, s.z - front.z);
    const near = Math.hypot(s.x - eyes.x, s.z - eyes.z) < TOO_CLOSE;
    if (Math.abs(y - front.y) < 1 && d < distance && !near) {
      distance = d;
      best = { x: s.x, y, z: s.z };
    }
  }
  return best;
}
