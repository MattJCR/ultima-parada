import { RIDE } from '../core/tension';
import { Random } from '../core/prng';

/**
 * Cómo se mueve un tramo de viaje: unos van finos y otros a trompicones. Sin nada de 3D.
 */
export interface Ride {
  /** 0..1; 1 es lo más brusco que hay. */
  roughness: number;
  /** Segundos en coger velocidad y en frenar. */
  speedUp: number;
  brake: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function rideOf(roughness: number): Ride {
  return {
    roughness,
    speedUp: lerp(RIDE.speedUp[0], RIDE.speedUp[1], roughness),
    brake: lerp(RIDE.brake[0], RIDE.brake[1], roughness),
  };
}

/** El tramo más brusco posible. */
export const ROUGHEST: Ride = rideOf(1);

/** El movimiento de un tramo, a partir de su semilla. */
export function rideFor(seed: number): Ride {
  const rng = new Random(seed);
  const kind = rng.weighted(
    RIDE.kinds,
    RIDE.kinds.map((k) => k.weight),
  );
  return rideOf(rng.range(kind.roughness[0], kind.roughness[1]));
}

/**
 * Velocidad 0..1 a lo largo de una arrancada (`t` de 0 a 1). Cuanto más suave el tramo, más redondos
 * el principio y el final; la media es siempre la mitad, así que se recorre lo mismo.
 */
export function rideMotion(t: number, roughness: number): number {
  const x = Math.min(1, Math.max(0, t));
  return lerp(x * x * (3 - 2 * x), x, roughness);
}

/**
 * Vaivén de la cámara a toda marcha, en el instante `clock` (s): giro (rad) y bote (m). Un tramo
 * brusco traquetea; uno suave solo se mece despacio.
 */
export function rideSway(clock: number, roughness: number): { roll: number; bob: number } {
  const { roll, bob } = RIDE.sway;
  const rattle = Math.min(1, Math.max(0, (roughness - 0.2) / 0.8));
  const jolt = (Math.sin(clock * 6.3) * 2 + Math.sin(clock * 11.7)) / 3;
  return {
    roll: roughness * roll * lerp(Math.sin(clock * 1.7), jolt, rattle),
    bob: roughness * bob * lerp(Math.sin(clock * 2.2), Math.sin(clock * 9.1), rattle),
  };
}
