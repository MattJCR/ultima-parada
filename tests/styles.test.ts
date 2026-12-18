import { describe, expect, it } from 'vitest';
import { generateNetwork, LEVEL_NAMES } from '../src/gen/network';
import { STYLES, STYLE_IDS, type StyleId } from '../src/gen/styles';
import { generateWorld } from '../src/gen/world';

const SEEDS = 300;

describe('estilos de estación', () => {
  it('cada estilo trae lo que necesita el render y la rotulación', () => {
    for (const id of STYLE_IDS) {
      const s = STYLES[id];
      expect(s.id).toBe(id);
      expect(s.names.length).toBeGreaterThanOrEqual(6);
      expect(new Set(s.names).size).toBe(s.names.length);
      expect(s.weights).toHaveLength(5);
      expect(s.hallTag.length).toBeGreaterThan(0);
      expect(s.platformTag.length).toBeGreaterThan(0);
      for (const c of [s.wall, s.floor, s.ceil])
        expect(c.every((v) => v >= 0 && v <= 255)).toBe(true);
    }
  });

  it('todas las estaciones tienen estilo, y es determinista con la semilla', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const a = generateNetwork(seed);
      expect(a.stations.every((s) => STYLE_IDS.includes(s.style))).toBe(true);
      expect(generateNetwork(seed).stations.map((s) => s.style)).toEqual(
        a.stations.map((s) => s.style),
      );
    }
  });

  it('en 300 mundos salen todos los estilos, y los viejos pesan más abajo', () => {
    const count = (levels: number[]) => {
      const c = Object.fromEntries(STYLE_IDS.map((id) => [id, 0])) as Record<StyleId, number>;
      for (let seed = 1; seed <= SEEDS; seed++) {
        for (const s of generateNetwork(seed).stations) if (levels.includes(s.level)) c[s.style]++;
      }
      return c;
    };
    const top = count([1]);
    const bottom = count([4, 5]);
    for (const id of STYLE_IDS) expect(top[id] + bottom[id]).toBeGreaterThan(0);
    const old = (c: Record<StyleId, number>) => c.soviet + c.ww2;
    const sum = (c: Record<StyleId, number>) => Object.values(c).reduce((a, b) => a + b, 0);
    expect(old(bottom) / sum(bottom)).toBeGreaterThan(0.4);
    expect(old(top) / sum(top)).toBeLessThan(0.15);
  });

  it('los nombres no se repiten dentro de un nivel y los anclas conservan el suyo', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = generateWorld(seed).network;
      for (let level = 1; level <= 5; level++) {
        const names = net.stations.filter((s) => s.level === level).map((s) => s.name);
        expect(new Set(names).size).toBe(names.length);
        expect(net.stations.find((s) => s.level === level && s.anchor)?.name).toBe(
          LEVEL_NAMES[level - 1],
        );
      }
    }
  });

  it('las estaciones de arriba usan nombres de la reserva de su estilo', () => {
    let fromPool = 0;
    let total = 0;
    for (let seed = 1; seed <= 100; seed++) {
      for (const s of generateNetwork(seed).stations) {
        if (s.level !== 1 || s.anchor) continue;
        total++;
        if (STYLES[s.style].names.includes(s.name)) fromPool++;
      }
    }
    expect(fromPool).toBe(total); // en el nivel -1 la probabilidad es 1
  });
});
