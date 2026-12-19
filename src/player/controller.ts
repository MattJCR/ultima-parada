import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { clamp, lerp } from '../core/math';
import type { Input } from './input';

/** Valores del GDD: caminar 2,2 m/s, correr 4 m/s con resistencia limitada, sin salto. */
export const PLAYER = {
  walkSpeed: 2.2,
  runSpeed: 4,
  crouchSpeed: 1.2,
  radius: 0.3,
  height: 1.7,
  crouchHeight: 1.1,
  eyeOffset: 0.12, // el ojo está un poco por debajo de la coronilla
  /** Segundos de carrera continua y de recuperación completa. */
  runSeconds: 6,
  recoverSeconds: 10,
  /** Cuántas veces más se aguanta corriendo tras beber o tras comer. */
  boostRun: { drink: 3, food: 2 },
  gravity: 9.8,
  fov: 72,
} as const;

export class PlayerController {
  readonly camera: THREE.PerspectiveCamera;
  /** Velocidad horizontal real del último paso (m/s). */
  speed = 0;
  /** 0..1 */
  stamina = 1;
  /**
   * Lo último que se ha tomado: se aguanta corriendo más (ver `PLAYER.boostRun`). No se acumula:
   * lo nuevo sustituye a lo anterior.
   */
  boost: keyof typeof PLAYER.boostRun | null = null;
  crouching = false;
  /** Se pone a true al correr; los sistemas de ruido (fase 2) lo leerán. */
  running = false;
  headBob = true;

  private yaw = 0;
  private pitch = 0;
  private eye = PLAYER.height - PLAYER.eyeOffset;
  private bobPhase = 0;
  private verticalVel = 0;
  private winded = false;
  /** Sentado: dónde quedan los ojos (la cápsula no se mueve). */
  private seat: THREE.Vector3 | null = null;
  /** Yaw de la salida del escondite; `null` si solo está sentado. */
  private shelter: number | null = null;

  private readonly body: RAPIER.RigidBody;
  /** Collider del jugador: la interacción lo excluye de sus rayos de visibilidad. */
  readonly collider: RAPIER.Collider;
  private readonly kcc: RAPIER.KinematicCharacterController;
  /** La cápsula está en su altura de agachado (puede seguir así sin la tecla si no cabe de pie). */
  private low = false;

  constructor(
    private readonly R: typeof RAPIER,
    private readonly world: RAPIER.World,
    private readonly input: Input,
    aspect: number,
    spawn: THREE.Vector3,
  ) {
    this.camera = new THREE.PerspectiveCamera(PLAYER.fov, aspect, 0.05, 60);

    const half = (PLAYER.height - 2 * PLAYER.radius) / 2;
    this.body = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(
        spawn.x,
        spawn.y + PLAYER.height / 2,
        spawn.z,
      ),
    );
    this.collider = world.createCollider(R.ColliderDesc.capsule(half, PLAYER.radius), this.body);

