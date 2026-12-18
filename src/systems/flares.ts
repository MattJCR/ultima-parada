import * as THREE from 'three';
import { FLARE } from '../core/tension';
import { Random } from '../core/prng';
import { createLampHalos, type LampHalos } from '../render/atmosphere';

/**
 * Bengalas (GDD: consumible raro del nivel −3 en adelante; alumbran una zona 60 segundos). Se
 * encienden y se dejan en el suelo: arden, chisporrotean y se apagan, o se pierden al irse de la
 * estación.
 *
 * Las luces están siempre en la escena (apagadas), una por bengala posible: añadir una luz en
 * mitad de la partida obligaría a recompilar todos los shaders.
 */

const COLOR = new THREE.Color(0xff5a34);
/** Intensidad de su luz a pleno rendimiento. */
const INTENSITY = 15;
/** Cada cuánto se recalcula su sombra (s): las paredes no se mueven, las puertas a veces. */
const SHADOW_EVERY = 0.5;
/** Altura de la luz sobre la bengala: a ras de suelo rasaría y no alumbraría casi nada. */
const LIGHT_HEIGHT = 0.85;
const SPARKS = 24;

/**
 * Cuánto arde (0..1) una bengala a los `age` segundos, sin el temblor: prende enseguida, se
 * mantiene y en el último tramo se va ahogando hasta morir.
 */
export function flarePower(age: number): number {
  if (age < 0 || age >= FLARE.seconds) return 0;
  const catching = Math.min(1, age / 0.5);
  const dying = Math.min(1, (FLARE.seconds - age) / FLARE.sputter);
  return catching * dying;
}

export interface FlareSound {
  stop(fade?: number): void;
}

interface Burning {
  group: THREE.Group;
  flame: THREE.Mesh;
  sparks: THREE.Points;
  /** Dirección y desfase de cada chispa. */
  drift: { x: number; z: number; up: number; phase: number }[];
  halo: LampHalos;
  light: THREE.PointLight;
  age: number;
  sound: FlareSound | null;
}

export class Flares {
  private readonly burning: Burning[] = [];
  private readonly free: THREE.PointLight[] = [];
  private readonly rng: Random;
  private readonly stick = new THREE.CylinderGeometry(0.022, 0.022, 0.28, 6);
  private readonly tip = new THREE.OctahedronGeometry(0.045);
  private readonly stickMaterial = new THREE.MeshBasicMaterial({ color: 0x8a1c10 });
  private readonly flameMaterial = new THREE.MeshBasicMaterial({ color: 0xffd9b0, fog: false });
  private readonly sparkMaterial = new THREE.PointsMaterial({
    color: 0xff9a50,
    size: 0.025,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  constructor(
    private readonly parent: THREE.Object3D,
    seed: number,
  ) {
    this.rng = new Random(seed);
    for (let i = 0; i < FLARE.max; i++) {
      const light = new THREE.PointLight(COLOR, 0, 18, 1.5);
      // Con sombra siempre (cambiarlo recompilaría los shaders), pero calculada solo cuando arde
      light.castShadow = true;
      light.shadow.autoUpdate = false;
      light.shadow.needsUpdate = true; // una primera vez, para que el mapa exista
      light.shadow.mapSize.set(256, 256);
      light.shadow.camera.near = 0.1;
      light.shadow.camera.far = 18;
      light.shadow.bias = -0.004;
      light.shadow.normalBias = 0.05;
      this.free.push(light);
      parent.add(light);
    }
  }

  get count(): number {
    return this.burning.length;
  }

  /** Enciende una en `at` (el suelo). Si ya arden las que caben, se apaga la más vieja. */
  drop(at: { x: number; y: number; z: number }, sound: FlareSound | null = null): void {
    if (this.free.length === 0) this.remove(0);
    const light = this.free.pop() as THREE.PointLight;
    const group = new THREE.Group();
    group.position.set(at.x, at.y, at.z);

    const stick = new THREE.Mesh(this.stick, this.stickMaterial);
    const yaw = this.rng.range(0, Math.PI * 2);
    stick.rotation.set(0, yaw, Math.PI / 2, 'YXZ');
    stick.position.y = 0.025;
    const flame = new THREE.Mesh(this.tip, this.flameMaterial);
    flame.position.set(Math.cos(yaw) * 0.16, 0.05, -Math.sin(yaw) * 0.16);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    const sparks = new THREE.Points(geometry, this.sparkMaterial);
    sparks.frustumCulled = false;
    sparks.position.copy(flame.position);
    const drift = Array.from({ length: SPARKS }, () => ({
      x: this.rng.range(-0.5, 0.5),
      z: this.rng.range(-0.5, 0.5),
      up: this.rng.range(0.4, 1.3),
      phase: this.rng.float(),
    }));
    // Los halos se dibujan algo por debajo de su punto (es el de los tubos del techo)
    const halo = createLampHalos([{ x: flame.position.x, y: 0.22, z: flame.position.z }], COLOR);

    group.add(stick, flame, sparks, halo.points);
    this.parent.add(group);
    light.position.set(at.x, at.y + LIGHT_HEIGHT, at.z);
    light.shadow.needsUpdate = true;
    this.burning.push({ group, flame, sparks, drift, halo, light, age: 0, sound });
  }

  private remove(index: number): void {
    const [b] = this.burning.splice(index, 1);
    if (!b) return;
    b.sound?.stop(0.4);
    b.light.intensity = 0;
    this.free.push(b.light);
    this.parent.remove(b.group);
    b.sparks.geometry.dispose();
    b.halo.dispose();
  }

  /** Fuera todas (al salir de la estación o al acabar la run). */
  clear(): void {
    while (this.burning.length > 0) this.remove(0);
  }

  update(dt: number): void {
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const b = this.burning[i] as Burning;
      b.age += dt;
      if (b.age >= FLARE.seconds) {
        this.remove(i);
        continue;
      }
      const t = b.age;
      if (Math.floor(t / SHADOW_EVERY) !== Math.floor((t - dt) / SHADOW_EVERY))
        b.light.shadow.needsUpdate = true;
      // Temblor de la llama; al final, además, se atraganta
      const flicker = 0.82 + 0.12 * Math.sin(t * 37) + 0.06 * Math.sin(t * 91);
      const choking =
        t > FLARE.seconds - FLARE.sputter && Math.sin(t * 13) * Math.sin(t * 29) > 0.45 ? 0.35 : 1;
      const power = flarePower(t) * flicker * choking;
      b.light.intensity = INTENSITY * power;
      b.halo.setStrength(2.4 * power);
      b.flame.scale.setScalar(0.4 + 0.9 * power);

      const at = b.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      b.drift.forEach((d, k) => {
        const life = (t * 1.7 + d.phase) % 1;
        const reach = life * flarePower(t);
        at.setXYZ(
          k,
          d.x * reach * 0.5,
          (d.up * life - 1.1 * life * life) * 0.35,
          d.z * reach * 0.5,
        );
      });
      at.needsUpdate = true;
    }
  }
}
