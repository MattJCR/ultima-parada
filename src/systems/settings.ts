import {
  ACTIONS,
  copyBindings,
  defaultBindings,
  isReserved,
  type Bindings,
} from '../core/bindings';
import { defaultAudio } from '../audio/engine';
import { AVAILABLE_LANGS, detectLang, isAvailable, type Lang } from '../i18n';
import { defaultGraphics } from '../render/PsxRenderer';

/**
 * Ajustes del jugador (GDD, «Menús»: gráficos, audio, controles y accesibilidad). Se guardan
 * aparte de la partida: empezar una nueva no los toca. Lo que venga roto o fuera de rango del
 * almacenamiento vuelve a su valor por defecto, campo a campo.
 */

/** Alturas de la resolución interna que se ofrecen («escala de píxel»). */
export const PIXEL_HEIGHTS = [240, 360, 480] as const;

export const RANGES = {
  volume: { min: 0, max: 1, step: 0.1 },
  mouseSensitivity: { min: 0.2, max: 3, step: 0.2 },
  minBrightness: { min: 0, max: 0.2, step: 0.02 },
  shadowStatic: { min: 0, max: 1, step: 0.1 },
} as const;

export interface Settings {
  /** Idioma del juego: por defecto, el del navegador si hay catálogo (si no, español). */
  language: Lang;
  video: {
    internalHeight: number;
    jitter: boolean;
    affine: boolean;
    mipmaps: boolean;
    dithering: boolean;
  };
  audio: { master: number; hum: number; distantTrain: number };
  controls: { mouseSensitivity: number; invertY: boolean; bindings: Bindings };
  access: {
    minBrightness: number;
    headBob: boolean;
    /** Cuánto distorsiona la imagen mirar a la Sombra (0..1). No cambia lo que hace. */
    shadowStatic: number;
  };
}

const KEY = 'ultima-parada:settings';

export function defaultSettings(): Settings {
  const g = defaultGraphics;
  return {
    language: detectLang(AVAILABLE_LANGS),
    video: {
      internalHeight: g.internalHeight,
      jitter: g.jitter,
      affine: g.affine,
      mipmaps: g.mipmaps,
      dithering: g.dithering,
    },
    audio: {
      master: defaultAudio.master,
      hum: defaultAudio.hum,
      distantTrain: defaultAudio.distantTrain,
    },
    controls: {
      mouseSensitivity: 1,
      invertY: false,
      bindings: copyBindings(defaultBindings),
    },
    access: { minBrightness: g.minBrightness, headBob: true, shadowStatic: 1 },
  };
}

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (typeof v === 'object' && v !== null ? (v as Loose) : {});
const bool = (v: unknown, or: boolean): boolean => (typeof v === 'boolean' ? v : or);
const num = (v: unknown, or: number, r: { min: number; max: number }): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, v)) : or;

/** Teclas guardadas; una acción sin teclas válidas recupera las suyas. */
function bindingsFrom(raw: unknown): Bindings {
  const saved = obj(raw);
  const out = copyBindings(defaultBindings);
  for (const a of ACTIONS) {
    const list = saved[a];
    if (!Array.isArray(list)) continue;
    const codes = list.filter((c): c is string => typeof c === 'string' && !isReserved(c));
    if (codes.length > 0) out[a] = codes;
  }
  return out;
}

export function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  const video = obj(obj(raw).video);
  const audio = obj(obj(raw).audio);
  const controls = obj(obj(raw).controls);
  const access = obj(obj(raw).access);
  const height = video.internalHeight as number;
  const language = obj(raw).language;
  return {
    language: isAvailable(language as string) ? (language as Lang) : d.language,
    video: {
      internalHeight: (PIXEL_HEIGHTS as readonly number[]).includes(height)
        ? height
        : d.video.internalHeight,
      jitter: bool(video.jitter, d.video.jitter),
      affine: bool(video.affine, d.video.affine),
      mipmaps: bool(video.mipmaps, d.video.mipmaps),
      dithering: bool(video.dithering, d.video.dithering),
    },
    audio: {
      master: num(audio.master, d.audio.master, RANGES.volume),
      hum: num(audio.hum, d.audio.hum, RANGES.volume),
      distantTrain: num(audio.distantTrain, d.audio.distantTrain, RANGES.volume),
    },
    controls: {
      mouseSensitivity: num(
        controls.mouseSensitivity,
        d.controls.mouseSensitivity,
        RANGES.mouseSensitivity,
      ),
      invertY: bool(controls.invertY, d.controls.invertY),
      bindings: bindingsFrom(controls.bindings),
    },
    access: {
      minBrightness: num(access.minBrightness, d.access.minBrightness, RANGES.minBrightness),
      headBob: bool(access.headBob, d.access.headBob),
      shadowStatic: num(access.shadowStatic, d.access.shadowStatic, RANGES.shadowStatic),
    },
  };
}

export function loadSettings(storage: Storage = localStorage): Settings {
  try {
    const text = storage.getItem(KEY);
    return text ? sanitizeSettings(JSON.parse(text)) : defaultSettings();
  } catch {
    return defaultSettings();
  }
}

export function writeSettings(s: Settings, storage: Storage = localStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(s));
  } catch {
    // sin sitio o sin permiso: los ajustes valen solo para esta sesión
  }
}

/** Sube o baja un valor un paso dentro de su rango, sin arrastrar decimales. */
export function stepValue(
  value: number,
  delta: number,
  r: { min: number; max: number; step: number },
): number {
  const next = Math.round((value + delta * r.step) * 100) / 100;
  return Math.min(r.max, Math.max(r.min, next));
}
