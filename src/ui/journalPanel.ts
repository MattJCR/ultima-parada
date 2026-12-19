import type { JournalPage } from '../systems/journal';
import type { MapView } from '../systems/map';
import type { DocGroup, DocStyle } from '../gen/lore';
import type { StationId } from '../gen/types';
import { drawMap, MAP_H, MAP_W } from './mapDrawing';
import { layoutDocument, type DocLine } from './documentLayout';
import { keyLabel } from '../core/bindings';
import { t } from '../i18n';
import { ADVANCE, currentUiScale } from './pixelFont';

/**
 * Lector de documentos y diario (GDD: leer no pausa el juego; el reloj sigue corriendo). Como en
 * los clásicos del género, lo que se lee ocupa la pantalla sobre su papel, por páginas cortas y
 * con letra más grande que la del resto del interfaz. El diario es un índice por apartados (los
 * tres hilos, prensa, notas…) y en otra sección, el mapa (tecla M). Solo DOM.
 */

/** Ancho de la hoja y márgenes, y alto de un renglón, en píxeles de su propia letra. */
const SHEET_W = 270;
const SHEET_PAD = 12;
const LINE_H = 13;
/** Renglones de una página como mucho: más cansa. */
const MAX_ROWS = 15;
/** Lo que ocupan el título, el pie y los márgenes. */
const CHROME_H = 74;
/** Alto de ventana (px de pantalla) por cada punto de la letra del lector. */
const READER_STEP = 340;

