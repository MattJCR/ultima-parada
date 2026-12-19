import * as THREE from 'three';
import { applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import { THREAD_IDS, type Progress } from '../systems/progress';

/**
 * Los papeles clavados junto al banco del despertar: copias de lo que se ha leído, una columna por
 * hilo y una fila por nivel, y debajo las cintas de lo que se ha oído. De lo que falta solo queda
 * el cerco en el yeso y la chincheta. Sin texto: no depende del idioma.
 */

export const BOARD_WIDTH = 1.1;
export const BOARD_HEIGHT = 1.2;
const W = 132;
const H = 144;
const SHEET_W = 30;
const SHEET_H = 20;

/** Papel y tinta de cada hilo: cuaderno, libreta y carta vieja. */
const PAPER = { marta: '#d9d3bf', ortega: '#c4c7c2', revisor: '#bfa77a' } as const;
const INK = { marta: '#3d4560', ortega: '#26282c', revisor: '#4a3620' } as const;

export interface ProgressBoard {
  mesh: THREE.Mesh;
  dispose(): void;
}

export function createProgressBoard(progress: Progress): ProgressBoard {
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const rect = (color: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const pin = (x: number, y: number): void => {
    rect('#14100c', x, y + 1, 3, 3);
    rect('#8a2c22', x, y, 3, 3);
  };
  THREAD_IDS.forEach((thread, column) => {
    progress.threads[thread].forEach((read, row) => {
      // Cada hoja algo torcida, siempre igual
      const x = 9 + column * 42 + (((column * 5 + row * 3) % 5) - 2);
      const y = 3 + row * 24 + (((column * 3 + row * 7) % 3) - 1);
      if (read) {
        rect('#1a1612', x + 1, y + 1, SHEET_W, SHEET_H);
        rect(PAPER[thread], x, y, SHEET_W, SHEET_H);
        for (let line = 0; line < 4; line++)
          rect(INK[thread], x + 3, y + 6 + line * 4, SHEET_W - 7 - ((row + line * 3) % 7), 1);
        // La cruz roja de carpintero, en las de Marta
        if (thread === 'marta') {
          rect('#9c2a22', x + SHEET_W - 7, y + 4, 5, 1);
          rect('#9c2a22', x + SHEET_W - 5, y + 2, 1, 5);
        }
      } else {
        ctx.strokeStyle = 'rgba(30,24,18,0.45)';
        ctx.strokeRect(x + 0.5, y + 0.5, SHEET_W - 1, SHEET_H - 1);
      }
      pin(x + SHEET_W / 2 - 1, y + 1);
    });
  });
  progress.tapes.forEach((heard, i) => {
    const x = 5 + i * 25;
    const y = 126;
    if (!heard) return pin(x + 9, y + 2);
    rect('#1c1b19', x, y, 21, 14);
    rect('#c9c3b0', x + 2, y + 2, 17, 5);
    rect('#3a3834', x + 4, y + 9, 13, 3);
    rect('#8d8a80', x + 6, y + 9, 2, 2);
    rect('#8d8a80', x + 13, y + 9, 2, 2);
  });
  const texture = new THREE.CanvasTexture(canvas);
  psxTexture(texture, { crisp: true });
  const material = applyPsx(
    new THREE.MeshLambertMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.3,
      emissiveMap: texture,
      emissive: 0x3a3a3a,
    }),
    { legible: true },
  );
  const geometry = new THREE.PlaneGeometry(BOARD_WIDTH, BOARD_HEIGHT);
  return {
    mesh: new THREE.Mesh(geometry, material),
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
