import * as THREE from 'three';
import { Random } from '../core/prng';
import { airCutoff, attenuation, type AcousticSpace, type Range } from './acoustics';
import { REVERB_SECONDS, REVERB_WET, type ReverbKind } from './mix';
import { makeImpulse, REVERB_BUCKETS, nearestBucket, RoomEcho } from './room';
import { makeNoise, type Voice } from './synth';

/** Opciones de audio del jugador (el GDD pide volumen de zumbido y de tren lejano por accesibilidad). */
export interface AudioSettings {
  master: number;
  /** Zumbido de fondo y capas ambientales. */
  hum: number;
  /** Tren lejano. */
  distantTrain: number;
  muted: boolean;
}

export const defaultAudio: Readonly<AudioSettings> = {
  master: 0.8,
  hum: 1,
  distantTrain: 1,
  muted: false,
};

/** Alcance de un emisor: a mayor `ref`, más lejos se oye. Los trenes se oyen desde el fondo del túnel. */
export type EmitterRange = Range;
export const TRAIN_RANGE: EmitterRange = { ref: 14, rolloff: 0.7, max: 160 };

/** Fuente de sonido en el espacio 3D. */
export interface Emitter {
  /** Conecta aquí lo que suene. */
  input: GainNode;
  setPosition(p: { x: number; y: number; z: number }): void;
  dispose(): void;
}

/** Cuánto va a la reverberación de una fuente posicional a un metro. */
const SPATIAL_SEND = 0.5;
/** Cada cuánto (s) se vuelve a medir el espacio alrededor del oyente. */
const PROBE_EVERY = 0.1;

export interface EmitterOptions {
  /** `false`: no se calcula por la estación (suena desde lejos, a través de los túneles). */
  occlude?: boolean;
  /** Corte fijo del paso bajo (Hz) para las que no se calculan. */
  cutoff?: number;
  /**
   * Para lo que hay que saber de dónde viene (el tren): panorámico HRTF, que distingue delante de
   * detrás y arriba de abajo, y lo que queda a la espalda suena algo más apagado.
   */
  directional?: boolean;
  /** Cuánto de su sonido va a la reverberación y a los rebotes (1 = normal). Menos = más dirección. */
  reverb?: number;
}

interface Live {
  update(): void;
}

/**
 * Motor de audio: contexto de Web Audio a 22 kHz (fidelidad PSX), buses con reverb por tipo de
 * sala, oyente ligado a la cámara y emisores posicionales. No hace nada hasta el primer gesto del
 * jugador (el navegador no deja sonar antes) y, si no hay Web Audio, todo queda en silencio sin fallar.
 */
export class AudioEngine {
  ctx: AudioContext | null = null;
  readonly settings: AudioSettings = { ...defaultAudio };

  sfx!: GainNode;
  ambience!: GainNode;
  music!: GainNode;
  noise!: AudioBuffer;
  private master!: GainNode;
  private analyser!: AnalyserNode;
  private readonly scratch = new Float32Array(1024);
  private duck!: GainNode;
  private reverbIn!: GainNode;
  private echo: RoomEcho | null = null;
  private readonly reverbs: { input: GainNode; wet: GainNode }[] = [];
  private area: ReverbKind = 'small';
  private bucket = -1;
  private ducked = false;
  private space: AcousticSpace | null = null;
  private readonly listener = { x: 0, y: 0, z: 0 };
  /** Hacia dónde mira el oyente, en el plano. */
  private readonly ahead = { x: 0, z: -1 };
  private readonly live = new Set<Live>();
  private nextProbe = 0;
  private spatial!: GainNode;

