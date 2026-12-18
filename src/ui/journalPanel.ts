import type { JournalPage } from '../systems/journal';
import type { MapView } from '../systems/map';
import type { StationId } from '../gen/types';
import { drawMap, MAP_H, MAP_W } from './mapDrawing';
import { keyLabel } from '../core/bindings';
import { t } from '../i18n';
import { currentUiScale } from './pixelFont';

/**
 * Panel de lectura y diario (GDD: el diario no pausa el juego; el reloj sigue corriendo). Dos
 * modos: una página suelta recién encontrada, o el diario con todas las leídas y, en otra
 * sección, el mapa que se va dibujando (GDD: «Diario y mapa», tecla M). Solo DOM.
 */

const CSS = /* css */ `
  #journal {
    position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
    background: rgba(0,0,0,0.55); pointer-events: none;
    font: calc(var(--px) * 10) / 1.2 Metro, monospace;
  }
  #journal.on { display: flex; }
  /* Examinando un objeto, el texto va abajo y el objeto se ve detrás */
  #journal.examine { align-items: flex-end; background: none; }
  #journal.examine .page { margin-bottom: 2vh; max-height: 40vh; width: min(calc(var(--px) * 320), 94vw); }
  #journal .page {
    width: min(calc(var(--px) * 270), 92vw); max-height: 92vh; overflow: hidden;
    padding: calc(7 * var(--px)) calc(9 * var(--px));
    background: #14120d; border: 2px solid #5a5238; color: #cfc6a2;
    box-shadow: 0 0 0 2px #000, 0 0 40px #000; image-rendering: pixelated;
  }
  #journal h2 { margin: 0 0 calc(5 * var(--px)); font: inherit; color: #e8dfae; }
  #journal p { margin: 0; white-space: pre-wrap; }
  #journal .tabs { display: flex; gap: calc(8 * var(--px)); margin: 0 0 calc(4 * var(--px)); color: #7d7656; }
  #journal .tabs .on { color: #e8dfae; border-bottom: var(--px) solid #e8dfae; }
  #journal canvas {
    display: block; margin: 0 auto; max-width: 100%; max-height: 66vh; object-fit: contain;
    image-rendering: pixelated;
  }
  #journal .foot { margin-top: calc(6 * var(--px)); color: #7d7656; }
`;

const sectionKeys = (): string => `[${keyLabel('forward')}]/[${keyLabel('back')}]`;
const closeDiary = (): string => t('journal.close', { key: `[${keyLabel('journal')}]` });

/** Ancho del mapa en píxeles del interfaz: el de la hoja menos sus márgenes. */
const MAP_PAGE_W = 252;

export type MapProvider = () => { view: MapView; seed: number; here: StationId | null };

