import { keyLabel } from '../core/bindings';
import {
  LOCK_PINS,
  ORDER_COUNT,
  PIPE_W,
  TICKET_COUNT,
  type Minigame,
  type MinigameKind,
  type Press,
} from '../gen/minigames';
import {
  CIRCUITS,
  ENERGY_FUSES,
  KEYPAD,
  LOADS,
  RECORDINGS,
  SECTOR_SWITCHES,
  type ControlGame,
  type SectorBoard,
} from '../gen/controlRooms';
import { lineWidth, paintText } from '../world/signFont';

/**
 * Pantalla de los minipuzles: un lienzo de 240×160 ampliado sin suavizar. Con el ratón capturado
 * no hay puntero del sistema, así que dibuja el suyo; con teclado o mando se salta de un objetivo
 * a otro. El reloj sigue corriendo (como con el inventario y el diario).
 */

const W = 240;
const H = 160;
/** Segundos que se enseña el puzle resuelto antes de cerrarse. */
const DONE_SECONDS = 0.8;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Lo que ha hecho el jugador este fotograma. */
export interface MinigameInput {
  dx: number;
  dy: number;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  press: boolean;
  close: boolean;
}

/** Algo que ha pasado en el puzle y tiene que sonar. `lit`: la muestra enciende un botón. */
export interface PuzzleCue {
  kind: MinigameKind | ControlGame['kind'];
  event: 'ok' | 'wrong' | 'solved' | 'lit';
  target: number;
}

type Game = Minigame | ControlGame;

/** La fuente de píxeles no pinta tildes ni eñes. */
const caps = (text: string): string => text.toUpperCase();

const TITLES: Record<Game['kind'], { title: string; help: string }> = {
  cables: { title: 'Cables sueltos', help: 'Une cada cabo con su borne' },
  switches: { title: 'Cuadro de luces', help: 'Enciende las nueve: cada tecla cambia sus vecinas' },
  pipes: { title: 'Tuberías', help: 'Gira los tramos hasta que el agua salga por el otro lado' },
  tune: { title: 'Interfono', help: 'Ajusta la onda hasta calcar la de fondo' },
  lock: { title: 'Cerradura', help: 'Pulsa cuando la aguja pase por la marca' },
  sequence: { title: 'Botonera', help: 'Mira la secuencia y repítela' },
  order: { title: 'Purga de válvulas', help: 'Pulsa del 1 al 10 en orden' },
  tickets: { title: 'Billetes perdidos', help: 'Cada billete, a la caja de su marca' },
  code: { title: 'Sala de control', help: 'Introduce el código de cuatro cifras' },
  stations: { title: 'Sala de control', help: 'Pulsa las estaciones de la línea en su orden' },
  energy: { title: 'Sala de control', help: 'Reparte los tres fusibles: las cuatro luces' },
  observe: { title: 'Sala de control', help: 'Una grabación no es como el parte: ese es el andén' },
  cab: { title: 'Cabina del tren de mantenimiento', help: 'Elige destino: arranca al momento' },
  sector: {
    title: 'Mapa del sector',
    help: '◀ estás aquí · ▼ bajada · Lo que acciones se queda así',
  },
};

const WIRE = ['#e0483a', '#e8c53a', '#3f7ae0', '#46c060'];
const PAD_COLORS = [
  ['#7a241c', '#ff6a55'],
  ['#6a5814', '#ffe060'],
  ['#1c3a72', '#6aa4ff'],
  ['#1c5c2e', '#6aec8a'],
];

/** Marcas de 7×7, para que los colores no sean la única pista. */
const MARKS = [
  ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'],
  ['#######', '#######', '#######', '#######', '#######', '#######', '#######'],
  ['...#...', '...#...', '..###..', '..###..', '.#####.', '.#####.', '#######'],
  ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
];

