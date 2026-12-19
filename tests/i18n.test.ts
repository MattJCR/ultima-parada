import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  AVAILABLE_LANGS,
  CATALOGS,
  LANGS,
  detectLang,
  entry,
  getLang,
  hasKey,
  resolve,
  setLang,
  stationName,
  t,
  tList,
  td,
  type Key,
} from '../src/i18n';
import { es } from '../src/i18n/es';
import { placeholders, pluralForm } from '../src/i18n/format';
import { langOfTag } from '../src/i18n/lang';
import NAMES from '../src/gen/names.json';
import { ROOM_NAMES, signName } from '../src/gen/signLang';
import { BENCH_LORE, BOARD_LORE, LORE, TRAIN_LORE } from '../src/gen/lore';
import { EXHIBITS } from '../src/gen/exhibits';
import { MODULES } from '../src/gen/modules';
import { roomName, secondLine, drawnKey } from '../src/world/drawnText';
import { addRefToJournal, journalPages } from '../src/systems/journal';
import { SAVE_VERSION, migrate, newSave } from '../src/core/save';
import { defaultSettings, sanitizeSettings } from '../src/systems/settings';
import { generateWorld } from '../src/gen/world';
import { runSeed } from '../src/core/prng';
import { planAnomalies, baseLines, type SignSpec } from '../src/gen/signs';
import { planWorldAnomalies, type WorldSpots } from '../src/gen/worldAnomalies';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { glyphOf } from '../src/world/glyphs';
import { lineWidth } from '../src/world/signFont';
import { wrap } from '../src/ui/examine';
import type { Catalog, ListKey } from '../src/i18n';

afterEach(() => setLang('es'));

const keys = Object.keys(es) as Key[];
/**
 * Listas que son las líneas de un único texto (se pintan o se dicen seguidas): cada idioma las
 * parte como le convenga. En el resto, las listas son variantes que la generación elige por
 * índice y tienen que tener la misma longitud en todos los idiomas.
 */
const LINES = /^(sign\.message\.|graffiti\.|tv\.message\.|exhibit\.|examine\.|radio\.)/;

describe('catálogos', () => {
  it('el español es el idioma fuente y está disponible', () => {
    expect(AVAILABLE_LANGS).toContain('es');
    expect(keys.length).toBeGreaterThan(500);
  });

  it.each(AVAILABLE_LANGS)(
    '«%s» tiene las mismas claves, variables y formas que el español',
    (lang) => {
      const cat = CATALOGS[lang] as Record<string, unknown>;
      expect(Object.keys(cat).sort()).toEqual([...keys].sort());
      for (const key of keys) {
        const source = entry('es', key);
        const mine = entry(lang, key);
        expect(typeof mine, key).toBe(typeof source);
        expect(placeholders(mine), `variables de ${key}`).toEqual(placeholders(source));
        if (Array.isArray(source) && !LINES.test(key)) {
          expect((mine as readonly string[]).length, `variantes de ${key}`).toBe(source.length);
        }
        if (typeof source === 'object' && !Array.isArray(source)) {
          expect(Object.keys(mine as object), `plural de ${key}`).toContain('other');
        }
      }
    },
  );

  it('las listas del catálogo no están vacías ni tienen textos vacíos', () => {
    for (const key of keys) {
      const e = entry('es', key);
      if (Array.isArray(e)) {
        expect(e.length, key).toBeGreaterThan(0);
        for (const s of e) expect(s, key).not.toBe('');
      } else if (typeof e === 'string' && !key.startsWith('hud.noted')) {
        expect(e.trim(), key).not.toBe('');
      }
    }
  });

  it('cada lore, documento y expuesto tiene título y texto', () => {
    for (const e of [...LORE, ...BOARD_LORE, ...TRAIN_LORE, ...BENCH_LORE, ...EXHIBITS]) {
      expect(hasKey(`lore.${e.id}.title`), e.id).toBe(true);
      expect(hasKey(`lore.${e.id}.text`), e.id).toBe(true);
      expect(e.title).toBe(td(`lore.${e.id}.title`));
    }
    // Los getters de lo expuesto no fallan
    for (const e of EXHIBITS) expect(() => [e.back, e.header, e.caption]).not.toThrow();
  });

  it('las placas de las salas dicen en español lo que el módulo', () => {
    const plated = MODULES.filter((m) => m.plate);
    expect(plated.length).toBeGreaterThan(10);
    for (const m of plated) expect(roomName(m.type, 'es'), m.type).toBe(m.plate);
  });

  it('todos los nombres de estación tienen su entrada y en español se quedan igual', () => {
    const all = [...NAMES.anchors, ...NAMES.thematic.flat(), ...Object.values(NAMES.styles).flat()];
    expect(all.length).toBeGreaterThan(50);
    for (const name of all) {
      expect(hasKey(`name.${name}`), name).toBe(true);
      expect(stationName(name, 'es')).toBe(name);
    }
    expect(stationName('Un nombre que no está')).toBe('Un nombre que no está');
  });
});

