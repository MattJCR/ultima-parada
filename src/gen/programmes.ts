/**
 * Los programas largos: uno por nivel, en radio o en televisión, de unos dos o tres minutos. Se
 * oyen enteros quedándose cerca (cuesta reloj) y al terminar dejan en el diario la grabación y algo
 * útil para jugar (ver `docs/ENGANCHE.md`, tareas E y G). Puro: qué dice cada uno, con qué voz, qué
 * enseña la tele en cada línea y en qué estación suena. El texto está en `i18n/*\/programmes.ts`.
 */

import { getLang, tList, type Lang, type ListKey } from '../i18n';
import type { TvPicture } from '../systems/tvs';
import type { Network, StationId } from './types';

export type ProgrammeLevel = 1 | 2 | 3 | 4 | 5;

/** Quién habla: cada idioma pone su voz (`requiredClips` en `gen/announcements.ts`). */
export type ProgrammeVoice = 'woman' | 'man' | 'other';

/** Lo que enseña la tele mientras se dice una línea; un número es el rótulo `cards[n]`. */
export type ProgrammeCue = TvPicture | 'static' | number;

export interface Programme {
  level: ProgrammeLevel;
  medium: 'radio' | 'tv';
  voice: ProgrammeVoice;
  /** Líneas que dice otra voz (índices). */
  others?: readonly number[];
  /** Solo en televisión: una por línea. */
  cues?: readonly ProgrammeCue[];
  /** Lo que se averigua cambia en cada run, así que se puede volver a escuchar. */
  repeats: boolean;
}

/** El trozo que se sustituye por el nombre del jugador (va en su propio clip). */
export const PROGRAMME_NAME = '{name}';

export const PROGRAMMES: Record<ProgrammeLevel, Programme> = {
  1: { level: 1, medium: 'radio', voice: 'man', repeats: true },
  2: {
    level: 2,
    medium: 'tv',
    voice: 'man',
    // El trabajador de noche al que entrevistan
    others: [12, 13, 14],
    repeats: false,
    cues: [
      0,
      'tunnel',
      'crowd',
      'platform',
      'crowd',
      'tunnel',
      'platform',
      'glass',
      'tunnel',
      1,
      'platform',
      'platform',
      'sleeper',
      'sleeper',
      'close',
      'static',
      2,
      'crowd',
      'sleeper',
      'close',
      'platform',
      'static',
      'static',
    ],
  },
  3: { level: 3, medium: 'radio', voice: 'woman', repeats: true },
  4: {
    level: 4,
    medium: 'tv',
    voice: 'man',
    // Lo que se cuela en la cinta
    others: [14, 15, 16, 17, 18, 19],
    repeats: false,
    cues: [
      0,
      'platform',
      'platform',
      'tunnel',
      'tunnel',
      1,
      'tunnel',
      'crowd',
      'crowd',
      'crowd',
      'sleeper',
      'sleeper',
      'crowd',
      'sleeper',
      'static',
      'close',
      'glass',
      'glass',
      'smile',
      'scream',
      2,
      'platform',
      'platform',
      'tunnel',
      'sleeper',
      'platform',
    ],
  },
  5: { level: 5, medium: 'radio', voice: 'man', repeats: false },
};

export const PROGRAMME_LEVELS: readonly ProgrammeLevel[] = [1, 2, 3, 4, 5];

export const voiceAt = (p: Programme, line: number): ProgrammeVoice =>
  p.others?.includes(line) ? 'other' : p.voice;

/** Las líneas en `lang`, con el nombre puesto (en su propio trozo, como en las radios). */
export const programmeLines = (
  level: ProgrammeLevel,
  name: string,
  lang: Lang = getLang(),
): string[] =>
  tList(`programme.${level}.lines` as ListKey, undefined, lang).map((line, i) => {
    if (line !== PROGRAMME_NAME) return line;
    // La voz que se cuela lo alarga: es otro clip, no el de las radios
    return voiceAt(PROGRAMMES[level], i) === 'other' ? `${name}…` : `${name}.`;
  });

/**
 * La estación en la que suena el programa de cada nivel, donde seguro que hay aparato. Del -2 al -5
 * es la ancla, a la que se llega bajando; en el -1, la primera parada junto a la del despertar (en
 * la del despertar no hay nada de esto).
 */
export function programmeStation(net: Network, level: ProgrammeLevel): StationId {
  if (level > 1) {
    const anchor = net.stations.find((s) => s.level === level && s.anchor);
    if (anchor) return anchor.id;
  }
  const start = net.startStation;
  for (const line of net.lines) {
    const at = line.stops.indexOf(start);
    if (at >= 0) return line.stops[at + 1] ?? line.stops[at - 1]!;
  }
  return net.stations.find((s) => s.level === level && s.id !== start)!.id;
}

/** El nivel cuyo programa suena en esta estación, o `null`. */
export function programmeAt(net: Network, station: StationId): ProgrammeLevel | null {
  return PROGRAMME_LEVELS.find((l) => programmeStation(net, l) === station) ?? null;
}
