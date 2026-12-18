/**
 * El soporte de cada cartel de estación, según el metro en que se inspira la estación: azulejo y
 * placa azul (Madrid), esmalte con la barra del nombre (Londres), placa blanca con banda de línea
 * (Tokio), tablilla de mosaico (Nueva York), franjas de los 70, mármol y bronce (soviético) y
 * tablones con letra de plantilla (refugio). Todos viejos: mugre, óxido, desconchones y chorretones
 * que crecen con la profundidad. Los emblemas son propios, ninguno copia la marca de un metro real.
 * Solo pinta el fondo; la letra la pone `signFont.ts`.
 */
import { Random } from '../core/prng';
import type { StyleId } from '../gen/styles';

export const SIGN_W = 128;
export const SIGN_H = 64;

/** Alto que ocupan las filas del nombre y las demás (px del lienzo). */
export interface SignBands {
  head?: [number, number];
  rest?: [number, number];
}

export interface SignDress {
  /** Margen de arriba y de abajo para el texto. */
  top: number;
  bottom: number;
  /** Hueco de más bajo el nombre, para el canto de su placa o banda (px). */
  headGap: number;
  /** Tinta del nombre y del resto. */
  head: string;
  rest: string;
  /** Sombra de 1 px (letras de metal). */
  shadow?: string;
  /** Letra de plantilla: las grandes llevan los puentes. */
  stencil?: boolean;
  /** Llagas del mosaico por encima de las letras grandes. */
  grout?: string;
}

/** Medidas y tintas de cada cartel (lo que no depende de dónde caiga el texto). */
export const DRESS: Record<StyleId, SignDress> = {
  es: { top: 6, bottom: 58, headGap: 3, head: '#ece8d8', rest: '#10285c' },
  uk: { top: 6, bottom: 58, headGap: 3, head: '#e8e2cc', rest: '#101f4a' },
  jp: { top: 6, bottom: 59, headGap: 3, head: '#141414', rest: '#e8ece8' },
  us: {
    top: 7,
    bottom: 58,
    headGap: 1,
    head: '#e4d9b4',
    rest: '#d8cda8',
    grout: 'rgba(8,16,12,0.45)',
  },
  retro: { top: 6, bottom: 55, headGap: 1, head: '#f0d69a', rest: '#e0b868' },
  soviet: { top: 6, bottom: 58, headGap: 0, head: '#e8c66a', rest: '#c9a455', shadow: '#0c0302' },
  ww2: { top: 7, bottom: 59, headGap: 1, head: '#d6cc9c', rest: '#c2b888', stencil: true },
};

type Ctx = CanvasRenderingContext2D;

const fill = (ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

/** Motas sueltas: el grano del material. */
function grain(ctx: Ctx, rng: Random, color: string, amount: number): void {
  ctx.fillStyle = color;
  for (let i = 0; i < amount; i++)
    ctx.fillRect(rng.int(0, SIGN_W - 1), rng.int(0, SIGN_H - 1), 1, 1);
}

/** Azulejos o teselas de `size` px, cada uno de un tono. */
function tiles(
  ctx: Ctx,
  rng: Random,
  size: number,
  shades: readonly string[],
  grout: string,
): void {
  fill(ctx, grout, 0, 0, SIGN_W, SIGN_H);
  for (let y = 0; y < SIGN_H; y += size)
    for (let x = 0; x < SIGN_W; x += size)
      fill(ctx, shades[rng.int(0, shades.length - 1)]!, x, y, size - 1, size - 1);
}

/** Una estrella de 7 × 7 px. */
function star(ctx: Ctx, color: string, x: number, y: number): void {
  const rows = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];
  rows.forEach((row, j) =>
    [...row].forEach((c, i) => c === '#' && fill(ctx, color, x + i, y + j, 1, 1)),
  );
}