describe('t()', () => {
  it('sustituye variables y deja las que no recibe', () => {
    expect(t('landmark.boardTitle', { level: 3 })).toBe('INTERCAMBIADOR - LÍNEAS DEL NIVEL -3');
    expect(t('landmark.boardTitle')).toContain('{level}');
  });

  it('elige el plural por count', () => {
    expect(t('ending.wakes', { count: 1 })).not.toBe(t('ending.wakes', { count: 3 }));
    expect(t('ending.wakes', { count: 3 })).toContain('3');
  });

  it('una variable puede ser otro texto del catálogo y los nombres de estación pasan por stationName', () => {
    const ref = { key: 'journal.control.code', params: { level: 2, station: 'Mercado' } };
    expect(resolve(ref, '.title')).toBe('Sala de control del sector -2');
    expect(resolve(ref, '.text')).toContain('Está en Mercado.');
    expect(() => td('no.existe')).toThrow();
  });

  it('las listas devuelven todas sus variantes', () => {
    expect(tList('wake.lines').length).toBeGreaterThan(5);
  });

  it('el idioma vigente solo cambia a uno con catálogo', () => {
    setLang('ja');
    expect(AVAILABLE_LANGS.includes('ja') ? getLang() === 'ja' : getLang() === 'es').toBe(true);
  });
});

describe('plurales', () => {
  it('cada idioma usa sus categorías', () => {
    expect(pluralForm('es', 1)).toBe('one');
    expect(pluralForm('es', 2)).toBe('other');
    expect(pluralForm('ru', 1)).toBe('one');
    expect(pluralForm('ru', 3)).toBe('few');
    expect(pluralForm('ru', 5)).toBe('many');
    expect(pluralForm('ja', 1)).toBe('other');
  });
});

describe('detección del idioma', () => {
  it('traduce las etiquetas del navegador', () => {
    expect(langOfTag('es-ES')).toBe('es');
    expect(langOfTag('en-US')).toBe('en');
    expect(langOfTag('en-GB')).toBe('en-gb');
    expect(langOfTag('ja')).toBe('ja');
    expect(langOfTag('ru-RU')).toBe('ru');
    expect(langOfTag('fr')).toBeNull();
  });

  it('elige el primero disponible y, si no hay ninguno, español', () => {
    expect(detectLang(['es'], ['fr', 'es-MX'])).toBe('es');
    expect(detectLang(['es'], ['fr', 'de'])).toBe('es');
    expect(detectLang(['es', 'en'], ['en-GB'])).toBe('en');
    expect(detectLang(['es', 'en', 'en-gb'], ['en-GB'])).toBe('en-gb');
    expect(detectLang(['es', 'ja'], ['ja-JP', 'es'])).toBe('ja');
    expect(detectLang(LANGS, [])).toBe('es');
  });
});

