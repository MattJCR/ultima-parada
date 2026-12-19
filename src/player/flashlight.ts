import * as THREE from 'three';
import { Random } from '../core/prng';
import { FLASHLIGHT } from '../core/tension';

/** GDD: unos 6 minutos de uso continuo por batería. */
export const BATTERY_SECONDS = 360;
/** Carga que devuelve una pila (fracción de la batería). */
export const BATTERY_RECHARGE = 0.7;

/**
 * Potencia y caída del haz. Con caída cuadrática (1/r²) a 1,5 m llegaban ~18× más luz que a 10 m
 * y el suelo se quemaba a blanco al mirar un objeto de cerca; con caída lineal la diferencia es
 * ~7× y el haz sigue alcanzando el fondo del pasillo.
 */
const BEAM_INTENSITY = 5;
const BEAM_DECAY = 1;

/**
 * Linterna: foco con atenuación fuerte pegado a la cámara. Con la tensión alta, o desde la fase
 * «Colapso», sufre tirones y algún corte largo (`FLASHLIGHT`). El estado de batería es parte de la run (se reinicia en cada run).
 */
export class Flashlight {
  readonly light: THREE.SpotLight;
  on = true;
  /** 0..1 */
  battery = 1;
  /** Se apagó sola por quedarse sin pila: al ponerle una vuelve a encenderse. */
  private spent = false;
  private flickerUntil = 0;
  private deadUntil = 0;
  private clock = 0;
  private readonly rng: Random;

  constructor(camera: THREE.Camera, seed: number) {
    this.rng = new Random(seed);
    this.light = new THREE.SpotLight(
      0xfff0d0,
      BEAM_INTENSITY,
      18,
      THREE.MathUtils.degToRad(28),
      0.45,
      BEAM_DECAY,
    );
    // En la mano, algo a la derecha y por debajo de los ojos: así se ven las sombras que arroja
    this.light.position.set(0.24, -0.22, 0.05);
    this.light.target.position.set(0, 0, -6);
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(768, 768);
    this.light.shadow.camera.near = 0.15;
    this.light.shadow.camera.far = 18;
    this.light.shadow.bias = -0.0015;
    this.light.shadow.normalBias = 0.035;
    camera.add(this.light);
    camera.add(this.light.target);
  }

  toggle(): void {
    if (this.battery <= 0) return;
    this.on = !this.on;
    this.spent = false; // la pulsación manda
  }

  /** Un par de titubeos (algo anda cerca). */
  stutter(seconds: number): void {
    this.flickerUntil = Math.max(this.flickerUntil, this.clock + seconds);
  }

  /** Cambia la batería (consumible). */
  recharge(amount = 1): void {
    this.battery = Math.min(1, this.battery + amount);
    if (this.spent && this.battery > 0) {
      this.spent = false;
      this.on = true;
    }
  }

  /**
   * `true` en el instante en que empieza un corte largo (para que se oiga). `drain`: ¿gasta pila?
   * (no en el vagón: ese tiempo tampoco cuenta para el reloj de la run).
   */
  update(dt: number, tension: number, phase = 0, drain = true): boolean {
    this.clock += dt;
    if (this.on && drain) this.battery = Math.max(0, this.battery - dt / BATTERY_SECONDS);
    if (this.battery === 0 && this.on) {
      this.on = false;
      this.spent = true;
    }

    const byTension = tension >= FLASHLIGHT.unstableTension ? tension - 0.5 : 0;
    const stutter = Math.max(byTension, FLASHLIGHT.stutter[phase] ?? 0);
    if (this.on && this.clock > this.flickerUntil && this.rng.chance(dt * stutter)) {
      this.flickerUntil = this.clock + this.rng.range(0.05, 0.25);
    }
    let dropped = false;
    const dropout = FLASHLIGHT.dropout[phase] ?? 0;
    if (this.on && this.clock > this.deadUntil && this.rng.chance(dt * dropout)) {
      this.deadUntil = this.clock + this.rng.range(...FLASHLIGHT.dropoutSeconds);
      dropped = true;
    }
    // A media caída da un destello, como si fuera a volver
    const left = this.deadUntil - this.clock;
    const dead = left > 0 && !(left > 0.35 && left < 0.42);
    const flickering = this.clock < this.flickerUntil || dead;
    // Con poca batería la luz se debilita antes de apagarse.
    const power = this.battery < 0.1 ? this.battery * 10 : 1;
    this.light.intensity = this.on && !flickering ? BEAM_INTENSITY * power : 0;
    return dropped;
  }
}
