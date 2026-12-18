import { NOISE } from '../core/tension';

/**
 * Ruidos que hace el jugador, con hasta dónde se oyen (preparación para la fase 2: el Revisor y los
 * Pasajeros los escucharán; hoy nadie). Sin dependencias: quien quiera oír se apunta con `listen`.
 */
export type NoiseKind = keyof typeof NOISE.radius;

export interface Noise {
  kind: NoiseKind;
  x: number;
  y: number;
  z: number;
  /** Hasta dónde se oye (m). */
  radius: number;
}

export class NoiseBus {
  private readonly listeners: ((n: Noise) => void)[] = [];
  private stride = 0;
  /** El último, para la depuración. */
  last: Noise | null = null;

  listen(fn: (n: Noise) => void): () => void {
    this.listeners.push(fn);
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  emit(kind: NoiseKind, at: { x: number; y: number; z: number }): void {
    const noise = { kind, x: at.x, y: at.y, z: at.z, radius: NOISE.radius[kind] };
    this.last = noise;
    for (const fn of this.listeners) fn(noise);
  }

  /** Cada fotograma: los pasos suenan cada `NOISE.stride` m; agachado, no suenan. */
  steps(
    dt: number,
    player: { speed: number; running: boolean; crouching: boolean },
    at: { x: number; y: number; z: number },
  ): void {
    if (player.crouching || player.speed < 0.3) {
      this.stride = 0;
      return;
    }
    this.stride += player.speed * dt;
    if (this.stride < NOISE.stride) return;
    this.stride -= NOISE.stride;
    this.emit(player.running ? 'run' : 'walk', at);
  }
}
