import { clamp, lerp } from '../core/math';
import type { SaveData } from '../gen/types';
import { LORE, TRAIN_LORE } from '../gen/lore';
import { t } from '../i18n';
import { RUN, slope } from '../world/exitSpec';
import { STANDING_EYE } from './cinematics';
import type { SoundName } from '../audio/synth';

/**
 * El final (GDD: «Salida encontrada»). Puro (sin Three.js ni DOM): a partir del tiempo dice dónde
 * está la cámara, cuánto se ve y qué suena; lo aplica `main.ts` sobre la escena de `exitStairs.ts`.
 *
 *   0 s   Se abre la salida: sonido de compuerta y puerta, la imagen se va a negro.
 *   1.2   Cambio a la escalera (a oscuras para quien mira). Se vuelve a ver.
 *   2.6   Subes, escalón a escalón. Los tubos empiezan a fallar uno tras otro.
 *   9.8   Detrás de ti, unos pasos que siguen los tuyos y se acercan.
 *   14.4  A mitad de la escalera, te paras. Los pasos de detrás no.
 *   15.0  Te giras: la Sombra, abajo, a contraluz, sube hacia ti a tirones.
 *   17.5  Te coge. Estática, negro.
 *   17.85 Boca abajo, mirando la luz de arriba, te arrastra de vuelta por donde subiste.
 *   21.5  Negro. La puerta de la sala se cierra; abajo, un tren.
 *   26    Créditos: gracias por jugar, el recuento de tu partida y el borrado.
 */
export const ENDING_SECONDS = 26;

/** Cuándo se cambia de la sala a la escalera (la pantalla está en negro). */
export const SWAP_AT = 1.2;
/** Segundos entre pasos al subir (un pie por escalón). */
export const STRIDE = 0.62;
export const WALK_FROM = 2.6;
/** Escalones que se suben antes de pararse: la mitad de la escalera. */
export const WALKED = 19;
export const WALK_TO = WALK_FROM + WALKED * STRIDE;
/** Dónde (u) empieza a andar el jugador, y dónde se para. */
export const U_START = 0.4;
export const U_STOP = U_START + WALKED * RUN;
/** Cuándo se gira, cuándo termina de girarse y cuándo le echa la mano. */
export const TURN_AT = 15;
export const TURNED_AT = 15.9;
export const GRAB_AT = 17.5;
/** El negro entre que te coge y que te arrastra. */
export const BLACK_UNTIL = 17.85;
export const DRAG_TO = 21.45;
/** Metros que te arrastra: hasta cruzar la puerta de la sala. */
const DRAG_DISTANCE = U_STOP + 1.8;
/** A cuántos metros empieza ella, y a cuántos te alcanza. */
const SHADOW_START = 5.6;
const SHADOW_END = 0.85;

export interface EndingCue {
  at: number;
  sound: SoundName;
  volume: number;
}

const cues: EndingCue[] = [
  { at: 0.1, sound: 'gate-release', volume: 0.9 },
  { at: 0.7, sound: 'room-door-open', volume: 1 },
  { at: 1.6, sound: 'drone', volume: 0.4 },
];
// Los escalones: uno por zancada
for (let k = 0; k < WALKED; k++)
  cues.push({ at: WALK_FROM + k * STRIDE, sound: 'footstep-concrete', volume: 0.78 });
// Detrás, otros pasos que primero van a la par y luego se acercan (más fuertes y más seguidos)
for (let k = 0; k < 8; k++)
  cues.push({
    at: 9.8 + k * STRIDE + STRIDE / 2,
    sound: 'footstep-concrete',
    volume: 0.1 + k * 0.05,
  });
cues.push(
  { at: 14.69, sound: 'footstep-concrete', volume: 0.62 },
  { at: 14.95, sound: 'footstep-concrete', volume: 0.7 },
);
// Los nervios: el corazón, cada vez más seguido
for (const at of [12.2, 13.1, 13.9, 14.6, 15.2, 15.7, 16.15, 16.55, 16.9, 17.2])
  cues.push({ at, sound: 'heartbeat', volume: 0.5 });
cues.push(
  { at: 11.4, sound: 'whisper', volume: 0.25 },
  { at: 12.4, sound: 'power-down', volume: 0.4 },
  { at: 13.6, sound: 'power-down', volume: 0.5 },
  { at: 15.35, sound: 'sting', volume: 0.55 },
  { at: 15.6, sound: 'shadow-breath', volume: 0.7 },
  { at: 17.2, sound: 'shadow-lunge', volume: 0.9 },
  { at: GRAB_AT, sound: 'shadow-grab', volume: 1 },
  { at: GRAB_AT + 0.06, sound: 'body-fall', volume: 0.9 },
);
// La arrastra escalera abajo: ropa contra el hormigón, uñas, golpes de escalón en escalón
for (let k = 0; k < 9; k++) {
  cues.push({ at: 17.95 + k * 0.38, sound: 'coat-rustle', volume: 0.55 });
  if (k % 2 === 0) cues.push({ at: 18.05 + k * 0.38, sound: 'knuckles', volume: 0.4 });
}
cues.push(
  { at: 18.6, sound: 'shadow-breath', volume: 0.5 },
  { at: 20.3, sound: 'far-clank', volume: 0.5 },
  { at: 21.7, sound: 'room-door-close', volume: 0.9 },
  { at: 22.2, sound: 'gate-release', volume: 0.6 },
  { at: 23.4, sound: 'heartbeat', volume: 0.3 },
  { at: 24.2, sound: 'distant-train', volume: 0.5 },
);
export const ENDING_CUES: readonly EndingCue[] = cues.sort((a, b) => a.at - b.at);

