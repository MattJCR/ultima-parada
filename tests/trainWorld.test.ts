import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { createStationPhysics } from '../src/world/stationPhysics';
import {
  CAR_WIDTH,
  computeCarGeometry,
  createCarPhysics,
  CAR_HEIGHT,
  PASS_H,
  RAIL_X,
} from '../src/world/trainCarGeometry';
import { DIR_VEC } from '../src/gen/geometry';
import {
  DOORS_PASSABLE,
  TRAIN_START,
  TRAIN_WIDTH,
  carDoorPoints,
  corridorPlanes,
  doorOpenness,
  doorPoints,
  platformSpawn,
  trainOffset,
} from '../src/world/trainMesh';
import * as THREE from 'three';
import { AIM_CONE_DEG, REACH } from '../src/systems/interaction';

beforeAll(async () => {
  await RAPIER.init();
});

const EYE = 1.6;
const capsuleAt = (x: number, z: number) => ({
  pos: { x, y: 0.9, z },
  shape: new RAPIER.Capsule(0.55, 0.3),
});

describe('andén: aparición al bajar del tren', () => {
  it('en 40 mundos el spawn y el sitio frente a cada puerta tienen suelo, caben y alcanzan la puerta', () => {
    const problems: string[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
        if (geo.trainStops.length === 0) continue;
        const w = new RAPIER.World({ x: 0, y: 0, z: 0 });
        createStationPhysics(RAPIER, w, geo);
        w.step();
        for (const stop of geo.trainStops) {
          const sp = platformSpawn(stop);
          const tag = `${seed}/${station.id}/${stop.platform}`;
          // el spawn y el sitio frente a cada puerta: con suelo, libres y con la puerta a tiro
          const look = { x: -Math.sin(sp.yaw), z: -Math.cos(sp.yaw) };
          const [ax, az] = DIR_VEC[stop.arriveDir] as readonly [number, number];
          for (const along of [0, -3.6, 3.6]) {
            const px = sp.position.x + ax * along;
            const pz = sp.position.z + az * along;
            const where = `${tag}@${along}`;
            const down = w.castRay(
              new RAPIER.Ray({ x: px, y: 0.5, z: pz }, { x: 0, y: -1, z: 0 }),
              2,
              true,
            );
            if (!down || Math.abs(0.5 - down.timeOfImpact) > 0.05)
              problems.push(`${where}: sin suelo`);
            const c = capsuleAt(px, pz);
            if (w.intersectionWithShape(c.pos, { x: 0, y: 0, z: 0, w: 1 }, c.shape))
              problems.push(`${where}: cápsula incrusta`);
            if (along === 0) continue;
            const ok = doorPoints(stop).some((d) => {
              const dx = d.x - px;
              const dz = d.z - pz;
              const dist = Math.hypot(dx, d.y - EYE, dz);
              const cos = (dx * look.x + dz * look.z) / dist;
              return dist <= REACH && cos >= Math.cos((AIM_CONE_DEG * Math.PI) / 180);
            });
            if (!ok) problems.push(`${where}: puerta fuera de alcance o de cono`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('vagón', () => {
  for (const long of [false, true]) {
    it(`${long ? 'largo' : 'normal'}: se recorre de punta a punta, las puertas se alcanzan y se apunta a ellas`, () => {
      const geo = computeCarGeometry({ long });
      const w = new RAPIER.World({ x: 0, y: 0, z: 0 });
      createCarPhysics(RAPIER, w, geo);
      w.step();
      const body = w.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
          geo.spawn.x,
          geo.spawn.y + 0.9,
          geo.spawn.z,
        ),
      );
      const collider = w.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.3), body);
      const kcc = w.createCharacterController(0.02);
      kcc.setSlideEnabled(true);
      kcc.enableSnapToGround(0.2);
      w.step();

      // el spawn está dentro y libre
      expect(
        w.intersectionWithShape(body.translation(), { x: 0, y: 0, z: 0, w: 1 }, collider.shape),
      ).toBeTruthy(); // sólo se toca a sí mismo
      const others: number[] = [];
      w.intersectionsWithShape(
        body.translation(),
        { x: 0, y: 0, z: 0, w: 1 },
        collider.shape,
        (c) => {
          if (c.handle !== collider.handle) others.push(c.handle);
          return true;
        },
      );
      expect(others).toEqual([]);

      // de punta a punta por el pasillo central
      const half = geo.length / 2 - 0.6;
      for (const target of [-half, half, 0]) {
        for (let n = 0; n < 2000; n++) {
          const t = body.translation();
          const dz = target - t.z;
          if (Math.abs(dz) < 0.05) break;
          const step = Math.sign(dz) * Math.min(2.2 / 60, Math.abs(dz));
          kcc.computeColliderMovement(collider, {
            x: 0,
            y: kcc.computedGrounded() ? 0 : -0.2,
            z: step,
          });
          const m = kcc.computedMovement();
          body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
          w.step();
        }
        expect(Math.abs(body.translation().z - target)).toBeLessThan(0.15);
      }

      // desde el spawn, mirando a la puerta: a tiro, dentro del cono y sin pared que la tape
      const eye = { x: geo.spawn.x, y: EYE, z: geo.spawn.z };
      for (const d of geo.doors) {
        if (Math.abs(d.point.z - geo.spawn.z) > 0.01) continue;
        const dx = d.point.x - eye.x;
        const dy = d.point.y - eye.y;
        const dist = Math.hypot(dx, dy);
        expect(dist).toBeLessThanOrEqual(REACH);
        expect(dx / dist).toBeGreaterThanOrEqual(Math.cos((AIM_CONE_DEG * Math.PI) / 180));
      }
    });
  }

  it('el panel de destino es legible: al menos 2 m de ancho y relación 4:1', () => {
    const geo = computeCarGeometry({ long: false });
    for (const s of geo.signs) {
      const width = s.box.sx;
      const height = s.box.sy;
      expect(width).toBeGreaterThanOrEqual(2);
      expect(width / height).toBeCloseTo(4, 5);
    }
  });
});

describe('vagón: convoy visible tras puertas cerradas', () => {
  it('el convoy tiene tantos coches como se piden y solo el del jugador tiene colisión', () => {
    const geo = computeCarGeometry({ cars: 4, index: 2 });
    expect(geo.cars).toBe(4);
    expect(geo.layout).toHaveLength(4);
    expect(geo.layout[2]!.z).toBe(0);
    // la cabeza (índice 0) queda hacia +z y la cola hacia −z
    expect(geo.layout[0]!.z).toBeGreaterThan(geo.layout[1]!.z);
    expect(geo.layout[3]!.z).toBeLessThan(0);
    expect(geo.span.max).toBeGreaterThan(geo.length / 2 + 20);
    // todas las cajas con colisión están dentro del coche del jugador
    for (const b of geo.solids)
      expect(Math.abs(b.z)).toBeLessThanOrEqual(geo.length / 2 + 0.3 + 1e-6);
    // y hay luces y puertas de salida en el resto del convoy
    expect(geo.fixtures.some((f) => f.z > geo.length)).toBe(true);
    expect(geo.doors).toHaveLength(8);
  });

  it('las puertas entre coches están cerradas: no se puede pasar a otro coche', () => {
    const geo = computeCarGeometry({ cars: 3, index: 1 });
    const w = new RAPIER.World({ x: 0, y: 0, z: 0 });
    createCarPhysics(RAPIER, w, geo);
    w.step();
    for (const dir of [-1, 1]) {
      // por el centro del hueco y por la ventanilla: el testero entero bloquea
      for (const y of [0.5, 1.3]) {
        const hit = w.castRay(
          new RAPIER.Ray({ x: 0, y, z: 0 }, { x: 0, y: 0, z: dir }),
          geo.length,
          true,
        );
        expect(hit).not.toBeNull();
        expect(hit!.timeOfImpact).toBeLessThan(geo.length / 2 + 0.5);
      }
    }
  });

  it('la ventanilla de la puerta deja ver el coche siguiente (hueco visual sin hoja)', () => {
    const geo = computeCarGeometry({ cars: 2, index: 0 });
    const doorPanels = geo.gangway.filter((b) => b.mat === 'doorpanel');
    expect(doorPanels.length).toBeGreaterThan(0);
    // por la ventanilla (x = 0, y = 1,3) ninguna hoja tapa el paso
    const covers = doorPanels.some(
      (b) => Math.abs(b.x) < b.sx / 2 && Math.abs(1.3 - b.y) < b.sy / 2,
    );
    expect(covers).toBe(false);
    // los extremos del convoy no tienen puerta: solo las dos hojas (una por coche) que dan a la pasarela
    expect(new Set(doorPanels.map((b) => b.z)).size).toBe(2);
  });
});

describe('puertas y asientos del tren', () => {
  it('las puertas corredoras se abren al parar y se cierran antes de arrancar', () => {
    expect(doorOpenness('arriving', 0.5)).toBe(0);
    expect(doorOpenness('dwelling', 0)).toBe(0);
    expect(doorOpenness('dwelling', 0.04)).toBeCloseTo(0.5, 5);
    expect(doorOpenness('dwelling', 0.5)).toBe(1);
    expect(doorOpenness('dwelling', 0.96)).toBeCloseTo(0.5, 5);
    expect(doorOpenness('dwelling', 1)).toBe(0);
    expect(doorOpenness('departing', 0.1)).toBe(0);
    // se pasa mientras están lo bastante abiertas, nunca con el tren en marcha
    expect(doorOpenness('dwelling', 0.2)).toBeGreaterThanOrEqual(DOORS_PASSABLE);
  });

  it('cada asiento tiene respaldo contra la pared, por encima del cojín y sin invadir el pasillo', () => {
    const geo = computeCarGeometry({ long: false });
    const backs = geo.benches.filter((b) => b.mat === 'seatback');
    const cushions = geo.benches.filter((b) => b.mat === 'prop');
    expect(backs.length).toBe(cushions.length);
    expect(backs.length).toBeGreaterThan(8);
    for (const b of backs) {
      expect(b.y - b.sy / 2).toBeLessThanOrEqual(0.46); // arranca en el cojín
      expect(b.y + b.sy / 2).toBeLessThan(1.1); // por debajo de las ventanas
      expect(Math.abs(b.x) + b.sx / 2).toBeLessThanOrEqual(CAR_WIDTH / 2 + 1e-6); // dentro del vagón
      expect(Math.abs(b.x) - b.sx / 2).toBeGreaterThanOrEqual(0.9); // no pasa del bloque colisionable
    }
  });

  it('las barras junto a las puertas no cierran el pasillo central ni la puerta', () => {
    const geo = computeCarGeometry({ long: false });
    expect(geo.poles.length).toBe(4);
    for (const p of geo.poles) {
      expect(Math.abs(p.x)).toBeGreaterThan(0.6); // la cápsula (r = 0,3) pasa por el centro
      expect(p.x).toBeLessThan(CAR_WIDTH / 2 - 0.3);
      expect(geo.solids).toContain(p);
    }
  });
});

describe('el tren atraviesa la estación', () => {
  it('trainOffset: entra desde atrás, para y sigue de largo sin volver nunca sobre sus pasos', () => {
    for (const cars of [1, 3, 6]) {
      expect(trainOffset('arriving', 0, cars)).toBe(TRAIN_START);
      expect(trainOffset('arriving', 1, cars)).toBeCloseTo(0);
      expect(trainOffset('dwelling', 0.5, cars)).toBe(0);
      expect(trainOffset('departing', 0, cars)).toBeCloseTo(0);
      // Al entrar el offset baja de forma monótona a 0, y al salir sigue bajando (negativo): no hay tramo de vuelta
      let prev = Infinity;
      for (const [state, n] of [
        ['arriving', 20],
        ['departing', 20],
      ] as const)
        for (let i = 0; i <= n; i++) {
          const o = trainOffset(state, i / n, cars);
          expect(o).toBeLessThanOrEqual(prev + 1e-9);
          prev = o;
        }
      // La cola (a (cars-1) pasos de la cabeza) termina bien dentro del túnel de delante
      expect(trainOffset('departing', 1, cars)).toBeLessThan(-40 - (cars - 1) * 19);
    }
  });

  it('en 40 mundos la cabeza para junto al final del andén y las vías de una isla van en sentidos contrarios', () => {
    let islands = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
        for (const stop of geo.trainStops) {
          const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
          // El centro del andén queda por detrás de la cabeza (la cabeza está en el extremo de delante)
          const back =
            (stop.centre.x - stop.position.x) * dx + (stop.centre.z - stop.position.z) * dz;
          expect(back, `${seed}/${stop.platform}`).toBeLessThan(0);
        }
        const dirs = geo.trainStops.map((t) => t.arriveDir);
        if (dirs.length >= 2 && new Set(dirs).size === 2) islands++;
      }
    }
    expect(islands).toBeGreaterThan(0);
  });
});

describe('el tren no sale de su vía', () => {
  it('en 300 mundos el corredor nunca pisa salas ni pasillos y se pierde más allá de la niebla', () => {
    const problems: string[] = [];
    let stops = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations) {
        const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
        for (const stop of geo.trainStops) {
          stops++;
          const tag = `${seed}/${stop.platform}`;
          const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
          const [back, front] = stop.corridor;
          // Los dos extremos quedan a oscuras, bien lejos del andén (la niebla son 20 m)
          if (stop.platformSpan[0] - back < 30 || front - stop.platformSpan[1] < 30)
            problems.push(`${tag}: corredor corto ${back}..${front}`);
          const half = TRAIN_WIDTH / 2 - 0.05;
          for (let s = back; s <= front; s += 1)
            for (const side of [-half, 0, half]) {
              const x = stop.position.x + dx * s - dz * side;
              const z = stop.position.z + dz * s + dx * side;
              const area = geo.areaAt(x, z);
              if (area !== null && area !== 'platform') problems.push(`${tag}@${s}: ${area}`);
            }
          // Solo se puede subir por puertas que dan al andén; las del coche de cabeza, siempre
          const doors = carDoorPoints(stop);
          if (doors.filter((d) => d.car === 0).length !== 2) problems.push(`${tag}: sin puertas`);
          for (const { point } of doors) {
            const along = (point.x - stop.position.x) * dx + (point.z - stop.position.z) * dz;
            if (along < stop.platformSpan[0] || along > stop.platformSpan[1])
              problems.push(`${tag}: puerta fuera del andén`);
          }
        }
      }
    }
    expect(stops).toBeGreaterThan(300);
    expect(problems.slice(0, 20)).toEqual([]);
  });

  it('los planos de recorte dejan pasar el corredor y cortan lo que queda fuera', () => {
    const net = generateWorld(7).network;
    for (const station of net.stations) {
      const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
      for (const stop of geo.trainStops) {
        const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
        const planes = corridorPlanes(stop);
        const drawn = (s: number) => {
          const p = new THREE.Vector3(stop.position.x + dx * s, 1, stop.position.z + dz * s);
          return planes.every((plane) => plane.distanceToPoint(p) >= 0);
        };
        const [back, front] = stop.corridor;
        for (const s of [back + 0.1, 0, front - 0.1]) expect(drawn(s)).toBe(true);
        for (const s of [back - 0.1, front + 0.1]) expect(drawn(s)).toBe(false);
      }
    }
  });
});

