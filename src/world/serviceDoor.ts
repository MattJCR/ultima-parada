import { hashString } from '../core/prng';
import { DIR_VEC, type Dir } from '../gen/geometry';

/**
 * La puerta de servicio de una estación: un paso de más en una pared que separa dos zonas a las
 * que, sin él, hay que ir dando un rodeo. No cambia el layout (solo abre un hueco) ni hace falta
 * para nada: es el atajo del GDD. Puro y fijo por mundo.
 *
 * - `card`: se abre con la tarjeta de mantenimiento (azul) por cualquiera de los dos lados.
 * - `bolt`: atrancada desde el lado que más lejos queda de los andenes. Hay que dar el rodeo una
 *   vez y quitar el cerrojo desde allí; desde entonces se queda abierta (se guarda).
 */

/** Celdas andando que se tiene que ahorrar, como poco, para que merezca una puerta. */
export const SHORTCUT_MIN_STEPS = 6;

export interface DoorLock {
  kind: 'card' | 'bolt';
  /** Hacia el lado del cerrojo (unitario en XZ, desde el hueco). */
  side: { x: number; z: number };
}

export interface WalkCell {
  mod: number;
  i: number;
  j: number;
  f: number;
  /** Se puede poner una puerta en sus paredes. */
  door: boolean;
  /** Es un andén (de donde se llega). */
  platform: boolean;
}

export interface ServiceDoor {
  /** Celda del lado hacia el que abre la hoja. */
  from: WalkCell;
  /** Dirección (la de `SIDES`: 0 = +z, 1 = +x, 2 = −z, 3 = −x) de `from` a la otra celda. */
  dir: Dir;
  lock: DoorLock;
  /** Celdas andando entre los dos lados sin la puerta. */
  saves: number;
}

const DIRS: readonly Dir[] = [0, 1, 2, 3];

export function findServiceDoor(input: {
  station: string;
  cells: readonly WalkCell[];
  /** Si ya se pasa de `c` a su vecina en `dir` cuando son de módulos distintos. */
  open(c: WalkCell, dir: Dir): boolean;
}): ServiceDoor | null {
  const { cells, open } = input;
  const key = (i: number, j: number, f: number): string => `${i},${j},${f}`;
  const at = new Map(cells.map((c) => [key(c.i, c.j, c.f), c]));
  const next = (c: WalkCell, dir: Dir): WalkCell | undefined => {
    const [di, dj] = DIR_VEC[dir] as readonly [number, number];
    return at.get(key(c.i + di, c.j + dj, c.f));
  };

  /** Pasos desde `start` hasta cada celda alcanzable. Las escaleras, dentro de su módulo. */
  const walk = (start: readonly WalkCell[]): Map<WalkCell, number> => {
    const steps = new Map<WalkCell, number>(start.map((c) => [c, 0]));
    const queue = [...start];
    for (const c of queue) {
      const around = DIRS.map((dir) => {
        const n = next(c, dir);
        return n && (n.mod === c.mod || open(c, dir)) ? n : undefined;
      });
      for (const df of [-1, 1]) {
        const n = at.get(key(c.i, c.j, c.f + df));
        if (n && n.mod === c.mod) around.push(n);
      }
      for (const n of around) {
        if (!n || steps.has(n)) continue;
        steps.set(n, steps.get(c)! + 1);
        queue.push(n);
      }
    }
    return steps;
  };

  const found: { a: WalkCell; b: WalkCell; dir: Dir; saves: number; tie: number }[] = [];
  for (const a of cells) {
    if (!a.door) continue;
    let steps: Map<WalkCell, number> | null = null;
    for (const dir of [0, 1] as const) {
      const b = next(a, dir);
      if (!b || !b.door || b.mod === a.mod || open(a, dir)) continue;
      steps ??= walk([a]);
      const saves = steps.get(b) ?? 0;
      if (saves < SHORTCUT_MIN_STEPS) continue;
      found.push({ a, b, dir, saves, tie: hashString(`${input.station}:${a.i},${a.j},${dir}`) });
    }
  }
  const best = found.sort((x, y) => y.saves - x.saves || x.tie - y.tie)[0];
  if (!best) return null;

  const fromPlatforms = walk(cells.filter((c) => c.platform));
  const distance = (c: WalkCell): number => fromPlatforms.get(c) ?? 0;
  const [dx, dz] = DIR_VEC[best.dir] as readonly [number, number];
  // El cerrojo, en el lado al que más cuesta llegar
  const farIsA = distance(best.a) >= distance(best.b);
  return {
    from: best.a,
    dir: best.dir,
    saves: best.saves,
    lock: {
      kind: (best.tie >>> 7) % 2 === 0 ? 'card' : 'bolt',
      side: farIsA ? { x: -dx, z: -dz } : { x: dx, z: dz },
    },
  };
}
