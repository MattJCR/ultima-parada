/**
 * Notas de empleados y objetos de pasajeros (GDD, "Narrativa"): la historia se cuenta solo con el
 * entorno. Cada nivel tiene su tono: limpio y burocrático arriba, cada vez más extraño y más antiguo
 * abajo. La historia está en `docs/NARRATIVA.md`; el jugador la reconstruye en el diario.
 *
 * Los textos viven en el catálogo (`i18n/es/{lore,threads,press,boards}.ts`, clave
 * `lore.<id>.title` / `.text`) y pueden
 * reescribirse sin tocar el resto: solo importan `id` (único, estable: es lo que guarda el diario),
 * `level`, `kind` y, en los objetos, `shape`. `{name}` es el nombre de quien juega.
 */

import { td, tList, type ListKey } from '../i18n';
import { EXHIBITS, type ExhibitShape } from './exhibits';

export type LoreKind = 'note' | 'object';
/** Aspecto en el mundo de un objeto de pasajero. */
export type ObjectShape = 'ticket' | 'bag' | 'phone' | 'card' | ExhibitShape;

/** Sobre qué papel se lee (`ui/journalPanel.ts`). */
export type DocStyle =
  | 'note'
  | 'official'
  | 'letter'
  | 'diary'
  | 'antique'
  | 'press'
  | 'book'
  | 'ledger'
  | 'wall'
  | 'board'
  | 'tape'
  | 'thing';
/** Los tres hilos de la historia (`docs/NARRATIVA.md`). */
export type Thread = 'marta' | 'ortega' | 'revisor';
/** En qué apartado del diario queda. */
export type DocGroup =
  'known' | Thread | 'tapes' | 'press' | 'notes' | 'things' | 'boards' | 'hints';
/** Qué se ve en el mundo cuando no es una hoja suelta. */
export type WorldProp = 'newspaper' | 'book' | 'notebook';

export interface LoreEntry {
  id: string;
  kind: LoreKind;
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  text: string;
  shape?: ObjectShape;
  style: DocStyle;
  group: DocGroup;
  prop?: WorldProp;
}

/** Título y texto salen del catálogo (`lore.<id>.title`, `lore.<id>.text`) en el idioma vigente. */
const worded = (id: string): Pick<LoreEntry, 'title' | 'text'> => ({
  get title() {
    return td(`lore.${id}.title`);
  },
  get text() {
    return td(`lore.${id}.text`);
  },
});
const n = (
  id: string,
  level: LoreEntry['level'],
  style: DocStyle = 'note',
  group: DocGroup = 'notes',
  prop?: WorldProp,
): LoreEntry => {
  // Sin copiar los `get` del título y el texto: se resuelven al leerlos, en el idioma vigente
  const entry = worded(id) as LoreEntry;
  Object.assign(entry, { id, kind: 'note', level, style, group });
  if (prop) entry.prop = prop;
  return entry;
};
const o = (id: string, level: LoreEntry['level'], shape: ObjectShape): LoreEntry => {
  const entry = worded(id) as LoreEntry;
  return Object.assign(entry, {
    id,
    kind: 'object',
    level,
    shape,
    style: 'thing',
    group: 'things',
  });
};

const LEVELS = [1, 2, 3, 4, 5] as const;
/** Las piezas de los hilos: una por personaje y nivel. */
const chapters: LoreEntry[] = LEVELS.flatMap((l) => [
  n(`marta-${l}`, l, 'diary', 'marta', 'notebook'),
  n(`ortega-${l}`, l, l === 1 ? 'official' : 'note', 'ortega', 'notebook'),
  n(`revisor-${l}`, l, l === 1 ? 'letter' : 'antique', 'revisor', 'notebook'),
]);
/** Recortes, libros, periódicos y registros; los dos últimos también están en los mostradores. */
const papers: LoreEntry[] = LEVELS.flatMap((l) => [
  n(`recorte-${l}`, l, 'press', 'press', 'newspaper'),
  n(`libro-${l}`, l, 'book', 'press', 'book'),
  n(`periodico-${l}`, l, 'press', 'press', 'newspaper'),
  n(`registro-${l}`, l, 'ledger', 'press', 'book'),
]);

