/**
 * Lo que anuncian los carteles publicitarios de las estaciones y de los vagones, en el idioma del
 * metro de cada estación. Arriba son anuncios corrientes; en el nivel 3 empiezan a torcerse y
 * desde el 4 hablan con quien los lee (GDD: la red se vuelve más hostil cuanto más abajo).
 *
 * El texto en japonés obliga a regenerar `kanji.ts` (ver `tools/fonts/kanji.mjs`).
 */

import type { SignLang } from '../gen/signLang';

export type AdArtName = 'cup' | 'sea' | 'bottle' | 'moon' | 'face' | 'eye' | 'train';

/** 0: anuncios normales; 1: algo no encaja; 2: van por ti. */
export type AdTier = 0 | 1 | 2;

export const adTier = (level: number): AdTier => (level >= 4 ? 2 : level === 3 ? 1 : 0);

export interface AdCopy {
  head: string;
  foot: string;
  art: AdArtName;
}

type Four = readonly [AdCopy, AdCopy, AdCopy, AdCopy];

const ad = (art: AdArtName, head: string, foot: string): AdCopy => ({ art, head, foot });

export const AD_COPY: Readonly<Record<SignLang, readonly [Four, Four, Four]>> = {
  es: [
    [
      ad('cup', 'CAFÉ SOL', 'DESPIERTA'),
      ad('sea', 'VIAJA', 'AL SUR'),
      ad('bottle', 'BURBUJAS', 'BIEN FRÍAS'),
      ad('moon', 'COLCHONES', 'DUERMA YA'),
    ],
    [
      ad('face', 'SE BUSCA', 'VISTO AQUÍ'),
      ad('cup', '¿SUEÑO?', 'NO DUERMAS'),
      ad('train', 'VIAJA', 'SIN VUELTA'),
      ad('eye', 'METRO 24H', 'TE VEMOS'),
    ],
    [
      ad('face', 'SE BUSCA', 'ERES TÚ'),
      ad('train', 'NO SUBAS', 'QUÉDATE'),
      ad('moon', 'DUERME', 'AQUÍ ABAJO'),
      ad('eye', 'ÚLTIMA', 'PARADA'),
    ],
  ],
  en: [
    [
      ad('cup', 'SUN CAFE', 'WAKE UP'),
      ad('sea', 'GO SOUTH', 'BY TRAIN'),
      ad('bottle', 'FIZZ', 'ICE COLD'),
      ad('moon', 'MATTRESS', 'SLEEP WELL'),
    ],
    [
      ad('face', 'MISSING', 'LAST SEEN'),
      ad('cup', 'TIRED?', "DON'T NAP"),
      ad('train', 'ONE WAY', 'NO RETURN'),
      ad('eye', 'METRO 24H', 'WE SEE YOU'),
    ],
    [
      ad('face', 'MISSING', "IT'S YOU"),
      ad('train', "DON'T GO", 'STAY HERE'),
      ad('moon', 'SLEEP', 'DOWN HERE'),
      ad('eye', 'LAST', 'STOP'),
    ],
  ],
  ja: [
    [
      ad('cup', '喫茶 朝日', '目覚め'),
      ad('sea', '南へ旅', '電車で'),
      ad('bottle', 'ソーダ', '冷たい'),
      ad('moon', '安眠', '今夜も'),
    ],
    [
      ad('face', '尋ね人', '駅で消えた'),
      ad('cup', '眠い?', '眠るな'),
      ad('train', '片道', '帰れない'),
      ad('eye', '地下鉄', '見ている'),
    ],
    [
      ad('face', '尋ね人', '君だ'),
      ad('train', '乗るな', 'ここにいて'),
      ad('moon', '眠れ', 'ここで'),
      ad('eye', '終点', '降りて'),
    ],
  ],
  ru: [
    [
      ad('cup', 'КАФЕ УТРО', 'ПРОСНИСЬ'),
      ad('sea', 'НА ЮГ', 'ПОЕЗДОМ'),
      ad('bottle', 'КВАС', 'ХОЛОДНЫЙ'),
      ad('moon', 'МАТРАСЫ', 'СПИ СЛАДКО'),
    ],
    [
      ad('face', 'ПРОПАЛ', 'ВИДЕЛИ?'),
      ad('cup', 'УСТАЛ?', 'НЕ СПИ'),
      ad('train', 'В ОДИН', 'КОНЕЦ'),
      ad('eye', 'МЕТРО 24Ч', 'МЫ ВИДИМ'),
    ],
    [
      ad('face', 'ПРОПАЛ', 'ЭТО ТЫ'),
      ad('train', 'НЕ ЕЗДИ', 'ОСТАНЬСЯ'),
      ad('moon', 'СПИ', 'ЗДЕСЬ'),
      ad('eye', 'КОНЕЧНАЯ', 'ВЫХОДИ'),
    ],
  ],
};

/** Título del plano de la red en la pared. */
export const MAP_TITLE: Readonly<Record<SignLang, string>> = {
  es: 'METRO',
  en: 'METRO MAP',
  ja: '地下鉄',
  ru: 'МЕТРО',
};
