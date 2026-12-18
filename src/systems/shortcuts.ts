import { SHORTCUTS, expressPlatform, parsePlatform } from '../gen/trains';
import type { KeyId, Network } from '../gen/types';

/**
 * Apunte automático en el diario al conseguir una llave que abre un atajo (GDD: «el diario del
 * jugador registra códigos, notas y pistas automáticamente»). Sin él, el atajo solo se
 * descubriría por casualidad.
 */
export function shortcutNote(
  net: Network,
  key: KeyId,
): { id: string; title: string; text: string } | null {
  if (key === 'card_blue')
    return {
      id: `shortcut:${key}`,
      title: 'La tarjeta azul',
      text:
        'Es de mantenimiento. Además de la sala de agujas, abre las puertas de servicio con el ' +
        'rótulo SERVICIO de cualquier estación: atajos que ahorran rodeos.',
    };
  const shortcut = SHORTCUTS.find((s) => s.key === key);
  if (!shortcut) return null;
  const station = net.stations.find((s) => s.id === net.startStation)!;
  const line = parsePlatform(expressPlatform(net)).line.slice(1).replace('-', '.');
  return {
    id: `shortcut:${key}`,
    title: `Atajo al Nivel -${shortcut.level}`,
    text:
      `Algo ha cambiado en las vías. En ${station.name}, andén de la Línea ${line}, ` +
      `algunos trenes bajan ahora directos al Nivel -${shortcut.level}.\n` +
      `Se distinguen por el rótulo rojo del costado: DIRECTO -${shortcut.level}.`,
  };
}
