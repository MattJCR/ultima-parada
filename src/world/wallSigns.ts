/**
 * Señales de pared (GDD, «Señalética como herramienta»: «nombre de estación, nivel, línea y
 * salida»): un directorio en el vestíbulo hacia las salas con función y, en cada planta de andenes,
 * «SALIDA» hacia la escalera que sube. Función pura: elige una pared libre y calcula las flechas.
 */

import { BLUEPRINTS } from '../gen/blueprints';
import type { Arrow, SignLine, SignSpec } from '../gen/signs';
import type { StyleId } from '../gen/styles';
import type { WallSlot } from '../gen/worldAnomalies';

/** «Salida» como la rotula cada estilo, en el idioma de la estación. */
export const exitText = (style: StyleId): string => BLUEPRINTS[style].local.exit_room ?? 'SALIDA';

/** Altura del centro del panel sobre el suelo: queda por encima de las cabezas. */
export const WALL_SIGN_Y = 2.35;

export interface Spot {
  x: number;
  z: number;
  /** Planta (−1, 0, 1). */
  f: number;
}

export interface WallSignInput {
  stationId: string;
  /** Paredes lisas y libres de la estación (suelo en `y`). */
  slots: readonly WallSlot[];
  /** Planta de una pared a partir de la altura de su suelo. */
  floorOf(y: number): number;
  hall: Spot;
  /** Salas con función de juego presentes, con su rótulo. La salida va la primera. */
  rooms: readonly (Spot & { text: string })[];
  /** Un punto por andén. */
  platforms: readonly Spot[];
  /** Arranque de cada escalera que sube desde una planta. */
  stairs: readonly Spot[];
  /** Cómo se dice «salida» en esta estación. */
  exit: string;
  /** ¿Hay algo colgado o pegado en esa pared (carteles, relojes, planos…)? */
  taken(slot: WallSlot): boolean;
}

/**
 * Hacia dónde apunta la flecha para quien mira la señal. En otra planta, arriba o abajo; en la
 * misma, a un lado u otro, y recto (↑) solo si está casi enfrente.
 */
export function arrowTo(slot: WallSlot, from: number, target: Spot): Arrow {
  if (target.f !== from) return target.f > from ? 'up' : 'down';
  const dx = target.x - slot.x;
  const dz = target.z - slot.z;
  // Quien mira la señal mira hacia −n; su derecha es (nz, −nx)
  const right = dx * slot.nz - dz * slot.nx;
  const ahead = -(dx * slot.nx + dz * slot.nz);
  if (Math.abs(right) <= 1.5 && ahead > 0) return 'up';
  return right > 0 ? 'right' : 'left';
}

const nearest = <T>(list: readonly T[], score: (item: T) => number): T | undefined =>
  list.reduce<T | undefined>(
    (best, item) => (best === undefined || score(item) < score(best) ? item : best),
    undefined,
  );

export function planWallSigns(input: WallSignInput): { signs: SignSpec[]; used: WallSlot[] } {
  const signs: SignSpec[] = [];
  const used: WallSlot[] = [];
  const free = input.slots.filter((s) => !input.taken(s));

  /** La pared libre de la planta `f` más a mano de `near`, con preferencia por `category`. */
  const slotFor = (near: Spot, category: string): WallSlot | undefined => {
    const open = free.filter(
      (s) =>
        input.floorOf(s.y ?? 0) === near.f &&
        !used.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 4 && u.y === s.y),
    );
    const preferred = open.filter((s) => s.category === category);
    return nearest(preferred.length ? preferred : open, (s) =>
      Math.hypot(s.x - near.x, s.z - near.z),
    );
  };

  const hang = (id: string, slot: WallSlot, lines: SignLine[]): void => {
    used.push(slot);
    signs.push({
      id: `${input.stationId}:wall:${id}`,
      kind: 'wall',
      x: slot.x,
      y: (slot.y ?? 0) + WALL_SIGN_Y,
      z: slot.z,
      axis: slot.nx === 0 ? 'z' : 'x',
      normal: [slot.nx, slot.nz],
      lines,
    });
  };

  if (input.rooms.length) {
    const slot = slotFor(input.hall, 'hall');
    if (slot) {
      const f = input.floorOf(slot.y ?? 0);
      hang(
        'directory',
        slot,
        input.rooms.map((r) => ({ text: r.text, arrow: arrowTo(slot, f, r) })),
      );
    }
  }

  const floors = [...new Set(input.platforms.map((p) => p.f))].sort((a, b) => a - b);
  for (const f of floors) {
    const platform = input.platforms.find((p) => p.f === f) as Spot;
    // Al salir se va hacia el vestíbulo: la escalera de esta planta o, si es la suya, el propio
    const stair = nearest(
      input.stairs.filter((s) => s.f === f),
      (s) => Math.hypot(s.x - platform.x, s.z - platform.z),
    );
    const target = f === input.hall.f ? input.hall : stair;
    if (!target) continue;
    const slot = slotFor(platform, 'platform');
    if (!slot) continue;
    // La escalera sube: si ya se está a su pie, la flecha indica el lado
    hang(`exit:${f}`, slot, [{ text: input.exit, arrow: arrowTo(slot, f, target) }]);
  }
  return { signs, used };
}
