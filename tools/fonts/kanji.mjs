/**
 * Genera `src/world/kanji.ts`: los kanji y kana que salen en los carteles japoneses, sacados de
 * Fusion Pixel 12 px (https://github.com/TakWolf/fusion-pixel-font, licencia OFL 1.1, copiada en
 * `public/licenses/`). Solo se copian los caracteres que usa el juego.
 *
 *   node tools/fonts/kanji.mjs ruta/a/fusion-pixel-12px-monospaced-ja.bdf
 *
 * Hay que repetirlo al añadir texto en japonés (un test avisa de la letra que falta).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const bdfPath = process.argv[2];
if (!bdfPath) throw new Error('Uso: node tools/fonts/kanji.mjs <fuente.bdf>');

const SOURCES = [
  ...readdirSync('src/i18n/ja').map((f) => `src/i18n/ja/${f}`),
  'src/gen/announcementTexts.json',
  'src/gen/nameReadings.json',
  'src/gen/signLang.ts',
  'src/gen/styles.ts',
  'src/gen/blueprints.ts',
  'src/world/adCopy.ts',
];
/** Kana, kanji y puntuación japonesa. */
const JAPANESE = /[\u3000-\u30ff\u4e00-\u9fff]/g;
const wanted = [
  ...new Set(SOURCES.flatMap((f) => readFileSync(f, 'utf8').match(JAPANESE) ?? [])),
].sort();

/** Alto y ancho de la celda útil: 11×11 dentro de los 12 px de la fuente. */
const SIZE = 11;
/** Filas por encima de la línea base que entran en la celda. */
const ABOVE = 9;

const glyphs = new Map();
for (const block of readFileSync(bdfPath, 'utf8').split('STARTCHAR').slice(1)) {
  const code = Number(/ENCODING (\d+)/.exec(block)?.[1]);
  const ch = String.fromCodePoint(code);
  if (!wanted.includes(ch)) continue;
  const [w, h, x, y] = /BBX (-?\d+) (-?\d+) (-?\d+) (-?\d+)/.exec(block).slice(1).map(Number);
  const hex = block.split('BITMAP')[1].split('ENDCHAR')[0].trim().split(/\s+/);
  const cell = Array.from({ length: SIZE }, () => Array(SIZE).fill('.'));
  for (let j = 0; j < h; j++) {
    const bits = BigInt(`0x${hex[j]}`);
    const total = hex[j].length * 4;
    for (let i = 0; i < w; i++) {
      if (!((bits >> BigInt(total - 1 - i)) & 1n)) continue;
      const row = ABOVE - (y + h) + j;
      const col = x + i;
      if (row < 0 || row >= SIZE || col < 0 || col >= SIZE)
        throw new Error(`«${ch}» no cabe en la celda (fila ${row}, columna ${col})`);
      cell[row][col] = '#';
    }
  }
  glyphs.set(ch, cell.map((r) => r.join('')).join('/'));
}

const missing = wanted.filter((ch) => !glyphs.has(ch));
if (missing.length) throw new Error(`La fuente no tiene: ${missing.join('')}`);

writeFileSync(
  'src/world/kanji.ts',
  `/**
 * Generado por \`tools/fonts/kanji.mjs\`: no editar a mano. Glifos de Fusion Pixel 12 px
 * (© TakWolf y los autores de sus fuentes, SIL OFL 1.1: \`public/licenses/\`).
 * Cada uno es de ${SIZE}×${SIZE}, con las filas separadas por \`/\`.
 */
export const KANJI_ART: Readonly<Record<string, string>> = {
${wanted.map((ch) => `  '${ch}': '${glyphs.get(ch)}',`).join('\n')}
};
`,
);
console.log(`${glyphs.size} caracteres`);
