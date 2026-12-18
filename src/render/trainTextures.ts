import * as THREE from 'three';
import { Random } from '../core/prng';
import { LANG_OF } from '../gen/signLang';
import type { StyleId } from '../gen/styles';
import { CAR_AD_H, CAR_AD_W, paintCarAd } from '../world/adArt';
import { psxTexture } from './textures';
import { CAP_HEIGHT, SIDE_TEXTURE } from '../world/trainShell';
import {
  BODY_BOTTOM,
  liveryStrips,
  type RollingStock,
  type WindowShape,
} from '../world/rollingStock';

/**
 * Texturas procedurales de los trenes (carrocería, testeros, techo, puertas y ventanas), a baja
 * resolución y con la paleta reducida a 5 bits por canal como el resto del mundo. Cada tren lleva
 * la librea de su modelo (`world/rollingStock.ts`) y más suciedad cuanto más profundo.
 */

type RGB = [number, number, number];

/** El interior de un vagón. */
export interface TrainLook {
  body: RGB;
  /** Color de la franja de la librea (`#rrggbb`). */
  stripe: string;
  /** Suciedad y óxido 0..1. */
  dirt: number;
  seed: number;
}

export const rgb = (c: RGB, k = 1): string =>
  `rgb(${Math.min(255, Math.round(c[0] * k))},${Math.min(255, Math.round(c[1] * k))},${Math.min(255, Math.round(c[2] * k))})`;

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

/** Paleta de 5 bits por canal y textura PSX. */
export function finish(c: HTMLCanvasElement, ctx: CanvasRenderingContext2D): THREE.CanvasTexture {
  const img = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) {
    for (let k = 0; k < 3; k++) img.data[i + k] = Math.round((img.data[i + k] as number) / 8) * 8;
  }
  ctx.putImageData(img, 0, 0);
  return psxTexture(new THREE.CanvasTexture(c)) as THREE.CanvasTexture;
}

/** Ruido por píxel (sutil: a distancia centellea). */
export function grain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rng: Random,
  amount: number,
): void {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = rng.range(-amount, amount);
      ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

/** Churretes de suciedad que caen desde arriba y manchas de óxido abajo. */
export function weather(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rng: Random,
  dirt: number,
): void {
  for (let i = 0; i < Math.round(w * 0.12 * (0.4 + dirt)); i++) {
    const x = rng.int(0, w - 1);
    const len = rng.int(Math.round(h * 0.2), Math.round(h * (0.4 + 0.5 * dirt)));
    ctx.fillStyle = `rgba(30,22,14,${0.12 + 0.25 * dirt})`;
    ctx.fillRect(x, rng.int(0, Math.round(h * 0.3)), rng.int(1, 2), len);
  }
  for (let i = 0; i < Math.round(10 * dirt); i++) {
    ctx.fillStyle = `rgba(120,60,28,${0.25 + 0.3 * dirt})`;
    ctx.fillRect(
      rng.int(0, w - 6),
      rng.int(Math.round(h * 0.7), h - 3),
      rng.int(3, 10),
      rng.int(2, 5),
    );
  }
}

/** Lo de fuera: el modelo del tren, lo sucio que está y su semilla. */
export interface Paint {
  stock: RollingStock;
  /** Suciedad y óxido 0..1. */
  dirt: number;
  seed: number;
}

/** Franjas de la librea en un lienzo que cubre de `BODY_BOTTOM` a `BODY_BOTTOM + height` metros. */
function livery(
  ctx: CanvasRenderingContext2D,
  stock: RollingStock,
  w: number,
  h: number,
  height: number,
  k = 1,
): (y: number) => number {
  const row = (y: number): number => Math.round(h - ((y - BODY_BOTTOM) / height) * h);
  for (const band of liveryStrips(stock, BODY_BOTTOM, BODY_BOTTOM + height)) {
    ctx.fillStyle = rgb(band.color, k);
    ctx.fillRect(0, row(band.to), w, row(band.from) - row(band.to));
  }
  return row;
}

/** La chapa de cada modelo: acanalado, remaches, tablas de madera, nervios o paneles lisos. */
function finishing(
  ctx: CanvasRenderingContext2D,
  stock: RollingStock,
  w: number,
  row: (y: number) => number,
): void {
  const light = 'rgba(255,255,255,0.2)';
  const dark = 'rgba(0,0,0,0.3)';
  const line = (y: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, w, 1);
  };
  const column = (x: number, y0: number, y1: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, row(y1), 1, row(y0) - row(y1));
  };
  const rivets = (y: number): void => {
    ctx.fillStyle = dark;
    for (let x = 2; x < w; x += 5) ctx.fillRect(x, row(y), 1, 1);
  };
  switch (stock.finish) {
    case 'corrugated': // canales horizontales del acero sin pintar
      for (let y = row(2.1); y < row(-0.7); y += 3) {
        line(y, light);
        line(y + 1, dark);
      }
      break;
    case 'pressed': // nervios embutidos en el faldón
      for (const y of [-0.45, -0.2, 0.05, 0.3]) {
        line(row(y), light);
        line(row(y) + 1, dark);
      }
      for (const x of [0, w / 2]) column(x, -0.7, 2.2, dark);
      break;
    case 'wood': // tablas verticales barnizadas y molduras
      for (let x = 0; x < w; x += 9) {
        column(x, -0.66, 0.52, dark);
        column(x + 1, -0.66, 0.52, light);
      }
      line(row(0.62), dark);
      break;
    case 'riveted':
      for (const x of [0, w / 4, w / 2, (3 * w) / 4]) {
        column(x, -0.7, 2.2, dark);
        for (let y = -0.6; y < 2.1; y += 0.22) {
          ctx.fillStyle = dark;
          ctx.fillRect(x + 2, row(y), 1, 1);
        }
      }
      rivets(0.56);
      rivets(1.86);
      break;
    default: // paneles lisos cada 3 m
      for (const x of [0, w / 2]) {
        column(x, -0.7, 2.2, dark);
        column(x + 1, -0.7, 2.2, light);
      }
  }
}

