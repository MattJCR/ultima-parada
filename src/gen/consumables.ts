import { Random, subSeed } from '../core/prng';
import { lockedRoom } from './caches';
import { CELL, FLOOR_H, cellKey } from './geometry';
import { instanceGeometry } from './layout';
import { stationsOfLevel } from './graph';
import type { ItemId, Network, StationId } from './types';

/**
 * Generación micro (por run): objetos sueltos. Se reparten con la semilla de la run, así que
 * cambian en cada partida mientras el mundo (grafo, llaves) se mantiene.
 */

/** Nivel donde están los fusibles que alimentan el ascensor de carga (GDD: Nivel -3, "Energía"). */
export const FUSE_LEVEL = 3;
/** Fusibles que hacen falta para el ascensor de carga. */
export const FUSES_NEEDED = 3;
/** Fusibles que hay por run: los necesarios más margen, para que no haya que recorrerlo todo. */
export const FUSES_PER_RUN = 5;

export interface Pickup {
  /** Único por run y estación: `fuse:<n>`. */
  id: string;
  item: ItemId;
  station: StationId;
  /** Posición en el suelo (m, coordenadas de la estación). */
  x: number;
  y: number;
  z: number;
}

/**
 * Reparte los fusibles de la run entre las estaciones del Nivel -3, en celdas de pasillos,
 * vestíbulos y salas (nunca en andenes ni en enlaces verticales, para que se vean y se alcancen
 * sin tocar el foso). Dos fusibles nunca comparten celda, y ninguno queda tras una persiana con
 * minipuzle: lo obligatorio no depende de resolver nada opcional.
 */
export function planFuses(net: Network, runSeed: number): Pickup[] {
  const rng = new Random(subSeed(runSeed, 'consumables:fuse'));
  const spots: { station: StationId; x: number; y: number; z: number }[] = [];

  for (const station of stationsOfLevel(net, FUSE_LEVEL)) {
    const seen = new Set<string>();
    const locked = lockedRoom(station)?.module;
    for (const [n, inst] of station.modules.entries()) {
      if (n === locked) continue;
      const g = instanceGeometry(inst);
      if (!g || ['platform', 'vertical', 'stair'].includes(g.def.category)) continue;
      for (const [i, j] of g.cells) {
        const key = `${cellKey(i, j)},${g.floor}`;
        if (seen.has(key)) continue;
        seen.add(key);
        spots.push({
          station: station.id,
          x: (i + 0.5) * CELL,
          y: g.floor * FLOOR_H,
          z: (j + 0.5) * CELL,
        });
      }
    }
  }

  return rng
    .shuffle(spots)
    .slice(0, FUSES_PER_RUN)
    .map((s, n) => ({ id: `fuse:${n}`, item: 'fuse', ...s }));
}
