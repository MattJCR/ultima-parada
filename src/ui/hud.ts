/**
 * HUD mínimo: indicador central que cambia de forma, texto de la acción, avisos y, solo un momento
 * cuando cambia, una línea con el llavero y el inventario (GDD: sin HUD permanente). Solo DOM.
 */

import { keyLabel } from '../core/bindings';
import { t } from '../i18n';

const CSS = /* css */ `
  #crosshair.ready {
    width: 11px; height: 11px; margin: -5px 0 0 -5px;
    background: transparent; border: 2px solid #cfc; border-radius: 50%; opacity: 0.9;
  }
  #crosshair.locked {
    width: 11px; height: 11px; margin: -5px 0 0 -5px;
    background: transparent; border: 2px solid #e66; opacity: 0.9;
  }
  .hud-text {
    position: fixed; left: 0; right: 0; text-align: center; pointer-events: none;
    font: calc(var(--px) * 10) / 1.2 Metro, monospace; color: #cfc;
    text-shadow: var(--px) var(--px) 0 #000;
  }
  #hud-prompt { top: calc(50% + 6 * var(--px)); }
  #hud-prompt.locked { color: #e88; }
  #hud-toast { bottom: 18%; padding: 0 8vw; transition: opacity 0.4s; }
  #hud-status {
    left: calc(4 * var(--px)); right: auto; bottom: calc(3 * var(--px)); text-align: left; color: #8a8;
    white-space: pre; transition: opacity 0.8s;
  }
  #hud-pa {
    top: 9%; padding: 0 8vw; transition: opacity 0.6s; color: #e8dfae; opacity: 0;
  }
  #hud-pa small { display: block; margin-top: var(--px); font-size: inherit; color: #9a9578; }
  #hud-pa .tag { display: block; margin-bottom: var(--px); color: #7d7656; }
  #hud-hide { position: fixed; inset: 0; pointer-events: none; }
  /* La rejilla de la puerta: tres rendijas a la altura de los ojos */
  #hud-hide.locker {
    background:
      linear-gradient(#000 0 36%, transparent 36% 41%, #000 41% 47%, transparent 47% 52%,
        #000 52% 58%, transparent 58% 63%, #000 63%),
      transparent;
  }
  /* La hoja entornada */
  #hud-hide.stall { background: linear-gradient(90deg, #000 0 38%, transparent 40% 60%, #000 62%); }
  /* El somier encima y el suelo pegado a la cara */
  #hud-hide.bed, #hud-hide.bunk {
    background: linear-gradient(#000 0 32%, transparent 46% 80%, #000 96%);
  }
`;

/** Segundos que se ve la línea de estado desde que cambia algo. */
const STATUS_SECONDS = 6;

export class Hud {
  private readonly crosshair = document.getElementById('crosshair') as HTMLElement;
  private readonly prompt = this.make('hud-prompt');
  private readonly toastEl = this.make('hud-toast');
  private readonly status = this.make('hud-status');
  private readonly pa = this.make('hud-pa');
  private readonly hideEl = document.createElement('div');
  private toastLeft = 0;
  private paLeft = 0;
  private statusLeft = 0;
  private statusKey = '';

  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.hideEl.id = 'hud-hide';
    this.hideEl.style.display = 'none';
    // Debajo de los textos, encima de la imagen
    document.body.insertBefore(this.hideEl, this.crosshair);
    this.toastEl.style.opacity = '0';
  }

  private make(id: string): HTMLElement {
    const el = document.createElement('div');
    el.id = id;
    el.className = 'hud-text';
    document.body.append(el);
    return el;
  }

  /** Indicador central y texto de la acción. `null` = no hay nada delante. */
  setTarget(target: { text: string; locked: boolean } | null): void {
    this.crosshair.className = target ? (target.locked ? 'locked' : 'ready') : '';
    this.prompt.className = target?.locked ? 'hud-text locked' : 'hud-text';
    this.prompt.textContent = target
      ? `${target.locked ? '× ' : `[${keyLabel('interact')}] `}${target.text}`
      : '';
  }

  toast(text: string, seconds = 3): void {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    this.toastLeft = seconds;
  }

  /** Lo que se ve desde dentro de un escondite; `null` al salir. */
  setHiding(kind: string | null): void {
    const name = kind ?? '';
    if (this.hideEl.className !== name) this.hideEl.className = name;
    this.hideEl.style.display = kind ? '' : 'none';
  }

  /** Subtítulo de la megafonía (o de la radio): lo que se dice y, debajo, su traducción. */
  announce(local: string, translation: string, seconds: number, source = t('hud.pa')): void {
    const tag = Object.assign(document.createElement('span'), {
      className: 'tag',
      textContent: source,
    });
    const line = document.createElement('div');
    line.textContent = local;
    this.pa.replaceChildren(tag, line);
    if (translation) {
      this.pa.append(Object.assign(document.createElement('small'), { textContent: translation }));
    }
    this.pa.style.opacity = '1';
    this.paLeft = seconds;
  }

  /** Quita el subtítulo en curso (se ha dejado de oír). */
  silence(): void {
    this.paLeft = 0;
    this.pa.style.opacity = '0';
  }

  /** Fuera el puntero y el inventario (durante el despertar). La acción y los avisos se ven. */
  setHidden(hidden: boolean): void {
    for (const el of [this.crosshair, this.status]) el.style.visibility = hidden ? 'hidden' : '';
  }

  /** `key`: lo que, al cambiar, merece que la línea vuelva a verse un rato. */
  setStatus(text: string, key: string): void {
    if (this.status.textContent !== text) this.status.textContent = text;
    if (key === this.statusKey) return;
    this.statusKey = key;
    this.statusLeft = STATUS_SECONDS;
    this.status.style.opacity = '1';
  }

  update(dt: number): void {
    if (this.statusLeft > 0) {
      this.statusLeft -= dt;
      if (this.statusLeft <= 0) this.status.style.opacity = '0';
    }
    if (this.paLeft > 0) {
      this.paLeft -= dt;
      if (this.paLeft <= 0) this.pa.style.opacity = '0';
    }
    if (this.toastLeft > 0) {
      this.toastLeft -= dt;
      if (this.toastLeft <= 0) this.toastEl.style.opacity = '0';
    }
  }
}
