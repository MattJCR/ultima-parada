import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { createPsxMaterial, applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import type { StationStyle } from '../gen/styles';
import {
  loopS,
  loopStep,
  type LoopSpec,
  type LoopState,
  type WallSlot,
  type WorldAnomaly,
} from '../gen/worldAnomalies';
import { SIGN_H, SIGN_W, paintSign } from './signFont';

/**
 * Las anomalías de mundo en 3D (ver `gen/worldAnomalies.ts`): la puerta que antes no estaba (con
 * colisión), las frases pintadas, y el pasillo que se repite, que devuelve al jugador unos metros
 * atrás y lo marca con una placa que cambia cada vuelta. El apagón de zona lo aplica quien llama
 * sobre los fluorescentes (`blackouts`).
 *
 * Lo que va `late` («antes no estaba») no se ve ni suena hasta que el jugador ha estado cerca de la
 * pared lisa y se ha alejado. En una estación ya visitada en la run (`revisit`), está desde el
 * principio: se ha vuelto y ahora está.
 */

export interface WorldAnomalies {
  anomalies: readonly WorldAnomaly[];
  /** Cuántas veces ha devuelto cada bucle al jugador (para depuración y pruebas). */
  loopCounts(): number[];
  /** Dónde suenan las anomalías de pared: la puerta (golpes) y la frase (susurros). */
  sources: readonly {
    id: string;
    kind: 'door' | 'writing';
    position: { x: number; y: number; z: number };
  }[];
  /** ¿Está el punto (x, y, z) dentro de una zona sin luz? */
  inBlackout(x: number, z: number, y?: number): boolean;
  /** Zonas que han de estar sin luz: rectángulo en XZ y suelo de su planta. */
  blackouts: readonly { minX: number; maxX: number; minZ: number; maxZ: number; y: number }[];
  /**
   * Con la posición del jugador (m): si un pasillo que se repite lo devuelve, cuánto hay que
   * desplazarlo (dx, dz); si no, `null`. Los carteles de las placas se repintan solos.
   */
  update(player: { x: number; y?: number; z: number }): { dx: number; dz: number } | null;
  /** Los textos pintados se apagan con la tensión pero siguen leyéndose (`light`: 0..1). */
  setLight(light: number): void;
  dispose(): void;
}

/** Pintura roja sobre el muro: solo letras, sin fondo. */
const WRITING_STYLE = {
  sign: {
    hall: 'rgba(0,0,0,0)',
    platform: 'rgba(0,0,0,0)',
    down: 'rgba(0,0,0,0)',
    border: 'rgba(0,0,0,0)',
    accent: 'rgba(0,0,0,0)',
    ink: '#c01c1c',
  },
} as unknown as StationStyle;

/** Placa de chapa: letras oscuras sobre gris claro. */
const PLAQUE_STYLE = {
  sign: {
    hall: '#c8c6b8',
    platform: '#c8c6b8',
    down: '#c8c6b8',
    border: '#5a5850',
    accent: '#5a5850',
    ink: '#1a1a18',
  },
} as unknown as StationStyle;

/** Lo `late`: a qué distancia se da la pared por vista y a cuál se da el cambiazo (m). */
export const LATE_NEAR = 7;
export const LATE_FAR = 15;

const DOOR_W = 1.1;
const DOOR_H = 2.1;
const DOOR_D = 0.1;

export function createWorldAnomalies(opts: {
  R: typeof RAPIER;
  world: RAPIER.World;
  parent: THREE.Object3D;
  anomalies: readonly WorldAnomaly[];
  revisit?: boolean;
}): WorldAnomalies {
  const { R, world, parent, anomalies } = opts;
  const root = new THREE.Group();
  root.name = 'world-anomalies';
  parent.add(root);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const colliders: RAPIER.Collider[] = [];
  const paints: THREE.MeshBasicMaterial[] = [];
  const blackouts: WorldAnomalies['blackouts'][number][] = [];
  const sources: WorldAnomalies['sources'][number][] = [];
  const own = <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(o: T): T => {
    if (o instanceof THREE.BufferGeometry) geometries.push(o);
    else if (o instanceof THREE.Material) materials.push(o);
    else textures.push(o);
    return o;
  };

  /** Un cartel pintado (con letras) sobre una pared, mirando hacia dentro de la sala. */
  const paintedPlane = (
    slot: Pick<WallSlot, 'x' | 'y' | 'z' | 'nx' | 'nz'>,
    lines: readonly string[],
    style: StationStyle,
    w: number,
    y: number,
    lift: number,
  ): { ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture; mesh: THREE.Mesh } => {
    const canvas = Object.assign(document.createElement('canvas'), {
      width: SIGN_W,
      height: SIGN_H,
    });
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    paintSign(
      ctx,
      'down',
      lines.map((text) => ({ text })),
      style,
    );
    const texture = own(new THREE.CanvasTexture(canvas));
    psxTexture(texture, { crisp: true });
    const material = own(
      applyPsx(new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.4 }), {
        legible: true,
      }),
    );
    paints.push(material);
    const mesh = new THREE.Mesh(own(new THREE.PlaneGeometry(w, w / 2)), material);
    mesh.position.set(slot.x + slot.nx * lift, (slot.y ?? 0) + y, slot.z + slot.nz * lift);
    mesh.rotation.y = Math.atan2(slot.nx, slot.nz);
    root.add(mesh);
    return { ctx, texture, mesh };
  };

  const doorMat = own(createPsxMaterial({ color: 0x4a3a2a }));
  const panelMat = own(createPsxMaterial({ color: 0x3a2d20 }));
  const frameMat = own(createPsxMaterial({ color: 0x2a2c30 }));
  const handleMat = own(createPsxMaterial({ color: 0xa8a8a0 }));

  /** Lo que aún no ha aparecido: se ha visto la pared (`near`) y falta alejarse. */
  interface Hidden {
    slot: WallSlot;
    near: boolean;
    show(): void;
  }
  const hidden: Hidden[] = [];
  /** Pone o esconde una anomalía de pared: lo dibujado, su colisión y su sonido. */
  const place = (
    late: boolean,
    slot: WallSlot,
    object: THREE.Object3D,
    collider: RAPIER.Collider | null,
    source: WorldAnomalies['sources'][number],
  ): void => {
    if (!late || opts.revisit) {
      sources.push(source);
      return;
    }
    object.visible = false;
    collider?.setEnabled(false);
    hidden.push({
      slot,
      near: false,
      show() {
        object.visible = true;
        collider?.setEnabled(true);
        sources.push(source);
      },
    });
  };

  const addDoor = (slot: WallSlot): { object: THREE.Group; collider: RAPIER.Collider } => {
    const g = new THREE.Group();
    g.position.set(slot.x, slot.y ?? 0, slot.z);
    g.rotation.y = Math.atan2(slot.nx, slot.nz); // +Z local = hacia dentro de la sala
    const add = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      m: THREE.Material,
    ): void => {
      const mesh = new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), m);
      mesh.position.set(x, y, z);
      g.add(mesh);
    };
    add(DOOR_W + 0.2, DOOR_H + 0.15, 0.05, 0, (DOOR_H + 0.15) / 2, 0.03, frameMat);
    add(DOOR_W, DOOR_H, DOOR_D, 0, DOOR_H / 2, 0.07, doorMat);
    add(0.38, 0.8, 0.02, -0.26, 1.5, 0.13, panelMat);
    add(0.38, 0.8, 0.02, 0.26, 1.5, 0.13, panelMat);
    add(0.38, 0.8, 0.02, -0.26, 0.55, 0.13, panelMat);
    add(0.38, 0.8, 0.02, 0.26, 0.55, 0.13, panelMat);
    add(0.05, 0.05, 0.1, 0.4, 1.0, 0.16, handleMat);
    root.add(g);
    // Colisión: la puerta sobresale 0,12 m del muro
    const alongX = slot.nz !== 0; // pared perpendicular a Z: la puerta se extiende en X
    const half = alongX ? { x: (DOOR_W + 0.2) / 2, z: 0.07 } : { x: 0.07, z: (DOOR_W + 0.2) / 2 };
    const collider = world.createCollider(
      R.ColliderDesc.cuboid(half.x, DOOR_H / 2, half.z).setTranslation(
        slot.x + slot.nx * 0.07,
        (slot.y ?? 0) + DOOR_H / 2,
        slot.z + slot.nz * 0.07,
      ),
    );
    colliders.push(collider);
    return { object: g, collider };
  };

  interface LoopRuntime {
    spec: LoopSpec;
    state: LoopState;
    plaque: { ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture };
    shown: number;
  }
  const loops: LoopRuntime[] = [];
  const paintPlaque = (l: LoopRuntime): void => {
    // «PASILLO 1», «PASILLO 2»… y, cuando ya deja pasar, «PASILLO 0»
    const n = l.state.count >= l.spec.max ? 0 : l.state.count + 1;
    paintSign(l.plaque.ctx, 'down', [{ text: 'PASILLO' }, { text: String(n) }], PLAQUE_STYLE);
    l.plaque.texture.needsUpdate = true;
    l.shown = l.state.count;
  };

  for (const a of anomalies) {
    if (a.kind === 'door') {
      const door = addDoor(a.slot);
      place(a.late === true, a.slot, door.object, door.collider, {
        id: a.id,
        kind: 'door',
        position: {
          x: a.slot.x + a.slot.nx * 0.1,
          y: (a.slot.y ?? 0) + 1.1,
          z: a.slot.z + a.slot.nz * 0.1,
        },
      });
    } else if (a.kind === 'writing') {
      const paint = paintedPlane(a.slot, a.lines, WRITING_STYLE, 2.4, 1.7, 0.02);
      place(a.late === true, a.slot, paint.mesh, null, {
        id: a.id,
        kind: 'writing',
        position: {
          x: a.slot.x + a.slot.nx * 0.1,
          y: (a.slot.y ?? 0) + 1.7,
          z: a.slot.z + a.slot.nz * 0.1,
        },
      });
    } else if (a.kind === 'blackout') {
      const z = a.zone;
      blackouts.push({ minX: z.minX, maxX: z.maxX, minZ: z.minZ, maxZ: z.maxZ, y: z.y ?? 0 });
    } else {
      const c = a.loop.corridor;
      const mid = (c.from + c.to) / 2;
      // En la pared de la derecha según se entra (la derecha de la marcha), a media altura
      const side = a.loop.dir === 1 ? 1 : -1;
      const wall = c.axis === 'z' ? { nx: -side, nz: 0 } : { nx: 0, nz: -side };
      const slot =
        c.axis === 'z'
          ? { x: c.lateral + side * 1.02, y: c.y, z: mid, ...wall }
          : { x: mid, y: c.y, z: c.lateral + side * 1.02, ...wall };
      const plaque = paintedPlane(slot, [], PLAQUE_STYLE, 0.9, 1.6, 0.08);
      const l: LoopRuntime = {
        spec: a.loop,
        state: { armed: false, count: 0 },
        plaque,
        shown: -1,
      };
      paintPlaque(l);
      loops.push(l);
    }
  }

  return {
    anomalies,
    blackouts,
    sources,
    inBlackout: (x, z, y = 0) =>
      blackouts.some(
        (b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && Math.abs(y - b.y) < 3,
      ),
    loopCounts: () => loops.map((l) => l.state.count),
    update(p) {
      for (let k = hidden.length - 1; k >= 0; k--) {
        const h = hidden[k]!;
        const sameFloor = Math.abs((p.y ?? 0) - (h.slot.y ?? 0)) < 2;
        const d = Math.hypot(p.x - h.slot.x, p.z - h.slot.z);
        if (sameFloor && d < LATE_NEAR) h.near = true;
        else if (h.near && (!sameFloor || d > LATE_FAR)) {
          h.show();
          hidden.splice(k, 1);
        }
      }
      for (const l of loops) {
        const c = l.spec.corridor;
        if (Math.abs((p.y ?? 0) - (c.y ?? 0)) > 2) continue;
        const along = c.axis === 'z' ? p.z : p.x;
        const lateral = c.axis === 'z' ? p.x : p.z;
        if (Math.abs(lateral - c.lateral) > 1.4 || along < c.from - 0.5 || along > c.to + 0.5)
          continue;
        const back = loopStep(l.spec, l.state, loopS(l.spec, along));
        if (l.shown !== l.state.count) paintPlaque(l);
        if (back !== null) {
          const d = -l.spec.dir * back; // hacia la entrada
          return c.axis === 'z' ? { dx: 0, dz: d } : { dx: d, dz: 0 };
        }
      }
      return null;
    },
    setLight(light) {
      const v = 0.55 + 0.45 * light;
      for (const m of paints) m.color.setScalar(v);
    },
    dispose() {
      parent.remove(root);
      for (const c of colliders) world.removeCollider(c, true);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
