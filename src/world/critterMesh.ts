import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createPsxMaterial } from '../render/psxMaterial';
import type { Critter, CritterKind } from '../systems/critters';

/**
 * El dibujo de los bichos: cuatro cajas cada uno, a la escala de la PS1. Todos los de una clase
 * comparten geometría y material; solo se mueven y se ocultan. Miran hacia +Z local.
 */

type Part = [number, number, number, number, number, number]; // x, y, z, ancho, alto, largo

/** Un poco más grandes de lo real: a 320×240 una cucaracha a escala no llega a un píxel. */
const SCALE: Record<CritterKind, number> = { rat: 1.6, roach: 1.5, fly: 1 };

const SHAPES: Record<CritterKind, { color: number; body: Part[]; wiggle: Part[] }> = {
  rat: {
    color: 0x5a4a40,
    body: [
      [0, 0.055, 0, 0.09, 0.08, 0.17], // cuerpo
      [0, 0.05, 0.11, 0.06, 0.055, 0.08], // cabeza
      [0, 0.042, 0.16, 0.025, 0.025, 0.03], // hocico
      [-0.028, 0.09, 0.09, 0.022, 0.028, 0.012], // orejas
      [0.028, 0.09, 0.09, 0.022, 0.028, 0.012],
    ],
    wiggle: [[0, 0.03, -0.17, 0.016, 0.016, 0.18]], // cola
  },
  roach: {
    color: 0x3a2014,
    body: [
      [0, 0.018, 0, 0.05, 0.022, 0.09],
      [0, 0.018, 0.055, 0.03, 0.018, 0.025],
    ],
    wiggle: [
      [-0.04, 0.008, 0.02, 0.035, 0.008, 0.008], // patas
      [0.04, 0.008, 0.02, 0.035, 0.008, 0.008],
      [-0.04, 0.008, -0.025, 0.035, 0.008, 0.008],
      [0.04, 0.008, -0.025, 0.035, 0.008, 0.008],
    ],
  },
  fly: {
    color: 0x14141a,
    body: [[0, 0, 0, 0.022, 0.02, 0.03]],
    wiggle: [
      [-0.022, 0.012, 0, 0.026, 0.004, 0.016], // alas
      [0.022, 0.012, 0, 0.026, 0.004, 0.016],
    ],
  },
};

const merged = (parts: Part[]): THREE.BufferGeometry => {
  const boxes = parts.map(([x, y, z, w, h, d]) =>
    new THREE.BoxGeometry(w, h, d).translate(x, y, z),
  );
  const out = mergeGeometries(boxes, false) as THREE.BufferGeometry;
  boxes.forEach((b) => b.dispose());
  return out;
};

export interface CritterMeshes {
  object: THREE.Group;
  /** Coloca cada malla donde está su bicho. */
  update(dt: number, critters: readonly Critter[]): void;
  dispose(): void;
}

export function createCritterMeshes(critters: readonly Critter[]): CritterMeshes {
  const object = new THREE.Group();
  object.name = 'critters';
  const owned: { dispose(): void }[] = [];
  const shared = new Map<
    CritterKind,
    { body: THREE.BufferGeometry; wiggle: THREE.BufferGeometry; material: THREE.Material }
  >();
  const of = (kind: CritterKind) => {
    let s = shared.get(kind);
    if (!s) {
      const shape = SHAPES[kind];
      s = {
        body: merged(shape.body),
        wiggle: merged(shape.wiggle),
        // Un punto de luz propia: a oscuras también se les ve moverse
        material: createPsxMaterial({
          color: shape.color,
          emissive: shape.color,
          emissiveIntensity: 0.18,
        }),
      };
      owned.push(s.body, s.wiggle, s.material);
      shared.set(kind, s);
    }
    return s;
  };
  const nodes = critters.map((c) => {
    const s = of(c.kind);
    const group = new THREE.Group();
    const wiggle = new THREE.Mesh(s.wiggle, s.material);
    group.add(new THREE.Mesh(s.body, s.material), wiggle);
    group.scale.setScalar(SCALE[c.kind]);
    object.add(group);
    return { group, wiggle };
  });
  let time = 0;

  return {
    object,
    update(dt, list) {
      time += dt;
      list.forEach((c, i) => {
        const node = nodes[i];
        if (!node) return;
        node.group.visible = c.visible;
        if (!c.visible) return;
        node.group.position.set(c.x, c.y, c.z);
        node.group.rotation.y = c.yaw;
        if (c.kind === 'fly') node.wiggle.scale.y = Math.sin(time * 70 + i) > 0 ? 1 : -2;
        else {
          const quick = c.state === 'flee' || c.state === 'enter' ? 26 : 7;
          node.wiggle.rotation.y =
            Math.sin(time * quick + i * 2) * (c.kind === 'rat' ? 0.25 : 0.12);
        }
      });
    },
    dispose() {
      object.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}
