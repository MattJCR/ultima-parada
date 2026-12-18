import type { Edge, ItemId, KeyId, KeyPlacement, Network, RunState, SaveData } from '../gen/types';
import { countItem, hasKey } from './inventory';

/**
 * Reglas de acceso del juego, sin nada de 3D: qué hace falta para recoger una llave y para
 * bajar por un enlace vertical cerrado. Las usa la interacción y las pruebas (un bot juega la
 * cadena entera con estas mismas funciones).
 */

export const KEY_LABEL: Record<KeyId, string> = {
  card_blue: 'tarjeta azul',
  lever_l2: 'palanca maestra de la Línea 2',
  pass_l4: 'pase de la Línea 4',
  card_red: 'tarjeta roja',
};

export const ITEM_LABEL: Record<ItemId, string> = {
  fuse: 'fusible',
  battery: 'pila',
  flare: 'bengala',
  crank: 'manivela',
  locker_key: 'llave de taquilla',
};

export type Access =
  | { ok: true; /** Objetos que se gastan al usarlo. */ consumes?: { item: ItemId; count: number } }
  | { ok: false; message: string };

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
        : { ok: false, message: `La puerta está cerrada: hace falta la ${KEY_LABEL[req.key]}` };
    case 'consumable': {
      const have = countItem(run, req.item);
      return have >= req.count
        ? { ok: true, consumes: { item: req.item, count: req.count } }
        : {
            ok: false,
            message: `Sin energía: ${have}/${req.count} ${ITEM_LABEL[req.item]}s colocados`,
          };
    }
    case 'puzzle':
      return run.solved.includes(req.puzzle)
        ? { ok: true }
        : { ok: false, message: 'El cuadro de mandos sigue desalineado' };
  }
}

/** ¿Puede el jugador bajar por este enlace vertical? Mira el candado de la conexión. */
export function checkDescend(edge: Edge, net: Network, save: SaveData): Access {
  if (!edge.lock) return { ok: true };
  const lock = net.locks.find((l) => l.id === edge.lock);
  if (!lock) return { ok: false, message: 'Cerrado' };
  return hasKey(save, lock.key)
    ? { ok: true }
    : { ok: false, message: `Cerrado: hace falta la ${KEY_LABEL[lock.key]}` };
}

/** Conexión vertical de `from` a `to` (cada paso de nivel comparte candado, así que da igual cuál). */
export function verticalEdge(net: Network, from: string, to: string): Edge | undefined {
  return net.edges.find((e) => e.line === undefined && e.from === from && e.to === to);
}
