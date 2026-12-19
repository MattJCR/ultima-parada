import { Random, hashString, subSeed } from '../core/prng';
import type { PieceName, Placement } from './kitSpec';
import { yawTo, type RoomDoor } from './roomDoors';
import type { Box, TaggedBox } from './stationGeometry';
import type { Rect } from './structures';

/**
 * Mobiliario de cada tipo de sala, como en sus planos: qué va contra la pared del fondo, a los
 * lados, junto a la puerta o en medio. Puro y determinista.
 */

interface Item {
  piece: PieceName;
  /** Ancho a lo largo de la pared, fondo y alto de la colisión (m; 0 = sin colisión). */
  w: number;
  d: number;
  h: number;
  variant?: number;
}

const item = (piece: PieceName, w: number, d: number, h: number, variant?: number): Item => ({
  piece,
  w,
  d,
  h,
  variant,
});

// De pared: origen en el muro, miran hacia dentro
const bench = item('bench', 1.8, 0.55, 0.5);
const vending = item('vending', 0.9, 0.8, 1.9);
const bin = item('bin', 0.5, 0.5, 0.9);
const stall = item('stall', 1.0, 1.0, 2.0);
const sink = item('sink', 0.6, 0.45, 0.9);
const urinal = item('urinal', 0.55, 0.4, 1.2);
const shelf = item('shelf', 1.4, 0.5, 1.9);
const crates = item('crates', 0.95, 0.95, 1.8);
const desk = item('desk', 1.6, 0.8, 0.8);
const cabinet = item('cabinet', 0.9, 0.5, 1.8);
const noticeboard = item('noticeboard', 1.2, 0.06, 0);
const mapboard = item('mapboard', 1.5, 0.06, 0);
const poster = item('poster', 1.9, 0.06, 0, 1);
const extinguisher = item('extinguisher', 0.25, 0.18, 0);
const counter = item('counter', 1.8, 0.66, 1.05);
const ticketWindow = item('ticket_window', 1.5, 0.66, 2.3);
const kioskShelf = item('magazine_rack', 1.3, 0.35, 1.7);
const lockerBank = item('locker_bank', 1.5, 0.5, 1.9);
/** La taquilla alta, cerrada: en ella cabe una persona (`world/hideSpots.ts`). */
const tallLocker = item('locker', 0.9, 0.47, 1.9);
const bed = item('bed', 0.9, 1.95, 0.55);
const bunk = item('bunk', 2.0, 0.8, 2.1);
const medcab = item('medcab', 0.8, 0.35, 0);
const kitchen = item('kitchenette', 1.8, 0.65, 0.95);
const fridge = item('fridge', 0.7, 0.7, 1.7);
const coffee = item('coffee_machine', 0.6, 0.62, 1.5);
const luggage = item('luggage_pile', 1.3, 0.8, 1.1);
const mopCart = item('mop_cart', 1.05, 0.7, 0.9);
const shower = item('shower', 1.0, 1.0, 2.1);
const relayRack = item('relay_rack', 1.2, 0.5, 2.1);
const console_ = item('console', 1.8, 0.85, 1.0);
const electric = item('electric_panel', 1.4, 0.45, 2.0);
const batteries = item('battery_rack', 1.6, 0.6, 1.5);
const transformer = item('transformer', 1.6, 1.2, 1.8);
const hvFence = item('hv_fence', 2.0, 0.1, 1.9);
const fan = item('fan_unit', 1.7, 1.0, 1.8);
const pump = item('pump', 1.3, 0.9, 1.0);
const pipes = item('pipes', 2.0, 0.35, 0);
const generator = item('generator', 2.2, 1.1, 1.4);
const winch = item('winch', 1.6, 1.2, 1.2);
const toolbench = item('toolbench', 1.8, 0.7, 0.95);
const machinery = item('machinery', 1.4, 1.0, 1.5);
const gasmasks = item('gasmask_rack', 1.4, 0.3, 0);
const hazard = item('hazard_sign', 0.44, 0.06, 0);
const handDryer = item('hand_dryer', 0.34, 0.22, 0);
const coatHooks = item('coat_hooks', 1.24, 0.26, 0);
const cableReel = item('cable_reel', 0.72, 0.72, 0.62);

