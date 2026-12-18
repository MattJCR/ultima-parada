import type { StyleId } from '../gen/styles';
import type { TrainArrival } from '../gen/trains';
import type { Network } from '../gen/types';

/**
 * El parque móvil: un modelo de tren por cada metro en que se inspiran las estaciones. Un tren es
 * del metro de la estación **a la que va** (su primer tramo), así que desde el andén se adivina qué
 * clase de sitio espera, sin que el tren diga adónde (GDD: «destino incierto»).
 *
 * Son evocaciones, no calcos, y sin logotipos: Nueva York (R32, acero acanalado), Londres (material
 * de 1938, rojo de techo redondo), Tokio (serie 1000 de la línea Ginza, amarillo de un solo faro),
 * Madrid (coches de 1919, «rojo carruaje» con linternón), BART y Washington (aluminio de morro
 * inclinado), Moscú (tipos E y Ezh, dos azules y faros «de ojos») y, para los refugios, material
 * viejo requisado con oscurecimiento de guerra. Es el único sitio donde se decide su aspecto.
 *
 * Alturas en metros sobre el andén; `z` a lo largo del coche (0 = centro, + = cabina).
 */

export type StockId = StyleId | 'service';
export type RGB = [number, number, number];

export interface Band {
  from: number;
  to: number;
  color: RGB;
}

export interface Glazing {
  z: number;
  width: number;
}

export type WindowShape = 'square' | 'rounded' | 'arched';
export type CabKind =
  'storm' | 'tube' | 'ginza' | 'coach' | 'wedge' | 'eyes' | 'blackout' | 'service';

export interface Lamp {
  x: number;
  y: number;
  color: 'white' | 'red' | 'green' | 'amber';
  /** Redondo de radio `w`, o rectangular de `w` × `h`. */
  w: number;
  h?: number;
}

export interface RollingStock {
  id: StockId;
  label: string;
  /** Timbre de sus puertas (`DOOR_CHIMES`). */
  chime: StyleId;
  body: RGB;
  /** Franjas de la librea, pintadas en orden sobre la chapa. */
  bands: readonly Band[];
  /** Color de la marca de línea y de los detalles. */
  accent: RGB;
  finish: 'smooth' | 'corrugated' | 'riveted' | 'wood' | 'pressed';
  roof: {
    color: RGB;
    /** Media sección del techo, de lo alto de la pared (x = semiancho) al centro (x = 0). */
    profile: readonly (readonly [number, number])[];
    fittings: 'ac' | 'vents' | 'clerestory' | 'mushroom' | 'beacon' | 'none';
  };
  windows: {
    list: readonly Glazing[];
    bottom: number;
    top: number;
    shape: WindowShape;
    frame: RGB;
    /** Montantes verticales de cada ventana. */
    mullions: number;
    /** Red antiesquirlas pegada al cristal, con un rombo para mirar. */
    netting?: boolean;
  };
  /** Rejillas del compartimento de equipos tras la cabina (solo el primer coche), de `z` a `z`. */
  louvres?: readonly [number, number];
  /** Morro inclinado: a partir de la altura `from`, retrocede `slope` m por metro. */
  nose?: { from: number; slope: number };
  cab: { kind: CabKind; lamps: readonly Lamp[]; number?: string };
  interior: { wall: RGB; stripe: string; seat: number };
}

/** Semiancho de la caja (m). */
export const HALF_WIDTH = 1.2;
/** Borde inferior de la caja respecto al andén (m). */
export const BODY_BOTTOM = -1.0;
/** Lo más alto que puede llegar cualquier modelo, con lo que lleve en el techo (m). */
export const ROOF_LIMIT = 2.65;
/** Las puertas y sus pilotos necesitan la pared vertical al menos hasta aquí (m). */
export const WALL_TOP_MIN = 2.2;

/** Ventanas simétricas a partir de las del lado de la cabina. */
const mirrored = (half: readonly (readonly [number, number])[]): Glazing[] =>
  half.flatMap(([z, width]) =>
    z === 0
      ? [{ z, width }]
      : [
          { z: -z, width },
          { z, width },
        ],
  );

const wall = (top: number): [number, number] => [HALF_WIDTH, top];

