import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/prng';
import { SUMMONS } from '../src/core/tension';
import { SUMMONS_ROOMS } from '../src/gen/announcements';
import { generateWorld } from '../src/gen/world';
import { Summons, type CalledRoom } from '../src/systems/summons';
import { computeStationGeometry } from '../src/world/stationGeometry';

const ROOM: CalledRoom = {
  module: 3,
  type: 'restrooms',
  rect: { x0: 0, x1: 6, z0: 0, z1: 6 },
  y: 4,
};
const inside = { x: 3, y: 4, z: 3 };
const outside = { x: 12, y: 4, z: 3 };

describe('la llamada por tu nombre', () => {
  it('toca al cabo de un rato, y luego muy de tarde en tarde', () => {
    const s = new Summons(new Random(1));
    let t = 0;
    while (!s.due(1, true)) t++;
    expect(t).toBeGreaterThanOrEqual(SUMMONS.early[0] - 1);
    expect(t).toBeLessThanOrEqual(SUMMONS.early[1]);
    t = 0;
    while (!s.due(1, true)) t++;
    expect(t).toBeGreaterThanOrEqual(SUMMONS.every[0] - 1);
    // Sin poder hablar, espera
    const quiet = new Summons(new Random(2));
    for (let k = 0; k < 500; k++) expect(quiet.due(1, false)).toBe(false);
    expect(quiet.due(1, true)).toBe(true);
  });

  it('en la Calma ni se llama ni corre la cuenta: la primera llamada llega después', () => {
    const s = new Summons(new Random(3));
    for (let k = 0; k < 600; k++) expect(s.due(1, true, false)).toBe(false);
    let t = 0;
    while (!s.due(1, true, true)) t++;
    expect(t).toBeGreaterThanOrEqual(SUMMONS.early[0] - 1);
    expect(t).toBeLessThanOrEqual(SUMMONS.early[1]);
  });

  it('acudir a tiempo cuenta; tarde, ya no', () => {
    const s = new Summons(new Random(1));
    s.call('a', ROOM);
    expect(s.update(1, 'a', outside)).toBeNull();
    expect(s.update(1, 'a', { ...inside, y: 0 })).toBeNull(); // otra planta
    expect(s.update(1, 'a', inside)).toBe('entered');
    expect(s.update(1, 'a', inside)).toBeNull();

    s.call('a', ROOM);
    expect(s.update(SUMMONS.answer + 1, 'a', outside)).toBeNull();
    expect(s.update(1, 'a', inside)).toBeNull();
  });

  it('irse a otra estación cancela la llamada', () => {
    const s = new Summons(new Random(1));
    s.call('a', ROOM);
    expect(s.called).toBe(ROOM);
    expect(s.update(1, 'b', outside)).toBeNull();
    expect(s.called).toBeNull();
    // Al volver, ya nadie le llama
    expect(s.update(1, 'a', inside)).toBeNull();
  });

  it('si ya le esperaban, se entera al salir; marcharse de la estación le libra', () => {
    const s = new Summons(new Random(1));
    s.awaitExit('a', ROOM);
    expect(s.update(1, 'a', inside)).toBeNull();
    expect(s.update(1, 'a', outside)).toBe('left');
    s.awaitExit('a', ROOM);
    expect(s.update(1, 'b', outside)).toBeNull();
    expect(s.update(1, 'a', outside)).toBeNull();
  });

  it('casi todas las estaciones tienen una sala a la que citar', () => {
    let total = 0;
    let none = 0;
    for (let seed = 1; seed <= 20; seed++)
      for (const station of generateWorld(seed).network.stations) {
        const g = computeStationGeometry(station);
        total++;
        if (!g.roomAreas.some((r) => SUMMONS_ROOMS.includes(r.type))) none++;
      }
    expect(none / total).toBeLessThan(0.05);
  });
});
