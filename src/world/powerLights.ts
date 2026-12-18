import * as THREE from 'three';
import { createLampHalos } from '../render/atmosphere';
import { createPsxMaterial } from '../render/psxMaterial';
import { findPath, nearestNode, type NavGraph } from './navGraph';
import type { StationGeometry, Vec3 } from './stationGeometry';

/**
 * Lo que queda encendido con el motor parado (ver `gen/power.ts`): balizas de emergencia en el
 * suelo desde cada punto de llegada hasta la sala de máquinas, y un piloto rojo sobre su puerta y
 * sobre el armario. Van a pilas: se ven a oscuras, con su halo, pero no alumbran.
 */

export interface PowerLights {
  object: THREE.Group;
  /** Balizas, de cada llegada al motor (para probarlas sin pintar). */
  trail: Vec3[];
  dispose(): void;
}

/** Cada cuánto (m) va una baliza. */
const EVERY = 1.5;

/** La malla de andar sin los pasos que cruzan los tornos: sin corriente no se abren. */
export function withoutGates({ nav, gates }: StationGeometry): NavGraph {
  if (!gates) return nav;
  const [x0, x1] = gates.span;
  const crosses = (a: Vec3, b: Vec3): boolean =>
    Math.abs((a.y ?? 0) - gates.y) < 0.5 &&
    Math.abs((b.y ?? 0) - gates.y) < 0.5 &&
    (a.z - gates.z) * (b.z - gates.z) < 0 &&
    a.x > x0 &&
    a.x < x1;
  return {
    nodes: nav.nodes,
    links: nav.links.map((list, i) => list.filter((n) => !crosses(nav.nodes[i]!, nav.nodes[n]!))),
  };
}

/** Puntos del camino desde cada llegada hasta delante del armario, sin repetir. */
export function pilotTrail(geometry: StationGeometry, arrivals: readonly Vec3[]): Vec3[] {
  const motor = geometry.motor;
  if (!motor || geometry.nav.nodes.length === 0) return [];
  const to = nearestNode(geometry.nav, {
    x: motor.x + motor.nx,
    y: motor.y,
    z: motor.z + motor.nz,
  });
  const nav = withoutGates(geometry);
  const out = new Map<string, Vec3>();
  const add = (p: Vec3): void => {
    out.set(`${p.x.toFixed(1)},${(p.y ?? 0).toFixed(1)},${p.z.toFixed(1)}`, p);
  };
  for (const from of arrivals) {
    const path = findPath(nav, nearestNode(nav, from), to);
    if (!path) continue;
    for (let k = 1; k < path.length; k++) {
      const a = geometry.nav.nodes[path[k - 1]!]!;
      const b = geometry.nav.nodes[path[k]!]!;
      const ay = a.y ?? 0;
      // En las escaleras no hay suelo entre los dos nodos: solo los extremos
      if (Math.abs((b.y ?? 0) - ay) > 0.1) {
        add(a);
        add(b);
        continue;
      }
      const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / EVERY));
      for (let i = 1; i <= n; i++)
        add({ x: a.x + ((b.x - a.x) * i) / n, y: ay, z: a.z + ((b.z - a.z) * i) / n });
    }
  }
  return [...out.values()];
}

export function createPowerLights(
  geometry: StationGeometry,
  arrivals: readonly Vec3[],
): PowerLights {
  const object = new THREE.Group();
  object.name = 'powerLights';
  const trail = pilotTrail(geometry, arrivals);
  const disposables: { dispose(): void }[] = [];
  const lamp = (color: number): THREE.MeshLambertMaterial => {
    const m = createPsxMaterial({ color, emissive: color, emissiveIntensity: 1 });
    disposables.push(m);
    return m;
  };
  const green = lamp(0x30e070);
  const red = lamp(0xff3020);
  const box = (w: number, h: number, d: number): THREE.BoxGeometry => {
    const g = new THREE.BoxGeometry(w, h, d);
    disposables.push(g);
    return g;
  };

  const marker = box(0.09, 0.025, 0.09);
  for (const p of trail) {
    const mesh = new THREE.Mesh(marker, green);
    mesh.position.set(p.x, (p.y ?? 0) + 0.015, p.z);
    object.add(mesh);
  }

  const beacons: Vec3[] = [];
  const motor = geometry.motor;
  if (motor) {
    const mark = box(0.16, 0.1, 0.16);
    const put = (x: number, y: number, z: number): void => {
      const mesh = new THREE.Mesh(mark, red);
      mesh.position.set(x, y, z);
      object.add(mesh);
      beacons.push({ x, y, z });
    };
    put(motor.x + motor.nx * 0.12, motor.y + 2.12, motor.z + motor.nz * 0.12);
    const door = geometry.doors.find((d) => d.id === `door:${motor.module}`);
    if (door)
      put(
        door.center.x + door.out.x * 0.2,
        (door.center.y ?? 0) + 2.45,
        door.center.z + door.out.z * 0.2,
      );
  }

  const halo = (at: readonly Vec3[], color: number, strength: number, lift: number): void => {
    if (at.length === 0) return;
    const halos = createLampHalos(
      at.map((p) => ({ x: p.x, y: (p.y ?? 0) + lift, z: p.z })),
      new THREE.Color(color),
    );
    halos.setStrength(strength);
    disposables.push(halos);
    object.add(halos.points);
  };
  // El halo se centra 12 cm por debajo del punto que se le da
  halo(trail, 0x30e070, 0.35, 0.22);
  halo(beacons, 0xff3020, 1.6, 0.12);

  return {
    object,
    trail,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
