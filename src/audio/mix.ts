import type { ControlGame } from '../gen/controlRooms';
import { TRAINS } from '../core/tension';
import { Random } from '../core/prng';
import type { MinigameKind } from '../gen/minigames';
import type { ShadowCue } from '../world/shadowFigure';
import type { SoundName } from './synth';
import type { Surface } from './footsteps';

/**
 * Lógica de mezcla sin Web Audio: qué capas suenan en cada nivel, cuándo suenan los pasos, qué
 * reverb toca y cuándo toca el tono del reloj. Todo puro, para probarlo en Node.
 * Los valores son de partida y se afinan al probar con el oído (ver `docs/ESTADO.md`).
 */

/** Zona en la que está el jugador (categorías de módulo del layout, más el vagón). */
export type Area =
  'hall' | 'corridor' | 'platform' | 'vertical' | 'stair' | 'room' | 'filler' | 'car';
export type ReverbKind = 'hall' | 'corridor' | 'small' | 'car';
export type { Surface };

/** Reverb sencilla por tipo de sala (GDD): andén grande, pasillo, sala pequeña, vagón. */
export function reverbFor(area: Area | null): ReverbKind {
  switch (area) {
    case 'hall':
    case 'platform':
      return 'hall';
    case 'corridor':
    case 'stair':
      return 'corridor';
    case 'car':
      return 'car';
    default:
      return 'small';
  }
}

export type Layer = 'hum' | 'echo' | 'water' | 'metal' | 'wind';
export type LayerGains = Record<Layer, number>;

/** La capa que define cada nivel (GDD, "Audio y ambiente"): −1 zumbido … −5 viento. */
export const LEVEL_LAYER: Record<number, Layer> = {
  1: 'hum',
  2: 'echo',
  3: 'water',
  4: 'metal',
  5: 'wind',
};

/**
 * Ganancia de cada capa ambiental. La del nivel suena entera; la del nivel anterior queda de fondo
 * para que el cambio de nivel no corte en seco. Sube con la tensión. En el −5 casi todo calla:
 * «silencio casi total con viento».
 */
export function ambientLayers(level: number, tension: number): LayerGains {
  const gains: LayerGains = { hum: 0, echo: 0, water: 0, metal: 0, wind: 0 };
  const lv = Math.min(5, Math.max(1, Math.round(level)));
  const t = Math.min(1, Math.max(0, tension));
  const scale = lv === 5 ? 0.45 : 1;
  const own = LEVEL_LAYER[lv] as Layer;
  gains[own] = scale * (0.6 + 0.4 * t);
  const below = LEVEL_LAYER[lv - 1];
  if (below) gains[below] = 0.22 * (0.6 + 0.4 * t);
  return gains;
}

/**
 * Superficie de los pasos. `tag` es el material que hay bajo los pies (`world/surface.ts`); el suelo
 * sin más es baldosa en las zonas de público de arriba, hormigón en el resto y está encharcado en
 * las aguas del −3.
 */
export function surfaceFor(level: number, area: Area | null, tag: string | null = null): Surface {
  switch (tag) {
    case 'rubber':
      return 'rubber';
    case 'floor:tile':
    case 'floor:check':
      return 'tile';
    case 'floor:wood':
    case 'planks':
      return 'wood';
    case 'floor:metal':
    case 'escalator':
    case 'plate':
      return 'metal';
    case 'pit':
    case 'tunnel':
      return 'gravel';
  }
  if (area === 'car') return 'lino';
  if (area === 'vertical') return 'metal';
  if (tag === 'stair' || tag === 'deck') return 'concrete';
  if (level === 3) return 'wet';
  return level <= 2 && (area === 'platform' || area === 'hall') ? 'tile' : 'concrete';
}

/** Metros entre pasos y volumen (0–1) según cómo se mueve el jugador. */
export const STRIDE = { walk: 1.31, run: 1.6, crouch: 0.95 } as const;
export const STEP_VOLUME = { walk: 0.55, run: 1, crouch: 0.3 } as const;