/** Carrocería de un lado: 6 m de largo × 3,4 m de alto (de y = −1 a 2,4 m; el andén está en y = 0). */
export function makeSideTexture(paint: Paint): THREE.CanvasTexture {
  const W = 128;
  const H = 64;
  const rng = new Random(paint.seed);
  const [c, ctx] = canvas(W, H);
  const row = livery(ctx, paint.stock, W, H, SIDE_TEXTURE.height);
  finishing(ctx, paint.stock, W, row);
  weather(ctx, W, H, rng, paint.dirt);
  grain(ctx, W, H, rng, 6);
  return finish(c, ctx);
}

/** Testero entre dos coches (2,4 m de ancho), con la puerta de intercomunicación. */
export function makeEndTexture(paint: Paint): THREE.CanvasTexture {
  const W = 64;
  const H = 128;
  const { stock } = paint;
  const rng = new Random(paint.seed + 1);
  const [c, ctx] = canvas(W, H);
  const row = livery(ctx, stock, W, H, CAP_HEIGHT, 0.85);
  // Por encima de la pared, el color del techo
  ctx.fillStyle = rgb(stock.roof.color, 0.85);
  ctx.fillRect(0, 0, W, row(stock.roof.profile[0]![1]));
  // Puerta central con ventanilla
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(22, row(1.95), 20, row(-0.7) - row(1.95));
  ctx.fillStyle = '#0a0d12';
  ctx.fillRect(25, row(1.75), 14, row(0.95) - row(1.75));
  ctx.fillStyle = '#26303c';
  ctx.fillRect(25, row(1.75), 14, 3);
  weather(ctx, W, H, rng, paint.dirt);
  grain(ctx, W, H, rng, 6);
  return finish(c, ctx);
}

export function makeRoofTexture(paint: Paint): THREE.CanvasTexture {
  const W = 64;
  const H = 64;
  const { color } = paint.stock.roof;
  const rng = new Random(paint.seed + 2);
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = rgb(color);
  ctx.fillRect(0, 0, W, H);
  if (paint.stock.finish === 'corrugated') {
    ctx.fillStyle = rgb(color, 0.7); // canales a lo largo del coche
    for (let y = 0; y < H; y += 8) ctx.fillRect(0, y, W, 2);
  } else {
    ctx.fillStyle = rgb(color, 0.72); // juntas de las chapas
    for (let x = 0; x < W; x += 32) ctx.fillRect(x, 0, 2, H);
  }
  weather(ctx, W, H, rng, paint.dirt * 0.6);
  grain(ctx, W, H, rng, 8);
  return finish(c, ctx);
}

/**
 * Forma del cristal de una ventana: `u` de 0 a `w`, `v` de 0 (arriba) a `h`. Las redondeadas tienen
 * las esquinas en curva y las de arco, la parte alta.
 */
