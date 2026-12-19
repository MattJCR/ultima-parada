import { Random, subSeed } from '../core/prng';
import { CELL, FLOOR_H, cellKey } from './geometry';
import { planControlRooms } from './controlRooms';
import { planFuses } from './consumables';
import { instanceGeometry } from './layout';
import { loreOfLevel } from './lore';
import { stationsOfLevel } from './graph';
import type { Network, Station, StationId } from './types';

/**
 * Botín de la run (micro, con la semilla de la run): pilas, notas de empleados y objetos de
 * pasajeros repartidos por las estaciones. Cambia en cada run; el mundo (grafo, llaves) no.
 *
 * Reparto por nivel: las pilas son más abundantes arriba (el GDD quiere la linterna como recurso
 * escaso que aprieta al bajar) y las notas y objetos se eligen de su catálogo sin repetir.
 * Se prefieren las salas de relleno y los pasillos: son el motivo para explorar.
 */

export type LootKind = 'battery' | 'note' | 'object' | 'flare';

export interface LootSpot {
  /** Único por run: `loot:<tipo>:<estación>:<n>`. */
  id: string;
  kind: LootKind;
  station: StationId;
  x: number;
  /** Suelo de su planta (m). */
  y: number;
  z: number;
  /** Para notas y objetos: entrada del catálogo (`gen/lore.ts`). */
  lore?: string;
}

/** Pilas por nivel (-1 … -5). */
export const BATTERIES_PER_LEVEL = [3, 3, 2, 2, 1] as const;
/** Bengalas por nivel: raras, y solo del −3 para abajo (GDD). */
export const FLARES_PER_LEVEL = [0, 0, 1, 1, 1] as const;
/**
 * Lo que aparece por nivel en cada run (el catálogo tiene más): capítulos de los hilos, papeles
 * de prensa o libros y notas sueltas. El capítulo que falta lo deja el banco (`gen/bench.ts`).
 */
export const CHAPTERS_PER_LEVEL = 2;
export const PAPERS_PER_LEVEL = 2;
export const PLAIN_NOTES_PER_LEVEL = 2;
export const NOTES_PER_LEVEL = CHAPTERS_PER_LEVEL + PAPERS_PER_LEVEL + PLAIN_NOTES_PER_LEVEL;
export const OBJECTS_PER_LEVEL = 2;
/** Peso de cada tipo de celda al elegir sitio: las salas escondidas, las mejores. */
const WEIGHT = { filler: 4, corridor: 2, hall: 1 } as const;

interface Cell {
  x: number;
  y: number;
  z: number;
  weight: number;
  /** Tipo de sala, para que cada cosa aparezca donde tiene sentido. */
  type: string;
}

/** Salas donde es más probable cada cosa (×3): pilas de servicio, notas del personal, objetos del público. */
export const LIKELY: Record<LootKind, readonly string[]> = {
  battery: [
    'storage',
    'workshop',
    'electrical',
    'janitor',
    'lockers',
    'generator',
    'lift_machine',
    'civil_defense',
    'comms_room',
  ],
  note: [
    'station_office',
    'police',
    'break_room',
    'crew_room',
    'relay_room',
    'comms_room',
    'infirmary',
  ],
  object: ['waiting_room', 'restrooms', 'cafe', 'kiosk', 'lost_property', 'luggage', 'dormitory'],
  flare: ['civil_defense', 'comms_room', 'storage', 'electrical'],
};

