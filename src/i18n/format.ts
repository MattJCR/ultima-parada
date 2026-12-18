import { LOCALE, type Lang } from './lang';

/**
 * Un texto del catálogo: una cadena, una cadena con variantes de plural o una lista de cadenas
 * (variantes que elige la generación por índice: el índice no depende del idioma).
 */
export interface PluralForms {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}
export type Entry = string | PluralForms | readonly string[];
/** Una referencia a un texto del catálogo (se guarda en el diario y se resuelve al leerlo). */
export interface MsgRef {
  key: string;
  params?: Readonly<Record<string, string | number | MsgRef>>;
}
/** Variables de un texto: valores sueltos u otros textos del catálogo (`MsgRef`). */
export type Params = Readonly<Record<string, string | number | MsgRef>>;
/** Variables ya resueltas. */
export type PlainParams = Readonly<Record<string, string | number>>;

const rules = new Map<Lang, Intl.PluralRules>();

/** La variante de plural que toca a `count` en `lang` (las categorías de `Intl.PluralRules`). */
export function pluralForm(lang: Lang, count: number): Intl.LDMLPluralRule {
  let r = rules.get(lang);
  if (!r) rules.set(lang, (r = new Intl.PluralRules(LOCALE[lang])));
  return r.select(count);
}

/** Sustituye `{nombre}` por su valor; lo que no esté en `params` se queda tal cual. */
export function interpolate(template: string, params?: PlainParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in params ? String(params[key]) : whole,
  );
}

/** Los nombres de variable que usa un texto (para comprobar que las traducciones los conservan). */
export function placeholders(entry: Entry): string[] {
  const texts = typeof entry === 'string' ? [entry] : Array.isArray(entry) ? entry : forms(entry);
  const names = new Set<string>();
  for (const text of texts) for (const m of text.matchAll(/\{(\w+)\}/g)) names.add(m[1] as string);
  return [...names].sort();
}

function forms(p: PluralForms | readonly string[]): string[] {
  return Object.values(p).filter((v): v is string => typeof v === 'string');
}

/** Resuelve un texto con plural (por `params.count`) y variables. */
export function render(lang: Lang, entry: string | PluralForms, params?: PlainParams): string {
  if (typeof entry === 'string') return interpolate(entry, params);
  const count = Number(params?.count ?? 0);
  const form = pluralForm(lang, count);
  // `one` también cubre el cero si el idioma no lo distingue (la mayoría)
  return interpolate(entry[form] ?? entry.other, params);
}
