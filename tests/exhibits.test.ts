import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { EXHIBITS } from '../src/gen/exhibits';
import { getLore } from '../src/gen/lore';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry } from '../src/world/stationGeometry';

describe('carteles, fotos y cuadros', () => {
  it('cada uno tiene su imagen, su dorso y su entrada de diario', () => {
    for (const e of EXHIBITS) {
      expect(existsSync(`public/assets/textures/pictures/${e.picture}.png`), e.picture).toBe(true);
      expect(e.back.length).toBeGreaterThan(0);
      expect(getLore(e.id)).toBe(e);
    }
    for (const level of [1, 2, 3, 4, 5])
      expect(EXHIBITS.filter((e) => e.level === level).length).toBeGreaterThanOrEqual(2);
  });

  it('cuelgan de paredes libres, del nivel que toca y nunca donde se despierta', () => {
    let hung = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const isStart = station.id === net.startStation;
        const g = computeStationGeometry(station, { isStart });
        const site = g.exhibit;
        if (isStart) expect(site).toBeNull();
        if (!site) continue;
        hung++;
        expect(site.entry.level).toBe(station.level);
        expect(g.spots.wallSlots).not.toContain(site.slot);
        expect(g.radio?.slot).not.toBe(site.slot);
      }
    }
    expect(hung).toBeGreaterThan(10);
  }, 300_000);
});
