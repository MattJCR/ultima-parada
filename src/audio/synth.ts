import { Random } from '../core/prng';
import type { StyleId } from '../gen/styles';
import { burst, tone, type Ctx, type Env, type Voice } from './nodes';
import { PROP_SOUND_NAMES, PROP_SOUND_SECONDS, PROP_RECIPES } from './propSounds';
import { footstep } from './footsteps';

/**
 * Sonidos sintetizados con Web Audio: no hay ficheros de audio todavía (los efectos definitivos
 * llegarán en `public/assets/audio`). Cada receta programa nodos que se borran solos al acabar,
 * sobre `BaseAudioContext`, así que sirven igual en tiempo real que en un `OfflineAudioContext`
 * (para medir su nivel sin oírlos).
 */

export type { Ctx, Env, Voice };
export { burst, tone, footstep };

/** Ruido blanco determinista (el PRNG del proyecto, nunca `Math.random`). */
export function makeNoise(ctx: Ctx, seconds: number, seed: number): AudioBuffer {
  const rng = new Random(seed);
  const buf = ctx.createBuffer(
    1,
    Math.max(1, Math.floor(ctx.sampleRate * seconds)),
    ctx.sampleRate,
  );
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rng.float() * 2 - 1;
  return buf;
}

/**
 * Paleta oscura y grave (referencia: Silent Hill, Yamaoka): golpes sordos, metal, zumbidos bajos.
 * Nada de pitidos agudos ni «blips» de videojuego.
 */

export function flashlightClick(v: Voice, on: boolean): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.03,
    gain: 0.5 * volume,
    type: 'bandpass',
    freq: 1500,
    q: 0.7,
  });
  tone(ctx, out, { t, dur: 0.04, gain: 0.22 * volume, freq: on ? 880 : 620, type: 'square' });
}

/** Papel que se coge y se desdobla: dos roces suaves, sin tono. */
export function paper(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.12,
    gain: 0.16 * volume,
    type: 'bandpass',
    freq: 2400,
    q: 0.8,
  });
  burst(ctx, out, noise, {
    t: t + 0.14,
    dur: 0.18,
    gain: 0.12 * volume,
    type: 'bandpass',
    freq: 1700,
    q: 0.7,
  });
}

/** Coger algo: un golpe sordo, no un pitido. */
export function pickup(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, { t, dur: 0.05, gain: 0.3 * volume, type: 'bandpass', freq: 900, q: 1.2 });
  tone(ctx, out, {
    t,
    dur: 0.3,
    gain: 0.35 * volume,
    freq: 196,
    freqEnd: 147,
    type: 'triangle',
    attack: 0.004,
  });
  tone(ctx, out, {
    t: t + 0.07,
    dur: 0.4,
    gain: 0.2 * volume,
    freq: 139,
    type: 'sine',
    attack: 0.004,
  });
}

export function deny(v: Voice): void {
  const { ctx, out, t, volume } = v;
  tone(ctx, out, { t, dur: 0.22, gain: 0.3 * volume, freq: 80, freqEnd: 55, type: 'sawtooth' });
}

/** Manivela del puzle: unos clics de carraca y un golpe sordo. */
export function crank(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  for (let i = 0; i < 5; i++)
    burst(ctx, out, noise, {
      t: t + i * 0.07,
      dur: 0.03,
      gain: 0.4 * volume,
      type: 'bandpass',
      freq: 1300 - i * 90,
      q: 2,
    });
  tone(ctx, out, { t: t + 0.36, dur: 0.25, gain: 0.55 * volume, freq: 62, freqEnd: 32 });
}

/** Palanca / consola: sonido mecánico largo (GDD: «un sonido mecánico largo»). */
export function lever(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  tone(ctx, out, {
    t,
    dur: 1.1,
    gain: 0.18 * volume,
    freq: 55,
    freqEnd: 130,
    type: 'sawtooth',
    attack: 0.15,
  });
  burst(ctx, out, noise, {
    t,
    dur: 1.1,
    gain: 0.22 * volume,
    type: 'lowpass',
    freq: 400,
    freqEnd: 800,
    attack: 0.2,
  });
  burst(ctx, out, noise, {
    t: t + 1.0,
    dur: 0.07,
    gain: 0.6 * volume,
    type: 'bandpass',
    freq: 700,
    q: 1,
  });
  tone(ctx, out, { t: t + 1.0, dur: 0.5, gain: 0.6 * volume, freq: 70, freqEnd: 30 });
}

/** Bajar por una escalera/ascensor: pasos apagados y un soplo de aire. */
export function descend(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  for (let i = 0; i < 6; i++)
    footstep({ ...v, t: t + i * 0.34, volume: volume * (0.7 - i * 0.07), rng }, 'metal', i % 2);
  burst(ctx, out, noise, {
    t,
    dur: 2.2,
    gain: 0.14 * volume,
    type: 'lowpass',
    freq: 320,
    freqEnd: 110,
    attack: 0.5,
  });
}

/** Siseo de aire de las puertas del tren + golpe. */
export function doorHiss(v: Voice, open: boolean): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.9,
    gain: 0.38 * volume,
    type: 'highpass',
    freq: open ? 1500 : 3000,
    freqEnd: open ? 3000 : 1400,
    attack: 0.05,
  });
  tone(ctx, out, {
    t: open ? t + 0.55 : t + 0.7,
    dur: 0.3,
    gain: 0.6 * volume,
    freq: 70,
    freqEnd: 34,
  });
}

/** Una nota del aviso de puertas: cuándo (s), tono (Hz), cuánto dura, forma y volumen. */
export type ChimeNote = readonly [
  at: number,
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
];

const pulses = (
  n: number,
  step: number,
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
): ChimeNote[] => Array.from({ length: n }, (_, i) => [i * step, freq, dur, type, gain]);

const melody = (notes: readonly number[], step: number): ChimeNote[] =>
  notes.map((freq, i) => [i * step, freq, step * 2.2, 'triangle', 0.26]);

/** Campanazo de mano: la fundamental y dos parciales que no son armónicos (metal). */
const bell = (at: number, freq: number): ChimeNote[] => [
  [at, freq, 0.9, 'sine', 0.24],
  [at, freq * 2.76, 0.5, 'sine', 0.12],
  [at, freq * 5.4, 0.2, 'sine', 0.05],
];

/**
 * El timbre de las puertas de cada estilo, al abrir y al cerrar. Todos graves y apagados (ver
 * arriba), pero reconocibles: el «ding-dong» de Nueva York, los pitidos de Londres, la melodía
 * de salida japonesa, el zumbador de los setenta, las dos notas soviéticas y la campana del refugio.
 */
