import { Random } from '../core/prng';
import { burst, tone, type Voice } from './nodes';

/**
 * Sonidos del mobiliario: golpes sueltos (`PROP_RECIPES`) y lo que suena mientras está en marcha
 * (`startLoop`: agua, secamanos, motores, zumbidos). Todo sintetizado, y siempre a través de un
 * emisor, así que las paredes y la distancia lo apagan como al resto.
 */

type Recipe = (v: Voice) => void;

/** Golpe de chapa: clac con parciales que no son armónicos, como una lámina. */
function clank(v: Voice, at: number, gain: number, base: number): void {
  const { ctx, out, noise, volume } = v;
  burst(ctx, out, noise, {
    t: at,
    dur: 0.045,
    gain: gain * volume,
    type: 'bandpass',
    freq: base * 6,
    q: 2,
    attack: 0.001,
  });
  [1, 2.31, 3.87].forEach((k, i) =>
    tone(ctx, out, {
      t: at,
      dur: 0.32 - i * 0.07,
      gain: (gain * volume * 0.32) / (i + 1),
      freq: base * k,
      freqEnd: base * k * 0.96,
      type: 'triangle',
      attack: 0.001,
    }),
  );
}

/** Chirrido de bisagra seca. */
function hinge(v: Voice, at: number, gain: number, from: number, to: number, dur: number): void {
  const { ctx, out, noise, volume } = v;
  burst(ctx, out, noise, {
    t: at,
    dur,
    gain: gain * volume,
    type: 'bandpass',
    freq: from,
    freqEnd: to,
    q: 18,
    attack: dur * 0.35,
  });
}

