import { Random } from '../../core/prng';
import { ART } from './art';
import { Painter } from './painter';
import { SEG_M, type StretchKind } from './plan';

/**
 * El túnel que se ve por las ventanas, por medios segmentos de 16 m (un lado de la vía cada uno).
 * Marco: el tren va centrado en x = 0 con el suelo del vagón en y = 0; la vía queda 1,1 m por
 * debajo. `side` = ±1 es el lado que se construye y z va de 0 a 16.
 */

export const RAIL_BED = -1.1;
/** Pared del túnel y techo. */
export const WALL_X = 3;
export const CEIL_Y = 3.6;

export interface HalfSegment {
  painter: Painter;
  /** Lámparas que pasan junto a las ventanas: iluminan también el interior del vagón. */
  lamps: { z: number; color: number }[];
}

/** Dibujos distintos de cada tipo de tramo. */
export const VARIANTS: Record<StretchKind, number> = {
  lit: 6,
  dark: 6,
  works: 3,
  columns: 3,
  ghost: 4,
  crossing: 3,
};

const CONCRETE = 0x8d9296;
const RIB = 0x6f7276;
const IRON = 0x585c62;
const RUST = 0x8a5434;
const CABLE = 0x23262a;
const LAMP = 0xffdfa0;

interface Ctx {
  p: Painter;
  s: number;
  rng: Random;
  lamps: HalfSegment['lamps'];
}

/** Una lámpara de pared con su luz, su resplandor y las de los segmentos vecinos. */
function lamp(c: Ctx, x: number, y: number, z: number, color = LAMP, power = 2.4): void {
  const { p, s } = c;
  p.box('flat', s * x, s * (x - 0.1), y - 0.09, y + 0.09, z - 0.4, z + 0.4, color, {
    glow: true,
  });
  p.box('flat', s * (x + 0.02), s * (x - 0.02), y + 0.09, y + 0.15, z - 0.46, z + 0.46, IRON);
  p.halo(s * (x - 0.13), y, z, 2.2, 1.5, color, 0.42);
  p.light(s * (x - 0.45), y, z, color, power, 6);
  c.lamps.push({ z, color });
}

/** Costillas del revestimiento: dan el ritmo al pasar. */
function ribs(c: Ctx, x: number, hex = RIB): void {
  const { p, s } = c;
  for (const z of [0, 4, 8, 12]) {
    p.box('wall', s * x, s * (x - 0.22), RAIL_BED, 2.75, z, z + 0.34, hex, {
      skip: s > 0 ? 'eb' : 'wb',
    });
    // El arco que sigue hacia el techo
    p.quad(
      'wall',
      [
        [s * (x - 0.22), 2.75, z],
        [s * (x - 0.22), 2.75, z + 0.34],
        [s * (x - 1.15), CEIL_Y - 0.1, z + 0.34],
        [s * (x - 1.15), CEIL_Y - 0.1, z],
      ],
      hex,
    );
  }
}

/** Pared, arranque de la bóveda, techo y balasto: la caja del túnel. */
function shell(c: Ctx, wallX = WALL_X, wall = CONCRETE): void {
  const { p, s } = c;
  p.quad(
    'wall',
    [
      [s * wallX, RAIL_BED, 0],
      [s * wallX, RAIL_BED, SEG_M],
      [s * wallX, 2.75, SEG_M],
      [s * wallX, 2.75, 0],
    ],
    wall,
  );
  p.quad(
    'wall',
    [
      [s * wallX, 2.75, 0],
      [s * wallX, 2.75, SEG_M],
      [s * (wallX - 1), CEIL_Y, SEG_M],
      [s * (wallX - 1), CEIL_Y, 0],
    ],
    wall,
    { k: 0.75 },
  );
  p.quad(
    'wall',
    [
      [s * (wallX - 1), CEIL_Y, 0],
      [s * (wallX - 1), CEIL_Y, SEG_M],
      [0, CEIL_Y, SEG_M],
      [0, CEIL_Y, 0],
    ],
    wall,
    { k: 0.6 },
  );
  bed(c, 0, wallX);
  // Pasarela de evacuación al pie de la pared
  p.box('floor', s * wallX, s * (wallX - 0.55), -0.45, -0.35, 0, SEG_M, 0x70747a, {
    skip: 'sn',
  });
}

