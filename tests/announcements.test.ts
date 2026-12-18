import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Random, runSeed } from '../src/core/prng';
import { ANNOUNCE } from '../src/core/tension';
import { AVAILABLE_LANGS } from '../src/i18n';
import {
  addressLang,
  allStationNames,
  clipKey,
  composeAnnouncement,
  composeCarAnnouncement,
  PERSONAL,
  langOf,
  requiredClips,
  spokenName,
  type Announcement,
  type PlayerFact,
} from '../src/gen/announcements';
import { LORE } from '../src/gen/lore';
import { STYLE_IDS } from '../src/gen/styles';
import { TrainPlanner } from '../src/gen/trains';
import { generateWorld } from '../src/gen/world';
import { KEY_LABEL } from '../src/systems/access';
import { Announcer, nextTrainAt } from '../src/systems/announcer';

const MANIFEST = 'public/assets/audio/pa/manifest.json';
const clips = (): Record<string, string> =>
  JSON.parse(readFileSync(MANIFEST, 'utf8')).clips as Record<string, string>;

function* announcements(phases = [1, 2, 3, 4], worlds = 25) {
  for (let seed = 1; seed <= worlds; seed++) {
    const net = generateWorld(seed).network;
    const planner = new TrainPlanner(net);
    for (const station of net.stations) {
      for (const phase of phases) {
        for (let n = 0; n < 6; n++) {
          const rs = runSeed(seed, 1);
          const elapsed = phase * 300 + n * 7;
          const a = composeAnnouncement(
            {
              net,
              station,
              phase,
              nextTrain: nextTrainAt(planner, rs, station, elapsed),
              keyLabels: KEY_LABEL,
            },
            new Random(seed * 1000 + phase * 10 + n),
          );
          yield { seed, net, station, phase, a };
        }
      }
    }
  }
}

describe('clips de voz de la megafonía', () => {
  it('el manifiesto cubre todos los clips necesarios y los ficheros existen', () => {
    expect(existsSync(MANIFEST), 'falta: npm run audio:pa').toBe(true);
    const manifest = clips();
    for (const { lang, text } of requiredClips()) {
      const file = manifest[clipKey(lang, text)];
      expect(file, `sin clip: ${lang}|${text}`).toBeDefined();
      expect(existsSync(`public/assets/audio/pa/${file}`), `falta el fichero de ${text}`).toBe(
        true,
      );
    }
  });

  it('la parada que anuncia el tren por dentro tiene clip y subtítulo con su nombre, no con su id', () => {
    const manifest = clips();
    for (const style of STYLE_IDS) {
      for (const name of allStationNames()) {
        for (const lang of AVAILABLE_LANGS) {
          const a = composeCarAnnouncement(
            { style, phase: 0, next: name, kind: 'next', lang },
            new Random(1),
          );
          for (const part of a.parts)
            expect(
              manifest[clipKey(part.lang, part.text)],
              `sin clip: ${part.lang}|${part.text}`,
            ).toBeDefined();
        }
      }
    }
  });

  it('todo lo que puede decir un anuncio tiene clip', () => {
    const manifest = clips();
    for (const { a } of announcements()) {
      for (const p of a.parts) expect(manifest[clipKey(p.lang, p.text)], p.text).toBeDefined();
    }
  });
});

