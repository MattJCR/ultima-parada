import { ACTIONS, ACTION_LABEL, keyName, rebind, type Bindings } from '../core/bindings';
import {
  PIXEL_HEIGHTS,
  RANGES,
  defaultSettings,
  stepValue,
  type Settings,
} from '../systems/settings';
import { lineWidth, paintText } from '../world/signFont';
import type { Menu, MenuItem, MenuScreen } from './menu';

/** Las pantallas del juego (GDD, «Menús»): título, pausa, opciones, créditos y final. */

export interface GameMenusContext {
  menu: Menu;
  /** Los ajustes vigentes; las pantallas los modifican y llaman a `changed`. */
  settings: Settings;
  changed(): void;
  /** ¿Hay una partida guardada con algo que perder? */
  hasProgress(): boolean;
  worldSeed: number;
  /** Capturar el ratón y jugar. */
  play(): void;
  /** Empezar de cero con la semilla escrita (vacía = al azar). */
  newGame(seed: string): void;
  quitToTitle(): void;
}

export interface GameMenus {
  title(): void;
  pause(): void;
  /** Partida recién creada: falta un clic para capturar el ratón. */
  ready(): void;
  /** La salida encontrada, con el desenlace y el recuento (`systems/ending.ts`). */
  end(lines: string[]): void;
}

/** «ÚLTIMA PARADA» con la fuente de píxeles de los carteles. */
function logo(): HTMLCanvasElement {
  const text = 'ÚLTIMA PARADA';
  const canvas = Object.assign(document.createElement('canvas'), {
    width: lineWidth(text) + 1,
    height: 10,
  });
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  // Dos filas libres arriba: la tilde de la mayúscula sobresale de la caja
  ctx.fillStyle = '#4a1810';
  paintText(ctx, text, 1, 3);
  ctx.fillStyle = '#e8dfae';
  paintText(ctx, text, 0, 2);
  canvas.style.width = `calc(var(--px) * ${canvas.width * 3})`;
  canvas.style.maxWidth = '100%';
  return canvas;
}

