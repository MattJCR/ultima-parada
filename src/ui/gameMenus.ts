import { ACTIONS, actionLabel, keyName, rebind, type Bindings } from '../core/bindings';
import { AVAILABLE_LANGS, LANG_NAMES, getLang, t } from '../i18n';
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

/** El título del juego con la fuente de píxeles de los carteles. */
function logo(): HTMLCanvasElement {
  const text = t('game.title');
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
  const back = (): MenuItem => button(t('menu.back'), () => menu.back());

  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void): MenuItem => ({
    kind: 'value',
    label,
    text: () => (get() ? t('menu.yes') : t('menu.no')),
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
    heading: () => t('menu.video'),
    items: () => [
      {
        kind: 'value',
        label: t('menu.pixelScale'),
        text: () => `${settings.video.internalHeight}p`,
        step: (delta) => {
          const list = PIXEL_HEIGHTS as readonly number[];
          const i = list.indexOf(settings.video.internalHeight);
          settings.video.internalHeight = list[(i + delta + list.length) % list.length] as number;
          ctx.changed();
        },
      },
      toggle(
        t('menu.jitter'),
        () => settings.video.jitter,
        (v) => (settings.video.jitter = v),
      ),
      toggle(
        t('menu.affine'),
        () => settings.video.affine,
        (v) => (settings.video.affine = v),
      ),
      toggle(
        t('menu.mipmaps'),
        () => settings.video.mipmaps,
        (v) => (settings.video.mipmaps = v),
      ),
      toggle(
        t('menu.dithering'),
        () => settings.video.dithering,
        (v) => (settings.video.dithering = v),
      ),
      back(),
    ],
  };

  const audio: MenuScreen = {
    heading: () => t('menu.audio'),
    items: () => [
      volume(t('menu.volumeMaster'), 'master'),
      volume(t('menu.volumeHum'), 'hum'),
      volume(t('menu.volumeTrain'), 'distantTrain'),
      back(),
    ],
  };

  const controls: MenuScreen = {
    heading: () => t('menu.controls'),
    foot: () => t('menu.controlsFoot'),
    items: () => [
      ...ACTIONS.map((a): MenuItem => ({
        kind: 'key',
        label: actionLabel(a),
        text: () => settings.controls.bindings[a].map(keyName).join(' / '),
        capture: (code) => {
          settings.controls.bindings = rebind(settings.controls.bindings, a, code);
          ctx.changed();
        },
      })),
      slider(
        t('menu.mouseSensitivity'),
        RANGES.mouseSensitivity,
        () => settings.controls.mouseSensitivity,
        (v) => (settings.controls.mouseSensitivity = v),
        () => percent(settings.controls.mouseSensitivity),
      ),
      toggle(
        t('menu.invertY'),
        () => settings.controls.invertY,
        (v) => (settings.controls.invertY = v),
      ),
      button(t('menu.defaultKeys'), () => {
        settings.controls.bindings = defaultSettings().controls.bindings;
        ctx.changed();
        // Se vuelve a entrar para redibujar la lista
        menu.back();
        menu.push(controls);
      }),
      back(),
    ],
  };

  const access: MenuScreen = {
    heading: () => t('menu.access'),
    items: () => [
      slider(
        t('menu.minBrightness'),
        RANGES.minBrightness,
        () => settings.access.minBrightness,
        (v) => (settings.access.minBrightness = v),
        () => percent(settings.access.minBrightness / RANGES.minBrightness.max),
      ),
      toggle(
        t('menu.headBob'),
        () => settings.access.headBob,
        (v) => (settings.access.headBob = v),
      ),
      slider(
        t('menu.shadowStatic'),
        RANGES.shadowStatic,
        () => settings.access.shadowStatic,
        (v) => (settings.access.shadowStatic = v),
        () => percent(settings.access.shadowStatic),
      ),
      back(),
    ],
  };

  const options: MenuScreen = {
    heading: () => t('menu.options'),
    items: () => [
      {
        kind: 'value',
        label: t('menu.language'),
        text: () => LANG_NAMES[getLang()],
        step: (delta) => {
          const i = AVAILABLE_LANGS.indexOf(getLang());
          const next =
            AVAILABLE_LANGS[(i + delta + AVAILABLE_LANGS.length) % AVAILABLE_LANGS.length];
          if (next) settings.language = next;
          ctx.changed();
        },
      },
      button(t('menu.video'), () => menu.push(video)),
      button(t('menu.audio'), () => menu.push(audio)),
      button(t('menu.controls'), () => menu.push(controls)),
      button(t('menu.access'), () => menu.push(access)),
      back(),
    ],
  };

  const credits: MenuScreen = {
    heading: () => t('menu.credits'),
    text: () => [t('game.name'), t('credits.tech'), t('credits.audio'), t('credits.inspiration')],
    items: () => [back()],
  };

  let seed = '';
  const newGame = (): MenuScreen => ({
    heading: () => t('menu.newGame'),
    text: () =>
      ctx.hasProgress()
        ? [t('menu.newGameWarning'), t('menu.newGameIrreversible')]
        : [t('menu.newGameSeedHelp')],
    items: () => [
      {
        kind: 'input',
        label: t('menu.seed'),
        placeholder: t('menu.seedRandom'),
        value: () => seed,
        set: (v) => (seed = v),
      },
      button(ctx.hasProgress() ? t('menu.eraseAndStart') : t('menu.start'), () =>
        ctx.newGame(seed),
      ),
      back(),
    ],
  });

  const title: MenuScreen = {
    heading: logo,
    foot: () => t('menu.titleFoot'),
    items: () => [
      ...(ctx.hasProgress() ? [button(t('menu.continue'), () => ctx.play())] : []),
      button(t('menu.newGame'), () => menu.push(newGame())),
      button(t('menu.options'), () => menu.push(options)),
      button(t('menu.credits'), () => menu.push(credits)),
    ],
  };

  const quit: MenuScreen = {
    heading: () => t('menu.quit'),
    text: () => [t('menu.quitWarning'), t('menu.quitKept')],
    items: () => [back(), button(t('menu.exit'), () => ctx.quitToTitle())],
  };

  const pause: MenuScreen = {
    heading: () => t('menu.pause'),
    foot: () => t('menu.seedFoot', { seed: ctx.worldSeed }),
    items: () => [
      button(t('menu.resume'), () => ctx.play()),
      button(t('menu.options'), () => menu.push(options)),
      button(t('menu.quit'), () => menu.push(quit)),
    ],
  };

  const ready: MenuScreen = {
    heading: logo,
    foot: () => t('menu.seedFoot', { seed: ctx.worldSeed }),
    items: () => [
      button(t('menu.start'), () => ctx.play()),
      button(t('menu.options'), () => menu.push(options)),
    ],
  };

  const end = (lines: string[]): MenuScreen => ({
    heading: () => t('menu.end'),
    text: lines,
    items: () => [
      button(t('menu.credits'), () => menu.push(credits)),
      button(t('menu.backToTitle'), () => ctx.quitToTitle()),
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
  return t(debug ? 'hint.controlsDebug' : 'hint.controls', {
    move: `${k('forward')}${k('left')}${k('back')}${k('right')}`,
    run: k('run'),
    crouch: k('crouch'),
    interact: k('interact'),
    flashlight: k('flashlight'),
    battery: k('battery'),
    flare: k('flare'),
    inventory: k('inventory'),
    journal: k('journal'),
    watch: k('watch'),
  });
}
