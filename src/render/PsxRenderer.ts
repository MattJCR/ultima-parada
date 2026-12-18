import * as THREE from 'three';
import { psxUniforms } from './psxMaterial';
import { setTextureMipmaps } from './textures';

export interface GraphicsSettings {
  /** Altura de la resolución interna (GDD: 240). El ancho sale del aspecto de la ventana. */
  internalHeight: number;
  jitter: boolean;
  /** Finura de la rejilla del jitter (1 = al píxel; mayor = wobble más sutil). */
  jitterGrid: number;
  affine: boolean;
  /** Mipmaps al reducir texturas: quita el centelleo de las texturas lejanas al moverse. */
  mipmaps: boolean;
  /** Cuánto se deforman las texturas afines (0 = perspectiva correcta … 1 = PSX puro). */
  affineAmount: number;
  dithering: boolean;
  /** Brillo mínimo (accesibilidad): evita negro total sin alterar la lógica de juego. 0..0.2 */
  minBrightness: number;
}

export const defaultGraphics: GraphicsSettings = {
  internalHeight: 240,
  jitter: true,
  jitterGrid: 2,
  affine: true,
  mipmaps: true,
  affineAmount: 0.6,
  dithering: false,
  minBrightness: 0,
};

const postVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/**
 * Post-proceso PSX: pasa a sRGB, cuantiza a 5 bits por canal (color de 15 bits) con
 * dithering Bayer 4×4 aplicado en píxeles de la resolución interna.
 */
const postFragment = /* glsl */ `
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uDither;
uniform float uMinBrightness;
/** La Sombra: estática y dolor de cabeza (0..1), negro de la caída (0..1) y reloj. */
uniform float uStatic;
uniform float uFade;
/** Párpados al despertar: 0 abiertos, 1 cerrados. */
uniform float uLids;
uniform float uTime;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

const mat4 BAYER = mat4(
   0.0,  8.0,  2.0, 10.0,
  12.0,  4.0, 14.0,  6.0,
   3.0, 11.0,  1.0,  9.0,
  15.0,  7.0, 13.0,  5.0
);

void main() {
  float s = uStatic;
  float frame = mod(floor(uTime * 15.0), 64.0);
  // La imagen se ondula y se desgarra a franjas
  vec2 uv = vUv;
  if (s > 0.0) {
    float band = floor(vUv.y * 30.0);
    float torn = step(1.0 - s * s * 0.35, hash(vec2(band, frame)));
    uv.x += sin(vUv.y * 40.0 + uTime * 9.0) * 0.004 * s * s;
    uv.x += torn * (hash(vec2(frame, band)) - 0.5) * 0.12 * s;
  }
  vec4 c = texture2D(tScene, uv);
  if (s > 0.0) {
    c.r = texture2D(tScene, uv + vec2(0.012 * s * s, 0.0)).r;
    c.b = texture2D(tScene, uv - vec2(0.012 * s * s, 0.0)).b;
  }
  c = linearToOutputTexel(c);
  if (s > 0.0) {
    float grain = hash(floor(vUv * uRes) + frame * 17.0);
    c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.3, 0.6, 0.1))), s);
    c.rgb = mix(c.rgb, vec3(grain), s * s * 0.45);
    // El latido de la cabeza: los bordes se cierran despacio (≈ 1 Hz, sin destellos)
    float d = distance(vUv, vec2(0.5)) * 1.6;
    c.rgb *= 1.0 - s * smoothstep(0.35, 1.0, d) * (0.7 + 0.3 * sin(uTime * 6.5));
  }
  // Viñeteado: el ojo se cierra en la oscuridad
  c.rgb *= 1.0 - 0.34 * smoothstep(0.42, 0.95, distance(vUv, vec2(0.5)) * 1.25);
  c.rgb *= 1.0 - uFade;
  // Los párpados: una rendija curva que se abre, más ancha en el centro
  if (uLids > 0.0) {
    float dx = vUv.x - 0.5;
    float open = mix(0.9, -0.03, uLids) * (1.0 - 1.1 * dx * dx);
    c.rgb *= 1.0 - smoothstep(open - 0.14, open + 0.02, abs(vUv.y - 0.5));
    c.rgb *= 1.0 - 0.4 * uLids;
  }
  ivec2 p = ivec2(floor(vUv * uRes));
  float threshold = (BAYER[p.x & 3][p.y & 3] + 0.5) / 16.0;
  vec3 scaled = c.rgb * 31.0;
  vec3 q = uDither > 0.5 ? floor(scaled + threshold) : floor(scaled + 0.5);
  vec3 outRgb = clamp(q / 31.0, 0.0, 1.0);
  gl_FragColor = vec4(max(outRgb, vec3(uMinBrightness)), 1.0);
}`;

