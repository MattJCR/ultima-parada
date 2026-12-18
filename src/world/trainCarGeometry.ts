import type RAPIER from '@dimforge/rapier3d-compat';
import type { Box, TaggedBox, Vec3 } from './stationGeometry';

/**
 * Interior del tren (cajas), sin nada de THREE: dimensiones, colisiones y puntos de interés.
 * Es una escena aparte de las estaciones: el jugador solo está en una de las dos. El vagón
 * no se mueve; la sensación de marcha la dan las ventanas y el vaivén de la cámara.
 *
 * Marco: x a lo ancho (las puertas están en la pared +X), z a lo largo, suelo en y = 0.
 */

export const CAR_WIDTH = 2.8;
export const CAR_HEIGHT = 2.6;
export const CAR_LENGTH = 16;
/** «Un vagón más largo de lo normal» (anomalía, GDD). */
export const CAR_LENGTH_LONG = 28;
/** Posición de las puertas de salida a lo largo del vagón (m, a cada lado del centro). */
export const CAR_DOOR_Z = 3.6;

const T = 0.3; // grosor de paredes, suelo y techo
/** Pasarela entre coches (m de largo) y hueco de la puerta de intercomunicación (m). */
export const GANGWAY = 1.4;
export const PASS_W = 1.2;
export const PASS_H = 1.95;
/** Huecos de las ventanas (m): alféizar y dintel, ancho máximo de cada una y montante entre ellas. */
export const WIN_Y0 = 1.09;
export const WIN_Y1 = 1.98;
const WIN_MAX = 1.75;
const PILLAR = 0.14;
/** Hueco de una puerta de salida y la chapa que queda a cada lado antes de la ventana. */
export const DOOR_W = 1.4;
export const DOOR_H = 2.1;
const DOOR_MARGIN = 0.18;
/** Barras de agarre del techo: a cada lado del pasillo (x = ±) y altura. */
export const RAIL_X = 1.15;
export const RAIL_Y = CAR_HEIGHT - 0.3;
/** Panel de destino: cabe entre las dos barras (no lo cruzan) y va en una caja pegada al testero. */
export const SIGN_W = 2;
export const SIGN_H = 0.5;
export const SIGN_Y = 2.28;
export const SIGN_CASE_D = 0.08;

export interface CarGeometry {
  /** Largo del coche en el que se sube (el de `spawn`, centrado en z = 0). */
  length: number;
  /** Cuántos coches tiene el convoy y cuál es el del jugador (0 = cabeza). */
  cars: number;
  index: number;
  /** Extremos del convoy a lo largo de z (cara exterior de los testeros). */
  span: { min: number; max: number };
  /** Centro y largo de cada coche (índice 0 = cabeza). */
  layout: { z: number; length: number }[];
  floor: TaggedBox[];
  ceiling: TaggedBox[];
  walls: TaggedBox[];
  benches: TaggedBox[];
  /** Puertas cerradas con ventanilla y pasarelas entre coches (solo visuales): chapa, fuelle, hoja. */
  gangway: TaggedBox[];
  /** Barras verticales junto a las puertas (con colisión en el coche del jugador). */
  poles: Box[];
  /** Detalles solo visuales: umbrales de las puertas y divisores de los asientos. */
  trim: TaggedBox[];
  /** Carteles sobre las ventanas: plano de línea o publicidad (`n` distingue el dibujo). */
  panels: { box: Box; kind: 'map' | 'ad'; side: -1 | 1; n: number }[];
  /** Huecos de ventana en las paredes laterales: el cristal (solo visual) de cada uno. */
  windows: { side: -1 | 1; box: Box }[];
  /**
   * Plazas del coche del jugador: `point` = donde se mira para sentarse (sobre el cojín), `eyes` =
   * a qué altura quedan los ojos y `yaw` = hacia dónde se mira sentado (hacia el pasillo).
   */
  seats: { point: Vec3; eyes: Vec3; yaw: number }[];
  /** Puertas de salida (pared +X), dos por coche: caja visual y punto donde se interactúa. */
  doors: { box: Box; point: Vec3 }[];
  /**
   * Paneles de destino, uno en cada extremo de cada coche mirando hacia dentro: la pantalla (`box`)
   * y la carcasa que la sujeta al testero. `facing` = signo de z del extremo en el que están.
   */
  signs: { box: Box; mount: Box; facing: 1 | -1 }[];
  fixtures: Vec3[];
  /** Cajas con colisión. */
  solids: Box[];
  /** Dónde aparece el jugador al subir (junto a una puerta, mirando hacia dentro). */
  spawn: Vec3;
  spawnYaw: number;
}

