/**
 * El frente de un cartel, una foto o un cuadro, pintado en un lienzo (el mismo cuelga de la pared
 * y se gira en la mano), y su plano en el mundo. El marco es del kit.
 */
import * as THREE from 'three';
import { Random, hashString } from '../core/prng';
import type { Exhibit } from '../gen/exhibits';
import { withName } from '../gen/player';
import { signText } from '../gen/signs';
import { createPsxMaterial } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import { wrap } from '../ui/examine';
import { EXHIBIT_SIZE, type ExhibitSite } from './exhibits';
import { loadPicture } from './pictures';
import { lineWidth, paintText } from './signFont';

/** Pequeños a propósito: en la mano, un texel no debe ser menor que un píxel o la letra se rompe. */
const CANVAS = {
  poster: { w: 100, h: 138 },
  photo: { w: 136, h: 114 },
  painting: { w: 160, h: 120 },
} as const;

/** Líneas centradas desde `top`; las que no caben se parten por palabras. */
function lines(
  ctx: CanvasRenderingContext2D,
  text: string,
  top: number,
  scale: number,
  width: number,
): void {
  wrap(signText(text), (width - 12) / scale).forEach((line, i) => {
    ctx.save();
    ctx.translate(Math.round((width - lineWidth(line) * scale) / 2), top + i * 11 * scale);
    ctx.scale(scale, scale);
    paintText(ctx, line, 0, 0);
    ctx.restore();
  });
}

export function paintExhibit(
  entry: Exhibit,
  image: HTMLImageElement | null,
  name: string,
): HTMLCanvasElement {
  const { w, h } = CANVAS[entry.shape];
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  const rng = new Random(hashString(entry.id));
  const speckle = (colour: string, amount: number): void => {
    ctx.fillStyle = colour;
    for (let i = 0; i < amount; i++) ctx.fillRect(rng.int(0, w - 2), rng.int(0, h - 2), 2, 1);
  };
  const picture = (x: number, y: number, pw: number, ph: number): void => {
    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(x, y, pw, ph);
    if (image) ctx.drawImage(image, x, y, pw, ph);
  };

  if (entry.shape === 'painting') {
    picture(0, 0, w, h);
    // Barniz viejo y pinceladas
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#d8ac68';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    speckle('rgba(200,170,110,0.22)', 260);
    speckle('rgba(20,8,0,0.3)', 260);
    return canvas;
  }

  ctx.fillStyle = entry.shape === 'poster' ? '#c6bc96' : '#d6d2c4';
  ctx.fillRect(0, 0, w, h);
  speckle('rgba(90,60,20,0.2)', (w * h) / 60);
  ctx.fillStyle = '#1c140c';
  if (entry.shape === 'poster') {
    const header = entry.header ?? '';
    lines(ctx, header, 8, lineWidth(signText(header)) * 2 <= w - 12 ? 2 : 1, w);
    picture(8, 31, 84, 63);
    ctx.fillStyle = '#1c140c';
    lines(ctx, withName(entry.caption ?? '', name), 100, 1, w);
    // Cinta en las esquinas de arriba y una de abajo arrancada
    ctx.fillStyle = 'rgba(216,190,110,0.75)';
    ctx.fillRect(2, 1, 20, 6);
    ctx.fillRect(w - 22, 2, 20, 6);
    for (let y = 0; y < 14; y++) ctx.clearRect(w - 14 + y - rng.int(0, 2), h - 1 - (13 - y), 16, 1);
  } else {
    picture(8, 7, 120, 90);
    ctx.fillStyle = '#2a2018';
    lines(ctx, withName(entry.caption ?? '', name), 101, 1, w);
  }
  return canvas;
}

export interface ExhibitView {
  object: THREE.Mesh;
  /** Pinta la imagen en cuanto llega. */
  update(): void;
  /** El frente, para examinarlo. */
  art(): HTMLCanvasElement;
  dispose(): void;
}

export function createExhibitView(site: ExhibitSite, name: string): ExhibitView {
  const { entry } = site;
  const size = EXHIBIT_SIZE[entry.shape];
  const geometry = new THREE.PlaneGeometry(size.w, size.h);
  const paint = (): HTMLCanvasElement => paintExhibit(entry, loadPicture(entry.picture), name);
  let painted = loadPicture(entry.picture) !== null;
  const texture = psxTexture(new THREE.CanvasTexture(paint()), { crisp: true });
  const material = createPsxMaterial({
    map: texture,
    // Un hilo de luz propia: que se intuya al pasar sin linterna
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0.07,
    alphaTest: 0.5,
  });
  const object = new THREE.Mesh(geometry, material);
  object.name = 'exhibit';
  // Por delante de la franja de la pared y, el cuadro, del fondo de su marco
  const out = 0.022;
  object.position.set(site.x + Math.sin(site.yaw) * out, site.y, site.z + Math.cos(site.yaw) * out);
  object.rotation.set(0, site.yaw, site.tilt, 'YXZ');
  return {
    object,
    update() {
      if (painted || !loadPicture(entry.picture)) return;
      painted = true;
      texture.image = paint();
      texture.needsUpdate = true;
    },
    art: paint,
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
      object.removeFromParent();
    },
  };
}