export const DOOR_CHIMES: Record<StyleId, { open: ChimeNote[]; close: ChimeNote[] }> = {
  us: {
    open: [
      [0, 233, 0.8, 'triangle', 0.3],
      [0.4, 165, 1.2, 'triangle', 0.3],
    ],
    close: [
      [0, 247, 0.35, 'triangle', 0.32],
      [0.3, 196, 0.7, 'triangle', 0.32],
    ],
  },
  uk: {
    open: [[0, 220, 0.9, 'triangle', 0.3]],
    close: pulses(6, 0.17, 294, 0.09, 'square', 0.13),
  },
  jp: {
    open: melody([262, 330, 392], 0.16),
    close: melody([392, 330, 294, 262, 330, 392, 523], 0.15),
  },
  es: {
    open: [[0, 277, 0.7, 'triangle', 0.3]],
    close: pulses(3, 0.26, 233, 0.17, 'sawtooth', 0.3),
  },
  retro: {
    open: [[0, 156, 0.35, 'sawtooth', 0.22]],
    close: [
      [0, 147, 0.9, 'sawtooth', 0.22],
      [0, 151, 0.9, 'square', 0.08],
    ],
  },
  soviet: {
    open: [
      [0, 175, 0.9, 'sine', 0.34],
      [0.55, 131, 1.3, 'sine', 0.34],
    ],
    close: [
      [0, 131, 0.55, 'sine', 0.34],
      [0.45, 175, 1, 'sine', 0.34],
    ],
  },
  ww2: {
    open: bell(0, 311),
    close: [...bell(0, 311), ...bell(0.35, 311), ...bell(0.7, 311)],
  },
};

/** Aviso de puertas al abrir o al cerrar, con el timbre del estilo de la estación. */
export function doorChime(v: Voice, closing: boolean, style: StyleId = 'us'): void {
  const { ctx, out, t, volume } = v;
  for (const [at, freq, dur, type, gain] of DOOR_CHIMES[style][closing ? 'close' : 'open'])
    tone(ctx, out, { t: t + at, dur, gain: gain * volume, freq, type, attack: 0.004 });
}

/** Chirrido de frenos, grave y áspero: metal contra metal que baja de tono. */
export function brakeSqueal(v: Voice, seconds = 3.4): void {
  const { ctx, out, noise, t, volume } = v;
  tone(ctx, out, {
    t,
    dur: seconds,
    gain: 0.2 * volume,
    freq: 760,
    freqEnd: 190,
    type: 'sawtooth',
    attack: 0.4,
  });
  tone(ctx, out, {
    t,
    dur: seconds,
    gain: 0.13 * volume,
    freq: 1140,
    freqEnd: 290,
    type: 'sawtooth',
    attack: 0.5,
    detune: 14,
  });
  tone(ctx, out, {
    t,
    dur: seconds,
    gain: 0.18 * volume,
    freq: 95,
    freqEnd: 48,
    type: 'triangle',
    attack: 0.6,
  });
  burst(ctx, out, noise, {
    t,
    dur: seconds,
    gain: 0.26 * volume,
    type: 'bandpass',
    freq: 900,
    freqEnd: 260,
    q: 4,
    attack: 0.4,
  });
}

/** Aire de los frenos al soltarse: «psssht» largo y decreciente. */
export function airBrake(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 1.3,
    gain: 0.45 * volume,
    type: 'highpass',
    freq: 1300,
    freqEnd: 2600,
    attack: 0.02,
  });
  burst(ctx, out, noise, {
    t,
    dur: 0.6,
    gain: 0.3 * volume,
    type: 'lowpass',
    freq: 500,
    freqEnd: 200,
    attack: 0.01,
  });
}

/** El tren se detiene: tirón de los enganches, golpe grave y quejido de la suspensión. */
export function trainStop(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  tone(ctx, out, { t, dur: 0.6, gain: 0.8 * volume, freq: 50, freqEnd: 24, attack: 0.005 });
  burst(ctx, out, noise, {
    t,
    dur: 0.3,
    gain: 0.4 * volume,
    type: 'lowpass',
    freq: 320,
    freqEnd: 120,
    attack: 0.005,
  });
  burst(ctx, out, noise, {
    t: t + 0.09,
    dur: 0.18,
    gain: 0.3 * volume,
    type: 'bandpass',
    freq: 700,
    q: 3,
    attack: 0.003,
  });
  tone(ctx, out, {
    t: t + 0.12,
    dur: 0.9,
    gain: 0.1 * volume,
    freq: 70,
    freqEnd: 48,
    type: 'sawtooth',
    attack: 0.2,
  });
}

/** Bocina de un tren que se echa encima: dos notas graves y ásperas que caen un poco. */
export function trainHorn(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  const notes = [
    [155, 0, 0.14],
    [155, 13, 0.1],
    [185, -9, 0.12],
    [77, 0, 0.16],
  ] as const;
  for (const [freq, detune, gain] of notes) {
    tone(ctx, out, {
      t,
      dur: 2.3,
      gain: gain * volume,
      freq,
      freqEnd: freq * 0.93,
      type: 'sawtooth',
      attack: 0.14,
      detune,
    });
  }
  burst(ctx, out, noise, {
    t,
    dur: 2.3,
    gain: 0.16 * volume,
    type: 'bandpass',
    freq: 520,
    freqEnd: 380,
    q: 1.2,
    attack: 0.2,
  });
}

/** Rueda sobre una junta de la vía: dos golpes sordos seguidos. */
export function wheelClack(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  const f = 330 + rng.float() * 140;
  burst(ctx, out, noise, { t, dur: 0.06, gain: 0.4 * volume, type: 'bandpass', freq: f, q: 1.4 });
  burst(ctx, out, noise, {
    t: t + 0.12,
    dur: 0.06,
    gain: 0.3 * volume,
    type: 'bandpass',
    freq: f * 0.88,
    q: 1.4,
  });
  tone(ctx, out, { t, dur: 0.14, gain: 0.5 * volume, freq: 54, freqEnd: 32 });
}

/** Gota de agua. */
export function drip(v: Voice): void {
  const { ctx, out, t, rng, volume } = v;
  const f = 600 + rng.float() * 600;
  tone(ctx, out, { t, dur: 0.08, gain: 0.3 * volume, freq: f, freqEnd: f * 0.45, attack: 0.002 });
  tone(ctx, out, {
    t: t + 0.11,
    dur: 0.06,
    gain: 0.08 * volume,
    freq: f * 0.8,
    freqEnd: f * 0.4,
    attack: 0.002,
  });
}

