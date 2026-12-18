import type { WatchTime } from '../systems/watch';

/**
 * La esfera del reloj de pulsera: un dibujo de 64×64 px, ampliado sin suavizar, que asoma por la
 * esquina mientras se mantiene la tecla. Sin números: se lee por las agujas. Solo DOM.
 */

const SIZE = 64;
const CSS = /* css */ `
  #watch {
    position: fixed; right: 4vw; bottom: 0; width: min(30vh, 256px); height: min(30vh, 256px);
    image-rendering: pixelated; pointer-events: none;
    transform: translateY(105%); transition: transform 0.18s ease-out;
  }
  #watch.on { transform: translateY(0); }
`;

export class WatchFace {
  private readonly canvas = Object.assign(document.createElement('canvas'), {
    id: 'watch',
    width: SIZE,
    height: SIZE,
  });
  private key = '';

  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    document.body.append(this.canvas);
  }

  /** Lo enseña con la hora `time`, o lo baja (`null`). `light` (0..1): cuánto se ve la esfera. */
  show(time: WatchTime | null, light = 1): void {
    this.canvas.classList.toggle('on', time !== null);
    if (!time) return;
    const dim = Math.round(Math.max(0.35, Math.min(1, light)) * 10) / 10;
    const key = `${time.hour}:${time.minute}:${dim}`;
    if (key === this.key) return;
    this.key = key;
    this.canvas.style.filter = `brightness(${dim})`;
    this.draw(time);
  }

  private draw({ hour, minute }: WatchTime): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, SIZE, SIZE);
    // Píxeles a mano: `arc` suaviza los bordes y aquí todo es escalonado
    const disc = (cx: number, cy: number, r: number, color: string): void => {
      ctx.fillStyle = color;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        const half = Math.floor(Math.sqrt(Math.max(0, r * r - (y - cy) ** 2)));
        ctx.fillRect(cx - half, y, half * 2 + 1, 1);
      }
    };
    const line = (x0: number, y0: number, x1: number, y1: number, color: string, w = 1): void => {
      ctx.fillStyle = color;
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= steps; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / steps);
        const y = Math.round(y0 + ((y1 - y0) * i) / steps);
        ctx.fillRect(x, y, w, w);
      }
    };
    const c = 32;
    const cy = 30;
    // Correa, manga y caja
    ctx.fillStyle = '#2a1d12';
    ctx.fillRect(c - 11, 0, 23, SIZE);
    ctx.fillStyle = '#1c130b';
    for (let y = 2; y < 9; y += 3) ctx.fillRect(c - 1, y, 3, 2);
    ctx.fillStyle = '#17191c';
    ctx.fillRect(c - 16, 52, 33, 12);
    disc(c, cy, 22, '#3b3a34');
    disc(c, cy, 20, '#8d8a7a');
    disc(c, cy, 18, '#c9c3a4');
    ctx.fillStyle = '#8d8a7a';
    ctx.fillRect(c + 22, cy - 2, 3, 5); // corona
    // Marcas de las horas
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const from = i % 3 === 0 ? 13 : 15;
      line(
        Math.round(c + Math.sin(a) * from),
        Math.round(cy - Math.cos(a) * from),
        Math.round(c + Math.sin(a) * 16),
        Math.round(cy - Math.cos(a) * 16),
        '#2b2a22',
      );
    }
    const hand = (turn: number, length: number, color: string, w: number): void => {
      const a = turn * Math.PI * 2;
      line(
        c,
        cy,
        Math.round(c + Math.sin(a) * length),
        Math.round(cy - Math.cos(a) * length),
        color,
        w,
      );
    };
    hand((hour + minute / 60) / 12, 9, '#1a1812', 2);
    hand(minute / 60, 15, '#45100a', 1);
    disc(c, cy, 1, '#1a1812');
    // La raja del cristal: solo por el borde, para que no parezca otra aguja
    line(c - 17, cy - 6, c - 12, cy - 4, '#eeeada');
    line(c - 12, cy - 4, c - 11, cy + 3, '#eeeada');
    line(c - 12, cy - 4, c - 9, cy - 14, '#a7a28a');
  }
}
