import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';

/**
 * Interacción (GDD: "un único botón de interacción con un indicador pequeño en el centro").
 * Cada estación registra sus `Interactable`; el sistema elige el que el jugador tiene delante:
 * a distancia de brazo, dentro de un cono alrededor de la mirada y sin pared por medio.
 */

export interface Interactable {
  id: string;
  /** Punto al que se apunta (m, coordenadas de la estación). */
  position: THREE.Vector3;
  /** Texto del indicador, p. ej. "Coger la tarjeta azul". */
  prompt(): string;
  /** `locked` cambia la forma del puntero (candado) cuando no se puede usar todavía. */
  state(): 'ready' | 'locked';
  /** `false` si ya no hay nada que hacer (objeto recogido): el sistema lo ignora. */
  enabled?(): boolean;
  use(): void;
  /** Mobiliario: si compite con algo del juego (una llave, una puerta), gana lo del juego. */
  ambient?: boolean;
  /** Cede también ante el resto del mobiliario (meterse en un sitio, frente a abrir su puerta). */
  yields?: boolean;
  /** Margen (m) para apuntar a algo metido dentro de su propio colisor. */
  tolerance?: number;
  /** Animación por fotograma (objetos que giran, luces de estado). */
  update?(dt: number): void;
}

/** Distancia máxima de uso (m) y apertura del cono de puntería (grados). */
export const REACH = 2.6;
export const AIM_CONE_DEG = 30;
/**
 * Un obstáculo a menos de esta distancia del objeto no lo tapa: los objetos flotan justo sobre
 * un pedestal con colisión, y el rayo desde la cámara lo toca antes de llegar al objeto.
 */
const OCCLUDER_TOLERANCE = 0.7;
/** A través de una puerta no se alcanza nada: el margen es solo el grosor de la propia hoja. */
const DOOR_TOLERANCE = 0.15;

/** Cuánto pierde el mobiliario (en coseno) frente a lo que importa para el juego. */
const AMBIENT_PENALTY = 0.03;

const aimCos = Math.cos(THREE.MathUtils.degToRad(AIM_CONE_DEG));
const _origin = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _look = new THREE.Vector3();

export class InteractionSystem {
  private items: Interactable[] = [];
  private isDoor: ((collider: RAPIER.Collider) => boolean) | null = null;
  /** Lo que el jugador tiene delante ahora mismo. */
  target: Interactable | null = null;

  constructor(
    private readonly R: typeof RAPIER,
    private readonly world: RAPIER.World,
  ) {}

  set(items: Interactable[], isDoor?: (collider: RAPIER.Collider) => boolean): void {
    this.items = items;
    this.isDoor = isDoor ?? null;
    this.target = null;
  }

  /** Algo que aparece con la estación ya en marcha. */
  add(item: Interactable): void {
    this.items.push(item);
  }

  /** Deja de apuntar a nada (el jugador no tiene el control) sin perder los objetos. */
  release(): void {
    this.target = null;
  }

  clear(): void {
    this.set([]);
  }

  /** Elige el objetivo: el más centrado en la mirada de entre los que se alcanzan y se ven. */
  update(dt: number, camera: THREE.Camera, exclude: RAPIER.Collider): void {
    for (const it of this.items) it.update?.(dt);

    camera.getWorldPosition(_origin);
    camera.getWorldDirection(_look);
    let best: Interactable | null = null;
    let bestScore = -Infinity;
    for (const it of this.items) {
      if (it.enabled && !it.enabled()) continue;
      _dir.copy(it.position).sub(_origin);
      const dist = _dir.length();
      if (dist > REACH || dist < 1e-3) continue;
      _dir.divideScalar(dist);
      const dot = _dir.dot(_look);
      const score = dot - (it.ambient ? AMBIENT_PENALTY : 0) - (it.yields ? AMBIENT_PENALTY : 0);
      if (dot < aimCos || score < bestScore || !this.visible(dist, exclude, it.tolerance)) continue;
      best = it;
      bestScore = score;
    }
    this.target = best;
  }

  /** Usa el objetivo actual. `false` si no hay ninguno. */
  use(): boolean {
    if (!this.target) return false;
    this.target.use();
    return true;
  }

  /** ¿Hay línea de visión desde `_origin` en dirección `_dir`? (los dos ya preparados) */
  private visible(dist: number, exclude: RAPIER.Collider, margin?: number): boolean {
    const ray = new this.R.Ray(
      { x: _origin.x, y: _origin.y, z: _origin.z },
      { x: _dir.x, y: _dir.y, z: _dir.z },
    );
    const hit = this.world.castRay(ray, dist, true, undefined, undefined, exclude);
    if (!hit) return true;
    const tolerance = this.isDoor?.(hit.collider) ? DOOR_TOLERANCE : (margin ?? OCCLUDER_TOLERANCE);
    return hit.timeOfImpact >= dist - tolerance;
  }
}
