import * as THREE from 'three';
import { Random } from '../../core/prng';
import { t, type Lang } from '../../i18n';
import { STYLES, type StyleId } from '../../gen/styles';
import { psxTexture } from '../../render/textures';
import { paintText, lineWidth } from '../signFont';
import { AD_H, AD_W, paintWallAd } from '../adArt';
import { AD_LANGS, ADS_H, ADS_W, ART_H, ART_W } from './art';

/**
 * Texturas de lo que se ve por las ventanas, pintadas en lienzo: hormigón, azulejos, losas, el
 * resplandor de las lámparas, el atlas de carteles, los rótulos de estación y el cristal. Las de
 * pared van en grises: el color lo pone cada vértice.
 */

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d') as Ctx;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

const world = (c: HTMLCanvasElement): THREE.Texture => psxTexture(new THREE.CanvasTexture(c));
const crisp = (c: HTMLCanvasElement): THREE.Texture =>
  psxTexture(new THREE.CanvasTexture(c), { crisp: true });

function speckle(
  ctx: Ctx,
  w: number,
  h: number,
  rng: Random,
  n: number,
  light: number,
  dark: number,
): void {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rng.chance(0.5) ? `rgba(255,255,255,${light})` : `rgba(0,0,0,${dark})`;
    ctx.fillRect(rng.int(0, w - 1), rng.int(0, h - 1), rng.int(1, 2), rng.int(1, 2));
  }
}

/** Hormigón encofrado: tablones, juntas, coqueras y manchas. */
export function makeConcrete(seed: number): THREE.Texture {
  const rng = new Random(seed);
  const [c, ctx] = canvas(64, 64);
  ctx.fillStyle = '#d4d4d4';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 16) {
    ctx.fillStyle = `rgba(0,0,0,${rng.range(0, 0.12)})`;
    ctx.fillRect(0, y, 64, 16);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, y, 64, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 0, 1, 64);
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = `rgba(40,34,20,${rng.range(0.08, 0.2)})`;
    ctx.fillRect(rng.int(0, 56), rng.int(0, 56), rng.int(3, 14), rng.int(2, 18));
  }
  speckle(ctx, 64, 64, rng, 260, 0.12, 0.2);
  return world(c);
}

/** Azulejo de `tile` px (2 m = 64 px), con juntas y alguna pieza rota o cambiada. */
export function makeWallTiles(tile: number, seed: number): THREE.Texture {
  const rng = new Random(seed);
  const [c, ctx] = canvas(64, 64);
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, 64, 64);
  const h = tile === 32 ? 16 : tile === 16 ? 8 : 6;
  const w = tile === 32 ? 32 : tile === 16 ? 16 : 8;
  for (let y = 0, row = 0; y < 64; y += h, row++) {
    const offset = tile === 8 ? 0 : (row % 2) * (w / 2);
    for (let x = -offset; x < 64; x += w) {
      const k = rng.float();
      if (k < 0.3) {
        ctx.fillStyle = `rgba(0,0,0,${rng.range(0.03, 0.12)})`;
        ctx.fillRect(x, y, w, h);
      }
      if (k > 0.98) {
        ctx.fillStyle = 'rgba(40,30,20,0.55)';
        ctx.fillRect(x + 1, y + 1, rng.int(2, w - 1), rng.int(1, h - 1));
      }
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(x, y, 1, h);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + 1, y + 1, w - 2, 1);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(0, y, 64, 1);
  }
  speckle(ctx, 64, 64, rng, 90, 0.08, 0.16);
  return world(c);
}

export function makeFloor(seed: number): THREE.Texture {
  const rng = new Random(seed);
  const [c, ctx] = canvas(64, 64);
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 16)
    for (let x = 0; x < 64; x += 16) {
      ctx.fillStyle = `rgba(0,0,0,${rng.range(0, 0.16)})`;
      ctx.fillRect(x, y, 16, 16);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(x, y, 1, 16);
      ctx.fillRect(x, y, 16, 1);
    }
  speckle(ctx, 64, 64, rng, 200, 0.1, 0.22);
  return world(c);
}