/** Metal que cruje: un gemido grave con resonancias. */
export function creak(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  const dur = 0.9 + rng.float() * 1.4;
  const f = 40 + rng.float() * 36;
  tone(ctx, out, {
    t,
    dur,
    gain: 0.12 * volume,
    freq: f,
    freqEnd: f * (rng.chance(0.5) ? 1.6 : 0.6),
    type: 'sawtooth',
    attack: dur * 0.4,
  });
  burst(ctx, out, noise, {
    t,
    dur,
    gain: 0.13 * volume,
    type: 'bandpass',
    freq: 300 + rng.float() * 400,
    q: 8,
    attack: dur * 0.4,
  });
}

/** Golpe metálico lejano (eco de pasillos del −2). */
export function farClank(v: Voice): void {
  const { ctx, out, t, rng, volume } = v;
  const f = 150 + rng.float() * 150;
  tone(ctx, out, { t, dur: 1.1, gain: 0.2 * volume, freq: f, type: 'triangle' });
  tone(ctx, out, { t, dur: 0.6, gain: 0.1 * volume, freq: f * 2.76, type: 'sine' });
}

/** Tono lejano del reloj, cada 5 minutos: dos senos graves casi iguales que baten. */
export function clockTone(v: Voice, n: number): void {
  const { ctx, out, t, volume } = v;
  const base = 110 - 8 * (n - 1); // cada vez más grave
  tone(ctx, out, { t, dur: 6, gain: 0.26 * volume, freq: base, attack: 0.8 });
  tone(ctx, out, { t, dur: 6, gain: 0.26 * volume, freq: base * 1.012, attack: 0.8 });
  tone(ctx, out, { t, dur: 6, gain: 0.2 * volume, freq: base / 2, attack: 1.2 });
}

/** Dron industrial que entra y se va (no es música continua). */
export function drone(v: Voice, seconds = 11): void {
  const { ctx, out, t, volume } = v;
  for (const [f, d] of [
    [41.2, 0],
    [61.7, 9],
    [82.4, -11],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    osc.detune.value = d;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(90, t);
    lp.frequency.linearRampToValueAtTime(320, t + seconds * 0.5);
    lp.frequency.linearRampToValueAtTime(80, t + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16 * volume, t + seconds * 0.45);
    g.gain.linearRampToValueAtTime(0.0001, t + seconds);
    osc.connect(lp);
    lp.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + seconds + 0.1);
  }
}

/** Tren lejano: retumbo grave que crece y se apaga. */
export function distantTrain(v: Voice, seconds = 7): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: seconds,
    gain: 0.5 * volume,
    type: 'lowpass',
    freq: 80,
    freqEnd: 150,
    attack: seconds * 0.45,
  });
  tone(ctx, out, {
    t,
    dur: seconds,
    gain: 0.2 * volume,
    freq: 32,
    freqEnd: 42,
    type: 'triangle',
    attack: seconds * 0.45,
  });
}

/** Traqueteo de juntas dentro del vagón. */
export function trackClack(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  const f = 480 + rng.float() * 160;
  burst(ctx, out, noise, { t, dur: 0.05, gain: 0.3 * volume, type: 'bandpass', freq: f, q: 1.5 });
  burst(ctx, out, noise, {
    t: t + 0.11,
    dur: 0.05,
    gain: 0.22 * volume,
    type: 'bandpass',
    freq: f * 0.9,
    q: 1.5,
  });
  tone(ctx, out, { t, dur: 0.12, gain: 0.4 * volume, freq: 58, freqEnd: 34 });
}

/**
 * Carillón que precede a un anuncio de megafonía, propio de cada estilo de estación. Devuelve su
 * duración (s) para que la voz empiece al acabar. Graves y secos, como el resto de la paleta.
 */
export function paChime(v: Voice, style: StyleId): number {
  const { ctx, out, noise, t, volume } = v;
  const g = 0.35 * volume;
  switch (style) {
    case 'us':
      tone(ctx, out, { t, dur: 0.7, gain: g, freq: 330, attack: 0.01 });
      tone(ctx, out, { t: t + 0.45, dur: 0.9, gain: g, freq: 247, attack: 0.01 });
      return 1.4;
    case 'uk':
      // Campana: parciales inarmónicos con caída larga
      for (const [r, a] of [
        [1, 1],
        [2.76, 0.5],
        [5.4, 0.25],
      ] as const)
        tone(ctx, out, { t, dur: 2, gain: g * a, freq: 196 * r, attack: 0.005 });
      return 1.8;
    case 'jp':
      [262, 330, 392].forEach((f, i) =>
        tone(ctx, out, {
          t: t + i * 0.28,
          dur: 0.5,
          gain: g,
          freq: f,
          type: 'triangle',
          attack: 0.02,
        }),
      );
      return 1.1;
    case 'es':
      tone(ctx, out, { t, dur: 0.6, gain: g, freq: 440, attack: 0.01 });
      tone(ctx, out, { t: t + 0.5, dur: 0.9, gain: g, freq: 349, attack: 0.01 });
      return 1.4;
    case 'retro':
      burst(ctx, out, noise, { t, dur: 0.5, gain: g * 0.6, type: 'lowpass', freq: 900, q: 2 });
      tone(ctx, out, { t, dur: 0.5, gain: g * 0.8, freq: 120, type: 'sawtooth', attack: 0.02 });
      tone(ctx, out, { t: t + 0.45, dur: 0.6, gain: g, freq: 294, attack: 0.01 });
      return 1.1;
    case 'soviet':
      for (const f of [110, 165, 220])
        tone(ctx, out, { t, dur: 1.6, gain: g * 0.55, freq: f, type: 'square', attack: 0.35 });
      return 1.6;
    case 'ww2':
      // Sirena: sube y baja
      tone(ctx, out, {
        t,
        dur: 1.2,
        gain: g * 0.7,
        freq: 280,
        freqEnd: 560,
        type: 'sawtooth',
        attack: 0.4,
      });
      tone(ctx, out, {
        t: t + 1.2,
        dur: 1.2,
        gain: g * 0.7,
        freq: 560,
        freqEnd: 280,
        type: 'sawtooth',
        attack: 0.05,
      });
      return 2.4;
  }
}

