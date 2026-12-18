import { Random, hashString } from '../core/prng';
import type { GateKind } from '../gen/blueprints';
import type { Placement, PieceName } from './kitSpec';
import type { Box, TaggedBox, Vec3 } from './stationGeometry';
import type { Rect } from './structures';

/**
 * Línea de tornos del vestíbulo (normas BART/TfL): separa la zona sin billete de la zona de pago
 * con tornos, una caseta del agente a la vista de todo el vestíbulo y valla no escalable hasta las
 * paredes. Todos los pasos están cerrados: se cruza abriéndolos con el pulsador de apertura de
 * emergencia, accesible desde los dos lados.
 */

export interface FareGateLane {
  /** Cierre del paso: collider y hoja que se ve. Se quita al abrir. */
  box: Box;
}

export interface GateLine {
  /** Coordenada z de la línea (la zona de pago queda hacia +z). */
  z: number;
  /** De qué x a qué x llega (las paredes del vestíbulo). */
  span: [number, number];
  y: number;
  lanes: FareGateLane[];
  /** Pulsadores de apertura, uno a cada lado de la línea. */
  buttons: Vec3[];
  /** Máquinas de billetes, una a cada lado: el punto del suelo delante de cada una. */
  machines: Vec3[];
}

export interface FareGates {
  line: GateLine;
  pieces: Placement[];
  boxes: TaggedBox[];
  solids: Box[];
}

const LANE = 0.82;
const CABINET = 0.28;
const DEPTH = 1.3;
const FENCE_H = 1.45;
const BOOTH = 1.7;
/** Máquina de billetes: ancho, fondo y alto (pieza `ticket` del kit). */
const MACHINE = { w: 0.7, d: 0.55, h: 1.5 } as const;
const WALL = 0.15;
const CABINET_PIECE: Record<GateKind, PieceName> = {
  turnstile: 'turnstile',
  heet: 'turnstile',
  paddle: 'gate_cabinet',
  lattice: 'gate_post',
};

/** `hall`: rectángulo del vestíbulo (m); `z`: la línea; `y`: suelo. */
export function fareGates(
  stationId: string,
  kind: GateKind,
  hall: Rect,
  z: number,
  y: number,
): FareGates {
  const rng = new Random(hashString(`gates:${stationId}`));
  const pieces: Placement[] = [];
  const boxes: TaggedBox[] = [];
  const solids: Box[] = [];
  const lanes: FareGateLane[] = [];

  const left = hall.x0 + WALL;
  const right = hall.x1 - WALL;
  /** Valla de `a` a `b` sobre la línea; `piece`: barrotes o, en un retranqueo, panel macizo. */
  const fence = (a: number, b: number, piece: PieceName = 'fence'): void => {
    if (b - a < 0.05) return;
    solids.push({ x: (a + b) / 2, y: y + FENCE_H / 2, z, sx: b - a, sy: FENCE_H, sz: 0.12 });
    const n = Math.max(1, Math.ceil(b - a));
    const w = (b - a) / n;
    for (let i = 0; i < n; i++) {
      const x = a + w * (i + 0.5);
      pieces.push({ piece, x, y, z, yaw: 0, sx: w });
      boxes.push({
        x,
        y: y + 0.75,
        z,
        sx: w,
        sy: 1.5,
        sz: 0.12,
        mat: `deco:${piece}`,
        hidden: true,
      });
    }
  };

  // Caseta del agente, junto a una de las paredes
  const boothLeft = rng.chance(0.5);
  const boothX = boothLeft ? left + 0.35 + BOOTH / 2 : right - 0.35 - BOOTH / 2;
  const boothSolid = { x: boothX, y: y + 1.2, z, sx: BOOTH, sy: 2.4, sz: BOOTH };
  solids.push(boothSolid);
  boxes.push({ ...boothSolid, sx: 1.83, sz: 1.83, mat: 'deco:booth', hidden: true });
  pieces.push({ piece: 'booth', x: boothX, y, z, yaw: 0 });

  const from = boothLeft ? boothX + BOOTH / 2 : left;
  const to = boothLeft ? right : boothX - BOOTH / 2;
  const unit = LANE + CABINET;
  const count = Math.max(1, Math.min(6, Math.floor((to - from - CABINET - 1.6) / unit)));
  const total = count * unit + CABINET;
  const start = from + (to - from - total) / 2;

  // Entre la caseta y la pared, panel macizo: con barrotes parecía un paso sin cerrar
  if (boothLeft) fence(left, boothX - BOOTH / 2, 'gate_panel');
  else fence(boothX + BOOTH / 2, right, 'gate_panel');
  fence(from, start);
  fence(start + total, to);

  for (let i = 0; i <= count; i++) {
    const x = start + i * unit + CABINET / 2;
    const h = kind === 'lattice' ? 1.52 : 1.06;
    const solid = { x, y: y + h / 2, z, sx: CABINET, sy: h, sz: kind === 'lattice' ? 0.2 : DEPTH };
    solids.push(solid);
    boxes.push({ ...solid, mat: `deco:${CABINET_PIECE[kind]}`, hidden: true });
    pieces.push({ piece: CABINET_PIECE[kind], x, y, z, yaw: 0 });
  }
  for (let i = 0; i < count; i++) {
    const x = start + i * unit + CABINET + LANE / 2;
    // Nueva York: algún paso es una reja giratoria de altura completa (HEET)
    if (kind === 'heet' && i % 3 === 2) {
      pieces.push({ piece: 'gate_heet', x, y, z, yaw: 0 });
      const cage = { x, y: y + 1.15, z, sx: 1.04, sy: 2.3, sz: 0.72 };
      boxes.push({ ...cage, mat: 'deco:gate_heet', hidden: true });
    }
    lanes.push({ box: { x, y: y + 0.7, z, sx: LANE, sy: 1.4, sz: 0.1 } });
  }

  const bx = boothLeft ? boothX + BOOTH / 2 + 0.35 : boothX - BOOTH / 2 - 0.35;
  const buttons = [-1, 1].map((side) => {
    const bz = z + side * 1.15;
    pieces.push({ piece: 'call_post', x: bx, y, z: bz, yaw: side > 0 ? 0 : Math.PI });
    const post = { x: bx, y: y + 0.63, z: bz, sx: 0.22, sy: 1.26, sz: 0.22 };
    solids.push(post);
    boxes.push({ ...post, mat: 'deco:call_post', hidden: true });
    return { x: bx, y: y + 1.1, z: bz + side * 0.14 };
  });

  // Una máquina de billetes de espaldas a la valla a cada lado, en el tramo opuesto a la caseta:
  // venga del tren o de la escalera, siempre hay una sin tener que cruzar
  const [mFrom, mTo] = boothLeft ? [start + total, to] : [from, start];
  const mx = (mFrom + mTo) / 2;
  const machines = [-1, 1].map((side) => {
    const solid = {
      x: mx,
      y: y + MACHINE.h / 2,
      z: z + side * (0.06 + MACHINE.d / 2),
      sx: MACHINE.w,
      sy: MACHINE.h,
      sz: MACHINE.d,
    };
    pieces.push({ piece: 'ticket', x: mx, y, z: z + side * 0.06, yaw: side > 0 ? 0 : Math.PI });
    solids.push(solid);
    boxes.push({ ...solid, mat: 'deco:ticket', hidden: true });
    return { x: mx, y, z: z + side * (0.06 + MACHINE.d + 0.45) };
  });

  return {
    line: { z, y, span: [hall.x0, hall.x1], lanes, buttons, machines },
    pieces,
    boxes,
    solids,
  };
}