export function insideWindow(
  shape: WindowShape,
  u: number,
  v: number,
  w: number,
  h: number,
): boolean {
  if (u < 0 || v < 0 || u > w || v > h) return false;
  if (shape === 'square') return true;
  const radius = shape === 'arched' ? Math.min(w / 2, h * 0.45) : Math.min(w, h) * 0.24;
  const dx = Math.max(radius - u, u - (w - radius), 0);
  // El arco solo redondea por arriba
  const dy = Math.max(radius - v, shape === 'arched' ? 0 : v - (h - radius), 0);
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * Una ventana del costado, con su marco y la forma de su modelo, y el interior encendido detrás.
 * `glow` es lo mismo con el marco apagado (mapa de emisión); fuera de la forma es transparente.
 */
export function makeSideWindowTexture(
  paint: Paint,
  width: number,
): { map: THREE.CanvasTexture; glow: THREE.CanvasTexture } {
  const { windows } = paint.stock;
  const height = windows.top - windows.bottom;
  const PX = 32; // px por metro
  const W = Math.round(width * PX);
  const H = Math.round(height * PX);
  const F = 2; // grosor del marco
  const draw = (lit: boolean): THREE.CanvasTexture => {
    const rng = new Random(paint.seed + 9);
    const [c, ctx] = canvas(W, H);
    const dot = (x: number, y: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!insideWindow(windows.shape, x + 0.5, y + 0.5, W, H)) continue;
        const glass = insideWindow(windows.shape, x + 0.5 - F, y + 0.5 - F, W - 2 * F, H - 2 * F);
        if (!glass) {
          dot(x, y, lit ? '#000000' : rgb(windows.frame));
          continue;
        }
        let color = y < H * 0.2 ? '#f0d890' : '#d8b868'; // techo y luz
        if (y > H * 0.66 && (x - F) % 14 < 10) color = '#6a4a2a'; // respaldos
        if (y === Math.round(H * 0.38)) color = '#8a8a82'; // barra
        // Montantes
        for (let m = 1; m <= windows.mullions; m++) {
          const at = Math.round((m * W) / (windows.mullions + 1));
          if (x === at || x === at - 1) color = lit ? '#000000' : rgb(windows.frame);
        }
        if (windows.netting) {
          // Red antiesquirlas en rombos, con uno sin tapar en el centro
          const open = Math.abs(x - W / 2) / (W * 0.18) + Math.abs(y - H / 2) / (H * 0.3) < 1;
          if (!open) color = (x + y) % 5 === 0 || (x - y + 100) % 5 === 0 ? '#2c2a20' : '#7a6c44';
        }
        dot(x, y, color);
      }
    }
    if (!lit) grain(ctx, W, H, rng, 4);
    if (!lit) {
      // El grano no debe rellenar lo transparente
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (!insideWindow(windows.shape, x + 0.5, y + 0.5, W, H)) ctx.clearRect(x, y, 1, 1);
    }
    return finish(c, ctx);
  };
  return { map: draw(false), glow: draw(true) };
}

/** Rejillas del compartimento de equipos: lamas horizontales entre montantes. */
export function makeLouvreTexture(paint: Paint): THREE.CanvasTexture {
  const W = 128;
  const H = 32;
  const rng = new Random(paint.seed + 11);
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = rgb(paint.stock.body, 0.8);
  ctx.fillRect(0, 0, W, H);
  for (let y = 3; y < H - 2; y += 4) {
    ctx.fillStyle = rgb(paint.stock.body, 0.3);
    ctx.fillRect(0, y, W, 2);
    ctx.fillStyle = rgb(paint.stock.body, 1.15);
    ctx.fillRect(0, y + 2, W, 1);
  }
  ctx.fillStyle = rgb(paint.stock.body, 0.62);
  for (let x = 0; x < W; x += 31) ctx.fillRect(x, 0, 4, H);
  weather(ctx, W, H, rng, paint.dirt);
  grain(ctx, W, H, rng, 6);
  return finish(c, ctx);
}

/** Rótulo del costado: la marca de la línea y un destino que desde fuera no se llega a leer. */
export function makeRollsignTexture(paint: Paint): THREE.CanvasTexture {
  const W = 64;
  const H = 16;
  const rng = new Random(paint.seed + 12);
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#0c0e12';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rgb(paint.stock.accent);
  ctx.fillRect(3, 3, 10, 10);
  ctx.fillStyle = '#e8d49a';
  for (let x = 17; x < W - 6; x += rng.int(3, 6)) ctx.fillRect(x, 6, rng.int(1, 3), 5);
  grain(ctx, W, H, rng, 6);
  return finish(c, ctx);
}

