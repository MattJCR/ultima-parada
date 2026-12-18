/**
 * El banco del despertar entre runs (GDD, «Narrativa»: «pequeños cambios en el banco inicial entre
 * runs (marcas, objetos que aparecen) indican que el jugador no es el primero en despertar ahí»).
 * Puro: solo depende del número de run. Lo dibuja `systems/stationInteractions.ts`.
 */

import { Random, subSeed } from '../core/prng';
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
    if (left.length) return new Random(subSeed(runSeed, 'advance')).pick(left).id;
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
  {
    from: 2,
    kind: 'cup',
    along: 0.82,
    out: 0.3,
    height: SEAT + 0.06,
    prompt: 'Examinar el vaso',
    text: 'Un vaso de café de máquina. Está templado. Tú no lo has sacado.',
  },
  { from: 3, kind: 'lore', lore: 'bench-n1', along: 0.45, out: 0.78, height: 0 },
  {
    from: 4,
    kind: 'glove',
    along: -0.85,
    out: 0.28,
    height: SEAT + 0.02,
    prompt: 'Examinar el guante',
    text: 'Un guante de lana, solo el izquierdo. Te queda perfecto. Lo dejas donde estaba.',
  },
  { from: 6, kind: 'lore', lore: 'bench-n2', along: -0.4, out: 0.82, height: 0 },
  {
    from: 8,
    kind: 'coin',
    along: 0.62,
    out: 0.38,
    height: SEAT + 0.008,
    prompt: 'Examinar las monedas',
    text: 'Monedas apiladas, el precio justo de un billete. La de arriba aún guarda el calor de una mano.',
  },
  { from: 9, kind: 'lore', lore: 'bench-o1', along: -0.55, out: 0.3, height: SEAT },
  { from: 12, kind: 'lore', lore: 'bench-n3', along: 1.05, out: 0.7, height: 0 },
];

function marksText(marks: number): string {
  if (marks === 1) return 'Una raya recién arañada en la pintura, a la altura de tu cabeza.';
  if (marks < 5) return `${marks} rayas arañadas en la pintura. No recuerdas haberlas hecho.`;
  if (marks < 12)
    return `${marks} rayas, en grupos de cinco. La última todavía suelta polvo de pintura.`;
  return `${marks} rayas. Las primeras son de alguien que apretaba con calma.`;
}

export function planBench(run: number): BenchPlan {
  const marks = Math.min(MAX_MARKS, Math.max(0, run - 1));
  return {
    marks,
    marksText: marksText(marks),
    items: APPEARS.filter((i) => run >= i.from),
  };
}
