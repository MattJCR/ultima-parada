import * as THREE from 'three';
import { applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import { lineWidth, paintText } from './signFont';
import { t } from '../i18n';

/** El contador de viajeros: una caja de chapa con el rótulo y cuatro fichas abatibles. */

const CANVAS_W = 88;
const CANVAS_H = 40;
const WIDTH = 1.15;
const HEIGHT = (WIDTH * CANVAS_H) / CANVAS_W;
const DIGITS = 4;
/** Las fichas miden 16 px y van cada 19, centradas. */
const FIRST_CARD = Math.round((CANVAS_W - (DIGITS * 19 - 3)) / 2);
/** Cuánto tarda (s) una ficha en caer. */
const FLIP = 0.28;

export interface Headcount {
  mesh: THREE.Mesh;
  /** Cambia la cifra; `animate` = se ve caer la ficha. */
  set(count: number, animate?: boolean): void;
  update(dt: number): void;
  dispose(): void;
}

export function createHeadcount(count: number): Headcount {
  const canvas = Object.assign(document.createElement('canvas'), {
    width: CANVAS_W,
    height: CANVAS_H,
  });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const texture = new THREE.CanvasTexture(canvas);
  psxTexture(texture, { crisp: true });
  const paint = (value: number, half: boolean): void => {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#24262a';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#8d8a80';
    ctx.fillRect(0, 0, CANVAS_W, 1);
    ctx.fillRect(0, CANVAS_H - 1, CANVAS_W, 1);
    ctx.fillRect(0, 0, 1, CANVAS_H);
    ctx.fillRect(CANVAS_W - 1, 0, 1, CANVAS_H);
    const label = t('headcount.label');
    ctx.fillStyle = '#e8e2cc';
    paintText(ctx, label, Math.round((CANVAS_W - lineWidth(label)) / 2), 5);
    // Las fichas, con la cifra al doble de tamaño
    const digits = String(value).padStart(DIGITS, '0');
    [...digits].forEach((digit, i) => {
      const x = FIRST_CARD + i * 19;
      ctx.fillStyle = '#0c0d0f';
      ctx.fillRect(x, 17, 16, 19);
      const small = Object.assign(document.createElement('canvas'), { width: 8, height: 10 });
      const s = small.getContext('2d') as CanvasRenderingContext2D;
      s.fillStyle = '#f4efd8';
      paintText(s, digit, 1, 1);
      // La última ficha a medio caer
      const squash = half && i === DIGITS - 1 ? 0.4 : 1;
      ctx.drawImage(small, x + 1, Math.round(26 - 9 * squash), 16, Math.round(20 * squash));
      ctx.fillStyle = '#000000';
      ctx.fillRect(x, 26, 16, 1);
    });
    texture.needsUpdate = true;
  };
  const material = applyPsx(
    new THREE.MeshLambertMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: 0x8a8a8a,
    }),
    { legible: true },
  );
  const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT);
  let value = count;
  let falling = 0;
  paint(value, false);
  return {
    mesh: new THREE.Mesh(geometry, material),
    set(next, animate = false) {
      value = next;
      falling = animate ? FLIP : 0;
      paint(value, falling > 0);
    },
    update(dt) {
      if (falling <= 0) return;
      falling -= dt;
      if (falling <= 0) paint(value, false);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
