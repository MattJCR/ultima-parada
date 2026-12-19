/**
 * Lo que cuelga de las paredes y se examina: carteles, fotos y cuadros. Cada uno tiene una imagen
 * (`tools/blender/pictures.py`), algo escrito delante, algo por detrás y su entrada en el diario.
 * Como el resto de la narrativa, se vuelve más extraño y más personal cuanto más abajo.
 * `{name}` es el nombre del jugador.
 */
import { td, tList, type ListKey } from '../i18n';
import type { LoreEntry } from './lore';

export type ExhibitShape = 'poster' | 'photo' | 'painting';

export interface Exhibit extends LoreEntry {
  kind: 'object';
  shape: ExhibitShape;
  /** Nombre del PNG en `public/assets/textures/pictures`. */
  picture: string;
  /** Titular (solo carteles). */
  header?: string;
  /** Lo escrito delante, bajo la imagen (los cuadros no llevan). */
  caption?: string;
  back: string[];
}

/**
 * Los textos salen del catálogo en el idioma vigente: `lore.<id>.title` y `.text` (la entrada del
 * diario) y `exhibit.<id>.back` (lista), `.header` y `.caption` (si lleva).
 */
const exhibit = (
  id: string,
  level: Exhibit['level'],
  shape: ExhibitShape,
  picture: string,
  front: { header?: true; caption?: true } = {},
): Exhibit => ({
  id,
  kind: 'object',
  level,
  shape,
  style: 'thing',
  group: 'things',
  picture,
  get title() {
    return td(`lore.${id}.title`);
  },
  get text() {
    return td(`lore.${id}.text`);
  },
  get back() {
    return [...tList(`exhibit.${id}.back` as ListKey)];
  },
  get header() {
    return front.header ? td(`exhibit.${id}.header`) : undefined;
  },
  get caption() {
    return front.caption ? td(`exhibit.${id}.caption`) : undefined;
  },
});

export const EXHIBITS: readonly Exhibit[] = [
  exhibit('ex1-cartel', 1, 'poster', 'sleeper', { header: true, caption: true }),
  exhibit('ex1-foto', 1, 'photo', 'platform', { caption: true }),
  exhibit('ex2-cartel', 2, 'poster', 'smile', { header: true, caption: true }),
  exhibit('ex2-cuadro', 2, 'painting', 'tunnel'),
  exhibit('ex3-plantilla', 3, 'photo', 'crowd', { caption: true }),
  exhibit('ex3-vagon', 3, 'photo', 'glass', { caption: true }),
  exhibit('ex4-cartel', 4, 'poster', 'sleeper', { header: true, caption: true }),
  exhibit('ex4-retrato', 4, 'painting', 'scream'),
  exhibit('ex5-cara', 5, 'photo', 'close', { caption: true }),
  exhibit('ex5-cuadro', 5, 'painting', 'glass'),
];
