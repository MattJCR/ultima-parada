import * as THREE from 'three';
import { Random } from '../core/prng';
import { HALF_WIDTH, BODY_BOTTOM, liveryStrips, type RGB } from '../world/rollingStock';
import { lineWidth, paintText } from '../world/signFont';
import { CAP_HEIGHT } from '../world/trainShell';
import { canvas, finish, grain, insideWindow, rgb, weather, type Paint } from './trainTextures';

/**
 * El frontal de la cabina de cada modelo, pintado entero en su textura (puertas, parabrisas,
 * rótulos y adornos): en relieve solo van los faros y el enganche. Las medidas, en metros.
 */

const W = 64;
const H = 128;

interface Face {
  /** Rectángulo de `x0` a `x1` y de `y0` a `y1` (m). `glow`: además brilla en la oscuridad. */
  rect(x0: number, x1: number, y0: number, y1: number, color: string, glow?: string): void;
  /** Ventana de cabina con su marco, de esquinas redondeadas o en arco. */
  window(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    frame: string,
    shape?: 'square' | 'rounded' | 'arched',
  ): void;
  /** Texto centrado en (`x`, `y`) con la fuente de los carteles. */
  text(value: string, x: number, y: number, color: string, glow?: boolean): void;
  disc(x: number, y: number, radius: number, color: string, glow?: boolean): void;
}

const column = (x: number): number => Math.round(((x + HALF_WIDTH) / (2 * HALF_WIDTH)) * W);
const row = (y: number): number => Math.round(H - ((y - BODY_BOTTOM) / CAP_HEIGHT) * H);
/** La penumbra de la cabina tras el cristal. */
const CAB_DARK = '#121822';
const CAB_GLOW = '#1c2636';

function painter(ctx: CanvasRenderingContext2D, emissive: CanvasRenderingContext2D): Face {
  const fill = (
    c: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const rect: Face['rect'] = (x0, x1, y0, y1, color, glow) => {
    const [x, y] = [column(x0), row(y1)];
    fill(ctx, color, x, y, column(x1) - x, row(y0) - y);
    fill(emissive, glow ?? '#000000', x, y, column(x1) - x, row(y0) - y);
  };
  const pixel = (x: number, y: number, color: string, glow: string): void => {
    fill(ctx, color, x, y, 1, 1);
    fill(emissive, glow, x, y, 1, 1);
  };
  return {
    rect,
    window(x0, x1, y0, y1, frame, shape = 'square') {
      const [left, top] = [column(x0), row(y1)];
      const [w, h] = [column(x1) - left, row(y0) - top];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!insideWindow(shape, x + 0.5, y + 0.5, w, h)) continue;
          if (!insideWindow(shape, x - 0.5, y - 0.5, w - 2, h - 2)) {
            pixel(left + x, top + y, frame, '#000000');
          } else {
            const shine = y < h * 0.3 && (x + y) % 9 < 3; // reflejo en diagonal
            pixel(left + x, top + y, shine ? '#2a3648' : CAB_DARK, CAB_GLOW);
          }
        }
      }
    },
    text(value, x, y, color, glow = false) {
      const left = column(x) - Math.floor(lineWidth(value) / 2);
      for (const c of glow ? [ctx, emissive] : [ctx]) {
        c.fillStyle = color;
        paintText(c, value, left, row(y) - 3);
      }
    },
    disc(x, y, radius, color, glow = false) {
      const [cx, cy] = [column(x), row(y)];
      const rx = (radius / (2 * HALF_WIDTH)) * W;
      const ry = (radius / CAP_HEIGHT) * H;
      for (let j = Math.floor(-ry); j <= ry; j++)
        for (let i = Math.floor(-rx); i <= rx; i++)
          if ((i / rx) ** 2 + (j / ry) ** 2 <= 1)
            pixel(cx + i, cy + j, color, glow ? color : '#000000');
    },
  };
}

