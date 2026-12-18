import * as THREE from 'three';
import { hashString } from '../core/prng';
import { applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import {
  planAnomalies,
  signLines,
  SIGN_FRAME,
  SIGN_HANG,
  SIGN_ROD_AT,
  SIGN_SIZE,
  type Anomaly,
  type SignLine,
  type SignSpec,
} from '../gen/signs';
import { STYLES } from '../gen/styles';
import { paintSign, SIGN_H, SIGN_W } from './signFont';
import type { Network, Station } from '../gen/types';
import type { StationGeometry } from './stationGeometry';

/**
 * Carteles de la estación en 3D: un panel con el texto dibujado en un lienzo de 128×64 px (se
 * ve a bloques, como todo el mundo PSX), colgado del techo y visible por las dos caras. Cada
 * vez que cambia la fase de la run (o empieza una nueva) se redibujan con su degradación.
 */

export { SIGN_SIZE };

/** Altura (m) del borde inferior del marco de un cartel. */
export function signBottom(spec: Pick<SignSpec, 'kind' | 'y'>): number {
  // En las de pared `y` es el centro del panel; en las colgadas, el punto del que cuelgan
  if (spec.kind === 'wall') return spec.y - SIGN_SIZE.wall[1] / 2 - SIGN_FRAME;
  return spec.y - SIGN_HANG - SIGN_SIZE[spec.kind][1] - SIGN_FRAME;
}

interface Board {
  spec: SignSpec;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  material: THREE.MeshBasicMaterial;
  shown: string;
}

export interface StationSigns {
  /** Lo que enseña cada cartel ahora (para depuración y pruebas). */
  lines(id: string): SignLine[] | undefined;
  anomalies: readonly Anomaly[];
  /** Redibuja los carteles para esta run y fase. */
  refresh(runSeed: number, phase: number): void;
  /** Los carteles se apagan con la tensión pero siguen leyéndose (`light`: 0..1). */
  setLight(light: number): void;
  dispose(): void;
}

export function createStationSigns(
  parent: THREE.Object3D,
  geometry: StationGeometry,
  net: Network,
  station: Station,
): StationSigns {
  const root = new THREE.Group();
  root.name = 'signs';
  parent.add(root);
  const frame = applyPsx(new THREE.MeshBasicMaterial({ color: 0x15130e }), { legible: true });
  const boards: Board[] = [];
  const current = new Map<string, SignLine[]>();
  let anomalies: Anomaly[] = [];

  for (const spec of geometry.signs) {
    const [w, h] = SIGN_SIZE[spec.kind];
    const canvas = Object.assign(document.createElement('canvas'), {
      width: SIGN_W,
      height: SIGN_H,
    });
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const texture = new THREE.CanvasTexture(canvas);
    psxTexture(texture, { crisp: true });
    const material = applyPsx(new THREE.MeshBasicMaterial({ map: texture }), { legible: true });
    if (spec.kind === 'wall') {
      // Panel de pared: un marco delgado pegado al muro y una sola cara
      const [nx, nz] = spec.normal ?? [0, 1];
      const panel = new THREE.Group();
      panel.position.set(spec.x + nx * 0.02, spec.y, spec.z + nz * 0.02);
      panel.rotation.y = Math.atan2(nx, nz);
      panel.add(
        new THREE.Mesh(new THREE.BoxGeometry(w + SIGN_FRAME * 2, h + SIGN_FRAME * 2, 0.04), frame),
      );
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      face.position.z = 0.035;
      panel.add(face);
      root.add(panel);
      boards.push({ spec, ctx, texture, material, shown: '' });
      continue;
    }
    const group = new THREE.Group();
    group.position.set(spec.x, spec.y - h / 2 - SIGN_HANG, spec.z);
    group.rotation.y = spec.axis === 'z' ? 0 : Math.PI / 2;
    group.add(
      new THREE.Mesh(new THREE.BoxGeometry(w + SIGN_FRAME * 2, h + SIGN_FRAME * 2, 0.08), frame),
    );
    // Dos varillas, cada una hasta el techo que tiene encima (y un poco más, para que no se vea luz)
    const top = spec.y - SIGN_HANG + SIGN_FRAME;
    for (const [k, side] of [-1, 1].entries()) {
      const length = (spec.rods?.[k] ?? spec.y) + 0.05 - top;
      const rod = new THREE.Mesh(new THREE.BoxGeometry(0.05, length, 0.05), frame); // más finas, a 320×240 se cortan;
      // Girado el cartel (eje x), su +x local apunta a −z del mundo
      const local = spec.axis === 'z' ? side : -side;
      rod.position.set(local * w * SIGN_ROD_AT, h / 2 + SIGN_FRAME + length / 2, 0);
      group.add(rod);
    }
    for (const side of [1, -1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      face.position.z = 0.06 * side; // separada 2 cm del marco: sin z-fighting a distancia
      face.rotation.y = side === 1 ? 0 : Math.PI;
      group.add(face);
    }
    root.add(group);
    boards.push({ spec, ctx, texture, material, shown: '' });
  }

  return {
    lines: (id) => current.get(id),
    get anomalies() {
      return anomalies;
    },
    refresh(runSeed, phase) {
      anomalies = planAnomalies(
        runSeed,
        station.id,
        phase,
        boards.map((b) => b.spec),
      );
      for (const b of boards) {
        const lines = signLines(net, station, b.spec, runSeed, phase, anomalies);
        current.set(b.spec.id, lines);
        const key = JSON.stringify(lines);
        if (key === b.shown) continue;
        b.shown = key;
        paintSign(
          b.ctx,
          b.spec.kind,
          lines,
          STYLES[station.style],
          hashString(b.spec.id),
          station.level,
        );
        b.texture.needsUpdate = true;
      }
    },
    setLight(light) {
      const v = 0.6 + 0.4 * light; // nunca tan oscuros que no se lean
      for (const b of boards) b.material.color.setScalar(v);
    },
    dispose() {
      parent.remove(root);
      root.traverse((o) => {
        if (o instanceof THREE.Mesh && o.geometry) o.geometry.dispose();
      });
      for (const b of boards) {
        b.texture.dispose();
        b.material.dispose();
      }
      frame.dispose();
    },
  };
}