export type Gait = 'walk' | 'run' | 'crouch';
export function gaitOf(running: boolean, crouching: boolean): Gait {
  return crouching ? 'crouch' : running ? 'run' : 'walk';
}

/** Cuenta pasos por distancia recorrida (no por tiempo): parado no suena, más rápido suena más seguido. */
export class StepCounter {
  private acc = 0;
  private foot = 0;

  /** Devuelve los pasos dados al avanzar `distance` metros; `foot` alterna 0/1 (pie izquierdo/derecho). */
  advance(distance: number, gait: Gait): { foot: number; volume: number }[] {
    const out: { foot: number; volume: number }[] = [];
    this.acc += Math.max(0, distance);
    const stride = STRIDE[gait];
    while (this.acc >= stride) {
      this.acc -= stride;
      this.foot = 1 - this.foot;
      out.push({ foot: this.foot, volume: STEP_VOLUME[gait] });
    }
    return out;
  }

  reset(): void {
    this.acc = 0;
  }
}

/**
 * Momentos (s de run) en los que suena el tono lejano del reloj: al empezar las fases 1, 2 y 3.
 * El GDD lo pedía «cada 5 minutos» con runs de 20; con la run alargada se mantienen los tres.
 */
export const CLOCK_TONES: readonly number[] = TRAINS.phaseStarts.slice(1, 4);

/** ¿Se ha cruzado uno de esos momentos al pasar de `from` a `to`? Devuelve cuál (1, 2, 3) o 0. */
export function clockTonesCrossed(from: number, to: number): number {
  if (to <= from) return 0; // retroceso (depuración): no suena
  for (let i = CLOCK_TONES.length - 1; i >= 0; i--) {
    const at = CLOCK_TONES[i] as number;
    if (from < at && to >= at) return i + 1;
  }
  return 0;
}

/** Fases en las que entra un dron industrial («drones puntuales, no música continua»). */
export const DRONE_PHASES: readonly number[] = [2, 3, 4];
export const droneOnPhase = (phase: number): boolean => DRONE_PHASES.includes(phase);

/**
 * Temporizador de sucesos aleatorios (gotas, crujidos, trenes lejanos) con intervalo medio fijo.
 * Determinista dado el generador.
 */
export class EventTimer {
  private left: number;
  constructor(
    private readonly rng: Random,
    private readonly min: number,
    private readonly max: number,
  ) {
    this.left = rng.range(min, max);
  }

  /** `rate` multiplica la frecuencia (1 = normal, 0 = parado). Devuelve cuántos sucesos tocan. */
  tick(dt: number, rate = 1): number {
    if (rate <= 0) return 0;
    this.left -= dt * rate;
    let n = 0;
    while (this.left <= 0) {
      n++;
      this.left += this.rng.range(this.min, this.max);
    }
    return n;
  }
}

/** Las zonas con reverb larga tienen más «mojado». */
export const REVERB_WET: Record<ReverbKind, number> = {
  hall: 0.5,
  corridor: 0.4,
  small: 0.22,
  car: 0.16,
};
export const REVERB_SECONDS: Record<ReverbKind, number> = {
  hall: 2.2,
  corridor: 1.4,
  small: 0.5,
  car: 0.35,
};

/**
 * Sonido del interior del vagón. Valores de partida: el retumbo y los golpes de junta eran
 * demasiado fuertes (el vagón es un espacio cerrado y el oído está a un metro de las ruedas), así
 * que se bajó el retumbo a un tercio, se cerró su paso bajo y se atenuaron los golpes y los sucesos
 * de parada y arranque. `motion` va de 0 (parado) a 1 (a toda marcha).
 */
export const CAR_MIX = {
  rumbleBase: 0.04,
  rumbleMotion: 0.2,
  cutoffBase: 170,
  cutoffMotion: 210,
  motorBase: 0.05,
  motorMotion: 0.22,
  clackBase: 0.1,
  clackMotion: 0.22,
  /** Volumen de los sucesos de parada y arranque (frenazo, tirón, aire, puertas). */
  eventVolume: 0.5,
};

