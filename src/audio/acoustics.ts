import { CELL } from '../gen/geometry';
import { acousticKey, type AcousticCell, type AcousticMap } from '../world/acousticMap';

/**
 * Cómo llega un sonido de un punto de la estación a otro (sin Web Audio, se prueba en Node):
 *
 * - **A la vista:** se atenúa con la distancia y el aire le quita agudos.
 * - **Rodeando:** si hay una pared en medio, el sonido va por donde hay paso (puertas, pasillos,
 *   escaleras); llega desde la última esquina, con la distancia recorrida, y cada esquina le quita
 *   fuerza y brillo.
 * - **A través:** algo atraviesa el muro, muy débil y sordo.
 * - **Puertas cerradas:** dejan pasar poco y solo los graves.
 *
 * También mide el espacio alrededor del oyente para los rebotes.
 */

export interface Point {
  x: number;
  y: number;
  z: number;
}

export interface Range {
  ref: number;
  rolloff: number;
  max: number;
}

export interface Heard {
  /** Volumen (0–1) y corte del paso bajo (Hz). */
  gain: number;
  cutoff: number;
  /** Desde dónde parece venir. */
  apparent: Point;
  /** Envío a la reverberación, como múltiplo del volumen directo. */
  wet: number;
  /** Metros que ha recorrido. */
  distance: number;
}

export interface RoomProbe {
  /** Metros hasta la primera pared hacia +Z, +X, −Z y −X, y hasta el techo y el suelo. */
  walls: [number, number, number, number];
  up: number;
  down: number;
  rt60: number;
}

/** Volumen que deja pasar un muro, y corte del paso bajo tras uno. */
const WALL_GAIN = 0.11;
const WALL_CUTOFF = 420;
/** Lo que quita cada esquina rodeada. */
const CORNER_GAIN = 0.74;
const CORNER_CUTOFF = 0.55;
/** Lo que deja pasar una puerta cerrada. */
const DOOR_GAIN = 0.28;
const DOOR_CUTOFF = 750;
/** Medio hueco de una puerta de sala (m). */
const DOOR_HALF = 0.7;
/** Coste extra de buscar camino por una puerta cerrada (m): se prefiere rodear si no es lejos. */
const DOOR_DETOUR = 14;
/** Separación de los rayos laterales con que se mide cuánto tapa una esquina (m). */
const SPREAD = 0.45;
const OPEN_AIR = 16000;

const STEP: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function attenuation(d: number, range: Range): number {
  const g = range.ref / (range.ref + range.rolloff * Math.max(0, d - range.ref));
  return g * Math.min(1, Math.max(0, (range.max - d) / (range.max * 0.25)));
}

/** El aire se come los agudos con la distancia. */
export const airCutoff = (d: number): number => Math.max(1100, OPEN_AIR * Math.exp(-d / 40));

interface Reach {
  dist: Map<string, number>;
  prev: Map<string, string>;
}

/** Camino rodeando: las esquinas y las puertas cerradas que hay que atravesar. */
interface Route {
  corners: Point[];
  doors: number;
}

export class AcousticSpace {
  private reach: (Reach & { from: string; doors: string }) | null = null;
  private readonly routes = new Map<string, Route>();
  private readonly doorIds: string[];

  constructor(
    private readonly map: AcousticMap,
    private readonly closed: (door: string) => boolean = () => false,
  ) {
    const ids = new Set<string>();
    for (const c of map.cells.values()) for (const s of c.sides) if (s?.door) ids.add(s.door);
    this.doorIds = [...ids];
  }

  /** La celda que contiene el punto (la más baja, si caben dos). */
  cellAt(p: Point): AcousticCell | null {
    const i = Math.floor(p.x / CELL);
    const j = Math.floor(p.z / CELL);
    for (let f = -1; f <= 2; f++) {
      const c = this.map.cells.get(acousticKey(i, j, f));
      if (c && p.y >= c.floor - 1.3 && p.y <= c.top + 0.1) return c;
    }
    return null;
  }

  /** ¿Es un espacio de paso (andén, vestíbulo, pasillo…)? Ahí es donde hay megafonía. */
  isPublic(p: Point): boolean {
    const c = this.cellAt(p);
    const category = c && this.map.rooms[c.mod]?.category;
    return !!category && category !== 'room' && category !== 'filler';
  }

