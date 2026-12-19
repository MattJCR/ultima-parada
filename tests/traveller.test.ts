import { describe, expect, it } from 'vitest';
import { TRAVELLER_MAX, TRAVELLER_MIN, travellerNumber } from '../src/core/traveller';

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  } as Storage;
}

describe('el número de viajero', () => {
  it('se sortea una vez y no cambia', () => {
    const storage = memory();
    const first = travellerNumber(storage, 1);
    expect(travellerNumber(storage, 999)).toBe(first);
  });

  it('cabe en las cuatro fichas, también después de subir uno', () => {
    for (let entropy = 0; entropy < 1000; entropy++) {
      const n = travellerNumber(memory(), entropy);
      expect(n).toBeGreaterThanOrEqual(TRAVELLER_MIN);
      expect(n).toBeLessThanOrEqual(TRAVELLER_MAX);
    }
  });

  it('sin almacenamiento no falla', () => {
    expect(travellerNumber(undefined, 5)).toBeGreaterThanOrEqual(TRAVELLER_MIN);
    const blocked = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
    } as unknown as Storage;
    expect(travellerNumber(blocked, 5)).toBe(travellerNumber(undefined, 5));
  });
});
