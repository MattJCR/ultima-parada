import { Random } from '../../core/prng';
import { STYLES, type StyleId } from '../../gen/styles';
import { LANG_OF } from '../../gen/signLang';
import { ART, adRect } from './art';
import { Painter, type Surface } from './painter';
import { SEG_M } from './plan';
import { RAIL_BED, type HalfSegment } from './tunnel';

/**
 * La estación que se ve por las ventanas, por medios segmentos de 16 m: a la derecha (+x, el lado
 * de las puertas) el andén; a la izquierda, la pared del otro lado de la vía. Cada estilo tiene su
 * azulejo, sus columnas y su mobiliario. Los rótulos usan la superficie `name`, así que la misma
 * geometría sirve para todas las estaciones de un estilo.
 */

/** Los segmentos de los extremos llevan la pared que cierra la estación. */
export type StationPart = 'first' | 'mid' | 'last';
export const STATION_VARIANTS = 4;

/** Cara del andén junto a las vías, pared del fondo y pared de enfrente. */
export const EDGE_X = 1.75;
export const BACK_X = 5.6;
export const FAR_X = 3.3;
/** El andén queda un pelo por debajo del suelo del vagón. */
const FLOOR_Y = -0.04;
const CEIL_Y = 3.35;

const VAULTED: readonly StyleId[] = ['es', 'uk', 'ww2', 'soviet'];
const FRAME = 0x1e2024;
const METAL = 0x767a80;

const hex = ([r, g, b]: readonly [number, number, number]): number => (r << 16) | (g << 8) | b;

const tiles = (tile: number): Surface =>
  tile === 0 ? 'wall' : tile <= 8 ? 'tile8' : tile <= 16 ? 'tile16' : 'tile32';

interface Ctx {
  p: Painter;
  style: StyleId;
  rng: Random;
  lamps: HalfSegment['lamps'];
}

/** Cartel publicitario con su marco, en una pared mirando a las vías. */
function poster(c: Ctx, side: number, x: number, z: number, n: number, k = 1): void {
  const { p } = c;
  const w = k * 1.9;
  const h = k * 1.2;
  const y = 1.4;
  p.box(
    'flat',
    side * x,
    side * (x - 0.04),
    y - h / 2 - 0.07,
    y + h / 2 + 0.07,
    z - w / 2 - 0.07,
    z + w / 2 + 0.07,
    FRAME,
  );
  p.panel('ads', side, side * (x - 0.05), y, z, w, h, adRect(LANG_OF[c.style], n));
}

/** Rótulo con el nombre de la estación. */
function nameSign(c: Ctx, side: number, x: number, y: number, z: number, w = 3.4): void {
  const { p } = c;
  const h = w * (24 / 128);
  p.box(
    'flat',
    side * x,
    side * (x - 0.05),
    y - h / 2 - 0.06,
    y + h / 2 + 0.06,
    z - w / 2 - 0.06,
    z + w / 2 + 0.06,
    FRAME,
  );
  p.panel('name', side, side * (x - 0.06), y, z, w, h, [0, 0, 1, 1], { glow: true, k: 0.85 });
}

/** Rótulo de salida: caja verde colgada o pegada, con las letras encendidas. */
function exitSign(c: Ctx, x: number, y: number, z: number): void {
  const { p } = c;
  p.box('flat', x, x + 0.05, y - 0.32, y + 0.32, z - 0.95, z + 0.95, 0x14603a);
  p.panel('art', 1, x - 0.01, y, z, 1.8, 0.6, ART.exit, { glow: true });
}