/** Murmullo de megafonía sin voz (cuando falta el clip): ráfagas de ruido a ritmo de sílaba. */
export function paMurmur(v: Voice, seconds: number): void {
  const { ctx, out, noise, t, rng, volume } = v;
  for (let at = 0; at < seconds; at += rng.range(0.12, 0.2)) {
    burst(ctx, out, noise, {
      t: t + at,
      dur: rng.range(0.07, 0.13),
      gain: 0.5 * volume,
      type: 'bandpass',
      freq: rng.range(500, 1600),
      q: 3,
      offset: rng.range(0, 1),
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Anomalías de mundo
// ---------------------------------------------------------------------------------------------

/** Golpes en una puerta de madera, huecos y graves: dos seguidos y otro (o dos) más tarde. */
export function knock(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  const hits = rng.chance(0.5) ? [0, 0.27, 1.05] : [0, 0.22, 0.46, 1.35];
  for (const at of hits) {
    const f = 85 + rng.float() * 25;
    tone(ctx, out, {
      t: t + at,
      dur: 0.24,
      gain: 0.32 * volume,
      freq: f * 1.7,
      freqEnd: f * 0.7,
      attack: 0.002,
    });
    burst(ctx, out, noise, {
      t: t + at,
      dur: 0.08,
      gain: 0.22 * volume,
      type: 'lowpass',
      freq: 700,
      attack: 0.002,
    });
  }
}

/** Alguien probando el pomo desde el otro lado: traqueteo metálico corto y un pestillo. */
export function handleRattle(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  for (let k = 0; k < 6; k++) {
    burst(ctx, out, noise, {
      t: t + k * 0.055 + rng.float() * 0.02,
      dur: 0.03,
      gain: 0.16 * volume,
      type: 'bandpass',
      freq: 2200 + rng.float() * 1500,
      q: 6,
      attack: 0.001,
    });
  }
  tone(ctx, out, {
    t: t + 0.4,
    dur: 0.07,
    gain: 0.12 * volume,
    freq: 900,
    freqEnd: 500,
    attack: 0.002,
  });
}

/** Un susurro sin palabras: ráfagas de aire con ritmo de sílaba sobre un soplo grave. */
export function whisper(v: Voice, seconds = 3.2): void {
  const { ctx, out, noise, t, rng, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: seconds,
    gain: 0.06 * volume,
    type: 'lowpass',
    freq: 600,
    attack: seconds * 0.4,
  });
  for (let at = 0.1; at < seconds - 0.3; at += rng.range(0.18, 0.34)) {
    burst(ctx, out, noise, {
      t: t + at,
      dur: rng.range(0.12, 0.22),
      gain: 0.17 * volume,
      type: 'bandpass',
      freq: rng.range(1200, 2800),
      freqEnd: rng.range(900, 2400),
      q: 2.5,
      attack: 0.05,
      offset: rng.range(0, 1),
    });
  }
}

/** La luz se va: un zumbido eléctrico que cae, chisporroteo y un golpe sordo. */
export function powerDown(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  tone(ctx, out, {
    t,
    dur: 1.4,
    gain: 0.15 * volume,
    freq: 160,
    freqEnd: 28,
    type: 'sawtooth',
    attack: 0.01,
  });
  tone(ctx, out, { t, dur: 1.6, gain: 0.18 * volume, freq: 100, freqEnd: 30, attack: 0.01 });
  for (let k = 0; k < 7; k++) {
    burst(ctx, out, noise, {
      t: t + rng.float() * 0.9,
      dur: 0.03 + rng.float() * 0.04,
      gain: 0.1 * volume,
      type: 'highpass',
      freq: 3000,
      attack: 0.001,
    });
  }
  tone(ctx, out, {
    t: t + 1.25,
    dur: 0.5,
    gain: 0.2 * volume,
    freq: 52,
    freqEnd: 36,
    attack: 0.005,
  });
}

/**
 * El pasillo te devuelve: una cinta que se rebobina (tono y siseo que caen) y un golpe sordo al
 * final. `n` = cuántas veces lleva: cada vuelta suena más grave.
 */
export function rewind(v: Voice, n = 1): void {
  const { ctx, out, noise, t, volume } = v;
  const k = Math.max(0.5, 1 - 0.12 * (n - 1));
  tone(ctx, out, {
    t,
    dur: 0.7,
    gain: 0.14 * volume,
    freq: 520 * k,
    freqEnd: 80 * k,
    attack: 0.02,
  });
  burst(ctx, out, noise, {
    t,
    dur: 0.7,
    gain: 0.12 * volume,
    type: 'highpass',
    freq: 3000,
    freqEnd: 400,
    attack: 0.3,
  });
  tone(ctx, out, {
    t: t + 0.68,
    dur: 0.55,
    gain: 0.26 * volume,
    freq: 58 * k,
    freqEnd: 34,
    attack: 0.004,
  });
}

/** Un latido: dos golpes graves. */
export function heartbeat(v: Voice): void {
  const { ctx, out, t, volume } = v;
  for (const [at, gain] of [
    [0, 0.5],
    [0.19, 0.32],
  ] as const)
    tone(ctx, out, {
      t: t + at,
      dur: 0.17,
      gain: gain * volume,
      freq: 66,
      freqEnd: 38,
      attack: 0.008,
    });
}

/** Al descubrir a la Sombra: un golpe disonante que sube desde abajo. */
export function sting(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  for (const freq of [58, 61.5, 87])
    tone(ctx, out, {
      t,
      dur: 2.4,
      gain: 0.11 * volume,
      freq,
      freqEnd: freq * 1.09,
      type: 'sawtooth',
      attack: 0.05,
    });
  burst(ctx, out, noise, {
    t,
    dur: 1.6,
    gain: 0.14 * volume,
    type: 'bandpass',
    freq: 300,
    freqEnd: 1500,
    q: 2,
    attack: 0.5,
  });
}

/** El cuerpo del jugador contra el suelo. */
export function bodyFall(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  tone(ctx, out, { t, dur: 0.5, gain: 0.7 * volume, freq: 90, freqEnd: 30, attack: 0.003 });
  burst(ctx, out, noise, { t, dur: 0.25, gain: 0.35 * volume, type: 'lowpass', freq: 500 });
  burst(ctx, out, noise, {
    t: t + 0.22,
    dur: 0.2,
    gain: 0.2 * volume,
    type: 'lowpass',
    freq: 380,
  });
}

// ---------------------------------------------------------------------------------------------
// La Sombra: lo que hace su cuerpo. Suenan desde donde está ella, al compás de la animación
// (`world/shadowFigure.ts`). Secos, húmedos y graves: nada de gritos.
// ---------------------------------------------------------------------------------------------

/** Respira por un altavoz roto: entra aire, se para y sale más largo y más grave. */
export function shadowBreath(v: Voice): void {
  const { ctx, out, noise, t, rng } = v;
  const volume = v.volume * 2.4; // el ruido muy filtrado queda flojo: se compensa
  const j = 1 + (rng.float() - 0.5) * 0.15;
  burst(ctx, out, noise, {
    t,
    dur: 1.1,
    gain: 0.22 * volume,
    type: 'bandpass',
    freq: 520 * j,
    freqEnd: 900 * j,
    q: 3,
    attack: 0.55,
  });
  burst(ctx, out, noise, {
    t: t + 1.4,
    dur: 1.7,
    gain: 0.3 * volume,
    type: 'bandpass',
    freq: 640 * j,
    freqEnd: 260 * j,
    q: 2.5,
    attack: 0.25,
  });
  tone(ctx, out, {
    t: t + 1.4,
    dur: 1.6,
    gain: 0.07 * volume,
    freq: 57 * j,
    freqEnd: 44,
    type: 'sawtooth',
    attack: 0.5,
  });
}

/** El cuello que se vence: tres chasquidos de hueso y un golpe sordo. */
export function neckCrack(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  [0, 0.05, 0.14].forEach((at, i) => {
    burst(ctx, out, noise, {
      t: t + at + rng.float() * 0.012,
      dur: 0.035,
      gain: (0.75 - i * 0.15) * volume,
      type: 'bandpass',
      freq: 1700 - i * 420 + rng.float() * 200,
      q: 3,
      attack: 0.001,
    });
  });
  tone(ctx, out, { t, dur: 0.22, gain: 0.3 * volume, freq: 130, freqEnd: 48, attack: 0.002 });
}

/** Los dedos, uno tras otro. */
export function knuckles(v: Voice): void {
  const { ctx, out, noise, t, rng } = v;
  const volume = v.volume * 3; // el ruido muy filtrado queda flojo: se compensa
  let at = 0;
  for (let i = 0; i < 5; i++) {
    burst(ctx, out, noise, {
      t: t + at,
      dur: 0.022,
      gain: (0.3 + rng.float() * 0.25) * volume,
      type: 'bandpass',
      freq: rng.range(1100, 2200),
      q: 5,
      attack: 0.001,
      offset: rng.float(),
    });
    at += rng.range(0.045, 0.1);
  }
}

/** Los dientes, castañeteando deprisa. */
export function jawChatter(v: Voice): void {
  const { ctx, out, noise, t, rng } = v;
  const volume = v.volume * 2.2; // el ruido muy filtrado queda flojo: se compensa
  for (let i = 0; i < 8; i++) {
    const at = t + i * 0.057 + rng.float() * 0.008;
    burst(ctx, out, noise, {
      t: at,
      dur: 0.018,
      gain: 0.45 * volume,
      type: 'bandpass',
      freq: 2100 + rng.float() * 500,
      q: 4,
      attack: 0.001,
    });
    tone(ctx, out, { t: at, dur: 0.03, gain: 0.1 * volume, freq: 420, freqEnd: 260 });
  }
}

/** La boca que se abre más de lo que debe: un crujido lento y húmedo. */
export function jawOpen(v: Voice): void {
  const { ctx, out, noise, t, rng } = v;
  const volume = v.volume * 1.9; // el ruido muy filtrado queda flojo: se compensa
  tone(ctx, out, {
    t,
    dur: 1.1,
    gain: 0.14 * volume,
    freq: 96,
    freqEnd: 52,
    type: 'sawtooth',
    attack: 0.25,
  });
  burst(ctx, out, noise, {
    t,
    dur: 1,
    gain: 0.3 * volume,
    type: 'bandpass',
    freq: 380,
    freqEnd: 190,
    q: 7,
    attack: 0.3,
  });
  for (let i = 0; i < 9; i++)
    burst(ctx, out, noise, {
      t: t + 0.08 + i * 0.085 + rng.float() * 0.03,
      dur: 0.02,
      gain: 0.22 * volume,
      type: 'bandpass',
      freq: rng.range(600, 1300),
      q: 6,
      attack: 0.001,
    });
}

/** El abrigo al encogerse de golpe, y el asidero que lleva colgando contra la hebilla. */
export function coatRustle(v: Voice): void {
  const { ctx, out, noise, t, rng } = v;
  const volume = v.volume * 1.8; // el ruido muy filtrado queda flojo: se compensa
  for (let i = 0; i < 2; i++)
    burst(ctx, out, noise, {
      t: t + i * 0.16,
      dur: 0.3,
      gain: (0.26 - i * 0.08) * volume,
      type: 'bandpass',
      freq: 800 + i * 250,
      freqEnd: 420,
      q: 0.9,
      attack: 0.09,
    });
  const f = 310 + rng.float() * 40;
  for (const [at, gain] of [
    [0.22, 0.1],
    [0.41, 0.05],
  ] as const)
    for (const r of [1, 2.41])
      tone(ctx, out, {
        t: t + at,
        dur: 0.35,
        gain: (gain * volume) / r,
        freq: f * r,
        type: 'triangle',
        attack: 0.002,
      });
}

/** Te la encuentras encima: un golpe seco y disonante, de golpe entero. */
export function shadowScare(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  tone(ctx, out, { t, dur: 0.7, gain: 0.48 * volume, freq: 95, freqEnd: 30, attack: 0.002 });
  for (const freq of [138, 146.8, 207])
    tone(ctx, out, {
      t,
      dur: 1.3,
      gain: 0.13 * volume,
      freq,
      freqEnd: freq * 0.94,
      type: 'sawtooth',
      attack: 0.004,
    });
  burst(ctx, out, noise, {
    t,
    dur: 0.5,
    gain: 0.44 * volume,
    type: 'bandpass',
    freq: 1500,
    freqEnd: 500,
    q: 0.8,
    attack: 0.002,
  });
}

/** Te coge: un golpe de cuerpo y un rugido de estática grave, disonante. */
export function shadowGrab(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  tone(ctx, out, { t, dur: 0.5, gain: 0.55 * volume, freq: 82, freqEnd: 28, attack: 0.003 });
  for (const freq of [73, 77.5, 110])
    tone(ctx, out, {
      t,
      dur: 1.5,
      gain: 0.13 * volume,
      freq,
      freqEnd: freq * 0.7,
      type: 'sawtooth',
      attack: 0.04,
    });
  burst(ctx, out, noise, {
    t,
    dur: 1.4,
    gain: 0.42 * volume,
    type: 'bandpass',
    freq: 420,
    freqEnd: 1300,
    q: 1.4,
    attack: 0.7,
  });
}

/** La embestida: el aire que desplaza al echársete encima. */
export function shadowLunge(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.55,
    gain: 0.5 * volume,
    type: 'lowpass',
    freq: 180,
    freqEnd: 1600,
    attack: 0.4,
  });
  tone(ctx, out, {
    t,
    dur: 0.6,
    gain: 0.16 * volume,
    freq: 98,
    freqEnd: 196,
    type: 'sawtooth',
    attack: 0.35,
  });
}

// ---------------------------------------------------------------------------------------------
// Minipuzles y escondites
// ---------------------------------------------------------------------------------------------

/** Dos cables que hacen contacto: chisporroteo seco. */
export function spark(v: Voice): void {
  const { ctx, out, noise, t, rng } = v;
  const volume = v.volume * 2.4; // el ruido muy filtrado queda flojo: se compensa
  for (let i = 0; i < 4; i++)
    burst(ctx, out, noise, {
      t: t + i * 0.022 + rng.float() * 0.012,
      dur: 0.018,
      gain: rng.range(0.14, 0.34) * volume,
      type: 'bandpass',
      freq: rng.range(1800, 3400),
      q: 1.5,
      attack: 0.001,
      offset: rng.float(),
    });
  tone(ctx, out, { t, dur: 0.16, gain: 0.1 * volume, freq: 100, type: 'sawtooth' });
}

/** Un interruptor de palanca de los gordos. */
export function breaker(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.04,
    gain: 0.5 * volume,
    type: 'bandpass',
    freq: 1100,
    q: 1.5,
    attack: 0.001,
  });
  tone(ctx, out, { t: t + 0.02, dur: 0.14, gain: 0.35 * volume, freq: 140, freqEnd: 70 });
}

