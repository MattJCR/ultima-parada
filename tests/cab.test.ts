import { describe, expect, it } from 'vitest';
import { CAB_STOPS, CabSelector, cabArrival, cabStation, cabStops } from '../src/gen/cab';
import { platformsOf } from '../src/gen/trains';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry } from '../src/world/stationGeometry';

describe('el tren de mantenimiento', () => {
  it('asoma en la estación de cocheras, y solo en ella', () => {
    let narrow = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const net = generateWorld(seed).network;
      const depot = cabStation(net)!;
      expect(net.stations.find((s) => s.id === depot)?.level).toBe(4);
      for (const station of net.stations.filter((s) => s.level === 4)) {
        const geo = computeStationGeometry(station);
        if (station.id !== depot) {
          expect(geo.cab).toBeNull();
          continue;
        }
        expect(geo.cab, `semilla ${seed}`).not.toBeNull();
        if (geo.cab!.width! < 2) narrow++;
      }
    }
    expect(narrow).toBeLessThan(20);
  });

  it('va adonde ya se ha estado de abajo, y siempre a la llegada del -5', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const net = generateWorld(seed).network;
      const last = net.stations.find((s) => s.level === 5 && s.anchor)!;
      expect(cabStops(net, []).map((s) => s.id)).toEqual([last.id]);
      const all = cabStops(
        net,
        net.stations.map((s) => s.id),
      );
      expect(all.length).toBeGreaterThan(1);
      expect(all.length).toBeLessThanOrEqual(CAB_STOPS);
      expect(all.map((s) => s.id)).toContain(last.id);
      for (const stop of all) {
        const level = net.stations.find((s) => s.id === stop.id)!.level;
        expect([4, 5]).toContain(level);
        expect(stop.id).not.toBe(cabStation(net));
        const arrival = cabArrival(net, stop.id, 100);
        // Se baja en un andén que existe
        expect(platformsOf(net, stop.id)).toContain(`${stop.id}/${arrival.legs[0]!.line}`);
      }
    }
  });

  it('elegir destino arranca una sola vez', () => {
    const selector = new CabSelector([{ id: 's5_0', name: 'Fin' }]);
    expect(selector.press(3)).toBe('none');
    expect(selector.press(0)).toBe('ok');
    expect(selector.chosen).toBe('s5_0');
    expect(selector.press(0)).toBe('none');
  });
});
