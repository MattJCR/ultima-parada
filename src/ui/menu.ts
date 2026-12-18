import { t } from '../i18n';

/**
 * Menú de listas con estética PS1 (GDD: «cajas con borde, sonido de cursor»). Se maneja con ratón,
 * teclado (flechas o WASD, Intro, Esc) y mando (cruceta, A y B). No sabe nada del juego: las
 * pantallas están en `gameMenus.ts`.
 */

export type MenuItem =
  | { kind: 'button'; label: string; run(): void }
  /** Interruptor, deslizador o lista: izquierda y derecha cambian el valor. */
  | { kind: 'value'; label: string; text(): string; step(delta: 1 | -1): void }
  /** Reasignar una tecla: al activarlo se espera la siguiente pulsación. */
  | { kind: 'key'; label: string; text(): string; capture(code: string): void }
  | { kind: 'input'; label: string; placeholder: string; value(): string; set(v: string): void };

/** Un valor fijo o una función que lo da (los textos cambian con el idioma). */
type Lazy<T> = T | (() => T);
const resolve = <T>(v: Lazy<T>): T => (typeof v === 'function' ? (v as () => T)() : v);

export interface MenuScreen {
  /** Cabecera: un texto o un elemento ya pintado (el logotipo). */
  heading: Lazy<string | HTMLElement>;
  text?: Lazy<string[]>;
  items(): MenuItem[];
  foot?: Lazy<string>;
}

export type MenuSound = 'move' | 'select';

const CSS = /* css */ `
  #menu {
    position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
    background: rgba(0,0,0,0.72); color: #cfc6a2; z-index: 10;
    font: calc(var(--px) * 10) / 1.2 Metro, monospace;
    user-select: none;
  }
  #menu.on { display: flex; }
  #menu .box {
    width: min(calc(var(--px) * 260), 94vw); max-height: 94vh; overflow-y: auto;
    padding: calc(7 * var(--px)) calc(9 * var(--px));
    background: #14120d; border: 2px solid #5a5238; box-shadow: 0 0 0 2px #000, 0 0 40px #000;
  }
  #menu h2 { margin: 0 0 calc(5 * var(--px)); font: inherit; color: #e8dfae; text-align: center; }
  #menu canvas { display: block; margin: 0 auto calc(5 * var(--px)); image-rendering: pixelated; height: auto; }
  #menu p { margin: 0 0 calc(3 * var(--px)); text-align: center; }
  #menu .row {
    display: flex; justify-content: space-between; gap: calc(8 * var(--px));
    padding: var(--px) calc(4 * var(--px));
    border: 1px solid transparent; cursor: pointer;
  }
  #menu .row.button { justify-content: center; }
  #menu .row.on { border-color: #8a7f55; background: #26221a; color: #fff3b8; }
  #menu .row input {
    width: 12ch; background: #000; border: 1px solid #5a5238; color: #e8dfae;
    font: inherit; text-align: center; outline: none;
  }
  #menu .foot { margin-top: calc(4 * var(--px)); color: #7d7656; text-align: center; }
  #menu .notice { margin-top: calc(3 * var(--px)); color: #e88; text-align: center; min-height: 1em; }
  body.menu-open #crosshair, body.menu-open .hud-text { visibility: hidden; }
`;

/** Botones del mando estándar. */
const PAD = { select: 0, back: 1, up: 12, down: 13, left: 14, right: 15 } as const;

export class Menu {
  private readonly root = document.createElement('div');
  private readonly box = document.createElement('div');
  private readonly notice = document.createElement('div');
  private stack: MenuScreen[] = [];
  private items: MenuItem[] = [];
  private index = 0;
  /** Fila que está esperando una tecla, o -1. */
  private waiting = -1;
  private padPrev = new Set<number>();

