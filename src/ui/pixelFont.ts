/**
 * La fuente de píxeles (`world/glyphs.ts`) convertida en una fuente TrueType en memoria, para que
 * el interfaz entero (DOM) escriba con ella. Cada píxel son 100 unidades de un cuadratín de 1000:
 * con `font-size` = 10 × `--px` cae justo sobre los píxeles de la resolución interna. Lo que no
 * tiene glifo (chino y coreano) lo pinta el navegador con su fuente; el japonés lleva los suyos
 * (`world/kanji.ts`, de 11 × 11 px: ocupan el ancho de dos letras).
 */

import { CAP_H, GLYPH_W, GLYPHS, KANJI, glyphOf, type Glyph } from '../world/glyphs';

export const FONT_NAME = 'Metro';
const PIXEL = 100;
const UNITS = 1000;
/** Ancho de cada carácter (px): el glifo y uno de separación. */
export const ADVANCE = GLYPH_W + 1;
/** Ancho de cada kana o kanji (px): la celda de 11 y uno de separación. */
export const KANJI_ADVANCE = 12;
const ASCENT = (CAP_H + 2) * PIXEL;
const DESCENT = 2 * PIXEL;
/** Las filas se solapan un pelo para que no se abra una línea entre ellas al rasterizar. */
const OVERLAP = 2;

/** Escritor de enteros en orden TrueType (big endian). */
class Bytes {
  private readonly data: number[] = [];
  get length(): number {
    return this.data.length;
  }
  u8(v: number): this {
    this.data.push(v & 0xff);
    return this;
  }
  u16(v: number): this {
    return this.u8(v >> 8).u8(v);
  }
  u32(v: number): this {
    return this.u16(v >>> 16).u16(v);
  }
  add(other: Bytes): this {
    for (const v of other.data) this.data.push(v);
    return this;
  }
  pad(): this {
    while (this.data.length % 4) this.data.push(0);
    return this;
  }
  checksum(): number {
    let sum = 0;
    for (let i = 0; i < this.data.length; i += 4)
      sum =
        (sum +
          (((this.data[i] ?? 0) << 24) |
            ((this.data[i + 1] ?? 0) << 16) |
            ((this.data[i + 2] ?? 0) << 8) |
            (this.data[i + 3] ?? 0))) >>>
        0;
    return sum;
  }
  buffer(): ArrayBuffer {
    return new Uint8Array(this.data).buffer;
  }
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Los tramos seguidos de cada fila, como rectángulos en unidades de la fuente. */
function rectangles(glyph: Glyph): Rect[] {
  const out: Rect[] = [];
  glyph.rows.forEach((row, j) => {
    const top = (CAP_H - (glyph.top + j)) * PIXEL;
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '#') continue;
      let end = i;
      while (row[end + 1] === '#') end++;
      out.push({ x0: i * PIXEL, y0: top - PIXEL, x1: (end + 1) * PIXEL, y1: top + OVERLAP });
      i = end;
    }
  });
  return out;
}

/** Glifo simple: un contorno de cuatro puntos (en sentido horario) por rectángulo. */
function glyfEntry(rects: readonly Rect[]): Bytes {
  const out = new Bytes();
  if (rects.length === 0) return out;
  out.u16(rects.length);
  out.u16(Math.min(...rects.map((r) => r.x0))).u16(Math.min(...rects.map((r) => r.y0)));
  out.u16(Math.max(...rects.map((r) => r.x1))).u16(Math.max(...rects.map((r) => r.y1)));
  rects.forEach((_, i) => out.u16(i * 4 + 3));
  out.u16(0); // sin instrucciones
  const points = rects.flatMap((r) => [
    [r.x0, r.y0],
    [r.x0, r.y1],
    [r.x1, r.y1],
    [r.x1, r.y0],
  ]);
  for (let i = 0; i < points.length; i++) out.u8(0x01); // en la curva, coordenadas de 16 bits
  for (const axis of [0, 1]) {
    let last = 0;
    for (const p of points) {
      out.u16(p[axis]! - last);
      last = p[axis]!;
    }
  }
  return out.pad();
}

/** `cmap` de formato 4: un tramo por cada serie de códigos seguidos. */
function cmapTable(codes: readonly number[]): Bytes {
  const segments: { start: number; end: number; delta: number }[] = [];
  codes.forEach((code, i) => {
    const last = segments.at(-1);
    if (last && code === last.end + 1) last.end = code;
    else segments.push({ start: code, end: code, delta: i + 1 - code }); // el glifo 0 es «no está»
  });
  segments.push({ start: 0xffff, end: 0xffff, delta: 1 });
  const n = segments.length;
  const power = 2 ** Math.floor(Math.log2(n));
  const sub = new Bytes();
  sub
    .u16(4)
    .u16(16 + n * 8)
    .u16(0);
  sub
    .u16(n * 2)
    .u16(power * 2)
    .u16(Math.log2(power))
    .u16((n - power) * 2);
  for (const s of segments) sub.u16(s.end);
  sub.u16(0);
  for (const s of segments) sub.u16(s.start);
  for (const s of segments) sub.u16(s.delta & 0xffff);
  for (let i = 0; i < n; i++) sub.u16(0);
  return new Bytes().u16(0).u16(1).u16(3).u16(1).u32(12).add(sub);
}

function nameTable(): Bytes {
  const texts: [number, string][] = [
    [1, FONT_NAME],
    [2, 'Regular'],
    [3, FONT_NAME],
    [4, FONT_NAME],
    [5, 'Version 1.0'],
    [6, FONT_NAME],
  ];
  const storage = new Bytes();
  const records = new Bytes();
  for (const [id, text] of texts) {
    records
      .u16(3)
      .u16(1)
      .u16(0x409)
      .u16(id)
      .u16(text.length * 2)
      .u16(storage.length);
    for (const ch of text) storage.u16(ch.charCodeAt(0));
  }
  return new Bytes()
    .u16(0)
    .u16(texts.length)
    .u16(6 + records.length)
    .add(records)
    .add(storage);
}

