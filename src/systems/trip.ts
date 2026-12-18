import { TRAINS } from '../core/tension';
import { ROUGHEST, rideMotion, type Ride } from './ride';
import type { StationId } from '../gen/types';
import type { TrainArrival, TrainLeg } from '../gen/trains';

/**
 * Un viaje en vagón: tramos de 20–60 s entre paradas. En cada parada el tren frena, espera con
 * las puertas abiertas (se puede bajar) y, si la ruta sigue, arranca al siguiente tramo. En la
 * última parada (fin de línea) hay que bajar. Sin nada de 3D, para poder probarlo en Node.
 *
 * Mientras dura el viaje el reloj de la run está parado (lo hace quien lo usa con `RunManager.pause`).
 */

export type TripPhase = 'moving' | 'braking' | 'stopped';
export type TripEvent = 'braking' | 'stopped' | 'departed' | 'terminus';

export class Trip {
  /** Índice del tramo actual (0 = de donde se sube a la primera parada). */
  leg = 0;
  phase: TripPhase = 'moving';
  /** Segundos que lleva en la fase actual. */
  private t = 0;
  /** Segundos de reloj de viaje consumidos (para tests y depuración). */
  total = 0;

  constructor(
    readonly arrival: TrainArrival,
    /** Cómo se mueve cada tramo (`rideFor`). */
    private readonly rides: (leg: number) => Ride = () => ROUGHEST,
  ) {}

  /** Cómo se mueve el tramo en curso. */
  get ride(): Ride {
    return this.rides(this.leg);
  }

  get currentLeg(): TrainLeg {
    return this.arrival.legs[this.leg] as TrainLeg;
  }

  get isLastStop(): boolean {
    return this.leg === this.arrival.legs.length - 1;
  }

  /** Estación en la que está parado el tren, o `null` si va en marcha. */
  get stopStation(): StationId | null {
    return this.phase === 'stopped' ? this.currentLeg.to : null;
  }

  get doorsOpen(): boolean {
    return this.phase === 'stopped';
  }

  /** Velocidad aparente 0..1: sube al arrancar, baja al frenar y es 0 parado. */
  get motion(): number {
    if (this.phase === 'stopped') return 0;
    const { brake, speedUp, roughness } = this.ride;
    if (this.phase === 'braking') return 1 - rideMotion(this.t / brake, roughness);
    return rideMotion(this.t / speedUp, roughness);
  }

  private movingSeconds(): number {
    return Math.max(0, this.currentLeg.seconds - this.ride.brake);
  }

  /** Avanza el viaje. Devuelve un suceso cuando cambia de fase. */
  update(dt: number): TripEvent | null {
    this.t += dt;
    this.total += dt;
    if (this.phase === 'moving' && this.t >= this.movingSeconds()) {
      this.t = 0;
      this.phase = 'braking';
      return 'braking';
    }
    if (this.phase === 'braking' && this.t >= Math.min(this.ride.brake, this.currentLeg.seconds)) {
      this.t = 0;
      this.phase = 'stopped';
      return 'stopped';
    }
    if (this.phase === 'stopped' && this.t >= TRAINS.carDwellSeconds) {
      if (this.isLastStop) return 'terminus';
      this.leg++;
      this.t = 0;
      this.phase = 'moving';
      return 'departed';
    }
    return null;
  }
}
