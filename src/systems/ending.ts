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
 *   0 s    Se abre la salida: sonido de compuerta y puerta, la imagen se va a negro.
 *   1.2    Cambio a la escalera (a oscuras para quien mira). Se vuelve a ver.
 *   2.6    Subes, escalón a escalón. Los tubos empiezan a fallar uno tras otro.
 *   9.8    Detrás de ti, unos pasos que siguen los tuyos y se acercan.
 *   14.4   A mitad de la escalera, te paras. Los pasos de detrás no.
 *   15.0   Te giras: la Sombra, abajo, a contraluz, sube hacia ti a tirones.
 *   17.2   Llega a un brazo de ti. Un instante de quietud.
 *   17.85  Te atrapa: un tirón seco, sin enseñar la mano.
 *   18.25  Te echa hacia atrás: caes de espaldas sobre los escalones, sin cortes ni negros.
 *   19.95  Rodando despacio sobre ti mismo, boca abajo, con los ojos en la luz de arriba.
 *   20-28  Te arrastra escalera abajo, cada vez un poco más deprisa. La luz se encoge.
 *   28.15  Negro. La puerta de la sala se cierra; abajo, un tren.
 *   32.45  Créditos: gracias por jugar, el recuento de tu partida y el borrado.
 *
 * Todo lo que suena sale de esta lista (`ENDING_CUES`) y va atado a lo que se ve: cada golpe cae en
 * el fotograma del movimiento que lo hace. La figura de la Sombra no pone sonidos propios aquí.
 */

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
/** Cuándo se gira y cuándo termina de girarse. */
export const TURN_AT = 15;
export const TURNED_AT = 15.9;
/** Llega hasta ti; el tirón; y cuándo te echa hacia atrás. */
export const REACH_AT = 17.2;
export const GRIP_AT = 17.85;
export const SHOVE_AT = 18.25;
/** Das con la espalda en el escalón, quedas tendido, empiezas a rodar y te arrastra hasta el final. */
export const HIT_AT = SHOVE_AT + 0.95;
export const FALLEN_AT = SHOVE_AT + 1.1;
export const DRAG_FROM = SHOVE_AT + 1.7;
export const ROLLED_AT = DRAG_FROM + 2;
export const DRAG_TO = DRAG_FROM + 8.2;
/** Cuándo salen los créditos. */
export const ENDING_SECONDS = DRAG_TO + 4.3;
/** Desde cuándo se le dobla encima (el gesto de cogerte de `shadowFigure.ts`). */
export const CATCH_FROM = SHOVE_AT;
/** Cuánto te echa hacia arriba de la escalera (m), y hasta dónde te arrastra, bajo la puerta. */
const PUSH = 0.35;
const DRAG_END = -1.8;
/** A cuántos metros empieza ella, y a cuántos se queda de ti. */
const SHADOW_START = 5.6;
const SHADOW_END = 0.95;

export interface EndingCue {
  at: number;
  sound: SoundName;
  volume: number;
}

const smooth = (x: number): number => x * x * (3 - 2 * x);
const ramp = (time: number, from: number, seconds: number): number =>
  smooth(clamp((time - from) / seconds, 0, 1));

/** Dónde (u) estás mientras te arrastran: despacio al principio y un poco más deprisa al final. */
function dragged(time: number): number {
  const k = clamp((time - DRAG_FROM) / (DRAG_TO - DRAG_FROM), 0, 1);
  const s = 0.55 * smooth(k) + 0.45 * k;
  return lerp(U_STOP + PUSH, DRAG_END, s);
}

/** Cuándo (s) estás en `u` mientras te arrastran: el reloj de cada escalón que pasa por debajo. */
function whenDragged(u: number): number {
  let lo = DRAG_FROM;
  let hi = DRAG_TO;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (dragged(mid) > u) lo = mid;
    else hi = mid;
  }
  return hi;
}

const cues: EndingCue[] = [
  { at: 0.1, sound: 'gate-release', volume: 0.9 },
  { at: 0.7, sound: 'room-door-open', volume: 1 },
  { at: 1.6, sound: 'drone', volume: 0.4 },
];
// Los escalones: uno por zancada, justo cuando el pie toca (la cámara está más baja)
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
// El corazón, cada vez más seguido, hasta que te atrapan: ahí se corta
for (let at = 12.2; at < GRIP_AT - 0.2; at += lerp(0.95, 0.5, (at - 12.2) / (GRIP_AT - 12.2)))
  cues.push({ at, sound: 'heartbeat', volume: 0.5 });