export class JournalPanel {
  private readonly root = document.createElement('div');
  private readonly page = document.createElement('div');
  private mode: 'closed' | 'reading' | 'diary' = 'closed';
  private pages: JournalPage[] = [];
  private index = 0;
  private section: 'notes' | 'map' = 'notes';
  private map: MapProvider | null = null;

  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root.id = 'journal';
    this.page.className = 'page';
    this.root.append(this.page);
    document.body.append(this.root);
  }

  /** `true` mientras el panel está abierto: el jugador no se mueve mientras lee. */
  get isOpen(): boolean {
    return this.mode !== 'closed';
  }

  /** Muestra una página suelta (nota recién cogida). */
  read(title: string, body: string, fresh: boolean): void {
    this.single(title, body, fresh, t('journal.close', { key: `[${keyLabel('interact')}]` }));
  }

  /** Como `read`, pero dejando ver el objeto que se está examinando. */
  examine(title: string, body: string, fresh: boolean): void {
    const keys = `[${keyLabel('forward')}][${keyLabel('left')}][${keyLabel('back')}][${keyLabel('right')}]`;
    this.single(
      title,
      body,
      fresh,
      `${t('journal.turn', { keys })}  ·  ${t('journal.close', { key: `[${keyLabel('interact')}]` })}`,
    );
    this.root.classList.add('examine');
  }

  /** `true` mientras se examina un objeto. */
  get isExamining(): boolean {
    return this.mode !== 'closed' && this.root.classList.contains('examine');
  }

  private single(title: string, body: string, fresh: boolean, close: string): void {
    this.mode = 'reading';
    this.section = 'notes';
    this.root.classList.remove('examine');
    this.render(title, body, fresh ? `${t('journal.noted')}  ·  ${close}` : close);
  }

  /** Abre o cierra el diario. `map` da el mapa descubierto en el momento de dibujarlo. */
  toggleDiary(pages: JournalPage[], map: MapProvider): void {
    if (this.mode === 'diary') return this.close();
    this.root.classList.remove('examine');
    this.pages = pages;
    this.map = map;
    this.index = Math.max(0, pages.length - 1); // se abre por la última página
    this.mode = 'diary';
    this.renderDiary();
  }

  /** Abre el diario directamente por el mapa (al consultar un plano de pared). */
  openMap(pages: JournalPage[], map: MapProvider): void {
    this.root.classList.remove('examine');
    this.pages = pages;
    this.map = map;
    this.index = Math.max(0, pages.length - 1);
    this.mode = 'diary';
    this.section = 'map';
    this.renderDiary();
  }

  /** Cambia entre las notas y el mapa. */
  switchSection(): void {
    if (this.mode !== 'diary') return;
    this.section = this.section === 'notes' ? 'map' : 'notes';
    this.renderDiary();
  }

  /** Pasa de página (+1 / -1) con el diario abierto. */
  turn(delta: number): void {
    if (this.mode !== 'diary' || this.pages.length === 0) return;
    this.index = (this.index + delta + this.pages.length) % this.pages.length;
    this.renderDiary();
  }

  close(): void {
    this.mode = 'closed';
    this.root.classList.remove('on', 'examine');
  }

  private renderDiary(): void {
    if (this.section === 'map') return this.renderMap();
    const p = this.pages[this.index];
    if (!p) {
      return this.render(
        t('journal.title'),
        t('journal.empty'),
        `${t('journal.toMap', { keys: sectionKeys() })}  ·  ${closeDiary()}`,
        true,
      );
    }
    this.render(
      p.title,
      p.body,
      [
        t('journal.page', { n: this.index + 1, total: this.pages.length }),
        t('journal.run', { run: p.run }),
        t('journal.flip', { keys: `[${keyLabel('left')}]/[${keyLabel('right')}]` }),
        t('journal.toMap', { keys: sectionKeys() }),
        closeDiary(),
      ].join('  ·  '),
      true,
    );
  }

  private renderMap(): void {
    // Un píxel del lienzo por píxel de pantalla: el mapa ocupa el ancho de la hoja sin reescalar
    const px = currentUiScale();
    const width = MAP_PAGE_W * px;
    const height = Math.round((width * MAP_H) / MAP_W);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const data = this.map?.();
    const ctx = canvas.getContext('2d');
    if (data && ctx) {
      drawMap(ctx, data.view, data.seed, data.here, width / MAP_W, Math.max(1, px - 1));
    }
    this.show(
      [canvas],
      [t('journal.mapHelp'), t('journal.toNotes', { keys: sectionKeys() }), closeDiary()].join(
        '  ·  ',
      ),
      true,
    );
  }

  private render(title: string, body: string, foot: string, tabs = false): void {
    const h = Object.assign(document.createElement('h2'), { textContent: title });
    const p = Object.assign(document.createElement('p'), { textContent: body });
    this.show([h, p], foot, tabs);
  }

  private show(content: HTMLElement[], foot: string, tabs: boolean): void {
    const f = Object.assign(document.createElement('div'), {
      className: 'foot',
      textContent: foot,
    });
    const head: HTMLElement[] = [];
    if (tabs) {
      const bar = document.createElement('div');
      bar.className = 'tabs';
      for (const [id, label] of [
        ['notes', t('journal.notes')],
        ['map', t('journal.map')],
      ] as const) {
        bar.append(
          Object.assign(document.createElement('span'), {
            textContent: label,
            className: this.section === id ? 'on' : '',
          }),
        );
      }
      head.push(bar);
    }
    this.page.replaceChildren(...head, ...content, f);
    this.root.classList.add('on');
  }
}