/** Un tramo de tubería que gira: roce de metal y tope. */
export function pipeTurn(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.2,
    gain: 0.24 * volume,
    type: 'bandpass',
    freq: 500 + rng.float() * 120,
    freqEnd: 800,
    q: 5,
    attack: 0.04,
  });
  tone(ctx, out, { t: t + 0.18, dur: 0.3, gain: 0.18 * volume, freq: 176, type: 'triangle' });
  tone(ctx, out, { t: t + 0.18, dur: 0.12, gain: 0.3 * volume, freq: 90, freqEnd: 50 });
}

/** El dial del interfono: un barrido de radio. */
export function tuner(v: Voice): void {
  const { ctx, out, noise, t, rng } = v;
  const volume = v.volume * 3; // el ruido muy filtrado queda flojo: se compensa
  const f = rng.range(600, 1500);
  burst(ctx, out, noise, {
    t,
    dur: 0.2,
    gain: 0.26 * volume,
    type: 'bandpass',
    freq: f,
    freqEnd: f * 1.8,
    q: 6,
    attack: 0.02,
    offset: rng.float(),
  });
  tone(ctx, out, { t, dur: 0.18, gain: 0.07 * volume, freq: f * 0.35, freqEnd: f * 0.5 });
}

/** Un bombín que cae en su sitio. */
export function tumbler(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.025,
    gain: 0.5 * volume,
    type: 'bandpass',
    freq: 1800,
    q: 3,
    attack: 0.001,
  });
  tone(ctx, out, { t, dur: 0.35, gain: 0.14 * volume, freq: 262, type: 'triangle' });
  tone(ctx, out, { t: t + 0.05, dur: 0.12, gain: 0.3 * volume, freq: 110, freqEnd: 70 });
}