/** El fichero `.ttf` entero. */
export function buildFont(): ArrayBuffer {
  const chars = new Set([...GLYPHS.keys(), ...KANJI.keys()]);
  const codes = [...chars].map((ch) => ch.codePointAt(0)!).sort((a, b) => a - b);
  const shapes = [[] as Rect[], ...codes.map((c) => rectangles(glyphOf(String.fromCodePoint(c))!))];
  const advances = [
    ADVANCE,
    ...codes.map((c) => (GLYPHS.has(String.fromCodePoint(c)) ? ADVANCE : KANJI_ADVANCE)),
  ];
  const count = shapes.length;

  const glyf = new Bytes();
  const loca = new Bytes();
  const hmtx = new Bytes();
  shapes.forEach((rects, i) => {
    loca.u32(glyf.length);
    glyf.add(glyfEntry(rects));
    hmtx.u16(advances[i]! * PIXEL).u16(rects.length ? Math.min(...rects.map((r) => r.x0)) : 0);
  });
  loca.u32(glyf.length);

  const xMax = Math.max(GLYPH_W, ...[...KANJI.values()].map((g) => g.rows[0]?.length ?? 0)) * PIXEL;
  const yMax = ASCENT + OVERLAP;
  const head = new Bytes().u32(0x00010000).u32(0x00010000).u32(0).u32(0x5f0f3cf5);
  head.u16(0x000b).u16(UNITS).u32(0).u32(0).u32(0).u32(0);
  head.u16(0).u16(-DESCENT).u16(xMax).u16(yMax);
  head.u16(0).u16(8).u16(2).u16(1).u16(0);

  const hhea = new Bytes().u32(0x00010000).u16(ASCENT).u16(-DESCENT).u16(0);
  hhea
    .u16(KANJI_ADVANCE * PIXEL)
    .u16(0)
    .u16(0)
    .u16(xMax);
  hhea.u16(1).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(count);

  const maxPoints = Math.max(...shapes.map((r) => r.length * 4));
  const maxContours = Math.max(...shapes.map((r) => r.length));
  const maxp = new Bytes().u32(0x00010000).u16(count).u16(maxPoints).u16(maxContours);
  maxp.u16(0).u16(0).u16(2);
  for (let i = 0; i < 8; i++) maxp.u16(0);

  const os2 = new Bytes()
    .u16(4)
    .u16(ADVANCE * PIXEL)
    .u16(400)
    .u16(5)
    .u16(0);
  for (const v of [650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0]) os2.u16(v);
  for (let i = 0; i < 10; i++) os2.u8(0); // panose
  os2.u32(0).u32(0).u32(0).u32(0);
  os2.u32(0x4d455452); // fabricante
  os2.u16(0x40).u16(codes[0]!).u16(codes.at(-1)!);
  os2.u16(ASCENT).u16(-DESCENT).u16(0).u16(ASCENT).u16(DESCENT);
  os2.u32(1).u32(0);
  os2
    .u16(5 * PIXEL)
    .u16(CAP_H * PIXEL)
    .u16(0)
    .u16(32)
    .u16(1);

  const post = new Bytes().u32(0x00030000).u32(0).u16(-PIXEL).u16(PIXEL).u32(1);
  post.u32(0).u32(0).u32(0).u32(0);

  const tables: [string, Bytes][] = [
    ['OS/2', os2],
    ['cmap', cmapTable(codes)],
    ['glyf', glyf],
    ['head', head],
    ['hhea', hhea],
    ['hmtx', hmtx],
    ['loca', loca],
    ['maxp', maxp],
    ['name', nameTable()],
    ['post', post],
  ];
  const power = 2 ** Math.floor(Math.log2(tables.length));
  const font = new Bytes().u32(0x00010000).u16(tables.length);
  font
    .u16(power * 16)
    .u16(Math.log2(power))
    .u16((tables.length - power) * 16);
  let offset = 12 + tables.length * 16;
  for (const [tag, data] of tables) {
    const length = data.length;
    data.pad();
    for (const ch of tag) font.u8(ch.charCodeAt(0));
    font.u32(data.checksum()).u32(offset).u32(length);
    offset += data.length;
  }
  for (const [, data] of tables) font.add(data);
  return font.buffer();
}

/** Píxeles de pantalla por píxel del interfaz, según el alto de la ventana y el de render. */
export function uiScale(windowHeight: number, renderHeight: number): number {
  return Math.max(2, Math.floor(windowHeight / renderHeight));
}

/** El valor de `--px` en este momento, para lo que se dibuja en lienzos. */
export function currentUiScale(): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--px');
  return parseInt(value, 10) || 2;
}

/**
 * Carga la fuente y mantiene `--px` al tamaño del píxel interno. `renderHeight`: la escala de
 * píxel elegida en Opciones. Devuelve la función que hay que llamar si cambia.
 */
export function installPixelFont(renderHeight: () => number): () => void {
  const apply = (): void => {
    const px = uiScale(window.innerHeight, renderHeight());
    document.documentElement.style.setProperty('--px', `${px}px`);
  };
  apply();
  window.addEventListener('resize', apply);
  const face = new FontFace(FONT_NAME, buildFont());
  document.fonts.add(face);
  void face.load().catch((error: unknown) => console.warn('No se pudo cargar la fuente', error));
  return apply;
}
