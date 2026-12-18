import { MACHINE_HUM } from '../src/audio/machines';
import { KIT_PIECES } from '../src/world/kitSpec';
import { DOOR_CHIMES } from '../src/audio/synth';
import { STYLE_IDS } from '../src/gen/styles';
import { RUN_DURATION, TRAINS } from '../src/core/tension';
import { MINIGAME_KINDS } from '../src/gen/minigames';
import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/prng';
import {
  ANOMALY_AUDIO,
  AnomalyCue,
  CAR_MIX,
  PUZZLE_SOUNDS,
  SHADOW_CUE_SOUNDS,
} from '../src/audio/mix';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry } from '../src/world/stationGeometry';
import {
  ambientLayers,
  clockTonesCrossed,
  droneOnPhase,
  EventTimer,
  gaitOf,
  LEVEL_LAYER,
  reverbFor,
  soundForInteraction,
  StepCounter,
  surfaceFor,
  STRIDE,
  type Layer,
} from '../src/audio/mix';
import { SOUND_NAMES, SOUND_SECONDS } from '../src/audio/synth';

describe('capas ambientales por nivel', () => {
  it('cada nivel tiene su capa dominante (GDD): zumbido, eco, agua, metal, viento', () => {
    expect(Object.values(LEVEL_LAYER)).toEqual(['hum', 'echo', 'water', 'metal', 'wind']);
    for (let level = 1; level <= 5; level++) {
      const g = ambientLayers(level, 0.5);
      const own = LEVEL_LAYER[level] as Layer;
      for (const [layer, gain] of Object.entries(g)) {
        if (layer !== own && layer !== LEVEL_LAYER[level - 1]) expect(gain).toBe(0);
      }
      const below = LEVEL_LAYER[level - 1];
      if (below) expect(g[own]).toBeGreaterThan(g[below]);
      expect(g[own]).toBeGreaterThan(0);
    }
  });

  it('la capa del nivel anterior queda de fondo, más baja que la propia', () => {
    const g = ambientLayers(3, 0.5);
    expect(g.echo).toBeGreaterThan(0);
    expect(g.echo).toBeLessThan(g.water);
  });

  it('sube con la tensión y todo está en [0, 1]', () => {
    for (let level = 1; level <= 5; level++) {
      const lo = ambientLayers(level, 0);
      const hi = ambientLayers(level, 1);
      const own = LEVEL_LAYER[level] as Layer;
      expect(hi[own]).toBeGreaterThan(lo[own]);
      for (const x of [...Object.values(lo), ...Object.values(hi)]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
      }
    }
  });

  it('el −5 es casi silencio: su capa suena menos que la de cualquier otro nivel', () => {
    const wind = ambientLayers(5, 1).wind;
    for (let level = 1; level <= 4; level++) {
      const own = LEVEL_LAYER[level] as Layer;
      expect(ambientLayers(level, 1)[own]).toBeGreaterThan(wind);
    }
  });

  it('tolera niveles y tensiones fuera de rango', () => {
    expect(ambientLayers(0, -1).hum).toBeGreaterThan(0);
    expect(ambientLayers(9, 4).wind).toBeGreaterThan(0);
  });
});

describe('reverb y superficies', () => {
  it('un tipo de reverb por zona', () => {
    expect(reverbFor('platform')).toBe('hall');
    expect(reverbFor('hall')).toBe('hall');
    expect(reverbFor('corridor')).toBe('corridor');
    expect(reverbFor('room')).toBe('small');
    expect(reverbFor('car')).toBe('car');
    expect(reverbFor(null)).toBe('small');
  });

  it('pasos: metal en el vagón, escaleras y nivel −4; mojado en el −3', () => {
    expect(surfaceFor(1, 'platform')).toBe('tile');
    expect(surfaceFor(1, 'car')).toBe('lino');
    expect(surfaceFor(2, 'vertical')).toBe('metal');
    expect(surfaceFor(3, 'corridor')).toBe('wet');
    expect(surfaceFor(4, 'hall')).toBe('concrete');
    expect(surfaceFor(1, 'room', 'floor:wood')).toBe('wood');
    expect(surfaceFor(2, 'room', 'floor:metal')).toBe('metal');
    expect(surfaceFor(1, 'platform', 'pit')).toBe('gravel');
    expect(surfaceFor(3, 'room', 'floor:tile')).toBe('tile');
    expect(surfaceFor(4, 'platform', 'rubber')).toBe('rubber');
  });
});