/** Las cuatro notas de la botonera: graves, para que la secuencia también se oiga. */
export const PAD_NOTES = [110, 138.6, 164.8, 207.7] as const;

export function pad(v: Voice, index = 0): void {
  const { ctx, out, t, volume } = v;
  const freq = PAD_NOTES[index] ?? PAD_NOTES[0];
  tone(ctx, out, { t, dur: 0.38, gain: 0.3 * volume, freq, type: 'triangle', attack: 0.01 });
  tone(ctx, out, { t, dur: 0.38, gain: 0.1 * volume, freq: freq * 2, attack: 0.01 });
}

/** Una válvula que purga: golpe en el metal y un soplido corto. */
export function valve(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  tone(ctx, out, { t, dur: 0.14, gain: 0.3 * volume, freq: 150, freqEnd: 80 });
  burst(ctx, out, noise, {
    t: t + 0.03,
    dur: 0.22,
    gain: 0.2 * volume,
    type: 'highpass',
    freq: 1600,
    freqEnd: 2600,
    attack: 0.03,
  });
}

/** Un billete que cae en su caja. */
export function ticketDrop(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.07,
    gain: 0.18 * volume,
    type: 'bandpass',
    freq: 2300,
    q: 0.8,
  });
  tone(ctx, out, { t: t + 0.07, dur: 0.1, gain: 0.3 * volume, freq: 120, freqEnd: 70 });
}

/** La persiana sube: las lamas traquetean contra las guías y topa arriba. */
export function shutterUp(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  for (let i = 0; i < 16; i++) {
    const at = t + i * 0.095 + rng.float() * 0.02;
    burst(ctx, out, noise, {
      t: at,
      dur: 0.06,
      gain: rng.range(0.22, 0.38) * volume,
      type: 'bandpass',
      freq: rng.range(600, 1100),
      q: 3,
      attack: 0.002,
      offset: rng.float(),
    });
    tone(ctx, out, { t: at, dur: 0.1, gain: 0.08 * volume, freq: 190 + i * 4, type: 'triangle' });
  }
  burst(ctx, out, noise, {
    t,
    dur: 1.6,
    gain: 0.18 * volume,
    type: 'lowpass',
    freq: 300,
    freqEnd: 520,
    attack: 0.2,
  });
  tone(ctx, out, { t: t + 1.6, dur: 0.5, gain: 0.55 * volume, freq: 68, freqEnd: 30 });
}

/** Apertura de emergencia: zumbador, golpe de los electroimanes y los brazos que caen. */
export function gateRelease(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  tone(ctx, out, { t, dur: 0.5, gain: 0.2 * volume, freq: 420, freqEnd: 415, type: 'square' });
  for (const at of [0.52, 0.6, 0.71]) {
    burst(ctx, out, noise, {
      t: t + at,
      dur: 0.06,
      gain: 0.5 * volume,
      type: 'bandpass',
      freq: 1100,
      q: 2,
      attack: 0.001,
    });
    tone(ctx, out, { t: t + at, dur: 0.18, gain: 0.45 * volume, freq: 105, freqEnd: 55 });
  }
}

/** Puerta de sala al abrirse: el picaporte y la bisagra que chirría. */
export function roomDoorOpen(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.04,
    gain: 0.45 * volume,
    type: 'bandpass',
    freq: 2400,
    q: 4,
    attack: 0.001,
  });
  burst(ctx, out, noise, {
    t: t + 0.08,
    dur: 0.55,
    gain: 0.2 * volume,
    type: 'bandpass',
    freq: rng.range(520, 700),
    freqEnd: rng.range(900, 1200),
    q: 16,
    attack: 0.18,
  });
  tone(ctx, out, { t: t + 0.05, dur: 0.2, gain: 0.14 * volume, freq: 120, freqEnd: 80 });
}

