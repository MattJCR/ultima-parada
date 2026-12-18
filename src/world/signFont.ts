import type { StationStyle } from '../gen/styles';
import type { SignKind, SignLine } from '../gen/signs';
import { CAP_H, GLYPH_W, KANJI, glyphOf } from './glyphs';
import { DRESS, SIGN_H, SIGN_W, dressSign, type SignBands, type SignDress } from './signArt';

/**
 * Pintor de carteles con una fuente de píxeles propia (5×7) en lugar del texto suave del
 * navegador: a 240 p cada letra cae justa sobre píxeles de la textura y se lee a distancia, y no
 * centellea al moverse. El texto principal va al doble de tamaño siempre que quepa; si el nombre
 * es largo, se parte en dos líneas.
 */

export { SIGN_H, SIGN_W };

const GH = CAP_H; // alto del glifo
const GW = GLYPH_W; // ancho del glifo
const GAP = 2; // separación vertical entre líneas
const MARGIN = 6; // margen interior horizontal
const AVAIL_W = SIGN_W - MARGIN * 2;
const ARROW_PAD = 15; // sitio que ocupa una flecha a un lado del texto

/** Lo que ocupa una letra: 5 px, u 11 si es un kanji. */
const widthOf = (ch: string): number => glyphOf(ch)?.rows[0]?.length ?? GW;

/** Ancho en px de un texto, con 1 px entre letras, `scale` veces mayor. */
const textWidth = (text: string, scale: number, spacing = 1): number =>
  text ? ([...text].reduce((w, ch) => w + widthOf(ch) + spacing, 0) - spacing) * scale : 0;

interface Row {
  text: string;
  scale: number;
  /** Escala a lo ancho, si no es la misma: letra alta y estrecha para nombres largos. */
  wide?: number;
  arrow?: SignLine['arrow'];
  /** Fila del nombre (lo principal del cartel). */
  head?: boolean;
}

/**
 * Parte `text` en dos líneas lo más parejas posible por un espacio (o por el punto medio con que
 * el japonés separa las palabras extranjeras); `null` si no hay donde.
 */
function split(text: string): [string, string] | null {
  let best: [string, string] | null = null;
  let diff = Infinity;
  for (let i = 1; i < text.length - 1; i++) {
    if (text[i] !== ' ' && text[i] !== '・') continue;
    const a = text.slice(0, i).trim();
    const b = text.slice(i + 1).trim();
    if (!a || !b) continue;
    const d = Math.abs(a.length - b.length);
    if (d < diff) {
      diff = d;
      best = [a, b];
    }
  }
  return best;
}

/** Lo que sobresalen de la caja un texto por arriba (tildes, kanji) y por abajo (px a escala 1). */
const rise = (text: string): number =>
  Math.max(0, ...[...text].map((ch) => -(glyphOf(ch)?.top ?? 0)));
const drop = (text: string): number =>
  Math.max(
    0,
    ...[...text].map((ch) => {
      const g = glyphOf(ch);
      // Las bajantes de las minúsculas no cuentan: solo lo que ocupan los kanji
      return g && g.rows.length > GH + 2 ? g.top + g.rows.length - GH : 0;
    }),
  );

const heightOf = (rows: readonly Row[], gap: number = GAP): number =>
  rows.reduce((h, r, i) => h + (rise(r.text) + GH + drop(r.text)) * r.scale + (i ? gap : 0), 0);

/** La separación entre líneas que cabe: la normal o, si por poco no entra, 1 px. */
const gapFor = (rows: readonly Row[], availH: number): number =>
  heightOf(rows) <= availH ? GAP : 1;

/**
 * Reparte las líneas en filas. Lo que importa a distancia es el nombre: va al doble de tamaño,
 * en una línea o partido en dos; si el resto no cabe, se sacrifican las líneas secundarias
 * (de abajo arriba, nunca las flechas) antes que encoger el nombre. Solo si ni así cabe, todo a 1×.
 */
