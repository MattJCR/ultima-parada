import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildFont, uiScale } from '../src/ui/pixelFont';
import { GLYPH_W, GLYPHS, KANJI } from '../src/world/glyphs';

/** Escrituras que no caben en una rejilla de 5×7: el juego no las dibuja con la fuente propia. */
const OUTSIDE = /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|json)$/.test(name) ? [path] : [];
  });
}

const withoutComments = (code: string): string =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');

/** Herramientas de desarrollo: sus textos no los ve el jugador. */
const DEV = /(debugOverlay|stationView|networkView|validate)\.ts$/;

describe('fuente de píxeles', () => {
  it('tiene letra para todo lo que el juego puede escribir', () => {
    const missing = new Map<string, string>();
    // La megafonía en japonés, coreano o chino se oye; su subtítulo usa la fuente del sistema
    for (const file of sources('src').filter((f) => !DEV.test(f))) {
      for (const ch of withoutComments(readFileSync(file, 'utf8'))) {
        if (ch.charCodeAt(0) < 128 || OUTSIDE.test(ch)) continue;
        // Carteles y placas pasan los nombres a mayúsculas: también hace falta esa forma
        for (const form of [ch, ...ch.toUpperCase()]) {
          if (!GLYPHS.has(form)) missing.set(form, file);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('tiene todo el ASCII imprimible que usan los textos', () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (const ch of `${letters} .,:;!?'"()[]-+*/=%&#<>_`) {
      expect(GLYPHS.has(ch), ch).toBe(true);
    }
  });

  it('ningún dibujo se sale de su celda', () => {
    for (const [ch, glyph] of GLYPHS) {
      expect(
        glyph.rows.every((r) => r.length === GLYPH_W),
        ch,
      ).toBe(true);
      expect(glyph.top, ch).toBeGreaterThanOrEqual(-2);
      expect(glyph.top + glyph.rows.length, ch).toBeLessThanOrEqual(9);
    }
  });

  it('los kanji de los carteles son cuadrados de 11', () => {
    for (const [ch, glyph] of KANJI) {
      expect(glyph.rows.length, ch).toBe(11);
      expect(
        glyph.rows.every((r) => r.length === 11),
        ch,
      ).toBe(true);
    }
  });

  it('construye un TrueType con las tablas y sumas de control correctas', () => {
    const view = new DataView(buildFont());
    expect(view.getUint32(0)).toBe(0x00010000);
    const count = view.getUint16(4);
    const tags: string[] = [];
    for (let i = 0; i < count; i++) {
      const at = 12 + i * 16;
      const tag = String.fromCharCode(...[0, 1, 2, 3].map((k) => view.getUint8(at + k)));
      tags.push(tag);
      const offset = view.getUint32(at + 8);
      const length = view.getUint32(at + 12);
      expect(offset + length).toBeLessThanOrEqual(view.byteLength);
      let sum = 0;
      for (let k = 0; k < Math.ceil(length / 4); k++) {
        sum = (sum + view.getUint32(offset + k * 4)) >>> 0;
      }
      expect(view.getUint32(at + 4), tag).toBe(sum);
      if (tag === 'head') expect(view.getUint32(offset + 12)).toBe(0x5f0f3cf5);
    }
    expect(tags).toEqual([
      'OS/2',
      'cmap',
      'glyf',
      'head',
      'hhea',
      'hmtx',
      'loca',
      'maxp',
      'name',
      'post',
    ]);
  });

  it('el píxel del interfaz es el del render, y nunca menor que 2', () => {
    expect(uiScale(720, 240)).toBe(3);
    expect(uiScale(1080, 240)).toBe(4);
    expect(uiScale(400, 480)).toBe(2);
  });
});