/** Celdas donde puede haber botín: nunca andenes, enlaces verticales ni salas con función. */
export function lootCells(station: Station): Cell[] {
  const seen = new Set<string>();
  const cells: Cell[] = [];
  for (const inst of station.modules) {
    const g = instanceGeometry(inst);
    if (!g) continue;
    const cat = g.def.category;
    if (cat !== 'filler' && cat !== 'corridor' && cat !== 'hall') continue;
    for (const [n, [i, j]] of g.cells.entries()) {
      // En la nave de cocheras, nada bajo el coche aparcado (las dos columnas de su lado)
      if (g.def.yard && g.def.cells[n]![0] >= 2) continue;
      const key = `${cellKey(i, j)},${g.floor}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cells.push({
        x: (i + 0.5) * CELL,
        y: g.floor * FLOOR_H,
        z: (j + 0.5) * CELL,
        weight: WEIGHT[cat],
        type: g.def.type,
      });
    }
  }
  return cells;
}

export function planLoot(net: Network, runSeed: number): LootSpot[] {
  const rng = new Random(subSeed(runSeed, 'loot'));
  // Con su propia semilla: las bengalas no mueven de sitio lo demás
  const flareRng = new Random(subSeed(runSeed, 'flares'));
  const out: LootSpot[] = [];
  // Los fusibles ya ocupan sus celdas: no se pisan.
  const at = (station: StationId, p: { x: number; y: number; z: number }): string =>
    `${station}:${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)},${p.y}`;
  const fuseCells = new Set(planFuses(net, runSeed).map((f) => at(f.station, f)));
  // Y la ficha y la manivela de las salas de control, las suyas
  for (const room of planControlRooms(net))
    if (room.clue) fuseCells.add(at(room.clue.station, room.clue));

  for (let level = 1; level <= 5; level++) {
    const stations = stationsOfLevel(net, level);
    if (stations.length === 0) continue;
    const free = new Map<StationId, Cell[]>(
      stations.map((s) => [s.id, lootCells(s).filter((c) => !fuseCells.has(at(s.id, c)))]),
    );
    const counter = new Map<StationId, number>();

    // Lo que hay que colocar este nivel, ya mezclado.
    const all = loreOfLevel(level, 'note');
    const some = (group: (g: string) => boolean, count: number) =>
      rng.shuffle(all.filter((e) => group(e.group))).slice(0, count);
    const notes = [
      ...some((g) => g === 'marta' || g === 'ortega' || g === 'revisor', CHAPTERS_PER_LEVEL),
      ...some((g) => g === 'press', PAPERS_PER_LEVEL),
      ...some((g) => g === 'notes', PLAIN_NOTES_PER_LEVEL),
    ];
    const objects = rng.shuffle(loreOfLevel(level, 'object')).slice(0, OBJECTS_PER_LEVEL);
    const todo: { kind: LootKind; lore?: string }[] = rng.shuffle([
      ...notes.map((e) => ({ kind: 'note' as const, lore: e.id })),
      ...objects.map((e) => ({ kind: 'object' as const, lore: e.id })),
      ...Array.from({ length: BATTERIES_PER_LEVEL[level - 1] ?? 0 }, () => ({
        kind: 'battery' as const,
      })),
    ]);

    // Se reparte por turnos entre las estaciones del nivel (mezcladas) para que ninguna quede
    // vacía mientras otra acumula; cada una recibe lo que su espacio libre permita.
    const order = rng.shuffle(stations);
    let turn = 0;
    for (const item of todo) {
      let placed = false;
      for (let k = 0; k < order.length && !placed; k++) {
        const station = order[(turn + k) % order.length] as Station;
        const cells = free.get(station.id) as Cell[];
        if (cells.length === 0) continue;
        const cell = rng.weighted(
          cells,
          cells.map((c) => c.weight * (LIKELY[item.kind].includes(c.type) ? 3 : 1)),
        );
        cells.splice(cells.indexOf(cell), 1);
        const n = counter.get(station.id) ?? 0;
        counter.set(station.id, n + 1);
        out.push({
          id: `loot:${item.kind}:${station.id}:${n}`,
          kind: item.kind,
          station: station.id,
          x: cell.x,
          y: cell.y,
          z: cell.z,
          ...(item.lore ? { lore: item.lore } : {}),
        });
        placed = true;
      }
      turn++;
    }

    for (let n = 0; n < (FLARES_PER_LEVEL[level - 1] ?? 0); n++) {
      const spots = stations.flatMap((s) =>
        (free.get(s.id) as Cell[]).map((cell) => ({ station: s.id, cell })),
      );
      if (spots.length === 0) break;
      const { station, cell } = flareRng.weighted(
        spots,
        spots.map(({ cell: c }) => c.weight * (LIKELY.flare.includes(c.type) ? 3 : 1)),
      );
      const cells = free.get(station) as Cell[];
      cells.splice(cells.indexOf(cell), 1);
      out.push({
        id: `loot:flare:${station}:${n}`,
        kind: 'flare',
        station,
        x: cell.x,
        y: cell.y,
        z: cell.z,
      });
    }
  }
  return out;
}
