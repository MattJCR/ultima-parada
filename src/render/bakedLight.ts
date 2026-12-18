import * as THREE from 'three';
import { applyPsx } from './psxMaterial';
import type { Baked } from '../world/lightBake';

/**
 * Material de lo que no se mueve: usa la luz de los fluorescentes horneada en los vértices
 * (`lightBake.ts`) en lugar de las luces de punto, que atravesaban las paredes. La linterna, los
 * faros del tren (focos) y las bengalas (luz de punto con sombra) siguen alumbrándolo.
 */

/** Tubos que caben en una estación. */
export const MAX_LAMPS = 512;

export const bakedUniforms = {
  /** Brillo de cada tubo (0 = apagado), de cuatro en cuatro. */
  uLamps: { value: Array.from({ length: MAX_LAMPS / 4 }, () => new THREE.Vector4()) },
  uLampColor: { value: new THREE.Color(0xdfffe0) },
  /** Intensidad común (la de las luces de punto, atenuada por la tensión). */
  uLampPower: { value: 7 },
};

export function setLamp(index: number, brightness: number): void {
  if (index >= MAX_LAMPS) return;
  bakedUniforms.uLamps.value[index >> 2]!.setComponent(index & 3, brightness);
}

export function setBakedAttributes(geometry: THREE.BufferGeometry, baked: Baked): void {
  geometry.setAttribute('aLampI', new THREE.BufferAttribute(baked.index, 4));
  geometry.setAttribute('aLampW', new THREE.BufferAttribute(baked.weight, 4));
  geometry.setAttribute('aOcc', new THREE.BufferAttribute(baked.occlusion, 1));
}

/**
 * Las luces de punto de los tubos no alumbran lo horneado (su luz ya está en los vértices); las que
 * arrojan sombra, sí: las bengalas, que se encienden en cualquier sitio y sin sombra atravesarían
 * las paredes. Three pone primero las que arrojan sombra, así que son las de índice más bajo.
 */
function lightsWithShadowedPointsOnly(): string {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const loop = chunk.indexOf('getPointLightInfo');
  const from = chunk.indexOf('RE_Direct( directLight', loop);
  const to = chunk.indexOf(';', from) + 1;
  if (loop < 0 || from < 0) throw new Error('el shader de luces de Three ha cambiado');
  return (
    chunk.slice(0, from) +
    '\n#if !defined( PSX_BAKED ) || ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )\n' +
    chunk.slice(from, to) +
    '\n#endif\n' +
    chunk.slice(to)
  );
}
const BAKED_LIGHTS = lightsWithShadowedPointsOnly();

const cache = new WeakMap<THREE.Material, THREE.Material>();

/** La versión horneada de un material PSX (se comparte entre mallas y estaciones). */
export function bakedMaterial(source: THREE.Material): THREE.Material {
  let material = cache.get(source);
  if (material) return material;
  const clone = applyPsx((source as THREE.MeshLambertMaterial).clone());
  const psx = clone.onBeforeCompile.bind(clone);
  clone.onBeforeCompile = (shader, renderer) => {
    psx(shader, renderer);
    Object.assign(shader.uniforms, bakedUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec4 aLampI;
        attribute vec4 aLampW;
        attribute float aOcc;
        uniform vec4 uLamps[${MAX_LAMPS / 4}];
        uniform float uLampPower;
        varying float vLamp;
        varying float vOcc;
        float lampOn(float i) {
          int n = int(i + 0.5);
          return uLamps[n / 4][n - (n / 4) * 4];
        }`,
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        vLamp = uLampPower * (aLampW.x * lampOn(aLampI.x) + aLampW.y * lampOn(aLampI.y)
          + aLampW.z * lampOn(aLampI.z) + aLampW.w * lampOn(aLampI.w));
        vOcc = aOcc;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        #define PSX_BAKED
        uniform vec3 uLampColor;
        varying float vLamp;
        varying float vOcc;`,
      )
      .replace('#include <lights_fragment_begin>', BAKED_LIGHTS)
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += vLamp * uLampColor * BRDF_Lambert(diffuseColor.rgb);
        reflectedLight.indirectDiffuse *= vOcc;
        reflectedLight.directDiffuse *= mix(1.0, vOcc, 0.5);`,
      );
  };
  clone.customProgramCacheKey = () => 'psx-baked-v2';
  // Con las caras de delante: los muros son láminas y por detrás puede no haber nada
  clone.shadowSide = THREE.FrontSide;
  material = clone;
  cache.set(source, material);
  return material;
}