describe('texto dibujado', () => {
  it('la clave de caché lleva el idioma', () => {
    expect(drawnKey('cartel', 'es')).not.toBe(drawnKey('cartel', 'en'));
  });

  it('la segunda línea no repite el texto si ya está en el idioma', () => {
    expect(secondLine('Taquillas', 'TAQUILLAS')).toBeUndefined();
    expect(secondLine('TICKETS', 'Taquillas')).toBe('Taquillas');
  });
});

describe('diario y ajustes', () => {
  it('una nota con referencia se lee en el idioma vigente, no en el guardado', () => {
    const save = newSave(7);
    const ref = { key: 'journal.control.code', params: { level: 2, station: 'Mercado' } };
    expect(addRefToJournal(save, 'control:code', ref, 1)).toBe(true);
    save.journal[0]!.text = 'Texto viejo\nque ya no se usa';
    const [page] = journalPages(save);
    expect(page!.title).toBe('Sala de control del sector -2');
    expect(page!.body).toContain('Está en Mercado.');
  });

  it('una nota antigua sin referencia conserva su texto', () => {
    const save = newSave(7);
    save.journal.push({ id: 'viejo', kind: 'note', text: 'Título\ncuerpo', runDiscovered: 1 });
    expect(journalPages(save)[0]).toMatchObject({ title: 'Título', body: 'cuerpo' });
  });

  it('el guardado v2 migra a la versión actual sin perder nada', () => {
    const old = { ...newSave(9), version: 2 };
    const moved = migrate(old)!;
    expect(moved.version).toBe(SAVE_VERSION);
    expect(moved.worldSeed).toBe(9);
  });

  it('el idioma de los ajustes se sanea', () => {
    expect(sanitizeSettings({ language: 'es' }).language).toBe('es');
    expect(sanitizeSettings({ language: 'klingon' }).language).toBe(defaultSettings().language);
    expect(sanitizeSettings({}).language).toBe(defaultSettings().language);
  });
});

describe('la generación no depende del idioma', () => {
  // Un idioma de pega: el catálogo español con una marca delante de cada texto
  const mark = (e: unknown): unknown =>
    typeof e === 'string'
      ? `«en» ${e}`
      : Array.isArray(e)
        ? e.map(mark)
        : Object.fromEntries(Object.entries(e as object).map(([k, v]) => [k, mark(v)]));

  // Un idioma que aún no tiene catálogo (el primero de la lista que falte)
  const FAKE = LANGS.find((l) => !(l in CATALOGS)) ?? 'ja';
  const hadFake = FAKE in CATALOGS;
  beforeAll(() => {
    (CATALOGS as Record<string, Catalog>)[FAKE] = Object.fromEntries(
      // Los nombres de estación se dejan: traducirlos cambia la segunda línea de los carteles, a propósito
      Object.entries(es).map(([k, v]) => [k, k.startsWith('name.') ? v : mark(v)]),
    ) as unknown as Catalog;
  });
  afterAll(() => {
    if (!hadFake) delete (CATALOGS as Record<string, Catalog>)[FAKE];
  });
  afterEach(() => setLang('es'));

  const strip = (lines: readonly string[]): string[] => lines.map((l) => l.replace('«en» ', ''));

  it('las anomalías de mundo y de cartel salen iguales y eligen las mismas frases', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const net = generateWorld(seed).network;
      for (const st of net.stations.slice(0, 4)) {
        const geo = computeStationGeometry(st, { isStart: st.id === net.startStation });
        const spots = geo.spots as WorldSpots;
        const signs: SignSpec[] = geo.signs;
        const rs = runSeed(seed, 1);
        for (let phase = 1; phase < 5; phase++) {
          setLang('es');
          const spanish = planWorldAnomalies(rs, st.id, phase, spots);
          const spanishSigns = planAnomalies(rs, st.id, phase, signs);
          setLang(FAKE);
          const other = planWorldAnomalies(rs, st.id, phase, spots);
          expect(planAnomalies(rs, st.id, phase, signs)).toEqual(spanishSigns);
          expect(other.map((a) => ({ ...a, lines: undefined }))).toEqual(
            spanish.map((a) => ({ ...a, lines: undefined })),
          );
          other.forEach((a, i) => {
            const lines = (spanish[i] as { lines?: readonly string[] }).lines;
            if ('lines' in a && lines) expect(strip(a.lines as string[])).toEqual([...lines]);
          });
        }
        // El cartel base (la señalética del metro) no cambia con el idioma del jugador
        for (const sign of signs.slice(0, 3)) {
          setLang('es');
          const a = baseLines(net, st, sign).filter((l) => l.role !== 'mapName');
          setLang(FAKE);
          expect(baseLines(net, st, sign).filter((l) => l.role !== 'mapName')).toEqual(a);
        }
      }
    }
  });

  it('las listas del catálogo se eligen por índice: mismo largo en cualquier idioma', () => {
    for (const key of keys) {
      const e = entry('es', key);
      if (Array.isArray(e) && !LINES.test(key))
        expect((entry(FAKE, key) as readonly string[]).length).toBe(e.length);
    }
  });
});