    this.kcc = world.createCharacterController(0.02);
    this.kcc.setSlideEnabled(true);
    this.kcc.enableAutostep(0.3, 0.1, false);
    this.kcc.enableSnapToGround(0.2);
    this.kcc.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(45));

    this.syncCamera();
  }

  get position(): THREE.Vector3 {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Teletransporta al jugador (reaparecer en el banco, cambiar de estación). Después hay que dar un
   * `world.step()` antes del siguiente `update()` para que el collider adopte la nueva posición.
   */
  teleport(p: THREE.Vector3, yaw = this.yaw): void {
    this.stand();
    const to = { x: p.x, y: p.y + PLAYER.height / 2, z: p.z };
    this.body.setTranslation(to, true);
    // Sin esto el siguiente `world.step()` devuelve el cuerpo a su traslación pendiente.
    this.body.setNextKinematicTranslation(to);
    this.yaw = yaw;
    this.pitch = 0;
    this.verticalVel = 0;
  }

  /**
   * Desplaza al jugador en el plano XZ sin tocar hacia dónde mira ni su velocidad (el pasillo que se
   * repite). Llamar antes de `update()`; el siguiente `world.step()` adopta la nueva posición.
   */
  shiftBy(dx: number, dz: number): void {
    const t = this.body.translation();
    const to = { x: t.x + dx, y: t.y, z: t.z + dz };
    this.body.setTranslation(to, true);
    this.body.setNextKinematicTranslation(to);
  }

  get sitting(): boolean {
    return this.seat !== null;
  }

  /** Sentarse mirando hacia `yaw`, con los ojos en `eyes`. Cualquier tecla de movimiento levanta. */
  sit(eyes: THREE.Vector3, yaw: number): void {
    this.seat = eyes.clone();
    this.shelter = null;
    this.yaw = yaw;
    this.pitch = 0;
  }

  /**
   * Meterse en un escondite: como sentarse, pero agachado no se sale y apenas se puede volver la
   * cabeza.
   */
  hide(eyes: THREE.Vector3, yaw: number): void {
    this.sit(eyes, yaw);
    this.shelter = yaw;
  }

  get hidden(): boolean {
    return this.seat !== null && this.shelter !== null;
  }

  stand(): void {
    this.seat = null;
    this.shelter = null;
  }

  /** Levantarse ya, sin esperar al siguiente `update`: la cámara vuelve a su sitio. */
  leave(): void {
    if (!this.seat) return;
    this.stand();
    this.syncCamera();
  }

  /** Una bebida o algo de comer: aliento entero y más aguante. */
  consume(kind: keyof typeof PLAYER.boostRun): void {
    this.stamina = 1;
    this.winded = false;
    this.boost = kind;
  }

  update(dt: number): void {
    const look = this.input.consumeLook(dt);
    this.yaw -= look.yaw;
    this.pitch = clamp(this.pitch - look.pitch, -1.45, 1.45);
    if (this.seat && this.shelter !== null) {
      this.yaw = this.shelter + clamp(this.yaw - this.shelter, -0.6, 0.6);
      this.pitch = clamp(this.pitch, -0.35, 0.35);
    }

    this.setLow(this.input.isDown('crouch') || (this.low && !this.fitsStanding()));
    this.crouching = this.low;

    const axis = this.input.moveAxis();
    if (this.seat) {
      if (Math.hypot(axis.x, axis.y) > 0.1 || (this.crouching && this.shelter === null))
        this.stand();
      else {
        // Quieto: se recupera el aliento, igual que de pie
        this.running = false;
        this.speed = 0;
        this.stamina = Math.min(1, this.stamina + dt / PLAYER.recoverSeconds);
        this.syncCamera();
        return;
      }
    }
    const wantsRun = this.input.isDown('run') && !this.crouching && axis.y > 0.1;
    if (this.winded && this.stamina > 0.3) this.winded = false;
    this.running = wantsRun && !this.winded && this.stamina > 0;
    if (this.running) {
      const seconds = PLAYER.runSeconds * (this.boost ? PLAYER.boostRun[this.boost] : 1);
      this.stamina = Math.max(0, this.stamina - dt / seconds);
      if (this.stamina === 0) this.winded = true;
    } else {
      this.stamina = Math.min(1, this.stamina + dt / PLAYER.recoverSeconds);
    }

    const target = this.crouching
      ? PLAYER.crouchSpeed
      : this.running
        ? PLAYER.runSpeed
        : PLAYER.walkSpeed;

    // Dirección en el plano XZ según el yaw
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const dx = axis.x * cos - axis.y * sin;
    const dz = -(axis.y * cos + axis.x * sin);
    const vx = dx * target;
    const vz = dz * target;

    // Sin salto: solo gravedad para pegarse al suelo
    // Gravedad solo en el aire. En el suelo, `snap-to-ground` ya mantiene al jugador pegado: empujar
    // hacia abajo cada frame hace que ~3 % de los frames no avancen (tirones al caminar; ver tests).
    this.verticalVel = this.kcc.computedGrounded() ? 0 : this.verticalVel - PLAYER.gravity * dt;

    this.kcc.computeColliderMovement(this.collider, {
      x: vx * dt,
      y: this.verticalVel * dt,
      z: vz * dt,
    });
    const m = this.kcc.computedMovement();
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    // Con dt = 0 (dos fotogramas con la misma marca) saldría 0/0 y el balanceo de cabeza quedaría
    // en NaN para siempre (`bobPhase` lo acumula)
    this.speed = dt > 0 ? Math.hypot(m.x, m.z) / dt : 0;

    // Altura de ojos suavizada al agacharse
    const eyeTarget = (this.crouching ? PLAYER.crouchHeight : PLAYER.height) - PLAYER.eyeOffset;
    this.eye = lerp(this.eye, eyeTarget, 1 - Math.exp(-12 * dt));

    this.bobPhase += this.speed * dt * 2.4;
    this.syncCamera();
  }

  /**
   * Cambia la altura de la cápsula sin mover los pies: el cuerpo se queda donde está (todo lo demás
   * lee de él la posición) y lo que baja es el collider respecto a él.
   */
  private setLow(low: boolean): void {
    if (low === this.low) return;
    this.low = low;
    const height = low ? PLAYER.crouchHeight : PLAYER.height;
    this.collider.setShape(new this.R.Capsule(height / 2 - PLAYER.radius, PLAYER.radius));
    this.collider.setTranslationWrtParent({ x: 0, y: (height - PLAYER.height) / 2, z: 0 });
  }

  /** ¿Hay hueco encima para ponerse de pie? Solo mira lo que sobresale de la cápsula agachada. */
  private fitsStanding(): boolean {
    // Un poco más estrecha que el jugador: las paredes que se rozan no son techo
    const radius = PLAYER.radius - 0.04;
    const bottom = PLAYER.crouchHeight - PLAYER.radius;
    const top = PLAYER.height - radius;
    const t = this.body.translation();
    const y = t.y - PLAYER.height / 2 + (bottom + top) / 2;
    return (
      this.world.intersectionWithShape(
        { x: t.x, y, z: t.z },
        { x: 0, y: 0, z: 0, w: 1 },
        new this.R.Capsule((top - bottom) / 2, radius),
        this.R.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        this.collider,
      ) === null
    );
  }

  private syncCamera(): void {
    const t = this.body.translation();
    const bob = this.headBob
      ? Math.sin(this.bobPhase * 2) * 0.025 * Math.min(1, this.speed / 2)
      : 0;
    const feetY = t.y - PLAYER.height / 2;
    // Al sentarse la vista baja hasta el asiento sin saltos
    if (this.seat) this.camera.position.lerp(this.seat, 0.12);
    else this.camera.position.set(t.x, feetY + this.eye + bob, t.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  /** Para sincronizar la cámara con la posición tras `world.step()`. */
  postPhysics(): void {
    this.syncCamera();
  }
}