const RECIPES = {
  'metal-door': (v) => {
    clank(v, v.t, 0.3, 190 * v.rng.range(0.92, 1.08));
    hinge(v, v.t + 0.07, 0.16, 720, 1150, 0.42);
  },
  'metal-door-close': (v) => {
    hinge(v, v.t, 0.09, 900, 650, 0.25);
    clank(v, v.t + 0.3, 0.55, 150 * v.rng.range(0.92, 1.08));
  },
  'stall-door': (v) => {
    clank(v, v.t, 0.18, 320);
    hinge(v, v.t + 0.05, 0.22, 520, 880, 0.6);
    clank(v, v.t + 0.72, 0.2, 120);
  },
  'fridge-open': (v) => {
    const { ctx, out, noise, t, volume } = v;
    // La junta de goma se despega y las botellas tintinean
    burst(ctx, out, noise, {
      t,
      dur: 0.16,
      gain: 0.35 * volume,
      type: 'lowpass',
      freq: 420,
      freqEnd: 1400,
      attack: 0.04,
    });
    for (let i = 0; i < 3; i++)
      tone(ctx, out, {
        t: t + 0.16 + i * 0.05,
        dur: 0.14,
        gain: 0.05 * volume,
        freq: v.rng.range(1700, 2600),
      });
  },
  'fridge-close': (v) => {
    const { ctx, out, noise, t, volume } = v;
    tone(ctx, out, { t: t + 0.18, dur: 0.22, gain: 0.45 * volume, freq: 84, freqEnd: 46 });
    burst(ctx, out, noise, {
      t: t + 0.18,
      dur: 0.1,
      gain: 0.3 * volume,
      type: 'lowpass',
      freq: 600,
    });
    for (let i = 0; i < 2; i++)
      tone(ctx, out, {
        t: t + 0.22 + i * 0.06,
        dur: 0.12,
        gain: 0.04 * volume,
        freq: v.rng.range(1700, 2600),
      });
  },
  'drawer-slide': (v) => {
    const { ctx, out, noise, t, volume } = v;
    burst(ctx, out, noise, {
      t,
      dur: 0.32,
      gain: 0.2 * volume,
      type: 'bandpass',
      freq: 480,
      freqEnd: 900,
      q: 1.4,
      attack: 0.08,
    });
    clank(v, t + 0.3, 0.16, 210);
  },
  coin: (v) => {
    const { ctx, out, t, volume } = v;
    // La moneda cae por la ranura rebotando en el canal
    [0, 0.09, 0.2, 0.38].forEach((d, i) =>
      tone(ctx, out, {
        t: t + d,
        dur: 0.12,
        gain: (0.2 - i * 0.035) * volume,
        freq: 2900 - i * 260,
        type: 'triangle',
        attack: 0.001,
      }),
    );
    clank(v, t + 0.45, 0.12, 260);
  },
  drink: (v) => {
    const { ctx, out, noise, t, volume, rng } = v;
    // La anilla (o el vaso), tres tragos y el aire que se suelta al acabar
    burst(ctx, out, noise, {
      t,
      dur: 0.02,
      gain: 0.3 * volume,
      type: 'bandpass',
      freq: 2600,
      q: 2,
    });
    burst(ctx, out, noise, {
      t: t + 0.04,
      dur: 0.25,
      gain: 0.09 * volume,
      type: 'highpass',
      freq: 3000,
    });
    for (let i = 0; i < 3; i++) {
      const at = t + 0.42 + i * (0.3 + rng.float() * 0.05);
      tone(ctx, out, {
        t: at,
        dur: 0.11,
        gain: 0.2 * volume,
        freq: 190,
        freqEnd: 95,
        attack: 0.02,
      });
      burst(ctx, out, noise, { t: at, dur: 0.09, gain: 0.12 * volume, type: 'lowpass', freq: 520 });
    }
    burst(ctx, out, noise, {
      t: t + 1.45,
      dur: 0.4,
      gain: 0.1 * volume,
      type: 'bandpass',
      freq: 900,
      freqEnd: 500,
      attack: 0.08,
    });
  },
  vend: (v) => {
    const { ctx, out, noise, t, volume } = v;
    // Motor de la espiral, y la lata que cae
    tone(ctx, out, {
      t: t + 0.55,
      dur: 1.25,
      gain: 0.12 * volume,
      freq: 96,
      type: 'sawtooth',
      attack: 0.1,
    });
    burst(ctx, out, noise, {
      t: t + 0.55,
      dur: 1.25,
      gain: 0.08 * volume,
      type: 'bandpass',
      freq: 1200,
      q: 3,
      attack: 0.1,
    });
    clank(v, t + 1.85, 0.6, 130);
    clank(v, t + 2.02, 0.28, 165);
  },
  beeps: (v) => {
    const { ctx, out, t, volume } = v;
    [0, 0.18, 0.36].forEach((d, i) =>
      tone(ctx, out, {
        t: t + d,
        dur: 0.09,
        gain: 0.11 * volume,
        freq: i === 2 ? 990 : 780,
        type: 'square',
      }),
    );
  },
  printer: (v) => {
    const { ctx, out, noise, t, volume } = v;
    for (let i = 0; i < 26; i++)
      burst(ctx, out, noise, {
        t: t + 0.55 + i * 0.045,
        dur: 0.03,
        gain: 0.16 * volume,
        type: 'bandpass',
        freq: i % 2 ? 1900 : 2500,
        q: 6,
        attack: 0.002,
      });
    clank(v, t + 1.82, 0.14, 380); // la cuchilla
  },
  flush: (v) => {
    const { ctx, out, noise, t, volume } = v;
    clank(v, t, 0.14, 240);
    // Cae el agua, gorgotea el sifón y la cisterna se vuelve a llenar
    burst(ctx, out, noise, {
      t: t + 0.12,
      dur: 2.1,
      gain: 0.6 * volume,
      type: 'lowpass',
      freq: 2400,
      freqEnd: 380,
      attack: 0.18,
    });
    for (let i = 0; i < 12; i++)
      tone(ctx, out, {
        t: t + 1.4 + i * 0.09 + v.rng.range(0, 0.05),
        dur: 0.11,
        gain: 0.12 * volume,
        freq: v.rng.range(110, 260),
        freqEnd: v.rng.range(280, 420),
      });
    burst(ctx, out, noise, {
      t: t + 2.4,
      dur: 3.4,
      gain: 0.12 * volume,
      type: 'bandpass',
      freq: 2100,
      freqEnd: 3400,
      q: 1.2,
      attack: 0.4,
    });
  },
  'urinal-flush': (v) => {
    const { ctx, out, noise, t, volume } = v;
    clank(v, t, 0.1, 300);
    burst(ctx, out, noise, {
      t: t + 0.08,
      dur: 2.2,
      gain: 0.3 * volume,
      type: 'bandpass',
      freq: 2600,
      freqEnd: 900,
      q: 0.8,
      attack: 0.25,
    });
  },
  register: (v) => {
    const { ctx, out, t, volume } = v;
    clank(v, t, 0.3, 240);
    for (const f of [2093, 2637, 3136])
      tone(ctx, out, { t: t + 0.08, dur: 0.9, gain: 0.07 * volume, freq: f, attack: 0.002 });
    clank(v, t + 0.22, 0.25, 160);
  },
  rummage: (v) => {
    const { ctx, out, noise, t, rng, volume } = v;
    for (let i = 0; i < 9; i++)
      burst(ctx, out, noise, {
        t: t + i * 0.11 + rng.range(0, 0.06),
        dur: rng.range(0.05, 0.14),
        gain: rng.range(0.07, 0.2) * volume,
        type: 'bandpass',
        freq: rng.range(700, 3600),
        q: rng.range(0.8, 3),
        attack: 0.012,
      });
    clank(v, t + rng.range(0.3, 0.8), 0.07, rng.range(200, 420));
  },
  'knock-wood': (v) => {
    const { ctx, out, noise, t, volume } = v;
    for (const d of [0, 0.26]) {
      tone(ctx, out, { t: t + d, dur: 0.18, gain: 0.5 * volume, freq: 160, freqEnd: 92 });
      burst(ctx, out, noise, {
        t: t + d,
        dur: 0.05,
        gain: 0.3 * volume,
        type: 'bandpass',
        freq: 620,
        q: 3,
        attack: 0.001,
      });
    }
  },
  extinguisher: (v) => {
    const { ctx, out, noise, t, volume } = v;
    clank(v, t, 0.16, 420);
    burst(ctx, out, noise, {
      t: t + 0.08,
      dur: 1.3,
      gain: 0.55 * volume,
      type: 'highpass',
      freq: 2400,
      attack: 0.03,
    });
  },
  'phone-dial': (v) => {
    const { ctx, out, noise, t, volume } = v;
    clank(v, t, 0.18, 280);
    // Tono de línea europeo, que de pronto se corta y deja estática
    tone(ctx, out, { t: t + 0.25, dur: 2.2, gain: 0.12 * volume, freq: 425, attack: 0.02 });
    burst(ctx, out, noise, {
      t: t + 2.45,
      dur: 1.6,
      gain: 0.07 * volume,
      type: 'bandpass',
      freq: 1500,
      q: 0.7,
      attack: 0.05,
    });
    clank(v, t + 4.2, 0.2, 240);
  },
  intercom: (v) => {
    const { ctx, out, noise, t, rng, volume } = v;
    tone(ctx, out, { t, dur: 0.3, gain: 0.14 * volume, freq: 660, type: 'square' });
    burst(ctx, out, noise, {
      t: t + 0.4,
      dur: 3.2,
      gain: 0.09 * volume,
      type: 'bandpass',
      freq: 1400,
      q: 0.8,
      attack: 0.1,
    });
    // Alguien respira al otro lado
    for (const d of [1.1, 2.3])
      burst(ctx, out, noise, {
        t: t + d,
        dur: rng.range(0.6, 0.85),
        gain: 0.22 * volume,
        type: 'bandpass',
        freq: 420,
        freqEnd: 300,
        q: 2.5,
        attack: 0.3,
      });
  },
  relays: (v) => {
    const { ctx, out, noise, t, rng, volume } = v;
    let at = t;
    for (let i = 0; i < 22; i++) {
      at += rng.range(0.03, 0.12);
      burst(ctx, out, noise, {
        t: at,
        dur: 0.018,
        gain: rng.range(0.14, 0.3) * volume,
        type: 'bandpass',
        freq: rng.range(1500, 3200),
        q: 5,
        attack: 0.001,
      });
    }
  },
  console: (v) => {
    const { ctx, out, t, rng, volume } = v;
    for (let i = 0; i < 3; i++) {
      clank(v, t + i * 0.22, 0.1, 520);
      tone(ctx, out, {
        t: t + 0.1 + i * 0.22,
        dur: 0.08,
        gain: 0.07 * volume,
        freq: rng.pick([520, 660, 880]),
        type: 'square',
      });
    }
  },
  zap: (v) => {
    const { ctx, out, noise, t, rng, volume } = v;
    for (let i = 0; i < 7; i++)
      burst(ctx, out, noise, {
        t: t + i * 0.035 + rng.range(0, 0.02),
        dur: rng.range(0.015, 0.05),
        gain: rng.range(0.3, 0.55) * volume,
        type: 'highpass',
        freq: rng.range(1800, 3600),
        attack: 0.001,
      });
    tone(ctx, out, { t, dur: 0.35, gain: 0.3 * volume, freq: 100, type: 'sawtooth' });
  },
  'valve-rush': (v) => {
    const { ctx, out, noise, t, volume } = v;
    hinge(v, t, 0.2, 1300, 900, 0.5);
    burst(ctx, out, noise, {
      t: t + 0.4,
      dur: 2.6,
      gain: 0.38 * volume,
      type: 'bandpass',
      freq: 700,
      freqEnd: 1900,
      q: 1.1,
      attack: 0.5,
    });
    clank(v, t + 1.1, 0.3, 110); // golpe de ariete
  },
  'motor-stop': (v) => {
    const { ctx, out, noise, t, volume } = v;
    tone(ctx, out, {
      t,
      dur: 1.6,
      gain: 0.3 * volume,
      freq: 70,
      freqEnd: 18,
      type: 'sawtooth',
      attack: 0.02,
    });
    burst(ctx, out, noise, {
      t,
      dur: 1.4,
      gain: 0.12 * volume,
      type: 'lowpass',
      freq: 900,
      freqEnd: 120,
    });
    clank(v, t + 1.45, 0.2, 90);
  },
  'sit-down': (v) => {
    const { ctx, out, noise, t, volume } = v;
    burst(ctx, out, noise, {
      t,
      dur: 0.3,
      gain: 0.16 * volume,
      type: 'lowpass',
      freq: 900,
      freqEnd: 300,
      attack: 0.06,
    });
    hinge(v, t + 0.18, 0.08, 380, 300, 0.35);
  },
  // Otro tren cruza por la vía de al lado: golpe de aire, rugido que pasa y las juntas
  'pass-by': (v) => {
    const { ctx, out, noise, t, volume } = v;
    burst(ctx, out, noise, {
      t,
      dur: 0.5,
      gain: 0.55 * volume,
      type: 'lowpass',
      freq: 300,
      freqEnd: 1800,
      attack: 0.3,
    });
    burst(ctx, out, noise, {
      t: t + 0.4,
      dur: 1.9,
      gain: 0.45 * volume,
      type: 'lowpass',
      freq: 1500,
      freqEnd: 220,
      attack: 0.1,
    });
    tone(ctx, out, { t: t + 0.15, dur: 1.8, gain: 0.2 * volume, freq: 118, freqEnd: 71 });
    for (let i = 0; i < 9; i++) clank(v, t + 0.45 + i * 0.17 + (i % 2) * 0.05, 0.16, 110);
  },
  // Un móvil: dos notas que se alternan, dos veces
  'phone-ring': (v) => {
    const { ctx, out, t, volume } = v;
    for (const start of [0, 0.5])
      for (let i = 0; i < 6; i++)
        tone(ctx, out, {
          t: t + start + i * 0.055,
          dur: 0.05,
          gain: 0.12 * volume,
          freq: i % 2 ? 1760 : 1320,
          type: 'square',
        });
  },
  // Alguien que suelta el aire despacio, muy cerca
  breath: (v) => {
    const { ctx, out, noise, t, volume } = v;
    burst(ctx, out, noise, {
      t,
      dur: 1.3,
      gain: 0.22 * volume,
      type: 'bandpass',
      freq: 900,
      freqEnd: 420,
      attack: 0.45,
    });
    burst(ctx, out, noise, {
      t: t + 0.1,
      dur: 1,
      gain: 0.1 * volume,
      type: 'lowpass',
      freq: 500,
      freqEnd: 200,
      attack: 0.3,
    });
  },
  // Se cuela una imagen en una tele: un desgarro de ruido y un quejido que baja
  'tv-flash': (v) => {
    const { ctx, out, noise, t, volume, rng } = v;
    burst(ctx, out, noise, {
      t,
      dur: 0.16,
      gain: 0.16 * volume,
      type: 'bandpass',
      freq: 3200 * rng.range(0.7, 1.3),
      freqEnd: 500,
      q: 1.2,
      attack: 0.002,
    });
    tone(ctx, out, {
      t: t + 0.02,
      dur: 0.5,
      gain: 0.07 * volume,
      freq: 170 * rng.range(0.8, 1.2),
      freqEnd: 62,
      type: 'sawtooth',
      attack: 0.02,
    });
  },
  // El interruptor y el tubo que coge tensión
  'tv-switch': (v) => {
    const { ctx, out, noise, t, volume } = v;
    burst(ctx, out, noise, {
      t,
      dur: 0.03,
      gain: 0.35 * volume,
      type: 'bandpass',
      freq: 1800,
      q: 3,
      attack: 0.001,
    });
    tone(ctx, out, {
      t: t + 0.04,
      dur: 0.3,
      gain: 0.12 * volume,
      freq: 90,
      freqEnd: 45,
      type: 'sine',
      attack: 0.005,
    });
    tone(ctx, out, {
      t: t + 0.05,
      dur: 0.6,
      gain: 0.025 * volume,
      freq: 2000,
      freqEnd: 9400,
      type: 'sine',
      attack: 0.2,
    });
  },
  // Todas las teles a la vez: un acorde que no resuelve
  'tv-chorus': (v) => {
    const { ctx, out, noise, t, volume } = v;
    for (const [freq, gain] of [
      [87, 0.14],
      [92.5, 0.12],
      [185, 0.06],
      [523, 0.03],
      [554, 0.03],
    ] as const)
      tone(ctx, out, {
        t,
        dur: 1.8,
        gain: gain * volume,
        freq,
        freqEnd: freq * 0.94,
        type: 'sawtooth',
        attack: 0.35,
      });
    burst(ctx, out, noise, {
      t,
      dur: 1.6,
      gain: 0.09 * volume,
      type: 'bandpass',
      freq: 700,
      freqEnd: 2600,
      q: 2,
      attack: 0.9,
    });
  },
  // Girar el dial: un silbido que sube, baja y se asienta
  'radio-tune': (v) => {
    const { ctx, out, noise, t, volume } = v;
    burst(ctx, out, noise, {
      t,
      dur: 0.03,
      gain: 0.3 * volume,
      type: 'bandpass',
      freq: 1400,
      q: 4,
      attack: 0.001,
    });
    for (const [at, from, to] of [
      [0.05, 500, 2900],
      [0.27, 2900, 900],
      [0.47, 900, 1300],
    ] as const)
      tone(ctx, out, {
        t: t + at,
        dur: 0.22,
        gain: 0.05 * volume,
        freq: from,
        freqEnd: to,
        type: 'sine',
        attack: 0.03,
      });
    burst(ctx, out, noise, {
      t: t + 0.05,
      dur: 0.65,
      gain: 0.08 * volume,
      type: 'bandpass',
      freq: 2200,
      freqEnd: 800,
      q: 0.8,
      attack: 0.1,
    });
  },
  // Una palma contra el cristal, que luego resbala
  palm: (v) => {
    const { ctx, out, noise, t, volume } = v;
    burst(ctx, out, noise, {
      t,
      dur: 0.09,
      gain: 0.4 * volume,
      type: 'lowpass',
      freq: 700,
      freqEnd: 200,
    });
    tone(ctx, out, {
      t: t + 0.16,
      dur: 0.45,
      gain: 0.05 * volume,
      freq: 620,
      freqEnd: 380,
      type: 'triangle',
      attack: 0.08,
    });
  },
} satisfies Record<string, Recipe>;