export const LORE: readonly LoreEntry[] = [
  // ---------------------------------------------------------------- Nivel −1: Estación Central
  n('l1-n1', 1, 'official'),
  n('l1-n2', 1, 'official'),
  n('l1-n3', 1),
  n('l1-n4', 1),
  n('l1-n5', 1, 'official'),
  n('l1-n6', 1, 'ledger'),
  o('l1-o1', 1, 'ticket'),
  o('l1-o2', 1, 'bag'),
  o('l1-o3', 1, 'phone'),

  // ---------------------------------------------------------------- Nivel −2: Intercambiador
  n('l2-n1', 2, 'official'),
  n('l2-n2', 2, 'official'),
  n('l2-n3', 2),
  n('l2-n4', 2),
  n('l2-n5', 2, 'official'),
  n('l2-n6', 2, 'diary'),
  o('l2-o1', 2, 'ticket'),
  o('l2-o2', 2, 'bag'),
  o('l2-o3', 2, 'phone'),

  // ---------------------------------------------------------------- Nivel −3: Andenes Profundos
  n('l3-n1', 3, 'official'),
  n('l3-n2', 3, 'official'),
  n('l3-n3', 3),
  n('l3-n4', 3),
  n('l3-n5', 3, 'ledger'),
  n('l3-n6', 3, 'letter'),
  o('l3-o1', 3, 'ticket'),
  o('l3-o2', 3, 'bag'),
  o('l3-o3', 3, 'phone'),

  // ---------------------------------------------------------------- Nivel −4: Cocheras
  n('l4-n1', 4, 'ledger'),
  n('l4-n2', 4),
  n('l4-n3', 4, 'official'),
  n('l4-n4', 4, 'wall'),
  n('l4-n5', 4, 'official'),
  n('l4-n6', 4),
  o('l4-o1', 4, 'ticket'),
  o('l4-o2', 4, 'bag'),
  o('l4-o3', 4, 'phone'),

  // ---------------------------------------------------------------- Nivel −5: Estación Abandonada
  n('l5-n1', 5, 'wall'),
  n('l5-n2', 5, 'antique'),
  n('l5-n3', 5, 'official'),
  n('l5-n4', 5),
  n('l5-n5', 5, 'letter'),
  n('l5-n6', 5, 'ledger'),
  o('l5-o1', 5, 'ticket'),
  o('l5-o2', 5, 'bag'),
  o('l5-o3', 5, 'phone'),

  ...chapters,
  ...papers,
];

/** Lo que hay clavado en los tablones (`gen/boards.ts`): nueve papeles por nivel. */
export const BOARD_LORE: readonly LoreEntry[] = LEVELS.flatMap((l) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => n(`tablon-${l}-${i}`, l, 'board', 'boards')),
);

/** Lo que solo se encuentra en los vagones (`gen/wagon.ts`): lo deja la gente que va de paso. */
export const TRAIN_LORE: readonly LoreEntry[] = [
  o('t1-o1', 1, 'ticket'),
  n('t1-n1', 1),
  o('t2-o1', 2, 'bag'),
  n('t2-n1', 2),
  o('t3-o1', 3, 'phone'),
  n('t3-n1', 3),
  o('t4-o1', 4, 'bag'),
  n('t4-n1', 4),
  o('t5-o1', 5, 'ticket'),
  n('t5-n1', 5),
];

/**
 * Lo que va apareciendo en el banco del despertar con las runs (`gen/bench.ts`): el jugador no es
 * el primero que despierta ahí (GDD, «Narrativa»).
 */
export const BENCH_LORE: readonly LoreEntry[] = [
  // La hoja de Marta: está desde la primera run y es la que abre la historia
  n('bench-m1', 1, 'diary', 'marta'),
  n('bench-n1', 1),
  n('bench-n2', 1),
  o('bench-o1', 1, 'ticket'),
  n('bench-n3', 1),
];

/**
 * La transcripción de cada programa largo (`gen/programmes.ts`): va al diario al oírlo entero. Se
 * arma con las mismas líneas que se oyen, de dos en dos para que haga párrafos.
 */
export const PROGRAMME_LORE: readonly LoreEntry[] = LEVELS.map((level) => {
  const entry = {
    get title() {
      return td(`programme.${level}.title`);
    },
    get text() {
      const lines = tList(`programme.${level}.lines` as ListKey);
      return lines.reduce(
        (out, line, i) => `${out}${i === 0 ? '' : i % 2 ? ' ' : '\n\n'}${line}`,
        '',
      );
    },
  } as LoreEntry;
  return Object.assign(entry, {
    id: `programa-${level}`,
    kind: 'note' as const,
    level,
    style: 'tape' as const,
    group: 'tapes' as const,
  });
});

/** La ficha con el código de la sala de control del Nivel −1: las cifras van por detrás. */
export const CODE_CARD: LoreEntry = o('ficha-control', 1, 'card');

const byId = new Map<string, LoreEntry>(
  [...LORE, ...BOARD_LORE, ...TRAIN_LORE, ...BENCH_LORE, ...PROGRAMME_LORE, ...EXHIBITS].map(
    (e) => [e.id, e],
  ),
);
export const getLore = (id: string): LoreEntry | undefined => byId.get(id);
export const loreOfLevel = (level: number, kind: LoreKind): LoreEntry[] =>
  LORE.filter((e) => e.level === level && e.kind === kind);
export const trainLoreOfLevel = (level: number): LoreEntry[] =>
  TRAIN_LORE.filter((e) => e.level === level);