export type InteractionSound = 'deny' | 'lever' | 'pickup' | 'crank' | 'descend' | 'paper';

/**
 * Qué suena al usar un objeto, según su `id` (ver `systems/stationInteractions.ts`). Las puertas del
 * tren (`board:*` y `exit:<n>`) no suenan aquí: ya suenan con el tren.
 */
export function soundForInteraction(id: string, locked: boolean): InteractionSound | null {
  if (locked) return 'deny';
  if (id.startsWith('key:lever') || (id.startsWith('exit:') && !/^exit:\d+$/.test(id)))
    return 'lever';
  if (id.startsWith('loot:note:') || id.startsWith('loot:object:')) return 'paper';
  if (id.startsWith('key:') || id.startsWith('fuse:') || /^loot:(battery|flare):/.test(id))
    return 'pickup';
  if (id.startsWith('crank:')) return 'crank';
  if (id.startsWith('gatebtn:') || id.startsWith('breaker:')) return 'lever';
  if (id.startsWith('schedule:')) return 'paper';
  if (id.startsWith('descend:')) return 'descend';
  return null;
}

/** Desde esta cercanía (0..1) encontrársela, además del golpe que sube, es un sobresalto. */
export const SCARE_CLOSENESS = 0.6;
/** Cuánto de cerca te la has encontrado, 0..1: a 2 m es el máximo y desde 9 m no cuenta. */
export const closenessOf = (distance: number): number =>
  Math.min(1, Math.max(0, (9 - distance) / 7));

/**
 * Qué suena con cada gesto de la Sombra, desde donde está ella, y a qué volumen. Solo se usan
 * mientras la miras (o mientras te coge): sin mirarla no hace ningún ruido.
 */
export const SHADOW_CUE_SOUNDS: Record<
  ShadowCue,
  { sounds: readonly SoundName[]; volume: number }
> = {
  breath: { sounds: ['shadow-breath'], volume: 0.7 },
  snap: { sounds: ['neck-crack'], volume: 0.35 },
  crack: { sounds: ['neck-crack'], volume: 1 },
  shoulder: { sounds: ['coat-rustle'], volume: 0.8 },
  claw: { sounds: ['knuckles'], volume: 0.9 },
  chatter: { sounds: ['jaw-chatter'], volume: 0.9 },
  jaw: { sounds: ['jaw-open'], volume: 1 },
  lunge: { sounds: ['shadow-lunge'], volume: 1 },
};

/** Cada minipuzle suena a lo que se está tocando. */
export const PUZZLE_SOUNDS: Record<MinigameKind | ControlGame['kind'], SoundName> = {
  cables: 'spark',
  switches: 'breaker',
  pipes: 'pipe-turn',
  tune: 'tuner',
  lock: 'tumbler',
  sequence: 'pad',
  order: 'valve',
  tickets: 'ticket',
  // Los de las salas de control
  code: 'tumbler',
  stations: 'breaker',
  energy: 'spark',
  observe: 'tuner',
  sector: 'breaker',
  cab: 'breaker',
};

/** Estado de un tren oído desde la estación. */
export type TrainHear = 'approaching' | 'arriving' | 'dwelling' | 'departing';
/** Segundos antes de llegar a los que el paso a nivel se cierra. */
export const APPROACH_SECONDS = 8;
/** Segundos antes de llegar a los que ya se oye el tren por el túnel (crece desde el silencio). */
export const APPROACH_AUDIO_SECONDS = 18;
/** Cola al marcharse: el tren sigue oyéndose, cada vez más lejos, ya sin verse. */
export const TRAIN_TAIL_SECONDS = 8;
/** Al subir a un tren, lo que tardan en apagarse los que se oían desde el andén. */
export const TRAIN_BOARD_FADE = 2;
/** Al bajar, lo que tarda en apagarse la rodadura del vagón. */
export const CAR_FADE = 3;

