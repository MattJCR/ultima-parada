import * as THREE from 'three';
import { createPsxMaterial } from '../render/psxMaterial';
import { CAB_D, CAB_W, type CabSite } from './cabSite';

/**
 * El morro de la locomotora de mantenimiento: chapa amarilla, franjas de peligro, parabrisas,
 * faros y el arranque de su vía. Los faros se encienden cuando se puede usar.
 */
export interface CabMesh {
  group: THREE.Group;
  set(open: boolean): void;
  dispose(): void;
}

const YELLOW = 0xb88c18;
const DARK = 0x1a1a1c;
const GLASS = 0x0e1a24;
const STEEL = 0x6a6660;
const LAMP_OFF = 0x35322a;
const LAMP_ON = 0xfff0c0;

export function createCab(site: CabSite): CabMesh {
  const width = site.width ?? CAB_W;
  const half = width / 2;
  const group = new THREE.Group();
  group.position.set(site.x, site.y, site.z);
  group.rotation.y = Math.atan2(site.nx, site.nz);
  const made: { dispose(): void }[] = [];
  const material = (color: number, emissive = 0.08): THREE.MeshLambertMaterial => {
    const m = createPsxMaterial({ color, emissive: color, emissiveIntensity: emissive });
    made.push(m);
    return m;
  };
  /** Caja de `w`×`h`×`d` centrada en `x`, apoyada en `y` y con la cara trasera a `z` del muro. */
  const box = (
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z = 0,
  ): void => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    made.push(geometry);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y + h / 2, z + d / 2);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const yellow = material(YELLOW);
  const dark = material(DARK, 0.04);
  const glass = material(GLASS, 0.5);
  const steel = material(STEEL);
  // Caja, faldón y cubierta
  box(yellow, width, 2.1, CAB_D, 0, 0.32);
  box(dark, width, 0.24, CAB_D - 0.04, 0, 0.08);
  box(dark, width - 0.16, 0.08, CAB_D + 0.03, 0, 2.4);
  // Parabrisas partido, con su marco
  const pane = half - 0.2;
  for (const s of [-1, 1]) {
    box(dark, pane + 0.08, 0.62, 0.025, s * (pane / 2 + 0.07), 1.3, CAB_D);
    box(glass, pane, 0.52, 0.02, s * (pane / 2 + 0.07), 1.35, CAB_D + 0.025);
  }
  // Franjas de peligro
  const stripes = Math.floor(width / 0.2);
  for (let i = 0; i < stripes; i++) {
    const x = -half + (width / stripes) * (i + 0.5);
    if (i % 2 === 0) box(dark, width / stripes, 0.2, 0.025, x, 0.42, CAB_D);
  }
  // Faros, topes y asidero de la puerta
  const lamps = [-1, 1].map((s) => {
    box(steel, 0.22, 0.22, 0.04, s * (half - 0.28), 0.8, CAB_D);
    const lamp = material(LAMP_OFF, 0.9);
    box(lamp, 0.14, 0.14, 0.03, s * (half - 0.28), 0.84, CAB_D + 0.04);
    box(steel, 0.16, 0.14, 0.16, s * (half - 0.3), 0.13, CAB_D - 0.04);
    return lamp;
  });
  box(steel, 0.05, 0.5, 0.05, 0.12, 0.72, CAB_D);
  box(dark, 0.025, 0.66, 0.012, 0, 0.64, CAB_D);
  // La vía que sale del muro
  for (const s of [-0.5, 0.5]) box(steel, 0.07, 0.06, 0.65, s * Math.min(1.44, width - 0.4), 0);

  let open: boolean | null = null;
  return {
    group,
    set(next) {
      if (next === open) return;
      open = next;
      for (const m of lamps) {
        const color = next ? LAMP_ON : LAMP_OFF;
        m.color.setHex(color);
        m.emissive.setHex(color);
      }
    },
    dispose() {
      for (const d of made) d.dispose();
    },
  };
}
