import type { AmbientParams } from '../core/tension';

interface LevelStation {
  id: string;
  level: number;
}

/**
 * A qué estación lleva la tecla de un nivel: a la primera de ese nivel y, si ya se está en una de
 * él, a la siguiente (da la vuelta). `null` si el nivel no tiene estaciones.
 */
export function nextAtLevel(
  stations: readonly LevelStation[],
  level: number,
  currentId: string | null,
): string | null {
  const ids = stations.filter((s) => s.level === level).map((s) => s.id);
  if (!ids.length) return null;
  return ids[(ids.indexOf(currentId ?? '') + 1) % ids.length]!;
}

/** Una línea por nivel con sus estaciones; la actual, entre corchetes. */
export function levelLines(stations: readonly LevelStation[], currentId: string | null): string[] {
  return [1, 2, 3, 4, 5].map((level) => {
    const ids = stations
      .filter((s) => s.level === level)
      .map((s) => (s.id === currentId ? `[${s.id}]` : s.id));
    return `-${level}  ${ids.join('  ')}`;
  });
}

/** Modo depuración (F1): semilla, tensión, reloj, FPS. */
export class DebugOverlay {
  visible = false;
  private readonly el: HTMLPreElement;
  private frames = 0;
  private acc = 0;
  private fps = 0;

  constructor() {
    this.el = document.createElement('pre');
    Object.assign(this.el.style, {
      position: 'fixed',
      top: '8px',
      left: '8px',
      margin: '0',
      padding: '6px 8px',
      font: '12px/1.4 monospace',
      color: '#9f9',
      background: 'rgba(0,0,0,0.6)',
      pointerEvents: 'none',
      display: 'none',
      whiteSpace: 'pre',
    });
    document.body.appendChild(this.el);
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.style.display = this.visible ? 'block' : 'none';
  }

  update(
    dt: number,
    info: {
      worldSeed: number;
      runSeed: number;
      runNumber: number;
      elapsed: number;
      level: number;
      tension: number;
      ambient: AmbientParams;
      battery: number;
      stamina: number;
      speed: number;
      internal: string;
      station: string;
      clockPaused: boolean;
      /** Líneas extra (trenes, viaje…). */
      extra?: string[];
    },
  ): void {
    this.frames++;
    this.acc += dt;
    if (this.acc >= 0.5) {
      this.fps = Math.round(this.frames / this.acc);
      this.frames = 0;
      this.acc = 0;
    }
    if (!this.visible) return;
    const mm = Math.floor(info.elapsed / 60);
    const ss = Math.floor(info.elapsed % 60)
      .toString()
      .padStart(2, '0');
    this.el.textContent = [
      `FPS ${this.fps}   interno ${info.internal}`,
      `worldSeed ${info.worldSeed}   runSeed ${info.runSeed}   run #${info.runNumber}`,
      `reloj ${mm}:${ss}${info.clockPaused ? ' (parado)' : ''}   nivel -${info.level}   ${info.station}`,
      `tensión ${info.tension.toFixed(2)}   niebla ${info.ambient.fogDistance.toFixed(1)} m   luz ${(info.ambient.light * 100).toFixed(0)} %`,
      `batería ${(info.battery * 100).toFixed(0)} %   resistencia ${(info.stamina * 100).toFixed(0)} %   vel ${info.speed.toFixed(1)} m/s`,
      '',
      '1-5  ir a ese nivel (repetir: otra estación)     0  donde despiertas',
      '[ / ]  reloj ∓30 s',
      'J jitter  K afín  N mipmaps  L dithering  B brillo mínimo',
      'G grafo de la red   V layout de estación (, .)   T ir a esa estación   U todas las llaves',
      ...(info.extra?.length ? ['', ...info.extra] : []),
    ].join('\n');
  }
}