export interface TrainLevel {
  /** Volumen de la rodadura. */
  gain: number;
  /** Corte del paso bajo (Hz): grave y sordo lejos, abierto cerca. */
  cutoff: number;
  /** Gemido del motor, 0–1. */
  motor: number;
  /** Golpes de junta por segundo y su volumen. */
  clackRate: number;
  clackVol: number;
}

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Volumen máximo de la salida, y en qué momento se alcanza (parte de la salida). */
const DEPART_PEAK = 0.85;
const DEPART_PEAK_AT = 0.35;
const DEPART_END = 0.4;
/** La espera en el andén: solo el compresor. */
const DWELL_GAIN = 0.2;

/**
 * Cómo suena un tren del andén en cada momento. Es continuo de un estado al siguiente: entra desde
 * el silencio, se abre al llegar, se calma al parar, crece al arrancar y se va apagando antes de
 * desaparecer (lo que queda lo apaga la cola, `TRAIN_TAIL_SECONDS`).
 */
export function trainLevel(hear: TrainHear, progress: number): TrainLevel {
  const p = Math.min(1, Math.max(0, progress));
  switch (hear) {
    case 'approaching':
      return {
        gain: 0.9 * p ** 1.7,
        cutoff: 90 + 310 * p,
        motor: 0.4 * p,
        clackRate: 2.2,
        clackVol: 0.8 * p * p,
      };
    case 'arriving':
      return {
        gain: DWELL_GAIN + (0.9 - DWELL_GAIN) * (1 - smooth(p)),
        cutoff: 400 + 600 * Math.sin(Math.PI * Math.min(1, p * 1.6)) * (1 - p) - 140 * p,
        motor: 0.4 * (1 - p),
        clackRate: 0.5 + 2.3 * (1 - p),
        clackVol: 0.8 - 0.35 * p,
      };
    case 'dwelling':
      return { gain: DWELL_GAIN, cutoff: 260, motor: 0, clackRate: 0, clackVol: 0 };
    case 'departing': {
      const rise = smooth(p / DEPART_PEAK_AT);
      const fall = smooth((p - DEPART_PEAK_AT) / (1 - DEPART_PEAK_AT));
      return {
        gain: DWELL_GAIN + (DEPART_PEAK - DWELL_GAIN) * rise - (DEPART_PEAK - DEPART_END) * fall,
        cutoff: 260 + 540 * rise - 420 * fall,
        motor: 0.15 + 0.85 * smooth(p),
        clackRate: 0.5 + 2.6 * p,
        clackVol: (0.25 + 0.45 * rise) * (1 - 0.45 * fall),
      };
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Anomalías de mundo
// ---------------------------------------------------------------------------------------------

/**
 * Cuándo y desde dónde suenan las anomalías. `range`: distancia (m) a la que empiezan a oírse;
 * `first`: segundos hasta el primer sonido tras acercarse; `every`: intervalo entre repeticiones
 * mientras el jugador sigue cerca. `close`: distancia a la que alguien prueba el pomo de la puerta.
 */
export const ANOMALY_AUDIO = {
  door: { range: 12, first: [0.8, 2.5], every: [25, 50], close: 2.4 },
  writing: { range: 7, first: [1.2, 3], every: [30, 60] },
  /** Zumbido grave de fondo dentro de una zona sin luz (ganancia). */
  deadAir: 0.045,
} as const;

/**
 * El temporizador de una fuente de anomalía. Al alejarse más del alcance se rearma: la próxima vez
 * que el jugador se acerque suena enseguida (`first`), y mientras siga cerca repite (`every`).
 */
export class AnomalyCue {
  private left: number | null = null;
  constructor(
    private readonly rng: Random,
    private readonly cfg: {
      range: number;
      first: readonly [number, number];
      every: readonly [number, number];
    },
  ) {}

  /** `distance` al jugador (m). Devuelve si toca que suene ahora. */
  tick(dt: number, distance: number): boolean {
    if (distance > this.cfg.range) {
      this.left = null;
      return false;
    }
    if (this.left === null) this.left = this.rng.range(this.cfg.first[0], this.cfg.first[1]);
    this.left -= dt;
    if (this.left > 0) return false;
    this.left = this.rng.range(this.cfg.every[0], this.cfg.every[1]);
    return true;
  }
}