describe('pasos', () => {
  it('parado no suena; la cuenta depende de la distancia, no del tiempo', () => {
    const c = new StepCounter();
    expect(c.advance(0, 'walk')).toEqual([]);
    const total = Array.from({ length: 100 }, () => c.advance(0.2, 'walk').length).reduce(
      (a, b) => a + b,
      0,
    );
    expect(total).toBe(Math.floor(20 / STRIDE.walk));
  });

  it('correr da más pasos por segundo que caminar; agachado, menos y más flojos', () => {
    const perSecond = (gait: 'walk' | 'run' | 'crouch', speed: number): number => {
      const c = new StepCounter();
      let n = 0;
      for (let i = 0; i < 600; i++) n += c.advance(speed / 60, gait).length;
      return n / 10;
    };
    expect(perSecond('run', 4.5)).toBeGreaterThan(perSecond('walk', 2.2));
    expect(perSecond('crouch', 1.2)).toBeLessThan(perSecond('walk', 2.2));
    const vol = (gait: 'walk' | 'run' | 'crouch') => new StepCounter().advance(2, gait)[0]!.volume;
    expect(vol('run')).toBeGreaterThan(vol('walk'));
    expect(vol('walk')).toBeGreaterThan(vol('crouch'));
  });

  it('alterna el pie y gaitOf prioriza agacharse', () => {
    const feet = new StepCounter().advance(5.5, 'walk').map((s) => s.foot);
    expect(feet.slice(0, 4)).toEqual([1, 0, 1, 0]);
    expect(gaitOf(true, true)).toBe('crouch');
    expect(gaitOf(true, false)).toBe('run');
    expect(gaitOf(false, false)).toBe('walk');
  });
});

describe('reloj y drones', () => {
  it('toca un tono al empezar las fases 1, 2 y 3, y ninguno más', () => {
    const [one, two, three, last] = TRAINS.phaseStarts.slice(1);
    expect(clockTonesCrossed(one! - 0.1, one! + 0.1)).toBe(1);
    expect(clockTonesCrossed(two! - 1, two! + 1)).toBe(2);
    expect(clockTonesCrossed(three! - 1, three! + 1)).toBe(3);
    expect(clockTonesCrossed(last! - 1, last! + 1)).toBe(0);
    expect(clockTonesCrossed(100, 200)).toBe(0);
  });

  it('no toca al retroceder el reloj (depuración) ni sin avanzar', () => {
    expect(clockTonesCrossed(301, 299)).toBe(0);
    expect(clockTonesCrossed(300, 300)).toBe(0);
  });

  it('en una run normal suena exactamente 3 veces', () => {
    let n = 0;
    for (let t = 0; t < RUN_DURATION; t += 1 / 60) if (clockTonesCrossed(t, t + 1 / 60)) n++;
    expect(n).toBe(3);
  });

  it('los drones entran en las fases 2, 3 y 4 (no es música continua)', () => {
    expect([0, 1, 2, 3, 4].filter(droneOnPhase)).toEqual([2, 3, 4]);
  });
});

describe('temporizador de sucesos', () => {
  const run = (seed: number, rate: number): number[] => {
    const t = new EventTimer(new Random(seed), 1, 3);
    const times: number[] = [];
    for (let i = 0; i < 6000; i++) if (t.tick(1 / 60, rate)) times.push(i / 60);
    return times;
  };

  it('es determinista y respeta el intervalo', () => {
    expect(run(5, 1)).toEqual(run(5, 1));
    const times = run(5, 1);
    expect(times.length).toBeGreaterThan(30);
    for (let i = 1; i < times.length; i++) {
      const gap = (times[i] as number) - (times[i - 1] as number);
      expect(gap).toBeGreaterThanOrEqual(1 - 0.05);
      expect(gap).toBeLessThanOrEqual(3 + 0.05);
    }
  });

  it('con ritmo 0 no dispara y con ritmo doble dispara el doble', () => {
    expect(run(5, 0)).toEqual([]);
    expect(run(5, 2).length).toBeGreaterThan(run(5, 1).length * 1.6);
  });
});

describe('sonido de las interacciones', () => {
  it('cada tipo de objeto del juego tiene su sonido', () => {
    expect(soundForInteraction('key:card_blue', false)).toBe('pickup');
    expect(soundForInteraction('key:lever_l2', false)).toBe('lever');
    expect(soundForInteraction('fuse:3', false)).toBe('pickup');
    expect(soundForInteraction('crank:2', false)).toBe('crank');
    expect(soundForInteraction('descend:s1_0>s2_0', false)).toBe('descend');
    expect(soundForInteraction('exit:s5_2', false)).toBe('lever');
  });

  it('cerrado suena a negativa; las puertas del tren no suenan aquí', () => {
    expect(soundForInteraction('descend:s1_0>s2_0', true)).toBe('deny');
    expect(soundForInteraction('key:card_blue', true)).toBe('deny');
    expect(soundForInteraction('board:s1_0/l1-1:0', false)).toBeNull();
    expect(soundForInteraction('exit:1', false)).toBeNull();
  });
});

describe('catálogo de sonidos', () => {
  it('cada sonido tiene su duración de render', () => {
    for (const n of SOUND_NAMES) expect(SOUND_SECONDS[n]).toBeGreaterThan(0);
    expect(new Set(SOUND_NAMES).size).toBe(SOUND_NAMES.length);
  });
});

describe('zona bajo el jugador (areaAt)', () => {
  it('el spawn está dentro de la estación y cada tipo de zona aparece; fuera es null', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
        const here = geo.areaAt(geo.spawn.x, geo.spawn.z, geo.spawn.y);
        expect(here).not.toBeNull();
        seen.add(here as string);
        for (const stop of geo.trainStops) {
          // el centro del foso es del andén
          expect(geo.areaAt(stop.position.x, stop.position.z)).toBe('platform');
          seen.add('platform');
        }
        expect(geo.areaAt(geo.bounds.minX - 50, geo.bounds.minZ - 50)).toBeNull();
      }
    }
    expect(seen.has('hall')).toBe(true);
    expect(seen.has('platform')).toBe(true);
  });
});