/**
 * Una hoja de puerta corredera por fuera (0,7 × 2,1 m, de y = −0,1 a 2 m): sigue la librea del
 * costado y lleva la ventanilla con la forma de las ventanas de su modelo, con la luz de dentro.
 * `glow` es el mapa de emisión: solo el cristal.
 */
export function makeDoorLeafTexture(paint: Paint): {
  map: THREE.CanvasTexture;
  glow: THREE.CanvasTexture;
} {
  const W = 16;
  const H = 64;
  const { stock } = paint;
  const rng = new Random(paint.seed + 3);
  const [c, ctx] = canvas(W, H);
  const row = (y: number): number => Math.round(H - ((y + 0.1) / 2.1) * H);
  for (const band of liveryStrips(stock, -0.1, 2)) {
    ctx.fillStyle = rgb(band.color, 0.86);
    ctx.fillRect(0, row(band.to), W, row(band.from) - row(band.to));
  }
  if (stock.finish === 'corrugated') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = row(0.6); y < H - 3; y += 3) ctx.fillRect(1, y, W - 2, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; // cantos de la hoja y goma del cierre
  ctx.fillRect(0, 0, 1, H);
  ctx.fillRect(W - 1, 0, 1, H);
  ctx.fillRect(0, 0, W, 2);
  ctx.fillRect(0, H - 3, W, 3);
  ctx.fillStyle = rgb(stock.body, 1.3); // tirador
  ctx.fillRect(W - 4, row(0.75), 1, 6);
  weather(ctx, W, H, rng, paint.dirt * 0.7);
  grain(ctx, W, H, rng, 5);
  const [g, glow] = canvas(W, H);
  glow.fillStyle = '#000000';
  glow.fillRect(0, 0, W, H);
  const top = row(stock.windows.top + 0.06);
  const height = row(stock.windows.bottom + 0.06) - top;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < W - 6; x++) {
      if (!insideWindow(stock.windows.shape, x + 0.5, y + 0.5, W - 6, height)) continue;
      const glass = insideWindow(stock.windows.shape, x - 0.5, y - 0.5, W - 8, height - 2);
      // Lo que se ve dentro: la luz del techo, la pared y un respaldo
      const inside = y < height * 0.2 ? '#f0d890' : y > height * 0.66 ? '#6a4a2a' : '#d8b868';
      ctx.fillStyle = glass ? inside : rgb(stock.windows.frame);
      ctx.fillRect(3 + x, top + y, 1, 1);
      if (!glass) continue;
      glow.fillStyle = inside;
      glow.fillRect(3 + x, top + y, 1, 1);
    }
  }
  return { map: finish(c, ctx), glow: finish(g, glow) };
}

/** Hueco de la puerta visto desde el andén: el interior iluminado con respaldos y barras. */
export function makeBayTexture(look: TrainLook): THREE.CanvasTexture {
  const W = 32;
  const H = 64;
  const rng = new Random(look.seed + 4);
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = rgb(look.body, 0.5); // jambas
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#e8d49a'; // luz del techo
  ctx.fillRect(2, 2, W - 4, 8);
  ctx.fillStyle = '#c9ad6c';
  ctx.fillRect(2, 10, W - 4, 40);
  ctx.fillStyle = '#8a7444'; // pared del fondo
  ctx.fillRect(2, 22, W - 4, 3);
  ctx.fillStyle = look.stripe; // franja interior
  ctx.fillRect(2, 38, W - 4, 2);
  ctx.fillStyle = '#4a3a22'; // suelo
  ctx.fillRect(2, 50, W - 4, 12);
  ctx.fillStyle = '#d8d8c8'; // barra vertical
  ctx.fillRect(W / 2 - 1, 4, 2, 56);
  grain(ctx, W, H, rng, 6);
  return finish(c, ctx);
}

