import type { ItemId, KeyId, RunState, SaveData } from '../gen/types';
import { td } from '../i18n';

/**
 * Inventario normal (por run) y llavero (persistente). GDD, "Inventario": 6 casillas para
 * consumibles y llaves de un uso; las tarjetas y pases van a un llavero aparte sin límite y
 * sobreviven a las runs.
 */

export const INVENTORY_SLOTS = 6;

export interface ItemInfo {
  label: string;
  description: string;
  usable: boolean;
}

const USABLE = new Set(['battery', 'flare']);
const ITEM_IDS = ['battery', 'flare', 'fuse', 'crank', 'locker_key', 'unknown'];

/** Cómo se ve cada objeto en la pantalla de inventario; el que no tenga entrada es `unknown`. */
export function itemInfo(id: string): ItemInfo {
  const known = ITEM_IDS.includes(id) ? id : 'unknown';
  return {
    label: td(`item.${known}.label`),
    description: td(`item.${known}.description`),
    usable: USABLE.has(known),
  };
}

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
