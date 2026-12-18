import * as THREE from 'three';
import type { GateKind } from '../gen/blueprints';
import { createPsxMaterial } from '../render/psxMaterial';
import type { FareGateLane } from './fareGates';

/**
 * Lo que cierra cada paso de la línea de tornos: aspas en los tornos, hojas acolchadas en los
 * modernos y una reja plegable en los antiguos. Solo se ve; el collider lo pone la física
 * (`openTurnstiles`).
 */

/** Segundos que tardan en recogerse. */
const OPEN_TIME = 0.7;

/**
 * Lo que cada mueble de paso queda metido respecto al borde del hueco (m): las hojas llegan hasta él,
 * o se vería una rendija a cada lado.
 */
const REACH_INTO: Record<GateKind, number> = {
  turnstile: 0.012,
  heet: 0.012,
  paddle: 0.022,
  lattice: 0.02,
};

export interface GateFlaps {
  /** `open`: recoge las hojas (no vuelven a cerrarse). */
  update(dt: number, open: boolean): void;
  dispose(): void;
}

export function createGateFlaps(
  parent: THREE.Object3D,
  lanes: readonly FareGateLane[],
  kind: GateKind,
  startOpen: boolean,
): GateFlaps {
  const group = new THREE.Group();
  group.name = 'gate_flaps';
  parent.add(group);
  const metal = createPsxMaterial({ color: kind === 'lattice' ? 0x3a3c40 : 0xb4bac0 });
  const panel = createPsxMaterial({ color: 0xa83a30, emissive: 0x2a0806 });
  const geometries: THREE.BufferGeometry[] = [];
  const box = (x: number, y: number, z: number): THREE.BoxGeometry => {
    const g = new THREE.BoxGeometry(x, y, z);
    geometries.push(g);
    return g;
  };

  /** Media hoja desde la jamba hacia el centro del paso (`width` m, a `base` sobre el suelo). */
  const leaf = (width: number, base: number): THREE.Group => {
    const g = new THREE.Group();
    const add = (mesh: THREE.Mesh, x: number, y: number): void => {
      mesh.position.set(x, y - base, 0);
      g.add(mesh);
    };
    if (kind === 'paddle') add(new THREE.Mesh(box(width, 0.9, 0.05), panel), width / 2, 0.62);
    else if (kind === 'lattice') {
      const bar = box(0.03, 1.35, 0.03);
      for (let x = 0.03; x < width; x += 0.09) add(new THREE.Mesh(bar, metal), x, 0.7);
      const rail = box(width, 0.04, 0.04);
      for (const y of [0.2, 0.75, 1.3]) add(new THREE.Mesh(rail, metal), width / 2, y);
    } else {
      // Aspas del torno: cuatro barras y el montante del centro, de la rodilla a la cintura
      const bar = box(width, 0.05, 0.05);
      for (const y of [0.28, 0.54, 0.8, 1.06]) add(new THREE.Mesh(bar, metal), width / 2, y);
      add(new THREE.Mesh(box(0.035, 0.83, 0.035), metal), width - 0.018, 0.67);
    }
    return g;
  };

  const leaves: THREE.Group[] = [];
  for (const lane of lanes) {
    const { x, y, z, sx } = lane.box;
    const floor = y - 0.7;
    const half = sx / 2 + REACH_INTO[kind];
    for (const side of [-1, 1]) {
      const g = leaf(half, 0);
      g.position.set(x + side * half, floor, z);
      g.scale.x = -side;
      g.userData.side = -side;
      group.add(g);
      leaves.push(g);
    }
  }

  let amount = startOpen ? 1 : 0;
  const pose = (): void => {
    const rest = Math.max(0.04, 1 - amount);
    for (const g of leaves) {
      g.scale.x = (g.userData.side as number) * rest;
      g.visible = amount < 1;
    }
  };
  pose();

  return {
    update(dt, open) {
      if (!open || amount >= 1) return;
      amount = Math.min(1, amount + dt / OPEN_TIME);
      pose();
    },
    dispose() {
      parent.remove(group);
      for (const g of geometries) g.dispose();
      metal.dispose();
      panel.dispose();
    },
  };
}
