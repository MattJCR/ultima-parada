/**
 * Las pantallas de las teles: estática, las imágenes de `tools/blender/pictures.py`, mensajes en
 * letra de píxeles y el fogonazo del tubo al encenderse. La caja de la tele es del kit.
 */
import * as THREE from 'three';
import { Random } from '../core/prng';
import { signText } from '../gen/signs';
import { createLampHalos } from '../render/atmosphere';
import { applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import { TV_PICTURES, type TvShow } from '../systems/tvs';
import { loadPicture } from './pictures';
import { lineWidth, paintText } from './signFont';
import { TV, type TvSet } from './tvs';

const STATIC_FRAMES = 6;
const STATIC_W = 64;
const STATIC_H = 48;
const TEXT_W = 80;
const TEXT_H = 60;

let noise: THREE.Texture[] | null = null;
const pictures = new Map<string, THREE.Texture>();

/** Fotogramas de estática: grano con bandas, los mismos siempre. */
function staticFrames(): THREE.Texture[] {
  if (noise) return noise;
  const rng = new Random(4242);
  noise = Array.from({ length: STATIC_FRAMES }, () => {
    const data = new Uint8Array(STATIC_W * STATIC_H * 4);
    const band = rng.int(0, STATIC_H - 1);
    for (let y = 0; y < STATIC_H; y++) {
      const line = rng.range(0.75, 1.1) * (Math.abs(y - band) < 5 ? 1.5 : 1);
      for (let x = 0; x < STATIC_W; x++) {
        const v = Math.min(255, Math.round(rng.float() ** 1.4 * 190 * line));
        data.set([v, v, v, 255], (y * STATIC_W + x) * 4);
      }
    }
    const tex = new THREE.DataTexture(data, STATIC_W, STATIC_H);
    return psxTexture(tex);
  });
  return noise;
}

/** La imagen como textura, o `null` mientras llega (la tele sigue con su estática). */
function pictureTexture(name: string): THREE.Texture | null {
  let tex = pictures.get(name);
  if (tex) return tex;
  const image = loadPicture(name);
  if (!image) return null;
  tex = psxTexture(new THREE.Texture(image));
  pictures.set(name, tex);
  return tex;
}

function textTexture(lines: readonly string[], cache: Map<string, THREE.Texture>): THREE.Texture {
  const key = lines.join('\n');
  let tex = cache.get(key);
  if (tex) return tex;
  const canvas = document.createElement('canvas');
  canvas.width = TEXT_W;
  canvas.height = TEXT_H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#05070a';
  ctx.fillRect(0, 0, TEXT_W, TEXT_H);
  ctx.fillStyle = '#d8dde0';
  const top = Math.round((TEXT_H - lines.length * 11) / 2) + 2;
  lines.forEach((line, i) => {
    const text = signText(line);
    paintText(ctx, text, Math.round((TEXT_W - lineWidth(text)) / 2), top + i * 11);
  });
  tex = psxTexture(new THREE.CanvasTexture(canvas), { crisp: true });
  cache.set(key, tex);
  return tex;
}

export interface TvScreens {
  object: THREE.Group;
  /** `shows`: lo que enseña cada tele, en el orden de `sets.flatMap(units)`. */
  update(dt: number, shows: readonly { show: TvShow }[]): void;
  dispose(): void;
}

export function createTvScreens(sets: readonly TvSet[]): TvScreens {
  const object = new THREE.Group();
  object.name = 'tvs';
  const texts = new Map<string, THREE.Texture>();
  const geometry = new THREE.PlaneGeometry(TV.screen.w, TV.screen.h);
  const frames = staticFrames();
  // Se piden ya, para que la primera imagen no llegue tarde
  for (const name of Object.values(TV_PICTURES).flat()) pictureTexture(name);
  const units = sets.flatMap((set, n) => set.units.map((u) => ({ u, set: n })));
  const screens = units.map(({ u }) => {
    const material = applyPsx(new THREE.MeshBasicMaterial({ map: frames[0]! }));
    const mesh = new THREE.Mesh(geometry, material);
    const sin = Math.sin(u.yaw);
    const cos = Math.cos(u.yaw);
    mesh.position.set(
      u.x + TV.screen.x * cos + TV.screen.z * sin,
      u.y + TV.screen.y,
      u.z - TV.screen.x * sin + TV.screen.z * cos,
    );
    mesh.rotation.y = u.yaw;
    object.add(mesh);
    return { mesh, material, on: true, opening: 1 };
  });
  // El resplandor frío de cada montón, para que se vea a lo lejos en lo oscuro. Va por encima y
  // pegado a la pared: delante de las pantallas las tapaba
  const glows = sets.map((set) => {
    const face = set.units[0]!;
    const top = set.solid.y + set.solid.sy / 2;
    const halo = createLampHalos(
      [
        {
          x: set.solid.x - Math.sin(face.yaw) * 0.2,
          y: top + 0.3,
          z: set.solid.z - Math.cos(face.yaw) * 0.2,
        },
      ],
      new THREE.Color(0x8fb4c8),
    );
    object.add(halo.points);
    return halo;
  });

  let time = 0;
  return {
    object,
    update(dt, shows) {
      time += dt;
      const lit = sets.map(() => 0);
      screens.forEach((screen, i) => {
        const show = shows[i]?.show ?? { kind: 'off' };
        const on = show.kind !== 'off';
        if (on && !screen.on) screen.opening = 0;
        screen.on = on;
        screen.opening = Math.min(1, screen.opening + dt / 0.22);
        // El tubo se abre desde una raya
        screen.mesh.scale.y = 0.04 + 0.96 * screen.opening ** 2;
        const flicker = 0.82 + 0.18 * Math.abs(Math.sin(time * 31 + i * 2.3));
        if (show.kind === 'off') screen.material.color.setScalar(0.012);
        else {
          screen.material.color.setScalar(screen.opening < 0.5 ? 2 : flicker);
          const still = frames[(Math.floor(time * 15) + i * 2) % STATIC_FRAMES]!;
          screen.material.map =
            show.kind === 'static'
              ? still
              : show.kind === 'picture'
                ? (pictureTexture(show.name) ?? still)
                : textTexture(show.lines, texts);
          lit[units[i]!.set]! += 1;
        }
      });
      glows.forEach((halo, n) => {
        halo.set(0, lit[n]! > 0);
        halo.setStrength(0.25 + 0.08 * Math.min(4, lit[n]!));
      });
    },
    dispose() {
      geometry.dispose();
      for (const s of screens) s.material.dispose();
      for (const t of texts.values()) t.dispose();
      for (const g of glows) g.dispose();
      object.removeFromParent();
    },
  };
}
