import { Random } from '../core/prng';
import type { Announcement, Lang } from '../gen/announcements';
import { clipKey } from '../gen/announcements';
import type { StyleId } from '../gen/styles';
import type { AudioEngine } from './engine';
import { paChime, paMurmur } from './synth';

/**
 * Reproduce los anuncios de megafonía: clips de voz real (TTS, ver `tools/gen-announcements.mjs`)
 * pasados por una cadena que los distorsiona al estilo de cada estación (radio vieja, altavoz
 * de techo, cinta…) y se degrada con la fase de la run. El carillón y el timbre cambian por
 * estilo. Si faltan los clips suena un murmullo y el subtítulo sigue saliendo.
 */

interface Profile {
  /** Velocidad de reproducción (también cambia el tono). */
  rate: number;
  /** Banda de teléfono/altavoz (Hz). */
  hp: number;
  lp: number;
  /** Saturación (1 = casi limpia). */
  drive: number;
  /** Niveles de cuantización de la amplitud (bitcrush); menos = más sucio. */
  levels: number;
  /** Trémolo: frecuencia (Hz) y profundidad 0..1. */
  trem: [number, number];
  /** Oscilación de tono (cents) a 0,7 Hz: cinta desgastada. */
  wobble: number;
  /** Crepitar de fondo 0..1. */
  crackle: number;
}

const PROFILES: Record<StyleId, Profile> = {
  us: { rate: 1, hp: 350, lp: 3400, drive: 2, levels: 64, trem: [0, 0], wobble: 0, crackle: 0.02 },
  uk: {
    rate: 0.96,
    hp: 300,
    lp: 3000,
    drive: 1.6,
    levels: 80,
    trem: [0, 0],
    wobble: 0,
    crackle: 0.02,
  },
  jp: {
    rate: 1.04,
    hp: 450,
    lp: 4200,
    drive: 1.3,
    levels: 96,
    trem: [0, 0],
    wobble: 0,
    crackle: 0,
  },
  es: {
    rate: 1,
    hp: 300,
    lp: 3200,
    drive: 2.2,
    levels: 64,
    trem: [0, 0],
    wobble: 0,
    crackle: 0.03,
  },
  retro: {
    rate: 0.98,
    hp: 250,
    lp: 2600,
    drive: 3,
    levels: 40,
    trem: [0, 0],
    wobble: 35,
    crackle: 0.06,
  },
  soviet: {
    rate: 0.92,
    hp: 180,
    lp: 2400,
    drive: 6,
    levels: 32,
    trem: [9, 0.3],
    wobble: 15,
    crackle: 0.08,
  },
  ww2: {
    rate: 0.95,
    hp: 400,
    lp: 2400,
    drive: 8,
    levels: 24,
    trem: [5, 0.25],
    wobble: 20,
    crackle: 0.16,
  },
};

const GAP = 0.14;
/** Un aparato de onda media: banda estrecha, saturado, que va y viene. */
const RADIO: Profile = {
  rate: 0.95,
  hp: 500,
  lp: 2600,
  drive: 4,
  levels: 32,
  trem: [0.7, 0.3],
  wobble: 18,
  crackle: 0.14,
};
/** Efectos de los anuncios raros: eco de la sala, voz arrastrada y disco rayado. */
const ECHO = { time: 0.34, feedback: 0.42, wet: 0.55, tail: 1.4 };
const SLOW_RATE = 0.84;
const STUTTER = { slice: 0.32, times: 2 };
/** Segundos por carácter al estimar un anuncio sin clips. */
const GUESS = 0.07;

function curve(fn: (x: number) => number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = fn((i / (n - 1)) * 2 - 1);
  return c;
}

type Manifest = Record<string, string>;

export class PaPlayer {
  private manifest: Promise<Manifest | null> | null = null;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  /** Anuncio en curso: hasta cuándo suena (s del contexto). */
  private busyUntil = 0;
  /** El volumen de lo que está diciendo la radio, para poder cortarla. */
  private radioLevel: GainNode | null = null;
  /** La salida de cada emisión en marcha, para cortarlas todas al irse de donde suenan. */
  private readonly live = new Set<GainNode>();
  /** Cambia con cada corte: lo que aún estaba cargando ya no llega a sonar. */
  private generation = 0;
  /** Igual, pero solo para la radio. */
  private radioGeneration = 0;

  constructor(
    private readonly engine: AudioEngine,
    private readonly rng: Random,
  ) {}

