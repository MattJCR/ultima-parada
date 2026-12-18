import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { buildAcousticMap } from '../src/world/acousticMap';
import { createLightBaker, LAMPS_PER_VERTEX } from '../src/world/lightBake';
import { computeStationGeometry } from '../src/world/stationGeometry';

/** Dos salas pegadas (celdas de 3 m) sin paso entre ellas, con un tubo en la primera. */
const acoustics = buildAcousticMap({
  cells: [
    { i: 0, j: 0, f: 0, mod: 0, yf: 0, ceil: 2.7 },
    { i: 0, j: 1, f: 0, mod: 1, yf: 0, ceil: 2.7 },
  ],
  opening: () => false,
  door: () => undefined,
  modules: [{ category: 'room' }, { category: 'room' }],
  tunnels: [],
});
const lamps = [{ x: 1.5, y: 2.65, z: 1.5 }];
const total = (w: Float32Array, v: number): number =>
  w.slice(v * LAMPS_PER_VERTEX, (v + 1) * LAMPS_PER_VERTEX).reduce((a, b) => a + b, 0);

describe('luz horneada', () => {
  it('el suelo de la sala de al lado no recibe nada a través de la pared', () => {
    const bake = createLightBaker({ lamps, acoustics, occluders: [] });
    const up = [0, 1, 0];
    const out = bake([1.5, 0, 1.5, 1.5, 0, 4.5], [...up, ...up]);
    expect(total(out.weight, 0)).toBeGreaterThan(0.1);
    expect(total(out.weight, 1)).toBe(0);
  });

  it('los rincones quedan más oscuros que el centro', () => {
    const floor = { x: 1.5, y: -0.1, z: 1.5, sx: 3, sy: 0.2, sz: 3 };
    const wall = { x: 0, y: 1.35, z: 1.5, sx: 0.3, sy: 2.7, sz: 3 };
    const bake = createLightBaker({ lamps, acoustics, occluders: [floor, wall] });
    const out = bake([0.2, 0, 1.5, 1.6, 0, 1.5], [0, 1, 0, 0, 1, 0]);
    expect(out.occlusion[0]).toBeLessThan(out.occlusion[1]!);
    expect(out.occlusion[1]).toBe(1);
  });

  it('en una estación entera tarda poco y casi todo el suelo tiene alguna luz', () => {
    const station = generateWorld(42).network.stations[0]!;
    const geo = computeStationGeometry(station);
    const points = geo.standing.flatMap((p) => [p.x, p.y, p.z]);
    const normals = geo.standing.flatMap(() => [0, 1, 0]);
    const t0 = performance.now();
    const bake = createLightBaker({
      lamps: geo.fixtures,
      acoustics: geo.acoustics,
      occluders: [...geo.solids, ...geo.ceilings],
    });
    // Unos 200.000 vértices, como los de una estación cargada
    const many = 200_000;
    const position = new Float32Array(many * 3);
    const normal = new Float32Array(many * 3);
    for (let v = 0; v < many; v++) {
      const at = (v % geo.standing.length) * 3;
      position.set(
        [points[at]! + (v % 7) * 0.4, points[at + 1]!, points[at + 2]! + (v % 5) * 0.5],
        v * 3,
      );
      normal.set(normals.slice(at, at + 3), v * 3);
    }
    bake(position, normal);
    const out = bake(points, normals);
    const lit = geo.standing.filter((_, v) => total(out.weight, v) > 0).length;
    console.info(`horneado de 200.000 vértices: ${Math.round(performance.now() - t0)} ms`);
    expect(lit / geo.standing.length).toBeGreaterThan(0.95);
  }, 300_000);
});