/** `route`: número de la línea, para los modelos que lo llevan en el frontal. */
export function makeCabTexture(
  paint: Paint,
  route: string,
): { map: THREE.CanvasTexture; glow: THREE.CanvasTexture } {
  const { stock } = paint;
  const rng = new Random(paint.seed + 13);
  const [c, ctx] = canvas(W, H);
  const [e, emissive] = canvas(W, H);
  emissive.fillStyle = '#000000';
  emissive.fillRect(0, 0, W, H);
  const face = painter(ctx, emissive);
  for (const band of liveryStrips(stock)) face.rect(-1.2, 1.2, band.from, band.to, rgb(band.color));
  // Por encima de la pared, el color del techo
  const wallTop = stock.roof.profile[0]![1];
  face.rect(-1.2, 1.2, wallTop, 2.65, rgb(stock.roof.color));

  const shade = (color: RGB, k: number): string => rgb(color, k);
  const frame = shade(stock.windows.frame, 1);
  const seam = shade(stock.body, 0.45);
  /** Puerta central de la cabina: su hueco y los cantos. */
  const door = (half: number, top: number): void => {
    face.rect(-half - 0.04, half + 0.04, -0.68, top + 0.05, seam);
    face.rect(-half, half, -0.64, top, shade(stock.body, 0.88));
    face.rect(half - 0.1, half - 0.06, 0.62, 0.9, shade(stock.body, 1.4)); // tirador
  };
  /** Rótulo de destino: se enciende, pero no se llega a leer. */
  const blind = (x0: number, x1: number, y0: number, y1: number, ink: string): void => {
    face.rect(x0 - 0.05, x1 + 0.05, y0 - 0.04, y1 + 0.04, '#08090c');
    for (let x = x0 + 0.08; x < x1 - 0.12; x += 0.16 + rng.range(0, 0.06))
      face.rect(x, x + 0.1, y0 + 0.06, y1 - 0.06, ink, ink);
  };

  switch (stock.cab.kind) {
    case 'storm': {
      for (let y = -0.6; y < 0.56; y += 0.11) face.rect(-1.2, 1.2, y, y + 0.04, seam);
      door(0.4, 2.05);
      face.window(-0.28, 0.28, 0.92, 1.82, frame);
      for (const s of [-1, 1]) face.window(s * 0.82 - 0.27, s * 0.82 + 0.27, 0.86, 1.72, frame);
      // Marca de línea en disco y destino
      face.disc(-0.82, 2.02, 0.18, rgb(stock.accent), true);
      face.text(route, -0.82, 2.02, '#f4f4f0', true);
      blind(0.56, 1.08, 1.96, 2.14, '#e8e4d0');
      face.rect(-1.2, 1.2, -0.22, -0.08, '#3a3d42'); // antiescalada
      break;
    }
    case 'tube': {
      door(0.36, 2.02);
      face.window(-0.24, 0.24, 0.92, 1.8, frame, 'arched');
      for (const s of [-1, 1])
        face.window(s * 0.76 - 0.3, s * 0.76 + 0.3, 0.82, 1.7, frame, 'rounded');
      blind(-0.56, 0.56, 2.08, 2.34, '#f2e6b8');
      face.rect(-0.34, 0.34, 0.06, 0.32, '#141416'); // caja del farol de línea
      face.text(route, 0, 0.5, rgb(stock.accent));
      break;
    }
    case 'ginza': {
      for (let y = -0.5; y < 2.0; y += 0.16)
        for (const x of [-1.12, -0.46, 0.46, 1.12])
          face.rect(x - 0.02, x + 0.02, y, y + 0.03, seam);
      door(0.34, 1.9);
      face.window(-0.24, 0.24, 0.92, 1.74, frame);
      for (const s of [-1, 1]) face.window(s * 0.78 - 0.28, s * 0.78 + 0.28, 0.86, 1.74, frame);
      blind(-0.3, 0.3, 1.86, 1.98, '#f4f0e0');
      face.disc(0, 2.24, 0.24, '#3a2a1a'); // aro del faro
      break;
    }
    case 'coach': {
      const gold = rgb(stock.accent);
      for (const x of [-0.72, 0, 0.72]) {
        face.rect(x - 0.31, x + 0.31, 0.72, 1.76, frame);
        face.window(x - 0.25, x + 0.25, 0.78, 1.7, shade(stock.windows.frame, 0.6));
      }
      // Recuadro fileteado en oro con el número del coche
      for (const y of [-0.36, 0.06]) face.rect(-0.62, 0.62, y, y + 0.03, gold);
      for (const x of [-0.62, 0.59]) face.rect(x, x + 0.03, -0.36, 0.09, gold);
      face.text(stock.cab.number ?? '', 0, -0.14, gold);
      blind(-0.42, 0.42, 1.96, 2.14, '#f2e0a8');
      break;
    }
    case 'wedge': {
      face.rect(-1.14, 1.14, 0.78, 2.26, '#17110c'); // máscara del parabrisas
      face.window(-1.06, -0.04, 0.9, 2.14, '#241a12', 'rounded');
      face.window(0.04, 1.06, 0.9, 2.14, '#241a12', 'rounded');
      blind(-0.36, 0.36, 2.14, 2.24, '#ffb040');
      face.rect(-1.2, 1.2, 0.38, 0.52, rgb(stock.accent));
      for (const s of [-1, 1]) face.rect(s * 0.87 - 0.36, s * 0.87 + 0.36, 0.02, 0.26, '#1a1a1e');
      face.text(route, 0, 0.69, '#f0ece0');
      break;
    }
    case 'eyes': {
      door(0.34, 2.0);
      face.window(-0.22, 0.22, 0.96, 1.82, frame, 'rounded');
      for (const s of [-1, 1])
        face.window(s * 0.78 - 0.33, s * 0.78 + 0.33, 0.9, 1.82, frame, 'rounded');
      for (const s of [-1, 1]) face.disc(s * 0.72, 0.24, 0.22, '#c8c8c0'); // cercos de los faros
      // La chapa con el número, sobre la franja: más abajo la taparían los faros
      face.rect(-0.46, 0.46, 0.68, 0.92, '#e4d8b0');
      face.text(stock.cab.number ?? '', 0, 0.8, '#1c2a48');
      blind(-0.38, 0.38, 2.06, 2.2, '#f4ecc8');
      break;
    }
    case 'blackout': {
      door(0.36, 1.98);
      face.window(-0.24, 0.24, 1.02, 1.72, frame, 'arched');
      for (const s of [-1, 1]) {
        face.window(s * 0.78 - 0.25, s * 0.78 + 0.25, 1.02, 1.64, frame, 'arched');
        // Cinta en aspa contra las esquirlas y franja blanca de la esquina
        for (let t = 0; t < 1; t += 0.05) {
          const y = 1.06 + t * 0.52;
          for (const x of [s * 0.78 - 0.2 + t * 0.4, s * 0.78 + 0.2 - t * 0.4])
            face.rect(x - 0.02, x + 0.02, y, y + 0.03, '#a8a48c');
        }
        face.rect(s * 1.14 - 0.05, s * 1.14 + 0.05, -0.66, 2.1, '#c4c0aa');
      }
      face.rect(-0.44, 0.44, 2.02, 2.18, '#101010'); // rótulo tapado
      break;
    }
    case 'service': {
      for (let x = -1.6; x < 1.6; x += 0.36)
        for (let y = -0.58; y < 0.3; y += 0.04) {
          const at = x + (y + 0.58) * 0.6;
          face.rect(at, at + 0.18, y, y + 0.04, '#141416');
        }
      for (const s of [-1, 1]) face.window(s * 0.56 - 0.44, s * 0.56 + 0.44, 1.0, 1.94, '#1c1c1e');
      face.text(stock.cab.number ?? '', 0, 0.78, '#141416');
      break;
    }
  }

  weather(ctx, W, H, rng, paint.dirt * 0.8);
  grain(ctx, W, H, rng, 5);
  return { map: finish(c, ctx), glow: finish(e, emissive) };
}
