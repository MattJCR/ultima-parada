/**
 * Lo que se oye en las radios abandonadas. Cada emisión son varias frases pregrabadas con las voces
 * de la megafonía (`npm run audio:pa`); el nombre del jugador va en su propio trozo.
 */

import { getLang, tList, type Lang, type ListKey } from '../i18n';

export interface Broadcast {
  id: string;
  /** Voz que la lee (ver `VoiceRole` en `gen/announcements.ts`). */
  role: 'alt' | 'address';
  /** Desde qué nivel se puede oír. */
  from: number;
}

/** El trozo que se sustituye por el nombre del jugador (va en su propio clip de voz). */
const NAME = '{name}';

export const BROADCASTS: readonly Broadcast[] = [
  { id: 'good-night', role: 'alt', from: 1 },
  { id: 'numbers', role: 'alt', from: 1 },
  { id: 'bulletin', role: 'alt', from: 2 },
  { id: 'own-face', role: 'address', from: 3 },
  { id: 'bench', role: 'address', from: 4 },
  { id: 'wanted', role: 'alt', from: 4 },
];

/**
 * Las frases de una emisión en `lang`, con el nombre puesto. Las frases están en el catálogo
 * (`radio.<id>`): cada idioma trae las suyas, siempre en el mismo orden y con el nombre en su
 * propio trozo.
 */
export const broadcastLines = (b: Broadcast, name: string, lang: Lang = getLang()): string[] =>
  tList(`radio.${b.id}` as ListKey, undefined, lang).map((p) => (p === NAME ? `${name}.` : p));
