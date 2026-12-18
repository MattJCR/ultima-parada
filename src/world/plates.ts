import * as THREE from 'three';
import type { StationStyle } from '../gen/styles';
import { applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import type { Plate } from './stationGeometry';
import { lineWidth, paintText } from './signFont';
import { KANJI } from './glyphs';

/** Placas sobre las puertas de las salas: nombre en el idioma de la estación y su traducción. */

const PLATE_W = 0.84;
const PLATE_H = 0.24;
const CANVAS_W = 112;
const CANVAS_H = 32;

export interface Plates {
  dispose(): void;
}

function paint(plate: Plate, style: StationStyle): THREE.Texture {
  const canvas = Object.assign(document.createElement('canvas'), {
    width: CANVAS_W,
    height: CANVAS_H,
  });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = style.sign.hall;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.strokeStyle = style.sign.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(1.5, 1.5, CANVAS_W - 3, CANVAS_H - 3);
  ctx.fillStyle = style.sign.ink;
  // Los kanji ya son altos de por sí: doblados no caben en la placa
  const doubles = (text: string): boolean =>
    lineWidth(text) * 2 <= CANVAS_W - 8 && ![...text].some((ch) => KANJI.has(ch));
  /** Una línea centrada, al doble si cabe y se pide. */
  const line = (text: string, y: number, big: boolean): void => {
    const scale = big && doubles(text) ? 2 : 1;
    ctx.save();
    ctx.translate(Math.round((CANVAS_W - lineWidth(text) * scale) / 2), y);
    ctx.scale(scale, scale);
    paintText(ctx, text, 0, 0);
    ctx.restore();
  };
  const fits = doubles(plate.text);
  if (plate.sub) {
    // Con la letra grande se deja sitio arriba para la tilde
    line(plate.text, fits ? 6 : 7, true);
    line(plate.sub.toUpperCase(), fits ? 22 : 19, false);
  } else line(plate.text, fits ? 9 : 13, true);
  const texture = new THREE.CanvasTexture(canvas);
  psxTexture(texture, { crisp: true });
  return texture;
}

export function createPlates(
  parent: THREE.Object3D,
  plates: readonly Plate[],
  style: StationStyle,
): Plates {
  const geometry = new THREE.PlaneGeometry(PLATE_W, PLATE_H);
  const made: { texture: THREE.Texture; material: THREE.Material }[] = [];
  const byText = new Map<string, THREE.Material>();
  for (const plate of plates) {
    const key = `${plate.text}|${plate.sub ?? ''}`;
    let material = byText.get(key);
    if (!material) {
      const texture = paint(plate, style);
      material = applyPsx(new THREE.MeshLambertMaterial({ map: texture }), { legible: true });
      byText.set(key, material);
      made.push({ texture, material });
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(plate.x, plate.y, plate.z);
    mesh.rotation.y = plate.yaw;
    mesh.name = 'plate';
    parent.add(mesh);
  }
  return {
    dispose() {
      geometry.dispose();
      for (const m of made) {
        m.texture.dispose();
        m.material.dispose();
      }
    },
  };
}
