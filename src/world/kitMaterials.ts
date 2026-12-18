import * as THREE from 'three';
import { Random } from '../core/prng';
import { LANG_OF } from '../gen/signLang';
import { STYLES, STYLE_IDS, type StyleId } from '../gen/styles';
import { createPsxMaterial } from '../render/psxMaterial';
import {
  makeGrainTexture,
  makeMottleTexture,
  makeTileTexture,
  psxTexture,
} from '../render/textures';
import { AD_H, AD_W, paintWallAd, paintWallMap } from './adArt';
import { atLevel, palette, type RGB } from './stationPalette';

/**
 * Material de cada «ranura» de las piezas del kit. Todos usan el color de vértice (el sombreado
 * horneado en Blender) y, según la ranura, un color del estilo o una textura procedural.
 */

/** Colores lisos, iguales en todas las estaciones. */
const FLAT: Record<string, number> = {
  metal: 0x72767c,
  dark: 0x14161b,
  black: 0x040405,
  machine: 0x2a4a7a,
  machine2: 0x7a2a2a,
  machine3: 0xa08020,
  bin: 0x2c4430,
  porcelain: 0xd4d8d4,
  stall: 0x5c6e7e,
  shelf: 0x6a6f74,
  cabinet: 0x687078,
  rail: 0x9a948c,
  steel: 0xaab0b6,
  brass: 0x9a7a30,
  paper: 0xb4ae9c,
  warning: 0xc8641e,
  // Cuerpos y sangre (ver `world/remains.ts`)
  blood: 0x3a0705,
  soak: 0x290403,
  hair: 0x120d0a,
  shoe: 0x151010,
};

/** Ranuras con veta: color base, diferencia entre filas y ruido. */
const GRAIN: Record<string, { base: RGB; grain: number; noise: number }> = {
  wood: { base: [136, 96, 56], grain: 20, noise: 8 },
  crate: { base: [112, 78, 44], grain: 24, noise: 10 },
  desk: { base: [96, 60, 36], grain: 14, noise: 6 },
  sleeper: { base: [66, 50, 38], grain: 14, noise: 12 },
  iron: { base: [78, 60, 48], grain: 8, noise: 22 },
  marble: { base: [190, 168, 148], grain: 26, noise: 14 },
};

/** Pintura o madera de las puertas de sala en cada estación. */
const DOOR_COLOR: Record<StyleId, number> = {
  us: 0x5c6a74,
  uk: 0x2f5240,
  jp: 0x8a8c80,
  es: 0x6e4a30,
  retro: 0x9a6230,
  soviet: 0x6a4830,
  ww2: 0x4a5240,
};

/** Cartel de pared (anuncio `n`) o plano de la red, en el idioma de la estación. */
function posterTexture(
  kind: 'ad' | 'map',
  n: number,
  style: StyleId,
  level: number,
): THREE.Texture {
  const rng = new Random(level * 100 + STYLE_IDS.indexOf(style) * 1000 + 700 + n * 13);
  const canvas = Object.assign(document.createElement('canvas'), { width: AD_W, height: AD_H });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  if (kind === 'ad') paintWallAd(ctx, LANG_OF[style], n, level, rng);
  else paintWallMap(ctx, LANG_OF[style], level, rng);
  return psxTexture(new THREE.CanvasTexture(canvas), { crisp: true });
}

function create(slot: string, style: StyleId, level: number): THREE.Material {
  const st = STYLES[style];
  const seed = level * 100 + STYLE_IDS.indexOf(style) * 1000;
  const base = { vertexColors: true };
  const lit = (color: number, intensity: number) =>
    createPsxMaterial({ ...base, color, emissive: color, emissiveIntensity: intensity });
  const picture = (map: THREE.Texture, intensity: number) =>
    createPsxMaterial({
      ...base,
      map,
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: intensity,
    });
  const textured = (map: THREE.Texture) => createPsxMaterial({ ...base, map });

  if (slot.startsWith('ad'))
    return picture(posterTexture('ad', Number(slot.slice(2)), style, level), 0.35);
  if (slot === 'map') return picture(posterTexture('map', 0, style, level), 0.3);
  if (slot === 'glow') return lit(0xb8e0ff, 0.9);
  if (slot === 'screen') return lit(0x1c5a34, 0.8);
  if (slot === 'mirror') return lit(0x5a6a74, 0.25);
  // Agua quieta: oscura, con un reflejo tenue para que no parezca un agujero
  if (slot === 'water') return lit(0x16222a, 0.45);
  if (slot === 'door') return createPsxMaterial({ ...base, color: DOOR_COLOR[style] });
  if (slot === 'seat') return createPsxMaterial({ ...base, color: st.seat });
  if (slot === 'trim') return createPsxMaterial({ ...base, color: st.sign.accent });
  if (slot === 'stripe') return createPsxMaterial({ ...base, color: st.stripe });
  if (slot === 'pillar') {
    const wall = palette(style, level).wall;
    return textured(
      makeTileTexture({ base: wall, seed: seed + 8, tile: st.tile, noise: st.noise }),
    );
  }
  if (slot === 'concrete')
    return textured(
      makeTileTexture({
        base: atLevel([128, 124, 116], level),
        seed: seed + 9,
        tile: 0,
        noise: 16,
      }),
    );
  const mottle = MOTTLE[slot];
  if (mottle) return textured(makeMottleTexture({ ...mottle, seed: seed + 11 }));
  const grain = GRAIN[slot];
  if (grain)
    return textured(
      makeGrainTexture({ ...grain, base: atLevel(grain.base, level), seed: seed + 10 }),
    );
  return createPsxMaterial({ ...base, color: FLAT[slot] ?? 0x5a5a5a });
}

const materials = new Map<string, THREE.Material>();
/** Ranuras de los cuerpos, con manchas: su color base, el de las manchas y cuánto ruido. */
const MOTTLE: Record<string, { base: RGB; blotch: RGB; noise: number }> = {
  flesh: { base: [140, 128, 114], blotch: [108, 90, 104], noise: 10 },
  cloth: { base: [56, 60, 72], blotch: [34, 34, 38], noise: 9 },
  cloth2: { base: [48, 46, 36], blotch: [28, 26, 20], noise: 8 },
  sheet: { base: [164, 160, 146], blotch: [128, 116, 88], noise: 7 },
  bonew: { base: [176, 164, 134], blotch: [112, 92, 64], noise: 12 },
  gore: { base: [112, 26, 20], blotch: [56, 6, 6], noise: 16 },
  viscera: { base: [138, 70, 66], blotch: [78, 24, 30], noise: 14 },
};

export function kitMaterial(slot: string, style: StyleId, level: number): THREE.Material {
  const key = `${style}:${level}:${slot}`;
  let mat = materials.get(key);
  if (!mat) {
    mat = create(slot, style, level);
    materials.set(key, mat);
  }
  return mat;
}
