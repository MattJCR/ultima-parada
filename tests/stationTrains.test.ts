import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { APPROACH_AUDIO_SECONDS, APPROACH_SECONDS } from '../src/audio/mix';
import type { RunManager } from '../src/core/run';
import { DIR_VEC } from '../src/gen/geometry';
import { TrainPlanner } from '../src/gen/trains';
import { generateWorld } from '../src/gen/world';
import { createStationTrains } from '../src/systems/stationTrains';
import { stockFor } from '../src/world/rollingStock';
import type { BuiltStation } from '../src/world/stationBuilder';
import { computeStationGeometry } from '../src/world/stationGeometry';

/** Las texturas del tren se pintan en un lienzo: aquí no hay DOM y da igual lo que se pinte. */
const context: unknown = new Proxy(
  {},
  { get: () => () => ({ data: [], width: 0, addColorStop: () => {} }), set: () => true },
);
vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });

/** La primera estación con paso a nivel, con sus trenes y sin nada dibujado. */
function setup() {
  for (let seed = 1; seed <= 50; seed++) {
    const net = generateWorld(seed).network;
    for (const station of net.stations) {
      const geometry = computeStationGeometry(station, { isStart: false });
      if (!geometry.crossing) continue;
      const run = { runSeed: seed, elapsed: 0 };
      let barrier = false;
      const built = {
        station,
        geometry,
        root: new THREE.Group(),
        physics: { setCrossing: (closed: boolean) => void (barrier = closed) },
      } as unknown as BuiltStation;
      const trains = createStationTrains(built, {
        runs: { run } as unknown as RunManager,
        planner: new TrainPlanner(net),
        headlight: new THREE.SpotLight(),
        board: () => {},
        stock: (a) => stockFor(net, a),
      });
      return { geometry, crossing: geometry.crossing, run, trains, barrier: () => barrier };
    }
  }
  throw new Error('ninguna estación con paso a nivel');
}

describe('trenes: atropello y paso a nivel', () => {
  it('solo atropella un tren en marcha, en la vía y dentro de su túnel', () => {
    const { geometry, crossing, run, trains, barrier } = setup();
    const seen = { onTrack: 0, dwelling: 0, outside: 0, platform: 0, closed: 0, open: 0 };
    for (run.elapsed = 0; run.elapsed < 900; run.elapsed += 0.25) {
      trains.update(0.25);
      expect(barrier()).toBe(trains.crossingClosed());
      if (trains.crossingClosed()) seen.closed++;
      else seen.open++;
      const sounds = trains.audio();
      for (const stop of geometry.trainStops) {
        const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
        const at = (along: number, y: number) => ({
          x: stop.position.x + dx * along,
          y,
          z: stop.position.z + dz * along,
        });
        const sound = sounds.find((s) => s.id === stop.platform);
        const hit = trains.hits(at(0, -1));
        if (hit) seen.onTrack++;
        if (sound?.hear === 'dwelling' && hit) seen.dwelling++;
        // A la altura del andén no hay atropello, ni más allá de los extremos del túnel
        if (trains.hits(at(0, 0))) seen.platform++;
        for (const along of [stop.corridor[0] - 3, stop.corridor[1] + 3])
          if (trains.hits(at(along, -1))) seen.outside++;
        // Con un tren a la vista (o a punto de entrar) en un andén del paso, las barreras están
        // cerradas; por el túnel se le oye desde mucho antes
        const imminent =
          sound &&
          (sound.hear !== 'approaching' ||
            sound.progress > 1 - APPROACH_SECONDS / APPROACH_AUDIO_SECONDS + 0.01);
        if (imminent && crossing.platforms.includes(stop.platform))
          expect(trains.crossingClosed()).toBe(true);
      }
    }
    expect(seen.onTrack).toBeGreaterThan(0);
    expect(seen.closed).toBeGreaterThan(0);
    expect(seen.open).toBeGreaterThan(0);
    expect({ d: seen.dwelling, p: seen.platform, o: seen.outside }).toEqual({ d: 0, p: 0, o: 0 });
    trains.dispose();
  });
});
