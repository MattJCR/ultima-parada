import * as THREE from 'three';
import { Random } from '../core/prng';
import { createPsxMaterial } from './psxMaterial';

/**
 * Efectos pequeños del mobiliario: partículas (agua, vapor, polvo de extintor, chispas) de un solo
 * `InstancedMesh`, y chorros. Se ven a la luz de los tubos y de la linterna. Las gotas y las chispas
 * son cubitos; lo que crece (vapor, polvo) son bolas facetadas giradas al azar que se deshacen: con
 * cubos alineados parecían cristales cuadrados flotando.
 */

export interface ParticleSpec {
  count: number;
  color: number;
  /** Lado del cubito (m). */
  size: number;
  /** Cuánto dura cada uno (s). */
  life: number;
  /** Velocidad inicial (m/s) y cuánto varía al azar en cada eje. */
  velocity: readonly [number, number, number];
  spread: readonly [number, number, number];
  /** Aceleración vertical (m/s²): negativa cae, positiva sube. */
  gravity: number;
  /** Cuánto de ancho es el punto del que salen (m). */
  mouth?: number;
  /** Altura a la que desaparecen (el suelo, la pila). */
  floor?: number;
  opacity?: number;
  /** Cuánto crecen al final de su vida (vapor). */
  grow?: number;
}

export interface Particles {
  object: THREE.InstancedMesh;
  /** Mientras esté encendido salen partículas; al apagarlo terminan las que están en el aire. */
  on: boolean;
  update(dt: number): void;
  dispose(): void;
}

export function createParticles(
  origin: { x: number; y: number; z: number },
  spec: ParticleSpec,
  seed: number,
): Particles {
  const puff = (spec.grow ?? 0) > 0;
  const geometry = puff
    ? new THREE.IcosahedronGeometry(spec.size * 0.6, 0)
    : new THREE.BoxGeometry(spec.size, spec.size, spec.size);
  const material = createPsxMaterial({
    color: spec.color,
    emissive: spec.color,
    emissiveIntensity: 0.18,
    transparent: spec.opacity !== undefined,
    opacity: spec.opacity ?? 1,
    depthWrite: spec.opacity === undefined,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, spec.count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const rng = new Random(seed);
  const age = new Float32Array(spec.count).fill(-1);
  const pos = new Float32Array(spec.count * 3);
  const vel = new Float32Array(spec.count * 3);
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const turns = new Float32Array(spec.count * 3);
  /** Cuántas quedan por salir este fotograma (con fracción). */
  let due = 0;

  const spawn = (i: number): void => {
    age[i] = 0;
    const mouth = spec.mouth ?? 0.01;
    pos[i * 3] = origin.x + rng.range(-mouth, mouth);
    pos[i * 3 + 1] = origin.y;
    pos[i * 3 + 2] = origin.z + rng.range(-mouth, mouth);
    for (let k = 0; k < 3; k++)
      vel[i * 3 + k] = spec.velocity[k]! + rng.range(-spec.spread[k]!, spec.spread[k]!);
    if (puff) for (let k = 0; k < 3; k++) turns[i * 3 + k] = rng.range(0, Math.PI * 2);
  };

  const particles: Particles = {
    object: mesh,
    on: false,
    update(dt) {
      if (!particles.on && !mesh.visible) return;
      due = particles.on ? Math.min(spec.count, due + (dt * spec.count) / spec.life) : 0;
      let alive = 0;
      for (let i = 0; i < spec.count; i++) {
        let a = age[i]!;
        if (a < 0 && due >= 1) {
          spawn(i);
          due--;
          a = 0;
        }
        if (a >= 0) {
          a += dt;
          vel[i * 3 + 1] = vel[i * 3 + 1]! + spec.gravity * dt;
          for (let k = 0; k < 3; k++) pos[i * 3 + k] = pos[i * 3 + k]! + vel[i * 3 + k]! * dt;
          if (a >= spec.life || (spec.floor !== undefined && pos[i * 3 + 1]! < spec.floor)) a = -1;
          age[i] = a;
        }
        const t = a / spec.life;
        // Lo que crece encoge en el último tercio: se deshace en vez de desaparecer de golpe
        const size = a < 0 ? 0 : puff ? (1 + spec.grow! * t) * Math.min(1, (1 - t) * 3) : 1;
        if (a >= 0) alive++;
        at.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
        if (puff) turn.setFromEuler(euler.set(turns[i * 3]!, turns[i * 3 + 1]!, turns[i * 3 + 2]!));
        mesh.setMatrixAt(i, matrix.compose(at, turn, scale.setScalar(size)));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = particles.on || alive > 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
  return particles;
}

/** Un chorro recto que cae de `from` hasta la altura `to`; tiembla un poco. */
export function createStream(
  from: { x: number; y: number; z: number },
  to: number,
  color: number,
  width = 0.014,
): { object: THREE.Mesh; update(dt: number): void; dispose(): void } {
  const geometry = new THREE.BoxGeometry(width, from.y - to, width);
  const material = createPsxMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(from.x, (from.y + to) / 2, from.z);
  mesh.visible = false;
  let clock = 0;
  return {
    object: mesh,
    update(dt) {
      if (!mesh.visible) return;
      clock += dt;
      const wobble = 1 + Math.sin(clock * 47) * 0.14 + Math.sin(clock * 31) * 0.1;
      mesh.scale.set(wobble, 1, wobble);
      mesh.rotation.y += dt * 9;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
