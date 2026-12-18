import { runSeed } from './prng';
import { newSave, loadSave, writeSave } from './save';
import { RUN_DURATION, computeTension } from './tension';
import { generateWorld } from '../gen/world';
import type { Network, RunState, SaveData } from '../gen/types';

/**
 * Gestiona la partida y el reloj de la run (`RUN_DURATION`). El resto del juego lee `run`/`tension`.
 */
export class RunManager {
  save: SaveData;
  /** Grafo de la red: se fija con `worldSeed` y no cambia entre runs. */
  readonly network: Network;
  run: RunState;
  /** Nivel de profundidad actual 1..5 (-1 a -5). */
  level = 1;
  /** Se dispara cuando el reloj llega al final de la run. */
  onRunEnd?: () => void;

  /**
   * `storage`: dónde se guarda la partida (por defecto `localStorage`; en Node, que no lo tiene,
   * no se guarda nada salvo que se pase uno).
   */
  constructor(
    worldSeedOverride?: number,
    private readonly storage: Storage | undefined = globalThis.localStorage,
  ) {
    const existing =
      worldSeedOverride === undefined && this.storage ? loadSave(this.storage) : null;
    this.save = existing ?? newSave(worldSeedOverride ?? Date.now() >>> 0);
    this.network = generateWorld(this.save.worldSeed).network;
    this.run = this.makeRun();
  }

  private makeRun(): RunState {
    const runNumber = this.save.runNumber + 1;
    return {
      runNumber,
      runSeed: runSeed(this.save.worldSeed, runNumber),
      elapsed: 0,
      inventory: [],
      collected: [],
      puzzleState: {},
      solved: [],
    };
  }

  get tension(): number {
    return computeTension(this.run.elapsed, this.level);
  }

  private readonly pauses = new Set<string>();

  /** ¿Está parado el reloj de la run? */
  get paused(): boolean {
    return this.pauses.size > 0;
  }

  /**
   * Para el reloj de la run (y con él la tensión: luz, niebla, parpadeos…) por un motivo concreto.
   * Varios motivos pueden solaparse; el reloj sigue parado hasta que se levanten todos.
   * Motivo previsto: `'train'` — los 20–60 s de viaje en tren NO cuentan para el tiempo de la run.
   * (Inventario y diario no pausan, según el GDD.)
   */
  pause(reason: string): void {
    this.pauses.add(reason);
  }

  resume(reason: string): void {
    this.pauses.delete(reason);
  }

  /** Paso del reloj. Parado mientras haya algún motivo de pausa. */
  tick(dt: number): void {
    if (this.paused) return;
    this.run.elapsed += dt;
    if (this.run.elapsed >= RUN_DURATION) this.endRun();
  }

  /** Salta el reloj (solo modo depuración). */
  scrub(seconds: number): void {
    this.run.elapsed = Math.min(RUN_DURATION - 0.01, Math.max(0, this.run.elapsed + seconds));
  }

  endRun(): void {
    this.pauses.clear(); // una run nueva siempre empieza con el reloj en marcha
    this.save.runNumber = this.run.runNumber;
    this.save.stats.seconds += this.run.elapsed;
    if (this.storage) writeSave(this.save, this.storage);
    this.run = this.makeRun();
    this.level = 1;
    this.onRunEnd?.();
  }
}
