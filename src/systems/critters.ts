/**
 * Bichos: ratas y cucarachas por el suelo y moscas en el aire, sobre todo junto a la basura y el
 * atrezzo. No se pueden atrapar: si te acercas corren a meterse en una papelera, un cajón o un
 * mueble cerrado por abajo (nunca bajo un asiento ni bajo nada con patas que deje ver a través) y
 * ahí desaparecen; al rato, si te has ido, vuelven a salir de dentro. Sin THREE ni audio: aquí se
 * decide dónde están; el dibujo está en `world/critterMesh.ts`.
 */
import { BODIES } from '../world/remains';
import { Random, subSeed } from '../core/prng';
import type { Placement, PieceName } from '../world/kitSpec';
import type { StationGeometry, Vec3 } from '../world/stationGeometry';

export type CritterKind = 'rat' | 'roach' | 'fly';

interface Furniture {
  /** Cuánto atrae a los bichos. */
  weight: number;
  /** Fondo (m) desde la cara del muro: su interior queda a media profundidad. */
  depth: number;
  /** Por dónde se entra por arriba (m), si se trepa: las moscas y las ratas a la papelera. */
  top?: number;
}

/**
 * Lo que atrae a los bichos y a la vez les sirve de escondite: solo cosas cerradas por abajo. Los
 * bancos, las estanterías, el carro de la fregona o las tuberías dejan ver a través y no valen.
 */
export const HIDEOUTS: Partial<Record<PieceName, Furniture>> = {
  bin: { weight: 4, depth: 0.54, top: 0.8 },
  crates: { weight: 2.5, depth: 0.95 },
  kitchenette: { weight: 2, depth: 0.65 },
  luggage_pile: { weight: 2, depth: 0.8 },
  vending: { weight: 1.5, depth: 0.8 },
  fridge: { weight: 1, depth: 0.7 },
  machinery: { weight: 1, depth: 1 },
  cabinet: { weight: 0.8, depth: 0.5 },
  locker_bank: { weight: 0.7, depth: 0.5 },
  ticket: { weight: 0.5, depth: 0.46 },
};

/** Un escondite: la boca, en el suelo delante del mueble, y el punto de dentro donde desaparece. */
export interface Refuge {
  piece: PieceName;
  mouth: Vec3;
  inside: Vec3;
  /** Altura sobre el suelo a la que se cuela, si entra por arriba. */
  top: number | null;
}

export interface Traits {
  /** Velocidad paseando y huyendo (m/s). Huyendo, más que el jugador corriendo (4). */
  walk: number;
  flee: number;
  /** A qué distancia del jugador echa a correr (m). */
  scare: number;
  /** Hasta dónde se aleja de su sitio paseando (m). */
  range: number;
}

export const TRAITS: Record<CritterKind, Traits> = {
  rat: { walk: 0.6, flee: 5.2, scare: 3.2, range: 2.2 },
  roach: { walk: 0.3, flee: 4.6, scare: 1.8, range: 1.2 },
  fly: { walk: 0.9, flee: 4.8, scare: 1.5, range: 0.55 },
};

/** Paso de la rejilla por la que buscan camino (m) y hasta dónde buscan. */
const GRID = 0.2;
const REACH = 9;
/** Delante del mueble, cuánto queda la boca (m). */
const MOUTH = 0.24;
/** El jugador tiene que estar al menos así de lejos de su sitio para que vuelva a asomar. */
const COMEBACK_DISTANCE = 6;

export interface CritterSpec {
  kind: CritterKind;
  /** El mueble del que sale (y junto al que merodea). */
  home: Refuge;
  seed: number;
}

export interface CritterPlan {
  critters: CritterSpec[];
  /** Muebles en los que puede meterse un bicho que huye. */
  hides: Refuge[];
}

/** Las piezas de pared tienen el origen en el muro: su sitio está por delante. */
const front = (p: Placement, out: number): Vec3 => ({
  x: p.x + Math.sin(p.yaw) * out,
  y: p.y,
  z: p.z + Math.cos(p.yaw) * out,
});

