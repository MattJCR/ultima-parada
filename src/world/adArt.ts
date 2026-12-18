/**
 * Pintor de los carteles publicitarios y del plano de la red: texto con la fuente de píxeles del
 * juego y un dibujo sencillo, para que a 240 p se entiendan desde el andén. Envejecen con la
 * profundidad: amarillean, se rasgan y en lo más hondo alguien los ha tachado con algo rojo.
 */

import type { Random } from '../core/prng';
import type { SignLang } from '../gen/signLang';
import { AD_COPY, MAP_TITLE, adTier, type AdArtName } from './adCopy';
import { glyphOf } from './glyphs';
import { lineWidth, paintText } from './signFont';

type Ctx = CanvasRenderingContext2D;

export const AD_W = 64;
export const AD_H = 40;
/** El portacarteles del vagón es muy apaisado: el doble de ancho que el de pared. */
export const CAR_AD_W = 128;
export const CAR_AD_H = 16;
/** Hueco entre el nombre y la frase en el cartel del vagón. */
export const CAR_AD_GAP = 9;

/** Dibujos de 11 filas: `#` oscuro, `o` claro, `:` medio. */
const ART: Record<AdArtName, readonly string[]> = {
  cup: [
    '....o...o......',
    '...o...o.......',
    '....o...o......',
    '...............',
    '..#########....',
    '..#########.##.',
    '..#########..#.',
    '..#########.##.',
    '...#######.....',
    '....#####......',
    '.###########...',
  ],
  sea: [
    '......ooo......',
    '....ooooooo....',
    '...ooooooooo...',
    '..ooooooooooo..',
    '..ooooooooooo..',
    '###############',
    '...............',
    '::.::::.::::.::',
    '...............',
    '.::::.::::.:::.',
    '...............',
  ],
  bottle: [
    '......oo.......',
    '......##.......',
    '..o...##.......',
    '.....####...o..',
    '....######.....',
    '.o..oooooo.....',
    '....o#oo#o..o..',
    '....oooooo.....',
    '....######.....',
    '..o.######.....',
    '....######.....',
  ],
  moon: [
    '....###....ooo.',
    '..###........o.',
    '.###........o..',
    '.##........ooo.',
    '###............',
    '###......oo....',
    '###.......o....',
    '.##.....#.oo...',
    '.####..##......',
    '..#######......',
    '....###........',
  ],
  face: [
    'ooooooooooooooo',
    'oooooo###oooooo',
    'ooooo#####ooooo',
    'oooo#:::::#oooo',
    'oooo#:#:#:#oooo',
    'oooo#:::::#oooo',
    'ooooo::#::ooooo',
    'ooooo:::::ooooo',
    'oooooo:::oooooo',
    'ooo#########ooo',
    'oo###########oo',
  ],
  eye: [
    '...............',
    '.....#####.....',
    '...##ooooo##...',
    '..#ooo:::ooo#..',
    '.#ooo::#::ooo#.',
    '#oooo:###:oooo#',
    '.#ooo::#::ooo#.',
    '..#ooo:::ooo#..',
    '...##ooooo##...',
    '.....#####.....',
    '...............',
  ],
  train: [
    '...#########...',
    '..###########..',
    '..#:::###:::#..',
    '..#:::###:::#..',
    '..#:::###:::#..',
    '..###########..',
    '..#oo#####oo#..',
    '..###########..',
    '...#########...',
    '...##.....##...',
    '..##.......##..',
  ],
};

interface Palette {
  bg: string;
  ink: string;
  '#': string;
  o: string;
  ':': string;
}

const PALETTE: Record<AdArtName, Palette> = {
  cup: { bg: '#8a3c28', ink: '#f2e2c0', '#': '#f2e2c0', o: '#c8a088', ':': '#c8a088' },
  sea: { bg: '#3c7aa0', ink: '#fbf0d0', '#': '#1c3a58', o: '#f0c040', ':': '#a8d8e0' },
  bottle: { bg: '#c89c24', ink: '#231806', '#': '#24542f', o: '#e8e4cc', ':': '#24542f' },
  moon: { bg: '#232c52', ink: '#e4e0f0', '#': '#e8dc90', o: '#9aa4d0', ':': '#9aa4d0' },
  face: { bg: '#cabd9a', ink: '#1c160c', '#': '#2a2218', o: '#a89c7c', ':': '#d8ccb0' },
  eye: { bg: '#121216', ink: '#dcd6c6', '#': '#08080a', o: '#dcd6c6', ':': '#4a7c94' },
  train: { bg: '#a83c2c', ink: '#f4ecd8', '#': '#e4dcc4', o: '#ffd060', ':': '#1c2436' },
};