export const ROLLING_STOCK: Record<StockId, RollingStock> = {
  us: {
    id: 'us',
    label: 'Nueva York · acero acanalado',
    chime: 'us',
    body: [160, 166, 170],
    bands: [
      { from: -1, to: -0.72, color: [52, 54, 58] },
      { from: 0.56, to: 0.66, color: [190, 196, 200] },
    ],
    accent: [30, 84, 160],
    finish: 'corrugated',
    roof: {
      color: [128, 132, 136],
      profile: [wall(2.2), [1.08, 2.34], [0.7, 2.43], [0, 2.47]],
      fittings: 'vents',
    },
    windows: {
      list: mirrored([
        [0.68, 1.04],
        [2.02, 1.04],
        [5.0, 0.96],
        [6.34, 0.96],
        [7.68, 0.96],
      ]),
      bottom: 0.72,
      top: 1.62,
      shape: 'square',
      frame: [200, 204, 208],
      mullions: 0,
    },
    cab: {
      kind: 'storm',
      lamps: [
        { x: -0.84, y: 0.34, color: 'white', w: 0.09 },
        { x: -0.6, y: 0.34, color: 'white', w: 0.09 },
        { x: 0.6, y: 0.34, color: 'white', w: 0.09 },
        { x: 0.84, y: 0.34, color: 'white', w: 0.09 },
        { x: -1.04, y: 1.9, color: 'green', w: 0.055 },
        { x: 1.04, y: 1.9, color: 'green', w: 0.055 },
      ],
    },
    interior: { wall: [172, 178, 170], stripe: '#2a5a9a', seat: 0xc0602a },
  },
  uk: {
    id: 'uk',
    label: 'Londres · rojo de techo redondo',
    chime: 'uk',
    body: [168, 34, 28],
    bands: [
      { from: -1, to: -0.6, color: [26, 24, 24] },
      { from: 1.74, to: 1.8, color: [222, 208, 164] },
    ],
    accent: [222, 208, 164],
    finish: 'smooth',
    roof: {
      color: [178, 170, 148],
      profile: [wall(2.2), [1.15, 2.37], [1.0, 2.5], [0.72, 2.59], [0.38, 2.64], [0, 2.65]],
      fittings: 'none',
    },
    windows: {
      list: mirrored([
        [0.72, 1.28],
        [2.22, 1.1],
        [5.12, 1.2],
        [6.55, 1.2],
        [7.98, 1.2],
      ]),
      bottom: 0.66,
      top: 1.66,
      shape: 'rounded',
      frame: [222, 208, 164],
      mullions: 1,
    },
    cab: {
      kind: 'tube',
      lamps: [
        { x: -0.15, y: 0.18, color: 'white', w: 0.09 },
        { x: 0.15, y: 0.18, color: 'white', w: 0.09 },
        { x: -0.92, y: 0.18, color: 'red', w: 0.06 },
        { x: 0.92, y: 0.18, color: 'red', w: 0.06 },
      ],
    },
    interior: { wall: [196, 176, 144], stripe: '#a8241e', seat: 0x3a4a8a },
  },
  jp: {
    id: 'jp',
    label: 'Tokio · amarillo de un faro',
    chime: 'jp',
    body: [232, 188, 36],
    bands: [
      { from: -1, to: -0.7, color: [46, 34, 24] },
      { from: 2.08, to: 2.2, color: [96, 60, 40] },
    ],
    accent: [96, 60, 40],
    finish: 'riveted',
    roof: {
      color: [96, 60, 40],
      profile: [wall(2.2), [1.1, 2.37], [0.8, 2.48], [0.4, 2.53], [0, 2.55]],
      fittings: 'vents',
    },
    windows: {
      list: mirrored([
        [1.5, 1.7],
        [5.45, 1.7],
        [7.6, 1.7],
      ]),
      bottom: 0.7,
      top: 1.7,
      shape: 'square',
      frame: [236, 226, 190],
      mullions: 1,
    },
    cab: {
      kind: 'ginza',
      lamps: [
        { x: 0, y: 2.24, color: 'white', w: 0.17 },
        { x: -0.82, y: 0.3, color: 'red', w: 0.08 },
        { x: 0.82, y: 0.3, color: 'red', w: 0.08 },
      ],
    },
    interior: { wall: [208, 198, 168], stripe: '#7a4a2a', seat: 0x2a7a4a },
  },
  es: {
    id: 'es',
    label: 'Madrid · coche de 1919',
    chime: 'es',
    body: [118, 30, 24],
    bands: [
      { from: -1, to: -0.66, color: [30, 26, 24] },
      { from: -0.46, to: -0.4, color: [190, 152, 72] },
      { from: 0.52, to: 0.58, color: [190, 152, 72] },
      { from: 1.82, to: 1.88, color: [190, 152, 72] },
    ],
    accent: [190, 152, 72],
    finish: 'wood',
    roof: {
      color: [66, 64, 62],
      profile: [wall(2.26), [1.06, 2.36], [0.7, 2.41], [0, 2.43]],
      fittings: 'clerestory',
    },
    windows: {
      list: mirrored([
        [0, 0.8],
        [1.08, 0.8],
        [2.16, 0.8],
        [4.86, 0.8],
        [5.96, 0.8],
        [7.06, 0.8],
        [8.16, 0.8],
      ]),
      bottom: 0.68,
      top: 1.72,
      shape: 'square',
      frame: [150, 100, 52],
      mullions: 0,
    },
    cab: {
      kind: 'coach',
      number: 'M-9',
      lamps: [
        { x: 0, y: 0.34, color: 'white', w: 0.15 },
        { x: -0.86, y: 0.16, color: 'red', w: 0.07 },
        { x: 0.86, y: 0.16, color: 'red', w: 0.07 },
      ],
    },
    interior: { wall: [188, 156, 108], stripe: '#6e1a14', seat: 0x8a5a2c },
  },
  retro: {
    id: 'retro',
    label: 'Años 70 · aluminio de morro inclinado',
    chime: 'retro',
    body: [186, 188, 188],
    bands: [
      { from: -1, to: -0.68, color: [60, 60, 62] },
      { from: 0.38, to: 0.52, color: [212, 110, 30] },
      { from: 0.62, to: 1.78, color: [62, 40, 28] },
    ],
    accent: [212, 110, 30],
    finish: 'smooth',
    roof: {
      color: [150, 150, 148],
      profile: [wall(2.3), [1.04, 2.45], [0, 2.48]],
      fittings: 'ac',
    },
    windows: {
      list: mirrored([
        [1.4, 2.5],
        [5.45, 2.1],
        [7.72, 2.1],
      ]),
      bottom: 0.7,
      top: 1.7,
      shape: 'rounded',
      frame: [34, 26, 20],
      mullions: 0,
    },
    nose: { from: 0.72, slope: 0.55 },
    cab: {
      kind: 'wedge',
      lamps: [
        { x: -0.7, y: 0.14, color: 'white', w: 0.34, h: 0.14 },
        { x: 0.7, y: 0.14, color: 'white', w: 0.34, h: 0.14 },
        { x: -1.04, y: 0.14, color: 'red', w: 0.12, h: 0.14 },
        { x: 1.04, y: 0.14, color: 'red', w: 0.12, h: 0.14 },
      ],
    },
    interior: { wall: [198, 170, 134], stripe: '#d87020', seat: 0x7a3a14 },
  },
  soviet: {
    id: 'soviet',
    label: 'Moscú · dos azules',
    chime: 'soviet',
    body: [34, 62, 108],
    bands: [
      { from: -1, to: -0.7, color: [28, 30, 34] },
      { from: 0.62, to: 2.2, color: [122, 168, 170] },
      { from: 0.56, to: 0.64, color: [228, 216, 176] },
    ],
    accent: [228, 216, 176],
    finish: 'pressed',
    roof: {
      color: [118, 120, 116],
      profile: [wall(2.2), [1.1, 2.37], [0.8, 2.51], [0.4, 2.57], [0, 2.59]],
      fittings: 'vents',
    },
    windows: {
      list: mirrored([
        [0.66, 1.08],
        [2.08, 1.08],
        [5.05, 1.14],
        [6.5, 1.14],
        [7.95, 1.14],
      ]),
      bottom: 0.76,
      top: 1.7,
      shape: 'rounded',
      frame: [30, 32, 34],
      mullions: 1,
    },
    cab: {
      kind: 'eyes',
      number: '3481',
      lamps: [
        { x: -0.72, y: 0.24, color: 'white', w: 0.16 },
        { x: 0.72, y: 0.24, color: 'white', w: 0.16 },
        { x: -0.88, y: 2.0, color: 'red', w: 0.06 },
        { x: 0.88, y: 2.0, color: 'red', w: 0.06 },
      ],
    },
    interior: { wall: [190, 178, 142], stripe: '#3a6a8a', seat: 0x6a2c2c },
  },
  ww2: {
    id: 'ww2',
    label: 'Refugio · material requisado, a oscuras',
    chime: 'ww2',
    body: [90, 92, 74],
    bands: [
      { from: -1, to: -0.72, color: [28, 28, 24] },
      { from: -0.66, to: -0.54, color: [196, 192, 170] },
    ],
    accent: [138, 42, 32],
    finish: 'riveted',
    roof: {
      color: [62, 62, 52],
      profile: [wall(2.2), [1.08, 2.4], [0.72, 2.5], [0.36, 2.54], [0, 2.55]],
      fittings: 'mushroom',
    },
    windows: {
      list: mirrored([
        [0, 1.5],
        [1.95, 1.5],
        [5.15, 1.2],
        [6.6, 1.2],
        [8.0, 1.0],
      ]),
      bottom: 0.72,
      top: 1.66,
      shape: 'arched',
      frame: [60, 56, 42],
      mullions: 1,
      netting: true,
    },
    louvres: [4.45, 8.7],
    cab: {
      kind: 'blackout',
      lamps: [
        { x: -0.76, y: 0.3, color: 'white', w: 0.24, h: 0.06 },
        { x: 0.76, y: 0.3, color: 'white', w: 0.24, h: 0.06 },
        { x: 0, y: 2.1, color: 'red', w: 0.05 },
      ],
    },
    interior: { wall: [130, 124, 98], stripe: '#6a2a1e', seat: 0x4a4430 },
  },
  service: {
    id: 'service',
    label: 'Tren de mantenimiento',
    chime: 'retro',
    body: [184, 140, 24],
    bands: [
      { from: -1, to: -0.6, color: [26, 26, 28] },
      { from: 0.3, to: 0.46, color: [26, 26, 28] },
    ],
    accent: [26, 26, 28],
    finish: 'riveted',
    roof: {
      color: [90, 84, 60],
      profile: [wall(2.3), [1.06, 2.4], [0, 2.42]],
      fittings: 'beacon',
    },
    windows: {
      list: mirrored([
        [1.6, 1.0],
        [6.2, 1.0],
      ]),
      bottom: 0.8,
      top: 1.6,
      shape: 'square',
      frame: [30, 30, 30],
      mullions: 0,
    },
    cab: {
      kind: 'service',
      number: 'M-4',
      lamps: [
        { x: -0.78, y: 0.56, color: 'white', w: 0.11 },
        { x: 0.78, y: 0.56, color: 'white', w: 0.11 },
      ],
    },
    interior: { wall: [128, 122, 100], stripe: '#c89a18', seat: 0x3a3c3e },
  },
};

