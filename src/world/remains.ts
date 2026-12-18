/**
 * Sangre, cuerpos y restos (petición del usuario): arriba, unas gotas que van a alguna parte; en el
 * fondo, cadáveres. Lo de pared va en los huecos libres; las manchas, por el suelo. Puro y
 * determinista (sale del id de la estación). Todos los cuerpos son de adultos.
 */
import { Random, hashString, subSeed } from '../core/prng';
import type { WallSlot } from '../gen/worldAnomalies';
import type { PieceName, Placement } from './kitSpec';
import type { Box } from './stationGeometry';

interface Shape {
  /** Volumen que se reserva y, si tiene `solid`, con el que se choca: ancho, fondo y centro. */
  w: number;
  d: number;
  z: number;
  /** Alto de la colisión; 0 = se pisa. */
  solid: number;
}

/** Los cuerpos y lo que ocupan, con la espalda en el plano de la pared. */
export const BODIES: Partial<Record<PieceName, Shape>> = {
  // Sentado: se choca con el tronco; las piernas, estiradas por delante, se pisan
  body_sitting: { w: 0.8, d: 0.5, z: 0.27, solid: 1 },
  skeleton: { w: 0.7, d: 0.45, z: 0.25, solid: 0.9 },
  // Tumbados a lo largo: bajos, se pasa por encima
  body_prone: { w: 1.9, d: 0.65, z: 0.42, solid: 0.26 },
  body_covered: { w: 1.85, d: 0.65, z: 0.48, solid: 0.26 },
  body_curled: { w: 1.4, d: 0.75, z: 0.45, solid: 0.36 },
  // Medio cuerpo y lo que ha ido arrastrando
  body_torso: { w: 2, d: 0.7, z: 0.42, solid: 0.26 },
};
const PARTS: readonly PieceName[] = ['severed_arm', 'severed_leg'];
/** En el fondo, además, una cabeza. */
const DEEP_PARTS: readonly PieceName[] = [...PARTS, 'severed_head'];
const ON_WALL: readonly PieceName[] = ['blood_wall', 'blood_hands'];

type Range = readonly [number, number];
interface Level {
  chance: number;
  bodies: Range;
  parts: Range;
  walls: Range;
  floor: Range;
  /** Qué cuerpos se dejan ver a esa profundidad. */
  who: readonly PieceName[];
  /** Qué miembros sueltos (por defecto, brazos y piernas). */
  limbs?: readonly PieceName[];
  /** Qué manchas de suelo. */
  stains: readonly PieceName[];
}

const BY_LEVEL: Record<number, Level> = {
  1: {
    chance: 0.2,
    bodies: [0, 0],
    parts: [0, 0],
    walls: [0, 0],
    floor: [1, 1],
    who: [],
    stains: ['blood_drips'],
  },
  2: {
    chance: 0.45,
    bodies: [0, 0],
    parts: [0, 0],
    walls: [0, 1],
    floor: [1, 2],
    who: [],
    stains: ['blood_drips', 'blood_pool'],
  },
  3: {
    chance: 0.75,
    bodies: [0, 1],
    parts: [0, 0],
    walls: [1, 2],
    floor: [1, 3],
    who: ['body_covered', 'body_curled'],
    stains: ['blood_drips', 'blood_pool', 'blood_drag'],
  },
  4: {
    chance: 0.9,
    bodies: [1, 2],
    parts: [0, 1],
    walls: [1, 2],
    floor: [2, 4],
    who: ['body_covered', 'body_prone', 'body_sitting', 'body_curled'],
    stains: ['blood_drips', 'blood_pool', 'blood_drag'],
  },
  5: {
    chance: 1,
    bodies: [2, 3],
    parts: [1, 2],
    walls: [2, 3],
    floor: [3, 5],
    who: ['body_sitting', 'body_prone', 'body_covered', 'body_curled', 'body_torso', 'skeleton'],
    limbs: DEEP_PARTS,
    stains: ['blood_pool', 'blood_drag', 'blood_drips'],
  },
};

