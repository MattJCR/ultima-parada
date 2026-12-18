import { reachableFrom } from './graph';
import type { KeyId, Network, Requirement, StationId } from './types';

export interface SimResult {
  /** Estaciones alcanzables al terminar la simulación. */
  reached: Set<StationId>;
  /** Llaves recogidas, en orden. */
  collected: KeyId[];
  exitReached: boolean;
}

function requirementMet(req: Requirement | undefined, have: ReadonlySet<KeyId>): boolean {
  if (!req) return true;
  if (req.type === 'key') return have.has(req.key);
  // Consumibles y puzles dependen de la run, no de llaves persistentes: se asumen resolubles
  // si se llega a la sala. El generador micro debe garantizar los fusibles (ver ESTADO.md).
  return true;
}

/**
 * Simula a un jugador perfecto (GDD: "validar con un recorrido BFS"): empieza con `initialKeys`,
 * recoge todo lo alcanzable, abre candados y repite hasta que no avanza más.
 */
export function simulatePlayer(net: Network, initialKeys: Iterable<KeyId> = []): SimResult {
  const have = new Set<KeyId>(initialKeys);
  const collected: KeyId[] = [];
  const lockKey = new Map(net.locks.map((l) => [l.id, l.key]));

  for (;;) {
    const reached = reachableFrom(net, net.startStation, (edge) => {
      if (!edge.lock) return true;
      const key = lockKey.get(edge.lock);
      return key !== undefined && have.has(key); // candado desconocido = infranqueable
    });

    let progressed = false;
    for (const placement of net.keys) {
      if (have.has(placement.key) || !reached.has(placement.station)) continue;
      if (!requirementMet(placement.requires, have)) continue;
      have.add(placement.key);
      collected.push(placement.key);
      progressed = true;
    }
    if (!progressed) {
      return { reached, collected, exitReached: !!net.exit && reached.has(net.exit.station) };
    }
  }
}