/** La escalera de salida: un hueco en la pared con peldaños que suben hacia una luz. */
function stairway(c: Ctx, z: number): void {
  const { p } = c;
  const x = BACK_X;
  const half = 1.6;
  p.box('flat', x - 0.02, x - 0.03, FLOOR_Y, 2.18, z - half, z + half, 0x0b0d12, { glow: true });
  // Peldaños: contrahuella en sombra y el canto claro, que es lo que dibuja la escalera
  for (let i = 0; i < 8; i++) {
    const y = FLOOR_Y + i * 0.22;
    const z0 = z - half + 0.12 + i * 0.3;
    const out = 0.34 - i * 0.035;
    p.box('flat', x - 0.03, x - out, y, y + 0.16, z0, z + half - 0.12, 0x5a5650, {
      k: 1 - i * 0.07,
    });
    p.box('flat', x - 0.03, x - out - 0.02, y + 0.16, y + 0.22, z0, z + half - 0.12, 0xc8c0a8, {
      glow: true,
      k: 0.55 - i * 0.045,
    });
    // Pasamanos
    p.box('flat', x - out - 0.06, x - out - 0.02, y + 0.95, y + 1.02, z0, z0 + 0.34, METAL);
  }
  // La luz de arriba
  p.halo(x - 0.45, 1.95, z + 0.9, 1.8, 1.1, 0xffe0a0, 0.4);
  p.light(x - 0.7, 2.1, z + 0.8, 0xffd890, 1.4, 3.2);
  // Jambas y dintel
  for (const side of [z - half - 0.14, z + half])
    p.box('flat', x - 0.4, x, FLOOR_Y, 2.26, side, side + 0.14, METAL);
  p.box('flat', x - 0.4, x, 2.18, 2.32, z - half - 0.14, z + half + 0.14, METAL);
  exitSign(c, x - 0.45, 2.66, z);
}

/** Una columna del andén, según el estilo. */
function column(c: Ctx, x: number, z: number): void {
  const { p, style } = c;
  const look = STYLES[style];
  const top = CEIL_Y;
  const post = (
    half: number,
    color: number,
    surface: Surface = 'flat',
    y0 = FLOOR_Y,
    y1 = top,
  ): void => p.box(surface, x - half, x + half, y0, y1, z - half, z + half, color, { skip: 'tb' });
  if (style === 'soviet') {
    post(0.3, 0xb8988a, 'wall');
    post(0.36, 0x6a3a30, 'flat', FLOOR_Y, 0.25);
    post(0.37, 0xc8a050, 'flat', 2.75, 2.88);
    post(0.42, 0xd8c8a8, 'flat', 2.88, 3.05);
  } else if (style === 'uk') {
    post(0.09, 0x2c4a3c);
    post(0.15, 0x2c4a3c, 'flat', FLOOR_Y, 0.4);
    post(0.14, 0xc83028, 'flat', 1.5, 1.62);
    post(0.2, 0x2c4a3c, 'flat', 2.9, 3.0);
  } else if (style === 'jp') {
    post(0.2, 0xe4e6ea, 'tile8');
    post(0.215, 0x1a5ea8, 'flat', 1.45, 1.6);
  } else if (style === 'us') {
    // Perfil en H remachado
    for (const dz of [-0.14, 0.11])
      p.box('flat', x - 0.14, x + 0.14, FLOOR_Y, top, z + dz, z + dz + 0.04, 0x3a6a4c);
    p.box('flat', x - 0.03, x + 0.03, FLOOR_Y, top, z - 0.1, z + 0.11, 0x2e5a40);
  } else if (style === 'es') {
    post(0.2, 0xe8e8e4, 'tile8');
    post(0.215, 0x1a3f8f, 'flat', 1.4, 1.55);
    post(0.23, 0x2a2c30, 'flat', FLOOR_Y, 0.2);
  } else if (style === 'retro') {
    post(0.27, 0x9a8a72, 'wall');
    post(0.29, look.stripe, 'flat', 1.2, 1.34);
  } else {
    post(0.26, 0x8a5a44, 'tile16');
    post(0.3, 0x55524a, 'flat', FLOOR_Y, 0.35);
  }
}

