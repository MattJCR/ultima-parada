import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/prng';
import { RADIOS } from '../src/core/tension';
import { BROADCASTS, broadcastLines } from '../src/gen/radio';
import { generateWorld } from '../src/gen/world';
import { RadioSim } from '../src/systems/radios';
import { computeStationGeometry } from '../src/world/stationGeometry';

/** Deja correr `seconds` con el jugador a `distance` y devuelve lo que ha salido. */
function listen(sim: RadioSim, seconds: number, distance: number): string[] {
  const heard: string[] = [];
  for (let t = 0; t < seconds; t += 0.1) {
    const out = sim.update(0.1, distance);
    if (out) heard.push(out === 'on' ? 'on' : out.id);
  }
  return heard;
}

describe('radios', () => {
  it('como mucho una por estación, ninguna al despertar y más cuanto más abajo', () => {
    const count = [0, 0, 0, 0, 0, 0];
    const total = [0, 0, 0, 0, 0, 0];
    for (let seed = 1; seed <= 12; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const isStart = station.id === net.startStation;
        const g = computeStationGeometry(station, { isStart });
        const pieces = g.pieces.filter((p) => p.piece === 'radio');
        expect(pieces.length).toBe(g.radio ? 1 : 0);
        if (isStart) expect(g.radio).toBeNull();
        total[station.level]!++;
        if (g.radio) count[station.level]!++;
      }
    }
    expect(count[5]! / total[5]!).toBeGreaterThan(count[1]! / total[1]!);
  }, 300_000);

  it('solo habla con alguien cerca y no repite hasta haber pasado todas las de su nivel', () => {
    const sim = new RadioSim(5, new Random(4));
    expect(listen(sim, 120, RADIOS.hearing + 1)).toEqual([]);
    const heard = listen(sim, RADIOS.every[1] * BROADCASTS.length, 3);
    expect(new Set(heard.slice(0, BROADCASTS.length)).size).toBe(
      Math.min(heard.length, BROADCASTS.length),
    );
    const up = listen(new RadioSim(1, new Random(4)), 300, 3);
    for (const id of up) expect(BROADCASTS.find((b) => b.id === id)!.from).toBe(1);
  });

  it('apagada arriba se queda apagada; abajo vuelve sola cuando te alejas', () => {
    const up = new RadioSim(2, new Random(4));
    up.toggle();
    expect(listen(up, 60, 30)).toEqual([]);
    expect(up.on).toBe(false);

    const down = new RadioSim(4, new Random(4));
    down.toggle();
    expect(listen(down, 60, 1)).toEqual([]);
    expect(listen(down, 1, 6)).toEqual(['on']);
  });

  it('las que te nombran llevan tu nombre', () => {
    const wanted = BROADCASTS.find((b) => b.id === 'wanted')!;
    expect(broadcastLines(wanted, 'Noa')).toContain('Noa.');
    expect(broadcastLines(wanted, 'Noa').join(' ')).not.toContain('{');
  });
});