const RED = '#8c0c08';

/** Cuánto suben y bajan las letras de un texto respecto a su línea (tildes, kanji). */
function extent(text: string): { top: number; bottom: number } {
  let top = 0;
  let bottom = 7;
  for (const ch of text) {
    const g = glyphOf(ch);
    if (!g) continue;
    top = Math.min(top, g.top);
    bottom = Math.max(bottom, g.top + g.rows.length);
  }
  return { top, bottom };
}

function centred(ctx: Ctx, text: string, y: number, color: string): void {
  ctx.fillStyle = color;
  paintText(ctx, text, Math.round((AD_W - lineWidth(text)) / 2), y);
}

function picture(ctx: Ctx, art: AdArtName, y: number): { x: number; y: number } {
  const rows = ART[art];
  const x = Math.round((AD_W - rows[0]!.length) / 2);
  const palette = PALETTE[art];
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ink = row[i] as '#' | 'o' | ':' | '.';
      if (ink === '.') continue;
      ctx.fillStyle = palette[ink];
      ctx.fillRect(x + i, y + j, 1, 1);
    }
  });
  return { x, y };
}

/** Un mordisco del borde: qué columnas faltan en cada fila, con el canto blanco del papel. */
function tear(
  ctx: Ctx,
  rng: Random,
  left: boolean,
  y: number,
  widths: readonly number[],
  across = AD_W,
): void {
  widths.forEach((width, j) => {
    const w = Math.max(1, width + rng.int(-1, 1));
    ctx.fillStyle = '#2a2620'; // la pared sucia de detrás
    ctx.fillRect(left ? 0 : across - w, y + j, w, 1);
    ctx.fillStyle = '#d8d0bc';
    ctx.fillRect(left ? w : across - w - 1, y + j, 1, 1);
  });
}

/**
 * Papel viejo: motas, y desde el nivel 3, amarillo y roto. El desgarrón va donde no hay texto: en
 * el cartel de pared, un mordisco a media altura; en el del vagón, apenas una esquina.
 */
function age(ctx: Ctx, rng: Random, level: number, h: number, rip: 'side' | 'corner'): void {
  const width = rip === 'corner' && h === CAR_AD_H ? CAR_AD_W : AD_W;
  if (level >= 3) {
    ctx.fillStyle = `rgba(110,86,30,${0.08 * (level - 2)})`;
    ctx.fillRect(0, 0, width, h);
  }
  for (let k = 0; k < ((40 + level * 45) * width) / AD_W; k++) {
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.2)';
    ctx.fillRect(rng.int(0, width - 1), rng.int(0, h - 1), rng.int(1, 3), 1);
  }
  if (level < 3) return;
  const left = rng.chance(0.5);
  if (rip === 'corner') tear(ctx, rng, left, h - 3, [1, 2, 3], width);
  else {
    const half = level + 2;
    const widths = Array.from({ length: half * 2 - 1 }, (_, j) => half - Math.abs(j - half + 1));
    tear(ctx, rng, left, rng.int(13, 17) - (level - 3), widths);
  }
}

/** Chorretones que bajan desde el canto de arriba. */
function drips(ctx: Ctx, rng: Random, n: number, max: number, across = AD_W): void {
  ctx.fillStyle = RED;
  for (let k = 0; k < n; k++) {
    const x = rng.int(2, across - 4);
    const len = rng.int(3, max);
    ctx.fillRect(x - 1, 0, rng.int(3, 4), 1);
    ctx.fillRect(x, 1, 1, len);
    ctx.fillRect(x, len, 2, 2);
  }
}

/** Un aspa gruesa de brocha. */
function cross(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = RED;
  for (let k = -r; k <= r; k++) {
    ctx.fillRect(x + k, y + k, 1, 1);
    ctx.fillRect(x + k, y - k, 1, 1);
  }
}

/** Cartel de pared de 64 × 40 px. `n` (0..3) elige el anuncio. */
export function paintWallAd(ctx: Ctx, lang: SignLang, n: number, level: number, rng: Random): void {
  const tier = adTier(level);
  const copy = AD_COPY[lang][tier][n % 4]!;
  const palette = PALETTE[copy.art];
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, AD_W, AD_H);

  const head = extent(copy.head);
  const foot = extent(copy.foot);
  const headY = 2 - head.top;
  const footY = AD_H - 1 - foot.bottom;
  const from = headY + head.bottom;
  const art = picture(
    ctx,
    copy.art,
    from + Math.max(0, Math.floor((footY + foot.top - from - 11) / 2)),
  );
  // En lo hondo, a los retratos les han tachado los ojos y el anuncio del ojo, entero
  if (tier === 2 && copy.art === 'face') {
    cross(ctx, art.x + 6, art.y + 4, 1);
    cross(ctx, art.x + 8, art.y + 4, 1);
  }
  age(ctx, rng, level, AD_H, 'side');
  if (tier === 2) drips(ctx, rng, level - 1, 14);
  // Las letras, encima de todo: tienen que seguir leyéndose
  centred(ctx, copy.head, headY, palette.ink);
  centred(ctx, copy.foot, footY, palette.ink);
}

