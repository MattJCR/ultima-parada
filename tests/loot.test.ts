import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { planFuses } from '../src/gen/consumables';
import {
  BATTERIES_PER_LEVEL,
  FLARES_PER_LEVEL,
  NOTES_PER_LEVEL,
  OBJECTS_PER_LEVEL,
  planLoot,
  type LootSpot,
} from '../src/gen/loot';
import { getLore, LORE, loreOfLevel } from '../src/gen/lore';
import { CELL } from '../src/gen/geometry';
import { addToJournal, journalPages } from '../src/systems/journal';
import { newSave } from '../src/core/save';
import { soundForInteraction } from '../src/audio/mix';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { runSeed } from '../src/core/prng';
import { stationsOfLevel } from '../src/gen/graph';

const WORLDS = 60;
const levelOf = (net: ReturnType<typeof generateWorld>['network'], station: string): number =>
  net.stations.find((s) => s.id === station)?.level ?? 0;
const loot = (
  seed: number,
  run = 1,
): { net: ReturnType<typeof generateWorld>['network']; spots: LootSpot[] } => {
  const net = generateWorld(seed).network;
  return { net, spots: planLoot(net, runSeed(net.worldSeed, run)) };
};

describe('catálogo de notas', () => {
  it('ids únicos, textos con longitud razonable y todos los niveles cubiertos', () => {
    expect(new Set(LORE.map((e) => e.id)).size).toBe(LORE.length);
    for (const e of LORE) {
      expect(e.title.length).toBeGreaterThan(2);
      expect(e.title.length).toBeLessThanOrEqual(44);
      expect(e.text.length).toBeGreaterThan(40);
      // Los periódicos y libros son largos; el lector los pagina
      expect(e.text.length).toBeLessThanOrEqual(3200);
      expect(e.kind === 'object').toBe(e.shape !== undefined);
    }
    for (let level = 1; level <= 5; level++) {
      expect(loreOfLevel(level, 'note').length).toBeGreaterThanOrEqual(NOTES_PER_LEVEL);
      expect(loreOfLevel(level, 'object').length).toBeGreaterThanOrEqual(OBJECTS_PER_LEVEL);
    }
  });
});