const CSS = /* css */ `
  #journal {
    position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
    background: rgba(0,0,0,0.78); pointer-events: none;
    font: calc(var(--rp) * 10) / calc(var(--rp) * ${LINE_H}) Metro, monospace;
  }
  #journal.on { display: flex; }
  /* Examinando un objeto, el texto va abajo y el objeto se ve detrás */
  #journal.examine { align-items: flex-end; background: none; }
  #journal.examine .sheet { margin-bottom: 2vh; }
  #journal .sheet {
    --paper: #14120d; --ink: #cfc6a2; --edge: #5a5238; --mark: #e0503c; --hand: #9fb0e0; --dim: #8d865f;
    box-sizing: border-box; width: calc(var(--rp) * ${SHEET_W}); max-width: 96vw; max-height: 96vh;
    overflow: hidden; padding: calc(8 * var(--rp)) calc(${SHEET_PAD} * var(--rp));
    background: var(--paper); color: var(--ink); border: var(--rp) solid var(--edge);
    box-shadow: 0 0 0 var(--rp) #000, 0 0 60px #000; image-rendering: pixelated;
  }
  #journal .sheet.note {
    --paper: #d8cfae; --ink: #2a251c; --edge: #9a8f68; --mark: #8e1a12; --hand: #253a78; --dim: #6c6347;
  }
  #journal .sheet.official {
    --paper: #cdcabd; --ink: #1f1f1b; --edge: #7b776a; --mark: #8e1a12; --hand: #253a78; --dim: #5e5a4d;
    border-top: calc(4 * var(--rp)) double #3a3830;
  }
  #journal .sheet.letter {
    --paper: #e0d8be; --ink: #2b231a; --edge: #a8996f; --mark: #8e1a12; --hand: #31386e; --dim: #6e6248;
  }
  #journal .sheet.diary {
    --paper: #d5ccaa; --ink: #1f2740; --edge: #4a3b2c; --mark: #8e1a12; --hand: #5a1f1a; --dim: #676047;
    border-left: calc(7 * var(--rp)) solid #33404a;
    background-image: linear-gradient(90deg, transparent calc(6 * var(--rp)),
      rgba(140,30,20,0.55) calc(6 * var(--rp)), rgba(140,30,20,0.55) calc(7 * var(--rp)),
      transparent calc(7 * var(--rp)));
  }
  #journal .sheet.antique {
    --paper: #bfa474; --ink: #2c1b0c; --edge: #6e5530; --mark: #7a1208; --hand: #3a1c44; --dim: #5c4526;
    background-image: radial-gradient(ellipse at 80% 20%, rgba(90,55,20,0.28), transparent 45%),
      radial-gradient(ellipse at 15% 85%, rgba(70,40,15,0.35), transparent 50%);
  }
  #journal .sheet.press {
    --paper: #c6c3b6; --ink: #151518; --edge: #6c6a62; --mark: #8e1a12; --hand: #253a78; --dim: #4d4b44;
    border-top: calc(3 * var(--rp)) solid #1b1b1d; border-bottom: calc(3 * var(--rp)) double #1b1b1d;
  }
  #journal .sheet.press .head { border-bottom: var(--rp) solid var(--ink); }
  #journal .sheet.press .head + .head { border-top: 0; }
  #journal .sheet.book {
    --paper: #ddd3b4; --ink: #241e14; --edge: #5a2420; --mark: #8e1a12; --hand: #253a78; --dim: #6c6044;
    border-width: calc(3 * var(--rp));
    background-image: linear-gradient(90deg, rgba(60,40,10,0.35), transparent 12%);
  }
  #journal .sheet.ledger {
    --paper: #c5cbb4; --ink: #1c2418; --edge: #3c4a30; --mark: #8e1a12; --hand: #253a78; --dim: #525c44;
    background-image: repeating-linear-gradient(transparent 0 calc(12 * var(--rp)),
      rgba(40,70,60,0.22) calc(12 * var(--rp)) calc(13 * var(--rp)));
  }
  #journal .sheet.wall {
    --paper: #2b2824; --ink: #d9d2c0; --edge: #14120f; --mark: #e0503c; --hand: #b9a86a; --dim: #8d877a;
    background-image: repeating-linear-gradient(transparent 0 calc(16 * var(--rp)),
      rgba(0,0,0,0.45) calc(16 * var(--rp)) calc(17 * var(--rp)));
  }
  #journal .sheet.tape {
    --paper: #cfcab6; --ink: #22201a; --edge: #3f3b30; --mark: #8e1a12; --hand: #253a78; --dim: #625d4c;
    border-left: calc(5 * var(--rp)) solid #2a2722;
  }
  #journal .sheet.board {
    --paper: #d9d0ae; --ink: #2a251c; --edge: #6b4a2c; --mark: #8e1a12; --hand: #253a78; --dim: #6c6347;
    border-width: calc(6 * var(--rp));
  }
  #journal h2 {
    margin: 0 0 calc(4 * var(--rp)); padding-bottom: calc(2 * var(--rp)); font: inherit;
    text-align: center; color: var(--dim); border-bottom: var(--rp) solid var(--edge);
  }
  #journal .line { white-space: pre; min-height: calc(${LINE_H} * var(--rp)); }
  #journal .line.head { text-align: center; }
  #journal .line.sub { text-align: center; color: var(--dim); }
  #journal .line.hand { color: var(--hand); padding-left: calc(6 * var(--rp)); }
  #journal .line.sign { text-align: right; }
  #journal .mark { color: var(--mark); }
  #journal .tabs { display: flex; gap: calc(8 * var(--rp)); margin: 0 0 calc(4 * var(--rp)); color: var(--dim); }
  #journal .tabs .on { color: var(--ink); border-bottom: var(--rp) solid var(--ink); }
  #journal .row { white-space: pre; overflow: hidden; padding-left: calc(8 * var(--rp)); }
  #journal .row.group { padding-left: 0; color: var(--dim); }
  #journal .row.sel { background: var(--ink); color: var(--paper); }
  #journal canvas {
    display: block; margin: 0 auto; max-width: 100%; max-height: 66vh; object-fit: contain;
    image-rendering: pixelated;
  }
  #journal .count { margin-top: calc(5 * var(--rp)); text-align: center; color: var(--dim); }
  #journal .foot { margin-top: calc(3 * var(--rp)); text-align: center; color: var(--dim); }
`;

