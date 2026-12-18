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
 *   17.2   Llega, y levanta un brazo.
 *   17.75  Te agarra del hombro. Un estremecimiento; miras la mano, larga y negra, cerrada sobre ti.
 *   18.8   Alzas los ojos a su cara.
 *   19.3   Te empuja hacia atrás. Caes de espaldas sobre los escalones, sin cortes ni negros.
 *   21.0   Rodando despacio sobre ti mismo, boca abajo, con los ojos en la luz de arriba.
 *   21-29  Te arrastra escalera abajo, cada vez un poco más deprisa. La luz se encoge.
 *   29.2   Negro. La puerta de la sala se cierra; abajo, un tren.
 *   33.5   Créditos: gracias por jugar, el recuento de tu partida y el borrado.
 */
export const ENDING_SECONDS = 33.5;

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
/** Llega hasta ti y levanta el brazo; la mano cae sobre tu hombro; miras la mano; miras su cara. */
export const REACH_AT = 17.2;
export const GRIP_AT = 17.75;
export const LOOK_DOWN_AT = 18;
export const LOOK_UP_AT = 18.8;
/** El empujón, cuándo das con la espalda en los escalones y cuándo empieza a arrastrarte. */
export const SHOVE_AT = 19.3;
export const FALLEN_AT = 20.4;
export const DRAG_FROM = 21;
export const ROLLED_AT = 23;
export const DRAG_TO = 29.2;
/** Desde cuándo se le dobla encima (el gesto de cogerte de `shadowFigure.ts`). */
export const CATCH_FROM = SHOVE_AT;
/** Cuánto te empuja hacia arriba de la escalera (m), y hasta dónde te arrastra, bajo la puerta. */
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
for (const at of [
  12.2, 13.1, 13.9, 14.6, 15.2, 15.7, 16.15, 16.55, 16.9, 17.2, 17.55, 17.9, 18.3, 18.75,
])
  cues.push({ at, sound: 'heartbeat', volume: 0.5 });
cues.push(
  { at: 11.4, sound: 'whisper', volume: 0.25 },
  { at: 12.4, sound: 'power-down', volume: 0.4 },
  { at: 13.6, sound: 'power-down', volume: 0.5 },
  { at: 15.35, sound: 'sting', volume: 0.55 },
  { at: 15.6, sound: 'shadow-breath', volume: 0.7 },
  // La mano se cierra sobre el hombro: tela, huesos y un golpe sordo
  { at: REACH_AT + 0.2, sound: 'coat-rustle', volume: 0.5 },
  { at: GRIP_AT, sound: 'knuckles', volume: 0.85 },
  { at: GRIP_AT + 0.04, sound: 'shadow-grab', volume: 0.8 },
  { at: 18.4, sound: 'shadow-breath', volume: 0.8 },
  // El empujón, la caída de espaldas y el golpe contra el escalón
  { at: SHOVE_AT, sound: 'shadow-grab', volume: 0.9 },
  { at: SHOVE_AT + 0.45, sound: 'coat-rustle', volume: 0.6 },
  { at: SHOVE_AT + 0.85, sound: 'body-fall', volume: 0.9 },
);
// Te arrastra escalera abajo, despacio: ropa contra el hormigón y las uñas, de escalón en escalón
for (let k = 0; k < 14; k++) {
  cues.push({ at: 20.6 + k * 0.58, sound: 'coat-rustle', volume: 0.38 });
  if (k % 2 === 1) cues.push({ at: 20.75 + k * 0.58, sound: 'knuckles', volume: 0.25 });
}
cues.push(
  { at: 22.4, sound: 'shadow-breath', volume: 0.45 },
  { at: 27.2, sound: 'far-clank', volume: 0.5 },
  { at: 29.6, sound: 'room-door-close', volume: 0.9 },
  { at: 30.1, sound: 'gate-release', volume: 0.6 },
  { at: 31.4, sound: 'heartbeat', volume: 0.3 },
  { at: 32.3, sound: 'distant-train', volume: 0.5 },
);
export const ENDING_CUES: readonly EndingCue[] = cues.sort((a, b) => a.at - b.at);

/** Los sonidos que tocan al pasar de `before` a `after` segundos de final. */
export const endingCuesBetween = (before: number, after: number): EndingCue[] =>
  ENDING_CUES.filter((c) => c.at > before && c.at <= after);

const smooth = (x: number): number => x * x * (3 - 2 * x);
const ramp = (time: number, from: number, seconds: number): number =>
  smooth(clamp((time - from) / seconds, 0, 1));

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
  [27.4, 29],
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
  /** Cuánto manda su mano sobre tu hombro (0 = no te toca, 1 = te agarra). */
  grip: number;
  /** Luz de los tubos, de abajo arriba, y brillo de la abertura de arriba. */
  tubes: readonly [number, number, number];
  exit: number;
}

/** Cuánto avanza el jugador (m desde `U_START`) a las `time` s: un escalón por zancada, suave. */
function walked(time: number): number {
  const k = clamp((time - WALK_FROM) / STRIDE, 0, WALKED);
  return (Math.floor(k) + smooth(k % 1)) * RUN;
}