describe('composición de anuncios', () => {
  it('es determinista con la misma semilla', () => {
    const net = generateWorld(3).network;
    const station = net.stations[2]!;
    const ctx = { net, station, phase: 3, nextTrain: null, keyLabels: KEY_LABEL };
    for (let n = 0; n < 20; n++) {
      expect(composeAnnouncement(ctx, new Random(n))).toEqual(
        composeAnnouncement(ctx, new Random(n)),
      );
    }
  });

  it('habla el idioma del estilo, y en español cuando se dirige al jugador', () => {
    for (const { station, a } of announcements()) {
      expect(a.lang).toBe(a.kind === 'address' ? 'es' : langOf(station.style));
      expect(a.style).toBe(station.style);
      for (const p of a.parts) expect(p.lang).toBe(a.lang);
    }
  });

  it('lo raro asoma desde la Calma; lo personal, desde el Deterioro', () => {
    const kinds = (phase: number) => new Set([...announcements([phase])].map((x) => x.a.kind));
    expect([...kinds(0)].every((k) => ['service', 'train', 'strange'].includes(k))).toBe(true);
    expect(ANNOUNCE.lie[0]).toBe(0);
    expect([...kinds(1)].every((k) => k !== 'address')).toBe(true);
    expect(kinds(2).has('address')).toBe(true);
    expect(kinds(4).has('strange')).toBe(true);
  });

  it('cada fase tiene raros propios, más en la Caída que en la Calma', () => {
    const lines = (phase: number) => {
      const out = new Map<string, Set<string>>();
      for (const { a } of announcements([phase], 40)) {
        if (a.kind !== 'strange') continue;
        (out.get(a.style) ?? out.set(a.style, new Set()).get(a.style)!).add(a.key);
      }
      return out;
    };
    const calm = lines(0);
    const fall = lines(4);
    for (const id of STYLE_IDS) {
      expect(fall.get(id)?.size ?? 0).toBeGreaterThanOrEqual(8);
      expect(calm.get(id)?.size ?? 0).toBeLessThanOrEqual(2);
    }
  });

  it('no repite una frase recién dicha mientras queden otras', () => {
    const net = generateWorld(11).network;
    const station = net.stations[1]!;
    const an = new Announcer();
    an.reset(11);
    const said: string[] = [];
    for (let n = 0; n < 60; n++) {
      const a = composeAnnouncement(
        { net, station, phase: 4, nextTrain: null, keyLabels: KEY_LABEL, recent: an.recent },
        an.nextRng(),
      );
      // las pistas solo tienen dos variantes: con las dos dichas hace poco se repite una
      if (a.kind !== 'hint') expect(said.slice(-6)).not.toContain(a.key);
      said.push(a.key);
      an.remember(a.key);
    }
  });

  it('cada idioma dice los nombres en su escritura', () => {
    for (const name of allStationNames()) {
      expect(spokenName('ja', name), `falta lectura ja de ${name}`).toMatch(/[぀-ヿ一-鿿]/);
      expect(spokenName('ru', name), `falta lectura ru de ${name}`).toMatch(/^[Ѐ-ӿ -]+$/);
      for (const lang of ['en', 'en-gb', 'es'] as const) expect(spokenName(lang, name)).toBe(name);
    }
    for (const { lang, text } of requiredClips()) {
      if (lang === 'ja') expect(text).toMatch(/[぀-ヿ一-鿿]/);
      if (lang === 'ru') expect(text).toMatch(/[Ѐ-ӿ]/);
    }
  });

  it('solo mienten los anuncios de tren y de pista, y el destino falso es otro', () => {
    let lies = 0;
    for (const { net, station, a } of announcements([3, 4])) {
      if (!a.lie) continue;
      lies++;
      expect(['train', 'hint']).toContain(a.kind);
      if (a.kind === 'train') {
        const name = a.parts[1]!.text;
        expect(name).not.toBe(spokenName(a.lang, station.name));
        expect(net.stations.some((s) => spokenName(a.lang, s.name) === name)).toBe(true);
      }
    }
    expect(lies).toBeGreaterThan(0);
    for (const { a } of announcements([1], 5)) if (a.kind === 'service') expect(a.lie).toBe(false);
  });

  it('los subtítulos pierden más letras con la fase y la traducción va aparte', () => {
    const lost = (phase: number) => {
      let total = 0;
      let gone = 0;
      for (const { a } of announcements([phase], 6)) {
        total += a.local.length;
        gone += [...a.local].filter((c) => c === '·').length;
      }
      return gone / total;
    };
    expect(lost(1)).toBeLessThan(lost(4));
    expect(lost(4)).toBeGreaterThan(ANNOUNCE.garble[4]! * 0.5);
    for (const { a, station } of announcements([2], 5)) {
      if (a.kind !== 'address' && langOf(station.style) !== 'es')
        expect(a.translation).not.toBe('');
    }
  });

  it('cada estilo tiene frases propias', () => {
    const seen = new Map<string, Set<string>>();
    for (const { a } of announcements([1, 2], 25)) {
      if (a.kind === 'address') continue;
      (seen.get(a.style) ?? seen.set(a.style, new Set()).get(a.style)!).add(a.local);
    }
    for (const id of STYLE_IDS) expect(seen.get(id)?.size ?? 0).toBeGreaterThan(2);
    const all = [...seen.values()].flatMap((s) => [...s]);
    expect(new Set(all).size).toBeGreaterThan(all.length * 0.9);
  });
});

describe('cuándo suena', () => {
  const tick = (an: Announcer, seconds: number, phase: number, quiet = false): number => {
    let fired = 0;
    for (let t = 0; t < seconds; t += 0.5) if (an.tick(0.5, phase, quiet)) fired++;
    return fired;
  };

  it('suena desde la Calma (para que se oiga pronto) y siempre dentro de los intervalos de la fase', () => {
    const an = new Announcer();
    an.reset(1);
    // el primero llega en el primer minuto o poco más, no a los 5 minutos
    const first = ANNOUNCE.every[0]!;
    expect(tick(an, first[1] + 1, 0)).toBe(1);
    for (const phase of [0, 1, 2, 3, 4]) {
      const [lo, hi] = ANNOUNCE.every[phase]!;
      const n = tick(an, 3000, phase);
      expect(n).toBeGreaterThanOrEqual(Math.floor(3000 / hi) - 1);
      expect(n).toBeLessThanOrEqual(Math.ceil(3000 / lo) + 1);
    }
  });

  it('en silencio forzado (en el tren, otro anuncio) la cuenta atrás espera', () => {
    const an = new Announcer();
    an.reset(1);
    expect(tick(an, 2000, 4, true)).toBe(0);
    expect(tick(an, 100, 4)).toBeGreaterThan(0);
  });

  it('el contenido sale de la semilla y del número de anuncio', () => {
    const a = new Announcer();
    const b = new Announcer();
    a.reset(7);
    b.reset(7);
    for (let n = 0; n < 5; n++) expect(a.nextRng().float()).toBe(b.nextRng().float());
    b.reset(8);
    a.reset(7);
    expect(a.nextRng().float()).not.toBe(b.nextRng().float());
  });

  it('el próximo tren llega de verdad a un andén de la estación, a su destino final', () => {
    const net = generateWorld(5).network;
    const planner = new TrainPlanner(net);
    const rs = runSeed(5, 1);
    for (const station of net.stations) {
      const next = nextTrainAt(planner, rs, station, 100);
      expect(next).not.toBeNull();
      const arrival = station.platforms
        .flatMap((p) => planner.arrivals(rs, p))
        .filter((x) => x.time >= 100 && x.line === next!.line)
        .sort((x, y) => x.time - y.time)[0]!;
      expect(arrival.legs.at(-1)!.to).toBe(next!.destination);
    }
  });
});

