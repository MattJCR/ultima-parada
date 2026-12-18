import type { TrainArrival } from './trains';
import { platformsOf, parsePlatform } from './trains';
import type { Network, StationId } from './types';

/**
 * La cabina del tren de mantenimiento (GDD: «en el Nivel -4 se desbloquea la cabina de un tren de
 * mantenimiento como recompensa tardía»). Está en la estación del puzle de cocheras y se abre con
 * la tarjeta que se gana allí: desde entonces, en cada run, se puede ir en él adonde ya se ha
 * estado de los dos niveles de abajo. Puro.
 */

/** Cuántos destinos caben en la pantalla. */
export const CAB_STOPS = 6;
/** Lo que dura el viaje (s). */
export const CAB_SECONDS = 35;

export interface CabStop {
  id: StationId;
  name: string;
}

/** La estación de cocheras: la del cuadro de mandos. */
export const cabStation = (net: Network): StationId | undefined =>
  net.keys.find((k) => k.room === 'depot_panel')?.station;

/** Adónde puede ir: las estaciones descubiertas del -4 y el -5, y siempre la llegada del -5. */
export function cabStops(net: Network, discovered: readonly string[]): CabStop[] {
  const from = cabStation(net);
  const known = new Set(discovered);
  return net.stations
    .filter(
      (s) => s.id !== from && (s.level === 4 || s.level === 5) && (known.has(s.id) || isLast(s)),
    )
    .sort((a, b) => Number(isLast(b)) - Number(isLast(a)) || b.level - a.level)
    .slice(0, CAB_STOPS)
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    .map((s) => ({ id: s.id, name: s.name }));
}

const isLast = (s: { level: number; anchor: boolean }): boolean => s.level === 5 && s.anchor;

/** El viaje en el tren de mantenimiento, como si fuera una llegada más (que solo coge quien lo pide). */
export function cabArrival(net: Network, to: StationId, time: number): TrainArrival {
  const station = cabStation(net) as StationId;
  const from = platformsOf(net, station)[0]!;
  const line = parsePlatform(platformsOf(net, to)[0]!).line;
  return {
    platform: from,
    line: parsePlatform(from).line,
    station,
    index: 1000,
    time,
    legs: [{ to, line, seconds: CAB_SECONDS, sign: 'real', fake: station }],
    cars: 1,
    long: false,
    redLight: true,
    service: true,
  };
}

/** La pantalla de la cabina: se elige un destino y arranca. */
export class CabSelector {
  readonly kind = 'cab';
  solved = false;
  chosen: StationId | null = null;

  constructor(readonly stops: readonly CabStop[]) {}

  press(t: number): 'ok' | 'none' {
    const stop = this.stops[t];
    if (!stop || this.solved) return 'none';
    this.chosen = stop.id;
    this.solved = true;
    return 'ok';
  }

  update(): void {}

  hint(): number | null {
    return null;
  }
}