/** Dónde (u) estás mientras te arrastran: despacio al principio y un poco más deprisa al final. */
function dragged(time: number): number {
  const k = clamp((time - DRAG_FROM) / (DRAG_TO - DRAG_FROM), 0, 1);
  const s = 0.55 * smooth(k) + 0.45 * k;
  return lerp(U_STOP + PUSH, DRAG_END, s);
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
      grip: 0,
      tubes,
      exit,
    };
  }

  let fade = 1 - clamp((time - 1.4) / 1.6, 0, 1);
  let fx = 0;
  let shadow: EndingFrame['shadow'] = null;
  let camera: NonNullable<EndingFrame['camera']>;
  let grip = 0;

  if (time < SHOVE_AT) {
    // De pie: subiendo, parado, girándose a mirar y, por fin, con su mano en el hombro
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
    // Su mano en el hombro: un tirón de todo el cuerpo y, poco a poco, giras la cabeza a mirarla.
    // Luego, los ojos otra vez a su cara
    const jolt = time >= GRIP_AT ? Math.exp(-(time - GRIP_AT) * 7) : 0;
    const down = ramp(time, LOOK_DOWN_AT, 0.75) * (1 - ramp(time, LOOK_UP_AT, 0.55));
    const up = ramp(time, LOOK_UP_AT, 0.55);
    if (time >= TURNED_AT) {
      yaw = Math.PI - 0.75 * down - 0.05 * jolt;
      pitch = -0.32 - 0.3 * down + 0.5 * up - 0.1 * jolt;
      roll += 0.11 * jolt + 0.04 * down * Math.sin(time * 9);
    }
    camera = {
      u,
      eye: STANDING_EYE - 0.04 * tired + bob - 0.05 * jolt - 0.06 * down,
      yaw,
      pitch,
      roll,
    };
    fx = 0.12 * clamp((time - 11) / 3, 0, 1);
    const catching = time >= CATCH_FROM ? time - CATCH_FROM : null;
    if (time >= TURN_AT + 0.2) {
      // Sube a tirones, doce veces por segundo como mucho: se queda quieta y de pronto está más cerca
      const k = clamp((time - TURNED_AT) / (REACH_AT - TURNED_AT), 0, 1);
      const distance = lerp(SHADOW_START, SHADOW_END, (Math.floor(k * 12) / 12) ** 1.3);
      shadow = { u: u - distance, catching, walking: k < 1 };
      fx = 0.18 + 0.3 * k;
    }
    // La mano sube hacia el hombro, lo agarra y no lo suelta hasta el empujón
    grip = ramp(time, REACH_AT, GRIP_AT - REACH_AT + 0.1);
    if (time >= GRIP_AT) fx = 0.22 + 0.5 * jolt + 0.1 * down + 0.3 * up;
    // Un golpe de oscuridad al cerrar la mano, corto
    fade = Math.max(fade, 0.35 * Math.exp(-(((time - GRIP_AT - 0.03) / 0.07) ** 2)));
  } else {
    // El empujón: de espaldas sobre los escalones, ojos en su cara que se te viene encima; y luego,
    // rodando sobre ti mismo hasta quedar boca abajo con los ojos en la luz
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
    const hit = Math.exp(-(((time - SHOVE_AT - 0.85) / 0.12) ** 2));
    camera = {
      u,
      eye: lerp(lerp(STANDING_EYE - 0.1, 0.42, shove ** 1.4), 0.3, roll) - bump - 0.05 * hit,
      yaw: Math.PI * (1 - roll),
      pitch: lerp(lerp(0.18, 1.02, shove), 0.42, roll) + bump * 1.2 + 0.05 * hit,
      roll:
        0.2 * Math.sin(shove * Math.PI) * (1 - roll) +
        0.09 * Math.sin(roll * Math.PI) +
        Math.sin(time * 1.9) * 0.02 * roll * (0.4 + speed),
    };
    fx = lerp(0.5, 0.26, ramp(time, FALLEN_AT, 3)) + 0.1 * hit;
    // Ella, abajo, doblada sobre ti; después te sigue a un paso, fuera de cuadro
    const u0 = Math.min(U_STOP - SHADOW_END, u - SHADOW_END);
    shadow = { u: u0, catching: time - CATCH_FROM, walking: false };
    // La mano te suelta mientras caes: el brazo se estira cuanto da y se queda atrás
    grip = 1 - ramp(time, SHOVE_AT + 0.1, 0.75);
    // El golpe contra el escalón apaga un instante la imagen, y al final todo se va a negro
    fade = Math.max(
      0.5 * Math.exp(-(((time - SHOVE_AT - 0.85) / 0.09) ** 2)),
      clamp((time - (DRAG_TO - 1.3)) / 1.3, 0, 1),
    );
    if (time >= DRAG_TO) fade = 1;
  }
  return { scene: 'stairs', fade, fx, camera, shadow, grip, tubes, exit };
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