/** De pared y en alto: van por encima de los muebles. `[pieza, desde, hasta]` en metros. */
interface High extends Item {
  from: number;
  to: number;
}
const high = (piece: PieceName, w: number, d: number, from: number, to: number): High => ({
  ...item(piece, w, d, 0),
  from,
  to,
});
const clock = high('wall_clock', 0.38, 0.09, 1.86, 2.26);
const tray = high('cable_tray', 2.0, 0.28, 2.12, 2.3);

// De en medio: centrados en su origen
const table = item('table', 1.4, 0.9, 0.75);
const tableSet = item('table_chairs', 2.0, 1.7, 0.75);
const chair = item('chair', 0.5, 0.5, 0.9);
const islandBench = item('bench_double', 2.0, 0.9, 0.9);
const lowCrates = item('crates', 0.95, 0.95, 1.8);

/** Piezas del kit que van centradas en su origen. */
const CENTERED: ReadonlySet<PieceName> = new Set([
  'table',
  'table_chairs',
  'chair',
  'bench_double',
  'counter',
  'ticket_window',
]);

/** Hasta dónde llega la malla (m) cuando sobresale de su collider (grifos, espejos, carteles…). */
const TOP: Partial<Record<PieceName, number>> = {
  bench: 0.96,
  sink: 1.82,
  urinal: 1.46,
  desk: 1.16,
  noticeboard: 1.96,
  mapboard: 2.21,
  poster: 2.31,
  extinguisher: 1.72,
  counter: 1.05,
  ticket_window: 2.41,
  magazine_rack: 1.78,
  bed: 0.88,
  medcab: 1.96,
  kitchenette: 2.03,
  console: 1.4,
  battery_rack: 1.56,
  pump: 1.67,
  pipes: 2.61,
  generator: 1.5,
  winch: 1.91,
  toolbench: 1.54,
  gasmask_rack: 1.76,
  table: 0.85,
  table_chairs: 0.91,
  mop_cart: 1.63,
  bench_double: 0.96,
  hazard_sign: 1.86,
  hand_dryer: 1.42,
  coat_hooks: 1.98,
  cable_reel: 0.64,
};

/** Lo que hay encima de cada mostrador (su encimera está a `COUNTER_TOP`). */
const COUNTER_GOODS: Readonly<Record<string, readonly PieceName[]>> = {
  cafe: ['counter_cups', 'counter_jars', 'counter_cups'],
  kiosk: ['counter_papers', 'counter_jars', 'counter_papers'],
  lost_property: ['counter_ledger', 'counter_phone', 'counter_scale'],
  police: ['counter_phone', 'counter_ledger', 'counter_papers'],
  luggage: ['counter_scale', 'counter_ledger', 'counter_phone'],
};
const COUNTER_TOP = 1.05;

/** Mostrador que separa al público de quien atiende, paralelo a la pared del fondo. */
interface Service {
  unit: Item;
  /** Del fondo de la sala al frente del mostrador (m): detrás queda el puesto de trabajo. */
  at: number;
  /** Con caja registradora encima de uno de los módulos. */
  till?: boolean;
}

/** Ancho del paso al otro lado del mostrador (m): lo cierra una puertecilla. */
export const SERVICE_PASS = 0.95;
const GATE_T = 0.06;
const GATE_H = 1.05;
/** Metros despejados a cada lado del paso. */
const PASS_CLEAR = 1.1;
/** Del centro del mostrador a su frente, donde va la puertecilla. */
const GATE_FRONT = 0.18;

