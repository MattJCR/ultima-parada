/**
 * El banco del despertar entre runs (GDD, «Narrativa»: «pequeños cambios en el banco inicial entre
 * runs (marcas, objetos que aparecen) indican que el jugador no es el primero en despertar ahí»).
 * Puro: solo depende del número de run. Lo dibuja `systems/stationInteractions.ts`.
 */

import { Random, subSeed } from '../core/prng';
import { t } from '../i18n';
import { loreOfLevel } from './lore';

/**
 * La garantía de avance (GDD: «cada run debe dar al menos un avance tangible»): una nota u objeto
 * que aún no está en el diario, para dejar junto al banco. De los niveles más altos primero, y
 * nunca una que esta run ya tenga repartida por ahí. `null` si no queda nada por leer.
 */
export function advanceLore(
  runSeed: number,
  journal: readonly string[],
  elsewhere: ReadonlySet<string>,
): string | null {
  const read = new Set(journal);
  for (let level = 1; level <= 5; level++) {
    const left = [...loreOfLevel(level, 'note'), ...loreOfLevel(level, 'object')].filter(
      (l) => !read.has(`lore:${l.id}`) && !elsewhere.has(l.id),
    );
    // Primero, los capítulos de los hilos: son lo que hace avanzar la historia
    const story = left.filter((l) => ['marta', 'ortega', 'revisor'].includes(l.group));
    if (left.length)
      return new Random(subSeed(runSeed, 'advance')).pick(story.length ? story : left).id;
  }
  return null;
}

export type BenchThingKind = 'cup' | 'glove' | 'coin';

export type BenchItem = {
  /** m desde el centro del banco hacia los pies. */
  along: number;
  /** m desde la pared. */
  out: number;
  /** m sobre el suelo. */
  height: number;
} & ({ kind: 'lore'; lore: string } | { kind: BenchThingKind; prompt: string; text: string });

export interface BenchPlan {
  /** Rayas en la pared: una por cada run anterior. */
  marks: number;
  marksText: string;
  items: BenchItem[];
}

/** Cuántas rayas caben en la pared. */
export const MAX_MARKS = 90;

/** Altura del asiento (m). */
const SEAT = 0.5;

/** Desde qué run está cada cosa. Lo que aparece, se queda. */
const APPEARS: readonly (BenchItem & { from: number })[] = [
  // La hoja de Marta, sobre el asiento: está desde el primer despertar
  { from: 1, kind: 'lore', lore: 'bench-m1', along: -0.15, out: 0.34, height: SEAT },
  {
    from: 2,
    kind: 'cup',
    along: 0.82,
    out: 0.3,
    height: SEAT + 0.06,
    get prompt() {
      return t('bench.cup.prompt');
    },
    get text() {
      return t('bench.cup.text');
    },
  },
  { from: 3, kind: 'lore', lore: 'bench-n1', along: 0.45, out: 0.78, height: 0 },
  {
    from: 4,
    kind: 'glove',
    along: -0.85,
    out: 0.28,
    height: SEAT + 0.02,
    get prompt() {
      return t('bench.glove.prompt');
    },
    get text() {
      return t('bench.glove.text');
    },
  },
  { from: 6, kind: 'lore', lore: 'bench-n2', along: -0.4, out: 0.82, height: 0 },
  {
    from: 8,
    kind: 'coin',
    along: 0.62,
    out: 0.38,
    height: SEAT + 0.008,
    get prompt() {
      return t('bench.coin.prompt');
    },
    get text() {
      return t('bench.coin.text');
    },
  },
  { from: 9, kind: 'lore', lore: 'bench-o1', along: -0.55, out: 0.3, height: SEAT },
  { from: 12, kind: 'lore', lore: 'bench-n3', along: 1.05, out: 0.7, height: 0 },
];

/** Lo que se lee al mirar las rayas de la pared: cambia con cuántas hay. */
function marksText(marks: number): string {
  if (marks === 1) return t('bench.marks.first');
  if (marks < 5) return t('bench.marks.few', { count: marks });
  if (marks < 12) return t('bench.marks.some', { count: marks });
  return t('bench.marks.many', { count: marks });
}

export function planBench(run: number): BenchPlan {
  const marks = Math.min(MAX_MARKS, Math.max(0, run - 1));
  return {
    marks,
    get marksText() {
      return marksText(marks);
    },
    items: APPEARS.filter((i) => run >= i.from),
  };
}
