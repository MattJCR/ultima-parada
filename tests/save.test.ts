import { describe, expect, it } from 'vitest';
import { SAVE_VERSION, loadSave, migrate, newSave, writeSave } from '../src/core/save';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe('guardado', () => {
  it('ida y vuelta conserva los datos', () => {
    const s = memoryStorage();
    const save = newSave(1234);
    save.persistentUnlocks.push('card_blue');
    writeSave(save, s);
    expect(loadSave(s)).toEqual(save);
  });

  it('devuelve null sin guardado, con JSON corrupto o versión desconocida', () => {
    const s = memoryStorage();
    expect(loadSave(s)).toBeNull();
    s.setItem('ultima-parada:save', '{no es json');
    expect(loadSave(s)).toBeNull();
    expect(migrate({ version: SAVE_VERSION + 99 })).toBeNull();
    expect(migrate(null)).toBeNull();
  });

  it('migra una partida v1 añadiendo el mapa sin perder nada', () => {
    const old = {
      version: 1,
      worldSeed: 7,
      runNumber: 3,
      persistentUnlocks: ['key:card_blue'],
      journal: [{ id: 'lore:a', kind: 'note', text: 't\nb', runDiscovered: 2 }],
      discoveredStations: ['s1_0'],
    };
    const migrated = migrate(old)!;
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.travelledLinks).toEqual([]);
    expect(migrated.persistentUnlocks).toEqual(old.persistentUnlocks);
    expect(migrated.journal).toEqual(old.journal);
    expect(migrated.discoveredStations).toEqual(['s1_0']);
  });

  it('migra una v3 con las estadísticas del final a cero, y una partida nueva las trae', () => {
    const old = {
      version: 3,
      worldSeed: 7,
      runNumber: 4,
      persistentUnlocks: [],
      journal: [],
      discoveredStations: ['s1_0'],
      travelledLinks: ['a'],
    };
    const migrated = migrate(old)!;
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.stats).toEqual({ seconds: 0, caught: 0 });
    expect(migrated.runNumber).toBe(4);
    expect(newSave(1).stats).toEqual({ seconds: 0, caught: 0 });
  });
});
