import { afterEach, describe, expect, it } from 'vitest';
import { newSave } from '../src/core/save';
import { planBench } from '../src/gen/bench';
import { planBoard } from '../src/gen/boards';
import { headcountDue, headcountFlips } from '../src/gen/headcount';
import { BENCH_LORE, BOARD_LORE, getLore, LORE } from '../src/gen/lore';
import { AVAILABLE_LANGS, setLang } from '../src/i18n';
import { addToJournal, journalPages } from '../src/systems/journal';
import { columnsOf, layoutDocument, plainText, wrapDocument } from '../src/ui/documentLayout';

afterEach(() => setLang('es'));

const textOf = (spans: readonly { text: string }[]): string => spans.map((s) => s.text).join('');

describe('los documentos en el lector', () => {
  /** El ancho más estrecho y el menor número de líneas con los que se lee. */
  const COLS = 38;
  const ROWS = 12;
  const documents = [...LORE, ...BOARD_LORE, ...BENCH_LORE];

  it('ningún documento, en ningún idioma, se sale de su columna ni deja páginas vacías', () => {
    for (const lang of AVAILABLE_LANGS) {
      setLang(lang);
      for (const lore of documents) {
        const pages = layoutDocument(lore.text, COLS, ROWS);
        for (const page of pages) {
          expect(page.length, `${lang} ${lore.id}`).toBeGreaterThan(0);
          expect(page.length, `${lang} ${lore.id}`).toBeLessThanOrEqual(ROWS);
          for (const line of page)
            expect(columnsOf(textOf(line.spans)), `${lang} ${lore.id}`).toBeLessThanOrEqual(COLS);
        }
      }
    }
  });

  it('las marcas de rojo van emparejadas en todos los textos', () => {
    for (const lang of AVAILABLE_LANGS) {
      setLang(lang);
      for (const lore of documents)
        expect(lore.text.split('*').length % 2, `${lang} ${lore.id}`).toBe(1);
    }
  });

  it('interpreta las marcas y no las enseña', () => {
    const text = '# Titular\n## Fecha\n\nCuerpo con *rojo*.\n> A mano\n-- Firma';
    const lines = wrapDocument(text, 40).map((l) => l!);
    expect(lines.map((l) => l.kind)).toEqual(['head', 'sub', 'gap', 'body', 'hand', 'sign']);
    expect(lines[3]!.spans.find((s) => s.mark)?.text).toBe('rojo');
    expect(plainText(text)).not.toMatch(/[#>*]/);
    expect(layoutDocument('uno\n===\ndos', 40, 10)).toHaveLength(2);
  });
});

describe('los tablones', () => {
  it('cada uno enseña de dos a tres papeles de su nivel, distintos de los del de al lado', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      for (let level = 1; level <= 5; level++) {
        const first = planBoard(seed, level, 0, 0);
        const second = planBoard(seed, level, 0, 1);
        for (const ids of [first, second]) {
          expect(ids.length).toBeGreaterThanOrEqual(2);
          expect(ids.length).toBeLessThanOrEqual(3);
          expect(new Set(ids).size).toBe(ids.length);
          for (const id of ids) expect(getLore(id)!.level).toBe(level);
        }
        expect(first.filter((id) => second.includes(id))).toEqual([]);
      }
    }
  });

  it('el mismo tablón dice siempre lo mismo', () => {
    expect(planBoard(42, 2, 1, 0)).toEqual(planBoard(42, 2, 1, 0));
  });
});

describe('el contador de viajeros', () => {
  it('la primera run la hoja del banco está desde el principio', () => {
    expect(planBench(1).items).toContainEqual(
      expect.objectContaining({ kind: 'lore', lore: 'bench-m1' }),
    );
  });

  it('la primera run cambia al cerrar la hoja, o antes del tercer minuto de todos modos', () => {
    const due = headcountDue(5, 1);
    expect(headcountFlips(20, due, 3, null)).toBe(false);
    expect(headcountFlips(21, due, 3, 20)).toBe(false);
    expect(headcountFlips(22, due, 3, 20)).toBe(true);
    // Lejos se le espera, pero no para siempre
    expect(headcountFlips(due, due, 40, null)).toBe(false);
    expect(headcountFlips(179, due, 40, null)).toBe(true);
  });

  it('después cambia cada vez en un momento, dentro de la Calma', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const due = headcountDue(seed, 3);
      expect(due).toBeGreaterThanOrEqual(40);
      expect(due).toBeLessThanOrEqual(150);
    }
  });
});

describe('las notas siguen al idioma', () => {
  it('título y texto se leen en el idioma vigente, no en el que había al cargar', () => {
    const note = getLore('l1-n1')!;
    const spanish = { title: note.title, text: note.text };
    setLang('en');
    expect(note.title).not.toBe(spanish.title);
    expect(note.text).not.toBe(spanish.text);
    setLang('es');
    expect(note.title).toBe(spanish.title);
  });

  it('en el diario la hoja del banco va delante de los capítulos de Marta', () => {
    const save = newSave(3);
    for (const id of ['marta-1', 'bench-m1']) {
      const lore = getLore(id)!;
      addToJournal(save, { id, title: lore.title, text: lore.text }, 1);
    }
    const [marta, sheet] = journalPages(save);
    expect(sheet!.order).toBeLessThan(marta!.order);
    expect(sheet!.group).toBe('marta');
  });
});
