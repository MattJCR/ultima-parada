import { Random } from '../core/prng';
import type { RoomProbe } from './acoustics';

/**
 * El sonido del propio espacio: los primeros rebotes (un eco por cada superficie, a la distancia a
 * la que está de verdad) y las colas de reverberación, una por cada tamaño de sala.
 */

const SPEED_OF_SOUND = 343;

/** Tiempos de reverberación (s) con cola preparada. */
export const REVERB_BUCKETS: readonly number[] = [0.4, 0.75, 1.2, 1.8, 2.5, 3.3];

export const nearestBucket = (seconds: number): number =>
  REVERB_BUCKETS.reduce(
    (best, s, i) => (Math.abs(s - seconds) < Math.abs(REVERB_BUCKETS[best]! - seconds) ? i : best),
    0,
  );

/**
 * Respuesta al impulso: un silencio según el tamaño, unos rebotes sueltos y una cola de ruido que
 * cae 60 dB en `seconds` y pierde antes los agudos que los graves, como en el hormigón y el azulejo.
 */
export function makeImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  const rng = new Random(Math.round(seconds * 1000) + 13);
  const pre = Math.floor(rate * Math.min(0.045, 0.006 + seconds * 0.012));
  for (let c = 0; c < 2; c++) {
    const data = buf.getChannelData(c);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / rate;
      const decay = Math.exp((-6.9 * t) / seconds);
      // El paso bajo se va cerrando a lo largo de la cola
      const k = 0.55 * Math.exp((-2.2 * t) / seconds) + 0.06;
      lp += (rng.float() * 2 - 1 - lp) * k;
      // La cola se densifica: al principio son rebotes separados
      const onset = Math.min(1, t / 0.03);
      data[i] = lp * decay * onset * 0.9;
    }
    for (let n = 0; n < 9; n++) {
      const at = pre + Math.floor(rng.range(0.002, Math.min(0.09, seconds * 0.25)) * rate);
      if (at < len) data[at] = (rng.float() < 0.5 ? -1 : 1) * rng.range(0.25, 0.6) * (1 - n / 14);
    }
  }
  return buf;
}

/** Hacia dónde queda cada superficie, en el orden de `RoomProbe.walls`, y luego techo y suelo. */
const AXES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
  [0, 0],
  [0, 0],
];
/** Parejas de paredes enfrentadas, entre las que el sonido va y viene. */
const FACING: readonly (readonly [number, number])[] = [
  [0, 2],
  [1, 3],
];

interface Tap {
  delay: DelayNode;
  tone: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
}

export class RoomEcho {
  readonly input: GainNode;
  private readonly taps: Tap[];

  constructor(
    private readonly ctx: AudioContext,
    out: AudioNode,
  ) {
    this.input = ctx.createGain();
    this.taps = AXES.map(() => {
      const delay = ctx.createDelay(0.6);
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      this.input.connect(delay);
      delay.connect(tone);
      tone.connect(gain);
      gain.connect(pan);
      pan.connect(out);
      return { delay, tone, gain, pan };
    });
    for (const [a, b] of FACING)
      for (const [from, to] of [
        [a, b],
        [b, a],
      ]) {
        const back = ctx.createGain();
        back.gain.value = 0.45;
        this.taps[from!]!.gain.connect(back);
        back.connect(this.taps[to!]!.delay);
      }
  }

  /** `right`: eje derecho del oyente en el mundo (XZ). Sin sala (el vagón) no hay rebotes. */
  update(room: RoomProbe | null, right: { x: number; z: number }): void {
    const t = this.ctx.currentTime;
    const distances = room ? [...room.walls, room.up, room.down] : null;
    this.taps.forEach((tap, i) => {
      const d = distances?.[i];
      if (d === undefined) {
        tap.gain.gain.setTargetAtTime(0, t, 0.1);
        return;
      }
      // Ida y vuelta. El tiempo cambia despacio: un salto brusco chasquea
      tap.delay.delayTime.setTargetAtTime(Math.min(0.55, (2 * d) / SPEED_OF_SOUND), t, 0.18);
      tap.tone.frequency.setTargetAtTime(Math.max(1400, 6500 - d * 180), t, 0.2);
      const level = i === 5 ? 0.1 : 0.34 / (1 + d / 5);
      tap.gain.gain.setTargetAtTime(level, t, 0.2);
      const [x, z] = AXES[i]!;
      tap.pan.pan.setTargetAtTime((x * right.x + z * right.z) * 0.85, t, 0.05);
    });
  }
}
