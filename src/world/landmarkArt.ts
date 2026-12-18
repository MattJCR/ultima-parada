/**
 * Las imágenes de las estaciones ancla, pintadas punto a punto: el panel de líneas del
 * Intercambiador y los mosaicos de la Estación Abandonada.
 */
import { Random } from '../core/prng';
import { stationName, t } from '../i18n';
import { lineWidth, paintText } from './signFont';

export const BOARD_PX = { w: 224, h: 126 } as const;
export const MOSAIC_PX = { w: 128, h: 80 } as const;

export interface BoardLine {
  stops: { name: string; here: boolean }[];
}

/** Colores de línea, como en el panel de la sala de control. */
const LINE_COLORS = ['#d8453a', '#e0b834', '#3f74d0', '#3fae5c'];

const centred = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void =>
  paintText(ctx, text, Math.round(x - lineWidth(text) / 2), y);

/** Recorta un nombre a lo que cabe (px), con un punto. */
function fit(name: string, room: number): string {
  let out = name.toUpperCase();
  if (lineWidth(out) <= room) return out;
  while (out.length > 3 && lineWidth(`${out}.`) > room) out = out.slice(0, -1);
  return `${out.trimEnd()}.`;
}

/** Dónde cae cada parada en el panel (px): lo usan el dibujo y los pilotos. */
export function boardStops(lines: readonly BoardLine[]): { x: number; y: number }[][] {
  const top = 30;
  const step = Math.min(30, Math.floor((BOARD_PX.h - top - 16) / Math.max(1, lines.length)));
  return lines.map((line, l) => {
    const n = line.stops.length;
    return line.stops.map((_, i) => ({
      x: Math.round(24 + (n > 1 ? (i / (n - 1)) * (BOARD_PX.w - 48) : (BOARD_PX.w - 48) / 2)),
      y: top + l * step + 8,
    }));
  });
}