function bench(c: Ctx, z: number): void {
  const { p, style } = c;
  const wood = style === 'jp' || style === 'us' ? 0x6a7c8c : 0x7a5230;
  const x = BACK_X;
  if (style === 'ww2') {
    // Literas del refugio
    for (const dz of [0, 1.9])
      p.box('flat', x - 0.75, x - 0.69, FLOOR_Y, 2.1, z + dz, z + dz + 0.06, METAL);
    for (const y of [0.3, 1.05, 1.8]) {
      p.box('flat', x - 0.75, x - 0.02, y, y + 0.06, z, z + 1.96, METAL);
      p.box('flat', x - 0.72, x - 0.05, y + 0.06, y + 0.16, z + 0.05, z + 1.9, 0x6a6a52);
      p.box('flat', x - 0.6, x - 0.1, y + 0.16, y + 0.26, z + 0.1, z + 0.45, 0xb0aa98);
    }
    return;
  }
  p.box('flat', x - 0.6, x - 0.12, 0.36, 0.44, z, z + 1.9, wood);
  p.box('flat', x - 0.14, x - 0.06, 0.52, 0.98, z, z + 1.9, wood);
  for (const dz of [0.1, 0.92, 1.74]) {
    p.box('flat', x - 0.55, x - 0.49, FLOOR_Y, 0.36, z + dz, z + dz + 0.06, FRAME);
    p.box('flat', x - 0.14, x - 0.08, FLOOR_Y, 0.9, z + dz, z + dz + 0.06, FRAME);
  }
}

/** Techo: bóveda o losa con vigas. `side` = ±1 y `wall` = hasta dónde llega. */
function roof(c: Ctx, side: number, wall: number): void {
  const { p, style } = c;
  const ceil = hex(STYLES[style].ceil);
  const arc: [number, number][] = VAULTED.includes(style)
    ? [
        [wall, 2.55],
        [wall - 0.35, 3.15],
        [wall - 1.1, 3.6],
        [wall - 2.3, 3.85],
        [0, 3.95],
      ]
    : [
        [wall, CEIL_Y],
        [0, CEIL_Y],
      ];
  for (let i = 0; i + 1 < arc.length; i++) {
    const [x0, y0] = arc[i]!;
    const [x1, y1] = arc[i + 1]!;
    p.quad(
      'wall',
      [
        [side * x0, y0, 0],
        [side * x0, y0, SEG_M],
        [side * x1, y1, SEG_M],
        [side * x1, y1, 0],
      ],
      ceil,
      { k: 1.4 },
    );
    // Arcos o vigas cada 4 m
    for (const z of [0, 4, 8, 12])
      p.quad(
        'flat',
        [
          [side * x0, y0 - 0.12, z],
          [side * x0, y0 - 0.12, z + 0.25],
          [side * x1, y1 - 0.12, z + 0.25],
          [side * x1, y1 - 0.12, z],
        ],
        ceil,
        { k: 1.8 },
      );
  }
}

/** Pared alicatada de una estación: zócalo, azulejo y franja. */
function tiledWall(c: Ctx, side: number, x: number, y0: number): void {
  const { p, style } = c;
  const look = STYLES[style];
  const surface = tiles(look.tile);
  p.quad(
    surface,
    [
      [side * x, y0, 0],
      [side * x, y0, SEG_M],
      [side * x, 3.4, SEG_M],
      [side * x, 3.4, 0],
    ],
    hex(look.wall),
  );
  p.box('flat', side * x, side * (x - 0.025), y0, 0.32, 0, SEG_M, hex(look.floor), {
    skip: 'sn',
    k: 0.7,
  });
  p.box('flat', side * x, side * (x - 0.02), 2.22, 2.4, 0, SEG_M, look.stripe, { skip: 'sn' });
  p.box('flat', side * x, side * (x - 0.02), 2.45, 2.49, 0, SEG_M, look.stripe, {
    skip: 'sn',
    k: 0.6,
  });
}

/** Fluorescentes del techo en x = `side·x`, con su luz (también la de los segmentos vecinos). */
function tubes(c: Ctx, side: number, x: number): void {
  const { p, style } = c;
  const color = STYLES[style].light;
  for (let z = -2; z < SEG_M + 4; z += 4) {
    p.light(side * (x - 0.15), 2.75, z + 0.6, color, 1.25, 5.2);
    if (z < 0 || z >= SEG_M) continue;
    p.box('flat', side * x, side * (x - 0.14), 2.93, 3.01, z, z + 1.2, color, { glow: true });
    p.box('flat', side * (x + 0.02), side * (x - 0.16), 3.01, 3.07, z - 0.04, z + 1.24, METAL);
    for (const dz of [0.1, 1.06])
      p.box(
        'flat',
        side * (x - 0.06),
        side * (x - 0.08),
        3.07,
        CEIL_Y,
        z + dz,
        z + dz + 0.02,
        FRAME,
      );
    p.halo(side * (x - 0.2), 2.95, z + 0.6, 2, 0.6, color, 0.22);
    c.lamps.push({ z: z + 0.6, color });
  }
}

