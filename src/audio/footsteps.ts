import { burst, tone, type Voice } from './nodes';

/**
 * Pisadas. Cada una es un solo golpe (con talón y punta por separado sonaban como dos pasos) más lo
 * que hace el suelo al pisarlo: la baldosa chasquea, la chapa queda vibrando, la madera suena hueca,
 * el balasto cruje grano a grano… Nada es idéntico dos veces.
 */

export const SURFACES = [
  'tile',
  'concrete',
  'metal',
  'wood',
  'wet',
  'gravel',
  'lino',
  'rubber',
] as const;
export type Surface = (typeof SURFACES)[number];

type Recipe = (v: Voice, t: number, gain: number, j: number) => void;

/** Golpe grave del peso al apoyar. */
const thud = (v: Voice, t: number, gain: number, freq: number, dur = 0.1): void =>
  tone(v.ctx, v.out, { t, dur, gain, freq, freqEnd: freq * 0.5, attack: 0.003 });

const hiss = (
  v: Voice,
  t: number,
  gain: number,
  type: BiquadFilterType,
  freq: number,
  dur: number,
  q = 0.8,
  freqEnd?: number,
): void =>
  burst(v.ctx, v.out, v.noise, {
    t,
    dur,
    gain,
    type,
    freq,
    freqEnd,
    q,
    offset: v.rng.float() * 1.5,
  });

/** Granos sueltos (arenilla, piedras, gotas) repartidos en `spread` segundos. */
const grains = (
  v: Voice,
  t: number,
  count: number,
  gain: number,
  from: number,
  to: number,
  spread: number,
): void => {
  for (let i = 0; i < count; i++)
    hiss(
      v,
      t + v.rng.float() * spread,
      gain * (0.4 + v.rng.float() * 0.6),
      'bandpass',
      v.rng.range(from, to),
      0.012 + v.rng.float() * 0.016,
      2.5,
    );
};

const STEP: Record<Surface, Recipe> = {
  // Azulejo pulido: chasquido seco de la suela y cuerpo corto
  tile: (v, t, g, j) => {
    thud(v, t, 0.32 * g, 120 * j, 0.07);
    hiss(v, t, 0.26 * g, 'bandpass', 2300 * j, 0.022, 1.6);
    hiss(v, t, 0.2 * g, 'bandpass', 760 * j, 0.05, 1);
  },
  // Hormigón: golpe mate y algo de arenilla que se arrastra
  concrete: (v, t, g, j) => {
    thud(v, t, 0.46 * g, 92 * j, 0.09);
    hiss(v, t, 0.24 * g, 'lowpass', 900 * j, 0.07, 0.5);
    grains(v, t + 0.006, 3, 0.09 * g, 1500, 3200, 0.05);
  },
  // Chapa: el golpe la deja sonando con parciales que no casan entre sí
  metal: (v, t, g, j) => {
    thud(v, t, 0.3 * g, 105 * j, 0.08);
    hiss(v, t, 0.2 * g, 'bandpass', 1400 * j, 0.04, 1.2);
    for (const [freq, amp, dur] of [
      [212, 0.11, 0.42],
      [547, 0.07, 0.3],
      [911, 0.045, 0.2],
    ] as const)
      tone(v.ctx, v.out, {
        t,
        dur,
        gain: amp * g,
        freq: freq * j * (1 + (v.rng.float() - 0.5) * 0.06),
        type: 'triangle',
        attack: 0.002,
      });
  },
  // Tarima: hueco, con la resonancia del espacio de debajo y a veces un crujido
  wood: (v, t, g, j) => {
    thud(v, t, 0.3 * g, 140 * j, 0.11);
    hiss(v, t, 0.55 * g, 'bandpass', 215 * j, 0.1, 5);
    hiss(v, t, 0.22 * g, 'bandpass', 470 * j, 0.06, 4);
    hiss(v, t, 0.07 * g, 'bandpass', 1800 * j, 0.02, 1);
    if (v.rng.chance(0.22))
      tone(v.ctx, v.out, {
        t,
        dur: 0.19,
        gain: 0.045 * g,
        freq: 310 * j,
        freqEnd: 440 * j,
        type: 'sawtooth',
        attack: 0.05,
      });
  },
  // Charco: chapoteo que cae de tono y unas gotas que saltan
  wet: (v, t, g, j) => {
    thud(v, t, 0.28 * g, 86 * j, 0.08);
    hiss(v, t, 0.36 * g, 'lowpass', 1500 * j, 0.17, 0.7, 260);
    hiss(v, t + 0.012, 0.13 * g, 'highpass', 2400, 0.09, 0.7);
    grains(v, t, 4, 0.08 * g, 1700, 3800, 0.09);
  },
  // Balasto: muchas piedras pequeñas cediendo una detrás de otra
  gravel: (v, t, g, j) => {
    thud(v, t, 0.24 * g, 80 * j, 0.07);
    grains(v, t, 11, 0.19 * g, 900, 4200, 0.13);
    hiss(v, t, 0.16 * g, 'bandpass', 620 * j, 0.11, 0.6);
  },
  // Linóleo del vagón: golpe blando y, a veces, la goma que chirría
  lino: (v, t, g, j) => {
    thud(v, t, 0.34 * g, 98 * j, 0.08);
    hiss(v, t, 0.17 * g, 'bandpass', 640 * j, 0.05, 0.9);
    if (v.rng.chance(0.12))
      tone(v.ctx, v.out, {
        t,
        dur: 0.08,
        gain: 0.035 * g,
        freq: 1150 * j,
        freqEnd: 1500 * j,
        attack: 0.02,
      });
  },
  // Alfombra de goma: casi solo el peso
  rubber: (v, t, g, j) => {
    thud(v, t, 0.34 * g, 76 * j, 0.09);
    hiss(v, t, 0.14 * g, 'lowpass', 420 * j, 0.06, 0.5);
  },
};

/** Un paso. `foot` (0 o 1) da a cada pie un tono algo distinto; el volumen lo pone la forma de andar. */
export function footstep(v: Voice, surface: Surface, foot = 0): void {
  const j = 1 + (v.rng.float() - 0.5) * 0.2 + foot * 0.05;
  STEP[surface](v, v.t, v.volume, j);
}
