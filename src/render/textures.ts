import * as THREE from 'three';
import { Random } from '../core/prng';

/**
 * Texturas del mundo registradas para poder cambiar su filtrado de reducción en caliente
 * (ajuste gráfico). Referencias débiles: las texturas que se liberan no se retienen.
 */
const registry = new Set<WeakRef<THREE.Texture>>();
let mipmaps = true;

function applyMinFilter(tex: THREE.Texture): void {
  // Ampliación siempre nearest (píxel grueso al acercarse). La reducción es lo que centellea:
  // una textura de 64 px con ruido por texel, vista de lejos, cambia de color en cada píxel de
  // pantalla al moverse. Con mipmaps promedia los texels (sigue a bloques, pero estable).
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = mipmaps ? THREE.LinearMipmapNearestFilter : THREE.NearestFilter;
  tex.generateMipmaps = mipmaps;
  tex.needsUpdate = true;
}

/**
 * Configura una textura al estilo PSX: nearest al ampliar, repetible. Por defecto con mipmaps
 * al reducir (ver `setTextureMipmaps`; el GDD pedía «sin mipmaps» pero la PS1 real no tenía
 * este centelleo: su resolución y sus texturas se pensaron juntas).
 */
export function psxTexture(tex: THREE.Texture, opts: { crisp?: boolean } = {}): THREE.Texture {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.crisp) {
    // Texto: sin mipmaps (promediar texels lo emborrona a media distancia) y con filtro lineal al
    // reducir (el texto de 1–2 px no se pierde ni centellea). Ampliar sigue siendo píxel grueso.
    // No se registra: el interruptor de mipmaps de depuración no le afecta.
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }
  applyMinFilter(tex);
  registry.add(new WeakRef(tex));
  return tex;
}

/** Activa o desactiva los mipmaps de todas las texturas del mundo (ajuste gráfico). */
export function setTextureMipmaps(on: boolean): void {
  if (on === mipmaps) return;
  mipmaps = on;
  for (const ref of registry) {
    const tex = ref.deref();
    if (tex) applyMinFilter(tex);
    else registry.delete(ref);
  }
}

/**
 * Textura procedural de 64×64 (placeholder hasta tener arte real): azulejo/hormigón con ruido
 * y juntas. Determinista según la semilla.
 */
export function makeTileTexture(opts: {
  base: [number, number, number];
  seed: number;
  /** Tamaño de baldosa en px; 0 = sin juntas (hormigón). */
  tile?: number;
  noise?: number;
}): THREE.Texture {
  const size = 64;
  const { base, seed, tile = 16, noise = 18 } = opts;
  const rng = new Random(seed);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grout = tile > 0 && (x % tile === 0 || y % tile === 0);
      const n = Math.round(rng.range(-noise, noise));
      const k = grout ? 0.55 : 1;
      const i = (y * size + x) * 4;
      // Paleta reducida: 5 bits por canal
      for (let c = 0; c < 3; c++) {
        const v = Math.max(0, Math.min(255, (base[c] as number) * k + n));
        img.data[i + c] = Math.round(v / 8) * 8;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return psxTexture(new THREE.CanvasTexture(canvas));
}

/**
 * Textura de vetas (madera, mármol, óxido): cada fila tiene un tono y cada texel un poco de ruido.
 * Determinista según la semilla.
 */
export function makeGrainTexture(opts: {
  base: [number, number, number];
  seed: number;
  /** Diferencia de tono entre filas. */
  grain?: number;
  noise?: number;
}): THREE.Texture {
  const size = 64;
  const { base, seed, grain = 22, noise = 8 } = opts;
  const rng = new Random(seed);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let row = 0;
  let drift = 0;
  for (let y = 0; y < size; y++) {
    if (y % 3 === 0) row = rng.range(-grain, grain);
    for (let x = 0; x < size; x++) {
      if (x % 16 === 0) drift = rng.range(-grain, grain) * 0.4;
      const n = row + drift + rng.range(-noise, noise);
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = Math.max(0, Math.min(255, (base[c] as number) + n));
        img.data[i + c] = Math.round(v / 8) * 8;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return psxTexture(new THREE.CanvasTexture(canvas));
}

/**
 * Textura moteada (piel, tela, hueso): manchas grandes difusas entre dos colores y grano fino. Se
 * repite sin costuras. Determinista según la semilla.
 */
export function makeMottleTexture(opts: {
  base: [number, number, number];
  blotch: [number, number, number];
  seed: number;
  noise?: number;
}): THREE.Texture {
  const size = 64;
  const { base, blotch, seed, noise = 10 } = opts;
  const rng = new Random(seed);
  // Ruido de valores en una rejilla que da la vuelta, a dos tamaños
  const lattice = (cells: number): ((x: number, y: number) => number) => {
    const values = Array.from({ length: cells * cells }, () => rng.float());
    const at = (i: number, j: number): number => values[(j % cells) * cells + (i % cells)]!;
    return (x, y) => {
      const [u, v] = [(x * cells) / size, (y * cells) / size];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [u - i, v - j];
      return (
        (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) +
        (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
      );
    };
  };
  const big = lattice(5);
  const small = lattice(13);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = Math.min(1, Math.max(0, (big(x, y) * 0.65 + small(x, y) * 0.35 - 0.45) * 3));
      const n = rng.range(-noise, noise);
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = (base[c] as number) * (1 - k) + (blotch[c] as number) * k + n;
        img.data[i + c] = Math.round(Math.max(0, Math.min(255, v)) / 8) * 8;
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return psxTexture(new THREE.CanvasTexture(canvas));
}
