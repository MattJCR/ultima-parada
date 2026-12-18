import type { Network, Station } from '../gen/types';
import { isLineEdge } from '../gen/graph';

const KEY_COLORS: Record<string, string> = {
  card_blue: '#4aa3ff',
  lever_l2: '#ffb84a',
  pass_l4: '#7fe07f',
  card_red: '#ff5555',
};
const KEY_LABELS: Record<string, string> = {
  card_blue: 'tarjeta azul',
  lever_l2: 'palanca',
  pass_l4: 'pase L4',
  card_red: 'tarjeta roja',
};
const LINE_COLORS = ['#e8c547', '#5ec4e8', '#e86f6f'];
const W = 640;
const ROW = 74;
const PAD_X = 80;
const PAD_Y = 34;

/** Vista 2D del grafo de red para el modo depuración (GDD: "ver el grafo de la red"). */
export class NetworkView {
  visible = false;
  private readonly canvas = document.createElement('canvas');

  constructor() {
    Object.assign(this.canvas.style, {
      position: 'fixed',
      top: '8px',
      right: '8px',
      display: 'none',
      pointerEvents: 'none',
      background: 'rgba(0,0,0,0.78)',
      border: '1px solid #264',
    });
    document.body.appendChild(this.canvas);
  }

  toggle(net: Network): void {
    this.visible = !this.visible;
    this.canvas.style.display = this.visible ? 'block' : 'none';
    if (this.visible) this.draw(net);
  }

  draw(net: Network): void {
    const levels = Math.max(...net.stations.map((s) => s.level));
    const H = PAD_Y * 2 + (levels - 1) * ROW;
    const dpr = 1;
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    this.canvas.style.width = `${W}px`;
    this.canvas.style.height = `${H}px`;
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, W, H);
    ctx.font = '10px monospace';

    const pos = new Map<string, [number, number]>();
    for (let level = 1; level <= levels; level++) {
      const row = net.stations.filter((s) => s.level === level);
      const span = W - PAD_X * 2;
      row.forEach((s: Station, i) => {
        const x = PAD_X + (row.length === 1 ? span / 2 : (span * i) / (row.length - 1));
        pos.set(s.id, [x, PAD_Y + (level - 1) * ROW]);
      });
      ctx.fillStyle = '#6a8';
      ctx.fillText(`-${level}`, 8, PAD_Y + (level - 1) * ROW + 4);
    }

    // Túneles de línea: curvas con desplazamiento distinto por línea para ver las paralelas
    for (const e of net.edges.filter(isLineEdge)) {
      const a = pos.get(e.from)!;
      const b = pos.get(e.to)!;
      const lineIndex = net.lines.findIndex((l) => l.id === e.line);
      const k = lineIndex % 3;
      ctx.strokeStyle = LINE_COLORS[k] as string;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo((a[0] + b[0]) / 2, a[1] + 12 + k * 14, b[0], b[1]);
      ctx.stroke();
    }

    // Conexiones verticales: flechas hacia abajo
    for (const e of net.edges.filter((e) => !isLineEdge(e))) {
      const a = pos.get(e.from)!;
      const b = pos.get(e.to)!;
      ctx.strokeStyle = e.kind === 'elevator' ? '#d9a' : e.kind === 'stairs' ? '#ccc' : '#9d9';
      ctx.setLineDash(e.kind === 'tunnel' ? [4, 3] : []);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1] + 6);
      ctx.lineTo(b[0], b[1] - 7);
      ctx.stroke();
      ctx.setLineDash([]);
      const keyId = net.locks.find((l) => l.id === e.lock)?.key;
      if (keyId) {
        // Candado: cuadrado del color de su llave en mitad de la conexión
        ctx.fillStyle = KEY_COLORS[keyId] ?? '#fff';
        ctx.fillRect((a[0] + b[0]) / 2 - 4, (a[1] + b[1]) / 2 - 4, 8, 8);
      }
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(b[0], b[1] - 5);
      ctx.lineTo(b[0] - 3.5, b[1] - 12);
      ctx.lineTo(b[0] + 3.5, b[1] - 12);
      ctx.fill();
    }

    for (const s of net.stations) {
      const [x, y] = pos.get(s.id)!;
      const index = Number(s.id.split('_')[1]);
      ctx.fillStyle = s.anchor ? '#fff' : '#222';
      ctx.strokeStyle = s.id === net.startStation ? '#6f6' : '#9b9';
      ctx.lineWidth = s.anchor ? 2 : 1;
      ctx.beginPath();
      ctx.arc(x, y, s.anchor ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cdc';
      ctx.textAlign = 'center';
      // Nombres alternando arriba/abajo para que no se solapen
      ctx.fillText(s.name, x, index % 2 === 0 ? y - 11 : y + 18);
      ctx.textAlign = 'left';
    }

    // Llaves (rombo + nombre) y salida, junto a su estación
    const marks: { station: string; text: string; color: string }[] = net.keys.map((k) => ({
      station: k.station,
      text: `◆ ${KEY_LABELS[k.key] ?? k.key}`,
      color: KEY_COLORS[k.key] ?? '#fff',
    }));
    if (net.exit) marks.push({ station: net.exit.station, text: '★ SALIDA', color: '#fff' });
    for (const m of marks) {
      const [x, y] = pos.get(m.station)!;
      const index = Number(m.station.split('_')[1]);
      ctx.fillStyle = m.color;
      ctx.textAlign = 'center';
      ctx.fillText(m.text, x, index % 2 === 0 ? y + 18 : y - 11);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = '#9b9';
    ctx.fillText(`worldSeed ${net.worldSeed}`, W - 150, H - 6);
  }
}
