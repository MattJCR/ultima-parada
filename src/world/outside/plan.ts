import { Random } from '../../core/prng';
import { ROUGHEST, type Ride } from '../../systems/ride';

/**
 * Qué se ve por las ventanas durante un viaje, sin nada de 3D: el recorrido se corta en segmentos
 * de 16 m y los segmentos se agrupan en *tramos* coherentes. Además, cuánto se recorre en cada
 * tramo de viaje, para que la estación de llegada esté justo delante cuando el tren para.
 */

/** Metros de un segmento. */
export const SEG_M = 16;
/** Velocidad aparente del exterior a toda marcha (m/s). */
export const SCENERY_SPEED = 21;
/** Media longitud de una estación vista desde el tren (m). */
export const STATION_HALF = 40;

export type StretchKind = 'lit' | 'dark' | 'works' | 'columns' | 'ghost' | 'crossing';

export interface Stretch {
  kind: StretchKind;
  /** Índice del primer segmento del tramo y cuántos segmentos ocupa. */
  start: number;
  parts: number;
  seed: number;
}

/** Largo de cada tipo de tramo, en segmentos (mínimo y máximo). */
export const STRETCH_PARTS: Record<StretchKind, readonly [number, number]> = {
  lit: [3, 6],
  dark: [4, 10],
  works: [2, 3],
  columns: [3, 5],
  ghost: [4, 5],
  crossing: [3, 4],
};

const KINDS: readonly StretchKind[] = ['lit', 'dark', 'works', 'columns', 'ghost', 'crossing'];

/**
 * El orden de los tramos, determinista por semilla. Se sale de la estación con luz, un tren que
 * cruza es raro y va seguido de oscuridad, y los tramos llamativos no se repiten.
 */
export function planStretches(seed: number): (segment: number) => Stretch {
  const rng = new Random(seed);
  const list: Stretch[] = [];
  const grow = (): void => {
    const prev = list[list.length - 1];
    let kind: StretchKind;
    if (!prev) kind = 'lit';
    else if (prev.kind === 'crossing') kind = 'dark';
    else {
      const no = (k: StretchKind, w: number): number => (prev.kind === k ? 0 : w);
      kind = rng.weighted<StretchKind>(KINDS, [
        no('lit', 5),
        no('dark', 6.5),
        no('works', 1.6),
        no('columns', 2.2),
        no('ghost', 1),
        1.1,
      ]);
    }
    const [lo, hi] = STRETCH_PARTS[kind];
    list.push({
      kind,
      start: prev ? prev.start + prev.parts : 0,
      parts: prev ? rng.int(lo, hi) : lo,
      seed: rng.int(1, 2 ** 30),
    });
  };
  return (segment) => {
    const want = Math.max(0, segment); // antes del primer tramo, como el primero
    for (;;) {
      const last = list[list.length - 1];
      if (last && last.start + last.parts > want) break;
      grow();
    }
    for (let i = list.length - 1; i >= 0; i--)
      if ((list[i] as Stretch).start <= want) return list[i] as Stretch;
    return list[0] as Stretch;
  };
}

/**
 * Metros que se ven pasar en un tramo de viaje de `seconds` s: arrancada, crucero y frenada (la
 * misma curva de velocidad que `Trip.motion`).
 */
export function legDistance(
  seconds: number,
  ride: Pick<Ride, 'speedUp' | 'brake'> = ROUGHEST,
): number {
  const brake = Math.min(ride.brake, seconds);
  const moving = Math.max(0, seconds - ride.brake);
  const up = Math.min(ride.speedUp, moving);
  // Arrancada (de media, a mitad de velocidad), crucero y frenada
  const accelerating = up / 2;
  return SCENERY_SPEED * (accelerating + (moving - up) + brake / 2);
}

/** Segmentos [primero, último] que ocupa una estación parada a `at` metros. */
export function stationSegments(at: number): [number, number] {
  return [Math.floor((at - STATION_HALF) / SEG_M), Math.floor((at + STATION_HALF) / SEG_M)];
}