/** Los huecos de ventana de una pared, como tramos [z0, z1] respecto al centro de un coche de largo `L`. */
export function windowSpans(L: number): [number, number][] {
  const edge = L / 2 - 0.55;
  const blocked = DOOR_W / 2 + DOOR_MARGIN;
  const free: [number, number][] = [
    [-edge, -CAR_DOOR_Z - blocked],
    [-CAR_DOOR_Z + blocked, CAR_DOOR_Z - blocked],
    [CAR_DOOR_Z + blocked, edge],
  ];
  const out: [number, number][] = [];
  for (const [a, b] of free) {
    const n = Math.max(1, Math.ceil((b - a + PILLAR) / (WIN_MAX + PILLAR)));
    const w = (b - a - PILLAR * (n - 1)) / n;
    for (let i = 0; i < n; i++) out.push([a + i * (w + PILLAR), a + i * (w + PILLAR) + w]);
  }
  return out;
}

interface Hole {
  z0: number;
  z1: number;
  y0: number;
  y1: number;
}

/** Las cajas de una pared (tramo z ∈ [`from`, `to`], y ∈ [0, `H`]) sin sus huecos. */
function pierced(from: number, to: number, H: number, holes: readonly Hole[]): Hole[] {
  const cuts = [...new Set([from, to, ...holes.flatMap((h) => [h.z0, h.z1])])].sort(
    (a, b) => a - b,
  );
  const out: Hole[] = [];
  let open: Hole[] = []; // cajas del tramo anterior, por si se pueden alargar
  for (let i = 0; i + 1 < cuts.length; i++) {
    const z0 = cuts[i]!;
    const z1 = cuts[i + 1]!;
    const here = holes
      .filter((h) => h.z0 < z1 - 1e-6 && h.z1 > z0 + 1e-6)
      .sort((a, b) => a.y0 - b.y0);
    const solid: [number, number][] = [];
    let y = 0;
    for (const h of here) {
      if (h.y0 > y + 1e-6) solid.push([y, h.y0]);
      y = Math.max(y, h.y1);
    }
    if (y < H - 1e-6) solid.push([y, H]);
    open = solid.map(([y0, y1]) => {
      const same = open.find((o) => o.y0 === y0 && o.y1 === y1 && Math.abs(o.z1 - z0) < 1e-6);
      if (same) {
        same.z1 = z1;
        return same;
      }
      const box = { z0, z1, y0, y1 };
      out.push(box);
      return box;
    });
  }
  return out;
}

/**
 * Interior de un convoy de `cars` coches. El jugador sube al número `index` (0 = cabeza), que
 * queda centrado en z = 0 y es el único que puede ser «largo»; la cabeza está hacia +z. Los
 * coches están unidos por pasarelas, pero la puerta que los separa está cerrada y solo tiene una
 * ventanilla: se ve el siguiente coche y no se puede pasar. Solo el coche del jugador tiene
 * colisión.
 */