cues.push(
  { at: 11.4, sound: 'whisper', volume: 0.25 },
  { at: 12.4, sound: 'power-down', volume: 0.4 },
  { at: 13.6, sound: 'power-down', volume: 0.5 },
  { at: TURN_AT + 0.35, sound: 'sting', volume: 0.55 },
  { at: TURN_AT + 0.6, sound: 'shadow-breath', volume: 0.7 },
  // Llega, y se queda un instante sobre ti: solo su respiración
  { at: REACH_AT + 0.25, sound: 'shadow-breath', volume: 0.8 },
  // El tirón: en el mismo fotograma en que la cámara cede, un golpe seco y la tela
  { at: GRIP_AT, sound: 'shadow-grab', volume: 0.9 },
  { at: GRIP_AT, sound: 'coat-rustle', volume: 0.6 },
  // Te echa hacia atrás; la espalda da contra el escalón justo cuando la cámara llega abajo
  { at: SHOVE_AT + 0.1, sound: 'coat-rustle', volume: 0.5 },
  { at: HIT_AT, sound: 'body-fall', volume: 0.9 },
  { at: HIT_AT + 0.35, sound: 'shadow-breath', volume: 0.5 },
);
// Te arrastra escalera abajo, despacio: un roce de ropa contra el hormigón cada vez que un escalón
// te pasa por debajo (cuando la cabeza baja más), y de vez en cuando unas uñas
const bumps = Math.floor((U_STOP + PUSH - DRAG_END) / RUN - 0.5);
for (let j = 0; j < bumps; j++) {
  const at = whenDragged(U_STOP + PUSH - (j + 0.5) * RUN);
  const pace = (at - DRAG_FROM) / (DRAG_TO - DRAG_FROM);
  cues.push({ at, sound: 'coat-rustle', volume: 0.22 + 0.2 * pace });
  if (j % 4 === 3) cues.push({ at, sound: 'knuckles', volume: 0.2 });
}
cues.push(
  { at: DRAG_FROM + 1.2, sound: 'shadow-breath', volume: 0.4 },
  { at: DRAG_TO - 1.5, sound: 'far-clank', volume: 0.5 },
  { at: DRAG_TO + 0.4, sound: 'room-door-close', volume: 0.9 },
  { at: DRAG_TO + 0.9, sound: 'gate-release', volume: 0.6 },
  { at: DRAG_TO + 2.2, sound: 'heartbeat', volume: 0.3 },
  { at: DRAG_TO + 3.1, sound: 'distant-train', volume: 0.5 },
);
export const ENDING_CUES: readonly EndingCue[] = cues.sort((a, b) => a.at - b.at);

/** Los sonidos que tocan al pasar de `before` a `after` segundos de final. */
export const endingCuesBetween = (before: number, after: number): EndingCue[] =>
  ENDING_CUES.filter((c) => c.at > before && c.at <= after);

/** Cuánta luz da un tubo que falla a tirones entre `from` y `to`, y se apaga para siempre. */
export function tubeLevel(time: number, from: number, to: number, seed: number): number {
  if (time < from) return 1;
  if (time >= to) return 0.03;
  const k = (time - from) / (to - from);
  const wave = Math.sin(time * 41 + seed) * Math.sin(time * 13.3 + seed * 2.1);
  return wave > 0.55 - k * 1.1 ? 0.12 : 1;
}

