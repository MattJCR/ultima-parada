import { instanceGeometry } from '../gen/layout';
import { floorsOf } from '../gen/modules';
import type { Network, Station } from '../gen/types';

const CATEGORY_COLORS: Record<string, string> = {
  hall: '#3d6a7a',
  corridor: '#555',
  platform: '#6a6a2e',
  vertical: '#6a3d6a',
  room: '#2f6a3f',
  filler: '#3a3a3a',
};
const ROOM_COLORS: Record<string, string> = {
  ticket_office: '#4aa3ff',
  control_room: '#ffb84a',
  cargo_dock: '#7fe07f',
  depot_panel: '#ff5555',
  exit: '#ffffff',
};
const SIZE = 420;
const MARGIN = 28;
const FLOOR_NAMES: Record<number, string> = {
  [-1]: 'galería (−1)',
  0: 'andenes (0)',
  1: 'vestíbulo (+1)',
};

/**
 * Vista cenital del layout de una estación (modo depuración), con un panel por planta; lo que ocupa
 * dos (escaleras, naves altas) sale en ambas. `,` y `.` cambian de estación.
 */
export class StationView {
  visible = false;
  private index = 0;
  private readonly canvas = document.createElement('canvas');

  constructor() {
    this.canvas.width = this.canvas.height = SIZE;
    Object.assign(this.canvas.style, {
      width: 'auto',
      height: 'auto',
      maxWidth: '98vw',
      position: 'fixed',
      bottom: '8px',
      right: '8px',
      display: 'none',
      pointerEvents: 'none',
      background: 'rgba(0,0,0,0.82)',
      border: '1px solid #264',
    });
    document.body.appendChild(this.canvas);
  }

  /** Id de la estación que se está mostrando. */
  selectedId(net: Network): string {
    return (net.stations[this.index] as Station).id;
  }

  select(net: Network, id: string): void {
    const i = net.stations.findIndex((s) => s.id === id);
    if (i >= 0) this.index = i;
    if (this.visible) this.draw(net);
  }

  toggle(net: Network): void {
    this.visible = !this.visible;
    this.canvas.style.display = this.visible ? 'block' : 'none';
    if (this.visible) this.draw(net);
  }

  step(net: Network, delta: number): void {
    const n = net.stations.length;
    this.index = (this.index + delta + n) % n;
    if (this.visible) this.draw(net);
  }

  draw(net: Network): void {
    const st: Station = net.stations[this.index] as Station;
    const geos = st.modules.map((m) => instanceGeometry(m)!);
    const spans = (g: (typeof geos)[number], f: number): boolean =>
      f >= g.floor && f < g.floor + floorsOf(g.def);
    const floors = [
      ...new Set(geos.flatMap((g) => [...Array(floorsOf(g.def)).keys()].map((k) => g.floor + k))),
    ].sort((a, b) => a - b);
    this.canvas.width = SIZE * floors.length;
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, this.canvas.width, SIZE);
    ctx.font = '10px monospace';

    const xs = geos.flatMap((g) => g.cells.map((c) => c[0]));
    const zs = geos.flatMap((g) => g.cells.map((c) => c[1]));
    const minX = Math.min(...xs);
    const minZ = Math.min(...zs);
    const w = Math.max(...xs) - minX + 1;
    const h = Math.max(...zs) - minZ + 1;
    const cell = Math.floor((SIZE - 2 * MARGIN) / Math.max(w, h));
    const oy = MARGIN + 6 + (SIZE - 2 * MARGIN - h * cell) / 2 - minZ * cell;

    floors.forEach((floor, panel) => {
      const ox = panel * SIZE + MARGIN + (SIZE - 2 * MARGIN - w * cell) / 2 - minX * cell;
      this.drawFloor(ctx, st, geos, (g) => spans(g, floor), floor, ox, oy, cell);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#cdc';
      ctx.fillText(FLOOR_NAMES[floor] ?? `planta ${floor}`, panel * SIZE + SIZE / 2, 28);
    });

    ctx.textAlign = 'left';
    ctx.fillStyle = '#cdc';
    ctx.fillText(
      `${st.id} · ${st.name} · nivel -${st.level}${st.anchor ? ' · ancla' : ''} · ${st.modules.length} módulos`,
      8,
      14,
    );
    ctx.fillStyle = '#9b9';
    ctx.fillText(', / .  estación anterior / siguiente', 8, SIZE - 8);
  }

  private drawFloor(
    ctx: CanvasRenderingContext2D,
    st: Station,
    geos: NonNullable<ReturnType<typeof instanceGeometry>>[],
    here: (g: NonNullable<ReturnType<typeof instanceGeometry>>) => boolean,
    floor: number,
    ox: number,
    oy: number,
    cell: number,
  ): void {
    geos.forEach((g, i) => {
      if (!here(g)) return;
      const m = st.modules[i]!;
      const room = m.rooms?.[0];
      ctx.fillStyle = room
        ? (ROOM_COLORS[room] ?? '#2f6a3f')
        : (CATEGORY_COLORS[g.def.category] ?? '#444');
      ctx.globalAlpha = room ? 0.75 : 1;
      for (const [x, z] of g.cells)
        ctx.fillRect(ox + x * cell + 0.5, oy + z * cell + 0.5, cell - 1, cell - 1);
      ctx.globalAlpha = 1;
    });

    // Aberturas: verde = unida, gris = cerrada
    const joined = new Set(st.joints.flatMap((j) => [`${j.a}:${j.ca}`, `${j.b}:${j.cb}`]));
    geos.forEach((g, i) => {
      g.connectors.forEach((c, ci) => {
        if ((c.level ?? 0) !== floor) return;
        const horizontal = c.dir % 2 === 0; // abertura a lo largo de X
        const px = ox + c.x * cell;
        const py = oy + c.z * cell;
        const half = (c.span * cell) / 2 - 2;
        ctx.strokeStyle = joined.has(`${i}:${ci}`) ? '#8f8' : '#777';
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(px - half, py);
          ctx.lineTo(px + half, py);
        } else {
          ctx.moveTo(px, py - half);
          ctx.lineTo(px, py + half);
        }
        ctx.stroke();
      });
    });

    // Etiquetas
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    geos.forEach((g, i) => {
      if (!here(g)) return;
      const m = st.modules[i]!;
      const cx = g.cells.reduce((a, c) => a + c[0], 0) / g.cells.length + 0.5;
      const cz = g.cells.reduce((a, c) => a + c[1], 0) / g.cells.length + 0.5;
      let label = '';
      if (m.platforms) label = m.platforms.map((p) => p.split('/')[1]).join('+');
      else if (m.vertical)
        label = m.vertical.direction === 'down' ? `↓ ${m.vertical.kind}` : `↘ ${m.vertical.kind}`;
      else if (m.rooms) label = m.rooms[0] as string;
      else if (g.def.category === 'hall' && i === 0) label = 'hall';
      else if (g.def.category === 'filler') label = g.def.type;
      if (label) ctx.fillText(label, ox + cx * cell, oy + cz * cell + 3);
    });
  }
}