  /** ¿Está sonando un anuncio? */
  get busy(): boolean {
    const ctx = this.engine.ctx;
    return !!ctx && ctx.currentTime < this.busyUntil;
  }

  /** Corta en seco la emisión de la radio (se apaga, o se sale de la estación). */
  stopRadio(): void {
    this.radioGeneration++;
    const ctx = this.engine.ctx;
    if (ctx) this.radioLevel?.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    this.radioLevel = null;
  }

  /** Calla todo (megafonía y radio): se cambia de estación, se baja del tren o acaba la run. */
  stop(): void {
    this.generation++;
    const ctx = this.engine.ctx;
    if (ctx) for (const master of this.live) master.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    this.live.clear();
    this.radioLevel = null;
    this.busyUntil = 0;
  }

  /** Pide ya un clip que se va a decir enseguida, para que no haya huecos. */
  preload(lang: Lang, text: string): void {
    void this.buffer(lang, text);
  }

  private loadManifest(): Promise<Manifest | null> {
    this.manifest ??= fetch(`${import.meta.env.BASE_URL}assets/audio/pa/manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<{ clips: Manifest }>) : null))
      .then((m) => m?.clips ?? null)
      .catch(() => null);
    return this.manifest;
  }

  private buffer(lang: Lang, text: string): Promise<AudioBuffer | null> {
    const key = clipKey(lang, text);
    let p = this.buffers.get(key);
    if (!p) {
      p = this.loadManifest().then(async (clips) => {
        const file = clips?.[key];
        const ctx = this.engine.ctx;
        if (!file || !ctx) return null;
        try {
          const res = await fetch(`${import.meta.env.BASE_URL}assets/audio/pa/${file}`);
          return res.ok ? await ctx.decodeAudioData(await res.arrayBuffer()) : null;
        } catch {
          return null;
        }
      });
      this.buffers.set(key, p);
    }
    return p;
  }

  /**
   * Reproduce un anuncio desde `at` (el altavoz) y devuelve su duración en segundos (la del
   * subtítulo). Con el audio parado solo calcula la duración estimada; 0 si se cortó antes de sonar.
   */
  async play(
    a: Announcement,
    phase: number,
    at: { x: number; y: number; z: number } | null,
    /** Por una radio: sin el aviso musical, con su banda y sin ocupar la megafonía. */
    radio = false,
  ): Promise<number> {
    const generation = this.generation;
    const radioGeneration = this.radioGeneration;
    const buffers = await Promise.all(a.parts.map((p) => this.buffer(p.lang, p.text)));
    if (generation !== this.generation) return 0;
    if (radio && radioGeneration !== this.radioGeneration) return 0;
    const engine = this.engine;
    const ctx = engine.ctx;
    const base = radio ? RADIO : PROFILES[a.style];
    // El anuncio que habla al jugador es más lento y grave; cada fase ensucia un poco más la línea
    const slow = a.fx === 'slow' ? SLOW_RATE : a.kind === 'address' ? 0.86 : 1;
    const rate = base.rate * (1 - 0.02 * phase) * slow;
    const guess = a.parts.map((p) => p.text.length * GUESS);
    const lengths = buffers.map((b, i) => (b ? b.duration / rate : (guess[i] as number)));
    const first = buffers[0];
    const stutter =
      a.fx === 'stutter' && first
        ? Math.min(STUTTER.slice, first.duration / rate) * STUTTER.times
        : 0;
    const speech = lengths.reduce((s, l) => s + l + GAP, stutter);
    if (!ctx || !engine.ready) return 1.5 + speech;

    const emitter = at
      ? engine.emitter(
          radio ? { ref: 2.5, rolloff: 1.1, max: 30 } : { ref: 9, rolloff: 0.5, max: 120 },
        )
      : null;
    if (emitter && at) emitter.setPosition(at);
    const out = ctx.createGain();
    out.connect(emitter ? emitter.input : engine.sfx);
    const chimeVoice = engine.voice(this.rng, 1, out);
    if (!chimeVoice) return 1.5 + speech;
    this.live.add(out);
    const chime = radio ? 0 : paChime(chimeVoice, a.style);
    const start = chimeVoice.t + chime + 0.15;
    const end = start + speech + (a.fx === 'echo' ? ECHO.tail : 0);
    if (!radio) this.busyUntil = end + 0.5;

    // Cadena de la voz: banda → saturación → bitcrush → trémolo → cortes
    const input = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = base.hp * (a.kind === 'address' ? 0.7 : 1);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = base.lp * (1 - 0.06 * phase);
    const drive = ctx.createWaveShaper();
    const k = base.drive + 0.8 * phase;
    drive.curve = curve((x) => Math.tanh(k * x) / Math.tanh(k));
    const crush = ctx.createWaveShaper();
    const levels = Math.max(8, Math.round(base.levels * (1 - 0.1 * phase)));
    crush.curve = curve((x) => Math.round(x * levels) / levels);
    const trem = ctx.createGain();
    const cuts = ctx.createGain();
    const level = ctx.createGain();
    level.gain.value = 0.5;
    input
      .connect(hp)
      .connect(lp)
      .connect(drive)
      .connect(crush)
      .connect(trem)
      .connect(cuts)
      .connect(level);
    level.connect(out);
    if (radio) this.radioLevel = level;
    if (a.fx === 'echo') {
      const delay = ctx.createDelay(1);
      delay.delayTime.value = ECHO.time;
      const feedback = ctx.createGain();
      feedback.gain.value = ECHO.feedback;
      const wet = ctx.createGain();
      wet.gain.value = ECHO.wet;
      level.connect(delay);
      delay.connect(feedback).connect(delay);
      delay.connect(wet).connect(out);
      // se corta el lazo cuando la cola ya no se oye
      window.setTimeout(
        () => {
          feedback.disconnect();
          wet.disconnect();
        },
        (end - ctx.currentTime + 2) * 1000,
      );
    }

    const stoppers: { stop(when?: number): void }[] = [];
    const [trHz, trDepth] = base.trem;
    trem.gain.value = trDepth ? 1 - trDepth / 2 : 1;
    if (trHz) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = trHz;
      const depth = ctx.createGain();
      depth.gain.value = trDepth / 2;
      lfo.connect(depth).connect(trem.gain);
      lfo.start(start);
      lfo.stop(end + 0.2);
      stoppers.push(lfo);
    }
    let wobble: GainNode | null = null;
    if (base.wobble) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.7;
      wobble = ctx.createGain();
      wobble.gain.value = base.wobble;
      lfo.connect(wobble);
      lfo.start(start);
      lfo.stop(end + 0.2);
      stoppers.push(lfo);
    }

    // Las partes, una tras otra (o murmullo si falta el clip)
    let t = start;
    if (stutter && first) {
      // La primera sílaba se engancha antes de decir la frase
      for (let i = 0; i < STUTTER.times; i++) {
        const src = ctx.createBufferSource();
        src.buffer = first;
        src.playbackRate.value = rate;
        src.connect(input);
        src.start(t, 0, (stutter / STUTTER.times) * rate);
        stoppers.push(src);
        t += stutter / STUTTER.times;
      }
    }
    buffers.forEach((buf, i) => {
      const len = lengths[i] as number;
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        wobble?.connect(src.detune);
        src.connect(input);
        src.start(t);
        stoppers.push(src);
      } else {
        const v = engine.voice(this.rng, 0.8, input, t - ctx.currentTime);
        if (v) paMurmur(v, len);
      }
      t += len + GAP;
    });

    // Cortes de la línea (más a menudo con la fase) y crepitar de fondo
    const cutChance = 0.07 * phase;
    for (let c = start; c < end; c += 0.3) {
      if (this.rng.float() < cutChance) {
        cuts.gain.setValueAtTime(0, c);
        cuts.gain.setValueAtTime(1, c + this.rng.range(0.05, 0.14));
      }
    }
    const crackle = Math.min(0.4, base.crackle * (1 + phase * 0.5));
    if (crackle > 0) {
      const src = ctx.createBufferSource();
      src.buffer = engine.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 2500;
      const g = ctx.createGain();
      g.gain.value = 0;
      for (let c = start; c < end; c += 0.04)
        g.gain.setValueAtTime(this.rng.float() ** 6 * crackle, c);
      src.connect(f).connect(g).connect(out);
      src.start(start);
      src.stop(end + 0.1);
      stoppers.push(src);
      window.setTimeout(() => g.disconnect(), (end - ctx.currentTime + 1) * 1000);
    }

    window.setTimeout(
      () => {
        for (const s of stoppers) {
          try {
            s.stop();
          } catch {
            /* ya parado */
          }
        }
        level.disconnect();
        out.disconnect();
        this.live.delete(out);
        emitter?.dispose();
      },
      (end - ctx.currentTime + 2) * 1000,
    );
    return end - ctx.currentTime;
  }
}
