import type RAPIER from '@dimforge/rapier3d-compat';
import type { Box, StationGeometry } from './stationGeometry';
import type { PlatformId } from '../gen/types';

/** Colliders de Rapier de una estación. Solo depende de Rapier: se prueba en Node. */
export interface StationPhysics {
  body: RAPIER.RigidBody;
  /** Barreras del borde de cada vía. Quitarlas cuando un tren para y abre puertas. */
  barriers: Map<PlatformId, RAPIER.Collider[]>;
  /** Levanta la persiana de la sala cerrada (si la estación tiene): quita su colisión. */
  openGate(): void;
  /** Abre todos los tornos cerrados. */
  openTurnstiles(): void;
  /** Cambia la colisión de una puerta de sala a abierta o cerrada. */
  setDoor(id: string, open: boolean): void;
  /** Abre todas las puertas de sala. */
  openDoors(): void;
  /** ¿Está cerrada esa puerta de sala (o la persiana, `gate`)? Para el sonido. */
  isClosed(id: string): boolean;
  /** ¿Es la hoja de una puerta? A través de ellas no se puede usar nada. */
  isDoor(collider: RAPIER.Collider): boolean;
  /** Baja (`true`) o sube las barreras del paso a nivel. */
  setCrossing(closed: boolean): void;
  dispose(world: RAPIER.World): void;
}

const cuboid = (R: typeof RAPIER, b: Box): RAPIER.ColliderDesc =>
  R.ColliderDesc.cuboid(b.sx / 2, b.sy / 2, b.sz / 2).setTranslation(b.x, b.y, b.z);

export function createStationPhysics(
  R: typeof RAPIER,
  world: RAPIER.World,
  geo: StationGeometry,
): StationPhysics {
  const body = world.createRigidBody(R.RigidBodyDesc.fixed());
  for (const box of geo.solids) world.createCollider(cuboid(R, box), body);
  // Rampas de escalera y pasamanos: la misma caja, inclinada
  for (const box of geo.tilted) {
    const [axis, angle] = box.rotX !== 0 ? (['x', box.rotX] as const) : (['z', box.rotZ] as const);
    const s = Math.sin(angle / 2);
    world.createCollider(
      cuboid(R, box).setRotation({
        x: axis === 'x' ? s : 0,
        y: 0,
        z: axis === 'z' ? s : 0,
        w: Math.cos(angle / 2),
      }),
      body,
    );
  }
  let turnstiles = (geo.gates?.lanes ?? []).map((l) =>
    world.createCollider(cuboid(R, l.box), body),
  );
  let arms: RAPIER.Collider[] = [];
  const leaves = new Set<number>();
  const doors = new Map<string, RAPIER.Collider[]>();
  const opened = new Set<string>();
  const setDoor = (id: string, open: boolean): void => {
    const door = geo.doors.find((d) => d.id === id);
    if (!door) return;
    for (const c of doors.get(id) ?? []) {
      leaves.delete(c.handle);
      world.removeCollider(c, false);
    }
    const list = (open ? door.open : door.closed).map((b) =>
      world.createCollider(cuboid(R, b), body),
    );
    for (const c of list) leaves.add(c.handle);
    doors.set(id, list);
    if (open) opened.add(id);
    else opened.delete(id);
  };
  for (const d of geo.doors) setDoor(d.id, false);

  const barriers = new Map<PlatformId, RAPIER.Collider[]>();
  for (const { platform, box } of geo.barriers) {
    const list = barriers.get(platform) ?? [];
    list.push(world.createCollider(cuboid(R, box), body));
    barriers.set(platform, list);
  }

  const closed = geo.cache?.barrier;
  let gate = closed ? world.createCollider(cuboid(R, closed), body) : null;
  return {
    body,
    barriers,
    openGate() {
      if (gate) world.removeCollider(gate, false);
      gate = null;
    },
    openTurnstiles() {
      for (const c of turnstiles) world.removeCollider(c, false);
      turnstiles = [];
    },
    setDoor,
    openDoors() {
      for (const d of geo.doors) setDoor(d.id, true);
    },
    isClosed: (id) => (id === 'gate' ? gate !== null : doors.has(id) && !opened.has(id)),
    isDoor: (collider) => leaves.has(collider.handle),
    setCrossing(closed) {
      if (closed === arms.length > 0) return;
      if (closed)
        arms = (geo.crossing?.arms ?? []).map((a) => world.createCollider(cuboid(R, a), body));
      else {
        for (const c of arms) world.removeCollider(c, false);
        arms = [];
      }
    },
    dispose: (w) => w.removeRigidBody(body),
  };
}
