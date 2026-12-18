import { SHORTCUTS, expressPlatform, parsePlatform } from '../gen/trains';
import type { KeyId, Network } from '../gen/types';
import type { MsgRef } from '../i18n';

/**
 * Apunte automático en el diario al conseguir una llave que abre un atajo (GDD: «el diario del
 * jugador registra códigos, notas y pistas automáticamente»). Sin él, el atajo solo se
 * descubriría por casualidad. Devuelve la nota como referencia al catálogo
 * (`journal.shortcut.card` / `journal.shortcut.level`, con `.title` y `.text`).
 */
export function shortcutNote(net: Network, key: KeyId): { id: string; ref: MsgRef } | null {
  if (key === 'card_blue') return { id: `shortcut:${key}`, ref: { key: 'journal.shortcut.card' } };
  const shortcut = SHORTCUTS.find((s) => s.key === key);
  if (!shortcut) return null;
  const station = net.stations.find((s) => s.id === net.startStation)!;
  const line = parsePlatform(expressPlatform(net)).line.slice(1).replace('-', '.');
  return {
    id: `shortcut:${key}`,
    ref: {
      key: 'journal.shortcut.level',
      params: { station: station.name, line, level: shortcut.level },
    },
  };
}
