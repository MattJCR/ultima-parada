import type { Vec3 } from './stationGeometry';

/**
 * Por dónde se puede andar en una estación, celda a celda (preparación para los enemigos de la
 * fase 2; hoy no lo usa nadie más que las pruebas). Un nodo en el centro de cada celda con suelo y
 * un enlace entre vecinas sin pared (o de un extremo a otro de cada escalera). Las puertas cuentan como paso:
 * quien persiga las abrirá. Los muebles de dentro de la celda los esquivará quien se mueva. Puro.
 */
export interface NavGraph {
  nodes: Vec3[];
  /** Vecinos de cada nodo, por índice. */
  links: number[][];
}

export interface NavCell {
  mod: number;
  i: number;
  j: number;
  f: number;
  /** Se puede pisar (con suelo, ni foso ni túnel). */
  walk: boolean;
  /** Rampa o cruce de las vías: solo se enlaza a lo largo de este eje (0 = z, 1 = x). */
  only?: 0 | 1;
  point: Vec3;
}

export function buildNavGraph(
  cells: readonly NavCell[],
  /** ¿Se pasa de `c` a su vecina en +x o +z cuando son de módulos distintos? */
  open: (c: NavCell, dir: 0 | 1) => boolean,
  /** Escaleras: la celda del pie y la de arriba, como `[i, j, f]`. */
  stairs: readonly (readonly [readonly number[], readonly number[]])[],
): NavGraph {
  const walk = cells.filter((c) => c.walk);
  const key = (i: number, j: number, f: number): string => `${i},${j},${f}`;
  const index = new Map(walk.map((c, n) => [key(c.i, c.j, c.f), n]));
  const links: number[][] = walk.map(() => []);
  const join = (a: number, b: number | undefined, when: boolean): void => {
    if (b === undefined || !when) return;
    links[a]!.push(b);
    links[b]!.push(a);
  };
  walk.forEach((c, a) => {
    for (const [dir, di, dj] of [
      [0, 0, 1],
      [1, 1, 0],
    ] as const) {
      const b = index.get(key(c.i + di, c.j + dj, c.f));
      if (b === undefined) continue;
      const n = walk[b]!;
      const along = (c.only ?? dir) === dir && (n.only ?? dir) === dir;
      join(a, b, along && (n.mod === c.mod || open(c, dir)));
    }
  });
  for (const [[i, j, f], [ti, tj, tf]] of stairs) {
    const a = index.get(key(i!, j!, f!));
    join(a!, index.get(key(ti!, tj!, tf!)), a !== undefined);
  }
  return { nodes: walk.map((c) => c.point), links };
}

/** El nodo más cercano a un punto (con preferencia por su planta). */
export function nearestNode(graph: NavGraph, p: Vec3): number {
  let best = -1;
  let dist = Infinity;
  graph.nodes.forEach((n, k) => {
    const d = Math.hypot(n.x - p.x, n.z - p.z) + 4 * Math.abs((n.y ?? 0) - (p.y ?? 0));
    if (d < dist) {
      dist = d;
      best = k;
    }
  });
  return best;
}

/** El camino más corto (índices de nodo, ambos incluidos), o `null` si no se llega. */
export function findPath(graph: NavGraph, from: number, to: number): number[] | null {
  const back = new Map<number, number>([[from, from]]);
  const queue = [from];
  for (const n of queue) {
    if (n === to) break;
    for (const next of graph.links[n]!)
      if (!back.has(next)) {
        back.set(next, n);
        queue.push(next);
      }
  }
  if (!back.has(to)) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(back.get(path[0]!)!);
  return path;
}
