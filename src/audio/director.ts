import type * as THREE from 'three';
import { Random } from '../core/prng';
import type { PuzzleCue } from '../ui/minigamePanel';
import type { ShadowCue } from '../world/shadowFigure';
import type { TripPhase } from '../systems/trip';
import type { Ride } from '../systems/ride';
import type { StyleId } from '../gen/styles';
import type { TrainSound } from '../systems/stationTrains';
import type { OpenSound } from '../systems/stationInteractions';
import { Ambience } from './ambience';
import { startLoop, type LoopKind } from './propSounds';
import { TRAIN_RANGE, type AudioEngine, type Emitter } from './engine';
import {
  ANOMALY_AUDIO,
  AnomalyCue,
  CAR_FADE,
  CAR_MIX,
  clockTonesCrossed,
  droneOnPhase,
  EventTimer,
  gaitOf,
  PUZZLE_SOUNDS,
  reverbFor,
  SCARE_CLOSENESS,
  SHADOW_CUE_SOUNDS,
  soundForInteraction,
  StepCounter,
  surfaceFor,
  TRAIN_BOARD_FADE,
  TRAIN_TAIL_SECONDS,
  trainLevel,
  type Area,
  type InteractionSound,
} from './mix';
import {
  airBrake,
  brakeSqueal,
  clockTone,
  crank,
  deny,
  descend,
  distantTrain,
  doorChime,
  doorHiss,
  drone,
  flashlightClick,
  footstep,
  gateRelease,
  handleRattle,
  knock,
  lever,
  lockerOpen,
  pad,
  paper,
  pickup,
  bodyFall,
  heartbeat,
  playSound,
  powerDown,
  railSing,
  rewind,
  roomDoorClose,
  roomDoorOpen,
  shadowGrab,
  shadowScare,
  shutterUp,
  sting,
  trackClack,
  trainStop,
  wheelClack,
  whisper,
  SOUND_NAMES,
  SOUND_SECONDS,
  type SoundName,
  type Voice,
} from './synth';
import { createHum, MACHINE_HUM } from './machines';

const OPEN_SOUNDS: Record<OpenSound, (v: Voice) => void> = {
  gate: shutterUp,
  locker: lockerOpen,
  turnstiles: gateRelease,
  'door-open': roomDoorOpen,
  'door-close': roomDoorClose,
};

type Spot = { x: number; y: number; z: number };

/** El punto de `a`–`b` más cercano a `p`: un tren largo suena desde el coche que se tiene delante. */
function closestOnSegment(a: Spot, b: Spot, p: Spot): Spot {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = dx * dx + dz * dz;
  const t = length ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length)) : 0;
  return { x: a.x + dx * t, y: a.y, z: a.z + dz * t };
}

/** Lo que el director necesita saber de cada fotograma. */
export interface AudioFrame {
  dt: number;
  camera: THREE.Object3D;
  /** El jugador tiene el control (puntero capturado). */
  locked: boolean;
  level: number;
  /** Estilo de la estación (o de donde salió el tren en el que se viaja). */
  style: StyleId;
  tension: number;
  elapsed: number;
  phase: number;
  /** Zona del módulo bajo el jugador, o `null` fuera de la estación. */
  area: Area | null;
  player: { speed: number; running: boolean; crouching: boolean; ground: string | null };
  trains: readonly TrainSound[];
  trip: { phase: TripPhase; leg: number; motion: number; ride: Ride } | null;
  /** Tubo más cercano al jugador (para su zumbido). */
  lamp: { position: { x: number; y: number; z: number }; lit: boolean; tube: boolean } | null;
  /** El aparato enchufado más cercano (pieza del kit, ver `machines.ts`). */
  machine: { piece: string; position: { x: number; y: number; z: number } } | null;
  /** Anomalías de mundo de la estación actual (`key`: estación y run; cambia al cargar otra). */
  anomalies: {
    key: string;
    sources: readonly {
      id: string;
      kind: 'door' | 'writing';
      position: { x: number; y: number; z: number };
    }[];
    /** El jugador está en una zona sin luz. */
    blackout: boolean;
  } | null;
}

interface RumbleNodes {
  stop(): void;
  /** Se apaga poco a poco y luego se para sola. */
  release(seconds: number): void;
  setLevel(gain: number, cutoff: number, motor?: number, roar?: number): void;
}

/**
 * Pone sonido a lo que pasa en el juego: ambiente por nivel, pasos, trenes que se oyen llegar por el
 * túnel, vagón, interacciones, tono del reloj y drones. Es la única pieza que mira el estado del juego;
 * el resto de `audio/` no sabe nada de él.
 */
