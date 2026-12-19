import * as THREE from 'three';
import { createPsxMaterial } from '../render/psxMaterial';
import { keyLabel } from '../core/bindings';
import type { RunState, SaveData } from '../gen/types';
import type { LoreEntry, ObjectShape, WorldProp } from '../gen/lore';
import { t, td } from '../i18n';
import { addItem, countItem } from './inventory';
import type { Hud } from '../ui/hud';

/** Lo que comparten las cosas que se recogen, estén en una estación o en un vagón. */

export type Supply = 'battery' | 'flare';

const BATTERY_COLOR = 0x7affc8;
const FLARE_COLOR = 0xc8301c;
const PAPER_COLOR = 0xd8d0a8;

export const glow = (color: number): THREE.MeshLambertMaterial =>
  createPsxMaterial({ color, emissive: color, emissiveIntensity: 0.9 });

/** Una caja con otra encima, de otro color: lo justo para que un libro no parezca un periódico. */
function stack(
  base: [number, number, number, number],
  top: [number, number, number, number],
  x = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(base[0], base[1], base[2]), glow(base[3]));
  const lid = new THREE.Mesh(new THREE.BoxGeometry(top[0], top[1], top[2]), glow(top[3]));
  lid.position.set(x, (base[1] + top[1]) / 2, 0);
  mesh.add(lid);
  return mesh;
}

/** Periódico doblado, libro o libreta. */
function documentMesh(prop: WorldProp): THREE.Mesh {
  if (prop === 'newspaper')
    return stack([0.34, 0.022, 0.46, 0xb4ae9a], [0.28, 0.004, 0.06, 0x2e2c28]);
  if (prop === 'book') return stack([0.24, 0.05, 0.32, 0xcfc4a0], [0.26, 0.012, 0.34, 0x5a2420]);
  return stack([0.22, 0.03, 0.3, 0x33404a], [0.025, 0.006, 0.3, 0x8a2a22], 0.07);
}

/** Aspecto de una nota (hoja) o de un objeto de pasajero. Todos pequeños y apoyados. */
export function paperMesh(shape: ObjectShape | WorldProp | 'note'): THREE.Mesh {
  if (shape === 'newspaper' || shape === 'book' || shape === 'notebook') return documentMesh(shape);
  const geo =
    shape === 'note'
      ? new THREE.BoxGeometry(0.28, 0.02, 0.38)
      : shape === 'ticket' || shape === 'card'
        ? new THREE.BoxGeometry(0.2, 0.02, shape === 'card' ? 0.14 : 0.1)
        : shape === 'phone'
          ? new THREE.BoxGeometry(0.09, 0.015, 0.17)
          : new THREE.BoxGeometry(0.34, 0.2, 0.2);
  return new THREE.Mesh(geo, glow(shape === 'bag' ? 0x8a7a5a : PAPER_COLOR));
}

/**
 * La manivela de maniobra: un eje, el brazo en ángulo y el puño rojo. El eje es la raíz; lo demás
 * cuelga de él, y quien la monte libera también lo que cuelga.
 */
export function crankMesh(): THREE.Mesh {
  const steel = createPsxMaterial({ color: 0x9a9488, emissive: 0x9a9488, emissiveIntensity: 0.35 });
  const red = createPsxMaterial({ color: 0xb0301c, emissive: 0xb0301c, emissiveIntensity: 0.6 });
  const part = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, 0);
    return mesh;
  };
  const shaft = part(0.22, 0.045, 0.045, steel, 0, 0);
  shaft.add(
    // El cubo que entra en el eje, el brazo y el puño
    part(0.07, 0.085, 0.085, steel, -0.12, 0),
    part(0.045, 0.2, 0.045, steel, 0.11, -0.078),
    part(0.13, 0.062, 0.062, red, 0.175, -0.16),
  );
  return shaft;
}

/** La llave de taquilla: anilla, tija con dos dientes y la chapa de cartón con el número. */
export function lockerKeyMesh(): THREE.Mesh {
  const brass = glow(0xc8a84a);
  const tag = glow(PAPER_COLOR);
  const part = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, 0);
    return mesh;
  };
  const shaft = part(0.16, 0.022, 0.018, brass, 0, 0);
  shaft.add(
    part(0.05, 0.06, 0.02, brass, -0.1, 0),
    part(0.016, 0.03, 0.018, brass, 0.045, -0.024),
    part(0.016, 0.022, 0.018, brass, 0.072, -0.02),
    part(0.07, 0.09, 0.008, tag, -0.1, -0.085),
  );
  // Recostada, para que se le vea la forma también desde arriba; al girar, gira sobre la vertical
  shaft.rotation.order = 'YXZ';
  shaft.rotation.x = -0.85;
  shaft.scale.setScalar(1.3);
  return shaft;
}

/** La mota de luz que flota sobre una nota u objeto para que se vea desde lejos. */
export const haloMesh = (): THREE.Mesh =>
  new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), glow(PAPER_COLOR));

/** Una pila o una bengala (cilindro en pie; quien la tumbe, que la gire). */
export function supplyMesh(item: Supply): THREE.Mesh {
  return item === 'battery'
    ? new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 8), glow(BATTERY_COLOR))
    : new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 6), glow(FLARE_COLOR));
}

/** Coge la pila o bengala `id`: al inventario y apuntada como recogida en la run. */
export function takeSupply(run: RunState, hud: Hud, id: string, item: Supply): void {
  if (!addItem(run, item)) return hud.toast(t('toast.inventoryFull'));
  run.collected.push(id);
  hud.toast(
    t(item === 'battery' ? 'pickup.battery' : 'pickup.flare', {
      name: td(`item.${item}.label`),
      count: countItem(run, item),
      key: keyLabel(item),
    }),
  );
}

export const lorePrompt = (save: SaveData, lore: LoreEntry): string =>
  t(save.journal.some((e) => e.id === `lore:${lore.id}`) ? 'pickup.reread' : 'pickup.read', {
    title: lore.title,
  });
