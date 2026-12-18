import { CELL, FLOOR_H, type Dir } from '../gen/geometry';

/**
 * Lo que el audio necesita saber de la forma de una estación: qué celdas se comunican entre sí (por
 * dónde puede rodear el sonido), dónde hay puertas y cuánto resuena cada espacio. Puro: sale de la
 * geometría y lo usa `audio/acoustics.ts`.
 */

export interface AcousticLink {
  /** Puerta que estrecha el paso (y que lo apaga si está cerrada). */
  door?: string;
}

export interface AcousticCell {
  i: number;
  j: number;
  /** Planta (−1, 0, 1, 2). */
  f: number;
  mod: number;
  /** Suelo (m) y techo (m); si el espacio sigue hacia arriba, el suelo de la planta siguiente. */
  floor: number;
  top: number;
  /** Paso hacia cada lado (0 = +Z, 1 = +X, 2 = −Z, 3 = −X); `null` = pared. */
  sides: (AcousticLink | null)[];
  /** Se comunica sin losa con la celda de arriba / de abajo. */
  up: boolean;
  down: boolean;
}

export interface AcousticRoom {
  category: string;
  /** Tiempo de reverberación (s): lo que tarda el eco en apagarse. */
  rt60: number;
}

/** Túnel profundo de una vía: un tren que está dentro se oye por su boca. */
export interface AcousticTunnel {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Punto de la boca, ya dentro de la estación. */
  mouth: { x: number; y: number; z: number };
}

export interface AcousticMap {
  cells: Map<string, AcousticCell>;
  rooms: AcousticRoom[];
  tunnels: AcousticTunnel[];
}

export const acousticKey = (i: number, j: number, f: number): string => `${i},${j},${f}`;

/** Cuánto absorbe cada tipo de espacio (azulejo y hormigón, casi nada; salas con muebles, más). */
const ABSORPTION: Record<string, number> = {
  platform: 0.075,
  hall: 0.09,
  corridor: 0.08,
  stair: 0.08,
  vertical: 0.12,
  room: 0.2,
  filler: 0.2,
};

const STEPS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

export interface AcousticInput {
  cells: readonly {
    i: number;
    j: number;
    f: number;
    mod: number;
    yf: number;
    ceil: number | null;
  }[];
  /** ¿Hay un hueco entre módulos en esa arista? */
  opening(i: number, j: number, f: number, dir: Dir): boolean;
  /** Puerta que cierra esa arista, si la hay. */
  door(i: number, j: number, f: number, dir: Dir): string | undefined;
  modules: readonly { category: string }[];
  tunnels: readonly { dir: Dir; mouth: number; across: [number, number]; length: number }[];
}

export function buildAcousticMap(input: AcousticInput): AcousticMap {
  const cells = new Map<string, AcousticCell>();
  for (const c of input.cells)
    cells.set(acousticKey(c.i, c.j, c.f), {
      i: c.i,
      j: c.j,
      f: c.f,
      mod: c.mod,
      floor: c.yf,
      top: c.ceil ?? c.yf + FLOOR_H,
      sides: [null, null, null, null],
      up: false,
      down: false,
    });
  for (const c of cells.values()) {
    for (let d = 0; d < 4; d++) {
      const [di, dj] = STEPS[d]!;
      const n = cells.get(acousticKey(c.i + di, c.j + dj, c.f));
      if (!n) continue;
      const door = input.door(c.i, c.j, c.f, d as Dir);
      if (n.mod === c.mod || input.opening(c.i, c.j, c.f, d as Dir))
        c.sides[d] = door === undefined ? {} : { door };
    }
  }
  // Huecos verticales: escaleras, pasarelas y pozos (celdas sin techo en su planta)
  for (const c of input.cells) {
    if (c.ceil !== null) continue;
    const below = cells.get(acousticKey(c.i, c.j, c.f))!;
    const above = cells.get(acousticKey(c.i, c.j, c.f + 1));
    if (!above) continue;
    below.up = true;
    above.down = true;
  }

  const rooms = input.modules.map((m, mi): AcousticRoom => {
    const own = [...cells.values()].filter((c) => c.mod === mi);
    let volume = 0;
    let surface = 0;
    for (const c of own) {
      const h = c.top - c.floor;
      volume += CELL * CELL * h;
      if (!c.down) surface += CELL * CELL;
      if (!c.up) surface += CELL * CELL;
      surface += c.sides.filter((s) => s === null).length * CELL * h;
    }
    const a = ABSORPTION[m.category] ?? 0.12;
    const rt = surface > 0 ? (0.161 * volume) / (surface * a) : 0.5;
    // Los andenes dan a los túneles: la cola se va por ahí y vuelve tarde
    const tail = m.category === 'platform' ? 0.4 : 0;
    return { category: m.category, rt60: Math.min(3.4, Math.max(0.35, rt + tail)) };
  });

  const tunnels = input.tunnels.map((t): AcousticTunnel => {
    const sign = t.dir < 2 ? 1 : -1;
    const [lo, hi] = [t.mouth, t.mouth + sign * t.length].sort((a, b) => a - b) as [number, number];
    const mid = (t.across[0] + t.across[1]) / 2;
    const zAxis = t.dir % 2 === 0;
    const inside = t.mouth - sign * 0.3;
    return zAxis
      ? {
          minX: t.across[0],
          maxX: t.across[1],
          minZ: lo,
          maxZ: hi,
          mouth: { x: mid, y: 1.5, z: inside },
        }
      : {
          minX: lo,
          maxX: hi,
          minZ: t.across[0],
          maxZ: t.across[1],
          mouth: { x: inside, y: 1.5, z: mid },
        };
  });

  return { cells, rooms, tunnels };
}
