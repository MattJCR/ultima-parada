import { describe, expect, it } from 'vitest';
import { trainLevel, type TrainHear } from '../src/audio/mix';

const steps = Array.from({ length: 101 }, (_, i) => i / 100);

describe('sonido del tren en el andén', () => {
  it('entra desde el silencio y crece sin saltos al acercarse', () => {
    expect(trainLevel('approaching', 0).gain).toBe(0);
    expect(trainLevel('approaching', 0).clackVol).toBe(0);
    let prev = 0;
    for (const p of steps) {
      const g = trainLevel('approaching', p).gain;
      expect(g).toBeGreaterThanOrEqual(prev);
      prev = g;
    }
  });

  it('pasa de un estado al siguiente sin escalones de volumen', () => {
    const seams: [TrainHear, TrainHear][] = [
      ['approaching', 'arriving'],
      ['arriving', 'dwelling'],
      ['dwelling', 'departing'],
    ];
    for (const [a, b] of seams) expect(trainLevel(a, 1).gain).toBeCloseTo(trainLevel(b, 0).gain, 2);
    for (const hear of ['approaching', 'arriving', 'departing'] as const)
      for (let i = 1; i < steps.length; i++) {
        const jump = trainLevel(hear, steps[i]!).gain - trainLevel(hear, steps[i - 1]!).gain;
        expect(Math.abs(jump), `${hear} ${steps[i]}`).toBeLessThan(0.05);
      }
  });

  it('al irse crece al arrancar y ya se va apagando antes de desaparecer', () => {
    const peak = Math.max(...steps.map((p) => trainLevel('departing', p).gain));
    expect(peak).toBeGreaterThan(0.75);
    expect(trainLevel('departing', 1).gain).toBeLessThan(peak * 0.55);
    expect(trainLevel('departing', 1).cutoff).toBeLessThan(400);
  });
});