export type PropSoundName = keyof typeof RECIPES;
export const PROP_RECIPES: Record<PropSoundName, Recipe> = RECIPES;
export const PROP_SOUND_NAMES = Object.keys(RECIPES) as PropSoundName[];

/** Duración aproximada (s), para renderizarlos fuera de línea y para soltar el emisor. */
export const PROP_SOUND_SECONDS: Record<PropSoundName, number> = {
  'metal-door': 0.7,
  'metal-door-close': 0.8,
  'stall-door': 1.2,
  'fridge-open': 0.6,
  'fridge-close': 0.6,
  'drawer-slide': 0.8,
  coin: 0.9,
  drink: 2,
  vend: 2.5,
  beeps: 0.6,
  printer: 2.2,
  flush: 6,
  'urinal-flush': 2.5,
  register: 1.2,
  rummage: 1.4,
  'knock-wood': 0.6,
  extinguisher: 1.5,
  'phone-dial': 4.6,
  intercom: 3.8,
  relays: 2.8,
  console: 1,
  zap: 0.5,
  'valve-rush': 3.2,
  'motor-stop': 1.9,
  'sit-down': 0.7,
  'pass-by': 2.4,
  'phone-ring': 0.9,
  breath: 1.4,
  palm: 0.7,
  'tv-flash': 0.6,
  'tv-switch': 0.7,
  'tv-chorus': 2,
  'radio-tune': 0.8,
};

