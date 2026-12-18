import * as THREE from 'three';
import { createPsxMaterial } from '../render/psxMaterial';
import { CONTROL_D, CONTROL_W, type ControlSite } from './controlSite';

/** El cuadro de una sala de control: consola con pantalla, pilotos y la palanca maestra en rojo. */

const OFF = 0x241414;
const LOCKED = 0xff3030;
const OPEN = 0x40ff70;

export interface ControlPanelMesh {
  group: THREE.Group;
  /** `unlocked`: pantalla y pilotos encendidos; `master`: la palanca, bajada. */
  set(unlocked: boolean, master: boolean): void;
  dispose(): void;
}

export function createControlPanel(site: ControlSite): ControlPanelMesh {
  const group = new THREE.Group();
  group.position.set(site.x, site.y, site.z);
  group.rotation.y = Math.atan2(site.nx, site.nz);
  const made: { dispose(): void }[] = [];
  const material = (color: number, emissive = 0): THREE.MeshLambertMaterial => {
    const m = createPsxMaterial({ color, emissive: color, emissiveIntensity: emissive });
    made.push(m);
    return m;
  };
  const box = (
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = group,
  ): THREE.Mesh => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    made.push(geometry);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const steel = material(0x4a5258, 0.08);
  const dark = material(0x1c2024, 0.05);
  box(steel, CONTROL_W, 0.9, CONTROL_D, 0, 1.35, CONTROL_D / 2);
  // Repisa de mandos, marco de la pantalla y botonera
  box(dark, CONTROL_W, 0.07, 0.24, 0, 0.93, 0.12);
  box(dark, 0.66, 0.42, 0.03, -0.18, 1.42, CONTROL_D + 0.015);
  const screen = material(0x0c2416, 0.9);
  box(screen, 0.58, 0.34, 0.02, -0.18, 1.42, CONTROL_D + 0.04);
  for (let i = 0; i < 6; i++)
    box(material(0x9a9a8a, 0.25), 0.06, 0.04, 0.05, -0.45 + i * 0.11, 0.985, 0.16);
  const lamps = [0, 1, 2].map((i) => {
    const m = material(LOCKED, 0.9);
    box(m, 0.07, 0.07, 0.03, -0.34 + i * 0.16, 1.7, CONTROL_D + 0.015);
    return m;
  });
  // La palanca maestra, de otro color
  box(dark, 0.22, 0.5, 0.03, 0.38, 1.33, CONTROL_D + 0.015);
  const lever = new THREE.Group();
  lever.position.set(0.38, 1.33, CONTROL_D + 0.03);
  group.add(lever);
  box(material(0x8a8a80, 0.15), 0.035, 0.26, 0.035, 0, 0.12, 0.02, lever);
  box(material(0xc8241a, 0.55), 0.16, 0.06, 0.06, 0, 0.26, 0.02, lever);

  let key = '';
  return {
    group,
    set(unlocked, master) {
      const next = `${unlocked}|${master}`;
      if (next === key) return;
      key = next;
      screen.color.setHex(unlocked ? 0x35c870 : 0x0c2416);
      screen.emissive.setHex(unlocked ? 0x35c870 : 0x0c2416);
      for (const m of lamps) {
        const color = unlocked ? OPEN : OFF;
        m.color.setHex(color);
        m.emissive.setHex(color);
      }
      if (!unlocked) {
        lamps[0]!.color.setHex(LOCKED);
        lamps[0]!.emissive.setHex(LOCKED);
      }
      lever.rotation.x = master ? Math.PI * 0.8 : 0.25;
    },
    dispose() {
      for (const d of made) d.dispose();
    },
  };
}
