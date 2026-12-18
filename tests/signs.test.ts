import { glyphOf } from '../src/world/glyphs';
import { FLOOR_H } from '../src/gen/geometry';
import { describe, expect, it } from 'vitest';
import { runSeed } from '../src/core/prng';
import { SIGNAGE } from '../src/core/tension';
import {
  baseLines,
  planAnomalies,
  signLines,
  signText,
  SIGN_FRAME,
  SIGN_HANG,
  SIGN_ROD_AT,
  SIGN_SIZE,
  type SignSpec,
} from '../src/gen/signs';
import NAMES from '../src/gen/names.json';
import { LANG_OF, PLATE_WORDS, ROOM_NAMES, SIGN_WORDS, signName } from '../src/gen/signLang';
import { STYLES } from '../src/gen/styles';
import { generateWorld } from '../src/gen/world';
import { ceilingAbove, computeStationGeometry } from '../src/world/stationGeometry';
import { signBottom } from '../src/world/signs';
import { arrowTo, exitText } from '../src/world/wallSigns';
import { TRAIN_TOP } from '../src/world/trainMesh';

const WORLDS = 60;
const PHASES = [0, 1, 2, 3, 4];

function* stations(count = WORLDS) {
  for (let seed = 1; seed <= count; seed++) {
    const net = generateWorld(seed).network;
    for (const station of net.stations) {
      const geometry = computeStationGeometry(station, {
        isStart: station.id === net.startStation,
      });
      yield { seed, net, station, signs: geometry.signs };
    }
  }
}

describe('carteles de la estación', () => {
  it('cada estación tiene un cartel de vestíbulo, uno por andén y uno por enlace que baja', () => {
    for (const { station, signs } of stations(20)) {
      expect(signs.filter((s) => s.kind === 'hall')).toHaveLength(1);
      expect(signs.filter((s) => s.kind === 'platform')).toHaveLength(station.platforms.length);
      const down = station.modules.filter((m) => m.vertical?.direction === 'down').length;
      expect(signs.filter((s) => s.kind === 'down')).toHaveLength(down);
      expect(new Set(signs.map((s) => s.id)).size).toBe(signs.length);
    }
  });

  it('el texto sin degradar solo usa letras que la fuente del cartel pinta', () => {
    for (const { net, station, signs } of stations(20)) {
      for (const sign of signs) {
        for (const line of baseLines(net, station, sign)) {
          expect(line.text).toBe(line.text.toUpperCase());
          expect([...line.text].filter((ch) => !glyphOf(ch))).toEqual([]);
          expect(line.text.length).toBeLessThanOrEqual(24); // más largo se comprime al pintarlo;
        }
      }
    }
  });

  it('la fuente pinta todos los nombres y salas en los cuatro idiomas', () => {
    const { anchors, thematic, styles } = NAMES;
    const names = [...anchors, ...thematic.flat(), ...Object.values(styles).flat()];
    const texts = (['es', 'en', 'ja', 'ru'] as const).flatMap((lang) => [
      ...names.map((n) => signText(signName(lang, n))),
      ...Object.values(lang === 'es' ? {} : ROOM_NAMES[lang]),
      ...Object.values(PLATE_WORDS[lang]),
      ...Object.values(SIGN_WORDS[lang].links),
      SIGN_WORDS[lang].level(3),
      SIGN_WORDS[lang].line('2.1'),
    ]);
    for (const style of Object.values(STYLES)) texts.push(style.hallTag, style.platformTag);
    const missing = new Set(texts.flatMap((t) => [...t].filter((ch) => !glyphOf(ch))));
    expect([...missing].join('')).toBe('');
  });

  it('cada cartel va en el idioma de su metro, y con el nombre del mapa si cambia', () => {
    for (const { net, station, signs } of stations(20)) {
      const hall = signs.find((s) => s.kind === 'hall')!;
      const lines = baseLines(net, station, hall);
      const lang = LANG_OF[station.style];
      expect(lines[0]!.text).toBe(signText(signName(lang, station.name)));
      expect(lines.map((l) => l.text)).toContain(signText(station.name));
      expect(lines.map((l) => l.text)).toContain(SIGN_WORDS[lang].level(station.level));
    }
  });

  it('el cartel del andén dice la línea y los extremos distintos de la estación', () => {
    for (const { net, station, signs } of stations(20)) {
      for (const sign of signs.filter((s) => s.kind === 'platform')) {
        const lines = baseLines(net, station, sign);
        const arrows = lines.filter((l) => l.arrow);
        const line = net.lines.find((l) => l.id === sign.platform?.split('/')[1])!;
        const ends = new Set([line.stops[0], line.stops.at(-1)]);
        expect(arrows).toHaveLength(ends.has(station.id) ? ends.size - 1 || 1 : 2);
      }
    }
  });
});