// ---------------------------------------------------------------------------------- bucles

export type LoopKind =
  | 'tap'
  | 'shower'
  | 'dryer'
  | 'generator'
  | 'pump'
  | 'fan'
  | 'winch'
  | 'coffee'
  | 'kettle'
  | 'hum'
  | 'tv'
  | 'radio'
  | 'tick'
  | 'flare';

/** Segundos de cada búfer en bucle. Los periodos de los motores encajan un número entero de veces. */
const LOOP_SECONDS = 2;

/**
 * Las muestras de un bucle (entre −1 y 1), calculadas a mano: así el agua tiene sus gotas y los
 * motores sus explosiones. Deterministas y sin Web Audio, para probarlas en Node.
 */
export function loopSamples(kind: LoopKind, rate: number): Float32Array {
  const n = Math.floor(rate * LOOP_SECONDS);
  const out = new Float32Array(n);
  const rng = new Random(9000 + kind.length * 131 + kind.charCodeAt(0));
  const white = (): number => rng.float() * 2 - 1;
  const TAU = Math.PI * 2;

  /** Ruido con un paso bajo de un polo (`k` cerca de 0: muy grave). */
  const lowNoise = (k: number): (() => number) => {
    let y = 0;
    return () => (y += k * (white() - y));
  };
  /** Gotas y burbujas: senos cortos que suben de tono, repartidos por todo el bucle. */
  const droplets = (count: number, gain: number, lo: number, hi: number): void => {
    for (let d = 0; d < count; d++) {
      const start = rng.int(0, n - 1);
      const f = rng.range(lo, hi);
      const len = Math.floor(rate * rng.range(0.006, 0.022));
      const g = gain * rng.range(0.3, 1);
      let phase = 0;
      for (let i = 0; i < len; i++) {
        phase += (TAU * f * (1 + i / len)) / rate;
        const k = (start + i) % n;
        out[k] = out[k]! + Math.sin(phase) * g * (1 - i / len) ** 2;
      }
    }
  };
  const add = (f: (t: number, i: number) => number): void => {
    for (let i = 0; i < n; i++) out[i] = out[i]! + f(i / rate, i);
  };

  if (kind === 'tap') {
    const hiss = lowNoise(0.45);
    add(() => hiss() * 0.22);
    droplets(520, 0.2, 500, 2200);
  } else if (kind === 'shower') {
    const hiss = lowNoise(0.8);
    add(() => hiss() * 0.3);
    droplets(1400, 0.11, 900, 4200);
  } else if (kind === 'dryer') {
    const roar = lowNoise(0.55);
    add((t) => roar() * 0.55 + Math.sin(TAU * 420 * t) * 0.06 + Math.sin(TAU * 1260 * t) * 0.025);
  } else if (kind === 'generator') {
    // Un motor diésel: 25 explosiones por segundo sobre un retumbo
    const bang = lowNoise(0.2);
    const rumble = lowNoise(0.03);
    add((t) => {
      const cycle = (t * 25) % 1;
      return (
        bang() * 2.2 * Math.exp(-cycle * 7) * 0.5 + rumble() * 1.6 + Math.sin(TAU * 50 * t) * 0.14
      );
    });
  } else if (kind === 'pump') {
    const flow = lowNoise(0.12);
    add(
      (t) =>
        Math.sin(TAU * 48 * t) * 0.3 +
        Math.sin(TAU * 96 * t) * 0.12 +
        flow() * (0.5 + 0.3 * Math.sin(TAU * 3 * t)),
    );
    droplets(60, 0.1, 140, 500);
  } else if (kind === 'fan') {
    const air = lowNoise(0.1);
    add((t) => air() * (1.1 + 0.45 * Math.sin(TAU * 11 * t)) + Math.sin(TAU * 66 * t) * 0.1);
    droplets(6, 0.2, 700, 900); // algo que roza en la rejilla
  } else if (kind === 'winch') {
    const gear = lowNoise(0.35);
    add((t) => {
      const tooth = Math.exp(-((t * 14) % 1) * 9);
      return Math.sin(TAU * 74 * t) * 0.22 + gear() * (0.15 + 0.75 * tooth);
    });
  } else if (kind === 'coffee') {
    const steam = lowNoise(0.7);
    add((t) => Math.sin(TAU * 100 * t) * 0.16 * (1 + 0.4 * Math.sin(TAU * 7 * t)) + steam() * 0.08);
    droplets(260, 0.22, 260, 900);
  } else if (kind === 'kettle') {
    const boil = lowNoise(0.08);
    const steam = lowNoise(0.9);
    add((t) => boil() * 1.2 + steam() * 0.12 + Math.sin(TAU * 1850 * t) * 0.03);
    droplets(420, 0.18, 120, 420);
  } else if (kind === 'flare') {
    // Siseo de la mezcla que arde y chasquidos sueltos
    const hiss = lowNoise(0.75);
    const roar = lowNoise(0.06);
    add((t) => hiss() * (0.34 + 0.1 * Math.sin(TAU * 13 * t)) + roar() * 0.8);
    for (let c = 0; c < 46; c++) {
      const start = rng.int(0, n - 1);
      const len = Math.floor(rate * rng.range(0.002, 0.008));
      const g = rng.range(0.2, 0.75);
      for (let i = 0; i < len; i++) {
        const k = (start + i) % n;
        out[k] = out[k]! + white() * g * (1 - i / len) ** 2;
      }
    }
  } else if (kind === 'tv') {
    // Nieve: ruido que sube y baja, el zumbido de la red y el silbido del tubo
    const snow = lowNoise(0.65);
    const slow = lowNoise(0.001);
    add(
      (t) =>
        snow() * (0.42 + 0.14 * Math.sin(TAU * 3 * t) + slow() * 2) +
        Math.sin(TAU * 50 * t) * 0.08 +
        Math.sin(TAU * 8500 * t) * 0.025,
    );
  } else if (kind === 'radio') {
    // Onda media sin sintonizar: siseo, chasquidos y un silbido que se pasea
    const hiss = lowNoise(0.3);
    let phase = 0;
    add((t) => {
      phase += (TAU * (1180 + 420 * Math.sin(TAU * 0.5 * t))) / rate;
      return hiss() * 0.5 + Math.sin(phase) * 0.06;
    });
    for (let c = 0; c < 60; c++) {
      const start = rng.int(0, n - 1);
      const len = Math.floor(rate * rng.range(0.001, 0.004));
      const g = rng.range(0.15, 0.6);
      for (let i = 0; i < len; i++) out[(start + i) % n]! += white() * g * (1 - i / len);
    }
  } else if (kind === 'hum') {
    const air = lowNoise(0.05);
    add(
      (t) =>
        Math.sin(TAU * 50 * t) * 0.3 +
        Math.sin(TAU * 100 * t) * 0.22 +
        Math.sin(TAU * 150 * t) * 0.07 +
        air() * 0.5,
    );
  } else {
    // Reloj: un tic y un tac por cada dos segundos
    for (const [at, f, g] of [
      [0, 2100, 0.9],
      [1, 1500, 0.7],
    ] as const) {
      const start = Math.floor(at * rate);
      const len = Math.floor(rate * 0.018);
      for (let i = 0; i < len; i++)
        out[start + i] =
          (Math.sin((TAU * f * i) / rate) * 0.6 + white() * 0.4) * g * (1 - i / len) ** 3;
    }
  }
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  if (peak > 1) for (let i = 0; i < n; i++) out[i] = out[i]! / peak;
  return out;
}