/** Plano de línea sobre las ventanas: franja de la librea con paradas y una marcada. */
export function makeLineMapTexture(look: TrainLook): THREE.CanvasTexture {
  const W = 128;
  const H = 16;
  const rng = new Random(look.seed + 6);
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = rgb(look.body, 1.15);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rgb(look.body, 0.6);
  ctx.fillRect(0, 0, W, 1);
  ctx.fillRect(0, H - 1, W, 1);
  ctx.fillStyle = look.stripe;
  ctx.fillRect(6, 7, W - 12, 3);
  const stops = 7;
  const here = rng.int(1, stops - 2);
  for (let i = 0; i < stops; i++) {
    const x = 9 + Math.round((i * (W - 18)) / (stops - 1));
    ctx.fillStyle = i === here ? '#e03030' : '#f4f4ea';
    ctx.fillRect(x - 2, 5, 5, 7);
    ctx.fillStyle = '#20242a';
    ctx.fillRect(x - 1, 2, 3, 2); // nombre (ilegible a propósito)
  }
  grain(ctx, W, H, rng, 6);
  return finish(c, ctx);
}

/** Cartel publicitario desvaído sobre las ventanas, en el idioma del metro del que sale el tren. */
export function makeAdTexture(
  look: TrainLook,
  n: number,
  style: StyleId,
  level: number,
): THREE.CanvasTexture {
  const rng = new Random(look.seed + 40 + n);
  const [c, ctx] = canvas(CAR_AD_W, CAR_AD_H);
  paintCarAd(ctx, LANG_OF[style], n, level, rng);
  ctx.fillStyle = rgb(look.body, 0.5); // el marco del portacarteles
  ctx.fillRect(0, 0, CAR_AD_W, 1);
  ctx.fillRect(0, CAR_AD_H - 1, CAR_AD_W, 1);
  grain(ctx, CAR_AD_W, CAR_AD_H, rng, 8);
  return finish(c, ctx);
}

/**
 * Una hoja de puerta vista desde dentro (0,7 × 2,1 m). La ventanilla queda transparente (se ve a
 * través) con la forma de las ventanas del modelo.
 */
export function makeCarDoorTexture(look: TrainLook, shape: WindowShape): THREE.CanvasTexture {
  const W = 16;
  const H = 64;
  const rng = new Random(look.seed + 3);
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = rgb(look.body, 0.74);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rgb(look.body, 0.42); // cantos de la hoja y goma del cierre
  ctx.fillRect(0, 0, 1, H);
  ctx.fillRect(W - 1, 0, 1, H);
  ctx.fillRect(0, 0, W, 2);
  ctx.fillRect(0, H - 3, W, 3);
  ctx.fillStyle = rgb(look.body, 1.25); // marco
  ctx.fillRect(2, 7, W - 4, 24);
  ctx.fillStyle = look.stripe;
  ctx.fillRect(0, 44, W, 3);
  ctx.fillStyle = rgb(look.body, 1.3); // tirador
  ctx.fillRect(W - 4, 34, 1, 6);
  weather(ctx, W, H, rng, look.dirt * 0.7);
  grain(ctx, W, H, rng, 5);
  for (let y = 0; y < 22; y++)
    for (let x = 0; x < W - 6; x++)
      if (insideWindow(shape, x + 0.5, y + 0.5, W - 6, 22)) ctx.clearRect(3 + x, 8 + y, 1, 1);
  return finish(c, ctx);
}

// --- Interior del vagón ---

const hex = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/**
 * Pared del vagón: 2 m de largo × 2,6 m de alto (una sola repetición vertical, ver `trainCar.ts`).
 * Zócalo oscuro, franja de la librea a la altura de la cintura, paneles claros con junta
 * y rodapié de techo.
 */
export function makeCarWallTexture(look: TrainLook): THREE.CanvasTexture {
  const W = 64;
  const H = 64; // 2,6 m → 4 cm por fila
  const rng = new Random(look.seed + 21);
  const [c, ctx] = canvas(W, H);
  const row = (y: number) => Math.round(H - (y / 2.6) * H); // y en metros → fila
  ctx.fillStyle = rgb(look.body, 1.0);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rgb(look.body, 0.55); // zócalo
  ctx.fillRect(0, row(0.8), W, H - row(0.8));
  ctx.fillStyle = look.stripe; // franja
  ctx.fillRect(0, row(0.98), W, row(0.8) - row(0.98));
  ctx.fillStyle = rgb(look.body, 0.8);
  ctx.fillRect(0, row(0.8) - 1, W, 1);
  ctx.fillRect(0, 0, W, row(2.2)); // friso de techo
  ctx.fillStyle = rgb(look.body, 1.12);
  ctx.fillRect(0, row(2.2), W, 1);
  ctx.fillStyle = rgb(look.body, 0.7); // juntas de panel cada metro
  for (const x of [0, W / 2]) ctx.fillRect(x, row(2.2), 1, row(0.98) - row(2.2));
  ctx.fillStyle = rgb(look.body, 0.85); // remaches
  for (const x of [2, W / 2 + 2])
    for (let y = row(2.1); y < row(1.05); y += 9) ctx.fillRect(x, y, 1, 1);
  weather(ctx, W, H, rng, look.dirt * 0.8);
  grain(ctx, W, H, rng, 6);
  return finish(c, ctx);
}

