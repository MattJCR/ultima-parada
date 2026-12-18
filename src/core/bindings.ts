import { t, td } from '../i18n';

/** Acciones del juego (GDD: "Controles") y las teclas que las disparan. Reasignables en opciones. */
export type Action =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'run'
  | 'crouch'
  | 'interact'
  | 'flashlight'
  | 'inventory'
  | 'battery'
  | 'flare'
  | 'journal'
  | 'watch';

export type Bindings = Record<Action, string[]>;

export const defaultBindings: Readonly<Bindings> = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  crouch: ['KeyC', 'ControlLeft'],
  interact: ['KeyE'],
  flashlight: ['KeyF'],
  inventory: ['Tab'],
  battery: ['KeyR'],
  flare: ['KeyQ'],
  journal: ['KeyM'],
  watch: ['KeyX'],
};

export const ACTIONS = Object.keys(defaultBindings) as Action[];

/** Cómo se llama cada acción en la pantalla de controles. */
export const actionLabel = (a: Action): string => td(`action.${a}`);

export const copyBindings = (b: Readonly<Bindings>): Bindings =>
  Object.fromEntries(ACTIONS.map((a) => [a, [...b[a]]])) as Bindings;

/** Las que usa el navegador o el modo depuración: no se pueden asignar. */
export const isReserved = (code: string): boolean => code === 'Escape' || /^F\d+$/.test(code);

/**
 * Asigna `code` (y solo esa tecla) a `action`. Si otra acción la usaba, la pierde; si se queda sin
 * ninguna, hereda las que tenía `action` (se intercambian). Devuelve un mapa nuevo.
 */
export function rebind(b: Readonly<Bindings>, action: Action, code: string): Bindings {
  const next = copyBindings(b);
  if (isReserved(code)) return next;
  const previous = next[action];
  next[action] = [code];
  for (const other of ACTIONS) {
    if (other === action || !next[other].includes(code)) continue;
    next[other] = next[other].filter((c) => c !== code);
    if (next[other].length === 0) next[other] = previous.filter((c) => c !== code);
  }
  return next;
}

/** Teclas con nombre propio: símbolo o clave del catálogo (`key.<código>`). */
const SYMBOLS: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};
const NAMED = [
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'Space',
  'Enter',
  'Backspace',
  'CapsLock',
];

/** Nombre legible de un código de tecla (`KeyE` → `E`). */
export const keyName = (code: string): string =>
  SYMBOLS[code] ??
  (NAMED.includes(code)
    ? td(`key.${code}`)
    : code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, `${t('key.numpad')} `));

/** Teclas que están en uso ahora. La entrada y los textos de ayuda leen de aquí. */
export const activeBindings: Bindings = copyBindings(defaultBindings);

export function setBindings(next: Readonly<Bindings>): void {
  Object.assign(activeBindings, copyBindings(next));
}

/** La tecla principal de una acción, para los textos de ayuda («[E] cerrar»). */
export const keyLabel = (action: Action): string => keyName(activeBindings[action][0] ?? '?');