/** Los sonidos que tocan al pasar de `before` a `after` segundos de final. */
export const endingCuesBetween = (before: number, after: number): EndingCue[] =>
  ENDING_CUES.filter((c) => c.at > before && c.at <= after);

const smooth = (x: number): number => x * x * (3 - 2 * x);

/** Cuánta luz da un tubo que falla a tirones entre `from` y `to`, y se apaga para siempre. */
export function tubeLevel(time: number, from: number, to: number, seed: number): number {
  if (time < from) return 1;
  if (time >= to) return 0.03;
  const k = (time - from) / (to - from);
  const wave = Math.sin(time * 41 + seed) * Math.sin(time * 13.3 + seed * 2.1);
  return wave > 0.55 - k * 1.1 ? 0.12 : 1;
}

/** Cuándo falla cada tubo (de abajo arriba): el de abajo no se apaga hasta que ya te han llevado. */
const TUBE_FAILS: readonly [from: number, to: number][] = [
  [20.5, 21.1],
  [8.4, 12.4],
  [11, 13.6],
];

export interface EndingFrame {
  /** Qué escena se ve. */
  scene: 'room' | 'stairs';
  /** Negro sobre la imagen (0 = se ve, 1 = negro). */
  fade: number;
  /** Estática y distorsión de imagen (0..1). */
  fx: number;
  /** Cámara en la escalera (`null` mientras sigue en la sala). `eye`: altura sobre la rampa. */
  camera: { u: number; eye: number; yaw: number; pitch: number; roll: number } | null;
  /** La Sombra, o `null`. `u` es dónde está y `catching`, segundos desde que te coge. */
  shadow: { u: number; catching: number | null; walking: boolean } | null;
  /** Luz de los tubos, de abajo arriba, y brillo de la abertura de arriba. */
  tubes: readonly [number, number, number];
  exit: number;
}

/** Cuánto avanza el jugador (m desde `U_START`) a las `time` s: un escalón por zancada, suave. */
function walked(time: number): number {
  const k = clamp((time - WALK_FROM) / STRIDE, 0, WALKED);
  return (Math.floor(k) + smooth(k % 1)) * RUN;
}

