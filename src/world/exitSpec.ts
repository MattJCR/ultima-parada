/**
 * La escalera de la salida (el final del juego, `systems/ending.ts`). Solo medidas, sin Three.js:
 * las comparten la escena (`exitStairs.ts`) y la cinemática, que cuenta la altura de los ojos.
 *
 * Eje `u`: metros a lo largo de la escalera. `u = 0` es el pie del primer escalón; el rellano de
 * abajo (donde está la puerta de la sala) queda en `u < 0` y el de arriba, tras el último escalón.
 */

export const STEPS = 38;
/** Altura y fondo de un escalón (m). */
export const RISE = 0.17;
export const RUN = 0.32;
/** Ancho libre de la escalera (m): paredes en `x = ±WIDTH / 2`. */
export const WIDTH = 2.4;
/** Largo de la rampa de escalones y alto que salva. */
export const LENGTH = STEPS * RUN;
export const HEIGHT = STEPS * RISE;
/** Rellano de abajo (con la puerta de la sala) y de arriba (con la salida). */
export const LANDING_BELOW = 3.2;
export const LANDING_ABOVE = 3;
/** Holgura entre el suelo y el techo. */
export const HEADROOM = 2.55;
/** A qué altura (m) de las paredes llega el alicatado. */
export const WAINSCOT = 1.15;
/** La puerta de la sala, al fondo del rellano de abajo. */
export const DOOR = { width: 1.4, height: 2.3 };
/** Dónde (u) cuelga cada tubo, de abajo arriba. */
export const TUBES: readonly number[] = [2.1, 5.6, 9.1];
/** La abertura de arriba, y lo que se ve por ella. */
export const EXIT = { width: 1.9, height: 2.5 };

/**
 * Altura (m) del suelo bajo `u`, en la línea que pasa por la mitad de los escalones (la que sigue la
 * cámara, para que no suba a saltos) y escalonada (la que pisa la Sombra).
 */
export function slope(u: number): number {
  if (u <= 0) return 0;
  if (u >= LENGTH) return HEIGHT;
  return Math.min(HEIGHT, (u / RUN + 0.5) * RISE);
}

export function stairY(u: number): number {
  if (u < 0) return 0;
  return Math.min(STEPS, Math.floor(u / RUN) + 1) * RISE;
}
