import { Object3D, PointLight } from 'three';
import { describe, expect, it } from 'vitest';
import { FLARE } from '../src/core/tension';
import { Flares, flarePower } from '../src/systems/flares';

const lights = (scene: Object3D): PointLight[] =>
  scene.children.filter((c): c is PointLight => c instanceof PointLight);

describe('bengalas', () => {
  it('prende enseguida, arde un minuto y al final se ahoga', () => {
    expect(flarePower(0)).toBe(0);
    expect(flarePower(1)).toBe(1);
    expect(flarePower(FLARE.seconds - FLARE.sputter)).toBe(1);
    expect(flarePower(FLARE.seconds - 2)).toBeLessThan(0.3);
    expect(flarePower(FLARE.seconds)).toBe(0);
  });

  it('las luces están siempre en la escena: encender no añade ninguna', () => {
    const scene = new Object3D();
    const flares = new Flares(scene, 1);
    expect(lights(scene)).toHaveLength(FLARE.max);
    flares.drop({ x: 0, y: 0, z: 0 });
    flares.update(1);
    expect(lights(scene)).toHaveLength(FLARE.max);
    expect(lights(scene).filter((l) => l.intensity > 0)).toHaveLength(1);
  });

  it('se apaga al cabo de su tiempo y calla su siseo', () => {
    const scene = new Object3D();
    const flares = new Flares(scene, 1);
    let stopped = 0;
    flares.drop({ x: 0, y: 0, z: 0 }, { stop: () => void stopped++ });
    for (let t = 0; t < FLARE.seconds + 1; t += 0.1) flares.update(0.1);
    expect(flares.count).toBe(0);
    expect(stopped).toBe(1);
    expect(lights(scene).every((l) => l.intensity === 0)).toBe(true);
    expect(scene.children).toHaveLength(FLARE.max); // ni rastro de la bengala
  });

  it('con las que caben ardiendo, otra apaga la más vieja', () => {
    const flares = new Flares(new Object3D(), 1);
    const stopped: number[] = [];
    for (let i = 0; i <= FLARE.max; i++)
      flares.drop({ x: i, y: 0, z: 0 }, { stop: () => void stopped.push(i) });
    expect(flares.count).toBe(FLARE.max);
    expect(stopped).toEqual([0]);
    flares.clear();
    expect(flares.count).toBe(0);
    expect(stopped).toHaveLength(FLARE.max + 1);
  });
});
