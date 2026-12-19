import { Random, hashString, subSeed } from '../core/prng';
import { CELL, FLOOR_H, type Dir } from '../gen/geometry';
import type { StyleId } from '../gen/styles';
import { pillarFor, type PieceName, type Placement } from './kitSpec';
import type { Box, TaggedBox } from './stationGeometry';

/**
 * Objetos de estación (bancos, máquinas, papeleras, mobiliario de las salas, columnas y carteles
 * de pared), colocados con reglas sobre las celdas ya generadas. Función pura y determinista: la
 * semilla sale del id de la estación y de la celda, así que no toca ningún flujo del generador.
 *
 * Reglas para no estorbar: los objetos van pegados a una pared (nunca en la arista de un hueco
 * de puerta ni en la celda de al lado), como mucho uno por celda, y las columnas van junto al
 * borde del andén. Las salas con función de juego, los enlaces verticales y la zona donde
 * despierta el jugador quedan libres.
 */

export interface DecorCell {
  i: number;
  j: number;
  /** Planta y su suelo (m). */
  f: number;
  yf: number;
  mod: number;
  tunnel: boolean;
  tag: string;
}

export interface DecorModule {
  category: string;
  /** `corridor_straight`, `platform_twin`… */
  type: string;
  variant: string;
  /** Cuánto engordan sus paredes (m). */
  inset: number;
  /** Altura del techo (m). */
  height: number;
}

export interface Decor {
  /**
   * Volumen de cada objeto (`deco:<pieza>`), para no poner nada encima ni delante. No se dibuja:
   * lo que se ve son las piezas del kit.
   */
  boxes: TaggedBox[];
  /** Cajas con colisión. */
  solids: Box[];
  /** Piezas de arte que se dibujan. */
  pieces: Placement[];
}

/** Lados de una celda: dirección, desplazamiento a la vecina y plano de la pared. */
const SIDES: readonly (readonly [Dir, number, number])[] = [
  [0, 0, 1],
  [1, 1, 0],
  [2, 0, -1],
  [3, -1, 0],
];

interface Item {
  piece: PieceName;
  /** Ancho a lo largo de la pared y fondo hacia dentro (m). */
  w: number;
  d: number;
  /** Alturas que ocupa (m). */
  y0: number;
  y1: number;
  /** Alto de la caja de colisión; 0 = solo decoración de pared. */
  solid: number;
  weight: number;
  /** Escala a lo ancho de la pieza. */
  sx?: number;
  variant?: number;
}

/** Objeto apoyado en el suelo. */
const floor = (
  piece: PieceName,
  w: number,
  d: number,
  y1: number,
  solid: number,
  weight: number,
): Item => ({ piece, w, d, y0: 0, y1, solid, weight });

const BENCH_LENGTH = 1.8;
const bench = (len: number, weight: number): Item => ({
  ...floor('bench', len, 0.5, 0.95, 0.5, weight),
  sx: len / BENCH_LENGTH,
});

const vending = floor('vending', 0.9, 0.8, 1.9, 1.9, 2);
const ticket = floor('ticket', 0.7, 0.55, 1.5, 1.5, 2);
const bin = floor('bin', 0.5, 0.5, 0.9, 0.9, 2);
const ad = (n: number, weight: number): Item => ({
  piece: 'poster',
  w: 1.9,
  d: 0.05,
  y0: 1.1,
  y1: 2.3,
  solid: 0,
  weight,
  variant: n,
});
const mapBoard: Item = {
  piece: 'mapboard',
  w: 1.5,
  d: 0.05,
  y0: 1.1,
  y1: 2.2,
  solid: 0,
  weight: 1,
};
const bunk = floor('bunk', 2.0, 0.8, 2.1, 2.1, 5);
const locker = floor('locker', 0.9, 0.47, 1.9, 1.9, 2);

type Catalogue = Record<string, { chance: number; items: Item[] }>;

/** Qué lleva cada categoría de módulo y con qué probabilidad por celda. Las salas van aparte. */
const CATALOGUE: Catalogue = {
  hall: {
    chance: 0.42,
    items: [bench(1.8, 3), vending, ticket, ticket, bin, ad(0, 2), ad(1, 2), ad(2, 2), mapBoard],
  },
  platform: {
    chance: 0.4,
    items: [bench(2.0, 4), bin, vending, ad(1, 3), ad(3, 3), mapBoard],
  },
  corridor: { chance: 0.28, items: [ad(0, 2), ad(2, 2), ad(3, 2), mapBoard, locker] },
};
/** En los refugios, literas en andenes y pasillos (como en los tubos de Londres). */
const SHELTER: Catalogue = {
  hall: { chance: 0.42, items: [bench(1.8, 3), bunk, bin, mapBoard] },
  platform: { chance: 0.75, items: [bunk, bench(2.0, 1), bin] },
  corridor: { chance: 0.3, items: [ad(3, 2), mapBoard, locker] },
};

