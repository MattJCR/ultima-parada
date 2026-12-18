import { clamp, lerp } from '../core/math';
import type { WakeBench } from '../world/stationGeometry';

/**
 * El principio y el final de cada run (GDD, «La run»). Puro (sin Three.js ni DOM): a partir del
 * tiempo dicen dónde está la cámara, cuánto se ve y qué suena; los aplica `main.ts`.
 *
 * - **Despertar** (0:00): negro, parpadeos, el techo, incorporarse del banco, mirar a los lados y
 *   ponerse de pie. Saltable a partir de la tercera run.
 * - **Cierre** (últimos segundos del reloj): los tubos se apagan viniendo hacia el jugador, un tren
 *   se acerca cada vez más deprisa, la linterna falla y todo se va a negro.
 */

export const WAKE_SECONDS = 7.6;
/** Desde esta run se puede saltar el despertar. */
export const WAKE_SKIPPABLE_FROM = 3;
/** Cuándo se enciende la linterna, ya de pie. */
export const WAKE_FLASHLIGHT_AT = 7.1;

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Párpados: 0 = abiertos, 1 = cerrados. */
  lids: number;
}

/** Yaw de la cámara (convenio de `PlayerController`) para mirar hacia `(x, z)`. */
export const yawFacing = (x: number, z: number): number => Math.atan2(-x, -z);

const SEAT_HEIGHT = 0.5;
/** Ojos sobre el asiento, tumbado. */
const LYING_EYE = SEAT_HEIGHT + 0.17;
const SITTING_EYE = 1.15;
/** La misma altura de ojos que tiene el jugador de pie sobre su punto de aparición. */
export const STANDING_EYE = 1.58;

type Key = readonly [time: number, value: number];

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Interpola suavemente entre claves ordenadas por tiempo. */
export function track(keys: readonly Key[], t: number): number {
  const first = keys[0] as Key;
  if (t <= first[0]) return first[1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i] as Key;
    if (t > t1) continue;
    const [t0, v0] = keys[i - 1] as Key;
    return lerp(v0, v1, smooth((t - t0) / (t1 - t0)));
  }
  return (keys[keys.length - 1] as Key)[1];
}

/** Párpados: dos intentos de abrir los ojos antes de conseguirlo. */
const EYELIDS: readonly Key[] = [
  [0.7, 1],
  [1.15, 0.45],
  [1.35, 1],
  [1.6, 1],
  [2.05, 0.2],
  [2.3, 0.92],
  [2.9, 0],
];
/** 0 = tumbado, 1 = sentado, 2 = de pie. */
const BODY: readonly Key[] = [
  [3.3, 0],
  [4.7, 1],
  [6.4, 1],
  [7.5, 2],
];
/** 0 = mirando hacia los pies (a lo largo del banco), 1 = hacia la sala. Tumbado, algo ladeado. */
const TURN: readonly Key[] = [
  [4.3, 0.22],
  [5.0, 1],
];
/** Giro de la cabeza al mirar alrededor, sobre la dirección de la sala. */
const LOOK: readonly Key[] = [
  [4.9, 0],
  [5.45, 0.85],
  [5.75, 0.85],
  [6.4, -0.75],
  [6.65, -0.75],
  [7.3, 0],
];
const PITCH: readonly Key[] = [
  [2.6, 0.93],
  [3.3, 0.85],
  [4.0, 0.15],
  [4.6, -0.28],
  [5.3, 0.02],
  [6.4, -0.05],
  [6.9, -0.22],
  [7.5, 0],
];
const ROLL: readonly Key[] = [
  [2.9, 0.14],
  [3.5, 0.2],
  [4.7, -0.04],
  [5.3, 0],
];

/** En qué se diferencia el despertar de una run del de la anterior (GDD: variaciones). */
export interface WakeVariant {
  /** Mira primero hacia el otro lado. */
  mirror: boolean;
  /** Algo que se oye con los ojos aún cerrados. */
  sound: 'distant-train' | 'knock' | null;
  /** Lo que se piensa al acabar de levantarse. */
  line: string;
}

const WAKE_LINES = [
  'Te despiertas en el banco. No recuerdas haberte dormido.',
  'El mismo banco. La misma hora.',
  'Otra vez. Las marcas de la pared no estaban tan juntas.',
  'El banco aún está caliente, como si alguien acabara de levantarse.',
  'El banco te recuerda la postura.',
  'Has soñado con un tren que no paraba.',
  'Te duele la mano con la que escribes.',
  'Por un momento has creído estar en casa.',
  'Oyes cerrarse unas puertas. No hay ningún tren.',
] as const;

/** La primera run es la de siempre; las demás van cambiando sin sorteos, por su número. */
export function wakeVariant(run: number): WakeVariant {
  if (run <= 1) return { mirror: false, sound: null, line: '' };
  // Las primeras frases, en orden; después se repiten desde la quinta
  const i = run - 2;
  const line = WAKE_LINES[i < WAKE_LINES.length ? i : 4 + ((i - 4) % (WAKE_LINES.length - 4))];
  const sound = run % 3 === 0 ? 'distant-train' : run % 3 === 1 ? 'knock' : null;
  return { mirror: run % 2 === 1, sound, line: line as string };
}

/** Cuándo suena lo que se oye con los ojos cerrados. */
export const WAKE_SOUND_AT = 1.5;

