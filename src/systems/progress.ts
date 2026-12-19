import { getLore, type Thread } from '../gen/lore';
import type { SaveData } from '../gen/types';
import { t, type TextKey } from '../i18n';
import type { JournalPage } from './journal';

/**
 * Lo que se sabe ya, run tras run (`docs/ENGANCHE.md`, H). Sale entero del diario, así que no hay
 * nada nuevo que guardar: qué capítulos de cada hilo y qué grabaciones se han leído.
 */

export const THREAD_IDS: readonly Thread[] = ['marta', 'ortega', 'revisor'];
const LEVELS = [1, 2, 3, 4, 5] as const;

export interface Progress {
  /** Por hilo, un sí o un no por nivel (−1…−5). */
  threads: Record<Thread, boolean[]>;
  /** Las grabaciones oídas, por nivel. */
  tapes: boolean[];
  /** La hoja del banco, que es la primera de Marta. */
  bench: boolean;
}

export function progressOf(save: SaveData): Progress {
  const read = new Set(save.journal.map((e) => e.id));
  const has = (id: string): boolean => read.has(`lore:${id}`);
  const per = (prefix: string): boolean[] => LEVELS.map((n) => has(`${prefix}-${n}`));
  return {
    threads: { marta: per('marta'), ortega: per('ortega'), revisor: per('revisor') },
    tapes: per('programa'),
    bench: has('bench-m1'),
  };
}

/** Los apuntes de «Lo que sé»: uno por hilo empezado, según lo más lejos que se ha llegado. */
export function knownPages(save: SaveData): JournalPage[] {
  const progress = progressOf(save);
  return THREAD_IDS.flatMap((thread, order) => {
    const chapters = progress.threads[thread];
    const furthest = chapters.lastIndexOf(true) + 1;
    if (furthest === 0 && !(thread === 'marta' && progress.bench)) return [];
    const gaps = chapters.slice(0, furthest).some((read) => !read);
    const more = gaps ? 'known.gaps' : furthest < LEVELS.length ? 'known.more' : null;
    const body = t(`known.${thread}.${furthest}` as TextKey);
    return [
      {
        title: t(`known.${thread}.title` as TextKey),
        body: more ? `${body}\n\n${t(more)}` : body,
        run: Math.max(
          ...save.journal
            .filter((e) => getLore(e.id.slice(5))?.group === thread)
            .map((e) => e.runDiscovered),
        ),
        style: 'note' as const,
        group: 'known' as const,
        order,
      },
    ];
  });
}

/** Cuántos papeles de los que se clavan junto al banco se encontraron en la run `run`. */
export function newPapers(save: SaveData, run: number): number {
  return save.journal.filter((e) => {
    const group = e.id.startsWith('lore:') ? getLore(e.id.slice(5))?.group : undefined;
    return e.runDiscovered === run && (group === 'tapes' || THREAD_IDS.includes(group as Thread));
  }).length;
}