/** La pared que cierra la estación en un extremo. */
function portal(c: Ctx, side: number, z: number, outer: number, inner: number): void {
  const { p, style } = c;
  p.quad(
    tiles(STYLES[style].tile),
    [
      [side * inner, RAIL_BED, z],
      [side * outer, RAIL_BED, z],
      [side * outer, 4.1, z],
      [side * inner, 4.1, z],
    ],
    hex(STYLES[style].wall),
    { k: 0.6 },
  );
  p.box('flat', side * inner, side * (inner + 0.18), RAIL_BED, 4.1, z - 0.1, z + 0.1, 0x3a3c40);
}

function platform(c: Ctx, variant: number): void {
  const { p, style, rng } = c;
  const look = STYLES[style];
  p.ambient = style === 'ww2' ? 0.12 : 0.17;
  // Vía y canto del andén
  p.quad(
    'floor',
    [
      [0, RAIL_BED, 0],
      [0, RAIL_BED, SEG_M],
      [EDGE_X, RAIL_BED, SEG_M],
      [EDGE_X, RAIL_BED, 0],
    ],
    0x3c3a38,
  );
  p.quad(
    'wall',
    [
      [EDGE_X, RAIL_BED, 0],
      [EDGE_X, RAIL_BED, SEG_M],
      [EDGE_X, FLOOR_Y, SEG_M],
      [EDGE_X, FLOOR_Y, 0],
    ],
    0x5c5a56,
  );
  // Suelo, con el canto blanco, la línea amarilla y la banda de botones
  const strip = (
    x0: number,
    x1: number,
    y: number,
    color: number,
    surface: Surface = 'flat',
  ): void =>
    p.quad(
      surface,
      [
        [x0, y, 0],
        [x0, y, SEG_M],
        [x1, y, SEG_M],
        [x1, y, 0],
      ],
      color,
    );
  strip(EDGE_X, BACK_X, FLOOR_Y, hex(look.floor), 'floor');
  strip(EDGE_X, EDGE_X + 0.16, FLOOR_Y + 0.012, 0xd8d8d0);
  strip(EDGE_X + 0.45, EDGE_X + 0.65, FLOOR_Y + 0.012, 0xd8b020);
  for (let z = 0.1; z < SEG_M; z += 0.4)
    p.box('flat', EDGE_X + 0.72, EDGE_X + 0.82, FLOOR_Y, FLOOR_Y + 0.02, z, z + 0.1, 0xb89c30, {
      skip: 'b',
    });
  tiledWall(c, 1, BACK_X, FLOOR_Y);
  roof(c, 1, BACK_X);
  tubes(c, 1, 3.7);
  for (const z of [3.6, 11.6]) column(c, style === 'soviet' ? 3.3 : 3.05, z);
  nameSign(c, 1, BACK_X, 1.72, 8);

  // Lo de cada segmento
  const first = rng.int(0, 7);
  if (variant === 0) {
    poster(c, 1, BACK_X, 2.4, first);
    poster(c, 1, BACK_X, 13.6, first + 3);
    bench(c, 11);
    // Señal de salida colgada del techo
    for (const dz of [-0.7, 0.7])
      p.box('flat', 3.68, 3.7, 2.8, CEIL_Y, 8 + dz, 8 + dz + 0.02, FRAME);
    exitSign(c, 3.64, 2.5, 8);
  } else if (variant === 1) {
    poster(c, 1, BACK_X, 2.4, first + 1);
    bench(c, 4.2);
    // Máquina expendedora encendida
    p.box('flat', BACK_X - 0.7, BACK_X - 0.02, FLOOR_Y, 1.9, 11.2, 12.3, 0x8a2420);
    p.panel('art', 1, BACK_X - 0.71, 0.98, 11.75, 0.92, 1.72, ART.vending, { glow: true, k: 0.85 });
    p.light(BACK_X - 1.3, 1.2, 11.75, 0xcfe0ff, 1.1, 3);
    poster(c, 1, BACK_X, 14.2, first + 3, 0.85);
  } else if (variant === 2) {
    stairway(c, 11.8);
    poster(c, 1, BACK_X, 2.4, first + 2);
    bench(c, 4.4);
  } else {
    // Horario, reloj y banco
    p.box('flat', BACK_X - 0.04, BACK_X, 0.7, 2.05, 2, 3.05, FRAME);
    p.panel('art', 1, BACK_X - 0.05, 1.37, 2.52, 0.9, 1.25, ART.timetable);
    bench(c, 11.4);
    p.box('flat', 3.68, 3.7, 2.85, CEIL_Y, 7.99, 8.01, FRAME);
    p.box('flat', 3.6, 3.72, 2.35, 2.85, 7.75, 8.25, FRAME);
    p.panel('art', 1, 3.59, 2.6, 8, 0.44, 0.44, ART.clock, { glow: true, k: 0.9 });
    poster(c, 1, BACK_X, 13.6, first + 6);
  }
  // Papelera, papeles por el suelo
  p.box('flat', BACK_X - 0.55, BACK_X - 0.2, FLOOR_Y, 0.75, 9.6, 9.95, 0x3a4a3c);
  p.box('flat', BACK_X - 0.58, BACK_X - 0.17, 0.75, 0.8, 9.57, 9.98, FRAME);
  for (let i = 0; i < 9; i++) {
    const x = rng.range(2.7, 5.1);
    const z = rng.range(0, SEG_M - 0.3);
    strip2(
      p,
      x,
      z,
      rng.range(0.08, 0.28),
      rng.range(0.08, 0.2),
      rng.chance(0.5) ? 0xc8c4b0 : 0x7a7260,
    );
  }
}

