import type { JournalEntry, SaveData } from '../gen/types';
import type { LoreEntry } from '../gen/lore';

/**
 * Diario (GDD): guarda las notas que has leído y sobrevive a las runs. El texto se guarda con su
 * título en la primera línea para que el guardado no dependa del catálogo si éste se reescribe.
 */

type Note = Pick<LoreEntry, 'id' | 'title' | 'text'>;

const idOf = (lore: Note): string => `lore:${lore.id}`;

/** Añade la nota al diario. `true` si era nueva (primera vez que se lee). */
export function addToJournal(
  save: SaveData,
  lore: Note,
  run: number,
  kind: JournalEntry['kind'] = 'note',
): boolean {
  const id = idOf(lore);
  if (save.journal.some((e) => e.id === id)) return false;
  save.journal.push({
    id,
    kind,
    text: `${lore.title}\n${lore.text}`,
    runDiscovered: run,
  });
  return true;
}

export interface JournalPage {
  title: string;
  body: string;
  run: number;
}

/** Páginas del diario en el orden en que se descubrieron. */
export function journalPages(save: SaveData): JournalPage[] {
  return save.journal.map((e: JournalEntry) => {
    const [title = '', ...rest] = e.text.split('\n');
    return { title, body: rest.join('\n'), run: e.runDiscovered };
  });
}