const PAINT: Record<StyleId, (ctx: Ctx, rng: Random, bands: SignBands) => void> = {
  es(ctx, rng, { head }) {
    tiles(ctx, rng, 8, ['#c8c2b0', '#bfb9a6', '#cec8b8', '#b4ad9a'], '#8a8474');
    if (head) {
      fill(ctx, '#0c2150', 3, head[0] - 2, SIGN_W - 6, head[1] - head[0] + 4);
      fill(ctx, '#143a7e', 4, head[0] - 1, SIGN_W - 8, head[1] - head[0] + 2);
      grain(ctx, rng, 'rgba(120,150,220,0.14)', 120);
      fill(ctx, '#8a1c18', 3, head[1] + 2, SIGN_W - 6, 1);
    }
    for (const [x, y, w, h] of [
      [0, 0, SIGN_W, 2],
      [0, SIGN_H - 2, SIGN_W, 2],
      [0, 0, 2, SIGN_H],
      [SIGN_W - 2, 0, 2, SIGN_H],
    ] as const)
      fill(ctx, '#10285c', x, y, w, h);
  },

  uk(ctx, rng, { head }) {
    fill(ctx, '#c9c2ac', 0, 0, SIGN_W, SIGN_H);
    grain(ctx, rng, 'rgba(90,70,40,0.16)', 420);
    if (head) {
      const [a, b] = [head[0] - 1, head[1] + 1];
      fill(ctx, '#8e1f1c', 0, a - 2, SIGN_W, 2);
      fill(ctx, '#14285c', 0, a, SIGN_W, b - a);
      fill(ctx, '#8e1f1c', 0, b, SIGN_W, 2);
      grain(ctx, rng, 'rgba(0,0,0,0.22)', 160);
    }
    ctx.strokeStyle = '#2a2a2a';
    ctx.strokeRect(0.5, 0.5, SIGN_W - 1, SIGN_H - 1);
  },

  jp(ctx, rng, { rest }) {
    fill(ctx, '#c6c8be', 0, 0, SIGN_W, SIGN_H);
    grain(ctx, rng, 'rgba(70,70,60,0.14)', 360);
    fill(ctx, '#174f8e', 0, 0, SIGN_W, 3);
    if (rest) {
      fill(ctx, '#174f8e', 0, rest[0] - 1, SIGN_W, SIGN_H - rest[0] + 1);
      fill(ctx, '#c9992a', 0, rest[0] - 2, SIGN_W, 1);
    } else fill(ctx, '#174f8e', 0, SIGN_H - 6, SIGN_W, 6);
  },

  us(ctx, rng) {
    tiles(ctx, rng, 4, ['#1c3426', '#213c2c', '#182d22', '#264230'], '#0c1610');
    // Cenefa: dos hileras de teselas, ocre y teja, con un dado en cada esquina
    for (let x = 0; x < SIGN_W; x += 4)
      for (const y of [0, SIGN_H - 4])
        fill(ctx, (x / 4) % 4 === 0 ? '#8a3c24' : rng.pick(['#9a7a2c', '#86681f']), x, y, 3, 3);
    for (let y = 4; y < SIGN_H - 4; y += 4)
      for (const x of [0, SIGN_W - 4])
        fill(ctx, (y / 4) % 4 === 0 ? '#8a3c24' : rng.pick(['#9a7a2c', '#86681f']), x, y, 3, 3);
    ctx.strokeStyle = '#7a3420';
    ctx.strokeRect(5.5, 5.5, SIGN_W - 11, SIGN_H - 11);
  },

  retro(ctx, rng) {
    fill(ctx, '#3c200e', 0, 0, SIGN_W, SIGN_H);
    grain(ctx, rng, 'rgba(0,0,0,0.25)', 500);
    fill(ctx, '#a85a14', 0, 1, SIGN_W, 3);
    fill(ctx, '#a85a14', 0, SIGN_H - 8, SIGN_W, 3);
    fill(ctx, '#b98a24', 0, SIGN_H - 5, SIGN_W, 2);
    fill(ctx, '#9a8450', 0, SIGN_H - 3, SIGN_W, 1);
    // Esquinas redondeadas de la placa
    for (const [x, y] of [
      [0, 0],
      [SIGN_W - 3, 0],
      [0, SIGN_H - 3],
      [SIGN_W - 3, SIGN_H - 3],
    ] as const)
      fill(ctx, '#0e0a06', x, y, 3, 3);
  },

  soviet(ctx, rng) {
    fill(ctx, '#2e100e', 0, 0, SIGN_W, SIGN_H);
    grain(ctx, rng, 'rgba(120,40,30,0.35)', 700);
    // Vetas del mármol
    for (let vein = 0; vein < 7; vein++) {
      let x = rng.int(0, SIGN_W - 1);
      let y = rng.int(0, SIGN_H - 1);
      for (let n = 0; n < 40; n++) {
        fill(ctx, 'rgba(190,140,130,0.16)', x, y, 2, 1);
        x += rng.int(0, 2);
        y += rng.int(-1, 1);
      }
    }
    ctx.strokeStyle = '#8a6a26';
    ctx.strokeRect(1.5, 1.5, SIGN_W - 3, SIGN_H - 3);
    ctx.strokeStyle = '#5a4214';
    ctx.strokeRect(3.5, 3.5, SIGN_W - 7, SIGN_H - 7);
    star(ctx, '#8e1c14', 6, 6);
    star(ctx, '#8e1c14', SIGN_W - 13, 6);
  },

  ww2(ctx, rng) {
    // Tablones pintados, cada uno de un tono, con su veta y sus clavos
    for (let y = 0; y < SIGN_H; y += 16) {
      fill(ctx, rng.pick(['#34362a', '#2e3025', '#3a3a2c', '#2a2c22']), 0, y, SIGN_W, 15);
      fill(ctx, '#0e0f0b', 0, y + 15, SIGN_W, 1);
      for (let n = 0; n < 14; n++)
        fill(
          ctx,
          'rgba(0,0,0,0.3)',
          rng.int(0, SIGN_W - 20),
          y + rng.int(1, 13),
          rng.int(6, 24),
          1,
        );
      for (const x of [3, SIGN_W - 5]) fill(ctx, '#17130f', x, y + 7, 2, 2);
    }
    fill(ctx, '#63221a', 0, 1, SIGN_W, 4);
    grain(ctx, rng, 'rgba(10,10,6,0.45)', 500);
  },
};