export class AudioDirector {
  private ambience: Ambience | null = null;
  private readonly steps = new StepCounter();
  private readonly distant: EventTimer;
  private prevElapsed: number | null = null;
  /** Estilo del sitio en el que se está: decide el timbre de las puertas. */
  private style: StyleId = 'us';
  private lastPhase: number | null = null;
  private readonly temp: { emitter: Emitter; until: number }[] = [];
  private lamp: { emitter: Emitter; gain: GainNode; stop(): void } | null = null;
  private readonly trainVoices = new Map<
    string,
    {
      emitter: Emitter;
      rumble: RumbleNodes;
      hear: TrainSound['hear'];
      squealed: boolean;
      clack: number;
      /** Segundos hasta que los raíles vuelven a «cantar». */
      sing: number;
      bleed: EventTimer;
      /** Desde dónde suena (el coche más cercano) y dónde va la cabeza. */
      position: { x: number; y: number; z: number };
      head: { x: number; y: number; z: number };
      /** Velocidad de la fuente (m/s): la cola de la salida sigue alejándose con ella. */
      velocity: { x: number; z: number };
    }
  >();
  /** Trenes que ya no se ven y se están apagando. */
  private readonly tails: {
    emitter: Emitter;
    rumble: RumbleNodes;
    position: { x: number; y: number; z: number };
    velocity: { x: number; z: number };
    from: number;
    until: number;
    clack: number;
    clackVol: number;
  }[] = [];
  private anomalyKey = '';
  private readonly cues = new Map<string, { cue: AnomalyCue; rattled: boolean }>();
  private inBlackout = false;
  private deadAir: { gain: GainNode; stop(): void } | null = null;
  private car: { rumble: RumbleNodes; clack: number; phase: TripPhase; leg: number } | null = null;
  private soundIndex = 0;
  /** Estática de la Sombra (bucle de ruido) y cuándo toca el siguiente latido. */
  private hiss: GainNode | null = null;
  private beat = 0;
  /** Zumbido del aparato más cercano. */
  private machine: { piece: string; emitter: Emitter; stop(): void } | null = null;
  /** Cuándo vuelven a oírse pasos a lo lejos. */
  private readonly stranger: EventTimer;

  constructor(
    private readonly engine: AudioEngine,
    private readonly rng: Random,
  ) {
    this.distant = new EventTimer(rng, 35, 80);
    this.stranger = new EventTimer(rng, 50, 120);
  }

  /** Borra lo de la run anterior (al empezar otra). */
  reset(): void {
    this.prevElapsed = null;
    this.lastPhase = null;
    this.steps.reset();
    this.machine?.stop();
    this.machine = null;
    this.cues.clear();
    this.anomalyKey = '';
    this.inBlackout = false;
    this.car?.rumble.stop();
    this.car = null;
    for (const v of this.trainVoices.values()) this.dropTrain(v);
    this.trainVoices.clear();
    for (const t of this.tails) this.dropTrain(t);
    this.tails.length = 0;
  }

  // ---------------------------------------------------------------- eventos sueltos

  onFlashlight(on: boolean): void {
    const v = this.engine.voice(this.rng, 0.8);
    if (v) flashlightClick(v, on);
  }

  /** Un sonido de las escenas de principio y fin de run: no sale de ningún sitio, envuelve. */
  onCue(name: SoundName, volume = 1): void {
    const v = this.engine.voice(this.rng, volume);
    if (v) playSound(name, v);
  }

  /** `id` del objeto usado; `locked`: estaba cerrado (no se pudo usar). */
  onInteract(id: string, locked: boolean): void {
    const kind = soundForInteraction(id, locked);
    const v = kind ? this.engine.voice(this.rng, 1) : null;
    if (!v) return;
    ({ deny, lever, pickup, crank, descend, paper })[kind as InteractionSound](v);
  }

  /** Se abre la pantalla de un minipuzle. */
  onPuzzleOpen(): void {
    const v = this.engine.voice(this.rng, 0.6);
    if (v) flashlightClick(v, true);
  }

  /** Lo que pasa en un minipuzle: cada uno suena a lo suyo; fallar niega y resolver suelta el pestillo. */
  onPuzzle({ event, kind, target }: PuzzleCue): void {
    const v = this.engine.voice(this.rng, event === 'lit' ? 0.6 : 0.9);
    if (!v) return;
    if (event === 'wrong') return deny(v);
    if (kind === 'sequence') pad(v, target);
    else playSound(PUZZLE_SOUNDS[kind], v);
    if (event !== 'solved') return;
    const latch = this.engine.voice(this.rng, 1, undefined, 0.2);
    if (latch) playSound('tumbler', latch);
  }