function layout(lines: readonly SignLine[], availH: number): Row[] {
  const first = lines[0];
  if (!first) return [];
  const fits = (text: string, wide: number, arrow?: SignLine['arrow']): boolean =>
    textWidth(text, wide) <= AVAIL_W - (arrow ? ARROW_PAD : 0);
  const rest: Row[] = lines.slice(1).map((l) => ({ text: l.text, scale: 1, arrow: l.arrow }));

  const heads: Row[][] = [];
  const halves = split(first.text);
  const big = (text: string, wide: number, arrow?: SignLine['arrow']): Row => ({
    text,
    scale: 2,
    wide,
    arrow,
    head: true,
  });
  // Doble de tamaño; si el nombre no entra así, alto y estrecho. A los kanji no les hace falta
  const widths = [...first.text].some((ch) => KANJI.has(ch)) ? [2] : [2, 1];
  for (const wide of widths) {
    if (fits(first.text, wide, first.arrow)) heads.push([big(first.text, wide, first.arrow)]);
    if (halves && fits(halves[0], wide) && fits(halves[1], wide, first.arrow))
      heads.push([big(halves[0], wide), big(halves[1], wide, first.arrow)]);
  }
  for (const head of heads) {
    // Primero todo; luego se van quitando las líneas sin flecha, la última primero
    const droppable = rest
      .map((r, i) => (r.arrow ? -1 : i))
      .filter((i) => i >= 0)
      .reverse();
    for (let drop = 0; drop <= droppable.length; drop++) {
      const gone = new Set(droppable.slice(0, drop));
      const rows = [...head, ...rest.filter((_, i) => !gone.has(i))];
      if (heightOf(rows, 1) <= availH) return rows;
    }
  }
  // A 1×, y partido si ni así entra
  const one = (text: string, arrow?: SignLine['arrow']): Row => ({
    text,
    scale: 1,
    arrow,
    head: true,
  });
  const name =
    halves && !fits(first.text, 1, first.arrow)
      ? [one(halves[0]), one(halves[1], first.arrow)]
      : [one(first.text, first.arrow)];
  return [...name, ...rest];
}

function glyph(
  ctx: CanvasRenderingContext2D,
  ch: string,
  x: number,
  y: number,
  wide: number,
  scale: number,
  stencil = false,
): void {
  const found = glyphOf(ch);
  found?.rows.forEach((row, j) => {
    // Los puentes de la plantilla: un corte fino a media letra (solo en las grandes se entiende)
    const bridge = stencil && scale > 1 && j === 2 ? 1 : 0;
    for (let i = 0; i < row.length; i++)
      if (row[i] === '#')
        ctx.fillRect(x + i * wide, y + (found.top + j) * scale, wide, scale - bridge);
  });
}

function arrowShape(
  ctx: CanvasRenderingContext2D,
  dir: NonNullable<SignLine['arrow']>,
  x: number,
  y: number,
  h: number,
): void {
  // Triángulo de píxeles enteros: `h` de alto, apoyado en el centro vertical de la fila
  const half = Math.floor(h / 2);
  for (let k = 0; k <= half; k++) {
    if (dir === 'left') ctx.fillRect(x + k, y + half - k, 1, 2 * k + 1);
    else if (dir === 'right') ctx.fillRect(x - k, y + half - k, 1, 2 * k + 1);
    else if (dir === 'down') ctx.fillRect(x - half + k, y + k, h - 2 * k, 1);
    else ctx.fillRect(x - k, y + k, 2 * k + 1, 1);
  }
}

/** Ancho (px) de un texto de una línea a escala 1. */
export const lineWidth = (text: string): number => textWidth(text, 1);

/** Escribe una línea con la fuente de píxeles (escala 1), con el color de `fillStyle`. */
export function paintText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  write(ctx, text, x, y, 1, 1);
}

function write(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  wide: number,
  scale: number,
  stencil = false,
  spacing = 1,
): void {
  let at = x;
  for (const ch of text) {
    // Los kanji son demasiado finos de trazo para cortarles los puentes de la plantilla
    glyph(ctx, ch, at, y, wide, scale, stencil && !KANJI.has(ch));
    at += (widthOf(ch) + spacing) * wide;
  }
}

/** Lo de un cartel sin estilo de estación (la placa del pasillo que se repite). */
function plain(ctx: CanvasRenderingContext2D, style: StationStyle): SignDress {
  const look = style.sign;
  ctx.fillStyle = look.down;
  ctx.fillRect(0, 0, SIGN_W, SIGN_H);
  ctx.strokeStyle = look.border;
  ctx.strokeRect(2.5, 2.5, SIGN_W - 5, SIGN_H - 5);
  return { top: 6, bottom: 58, headGap: 0, head: look.ink, rest: look.ink };
}