/** Lo que se ve en el segundo `time` del final. */
export function endingFrame(time: number): EndingFrame {
  const tubes = TUBE_FAILS.map(([from, to], i) => tubeLevel(time, from, to, i * 3.7)) as [
    number,
    number,
    number,
  ];
  const exit = 0.92 + 0.08 * Math.sin(time * 2.3) * Math.sin(time * 0.7);
  if (time < SWAP_AT) {
    return {
      scene: 'room',
      fade: clamp(time / 1.1, 0, 1),
      fx: 0,
      camera: null,
      shadow: null,
      tubes,
      exit,
    };
  }

  let fade = 1 - clamp((time - 1.4) / 1.6, 0, 1);
  let fx = 0;
  let shadow: EndingFrame['shadow'] = null;
  let camera: NonNullable<EndingFrame['camera']>;

  if (time < GRAB_AT) {
    // De pie: subiendo, parado, o girándose a mirar
    const u = U_START + walked(Math.min(time, WALK_TO));
    const step = ((time - WALK_FROM) / STRIDE) % 1;
    const walking = time >= WALK_FROM && time < WALK_TO;
    const bob = walking ? Math.sin(step * Math.PI) * 0.03 : 0;
    const tired = clamp((time - 8) / 6, 0, 1);
    // Mirando la luz de arriba; cuanto más se acerca lo de atrás, más se le baja la cabeza
    let yaw = walking ? Math.sin(time * 0.9) * 0.03 : 0;
    let pitch = 0.1 + 0.04 * tired - (walking ? 0 : 0.05);
    if (time >= TURN_AT) {
      // Primero un vistazo corto por encima del hombro, una pausa, y el giro entero
      const d = time - TURN_AT;
      yaw =
        d < 0.28
          ? smooth(d / 0.28) * 0.55
          : d < 0.6
            ? 0.55
            : lerp(0.55, Math.PI, smooth((d - 0.6) / (TURNED_AT - TURN_AT - 0.6)));
      pitch = lerp(pitch, -0.42, smooth(clamp(d / 0.9, 0, 1)));
    }
    camera = {
      u,
      eye: STANDING_EYE - 0.04 * tired + bob,
      yaw,
      pitch,
      roll: walking ? Math.sin(step * Math.PI * 2) * 0.012 : Math.sin(time * 23) * 0.004 * tired,
    };
    fx = 0.12 * clamp((time - 11) / 3, 0, 1);
    const catching = time >= GRAB_AT - 0.08 ? time - (GRAB_AT - 0.08) : null;
    if (time >= TURN_AT + 0.2) {
      // Sube a tirones, doce veces por segundo como mucho: se queda quieta y de pronto está más cerca
      const k = clamp((time - TURNED_AT) / (GRAB_AT - 0.1 - TURNED_AT), 0, 1);
      const distance = lerp(SHADOW_START, SHADOW_END, (Math.floor(k * 12) / 12) ** 1.3);
      shadow = { u: u - distance, catching, walking: k > 0 && catching === null };
      fx = 0.18 + 0.4 * k;
    }
    if (time >= GRAB_AT - 0.35) {
      // El tirón: la cabeza cede hacia atrás un instante antes del negro
      const k = smooth(clamp((time - (GRAB_AT - 0.35)) / 0.35, 0, 1));
      camera = {
        ...camera,
        pitch: camera.pitch + k * 0.5,
        roll: camera.roll + k * 0.3,
        eye: camera.eye - k * 0.2,
      };
      fx = Math.max(fx, 0.45 + 0.55 * k);
    }
    // El fundido de la sala sigue hasta que ya se ve, y el corte al cogerte es seco
    if (time >= GRAB_AT - 0.1) fade = Math.max(fade, clamp((time - (GRAB_AT - 0.1)) / 0.1, 0, 1));
  } else if (time < BLACK_UNTIL) {
    fade = 1;
    fx = 1;
    camera = { u: U_STOP, eye: 0.3, yaw: 0, pitch: 0.3, roll: 0 };
  } else {
    // Boca abajo, los ojos en la luz de arriba, y arrastrada escalera abajo cada vez más deprisa
    const k = clamp((time - BLACK_UNTIL) / (DRAG_TO - BLACK_UNTIL), 0, 1);
    const u = U_STOP - DRAG_DISTANCE * k ** 1.5;
    // Cada escalón que pasa por debajo es un golpe en la cabeza
    const bump = Math.abs(Math.sin(((U_STOP - u) / RUN) * Math.PI)) * (0.02 + 0.035 * k);
    camera = {
      u,
      eye: 0.3 - bump,
      yaw: Math.sin(time * 6) * 0.025,
      pitch: 0.3 + bump * 2.5,
      roll: Math.sin(time * 9) * 0.04 * (0.4 + k) + 0.05,
    };
    fx = lerp(0.65, 0.3, k);
    fade = clamp((time - 20.2) / 1.25, 0, 1);
    if (time >= DRAG_TO) fade = 1;
  }
  return { scene: 'stairs', fade, fx, camera, shadow, tubes, exit };
}

/** Altura de la cámara sobre el suelo local de la escalera. */
export const cameraHeight = (u: number, eye: number): number => slope(u) + eye;

/** Un «H h MM min» sin idioma: las horas y los minutos van en el catálogo. */
export function playedTime(seconds: number): { hours: number; minutes: number } {
  const minutes = Math.round(seconds / 60);
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** El recuento de la partida, línea a línea, para las estadísticas de los créditos. */
export function endingStats(
  save: SaveData,
  run: number,
  elapsed: number,
  stations: number,
): string[] {
  const lore = new Set([...LORE, ...TRAIN_LORE].map((l) => l.id));
  const found = new Set(save.journal.filter((e) => lore.has(e.id)).map((e) => e.id)).size;
  const visited = Math.min(save.discoveredStations.length, stations);
  const { hours, minutes } = playedTime(save.stats.seconds + elapsed);
  return [
    t('ending.wakes', { count: run }),
    t('ending.time', { hours, minutes: String(minutes).padStart(2, '0') }),
    t('ending.caught', { count: save.stats.caught }),
    t('ending.trips', { count: save.travelledLinks.length }),
    t('ending.notes', { found, total: lore.size }),
    t('ending.stations', { visited, total: stations }),
  ];
}

export interface CreditCard {
  /** `title` va grande; las demás líneas, normales. */
  lines: string[];
  title?: string;
  /** Segundos en pantalla (sin contar el fundido de entrada y de salida). */
  seconds: number;
}

/** Los créditos, tarjeta a tarjeta: gracias, el recuento, quién hizo qué y el despertar. */
export function creditCards(stats: readonly string[]): CreditCard[] {
  return [
    { title: t('game.name'), lines: [t('credits.thanks')], seconds: 5.5 },
    { title: t('credits.statsTitle'), lines: [...stats], seconds: 11 },
    { lines: [t('credits.tech'), t('credits.audio'), t('credits.inspiration')], seconds: 9 },
    { lines: [t('credits.closing.0'), t('credits.closing.1'), t('credits.closing.2')], seconds: 7 },
  ];
}