  /** Lo que se abre o se cierra (persiana, taquilla, tornos, puertas), desde donde está. */
  onOpen(kind: OpenSound, at: { x: number; y: number; z: number }): void {
    this.playAt(at, OPEN_SOUNDS[kind], 1);
  }

  /** Un mueble: su golpe, desde donde está. */
  onProp(name: SoundName, at: { x: number; y: number; z: number }, volume = 1): void {
    this.playAt(at, (v) => playSound(name, v), volume, SOUND_SECONDS[name] + 0.5);
  }

  /** Algo que queda sonando (un grifo, un motor) hasta que se llame a `stop`; `null` sin audio. */
  propLoop(
    kind: LoopKind,
    at: { x: number; y: number; z: number },
  ): { stop(fade?: number): void } | null {
    if (!this.engine.ready || !this.engine.ctx) return null;
    const ctx = this.engine.ctx;
    const motor = kind === 'generator' || kind === 'pump' || kind === 'fan' || kind === 'winch';
    const emitter = this.engine.emitter(
      motor ? { ref: 4, rolloff: 1, max: 60 } : { ref: 2, rolloff: 1.4, max: 30 },
    );
    if (!emitter) return null;
    emitter.setPosition(at);
    const end = startLoop(ctx, emitter.input, kind);
    let done = false;
    return {
      stop: (fade = 0.25) => {
        if (done) return;
        done = true;
        end(fade);
        this.temp.push({ emitter, until: ctx.currentTime + fade * 1.5 + 0.1 });
      },
    };
  }

  /** La Sombra: estática y latido según `level` (0..1). Llamar cada fotograma. */
  shadow(dt: number, level: number): void {
    const engine = this.engine;
    if (!engine.ready || !engine.ctx) return;
    const ctx = engine.ctx;
    if (!this.hiss) {
      const src = ctx.createBufferSource();
      src.buffer = engine.noise;
      src.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1800;
      band.Q.value = 0.5;
      this.hiss = ctx.createGain();
      this.hiss.gain.value = 0;
      src.connect(band);
      band.connect(this.hiss);
      this.hiss.connect(engine.sfx);
      src.start();
    }
    this.hiss.gain.setTargetAtTime(level * level * 0.3, ctx.currentTime, 0.05);
    this.beat -= dt;
    if (level > 0.15 && this.beat <= 0) {
      this.beat = 1.15 - level * 0.65;
      const v = engine.voice(this.rng, 0.3 + level * 0.7);
      if (v) heartbeat(v);
    }
  }

  /**
   * Un suceso de la Sombra: encontrarla, que te coja o la caída. `closeness` (0..1) es lo encima que
   * la tenías al verla: de lejos un golpe que sube, de cerca un sobresalto.
   */
  onShadow(event: 'sighted' | 'grab' | 'fall', closeness = 1): void {
    const found = event === 'sighted';
    const v = this.engine.voice(this.rng, found ? 0.45 + 0.55 * closeness : 1);
    if (!v) return;
    if (event === 'grab') shadowGrab(v);
    else if (event === 'fall') bodyFall(v);
    else {
      sting(v);
      if (closeness >= SCARE_CLOSENESS) shadowScare(v);
    }
  }

  /** Un gesto de la Sombra: sale de donde está ella, así que se oye por qué lado anda. */
  shadowCue(cue: ShadowCue, at: { x: number; y: number; z: number }): void {
    const { sounds, volume } = SHADOW_CUE_SOUNDS[cue];
    for (const name of sounds) this.playAt(at, (v) => playSound(name, v), volume);
  }

  /** Un pasillo que se repite acaba de devolver al jugador (`n`-ésima vez). */
  onLoop(n: number): void {
    const v = this.engine.voice(this.rng, 0.9);
    if (v) rewind(v, n);
  }

  /** Depuración: suena el siguiente sonido del catálogo y devuelve su nombre. */
  auditionNext(): SoundName | null {
    const name = SOUND_NAMES[this.soundIndex++ % SOUND_NAMES.length] as SoundName;
    const v = this.engine.voice(this.rng, 1);
    if (!v) return null;
    playSound(name, v);
    return name;
  }

  // ---------------------------------------------------------------- por fotograma

