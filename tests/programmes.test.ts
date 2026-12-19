import { describe, expect, it } from 'vitest';
import { requiredClips, spokenName } from '../src/gen/announcements';
import NAMES from '../src/gen/names.json';
import { generateWorld } from '../src/gen/world';
import {
  PROGRAMMES,
  PROGRAMME_LEVELS,
  programmeAt,
  programmeLines,
  programmeStation,
} from '../src/gen/programmes';
import { getLore } from '../src/gen/lore';
import { AVAILABLE_LANGS, tList, type ListKey } from '../src/i18n';
import {
  PROGRAMME_LEAD,
  PROGRAMME_PAUSE,
  Programmes,
  forgetRunHints,
} from '../src/systems/programmes';
import { addRefToJournal } from '../src/systems/journal';
import { newSave } from '../src/core/save';
import { TvSim } from '../src/systems/tvs';
import { Random } from '../src/core/prng';
import { computeStationGeometry } from '../src/world/stationGeometry';

/** Palabras por segundo de las voces (medido en los clips): para saber cuánto dura un programa. */
const WORDS_PER_SECOND = 2.6;

describe('programas largos', () => {
  it('cada uno dura entre dos y tres minutos largos en español', () => {
    for (const level of PROGRAMME_LEVELS) {
      const lines = programmeLines(level, 'Marta Gil', 'es');
      const words = lines.join(' ').split(/\s+/).length;
      const seconds = words / WORDS_PER_SECOND + lines.length * PROGRAMME_PAUSE;
      expect(seconds, `programa ${level}: ${Math.round(seconds)} s`).toBeGreaterThan(120);
      expect(seconds, `programa ${level}: ${Math.round(seconds)} s`).toBeLessThan(210);
    }
  });

  it('cada línea cabe en el subtítulo y el nombre va solo en la suya', () => {
    for (const lang of AVAILABLE_LANGS)
      for (const level of PROGRAMME_LEVELS) {
        const lines = tList(`programme.${level}.lines` as ListKey, undefined, lang);
        for (const line of lines) {
          expect(line.length, `${lang} ${level}: ${line}`).toBeLessThanOrEqual(170);
          if (line.includes('{name}')) expect(line).toBe('{name}');
        }
        expect(lines.filter((l) => l === '{name}').length).toBeLessThanOrEqual(1);
      }
  });

  it('en la televisión hay una imagen por línea y un rótulo por cada uno que se pide', () => {
    for (const level of PROGRAMME_LEVELS) {
      const { medium, cues, others } = PROGRAMMES[level];
      for (const lang of AVAILABLE_LANGS) {
        const lines = tList(`programme.${level}.lines` as ListKey, undefined, lang);
        for (const i of others ?? []) expect(i).toBeLessThan(lines.length);
        if (medium !== 'tv') continue;
        expect(cues, `${lang} ${level}`).toHaveLength(lines.length);
        const cards = tList(`programme.${level}.cards` as ListKey, undefined, lang);
        for (const cue of cues!)
          if (typeof cue === 'number') expect(cue).toBeLessThan(cards.length);
        // La pantalla de la tele es de 80×60: tres renglones como mucho
        for (const card of cards) {
          expect(card.split('|').length).toBeLessThanOrEqual(3);
          for (const row of card.split('|')) expect(row.length).toBeLessThanOrEqual(12);
        }
      }
    }
  });

  it('la transcripción de cada uno está para el diario', () => {
    for (const level of PROGRAMME_LEVELS) {
      const tape = getLore(`programa-${level}`)!;
      expect(tape.group).toBe('tapes');
      expect(tape.title.length).toBeGreaterThan(5);
      expect(tape.text).toContain(tList(`programme.${level}.lines` as ListKey)[0]);
    }
  });

  it('todo lo que dicen tiene su voz pedida, con cualquier nombre de jugador', () => {
    const wanted = new Set(requiredClips().map((c) => `${c.lang}|${c.text}`));
    const missing: string[] = [];
    for (const lang of AVAILABLE_LANGS)
      for (const level of PROGRAMME_LEVELS)
        for (const name of NAMES.players)
          for (const line of programmeLines(level, spokenName(lang, name), lang))
            if (!wanted.has(`${lang}|${line}`)) missing.push(`${lang}: ${line}`);
    expect(missing).toEqual([]);
  });

  it('en la estación de cada programa hay siempre su aparato', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const net = generateWorld(seed).network;
      for (const level of PROGRAMME_LEVELS) {
        const id = programmeStation(net, level);
        const station = net.stations.find((s) => s.id === id)!;
        expect(station.level).toBe(level);
        expect(id).not.toBe(net.startStation);
        expect(programmeAt(net, id)).toBe(level);
        const medium = PROGRAMMES[level].medium;
        const geo = computeStationGeometry(station, { programme: medium });
        const has = medium === 'radio' ? geo.radio !== null : geo.tvs.length > 0;
        expect(has, `semilla ${seed}, nivel ${level}, ${id}`).toBe(true);
      }
    }
  }, 300_000);
});