/** Un papel en el suelo del andén. */
function strip2(p: Painter, x: number, z: number, w: number, d: number, color: number): void {
  const y = FLOOR_Y + 0.008;
  p.quad(
    'flat',
    [
      [x, y, z],
      [x + w, y, z + 0.03],
      [x + w, y, z + d],
      [x, y, z + d - 0.03],
    ],
    color,
  );
}

/** El otro lado de la vía: la pared de enfrente, con su rótulo y sus carteles. */
function farWall(c: Ctx, variant: number): void {
  const { p, style, rng } = c;
  p.ambient = style === 'ww2' ? 0.1 : 0.14;
  p.quad(
    'floor',
    [
      [0, RAIL_BED, 0],
      [0, RAIL_BED, SEG_M],
      [-FAR_X, RAIL_BED, SEG_M],
      [-FAR_X, RAIL_BED, 0],
    ],
    0x3c3a38,
  );
  tiledWall(c, -1, FAR_X, RAIL_BED);
  roof(c, -1, FAR_X);
  tubes(c, -1, 2.5);
  nameSign(c, -1, FAR_X, 1.65, 8, 3);
  const first = rng.int(0, 7);
  poster(c, -1, FAR_X, 2.6, first, 1.2);
  if (variant % 2 === 0) poster(c, -1, FAR_X, 13.2, first + 2, 1.2);
  else p.panel('art', -1, -(FAR_X - 0.03), 1, 13, 2.6, 1.3, ART.graffiti[variant % 3]!);
  // Cables y canaleta junto al balasto
  for (const y of [-0.35, -0.2])
    p.box('flat', -FAR_X, -(FAR_X - 0.08), y, y + 0.05, 0, SEG_M, 0x1a1c20, { skip: 'sn' });
}

export function buildStationHalf(
  style: StyleId,
  side: -1 | 1,
  part: StationPart,
  variant: number,
): HalfSegment {
  const painter = new Painter();
  const c: Ctx = {
    p: painter,
    style,
    rng: new Random(0x57a + variant * 13 + (side > 0 ? 1 : 0)),
    lamps: [],
  };
  painter.spill = 0.12;
  if (side > 0) platform(c, variant);
  else farWall(c, variant);
  if (part !== 'mid') {
    const z = part === 'first' ? 0 : SEG_M;
    if (side > 0) portal(c, 1, z, BACK_X, 3);
    else portal(c, -1, z, FAR_X, 3);
  }
  return { painter, lamps: c.lamps };
}
