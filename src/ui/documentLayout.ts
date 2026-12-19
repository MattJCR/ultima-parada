/**
 * Reparte un documento en líneas y páginas para el lector (`ui/journalPanel.ts`). La fuente es de
 * ancho fijo (las letras latinas ocupan una columna y los kana y kanji, dos), así que se puede
 * calcular sin DOM. Puro.
 *
 * Marcas (`docs/NARRATIVA.md`, §8), una por línea: `# ` titular, `## ` fecha o subtítulo, `> ` a
 * mano, `-- ` firma, `===` página nueva. `*así*` resalta en rojo.
 */

export type LineKind = 'head' | 'sub' | 'body' | 'hand' | 'sign' | 'gap';

export interface Span {
  text: string;
  mark: boolean;
}

export interface DocLine {
  kind: LineKind;
  spans: Span[];
}

interface Glyph {
  ch: string;
  mark: boolean;
}

/** Kana, kanji y puntuación japonesa: ocupan dos columnas y se puede partir entre ellos. */
const WIDE = /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uff60]/;
/** No pueden empezar línea (bajan con la letra anterior). */
const NO_START = /[、。」』）？！ー・々っゃゅょッャュョ]/;
/** No pueden acabar línea (se llevan la letra siguiente). */
const NO_END = /[「『（]/;

export const columnsOf = (text: string): number =>
  [...text].reduce((n, ch) => n + (WIDE.test(ch) ? 2 : 1), 0);

const PREFIXES: readonly (readonly [string, LineKind])[] = [
  ['## ', 'sub'],
  ['# ', 'head'],
  ['> ', 'hand'],
  ['-- ', 'sign'],
];

/** Quita las marcas, para lo que se enseña como texto llano (avisos, pruebas). */
export const plainText = (text: string): string =>
  text
    .split('\n')
    .filter((line) => line.trim() !== '===')
    .map((line) => {
      const hit = PREFIXES.find(([p]) => line.startsWith(p));
      return (hit ? line.slice(hit[0].length) : line).replaceAll('*', '');
    })
    .join('\n');

/** Palabras (o letras sueltas en japonés) con los espacios que las separan. */
function tokens(glyphs: readonly Glyph[]): Glyph[][] {
  const out: Glyph[][] = [];
  let word: Glyph[] = [];
  const flush = (): void => {
    if (word.length) out.push(word);
    word = [];
  };
  for (const g of glyphs) {
    if (g.ch === ' ') {
      flush();
      out.push([g]);
    } else if (WIDE.test(g.ch)) {
      const last = word.at(-1);
      // Puntuación que no puede abrir línea: se pega a lo anterior
      if (NO_START.test(g.ch) && (last || out.at(-1)?.[0]?.ch !== ' ')) {
        if (last) word.push(g);
        else if (out.length) out.at(-1)!.push(g);
        else word.push(g);
        continue;
      }
      if (!last || !NO_END.test(last.ch)) flush();
      word.push(g);
    } else {
      if (word.length && WIDE.test(word.at(-1)!.ch) && !NO_END.test(word.at(-1)!.ch)) flush();
      word.push(g);
    }
  }
  flush();
  return out;
}

const widthOf = (glyphs: readonly Glyph[]): number => columnsOf(glyphs.map((g) => g.ch).join(''));

function spansOf(glyphs: readonly Glyph[]): Span[] {
  const spans: Span[] = [];
  for (const g of glyphs) {
    const last = spans.at(-1);
    if (last && last.mark === g.mark) last.text += g.ch;
    else spans.push({ text: g.ch, mark: g.mark });
  }
  return spans;
}

/** Parte un párrafo en líneas de `cols` columnas como mucho. */
function wrapGlyphs(glyphs: readonly Glyph[], cols: number): Glyph[][] {
  const lines: Glyph[][] = [];
  let line: Glyph[] = [];
  const push = (): void => {
    while (line.at(-1)?.ch === ' ') line.pop();
    if (line.length) lines.push(line);
    line = [];
  };
  for (const token of tokens(glyphs)) {
    const space = token[0]!.ch === ' ';
    if (widthOf(line) + widthOf(token) > cols) {
      if (space) {
        push();
        continue;
      }
      push();
    }
    // Una palabra más ancha que la línea se corta por donde toque
    for (const g of token) {
      if (widthOf(line) + widthOf([g]) > cols) push();
      line.push(g);
    }
  }
  push();
  return lines;
}

/** Las líneas de un documento, sin paginar. `null` marca un salto de página. */
export function wrapDocument(text: string, cols: number): (DocLine | null)[] {
  const out: (DocLine | null)[] = [];
  /** El rojo puede seguir de un renglón a otro del texto. */
  let mark = false;
  for (const raw of text.split('\n')) {
    if (raw.trim() === '===') {
      out.push(null);
      continue;
    }
    const hit = PREFIXES.find(([p]) => raw.startsWith(p));
    const kind: LineKind = hit ? hit[1] : 'body';
    const source = hit ? raw.slice(hit[0].length) : raw;
    if (!source.trim()) {
      out.push({ kind: 'gap', spans: [] });
      continue;
    }
    const glyphs: Glyph[] = [];
    for (const ch of source) {
      if (ch === '*') mark = !mark;
      else glyphs.push({ ch, mark });
    }
    for (const line of wrapGlyphs(glyphs, cols)) out.push({ kind, spans: spansOf(line) });
  }
  return out;
}

/** El documento en páginas de `rows` líneas como mucho. */
export function layoutDocument(text: string, cols: number, rows: number): DocLine[][] {
  const lines = wrapDocument(text, cols);
  const pages: DocLine[][] = [];
  let page: DocLine[] = [];
  const turn = (): void => {
    while (page.at(-1)?.kind === 'gap') page.pop();
    if (page.length) pages.push(page);
    page = [];
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line) {
      turn();
      i++;
      continue;
    }
    if (line.kind === 'gap') {
      if (page.length) page.push(line);
      i++;
      if (page.length >= rows) turn();
      continue;
    }
    // Un párrafo entero pasa a la página siguiente antes que partirse, si cabe en una
    let end = i;
    while (lines[end] && lines[end]!.kind !== 'gap') end++;
    const block = lines.slice(i, end) as DocLine[];
    if (page.length + block.length > rows && block.length <= rows) turn();
    for (const l of block) {
      if (page.length >= rows) turn();
      page.push(l);
    }
    i = end;
  }
  turn();
  return pages.length ? pages : [[]];
}
