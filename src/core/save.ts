import type { SaveData } from '../gen/types';

export const SAVE_VERSION = 4;
const KEY = 'ultima-parada:save';

export function newSave(worldSeed: number): SaveData {
  return {
    version: SAVE_VERSION,
    worldSeed,
    runNumber: 0,
    persistentUnlocks: [],
    journal: [],
    discoveredStations: [],
    travelledLinks: [],
    stats: { seconds: 0, caught: 0 },
  };
}

/** ¿Se ha hecho algo que se perdería al empezar de cero? (La partida se guarda ya al arrancar.) */
export function hasProgress(save: SaveData): boolean {
  return (
    save.runNumber > 0 ||
    save.persistentUnlocks.length > 0 ||
    save.journal.length > 0 ||
    save.travelledLinks.length > 0 ||
    save.discoveredStations.length > 1
  );
}

/** Migra partidas antiguas a la versión actual. Añadir un `case` por cada cambio de esquema. */
export function migrate(raw: unknown): SaveData | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = raw as Partial<SaveData> & { version?: number };
  if (data.version === SAVE_VERSION) return data as SaveData;
  // v1 → v2: el mapa necesita `travelledLinks` (las estaciones descubiertas ya existían, vacías).
  if (data.version === 1) return migrate({ ...data, version: 2, travelledLinks: [] });
  // v2 → v3: las notas pueden llevar `ref` (texto del catálogo); las antiguas siguen con su texto.
  if (data.version === 2) return migrate({ ...data, version: 3 });
  // v3 → v4: el final cuenta tiempo y capturas; lo anterior no se midió, así que empieza en cero.
  if (data.version === 3) return migrate({ ...data, version: 4, stats: { seconds: 0, caught: 0 } });
  return null; // versión desconocida: no arriesgar a corromper
}

export function loadSave(storage: Storage = localStorage): SaveData | null {
  try {
    const text = storage.getItem(KEY);
    return text ? migrate(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData, storage: Storage = localStorage): void {
  storage.setItem(KEY, JSON.stringify(data));
}