/** Cartel apaisado sobre las ventanas del vagón: el nombre y la frase, seguidos. */
export function paintCarAd(ctx: Ctx, lang: SignLang, n: number, level: number, rng: Random): void {
  const tier = adTier(level);
  const copy = AD_COPY[lang][tier][n % 4]!;
  const palette = PALETTE[copy.art];
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, CAR_AD_W, CAR_AD_H);
  age(ctx, rng, level, CAR_AD_H, 'corner');
  if (tier === 2 && rng.chance(0.7)) drips(ctx, rng, 3, 8, CAR_AD_W);
  const { top, bottom } = extent(copy.head + copy.foot);
  const y = Math.floor((CAR_AD_H - (bottom - top)) / 2) - top;
  const head = lineWidth(copy.head);
  const x = Math.round((CAR_AD_W - head - CAR_AD_GAP - lineWidth(copy.foot)) / 2);
  ctx.fillStyle = palette.ink;
  paintText(ctx, copy.head, x, y);
  ctx.fillRect(x + head + Math.floor(CAR_AD_GAP / 2) - 1, Math.floor(CAR_AD_H / 2) - 1, 2, 2);
  paintText(ctx, copy.foot, x + head + CAR_AD_GAP, y);
}

/** Recorridos del plano: puntos (x, y) unidos por tramos rectos o a 45°. */
const ROUTES: readonly { color: string; points: readonly (readonly [number, number])[] }[] = [
  {
    color: '#c03030',
    points: [
      [4, 20],
      [18, 20],
      [28, 30],
      [58, 30],
    ],
  },
  {
    color: '#2a4a9a',
    points: [
      [12, 15],
      [12, 26],
      [22, 36],
      [44, 36],
    ],
  },
  {
    color: '#2c7a44',
    points: [
      [58, 16],
      [44, 16],
      [34, 26],
      [34, 36],
    ],
  },
];

const STOPS: readonly (readonly [number, number])[] = [
  [4, 20],
  [18, 20],
  [28, 30],
  [42, 30],
  [58, 30],
  [12, 15],
  [22, 36],
  [44, 36],
  [58, 16],
  [44, 16],
  [34, 26],
];

/** Plano de la red (64 × 40). Cuanto más abajo, más paradas tachadas. */
export function paintWallMap(ctx: Ctx, lang: SignLang, level: number, rng: Random): void {
  ctx.fillStyle = '#d8d4c0';
  ctx.fillRect(0, 0, AD_W, AD_H);
  const title = MAP_TITLE[lang];
  const { top, bottom } = extent(title);
  ctx.fillStyle = '#20242a';
  ctx.fillRect(0, 0, AD_W, bottom - top + 2);
  centred(ctx, title, 1 - top, '#f0ecd8');

  for (const route of ROUTES) {
    ctx.fillStyle = route.color;
    route.points.slice(1).forEach(([x1, y1], i) => {
      const [x0, y0] = route.points[i]!;
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 0; k <= steps; k++) {
        const x = Math.round(x0 + ((x1 - x0) * k) / steps);
        const y = Math.round(y0 + ((y1 - y0) * k) / steps);
        ctx.fillRect(x, y, 2, 2);
      }
    });
  }
  for (const [x, y] of STOPS) {
    ctx.fillStyle = '#20242a';
    ctx.fillRect(x - 1, y - 1, 4, 4);
    ctx.fillStyle = '#f4f4ea';
    ctx.fillRect(x, y, 2, 2);
  }
  // «Usted está aquí»
  const here = STOPS[rng.int(0, STOPS.length - 1)]!;
  ctx.fillStyle = '#e01810';
  ctx.fillRect(here[0] - 2, here[1] - 2, 6, 6);
  ctx.fillStyle = '#ffe040';
  ctx.fillRect(here[0], here[1], 2, 2);

  for (let k = 0; k < (level - 2) * 2; k++) {
    const [x, y] = STOPS[rng.int(0, STOPS.length - 1)]!;
    if (x !== here[0] || y !== here[1]) cross(ctx, x, y, 3);
  }
  age(ctx, rng, level, AD_H, 'corner');
  if (adTier(level) === 2) drips(ctx, rng, level - 2, 22);
}