/** Resplandor redondo en escalones (PSX: sin degradado suave). */
export function makeGlow(): THREE.Texture {
  const [c, ctx] = canvas(32, 32);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 16;
      const k = Math.max(0, 1 - d);
      const v = Math.round((Math.round(k * k * 12) / 12) * 255);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return world(c);
}

const text = (ctx: Ctx, s: string, x: number, y: number, color: string, scale = 1): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  paintText(ctx, s, 0, 0);
  ctx.restore();
};

const centred = (ctx: Ctx, s: string, cx: number, y: number, color: string, scale = 1): void =>
  text(ctx, s, Math.round(cx - (lineWidth(s) * scale) / 2), y, color, scale);

/** El atlas de anuncios (ver `art.ts`), con lo que anuncian a la profundidad `level`. */
export function makeAdsAtlas(level: number, seed: number): THREE.Texture {
  const [c, ctx] = canvas(ADS_W, ADS_H);
  const [one, oneCtx] = canvas(AD_W, AD_H);
  AD_LANGS.forEach((lang, row) => {
    for (let n = 0; n < 4; n++) {
      paintWallAd(oneCtx, lang, n, level, new Random(seed + row * 4 + n));
      ctx.drawImage(one, n * AD_W, row * AD_H);
    }
  });
  return crisp(c);
}

/**
 * El atlas de carteles y rótulos (ver `art.ts`), con los textos en `lang` (el atlas es de un
 * trayecto: quien lo guarda lo rehace al cambiar el idioma).
 */