describe('ruido del vagón', () => {
  it('el nivel del interior del tren queda moderado (retumbo + motor a toda marcha por debajo de 0,5)', () => {
    expect(CAR_MIX.rumbleBase + CAR_MIX.rumbleMotion).toBeLessThan(0.3);
    expect(CAR_MIX.motorBase + CAR_MIX.motorMotion).toBeLessThan(0.3);
    expect(CAR_MIX.eventVolume).toBeLessThanOrEqual(0.6);
  });
});

describe('sonido de las anomalías de mundo', () => {
  const run = (cue: AnomalyCue, seconds: number, distance: number, dt = 0.1): number[] => {
    const at: number[] = [];
    for (let t = dt; t <= seconds; t += dt) if (cue.tick(dt, distance)) at.push(t);
    return at;
  };

  it('no suena lejos; cerca suena pronto (first) y luego repite (every)', () => {
    const cfg = ANOMALY_AUDIO.door;
    const cue = new AnomalyCue(new Random(5), cfg);
    expect(run(cue, 200, cfg.range + 1)).toEqual([]);
    const near = run(cue, 200, 3);
    expect(near.length).toBeGreaterThan(2);
    expect(near[0]).toBeGreaterThanOrEqual(cfg.first[0] - 0.2);
    expect(near[0]).toBeLessThanOrEqual(cfg.first[1] + 0.2);
    for (let i = 1; i < near.length; i++) {
      const gap = near[i]! - near[i - 1]!;
      expect(gap).toBeGreaterThanOrEqual(cfg.every[0] - 0.2);
      expect(gap).toBeLessThanOrEqual(cfg.every[1] + 0.2);
    }
  });

  it('al alejarse y volver se rearma: suena enseguida otra vez, y es determinista', () => {
    const cfg = ANOMALY_AUDIO.writing;
    const a = new AnomalyCue(new Random(9), cfg);
    const b = new AnomalyCue(new Random(9), cfg);
    const ra = [...run(a, 20, 2), ...run(a, 60, 50), ...run(a, 20, 2)];
    const rb = [...run(b, 20, 2), ...run(b, 60, 50), ...run(b, 20, 2)];
    expect(ra).toEqual(rb);
    expect(run(a, 5, 50)).toEqual([]);
    expect(run(a, cfg.first[1] + 0.5, 2).length).toBe(1);
  });

  it('el catálogo incluye los sonidos de las anomalías con duración', () => {
    for (const n of ['knock', 'handle', 'whisper', 'power-down', 'rewind'] as const) {
      expect(SOUND_NAMES).toContain(n);
      expect(SOUND_SECONDS[n]).toBeGreaterThan(0);
    }
  });
});

describe('sonidos de la Sombra y de los minipuzles', () => {
  it('cada gesto de la figura tiene sonido del catálogo', () => {
    for (const { sounds, volume } of Object.values(SHADOW_CUE_SOUNDS)) {
      expect(sounds.length).toBeGreaterThan(0);
      expect(volume).toBeGreaterThan(0);
      for (const n of sounds) expect(SOUND_SECONDS[n]).toBeGreaterThan(0);
    }
  });

  it('cada minipuzle suena distinto', () => {
    const sounds = MINIGAME_KINDS.map((k) => PUZZLE_SOUNDS[k]);
    expect(new Set(sounds).size).toBe(MINIGAME_KINDS.length);
    for (const n of sounds) expect(SOUND_NAMES).toContain(n);
  });
});

describe('timbres de puertas por estilo', () => {
  it('cada estilo tiene el suyo, grave y corto', () => {
    const seen = new Set<string>();
    for (const id of STYLE_IDS) {
      for (const notes of [DOOR_CHIMES[id].open, DOOR_CHIMES[id].close]) {
        expect(notes.length).toBeGreaterThan(0);
        for (const [at, freq, dur, , gain] of notes) {
          expect(at + dur, id).toBeLessThanOrEqual(3);
          expect(freq, id).toBeLessThanOrEqual(1800); // solo los parciales de la campana suben
          expect(gain, id).toBeLessThanOrEqual(0.35);
        }
      }
      seen.add(JSON.stringify(DOOR_CHIMES[id]));
    }
    expect(seen.size).toBe(STYLE_IDS.length);
  });
});

describe('zumbido de las máquinas', () => {
  it('cada aparato es una pieza del kit y suena flojo y grave', () => {
    for (const [piece, spec] of Object.entries(MACHINE_HUM)) {
      expect(KIT_PIECES, piece).toContain(piece);
      expect(spec.gain, piece).toBeLessThanOrEqual(0.08);
      expect(spec.tones.length, piece).toBeGreaterThan(0);
      for (const [, freq] of spec.tones) expect(freq, piece).toBeLessThanOrEqual(400);
    }
  });
});
