import { describe, expect, it } from 'vitest';
import { newSave } from '../src/core/save';
import { generateWorld } from '../src/gen/world';
import { getLore } from '../src/gen/lore';
import { AVAILABLE_LANGS, hasKey, t, type TextKey } from '../src/i18n';
import { addToJournal } from '../src/systems/journal';
import { THREAD_IDS, knownPages, newPapers, progressOf } from '../src/systems/progress';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { lockerDoor } from '../src/world/hideSpots';

const read = (save: ReturnType<typeof newSave>, id: string, run = 0): void => {
  addToJournal(save, getLore(id)!, run);
};

describe('lo que se sabe', () => {
  it('sin nada leído no hay apuntes', () => {
    expect(knownPages(newSave(1))).toEqual([]);
  });

  it('un apunte por hilo, que cambia con lo más lejos que se ha llegado', () => {
    const save = newSave(1);
    read(save, 'bench-m1');
    const [first] = knownPages(save);
    expect(first!.body).toContain(t('known.marta.0'));
    expect(first!.body).toContain(t('known.more'));
    read(save, 'marta-1');
    expect(knownPages(save)[0]!.body).toContain(t('known.marta.1'));
    // Saltarse capítulos se nota
    read(save, 'marta-5', 3);
    const [marta] = knownPages(save);
    expect(marta!.body).toContain(t('known.marta.5'));
    expect(marta!.body).toContain(t('known.gaps'));
    expect(marta!.run).toBe(3);
    expect(marta!.group).toBe('known');
    for (let n = 1; n <= 5; n++) read(save, `ortega-${n}`);
    const ortega = knownPages(save)[1]!;
    expect(ortega.body).toBe(t('known.ortega.5'));
  });

  it('hay texto para cada hilo y cada punto, en todos los idiomas', () => {
    for (const thread of THREAD_IDS)
      for (let n = thread === 'marta' ? 0 : 1; n <= 5; n++)
        expect(hasKey(`known.${thread}.${n}`), `${thread} ${n}`).toBe(true);
    for (const lang of AVAILABLE_LANGS)
      for (const key of ['known.more', 'known.gaps', 'board.newOne'] as TextKey[])
        expect(t(key, undefined, lang).length).toBeGreaterThan(3);
  });

  it('cuenta los papeles que trae cada run y lo que va clavado', () => {
    const save = newSave(1);
    read(save, 'marta-1', 0);
    read(save, 'programa-2', 1);
    read(save, 'ortega-3', 1);
    expect(newPapers(save, 1)).toBe(2);
    expect(newPapers(save, 0)).toBe(1);
    const p = progressOf(save);
    expect(p.threads.ortega).toEqual([false, false, true, false, false]);
    expect(p.tapes).toEqual([false, true, false, false, false]);
    expect(p.bench).toBe(false);
  });
});

describe('la pared del banco', () => {
  it('casi siempre tiene sitio para los papeles', () => {
    let without = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const net = generateWorld(seed).network;
      const station = net.stations.find((s) => s.id === net.startStation)!;
      const bench = computeStationGeometry(station, { isStart: true }).wakeBench!;
      if (bench.board === null) without++;
    }
    expect(without).toBeLessThanOrEqual(4);
  }, 300_000);
});

describe('la puerta de la taquilla', () => {
  it('queda delante de la taquilla mirando hacia donde mire', () => {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const door = lockerDoor({ piece: 'locker', x: 2, y: 0, z: 3, yaw });
      // Su centro (a media hoja de la bisagra), en el plano del frente y centrado
      const cx = door.x + Math.cos(yaw) * 0.435;
      const cz = door.z - Math.sin(yaw) * 0.435;
      expect(cx).toBeCloseTo(2 + Math.sin(yaw) * 0.445);
      expect(cz).toBeCloseTo(3 + Math.cos(yaw) * 0.445);
    }
  });
});
