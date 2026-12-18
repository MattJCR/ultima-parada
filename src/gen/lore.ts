/**
 * Notas de empleados y objetos de pasajeros (GDD, "Narrativa"): la historia se cuenta solo con el
 * entorno. Cada nivel tiene su tono: limpio y burocrático arriba, cada vez más extraño y más antiguo
 * abajo. Textos breves (caben en el panel de lectura); el jugador los reconstruye en el diario.
 *
 * Los textos viven en el catálogo (`i18n/es/lore.ts`, clave `lore.<id>.title` / `.text`) y pueden
 * reescribirse sin tocar el resto: solo importan `id` (único, estable: es lo que guarda el diario),
 * `level`, `kind` y, en los objetos, `shape`. `{name}` es el nombre de quien juega.
 */

import { td } from '../i18n';
import { EXHIBITS, type ExhibitShape } from './exhibits';

export type LoreKind = 'note' | 'object';
/** Aspecto en el mundo de un objeto de pasajero. */
export type ObjectShape = 'ticket' | 'bag' | 'phone' | 'card' | ExhibitShape;

export interface LoreEntry {
  id: string;
  kind: LoreKind;
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  text: string;
  shape?: ObjectShape;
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
const n = (id: string, level: LoreEntry['level']): LoreEntry => ({
  id,
  kind: 'note',
  level,
  ...worded(id),
});
const o = (id: string, level: LoreEntry['level'], shape: ObjectShape): LoreEntry => ({
  id,
  kind: 'object',
  level,
  ...worded(id),
  shape,
});

export const LORE: readonly LoreEntry[] = [
  // ---------------------------------------------------------------- Nivel −1: Estación Central
  n('l1-n1', 1),
  n('l1-n2', 1),
  n('l1-n3', 1),
  n('l1-n4', 1),
  n('l1-n5', 1),
  n('l1-n6', 1),
  o('l1-o1', 1, 'ticket'),
  o('l1-o2', 1, 'bag'),
  o('l1-o3', 1, 'phone'),

  // ---------------------------------------------------------------- Nivel −2: Intercambiador
  n('l2-n1', 2),
  n('l2-n2', 2),
  n('l2-n3', 2),
  n('l2-n4', 2),
  n('l2-n5', 2),
  n('l2-n6', 2),
  o('l2-o1', 2, 'ticket'),
  o('l2-o2', 2, 'bag'),
  o('l2-o3', 2, 'phone'),

  // ---------------------------------------------------------------- Nivel −3: Andenes Profundos
  n('l3-n1', 3),
  n('l3-n2', 3),
  n('l3-n3', 3),
  n('l3-n4', 3),
  n('l3-n5', 3),
  n('l3-n6', 3),
  o('l3-o1', 3, 'ticket'),
  o('l3-o2', 3, 'bag'),
  o('l3-o3', 3, 'phone'),

  // ---------------------------------------------------------------- Nivel −4: Cocheras
  n('l4-n1', 4),
  n('l4-n2', 4),
  n('l4-n3', 4),
  n('l4-n4', 4),
  n('l4-n5', 4),
  n('l4-n6', 4),
  o('l4-o1', 4, 'ticket'),
  o('l4-o2', 4, 'bag'),
  o('l4-o3', 4, 'phone'),

  // ---------------------------------------------------------------- Nivel −5: Estación Abandonada
  n('l5-n1', 5),
  n('l5-n2', 5),
  n('l5-n3', 5),
  n('l5-n4', 5),
  n('l5-n5', 5),
  n('l5-n6', 5),
  o('l5-o1', 5, 'ticket'),
  o('l5-o2', 5, 'bag'),
  o('l5-o3', 5, 'phone'),
];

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
  n('bench-n1', 1),
  n('bench-n2', 1),
  o('bench-o1', 1, 'ticket'),
  n('bench-n3', 1),
];

/** La ficha con el código de la sala de control del Nivel −1: las cifras van por detrás. */
export const CODE_CARD: LoreEntry = o('ficha-control', 1, 'card');

const byId = new Map<string, LoreEntry>(
  [...LORE, ...TRAIN_LORE, ...BENCH_LORE, ...EXHIBITS].map((e) => [e.id, e]),
);
export const getLore = (id: string): LoreEntry | undefined => byId.get(id);
export const loreOfLevel = (level: number, kind: LoreKind): LoreEntry[] =>
  LORE.filter((e) => e.level === level && e.kind === kind);
export const trainLoreOfLevel = (level: number): LoreEntry[] =>
  TRAIN_LORE.filter((e) => e.level === level);
