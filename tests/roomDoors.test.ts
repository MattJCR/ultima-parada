import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { lockedRoom } from '../src/gen/caches';
import { instanceGeometry } from '../src/gen/layout';
import { generateWorld } from '../src/gen/world';
import { doorKind, type RoomDoor } from '../src/world/roomDoors';
import { computeStationGeometry, type Box } from '../src/world/stationGeometry';
import { createStationPhysics } from '../src/world/stationPhysics';

beforeAll(async () => {
  await RAPIER.init();
});

const overlaps = (a: Box, b: Box, slack = 0.01): boolean =>
  Math.abs(a.x - b.x) < (a.sx + b.sx) / 2 - slack &&
  Math.abs(a.y - b.y) < (a.sy + b.sy) / 2 - slack &&
  Math.abs(a.z - b.z) < (a.sz + b.sz) / 2 - slack;

/** Rayo que cruza el hueco por la mitad de la primera hoja, de fuera adentro. */
function through(world: RAPIER.World, door: RoomDoor): boolean {
  const leaf = door.leaves[0]!;
  const x = leaf.hinge.x + (Math.cos(leaf.closedYaw) * leaf.width) / 2;
  const z = leaf.hinge.z - (Math.sin(leaf.closedYaw) * leaf.width) / 2;
  const ray = new RAPIER.Ray(
    {
      x: x + door.out.x * 0.5,
      y: (door.center.y ?? 0) + door.aimY - 0.2,
      z: z + door.out.z * 0.5,
    },
    { x: -door.out.x, y: 0, z: -door.out.z },
  );
  return world.castRay(ray, 1, true) !== null;
}

describe('puertas de las salas', () => {
  it('cada sala tiene su puerta, salvo la que cierra la persiana', () => {
    let doors = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const net = generateWorld(seed).network;
      for (const st of net.stations) {
        const geo = computeStationGeometry(st, { isStart: st.id === net.startStation });
        const rooms = st.modules.flatMap((m, i) => {
          const category = instanceGeometry(m)!.def.category;
          return category === 'room' || category === 'filler' ? [i] : [];
        });
        const shuttered = geo.cache?.type === 'gate' ? lockedRoom(st)?.module : undefined;
        // La puertecilla del mostrador y la puerta de servicio (un atajo) no son de sala
        const wall = geo.doors.filter((d) => d.kind !== 'counter' && d.id !== 'shortcut');
        expect(wall.map((d) => d.id).sort(), `semilla ${seed} ${st.id}`).toEqual(
          rooms
            .filter((i) => i !== shuttered)
            .map((i) => `door:${i}`)
            .sort(),
        );
        doors += geo.doors.length;
      }
    }
    expect(doors).toBeGreaterThan(1000);
  });

  it('solo el puesto de mando de la llave pide tarjeta (la «puerta azul»)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const net = generateWorld(seed).network;
      const key = net.keys.find((k) => k.room === 'control_room')!;
      for (const st of net.stations) {
        const geo = computeStationGeometry(st, { isStart: st.id === net.startStation });
        const carded = geo.doors.filter((d) => d.id !== 'shortcut' && d.lock !== undefined);
        expect(
          carded.map((d) => d.room),
          `semilla ${seed} ${st.id}`,
        ).toEqual(st.id === key.station ? ['control_room'] : []);
        if (carded[0]) expect(carded[0].lock!.kind).toBe('card');
      }
    }
  });

  it('cerrada tapa el paso, abierta lo deja libre y su hoja no se mete en los muebles', () => {
    const kinds = new Set<string>();
    for (const seed of [1, 7, 42, 99]) {
      const net = generateWorld(seed).network;
      for (const st of net.stations) {
        const geo = computeStationGeometry(st, { isStart: st.id === net.startStation });
        if (geo.doors.length === 0) continue;
        const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
        const physics = createStationPhysics(RAPIER, world, geo);
        world.step();
        for (const door of geo.doors) {
          kinds.add(door.kind);
          if (door.kind !== 'counter') expect(door.kind).toBe(doorKind(door.room));
          const where = `semilla ${seed} ${st.id} ${door.room}`;
          expect(through(world, door), `${where}: cerrada`).toBe(true);
          physics.setDoor(door.id, true);
          world.step();
          expect(through(world, door), `${where}: abierta`).toBe(false);
          physics.setDoor(door.id, false);
          world.step();
          expect(through(world, door), `${where}: vuelta a cerrar`).toBe(true);
          for (const leaf of door.open)
            for (const prop of geo.props)
              expect(overlaps(leaf, prop), `${where}: hoja contra ${prop.mat}`).toBe(false);
        }
        world.free();
      }
    }
    expect([...kinds].sort()).toEqual(['counter', 'glazed', 'plain', 'service']);
  });

  it('el panel de la sala cerrada está en una pared libre, a mano desde fuera', () => {
    let gates = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const net = generateWorld(seed).network;
      for (const st of net.stations) {
        const geo = computeStationGeometry(st, { isStart: st.id === net.startStation });
        const cache = geo.cache;
        if (cache?.type !== 'gate') continue;
        gates++;
        const { panel, use } = cache;
        // Delante del panel no hay pared ni mueble, y detrás sí hay pared
        const at = (d: number) => ({
          x: panel.x + Math.sin(panel.yaw) * d,
          y: panel.y,
          z: panel.z + Math.cos(panel.yaw) * d,
          sx: 0,
          sy: 0,
          sz: 0,
        });
        expect(geo.solids.some((b) => overlaps(b, at(-0.05), 0))).toBe(true);
        expect(geo.solids.some((b) => overlaps(b, at(0.14), 0))).toBe(false);
        expect(use.y - (cache.y ?? 0)).toBeCloseTo(1.3);
        expect(Math.hypot(use.x - cache.x, use.z - cache.z)).toBeLessThan(1.6);
      }
    }
    expect(gates).toBeGreaterThan(50);
  });
});
