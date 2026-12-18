import { Random, hashString, subSeed } from '../core/prng';
import { instanceGeometry } from './layout';
import { loreOfLevel } from './lore';
import { planLoot } from './loot';
import { MINIGAME_KINDS, type MinigameKind } from './minigames';
import { stationsOfLevel } from './graph';
import type { Network, Station, StationId } from './types';

/**
 * Escondites con premio: cada estación tiene uno, cerrado con un minipuzle. Es una persiana que
 * cierra una sala sin salida o, si no la hay, una taquilla contra una pared.
 *
 * Qué es y dónde está se decide con el id de la estación (no cambia entre runs); qué puzle pide y
 * qué hay dentro, con la semilla de la run. Nunca esconden llaves ni fusibles: son opcionales.
 */

/** Probabilidad de que una estación con sala sin salida la tenga cerrada con persiana. */
const GATE_CHANCE = 0.65;

/**
 * Módulo que va cerrado con persiana (índice en `station.modules`) y la unión que se cierra, o
 * `null` si la estación usa taquilla. Solo salas de relleno con una única puerta (la nave de
 * cocheras no: el premio quedaría detrás del coche aparcado).
 */
export function lockedRoom(station: Station): { module: number; joint: number } | null {
  const candidates: { module: number; joint: number }[] = [];
  station.modules.forEach((m, module) => {
    const def = instanceGeometry(m)?.def;
    if (def?.category !== 'filler' || def.yard) return;
    const joints = station.joints.flatMap((j, n) => (j.a === module || j.b === module ? [n] : []));
    if (joints.length === 1) candidates.push({ module, joint: joints[0]! });
  });
  const rng = new Random(hashString(`gate:${station.id}`));
  if (candidates.length === 0 || !rng.chance(GATE_CHANCE)) return null;
  return rng.pick(candidates);
}

export type Reward = { kind: 'battery' } | { kind: 'note' | 'object'; lore: string };

export interface Cache {
  /** Único por run: `cache:<estación>`. */
  id: string;
  station: StationId;
  game: MinigameKind;
  /** Semilla del puzle de esta run. */
  seed: number;
  reward: Reward;
}

/**
 * Los escondites de la run. En cada nivel, las notas y objetos que no han salido por el suelo
 * están dentro de ellos (se lee todo lo que hay en la run abriéndolos); el resto guardan una pila.
 * Los puzles se reparten de un saco, para que no se repitan hasta haber salido todos.
 */
export function planCaches(net: Network, runSeed: number): Cache[] {
  const rng = new Random(subSeed(runSeed, 'caches'));
  const onFloor = new Set(planLoot(net, runSeed).map((s) => s.lore));
  const out: Cache[] = [];
  let bag: MinigameKind[] = [];

  for (let level = 1; level <= 5; level++) {
    const stations = rng.shuffle(stationsOfLevel(net, level));
    const hidden = rng.shuffle(
      [...loreOfLevel(level, 'note'), ...loreOfLevel(level, 'object')].filter(
        (e) => !onFloor.has(e.id),
      ),
    );
    stations.forEach((station, n) => {
      if (bag.length === 0) bag = rng.shuffle([...MINIGAME_KINDS]);
      const lore = hidden[n];
      out.push({
        id: `cache:${station.id}`,
        station: station.id,
        game: bag.pop()!,
        seed: subSeed(runSeed, `cache:${station.id}`),
        reward: lore ? { kind: lore.kind, lore: lore.id } : { kind: 'battery' },
      });
    });
  }
  return out;
}