/** Separación mínima entre dos cosas de pared, y entre dos manchas (m). */
const APART = 3;

export interface Remains {
  pieces: Placement[];
  /** Huecos de pared ocupados. */
  used: WallSlot[];
  /** Lo que no puede pisar nada más, y lo que colisiona. */
  reserved: Box[];
  solids: Box[];
}

export function planRemains(input: {
  stationId: string;
  level: number;
  /** Huecos de pared libres. */
  slots: readonly WallSlot[];
  /** Centros de celda libres, para las manchas. */
  floor: readonly { x: number; y: number; z: number }[];
  /** Lo ya colocado contra las paredes (teles): no se le arrima nada. */
  taken: readonly { x: number; y: number; z: number }[];
}): Remains {
  const out: Remains = { pieces: [], used: [], reserved: [], solids: [] };
  const spec = BY_LEVEL[input.level];
  const rng = new Random(subSeed(hashString(input.stationId), 'remains'));
  if (!spec || !rng.chance(spec.chance)) return out;

  const free = rng.shuffle([...input.slots]);
  const busy: { x: number; y: number; z: number }[] = [...input.taken];
  const clear = (x: number, y: number, z: number): boolean =>
    busy.every((b) => Math.abs(b.y - y) > 1 || Math.hypot(b.x - x, b.z - z) >= APART);

  const wall = (piece: PieceName, shape: Shape | null): void => {
    const slot = free.find((s) => clear(s.x, s.y ?? 0, s.z));
    if (!slot) return;
    const y = slot.y ?? 0;
    busy.push({ x: slot.x, y, z: slot.z });
    out.used.push(slot);
    const yaw = Math.atan2(slot.nx, slot.nz);
    // Los miembros, algo separados del muro y tirados de cualquier manera
    const loose = DEEP_PARTS.includes(piece);
    const off = loose ? rng.range(0.3, 0.55) : 0;
    out.pieces.push({
      piece,
      x: slot.x + slot.nx * off,
      y,
      z: slot.z + slot.nz * off,
      yaw: yaw + (loose ? rng.range(-0.8, 0.8) : 0),
    });
    if (!shape) return;
    const alongX = Math.abs(slot.nz) > Math.abs(slot.nx);
    const box = (height: number): Box => ({
      x: slot.x + slot.nx * shape.z,
      y: y + height / 2,
      z: slot.z + slot.nz * shape.z,
      sx: alongX ? shape.w : shape.d,
      sy: height,
      sz: alongX ? shape.d : shape.w,
    });
    out.reserved.push(box(Math.max(0.4, shape.solid)));
    if (shape.solid > 0) out.solids.push(box(shape.solid));
  };

  const bodies = spec.who.length ? rng.int(...spec.bodies) : 0;
  const who = rng.shuffle([...spec.who]);
  for (let i = 0; i < bodies; i++) {
    const piece = who[i % who.length]!;
    wall(piece, BODIES[piece]!);
  }
  for (let i = rng.int(...spec.parts); i > 0; i--) wall(rng.pick(spec.limbs ?? PARTS), null);
  for (let i = rng.int(...spec.walls); i > 0; i--) wall(rng.pick(ON_WALL), null);

  const ground = rng.shuffle([...input.floor]);
  const stained: { x: number; y: number; z: number }[] = [];
  for (let i = rng.int(...spec.floor); i > 0; i--) {
    const at = ground.find(
      (p) =>
        clear(p.x, p.y, p.z) &&
        stained.every((s) => Math.abs(s.y - p.y) > 1 || Math.hypot(s.x - p.x, s.z - p.z) >= APART),
    );
    if (!at) break;
    stained.push(at);
    out.pieces.push({
      piece: rng.pick(spec.stains),
      x: at.x,
      y: at.y,
      z: at.z,
      yaw: rng.range(0, Math.PI * 2),
    });
  }
  return out;
}