/** El panel: cada línea del nivel, recta, con sus paradas en orden. Viejo, roto y con una pintada. */
export function paintBoard(
  ctx: CanvasRenderingContext2D,
  level: number,
  lines: readonly BoardLine[],
  seed: number,
): void {
  const { w, h } = BOARD_PX;
  const rng = new Random(seed);
  ctx.fillStyle = '#1a211e';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c9bf9c';
  ctx.fillRect(3, 3, w - 6, 16);
  ctx.fillStyle = '#1a1710';
  centred(ctx, t('landmark.boardTitle', { level }), w / 2, 7);

  const at = boardStops(lines);
  lines.forEach((line, l) => {
    const stops = at[l]!;
    const color = LINE_COLORS[l % LINE_COLORS.length]!;
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;
    ctx.fillStyle = color;
    ctx.fillRect(first.x, first.y - 1, last.x - first.x, 3);
    ctx.fillRect(4, first.y - 4, 9, 9);
    ctx.fillStyle = '#10100c';
    paintText(ctx, String(l + 1), 6, first.y - 3);
    const room = stops.length > 1 ? ((stops[1]!.x - first.x) * 2 - 6) | 0 : w - 40;
    line.stops.forEach((stop, i) => {
      const p = stops[i]!;
      ctx.fillStyle = color;
      ctx.fillRect(p.x - 3, p.y - 3, 7, 7);
      ctx.fillStyle = stop.here ? '#ff3020' : '#e8e2c8';
      ctx.fillRect(p.x - 1, p.y - 1, 3, 3);
      // Nombres alternos arriba y abajo, para que no se pisen; sin salirse del panel
      const name = fit(stationName(stop.name), Math.min(room, 90));
      const half = lineWidth(name) / 2;
      const x = Math.min(w - 3 - half, Math.max(15 + half, p.x));
      ctx.fillStyle = stop.here ? '#ff8a70' : '#d6cfae';
      centred(ctx, name, x, i % 2 === 0 ? p.y - 12 : p.y + 6);
    });
  });

  // La mugre, un desconchón que se ha llevado parte del esmalte y una pintada
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(${rng.int(20, 70)}, ${rng.int(16, 40)}, 8, ${rng.range(0.15, 0.55)})`;
    ctx.fillRect(rng.int(0, w), rng.int(0, h), rng.int(1, 3), rng.int(1, 4));
  }
  const cx = rng.pick([rng.int(8, 30), rng.int(w - 34, w - 12)]);
  ctx.fillStyle = '#4a4338';
  for (let i = 0; i < 46; i++)
    ctx.fillRect(cx + rng.int(-9, 9), h - 12 + rng.int(-9, 7), rng.int(2, 6), rng.int(1, 4));
  ctx.fillStyle = '#b0281c';
  const scrawl = t('landmark.scrawl');
  let x = Math.round(w / 2 - lineWidth(scrawl) / 2) + rng.int(-24, 24);
  for (const ch of scrawl) {
    const y = h - 11 + rng.int(-1, 1);
    paintText(ctx, ch, x, y);
    if (ch !== ' ' && rng.chance(0.3)) ctx.fillRect(x + 1, y + 7, 1, rng.int(2, 5));
    x += lineWidth(ch) + 1;
  }
}

// --- Mosaicos: se componen en una rejilla de teselas y cada una se pinta con su llaga ---

const TILE = 3;
const COLS = Math.floor(MOSAIC_PX.w / TILE);
const ROWS = Math.floor(MOSAIC_PX.h / TILE);

type Tiles = string[][];
type Fill = (x: number, y: number, w: number, h: number, color: string) => void;

const filler =
  (tiles: Tiles): Fill =>
  (x, y, w, h, color) => {
    for (let j = Math.max(0, y); j < Math.min(ROWS, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(COLS, x + w); i++) tiles[j]![i] = color;
  };

/** Alguien de pie, con abrigo y sin cara. */
function person(fill: Fill, x: number, feet: number, tall: number, coat: string): void {
  const head = feet - tall;
  // La cabeza redonda, sin cara, y el pelo encima
  fill(x - 1, head, 3, 1, '#2a2018');
  fill(x - 2, head + 1, 5, 2, '#b09a80');
  fill(x - 1, head + 3, 3, 1, '#b09a80');
  // Hombros anchos y abrigo
  fill(x - 3, head + 4, 7, 2, coat);
  fill(x - 2, head + 6, 5, tall - 8, coat);
  fill(x - 3, head + 6, 1, tall - 10, coat);
  fill(x + 3, head + 6, 1, tall - 10, coat);
  fill(x - 1, feet - 2, 1, 2, '#141210');
  fill(x + 1, feet - 2, 1, 2, '#141210');
}

const SCENES: readonly ((fill: Fill, rng: Random) => void)[] = [
  // El andén: una fila de viajeros sin cara y, al final, uno demasiado alto
  (fill, rng) => {
    fill(0, 0, COLS, ROWS, '#a39a6c');
    for (let y = 4; y < 21; y += 5) fill(0, y, COLS, 1, '#8e865c');
    fill(0, 2, COLS, 2, '#7c2a20');
    fill(0, 22, COLS, ROWS - 22, '#4a4034');
    fill(0, 22, COLS, 1, '#c8aa3c');
    for (let i = 0; i < 4; i++)
      person(fill, 6 + i * 7, 22, rng.int(13, 15), rng.pick(['#27324a', '#4c2a28', '#2c4230']));
    // El que no es como los demás: negro, sin hombros, hasta casi el techo
    fill(34, 4, 3, 3, '#0a090c');
    fill(33, 7, 4, 11, '#0a090c');
    fill(32, 10, 1, 11, '#0a090c');
    fill(37, 9, 1, 14, '#0a090c');
    fill(33, 18, 1, 4, '#0a090c');
    fill(35, 18, 1, 4, '#0a090c');
  },
  // La boca del túnel: dos faros como ojos y alguien que entra andando
  (fill) => {
    fill(0, 0, COLS, ROWS, '#7a5c40');
    // Primero todo el arco de piedra y luego el hueco, o las piedras lo taparían
    const halves = Array.from({ length: 14 }, (_, r) =>
      Math.round(Math.sqrt(14 * 14 - (14 - r - 1) ** 2)),
    );
    halves.forEach((half, r) => fill(21 - half - 2, 4 + r, half * 2 + 4, 2, '#b89c64'));
    halves.forEach((half, r) => fill(21 - half, 6 + r, half * 2, 1, '#0a0809'));
    fill(5, 19, 32, 5, '#0a0809');
    fill(15, 12, 3, 3, '#e8dca0');
    fill(25, 12, 3, 3, '#e8dca0');
    fill(16, 13, 1, 1, '#8a1810');
    fill(26, 13, 1, 1, '#8a1810');
    fill(0, 24, COLS, ROWS - 24, '#2e2620');
    for (let y = 18; y < ROWS; y++) {
      const spread = Math.round((y - 18) * 1.1) + 2;
      fill(21 - spread, y, 1, 1, '#8c8a84');
      fill(21 + spread, y, 1, 1, '#8c8a84');
    }
    person(fill, 21, 23, 10, '#2a3038');
  },
  // La escalera que solo baja, y la fila que baja por ella
  (fill, rng) => {
    fill(0, 0, COLS, ROWS, '#8c9c86');
    for (let k = 0; k < 9; k++) {
      const x = k * 5;
      const y = 13 + k * 2;
      fill(x, y, COLS - x, ROWS - y, k % 2 ? '#3c2620' : '#54362a');
      fill(x, y, 5, 1, '#c0a870');
    }
    fill(33, 22, 9, ROWS - 22, '#120808');
    for (let k = 0; k < 4; k++)
      person(fill, 5 + k * 9, 14 + k * 4, 11, rng.pick(['#1e1c22', '#33261e', '#22303a']));
    fill(36, 3, 2, 8, '#a81e12');
    fill(34, 9, 6, 1, '#a81e12');
    fill(35, 10, 4, 1, '#a81e12');
    fill(36, 11, 2, 1, '#a81e12');
  },
];

const shade = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number): number => Math.min(255, Math.max(0, Math.round(((n >> s) & 255) * k)));
  return `rgb(${c(16)}, ${c(8)}, ${c(0)})`;
};

export function paintMosaic(ctx: CanvasRenderingContext2D, subject: number, seed: number): void {
  const rng = new Random(seed);
  const tiles: Tiles = Array.from({ length: ROWS }, () => Array<string>(COLS).fill('#000000'));
  const fill = filler(tiles);
  SCENES[subject % SCENES.length]!(fill, rng);
  // Greca alrededor
  for (let i = 0; i < COLS; i++)
    for (const j of [0, 1, ROWS - 2, ROWS - 1])
      tiles[j]![i] = (i + j) % 4 < 2 ? '#8a7434' : '#23262c';
  for (let j = 0; j < ROWS; j++)
    for (const i of [0, 1, COLS - 2, COLS - 1])
      tiles[j]![i] = (i + j) % 4 < 2 ? '#8a7434' : '#23262c';

  // Teselas caídas: sueltas y, en una esquina, un buen trozo de yeso al aire
  const hole = { i: rng.chance(0.5) ? 4 : COLS - 6, j: rng.chance(0.5) ? 3 : ROWS - 5 };
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const fallen =
        rng.chance(0.012) || Math.hypot(i - hole.i, (j - hole.j) * 1.4) < rng.range(2.5, 6);
      // Cuanto más abajo, más comido por la humedad
      const damp = 1 - Math.max(0, j / ROWS - 0.6) * 0.35;
      const color = fallen ? '#6e665a' : tiles[j]![i]!;
      const k = fallen ? rng.range(0.6, 0.8) : rng.range(1.12, 1.34) * damp;
      // La llaga es el mismo color más oscuro: en negro se comería el dibujo
      ctx.fillStyle = shade(color, k * 0.68);
      ctx.fillRect(i * TILE, j * TILE, TILE, TILE);
      ctx.fillStyle = shade(color, k);
      ctx.fillRect(i * TILE, j * TILE, TILE - (fallen ? 0 : 1), TILE - (fallen ? 0 : 1));
    }
  // Churretes
  for (let k = 0; k < 9; k++) {
    ctx.fillStyle = `rgba(70, 34, 14, ${rng.range(0.2, 0.45)})`;
    ctx.fillRect(rng.int(4, MOSAIC_PX.w - 6), 0, rng.int(1, 2), rng.int(16, 70));
  }
}
