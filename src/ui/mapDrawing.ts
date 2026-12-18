import { Random, subSeed } from '../core/prng';
import { stationName, t } from '../i18n';
import type { MapView } from '../systems/map';
import type { StationId } from '../gen/types';
import { CAP_H } from '../world/glyphs';
import { lineWidth, paintText } from '../world/signFont';

/**
 * Dibuja el mapa del diario "a mano": papel oscuro, trazos con un temblor fijo (sale de la
 * semilla del mundo, así el dibujo no cambia entre fotogramas ni entre aperturas). Solo 2D.
 */

export const MAP_W = 520;
export const MAP_H = 330;
const PAD_X = 62;
const TOP = 36;
const ROW = 62;

const INK = '#cfc6a2';
const FAINT = '#7d7656';
const LINE_INK = ['#e0c25a', '#79b8c9', '#cf7a6a'];
const EXPRESS_INK = '#d96a5a';
const PAPER = '#14120d';

/** Caja ocupada por un rótulo o una estación, en píxeles del lienzo. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Segmento con temblor: varios puntos intermedios desplazados un poco al azar. */
function wobble(
  ctx: CanvasRenderingContext2D,
  rng: Random,
  a: [number, number],
  b: [number, number],
  bend = 0,
): void {
  const steps = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14));
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const arc = Math.sin(t * Math.PI) * bend;
    const j = i === steps ? 0 : 1.1;
    ctx.lineTo(
      a[0] + (b[0] - a[0]) * t + rng.range(-j, j),
      a[1] + (b[1] - a[1]) * t + arc + rng.range(-j, j),
    );
  }
  ctx.stroke();
}

