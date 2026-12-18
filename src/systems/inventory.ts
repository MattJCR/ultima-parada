import type { ItemId, KeyId, RunState, SaveData } from '../gen/types';

/**
 * Inventario normal (por run) y llavero (persistente). GDD, "Inventario": 6 casillas para
 * consumibles y llaves de un uso; las tarjetas y pases van a un llavero aparte sin límite y
 * sobreviven a las runs.
 */

export const INVENTORY_SLOTS = 6;

/** Cómo se ve cada objeto en la pantalla de inventario. `unknown` cubre lo que no tenga entrada. */
export const ITEM_INFO: Record<string, { label: string; description: string; usable: boolean }> = {
  battery: {
    label: 'Pila',
    description: 'Recarga la linterna. Gasta unos minutos de luz que no tienes de sobra.',
    usable: true,
  },
  flare: {
    label: 'Bengala',
    description: 'Arde un minuto en el suelo y alumbra de verdad. No hay muchas.',
    usable: true,
  },
  fuse: {
    label: 'Fusible',
    description: 'Un fusible de cerámica. Algún cuadro eléctrico lo echará en falta.',
    usable: false,
  },
  crank: {
    label: 'Manivela',
    description: 'Una manivela de maniobra. Falta en algún cuadro de mandos de este nivel.',
    usable: false,
  },
  locker_key: {
    label: 'Llave de taquilla',
    description: 'Una llave pequeña con una chapa numerada. Abre una sola taquilla, y solo hoy.',
    usable: false,
  },
  unknown: { label: '???', description: 'No sabes qué es.', usable: false },
};

export function countItem(run: RunState, item: ItemId): number {
  return run.inventory.filter((i) => i === item).length;
}

/** Guarda un objeto en una casilla libre. `false` si el inventario está lleno. */
export function addItem(run: RunState, item: ItemId): boolean {
  if (run.inventory.length >= INVENTORY_SLOTS) return false;
  run.inventory.push(item);
  return true;
}

/** Gasta `count` unidades. No hace nada y devuelve `false` si no hay suficientes. */
export function removeItems(run: RunState, item: ItemId, count: number): boolean {
  if (countItem(run, item) < count) return false;
  let left = count;
  run.inventory = run.inventory.filter((i) => i !== item || left-- <= 0);
  return true;
}

const keyEntry = (key: KeyId): string => `key:${key}`;

export function hasKey(save: SaveData, key: KeyId): boolean {
  return save.persistentUnlocks.includes(keyEntry(key));
}

/** Añade una tarjeta/pase al llavero. Es persistente: el que llama debe guardar la partida. */
export function grantKey(save: SaveData, key: KeyId): void {
  if (!hasKey(save, key)) save.persistentUnlocks.push(keyEntry(key));
}