  /** Espera el primer gesto del jugador para crear el contexto. */
  unlock(): void {
    const start = (): void => {
      for (const ev of ['pointerdown', 'keydown', 'touchstart'])
        window.removeEventListener(ev, start);
      this.init();
    };
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, start);
  }

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  init(): boolean {
    if (this.ctx) return true;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;
    try {
      // 22,05 kHz: el filtro natural recorta agudos como en los efectos remuestreados de PSX
      this.ctx = new Ctor({ sampleRate: 22050, latencyHint: 'interactive' });
    } catch {
      this.ctx = new Ctor({ latencyHint: 'interactive' });
    }
    const ctx = this.ctx;
    void ctx.resume();
    this.noise = makeNoise(ctx, 2, 1977);

    this.master = ctx.createGain();
    this.duck = ctx.createGain();
    // Oscuro: un paso bajo recorta los agudos y un compresor evita que se sumen los picos
    const dark = ctx.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 7000;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.master.connect(dark);
    dark.connect(comp);
    comp.connect(ctx.destination);
    comp.connect(this.analyser);
    this.duck.connect(this.master);

    this.reverbIn = ctx.createGain();
    for (const seconds of REVERB_BUCKETS) {
      const input = ctx.createGain();
      input.gain.value = 0;
      const conv = ctx.createConvolver();
      conv.buffer = makeImpulse(ctx, seconds);
      const wet = ctx.createGain();
      wet.gain.value = 0;
      this.reverbIn.connect(input);
      input.connect(conv);
      conv.connect(wet);
      wet.connect(this.duck);
      this.reverbs.push({ input, wet });
    }
    this.echo = new RoomEcho(ctx, this.duck);
    this.spatial = ctx.createGain();
    this.spatial.gain.value = 0.9;
    this.spatial.connect(this.duck);

    // Tres buses: efectos, ambiente y música (drones). Cada una va seca al master y con envío a la reverb.
    // Los efectos (pasos, lo que se toca) además rebotan en las paredes.
    this.sfx = this.bus(0.9, 0.45, 0.5);
    this.ambience = this.bus(0.7, 0.3);
    this.music = this.bus(0.8, 0.55);
    this.setReverb(nearestBucket(REVERB_SECONDS[this.area]), REVERB_WET[this.area]);
    this.applySettings();
    return true;
  }

  private bus(dry: number, send: number, bounce = 0): GainNode {
    const ctx = this.ctx as AudioContext;
    const input = ctx.createGain();
    const d = ctx.createGain();
    d.gain.value = dry;
    const s = ctx.createGain();
    s.gain.value = send;
    input.connect(d);
    d.connect(this.duck);
    input.connect(s);
    s.connect(this.reverbIn);
    if (bounce && this.echo) {
      const b = ctx.createGain();
      b.gain.value = bounce;
      input.connect(b);
      b.connect(this.echo.input);
    }
    return input;
  }

  /** Funde la cola de reverberación a la que más se parece al espacio. */
  private setReverb(bucket: number, wet: number): void {
    const t = (this.ctx as AudioContext).currentTime;
    this.reverbs.forEach((r, i) => {
      const on = i === bucket;
      r.input.gain.setTargetAtTime(on ? 1 : 0, t, 0.25);
      r.wet.gain.setTargetAtTime(on ? wet : 0, t, on ? 0.25 : 0.5);
    });
    this.bucket = bucket;
  }

  applySettings(): void {
    if (!this.ctx) return;
    const target = this.settings.muted ? 0 : this.settings.master;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  /** Con el juego en pausa (puntero suelto) el sonido baja, no calla. */
  setDucked(ducked: boolean): void {
    if (!this.ctx || ducked === this.ducked) return;
    this.ducked = ducked;
    this.duck.gain.setTargetAtTime(ducked ? 0.25 : 1, this.ctx.currentTime, 0.15);
  }

  /** La estación en la que se oye (`null` fuera de ella: el vagón). */
  setSpace(space: AcousticSpace | null): void {
    this.space = space;
    this.nextProbe = 0;
  }

  /** ¿Es el punto un espacio de paso, donde hay altavoces de megafonía? */
  isPublic(p: { x: number; y: number; z: number }): boolean {
    return this.space?.isPublic(p) ?? true;
  }

  /** Tipo de sala cuando no hay mapa acústico (el vagón). */
  setArea(kind: ReverbKind): void {
    this.area = kind;
  }

  /** Oyente = cámara del jugador. Con él se recalcula lo que llega de cada fuente y los rebotes. */
  updateListener(camera: THREE.Object3D): void {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const p = new THREE.Vector3();
    camera.getWorldPosition(p);
    const e = camera.matrixWorld.elements;
    const f = new THREE.Vector3(-(e[8] as number), -(e[9] as number), -(e[10] as number));
    const u = new THREE.Vector3(e[4] as number, e[5] as number, e[6] as number);
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(p.x, t);
      l.positionY.setValueAtTime(p.y, t);
      l.positionZ.setValueAtTime(p.z, t);
      l.forwardX.setValueAtTime(f.x, t);
      l.forwardY.setValueAtTime(f.y, t);
      l.forwardZ.setValueAtTime(f.z, t);
      l.upX.setValueAtTime(u.x, t);
      l.upY.setValueAtTime(u.y, t);
      l.upZ.setValueAtTime(u.z, t);
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
    Object.assign(this.listener, { x: p.x, y: p.y, z: p.z });
    const flat = Math.hypot(f.x, f.z);
    if (flat > 0.1) Object.assign(this.ahead, { x: f.x / flat, z: f.z / flat });
    for (const source of this.live) source.update();
    if (t < this.nextProbe) return;
    this.nextProbe = t + PROBE_EVERY;
    const room = this.space?.probe(this.listener) ?? null;
    // Eje derecho del oyente, para saber de qué lado vuelve cada rebote
    this.echo?.update(room, { x: e[0] as number, z: e[2] as number });
    const bucket = nearestBucket(room?.rt60 ?? REVERB_SECONDS[this.area]);
    const wet = room ? 0.18 + 0.12 * Math.min(3.3, room.rt60) : REVERB_WET[this.area];
    if (bucket !== this.bucket) this.setReverb(bucket, wet);
  }

  /**
   * Fuente posicional. Lo que llega al oyente sale de la forma de la estación (`acoustics.ts`):
   * distancia, paredes, puertas y esquinas cambian el volumen, el brillo, la dirección y el eco.
   */
  emitter(
    range: EmitterRange = { ref: 3, rolloff: 1.3, max: 80 },
    options: EmitterOptions = {},
  ): Emitter | null {
    if (!this.ctx || !this.echo) return null;
    const ctx = this.ctx;
    const input = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    const level = ctx.createGain();
    const panner = ctx.createPanner();
    panner.panningModel = options.directional ? 'HRTF' : 'equalpower';
    panner.rolloffFactor = 0; // la atenuación la pone `level`
    const send = ctx.createGain();
    const bounce = ctx.createGain();
    input.connect(lp);
    lp.connect(level);
    level.connect(panner);
    panner.connect(this.spatial);
    level.connect(send);
    send.connect(this.reverbIn);
    level.connect(bounce);
    bounce.connect(this.echo.input);

    let source: { x: number; y: number; z: number } | null = null;
    let fresh = true;
    const update = (): void => {
      if (!source) return;
      const heard =
        this.space && options.occlude !== false
          ? this.space.propagate(this.listener, source, range)
          : (() => {
              const d = Math.hypot(
                source.x - this.listener.x,
                source.y - this.listener.y,
                source.z - this.listener.z,
              );
              return {
                gain: attenuation(d, range),
                cutoff: options.cutoff ?? airCutoff(d),
                apparent: source,
                wet: Math.min(2.4, 0.35 + d / 11),
              };
            })();
      const t = ctx.currentTime;
      const put = (param: AudioParam, value: number, ease: number): void => {
        if (fresh) param.setValueAtTime(value, t);
        else param.setTargetAtTime(value, t, ease);
      };
      const a = heard.apparent;
      // A la espalda: la cabeza y la oreja tapan agudos; es la pista que separa delante de detrás
      const behind = options.directional ? this.behindness(a) : 0;
      const reverb = options.reverb ?? 1;
      put(level.gain, heard.gain * (1 - 0.22 * behind), 0.09);
      put(lp.frequency, Math.min(heard.cutoff, ctx.sampleRate * 0.45) * (1 - 0.55 * behind), 0.09);
      put(send.gain, SPATIAL_SEND * heard.wet * reverb, 0.15);
      put(bounce.gain, 0.35 * reverb, 0.15);
      if (panner.positionX) {
        put(panner.positionX, a.x, 0.06);
        put(panner.positionY, a.y, 0.06);
        put(panner.positionZ, a.z, 0.06);
      } else panner.setPosition(a.x, a.y, a.z);
      fresh = false;
    };
    const entry: Live = { update };
    this.live.add(entry);
    return {
      input,
      setPosition: (p) => {
        source = { x: p.x, y: p.y, z: p.z };
        if (fresh) update();
      },
      dispose: () => {
        this.live.delete(entry);
        for (const node of [input, lp, level, panner, send, bounce]) node.disconnect();
      },
    };
  }

  /** 0 = delante o de lado … 1 = justo a la espalda. */
  private behindness(at: { x: number; z: number }): number {
    const dx = at.x - this.listener.x;
    const dz = at.z - this.listener.z;
    const length = Math.hypot(dx, dz);
    return length < 0.5 ? 0 : Math.max(0, -(dx * this.ahead.x + dz * this.ahead.z) / length);
  }

  /** Nivel de salida actual (pico y RMS del último bloque), para medir la mezcla sin oírla. */
  level(): { peak: number; rms: number } {
    if (!this.ctx) return { peak: 0, rms: 0 };
    this.analyser.getFloatTimeDomainData(this.scratch);
    let peak = 0;
    let sum = 0;
    for (const x of this.scratch) {
      peak = Math.max(peak, Math.abs(x));
      sum += x * x;
    }
    return { peak, rms: Math.sqrt(sum / this.scratch.length) };
  }

  /** Datos para una receta de `synth.ts`, sobre el nodo `out` dado (por defecto, el bus de efectos). */
  voice(rng: Random, volume = 1, out?: AudioNode, delay = 0): Voice | null {
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return {
      ctx: this.ctx,
      out: out ?? this.sfx,
      noise: this.noise,
      t: this.ctx.currentTime + delay + 0.005,
      rng,
      volume,
    };
  }
}