  update(f: AudioFrame): void {
    const engine = this.engine;
    if (!engine.ready || !engine.ctx) return;
    const ctx = engine.ctx;
    this.ambience ??= new Ambience(engine, this.rng);
    this.style = f.style;

    engine.setDucked(!f.locked);
    engine.setArea(reverbFor(f.trip ? 'car' : f.area));
    engine.updateListener(f.camera);
    this.ambience.setCar(f.trip !== null);
    this.ambience.update(f.dt, f.level, f.tension);

    this.footsteps(f);
    this.clockAndDrones(f);
    this.distantTrains(f);
    this.lampBuzz(f);
    this.machineHum(f);
    this.farSteps(f);
    this.anomalyAudio(f);
    this.stationTrains(f);
    this.trainTails(f.dt);
    this.carAudio(f);

    for (let i = this.temp.length - 1; i >= 0; i--) {
      const t = this.temp[i]!;
      if (ctx.currentTime > t.until) {
        t.emitter.dispose();
        this.temp.splice(i, 1);
      }
    }
  }

  private footsteps(f: AudioFrame): void {
    if (!f.locked) return;
    const gait = gaitOf(f.player.running, f.player.crouching);
    const surface = surfaceFor(f.level, f.trip ? 'car' : f.area, f.player.ground);
    for (const s of this.steps.advance(f.player.speed * f.dt, gait)) {
      const v = this.engine.voice(this.rng, s.volume);
      if (v) footstep(v, surface, s.foot);
    }
  }

  private clockAndDrones(f: AudioFrame): void {
    const music = this.engine.music;
    if (this.prevElapsed !== null) {
      const n = clockTonesCrossed(this.prevElapsed, f.elapsed);
      if (n > 0) {
        const v = this.engine.voice(this.rng, 0.8, music);
        if (v) clockTone(v, n);
      }
    }
    this.prevElapsed = f.elapsed;
    if (this.lastPhase !== null && f.phase !== this.lastPhase && droneOnPhase(f.phase)) {
      const v = this.engine.voice(this.rng, 0.9, music);
      if (v) drone(v);
    }
    this.lastPhase = f.phase;
  }

  /** Un tren lejano por un túnel, desde un rumbo cualquiera. Más a menudo con más tensión. */
  private distantTrains(f: AudioFrame): void {
    const vol = this.engine.settings.distantTrain;
    // Con un tren de verdad en la estación, uno falso desde cualquier rumbo desorienta
    if (f.trip || vol <= 0 || f.trains.length > 0) return;
    for (let i = 0; i < this.distant.tick(f.dt, 0.5 + f.tension); i++) {
      // Llega por los túneles desde muy lejos: sin agudos y con mucho eco
      const emitter = this.engine.emitter(undefined, { occlude: false, cutoff: 900 });
      if (!emitter) return;
      const a = this.rng.range(0, Math.PI * 2);
      const p = f.camera.position;
      emitter.setPosition({ x: p.x + Math.cos(a) * 40, y: p.y, z: p.z + Math.sin(a) * 40 });
      const v = this.engine.voice(this.rng, 0.9 * vol, emitter.input);
      if (!v) return emitter.dispose();
      distantTrain(v);
      this.temp.push({ emitter, until: v.t + 9 });
    }
  }

