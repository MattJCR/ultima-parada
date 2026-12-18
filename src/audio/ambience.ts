import { Random } from '../core/prng';
import type { AudioEngine } from './engine';
import { ambientLayers, EventTimer, type Layer, type LayerGains } from './mix';
import { creak, drip, farClank } from './synth';

/**
 * Capas ambientales continuas, una por nivel (GDD): zumbido eléctrico (−1), eco de pasillos (−2),
 * goteo y agua (−3), metal que cruje (−4) y viento (−5). Todas existen a la vez con ganancia 0 y se
 * funden según el nivel y la tensión, así el cambio de nivel no corta.
 */

interface LayerNodes {
  gain: GainNode;
}

export class Ambience {
  private readonly layers = new Map<Layer, LayerNodes>();
  private readonly filter: BiquadFilterNode;
  private readonly sum: GainNode;
  private readonly timers: Record<'drip' | 'creak' | 'clank', EventTimer>;
  private gains: LayerGains = { hum: 0, echo: 0, water: 0, metal: 0, wind: 0 };
  private inCar = false;

  constructor(
    private readonly engine: AudioEngine,
    private readonly rng: Random,
  ) {
    const ctx = engine.ctx as AudioContext;
    this.sum = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 10000;
    this.sum.connect(this.filter);
    this.filter.connect(engine.ambience);

    this.layers.set('hum', this.hum());
    this.layers.set('echo', this.echo());
    this.layers.set('water', this.water());
    this.layers.set('metal', this.metal());
    this.layers.set('wind', this.wind());
    this.timers = {
      drip: new EventTimer(rng, 0.8, 4),
      creak: new EventTimer(rng, 6, 14),
      clank: new EventTimer(rng, 9, 22),
    };
  }

  private layerOut(): GainNode {
    const g = (this.engine.ctx as AudioContext).createGain();
    g.gain.value = 0;
    g.connect(this.sum);
    return g;
  }

  /** Ruido en bucle, con arranque distinto para que las capas no se correlacionen. */
  private noiseLoop(
    type: BiquadFilterType,
    freq: number,
    q: number,
    out: AudioNode,
  ): BiquadFilterNode {
    const ctx = this.engine.ctx as AudioContext;
    const src = ctx.createBufferSource();
    src.buffer = this.engine.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f);
    f.connect(out);
    src.start(0, this.rng.range(0, 1.5));
    return f;
  }

  private osc(type: OscillatorType, freq: number, gain: number, out: AudioNode): OscillatorNode {
    const ctx = this.engine.ctx as AudioContext;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    o.connect(g);
    g.connect(out);
    o.start();
    return o;
  }

  /** LFO lento que modula un parámetro: `depth` sumado alrededor de su valor. */
  private lfo(rate: number, depth: number, target: AudioParam): void {
    const ctx = this.engine.ctx as AudioContext;
    const o = ctx.createOscillator();
    o.frequency.value = rate;
    const g = ctx.createGain();
    g.gain.value = depth;
    o.connect(g);
    g.connect(target);
    o.start();
  }

  private hum(): LayerNodes {
    const gain = this.layerOut();
    this.osc('sine', 50, 0.06, gain);
    this.osc('sine', 100, 0.05, gain);
    this.osc('sine', 200, 0.02, gain);
    this.noiseLoop('bandpass', 1800, 6, this.scaled(0.03, gain));
    return { gain };
  }

  private echo(): LayerNodes {
    const gain = this.layerOut();
    const air = this.noiseLoop('lowpass', 200, 0.7, this.scaled(0.55, gain));
    this.lfo(0.11, 70, air.frequency);
    this.osc('sine', 45, 0.07, gain);
    return { gain };
  }

  private water(): LayerNodes {
    const gain = this.layerOut();
    const f = this.noiseLoop('bandpass', 700, 0.7, this.scaled(0.16, gain));
    this.lfo(0.23, 240, f.frequency);
    this.noiseLoop('lowpass', 150, 0.6, this.scaled(0.3, gain));
    return { gain };
  }

  private metal(): LayerNodes {
    const gain = this.layerOut();
    this.noiseLoop('lowpass', 110, 0.8, this.scaled(0.8, gain));
    this.osc('triangle', 34, 0.08, gain);
    return { gain };
  }

  private wind(): LayerNodes {
    const gain = this.layerOut();
    const f = this.noiseLoop('bandpass', 380, 0.9, this.scaled(0.55, gain));
    this.lfo(0.06, 200, f.frequency);
    const mod = this.scaled(1, gain);
    this.lfo(0.04, 0.25, mod.gain);
    return { gain };
  }

  private scaled(level: number, out: AudioNode): GainNode {
    const g = (this.engine.ctx as AudioContext).createGain();
    g.gain.value = level;
    g.connect(out);
    return g;
  }

  /** Dentro de un vagón el ambiente de la estación llega apagado y más flojo. */
  setCar(inCar: boolean): void {
    if (inCar === this.inCar) return;
    this.inCar = inCar;
    const t = (this.engine.ctx as AudioContext).currentTime;
    this.filter.frequency.setTargetAtTime(inCar ? 650 : 10000, t, 0.3);
    this.sum.gain.setTargetAtTime(inCar ? 0.5 : 1, t, 0.3);
  }

  /** `level` 1–5; `tension` 0–1. Reparte las ganancias y dispara los sucesos puntuales de cada capa. */
  update(dt: number, level: number, tension: number): void {
    const ctx = this.engine.ctx as AudioContext;
    this.gains = ambientLayers(level, tension);
    const vol = this.engine.settings.hum;
    for (const [name, nodes] of this.layers)
      nodes.gain.gain.setTargetAtTime(this.gains[name] * vol, ctx.currentTime, 0.8);

    const rate = (g: number): number => (g > 0.05 ? g : 0);
    const bus = this.engine.ambience;
    for (let i = 0; i < this.timers.drip.tick(dt, rate(this.gains.water)); i++) {
      const v = this.engine.voice(this.rng, this.gains.water * vol, bus, this.rng.range(0, 0.1));
      if (v) drip(v);
    }
    for (let i = 0; i < this.timers.creak.tick(dt, rate(this.gains.metal)); i++) {
      const v = this.engine.voice(this.rng, this.gains.metal * vol, bus);
      if (v) creak(v);
    }
    for (let i = 0; i < this.timers.clank.tick(dt, rate(this.gains.echo)); i++) {
      const v = this.engine.voice(this.rng, this.gains.echo * vol, bus);
      if (v) farClank(v);
    }
  }
}