function circle(ctx: CanvasRenderingContext2D, rng: Random, x: number, y: number, r: number): void {
  ctx.beginPath();
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2 + 0.3;
    const rr = r + rng.range(-0.8, 0.8);
    const px = x + Math.cos(t) * rr;
    const py = y + Math.sin(t) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

/** Posición en el lienzo de un nodo del mapa. */
export function nodePosition(level: number, x01: number): [number, number] {
  return [PAD_X + x01 * (MAP_W - PAD_X * 2), TOP + (level - 1) * ROW];
}

/**
 * `zoom`: píxeles del lienzo por unidad del mapa (los trazos se dibujan escalados). `text`: píxeles
 * del lienzo por píxel de la fuente, entero, para que las letras caigan limpias.
 */
export function drawMap(
  ctx: CanvasRenderingContext2D,
  view: MapView,
  worldSeed: number,
  here: StationId | null,
  zoom = 1,
  text = 1,
): void {
  const rng = new Random(subSeed(worldSeed, 'map-ink'));
  ctx.setTransform(zoom, 0, 0, zoom, 0, 0);
  ctx.clearRect(0, 0, MAP_W, MAP_H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const boxes: Box[] = [];
  /**
   * Escribe `value` centrado en `x`, en la primera de las alturas (del mapa) en la que no pise nada;
   * debajo lleva un recorte de papel para que ningún trazo lo cruce.
   */
  const label = (value: string, x: number, heights: readonly number[], color: string): void => {
    const w = (lineWidth(value) + 2) * text;
    const h = (CAP_H + 2) * text;
    const left = Math.round(Math.max(0, Math.min(MAP_W * zoom - w, x * zoom - w / 2)));
    const places = heights.map((y) => ({ x: left, y: Math.round(y * zoom - h / 2), w, h }));
    const box = places.find((p) => !boxes.some((q) => overlaps(p, q))) ?? (places[0] as Box);
    boxes.push(box);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, box.x, box.y);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(text, 0, 0, text, box.x + text, box.y + text);
    ctx.fillStyle = color;
    paintText(ctx, value, 0, 0);
    ctx.restore();
  };

  // Filas de nivel: una raya tenue y el número
  for (let level = 1; level <= view.levels; level++) {
    const y = TOP + (level - 1) * ROW;
    ctx.strokeStyle = '#2a2619';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 5]);
    ctx.beginPath();
    ctx.moveTo(30, y);
    ctx.lineTo(MAP_W - 12, y);
    ctx.stroke();
    ctx.setLineDash([]);
    label(`-${level}`, 14, [y], FAINT);
  }

  const pos = new Map<StationId, [number, number]>(
    view.nodes.map((n) => [n.id, nodePosition(n.level, n.x)]),
  );

  // Conexiones recorridas
  for (const l of view.links) {
    const a = pos.get(l.from);
    const b = pos.get(l.to);
    if (!a || !b) continue;
    ctx.lineWidth = 1.6;
    if (l.express) {
      // Atajo: trazo rojo que rodea por el margen izquierdo (las anclas están en la misma columna)
      const depth = (b[1] - a[1]) / ROW;
      const elbow: [number, number] = [a[0] - 12 - depth * 8, (a[1] + b[1]) / 2];
      ctx.strokeStyle = EXPRESS_INK;
      ctx.setLineDash([7, 3]);
      wobble(ctx, rng, [a[0] - 7, a[1] + 3], elbow);
      wobble(ctx, rng, elbow, [b[0] - 7, b[1] - 3]);
      ctx.setLineDash([]);
    } else if (l.vertical) {
      ctx.strokeStyle = INK;
      ctx.setLineDash(l.kind === 'tunnel' ? [5, 4] : []);
      wobble(ctx, rng, [a[0], a[1] + 7], [b[0], b[1] - 9]);
      ctx.setLineDash([]);
      ctx.beginPath(); // punta de flecha
      ctx.moveTo(b[0], b[1] - 8);
      ctx.lineTo(b[0] - 4, b[1] - 15);
      ctx.moveTo(b[0], b[1] - 8);
      ctx.lineTo(b[0] + 4, b[1] - 15);
      ctx.stroke();
    } else {
      ctx.strokeStyle = LINE_INK[Math.max(0, l.line) % LINE_INK.length] as string;
      // Cada tramo se curva según su largo, y las líneas alternan arriba y abajo: así no se
      // amontonan en una recta cuando varias comparten la fila.
      const bend = Math.min(30, 7 + Math.abs(b[0] - a[0]) * 0.12) * (l.line % 2 === 0 ? -1 : 1);
      wobble(ctx, rng, a, b, bend);
    }
  }

  // Conexiones vistas pero sin recorrer: un trazo corto con interrogante
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = FAINT;
  const unknown: [number, number][] = [];
  for (const s of view.stubs) {
    const a = pos.get(s.from);
    if (!a) continue;
    ctx.setLineDash([2, 3]);
    wobble(ctx, rng, [a[0], a[1] + 8], [a[0], a[1] + 24]);
    ctx.setLineDash([]);
    unknown.push([a[0] + 9, a[1] + 22]);
  }

  // Estaciones
  for (const n of view.nodes) {
    const [x, y] = pos.get(n.id) as [number, number];
    ctx.lineWidth = n.anchor ? 2 : 1.4;
    ctx.strokeStyle = INK;
    ctx.fillStyle = PAPER;
    circle(ctx, rng, x, y, n.anchor ? 6 : 4.5);
    ctx.fill();
    circle(ctx, rng, x, y, n.anchor ? 6 : 4.5);
    boxes.push({ x: (x - 6) * zoom, y: (y - 6) * zoom, w: 12 * zoom, h: 12 * zoom });
  }

  // Dónde estás: una cruz sobre la estación actual
  const h = here ? pos.get(here) : undefined;
  if (h) {
    ctx.strokeStyle = '#d96a5a';
    ctx.lineWidth = 2;
    circle(ctx, rng, h[0], h[1], 9);
    ctx.beginPath();
    ctx.moveTo(h[0] - 3, h[1] - 3);
    ctx.lineTo(h[0] + 3, h[1] + 3);
    ctx.moveTo(h[0] + 3, h[1] - 3);
    ctx.lineTo(h[0] - 3, h[1] + 3);
    ctx.stroke();
  }

  // Los rótulos, al final, para que queden por encima de los trazos. Primero los interrogantes (solo
  // tienen un sitio) y luego los nombres, que buscan el suyo sin pisarlos
  for (const [x, y] of unknown) label('?', x, [y], FAINT);
  for (const n of view.nodes) {
    const [x, y] = pos.get(n.id) as [number, number];
    const [first, other] = Number(n.id.split('_')[1]) % 2 === 0 ? [-16, 16] : [16, -16];
    label(stationName(n.name), x, [y + first, y + other, y + first * 1.8, y + other * 1.8], INK);
  }

  if (view.nodes.length === 0) label(t('map.empty'), MAP_W / 2, [MAP_H / 2], FAINT);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