/** Y al cerrarse: un chirrido corto, el golpe de la hoja contra el marco y el resbalón. */
export function roomDoorClose(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.35,
    gain: 0.14 * volume,
    type: 'bandpass',
    freq: rng.range(800, 1000),
    freqEnd: rng.range(500, 650),
    q: 16,
    attack: 0.08,
  });
  tone(ctx, out, { t: t + 0.46, dur: 0.28, gain: 0.55 * volume, freq: 92, freqEnd: 40 });
  burst(ctx, out, noise, {
    t: t + 0.46,
    dur: 0.09,
    gain: 0.35 * volume,
    type: 'lowpass',
    freq: 900,
    attack: 0.002,
  });
  burst(ctx, out, noise, {
    t: t + 0.55,
    dur: 0.035,
    gain: 0.3 * volume,
    type: 'bandpass',
    freq: 2600,
    q: 4,
    attack: 0.001,
  });
}

/** La taquilla: salta el pestillo y la puerta gira con la bisagra seca. */
export function lockerOpen(v: Voice): void {
  const { ctx, out, noise, t, volume } = v;
  burst(ctx, out, noise, {
    t,
    dur: 0.05,
    gain: 0.55 * volume,
    type: 'bandpass',
    freq: 900,
    q: 2,
    attack: 0.001,
  });
  tone(ctx, out, { t, dur: 0.3, gain: 0.3 * volume, freq: 118, freqEnd: 62 });
  burst(ctx, out, noise, {
    t: t + 0.14,
    dur: 0.8,
    gain: 0.26 * volume,
    type: 'bandpass',
    freq: 640,
    freqEnd: 1100,
    q: 14,
    attack: 0.3,
  });
  tone(ctx, out, {
    t: t + 0.14,
    dur: 0.7,
    gain: 0.07 * volume,
    freq: 210,
    freqEnd: 320,
    type: 'sawtooth',
    attack: 0.3,
  });
}

/**
 * Los raíles «cantando»: el tren lejano llega antes por el acero que por el aire. Dos o tres pings
 * metálicos que bajan de tono; agudos a propósito, para que se sepa de qué lado vienen.
 */