/**
 * Las salas con atención al público. El fondo se elige para no pisar el centro de las celdas (el
 * botín) ni, en las taquillas, el pedestal de la llave.
 */
export const SERVICE: Readonly<Record<string, Service>> = {
  ticket_office: { unit: ticketWindow, at: 3.1 },
  cafe: { unit: counter, at: 2.7, till: true },
  kiosk: { unit: counter, at: 2.7, till: true },
  lost_property: { unit: counter, at: 2.7 },
  police: { unit: counter, at: 2.7 },
  luggage: { unit: counter, at: 2.7, till: true },
};

interface Layout {
  /** Pared del fondo, las de los lados y la de la puerta (vista desde la entrada). */
  back?: Item[];
  left?: Item[];
  right?: Item[];
  front?: Item[];
  center?: Item[];
  /** En alto (relojes, bandejas de cables). */
  high?: High[];
  /** Sumidero en el suelo. */
  drain?: boolean;
}

const LAYOUTS: Record<string, Layout> = {
  restrooms: {
    back: [stall, stall, stall, stall, stall],
    left: [sink, sink, sink, sink],
    right: [urinal, urinal, urinal, urinal],
    front: [bin, handDryer, extinguisher],
    drain: true,
  },
  ticket_office: {
    back: [cabinet, shelf, cabinet, shelf],
    left: [desk, cabinet],
    right: [bench, cabinet],
    front: [noticeboard],
    high: [clock],
  },
  station_office: {
    back: [cabinet, noticeboard, cabinet],
    left: [desk],
    right: [bench],
    center: [chair],
    front: [extinguisher, mapboard],
    high: [clock],
  },
  control_room: {
    back: [console_, console_],
    left: [relayRack],
    right: [desk],
    center: [chair],
    front: [noticeboard],
    high: [clock, tray],
  },
  waiting_room: {
    back: [bench, bench, bench],
    left: [bench, vending],
    right: [bench, poster],
    center: [islandBench],
    front: [bin, mapboard],
    high: [clock],
  },
  cafe: {
    back: [kitchen, coffee, fridge],
    left: [vending, poster],
    right: [poster, bin],
    center: [tableSet, tableSet],
    high: [clock],
  },
  kiosk: {
    back: [kioskShelf, kioskShelf, shelf],
    left: [kioskShelf, fridge],
    right: [crates],
  },
  lost_property: {
    back: [shelf, shelf, shelf],
    left: [luggage, luggage],
    right: [desk, cabinet],
    center: [luggage],
    high: [clock],
  },
  luggage: {
    back: [lockerBank, tallLocker],
    left: [lockerBank, lockerBank, lockerBank],
    right: [lockerBank, lockerBank, lockerBank],
    center: [islandBench],
    high: [clock],
  },
  infirmary: {
    back: [medcab, cabinet, sink],
    left: [bed, bed],
    right: [desk, shelf],
    center: [chair],
  },
  police: {
    back: [cabinet, tallLocker, noticeboard],
    left: [desk, desk],
    right: [bench, extinguisher],
    center: [chair],
    high: [clock],
  },
  janitor: {
    back: [sink, shelf],
    left: [mopCart],
    right: [shelf],
    front: [coatHooks],
    drain: true,
  },
  crew_room: {
    back: [tallLocker, noticeboard, lockerBank],
    left: [bench, coffee],
    right: [desk],
    center: [table],
    front: [coatHooks],
    high: [clock],
  },
  break_room: {
    back: [kitchen, fridge],
    left: [vending, coffee],
    right: [bench, noticeboard],
    center: [tableSet],
    front: [extinguisher],
    high: [clock],
  },
  lockers: {
    back: [shower, shower, shower],
    left: [lockerBank, tallLocker, lockerBank],
    right: [lockerBank, sink, sink],
    center: [islandBench],
    drain: true,
  },
  relay_room: {
    back: [relayRack, relayRack, relayRack],
    left: [relayRack, relayRack, relayRack],
    right: [relayRack, desk, extinguisher],
    center: [relayRack],
    front: [hazard],
    high: [tray, tray],
  },
  comms_room: {
    back: [relayRack, console_],
    left: [relayRack, relayRack],
    right: [desk, electric],
    center: [chair],
    front: [hazard],
    high: [tray],
  },
  storage: {
    back: [shelf, shelf, crates],
    left: [shelf, shelf],
    right: [crates, crates, crates],
    center: [lowCrates],
    front: [cableReel, extinguisher],
  },
  electrical: {
    back: [electric, electric, electric],
    left: [electric, extinguisher],
    right: [cabinet, cableReel],
    front: [noticeboard, hazard],
    high: [tray, tray],
  },
  substation: {
    back: [transformer, transformer, transformer],
    left: [electric, electric],
    right: [electric, extinguisher],
    center: [hvFence, hvFence],
    front: [hazard],
    high: [tray, tray],
  },
  battery_room: {
    back: [batteries, batteries],
    left: [batteries, batteries],
    right: [sink, extinguisher, cabinet],
    front: [hazard],
    high: [tray],
  },
  ventilation: {
    back: [fan, fan, fan],
    left: [pipes, electric],
    right: [pipes],
    front: [hazard],
    high: [tray],
  },
  pump_room: {
    back: [pipes, pipes, electric],
    left: [pump, pump],
    right: [pump, pipes],
    center: [pump],
    front: [hazard],
    drain: true,
  },
  generator: {
    back: [electric, batteries],
    left: [pipes, crates],
    right: [extinguisher, shelf],
    center: [generator],
    front: [hazard],
    high: [tray],
  },
  lift_machine: {
    back: [electric, shelf],
    left: [pipes],
    center: [winch],
    right: [cableReel],
    front: [hazard],
  },
  workshop: {
    back: [toolbench, toolbench],
    left: [shelf, machinery, crates],
    right: [toolbench, cabinet, extinguisher],
    front: [coatHooks],
    high: [tray, tray],
  },
  cargo_dock: {
    back: [crates, crates, crates, crates],
    left: [shelf, crates, crates, shelf],
    right: [crates, crates, machinery],
    center: [lowCrates, lowCrates],
  },
  depot_panel: {
    left: [electric, relayRack, cabinet],
    right: [toolbench, shelf],
    front: [extinguisher, noticeboard],
    high: [tray],
  },
  exit_room: {
    left: [bench, extinguisher],
    right: [noticeboard],
  },
  dormitory: {
    back: [bunk, bunk, bunk, bunk],
    left: [bunk, bunk, bunk, bunk],
    right: [bunk, bunk, bunk, bunk],
    center: [bunk, table],
  },
  civil_defense: {
    back: [gasmasks, gasmasks, cabinet],
    left: [shelf, shelf],
    right: [bed, extinguisher],
    center: [crates],
  },
};

