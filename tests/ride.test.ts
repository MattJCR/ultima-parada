import { describe, expect, it } from 'vitest';
import { RIDE, TRAINS } from '../src/core/tension';
import { legDistance, SCENERY_SPEED } from '../src/world/outside/plan';
import { rideFor, rideMotion, rideSway, ROUGHEST } from '../src/systems/ride';

const clocks = Array.from({ length: 4000 }, (_, i) => i * 0.013);

describe('trayectos suaves y bruscos', () => {
  it('el más brusco es el vaivén de siempre y ninguno lo supera', () => {
    for (const t of clocks) {
      const worst = rideSway(t, 1);
      expect(worst.roll).toBeCloseTo(Math.sin(t * 6.3) * 0.012 + Math.sin(t * 11.7) * 0.006, 10);
      expect(worst.bob).toBeCloseTo(Math.sin(t * 9.1) * 0.012, 10);
      for (const roughness of [0.15, 0.55, 0.9, 1]) {
        const sway = rideSway(t, roughness);
        expect(Math.abs(sway.roll)).toBeLessThanOrEqual(RIDE.sway.roll + 1e-12);
        expect(Math.abs(sway.bob)).toBeLessThanOrEqual(RIDE.sway.bob + 1e-12);
      }
    }
  });

  it('un tramo suave se mueve bastante menos que uno brusco', () => {
    const peak = (roughness: number): number =>
      Math.max(...clocks.map((t) => Math.abs(rideSway(t, roughness).roll)));
    expect(peak(0.2)).toBeLessThan(peak(1) * 0.35);
  });

  it('cada tramo sortea el suyo: determinista y con los tres tipos', () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 600; seed++) {
      const ride = rideFor(seed);
      expect(rideFor(seed)).toEqual(ride);
      expect(ride.roughness).toBeGreaterThan(0);
      expect(ride.roughness).toBeLessThanOrEqual(1);
      // Nunca arranca ni frena más de golpe que el más brusco
      expect(ride.speedUp).toBeGreaterThanOrEqual(ROUGHEST.speedUp);
      expect(ride.brake).toBeGreaterThanOrEqual(ROUGHEST.brake);
      expect(ride.brake).toBeLessThanOrEqual(TRAINS.brakeSeconds * 2);
      seen.add(RIDE.kinds.findIndex((k) => ride.roughness <= k.roughness[1]));
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });

  it('la distancia del tramo es la que se recorre de verdad, sea suave o brusco', () => {
    for (const ride of [ROUGHEST, rideFor(1), rideFor(2), rideFor(3)]) {
      const seconds = 40;
      const dt = 0.001;
      let meters = 0;
      for (let t = dt / 2; t < seconds; t += dt) {
        const speed =
          t < ride.speedUp
            ? rideMotion(t / ride.speedUp, ride.roughness)
            : t > seconds - ride.brake
              ? rideMotion((seconds - t) / ride.brake, ride.roughness)
              : 1;
        meters += speed * SCENERY_SPEED * dt;
      }
      expect(meters).toBeCloseTo(legDistance(seconds, ride), 0);
    }
  });
});
