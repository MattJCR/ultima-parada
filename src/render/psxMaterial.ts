import * as THREE from 'three';

/**
 * Uniforms compartidos por todos los materiales PSX. Se actualizan desde `PsxRenderer`.
 * (Un único objeto → cambiar `.value` afecta a todos los materiales sin recompilar.)
 */
export const psxUniforms = {
  /** Resolución interna (px). Define la rejilla del vertex snapping. */
  uPsxRes: { value: new THREE.Vector2(320, 240) },
  /** 1 = jitter activo, 0 = apagado (opción de gráficos). */
  uPsxJitter: { value: 1 },
  /**
   * Finura de la rejilla del jitter respecto a la de píxeles: 1 = vértices al píxel (el wobble
   * clásico, que se nota mucho al moverse), 2 = a medio píxel (se nota menos), etc.
   */
  uPsxJitterGrid: { value: 1 },
  /** 0 = texturas con perspectiva correcta … 1 = afines del todo (sin corrección). */
  uPsxAffine: { value: 1 },
  /**
   * Distancia (m) por debajo de la cual la textura deja de ser afín y vuelve a la
   * perspectiva correcta. Sin este mínimo, los vértices pegados a la cámara (w → 0, o
   * detrás de ella al recortar el triángulo) hacen explotar la interpolación y las
   * texturas de las paredes cercanas se deforman por completo.
   */
  uPsxAffineMinW: { value: 2.5 },
};

/**
 * Parchea un material de Three para imitar la PS1:
 *  - vertex snapping: los vértices se redondean a la rejilla de píxeles de la resolución interna;
 *  - texturas afines: el UV se interpola en espacio de pantalla (sin corrección de perspectiva).
 *
 * Funciona con cualquier material de Three que use `project_vertex` y `map_fragment`
 * (MeshLambertMaterial, MeshBasicMaterial…).
 */
export function applyPsx<M extends THREE.Material>(
  material: M,
  opts: { legible?: boolean } = {},
): M {
  if (opts.legible) {
    // Texto (carteles): sin jitter de vértices ni texturas afines, que doblan y hacen temblar las
    // letras en un panel grande. Sigue siendo PSX en lo demás: resolución, color de 15 bits y
    // dithering los pone el post-proceso, y la textura se muestrea a píxeles gruesos.
    material.customProgramCacheKey = () => 'psx-legible';
    return material;
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, psxUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform vec2 uPsxRes;
        uniform float uPsxJitter;
        uniform float uPsxJitterGrid;
        uniform float uPsxAffine;
        uniform float uPsxAffineMinW;
        varying float vPsxW;`,
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        if (uPsxJitter > 0.5) {
          vec2 grid = uPsxRes * 0.5 * uPsxJitterGrid;
          vec2 ndc = gl_Position.xy / gl_Position.w;
          gl_Position.xy = floor(ndc * grid + 0.5) / grid * gl_Position.w;
        }
        vPsxW = mix(1.0, max(gl_Position.w, uPsxAffineMinW), uPsxAffine);
        #ifdef USE_MAP
          vMapUv *= vPsxW;
        #endif`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying float vPsxW;`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vMapUv / vPsxW );
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      );
  };
  material.customProgramCacheKey = () => 'psx-v3';
  return material;
}

/** Lambert con acabado PSX. Los mapas deben estar en NearestFilter, sin mipmaps. */
export function createPsxMaterial(
  params: THREE.MeshLambertMaterialParameters = {},
): THREE.MeshLambertMaterial {
  return applyPsx(new THREE.MeshLambertMaterial(params));
}