describe('planLoot', () => {
  it('es determinista y cambia de una run a otra', () => {
    const a = loot(42, 1);
    expect(planLoot(a.net, runSeed(a.net.worldSeed, 1))).toEqual(a.spots);
    expect(loot(42, 2).spots).not.toEqual(a.spots);
  });

  it(`reparte lo previsto por nivel en ${WORLDS} mundos`, () => {
    for (let seed = 1; seed <= WORLDS; seed++) {
      const { net, spots } = loot(seed);
      for (let level = 1; level <= 5; level++) {
        const here = spots.filter((s) => levelOf(net, s.station) === level);
        const count = (kind: string) => here.filter((s) => s.kind === kind).length;
        expect(count('battery'), `semilla ${seed} nivel ${level}`).toBe(
          BATTERIES_PER_LEVEL[level - 1],
        );
        expect(count('flare')).toBe(FLARES_PER_LEVEL[level - 1]);
        expect(count('note')).toBe(NOTES_PER_LEVEL);
        expect(count('object')).toBe(OBJECTS_PER_LEVEL);
      }
    }
  });

  it('ids únicos, notas del catálogo y de su nivel, sin repetir en la run', () => {
    for (let seed = 1; seed <= WORLDS; seed++) {
      const { net, spots } = loot(seed);
      expect(new Set(spots.map((s) => s.id)).size).toBe(spots.length);
      const lores = spots.flatMap((s) => (s.lore ? [s.lore] : []));
      expect(new Set(lores).size).toBe(lores.length);
      for (const s of spots) {
        if (s.kind === 'battery' || s.kind === 'flare') expect(s.lore).toBeUndefined();
        else {
          const entry = getLore(s.lore ?? '');
          expect(entry?.kind).toBe(s.kind);
          expect(entry?.level).toBe(levelOf(net, s.station));
        }
      }
    }
  });

  it('nada comparte celda (ni con los fusibles) ni pisa muebles', () => {
    for (let seed = 1; seed <= WORLDS; seed++) {
      const { net, spots } = loot(seed);
      const run = runSeed(net.worldSeed, 1);
      const cells = new Set<string>();
      // Misma celda de la misma planta: encima y debajo sí puede haber
      const mark = (station: string, x: number, y: number, z: number): void => {
        const key = `${station}:${Math.floor(x / CELL)},${Math.floor(z / CELL)},${y}`;
        expect(cells.has(key), `celda repetida ${key} (semilla ${seed})`).toBe(false);
        cells.add(key);
      };
      for (const f of planFuses(net, run)) mark(f.station, f.x, f.y, f.z);
      for (const s of spots) mark(s.station, s.x, s.y, s.z);

      for (const station of net.stations) {
        const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
        for (const s of spots.filter((p) => p.station === station.id)) {
          if (Math.hypot(s.x - geo.spawn.x, s.z - geo.spawn.z) < 3) continue; // lo omite el juego
          // Solo lo que está a su altura: hay muebles encima y debajo, en otras plantas
          for (const p of geo.props.filter(
            (b) => b.y - b.sy / 2 < s.y + 1 && b.y + b.sy / 2 > s.y + 0.05,
          ))
            expect(
              Math.abs(s.x - p.x) < p.sx / 2 + 0.3 && Math.abs(s.z - p.z) < p.sz / 2 + 0.3,
              `botín sobre un mueble (semilla ${seed}, ${station.id})`,
            ).toBe(false);
        }
      }
    }
  });

  it('cada estación del nivel con espacio recibe algo en la mayoría de mundos', () => {
    let empty = 0;
    let total = 0;
    for (let seed = 1; seed <= WORLDS; seed++) {
      const { net, spots } = loot(seed);
      for (let level = 1; level <= 5; level++)
        for (const st of stationsOfLevel(net, level)) {
          total++;
          if (!spots.some((s) => s.station === st.id)) empty++;
        }
    }
    expect(empty / total).toBeLessThan(0.15);
  });

  it('las pilas abundan más arriba que abajo', () => {
    expect(BATTERIES_PER_LEVEL[0]).toBeGreaterThan(BATTERIES_PER_LEVEL[4]);
    const { spots } = loot(7);
    expect(spots.filter((s) => s.kind === 'battery').length).toBe(
      BATTERIES_PER_LEVEL.reduce((a, b) => a + b, 0),
    );
  });
});

describe('diario', () => {
  it('añade una nota una sola vez y la devuelve con su título', () => {
    const save = newSave(1);
    const lore = LORE[0]!;
    expect(addToJournal(save, lore, 3)).toBe(true);
    expect(addToJournal(save, lore, 4)).toBe(false);
    expect(save.journal).toHaveLength(1);
    expect(journalPages(save)).toMatchObject([{ title: lore.title, body: lore.text, run: 3 }]);
  });

  it('el diario sobrevive a un guardado y recarga', () => {
    const save = newSave(1);
    addToJournal(save, LORE[1]!, 1);
    const copy = JSON.parse(JSON.stringify(save)) as typeof save;
    expect(journalPages(copy)).toEqual(journalPages(save));
  });
});

describe('sonidos del botín', () => {
  it('notas con papel, pilas con golpe sordo, bloqueado con rechazo', () => {
    expect(soundForInteraction('loot:note:s1_0:0', false)).toBe('paper');
    expect(soundForInteraction('loot:object:s1_0:1', false)).toBe('paper');
    expect(soundForInteraction('loot:battery:s1_0:2', false)).toBe('pickup');
    expect(soundForInteraction('loot:battery:use', false)).toBe('pickup');
  });
});