/** Qué estaciones tienen bichos, de qué clase y dónde. Sale de la semilla. */
export function planCritters(geometry: StationGeometry, seed: number, level: number): CritterPlan {
  const rng = new Random(subSeed(seed, `critters:${geometry.stationId}`));
  const free = walkable(geometry);
  const spots: (Refuge & { weight: number })[] = [];
  for (const p of geometry.pieces) {
    const f = HIDEOUTS[p.piece];
    if (!f) continue;
    const mouth = front(p, f.depth + MOUTH);
    // Sin sitio delante (encajonado contra otra cosa) no sirve
    if (!free(mouth.x, mouth.y, mouth.z)) continue;
    spots.push({
      piece: p.piece,
      mouth,
      inside: front(p, f.depth / 2),
      top: f.top ?? null,
      weight: f.weight,
    });
  }
  const hides: Refuge[] = spots.map(({ piece, mouth, inside, top }) => ({
    piece,
    mouth,
    inside,
    top,
  }));
  const critters: CritterSpec[] = [];
  // Sobre los cuerpos, moscas siempre
  for (const p of geometry.pieces) {
    if (!(p.piece in BODIES) || p.piece === 'skeleton') continue;
    const mouth = front(p, 0.45);
    // Para las moscas el cuerpo es un sitio más; ratas y cucarachas no lo usan de escondite
    const home: Refuge = { piece: p.piece, mouth, inside: front(p, 0.3), top: null };
    hides.push(home);
    const count = rng.int(4, 7);
    for (let i = 0; i < count; i++) critters.push({ kind: 'fly', home, seed: rng.int(1, 2 ** 30) });
  }
  // No todas las estaciones: menos arriba, más en las profundas
  if (!spots.length || !rng.chance(0.45 + 0.12 * level)) return { critters, hides };

  const weights = spots.map((s) => s.weight);
  const pickSpot = (): Refuge => hides[spots.indexOf(rng.weighted(spots, weights))]!;
  const add = (kind: CritterKind, count: number, home: Refuge): void => {
    for (let i = 0; i < count; i++) critters.push({ kind, home, seed: rng.int(1, 2 ** 30) });
  };
  const rats = rng.int(1, 3);
  for (let i = 0; i < rats; i++) add('rat', 1, pickSpot());
  const nests = rng.int(0, 2);
  for (let i = 0; i < nests; i++) add('roach', rng.int(2, 4), pickSpot());
  // Las moscas, a la basura
  const bins = hides.filter((h) => h.piece === 'bin');
  const swarms = bins.length ? rng.int(0, 2) : 0;
  for (let i = 0; i < swarms; i++) add('fly', rng.int(3, 5), rng.pick(bins));
  return { critters, hides };
}

/** Dónde se puede pisar: sobre un suelo y fuera de cualquier caja sólida. */
export function walkable(geometry: StationGeometry): (x: number, y: number, z: number) => boolean {
  return (x, y, z) => {
    const floor = geometry.floors.some(
      (b) =>
        Math.abs(x - b.x) <= b.sx / 2 &&
        Math.abs(z - b.z) <= b.sz / 2 &&
        Math.abs(b.y + b.sy / 2 - y) < 0.12,
    );
    if (!floor) return false;
    return !geometry.solids.some(
      (b) =>
        Math.abs(x - b.x) < b.sx / 2 &&
        Math.abs(z - b.z) < b.sz / 2 &&
        b.y - b.sy / 2 < y + 0.15 &&
        b.y + b.sy / 2 > y + 0.03,
    );
  };
}

export interface Critter {
  kind: CritterKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  visible: boolean;
  /** `enter` y `emerge`: metiéndose en un mueble o saliendo de él. */
  state: 'roam' | 'flee' | 'enter' | 'hidden' | 'emerge';
}

export interface CritterSound {
  sound: 'rat-squeak' | 'skitter' | 'fly-buzz';
  at: Vec3;
}