describe('degradación y anomalías', () => {
  it('en la fase Calma todo está intacto y sin anomalías', () => {
    for (const { seed, net, station, signs } of stations(20)) {
      const rs = runSeed(seed, 1);
      expect(planAnomalies(rs, station.id, 0, signs)).toEqual([]);
      for (const sign of signs) {
        expect(signLines(net, station, sign, rs, 0, [])).toEqual(baseLines(net, station, sign));
      }
    }
  });

  it('es determinista: misma run y fase, mismo cartel', () => {
    for (const { seed, net, station, signs } of stations(10)) {
      const rs = runSeed(seed, 2);
      for (const phase of PHASES) {
        const a = planAnomalies(rs, station.id, phase, signs);
        expect(planAnomalies(rs, station.id, phase, signs)).toEqual(a);
        for (const sign of signs) {
          expect(signLines(net, station, sign, rs, phase, a)).toEqual(
            signLines(net, station, sign, rs, phase, a),
          );
        }
      }
    }
  });

  it('el desgaste es monótono: lo que falta en una fase sigue faltando en la siguiente', () => {
    for (const { seed, net, station, signs } of stations(30)) {
      const rs = runSeed(seed, 1);
      for (const sign of signs) {
        const base = baseLines(net, station, sign);
        let before = signLines(net, station, sign, rs, 0, []);
        for (const phase of [1, 2, 3, 4]) {
          const now = signLines(net, station, sign, rs, phase, []);
          now.forEach((line, i) => {
            [...(before[i]?.text ?? '')].forEach((c, j) => {
              if (c === ' ' && base[i]?.text[j] !== ' ') expect(line.text[j]).toBe(' ');
            });
          });
          before = now;
        }
      }
    }
  });

  it('0–3 anomalías por estación, en carteles distintos y de un tipo que les cabe', () => {
    for (const { seed, station, signs } of stations()) {
      for (const phase of PHASES) {
        const found = planAnomalies(runSeed(seed, 1), station.id, phase, signs);
        expect(found.length).toBeLessThanOrEqual(3);
        expect(new Set(found.map((a) => a.sign)).size).toBe(found.length);
        for (const a of found) {
          const sign = signs.find((s) => s.id === a.sign) as SignSpec;
          expect(sign).toBeDefined();
          if (a.kind === 'arrow') expect(sign.kind).not.toBe('hall');
          if (a.kind === 'name') expect(sign.kind).not.toBe('down');
          if (a.kind === 'level') expect(sign.kind).not.toBe('platform');
        }
      }
    }
  });

  it('las anomalías aumentan con la fase y las que mienten no salen antes del Deterioro', () => {
    const mean = (phase: number) => {
      let total = 0;
      let n = 0;
      for (const { seed, station, signs } of stations(WORLDS)) {
        for (const run of [1, 2]) {
          const found = planAnomalies(runSeed(seed, run), station.id, phase, signs);
          total += found.length;
          n++;
          if (phase < 2) {
            expect(found.every((a) => a.kind === 'letters' || a.kind === 'arrow')).toBe(true);
          }
        }
      }
      return total / n;
    };
    const means = PHASES.map(mean);
    expect(means[0]).toBe(0);
    for (let p = 1; p < 5; p++) expect(means[p]).toBeGreaterThan(means[p - 1] as number);
  });

  it('las tablas de señalética tienen una entrada por fase y pesos que suman algo', () => {
    expect(SIGNAGE.wearChance).toHaveLength(5);
    expect(SIGNAGE.anomalyCount).toHaveLength(5);
    expect(SIGNAGE.anomalyKinds).toHaveLength(5);
    for (const row of SIGNAGE.anomalyCount)
      expect(row.reduce<number>((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('una anomalía de nombre cambia el nombre y una de mensaje reescribe el cartel', () => {
    const { seed, net, station, signs } = stations(1).next().value!;
    const rs = runSeed(seed, 1);
    const hall = signs.find((s) => s.kind === 'hall') as SignSpec;
    const name = signLines(net, station, hall, rs, 0, [{ id: 'x', kind: 'name', sign: hall.id }]);
    expect(name[0]?.text).not.toBe(baseLines(net, station, hall)[0]?.text);
    const msg = signLines(net, station, hall, rs, 0, [{ id: 'y', kind: 'message', sign: hall.id }]);
    expect(msg.every((l) => l.arrow === undefined)).toBe(true);
    expect(msg.map((l) => l.text)).not.toEqual(baseLines(net, station, hall).map((l) => l.text));
  });
});

describe('carteles y tren no se pisan', () => {
  it('el borde inferior de todos los carteles queda por encima del techo del tren', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const world = generateWorld(seed);
      for (const st of world.network.stations) {
        for (const sign of computeStationGeometry(st).signs) {
          // los de andén cuelgan sobre la vía; el resto, por encima de la cabeza (2 m)
          const min = sign.kind === 'platform' ? TRAIN_TOP + 0.05 : 2;
          // Alturas sobre el suelo de su planta
          const floor = Math.floor((sign.y - 0.5) / FLOOR_H) * FLOOR_H;
          expect(signBottom(sign) - floor, `${sign.id}`).toBeGreaterThanOrEqual(min);
        }
      }
    }
  });
});

describe('carteles bien colgados', () => {
  it('las dos varillas llegan al techo y el panel no se mete en él', () => {
    for (const { signs, station, seed } of stations(30)) {
      const g = computeStationGeometry(station);
      // Las de pared no cuelgan
      for (const sign of signs.length ? g.signs.filter((s) => s.kind !== 'wall') : []) {
        const [w] = SIGN_SIZE[sign.kind];
        const above = (offset: number) =>
          ceilingAbove(
            g.ceilings,
            g.vaults,
            sign.x + (sign.axis === 'z' ? offset : 0),
            sign.z + (sign.axis === 'z' ? 0 : offset),
            sign.y - 0.7,
          );
        const where = `${seed} ${sign.id}`;
        for (const [k, side] of [-1, 1].entries()) {
          const top = above(side * w * SIGN_ROD_AT).shell;
          expect(sign.rods?.[k], where).toBeCloseTo(Number.isFinite(top) ? top : sign.y, 6);
          const edge = above(side * (w / 2 + SIGN_FRAME)).low;
          expect(sign.y - SIGN_HANG + SIGN_FRAME, where).toBeLessThanOrEqual(edge);
        }
      }
    }
  });
});

describe('señales de pared', () => {
  // Pared mirando a +z: quien la lee mira a −z y tiene +x a su derecha
  const wall = { x: 0, z: 0, nx: 0, nz: 1, category: 'hall' };

  it('la flecha indica el lado en la misma planta y arriba o abajo en otra', () => {
    expect(arrowTo(wall, 0, { x: 9, z: 3, f: 0 })).toBe('right');
    expect(arrowTo(wall, 0, { x: -9, z: 3, f: 0 })).toBe('left');
    expect(arrowTo(wall, 0, { x: 0, z: -12, f: 0 })).toBe('up'); // enfrente, tras la pared
    expect(arrowTo(wall, 0, { x: 9, z: 0, f: -1 })).toBe('down');
    expect(arrowTo(wall, 0, { x: 9, z: 0, f: 1 })).toBe('up');
  });

  it('cada planta de andenes con pared libre dice por dónde se sale', () => {
    let stations_ = 0;
    let exits = 0;
    for (const { station, signs } of stations(10)) {
      stations_++;
      const walls = signs.filter((s) => s.kind === 'wall');
      const exit = exitText(station.style);
      if (walls.some((s) => s.lines?.some((l) => l.text === exit))) exits++;
      for (const s of walls) {
        expect(s.normal).toBeDefined();
        expect(s.lines?.length).toBeGreaterThan(0);
        expect(s.lines?.length).toBeLessThanOrEqual(5);
      }
    }
    expect(exits / stations_).toBeGreaterThan(0.9);
  });
});
