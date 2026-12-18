import { Random, hashString } from '../core/prng';
import type { PieceName, Placement } from './kitSpec';
import type { DoorLock } from './serviceDoor';
import type { Box, Vec3 } from './stationGeometry';

/**
 * Puertas de las salas: hojas que se abren hacia dentro, con su marco y su colisión. Puro (sin
 * Three.js): aquí se decide qué hojas lleva cada sala y dónde quedan cerradas y abiertas; las mueve
 * `systems/stationInteractions.ts` y las cierra `stationPhysics.ts`.
 *
 * - `glazed`: dos hojas con cristal esmerilado (salas de público).
 * - `plain`: dos hojas metálicas con mirilla (salas por las que pasa equipo).
 * - `service`: una hoja ancha con rejilla y un paño fijo al lado (aseos y cuartos de servicio).
 * - `counter`: la puertecilla baja que cierra el paso de un mostrador (la coloca el mobiliario).
 */
export type DoorKind = 'glazed' | 'plain' | 'service' | 'counter';

const GLAZED = new Set([
  'waiting_room',
  'cafe',
  'kiosk',
  'lost_property',
  'station_office',
  'infirmary',
  'police',
  'luggage',
  'exit_room',
  'control_room',
]);
const PLAIN = new Set([
  'cargo_dock',
  'generator',
  'substation',
  'workshop',
  'depot_panel',
  'depot_bay',
]);

export const doorKind = (room: string): Exclude<DoorKind, 'counter'> =>
  GLAZED.has(room) ? 'glazed' : PLAIN.has(room) ? 'plain' : 'service';

/** Alto de la hoja (el del hueco). */
export const LEAF_H = 2.3;
/** Grosor de la hoja cerrada a efectos de colisión. */
const LEAF_T = 0.06;
/** Del eje de la pared al plano de la hoja, hacia dentro de la sala. */
export const LEAF_PLANE = 0.105;
/** Del centro del hueco (1,4 m) a las bisagras. */
export const HINGE_AT = 0.655;
/** Ancho de la hoja sola de una puerta de servicio; el resto del hueco es paño fijo. */
export const SERVICE_LEAF = 1.045;
/** Lo que la hoja sobresale por detrás de la bisagra, para tapar la junta con la jamba. */
const HEEL = 0.04;

export interface DoorLeaf {
  /** Pieza del kit, con el origen en la bisagra y la hoja hacia +x. */
  piece: PieceName;
  /** Bisagra (a ras de suelo). */
  hinge: Vec3;
  width: number;
  /** Giro en Y de la pieza cerrada y abierta (rad); distan un cuarto de vuelta. */
  closedYaw: number;
  openYaw: number;
}

export interface RoomDoor {
  /** Con cerradura: la puerta de servicio (`serviceDoor.ts`). */
  lock?: DoorLock;
  /** `door:<índice del módulo>`: único en la estación. */
  id: string;
  room: string;
  kind: DoorKind;
  /** Centro del hueco en el eje de la pared, a ras de suelo. */
  center: Vec3;
  /** Hacia fuera de la sala (unitario en XZ). */
  out: { x: number; z: number };
  leaves: DoorLeaf[];
  /** Del centro al plano de la hoja cerrada, hacia dentro (m). */
  plane: number;
  /** Medio ancho del hueco (m) y altura a la que se apunta. */
  halfWidth: number;
  aimY: number;
  /** Colisión con la puerta cerrada y abierta. */
  closed: Box[];
  open: Box[];
}

export interface DoorParts {
  door: RoomDoor;
  /** Marco (siempre) y, en las de servicio, el paño fijo. */
  pieces: Placement[];
  /** Colisión permanente (el paño fijo). */
  solids: Box[];
}

/** Giro en Y que lleva el +x local de una pieza a la dirección `(x, z)`. */
export const yawTo = (x: number, z: number): number => Math.atan2(-z, x);

export function casingPiece(center: Vec3, out: { x: number; z: number }): Placement {
  return { piece: 'door_casing', ...center, yaw: Math.atan2(out.x, out.z) };
}

/** `center`: centro del hueco en el eje de la pared; `out`: hacia fuera de la sala. */
export function roomDoor(
  id: string,
  seed: string,
  room: string,
  center: Vec3,
  out: { x: number; z: number },
): DoorParts {
  const kind = doorKind(room);
  const y = center.y ?? 0;
  /** A lo largo de la pared y hacia dentro de la sala. */
  const a = { x: out.z !== 0 ? 1 : 0, z: out.z !== 0 ? 0 : 1 };
  const n = { x: -out.x, z: -out.z };
  const point = (along: number, depth: number): Vec3 => ({
    x: center.x + a.x * along + n.x * depth,
    y,
    z: center.z + a.z * along + n.z * depth,
  });
  /** Caja entre `from` y `to` a lo largo, centrada en `depth` y de `thick` de fondo. */
  const box = (from: number, to: number, depth: number, thick: number): Box => {
    const mid = point((from + to) / 2, depth);
    const length = Math.abs(to - from);
    return {
      x: mid.x,
      y: y + LEAF_H / 2,
      z: mid.z,
      sx: a.x !== 0 ? length : thick,
      sy: LEAF_H,
      sz: a.x !== 0 ? thick : length,
    };
  };

  const closed: Box[] = [];
  const open: Box[] = [];
  /** Hoja con la bisagra en el lado `s` (±1). */
  const leaf = (piece: PieceName, s: number, width: number): DoorLeaf => {
    closed.push(box(s * HINGE_AT, s * (HINGE_AT - width), LEAF_PLANE, LEAF_T));
    const from = point(s * HINGE_AT, LEAF_PLANE);
    const to = point(s * HINGE_AT, LEAF_PLANE + width);
    open.push({
      x: (from.x + to.x) / 2,
      y: y + LEAF_H / 2,
      z: (from.z + to.z) / 2,
      sx: a.x !== 0 ? LEAF_T : width,
      sy: LEAF_H,
      sz: a.x !== 0 ? width : LEAF_T,
    });
    return {
      piece,
      hinge: point(s * HINGE_AT, LEAF_PLANE),
      width,
      closedYaw: yawTo(-s * a.x, -s * a.z),
      openYaw: yawTo(n.x, n.z),
    };
  };

  const pieces: Placement[] = [casingPiece(center, out)];
  const solids: Box[] = [];
  let leaves: DoorLeaf[];
  if (kind === 'service') {
    const s = new Random(hashString(seed)).chance(0.5) ? 1 : -1;
    leaves = [leaf('door_service', s, SERVICE_LEAF)];
    // El paño fijo, desde donde cierra la hoja hasta la otra jamba
    const latch = s * (HINGE_AT - SERVICE_LEAF);
    const fixed = point(-s * HINGE_AT, LEAF_PLANE);
    pieces.push({ piece: 'door_side', ...fixed, yaw: yawTo(s * a.x, s * a.z) });
    solids.push(box(latch, -s * (HINGE_AT + HEEL), LEAF_PLANE, LEAF_T));
  } else {
    const piece: PieceName = kind === 'glazed' ? 'door_glazed' : 'door_plain';
    leaves = [leaf(piece, -1, HINGE_AT), leaf(piece, 1, HINGE_AT)];
  }

  const door: RoomDoor = {
    id,
    room,
    kind,
    center,
    out,
    leaves,
    plane: LEAF_PLANE,
    halfWidth: 0.7,
    aimY: 1.1,
    closed,
    open,
  };
  return { door, pieces, solids };
}
