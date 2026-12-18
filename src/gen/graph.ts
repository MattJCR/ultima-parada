import type { Edge, Network, StationId } from './types';

/** Las aristas con `line` son túneles de línea (ambos sentidos); el resto son verticales (un sentido). */
export const isLineEdge = (e: Edge): boolean => e.line !== undefined;

export type Adjacency = Map<StationId, { to: StationId; edge: Edge }[]>;

/** Lista de adyacencia respetando la dirección de cada arista. */
export function buildAdjacency(net: Network): Adjacency {
  const adj: Adjacency = new Map(net.stations.map((s) => [s.id, []]));
  for (const edge of net.edges) {
    adj.get(edge.from)?.push({ to: edge.to, edge });
    if (isLineEdge(edge)) adj.get(edge.to)?.push({ to: edge.from, edge });
  }
  return adj;
}

/**
 * Estaciones alcanzables desde `start` (BFS). `canPass` permite simular candados:
 * si devuelve false para una arista, no se cruza. Base del validador de llaves (siguiente paso).
 */
export function reachableFrom(
  net: Network,
  start: StationId,
  canPass: (edge: Edge) => boolean = () => true,
): Set<StationId> {
  const adj = buildAdjacency(net);
  const seen = new Set<StationId>([start]);
  const queue: StationId[] = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const { to, edge } of adj.get(queue[i] as StationId) ?? []) {
      if (!seen.has(to) && canPass(edge)) {
        seen.add(to);
        queue.push(to);
      }
    }
  }
  return seen;
}

export function stationsOfLevel(net: Network, level: number) {
  return net.stations.filter((s) => s.level === level);
}