describe('los catálogos reales no cambian la generación', () => {
  const others = AVAILABLE_LANGS.filter((l) => l !== 'es');

  it.each(others)(
    '«%s»: las anomalías de mundo salen iguales y con la misma frase (por índice)',
    (lang) => {
      for (let seed = 1; seed <= 25; seed++) {
        const net = generateWorld(seed).network;
        for (const st of net.stations.slice(0, 4)) {
          const spots = computeStationGeometry(st, { isStart: st.id === net.startStation })
            .spots as WorldSpots;
          const rs = runSeed(seed, 1);
          for (let phase = 1; phase < 5; phase++) {
            setLang('es');
            const spanish = planWorldAnomalies(rs, st.id, phase, spots);
            setLang(lang);
            const other = planWorldAnomalies(rs, st.id, phase, spots);
            expect(other.map((a) => ({ ...a, lines: undefined }))).toEqual(
              spanish.map((a) => ({ ...a, lines: undefined })),
            );
            other.forEach((a, i) => {
              const mine = (a as { lines?: readonly string[] }).lines;
              const theirs = (spanish[i] as { lines?: readonly string[] }).lines;
              if (!mine || !theirs) return;
              const at = Array.from({ length: 8 }, (_, n) =>
                tList(`graffiti.${n}` as ListKey, undefined, 'es'),
              ).findIndex((l) => l.join('|') === theirs.join('|'));
              expect(tList(`graffiti.${at}` as ListKey, undefined, lang)).toEqual(mine);
            });
          }
        }
      }
    },
  );
});

describe('el inglés coincide con la rotulación inglesa de los metros', () => {
  it('los nombres de sala son los de las placas en inglés (la segunda línea no se repite)', () => {
    for (const [type, plate] of Object.entries(ROOM_NAMES.en)) {
      for (const lang of ['en', 'en-gb'] as const) expect(roomName(type, lang), type).toBe(plate);
    }
  });

  it('los nombres de estación coinciden con los de los carteles en inglés', () => {
    const shown = [
      ...NAMES.anchors,
      ...NAMES.thematic.flat(),
      ...NAMES.styles.us,
      ...NAMES.styles.uk,
      ...NAMES.styles.ww2,
    ];
    for (const name of shown)
      for (const lang of ['en', 'en-gb'] as const)
        expect(stationName(name, lang), name).toBe(signName('en', name));
  });
});

