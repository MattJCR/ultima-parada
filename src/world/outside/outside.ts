import * as THREE from 'three';
import { Random, subSeed } from '../../core/prng';
import type { StyleId } from '../../gen/styles';
import { applyPsx } from '../../render/psxMaterial';
import { buildCrossingTrain, CROSSING_LENGTH } from './crossingTrain';
import { Painter, type Surface } from './painter';
import { planStretches, SEG_M, stationSegments, type Stretch } from './plan';
import { buildStationHalf, STATION_VARIANTS, type StationPart } from './station';
import {
  makeAdsAtlas,
  makeArtAtlas,
  makeConcrete,
  makeFloor,
  makeGlow,
  makeNameSign,
  makeWallTiles,
} from './textures';
import { buildTunnelHalf, VARIANTS, type HalfSegment } from './tunnel';

/**
 * El exterior del vagón: geometría de verdad que pasa junto a las ventanas. El tren no se mueve;
 * el mundo corre hacia −z según los metros recorridos (`dist`). Se construye por medios segmentos
 * de 16 m: los de túnel salen del plan de tramos y, donde el tren para, se cambian por los de la
 * estación, que así entra en cuadro al frenar y se va al arrancar.
 */

export interface OutsideStop {
  name: string;
  style: StyleId;
}

/** Una lámpara que pasa junto al vagón. */
export interface PassingLamp {
  side: -1 | 1;
  z: number;
  color: number;
}

export interface Outside {
  object: THREE.Group;
  /** Metros recorridos. */
  readonly dist: number;
  /** El tren parará en `stop` dentro de `meters` metros. */
  arriveAt(stop: OutsideStop, meters: number): void;
  /** El tren ha avanzado `meters`. */
  advance(meters: number, speed?: number): void;
  /** La lámpara más cercana a la altura `z` del vagón. */
  nearestLamp(z: number): (PassingLamp & { distance: number }) | null;
  dispose(): void;
}

interface Built {
  geometries: Map<Surface, THREE.BufferGeometry>;
  lamps: HalfSegment['lamps'];
}

interface Stop {
  id: number;
  at: number;
  first: number;
  last: number;
  style: StyleId;
  sign: THREE.Material;
}

interface Slot {
  id: string;
  group: THREE.Group;
  lamps: HalfSegment['lamps'];
}

/** Velocidad aparente del tren que cruza, respecto a la del paisaje. */
const CROSSING_SPEED = 2;