interface Mind {
  body: Critter;
  home: Refuge;
  rng: Random;
  goal: Vec3;
  /** Dónde se va a meter (huyendo) o de dónde sale. */
  refuge: Refuge;
  /** El camino hasta su boca. */
  path: Vec3[];
  /** Segundos quieta antes de volver a moverse (paseando) o hasta volver a asomar (escondida). */
  wait: number;
  buzz: number;
}

export interface CritterSim {
  readonly critters: readonly Critter[];
  /** `player`: sus pies. Devuelve lo que se ha oído en este paso. */
  update(dt: number, player: Vec3): readonly CritterSound[];
}

export function createCritterSim(plan: CritterPlan, geometry: StationGeometry): CritterSim {
  const free = walkable(geometry);
  const sounds: CritterSound[] = [];

  /** Un punto transitable alrededor de `home` (o el propio `home` si no hay). */
  const around = (rng: Random, home: Vec3, range: number): Vec3 => {
    for (let i = 0; i < 12; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0.25, range);
      const p = { x: home.x + Math.cos(a) * r, y: home.y, z: home.z + Math.sin(a) * r };
      if (free(p.x, p.y, p.z)) return p;
    }
    return home;
  };

  const air = (rng: Random, home: Vec3): Vec3 => ({
    x: home.x + rng.range(-TRAITS.fly.range, TRAITS.fly.range),
    y: home.y + rng.range(0.7, 1.45),
    z: home.z + rng.range(-TRAITS.fly.range, TRAITS.fly.range),
  });

  const minds: Mind[] = [];
  for (const spec of plan.critters) {
    const rng = new Random(spec.seed);
    const fly = spec.kind === 'fly';
    const mouth = spec.home.mouth;
    const start = fly ? air(rng, mouth) : around(rng, mouth, TRAITS[spec.kind].range);
    minds.push({
      body: {
        kind: spec.kind,
        ...start,
        yaw: rng.range(0, Math.PI * 2),
        visible: true,
        state: 'roam',
      },
      home: spec.home,
      refuge: spec.home,
      path: [],
      rng,
      goal: start,
      wait: rng.range(0, 2),
      buzz: rng.range(0.2, 2),
    });
  }

  // Lo pisable, apuntado casilla a casilla según se va preguntando
  const cells = new Map<string, boolean>();
  const open = (i: number, j: number, y: number): boolean => {
    const key = `${i},${j},${y.toFixed(1)}`;
    let value = cells.get(key);
    if (value === undefined) cells.set(key, (value = free(i * GRID, y, j * GRID)));
    return value;
  };

  /** El camino por el suelo de `from` a `to` (puntos cada `GRID`), o `null` si no se llega. */
  const route = (from: Vec3, to: Vec3): Vec3[] | null => {
    const y = to.y;
    const start = [Math.round(from.x / GRID), Math.round(from.z / GRID)] as const;
    const goal = [Math.round(to.x / GRID), Math.round(to.z / GRID)] as const;
    const limit = Math.round(REACH / GRID);
    const back = new Map<string, readonly [number, number]>([[start.join(), start]]);
    const queue: (readonly [number, number])[] = [start];
    for (let head = 0; head < queue.length; head++) {
      const [i, j] = queue[head]!;
      if (Math.abs(i - goal[0]) <= 1 && Math.abs(j - goal[1]) <= 1) {
        const path: Vec3[] = [to];
        for (let n = queue[head]!; n.join() !== start.join(); n = back.get(n.join())!)
          path.unshift({ x: n[0] * GRID, y, z: n[1] * GRID });
        return path;
      }
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        const next = [i + di, j + dj] as const;
        const key = next.join();
        if (back.has(key) || Math.abs(next[0] - start[0]) > limit) continue;
        if (Math.abs(next[1] - start[1]) > limit || !open(next[0], next[1], y)) continue;
        // En diagonal, sin cortar la esquina de un mueble
        if (di && dj && (!open(i + di, j, y) || !open(i, j + dj, y))) continue;
        back.set(key, queue[head]!);
        queue.push(next);
      }
    }
    return null;
  };

  /**
   * A qué mueble huye: cuanto más lejos del jugador y menos lejos del bicho, mejor. Los que dan
   * hacia el jugador, al final. Las moscas van a las papeleras.
   */
  const flee = (m: Mind, player: Vec3): void => {
    const b = m.body;
    const ranked = [m.home, ...plan.hides]
      .filter((h) => Math.abs(h.mouth.y - m.home.mouth.y) < 0.5)
      .filter((h) =>
        b.kind === 'fly' ? h.piece === 'bin' || h.piece in BODIES : !(h.piece in BODIES),
      )
      .map((h) => {
        const mine = Math.hypot(h.mouth.x - b.x, h.mouth.z - b.z);
        const theirs = Math.hypot(h.mouth.x - player.x, h.mouth.z - player.z);
        return { h, mine, score: theirs - mine * 1.4 - (theirs < mine ? 10 : 0) };
      })
      .filter((c) => c.mine <= REACH)
      .sort((x, y) => y.score - x.score);
    b.state = 'flee';
    if (b.kind === 'fly') {
      m.refuge = ranked[0]?.h ?? m.home;
      m.path = [];
      return;
    }
    for (const { h } of ranked.slice(0, 6)) {
      const path = route(b, h.mouth);
      if (!path) continue;
      m.refuge = h;
      m.path = path;
      return;
    }
    // No hay por dónde: corre a donde pueda y vuelve a intentarlo
    b.state = 'roam';
    m.goal = around(m.rng, { x: b.x, y: m.home.mouth.y, z: b.z }, 2);
    m.wait = 0;
  };

  const hide = (m: Mind): void => {
    m.body.state = 'hidden';
    m.body.visible = false;
    m.wait = m.rng.range(14, 40);
  };

  /** Avanza `distance` en línea recta hacia `goal` (en el aire o metiéndose en un mueble). */
  const glide = (b: Critter, goal: Vec3, distance: number): boolean => {
    const dx = goal.x - b.x;
    const dy = goal.y - b.y;
    const dz = goal.z - b.z;
    const d = Math.hypot(dx, dy, dz);
    const k = d > 0 ? Math.min(1, distance / d) : 0;
    b.x += dx * k;
    b.y += dy * k;
    b.z += dz * k;
    if (Math.hypot(dx, dz) > 0.01) b.yaw = Math.atan2(dx, dz);
    return d - distance <= 0.02;
  };

  /** Avanza por el suelo hacia `goal`, rodeando lo que estorbe. `false` si no hay por dónde. */
  const step = (m: Mind, goal: Vec3, distance: number): boolean => {
    const b = m.body;
    const dx = goal.x - b.x;
    const dz = goal.z - b.z;
    const left = Math.hypot(dx, dz);
    if (left < 1e-4) return true;
    const heading = Math.atan2(dx, dz);
    const reach = Math.min(distance, left);
    for (const turn of [0, 0.6, -0.6, 1.3, -1.3]) {
      const x = b.x + Math.sin(heading + turn) * reach;
      const z = b.z + Math.cos(heading + turn) * reach;
      // De a poquito, para no saltarse un mueble estrecho
      const y = m.home.mouth.y;
      if (!free((b.x + x) / 2, y, (b.z + z) / 2) || !free(x, y, z)) continue;
      b.x = x;
      b.z = z;
      b.yaw = heading + turn;
      return true;
    }
    return false;
  };

  /** Sigue el camino hasta la boca del mueble; `true` al llegar. */
  const follow = (m: Mind, distance: number): boolean => {
    const b = m.body;
    let left = distance;
    while (left > 0 && m.path.length > 0) {
      const next = m.path[0]!;
      const d = Math.hypot(next.x - b.x, next.z - b.z);
      if (d > 1e-4) {
        // Mira un poco más adelante: con ocho direcciones de rejilla daría bandazos
        const ahead = m.path[Math.min(3, m.path.length - 1)]!;
        b.yaw = Math.atan2(ahead.x - b.x, ahead.z - b.z);
      }
      if (d <= left) {
        b.x = next.x;
        b.z = next.z;
        left -= d;
        m.path.shift();
      } else {
        b.x += ((next.x - b.x) / d) * left;
        b.z += ((next.z - b.z) / d) * left;
        left = 0;
      }
    }
    return m.path.length === 0;
  };

  /** El punto de dentro del mueble por el que desaparece o aparece. */
  const inner = (r: Refuge, kind: CritterKind): Vec3 => ({
    x: r.inside.x,
    y: r.inside.y + (r.top === null ? 0 : r.top + (kind === 'fly' ? -0.1 : 0)),
    z: r.inside.z,
  });

  return {
    critters: minds.map((m) => m.body),
    update(dt, player) {
      sounds.length = 0;
      for (const m of minds) {
        const b = m.body;
        const t = TRAITS[b.kind];
        const floorY = m.home.mouth.y;
        const sameFloor = Math.abs(player.y - floorY) < 1.5;
        const near = sameFloor ? Math.hypot(player.x - b.x, player.z - b.z) : Infinity;

        if (b.state === 'hidden') {
          m.wait -= dt;
          const out = m.refuge.mouth;
          const gone =
            !sameFloor || Math.hypot(player.x - out.x, player.z - out.z) > COMEBACK_DISTANCE;
          if (m.wait > 0 || !gone) continue;
          // Sale de dentro del mueble en el que se metió
          Object.assign(b, inner(m.refuge, b.kind), { state: 'emerge', visible: true });
          continue;
        }

        if (b.state === 'emerge') {
          if (!glide(b, m.refuge.mouth, t.walk * 1.5 * dt)) continue;
          b.state = 'roam';
          m.home = m.refuge;
          m.goal = b.kind === 'fly' ? air(m.rng, m.home.mouth) : m.home.mouth;
          continue;
        }

        if (b.state === 'enter') {
          if (glide(b, inner(m.refuge, b.kind), t.flee * dt)) hide(m);
          continue;
        }

        if (b.state === 'roam' && near < t.scare) {
          flee(m, player);
          if (b.kind === 'rat')
            sounds.push({ sound: 'rat-squeak', at: { x: b.x, y: b.y, z: b.z } });
          if (b.kind === 'roach') sounds.push({ sound: 'skitter', at: { x: b.x, y: b.y, z: b.z } });
        }

        if (b.state === 'flee') {
          if (b.kind === 'fly') {
            const r = m.refuge;
            const over = { x: r.inside.x, y: r.inside.y + (r.top ?? 0.8) + 0.15, z: r.inside.z };
            if (glide(b, over, t.flee * dt)) b.state = 'enter';
          } else if (follow(m, t.flee * dt)) b.state = 'enter';
          continue;
        }

        if (b.kind === 'fly') {
          m.buzz -= dt;
          if (m.buzz <= 0) {
            m.buzz = m.rng.range(3, 8); // con varias moscas ya suena seguido
            if (near < 5) sounds.push({ sound: 'fly-buzz', at: { x: b.x, y: b.y, z: b.z } });
          }
          if (Math.hypot(m.goal.x - b.x, m.goal.y - b.y, m.goal.z - b.z) < 0.05)
            m.goal = air(m.rng, m.home.mouth);
          glide(b, m.goal, t.walk * dt);
          continue;
        }
        // Paseando: a trompicones, parándose a olisquear
        if (m.wait > 0) {
          m.wait -= dt;
          continue;
        }
        const arrived = Math.hypot(m.goal.x - b.x, m.goal.z - b.z) < 0.08;
        if (arrived || !step(m, m.goal, t.walk * dt)) {
          m.goal = around(m.rng, m.home.mouth, t.range);
          m.wait = m.rng.range(0.2, 2.5);
        }
      }
      return sounds;
    },
  };
}