  /** Muros y puertas cerradas en la recta de `a` a `b`. */
  trace(a: Point, b: Point): { walls: number; doors: number } {
    const start = this.cellAt(a);
    const end = this.cellAt(b);
    if (!start || !end) return { walls: 0, doors: 0 };
    let { i, j, f } = start;
    let walls = 0;
    let doors = 0;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const si = Math.sign(dx);
    const sj = Math.sign(dz);
    let tx = si === 0 ? Infinity : ((i + (si > 0 ? 1 : 0)) * CELL - a.x) / dx;
    let tz = sj === 0 ? Infinity : ((j + (sj > 0 ? 1 : 0)) * CELL - a.z) / dz;
    /** Cambia de planta en la columna actual; sin hueco, hay una losa en medio. */
    const climb = (to: number): void => {
      while (f !== to) {
        const c = this.map.cells.get(acousticKey(i, j, f));
        const up = to > f;
        if (!c || !(up ? c.up : c.down)) walls++;
        f += up ? 1 : -1;
      }
    };
    const climbTowards = (t: number): void => {
      if (end.f === f) return;
      const y = a.y + (b.y - a.y) * t;
      const c = this.map.cells.get(acousticKey(i, j, f));
      const floor = c?.floor ?? start.floor;
      if (end.f > f && y > floor + 3.2) climb(f + 1);
      else if (end.f < f && y < floor + 0.6) climb(f - 1);
    };
    for (let n = 0; n < 200; n++) {
      const t = Math.min(tx, tz);
      if (t >= 1) break;
      climbTowards(t);
      const alongX = tx <= tz;
      const d = alongX ? (si > 0 ? 1 : 3) : sj > 0 ? 0 : 2;
      const link = this.map.cells.get(acousticKey(i, j, f))?.sides[d] ?? null;
      if (!link) walls++;
      else if (link.door) {
        const along = alongX ? a.z + dz * t : a.x + dx * t;
        const centre = ((alongX ? j : i) + 0.5) * CELL;
        if (Math.abs(along - centre) > DOOR_HALF) walls++;
        else if (this.closed(link.door)) doors++;
      }
      if (alongX) {
        i += si;
        tx += CELL / Math.abs(dx);
      } else {
        j += sj;
        tz += CELL / Math.abs(dz);
      }
    }
    climb(end.f);
    return { walls, doors };
  }