/** Cuándo falla cada tubo (de abajo arriba): el de abajo aguanta hasta que ya te llevan lejos. */
const TUBE_FAILS: readonly [from: number, to: number][] = [
  [DRAG_TO - 1.8, DRAG_TO - 0.2],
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

  if (time < SHOVE_AT) {
    // De pie: subiendo, parado, girándose a mirar y, por fin, el tirón
    const u = U_START + walked(Math.min(time, WALK_TO));
    const step = ((time - WALK_FROM) / STRIDE) % 1;
    const walking = time >= WALK_FROM && time < WALK_TO;
    const bob = walking ? Math.sin(step * Math.PI) * 0.03 : 0;
    const tired = clamp((time - 8) / 6, 0, 1);
    // Mirando la luz de arriba; cuanto más se acerca lo de atrás, más se le baja la cabeza
    let yaw = walking ? Math.sin(time * 0.9) * 0.03 : 0;
    let pitch = 0.1 + 0.04 * tired - (walking ? 0 : 0.05);
    let roll = walking ? Math.sin(step * Math.PI * 2) * 0.012 : Math.sin(time * 23) * 0.004 * tired;
    if (time >= TURN_AT) {
      // Primero un vistazo corto por encima del hombro, una pausa, y el giro entero
      const d = time - TURN_AT;
      yaw =
        d < 0.28
          ? smooth(d / 0.28) * 0.55
          : d < 0.6
            ? 0.55
            : lerp(0.55, Math.PI, smooth((d - 0.6) / (TURNED_AT - TURN_AT - 0.6)));
      pitch = lerp(pitch, -0.32, ramp(time, TURN_AT, 0.9));
      // Paralizado ante ella: apenas respira, y todo el cuerpo tiembla un poco
      roll = Math.sin(time * 17) * 0.006 * ramp(time, TURNED_AT, 0.5);
    }
    // El tirón: no se ve la mano, solo se nota. La cabeza se echa atrás de golpe, el cuerpo se
    // tuerce y las rodillas ceden un instante
    const tug =
      time >= GRIP_AT ? clamp((time - GRIP_AT) / 0.05, 0, 1) * Math.exp(-(time - GRIP_AT) * 7) : 0;
    if (time >= TURNED_AT) {
      yaw = Math.PI - 0.12 * tug;
      pitch = -0.32 + 0.16 * tug;
      roll += 0.13 * tug;
    }
    camera = { u, eye: STANDING_EYE - 0.04 * tired + bob - 0.06 * tug, yaw, pitch, roll };
    fx = 0.12 * clamp((time - 11) / 3, 0, 1);
    const catching = time >= CATCH_FROM ? time - CATCH_FROM : null;
    if (time >= TURN_AT + 0.2) {
      // Sube a tirones, doce veces por segundo como mucho: se queda quieta y de pronto está más cerca
      const k = clamp((time - TURNED_AT) / (REACH_AT - TURNED_AT), 0, 1);
      const distance = lerp(SHADOW_START, SHADOW_END, (Math.floor(k * 12) / 12) ** 1.3);
      shadow = { u: u - distance, catching, walking: k < 1 };
      fx = 0.18 + 0.3 * k;
    }
    // Con el tirón, un golpe de estática y un parpadeo oscuro, cortos
    if (time >= GRIP_AT) fx = 0.5 + 0.35 * tug;
    fade = Math.max(fade, 0.3 * Math.exp(-(((time - GRIP_AT - 0.04) / 0.06) ** 2)));
  } else {
    // Te echa hacia atrás: de espaldas sobre los escalones, ojos en su cara que se te viene encima;
    // y luego, rodando sobre ti mismo hasta quedar boca abajo con los ojos en la luz
    const shove = ramp(time, SHOVE_AT, 1.1);
    const roll = ramp(time, DRAG_FROM, ROLLED_AT - DRAG_FROM);
    const u = time < DRAG_FROM ? U_STOP + PUSH * shove : dragged(time);
    const speed = clamp((time - DRAG_FROM) / (DRAG_TO - DRAG_FROM), 0, 1);
    // Cada escalón que pasa por debajo es un golpe suave en la cabeza
    const bump =
      time >= DRAG_FROM
        ? Math.sin(((U_STOP + PUSH - u) / RUN) * Math.PI) ** 2 * (0.006 + 0.014 * speed)
        : 0;
    // Al caer, el golpe contra el escalón: un instante de rebote
    const hit = Math.exp(-(((time - HIT_AT) / 0.12) ** 2));
    camera = {
      u,
      eye: lerp(lerp(STANDING_EYE - 0.04, 0.42, shove ** 1.4), 0.3, roll) - bump - 0.05 * hit,
      yaw: Math.PI * (1 - roll),
      pitch: lerp(lerp(-0.32, 1.02, shove), 0.42, roll) + bump * 1.2 + 0.05 * hit,
      roll:
        0.2 * Math.sin(shove * Math.PI) * (1 - roll) +
        0.09 * Math.sin(roll * Math.PI) +
        Math.sin(time * 1.9) * 0.02 * roll * (0.4 + speed),
    };
    fx = lerp(0.5, 0.26, ramp(time, FALLEN_AT, 3)) + 0.1 * hit;
    // Ella, abajo, doblada sobre ti; después te sigue a un paso, fuera de cuadro
    const u0 = Math.min(U_STOP - SHADOW_END, u - SHADOW_END);
    shadow = { u: u0, catching: time - CATCH_FROM, walking: false };
    // El golpe contra el escalón apaga un instante la imagen, y al final todo se va a negro
    fade = Math.max(
      0.5 * Math.exp(-(((time - HIT_AT) / 0.09) ** 2)),
      clamp((time - (DRAG_TO - 1.3)) / 1.3, 0, 1),
    );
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
