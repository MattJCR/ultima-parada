/**
 * Qué hay en cada casilla del atlas de carteles (`render/sceneryTextures.ts` las dibuja). Aquí solo
 * los rectángulos, para que la geometría se pueda construir sin lienzo.
 */

import type { SignLang } from '../../gen/signLang';
import { AD_H, AD_W } from '../adArt';

export const ART_W = 256;
export const ART_H = 128;

export type Rect = readonly [number, number, number, number];

/** Rectángulo en px (origen arriba a la izquierda) a UV [u0, v0, u1, v1]. */
const rect = (x: number, y: number, w: number, h: number): Rect => [
  x / ART_W,
  1 - (y + h) / ART_H,
  (x + w) / ART_W,
  1 - y / ART_H,
];

/**
 * Los anuncios van en su propio atlas: los mismos que cuelgan en las estaciones (`adArt.ts`),
 * cuatro por fila y una fila por idioma.
 */
export const AD_LANGS: readonly SignLang[] = ['es', 'en', 'ja', 'ru'];
export const ADS_W = 4 * AD_W;
export const ADS_H = AD_LANGS.length * AD_H;

export const adRect = (lang: SignLang, n: number): Rect => {
  const x = (n % 4) * AD_W;
  const y = AD_LANGS.indexOf(lang) * AD_H;
  return [x / ADS_W, 1 - (y + AD_H) / ADS_H, (x + AD_W) / ADS_W, 1 - y / ADS_H];
};

/** Rótulos pequeños. */
export const ART = {
  exit: rect(0, 48, 48, 16),
  emergency: rect(48, 48, 32, 16),
  km: [rect(80, 48, 16, 16), rect(96, 48, 16, 16), rect(112, 48, 16, 16)] as const,
  closed: rect(128, 48, 64, 16),
  danger: rect(192, 48, 16, 16),
  clock: rect(208, 48, 16, 16),
  graffiti: [rect(0, 64, 64, 32), rect(64, 64, 64, 32), rect(128, 64, 64, 32)] as const,
  vending: rect(192, 64, 32, 64),
  timetable: rect(224, 64, 32, 48),
} as const;