describe('por dónde va un programa', () => {
  /** Avanza `seconds` s en pasos y devuelve lo que ha ido saliendo. */
  const run = (p: Programmes, seconds: number, audible = true, length = 3): string[] => {
    const out: string[] = [];
    for (let t = 0; t < seconds; t += 0.1) {
      const step = p.update(0.1, 2, audible, length);
      if (!step) continue;
      out.push(step.kind === 'line' ? `line ${step.index}` : step.kind);
      if (step.kind === 'line') p.hold(1);
    }
    return out;
  };

  it('dice las líneas en orden y termina', () => {
    const p = new Programmes();
    expect(run(p, 10)).toEqual(['line 0', 'line 1', 'line 2', 'done']);
    expect(p.heard(2)).toBe(true);
    expect(run(p, 5)).toEqual([]);
  });

  it('si te alejas se corta y al volver repite la línea que estaba a medias', () => {
    const p = new Programmes();
    expect(run(p, PROGRAMME_LEAD + 0.3)).toEqual(['line 0']);
    expect(run(p, 1, false)).toEqual(['cut']);
    expect(p.active).toBe(false);
    expect(run(p, PROGRAMME_LEAD + 0.3)).toEqual(['line 0']);
  });

  it('cambiar de sitio lo interrumpe sin perder el punto', () => {
    const p = new Programmes();
    run(p, PROGRAMME_LEAD + 2.5);
    expect(p.interrupt()).toBe(true);
    expect(p.interrupt()).toBe(false);
    expect(run(p, PROGRAMME_LEAD + 0.3)).toEqual(['line 1']);
  });

  it('otra run lo olvida', () => {
    const p = new Programmes();
    run(p, 10);
    p.reset();
    expect(p.heard(2)).toBe(false);
  });
});

describe('lo anotado de la radio', () => {
  it('lo que solo vale para una run no pasa a la siguiente', () => {
    const save = newSave(1);
    for (const id of ['programme:1', 'programme:2', 'programme:3', 'programme:5'])
      addRefToJournal(save, id, { key: 'journal.power' }, 1, 'hint');
    expect(forgetRunHints(save)).toBe(true);
    expect(save.journal.map((e) => e.id)).toEqual(['lore:programme:2', 'lore:programme:5']);
    expect(forgetRunHints(save)).toBe(false);
  });
});

describe('televisión con programa', () => {
  const sets = [{ units: [{ x: 0, y: 0, z: 0, yaw: 0 }] }] as never;
  const input = { x: 8, y: 0.5, z: 8, lookX: 0, lookZ: 1, power: true };

  it('el montón que emite enseña lo del programa y al acabar vuelve la estática', () => {
    const tv = new TvSim(sets, 2, new Random(1), 'Lucía');
    tv.air({ set: 0, show: { kind: 'picture', name: 'crowd' } });
    tv.update(0.1, input);
    expect(tv.units[0]!.show).toEqual({ kind: 'picture', name: 'crowd' });
    tv.air(null);
    expect(tv.units[0]!.show).toEqual({ kind: 'static' });
  });

  it('una tele apagada a mano no la enciende el programa', () => {
    const tv = new TvSim(sets, 2, new Random(1), 'Lucía');
    tv.switchOff(0);
    tv.air({ set: 0, show: { kind: 'picture', name: 'crowd' } });
    tv.update(0.1, input);
    expect(tv.units[0]!.show).toEqual({ kind: 'off' });
  });
});
