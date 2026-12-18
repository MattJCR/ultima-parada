import * as THREE from 'three';
import { Random } from '../core/prng';
import type { AmbientParams } from '../core/tension';
import { bakedUniforms, MAX_LAMPS, setLamp } from '../render/bakedLight';
import { createLampHalos, type LampHalos } from '../render/atmosphere';

const ON = new THREE.Color(0xe8ffe0);
const OFF = new THREE.Color(0x151a14);
const REASSIGN_EVERY = 0.15; // s

interface Fixture {
  position: THREE.Vector3;
  offUntil: number;
  /** Apagón de zona: apagado hasta que se restaure la luz. */
  dead: boolean;
  /** Apagado de forma permanente en esta estación (anomalía de mundo): ni `restoreAll` lo enciende. */
  pinned: boolean;
  /** Apagado por el cierre de la run: ya no vuelve. */
  shut: boolean;
  /** Sin corriente: el motor de la estación está parado (ver `gen/power.ts`). */
  cut: boolean;
  lit: boolean;
}

/**
 * Fluorescentes parpadeantes: fuente principal de luz ambiente (GDD). La probabilidad de
 * parpadeo y el brillo salen de la tensión.
 *
 * Una estación tiene decenas de fluorescentes, pero cada luz de punto cuesta en el shader de
 * todos los materiales. Por eso los tubos se dibujan todos (instanciados, baratos) y solo un
 * pool pequeño de luces reales se reparte entre los más cercanos al jugador.
 */