  /**
   * Las anomalías de mundo se oyen antes de verse: golpes tras la puerta que antes no estaba (y el
   * pomo si te acercas), susurros junto a la frase, y al entrar en una zona sin luz un apagón y un
   * zumbido grave de fondo. Nada suena en la Calma porque no hay anomalías.
   */
  private anomalyAudio(f: AudioFrame): void {
    const ctx = this.engine.ctx as AudioContext;
    const a = f.anomalies;
    const key = a?.key ?? '';
    if (key !== this.anomalyKey) {
      this.anomalyKey = key;
      this.cues.clear();
      this.inBlackout = false;
    }
    const p = f.camera.position;
    if (a && f.locked && !f.trip) {
      for (const s of a.sources) {
        let c = this.cues.get(s.id);
        if (!c) {
          c = { cue: new AnomalyCue(this.rng, ANOMALY_AUDIO[s.kind]), rattled: false };
          this.cues.set(s.id, c);
        }
        const dist = Math.hypot(s.position.x - p.x, s.position.z - p.z);
        if (c.cue.tick(f.dt, dist))
          this.playAt(s.position, s.kind === 'door' ? knock : whisper, 0.9);
        if (s.kind === 'door') {
          // Cerca de la puerta alguien prueba el pomo, una vez por acercamiento
          if (dist < ANOMALY_AUDIO.door.close && !c.rattled) {
            c.rattled = true;
            this.playAt(s.position, handleRattle, 0.9);
          } else if (dist > ANOMALY_AUDIO.door.close + 3) c.rattled = false;
        }
      }
    }
    const dead = !!a && a.blackout && !f.trip;
    if (dead && !this.inBlackout) {
      const v = this.engine.voice(this.rng, 0.9);
      if (v) powerDown(v);
    }
    this.inBlackout = dead;
    // Zumbido grave de fondo en la oscuridad: dos senos casi iguales que baten
    if (!this.deadAir) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.engine.ambience);
      const oscs = [41, 43.3].map((freq) => {
        const o = ctx.createOscillator();
        o.frequency.value = freq;
        o.connect(gain);
        o.start();
        return o;
      });
      this.deadAir = {
        gain,
        stop: () => {
          for (const o of oscs) o.stop();
          gain.disconnect();
        },
      };
    }
    this.deadAir.gain.gain.setTargetAtTime(
      dead ? ANOMALY_AUDIO.deadAir * this.engine.settings.hum : 0,
      ctx.currentTime,
      0.8,
    );
  }

  /** Un sonido suelto desde un punto del mundo: se oye desde su lado y se apaga con la distancia. */
  private playAt(
    at: { x: number; y: number; z: number },
    recipe: (v: Voice) => void,
    volume: number,
    seconds = 5,
  ): void {
    const emitter = this.engine.emitter({ ref: 3, rolloff: 1.2, max: 40 });
    if (!emitter) return;
    emitter.setPosition(at);
    const v = this.engine.voice(this.rng, volume, emitter.input);
    if (!v) return emitter.dispose();
    recipe(v);
    this.temp.push({ emitter, until: v.t + seconds });
  }

  /**
   * Zumbido del fluorescente más cercano: el típico de 100 Hz (red de 50 Hz) con un par de armónicos,
   * muy suave. Calla mientras el tubo parpadea o está muerto.
   */
  private lampBuzz(f: AudioFrame): void {
    const ctx = this.engine.ctx as AudioContext;
    if (!this.lamp) {
      const emitter = this.engine.emitter({ ref: 2, rolloff: 1.6, max: 30 });
      if (!emitter) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.connect(gain);
      gain.connect(emitter.input);
      const oscs = (
        [
          ['sine', 100, 1],
          ['sine', 200, 0.45],
          ['sawtooth', 300, 0.12],
        ] as const
      ).map(([type, freq, amp]) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = amp;
        o.connect(g);
        g.connect(lp);
        o.start();
        return o;
      });
      this.lamp = {
        emitter,
        gain,
        stop: () => {
          for (const o of oscs) o.stop();
          emitter.dispose();
        },
      };
    }
    if (f.lamp) this.lamp.emitter.setPosition(f.lamp.position);
    // Las bombillas (globos y lámparas enrejadas) apenas zumban; lo que se oye es el tubo
    const target = f.lamp?.lit ? (f.lamp.tube ? 0.035 : 0.01) * this.engine.settings.hum : 0;
    this.lamp.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
  }

  /** El zumbido propio de la máquina, el transformador o el ventilador que se tenga más cerca. */
  private machineHum(f: AudioFrame): void {
    const ctx = this.engine.ctx as AudioContext;
    // Sin luz no hay corriente
    const near = f.trip || f.anomalies?.blackout ? null : f.machine;
    if (this.machine && this.machine.piece !== near?.piece) {
      this.machine.stop();
      this.machine = null;
    }
    if (!near) return;
    if (!this.machine) {
      const spec = MACHINE_HUM[near.piece];
      const emitter = spec && this.engine.emitter({ ref: 1.5, rolloff: 1.8, max: 20 });
      if (!spec || !emitter) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(spec.gain * this.engine.settings.hum, ctx.currentTime, 0.2);
      gain.connect(emitter.input);
      const silence = createHum(ctx, gain, this.engine.noise, spec);
      this.machine = {
        piece: near.piece,
        emitter,
        stop: () => {
          silence();
          emitter.dispose();
        },
      };
    }
    this.machine.emitter.setPosition(near.position);
  }

  /**
   * Alguien anda a lo lejos, al fondo de un túnel o en la estación de al lado: unos pasos apagados
   * desde un rumbo cualquiera. Nunca en la Calma ni con un tren delante.
   */
  private farSteps(f: AudioFrame): void {
    if (f.trip || !f.area || !f.locked || f.phase < 1 || f.trains.length > 0) return;
    for (let i = 0; i < this.stranger.tick(f.dt, 0.6 + f.tension); i++) {
      const emitter = this.engine.emitter(undefined, { occlude: false, cutoff: 1100 });
      if (!emitter) return;
      const a = this.rng.range(0, Math.PI * 2);
      const away = this.rng.range(14, 22);
      const p = f.camera.position;
      emitter.setPosition({ x: p.x + Math.cos(a) * away, y: p.y, z: p.z + Math.sin(a) * away });
      const count = this.rng.int(4, 9);
      // Con la tensión alta a veces corre
      const pace = f.phase >= 3 && this.rng.chance(0.4) ? 0.3 : 0.56;
      let last = 0;
      for (let k = 0; k < count; k++) {
        const v = this.engine.voice(this.rng, 0.5, emitter.input, k * pace);
        if (!v) break;
        footstep(v, 'concrete', k % 2);
        last = v.t;
      }
      this.temp.push({ emitter, until: last + 2 });
    }
  }

  // ---------------------------------------------------------------- trenes en el andén

  /**
   * Rodadura continua de un tren: retumbo grave (ruido con paso bajo + sub de 40 Hz), un gemido de motor
   * que sube con la velocidad y un zumbido de compresor. `setLevel(volumen, corte, motor)`: el corte abre el
   * retumbo cuando el tren está cerca; `motor` 0–1 sube el tono del gemido; `roar` añade el roce de
   * rueda y raíl en frecuencias medias, que es lo que el oído sabe localizar.
   */
  private makeRumble(out: AudioNode, base: number): RumbleNodes {
    const ctx = this.engine.ctx as AudioContext;
    const src = ctx.createBufferSource();
    src.buffer = this.engine.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 200;
    const makeup = ctx.createGain();
    makeup.gain.value = 3.2; // el ruido filtrado a graves queda flojo: se compensa aquí
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = base;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.3;
    const whine = ctx.createOscillator();
    whine.type = 'sawtooth';
    whine.frequency.value = 110;
    const whineLp = ctx.createBiquadFilter();
    whineLp.type = 'lowpass';
    whineLp.frequency.value = 600;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1250;
    band.Q.value = 0.8;
    const roarGain = ctx.createGain();
    roarGain.gain.value = 0;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(band);
    band.connect(roarGain);
    roarGain.connect(gain);
    src.connect(lp);
    lp.connect(makeup);
    makeup.connect(gain);
    sub.connect(subGain);
    subGain.connect(gain);
    whine.connect(whineLp);
    whineLp.connect(whineGain);
    whineGain.connect(gain);
    gain.connect(out);
    src.start(0, this.rng.range(0, 1.5));
    sub.start();
    whine.start();
    return {
      stop: () => {
        src.stop();
        sub.stop();
        whine.stop();
        gain.disconnect();
      },
      release: (seconds) => {
        const t = ctx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setTargetAtTime(0, t, seconds / 4);
        lp.frequency.cancelScheduledValues(t);
        lp.frequency.setTargetAtTime(80, t, seconds / 3);
        whineGain.gain.setTargetAtTime(0, t, seconds / 5);
        src.stop(t + seconds);
        sub.stop(t + seconds);
        whine.stop(t + seconds);
        src.onended = () => gain.disconnect();
      },
      setLevel: (g, cutoff, motor = 0, roar = 0) => {
        const t = ctx.currentTime;
        roarGain.gain.setTargetAtTime(roar, t, 0.2);
        gain.gain.setTargetAtTime(g, t, 0.15);
        lp.frequency.setTargetAtTime(cutoff, t, 0.25);
        whine.frequency.setTargetAtTime(90 + 260 * motor, t, 0.2);
        whineGain.gain.setTargetAtTime(0.16 * motor, t, 0.2);
      },
    };
  }

  private dropTrain(v: { emitter: Emitter; rumble: RumbleNodes }): void {
    v.rumble.stop();
    v.emitter.dispose();
  }

  /** Reproduce una receta saliendo de un emisor, con retardo opcional. */
  private at(
    emitter: Emitter,
    play: (v: NonNullable<ReturnType<AudioEngine['voice']>>) => void,
    delay = 0,
    volume = 1,
  ): void {
    const v = this.engine.voice(this.rng, volume, emitter.input, delay);
    if (v) play(v);
  }

  /**
   * La secuencia completa de un tren en el andén, para que se oiga llegar, frenar, parar, abrir, esperar,
   * avisar, cerrar y marcharse:
   *  aproximación (retumbo sordo por el túnel, juntas lejanas) → entrada (rugido que se abre, chirrido de
   *  frenos) → parada (tirón, golpe, aire, puertas) → espera (compresor, sangrado de aire) → aviso de cierre,
   *  puertas, aire → salida (gemido de motor que sube, juntas más rápidas).
   */
  private stationTrains(f: AudioFrame): void {
    const seen = new Set<string>();
    const ear = f.camera.position;
    for (const t of f.trains) {
      if (f.trip) break;
      seen.add(t.id);
      const near = closestOnSegment(t.position, t.tail, ear);
      let v = this.trainVoices.get(t.id);
      if (!v) {
        const emitter = this.engine.emitter(TRAIN_RANGE, { directional: true, reverb: 0.35 });
        if (!emitter) continue;
        emitter.setPosition(near);
        v = {
          emitter,
          rumble: this.makeRumble(emitter.input, 40),
          hear: t.hear,
          squealed: t.hear !== 'arriving',
          clack: 0,
          sing: 0.5,
          bleed: new EventTimer(this.rng, 5, 10),
          position: near,
          head: { ...t.position },
          velocity: { x: 0, z: 0 },
        };
        this.trainVoices.set(t.id, v);
        // Se baja de un tren: las puertas acaban de abrirse
        if (t.ridden) this.at(v.emitter, (vv) => doorHiss(vv, true), 0.1);
      }
      if (f.dt > 0) {
        v.velocity.x = (t.position.x - v.head.x) / f.dt;
        v.velocity.z = (t.position.z - v.head.z) / f.dt;
      }
      v.head = { ...t.position };
      v.position = near;
      v.emitter.setPosition(near);
      const p = t.progress;
      const level = trainLevel(t.hear, p);
      v.rumble.setLevel(level.gain, level.cutoff, level.motor, t.hear === 'dwelling' ? 0.05 : 0.24);
      // Antes de verse, los raíles cantan por el lado por el que viene (y siguen al irse)
      if (t.hear === 'approaching' || t.hear === 'departing') {
        v.sing -= f.dt;
        if (v.sing <= 0 && p > 0.1) {
          const coming = t.hear === 'approaching';
          v.sing = coming ? this.rng.range(1, 1.8) : this.rng.range(1.8, 3);
          const volume = coming ? 0.35 + 0.65 * p : 0.8 * (1 - p);
          this.at(v.emitter, (vv) => railSing(vv), 0, volume);
        }
      }
      if (t.hear === 'arriving' && !v.squealed && p > 0.3) {
        v.squealed = true;
        this.at(v.emitter, (vv) => brakeSqueal(vv, 3.6), 0, 1.15);
      }
      if (t.hear === 'dwelling') {
        for (let i = 0; i < v.bleed.tick(f.dt); i++)
          this.at(v.emitter, (vv) => airBrake(vv), 0, 0.5);
      }
      if (level.clackRate > 0) {
        v.clack += f.dt * level.clackRate;
        if (v.clack >= 1) {
          v.clack -= 1;
          this.at(v.emitter, (vv) => wheelClack(vv), 0, level.clackVol);
        }
      }
      if (v.hear !== t.hear) {
        if (v.hear === 'arriving' && t.hear === 'dwelling') {
          // Para: tirón y golpe, aire de frenos, puertas y aviso
          this.at(v.emitter, (vv) => trainStop(vv), 0, 1.1);
          this.at(v.emitter, (vv) => airBrake(vv), 0.5);
          this.at(v.emitter, (vv) => doorHiss(vv, true), 1.3);
          this.at(v.emitter, (vv) => doorChime(vv, false, t.chime), 1.6);
        } else if (t.hear === 'departing') {
          this.at(v.emitter, (vv) => doorChime(vv, true, t.chime));
          this.at(v.emitter, (vv) => doorHiss(vv, false), 0.9);
          this.at(v.emitter, (vv) => airBrake(vv), 1.7);
        }
        v.hear = t.hear;
      }
    }
    for (const [id, v] of this.trainVoices) {
      if (seen.has(id)) continue;
      this.fadeTrain(v, f.trip ? TRAIN_BOARD_FADE : TRAIN_TAIL_SECONDS, !!f.trip);
      this.trainVoices.delete(id);
    }
  }

  /** El tren deja de existir en el mundo, pero su sonido se apaga poco a poco. */
  private fadeTrain(
    v: {
      emitter: Emitter;
      rumble: RumbleNodes;
      hear: TrainSound['hear'];
      position: { x: number; y: number; z: number };
      velocity: { x: number; z: number };
      clack: number;
    },
    seconds: number,
    boarded: boolean,
  ): void {
    const now = (this.engine.ctx as AudioContext).currentTime;
    v.rumble.release(seconds);
    this.tails.push({
      emitter: v.emitter,
      rumble: v.rumble,
      position: v.position,
      velocity: v.velocity,
      from: now,
      until: now + seconds,
      clack: v.clack,
      // Las juntas solo siguen sonando si de verdad se está yendo
      clackVol: !boarded && v.hear === 'departing' ? trainLevel('departing', 1).clackVol : 0,
    });
  }

  private trainTails(dt: number): void {
    const now = (this.engine.ctx as AudioContext).currentTime;
    for (let i = this.tails.length - 1; i >= 0; i--) {
      const t = this.tails[i]!;
      if (now >= t.until) {
        t.emitter.dispose();
        this.tails.splice(i, 1);
        continue;
      }
      t.position = {
        x: t.position.x + t.velocity.x * dt,
        y: t.position.y,
        z: t.position.z + t.velocity.z * dt,
      };
      t.emitter.setPosition(t.position);
      const left = (t.until - now) / (t.until - t.from);
      t.clack += dt * trainLevel('departing', 1).clackRate;
      if (t.clack >= 1) {
        t.clack -= 1;
        if (t.clackVol > 0) this.at(t.emitter, (vv) => wheelClack(vv), 0, t.clackVol * left * left);
      }
    }
  }

  // ---------------------------------------------------------------- vagón

  private carAudio(f: AudioFrame): void {
    if (!f.trip) return this.fadeCar();
    const t = f.trip;
    const eng = this.engine;
    if (!this.car) {
      this.car = { rumble: this.makeRumble(eng.sfx, 48), clack: 0, phase: t.phase, leg: t.leg };
      // Las puertas acaban de cerrarse tras subir y el tren se pone en marcha
      this.closeDoorsAndGo();
    }
    const car = this.car;
    // En un tramo suave todo llega más apagado; en el más brusco, como mucho, al nivel de `CAR_MIX`
    const rough = t.ride.roughness;
    const rolling = 0.7 + 0.3 * rough;
    car.rumble.setLevel(
      (CAR_MIX.rumbleBase + CAR_MIX.rumbleMotion * t.motion) * rolling,
      CAR_MIX.cutoffBase + CAR_MIX.cutoffMotion * t.motion,
      CAR_MIX.motorBase + CAR_MIX.motorMotion * t.motion,
    );

    // Traqueteo de las juntas: más rápido cuanto más rápido va
    if (t.motion > 0.2) {
      car.clack += f.dt * (1 + 3.6 * t.motion);
      if (car.clack >= 1) {
        car.clack -= 1;
        const volume = CAR_MIX.clackBase + CAR_MIX.clackMotion * t.motion;
        const v = eng.voice(this.rng, volume * (0.4 + 0.6 * rough));
        if (v) trackClack(v);
      }
    }

    if (car.phase !== t.phase || car.leg !== t.leg) {
      if (t.phase === 'braking') {
        const v = eng.voice(this.rng, 0.6 * CAR_MIX.eventVolume * 2);
        if (v) brakeSqueal(v, t.ride.brake + 0.4);
      } else if (t.phase === 'stopped') {
        // Para: tirón y golpe, aire de frenos, puertas y aviso
        const play = (
          fn: (v: NonNullable<ReturnType<AudioEngine['voice']>>) => void,
          delay = 0,
        ) => {
          const v = eng.voice(this.rng, CAR_MIX.eventVolume, undefined, delay);
          if (v) fn(v);
        };
        play((v) => trainStop(v));
        play((v) => airBrake(v), 0.5);
        play((v) => doorHiss(v, true), 1.3);
        play((v) => doorChime(v, false, this.style), 1.6);
      } else if (car.phase === 'stopped') {
        this.closeDoorsAndGo();
      }
      car.phase = t.phase;
      car.leg = t.leg;
    }
  }

  /** Aviso de cierre, puertas, aire de los frenos al soltarse: el tren arranca. */
  private closeDoorsAndGo(): void {
    const play = (
      fn: (v: NonNullable<ReturnType<AudioEngine['voice']>>) => void,
      delay: number,
    ) => {
      const v = this.engine.voice(this.rng, CAR_MIX.eventVolume, undefined, delay);
      if (v) fn(v);
    };
    play((v) => doorChime(v, true, this.style), 0.1);
    play((v) => doorHiss(v, false), 1.0);
    play((v) => airBrake(v), 1.8);
  }

  /** Al bajar del vagón su rodadura se apaga, no se corta. */
  private fadeCar(): void {
    this.car?.rumble.release(CAR_FADE);
    this.car = null;
  }
}