/** La librea como franjas seguidas y sin solaparse, de abajo arriba, entre `from` y `to`. */
export function liveryStrips(stock: RollingStock, from = BODY_BOTTOM, to = ROOF_LIMIT): Band[] {
  const cuts = [from, to, ...stock.bands.flatMap((b) => [b.from, b.to])]
    .filter((y) => y >= from && y <= to)
    .sort((a, b) => a - b);
  const out: Band[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const [lo, hi] = [cuts[i - 1] as number, cuts[i] as number];
    if (hi - lo < 1e-6) continue;
    const mid = (lo + hi) / 2;
    let color = stock.body;
    for (const b of stock.bands) if (mid > b.from && mid < b.to) color = b.color;
    const last = out[out.length - 1];
    if (last && last.color === color) last.to = hi;
    else out.push({ from: lo, to: hi, color });
  }
  return out;
}

/** Cuánto retrocede el morro del primer coche a la altura `y` (m). */
export const noseSetback = (stock: RollingStock, y: number): number =>
  stock.nose ? Math.max(0, y - stock.nose.from) * stock.nose.slope : 0;

/** El modelo de tren de una llegada: el del metro de su primera parada. */
export function stockFor(net: Network, arrival: TrainArrival): StockId {
  if (arrival.service) return 'service';
  const to = arrival.legs[0]?.to;
  return net.stations.find((s) => s.id === to)?.style ?? 'us';
}
