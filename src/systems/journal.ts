import type { JournalEntry, SaveData } from '../gen/types';
import { getLore, type DocGroup, type DocStyle, type LoreEntry } from '../gen/lore';
import { playerName, withName } from '../gen/player';
import { hasKey, resolve, type MsgRef } from '../i18n';

/**
 * Diario (GDD): guarda las notas que has leído y sobrevive a las runs. Cada entrada guarda el
 * texto tal como se leyó (título en la primera línea) y, si viene del catálogo, también a qué
 * texto se refiere: así se lee en el idioma vigente y, si el catálogo se reescribe, las partidas
 * antiguas conservan el que tenían.
 */

type Note = Pick<LoreEntry, 'id' | 'title' | 'text'>;

const idOf = (lore: Note): string => `lore:${lore.id}`;

/** Añade la nota al diario. `true` si era nueva (primera vez que se lee). */
export function addToJournal(
  save: SaveData,
  lore: Note,
  run: number,
  kind: JournalEntry['kind'] = 'note',
  ref?: MsgRef,
): boolean {
  const id = idOf(lore);
  if (save.journal.some((e) => e.id === id)) return false;
  save.journal.push({
    id,
    kind,
    text: `${lore.title}\n${lore.text}`,
    ...(ref ? { ref } : {}),
    runDiscovered: run,
  });
  return true;
}

/** Una nota que es un texto del catálogo (`<clave>.title` / `<clave>.text`). */
export function addRefToJournal(
  save: SaveData,
  id: string,
  ref: MsgRef,
  run: number,
  kind: JournalEntry['kind'] = 'note',
): boolean {
  return addToJournal(
    save,
    { id, title: resolve(ref, '.title'), text: resolve(ref, '.text') },
    run,
    kind,
    ref,
  );
}

export interface JournalPage {
  title: string;
  body: string;
  run: number;
  /** Sobre qué papel se lee. */
  style: DocStyle;
  /** En qué apartado del diario queda. */
  group: DocGroup;
  /** Orden dentro del apartado (los capítulos de un hilo van por nivel). */
  order: number;
}

/** Título y texto de una entrada en el idioma vigente (o el que se guardó, si no hay otro). */
function pageOf(save: SaveData, e: JournalEntry): { title: string; body: string } {
  if (e.ref && hasKey(`${e.ref.key}.title`) && hasKey(`${e.ref.key}.text`)) {
    return { title: resolve(e.ref, '.title'), body: resolve(e.ref, '.text') };
  }
  const lore = e.id.startsWith('lore:') ? getLore(e.id.slice(5)) : undefined;
  if (lore) return { title: lore.title, body: withName(lore.text, playerName(save.worldSeed)) };
  const [title = '', ...rest] = e.text.split('\n');
  return { title, body: rest.join('\n') };
}

/** Páginas del diario en el orden en que se descubrieron. */
export function journalPages(save: SaveData): JournalPage[] {
  return save.journal.map((e: JournalEntry, i) => {
    const lore = e.id.startsWith('lore:') ? getLore(e.id.slice(5)) : undefined;
    const thread = lore && ['marta', 'ortega', 'revisor'].includes(lore.group);
    const tape = lore?.group === 'tapes';
    return {
      ...pageOf(save, e),
      run: e.runDiscovered,
      style: lore?.style ?? (e.kind === 'note' ? 'thing' : 'note'),
      group: lore?.group ?? (e.kind === 'note' ? 'things' : 'hints'),
      // La hoja del banco va delante de los cinco capítulos de Marta
      order: thread ? (lore.id.startsWith('bench') ? 0 : lore.level) : tape ? lore.level : i,
    };
  });
}
