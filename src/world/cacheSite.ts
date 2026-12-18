import { Random, hashString } from '../core/prng';
import { lockedRoom } from '../gen/caches';
import { CELL, DIR_VEC, FLOOR_H, type Vec } from '../gen/geometry';
import type { Connector } from '../gen/modules';
import type { Station } from '../gen/types';
import type { WorldSpots } from '../gen/worldAnomalies';
import type { Box, Vec3 } from './stationGeometry';

/**
 * Dónde va el escondite con minipuzle de una estación (ver `gen/caches.ts`): una persiana en la
 * puerta de una sala sin salida o, si no hay, una taquilla contra una pared libre. Sin Three.js.
 */
export interface CacheSite {
  type: 'gate' | 'locker';
  /** Origen de la pieza (suelo): centro del paso, o la cara del muro. */
  x: number;
  /** Suelo de su planta (m). */
  y: number;
  z: number;
  yaw: number;
  /** Hacia dónde se abre o se usa (unitario en XZ). */
  normal: { x: number; z: number };
  /** Panel con el que se abre: dorso contra la pared, a la altura de su centro. */
  panel: Vec3 & { yaw: number };
  /** Punto al que se apunta para resolver el puzle (el frente del panel). */
  use: Vec3;
  /** Punto del suelo o de la balda donde queda el premio. */
  item: Vec3;
  /** Collider que cierra la sala hasta que se resuelve (solo la persiana). */
  barrier?: Box;
}

export const LOCKER_W = 0.9;
export const LOCKER_D = 0.44;
export const LOCKER_H = 1.9;
/** Separación mínima (m) entre la taquilla y los sitios que quedan para las anomalías. */
const CLEAR_AROUND = 1.6;
/** Medio lado (m) del hueco libre que necesita el premio en el suelo. */
const ITEM_CLEAR = 0.3;

/** Panel del puzle (m): tamaño de su caja y altura de su centro. */
export const PANEL_W = 0.36;
export const PANEL_H = 0.46;
export const PANEL_D = 0.1;
export const PANEL_Y = 1.3;

/**
 * El primer sitio de la lista donde cabe el panel: pared justo detrás y nada delante.
 * `face`: hacia dónde mira; (x, z): el dorso, sobre la cara del muro.
 */
function panelSpot(
  candidates: readonly { x: number; z: number; face: { x: number; z: number } }[],
  y: number,
  solids: readonly Box[],
): (Vec3 & { yaw: number; face: { x: number; z: number } }) | null {
  const hit = (b: Box, x: number, py: number, z: number): boolean =>
    Math.abs(b.x - x) < b.sx / 2 && Math.abs(b.y - py) < b.sy / 2 && Math.abs(b.z - z) < b.sz / 2;
  for (const c of candidates) {
    const across = { x: c.face.z, z: -c.face.x };
    const ok = [-1, 0, 1].every((u) =>
      [-1, 0, 1].every((v) => {
        const px = c.x + across.x * u * (PANEL_W / 2);
        const pz = c.z + across.z * u * (PANEL_W / 2);
        const py = y + PANEL_Y + v * (PANEL_H / 2);
        const behind = solids.some((b) => hit(b, px - c.face.x * 0.04, py, pz - c.face.z * 0.04));
        const front = [0.03, PANEL_D + 0.05].some((d) =>
          solids.some((b) => hit(b, px + c.face.x * d, py, pz + c.face.z * d)),
        );
        return behind && !front;
      }),
    );
    if (ok)
      return { x: c.x, y: y + PANEL_Y, z: c.z, yaw: Math.atan2(c.face.x, c.face.z), face: c.face };
  }
  return null;
}

const panelFront = (p: Vec3 & { face: { x: number; z: number } }): Vec3 => ({
  x: p.x + p.face.x * (PANEL_D + 0.04),
  y: p.y,
  z: p.z + p.face.z * (PANEL_D + 0.04),
});

interface ModuleShape {
  cells: Vec[];
  connectors: Connector[];
}