/**
 * Lo propio de cada nivel (GDD: decorar según su paleta): arriba limpio y con poco más que papeles,
 * el Intercambiador en obras, goteras en los Andenes Profundos, bidones y ejes en las Cocheras y
 * cascotes en la Estación Abandonada. `items` se suman a lo que puede ir contra una pared;
 * `ground` son manchas planas, sin colisión, con su lado (m) y su probabilidad por celda.
 */
interface LevelDecor {
  items: Item[];
  ground: { piece: PieceName; size: number; chance: number }[];
}
const cone = floor('cone', 0.4, 0.4, 0.55, 0.55, 2);
const bucket = floor('bucket', 0.45, 0.55, 0.5, 0.5, 3);
const barrels = floor('barrels', 1.25, 0.66, 0.9, 0.9, 5);
const wheelset = floor('wheelset', 1.5, 0.94, 0.95, 0.95, 3);
// Los cascotes se pisan: sin colisión
const rubble = floor('rubble', 1.35, 0.6, 0.32, 0, 7);
const LEVELS: Record<number, LevelDecor> = {
  1: { items: [], ground: [{ piece: 'litter_papers', size: 1.0, chance: 0.05 }] },
  2: { items: [cone], ground: [{ piece: 'litter_papers', size: 1.0, chance: 0.08 }] },
  3: {
    items: [bucket],
    ground: [{ piece: 'puddle', size: 1.2, chance: 0.2 }],
  },
  4: { items: [barrels, wheelset], ground: [{ piece: 'oil_stain', size: 1.0, chance: 0.12 }] },
  5: {
    items: [rubble],
    ground: [
      { piece: 'litter_papers', size: 1.0, chance: 0.14 },
      { piece: 'oil_stain', size: 1.0, chance: 0.08 },
    ],
  },
};

/** Distancia de las columnas al borde del andén (m) y cada cuántas celdas. */
const PILLAR_FROM_EDGE = 0.9;
const PILLAR_SIZE = 0.55;

