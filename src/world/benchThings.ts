import * as THREE from 'three';
import type { BenchThingKind } from '../gen/bench';
import { applyPsx, createPsxMaterial } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';

/** Lo que aparece en el banco del despertar: las rayas de la pared y algún objeto pequeño. */

const WIDTH = 1.9;
const HEIGHT = 0.36;
const CANVAS_W = 304;
const CANVAS_H = 58;
/** Grupos de cinco (cuatro rayas y una cruzada) por fila. */
const GROUPS_PER_ROW = 9;

export interface TallyMarks {
  mesh: THREE.Mesh;
  dispose(): void;
}

/** `count` rayas arañadas, de cinco en cinco, sobre un plano transparente. */
export function createTallyMarks(count: number): TallyMarks {
  const canvas = Object.assign(document.createElement('canvas'), {
    width: CANVAS_W,
    height: CANVAS_H,
  });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.strokeStyle = '#1b1612';
  ctx.lineWidth = 2;
  const groupW = CANVAS_W / GROUPS_PER_ROW;
  // Centradas sobre el banco, aunque sean pocas
  const margin = (CANVAS_W - Math.min(GROUPS_PER_ROW, Math.ceil(count / 5)) * groupW) / 2;
  for (let i = 0; i < count; i++) {
    const group = Math.floor(i / 5);
    const x0 = margin + (group % GROUPS_PER_ROW) * groupW + 5;
    const y0 = Math.floor(group / GROUPS_PER_ROW) * (CANVAS_H / 2) + 4;
    // Cada raya, algo torcida (siempre igual): hechas a mano
    const skew = ((i * 37) % 7) - 3;
    ctx.beginPath();
    if (i % 5 === 4) {
      ctx.moveTo(x0 - 3, y0 + 15);
      ctx.lineTo(x0 + 24, y0 + 5 + skew);
    } else {
      const x = x0 + (i % 5) * 6;
      ctx.moveTo(x + skew * 0.6, y0 + (i % 3));
      ctx.lineTo(x - skew * 0.4, y0 + 18 - ((i * 13) % 4));
    }
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  psxTexture(texture, { crisp: true });
  const material = applyPsx(
    new THREE.MeshLambertMaterial({ map: texture, transparent: true, alphaTest: 0.4 }),
    { legible: true },
  );
  const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT);
  return {
    mesh: new THREE.Mesh(geometry, material),
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

/** Un vaso, un guante o unas monedas. La malla y su material son del que la pide. */
export function benchThing(kind: BenchThingKind): THREE.Mesh {
  const geometry =
    kind === 'cup'
      ? new THREE.CylinderGeometry(0.045, 0.033, 0.12, 8)
      : kind === 'glove'
        ? new THREE.BoxGeometry(0.11, 0.035, 0.2)
        : new THREE.CylinderGeometry(0.03, 0.03, 0.016, 8);
  const color = kind === 'cup' ? 0xd8d4c8 : kind === 'glove' ? 0x5a2a26 : 0xb89a4a;
  // Un poco de luz propia: son cosas pequeñas y en el banco hay poca
  return new THREE.Mesh(
    geometry,
    createPsxMaterial({ color, emissive: color, emissiveIntensity: 0.2 }),
  );
}