/** Persiana en la sala cerrada de la estación, o `null` si la estación no tiene. */
function placeGate(
  station: Station,
  geos: readonly ModuleShape[],
  props: readonly Box[],
  solids: readonly Box[],
): CacheSite | null {
  const room = lockedRoom(station);
  if (!room) return null;
  const joint = station.joints[room.joint]!;
  const own = geos[room.module]!;
  const door = own.connectors[joint.a === room.module ? joint.ca : joint.cb]!;
  const [ox, oz] = DIR_VEC[door.dir] as readonly [number, number];
  const x = door.x * CELL;
  const z = door.z * CELL;
  const y = (door.level ?? 0) * FLOOR_H;
  const alongX = door.dir % 2 === 0;
  const width = door.span * CELL;

  // El premio: en un rincón libre, lo más lejos posible de la puerta y fuera del centro de las
  // celdas (ahí cae el botín suelto)
  const free = (px: number, pz: number): boolean =>
    props.every(
      (b) =>
        b.y + b.sy / 2 < y + 0.15 ||
        b.y - b.sy / 2 > y + 2 ||
        Math.abs(b.x - px) > b.sx / 2 + ITEM_CLEAR ||
        Math.abs(b.z - pz) > b.sz / 2 + ITEM_CLEAR,
    );
  // Desde la puerta se ha de poder ir andando al premio: sin muebles en medio
  const [inX, inZ] = [x - ox * 1.4, z - oz * 1.4];
  const walkable = (px: number, pz: number): boolean => {
    const steps = Math.ceil(Math.hypot(px - inX, pz - inZ) / 0.2);
    for (let k = 0; k <= steps; k++) {
      const t = steps ? k / steps : 0;
      if (!free(inX + (px - inX) * t, inZ + (pz - inZ) * t)) return false;
    }
    return true;
  };
  let item: Vec3 | null = null;
  let best = -1;
  for (const [i, j] of own.cells)
    for (const dx of [-0.75, 0.75])
      for (const dz of [-0.75, 0.75]) {
        const px = (i + 0.5) * CELL + dx;
        const pz = (j + 0.5) * CELL + dz;
        const far = Math.hypot(px - x, pz - z);
        if (far > best && walkable(px, pz)) {
          best = far;
          item = { x: px, y, z: pz };
        }
      }
  if (!item) return null;

  // El panel, en la pared de fuera junto al hueco; si el pasillo es estrecho, en su costado
  const [ax, az] = alongX ? [1, 0] : [0, 1];
  const panel = panelSpot(
    [
      ...[1, -1].map((s) => ({
        x: x + ax * s * 0.98 + ox * 0.15,
        z: z + az * s * 0.98 + oz * 0.15,
        face: { x: ox, z: oz },
      })),
      // Medio ancho del pasillo: el de público (1,05 m), el de la escalera de servicio o el de
      // servicio (0,8 y 0,75 m)
      ...[1.05, 0.8, 0.75].flatMap((half) =>
        [1, -1].map((s) => ({
          x: x + ax * s * half + ox * 0.45,
          z: z + az * s * half + oz * 0.45,
          face: { x: -ax * s, z: -az * s },
        })),
      ),
    ],
    y,
    solids,
  );
  if (!panel) return null;

  return {
    type: 'gate',
    x,
    y,
    z,
    yaw: alongX ? 0 : Math.PI / 2,
    normal: { x: ox, z: oz },
    panel: { x: panel.x, y: panel.y, z: panel.z, yaw: panel.yaw },
    use: panelFront(panel),
    item,
    barrier: { x, y: y + 1.4, z, sx: alongX ? width : 0.2, sy: 2.8, sz: alongX ? 0.2 : width },
  };
}

/**
 * Coloca el escondite. Con taquilla, devuelve además su caja (colisión) y quita de `spots` los
 * sitios que ocupa, para que ninguna anomalía caiga encima (ni dentro de la sala cerrada).
 */
export function placeCache(
  station: Station,
  geos: readonly ModuleShape[],
  props: readonly Box[],
  spots: WorldSpots,
  solids: readonly Box[],
): { site: CacheSite | null; solid: Box | null; spots: WorldSpots } {
  const gate = placeGate(station, geos, props, solids);
  if (gate) {
    const cells = new Set(geos[lockedRoom(station)!.module]!.cells.map(([i, j]) => `${i},${j}`));
    // Los sitios de pared están sobre la cara del muro: medio paso hacia dentro dice su celda
    const wallSlots = spots.wallSlots.filter(
      (s) =>
        !cells.has(
          `${Math.floor((s.x + s.nx * 0.5) / CELL)},${Math.floor((s.z + s.nz * 0.5) / CELL)}`,
        ),
    );
    return { site: gate, solid: null, spots: { ...spots, wallSlots } };
  }

  // Una pared libre con sitio para la taquilla y, al lado, su panel
  const order = new Random(hashString(`locker:${station.id}:${spots.wallSlots.length}`)).shuffle([
    ...spots.wallSlots,
  ]);
  for (const slot of order) {
    const { x, y = 0, z, nx, nz } = slot;
    const panel = panelSpot(
      [1, -1].map((s) => ({
        x: x + nz * s * 0.68,
        z: z - nx * s * 0.68,
        face: { x: nx, z: nz },
      })),
      y,
      solids,
    );
    if (!panel) continue;
    const at = (out: number, h: number): Vec3 => ({
      x: x + nx * out,
      y: y + h,
      z: z + nz * out,
    });
    const solid: Box = {
      ...at(LOCKER_D / 2, LOCKER_H / 2),
      sx: nx !== 0 ? LOCKER_D : LOCKER_W,
      sy: LOCKER_H,
      sz: nx !== 0 ? LOCKER_W : LOCKER_D,
    };
    return {
      site: {
        type: 'locker',
        x,
        y,
        z,
        yaw: Math.atan2(nx, nz),
        normal: { x: nx, z: nz },
        panel: { x: panel.x, y: panel.y, z: panel.z, yaw: panel.yaw },
        use: panelFront(panel),
        item: at(0.24, 1.02),
      },
      solid,
      spots: {
        ...spots,
        wallSlots: spots.wallSlots.filter(
          (s) => (s.y ?? 0) !== y || Math.hypot(s.x - x, s.z - z) > CLEAR_AROUND,
        ),
      },
    };
  }
  return { site: null, solid: null, spots };
}
