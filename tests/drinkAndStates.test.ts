import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import type { Input } from '../src/player/input';
import { PLAYER, PlayerController } from '../src/player/controller';
import { planProps } from '../src/world/props';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { surfaceTagAt } from '../src/world/surface';

beforeAll(async () => {
  await RAPIER.init();
});

/** Mandos que corren hacia delante sin parar. */
const runner = {
  consumeLook: () => ({ yaw: 0, pitch: 0 }),
  isDown: (key: string) => key === 'run',
  moveAxis: () => ({ x: 0, y: 1 }),
} as unknown as Input;

const secondsUntilWinded = (player: PlayerController, world: RAPIER.World): number => {
  for (let t = 0; t < 60; t += 0.05) {
    player.update(0.05);
    world.step();
    if (player.stamina === 0) return t + 0.05;
  }
  return Infinity;
};

const spawn = (): { player: PlayerController; world: RAPIER.World } => {
  const world = new RAPIER.World({ x: 0, y: -9.8, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(500, 0.5, 500).setTranslation(0, -0.5, 0));
  const player = new PlayerController(RAPIER, world, runner, 1, new THREE.Vector3(0, 0, 0));
  return { player, world };
};

describe('comer y beber', () => {
  it('la bebida da el triple de aguante y la comida el doble; manda lo último', () => {
    const plain = spawn();
    const base = secondsUntilWinded(plain.player, plain.world);
    expect(base).toBeCloseTo(PLAYER.runSeconds, 0);

    const fed = spawn();
    fed.player.consume('drink');
    fed.player.consume('drink'); // otra lata no suma nada
    expect(secondsUntilWinded(fed.player, fed.world)).toBeCloseTo(base * 3, 0);

    const eaten = spawn();
    eaten.player.consume('drink');
    eaten.player.consume('food'); // la comida sustituye a la bebida
    expect(secondsUntilWinded(eaten.player, eaten.world)).toBeCloseTo(base * 2, 0);
  });
});

describe('cómo se encuentra el mobiliario', () => {
  it('alguna cosa está encendida o abierta, pocas, y siempre las mismas con la misma semilla', () => {
    let total = 0;
    let on = 0;
    for (let seed = 1; seed <= 6; seed++) {
      for (const station of generateWorld(seed).network.stations) {
        const { pieces } = computeStationGeometry(station);
        const props = planProps(pieces, [], seed);
        expect(props.map((p) => !!p.on)).toEqual(planProps(pieces, [], seed).map((p) => !!p.on));
        expect(planProps(pieces).some((p) => p.on)).toBe(false);
        total += props.length;
        on += props.filter((p) => p.on).length;
      }
    }
    expect(on / total).toBeGreaterThan(0.03);
    expect(on / total).toBeLessThan(0.25);
  });
});

describe('qué se pisa', () => {
  it('cada superficie tiene su material: suelos, vía y escaleras', () => {
    const tags = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      for (const station of generateWorld(seed).network.stations) {
        const g = computeStationGeometry(station);
        for (const b of [...g.floors, ...g.pitFloors]) {
          const tag = surfaceTagAt(g, b.x, b.y + b.sy / 2, b.z);
          if (tag) tags.add(tag);
        }
        for (const p of g.pieces)
          if (p.piece === 'rubber_mat') expect(surfaceTagAt(g, p.x, p.y, p.z)).toBe('rubber');
      }
    }
    expect(tags.has('pit')).toBe(true);
    expect([...tags].length).toBeGreaterThanOrEqual(3);
  });

  it('en el aire o fuera de la estación no hay nada que pisar', () => {
    const net = generateWorld(1).network;
    const g = computeStationGeometry(net.stations[0]!);
    expect(surfaceTagAt(g, 999, 0, 999)).toBeNull();
  });
});

describe('agacharse', () => {
  const player = (): {
    keys: Set<string>;
    player: PlayerController;
    step: (seconds: number) => void;
  } => {
    const keys = new Set<string>();
    const input = {
      consumeLook: () => ({ yaw: 0, pitch: 0 }),
      moveAxis: () => ({ x: 0, y: keys.has('forward') ? 1 : 0 }),
      isDown: (a: string) => keys.has(a),
    } as unknown as Input;
    const world = new RAPIER.World({ x: 0, y: -9.8, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0));
    // Una losa a 1,3 m del suelo entre z = -2 y -3: solo se pasa agachado
    world.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.2, 0.5).setTranslation(0, 1.5, -2.5));
    const p = new PlayerController(RAPIER, world, input, 1, new THREE.Vector3(0, 0, 0));
    world.step();
    const step = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        p.update(1 / 60);
        world.step();
      }
    };
    return { keys, player: p, step };
  };

  it('de pie no se cabe bajo una losa baja', () => {
    const { keys, player: p, step } = player();
    keys.add('forward');
    step(3);
    expect(p.position.z).toBeGreaterThan(-2);
  });

  it('agachado se pasa, y no se levanta mientras haya algo encima', () => {
    const { keys, player: p, step } = player();
    keys.add('forward').add('crouch');
    step(2.1); // 1,2 m/s: queda debajo de la losa
    expect(p.position.z).toBeLessThan(-2.1);
    expect(p.position.z).toBeGreaterThan(-2.9);
    keys.clear();
    step(0.5);
    expect(p.crouching).toBe(true);
    keys.add('forward');
    step(2); // sale por el otro lado sin soltarse a medias
    expect(p.position.z).toBeLessThan(-3.3);
    expect(p.crouching).toBe(false);
  });
});
