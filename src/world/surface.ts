import type { Box, StationGeometry, TiltedBox } from './stationGeometry';

/**
 * Qué hay bajo los pies: la etiqueta de material de la superficie más alta en la que se puede estar
 * en ese punto (la misma que usa el dibujo, así que lo que suena es lo que se ve). Puro.
 */

/** Semiancho y semifondo (m) de la alfombra aislante del kit. */
const MAT_HALF = 0.75;
/** Margen (m) entre los pies y la superficie para darla por pisada. */
const REACH = 0.35;

const over = (b: Box, x: number, z: number): boolean =>
  Math.abs(x - b.x) <= b.sx / 2 && Math.abs(z - b.z) <= b.sz / 2;

/** Altura de la cara de arriba de una rampa (caja inclinada) en ese punto, o `null` fuera de ella. */
function rampTop(b: TiltedBox, x: number, z: number): number | null {
  const alongZ = b.rotX !== 0 || b.rotZ === 0;
  const angle = alongZ ? -b.rotX : b.rotZ;
  const length = alongZ ? b.sz : b.sx;
  const d = alongZ ? z - b.z : x - b.x;
  if (Math.abs(alongZ ? x - b.x : z - b.z) > (alongZ ? b.sx : b.sz) / 2) return null;
  const half = (Math.cos(angle) * length) / 2;
  if (Math.abs(d) > half) return null;
  return b.y + b.sy / 2 / Math.cos(angle) + d * Math.tan(angle);
}

export function surfaceTagAt(
  geo: StationGeometry,
  x: number,
  feet: number,
  z: number,
): string | null {
  let best: string | null = null;
  let top = -Infinity;
  const consider = (height: number, tag: string): void => {
    if (height <= feet + REACH && height >= feet - REACH && height > top) {
      top = height;
      best = tag;
    }
  };
  for (const list of [geo.floors, geo.pitFloors, geo.props])
    for (const b of list) {
      // De los objetos solo cuentan las losas y tarimas, no los muebles ni las barandillas
      if (list === geo.props && b.mat !== 'deck' && b.mat !== 'planks' && b.mat !== 'stair')
        continue;
      if (!over(b, x, z)) continue;
      consider(b.y + b.sy / 2, list === geo.pitFloors ? 'pit' : b.mat);
    }
  for (const b of geo.tilted) {
    if (b.mat === 'rail') continue;
    const height = rampTop(b, x, z);
    if (height !== null) consider(height, b.mat);
  }
  for (const p of geo.pieces)
    if (p.piece === 'rubber_mat' && Math.abs(x - p.x) < MAT_HALF && Math.abs(z - p.z) < MAT_HALF)
      if (Math.abs(feet - p.y) < REACH) return 'rubber';
  return best;
}
