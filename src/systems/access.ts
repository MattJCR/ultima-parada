import type { Edge, ItemId, KeyId, KeyPlacement, Network, RunState, SaveData } from '../gen/types';
import { t, td, type MsgRef, type TextKey } from '../i18n';
import { countItem, hasKey } from './inventory';

/**
 * Reglas de acceso del juego, sin nada de 3D: qué hace falta para recoger una llave y para
 * bajar por un enlace vertical cerrado. Las usa la interacción y las pruebas (un bot juega la
 * cadena entera con estas mismas funciones).
 */

/** Un objeto cuyas propiedades se leen del catálogo en el idioma vigente (`prefix.<clave>`). */
function labels<K extends string>(ids: readonly K[], text: (id: K) => string): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const id of ids) Object.defineProperty(out, id, { enumerable: true, get: () => text(id) });
  return out;
}

const KEY_IDS: readonly KeyId[] = ['card_blue', 'lever_l2', 'pass_l4', 'card_red'];
const ITEM_IDS: readonly ItemId[] = ['fuse', 'battery', 'flare', 'crank', 'locker_key'];

/** Nombre de cada tarjeta, pase o palanca («tarjeta azul»). */
export const KEY_LABEL: Record<KeyId, string> = labels(KEY_IDS, (k) => td(`key.${k}`));
/** Lo mismo con artículo, para las frases («la tarjeta azul»). */
export const KEY_THE: Record<KeyId, string> = labels(KEY_IDS, (k) => td(`key.${k}.the`));
export const ITEM_LABEL: Record<ItemId, string> = labels(ITEM_IDS, (i) => td(`item.${i}.name`));
/** El nombre de un objeto en el idioma vigente («pila»). */
export const itemName = (item: ItemId): string => td(`item.${item}.name`);
/** El plural del nombre de un objeto («fusibles»). */
export const ITEM_PLURAL: Record<ItemId, string> = labels(ITEM_IDS, (i) => td(`item.${i}.plural`));

export type Access =
  | { ok: true; /** Objetos que se gastan al usarlo. */ consumes?: { item: ItemId; count: number } }
  /** `message` para el aviso; `ref` para apuntarlo en el diario sin fijar el idioma. */
  | { ok: false; message: string; ref: MsgRef };

/** Un rechazo: el texto de ahora y la referencia al catálogo. */
function refuse(key: TextKey, params?: MsgRef['params']): Access {
  return { ok: false, message: t(key, params), ref: { key, params } };
}

/** «la tarjeta azul» como referencia al catálogo. */
export const keyRef = (key: KeyId): MsgRef => ({ key: `key.${key}.the` });

/**
 * ¿Puede el jugador coger esta llave? Mira el requisito de la sala donde está.
 * Los puzles resueltos de la run están en `run.solved`.
 */
export function checkKeyPickup(placement: KeyPlacement, save: SaveData, run: RunState): Access {
  const req = placement.requires;
  if (!req) return { ok: true };
  switch (req.type) {
    case 'key':
      return hasKey(save, req.key)
        ? { ok: true }
        : refuse('access.doorNeeds', { key: keyRef(req.key) });
    case 'consumable': {
      const have = countItem(run, req.item);
      return have >= req.count
        ? { ok: true, consumes: { item: req.item, count: req.count } }
        : refuse('access.noPower', {
            have,
            count: req.count,
            items: { key: `item.${req.item}.plural` },
          });
    }
    case 'puzzle':
      return run.solved.includes(req.puzzle) ? { ok: true } : refuse('access.panelMisaligned');
  }
}

/** ¿Puede el jugador bajar por este enlace vertical? Mira el candado de la conexión. */
export function checkDescend(edge: Edge, net: Network, save: SaveData): Access {
  if (!edge.lock) return { ok: true };
  const lock = net.locks.find((l) => l.id === edge.lock);
  if (!lock) return refuse('access.closed');
  return hasKey(save, lock.key)
    ? { ok: true }
    : refuse('access.closedNeeds', { key: keyRef(lock.key) });
}

/** Conexión vertical de `from` a `to` (cada paso de nivel comparte candado, así que da igual cuál). */
export function verticalEdge(net: Network, from: string, to: string): Edge | undefined {
  return net.edges.find((e) => e.line === undefined && e.from === from && e.to === to);
}
