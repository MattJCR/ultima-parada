import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { runSeed } from '../src/core/prng';
import { TRAINS } from '../src/core/tension';
import { planArrivals, platformsOf, type TrainArrival } from '../src/gen/trains';
import { Trip, type TripEvent } from '../src/systems/trip';

const arrivalWith = (legs: number): TrainArrival => {
  const net = generateWorld(42).network;
  for (const s of net.stations) {
    for (const p of platformsOf(net, s.id)) {
      const a = planArrivals(net, runSeed(42, 1), p).find((x) => x.legs.length === legs);
      if (a) return a;
    }
  }
  throw new Error('sin ruta de ese tamaño');
};

/** Avanza el viaje en pasos de 0,1 s y anota cuándo ocurre cada suceso. */
function run(trip: Trip, until: (e: TripEvent) => boolean): { e: TripEvent; at: number }[] {
  const log: { e: TripEvent; at: number }[] = [];
  for (let i = 0; i < 100_000; i++) {
    const e = trip.update(0.1);
    if (e) {
      log.push({ e, at: trip.total });
      if (until(e)) break;
    }
  }
  return log;
}

describe('viaje en vagón', () => {
  it('empieza en marcha y con las puertas cerradas', () => {
    const t = new Trip(arrivalWith(1));
    expect(t.phase).toBe('moving');
    expect(t.doorsOpen).toBe(false);
    expect(t.stopStation).toBeNull();
    expect(t.leg).toBe(0);
  });

  it('un tramo dura lo que dice la ruta, frena, para y avisa del fin de línea', () => {
    const a = arrivalWith(1);
    const trip = new Trip(a);
    const log = run(trip, (e) => e === 'terminus');
    expect(log.map((l) => l.e)).toEqual(['braking', 'stopped', 'terminus']);
    const leg = a.legs[0]!;
    expect(log[0]!.at).toBeCloseTo(leg.seconds - TRAINS.brakeSeconds, 0); // empieza a frenar
    expect(log[1]!.at).toBeCloseTo(leg.seconds, 0); // el tramo entero dura sus 20–60 s
    expect(log[2]!.at).toBeCloseTo(leg.seconds + TRAINS.carDwellSeconds, 0);
    expect(trip.stopStation).toBe(leg.to);
  });

  it('una ruta de varias paradas pasa por todas, en orden, y termina en la última', () => {
    const a = arrivalWith(3);
    const trip = new Trip(a);
    const stops: string[] = [];
    const log = run(trip, (e) => {
      if (e === 'stopped') stops.push(trip.stopStation!);
      return e === 'terminus';
    });
    expect(stops).toEqual(a.legs.map((l) => l.to));
    expect(log.filter((l) => l.e === 'departed')).toHaveLength(2);
    const expected =
      a.legs.reduce((s, l) => s + l.seconds, 0) + a.legs.length * TRAINS.carDwellSeconds;
    expect(trip.total).toBeCloseTo(expected, 0);
    expect(trip.isLastStop).toBe(true);
  });

  it('las puertas solo están abiertas con el tren parado, y la velocidad aparente lo refleja', () => {
    const trip = new Trip(arrivalWith(2));
    let sawOpen = false;
    let sawFast = false;
    for (let i = 0; i < 20_000; i++) {
      const e = trip.update(0.1);
      expect(trip.doorsOpen).toBe(trip.phase === 'stopped');
      expect(trip.motion).toBeGreaterThanOrEqual(0);
      expect(trip.motion).toBeLessThanOrEqual(1);
      if (trip.phase === 'stopped') {
        sawOpen = true;
        expect(trip.motion).toBe(0);
      }
      if (trip.motion > 0.99) sawFast = true;
      if (e === 'terminus') break;
    }
    expect(sawOpen).toBe(true);
    expect(sawFast).toBe(true);
  });
});
