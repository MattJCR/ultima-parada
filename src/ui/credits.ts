import { t } from '../i18n';
import type { CreditCard } from '../systems/ending';

/**
 * Los créditos del final: sobre negro, tarjeta a tarjeta (gracias, el recuento de la partida, quién
 * hizo qué y la última), cada una con su fundido. Al terminar sale «Volver al título». Intro,
 * espacio, Esc o un clic saltan a la última tarjeta. No sabe nada del juego: recibe las tarjetas.
 */

/** Segundos de fundido de entrada y de salida de cada tarjeta. */
export const CARD_FADE = 1.4;
/** Cuánto tarda en salir el botón tras la última tarjeta. */
const BUTTON_AFTER = 2.2;

const CSS = /* css */ `
  #credits {
    position: fixed; inset: 0; z-index: 20; display: none; flex-direction: column;
    align-items: center; justify-content: center; gap: calc(7 * var(--px));
    background: #000; color: #cfc6a2; text-align: center; user-select: none; cursor: default;
    font: calc(var(--px) * 10) / 1.5 Metro, monospace;
  }
  #credits.on { display: flex; }
  #credits .card {
    max-width: min(calc(var(--px) * 300), 90vw); opacity: 0;
    transition: opacity ${CARD_FADE}s ease-in-out;
  }
  #credits .card.shown { opacity: 1; }
  #credits .card.instant { transition: none; }
  #credits .title { color: #e8dfae; font-size: calc(var(--px) * 16); margin-bottom: calc(6 * var(--px)); }
  #credits .card p { margin: 0 0 calc(4 * var(--px)); }
  #credits button {
    font: inherit; color: #cfc6a2; background: #14120d; border: 2px solid #5a5238;
    padding: calc(2 * var(--px)) calc(10 * var(--px)); cursor: pointer;
    opacity: 0; transition: opacity ${CARD_FADE}s ease-in-out; pointer-events: none;
  }
  #credits button.shown { opacity: 1; pointer-events: auto; }
  #credits button:hover, #credits button:focus { border-color: #8a7f55; background: #26221a; color: #fff3b8; outline: none; }
  #credits .skip { position: absolute; right: calc(6 * var(--px)); bottom: calc(5 * var(--px)); color: #4d4930; font-size: calc(var(--px) * 7); }
`;

export interface Credits {
  /** Empieza los créditos; `done` se llama al pulsar «Volver al título». */
  play(cards: readonly CreditCard[], done: () => void): void;
  stop(): void;
}

export function createCredits(): Credits {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = document.createElement('div');
  root.id = 'credits';
  const stage = document.createElement('div');
  const button = document.createElement('button');
  const skip = document.createElement('div');
  skip.className = 'skip';
  root.append(stage, button, skip);
  document.body.append(root);

  let timers: number[] = [];
  let finish: (() => void) | null = null;
  const later = (seconds: number, fn: () => void): void => {
    timers.push(window.setTimeout(fn, seconds * 1000));
  };

  /** La tarjeta como elemento, sin mostrar. */
  const draw = (card: CreditCard): HTMLElement => {
    const el = document.createElement('div');
    el.className = 'card';
    if (card.title) {
      const title = document.createElement('div');
      title.className = 'title';
      title.textContent = card.title;
      el.append(title);
    }
    for (const line of card.lines) {
      const p = document.createElement('p');
      p.textContent = line;
      el.append(p);
    }
    return el;
  };

  let last = false;
  const showLast = (card: CreditCard): void => {
    last = true;
    skip.textContent = '';
    stage.replaceChildren();
    const el = draw(card);
    stage.append(el);
    // Dos fotogramas: que el navegador vea la tarjeta apagada antes de encenderla
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('shown')));
    later(BUTTON_AFTER, () => {
      button.classList.add('shown');
      button.focus();
    });
  };

  const onKey = (e: KeyboardEvent): void => {
    if (!root.classList.contains('on')) return;
    if (!last && ['Enter', 'Space', 'Escape'].includes(e.code)) {
      e.preventDefault();
      skipToEnd();
    } else if (last && button.classList.contains('shown') && ['Enter', 'Space'].includes(e.code)) {
      e.preventDefault();
      finish?.();
    }
  };
  let skipToEnd = (): void => {};
  window.addEventListener('keydown', onKey);
  root.addEventListener('click', () => {
    if (!last) skipToEnd();
  });
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    finish?.();
  });

  return {
    play(cards, done) {
      this.stop();
      finish = done;
      last = false;
      button.textContent = t('menu.backToTitle');
      button.classList.remove('shown');
      skip.textContent = t('credits.skip');
      root.classList.add('on');
      const final = cards[cards.length - 1];
      if (!final) return;
      skipToEnd = () => {
        timers.forEach((id) => window.clearTimeout(id));
        timers = [];
        showLast(final);
      };
      let at = 0.6;
      cards.slice(0, -1).forEach((card) => {
        const el = draw(card);
        const start = at;
        later(start, () => {
          stage.replaceChildren(el);
          requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('shown')));
        });
        later(start + CARD_FADE + card.seconds, () => el.classList.remove('shown'));
        at = start + card.seconds + CARD_FADE * 2 + 0.3;
      });
      later(at, () => showLast(final));
    },
    stop() {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
      root.classList.remove('on');
      stage.replaceChildren();
    },
  };
}