export function createGameMenus(ctx: GameMenusContext): GameMenus {
  const { menu, settings } = ctx;
  const button = (label: string, run: () => void): MenuItem => ({ kind: 'button', label, run });
  const back = button('Volver', () => menu.back());

  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void): MenuItem => ({
    kind: 'value',
    label,
    text: () => (get() ? 'Sí' : 'No'),
    step: () => {
      set(!get());
      ctx.changed();
    },
  });
  const slider = (
    label: string,
    range: { min: number; max: number; step: number },
    get: () => number,
    set: (v: number) => void,
    text: () => string,
  ): MenuItem => ({
    kind: 'value',
    label,
    text,
    step: (delta) => {
      set(stepValue(get(), delta, range));
      ctx.changed();
    },
  });
  const percent = (v: number): string => `${Math.round(v * 100)} %`;
  const volume = (label: string, key: keyof Settings['audio']): MenuItem =>
    slider(
      label,
      RANGES.volume,
      () => settings.audio[key],
      (v) => (settings.audio[key] = v),
      () => percent(settings.audio[key]),
    );

  const video: MenuScreen = {
    heading: 'Gráficos',
    items: () => [
      {
        kind: 'value',
        label: 'Escala de píxel',
        text: () => `${settings.video.internalHeight}p`,
        step: (delta) => {
          const list = PIXEL_HEIGHTS as readonly number[];
          const i = list.indexOf(settings.video.internalHeight);
          settings.video.internalHeight = list[(i + delta + list.length) % list.length] as number;
          ctx.changed();
        },
      },
      toggle(
        'Temblor de vértices',
        () => settings.video.jitter,
        (v) => (settings.video.jitter = v),
      ),
      toggle(
        'Texturas deformadas',
        () => settings.video.affine,
        (v) => (settings.video.affine = v),
      ),
      toggle(
        'Suavizado a lo lejos',
        () => settings.video.mipmaps,
        (v) => (settings.video.mipmaps = v),
      ),
      toggle(
        'Tramado (dithering)',
        () => settings.video.dithering,
        (v) => (settings.video.dithering = v),
      ),
      back,
    ],
  };

  const audio: MenuScreen = {
    heading: 'Audio',
    items: () => [
      volume('Volumen general', 'master'),
      volume('Zumbido de fondo', 'hum'),
      volume('Tren lejano', 'distantTrain'),
      back,
    ],
  };

  const controls: MenuScreen = {
    heading: 'Controles',
    foot: 'Elige una acción y pulsa la tecla nueva · Esc cancela',
    items: () => [
      ...ACTIONS.map((a): MenuItem => ({
        kind: 'key',
        label: ACTION_LABEL[a],
        text: () => settings.controls.bindings[a].map(keyName).join(' / '),
        capture: (code) => {
          settings.controls.bindings = rebind(settings.controls.bindings, a, code);
          ctx.changed();
        },
      })),
      slider(
        'Sensibilidad del ratón',
        RANGES.mouseSensitivity,
        () => settings.controls.mouseSensitivity,
        (v) => (settings.controls.mouseSensitivity = v),
        () => percent(settings.controls.mouseSensitivity),
      ),
      toggle(
        'Invertir eje vertical',
        () => settings.controls.invertY,
        (v) => (settings.controls.invertY = v),
      ),
      button('Teclas por defecto', () => {
        settings.controls.bindings = defaultSettings().controls.bindings;
        ctx.changed();
        // Se vuelve a entrar para redibujar la lista
        menu.back();
        menu.push(controls);
      }),
      back,
    ],
  };

  const access: MenuScreen = {
    heading: 'Accesibilidad',
    items: () => [
      slider(
        'Brillo mínimo',
        RANGES.minBrightness,
        () => settings.access.minBrightness,
        (v) => (settings.access.minBrightness = v),
        () => percent(settings.access.minBrightness / RANGES.minBrightness.max),
      ),
      toggle(
        'Balanceo al caminar',
        () => settings.access.headBob,
        (v) => (settings.access.headBob = v),
      ),
      slider(
        'Estática y mareo',
        RANGES.shadowStatic,
        () => settings.access.shadowStatic,
        (v) => (settings.access.shadowStatic = v),
        () => percent(settings.access.shadowStatic),
      ),
      back,
    ],
  };

  const options: MenuScreen = {
    heading: 'Opciones',
    items: () => [
      button('Gráficos', () => menu.push(video)),
      button('Audio', () => menu.push(audio)),
      button('Controles', () => menu.push(controls)),
      button('Accesibilidad', () => menu.push(access)),
      back,
    ],
  };

  const credits: MenuScreen = {
    heading: 'Créditos',
    text: [
      'Última Parada',
      'Hecho con Three.js, Rapier, TypeScript y Vite.',
      'Sonido sintetizado con Web Audio; megafonía con voces neuronales (Kokoro y Piper).',
      'Con la vista puesta en Silent Hill, Clock Tower, Koudelka y The Exit 8.',
    ],
    items: () => [back],
  };

  let seed = '';
  const newGame = (): MenuScreen => ({
    heading: 'Nueva partida',
    text: ctx.hasProgress()
      ? ['Se borrará la partida guardada: llaves, atajos, diario y mapa.', 'No se puede deshacer.']
      : ['La semilla decide la red de metro. Déjala vacía para una al azar.'],
    items: () => [
      {
        kind: 'input',
        label: 'Semilla',
        placeholder: 'al azar',
        value: () => seed,
        set: (v) => (seed = v),
      },
      button(ctx.hasProgress() ? 'Borrar y empezar' : 'Empezar', () => ctx.newGame(seed)),
      back,
    ],
  });

  const title: MenuScreen = {
    heading: logo(),
    foot: 'Flechas o WASD para elegir · Intro para aceptar',
    items: () => [
      ...(ctx.hasProgress() ? [button('Continuar', () => ctx.play())] : []),
      button('Nueva partida', () => menu.push(newGame())),
      button('Opciones', () => menu.push(options)),
      button('Créditos', () => menu.push(credits)),
    ],
  };

  const quit: MenuScreen = {
    heading: 'Salir al título',
    text: [
      'La run en curso se pierde: despertarás otra vez en el banco.',
      'Las llaves, el diario y el mapa se conservan.',
    ],
    items: () => [back, button('Salir', () => ctx.quitToTitle())],
  };

  const pause: MenuScreen = {
    heading: 'Pausa',
    foot: `Semilla ${ctx.worldSeed}`,
    items: () => [
      button('Seguir', () => ctx.play()),
      button('Opciones', () => menu.push(options)),
      button('Salir al título', () => menu.push(quit)),
    ],
  };

  const ready: MenuScreen = {
    heading: logo(),
    foot: `Semilla ${ctx.worldSeed}`,
    items: () => [
      button('Empezar', () => ctx.play()),
      button('Opciones', () => menu.push(options)),
    ],
  };

  const end = (lines: string[]): MenuScreen => ({
    heading: 'Fin',
    text: lines,
    items: () => [
      button('Créditos', () => menu.push(credits)),
      button('Volver al título', () => ctx.quitToTitle()),
    ],
  });

  return {
    title: () => menu.open(title),
    pause: () => menu.open(pause),
    ready: () => menu.open(ready),
    end: (lines) => menu.open(end(lines)),
  };
}

/** Línea de ayuda que se ve antes del primer clic al entrar sin menú (depuración). */
export function controlsHint(bindings: Readonly<Bindings>, debug = false): string {
  const k = (a: keyof Bindings): string => keyName(bindings[a][0] ?? '?');
  return (
    `Clic para jugar · ${k('forward')}${k('left')}${k('back')}${k('right')} mover · ` +
    `${k('run')} correr · ${k('crouch')} agacharse · ${k('interact')} interactuar · ` +
    `${k('flashlight')} linterna · ${k('battery')} pila · ${k('flare')} bengala · ${k('inventory')} inventario · ` +
    `${k('journal')} diario · ${k('watch')} reloj${debug ? ' · F1 debug' : ''}`
  );
}