export function makeArtAtlas(seed: number, lang?: Lang): THREE.Texture {
  const say = (key: Parameters<typeof t>[0]): string => t(key, undefined, lang);
  const rng = new Random(seed);
  const [c, ctx] = canvas(ART_W, ART_H);
  const fill = (color: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // Salida
  fill('#14603a', 0, 48, 48, 16);
  text(ctx, say('art.exit'), 2, 52, '#e8fff0');
  fill('#e8fff0', 40, 55, 6, 2);
  fill('#e8fff0', 43, 53, 1, 6);
  fill('#e8fff0', 44, 54, 1, 4);
  // Salida de emergencia: hombre corriendo hacia la puerta
  fill('#18a050', 48, 48, 32, 16);
  fill('#ffffff', 68, 50, 9, 12);
  fill('#18a050', 70, 52, 5, 10);
  for (const [x, y, w, h] of [
    [57, 50, 3, 3],
    [55, 53, 5, 4],
    [53, 54, 2, 1],
    [60, 55, 3, 1],
    [55, 57, 2, 3],
    [53, 60, 2, 2],
    [59, 57, 2, 2],
    [61, 59, 2, 3],
  ] as const)
    fill('#ffffff', x, y, w, h);
  // Mojones kilométricos
  ['4', '7', '9'].forEach((n, i) => {
    fill('#d8d8c8', 80 + i * 16, 48, 16, 16);
    centred(ctx, n, 88 + i * 16, 52, '#14161a');
  });
  // Clausurada
  fill('#8a2820', 128, 48, 64, 16);
  fill('#e8e0c8', 129, 49, 62, 1);
  fill('#e8e0c8', 129, 62, 62, 1);
  centred(ctx, say('art.closed'), 160, 52, '#f0e8d0');
  // Peligro eléctrico
  fill('#e8c020', 192, 48, 16, 16);
  for (const [x, y, w, h] of [
    [200, 50, 3, 3],
    [198, 53, 3, 3],
    [198, 55, 6, 2],
    [201, 57, 3, 3],
    [199, 60, 3, 2],
  ] as const)
    fill('#14140c', x, y, w, h);
  // Reloj
  fill('#14161a', 208, 48, 16, 16);
  fill('#e8e8dc', 210, 49, 12, 14);
  fill('#e8e8dc', 209, 51, 14, 10);
  fill('#14161a', 215, 51, 2, 6);
  fill('#14161a', 216, 55, 5, 2);
  // Pintadas
  const tags: [number, string, string][] = [
    [0, say('art.up'), '#e04040'],
    [64, say('art.noDown'), '#e8e8e0'],
    [128, say('art.hello'), '#48c0e0'],
  ];
  for (const [x, word, color] of tags) {
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${rng.int(80, 180)},${rng.int(60, 160)},${rng.int(60, 180)},0.35)`;
      ctx.fillRect(x + rng.int(2, 54), 66 + rng.int(0, 24), rng.int(2, 8), rng.int(1, 3));
    }
    const scale = lineWidth(word.replace('?', '')) * 2 <= 60 ? 2 : 1;
    centred(ctx, word.replace('?', ''), x + 32, scale === 2 ? 72 : 76, color, scale);
    for (let i = 0; i < 6; i++)
      fill(color, x + rng.int(8, 54), 84 + rng.int(0, 4), 1, rng.int(3, 7));
  }
  // Máquina expendedora
  fill('#20242c', 192, 64, 32, 64);
  fill('#b8d8ff', 194, 66, 22, 44);
  for (let y = 68; y < 108; y += 10)
    for (let x = 196; x < 214; x += 6) {
      fill(rng.pick(['#e04030', '#30a050', '#e8b020', '#8040a0']), x, y, 4, 7);
      fill('#202838', x - 1, y + 8, 6, 1);
    }
  fill('#e8e4d8', 218, 72, 4, 14);
  fill('#ff4030', 219, 74, 2, 2);
  fill('#08090c', 196, 114, 18, 8);
  // Horario
  fill('#e8e4d8', 224, 64, 32, 48);
  fill('#1a3f8f', 224, 64, 32, 9);
  centred(ctx, say('art.line'), 240, 65, '#ffffff');
  for (let y = 76; y < 110; y += 4) {
    fill('#4a4a48', 227, y, 8, 2);
    fill('#8a8a84', 238, y, rng.int(8, 15), 2);
  }
  return crisp(c);
}

/** El rótulo con el nombre de una estación, con los colores de su estilo (128 × 24 px). */
export function makeNameSign(name: string, style: StyleId): THREE.Texture {
  const look = STYLES[style].sign;
  const [c, ctx] = canvas(128, 24);
  ctx.fillStyle = look.platform;
  ctx.fillRect(0, 0, 128, 24);
  ctx.fillStyle = look.border;
  ctx.fillRect(2, 2, 124, 1);
  ctx.fillRect(2, 21, 124, 1);
  ctx.fillStyle = look.accent;
  ctx.fillRect(4, 9, 6, 6);
  ctx.fillRect(118, 9, 6, 6);
  // La fuente de píxeles no lleva tildes
  const plain = name.toUpperCase();
  const width = lineWidth(plain);
  const scale = width * 2 <= 104 ? 2 : 1;
  if (width * scale <= 104) centred(ctx, plain, 64, scale === 2 ? 5 : 9, look.ink, scale);
  else {
    // Dos líneas si no cabe en una
    const cut = plain.lastIndexOf(' ');
    if (cut > 0) {
      centred(ctx, plain.slice(0, cut), 64, 4, look.ink);
      centred(ctx, plain.slice(cut + 1), 64, 13, look.ink);
    } else centred(ctx, plain.slice(0, 17), 64, 9, look.ink);
  }
  return crisp(c);
}

/**
 * El cristal de la ventana, sobre transparente: apenas un reflejo de los tubos del vagón, mugre en
 * el borde de abajo. Muy tenue: cualquier cosa más fuerte se lee como algo que está fuera.
 */
export function makeGlass(seed: number): THREE.CanvasTexture {
  const rng = new Random(seed);
  const [c, ctx] = canvas(128, 64);
  ctx.clearRect(0, 0, 128, 64);
  // Reflejo de los fluorescentes del vagón
  ctx.fillStyle = 'rgba(210,230,225,0.035)';
  ctx.fillRect(0, 6, 128, 3);
  // Brillo en diagonal
  ctx.fillStyle = 'rgba(255,255,255,0.016)';
  for (let y = 0; y < 64; y++) ctx.fillRect(34 - (y >> 1), y, 9, 1);
  // Mugre acumulada abajo
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = `rgba(60,52,36,${rng.range(0.06, 0.2)})`;
    ctx.fillRect(rng.int(0, 127), 63 - Math.floor(rng.float() ** 3 * 14), rng.int(1, 3), 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
