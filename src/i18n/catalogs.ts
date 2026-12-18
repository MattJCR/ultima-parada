import type { Entry, PluralForms } from './format';
import { en } from './en';
import { enGb } from './en-gb';
import { es } from './es';
import { ja } from './ja';
import type { Lang } from './lang';

/**
 * Los catálogos de texto del jugador. `es` (carpeta `es/`) es la fuente: sus claves definen
 * `TextKey`, `ListKey` y la forma que tiene que tener cada catálogo de otro idioma, de modo que
 * el compilador avisa de la clave que falta o sobra.
 *
 * Para añadir un idioma: crear `i18n/<código>.ts` con `export const <código>: Catalog = {…}` (las
 * mismas claves, las mismas variables `{…}` y, si el idioma lo necesita, más formas de plural),
 * registrarlo abajo (con eso sale en Opciones). Sus textos dibujados salen del mismo catálogo
 * (`world/drawnText.ts`); la megafonía lleva sus frases en `gen/announcementTexts.json` y sus clips
 * se graban con `npm run audio:pa` (ver `docs/TRADUCCIONES.md`). Un test (`tests/i18n.test.ts`)
 * comprueba que ningún catálogo pierde claves, variables ni variantes de lista.
 */

export type Source = typeof es;
export type Key = keyof Source;

type Shape<V> = V extends string
  ? string
  : V extends readonly string[]
    ? readonly string[]
    : PluralForms;
/** Lo que tiene que traer cada idioma: todas las claves de `es`, con su misma forma. */
export type Catalog = { readonly [K in Key]: Shape<Source[K]> };

/** Claves cuyo valor es una cadena o un plural (`t`). */
export type TextKey = { [K in Key]: Source[K] extends readonly string[] ? never : K }[Key];
/** Claves cuyo valor es una lista (`tList`). */
export type ListKey = { [K in Key]: Source[K] extends readonly string[] ? K : never }[Key];

export const CATALOGS: Partial<Record<Lang, Catalog>> = {
  es: es as unknown as Catalog,
  en,
  'en-gb': enGb,
  ja,
};

/** Idiomas con catálogo: los que se ofrecen en Opciones. */
export const AVAILABLE_LANGS = Object.keys(CATALOGS) as Lang[];

export const entryOf = (lang: Lang, key: Key): Entry =>
  (CATALOGS[lang] ?? (es as unknown as Catalog))[key] as Entry;