/**
 * Dibuja el cartel entero en un lienzo de `SIGN_W` × `SIGN_H` px. `seed` decide sus manchas (el
 * mismo cartel envejece siempre igual) y `level`, cuánto.
 */
export function paintSign(
  ctx: CanvasRenderingContext2D,
  kind: SignKind,
  lines: readonly SignLine[],
  style: StationStyle,
  seed = 1,
  level = 1,
): void {
  ctx.imageSmoothingEnabled = false;
  const known = (style.id as string | undefined) !== undefined;
  const { top, bottom, headGap } = known ? DRESS[style.id] : { top: 6, bottom: 58, headGap: 0 };
  // Un directorio de varias salas va todo igual de grande
  const rows: Row[] =
    kind === 'wall' && lines.length > 1
      ? lines.map((l) => ({ text: l.text, scale: 1, arrow: l.arrow }))
      : layout(lines, bottom - top - headGap);
  const gap = gapFor(rows, bottom - top - headGap);
  // El hueco bajo el nombre solo hace falta si debajo hay algo
  const extra = rows.some((r) => r.head) && rows.some((r) => !r.head) ? headGap : 0;
  const total = heightOf(rows, gap) + extra;

  // Primero se coloca el texto: el fondo (la placa del nombre, la banda) va donde caiga
  let y = top + Math.floor((bottom - top - total) / 2);
  const placed = rows.map((row, i) => {
    if (i > 0 && !row.head && rows[i - 1]!.head) y += extra;
    const from = y;
    y += rise(row.text) * row.scale;
    const at = y;
    y += GH * row.scale + drop(row.text) * row.scale;
    const to = y;
    y += gap;
    return { row, at, from, to };
  });
  const band = (head: boolean): [number, number] | undefined => {
    const own = placed.filter((p) => Boolean(p.row.head) === head);
    return own.length ? [own[0]!.from, own.at(-1)!.to] : undefined;
  };
  const bands: SignBands = rows.some((r) => r.head) ? { head: band(true), rest: band(false) } : {};
  const dress = known ? dressSign(ctx, style.id, bands, seed, level) : plain(ctx, style);

  for (const { row, at } of placed) {
    // Sin filas de nombre (el directorio) todo va con la tinta del resto
    const ink = row.head ? dress.head : dress.rest;
    // Un nombre largo que no entra junta sus letras antes que pisar la flecha o el marco
    const wide = row.wide ?? row.scale;
    const avail = AVAIL_W - (row.arrow ? ARROW_PAD : 0);
    const spacing = textWidth(row.text, wide) <= avail ? 1 : 0;
    const w = textWidth(row.text, wide, spacing);
    // Con flecha el texto se desplaza hacia el lado contrario para dejarle sitio
    const shift = !row.arrow ? 0 : row.arrow === 'right' ? -5 : 5;
    const x0 = Math.floor((SIGN_W - w) / 2) + shift;
    const h = row.scale * GH;
    const draw = (color: string, dx: number): void => {
      ctx.fillStyle = color;
      write(ctx, row.text, x0 + dx, at + dx, wide, row.scale, dress.stencil, spacing);
      if (row.arrow === 'left') arrowShape(ctx, 'left', MARGIN + 1 + dx, at + dx, h);
      else if (row.arrow === 'right')
        arrowShape(ctx, 'right', SIGN_W - MARGIN - 2 + dx, at + dx, h);
      else if (row.arrow) arrowShape(ctx, row.arrow, MARGIN + 6 + dx, at + dx, h);
    };
    if (dress.shadow) draw(dress.shadow, 1);
    draw(ink, 0);
    // Las llagas del mosaico, por encima de las letras grandes
    if (dress.grout && row.scale > 1) {
      ctx.fillStyle = dress.grout;
      for (let gx = Math.ceil(x0 / 4) * 4 - 1; gx < x0 + w; gx += 4) ctx.fillRect(gx, at, 1, h);
      for (let gy = Math.ceil(at / 4) * 4 - 1; gy < at + h; gy += 4) ctx.fillRect(x0, gy, w, 1);
    }
  }
}