export function railSing(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  const base = 1250 + rng.float() * 450;
  for (let i = 0; i < 3; i++) {
    const at = t + i * (0.11 + rng.float() * 0.07);
    const gain = (0.12 - i * 0.03) * volume;
    tone(ctx, out, { t: at, dur: 0.5, gain, freq: base, freqEnd: base * 0.93, attack: 0.01 });
    tone(ctx, out, {
      t: at,
      dur: 0.3,
      gain: gain * 0.5,
      freq: base * 1.51,
      freqEnd: base * 1.42,
      attack: 0.008,
    });
    burst(ctx, out, noise, {
      t: at,
      dur: 0.03,
      gain: gain * 1.4,
      type: 'bandpass',
      freq: base * 2,
      q: 3,
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Bichos
// ---------------------------------------------------------------------------------------------

/** Chillidos de rata al salir corriendo, con las uñas sobre el suelo. */
export function ratSqueak(v: Voice): void {
  const { ctx, out, t, rng, volume } = v;
  for (let k = 0; k < rng.int(2, 3); k++) {
    const f = rng.range(3200, 4600);
    tone(ctx, out, {
      t: t + k * 0.09 + rng.float() * 0.02,
      dur: 0.07,
      gain: 0.15 * volume,
      type: 'triangle',
      freq: f,
      freqEnd: f * rng.range(0.6, 1.3),
      attack: 0.006,
    });
  }
  skitter(v);
}

/** Patitas sobre el suelo: toques secos, muy seguidos, que se apagan al alejarse. */
export function skitter(v: Voice): void {
  const { ctx, out, noise, t, rng, volume } = v;
  for (let k = 0; k < 14; k++) {
    burst(ctx, out, noise, {
      t: t + k * 0.038 + rng.float() * 0.015,
      dur: 0.018,
      gain: 0.34 * volume * (1 - k / 18),
      type: 'bandpass',
      freq: rng.range(2500, 5200),
      q: 2.5,
      offset: rng.float(),
    });
  }
}

/** Zumbido de mosca que va y viene. */
export function flyBuzz(v: Voice): void {
  const { ctx, out, t, rng, volume } = v;
  const f = rng.range(170, 230);
  for (const [k, detune] of [0, 14].entries()) {
    tone(ctx, out, {
      t: t + k * 0.01,
      dur: 0.7,
      gain: 0.035 * volume,
      type: 'sawtooth',
      freq: f,
      freqEnd: f * rng.range(0.85, 1.2),
      detune,
      attack: 0.2,
    });
  }
}

/** Catálogo para el modo depuración (tecla P) y para medir niveles. */
export const SOUND_NAMES = [
  'footstep-tile',
  'footstep-concrete',
  'footstep-metal',
  'footstep-wood',
  'footstep-wet',
  'footstep-gravel',
  'footstep-lino',
  'footstep-rubber',
  'flashlight',
  'pickup',
  'paper',
  'deny',
  'crank',
  'lever',
  'descend',
  'door-open',
  'door-close',
  'chime',
  'brake',
  'drip',
  'creak',
  'far-clank',
  'clock-tone',
  'drone',
  'distant-train',
  'track-clack',
  'air-brake',
  'train-stop',
  'wheel-clack',
  'train-horn',
  'knock',
  'handle',
  'whisper',
  'power-down',
  'rewind',
  'heartbeat',
  'sting',
  'body-fall',
  'shadow-breath',
  'neck-crack',
  'knuckles',
  'jaw-chatter',
  'jaw-open',
  'coat-rustle',
  'shadow-scare',
  'shadow-grab',
  'shadow-lunge',
  'spark',
  'breaker',
  'pipe-turn',
  'tuner',
  'tumbler',
  'pad',
  'valve',
  'ticket',
  'shutter-up',
  'gate-release',
  'room-door-open',
  'room-door-close',
  'locker-open',
  'rail-sing',
  'rat-squeak',
  'skitter',
  'fly-buzz',
  ...PROP_SOUND_NAMES,
] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

export function playSound(name: SoundName, v: Voice): void {
  switch (name) {
    case 'footstep-tile':
      return footstep(v, 'tile');
    case 'footstep-concrete':
      return footstep(v, 'concrete');
    case 'footstep-metal':
      return footstep(v, 'metal');
    case 'footstep-wood':
      return footstep(v, 'wood');
    case 'footstep-wet':
      return footstep(v, 'wet');
    case 'footstep-gravel':
      return footstep(v, 'gravel');
    case 'footstep-lino':
      return footstep(v, 'lino');
    case 'footstep-rubber':
      return footstep(v, 'rubber');
    case 'flashlight':
      return flashlightClick(v, true);
    case 'pickup':
      return pickup(v);
    case 'paper':
      return paper(v);
    case 'deny':
      return deny(v);
    case 'crank':
      return crank(v);
    case 'lever':
      return lever(v);
    case 'descend':
      return descend(v);
    case 'door-open':
      return doorHiss(v, true);
    case 'door-close':
      return doorHiss(v, false);
    case 'chime':
      return doorChime(v, false);
    case 'brake':
      return brakeSqueal(v);
    case 'drip':
      return drip(v);
    case 'creak':
      return creak(v);
    case 'far-clank':
      return farClank(v);
    case 'clock-tone':
      return clockTone(v, 1);
    case 'drone':
      return drone(v);
    case 'distant-train':
      return distantTrain(v);
    case 'track-clack':
      return trackClack(v);
    case 'air-brake':
      return airBrake(v);
    case 'train-stop':
      return trainStop(v);
    case 'wheel-clack':
      return wheelClack(v);
    case 'train-horn':
      return trainHorn(v);
    case 'knock':
      return knock(v);
    case 'rat-squeak':
      return ratSqueak(v);
    case 'skitter':
      return skitter(v);
    case 'fly-buzz':
      return flyBuzz(v);
    case 'handle':
      return handleRattle(v);
    case 'whisper':
      return whisper(v);
    case 'power-down':
      return powerDown(v);
    case 'rewind':
      return rewind(v, 1);
    case 'heartbeat':
      return heartbeat(v);
    case 'sting':
      return sting(v);
    case 'body-fall':
      return bodyFall(v);
    case 'shadow-breath':
      return shadowBreath(v);
    case 'neck-crack':
      return neckCrack(v);
    case 'knuckles':
      return knuckles(v);
    case 'jaw-chatter':
      return jawChatter(v);
    case 'jaw-open':
      return jawOpen(v);
    case 'coat-rustle':
      return coatRustle(v);
    case 'shadow-scare':
      return shadowScare(v);
    case 'shadow-grab':
      return shadowGrab(v);
    case 'shadow-lunge':
      return shadowLunge(v);
    case 'spark':
      return spark(v);
    case 'breaker':
      return breaker(v);
    case 'pipe-turn':
      return pipeTurn(v);
    case 'tuner':
      return tuner(v);
    case 'tumbler':
      return tumbler(v);
    case 'pad':
      return pad(v);
    case 'valve':
      return valve(v);
    case 'ticket':
      return ticketDrop(v);
    case 'gate-release':
      return gateRelease(v);
    case 'room-door-open':
      return roomDoorOpen(v);
    case 'room-door-close':
      return roomDoorClose(v);
    case 'shutter-up':
      return shutterUp(v);
    case 'locker-open':
      return lockerOpen(v);
    case 'rail-sing':
      return railSing(v);
    default:
      return PROP_RECIPES[name](v);
  }
}

/** Duración aproximada (s) de cada sonido, para renderizarlo entero fuera de línea. */
export const SOUND_SECONDS: Record<SoundName, number> = {
  'footstep-tile': 0.4,
  'footstep-concrete': 0.4,
  'footstep-metal': 0.6,
  'footstep-wood': 0.45,
  'footstep-wet': 0.5,
  'footstep-gravel': 0.45,
  'footstep-lino': 0.35,
  'footstep-rubber': 0.35,
  flashlight: 0.1,
  pickup: 0.5,
  paper: 0.4,
  deny: 0.4,
  crank: 0.7,
  lever: 1.8,
  descend: 3,
  'door-open': 1.2,
  'door-close': 1.2,
  chime: 1.2,
  brake: 3.8,
  drip: 0.4,
  creak: 2.6,
  'far-clank': 1.2,
  'clock-tone': 6.2,
  drone: 11.5,
  'distant-train': 7.5,
  'track-clack': 0.4,
  'air-brake': 1.6,
  'train-stop': 1.4,
  'wheel-clack': 0.4,
  'train-horn': 2.5,
  knock: 2.2,
  'rat-squeak': 0.7,
  skitter: 0.6,
  'fly-buzz': 0.8,
  handle: 0.6,
  whisper: 3.6,
  'power-down': 1.9,
  rewind: 1.4,
  heartbeat: 0.5,
  sting: 2.6,
  'body-fall': 0.7,
  'shadow-breath': 3.3,
  'neck-crack': 0.3,
  knuckles: 0.6,
  'jaw-chatter': 0.6,
  'jaw-open': 1.3,
  'coat-rustle': 0.9,
  'shadow-scare': 1.5,
  'shadow-grab': 1.7,
  'shadow-lunge': 0.8,
  spark: 0.3,
  breaker: 0.3,
  'pipe-turn': 0.6,
  tuner: 0.3,
  tumbler: 0.5,
  pad: 0.5,
  valve: 0.4,
  ticket: 0.3,
  'shutter-up': 2.3,
  'gate-release': 1.1,
  'room-door-open': 0.8,
  'room-door-close': 0.8,
  'locker-open': 1.1,
  'rail-sing': 0.9,
  ...PROP_SOUND_SECONDS,
};

export interface RenderStats {
  name: string;
  seconds: number;
  peak: number;
  rms: number;
  /** Segundo en el que el sonido cae por debajo de −60 dB del pico (su duración audible). */
  audibleSeconds: number;
  nan: boolean;
}

/** Renderiza un sonido sin altavoces y mide su nivel. Solo en navegador (`OfflineAudioContext`). */
export async function renderStats(name: SoundName, sampleRate = 22050): Promise<RenderStats> {
  const seconds = SOUND_SECONDS[name];
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
  const noise = makeNoise(ctx, 1, 7);
  playSound(name, { ctx, out: ctx.destination, noise, t: 0.01, rng: new Random(3), volume: 1 });
  const buf = await ctx.startRendering();
  const data = buf.getChannelData(0);
  let peak = 0;
  let sum = 0;
  let nan = false;
  for (const s of data) {
    if (Number.isNaN(s)) nan = true;
    peak = Math.max(peak, Math.abs(s));
    sum += s * s;
  }
  let last = 0;
  const floor = peak * 0.001;
  for (let i = 0; i < data.length; i++) if (Math.abs(data[i] as number) > floor) last = i;
  return {
    name,
    seconds,
    peak,
    rms: Math.sqrt(sum / data.length),
    audibleSeconds: last / sampleRate,
    nan,
  };
}
