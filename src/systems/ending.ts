import { clamp } from '../core/math';
import type { SaveData } from '../gen/types';
import { LORE, TRAIN_LORE } from '../gen/lore';

/**
 * La salida (GDD: «Salida encontrada: final del juego»). Sin cinemática: la pantalla se va a negro,
 * se oye la puerta y unos pasos que suben, y después el resumen. Lo último que suena es un tren,
 * debajo: el GDD deja abierto si es la salida de verdad. Puro (sin Three.js ni DOM).
 */
export const ENDING_SECONDS = 9;

export interface EndingCue {
  at: number;
  sound:
    'gate-release' | 'room-door-open' | 'footstep-concrete' | 'room-door-close' | 'distant-train';
  volume: number;
}

export const ENDING_CUES: readonly EndingCue[] = [
  { at: 0.1, sound: 'gate-release', volume: 0.9 },
  { at: 0.7, sound: 'room-door-open', volume: 1 },
  // Los escalones: cada vez más lejos de la estación
  ...[0.9, 0.8, 0.68, 0.56, 0.44, 0.32].map((volume, i): EndingCue => ({
    at: 2 + i * 0.62,
    sound: 'footstep-concrete',
    volume,
  })),
  { at: 6, sound: 'room-door-close', volume: 0.55 },
  { at: 6.8, sound: 'distant-train', volume: 0.5 },
];

/** Los sonidos que tocan al pasar de `before` a `after` segundos de final. */
export const endingCuesBetween = (before: number, after: number): EndingCue[] =>
  ENDING_CUES.filter((c) => c.at > before && c.at <= after);

/** Fundido a negro (0 = se ve, 1 = negro). */
export const endingFade = (t: number): number => clamp((t - 0.6) / 2, 0, 1);

/** Lo que se lee al final: el desenlace y el recuento de la partida. */
export function endingText(save: SaveData, run: number, stations: number): string[] {
  const lore = new Set([...LORE, ...TRAIN_LORE].map((l) => l.id));
  const found = new Set(save.journal.filter((e) => lore.has(e.id)).map((e) => e.id)).size;
  const visited = Math.min(save.discoveredStations.length, stations);
  return [
    'Has subido los escalones. Arriba es de noche y no hay nadie.',
    'Bajo tus pies, muy lejos, llega un tren.',
    run === 1
      ? 'Has despertado una sola vez en el banco.'
      : `Has despertado ${run} veces en el banco.`,
    `Notas y objetos: ${found} de ${lore.size}`,
    `Estaciones visitadas: ${visited} de ${stations}`,
  ];
}