  constructor(private readonly sound: (s: MenuSound) => void = () => {}) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root.id = 'menu';
    this.box.className = 'box';
    this.notice.className = 'notice';
    this.root.append(this.box);
    document.body.append(this.root);
    window.addEventListener('keydown', (e) => this.key(e));
  }

  get isOpen(): boolean {
    return this.stack.length > 0;
  }

  /** Abre una pantalla raíz (descarta lo que hubiera). */
  open(screen: MenuScreen): void {
    this.stack = [screen];
    this.show();
  }

  /** Entra en una pantalla desde la actual; `back` vuelve. */
  push(screen: MenuScreen): void {
    this.stack.push(screen);
    this.show();
  }

  back(): void {
    if (this.stack.length < 2) return;
    this.stack.pop();
    this.show();
  }

  close(): void {
    this.stack = [];
    this.waiting = -1;
    this.root.classList.remove('on');
    document.body.classList.remove('menu-open');
  }

  /** Aviso bajo las opciones (p. ej. el navegador aún no deja capturar el ratón). */
  setNotice(text: string): void {
    this.notice.textContent = text;
  }

  private show(): void {
    this.index = 0;
    this.waiting = -1;
    this.notice.textContent = '';
    this.root.classList.add('on');
    document.body.classList.add('menu-open');
    this.render();
  }

  /** Redibuja la pantalla actual (p. ej. al cambiar de idioma), sin mover el cursor. */
  refresh(): void {
    this.render();
  }

  private render(): void {
    const screen = this.stack[this.stack.length - 1];
    if (!screen) return;
    this.items = screen.items();
    this.index = Math.min(this.index, this.items.length - 1);

    const heading = resolve(screen.heading);
    const head =
      typeof heading === 'string'
        ? Object.assign(document.createElement('h2'), { textContent: heading })
        : heading;
    const text = resolve(screen.text ?? []).map((line) =>
      Object.assign(document.createElement('p'), { textContent: line }),
    );
    const rows = this.items.map((item, i) => this.row(item, i));
    const foot = Object.assign(document.createElement('div'), {
      className: 'foot',
      textContent: resolve(screen.foot ?? ''),
    });
    this.box.replaceChildren(head, ...text, ...rows, this.notice, foot);
    const focused = rows[this.index]?.querySelector('input');
    if (focused) focused.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
    rows[this.index]?.scrollIntoView({ block: 'nearest' });
  }

  private row(item: MenuItem, i: number): HTMLElement {
    const row = document.createElement('div');
    row.className = `row ${item.kind}${i === this.index ? ' on' : ''}`;
    row.append(Object.assign(document.createElement('span'), { textContent: item.label }));
    if (item.kind === 'value' || item.kind === 'key') {
      const value =
        item.kind === 'value'
          ? `‹ ${item.text()} ›`
          : this.waiting === i
            ? t('menu.pressKey')
            : item.text();
      row.append(Object.assign(document.createElement('span'), { textContent: value }));
    } else if (item.kind === 'input') {
      const input = Object.assign(document.createElement('input'), {
        value: item.value(),
        placeholder: item.placeholder,
        maxLength: 24,
      });
      input.addEventListener('input', () => item.set(input.value));
      row.append(input);
    }
    // `mousemove` y no `mouseenter`: al redibujar bajo un ratón quieto no debe robar el cursor
    row.addEventListener('mousemove', () => this.focus(i));
    // El botón derecho baja el valor; el izquierdo lo sube o activa la fila
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (item.kind === 'value') this.change(i, -1);
    });
    row.addEventListener('click', () => this.activate(i));
    return row;
  }

  /** Mueve el cursor sin reconstruir la pantalla (para no perder el foco ni el clic en curso). */
  private focus(i: number): void {
    if (i === this.index || this.waiting >= 0) return;
    this.index = i;
    this.sound('move');
    this.box.querySelectorAll('.row').forEach((r, k) => {
      r.classList.toggle('on', k === i);
      const input = r.querySelector('input');
      if (k === i) {
        input?.focus();
        r.scrollIntoView({ block: 'nearest' });
      } else input?.blur();
    });
  }

  private change(i: number, delta: 1 | -1): void {
    const item = this.items[i];
    if (item?.kind !== 'value') return;
    this.index = i;
    item.step(delta);
    this.sound('select');
    this.render();
  }

  private activate(i: number): void {
    const item = this.items[i];
    if (!item) return;
    this.index = i;
    if (item.kind === 'value') return this.change(i, 1);
    if (item.kind === 'input') return;
    this.sound('select');
    if (item.kind === 'key') {
      this.waiting = i;
      this.render();
    } else item.run();
  }

  private move(delta: number): void {
    if (this.items.length === 0) return;
    this.focus((this.index + delta + this.items.length) % this.items.length);
  }

  private key(e: KeyboardEvent): void {
    if (!this.isOpen || /^F\d+$/.test(e.code)) return;
    const item = this.items[this.index];
    if (this.waiting >= 0) {
      e.preventDefault();
      const waiting = this.items[this.waiting];
      this.waiting = -1;
      if (e.code !== 'Escape' && waiting?.kind === 'key') waiting.capture(e.code);
      return this.render();
    }
    // En un campo de texto las letras son para escribir
    const typing = item?.kind === 'input';
    const is = (...codes: string[]): boolean => codes.includes(e.code);
    if (is('ArrowUp') || (!typing && is('KeyW'))) this.move(-1);
    else if (is('ArrowDown', 'Tab') || (!typing && is('KeyS'))) this.move(1);
    else if (!typing && is('ArrowLeft', 'KeyA')) this.change(this.index, -1);
    else if (!typing && is('ArrowRight', 'KeyD')) this.change(this.index, 1);
    else if (is('Enter', 'NumpadEnter') || (!typing && is('Space', 'KeyE'))) {
      if (typing) this.move(1);
      else if (!e.repeat) this.activate(this.index);
    } else if (is('Escape') || (!typing && is('Backspace'))) this.back();
    else return;
    e.preventDefault();
  }

  /** Lee el mando; llamar en cada fotograma. */
  update(): void {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
    const down = new Set<number>();
    for (const b of Object.values(PAD)) if (pad?.buttons[b]?.pressed) down.add(b);
    const pressed = (b: number): boolean => down.has(b) && !this.padPrev.has(b);
    if (this.isOpen && this.waiting < 0) {
      if (pressed(PAD.up)) this.move(-1);
      if (pressed(PAD.down)) this.move(1);
      if (pressed(PAD.left)) this.change(this.index, -1);
      if (pressed(PAD.right)) this.change(this.index, 1);
      if (pressed(PAD.back)) this.back();
      if (pressed(PAD.select)) this.activate(this.index);
    }
    this.padPrev = down;
  }
}
