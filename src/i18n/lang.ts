/**
 * Idiomas del juego. El español es el idioma fuente; los demás son los que ya hablan las
 * estaciones (megafonía, `gen/announcements.ts`). Un idioma está *disponible* para el jugador
 * cuando tiene catálogo en `i18n/catalogs.ts`.
 */

export type Lang = 'en' | 'en-gb' | 'es' | 'ja' | 'ru';
export const LANGS: readonly Lang[] = ['en', 'en-gb', 'es', 'ja', 'ru'];
export const SOURCE_LANG: Lang = 'es';

/** Cómo se llama cada idioma en su propio idioma (lo que se ve en el selector de Opciones). */
export const LANG_NAMES: Readonly<Record<Lang, string>> = {
  en: 'English (US)',
  'en-gb': 'English (UK)',
  es: 'Español',
  ja: '日本語',
  ru: 'Русский',
};

/** Etiqueta BCP 47 para `Intl` (plurales, orden, mayúsculas). */
export const LOCALE: Readonly<Record<Lang, string>> = {
  en: 'en-US',
  'en-gb': 'en-GB',
  es: 'es-ES',
  ja: 'ja-JP',
  ru: 'ru-RU',
};

const BRITISH = new Set(['gb', 'ie', 'au', 'nz', 'za', 'in']);

/** El idioma del juego que corresponde a una preferencia del navegador («en-GB», «ja»…). */
export function langOfTag(tag: string): Lang | null {
  const [base, region] = tag.toLowerCase().split('-');
  if (base === 'es' || base === 'ja' || base === 'ru') return base;
  if (base === 'en') return region && BRITISH.has(region) ? 'en-gb' : 'en';
  return null;
}

/**
 * El idioma del jugador por defecto: el primero de las preferencias del navegador que el juego
 * tenga disponible (un inglés británico sin catálogo cae en el americano) o, si ninguno, español.
 */
export function detectLang(
  available: readonly Lang[],
  prefs: readonly string[] = typeof navigator === 'undefined'
    ? []
    : (navigator.languages ?? [navigator.language]),
): Lang {
  for (const tag of prefs) {
    const lang = langOfTag(tag);
    if (!lang) continue;
    if (available.includes(lang)) return lang;
    if (lang === 'en-gb' && available.includes('en')) return 'en';
  }
  return SOURCE_LANG;
}
