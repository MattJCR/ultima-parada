import * as THREE from 'three';
import { Random } from '../core/prng';

/**
 * El aire de la estación: el halo que rodea cada tubo (aire húmedo y polvoriento) y las motas que
 * flotan en el haz de la linterna. Solo se ve; no alumbra nada.
 */

export interface LampHalos {
  points: THREE.Points;
  set(index: number, lit: boolean): void;
  /** Cuánto se nota (0–1): se apaga con la tensión, como los tubos. */
  setStrength(value: number): void;
  dispose(): void;
}

export function createLampHalos(
  positions: readonly { x: number; y: number; z: number }[],
  color: THREE.Color,
): LampHalos {
  const geometry = new THREE.BufferGeometry();
  const at = new Float32Array(positions.length * 3);
  const on = new Float32Array(positions.length).fill(1);
  positions.forEach((p, i) => at.set([p.x, p.y - 0.12, p.z], i * 3));
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const lit = new THREE.BufferAttribute(on, 1);
  geometry.setAttribute('aOn', lit);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color.clone() },
      uStrength: { value: 1 },
      uHeight: { value: 240 },
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute float aOn;
      uniform float uHeight;
      varying float vOn;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        // 1,5 m de diámetro en el mundo, con un tope para que de cerca no tape la pantalla
        gl_PointSize = min(90.0, 1.5 * uHeight * projectionMatrix[1][1] * 0.5 / max(-mvPosition.z, 0.1));
        vOn = aOn * smoothstep(0.6, 2.5, -mvPosition.z);
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform vec3 uColor;
      uniform float uStrength;
      varying float vOn;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        p.y *= 1.7;
        float glow = max(0.0, 1.0 - length(p) * 2.0);
        float fade = 1.0;
        #ifdef USE_FOG
          fade = 1.0 - smoothstep(fogNear, fogFar * 1.15, vFogDepth);
        #endif
        gl_FragColor = vec4(uColor * glow * glow * 0.2 * uStrength * vOn * fade, 1.0);
      }`,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  return {
    points,
    set(index, value) {
      on[index] = value ? 1 : 0;
      lit.needsUpdate = true;
    },
    setStrength(value) {
      material.uniforms.uStrength!.value = value;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

const MOTES = 420;
/** Lado (m) de la caja de polvo que acompaña al jugador. */
const BOX = 7;

export function createDust(): {
  points: THREE.Points;
  update(time: number, camera: THREE.Camera, lit: boolean): void;
} {
  const rng = new Random(4021);
  const geometry = new THREE.BufferGeometry();
  const at = new Float32Array(MOTES * 3);
  const phase = new Float32Array(MOTES);
  for (let i = 0; i < MOTES; i++) {
    at.set([rng.float() * BOX, rng.float() * BOX, rng.float() * BOX], i * 3);
    phase[i] = rng.float() * Math.PI * 2;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uEye: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      uniform vec3 uEye;
      varying float vGlow;
      void main() {
        // Cada mota deriva despacio; la caja se repite alrededor del ojo
        vec3 drift = vec3(
          sin(uTime * 0.13 + aPhase) * 0.35,
          -uTime * 0.018 + sin(uTime * 0.21 + aPhase * 2.0) * 0.12,
          cos(uTime * 0.11 + aPhase * 1.7) * 0.35
        );
        vec3 world = mod(position + drift - uEye, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uEye;
        vec4 mv = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = 1.0;
        // Solo brilla dentro del haz
        float d = length(mv.xyz);
        float aim = dot(mv.xyz / max(d, 0.001), vec3(0.0, 0.0, -1.0));
        vGlow = smoothstep(0.88, 0.97, aim) * smoothstep(0.35, 0.9, d) * (1.0 - smoothstep(1.5, 3.8, d));
      }`,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      void main() {
        if (vGlow <= 0.01) discard;
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * vGlow * 0.3, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return {
    points,
    update(time, camera, lit) {
      points.visible = lit;
      material.uniforms.uTime!.value = time % 1000;
      camera.getWorldPosition(material.uniforms.uEye!.value as THREE.Vector3);
    },
  };
}
