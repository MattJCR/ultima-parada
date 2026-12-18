/**
 * Las radios encendidas: cuándo sale cada emisión. Sin sonido ni gráficos. Una radio habla cuando
 * hay alguien cerca; apagada a mano, abajo se vuelve a encender sola.
 */
import type { Random } from '../core/prng';
import { RADIOS } from '../core/tension';
import { BROADCASTS, type Broadcast } from '../gen/radio';

export class RadioSim {
  on = true;
  /** Para la siguiente emisión. */
  private next: number;
  /** Para volver a encenderse, si se apagó a mano. */
  private back = 0;
  /** Las que quedan por salir: no se repiten hasta que han salido todas. */
  private bag: Broadcast[] = [];

  constructor(
    private readonly level: number,
    private readonly rng: Random,
  ) {
    this.next = rng.range(...RADIOS.first);
  }

  /** Encender o apagar a mano. */
  toggle(): void {
    this.on = !this.on;
    this.back = this.on ? 0 : this.rng.range(...RADIOS.offFor);
    this.next = this.rng.range(...RADIOS.first);
  }

  private pick(): Broadcast {
    if (!this.bag.length)
      this.bag = this.rng.shuffle(BROADCASTS.filter((b) => b.from <= this.level));
    return this.bag.pop()!;
  }

  /**
   * `distance`: a cuánto está el jugador (m, en su planta). Devuelve la emisión que empieza ahora,
   * `'on'` si se enciende sola, o `null`.
   */
  update(dt: number, distance: number): Broadcast | 'on' | null {
    if (!this.on) {
      if (this.level < RADIOS.restartLevel) return null;
      this.back -= dt;
      // No con el jugador encima: se enciende cuando ya se ha ido
      if (this.back > 0 || distance < RADIOS.restartAway) return null;
      this.on = true;
      this.next = 1;
      return 'on';
    }
    if (distance > RADIOS.hearing) return null;
    this.next -= dt;
    if (this.next > 0) return null;
    this.next = this.rng.range(...RADIOS.every);
    return this.pick();
  }
}