/** Lo que el tiempo le ha hecho: va debajo de la letra, que tiene que seguir leyéndose. */
function age(ctx: Ctx, rng: Random, level: number): void {
  const worn = Math.min(1, Math.max(0, (level - 1) / 4));
  // Cuanto más abajo, más apagado y más comido por la humedad
  fill(ctx, `rgba(24,14,6,${(0.22 * worn).toFixed(3)})`, 0, 0, SIGN_W, SIGN_H);
  for (let n = 0; n < Math.round(5 * worn); n++) {
    const x = rng.int(0, SIGN_W - 1);
    const y = rng.pick([rng.int(0, 10), rng.int(SIGN_H - 14, SIGN_H - 1)]);
    for (let m = 0; m < 90; m++)
      fill(ctx, 'rgba(38,20,6,0.3)', x + rng.int(-11, 11), y + rng.int(-6, 6), 2, 2);
  }
  // Mugre que se come los bordes
  for (let k = 0; k < 9; k++) {
    const a = (1 - k / 9) * (0.12 + 0.12 * worn);
    ctx.strokeStyle = `rgba(14,10,4,${a.toFixed(3)})`;
    ctx.strokeRect(k + 0.5, k + 0.5, SIGN_W - 1 - 2 * k, SIGN_H - 1 - 2 * k);
  }
  // Manchas
  for (let n = 0; n < 3 + Math.round(6 * worn); n++) {
    const x = rng.int(0, SIGN_W - 1);
    const y = rng.int(0, SIGN_H - 1);
    for (let m = 0; m < 40; m++)
      fill(ctx, 'rgba(46,30,10,0.16)', x + rng.int(-7, 7), y + rng.int(-4, 4), 2, 2);
  }
  // Chorretones desde el canto de arriba
  for (let n = 0; n < 4 + Math.round(8 * worn); n++) {
    const x = rng.int(3, SIGN_W - 4);
    const long = rng.int(8, 24 + Math.round(30 * worn));
    fill(ctx, 'rgba(40,22,8,0.3)', x, 0, rng.int(1, 2), long);
  }
  // Los cuatro tornillos, con su óxido y la lágrima que deja
  for (const [x, y] of [
    [3, 3],
    [SIGN_W - 6, 3],
    [3, SIGN_H - 6],
    [SIGN_W - 6, SIGN_H - 6],
  ] as const) {
    fill(ctx, 'rgba(110,52,16,0.55)', x - 1, y - 1, 5, 5);
    fill(ctx, '#1c1712', x, y, 3, 3);
    fill(ctx, 'rgba(120,56,14,0.5)', x + 1, y + 3, 1, rng.int(3, 7 + Math.round(10 * worn)));
  }
  // Desconchones en los cantos: chapa negra y su cerco de óxido
  for (let n = 0; n < 2 + Math.round(9 * worn); n++) {
    const edge = rng.int(0, 3);
    const cx = edge === 0 ? 1 : edge === 1 ? SIGN_W - 2 : rng.int(4, SIGN_W - 5);
    const cy = edge === 2 ? 1 : edge === 3 ? SIGN_H - 2 : rng.int(4, SIGN_H - 5);
    for (let m = 0; m < 9; m++)
      fill(ctx, 'rgba(116,58,18,0.75)', cx + rng.int(-4, 3), cy + rng.int(-3, 2), 2, 2);
    for (let m = 0; m < 6; m++)
      fill(ctx, '#14100c', cx + rng.int(-2, 2), cy + rng.int(-2, 1), 2, 1);
  }
}

/** Pinta el soporte ya envejecido y devuelve cómo va la letra. */
export function dressSign(
  ctx: Ctx,
  style: StyleId,
  bands: SignBands,
  seed: number,
  level: number,
): SignDress {
  const rng = new Random(seed);
  PAINT[style](ctx, rng, bands);
  age(ctx, rng, level);
  return DRESS[style];
}