function geometries(painter: Painter): Map<Surface, THREE.BufferGeometry> {
  return new Map(
    [...painter.build()].map(([surface, b]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(b.position, 3));
      g.setAttribute('color', new THREE.BufferAttribute(b.color, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
      return [surface, g];
    }),
  );
}

export function createOutside(opts: {
  seed: number;
  /** Cuánto hay que tener dibujado a cada lado del centro del vagón (m). */
  reach: number;
  /** La estación en la que se ha subido. */
  origin: OutsideStop;
  /** Profundidad del viaje: decide lo que dicen los anuncios. */
  level?: number;
  /** Un tren cruza por la vía de al lado. */
  onPass?: (at: { x: number; y: number; z: number }) => void;
}): Outside {
  const { seed, reach } = opts;
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T): T => (owned.push(o), o);
  const plan = planStretches(subSeed(seed, 'outside'));
  const object = new THREE.Group();
  object.name = 'outside';

  const lit = (map: THREE.Texture | null, legible = false): THREE.Material =>
    own(
      applyPsx(new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide }), {
        legible,
      }),
    );
  const materials: Partial<Record<Surface, THREE.Material>> = {
    wall: lit(own(makeConcrete(seed))),
    tile8: lit(own(makeWallTiles(8, seed + 1))),
    tile16: lit(own(makeWallTiles(16, seed + 2))),
    tile32: lit(own(makeWallTiles(32, seed + 3))),
    floor: lit(own(makeFloor(seed + 4))),
    flat: lit(null),
    art: lit(own(makeArtAtlas(seed + 5)), true),
    ads: lit(own(makeAdsAtlas(opts.level ?? 1, seed + 6)), true),
    halo: own(
      new THREE.MeshBasicMaterial({
        map: own(makeGlow()),
        vertexColors: true,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  };

  const cache = new Map<string, Built>();
  const built = (key: string, make: () => HalfSegment): Built => {
    let b = cache.get(key);
    if (b) return b;
    const half = make();
    b = { geometries: geometries(half.painter), lamps: half.lamps };
    for (const g of b.geometries.values()) own(g);
    cache.set(key, b);
    return b;
  };

  let dist = 0;
  const stops: Stop[] = [];
  let stopCount = 0;
  const addStop = (stop: OutsideStop, at: number): void => {
    const [first, last] = stationSegments(at);
    const sign = lit(own(makeNameSign(stop.name, stop.style)), true);
    stops.push({ id: stopCount++, at, first, last, style: stop.style, sign });
  };

  const slots = new Map<number, Slot>();
  const stretchAt = (g: number): Stretch => plan(g);

  const describe = (
    g: number,
    side: -1 | 1,
  ): { id: string; make: () => Built; sign?: THREE.Material } => {
    const stop = stops.find((s) => g >= s.first && g <= s.last);
    if (stop) {
      const part: StationPart = g === stop.first ? 'first' : g === stop.last ? 'last' : 'mid';
      const variant =
        ((((g - stop.first) * (side > 0 ? 1 : 3)) % STATION_VARIANTS) + STATION_VARIANTS) %
        STATION_VARIANTS;
      const key = `s:${stop.style}:${side}:${part}:${variant}`;
      return {
        id: `${key}:${stop.id}`,
        make: () => built(key, () => buildStationHalf(stop.style, side, part, variant)),
        sign: stop.sign,
      };
    }
    const stretch = stretchAt(g);
    const roll = subSeed(stretch.seed, `${g}:${side}`);
    const variant = roll % VARIANTS[stretch.kind];
    const key = `t:${stretch.kind}:${side}:${variant}`;
    return { id: key, make: () => built(key, () => buildTunnelHalf(stretch.kind, side, variant)) };
  };

  /** Deja puestos los segmentos que se ven y quita los que ya han pasado. */
  const refresh = (): void => {
    const from = Math.floor((dist - reach) / SEG_M);
    const to = Math.floor((dist + reach) / SEG_M);
    for (const [key, slot] of slots) {
      const g = Math.floor(key / 2);
      if (g < from || g > to) {
        object.remove(slot.group);
        slots.delete(key);
      }
    }
    for (let g = from; g <= to; g++) {
      for (const side of [-1, 1] as const) {
        const key = g * 2 + (side > 0 ? 1 : 0);
        const want = describe(g, side);
        let slot = slots.get(key);
        if (!slot || slot.id !== want.id) {
          if (slot) object.remove(slot.group);
          const data = want.make();
          const group = new THREE.Group();
          for (const [surface, geometry] of data.geometries) {
            const material = surface === 'name' ? want.sign : materials[surface];
            if (material) group.add(new THREE.Mesh(geometry, material));
          }
          object.add(group);
          slot = { id: want.id, group, lamps: data.lamps };
          slots.set(key, slot);
        }
        slot.group.position.z = g * SEG_M - dist;
      }
    }
  };

  // --- El tren que cruza ---
  let crossing: THREE.Group | null = null;
  let crossingFrom = 0;
  let announced = false;
  const passed = new Set<number>();
  const crossingGeometries = (): Map<Surface, THREE.BufferGeometry> => {
    let b = cache.get('crossing-train');
    if (!b) {
      // Va hacia donde se ha subido el jugador: lleva la librea de ese metro
      b = { geometries: geometries(buildCrossingTrain(opts.origin.style)), lamps: [] };
      for (const g of b.geometries.values()) own(g);
      cache.set('crossing-train', b);
    }
    return b.geometries;
  };
  const updateCrossing = (): void => {
    if (!crossing) {
      // Sale cuando un tramo de cruce asoma por delante, lejos de cualquier estación
      const g = Math.floor((dist + reach) / SEG_M);
      if (g < 0) return;
      const stretch = stretchAt(g);
      if (stretch.kind !== 'crossing' || passed.has(stretch.start)) return;
      if (stops.some((s) => s.at - dist > -60 && s.at - dist < 170)) return;
      passed.add(stretch.start);
      crossing = new THREE.Group();
      for (const [surface, geometry] of crossingGeometries()) {
        const material = materials[surface];
        if (material) crossing.add(new THREE.Mesh(geometry, material));
      }
      crossingFrom = dist;
      announced = false;
      object.add(crossing);
    }
    const z = reach + 6 - (dist - crossingFrom) * CROSSING_SPEED;
    crossing.position.z = z;
    if (!announced && z < 14) {
      announced = true;
      opts.onPass?.({ x: 4, y: 1.2, z: 0 });
    }
    if (z + CROSSING_LENGTH < -reach) {
      object.remove(crossing);
      crossing = null;
    }
  };

  // --- Estelas: los brillos que la velocidad estira, pegados al cristal por fuera ---
  const streakRng = new Random(subSeed(seed, 'streaks'));
  const streakGeo = own(new THREE.PlaneGeometry(1, 0.014).rotateY(Math.PI / 2));
  const streakMats = [0xfff0d0, 0xa8c0e8].map((color) =>
    own(
      applyPsx(
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      ),
    ),
  );
  const span = reach * 2;
  const streaks = Array.from({ length: 28 }, (_, i) => {
    const mesh = new THREE.Mesh(streakGeo, streakMats[i % 3 === 0 ? 1 : 0]);
    const side = i % 2 === 0 ? 1 : -1;
    mesh.position.set(side * streakRng.range(2.05, 2.35), streakRng.range(0.95, 2.3), 0);
    mesh.visible = false;
    object.add(mesh);
    return { mesh, at: streakRng.range(0, span), length: streakRng.range(0.5, 1.6) };
  });
  const moveStreaks = (speed: number): void => {
    // Solo se ven de verdad a toda marcha
    const strength = speed ** 3;
    for (const m of streakMats) m.opacity = 0.3 * strength;
    for (const s of streaks) {
      s.mesh.visible = strength > 0.02;
      s.mesh.scale.z = s.length * (0.3 + 2.2 * speed);
      s.mesh.position.z = ((((s.at - dist) % span) + span) % span) - reach;
    }
  };

  addStop(opts.origin, 0);
  refresh();

  return {
    object,
    get dist() {
      return dist;
    },
    arriveAt(stop, meters) {
      addStop(stop, dist + meters);
      // Las que ya quedaron atrás no vuelven
      while (stops.length > 1 && stops[0]!.last * SEG_M + SEG_M < dist - reach) stops.shift();
      refresh();
    },
    advance(meters, speed = 0) {
      moveStreaks(speed);
      if (meters === 0) return;
      dist += meters;
      refresh();
      updateCrossing();
    },
    nearestLamp(z) {
      let best: (PassingLamp & { distance: number }) | null = null;
      for (const [key, slot] of slots) {
        const side: -1 | 1 = key - Math.floor(key / 2) * 2 === 1 ? 1 : -1;
        for (const lamp of slot.lamps) {
          const at = lamp.z + slot.group.position.z;
          const distance = Math.abs(at - z);
          if (!best || distance < best.distance)
            best = { side, z: at, color: lamp.color, distance };
        }
      }
      return best;
    },
    dispose() {
      object.clear();
      slots.clear();
      cache.clear();
      for (const o of owned) o.dispose();
    },
  };
}