/** Balasto, y raíles si es la vía de al lado. */
function bed(c: Ctx, x0: number, x1: number, rails: readonly number[] = []): void {
  const { p, s } = c;
  p.quad(
    'floor',
    [
      [s * x0, RAIL_BED, 0],
      [s * x0, RAIL_BED, SEG_M],
      [s * x1, RAIL_BED, SEG_M],
      [s * x1, RAIL_BED, 0],
    ],
    0x3c3a38,
  );
  if (!rails.length) return;
  for (const x of rails)
    p.box('flat', s * x, s * (x + 0.08), RAIL_BED, RAIL_BED + 0.16, 0, SEG_M, 0x9aa0a8);
  const mid = (rails[0]! + rails[rails.length - 1]!) / 2;
  for (let z = 0.3; z < SEG_M; z += 1)
    p.box(
      'flat',
      s * (mid - 1.1),
      s * (mid + 1.1),
      RAIL_BED,
      RAIL_BED + 0.07,
      z,
      z + 0.3,
      0x4a3c30,
    );
}

/** Mazo de cables con su comba entre costillas, tubería y bandeja. */
function services(c: Ctx, x = WALL_X): void {
  const { p, s, rng } = c;
  const runs = [0.85, 1.05, 2.3];
  for (const [n, y] of runs.entries()) {
    const sag = 0.05 + n * 0.02;
    for (let span = 0; span < 4; span++) {
      const z0 = span * 4;
      for (let k = 0; k < 4; k++) {
        const dip = sag * Math.sin((Math.PI * (k + 0.5)) / 4);
        p.box(
          'flat',
          s * (x - 0.05),
          s * (x - 0.11),
          y - dip,
          y - dip + 0.06,
          z0 + k,
          z0 + k + 1,
          n === 2 ? 0x3a2a1c : CABLE,
        );
      }
    }
  }
  // Tubería oxidada con sus abrazaderas
  p.box('flat', s * (x - 0.04), s * (x - 0.2), 0.28, 0.44, 0, SEG_M, RUST, { skip: 'sn' });
  for (let z = 1.6; z < SEG_M; z += 3.2)
    p.box('flat', s * x, s * (x - 0.23), 0.24, 0.48, z, z + 0.12, IRON);
  p.box('flat', s * x, s * (x - 0.2), 1.72, 1.77, 0, SEG_M, IRON, { skip: 'sn' });
  // Alguna mancha de humedad que baja
  for (let i = 0; i < 3; i++) {
    const z = rng.range(1, SEG_M - 2);
    const h = rng.range(0.8, 2.4);
    p.box(
      'flat',
      s * (x - 0.005),
      s * (x - 0.01),
      2.6 - h,
      2.6,
      z,
      z + rng.range(0.08, 0.3),
      0x2c2a26,
      {
        skip: s > 0 ? 'e' : 'w',
      },
    );
  }
}

/**
 * Postes al borde de la pasarela, muy cerca del cristal: es lo que pasa a latigazos y da la medida
 * de lo deprisa que se va.
 */
function posts(c: Ctx, x = 2.05): void {
  const { p, s } = c;
  for (const z of [2.2, 10.2]) {
    p.box('flat', s * x, s * (x + 0.07), -0.45, 2.45, z, z + 0.2, 0x70757c);
    p.box('flat', s * (x - 0.005), s * x, 1.3, 1.62, z, z + 0.2, 0xd8d4c0, {
      glow: true,
      k: 0.45,
      skip: s > 0 ? 'e' : 'w',
    });
  }
}

