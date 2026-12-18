/**
 * El reloj de pulsera (GDD, «Interfaz»: opcional, consultable con una tecla, «muestra la hora de
 * forma imprecisa, sin segundos»). El protagonista despierta a la una: el último tren salió a las
 * 00:42. La run dura una hora, así que la aguja larga da una vuelta y, al volver arriba, se acabó.
 * Puro: la esfera la dibuja `ui/watchFace.ts`.
 */

/** Hora a la que empieza cada run. */
export const WATCH_START_HOUR = 1;
/** El cristal está rajado: solo se distingue de cinco en cinco minutos. */
export const WATCH_STEP_MINUTES = 5;

export interface WatchTime {
  hour: number;
  minute: number;
}

/** Lo que marca el reloj tras `elapsed` segundos de reloj de run. */
export function watchTime(elapsed: number): WatchTime {
  const exact = Math.max(0, elapsed) / 60;
  const minutes = Math.floor(exact / WATCH_STEP_MINUTES) * WATCH_STEP_MINUTES;
  return { hour: (WATCH_START_HOUR + Math.floor(minutes / 60)) % 12, minute: minutes % 60 };
}
