import {
  AVAILABLE_LANGS,
  CATALOGS,
  entryOf,
  type Key,
  type ListKey,
  type TextKey,
} from './catalogs';
import { es } from './es';
import {
  interpolate,
  render,
  type Entry,
  type MsgRef,
  type Params,
  type PlainParams,
} from './format';
import { SOURCE_LANG, type Lang } from './lang';

/**
 * Textos del jugador. `t('menu.pause')` devuelve el texto en el idioma vigente (`setLang`); con
 * variables (`{nombre}`) y plurales (`count`): `t('ending.wakes', { count: 3 })`. Lo que se pinta
 * en una textura lleva el idioma en la clave de su caché (ver `world/drawnText.ts`).
 *
 * Reglas: nunca se elige un texto consumiendo el `Random` ni cambiando el número de tiradas según
 * el idioma; la generación guarda ids o índices y el texto se resuelve al mostrarlo. Una variable
 * puede ser otro texto del catálogo (`{ key: 'item.fuse.plural' }`) y las que se llaman `station…`
 * llevan el nombre de una estación tal como lo genera `gen/` (español) y se traducen al resolver.
 */

export { AVAILABLE_LANGS, CATALOGS } from './catalogs';
export type { Catalog, Key, ListKey, TextKey } from './catalogs';
export { detectLang, LANGS, LANG_NAMES, SOURCE_LANG } from './lang';
export type { Lang } from './lang';
export type { MsgRef, Params } from './format';

let current: Lang = SOURCE_LANG;
const listeners = new Set<(lang: Lang) => void>();

export const getLang = (): Lang => current;

/** Cambia el idioma del jugador (uno sin catálogo se queda como estaba). */
export function setLang(lang: Lang): void {
  if (!(lang in CATALOGS) || lang === current) return;
  current = lang;
  for (const fn of listeners) fn(lang);
}

/** Avisa de los cambios de idioma (para repintar lo ya construido). Devuelve cómo dejar de oír. */
export function onLangChange(fn: (lang: Lang) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** ¿Existe la clave en el catálogo fuente? */
export function hasKey(key: string): key is Key {
  return Object.prototype.hasOwnProperty.call(es, key);
}

/** Nombre de una estación en `lang`: los genéricos se traducen, los propios se quedan. */
export function stationName(source: string, lang: Lang = current): string {
  const key = `name.${source}`;
  return hasKey(key) ? render(lang, entryOf(lang, key) as string) : source;
}

/** Resuelve las variables: textos anidados y nombres de estación. */
function plain(params: Params | undefined, lang: Lang): PlainParams | undefined {
  if (!params) return undefined;
  const out: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === 'object') out[name] = td(value.key, value.params, lang);
    else if (typeof value === 'string' && name.startsWith('station')) {
      out[name] = stationName(value, lang);
    } else out[name] = value;
  }
  return out;
}

/** El texto `key` en el idioma vigente (o en `lang`). */
export function t(key: TextKey, params?: Params, lang: Lang = current): string {
  return render(lang, entryOf(lang, key) as string, plain(params, lang));
}

/** Como `t`, para claves armadas al vuelo (`lore.${id}.title`): una clave que no existe es un error. */
export function td(key: string, params?: Params, lang: Lang = current): string {
  if (!hasKey(key)) throw new Error(`i18n: falta la clave «${key}»`);
  return render(lang, entryOf(lang, key) as string, plain(params, lang));
}

/** Resuelve una referencia guardada (diario). */
export const resolve = (ref: MsgRef, suffix = '', lang: Lang = current): string =>
  td(`${ref.key}${suffix}`, ref.params, lang);

/** Una lista de textos (variantes), cada una con sus variables resueltas. */
export function tList(key: ListKey, params?: Params, lang: Lang = current): readonly string[] {
  const list = entryOf(lang, key) as readonly string[];
  const p = plain(params, lang);
  return p ? list.map((s) => interpolate(s, p)) : list;
}

export const entry = (lang: Lang, key: Key): Entry => entryOf(lang, key);
export const isAvailable = (lang: string): lang is Lang => AVAILABLE_LANGS.includes(lang as Lang);
