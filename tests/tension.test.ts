import { describe, expect, it } from 'vitest';
import {
  RUN_DURATION,
  TRAINS,
  ambientAt,
  ambientFromTension,
  computeTension,
} from '../src/core/tension';

describe('tensión', () => {
  it('empieza en 0 en el nivel -1 y crece con el reloj', () => {
    expect(computeTension(0, 1)).toBe(0);
    expect(computeTension(600, 1)).toBeLessThan(computeTension(1200, 1));
  });

  it('la profundidad aporta un 30 % como máximo', () => {
    expect(computeTension(0, 5)).toBeCloseTo(0.3);
    expect(computeTension(RUN_DURATION, 5)).toBe(1);
  });

  it('se mantiene en [0, 1] aunque el reloj o el nivel se salgan de rango', () => {
    expect(computeTension(99999, 99)).toBe(1);
    expect(computeTension(-5, -3)).toBe(0);
  });
});

describe('ambiente', () => {
  it('niebla de 20 m a 4 m (GDD)', () => {
    expect(ambientFromTension(0).fogDistance).toBe(20);
    expect(ambientFromTension(1).fogDistance).toBe(4);
  });

  it('la linterna falla a partir de tensión 0,6', () => {
    expect(ambientFromTension(0.59).flashlightUnstable).toBe(false);
    expect(ambientFromTension(0.6).flashlightUnstable).toBe(true);
  });
});

describe('luz y niebla por fase', () => {
  it('en el -1 cada fase tiene los valores de la tabla del GDD', () => {
    const [calm, uneasy, decay, collapse, end] = TRAINS.phaseStarts;
    const middle = (a: number, b: number) => ambientAt((a + b) / 2, 1);
    expect(middle(calm, uneasy)).toMatchObject({ light: 1, fogDistance: 20 });
    expect(middle(uneasy, decay)).toMatchObject({ light: 0.75, fogDistance: 15 });
    expect(middle(decay, collapse)).toMatchObject({ light: 0.45, fogDistance: 11 });
    expect(middle(collapse, end)).toMatchObject({ light: 0.2, fogDistance: 8 });
    expect(ambientAt(RUN_DURATION, 1)).toMatchObject({ light: 0.05, fogDistance: 4 });
  });

  it('nunca aclara con el tiempo, y más abajo está más oscuro', () => {
    let before = ambientAt(0, 1);
    for (let t = 5; t <= RUN_DURATION + 60; t += 5) {
      const now = ambientAt(t, 1);
      expect(now.light).toBeLessThanOrEqual(before.light);
      expect(now.fogDistance).toBeLessThanOrEqual(before.fogDistance);
      expect(ambientAt(t, 5).light).toBeLessThanOrEqual(now.light);
      expect(ambientAt(t, 5).fogDistance).toBeLessThanOrEqual(now.fogDistance);
      before = now;
    }
  });
});