describe('anuncios que hablan del jugador', () => {
  const said = (player: { facts: PlayerFact[]; lastNote: string | null }, phase = 4) => {
    const net = generateWorld(5).network;
    const station = net.stations[0]!;
    const out: Announcement[] = [];
    for (let n = 0; n < 600; n++)
      out.push(
        composeAnnouncement(
          { net, station, phase, nextTrain: null, keyLabels: KEY_LABEL, player },
          new Random(n),
        ),
      );
    return out.filter((a) => a.kind === 'address');
  };
  const about = (fact: PlayerFact) =>
    new Set(PERSONAL.filter((p) => p.when === fact).map((p) => p.local));

  it('nombra lo que lleva, y solo lo que lleva', () => {
    const keys = new Set(said({ facts: ['flare'], lastNote: null }).map((a) => a.key));
    for (const line of about('flare')) expect(keys).toContain(line);
    for (const p of PERSONAL.filter((p) => p.when !== 'flare')) expect(keys).not.toContain(p.local);
  });

  it('dice el título de la última nota leída, con su clip', () => {
    const note = LORE[0]!.title;
    const read = said({ facts: [], lastNote: note }).filter((a) => a.parts.length === 2);
    expect(read.length).toBeGreaterThan(0);
    expect(read[0]!.parts[1]!.text).toBe(note);
    for (const p of read[0]!.parts) expect(clips()[clipKey(p.lang, p.text)]).toBeDefined();
    // Un título que no está en el catálogo no se intenta decir
    expect(said({ facts: [], lastNote: 'Otra cosa' }).some((a) => a.parts.length === 2)).toBe(
      false,
    );
  });

  it('respeta la fase de cada frase', () => {
    const keys = new Set(said({ facts: ['veteran'], lastNote: null }, 2).map((a) => a.key));
    for (const line of about('veteran')) expect(keys).not.toContain(line);
  });
});

describe('idioma del jugador', () => {
  const others = AVAILABLE_LANGS.filter((l) => l !== 'es');

  it.each(others)(
    '«%s»: el sorteo, la mentira y lo que sale de la megafonía no cambian; solo el subtítulo',
    (lang) => {
      for (const phase of [1, 2, 3, 4]) {
        for (let seed = 1; seed <= 12; seed++) {
          const net = generateWorld(seed).network;
          const planner = new TrainPlanner(net);
          for (const station of net.stations) {
            const compose = (mine: 'es' | typeof lang) => {
              const rng = new Random(seed * 100 + phase);
              const a = composeAnnouncement(
                {
                  net,
                  station,
                  phase,
                  nextTrain: nextTrainAt(planner, runSeed(seed, 1), station, phase * 300),
                  keyLabels: KEY_LABEL,
                  lang: mine,
                },
                rng,
              );
              return { a, next: rng.float() };
            };
            const es = compose('es');
            const other = compose(lang);
            // Lo que se sortea después es lo mismo en cualquier idioma
            expect(
              other.next,
              `${station.style} ${phase} ${es.a.kind} ${es.a.key} / ${other.a.key}`,
            ).toBe(es.next);
            expect(other.a.kind).toBe(es.a.kind);
            expect(other.a.lie).toBe(es.a.lie);
            expect(other.a.style).toBe(es.a.style);
            if (es.a.kind !== 'address') {
              expect(other.a.parts).toEqual(es.a.parts);
              expect(other.a.key).toBe(es.a.key);
              if (langOf(station.style).split('-')[0] !== lang.split('-')[0]) {
                expect(other.a.translation, `${station.style} ${es.a.key}`).not.toBe('');
              }
            }
          }
        }
      }
    },
  );

  it.each(others)('«%s»: lo que se le dice al jugador se dice en su idioma', (lang) => {
    for (const { lang: spoken } of requiredClips().filter((c) => c.role === 'address')) {
      expect(['es', lang, ...AVAILABLE_LANGS]).toContain(spoken);
    }
    expect(addressLang(lang)).toBe(lang);
  });
});
