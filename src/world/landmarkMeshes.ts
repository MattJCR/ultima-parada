/**
 * Las mallas de lo propio de las estaciones ancla (ver `landmarks.ts`): panel de líneas, goteras,
 * luces de emergencia, puente grúa, mosaicos y velas.
 */
import * as THREE from 'three';
import { Random, hashString, subSeed } from '../core/prng';
import { createPsxMaterial, applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import { createLampHalos, type LampHalos } from '../render/atmosphere';
import type { Network, Station } from '../gen/types';
import { BOARD_SIZE, CRANE_HALF, MOSAIC_SIZE, type Landmarks, type Point } from './landmarks';
import {
  BOARD_PX,
  MOSAIC_PX,
  boardStops,
  paintBoard,
  paintMosaic,
  type BoardLine,
} from './landmarkArt';

export type LandmarkSound = 'drip' | 'creak';

export interface LandmarkViews {
  update(
    dt: number,
    player: Point,
    hear: (name: LandmarkSound, at: Point, volume: number) => void,
  ): void;
  /** Lo que se alumbra solo (el panel) se atenúa con la tensión (0..1). */
  setLight(light: number): void;
  dispose(): void;
}

/** Hasta dónde se oye una gota y el crujido de la grúa (m). */
const DRIP_RANGE = 13;
const CREAK_RANGE = 24;

export function createLandmarkViews(
  parent: THREE.Object3D,
  plan: Landmarks,
  net: Network,
  station: Station,
  bake: (object: THREE.Object3D) => void,
): LandmarkViews {
  const root = new THREE.Group();
  root.name = 'landmarks';
  parent.add(root);

  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const seed = subSeed(hashString(station.id), 'landmark-art');
  const rng = new Random(seed);

  const lit = (color: number): THREE.MeshLambertMaterial => own(createPsxMaterial({ color }));
  const glow = (color: number): THREE.MeshBasicMaterial =>
    own(applyPsx(new THREE.MeshBasicMaterial({ color })));
  const canvasTexture = (
    w: number,
    h: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
    crisp = false,
  ): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    paint(canvas.getContext('2d') as CanvasRenderingContext2D);
    const texture = own(new THREE.CanvasTexture(canvas));
    psxTexture(texture, { crisp });
    return texture;
  };
  const box = (
    into: THREE.Object3D,
    material: THREE.Material,
    size: [number, number, number],
    at: [number, number, number],
  ): THREE.Mesh => {
    const cut = (s: number): number => Math.max(1, Math.round(s));
    const g = own(new THREE.BoxGeometry(...size, cut(size[0]), cut(size[1]), cut(size[2])));
    const mesh = new THREE.Mesh(g, material);
    mesh.position.set(...at);
    into.add(mesh);
    return mesh;
  };
  const group = (into: THREE.Object3D, at: Point, yaw = 0): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(at.x, at.y, at.z);
    g.rotation.y = yaw;
    into.add(g);
    return g;
  };
  /** Un marco de cuatro listones alrededor de un panel de `w` × `h` centrado en (0, y). */
  const frame = (into: THREE.Object3D, m: THREE.Material, w: number, h: number, y: number) => {
    for (const side of [-1, 1]) {
      box(into, m, [w + 0.14, 0.07, 0.12], [0, y + side * (h / 2 + 0.035), 0.06]);
      box(into, m, [0.07, h, 0.12], [side * (w / 2 + 0.035), y, 0.06]);
    }
  };

  const halos: LampHalos[] = [];
  const halo = (positions: Point[], color: number): LampHalos => {
    const h = own(createLampHalos(positions, new THREE.Color(color)));
    root.add(h.points);
    halos.push(h);
    return h;
  };
  /** Cosas que laten: cada una se actualiza con el reloj de la estación. */
  const alive: ((t: number, dt: number) => void)[] = [];
  let board: THREE.MeshBasicMaterial | null = null;

  // --- Panel de líneas del Intercambiador ---
  if (plan.board) {
    const lines: BoardLine[] = net.lines
      .filter((l) => l.level === station.level)
      .map((l) => ({
        stops: l.stops.map((id) => ({
          name: net.stations.find((s) => s.id === id)?.name ?? '?',
          here: id === station.id,
        })),
      }));
    const site = group(root, plan.board, plan.board.yaw);
    const { w, h, centre } = BOARD_SIZE;
    const metal = lit(0x2a2c30);
    const still = group(site, { x: 0, y: 0, z: 0 });
    frame(still, metal, w, h, centre);
    box(still, metal, [w, h, 0.05], [0, centre, 0.025]);
    const texture = canvasTexture(
      BOARD_PX.w,
      BOARD_PX.h,
      (ctx) => paintBoard(ctx, station.level, lines, seed),
      true,
    );
    board = own(applyPsx(new THREE.MeshBasicMaterial({ map: texture }), { legible: true }));
    const face = new THREE.Mesh(own(new THREE.PlaneGeometry(w, h)), board);
    face.position.set(0, centre, 0.062);
    site.add(face);
    // Un piloto en cada parada: la mayoría fundidos, alguno falla y el de aquí parpadea en rojo
    const dead = glow(0x1c1a14);
    const amber = glow(0xffb850);
    const red = glow(0xff3020);
    const pin = own(new THREE.BoxGeometry(0.045, 0.045, 0.02));
    boardStops(lines).forEach((stops, l) =>
      stops.forEach((p, i) => {
        const here = lines[l]!.stops[i]!.here;
        const works = !here && rng.chance(0.4);
        const lamp = new THREE.Mesh(pin, here ? red : works ? amber : dead);
        lamp.position.set(
          (p.x / BOARD_PX.w - 0.5) * w,
          centre + (0.5 - p.y / BOARD_PX.h) * h,
          0.072,
        );
        site.add(lamp);
        if (here) alive.push((t) => (lamp.visible = t % 1.1 < 0.7));
        else if (works && rng.chance(0.3)) {
          const at = rng.float() * 10;
          alive.push((t) => (lamp.visible = Math.sin(t * 23 + at) + Math.sin(t * 7.3) > -0.4));
        }
      }),
    );
    bake(still);
  }

  // --- Mosaicos de la Estación Abandonada ---
  plan.mosaics.forEach((m, i) => {
    const site = group(root, m, m.yaw);
    const { w, h, centre } = MOSAIC_SIZE;
    frame(site, lit(0x5a4c38), w, h, centre);
    const texture = canvasTexture(MOSAIC_PX.w, MOSAIC_PX.h, (ctx) =>
      paintMosaic(ctx, m.subject, subSeed(seed, `mosaic:${i}`)),
    );
    const face = new THREE.Mesh(
      own(new THREE.PlaneGeometry(w, h, 10, 6)),
      own(createPsxMaterial({ map: texture })),
    );
    face.position.set(0, centre, 0.05);
    site.add(face);
    bake(site);
  });

  // --- Velas al pie del primero ---
  if (plan.candles.length) {
    const wax = lit(0xc8b48a);
    const flame = glow(0xffc060);
    const flames = plan.candles.map((c) => {
      const tall = rng.range(0.07, 0.19);
      box(root, wax, [0.06, tall, 0.06], [c.x, c.y + tall / 2, c.z]);
      box(root, wax, [0.11, 0.012, 0.11], [c.x, c.y + 0.008, c.z]);
      return {
        mesh: box(root, flame, [0.028, 0.06, 0.028], [c.x, c.y + tall + 0.035, c.z]),
        at: rng.float() * 20,
      };
    });
    // Dos resplandores para todas: uno por vela quemaría la imagen
    const glows = halo(
      [1, 5].map((i) => {
        const c = plan.candles[i]!;
        return { x: c.x, y: c.y + 0.42, z: c.z };
      }),
      0xff9030,
    );
    alive.push((t) => {
      for (const f of flames)
        f.mesh.scale.y = 0.8 + 0.3 * Math.sin(t * 11 + f.at) * Math.sin(t * 4 + f.at * 3);
      glows.setStrength(0.55 + 0.12 * Math.sin(t * 9) * Math.sin(t * 3.1));
    });
  }

  // --- Luces de emergencia de los Andenes Profundos ---
  if (plan.lamps.length) {
    const case_ = lit(0x34302c);
    const red = glow(0xc82010);
    const points = plan.lamps.map((l) => {
      const site = group(root, l, l.yaw);
      box(site, case_, [0.36, 0.2, 0.06], [0, 2.2, 0.03]);
      box(site, red, [0.26, 0.11, 0.05], [0, 2.2, 0.085]);
      return { x: l.x + Math.sin(l.yaw) * 0.16, y: 2.32 + l.y, z: l.z + Math.cos(l.yaw) * 0.16 };
    });
    const glows = halo(points, 0xff2a14);
    alive.push((t) => glows.setStrength(0.75 + 0.25 * Math.sin(t * 2.1)));
  }

  // --- Goteras ---
  const drops = plan.leaks.map((leak) => {
    const water = glow(0x7e99a8);
    const mesh = box(root, water, [0.03, 0.17, 0.03], [leak.x, leak.top, leak.z]);
    const ripple = new THREE.Mesh(
      own(new THREE.RingGeometry(0.82, 1, 14).rotateX(-Math.PI / 2)),
      own(
        applyPsx(
          new THREE.MeshBasicMaterial({
            color: 0x8aa0aa,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          }),
        ),
      ),
    );
    ripple.position.set(leak.x, leak.floor + 0.03, leak.z);
    root.add(ripple);
    // La boca de la gotera: una mancha oscura y húmeda en el techo
    box(root, lit(0x1c1610), [0.22, 0.02, 0.22], [leak.x, leak.top - 0.015, leak.z]);
    return { leak, mesh, ripple, cycle: -1, fallen: true };
  });
  const drip = (t: number, player: Point, hear: Parameters<LandmarkViews['update']>[2]): void => {
    for (const d of drops) {
      const { leak } = d;
      const clock = t / leak.period + leak.phase;
      const cycle = Math.floor(clock);
      const since = (clock - cycle) * leak.period;
      const height = leak.top - leak.floor - 0.06;
      const y = leak.top - 0.06 - 4.9 * since * since;
      const falling = y > leak.floor;
      d.mesh.visible = falling;
      if (falling) d.mesh.position.y = y;
      // Al llegar abajo: el aro en el charco y la gota que suena
      const after = since - Math.sqrt(height / 4.9);
      const material = d.ripple.material as THREE.MeshBasicMaterial;
      material.opacity = after > 0 && after < 0.6 ? 0.5 * (1 - after / 0.6) : 0;
      d.ripple.scale.setScalar(0.06 + Math.max(0, after) * 0.55);
      if (falling) d.fallen = false;
      else if (!d.fallen) {
        d.fallen = true;
        const near = Math.hypot(player.x - leak.x, player.z - leak.z) < DRIP_RANGE;
        if (near && Math.abs(player.y - leak.floor) < 2)
          hear('drip', { x: leak.x, y: leak.floor, z: leak.z }, 0.7);
      }
    }
  };

  // --- Puente grúa de las Cocheras ---
  let creakIn = 4;
  if (plan.crane) {
    const c = plan.crane;
    const site = group(root, c, c.yaw);
    const still = group(site, { x: 0, y: 0, z: 0 });
    const steel = lit(0x6a5a3a);
    const dark = lit(0x2e2c2a);
    const stripes = own(
      createPsxMaterial({
        map: canvasTexture(64, 16, (ctx) => {
          ctx.fillStyle = '#b08c18';
          ctx.fillRect(0, 0, 64, 16);
          ctx.fillStyle = '#17140e';
          for (let x = -16; x < 64; x += 16)
            for (let y = 0; y < 16; y++) ctx.fillRect(x + y, y, 8, 1);
          ctx.fillStyle = 'rgba(90, 40, 10, 0.5)';
          for (let i = 0; i < 60; i++) ctx.fillRect(rng.int(0, 63), rng.int(0, 15), 2, 2);
        }),
      }),
    );
    const length = c.railTo - c.railFrom;
    const middle = (c.railFrom + c.railTo) / 2;
    for (const side of [-CRANE_HALF, CRANE_HALF]) {
      box(still, steel, [0.14, 0.2, length], [side, 3.68, middle]);
      // Colgadas del techo
      for (let z = c.railFrom + 0.2; z < c.railTo; z += 3.9)
        box(still, dark, [0.09, 0.34, 0.09], [side, 3.93, z]);
      box(still, dark, [0.3, 0.16, 0.5], [side, 3.52, 0]);
    }
    for (const z of [-0.16, 0.16])
      box(still, stripes, [CRANE_HALF * 2 + 0.2, 0.26, 0.1], [0, 3.4, z]);
    box(still, dark, [0.6, 0.18, 0.5], [0.1, 3.19, 0]);
    bake(still);
    // Lo que cuelga: dos cadenas, el balancín y un eje con sus dos ruedas
    const hang = group(site, { x: 0.1, y: 3.12, z: 0 });
    const iron = lit(0x55504a);
    for (const x of [-0.5, 0.5])
      for (let k = 0; k < 9; k++)
        box(hang, iron, k % 2 ? [0.07, 0.09, 0.03] : [0.03, 0.09, 0.07], [
          x,
          -0.045 - k * 0.075,
          0,
        ]);
    box(hang, stripes, [1.3, 0.09, 0.12], [0, -0.72, 0]);
    const axle = own(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 8).rotateZ(Math.PI / 2));
    const wheel = own(new THREE.CylinderGeometry(0.29, 0.29, 0.11, 12).rotateZ(Math.PI / 2));
    const rust = lit(0x6a3c24);
    const at = (geometry: THREE.BufferGeometry, x: number): void => {
      const mesh = new THREE.Mesh(geometry, rust);
      mesh.position.set(x, -0.98, 0);
      hang.add(mesh);
    };
    at(axle, 0);
    at(wheel, -0.62);
    at(wheel, 0.62);
    for (const x of [-0.42, 0.42]) box(hang, iron, [0.06, 0.24, 0.06], [x, -0.86, 0]);
    alive.push((t) => {
      hang.rotation.x = 0.04 * Math.sin(t * 1.15);
      hang.rotation.y = 0.12 * Math.sin(t * 0.31);
    });
  }

  let clock = 0;
  return {
    update(dt, player, hear) {
      clock += dt;
      for (const beat of alive) beat(clock, dt);
      drip(clock, player, hear);
      if (plan.crane && (creakIn -= dt) <= 0) {
        creakIn = rng.range(7, 16);
        const c = plan.crane;
        if (Math.hypot(player.x - c.x, player.z - c.z) < CREAK_RANGE)
          hear('creak', { x: c.x, y: c.y + 3, z: c.z }, 0.8);
      }
    },
    setLight(light) {
      board?.color.setScalar(0.25 + 0.6 * light);
    },
    dispose() {
      parent.remove(root);
      for (const x of owned) x.dispose();
    },
  };
}