export function computeCarGeometry(
  opts: { long?: boolean; cars?: number; index?: number } = {},
): CarGeometry {
  const n = Math.max(1, opts.cars ?? 1);
  const index = Math.max(0, Math.min(n - 1, opts.index ?? 0));
  const W = CAR_WIDTH;
  const H = CAR_HEIGHT;
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number): Box => ({
    x,
    y,
    z,
    sx,
    sy,
    sz,
  });

  const lens = Array.from({ length: n }, (_, i) =>
    i === index && opts.long ? CAR_LENGTH_LONG : CAR_LENGTH,
  );
  // Centro de cada coche en z
  const zc: number[] = new Array(n).fill(0);
  const gap = (a: number, b: number) =>
    (lens[a] as number) / 2 + 2 * T + GANGWAY + (lens[b] as number) / 2;
  for (let i = index - 1; i >= 0; i--) zc[i] = (zc[i + 1] as number) + gap(i + 1, i);
  for (let i = index + 1; i < n; i++) zc[i] = (zc[i - 1] as number) - gap(i - 1, i);

  const floor: TaggedBox[] = [];
  const ceiling: TaggedBox[] = [];
  const walls: TaggedBox[] = [];
  const benches: TaggedBox[] = [];
  const gangway: TaggedBox[] = [];
  const windows: CarGeometry['windows'] = [];
  const doors: CarGeometry['doors'] = [];
  const signs: CarGeometry['signs'] = [];
  const fixtures: Vec3[] = [];
  const solids: Box[] = [];
  const poles: Box[] = [];
  const trim: TaggedBox[] = [];
  const panels: CarGeometry['panels'] = [];
  const seats: CarGeometry['seats'] = [];

  for (let i = 0; i < n; i++) {
    const L = lens[i] as number;
    const z0 = zc[i] as number;
    const mine = i === index; // solo el coche del jugador tiene colisión; los demás se ven y ya
    const solid = (b: Box): void => void (mine && solids.push(b));
    floor.push({ ...box(0, -T / 2, z0, W + 2 * T, T, L + 2 * T), mat: 'floor' });
    solid(box(0, -T / 2, z0, W + 2 * T, T, L + 2 * T));
    solid(box(0, H + T / 2, z0, W + 2 * T, T, L + 2 * T));
    for (const s of [-1, 1]) {
      solid(box(s * (W / 2 + T / 2), H / 2, z0, T, H, L + 2 * T));
      solid(box(0, H / 2, z0 + s * (L / 2 + T / 2), W, H, T)); // testero entero, con o sin puerta
    }
    ceiling.push({ ...box(0, H + T / 2, z0, W + 2 * T, T, L + 2 * T), mat: 'ceil' });
    // Paredes laterales con sus huecos: ventanas a los dos lados y puertas en +x
    const spans = windowSpans(L);
    for (const s of [-1, 1] as const) {
      const holes: Hole[] = spans.map(([a, b]) => ({ z0: a, z1: b, y0: WIN_Y0, y1: WIN_Y1 }));
      if (s === 1)
        for (const dz of [-CAR_DOOR_Z, CAR_DOOR_Z])
          holes.push({ z0: dz - DOOR_W / 2, z1: dz + DOOR_W / 2, y0: 0, y1: DOOR_H });
      for (const piece of pierced(-L / 2 - T, L / 2 + T, H, holes))
        walls.push({
          ...box(
            s * (W / 2 + T / 2),
            (piece.y0 + piece.y1) / 2,
            z0 + (piece.z0 + piece.z1) / 2,
            T,
            piece.y1 - piece.y0,
            piece.z1 - piece.z0,
          ),
          mat: 'wall',
        });
      for (const [a, b] of spans)
        windows.push({
          side: s,
          box: box(
            s * (W / 2 + 0.06),
            (WIN_Y0 + WIN_Y1) / 2,
            z0 + (a + b) / 2,
            0.01,
            WIN_Y1 - WIN_Y0,
            b - a,
          ),
        });
    }
    // Testeros: cerrados en los extremos del convoy; con hueco de paso hacia el coche vecino
    for (const s of [-1, 1]) {
      const z = z0 + s * (L / 2 + T / 2);
      const open = s === 1 ? i > 0 : i < n - 1; // +z = hacia la cabeza (índices menores)
      if (!open) {
        walls.push({ ...box(0, H / 2, z, W, H, T), mat: 'wall' });
        continue;
      }
      const jamb = (W - PASS_W) / 2;
      for (const q of [-1, 1])
        walls.push({ ...box(q * (PASS_W / 2 + jamb / 2), H / 2, z, jamb, H, T), mat: 'wall' });
      walls.push({ ...box(0, (PASS_H + H) / 2, z, PASS_W, H - PASS_H, T), mat: 'wall' });
      // Puerta de intercomunicación CERRADA: hoja con una ventanilla (0,8 × 0,7 m) por la que se
      // ve el coche siguiente. No se puede abrir; la colisión es el testero entero (ver `solids`)
      const D = 0.1;
      const win = { w: 0.8, y0: 0.95, y1: 1.65 };
      const stile = (PASS_W - win.w) / 2;
      gangway.push(
        { ...box(0, win.y0 / 2, z, PASS_W, win.y0, D), mat: 'doorpanel' },
        { ...box(0, (win.y1 + PASS_H) / 2, z, PASS_W, PASS_H - win.y1, D), mat: 'doorpanel' },
        ...[-1, 1].map((q) => ({
          ...box(q * (win.w / 2 + stile / 2), (win.y0 + win.y1) / 2, z, stile, win.y1 - win.y0, D),
          mat: 'doorpanel',
        })),
      );
    }
    // Asientos a lo largo de las paredes; en la de las puertas se dejan libres los accesos
    for (let z = -(L / 2 - 1.3); z <= L / 2 - 1.3 + 1e-9; z += 2.2) {
      for (const side of [-1, 1]) {
        if (side === 1 && Math.abs(Math.abs(z) - CAR_DOOR_Z) < 2.1) continue;
        // Colisión: el bloque entero (0,5 m); visual: cojín, respaldo contra la pared y divisores
        solid(box(side * (W / 2 - 0.25), 0.225, z0 + z, 0.5, 0.45, 2));
        benches.push({ ...box(side * (W / 2 - 0.29), 0.225, z0 + z, 0.42, 0.45, 2), mat: 'prop' });
        benches.push({
          ...box(side * (W / 2 - 0.07), 0.76, z0 + z, 0.12, 0.62, 2),
          mat: 'seatback',
        });
        // Dos plazas por banco, a los lados del centro
        if (mine)
          for (const q of [-0.4, 0.4])
            seats.push({
              point: { x: side * (W / 2 - 0.3), y: 0.5, z: z0 + z + q },
              eyes: { x: side * (W / 2 - 0.45), y: 1.15, z: z0 + z + q },
              yaw: (side * Math.PI) / 2,
            });
        // Reposabrazos: un tubo doblado (el brazo y su pata), no una tabla
        for (const q of [-0.67, 0.67]) {
          const arm = box(side * (W / 2 - 0.27), 0.68, z0 + z + q, 0.36, 0.035, 0.05);
          const leg = box(side * (W / 2 - 0.44), 0.56, z0 + z + q, 0.035, 0.22, 0.05);
          trim.push({ ...arm, mat: 'metal' }, { ...leg, mat: 'metal' });
        }
      }
    }
    for (const dz of [-CAR_DOOR_Z, CAR_DOOR_Z]) {
      // Barras verticales a cada lado de la puerta y umbral de chapa
      for (const q of [-1, 1]) {
        const pole = box(1.0, H / 2, z0 + dz + q * 1.0, 0.06, H, 0.06);
        poles.push(pole);
        solid(pole);
      }
      trim.push({ ...box(W / 2 - 0.25, 0.012, z0 + dz, 0.5, 0.024, 1.4), mat: 'plate' });
      doors.push({
        box: box(W / 2 - 0.05, DOOR_H / 2, z0 + dz, 0.08, DOOR_H, DOOR_W),
        point: { x: W / 2 - 0.1, y: 1.35, z: z0 + dz },
      });
    }
    // Plano de línea (centrado) y publicidad (hacia los extremos) sobre las ventanas, en ambos lados
    for (const side of [-1, 1] as const) {
      const x = side * (W / 2 - 0.015);
      panels.push({ box: box(x, 2.2, z0, 0.02, 0.3, 4.4), kind: 'map', side, n: 0 });
      for (const [k, dz] of [-6.2, 6.2].entries())
        if (L / 2 - Math.abs(dz) >= 1.6)
          panels.push({
            box: box(x, 2.2, z0 + dz, 0.02, 0.3, 2.8),
            kind: 'ad',
            side,
            n: k + (side > 0 ? 2 : 0),
          });
    }
    // El panel de destino, sobre el hueco del testero: la carcasa toca la pared y la pantalla la cubre
    for (const facing of [1, -1] as const) {
      const wall = z0 + (facing * L) / 2;
      signs.push({
        mount: box(
          0,
          SIGN_Y,
          wall - (facing * SIGN_CASE_D) / 2,
          SIGN_W + 0.08,
          SIGN_H + 0.08,
          SIGN_CASE_D,
        ),
        box: box(0, SIGN_Y, wall - facing * (SIGN_CASE_D + 0.005), SIGN_W, SIGN_H, 0.01),
        facing,
      });
    }
    for (let z = -L / 2 + 2; z <= L / 2 - 2 + 1e-9; z += 4)
      fixtures.push({ x: 0, y: H - 0.05, z: z0 + z });

    // Pasarela hacia el coche siguiente (más atrás): chapa, fuelle y una luz
    if (i < n - 1) {
      const g = z0 - (L / 2 + T + GANGWAY / 2);
      const inner = PASS_W / 2 + 0.05;
      gangway.push(
        { ...box(0, -0.05, g, PASS_W + 0.6, 0.1, GANGWAY), mat: 'plate' },
        { ...box(-inner, PASS_H / 2, g, 0.1, PASS_H, GANGWAY), mat: 'bellows' },
        { ...box(inner, PASS_H / 2, g, 0.1, PASS_H, GANGWAY), mat: 'bellows' },
        { ...box(0, PASS_H + 0.05, g, PASS_W + 0.5, 0.1, GANGWAY), mat: 'bellows' },
      );
      fixtures.push({ x: 0, y: PASS_H - 0.05, z: g });
    }
  }

  const first = (zc[0] as number) + (lens[0] as number) / 2 + T;
  const last = (zc[n - 1] as number) - (lens[n - 1] as number) / 2 - T;
  return {
    length: lens[index] as number,
    cars: n,
    index,
    span: { min: last, max: first },
    layout: zc.map((z, i) => ({ z, length: lens[i] as number })),
    floor,
    ceiling,
    walls,
    benches,
    poles,
    trim,
    panels,
    gangway,
    windows,
    seats,
    doors,
    signs,
    fixtures,
    solids,
    spawn: { x: 0, y: 0.02, z: CAR_DOOR_Z },
    spawnYaw: Math.PI / 2, // mira hacia −X, hacia dentro
  };
}

/** Colliders de Rapier del vagón (cuerpo fijo). */
export function createCarPhysics(
  R: typeof RAPIER,
  world: RAPIER.World,
  geo: CarGeometry,
): { body: RAPIER.RigidBody; dispose(w: RAPIER.World): void } {
  const body = world.createRigidBody(R.RigidBodyDesc.fixed());
  for (const b of geo.solids) {
    world.createCollider(
      R.ColliderDesc.cuboid(b.sx / 2, b.sy / 2, b.sz / 2).setTranslation(b.x, b.y, b.z),
      body,
    );
  }
  return { body, dispose: (w) => w.removeRigidBody(body) };
}
