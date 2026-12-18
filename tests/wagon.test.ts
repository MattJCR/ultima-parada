import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { planWagon, WAGON_CHANCE, WAGON_FLARE_LEVEL, WAGON_TURN } from '../src/gen/wagon';
import { getLore, LORE, loreOfLevel, TRAIN_LORE, trainLoreOfLevel } from '../src/gen/lore';
import { createCarFind } from '../src/systems/carFinds';
import { computeCarGeometry, CAR_WIDTH } from '../src/world/trainCarGeometry';
import { RunManager } from '../src/core/run';
import { newSave } from '../src/core/save';
import type { Hud } from '../src/ui/hud';

const newRun = () => new RunManager(42).run;

const TRAIN = { platform: 'central/l1', index: 0 };
/** El primer tren de la run que lleva algo de la clase `kind`. */
function findWith(kind: string, level: number) {
  for (let index = 0; index < 500; index++) {
    const find = planWagon(7, { ...TRAIN, index }, level);
    if (find?.kind === kind) return find;
  }
  throw new Error(`no sale ${kind}`);
}

describe('cosas en los vagones', () => {
  it('es el mismo hallazgo cada vez que se mira el mismo tren', () => {
    for (let seed = 1; seed <= 200; seed++)
      expect(planWagon(seed, TRAIN, 3)).toEqual(planWagon(seed, TRAIN, 3));
  });

  it('en 1.000 semillas sale de vez en cuando, con lo que toca a cada nivel', () => {
    let trains = 0;
    const kinds = { lore: 0, battery: 0, flare: 0 };
    for (let seed = 1; seed <= 1000; seed++)
      for (let level = 1; level <= 5; level++) {
        trains++;
        const find = planWagon(seed, TRAIN, level);
        if (!find) continue;
        kinds[find.kind]++;
        expect(find.id).toBe('wagon:central/l1:0');
        expect(Math.abs(find.turn)).toBeLessThanOrEqual(WAGON_TURN);
        if (find.kind === 'flare') expect(level).toBeGreaterThanOrEqual(WAGON_FLARE_LEVEL);
        if (find.kind === 'lore') expect(getLore(find.lore!)?.level).toBe(level);
      }
    const found = kinds.lore + kinds.battery + kinds.flare;
    expect(found / trains).toBeGreaterThan(WAGON_CHANCE - 0.03);
    expect(found / trains).toBeLessThan(WAGON_CHANCE + 0.03);
    expect(kinds.lore).toBeGreaterThan(kinds.battery);
    expect(kinds.battery).toBeGreaterThan(kinds.flare);
    expect(kinds.flare).toBeGreaterThan(0);
  });

  it('los textos de vagón son propios: ids únicos y fuera del reparto de las estaciones', () => {
    const ids = [...LORE, ...TRAIN_LORE].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (let level = 1; level <= 5; level++) {
      expect(trainLoreOfLevel(level).length).toBeGreaterThanOrEqual(2);
      const stations = [...loreOfLevel(level, 'note'), ...loreOfLevel(level, 'object')];
      for (const e of trainLoreOfLevel(level)) expect(stations).not.toContain(e);
    }
  });

  it('queda sobre el asiento: ni en el respaldo ni fuera del banco', () => {
    const hud = { toast: () => {} } as unknown as Hud;
    for (const long of [false, true]) {
      const geometry = computeCarGeometry({ long, cars: 3, index: 1 });
      for (let seat = 0; seat < geometry.seats.length; seat++)
        for (const turn of [-WAGON_TURN, 0, WAGON_TURN])
          for (const kind of ['battery', 'flare', 'lore'] as const) {
            const lore = kind === 'lore' ? 't1-n1' : undefined;
            const find = createCarFind({ id: 'w', kind, lore, seat, turn }, geometry, {
              run: newRun(),
              save: newSave(1),
              hud,
              read: () => {},
            })!;
            find.object.updateMatrixWorld(true);
            const body = new THREE.Box3().setFromObject(find.object.children[0]!);
            const side = Math.sign(find.object.position.x);
            const near = Math.min(side * body.min.x, side * body.max.x);
            const far = Math.max(side * body.min.x, side * body.max.x);
            expect(far).toBeLessThanOrEqual(CAR_WIDTH / 2 - 0.12);
            expect(near).toBeGreaterThan(CAR_WIDTH / 2 - 0.58);
            expect(body.min.y).toBeCloseTo(0.45, 5);
            find.dispose();
          }
    }
  });

  it('la pila se coge una sola vez y deja libre el asiento', () => {
    const run = newRun();
    const geometry = computeCarGeometry();
    const find = createCarFind(findWith('battery', 1), geometry, {
      run,
      save: newSave(1),
      hud: { toast: () => {} } as unknown as Hud,
      read: () => {},
    })!;
    const before = run.inventory.length;
    expect(find.occupied()).toBe(true);
    find.item.use();
    expect(run.inventory.length).toBe(before + 1);
    expect(find.item.enabled!()).toBe(false);
    expect(find.occupied()).toBe(false);
  });

  it('una nota se lee y sigue en el asiento', () => {
    const read: string[] = [];
    const find = createCarFind(findWith('lore', 2), computeCarGeometry(), {
      run: newRun(),
      save: newSave(1),
      hud: { toast: () => {} } as unknown as Hud,
      read: (lore) => read.push(lore.id),
    })!;
    expect(find.item.prompt()).toMatch(/^Leer: /);
    find.item.use();
    expect(read).toHaveLength(1);
    expect(find.item.enabled!()).toBe(true);
    expect(find.occupied()).toBe(true);
  });
});