describe('vagón: carteles y asientos', () => {
  const geo = computeCarGeometry({ cars: 3, index: 1, long: true });

  it('el panel de destino va pegado al testero, bajo el techo y entre las barras', () => {
    expect(geo.signs).toHaveLength(6);
    for (const { box, mount, facing } of geo.signs) {
      const car = geo.layout.find((c) => Math.abs(c.z - mount.z) <= c.length / 2)!;
      const wall = car.z + (facing * car.length) / 2;
      // la carcasa toca la pared y la pantalla toca la carcasa: nada flota
      expect(mount.z + (facing * mount.sz) / 2).toBeCloseTo(wall, 6);
      expect(box.z + (facing * box.sz) / 2).toBeCloseTo(mount.z - (facing * mount.sz) / 2, 6);
      expect(mount.x + mount.sx / 2).toBeLessThan(RAIL_X - 0.025);
      expect(mount.y + mount.sy / 2).toBeLessThan(CAR_HEIGHT);
      expect(mount.y - mount.sy / 2).toBeGreaterThan(PASS_H);
    }
  });

  it('hay plazas en el coche del jugador, sobre los bancos y mirando al pasillo', () => {
    expect(geo.seats.length).toBeGreaterThanOrEqual(8);
    const mine = geo.layout[geo.index]!;
    for (const seat of geo.seats) {
      expect(Math.abs(seat.eyes.z - mine.z)).toBeLessThan(mine.length / 2);
      const bench = geo.benches.find(
        (b) =>
          b.mat === 'prop' &&
          Math.abs(seat.point.x - b.x) <= b.sx / 2 &&
          Math.abs(seat.point.z - b.z) <= b.sz / 2,
      );
      expect(bench).toBeDefined();
      // mirando con `yaw`, el frente (−sin, −cos) apunta hacia el centro del vagón
      expect(Math.sign(-Math.sin(seat.yaw))).toBe(-Math.sign(seat.eyes.x));
    }
  });
});