/** Dónde está la cámara `t` segundos después de empezar a despertar. */
export function wakePose(t: number, bench: WakeBench, mirror = false): CameraPose {
  const { nx, nz, spawn } = bench;
  // A lo largo del banco, de la cabeza a los pies
  const tx = -nz;
  const tz = nx;
  const body = track(BODY, t);
  const sit = clamp(body, 0, 1);
  const stand = clamp(body - 1, 0, 1);

  // La cabeza, entre los reposabrazos y algo por delante del respaldo
  const lying = { x: bench.x - tx * 0.68 + nx * 0.06, z: bench.z - tz * 0.68 + nz * 0.06 };
  const seated = { x: bench.x + nx * 0.12, z: bench.z + nz * 0.12 };
  const x = lerp(lerp(lying.x, seated.x, sit), spawn.x, stand);
  const z = lerp(lerp(lying.z, seated.z, sit), spawn.z, stand);
  const height = lerp(lerp(LYING_EYE, SITTING_EYE, sit), STANDING_EYE, stand);

  const roomYaw = yawFacing(nx, nz);
  // Del banco a la sala hay un cuarto de vuelta, por el camino corto
  const feet = yawFacing(tx, tz) - roomYaw;
  const offset = Math.atan2(Math.sin(feet), Math.cos(feet));

  return {
    x,
    // La altura de pie se mide desde el punto de aparición, como la del jugador
    y: lerp(bench.floor, spawn.y, stand) + height,
    z,
    yaw: roomYaw + offset * (1 - track(TURN, t)) + track(LOOK, t) * (mirror ? -1 : 1),
    pitch: track(PITCH, t),
    roll: track(ROLL, t),
    lids: track(EYELIDS, t),
  };
}

/** Sonidos del despertar, con el instante en que suenan. */
export const WAKE_CUES: readonly { at: number; sound: 'coat-rustle' | 'sit-down' | 'creak' }[] = [
  { at: 2.5, sound: 'creak' },
  { at: 3.35, sound: 'sit-down' },
  { at: 6.45, sound: 'coat-rustle' },
];

// ---------------------------------------------------------------- cierre

/** Cuánto antes del final del reloj empieza el cierre (s). */
export const CLOSING_SECONDS = 45;

export interface Closing {
  /** 0 = acaba de empezar, 1 = se acabó. */
  progress: number;
  /** Fracción de tubos que ya se han apagado (de los más lejanos a los más cercanos). */
  lightsOut: number;
  /** Multiplicador de la luz que queda. */
  ambient: number;
  /** Temblor de la cámara (0..1). */
  shake: number;
  /** Fundido a negro. */
  fade: number;
  /** Multiplicador de la linterna (0 = muerta). */
  flashlight: number;
}

/** El estado del cierre cuando quedan `remaining` s de reloj; `null` si aún no ha empezado. */
export function closingAt(remaining: number): Closing | null {
  if (remaining > CLOSING_SECONDS) return null;
  const progress = clamp(1 - remaining / CLOSING_SECONDS, 0, 1);
  return {
    progress,
    lightsOut: clamp((progress - 0.06) / 0.76, 0, 1),
    ambient: 1 - 0.85 * progress,
    shake: clamp((progress - 0.55) / 0.45, 0, 1) ** 2,
    fade: clamp((3 - remaining) / 2.6, 0, 1),
    flashlight: track(
      [
        [CLOSING_SECONDS - 14, 1],
        [CLOSING_SECONDS - 5, 0.35],
        [CLOSING_SECONDS - 3.6, 0],
      ],
      CLOSING_SECONDS - remaining,
    ),
  };
}

export type ClosingSound = 'distant-train' | 'wheel-clack' | 'train-horn' | 'pass-by' | 'breaker';

export interface ClosingCue {
  /** Segundos de reloj que quedan cuando suena. */
  at: number;
  sound: ClosingSound;
  volume: number;
}

/** El tren que se acerca, ordenado de antes a después (de más a menos segundos restantes). */
export const CLOSING_CUES: readonly ClosingCue[] = (() => {
  const cues: ClosingCue[] = [
    { at: 44.5, sound: 'breaker', volume: 0.8 },
    { at: 42, sound: 'distant-train', volume: 0.6 },
    { at: 34, sound: 'distant-train', volume: 0.8 },
    { at: 26, sound: 'distant-train', volume: 1 },
    { at: 18, sound: 'distant-train', volume: 1 },
    { at: 15, sound: 'train-horn', volume: 0.3 },
    { at: 7.5, sound: 'train-horn', volume: 0.7 },
    { at: 3.2, sound: 'train-horn', volume: 1 },
    { at: 2.4, sound: 'pass-by', volume: 1 },
  ];
  // Las juntas: cada vez más seguidas y más fuertes
  for (let at = 20, gap = 1.5; at > 2.6; gap = Math.max(0.28, gap * 0.87), at -= gap) {
    cues.push({ at, sound: 'wheel-clack', volume: 0.25 + 0.75 * (1 - at / 20) });
  }
  return cues.sort((a, b) => b.at - a.at);
})();

/** Los sonidos que tocan al pasar el reloj de `before` a `after` segundos restantes. */
export function closingCuesBetween(before: number, after: number): ClosingCue[] {
  // Un salto grande (depuración) no dispara todo de golpe
  if (before - after > 1) return [];
  return CLOSING_CUES.filter((c) => c.at < before && c.at >= after);
}