export const hasLayout = (type: string): boolean => type in LAYOUTS;

export interface Furniture {
  boxes: TaggedBox[];
  solids: Box[];
  pieces: Placement[];
  /** La puertecilla del mostrador, si la sala lo tiene. */
  door?: RoomDoor;
}

const WALL = 0.15;
/** Medio ancho libre ante la puerta y lo que se mete hacia dentro (m). */
const DOOR_HALF = 0.85;
const DOOR_DEPTH = 1.7;

export interface RoomShape {
  /** Huella de la sala (m). */
  rect: Rect;
  /** Puerta: punto sobre la pared y vector hacia fuera. */
  door: { x: number; z: number; nx: number; nz: number };
  y: number;
}

/** Amuebla una sala. `reserved`: cajas que no se pueden pisar (pedestal, cuadro de mandos). */
export function furnishRoom(
  type: string,
  id: string,
  room: RoomShape,
  reserved: readonly Box[] = [],
): Furniture {
  const out: Furniture = { boxes: [], solids: [], pieces: [] };
  const layout = LAYOUTS[type];
  if (!layout) return out;
  const rng = new Random(subSeed(hashString(id), `furniture:${type}`));
  const { rect, door, y } = room;
  const inner = {
    x0: rect.x0 + WALL,
    x1: rect.x1 - WALL,
    z0: rect.z0 + WALL,
    z1: rect.z1 - WALL,
  };
  /** Vector hacia dentro desde la puerta y el de la derecha de quien entra. */
  const [fx, fz] = [-door.nx, -door.nz];
  const [rx, rz] = [-fz, fx];

  interface Placed {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
  }
  const bounds = (x: number, z: number, sx: number, sz: number): Placed => ({
    x0: x - sx / 2,
    x1: x + sx / 2,
    z0: z - sz / 2,
    z1: z + sz / 2,
  });
  const hits = (a: Placed, b: Placed, gap = 0): boolean =>
    a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.z0 < b.z1 + gap && a.z1 > b.z0 - gap;

  /** Los muebles de en medio van en la parte del público: a esta distancia del fondo empieza. */
  let publicFrom = 0;
  /** El camino de la puerta a la puertecilla: ahí no se pone nada en medio. */
  const aisle: Placed[] = [];

  // El hueco de la puerta queda libre
  const clear = bounds(
    door.x + fx * (DOOR_DEPTH / 2),
    door.z + fz * (DOOR_DEPTH / 2),
    fx !== 0 ? DOOR_DEPTH : DOOR_HALF * 2,
    fx !== 0 ? DOOR_HALF * 2 : DOOR_DEPTH,
  );
  const taken: Placed[] = [clear, ...reserved.map((b) => bounds(b.x, b.z, b.sx, b.sz))];

  /** Hasta dónde sube lo que ya hay en cada sitio: lo de arriba no puede pisarlo. */
  const heights: { area: Placed; top: number }[] = [];

  const put = (
    it: Item,
    x: number,
    z: number,
    nx: number,
    nz: number,
    area: Placed,
    stretch = 1,
  ): void => {
    taken.push(area);
    const volume: Box = {
      x: (area.x0 + area.x1) / 2,
      y: y + (it.h || 1.6) / 2,
      z: (area.z0 + area.z1) / 2,
      sx: area.x1 - area.x0,
      sy: it.h || 1.6,
      sz: area.z1 - area.z0,
    };
    const top = TOP[it.piece] ?? volume.sy;
    heights.push({ area, top });
    out.boxes.push({ ...volume, y: y + top / 2, sy: top, mat: `deco:${it.piece}`, hidden: true });
    if (it.h > 0) out.solids.push(volume);
    const yaw = Math.atan2(nx, nz);
    const placed: Placement = { piece: it.piece, x, y, z, yaw, variant: it.variant };
    if (stretch !== 1) placed.sx = stretch;
    out.pieces.push(placed);
  };

  /** Fila de objetos contra una pared: `n` = normal hacia dentro. */
  const along = (items: readonly Item[], nx: number, nz: number): void => {
    const alongX = nz !== 0;
    const [lo, hi] = alongX ? [inner.x0, inner.x1] : [inner.z0, inner.z1];
    const face = alongX ? (nz > 0 ? inner.z0 : inner.z1) : nx > 0 ? inner.x0 : inner.x1;
    const length = hi - lo;
    const total = items.reduce((a, i) => a + i.w + 0.12, -0.12);
    let cursor = lo + Math.max(0.05, (length - total) / 2 + rng.range(-0.15, 0.15));
    for (const it of items) {
      // Avanza hasta encontrar hueco (puerta, esquinas ocupadas, pedestal)
      let placed = false;
      for (let t = cursor; t + it.w <= hi + 0.001 && !placed; t += 0.2) {
        const c = t + it.w / 2;
        const depthAt = face + (alongX ? nz : nx) * (it.d / 2);
        const x = alongX ? c : depthAt;
        const z = alongX ? depthAt : c;
        const area = bounds(x, z, alongX ? it.w : it.d, alongX ? it.d : it.w);
        if (area.x0 < inner.x0 - 0.01 || area.x1 > inner.x1 + 0.01) continue;
        if (area.z0 < inner.z0 - 0.01 || area.z1 > inner.z1 + 0.01) continue;
        if (taken.some((o) => hits(area, o, 0.04))) continue;
        put(it, alongX ? c : face, alongX ? face : c, nx, nz, area);
        cursor = t + it.w + 0.12;
        placed = true;
      }
    }
  };

  // El mostrador primero: el resto de muebles se acomoda a él
  const service = SERVICE[type];
  if (service) {
    const { unit, at } = service;
    const alongX = fz !== 0;
    const width = alongX ? inner.x1 - inner.x0 : inner.z1 - inner.z0;
    const depth = alongX ? inner.z1 - inner.z0 : inner.x1 - inner.x0;
    // De pared a pared: los módulos (algo estirados o encogidos para cuadrar) y la puertecilla
    const run = width - SERVICE_PASS;
    const count = Math.max(1, Math.round(run / unit.w));
    const stretch = run / (count * unit.w);
    const w = unit.w * stretch;
    const side = rng.chance(0.5) ? 1 : -1;
    /** Punto a `u` m del centro a lo ancho y `d` m desde la pared del fondo. */
    const spot = (u: number, d: number): [number, number] => {
      const back = depth / 2 - d;
      return [
        (inner.x0 + inner.x1) / 2 + rx * u + fx * back,
        (inner.z0 + inner.z1) / 2 + rz * u + fz * back,
      ];
    };
    const area = (u: number, d: number, along: number, dd: number): Placed => {
      const [x, z] = spot(u, d);
      return bounds(x, z, alongX ? along : dd, alongX ? dd : along);
    };
    const facing: [number, number] = [-fx, -fz];
    const till = service.till ? rng.int(0, count - 1) : -1;
    for (let k = 0; k < count; k++) {
      const u = side * (width / 2 - w * (k + 0.5));
      const d = at - unit.d / 2;
      const [x, z] = spot(u, d);
      put(unit, x, z, ...facing, area(u, d, w, unit.d), stretch);
      if (k === till) out.pieces.push({ piece: 'register', x, y, z, yaw: Math.atan2(...facing) });
      else {
        // Cosas encima: periódicos, tazas, el libro de registro…
        const goods = COUNTER_GOODS[type];
        if (goods && rng.chance(0.75)) {
          const [ix, iz] = spot(u + rng.range(-0.3, 0.3) * stretch, d);
          out.pieces.push({
            piece: rng.pick([...goods]),
            x: ix,
            y: y + COUNTER_TOP,
            z: iz,
            yaw: Math.atan2(...facing) + rng.range(-0.12, 0.12),
          });
        }
      }
      // Un asiento detrás de cada dos módulos, si no estorba
      const seat = area(u, at - unit.d - 0.3, chair.w, chair.d);
      if (k % 2 === 0 && !taken.some((o) => hits(seat, o))) {
        const [cx, cz] = spot(u, at - unit.d - 0.3);
        put(chair, cx, cz, ...facing, seat);
      }
    }
    // La puertecilla, con las bisagras en la pared: se abre hacia el lado de quien atiende
    const gateAt = at - unit.d / 2 + GATE_FRONT;
    const hingeU = -side * (width / 2 - GATE_T / 2);
    const latchU = -side * (width / 2 - SERVICE_PASS);
    const length = Math.abs(latchU - hingeU);
    const [hx, hz] = spot(hingeU, gateAt);
    const [gx, gz] = spot((hingeU + latchU) / 2, gateAt);
    const box = (cx: number, cz: number, sx: number, sz: number): Box => ({
      x: cx,
      y: y + GATE_H / 2,
      z: cz,
      sx,
      sy: GATE_H,
      sz,
    });
    out.door = {
      id: `counter:${id}`,
      room: type,
      kind: 'counter',
      center: { x: gx, y, z: gz },
      out: { x: -fx, z: -fz },
      leaves: [
        {
          piece: 'counter_gate',
          hinge: { x: hx, y, z: hz },
          width: length,
          closedYaw: yawTo(rx * side, rz * side),
          openYaw: yawTo(fx, fz),
        },
      ],
      plane: 0,
      halfWidth: SERVICE_PASS / 2,
      aimY: 0.85,
      closed: [box(gx, gz, alongX ? length : GATE_T, alongX ? GATE_T : length)],
      open: [
        box(
          hx + fx * (length / 2),
          hz + fz * (length / 2),
          alongX ? GATE_T : length,
          alongX ? length : GATE_T,
        ),
      ],
    };
    // El paso, libre de muebles un buen trecho por delante y por detrás de la puertecilla, o un
    // armario junto al paso lo estrangularía
    const passU = -side * (width / 2 - SERVICE_PASS / 2);
    const [from, to] = [at - unit.d - PASS_CLEAR, at + PASS_CLEAR];
    taken.push(area(passU, (from + to) / 2, SERVICE_PASS, to - from));
    aisle.push(
      area(passU, (to + depth) / 2, SERVICE_PASS, depth - to),
      area(passU / 2, depth - 0.6, Math.abs(passU) + SERVICE_PASS, 1.2),
    );
    publicFrom = at;
  }

  // Dos salas del mismo tipo no salen calcadas: a veces los lados van cambiados
  const mirrored = rng.chance(0.5);
  along(layout.back ?? [], -fx, -fz);
  along((mirrored ? layout.right : layout.left) ?? [], rx, rz);
  along((mirrored ? layout.left : layout.right) ?? [], -rx, -rz);
  along(layout.front ?? [], fx, fz);

  // En medio: repartidos a lo ancho, con paso alrededor
  const center = layout.center ?? [];
  const cx = (inner.x0 + inner.x1) / 2;
  const cz = (inner.z0 + inner.z1) / 2;
  const wideX = inner.x1 - inner.x0 >= inner.z1 - inner.z0;
  const span = wideX ? inner.x1 - inner.x0 : inner.z1 - inner.z0;
  // Con mostrador, «en medio» es en medio de la zona del público
  const push = publicFrom / 2;
  center.forEach((it, i) => {
    const offset = ((i + 1) / (center.length + 1) - 0.5) * span;
    // [a lo ancho, a lo largo] del eje mayor; los primeros, cerca de su sitio
    const steps = [0, 0.6, -0.6, 1.2, -1.2];
    const shifts: [number, number][] = [
      ...steps.map((d): [number, number] => [d, d]),
      ...[...steps, 1.8, -1.8, 2.4, -2.4].flatMap((along) =>
        steps.map((across): [number, number] => [along, across]),
      ),
    ];
    // De frente a la puerta o, si así no cabe (una máquina larga en una sala estrecha), de lado.
    // Primero con paso holgado alrededor; en las salas pequeñas, con el justo para pasar de lado.
    // Si ni así cabe el juego de mesa y sillas (tras un mostrador queda poco), va una mesa sola
    const choices = it.piece === tableSet.piece ? [it, table] : [it];
    for (const [choice, margin, gap] of choices.flatMap((c) => [
      [c, 0.5, 0.45] as const,
      [c, 0.3, 0.15] as const,
    ])) {
      for (const [dx, dz] of [
        [-fx, -fz],
        [rx, rz],
      ] as const) {
        const sideways = dx !== 0;
        for (const [along, across] of shifts) {
          const x = (wideX ? cx + offset + along : cx + across) - fx * push;
          const z = (wideX ? cz + across : cz + offset + along) - fz * push;
          const area = bounds(x, z, sideways ? choice.d : choice.w, sideways ? choice.w : choice.d);
          if (area.x0 < inner.x0 + margin || area.x1 > inner.x1 - margin) continue;
          if (area.z0 < inner.z0 + margin || area.z1 > inner.z1 - margin) continue;
          if (taken.some((o) => hits(area, o, gap))) continue;
          if (aisle.some((o) => hits(area, o))) continue;
          // Las piezas de pared tienen el origen en su espalda: se retrasan medio fondo
          const back = CENTERED.has(choice.piece) ? 0 : choice.d / 2;
          put(choice, x - dx * back, z - dz * back, dx, dz, area);
          return;
        }
      }
    }
  });

  // En alto: en la primera pared (fondo, lados, puerta) donde no pise nada que llegue hasta ahí
  const walls: [number, number][] = [
    [-fx, -fz],
    [rx, rz],
    [-rx, -rz],
    [fx, fz],
  ];
  // Lo reservado (el paso de una puerta, un panel) tampoco admite nada colgado encima
  const overhead: Placed[] = [clear, ...reserved.map((b) => bounds(b.x, b.z, b.sx, b.sz))];
  for (const it of layout.high ?? []) {
    const offset = rng.range(0, 1);
    const spots = walls.flatMap(([nx, nz]) => {
      const alongX = nz !== 0;
      const [lo, hi] = alongX ? [inner.x0, inner.x1] : [inner.z0, inner.z1];
      const face = alongX ? (nz > 0 ? inner.z0 : inner.z1) : nx > 0 ? inner.x0 : inner.x1;
      const room = hi - lo - it.w - 0.1;
      if (room < 0) return [];
      // Desde un punto cualquiera de la pared, a saltos
      return [0, 0.21, 0.43, 0.67, 0.83].map((step) => {
        const c = lo + 0.05 + it.w / 2 + room * ((offset + step) % 1);
        const depthAt = face + (alongX ? nz : nx) * (it.d / 2);
        const area = alongX ? bounds(c, depthAt, it.w, it.d) : bounds(depthAt, c, it.d, it.w);
        return { area, x: alongX ? c : face, z: alongX ? face : c, nx, nz };
      });
    });
    const free = spots.find(
      (s) =>
        !overhead.some((o) => hits(s.area, o, 0.05)) &&
        !heights.some((h) => h.top > it.from && hits(s.area, h.area, 0.02)),
    );
    if (!free) continue;
    overhead.push(free.area);
    out.boxes.push({
      x: (free.area.x0 + free.area.x1) / 2,
      y: y + (it.from + it.to) / 2,
      z: (free.area.z0 + free.area.z1) / 2,
      sx: free.area.x1 - free.area.x0,
      sy: it.to - it.from,
      sz: free.area.z1 - free.area.z0,
      mat: `deco:${it.piece}`,
      hidden: true,
    });
    out.pieces.push({
      piece: it.piece,
      x: free.x,
      y,
      z: free.z,
      yaw: Math.atan2(free.nx, free.nz),
    });
  }

  // Alfombrilla aislante delante del cuadro eléctrico y sumidero donde hay agua
  const panel = type === 'electrical' && out.pieces.find((p) => p.piece === 'electric_panel');
  if (panel)
    out.pieces.push({
      piece: 'rubber_mat',
      x: panel.x + Math.sin(panel.yaw) * 0.85,
      y,
      z: panel.z + Math.cos(panel.yaw) * 0.85,
      yaw: panel.yaw,
    });
  if (layout.drain)
    out.pieces.push({
      piece: 'floor_drain',
      x: (inner.x0 + inner.x1) / 2 + rx * 0.55 + fx * 0.4,
      y,
      z: (inner.z0 + inner.z1) / 2 + rz * 0.55 + fz * 0.4,
      yaw: 0,
    });

  return out;
}