/** Lo que se lee: un título, su texto con marcas y el papel. */
export interface Doc {
  title: string;
  body: string;
  style: DocStyle;
}

export type ReaderKey = 'up' | 'down' | 'left' | 'right' | 'interact';

export type MapProvider = () => { view: MapView; seed: number; here: StationId | null };

interface Sheet {
  title: string;
  style: DocStyle;
  lines: DocLine[];
}

const GROUPS: readonly DocGroup[] = [
  'known',
  'marta',
  'ortega',
  'revisor',
  'tapes',
  'press',
  'notes',
  'things',
  'boards',
  'hints',
];
const THREADS: readonly DocGroup[] = ['marta', 'ortega', 'revisor'];
/** Capítulos de cada hilo (uno por nivel). */
const CHAPTERS = 5;

export class JournalPanel {
  private readonly root = document.createElement('div');
  private readonly sheet = document.createElement('div');
  private mode: 'closed' | 'reading' | 'examine' | 'diary' = 'closed';
  private view: 'list' | 'doc' | 'map' = 'list';
  private pages: Sheet[] = [];
  private page = 0;
  private fresh = false;
  /** Las entradas del diario en el orden del índice, y cuál está señalada. */
  private entries: JournalPage[] = [];
  private selected = 0;
  private map: MapProvider | null = null;

  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root.id = 'journal';
    this.sheet.className = 'sheet';
    this.root.append(this.sheet);
    document.body.append(this.root);
  }

  /** `true` mientras el panel está abierto: el jugador no se mueve mientras lee. */
  get isOpen(): boolean {
    return this.mode !== 'closed';
  }

  /** `true` mientras se examina un objeto. */
  get isExamining(): boolean {
    return this.mode === 'examine';
  }

  /** Abre un documento recién cogido. */
  read(doc: Doc, fresh: boolean): void {
    this.readSeries([doc], fresh);
  }

  /** Varios papeles seguidos (un tablón): cada uno empieza en su página. */
  readSeries(docs: readonly Doc[], fresh: boolean): void {
    this.mode = 'reading';
    this.open(docs, fresh);
  }

  /** Como `read`, pero abajo y dejando ver el objeto que se está examinando. */
  examine(doc: Doc, fresh: boolean): void {
    this.mode = 'examine';
    this.open([doc], fresh);
  }

  /** Abre o cierra el diario. `map` da el mapa descubierto en el momento de dibujarlo. */
  toggleDiary(pages: JournalPage[], map: MapProvider): void {
    if (this.mode === 'diary') return this.close();
    this.openDiary(pages, map, 'list');
  }

  /** Abre el diario directamente por el mapa (al consultar un plano de pared). */
  openMap(pages: JournalPage[], map: MapProvider): void {
    this.openDiary(pages, map, 'map');
  }

  close(): void {
    this.mode = 'closed';
    this.root.classList.remove('on', 'examine');
  }

  /** Una tecla con el panel abierto. `turn` = se ha pasado de hoja (para que suene). */
  press(key: ReaderKey): 'turn' | 'close' | null {
    if (this.mode === 'closed') return null;
    if (this.mode === 'diary' && this.view !== 'doc') return this.pressDiary(key);
    const last = this.page >= this.pages.length - 1;
    // Con un objeto en la mano, las flechas lo giran: las hojas pasan con la tecla de usar
    if (this.mode === 'examine' && key !== 'interact') return null;
    if (key === 'left') return this.turn(-1);
    if (key === 'right') return this.turn(1);
    if (this.mode === 'diary' && (key === 'up' || key === 'down')) return this.back();
    if (key !== 'interact') return null;
    if (!last) return this.turn(1);
    if (this.mode === 'diary') return this.back();
    this.close();
    return 'close';
  }

  private pressDiary(key: ReaderKey): 'turn' | 'close' | null {
    if (key === 'left' || key === 'right') {
      this.view = this.view === 'map' ? 'list' : 'map';
      this.render();
      return 'turn';
    }
    if (this.view === 'map' || this.entries.length === 0) {
      if (key !== 'interact') return null;
      this.close();
      return 'close';
    }
    if (key === 'interact') {
      const entry = this.entries[this.selected]!;
      this.view = 'doc';
      this.paginate([{ title: entry.title, body: entry.body, style: entry.style }]);
      this.render();
      return 'turn';
    }
    const step = key === 'up' ? -1 : 1;
    this.selected = (this.selected + step + this.entries.length) % this.entries.length;
    this.render();
    return 'turn';
  }

  private back(): 'turn' {
    this.view = 'list';
    this.render();
    return 'turn';
  }

  private turn(delta: number): 'turn' | null {
    const next = Math.max(0, Math.min(this.pages.length - 1, this.page + delta));
    if (next === this.page) return null;
    this.page = next;
    this.render();
    return 'turn';
  }

  private open(docs: readonly Doc[], fresh: boolean): void {
    this.fresh = fresh;
    this.view = 'doc';
    this.paginate(docs);
    this.render();
  }

  private openDiary(pages: JournalPage[], map: MapProvider, view: 'list' | 'map'): void {
    this.mode = 'diary';
    this.view = view;
    this.map = map;
    this.fresh = false;
    this.entries = [...pages].sort(
      (a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.order - b.order,
    );
    // Se abre señalando lo último que se ha leído
    const latest = pages.at(-1);
    this.selected = Math.max(0, latest ? this.entries.indexOf(latest) : 0);
    this.render();
  }

  /** El punto de la letra del lector: entero, para que los píxeles caigan limpios. */
  private unit(): number {
    return Math.max(currentUiScale(), Math.floor(window.innerHeight / READER_STEP));
  }

  private rows(examine = this.mode === 'examine'): number {
    const height = (window.innerHeight * (examine ? 0.46 : 0.96)) / this.unit();
    return Math.max(4, Math.min(examine ? 7 : MAX_ROWS, Math.floor((height - CHROME_H) / LINE_H)));
  }

  private cols(): number {
    const width = Math.min(SHEET_W, (window.innerWidth * 0.96) / this.unit());
    return Math.max(20, Math.floor((width - 2 * SHEET_PAD - 8) / ADVANCE));
  }

  private paginate(docs: readonly Doc[]): void {
    this.root.style.setProperty('--rp', `${this.unit()}px`);
    this.pages = docs.flatMap((doc) =>
      layoutDocument(doc.body, this.cols(), this.rows()).map((lines) => ({
        // Un periódico ya trae su cabecera: ponerle otro título encima la repite
        title: doc.style === 'press' && doc.body.startsWith('## ') ? '' : doc.title,
        style: doc.style,
        lines,
      })),
    );
    this.page = 0;
  }

  private render(): void {
    this.root.style.setProperty('--rp', `${this.unit()}px`);
    this.root.classList.toggle('examine', this.mode === 'examine');
    if (this.mode === 'diary' && this.view === 'map') this.renderMap();
    else if (this.mode === 'diary' && this.view === 'list') this.renderList();
    else this.renderPage();
    this.root.classList.add('on');
  }

  private renderPage(): void {
    const sheet = this.pages[this.page]!;
    const content: HTMLElement[] = sheet.title ? [div('', sheet.title, 'h2')] : [];
    for (const line of sheet.lines) {
      const row = div(`line ${line.kind}`);
      for (const span of line.spans) row.append(div(span.mark ? 'mark' : '', span.text, 'span'));
      content.push(row);
    }
    const last = this.page >= this.pages.length - 1;
    const use = `[${keyLabel('interact')}]`;
    const parts: string[] = [];
    if (this.pages.length > 1) {
      const left = this.page > 0 ? '<' : ' ';
      const right = last ? ' ' : '>';
      content.push(div('count', `${left}  ${this.page + 1} / ${this.pages.length}  ${right}`));
      if (this.mode !== 'examine')
        parts.push(t('journal.flip', { keys: `[${keyLabel('left')}]/[${keyLabel('right')}]` }));
    }
    if (this.mode === 'examine') {
      const keys = `[${keyLabel('forward')}][${keyLabel('left')}][${keyLabel('back')}][${keyLabel('right')}]`;
      parts.push(t('journal.turn', { keys }));
    }
    if (!last) parts.push(t('journal.next', { key: use }));
    else if (this.mode === 'diary') parts.push(t('journal.back', { key: use }));
    else parts.push(t('journal.close', { key: use }));
    content.push(div('foot', parts.join('  ·  ')));
    if (this.fresh) content.push(div('foot', t('journal.noted')));
    this.show(sheet.style, content);
  }

  private renderList(): void {
    const content: HTMLElement[] = [this.tabs()];
    if (this.entries.length === 0) content.push(div('line', t('journal.empty')));
    // El índice con sus cabeceras; se enseña el tramo en el que está la señalada
    const rows: HTMLElement[] = [];
    let at = 0;
    let group: DocGroup | null = null;
    this.entries.forEach((entry, i) => {
      if (entry.group !== group) {
        group = entry.group;
        const found = this.entries.filter((e) => e.group === group && e.order > 0).length;
        const label = t(`journal.group.${group}`);
        rows.push(
          div('row group', THREADS.includes(group) ? `${label}  ${found}/${CHAPTERS}` : label),
        );
      }
      if (i === this.selected) at = rows.length;
      rows.push(div(i === this.selected ? 'row sel' : 'row', entry.title));
    });
    const size = this.rows(false) + 2;
    const from = Math.max(0, Math.min(rows.length - size, at - Math.floor(size / 2)));
    content.push(...rows.slice(from, from + size));
    const nav = `[${keyLabel('forward')}]/[${keyLabel('back')}]`;
    const side = `[${keyLabel('left')}]/[${keyLabel('right')}]`;
    content.push(
      div(
        'foot',
        this.entries.length
          ? t('journal.listHelp', { keys: nav, key: `[${keyLabel('interact')}]` })
          : '',
      ),
      div(
        'foot',
        `${t('journal.toMap', { keys: side })}  ·  ${t('journal.close', { key: `[${keyLabel('journal')}]` })}`,
      ),
    );
    this.show('thing', content);
  }

  private renderMap(): void {
    // Un píxel del lienzo por píxel de pantalla: el mapa ocupa el ancho de la hoja sin reescalar
    const px = this.unit();
    const width = (SHEET_W - 2 * SHEET_PAD) * px;
    const height = Math.round((width * MAP_H) / MAP_W);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const data = this.map?.();
    const ctx = canvas.getContext('2d');
    if (data && ctx) {
      drawMap(ctx, data.view, data.seed, data.here, width / MAP_W, Math.max(1, px - 1));
    }
    const side = `[${keyLabel('left')}]/[${keyLabel('right')}]`;
    this.show('thing', [
      this.tabs(),
      canvas,
      div('foot', t('journal.mapHelp')),
      div(
        'foot',
        `${t('journal.toNotes', { keys: side })}  ·  ${t('journal.close', { key: `[${keyLabel('journal')}]` })}`,
      ),
    ]);
  }

  private tabs(): HTMLElement {
    const bar = div('tabs');
    for (const [id, label] of [
      ['list', t('journal.notes')],
      ['map', t('journal.map')],
    ] as const)
      bar.append(div(this.view === id ? 'on' : '', label, 'span'));
    return bar;
  }

  private show(style: DocStyle, content: HTMLElement[]): void {
    this.sheet.className = `sheet ${style}`;
    this.sheet.replaceChildren(...content);
  }
}

function div(className: string, text = '', tag = 'div'): HTMLElement {
  return Object.assign(document.createElement(tag), { className, textContent: text });
}