const buffers = new WeakMap<BaseAudioContext, Map<LoopKind, AudioBuffer>>();

/** Volumen de cada bucle. */
export const LOOP_GAIN: Record<LoopKind, number> = {
  tap: 0.55,
  shower: 0.65,
  dryer: 0.75,
  generator: 0.8,
  pump: 0.6,
  fan: 0.55,
  winch: 0.55,
  coffee: 0.4,
  kettle: 0.35,
  hum: 0.09,
  tv: 0.2,
  radio: 0.12,
  tick: 0.14,
  flare: 0.6,
};

/** Arranca un bucle en `out`; devuelve cómo pararlo (con un fundido de `fade` segundos). */
export function startLoop(
  ctx: BaseAudioContext,
  out: AudioNode,
  kind: LoopKind,
): (fade?: number) => void {
  let byKind = buffers.get(ctx);
  if (!byKind) buffers.set(ctx, (byKind = new Map()));
  let buffer = byKind.get(kind);
  if (!buffer) {
    const data = loopSamples(kind, ctx.sampleRate);
    buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.getChannelData(0).set(data);
    byKind.set(kind, buffer);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  // Los motores tardan en coger vueltas
  const slow = kind === 'generator' || kind === 'pump' || kind === 'fan' || kind === 'winch';
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(LOOP_GAIN[kind], t + (slow ? 1.4 : 0.15));
  if (slow) {
    src.playbackRate.setValueAtTime(0.35, t);
    src.playbackRate.linearRampToValueAtTime(1, t + 1.6);
  }
  src.connect(gain);
  gain.connect(out);
  src.start(t);
  return (fade = 0.2) => {
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0.0001, now, fade / 3);
    if (slow) src.playbackRate.setTargetAtTime(0.3, now, fade / 2);
    src.stop(now + fade * 1.5);
  };
}