const CSS = /* css */ `
  #minigame {
    position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
    background: rgba(0,0,0,0.6); pointer-events: none;
    font: calc(var(--px) * 10) / 1.2 Metro, monospace;
  }
  #minigame.on { display: flex; }
  #minigame .box {
    padding: calc(4 * var(--px)) calc(6 * var(--px)); background: #14120d; border: 2px solid #5a5238; color: #cfc6a2;
    box-shadow: 0 0 0 2px #000, 0 0 40px #000; text-align: center;
  }
  #minigame h2 { margin: 0; font: inherit; color: #e8dfae; }
  #minigame p { margin: 0 0 calc(2 * var(--px)); max-width: min(720px, 84vw, 96vh); }
  #minigame canvas {
    display: block; width: min(720px, 84vw, 96vh, 108vh - 90 * var(--px)); aspect-ratio: 3 / 2;
    margin: 0 auto;
    image-rendering: pixelated; border: 2px solid #3a3524;
  }
  #minigame .foot { margin-top: calc(2 * var(--px)); max-width: min(720px, 84vw, 96vh); color: #7d7656; }
`;

/** Iconos del mapa del sector, punto a punto. */
const ICONS = {
  bulb: ['..###..', '.#####.', '.#####.', '.#####.', '..###..', '..###..', '...#...'],
  closed: ['#######', '#######', '.......', '#######', '.......', '#######', '#######'],
  open: ['#######', '#######', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#'],
  here: ['...#', '..##', '.###', '####', '.###', '..##', '...#'],
  down: ['..###..', '..###..', '..###..', '#######', '.#####.', '..###..', '...#...'],
} as const;

/** Texto alineado a la izquierda con la fuente de píxeles. */
function paintLeft(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
): void {
  ctx.fillStyle = color;
  paintText(ctx, text, Math.round(x), Math.round(y));
}

export class MinigamePanel {
  private readonly root = document.createElement('div');
  private readonly title = document.createElement('h2');
  private readonly help = document.createElement('p');
  private readonly foot = document.createElement('div');
  private readonly canvas = Object.assign(document.createElement('canvas'), {
    width: W,
    height: H,
  });
  private readonly ctx = this.canvas.getContext('2d')!;
  private game: Game | null = null;
  private onSolved: (() => void) | null = null;
  private cursor = { x: W / 2, y: H / 2 };
  private focus = -1;
  private done = 0;
  /** Segundos que queda el marco en rojo tras fallar. */
  private wrong = 0;
  /** Botón de la botonera recién pulsado y cuánto le queda encendido. */
  private tapped = { target: -1, time: 0 };
  /** Botón que enseñaba la botonera en el fotograma anterior. */
  private lit = -1;

  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root.id = 'minigame';
    const box = document.createElement('div');
    box.className = 'box';
    this.foot.className = 'foot';
    box.append(this.title, this.help, this.canvas, this.foot);
    this.root.append(box);
    document.body.append(this.root);
  }

  get isOpen(): boolean {
    return this.game !== null;
  }

  open(game: Game, onSolved: () => void): void {
    this.game = game;
    this.onSolved = onSolved;
    this.done = 0;
    this.wrong = 0;
    this.tapped = { target: -1, time: 0 };
    if (game.kind === 'sequence') game.replay();
    this.focus = 0;
    this.pointAt(0);
    this.title.textContent = TITLES[game.kind].title;
    this.help.textContent = TITLES[game.kind].help;
    this.foot.textContent = `Ratón o [${keyLabel('left')}][${keyLabel('forward')}][${keyLabel('back')}][${keyLabel('right')}] elegir  ·  [${keyLabel('interact')}] o clic pulsar  ·  [${keyLabel('inventory')}] salir`;
    this.root.classList.add('on');
    this.draw();
  }

  close(): void {
    this.game = null;
    this.onSolved = null;
    this.root.classList.remove('on');
  }

  /** Un fotograma: devuelve lo que ha pasado, para el sonido. */
  update(dt: number, input: MinigameInput): PuzzleCue | null {
    const game = this.game;
    if (!game) return null;
    if (this.done > 0) {
      this.done -= dt;
      if (this.done <= 0) {
        const solved = this.onSolved;
        this.close();
        solved?.();
      }
      return null;
    }
    if (input.close) {
      this.close();
      return null;
    }

    game.update(dt);
    this.wrong = Math.max(0, this.wrong - dt);
    this.tapped.time = Math.max(0, this.tapped.time - dt);

    const rects = this.targets();
    if (input.dx || input.dy) {
      this.cursor.x = Math.max(0, Math.min(W - 1, this.cursor.x + input.dx * 0.4));
      this.cursor.y = Math.max(0, Math.min(H - 1, this.cursor.y + input.dy * 0.4));
      this.focus = rects.findIndex(
        (r) =>
          this.cursor.x >= r.x &&
          this.cursor.x < r.x + r.w &&
          this.cursor.y >= r.y &&
          this.cursor.y < r.y + r.h,
      );
    }
    if (input.left) this.step(-1, 0);
    if (input.right) this.step(1, 0);
    if (input.up) this.step(0, -1);
    if (input.down) this.step(0, 1);

    let cue: PuzzleCue | null = null;
    const lit = game.kind === 'sequence' ? game.lit : -1;
    if (lit >= 0 && lit !== this.lit) cue = { kind: game.kind, event: 'lit', target: lit };
    this.lit = lit;
    if (input.press && this.focus >= 0) {
      const press: Press = game.press(this.focus);
      if (press === 'wrong') this.wrong = 0.35;
      if (press !== 'none') {
        this.tapped = { target: this.focus, time: 0.2 };
        cue = { kind: game.kind, event: press, target: this.focus };
      }
      if (game.solved) {
        this.done = DONE_SECONDS;
        cue = { kind: game.kind, event: 'solved', target: this.focus };
      }
    }
    this.draw();
    return cue;
  }

  /** Lleva el puntero a un objetivo, hacia una esquina para no tapar lo que tiene escrito. */
  private pointAt(target: number): void {
    const r = this.targets()[target];
    if (r) this.cursor = { x: r.x + r.w * 0.76, y: r.y + r.h * 0.66 };
  }

  /** Salta al objetivo más cercano en esa dirección. */
  private step(dx: number, dy: number): void {
    const rects = this.targets();
    let best = -1;
    let score = Infinity;
    const here = rects[this.focus];
    const from = here ? { x: here.x + here.w / 2, y: here.y + here.h / 2 } : this.cursor;
    rects.forEach((r, i) => {
      const x = r.x + r.w / 2 - from.x;
      const y = r.y + r.h / 2 - from.y;
      const ahead = x * dx + y * dy;
      if (ahead < 1) return;
      const s = ahead + Math.abs(x * dy - y * dx) * 2;
      if (s < score) {
        score = s;
        best = i;
      }
    });
    if (best < 0) return;
    this.focus = best;
    this.pointAt(best);
  }

  /** Zonas pulsables del puzle: el índice es el objetivo. */
  private targets(): Rect[] {
    const g = this.game;
    if (!g) return [];
    const grid = (n: number, cols: number, x: number, y: number, size: number, pitch: number) =>
      Array.from({ length: n }, (_, i) => ({
        x: x + (i % cols) * pitch,
        y: y + Math.floor(i / cols) * pitch,
        w: size,
        h: size,
      }));
    switch (g.kind) {
      case 'cables':
        return Array.from({ length: 8 }, (_, i) => ({
          x: i < 4 ? 14 : 196,
          y: 8 + (i % 4) * 37,
          w: 30,
          h: 32,
        }));
      case 'switches':
        return grid(9, 3, 62, 22, 36, 40);
      case 'pipes':
        return grid(g.cells.length, PIPE_W, 48, 26, 36, 36);
      case 'tune':
        return [20, 68, 132, 180].map((x) => ({ x, y: 118, w: 40, h: 30 }));
      case 'lock':
        return [{ x: 0, y: 0, w: W, h: H }];
      case 'sequence':
        return Array.from({ length: 4 }, (_, i) => ({
          x: 52 + (i % 2) * 72,
          y: 20 + Math.floor(i / 2) * 64,
          w: 64,
          h: 58,
        }));
      case 'order':
        return Array.from({ length: ORDER_COUNT }, (_, i) => ({
          x: 14 + (i % 5) * 44,
          y: 36 + Math.floor(i / 5) * 52,
          w: 36,
          h: 36,
        }));
      case 'tickets':
        return [0, 1, 2].map((i) => ({ x: 20 + i * 72, y: 100, w: 56, h: 44 }));
      case 'code':
        // Teclado de teléfono: 1–9 y, debajo, borrar y 0
        return KEYPAD.map((_, i) => ({
          x: 54 + (i % 3) * 46,
          y: 40 + Math.floor(i / 3) * 29,
          w: 40,
          h: 25,
        }));
      case 'stations':
        return g.names.map((_, i) => ({ x: 34, y: 24 + i * 22, w: 172, h: 19 }));
      case 'cab':
        return g.stops.map((_, i) => ({ x: 34, y: 24 + i * 22, w: 172, h: 19 }));
      case 'energy':
        return Array.from({ length: CIRCUITS }, (_, i) => ({
          x: 16 + i * 43,
          y: 78,
          w: 36,
          h: 52,
        }));
      case 'observe':
        // El parte, las cuatro grabaciones y, debajo, los cuatro andenes
        return [
          ...Array.from({ length: RECORDINGS + 1 }, (_, i) => ({
            x: 6 + i * 46,
            y: 82,
            w: 42,
            h: 28,
          })),
          ...Array.from({ length: RECORDINGS }, (_, i) => ({
            x: 14 + i * 55,
            y: 120,
            w: 48,
            h: 28,
          })),
        ];
      case 'sector':
        return [
          { x: 6, y: 126, w: 50, h: 24 },
          { x: 60, y: 126, w: 70, h: 24 },
          { x: 134, y: 126, w: 100, h: 24 },
        ];
    }
  }

  private fill(color: string, x: number, y: number, w: number, h: number): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  private text(text: string, cx: number, y: number, color = '#e8dfae'): void {
    this.ctx.fillStyle = color;
    paintText(this.ctx, text, Math.round(cx - lineWidth(text) / 2), Math.round(y));
  }

  private mark(shape: number, x: number, y: number, color: string, scale = 1): void {
    MARKS[shape]!.forEach((row, j) => {
      for (let i = 0; i < row.length; i++)
        if (row[i] === '#') this.fill(color, x + i * scale, y + j * scale, scale, scale);
    });
  }

  /** El mapa del sector: una fila por estación, una columna por línea y los tres mandos. */
  private icon(name: keyof typeof ICONS, x: number, y: number, color: string): void {
    ICONS[name].forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '#') this.fill(color, x + i, y + j, 1, 1);
    });
  }

  private drawSector(board: SectorBoard, rects: Rect[]): void {
    const { info } = board;
    const state = info.state();
    const [light, shutters, master] = state;
    const rowY = (i: number): number => 16 + i * 17;
    this.text(`SECTOR -${info.level}`, W / 2, 4);
    const lineX = (l: number): number => 176 + l * 20;
    info.lines.forEach((stops, l) => {
      const color = WIRE[l % WIRE.length]!;
      const rows = [...stops].sort((a, b) => a - b);
      const x = lineX(l);
      this.fill(color, x + 2, rowY(rows[0]!) + 3, 2, rowY(rows.at(-1)!) - rowY(rows[0]!));
      for (const i of rows) this.fill(color, x, rowY(i) + 1, 6, 6);
    });
    info.stations.forEach((s, i) => {
      const y = rowY(i);
      // La luz y las persianas de la estación
      this.icon('bulb', 6, y + 1, light ? '#ffe060' : '#6a3428');
      this.icon(shutters ? 'open' : 'closed', 17, y + 1, shutters ? '#6aec8a' : '#6a3428');
      paintLeft(this.ctx, caps(s.name), 28, y + 1, s.here ? '#fff6c0' : '#b8ae84');
      if (s.here) this.icon('here', 28 + lineWidth(caps(s.name)) + 4, y + 1, '#fff6c0');
      // La bajada: a donde llevan los trenes de la palanca maestra
      if (s.target) this.icon('down', 162, y + 1, master ? '#ff5a3a' : '#9a4030');
    });
    rects.forEach((r, i) => {
      const on = state[i];
      const red = i === 2;
      this.button(r, on ? (red ? '#8a1c14' : '#1c5c2e') : red ? '#4a1410' : '#2a2618');
      this.text(SECTOR_SWITCHES[i]!, r.x + r.w / 2, r.y + 9, on ? '#fff' : '#e8dfae');
    });
  }

  private button(r: Rect, face = '#2a2618'): void {
    this.fill('#5a5238', r.x, r.y, r.w, r.h);
    this.fill(face, r.x + 2, r.y + 2, r.w - 4, r.h - 4);
  }

  private line(color: string, ax: number, ay: number, bx: number, by: number): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
    for (let i = 0; i <= n; i++)
      this.fill(color, ax + ((bx - ax) * i) / n - 2, ay + ((by - ay) * i) / n - 2, 4, 4);
  }

  private draw(): void {
    const g = this.game;
    if (!g) return;
    const rects = this.targets();
    this.fill('#0d0c08', 0, 0, W, H);

    switch (g.kind) {
      case 'cables': {
        const end = (i: number) => {
          const r = rects[i]!;
          return { x: i < 4 ? r.x + r.w : r.x, y: r.y + r.h / 2 };
        };
        g.linked.forEach((on, color) => {
          if (!on) return;
          const a = end(color);
          const b = end(4 + g.right.indexOf(color));
          this.line(WIRE[color]!, a.x, a.y, b.x, b.y);
        });
        if (g.selected >= 0) {
          const a = end(g.selected);
          this.line(WIRE[g.selected]!, a.x, a.y, this.cursor.x, this.cursor.y);
        }
        rects.forEach((r, i) => {
          const color = i < 4 ? i : g.right[i - 4]!;
          this.button(r, g.linked[color] ? '#3a3524' : '#1d1a10');
          this.mark(color, r.x + 8, r.y + 9, WIRE[color]!, 2);
        });
        break;
      }
      case 'switches':
        rects.forEach((r, i) => {
          this.button(r, g.lights[i] ? '#d8b840' : '#1a1a20');
          this.fill(g.lights[i] ? '#fff2a8' : '#33333c', r.x + 12, r.y + 12, 12, 12);
        });
        break;
      case 'pipes': {
        const wet = g.wet();
        rects.forEach((r, i) => {
          this.button(r, '#1d1a10');
          const mask = g.cells[i]!;
          const color = wet.has(i) ? '#4aa8ff' : '#8a8a78';
          const [cx, cy] = [r.x + 18, r.y + 18];
          this.fill(color, cx - 5, cy - 5, 10, 10);
          if (mask & 1) this.fill(color, cx - 5, r.y, 10, 18);
          if (mask & 2) this.fill(color, cx, cy - 5, 18, 10);
          if (mask & 4) this.fill(color, cx - 5, cy, 10, 18);
          if (mask & 8) this.fill(color, r.x, cy - 5, 18, 10);
        });
        const inY = 26 + g.inRow * 36 + 13;
        const outY = 26 + g.outRow * 36 + 13;
        this.fill('#4aa8ff', 20, inY, 28, 10);
        this.fill(g.solved ? '#4aa8ff' : '#8a8a78', 192, outY, 28, 10);
        this.text('AGUA', 26, inY - 10, '#4aa8ff');
        this.text('SALIDA', 214, outY - 10);
        break;
      }
      case 'tune': {
        this.fill('#0a1a10', 20, 14, 200, 92);
        const wave = (freq: number, amp: number, color: string, size: number) => {
          for (let x = 0; x < 200; x++) {
            const y = 60 + Math.sin((x / 200) * Math.PI * 2 * (freq * 0.75)) * amp * 8;
            this.fill(color, 20 + x, y - size / 2, 1, size);
          }
        };
        wave(g.target.freq, g.target.amp, '#2e6a44', 6);
        wave(g.freq, g.amp, g.solved ? '#e8ffb0' : '#6aff9a', 2);
        ['F-', 'F+', 'A-', 'A+'].forEach((label, i) => {
          const r = rects[i]!;
          this.button(r);
          this.text(label, r.x + r.w / 2, r.y + 11);
        });
        break;
      }
      case 'lock': {
        for (let i = 0; i < LOCK_PINS; i++) {
          const x = 72 + i * 36;
          this.fill('#3a3524', x, 16, 24, 48);
          this.fill(i < g.pin ? '#d8b840' : '#6a6450', x + 6, i < g.pin ? 20 : 38, 12, 22);
        }
        this.fill('#5a5238', 18, 92, 204, 24);
        this.fill('#1d1a10', 20, 94, 200, 20);
        const zone = g.zones[g.pin];
        if (zone)
          this.fill('#3a8a4a', 20 + (zone.centre - zone.width / 2) * 200, 94, zone.width * 200, 20);
        this.fill('#ffe9a0', 19 + g.marker * 200, 86, 3, 36);
        this.text(keyLabel('interact').toUpperCase(), W / 2, 136);
        break;
      }
      case 'sequence': {
        rects.forEach((r, i) => {
          const [dim, bright] = PAD_COLORS[i]!;
          const on = g.lit === i || (this.tapped.time > 0 && this.tapped.target === i);
          this.button(r, on ? bright! : dim!);
          this.mark(i, r.x + 25, r.y + 22, on ? '#fff' : '#000', 2);
        });
        for (let n = 0; n < 3; n++)
          this.fill(n < g.round ? '#6aec8a' : '#3a3524', 100 + n * 16, 6, 10, 8);
        this.text(g.solved ? '' : g.playing ? 'MIRA' : 'REPITE', 26, 8);
        break;
      }
      case 'order':
        rects.forEach((r, i) => {
          const n = g.numbers[i]!;
          const done = n < g.next;
          this.button(r, done ? '#1c5c2e' : '#2a2618');
          this.text(String(n), r.x + r.w / 2, r.y + 15, done ? '#6aec8a' : '#e8dfae');
        });
        this.text(`SIGUE ${Math.min(g.next, ORDER_COUNT)}`, W / 2, 12);
        break;
      case 'tickets': {
        this.text(`${g.done}/${TICKET_COUNT}`, W / 2, 8);
        const current = g.queue[g.done];
        if (current !== undefined) {
          this.fill('#d8d0a8', 86, 28, 68, 48);
          this.fill('#b8ae84', 90, 32, 60, 2);
          this.mark(current, 106, 38, WIRE[current]!, 4);
        }
        rects.forEach((r, i) => {
          this.button(r);
          this.mark(i, r.x + 21, r.y + 14, WIRE[i]!, 2);
        });
        break;
      }
      case 'code': {
        for (let i = 0; i < g.code.length; i++) {
          const x = 76 + i * 23;
          this.fill('#0a1a10', x, 10, 19, 22);
          const digit = g.entered[i] ?? (g.solved ? g.code[i] : '-');
          this.text(digit ?? '-', x + 10, 18, '#6aff9a');
        }
        rects.forEach((r, i) => {
          this.button(r);
          const key = KEYPAD[i]!;
          this.text(key === 'C' ? 'BORRAR' : key, r.x + r.w / 2, r.y + 9);
        });
        break;
      }
      case 'stations': {
        this.text(`LÍNEA ${caps(g.line)}`, W / 2, 10);
        rects.forEach((r, i) => {
          const at = g.pressed.indexOf(i);
          this.button(r, at >= 0 ? '#1c5c2e' : '#2a2618');
          this.text(caps(g.names[i]!), r.x + r.w / 2, r.y + 6, at >= 0 ? '#6aec8a' : '#e8dfae');
          if (at >= 0) this.text(String(at + 1), r.x + 10, r.y + 6, '#6aec8a');
        });
        break;
      }
      case 'cab': {
        this.text('DESTINO', W / 2, 10);
        rects.forEach((r, i) => {
          const chosen = g.chosen === g.stops[i]!.id;
          this.button(r, chosen ? '#1c5c2e' : '#2a2618');
          this.text(caps(g.stops[i]!.name), r.x + r.w / 2, r.y + 6, chosen ? '#6aec8a' : '#e8dfae');
        });
        break;
      }
      case 'energy': {
        this.text(`FUSIBLES ${ENERGY_FUSES - g.used}`, W / 2, 8);
        for (let i = 0; i < LOADS; i++) {
          const x = 62 + i * 34;
          const on = (g.lit & (1 << i)) !== 0;
          this.fill('#3a3524', x, 24, 24, 24);
          this.fill(on ? '#ffe060' : '#1a1a20', x + 3, 27, 18, 18);
          this.fill(on ? '#d8b840' : '#33333c', x + 11, 48, 2, 14);
        }
        this.fill('#3a3524', 34, 62, 172, 3);
        rects.forEach((r, i) => {
          const fused = (g.set & (1 << i)) !== 0;
          this.button(r, '#1d1a10');
          // La palanca y, en el portafusibles, el fusible si lo lleva
          this.fill('#5a5238', r.x + 14, r.y + 8, 8, 24);
          this.fill(fused ? '#6aec8a' : '#8a3a30', r.x + 9, fused ? r.y + 8 : r.y + 24, 18, 8);
          this.fill(fused ? '#ffe14a' : '#0d0c08', r.x + 12, r.y + 38, 12, 6);
          this.text(String(i + 1), r.x + r.w / 2, r.y + 56);
        });
        break;
      }
      case 'observe': {
        this.fill('#0a1a10', 6, 6, 228, 68);
        this.text(
          g.channel < 0 ? '...' : g.channel === 0 ? 'PARTE OFICIAL' : `GRABACION ${g.channel}`,
          W / 2,
          12,
          '#6aff9a',
        );
        g.playing.forEach((line, i) => this.text(line, W / 2, 30 + i * 13));
        rects.forEach((r, i) => {
          this.button(r, i === g.channel ? '#1c5c2e' : '#2a2618');
          const label = i === 0 ? 'PARTE' : i <= RECORDINGS ? `OIR ${i}` : `VIA ${i - RECORDINGS}`;
          this.text(label, r.x + r.w / 2, r.y + 11);
        });
        break;
      }
      case 'sector':
        this.drawSector(g, rects);
        break;
    }

    // Objetivo elegido, fallo, resuelto y puntero
    const r = rects[this.focus];
    if (r && g.kind !== 'lock') {
      this.ctx.strokeStyle = '#fff6c0';
      this.ctx.strokeRect(r.x - 0.5, r.y - 0.5, r.w + 1, r.h + 1);
    }
    if (this.wrong > 0) {
      this.ctx.strokeStyle = '#ff4a3a';
      this.ctx.lineWidth = 3;
      this.ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
      this.ctx.lineWidth = 1;
    }
    if (g.solved) {
      this.fill('#0d0c08', 70, 68, 100, 24);
      this.text(g.kind === 'cab' ? 'EN MARCHA' : 'ABIERTO', W / 2, 76, '#6aec8a');
    } else if (g.kind !== 'lock') {
      const { x, y } = this.cursor;
      this.fill('#000', x - 1, y - 1, 5, 9);
      this.fill('#fff', x, y, 3, 7);
    }
  }
}
