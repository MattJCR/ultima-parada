import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/prng';
import { composeCarAnnouncement, langOf } from '../src/gen/announcements';
import { STYLE_IDS } from '../src/gen/styles';
import { PASSENGER_EVENTS, planCarEvents } from '../src/systems/carEvents';

describe('sucesos del vagón', () => {
  it('son los mismos con la misma semilla, en orden y dentro del tramo', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const a = planCarEvents(seed, 1, 40, seed % 5);
      expect(a).toEqual(planCarEvents(seed, 1, 40, seed % 5));
      for (const e of a) {
        expect(e.at).toBeGreaterThanOrEqual(4);
        expect(e.at).toBeLessThanOrEqual(40);
      }
      expect(a.map((e) => e.at)).toEqual([...a.map((e) => e.at)].sort((x, y) => x - y));
      expect(a.filter((e) => e.kind === 'strange' || e.kind === 'service').length).toBeLessThan(2);
    }
  });

  it('pasan más cosas raras con la fase', () => {
    const count = (phase: number, kind: string) => {
      let n = 0;
      for (let seed = 1; seed <= 600; seed++)
        n += planCarEvents(seed, 0, 40, phase).filter((e) => e.kind === kind).length;
      return n;
    };
    for (const kind of ['strange', 'flicker', 'knock'])
      expect(count(4, kind)).toBeGreaterThan(count(0, kind));
  });

  it('rastros de pasajeros: como mucho uno por tramo, de los cuatro, y más con la fase', () => {
    const seen = new Set<string>();
    const count = [0, 0, 0, 0, 0];
    for (let phase = 0; phase < 5; phase++)
      for (let seed = 1; seed <= 800; seed++) {
        const traces = planCarEvents(seed, 0, 40, phase).filter((e) =>
          (PASSENGER_EVENTS as readonly string[]).includes(e.kind),
        );
        expect(traces.length).toBeLessThan(2);
        for (const t of traces) {
          seen.add(t.kind);
          // Con tiempo de verlo antes de frenar
          expect(t.at).toBeLessThanOrEqual(34);
          count[phase]!++;
        }
      }
    expect(seen.size).toBe(PASSENGER_EVENTS.length);
    expect(count[4]).toBeGreaterThan(count[0]! * 3);
  });

  it('la megafonía de dentro habla el idioma de la línea y dice la parada', () => {
    for (const style of STYLE_IDS) {
      const next = composeCarAnnouncement(
        { style, phase: 0, next: 'Ópera', kind: 'next' },
        new Random(1),
      );
      expect(next.lang).toBe(langOf(style));
      expect(next.parts).toHaveLength(2);
      const calm = composeCarAnnouncement(
        { style, phase: 0, next: 'Ópera', kind: 'strange' },
        new Random(1),
      );
      expect(calm.kind).toBe('service'); // en la Calma no hay avisos raros dentro
      const strange = composeCarAnnouncement(
        { style, phase: 4, next: 'Ópera', kind: 'strange' },
        new Random(2),
      );
      expect(strange.kind).toBe('strange');
    }
  });
});