const BUILD: Record<StretchKind, (c: Ctx, variant: number) => void> = {
  lit(c, v) {
    const { p, s } = c;
    p.ambient = 0.17;
    shell(c);
    // La lámpara de cada lado va a media distancia de la del otro; las vecinas también alumbran
    const z = s > 0 ? 2.2 : 10.2;
    for (const o of [-SEG_M, SEG_M]) p.light(s * (WALL_X - 0.55), 2.15, z + o, LAMP, 2.4, 6);
    lamp(c, WALL_X - 0.12, 2.15, z);
    ribs(c, WALL_X);
    services(c);
    posts(c);
    const free = s > 0 ? 9.4 : 1.4; // tramo sin lámpara, para el detalle
    if (v === 0) {
      // Salida de emergencia: puerta en la pared y su rótulo verde encendido
      p.box('flat', s * WALL_X, s * (WALL_X - 0.06), -0.35, 1.7, free, free + 1.1, 0x3a6a52);
      p.box(
        'flat',
        s * (WALL_X - 0.06),
        s * (WALL_X - 0.1),
        0.6,
        0.7,
        free + 0.85,
        free + 0.95,
        0xc8c8c0,
      );
      p.panel('art', s, s * (WALL_X - 0.24), 2.0, free + 0.55, 1, 0.5, ART.emergency, {
        glow: true,
      });
      p.halo(s * (WALL_X - 0.26), 2.0, free + 0.55, 1.6, 1, 0x30e070, 0.25);
      p.light(s * (WALL_X - 0.6), 2, free + 0.55, 0x30e070, 0.9, 3.5);
    } else if (v === 1) {
      // Semáforo en su poste
      const red = s > 0;
      const col = red ? 0xff3428 : 0x40ff78;
      p.box('flat', s * 2.45, s * 2.55, -0.4, 1.9, free, free + 0.1, IRON);
      p.box('flat', s * 2.34, s * 2.66, 1.5, 2.15, free - 0.12, free + 0.22, 0x15171a);
      p.box(
        'flat',
        s * 2.3,
        s * 2.34,
        red ? 1.88 : 1.6,
        red ? 2.04 : 1.76,
        free - 0.03,
        free + 0.13,
        col,
        {
          glow: true,
        },
      );
      p.halo(s * 2.28, red ? 1.96 : 1.68, free + 0.05, 1.1, 1.1, col, 0.5);
      p.light(s * 2.2, 1.9, free + 0.05, col, 1.1, 3.5);
    } else if (v === 2) {
      // Armarios de relés con sus pilotos
      for (let k = 0; k < 3; k++) {
        const z0 = free + k * 0.75;
        p.box('flat', s * WALL_X, s * (WALL_X - 0.3), -0.35, 1.45, z0, z0 + 0.68, 0x6a7468);
        p.box(
          'flat',
          s * (WALL_X - 0.31),
          s * (WALL_X - 0.3),
          1.15,
          1.22,
          z0 + 0.1,
          z0 + 0.17,
          k === 1 ? 0xffb020 : 0x40e060,
          {
            glow: true,
          },
        );
      }
      p.panel('art', s, s * (WALL_X - 0.33), 0.75, free + 1.1, 0.34, 0.34, ART.danger);
    } else if (v === 3) {
      p.panel(
        'art',
        s,
        s * (WALL_X - 0.02),
        1.4,
        free + 1.2,
        3.4,
        1.7,
        ART.graffiti[s > 0 ? 0 : 1],
      );
    } else if (v === 4) {
      // Mojón kilométrico y galería lateral con una luz azul al fondo
      p.panel('art', s, s * (WALL_X - 0.24), 1.45, free - 0.4, 0.4, 0.4, ART.km[c.rng.int(0, 2)]!);
      p.box(
        'flat',
        s * (WALL_X - 0.01),
        s * (WALL_X - 0.03),
        -0.4,
        2.1,
        free + 0.4,
        free + 2.4,
        0x050608,
        {
          glow: true,
        },
      );
      for (const zz of [free + 0.28, free + 2.4])
        p.box('wall', s * WALL_X, s * (WALL_X - 0.12), -0.4, 2.2, zz, zz + 0.12, 0x9a9ea2);
      p.halo(s * (WALL_X - 0.05), 1.5, free + 1.4, 0.9, 0.9, 0x6090ff, 0.5);
    }
  },

  dark(c, v) {
    const { p, s, rng } = c;
    p.ambient = 0.055;
    shell(c, WALL_X, 0x8a8e94);
    ribs(c, WALL_X, 0x9a9ea4);
    services(c);
    posts(c);
    // Reflectantes a la altura de las ventanillas
    for (let z = 0.8; z < SEG_M; z += 4)
      p.box('flat', s * (WALL_X - 0.02), s * (WALL_X - 0.04), 1.45, 1.53, z, z + 0.16, 0xaab4c8, {
        glow: true,
        k: 0.3,
      });
    if (v === 0) {
      p.box('flat', s * (WALL_X - 0.24), s * (WALL_X - 0.3), 2, 2.12, 6, 6.14, 0xff3020, {
        glow: true,
      });
      p.halo(s * (WALL_X - 0.32), 2.06, 6.07, 1, 1, 0xff3020, 0.35);
      p.light(s * (WALL_X - 0.7), 2, 6, 0xff3020, 0.9, 4);
    } else if (v === 1) {
      // Un nicho de refugio, vacío
      p.box('flat', s * (WALL_X - 0.01), s * (WALL_X - 0.02), -0.4, 2.3, 5.4, 6.9, 0x000000, {
        glow: true,
      });
      p.box('flat', s * (WALL_X - 0.03), s * (WALL_X - 0.3), 0.35, 0.45, 5.5, 6.8, 0x3a3228);
      p.panel('art', s, s * (WALL_X - 0.04), 1.75, 6.15, 0.3, 0.3, ART.danger, { k: 0.6 });
      p.light(s * (WALL_X - 1.2), 1.9, 6.15, 0x586880, 0.55, 3);
    } else if (v === 2) {
      // Filtración: churretes y un charco que brilla apenas
      for (let i = 0; i < 9; i++) {
        const z = 8 + rng.range(-2, 2);
        p.box(
          'flat',
          s * (WALL_X - 0.008),
          s * (WALL_X - 0.012),
          rng.range(-0.3, 1.2),
          2.7,
          z,
          z + 0.07,
          0x55606c,
          {
            k: 0.7,
          },
        );
      }
    }
  },

  works(c, v) {
    const { p, s, rng } = c;
    p.ambient = 0.13;
    const back = 5;
    bed(c, 0, WALL_X);
    // Ensanche: la pared se retira entre z = 2 y 14
    for (const [z0, z1] of [
      [0, 2],
      [14, SEG_M],
    ] as const)
      p.quad(
        'wall',
        [
          [s * WALL_X, RAIL_BED, z0],
          [s * WALL_X, RAIL_BED, z1],
          [s * WALL_X, CEIL_Y, z1],
          [s * WALL_X, CEIL_Y, z0],
        ],
        CONCRETE,
      );
    p.quad(
      'wall',
      [
        [s * back, -0.45, 2],
        [s * back, -0.45, 14],
        [s * back, 3, 14],
        [s * back, 3, 2],
      ],
      CONCRETE,
    );
    for (const z of [2, 14])
      p.quad(
        'wall',
        [
          [s * WALL_X, -0.45, z],
          [s * back, -0.45, z],
          [s * back, 3, z],
          [s * WALL_X, 3, z],
        ],
        CONCRETE,
      );
    p.quad(
      'wall',
      [
        [s * back, 3, 2],
        [s * back, 3, 14],
        [s * WALL_X, CEIL_Y, 14],
        [s * WALL_X, CEIL_Y, 2],
      ],
      CONCRETE,
    );
    p.quad(
      'wall',
      [
        [s * WALL_X, CEIL_Y, 0],
        [s * WALL_X, CEIL_Y, SEG_M],
        [0, CEIL_Y, SEG_M],
        [0, CEIL_Y, 0],
      ],
      CONCRETE,
      { k: 0.6 },
    );
    p.box('floor', s * (WALL_X - 0.5), s * back, -0.55, -0.42, 2, 14, 0x807a70);
    // Focos de obra sobre trípode
    for (const z of [3.2, 12.4]) {
      p.box('flat', s * 4.55, s * 4.6, -0.42, 1.7, z, z + 0.05, IRON);
      p.box('flat', s * 4.4, s * 4.55, 1.65, 1.95, z - 0.22, z + 0.27, 0xfff0c0, { glow: true });
      p.halo(s * 4.36, 1.8, z, 2, 1.6, 0xffd880, 0.5);
      p.light(s * 3.9, 1.9, z, 0xffd070, 2.6, 6);
      c.lamps.push({ z, color: 0xffd070 });
    }
    // Andamio
    const za = v === 1 ? 9 : 5;
    for (const z of [za, za + 2.2])
      for (const x of [3.6, 4.6])
        p.box('flat', s * x, s * (x + 0.07), -0.42, 2.4, z, z + 0.07, 0xa0a4a8);
    for (const y of [0.9, 2.3])
      p.box('flat', s * 3.55, s * 4.72, y, y + 0.08, za - 0.05, za + 2.32, 0x8a6a40);
    // Cajas, sacos y bobina de cable
    for (let i = 0; i < 6; i++) {
      const z = rng.range(3, 12.5);
      const size = rng.range(0.3, 0.6);
      const x = rng.range(3.9, 4.7);
      p.box(
        'flat',
        s * x,
        s * (x + size),
        -0.42,
        -0.42 + size * 0.8,
        z,
        z + size,
        rng.chance(0.5) ? 0x8a6a3c : 0x6c6a62,
      );
    }
    // Barrera a rayas en el borde
    for (let z = 2.2, k = 0; z < 13.6; z += 0.42, k++)
      p.box('flat', s * 2.56, s * 2.6, 0.18, 0.4, z, z + 0.4, k % 2 ? 0xe8e4d8 : 0xc82820);
    for (let z = 2.4; z < 14; z += 2.7)
      p.box('flat', s * 2.57, s * 2.62, -0.42, 0.42, z, z + 0.05, IRON);
    // Herramientas apoyadas en la pared y un casco olvidado
    for (let i = 0; i < 4; i++) {
      const z = 6.6 + i * 0.22 + (v === 1 ? 4 : 0);
      p.box('flat', s * 4.9, s * 4.94, -0.42, 0.95 + i * 0.08, z, z + 0.04, 0x8a6a40);
      p.box('flat', s * 4.86, s * 4.98, -0.42, -0.24, z - 0.06, z + 0.1, IRON);
    }
    if (v === 2) p.box('flat', s * 3.6, s * 3.85, -0.42, -0.26, 9.3, 9.6, 0xe8c830);
  },

  columns(c, v) {
    const { p, s } = c;
    p.ambient = 0.11;
    const far = 6.9;
    bed(c, 0, 2.6);
    bed(c, 2.6, far, [4, 5.5]);
    p.quad(
      'wall',
      [
        [s * far, RAIL_BED, 0],
        [s * far, RAIL_BED, SEG_M],
        [s * far, CEIL_Y, SEG_M],
        [s * far, CEIL_Y, 0],
      ],
      CONCRETE,
    );
    p.quad(
      'wall',
      [
        [s * far, CEIL_Y, 0],
        [s * far, CEIL_Y, SEG_M],
        [0, CEIL_Y, SEG_M],
        [0, CEIL_Y, 0],
      ],
      CONCRETE,
      { k: 0.55 },
    );
    // Lámparas en la pared del fondo y una entre las columnas
    const z = s > 0 ? 6 : 14;
    for (const o of [-SEG_M, SEG_M]) p.light(s * (far - 0.6), 2.3, z + o, LAMP, 3, 7.5);
    lamp(c, far - 0.1, 2.3, z, LAMP, 3);
    p.light(s * 2.9, 2.6, v * 4 + 2, 0xc8d8ff, 0.9, 4);
    // Fila de columnas de acero en H con su viga
    for (let zz = 0.4; zz < SEG_M; zz += 2) {
      p.box('flat', s * 2.42, s * 2.7, RAIL_BED, 3.0, zz, zz + 0.05, RUST, { k: 0.8 });
      p.box('flat', s * 2.53, s * 2.59, RAIL_BED, 3.0, zz + 0.05, zz + 0.22, RUST, { k: 0.6 });
      p.box('flat', s * 2.42, s * 2.7, RAIL_BED, 3.0, zz + 0.22, zz + 0.27, RUST, { k: 0.8 });
    }
    p.box('flat', s * 2.4, s * 2.72, 3.0, 3.35, 0, SEG_M, IRON, { skip: 'sn' });
    if (v === 1) p.panel('art', s, s * (far - 0.02), 1.2, 11, 3.4, 1.7, ART.graffiti[2]);
    if (v === 2) {
      // Puerta de servicio al fondo, entreabierta, con luz dentro
      p.box('flat', s * (far - 0.01), s * (far - 0.04), -0.4, 1.9, 10, 10.5, 0xffc870, {
        glow: true,
        k: 0.8,
      });
      p.halo(s * (far - 0.06), 0.8, 10.25, 1.8, 2.8, 0xffb060, 0.3);
    }
  },

  ghost(c, v) {
    const { p, s, rng } = c;
    p.ambient = 0.08;
    const back = 5.2;
    bed(c, 0, 2.1);
    // Andén abandonado
    p.box('floor', s * 2.1, s * back, RAIL_BED, -0.12, 0, SEG_M, 0x8a847a, { skip: 'sn' });
    p.box('flat', s * 2.1, s * 2.24, -0.12, -0.1, 0, SEG_M, 0xa89438, { skip: 'sn', k: 0.6 });
    p.quad(
      'tile16',
      [
        [s * back, -0.12, 0],
        [s * back, -0.12, SEG_M],
        [s * back, 3.1, SEG_M],
        [s * back, 3.1, 0],
      ],
      0xb8b09c,
    );
    for (const [y, col] of [
      [1.9, 0x5a2a20],
      [2.1, 0x5a2a20],
    ] as const)
      p.box('flat', s * (back - 0.01), s * (back - 0.02), y, y + 0.08, 0, SEG_M, col, {
        skip: 'sn',
      });
    p.quad(
      'wall',
      [
        [s * back, 3.1, 0],
        [s * back, 3.1, SEG_M],
        [0, CEIL_Y, SEG_M],
        [0, CEIL_Y, 0],
      ],
      0x76726a,
    );
    for (const z of [3, 11]) {
      p.box('tile8', s * 3.3, s * 3.65, -0.12, 3.25, z, z + 0.35, 0x8a9488);
    }
    p.panel('art', s, s * (back - 0.04), 1.45, 7.6, 2.6, 0.65, ART.closed);
    const torn = rng.int(0, 7);
    p.panel(
      'art',
      s,
      s * (back - 0.035),
      0.95,
      13,
      1,
      1.5,
      [(torn * 32) / 256, 1 - 48 / 128, ((torn + 1) * 32) / 256, 1 - rng.int(0, 14) / 128],
      { k: 0.55 },
    );
    // Escombros
    for (let i = 0; i < 14; i++) {
      const size = rng.range(0.08, 0.35);
      const x = rng.range(2.5, 4.8);
      const z = rng.range(0, SEG_M - 0.4);
      p.box('flat', s * x, s * (x + size), -0.12, -0.12 + size * 0.5, z, z + size, 0x5a544a);
    }
    // Banco viejo
    p.box('flat', s * 4.7, s * 5.1, 0.28, 0.36, 4.5, 6.3, 0x6a4a2a);
    p.box('flat', s * 5.05, s * 5.12, 0.36, 0.86, 4.5, 6.3, 0x6a4a2a);
    for (const z of [4.6, 6.1]) p.box('flat', s * 4.75, s * 5.05, -0.12, 0.28, z, z + 0.08, IRON);
    if (v === 0) {
      // La única luz que queda
      p.box('flat', s * 3.9, s * 4.1, 2.75, 2.85, 8, 9, 0xfff0c0, { glow: true });
      p.halo(s * 3.85, 2.75, 8.5, 2.4, 1.4, 0xffe0a0, 0.3);
      p.light(s * 3.8, 2.4, 8.5, 0xffe0a0, 2.2, 6.5);
    } else if (v === 1) {
      // Una maleta que alguien dejó en el borde
      p.box('flat', s * 2.9, s * 3.15, -0.12, 0.38, 8.3, 8.95, 0x5a3424);
      p.box('flat', s * 2.98, s * 3.06, 0.38, 0.46, 8.5, 8.75, IRON);
      p.light(s * 2.6, 2.4, 8.6, 0x8898b8, 0.9, 4);
    } else if (v === 2) {
      p.panel('art', s, s * (back - 0.045), 1.1, 10, 3.2, 1.6, ART.graffiti[1]);
      p.light(s * 3.5, 2.6, 10, 0x90a0b0, 0.8, 5);
    }
  },

  crossing(c, v) {
    // La misma caja que las columnas: la vía de al lado tiene que verse para que pase el otro tren
    BUILD.columns(c, v % 2 === 0 ? 0 : 2);
  },
};

export function buildTunnelHalf(kind: StretchKind, side: -1 | 1, variant: number): HalfSegment {
  const painter = new Painter();
  const lamps: HalfSegment['lamps'] = [];
  const rng = new Random(0x7a1 + variant * 31 + (side > 0 ? 7 : 0) + kind.length * 101);
  // En `crossing` el lado sin vía doble es un túnel corriente y oscuro
  const built: StretchKind = kind === 'crossing' && side < 0 ? 'dark' : kind;
  painter.spill = 0.3;
  BUILD[built](
    { p: painter, s: side, rng, lamps },
    built === 'dark' && kind !== 'dark' ? 3 : variant,
  );
  return { painter, lamps };
}