export function placeDecor(input: {
  stationId: string;
  /** Celdas con suelo. */
  cells: readonly DecorCell[];
  /** `i,j,planta` de las celdas de foso. */
  pits: ReadonlySet<string>;
  modules: readonly DecorModule[];
  /** Módulo que ocupa una celda de una planta. */
  owner(i: number, j: number, f: number): number | undefined;
  /** ¿Está abierta (hay puerta) esa arista? */
  open(i: number, j: number, f: number, dir: Dir): boolean;
  wallThickness: number;
  /** Estilo de la estación: decide el tipo de columna. */
  style: StyleId;
  /** Columnas junto al borde del andén (las estaciones abovedadas no llevan). */
  pillars: boolean;
  /** Refugio: literas. */
  bunks: boolean;
  /** Puntos donde no se coloca nada (aparición del jugador, tornos…), con su radio. */
  keepOut: readonly { x: number; y: number; z: number; r: number }[];
  /** Cajas ya puestas (escaleras, tornos, mobiliario): no se pisan. */
  blocked: readonly Box[];
  /** Profundidad (1–5): decide el ambiente. */
  level: number;
}): Decor {
  const { modules, wallThickness, open } = input;
  const boxes: TaggedBox[] = [];
  const solids: Box[] = [];
  const pieces: Placement[] = [];
  const base = hashString(input.stationId);
  const catalogue = input.bunks ? SHELTER : CATALOGUE;
  const local = LEVELS[input.level] ?? { items: [], ground: [] };

  /** Lo plano del nivel: en cualquier punto de la celda que no toque las paredes. */
  const litter = (c: DecorCell, mod: DecorModule): void => {
    const rng = new Random(subSeed(base, `litter:${c.i}:${c.j}:${c.f}`));
    const spec = local.ground.find((g) => rng.chance(g.chance));
    if (!spec) return;
    const room = Math.max(0, CELL / 2 - wallThickness / 2 - mod.inset - spec.size / 2);
    const x = (c.i + 0.5) * CELL + rng.range(-room, room);
    const z = (c.j + 0.5) * CELL + rng.range(-room, room);
    const spot: Box = { x, y: c.yf + 0.05, z, sx: spec.size, sy: 0.08, sz: spec.size };
    if (input.blocked.some((b) => overlaps(spot, b))) return;
    pieces.push({ piece: spec.piece, x, y: c.yf, z, yaw: (rng.int(0, 3) * Math.PI) / 2 });
  };

  /** ¿Es la celda (o una de sus vecinas) un hueco de puerta? */
  const doorish = (i: number, j: number, f: number): boolean => {
    for (const [dx, dz] of [[0, 0], ...SIDES.map((s) => [s[1], s[2]])] as [number, number][]) {
      for (const [dir] of SIDES) if (open(i + dx, j + dz, f, dir)) return true;
    }
    return false;
  };
  const overlaps = (a: Box, b: Box): boolean =>
    Math.abs(a.x - b.x) < (a.sx + b.sx) / 2 + 0.2 &&
    Math.abs(a.z - b.z) < (a.sz + b.sz) / 2 + 0.2 &&
    Math.abs(a.y - b.y) < (a.sy + b.sy) / 2;

  for (const c of input.cells) {
    if (c.tunnel || !c.tag.startsWith('floor')) continue;
    const mod = modules[c.mod];
    if (!mod) continue;
    const spec = catalogue[mod.category];
    if (!spec) continue; // salas, escaleras y enlaces verticales
    const { i, j, f, yf } = c;
    litter(c, mod);
    const items = [...spec.items, ...local.items];
    const cx = (i + 0.5) * CELL;
    const cz = (j + 0.5) * CELL;
    if (input.keepOut.some((p) => Math.abs(p.y - yf) < 1 && Math.hypot(p.x - cx, p.z - cz) < p.r))
      continue;
    const rng = new Random(subSeed(base, `decor:${i}:${j}:${f}`));

    // Lados: pared (hay objeto contra ella) o borde de vía (columna)
    const walls: Dir[] = [];
    let pitSide: Dir | null = null;
    for (const [dir, di, dj] of SIDES) {
      const owner = input.owner(i + di, j + dj, f);
      if (input.pits.has(`${i + di},${j + dj},${f}`) && mod.category === 'platform') pitSide = dir;
      else if (owner === undefined || (owner !== c.mod && !open(i, j, f, dir))) walls.push(dir);
    }

    // Columna junto al borde del andén, cada 3 celdas a lo largo de la vía
    const pillared = input.pillars && mod.type !== 'platform_tube' && mod.type !== 'platform_pylon';
    if (pillared && pitSide !== null && (pitSide % 2 === 0 ? i : j) % 3 === 0) {
      if (doorish(i, j, f)) continue;
      const [, di, dj] = SIDES[pitSide] as (typeof SIDES)[number];
      // Sobre la arista entre dos celdas (no en el centro de la celda: ahí se pone el botín)
      const px = (pitSide === 1 ? i + 1 : pitSide === 3 ? i : i) * CELL;
      const pz = (pitSide === 0 ? j + 1 : pitSide === 2 ? j : j) * CELL;
      const off = PILLAR_FROM_EDGE + PILLAR_SIZE / 2;
      const h = Math.min(mod.height, FLOOR_H);
      const pillar: Box = {
        x: px - di * off,
        y: yf + h / 2,
        z: pz - dj * off,
        sx: PILLAR_SIZE,
        sy: h,
        sz: PILLAR_SIZE,
      };
      if (input.blocked.some((b) => overlaps(pillar, b))) continue;
      // Ni donde se aparece al bajar del tren
      if (
        input.keepOut.some(
          (p) => Math.abs(p.y - yf) < 1 && Math.hypot(p.x - pillar.x, p.z - pillar.z) < p.r,
        )
      )
        continue;
      boxes.push({ ...pillar, mat: 'deco:pillar', hidden: true });
      solids.push(pillar);
      pieces.push({
        piece: pillarFor(input.style),
        x: pillar.x,
        y: yf,
        z: pillar.z,
        yaw: 0,
        sy: h / FLOOR_H,
      });
      continue;
    }

    if (doorish(i, j, f) || walls.length === 0 || !rng.chance(spec.chance)) continue;
    const item = rng.weighted(
      items,
      items.map((x) => x.weight),
    );
    // En un pasillo estrecho solo cabe lo que va plano en la pared
    if (mod.inset > 0 && item.solid > 0) continue;
    // Ni lo que se pisa (los cascotes) puede llegar al centro de la celda: ahí se pone el botín
    if (wallThickness / 2 + mod.inset + 0.03 + item.d > CELL / 2 - 0.35) continue;
    const dir = rng.pick(walls);
    // Una pared lisa a este lado: el plano está en la arista, y el objeto se pega a su cara interior
    const plane = dir % 2 === 0 ? (dir === 0 ? j + 1 : j) * CELL : (dir === 1 ? i + 1 : i) * CELL;
    const inwards = dir === 0 || dir === 1 ? -1 : 1;
    const inner = plane + inwards * (wallThickness / 2 + mod.inset + 0.03);
    const along = (dir % 2 === 0 ? cx : cz) + rng.range(-0.3, 0.3);
    /** Caja del objeto, desde la cara del muro hacia dentro. dir 0/2: la pared corre a lo largo de X. */
    const volume = (y0: number, y1: number): Box => {
      const across = inner + (inwards * item.d) / 2;
      const y = yf + (y0 + y1) / 2;
      const sy = y1 - y0;
      return dir % 2 === 0
        ? { x: along, y, z: across, sx: item.w, sy, sz: item.d }
        : { x: across, y, z: along, sx: item.d, sy, sz: item.w };
    };
    const occupied = volume(item.y0, item.y1);
    if (input.blocked.some((b) => overlaps(occupied, b))) continue;
    boxes.push({ ...occupied, mat: `deco:${item.piece}`, hidden: true });
    if (item.solid > 0) solids.push(volume(0, item.solid));
    pieces.push({
      piece: item.piece,
      x: dir % 2 === 0 ? along : inner,
      y: yf,
      z: dir % 2 === 0 ? inner : along,
      yaw: (((dir + 2) % 4) * Math.PI) / 2, // de espaldas a la pared
      sx: item.sx,
      variant: item.variant,
    });
  }
  return { boxes, solids, pieces };
}