/**
 * Renderiza la escena a un target de baja resolución con filtrado nearest y lo dibuja a
 * pantalla completa pasando por el post-proceso PSX.
 */
export class PsxRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly settings: GraphicsSettings;
  private target: THREE.WebGLRenderTarget;
  private readonly postScene = new THREE.Scene();
  private readonly postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly postMaterial: THREE.ShaderMaterial;

  constructor(
    private readonly container: HTMLElement,
    settings: Partial<GraphicsSettings> = {},
  ) {
    this.settings = { ...defaultGraphics, ...settings };

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true; // los trenes se recortan al corredor de su vía
    this.renderer.shadowMap.enabled = true; // solo la linterna arroja sombras
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.target = this.makeTarget(320, 240);

    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.target.texture },
        uRes: { value: new THREE.Vector2(320, 240) },
        uDither: { value: 1 },
        uMinBrightness: { value: 0 },
        uStatic: { value: 0 },
        uFade: { value: 0 },
        uLids: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: postVertex,
      fragmentShader: postFragment,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial));

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Resolución interna actual. */
  get internalSize(): THREE.Vector2 {
    return psxUniforms.uPsxRes.value;
  }

  get aspect(): number {
    return this.internalSize.x / this.internalSize.y;
  }

  private makeTarget(w: number, h: number): THREE.WebGLRenderTarget {
    const t = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    return t;
  }

  /** Recalcula tamaños: alto fijo (240), ancho según el aspecto de la ventana (4:3 … 21:9). */
  resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);

    const ih = this.settings.internalHeight;
    const aspect = Math.min(Math.max(w / h, 4 / 3), 21 / 9);
    const iw = Math.round(ih * aspect);

    this.target.setSize(iw, ih);
    this.internalSize.set(iw, ih);
    (this.postMaterial.uniforms.uRes!.value as THREE.Vector2).set(iw, ih);
    this.onResize?.(this.aspect);
  }

  /** Estática, fundido a negro y párpados. `time` en segundos, para animar el ruido. */
  setDistortion(amount: number, fade: number, time: number, lids = 0): void {
    this.postMaterial.uniforms.uStatic!.value = amount;
    this.postMaterial.uniforms.uFade!.value = fade;
    this.postMaterial.uniforms.uLids!.value = lids;
    this.postMaterial.uniforms.uTime!.value = time % 1000;
  }

  /** Escena que se dibuja encima de la del juego (un objeto que se examina), o ninguna. */
  overlay: { scene: THREE.Scene; camera: THREE.Camera } | null = null;

  /** Callback para que la cámara actualice su aspecto. */
  onResize?: (aspect: number) => void;

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    const s = this.settings;
    psxUniforms.uPsxJitter.value = s.jitter ? 1 : 0;
    psxUniforms.uPsxAffine.value = s.affine ? s.affineAmount : 0;
    psxUniforms.uPsxJitterGrid.value = s.jitterGrid;
    setTextureMipmaps(s.mipmaps);
    this.postMaterial.uniforms.uDither!.value = s.dithering ? 1 : 0;
    this.postMaterial.uniforms.uMinBrightness!.value = s.minBrightness;

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    if (this.overlay) {
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.overlay.scene, this.overlay.camera);
      this.renderer.autoClear = true;
    }
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
