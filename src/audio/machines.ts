/**
 * El zumbido continuo de lo que sigue enchufado en una estación vacía. Cada aparato suena a lo suyo
 * y desde donde está: la nevera de la expendedora, el transformador, el ventilador. Solo se oye el
 * más cercano (ver `AudioDirector`).
 */

export interface HumSpec {
  /** Osciladores: forma, frecuencia (Hz) y amplitud relativa. */
  tones: readonly (readonly [OscillatorType, number, number])[];
  /** Aire o roce: ruido filtrado en `freq` (Hz), con resonancia `q`. */
  noise?: { amp: number; freq: number; q: number };
  /** Corte general (Hz). */
  lowpass: number;
  /** Volumen a un par de metros. */
  gain: number;
}

const FRIDGE: HumSpec = {
  tones: [
    ['sine', 50, 1],
    ['sine', 100, 0.5],
    ['triangle', 151, 0.12],
  ],
  noise: { amp: 0.15, freq: 420, q: 0.7 },
  lowpass: 700,
  gain: 0.04,
};

/** Por nombre de pieza del kit. */
export const MACHINE_HUM: Readonly<Record<string, HumSpec>> = {
  vending: FRIDGE,
  fridge: FRIDGE,
  // El motor de la estación, en su armario de la sala de máquinas
  motor_starter: {
    tones: [
      ['sawtooth', 47, 0.7],
      ['sine', 94, 1],
      ['square', 23.5, 0.15],
    ],
    noise: { amp: 0.3, freq: 420, q: 1.4 },
    lowpass: 700,
    gain: 0.075,
  },
  transformer: {
    tones: [
      ['sine', 100, 1],
      ['sawtooth', 200, 0.2],
      ['sine', 400, 0.1],
    ],
    lowpass: 1100,
    gain: 0.055,
  },
  relay_rack: {
    tones: [
      ['sine', 100, 0.6],
      ['square', 50, 0.08],
    ],
    noise: { amp: 0.25, freq: 2400, q: 3 },
    lowpass: 2600,
    gain: 0.025,
  },
  fan_unit: {
    tones: [
      ['sine', 47, 0.7],
      ['sine', 63, 0.4],
    ],
    noise: { amp: 1.4, freq: 300, q: 0.5 },
    lowpass: 900,
    gain: 0.06,
  },
  battery_rack: {
    tones: [
      ['sine', 100, 0.4],
      ['sine', 150, 0.2],
    ],
    noise: { amp: 0.3, freq: 1200, q: 1.5 },
    lowpass: 1500,
    gain: 0.02,
  },
};

/** Monta el zumbido hacia `out` y devuelve cómo pararlo. */
export function createHum(
  ctx: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  spec: HumSpec,
): () => void {
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = spec.lowpass;
  lowpass.connect(out);
  const sources: AudioScheduledSourceNode[] = [];
  const wire = (source: AudioScheduledSourceNode, amp: number, via?: AudioNode): void => {
    const gain = ctx.createGain();
    gain.gain.value = amp;
    if (via) source.connect(via).connect(gain);
    else source.connect(gain);
    gain.connect(lowpass);
    source.start();
    sources.push(source);
  };
  for (const [type, freq, amp] of spec.tones) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    wire(o, amp);
  }
  if (spec.noise) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = spec.noise.freq;
    band.Q.value = spec.noise.q;
    wire(source, spec.noise.amp, band);
  }
  return () => {
    for (const s of sources) s.stop();
    lowpass.disconnect();
  };
}