export class Fluorescents {
  private fixtures: Fixture[] = [];
  private mesh: THREE.InstancedMesh | null = null;
  private readonly lights: THREE.PointLight[] = [];
  private assigned: number[] = [];
  private clock = 0;
  private readonly onColor = ON.clone();
  private sinceAssign = Infinity;
  /** El cierre: en qué orden se van apagando los tubos (de lejos a cerca). */
  private shutOrder: number[] | null = null;
  private halos: LampHalos | null = null;
  private readonly rng: Random;
  /** Tubo por defecto (el vagón); las estaciones usan la parte encendida de su lámpara del kit. */
  private readonly tubeGeometry = new THREE.BoxGeometry(1.2, 0.06, 0.12);
  private readonly tubeMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });

  constructor(
    private readonly parent: THREE.Object3D,
    seed: number,
    poolSize = 10,
    private readonly baseIntensity = 7,
  ) {
    this.rng = new Random(seed);
    for (let i = 0; i < poolSize; i++) {
      const light = new THREE.PointLight(0xdfffe0, 0, 14, 2);
      this.lights.push(light);
      parent.add(light);
    }
  }

  /**
   * Sustituye los fluorescentes (al cargar otra estación). `tint`: color de los tubos y de sus
   * luces (p. ej. rojo en un vagón con la luz roja). `glow`: forma de lo que brilla; no se libera.
   */
  setFixtures(
    positions: readonly { x: number; y: number; z: number }[],
    tint?: number,
    glow: THREE.BufferGeometry = this.tubeGeometry,
  ): void {
    this.clear();
    this.onColor.copy(ON);
    if (tint !== undefined) this.onColor.setHex(tint);
    for (const l of this.lights) l.color.setHex(tint ?? 0xdfffe0);
    this.fixtures = positions.map((p) => ({
      position: new THREE.Vector3(p.x, p.y, p.z),
      offUntil: 0,
      dead: false,
      pinned: false,
      shut: false,
      cut: false,
      lit: true,
    }));
    const mesh = new THREE.InstancedMesh(glow, this.tubeMaterial, this.fixtures.length);
    const m = new THREE.Matrix4();
    this.fixtures.forEach((f, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(f.position.x, f.position.y, f.position.z));
      mesh.setColorAt(i, this.onColor);
    });
    mesh.frustumCulled = false;
    this.parent.add(mesh);
    this.mesh = mesh;
    this.halos = createLampHalos(
      this.fixtures.map((f) => f.position),
      this.onColor,
    );
    this.parent.add(this.halos.points);
    bakedUniforms.uLampColor.value.copy(this.lights[0]?.color ?? ON);
    for (let i = 0; i < MAX_LAMPS; i++) setLamp(i, i < this.fixtures.length ? 1 : 0);
    this.sinceAssign = Infinity;
  }

  clear(): void {
    if (this.mesh) {
      this.parent.remove(this.mesh);
      this.mesh.dispose();
      this.mesh = null;
    }
    if (this.halos) {
      this.parent.remove(this.halos.points);
      this.halos.dispose();
      this.halos = null;
    }
    for (let i = 0; i < MAX_LAMPS; i++) setLamp(i, 0);
    this.fixtures = [];
    this.assigned = [];
    this.shutOrder = null;
    for (const l of this.lights) l.intensity = 0;
  }

  /** Apagón de zona: mata una fracción de tubos (p. ej. al pasar a la fase Deterioro). */
  killFraction(fraction: number): void {
    for (const f of this.fixtures) f.dead = f.pinned || this.rng.chance(fraction);
  }

  /** Estación sin corriente: solo aguanta encendida la fracción `lit` de los tubos. */
  cutMains(lit: number): void {
    for (const f of this.fixtures) f.cut = !this.rng.chance(lit);
  }

  /** Vuelve la corriente: los tubos arrancan cada uno a su tiempo, como los de verdad. */
  restoreMains(): void {
    for (const f of this.fixtures) {
      if (!f.cut) continue;
      f.cut = false;
      f.offUntil = this.clock + this.rng.range(0.2, 2.2);
    }
  }

  /** Apaga para siempre (hasta cambiar de estación) los tubos que cumplen `inside`. */
  pinDead(inside: (x: number, z: number, y: number) => boolean): void {
    for (const f of this.fixtures)
      if (inside(f.position.x, f.position.z, f.position.y)) {
        f.pinned = true;
        f.dead = true;
      }
  }

  /**
   * El cierre de la run: apaga para siempre la fracción `fraction` de los tubos, empezando por los
   * más lejanos a `focus` (el orden se decide la primera vez), así que la oscuridad se acerca.
   * Devuelve el tubo más cercano de los que acaba de apagar, para que se oiga; `null` si ninguno.
   */
  shut(fraction: number, focus: THREE.Vector3): THREE.Vector3 | null {
    this.shutOrder ??= this.fixtures
      .map((f, i) => ({ i, d: f.position.distanceTo(focus) * this.rng.range(0.85, 1.15) }))
      .sort((a, b) => b.d - a.d)
      .map((x) => x.i);
    const count = Math.round(this.shutOrder.length * fraction);
    let near: THREE.Vector3 | null = null;
    for (let k = 0; k < count; k++) {
      const f = this.fixtures[this.shutOrder[k] as number] as Fixture;
      if (f.shut) continue;
      f.shut = true;
      if (f.dead) continue;
      if (!near || f.position.distanceToSquared(focus) < near.distanceToSquared(focus))
        near = f.position;
    }
    return near;
  }

  /** El tubo más cercano a `p` (de los que cumplen `where`) y si está encendido. */
  nearest(
    p: THREE.Vector3,
    where: (position: THREE.Vector3) => boolean = () => true,
  ): { position: THREE.Vector3; lit: boolean } | null {
    let best: Fixture | null = null;
    let bestD = Infinity;
    for (const f of this.fixtures) {
      if (!where(f.position)) continue;
      const d = f.position.distanceToSquared(p);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best ? { position: best.position, lit: best.lit } : null;
  }

  restoreAll(): void {
    for (const f of this.fixtures) f.dead = f.pinned;
  }

  /** `focus`: posición del jugador, para repartir las luces reales entre los tubos más cercanos. */
  update(dt: number, ambient: AmbientParams, focus: THREE.Vector3): void {
    if (!this.mesh) return;
    this.clock += dt;
    this.sinceAssign += dt;

    let colorsChanged = false;
    this.fixtures.forEach((f, i) => {
      if (this.clock >= f.offUntil && this.rng.chance(ambient.flickerChance * dt)) {
        f.offUntil = this.clock + this.rng.range(0.04, 0.35);
      }
      const lit = !f.dead && !f.shut && !f.cut && this.clock >= f.offUntil;
      if (lit !== f.lit) {
        f.lit = lit;
        setLamp(i, lit ? 1 : 0);
        this.halos?.set(i, lit);
        this.mesh!.setColorAt(i, lit ? this.onColor : OFF);
        colorsChanged = true;
      }
    });
    if (colorsChanged && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    bakedUniforms.uLampPower.value = this.baseIntensity * ambient.light;
    this.halos?.setStrength(0.35 + 0.65 * ambient.light);

    if (this.sinceAssign >= REASSIGN_EVERY) {
      this.sinceAssign = 0;
      this.assigned = this.fixtures
        // El desnivel pesa: las luces reales se quedan en la planta del jugador
        .map((f, i) => ({
          i,
          d:
            (f.position.x - focus.x) ** 2 +
            (f.position.z - focus.z) ** 2 +
            (3 * (f.position.y - focus.y)) ** 2,
        }))
        .sort((a, b) => a.d - b.d)
        .slice(0, this.lights.length)
        .map((x) => x.i);
      this.assigned.forEach((fi, li) => {
        const p = (this.fixtures[fi] as Fixture).position;
        (this.lights[li] as THREE.PointLight).position.set(p.x, p.y - 0.3, p.z);
      });
    }
    this.lights.forEach((light, li) => {
      const fi = this.assigned[li];
      const f = fi === undefined ? undefined : this.fixtures[fi];
      light.intensity = f?.lit ? this.baseIntensity * ambient.light : 0;
    });
  }
}
