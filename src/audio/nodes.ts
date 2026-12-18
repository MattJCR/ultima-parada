import type { Random } from '../core/prng';

/** Primitivas de síntesis que comparten las recetas (`synth.ts` y `propSounds.ts`). */

export type Ctx = BaseAudioContext;

export interface Env {
  /** Segundo en el que empieza. */
  t: number;
  dur: number;
  gain: number;
  attack?: number;
}

/** Envolvente: sube linealmente en `attack` y baja exponencialmente hasta `t + dur`. */
function envelope(ctx: Ctx, out: AudioNode, e: Env): GainNode {
  const g = ctx.createGain();
  const a = Math.min(e.attack ?? 0.004, e.dur * 0.5);
  g.gain.setValueAtTime(0.0001, e.t);
  g.gain.linearRampToValueAtTime(e.gain, e.t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, e.t + e.dur);
  g.connect(out);
  return g;
}

/** Ráfaga de ruido filtrada. `freqEnd` desliza el filtro durante la ráfaga. */
export function burst(
  ctx: Ctx,
  out: AudioNode,
  noise: AudioBuffer,
  o: Env & { type: BiquadFilterType; freq: number; freqEnd?: number; q?: number; offset?: number },
): void {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.type;
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.freq, o.t);
  if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, o.t + o.dur);
  src.connect(f);
  f.connect(envelope(ctx, out, o));
  src.start(o.t, o.offset ?? 0);
  src.stop(o.t + o.dur + 0.05);
}

/** Tono con deslizamiento de frecuencia. */
export function tone(
  ctx: Ctx,
  out: AudioNode,
  o: Env & { type?: OscillatorType; freq: number; freqEnd?: number; detune?: number },
): void {
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, o.t);
  if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, o.t + o.dur);
  if (o.detune) osc.detune.value = o.detune;
  osc.connect(envelope(ctx, out, o));
  osc.start(o.t);
  osc.stop(o.t + o.dur + 0.05);
}

export interface Voice {
  ctx: Ctx;
  out: AudioNode;
  noise: AudioBuffer;
  /** Instante de inicio (segundos del contexto). */
  t: number;
  rng: Random;
  volume: number;
}