describe('inglés británico', () => {
  const AMERICAN =
    /\b(flashlights?|colors?|neighbors?|traveler|traveling|gray|mom|maneuver\w*|recogni[z]ed?|learned|dreamed|energized|backpack|wrenches)\b/i;

  /** Todos los textos de una entrada, ignorando lo que va entre llaves (`{flashlight}` es una variable). */
  const texts = (e: unknown): string[] =>
    typeof e === 'string'
      ? [e.replace(/\{\w+\}/g, '')]
      : Array.isArray(e)
        ? e.flatMap(texts)
        : Object.values(e as object).flatMap(texts);

  it('no deja americanismos de ortografía ni de léxico', () => {
    for (const key of keys) {
      for (const text of texts(entry('en-gb', key))) {
        expect(text, key).not.toMatch(AMERICAN);
      }
    }
  });

  it('solo cambia lo que tiene que cambiar: el resto es el americano', () => {
    const changed = keys.filter(
      (k) => JSON.stringify(entry('en-gb', k)) !== JSON.stringify(entry('en', k)),
    );
    expect(changed.length).toBeGreaterThan(20);
    expect(changed.length).toBeLessThan(keys.length / 10);
  });
});

describe('el japonés coincide con la rotulación japonesa de los metros', () => {
  it('los nombres de sala son los de las placas en japonés (la segunda línea no se repite)', () => {
    for (const [type, plate] of Object.entries(ROOM_NAMES.ja)) {
      expect(roomName(type, 'ja'), type).toBe(plate);
    }
  });

  it('los nombres de estación coinciden con los de los carteles y la megafonía en japonés', () => {
    const all = [...NAMES.anchors, ...NAMES.thematic.flat(), ...Object.values(NAMES.styles).flat()];
    for (const name of all) expect(stationName(name, 'ja'), name).toBe(signName('ja', name));
  });
});

describe('japonés', () => {
  /** Todos los textos de una entrada, sin lo que va entre llaves (las variables). */
  const texts = (e: unknown): string[] =>
    typeof e === 'string'
      ? [e.replace(/\{\w+\}/g, '')]
      : Array.isArray(e)
        ? e.flatMap(texts)
        : Object.values(e as object).flatMap(texts);

  it('no deja español: ni letras con tilde ni signos de apertura', () => {
    for (const key of keys) {
      for (const text of texts(entry('ja', key))) expect(text, key).not.toMatch(/[áéíóúñü¿¡]/i);
    }
  });

  it('todo carácter tiene su dibujo: nunca cae en la fuente del navegador', () => {
    const missing = new Set<string>();
    for (const key of keys) {
      for (const text of texts(entry('ja', key))) {
        for (const ch of text.replaceAll('\n', '')) {
          for (const form of [ch, ...ch.toUpperCase()]) if (!glyphOf(form)) missing.add(form);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('el catálogo se aleja del español: solo se repiten símbolos, nombres de tecla y nombres propios', () => {
    const same = keys.filter(
      (k) => JSON.stringify(entry('ja', k)) === JSON.stringify(entry('es', k)),
    );
    expect(same.sort()).toEqual(
      [
        'item.unknown.label',
        'tv.message.0',
        'exhibit.ex5-cara.caption',
        'key.ShiftLeft',
        'key.ControlLeft',
        'key.AltLeft',
        'key.numpad',
        'examine.cardBack',
      ].sort(),
    );
  });
});

describe('texto japonés en las caras de los objetos', () => {
  it('se parte entre letras, sin pasarse del ancho y sin abrir línea con un punto', () => {
    const text = '最後は眠っている姿で目撃された。見つけても、起こさないでください。';
    const lines = wrap(text, 70);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.join('')).toBe(text);
    for (const line of lines) {
      expect(lineWidth(line)).toBeLessThanOrEqual(70);
      expect(line).not.toMatch(/^[。、」]/);
    }
  });

  it('el latino se sigue partiendo por palabras', () => {
    expect(wrap('NO ES UN CUADRO', 60)).toEqual(['NO ES UN', 'CUADRO']);
  });
});