/** Suelo de linóleo gastado con tacos antideslizantes y la banda amarilla bajo las puertas. */
export function makeCarFloorTexture(look: TrainLook): THREE.CanvasTexture {
  const S = 64;
  const rng = new Random(look.seed + 22);
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = '#3a3c3e';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#4a4d4f';
  for (let y = 2; y < S; y += 4)
    for (let x = (y / 4) % 2 ? 2 : 0; x < S; x += 4) ctx.fillRect(x, y, 2, 2);
  ctx.fillStyle = '#26282a';
  ctx.fillRect(0, 0, S, 1);
  ctx.fillRect(0, 0, 1, S);
  // mugre y pisadas
  for (let i = 0; i < 18 + look.dirt * 40; i++) {
    ctx.fillStyle = `rgba(20,14,8,${0.15 + 0.3 * look.dirt})`;
    ctx.fillRect(rng.int(0, S - 5), rng.int(0, S - 5), rng.int(2, 6), rng.int(1, 3));
  }
  grain(ctx, S, S, rng, 8);
  return finish(c, ctx);
}

/** Techo: paneles blancos sucios con rejillas de ventilación. */
export function makeCarCeilTexture(look: TrainLook): THREE.CanvasTexture {
  const S = 64;
  const rng = new Random(look.seed + 23);
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = rgb(look.body, 1.1);
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = rgb(look.body, 0.62);
  ctx.fillRect(0, 0, S, 1);
  ctx.fillRect(0, 0, 1, S);
  ctx.fillRect(S / 2, 0, 1, S);
  for (let x = 6; x < 26; x += 3) ctx.fillRect(x, 40, 2, 12); // rejilla
  weather(ctx, S, S, rng, look.dirt * 0.5);
  grain(ctx, S, S, rng, 7);
  return finish(c, ctx);
}

/** Tapicería de los asientos: tela con dibujo de rombos y desgaste. */
export function makeSeatTexture(look: TrainLook, seat: number): THREE.CanvasTexture {
  const S = 32;
  const rng = new Random(look.seed + 24);
  const base = hex(seat);
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = rgb(base, 0.9);
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = rgb(base, 1.25);
  for (let y = 0; y < S; y += 4)
    for (let x = (y / 4) % 2 ? 2 : 0; x < S; x += 4) ctx.fillRect(x, y, 1, 1);
  ctx.fillStyle = rgb(base, 0.55);
  ctx.fillRect(0, 0, S, 1);
  for (let i = 0; i < 6 + look.dirt * 14; i++) {
    ctx.fillStyle = `rgba(10,8,6,${0.2 + 0.3 * look.dirt})`; // quemaduras y manchas
    ctx.fillRect(rng.int(0, S - 3), rng.int(0, S - 3), rng.int(1, 3), rng.int(1, 3));
  }
  grain(ctx, S, S, rng, 10);
  return finish(c, ctx);
}

/** Fuelle de la pasarela entre coches: goma negra acanalada. */
export function makeBellowsTexture(seed: number): THREE.CanvasTexture {
  const S = 32;
  const rng = new Random(seed + 25);
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = '#1c1d20';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#0c0d0f';
  for (let x = 0; x < S; x += 4) ctx.fillRect(x, 0, 2, S);
  grain(ctx, S, S, rng, 6);
  return finish(c, ctx);
}

/** Chapa de la plataforma de la pasarela: gris con damero. */
export function makePlateTexture(seed: number): THREE.CanvasTexture {
  const S = 32;
  const rng = new Random(seed + 26);
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = '#5a5d60';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#767a7e';
  for (let y = 0; y < S; y += 4)
    for (let x = ((y / 4) % 2) * 4; x < S; x += 8) ctx.fillRect(x, y, 4, 4);
  grain(ctx, S, S, rng, 8);
  return finish(c, ctx);
}