  /** Distancias andando desde la celda del oyente (Dijkstra sobre las celdas). */
  private reachFrom(start: AcousticCell): Reach {
    const from = acousticKey(start.i, start.j, start.f);
    const doors = this.doorIds.map((d) => (this.closed(d) ? '1' : '0')).join('');
    if (this.reach && this.reach.from === from && this.reach.doors === doors) return this.reach;
    this.routes.clear();
    const best = new Map<string, number>([[from, 0]]);
    const prev = new Map<string, string>();
    const queue: [number, string][] = [[0, from]];
    const visit = (key: string, cost: number, via: string): void => {
      if (cost >= (best.get(key) ?? Infinity)) return;
      best.set(key, cost);
      prev.set(key, via);
      // Cola ordenada por inserción binaria: son unos cientos de celdas
      let lo = 0;
      let hi = queue.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (queue[mid]![0] > cost) lo = mid + 1;
        else hi = mid;
      }
      queue.splice(lo, 0, [cost, key]);
    };
    while (queue.length) {
      const [cost, key] = queue.pop()!;
      if (cost > (best.get(key) as number)) continue;
      const c = this.map.cells.get(key)!;
      c.sides.forEach((link, d) => {
        if (!link) return;
        const [di, dj] = STEP[d]!;
        const extra = link.door && this.closed(link.door) ? DOOR_DETOUR : 0;
        visit(acousticKey(c.i + di, c.j + dj, c.f), cost + CELL + extra, key);
      });
      if (c.up) visit(acousticKey(c.i, c.j, c.f + 1), cost + 4.5, key);
      if (c.down) visit(acousticKey(c.i, c.j, c.f - 1), cost + 4.5, key);
    }
    this.reach = { from, doors, dist: best, prev };
    return this.reach;
  }

  /**
   * El camino de `from` a `to`: las esquinas (el recorrido por celdas, tensado como una cuerda) y
   * cuántas puertas cerradas cruza. `null` si no hay por dónde.
   *
   * Las puertas se cuentan sobre las celdas del recorrido, no sobre las rectas entre esquinas: una
   * recta que roza la jamba daría la puerta por inexistente y el sonido pasaría como si estuviera
   * abierta.
   */
  private route(from: Point, to: Point, a: AcousticCell, b: AcousticCell): Route | null {
    const reach = this.reachFrom(a);
    const target = acousticKey(b.i, b.j, b.f);
    if (!reach.dist.has(target)) return null;
    // Las esquinas dependen de dónde esté el oyente dentro de su celda
    const key = `${target}:${Math.round(from.x * 2)},${Math.round(from.z * 2)}`;
    const cached = this.routes.get(key);
    if (cached) return cached;
    const chain: Point[] = [];
    let doors = 0;
    for (let k: string | undefined = target; k !== undefined; k = reach.prev.get(k)) {
      const c = this.map.cells.get(k)!;
      chain.push({ x: (c.i + 0.5) * CELL, y: c.floor + 1.6, z: (c.j + 0.5) * CELL });
      const via = reach.prev.get(k);
      if (via === undefined) continue;
      const p = this.map.cells.get(via)!;
      const d = STEP.findIndex(([di, dj]) => p.i + di === c.i && p.j + dj === c.j);
      const door = d >= 0 && p.f === c.f ? p.sides[d]?.door : undefined;
      if (door !== undefined && this.closed(door)) doors++;
    }
    chain.reverse();
    chain[0] = from;
    chain[chain.length - 1] = to;
    const corners: Point[] = [];
    let at = 0;
    while (at < chain.length - 1) {
      let next = chain.length - 1;
      while (next > at + 1 && this.trace(chain[at]!, chain[next]!).walls > 0) next--;
      if (next < chain.length - 1) corners.push(chain[next]!);
      at = next;
    }
    const route = { corners, doors };
    // Moverse deja rutas viejas: se tiran de golpe antes de que se acumulen
    if (this.routes.size > 400) this.routes.clear();
    this.routes.set(key, route);
    return route;
  }

  /** Cómo llega a `listener` un sonido que está en `source`. */
  propagate(listener: Point, source: Point, range: Range): Heard {
    // Una fuente pegada a una pared (una puerta, una frase) cuenta del lado del oyente
    const away = Math.hypot(listener.x - source.x, listener.z - source.z) || 1;
    const nudge = Math.min(0.25, away);
    let proxy: Point = {
      x: source.x + ((listener.x - source.x) / away) * nudge,
      y: source.y,
      z: source.z + ((listener.z - source.z) / away) * nudge,
    };
    let extra = 0;
    const a = this.cellAt(listener);
    let b = this.cellAt(proxy);
    if (!b) {
      // Dentro de un túnel (o más allá): se oye por su boca, con lo que quede de túnel por detrás
      const gap = (u: (typeof this.map.tunnels)[number]): number =>
        Math.hypot(
          Math.max(u.minX - source.x, 0, source.x - u.maxX),
          Math.max(u.minZ - source.z, 0, source.z - u.maxZ),
        );
      const t = [...this.map.tunnels].sort((p, q) => gap(p) - gap(q))[0];
      if (t && gap(t) < 160) {
        proxy = t.mouth;
        extra = dist(t.mouth, source);
        b = this.cellAt(proxy);
      }
    }
    const straight = dist(listener, source);
    const open = (): Heard => ({
      gain: attenuation(straight, range),
      cutoff: airCutoff(straight),
      apparent: source,
      wet: Math.min(2.4, 0.35 + straight / 11),
      distance: straight,
    });
    if (!a || !b) return open();

    // Cuánto se ve la fuente: tres rayos, para que al doblar una esquina no cambie de golpe
    const dx = proxy.x - listener.x;
    const dz = proxy.z - listener.z;
    const len = Math.hypot(dx, dz) || 1;
    const rays = [0, -SPREAD, SPREAD].map((s) => {
      const from = {
        x: listener.x - (dz / len) * s,
        y: listener.y,
        z: listener.z + (dx / len) * s,
      };
      // Pegado a una pared, el punto lateral caería al otro lado (o fuera de la estación) y «vería»
      // lo que hay detrás
      const beyond = s !== 0 && !this.cellAt(from);
      const side = s === 0 || beyond ? null : this.trace(listener, from);
      const blocked = beyond || (side !== null && (side.walls > 0 || side.doors > 0));
      return this.trace(blocked ? listener : from, proxy);
    });
    const visible = rays.filter((r) => r.walls === 0);
    const sight = rays[0]!.walls === 0 ? 0.5 + visible.length / 6 : visible.length / 6;
    const doorsInSight = visible.length ? Math.min(...visible.map((r) => r.doors)) : 0;

    // A la vista
    const direct = open();
    direct.distance = dist(listener, proxy) + extra;
    direct.gain = attenuation(direct.distance, range) * DOOR_GAIN ** doorsInSight;
    direct.cutoff = airCutoff(direct.distance);
    if (doorsInSight) direct.cutoff = Math.min(direct.cutoff, DOOR_CUTOFF);
    if (sight >= 1) return direct;

    // Rodeando
    let around: Heard | null = null;
    const route = this.route(listener, proxy, a, b);
    if (route) {
      const { corners, doors } = route;
      const points = [listener, ...corners, proxy];
      let length = extra;
      for (let k = 1; k < points.length; k++) length += dist(points[k - 1]!, points[k]!);
      const bends = Math.min(5, corners.length);
      let cutoff = Math.max(600, airCutoff(length) * CORNER_CUTOFF ** bends);
      if (doors) cutoff = Math.min(cutoff, DOOR_CUTOFF / doors);
      const first = points[1]!;
      const toFirst = dist(listener, first) || 1;
      around = {
        gain: attenuation(length, range) * CORNER_GAIN ** bends * DOOR_GAIN ** Math.min(3, doors),
        cutoff,
        apparent: {
          x: listener.x + ((first.x - listener.x) / toFirst) * length,
          y: listener.y + ((first.y - listener.y) / toFirst) * length,
          z: listener.z + ((first.z - listener.z) / toFirst) * length,
        },
        wet: Math.min(2.8, 0.7 + length / 10),
        distance: length,
      };
    }
    // A través de los muros
    const n = Math.max(1, rays[0]!.walls);
    const through: Heard = {
      gain: attenuation(straight, range) * WALL_GAIN ** n,
      cutoff: WALL_CUTOFF / Math.min(3, n),
      apparent: source,
      wet: 0.25,
      distance: straight,
    };
    const main = around && around.gain >= through.gain ? around : through;
    const other = main === around ? through : around;
    const hidden: Heard = { ...main, gain: Math.hypot(main.gain, other?.gain ?? 0) };
    if (sight <= 0) return hidden;
    const mix = (p: number, q: number): number => p * sight + q * (1 - sight);
    return {
      gain: mix(direct.gain, hidden.gain),
      // El corte, en octavas
      cutoff: Math.exp(mix(Math.log(direct.cutoff), Math.log(hidden.cutoff))),
      apparent: sight >= 0.5 ? direct.apparent : hidden.apparent,
      wet: mix(direct.wet, hidden.wet),
      distance: mix(direct.distance, hidden.distance),
    };
  }

  /** El espacio alrededor del oyente: a qué distancia están las superficies que devuelven el sonido. */
  probe(p: Point): RoomProbe | null {
    const c = this.cellAt(p);
    if (!c) return null;
    const walls = STEP.map(([di, dj], d): number => {
      let { i, j } = c;
      for (let n = 0; n < 24; n++) {
        const cell = this.map.cells.get(acousticKey(i, j, c.f))!;
        const link = cell.sides[d];
        const closed = !link || (link.door !== undefined && this.closed(link.door));
        if (closed) break;
        i += di;
        j += dj;
      }
      const edge = di !== 0 ? (i + (di > 0 ? 1 : 0)) * CELL : (j + (dj > 0 ? 1 : 0)) * CELL;
      return Math.max(0.3, Math.abs(edge - (di !== 0 ? p.x : p.z)));
    }) as RoomProbe['walls'];
    let top = c;
    while (top.up) {
      const above = this.map.cells.get(acousticKey(top.i, top.j, top.f + 1));
      if (!above) break;
      top = above;
    }
    return {
      walls,
      up: Math.max(0.3, top.top - p.y),
      down: Math.max(0.3, p.y - c.floor),
      rt60: this.map.rooms[c.mod]?.rt60 ?? 0.8,
    };
  }
}
