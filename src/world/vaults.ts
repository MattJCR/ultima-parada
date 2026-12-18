import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vaultHeight, type Vault } from './stationGeometry';

/**
 * Malla de las bóvedas: una lámina curva bajo el techo plano de la nave (solo se ve; no
 * colisiona, queda por encima de la cabeza y de los trenes). Las de casetones llevan además un
 * enrejado de nervios, como las del metro de Washington.
 */

const TEX_SCALE = 2;
/** Tramos a lo ancho de la bóveda. */
const ACROSS = 10;
/** Nervios de los casetones: separación a lo largo, grosor y cuánto cuelgan (m). */
const RIB_PITCH = 1.5;
const RIB_W = 0.16;
const RIB_DROP = 0.09;
const CROWN_GAP = 0.04;

/**
 * Banda de la bóveda entre `p0` y `p1` (a lo ancho) y entre `t0` y `t1` (a lo largo), bajada
 * `drop` metros. Las caras miran hacia abajo.
 */
function strip(
  v: Vault,
  p0: number,
  p1: number,
  t0: number,
  t1: number,
  drop: number,
  across: number,
): THREE.BufferGeometry {
  const along = Math.max(1, Math.round(t1 - t0));
  const alongZ = v.axis === 'z';
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let arc = 0;
  let prev: [number, number] | null = null;
  for (let a = 0; a <= across; a++) {
    // Más tramos junto a los arranques, donde la curva es más cerrada
    const k = (1 - Math.cos((Math.PI * a) / across)) / 2;
    const p = p0 + (p1 - p0) * k;
    const y = (alongZ ? vaultHeight(v, p, t0) : vaultHeight(v, t0, p)) - drop;
    if (prev) arc += Math.hypot(p - prev[0], y - prev[1]);
    prev = [p, y];
    for (let b = 0; b <= along; b++) {
      const t = t0 + ((t1 - t0) * b) / along;
      position.push(alongZ ? p : t, y, alongZ ? t : p);
      uv.push(t / TEX_SCALE, arc / TEX_SCALE);
    }
  }
  const row = along + 1;
  for (let a = 0; a < across; a++)
    for (let b = 0; b < along; b++) {
      const i00 = a * row + b;
      const i10 = i00 + row;
      const [i01, i11] = [i00 + 1, i10 + 1];
      if (alongZ) index.push(i00, i10, i01, i10, i11, i01);
      else index.push(i00, i01, i10, i10, i01, i11);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const span = (v: Vault): { p0: number; p1: number; t0: number; t1: number } =>
  v.axis === 'z'
    ? { p0: v.x0, p1: v.x1, t0: v.z0, t1: v.z1 }
    : { p0: v.z0, p1: v.z1, t0: v.x0, t1: v.x1 };

function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!merged) throw new Error('no se pudieron fusionar las bóvedas');
  return merged;
}

/** Láminas y nervios de todas las bóvedas de una estación (`null` si no hay). */
export function vaultGeometry(vaults: readonly Vault[]): {
  shell: THREE.BufferGeometry | null;
  ribs: THREE.BufferGeometry | null;
} {
  const shells: THREE.BufferGeometry[] = [];
  const ribs: THREE.BufferGeometry[] = [];
  for (const v of vaults) {
    const { p0, p1, t0, t1 } = span(v);
    // Por debajo del techo plano: en la clave compartirían plano y parpadearían
    shells.push(strip(v, p0, p1, t0, t1, CROWN_GAP, ACROSS));
    if (!v.coffered) continue;
    for (let t = t0 + RIB_PITCH / 2; t + RIB_W < t1; t += RIB_PITCH)
      ribs.push(strip(v, p0, p1, t, t + RIB_W, RIB_DROP, ACROSS));
    for (const f of [0.22, 0.5, 0.78]) {
      const p = p0 + (p1 - p0) * f;
      // Un poco más bajos que los transversales, para que no coincidan en los cruces
      ribs.push(strip(v, p - RIB_W / 2, p + RIB_W / 2, t0, t1, RIB_DROP + 0.015, 1));
    }
  }
  return { shell: join(shells), ribs: join(ribs) };
}
