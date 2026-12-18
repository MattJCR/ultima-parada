import * as THREE from 'three';
import { createPsxMaterial } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import { lineWidth, paintText } from './signFont';
import { t } from '../i18n';
import { drawnKey } from './drawnText';
import { makeCabTexture } from '../render/cabFace';
import {
  makeBayTexture,
  makeDoorLeafTexture,
  makeEndTexture,
  makeLouvreTexture,
  makeRollsignTexture,
  makeRoofTexture,
  makeSideTexture,
  makeSideWindowTexture,
  type Paint,
} from '../render/trainTextures';
import { DIR_VEC } from '../gen/geometry';
import type { TrainState } from '../gen/trains';
import {
  BODY_BOTTOM,
  HALF_WIDTH,
  ROLLING_STOCK,
  noseSetback,
  type Lamp,
  type StockId,
} from './rollingStock';
import { shellGeometry } from './trainShell';
import { type TrainStop, type Vec3, spawnFromTrack } from './stationGeometry';

/**
 * Tren visto desde el andén: un convoy de varios coches de su modelo (`rollingStock.ts`) con ventanas
 * encendidas, puertas y faros que entra por el túnel, para con el primer coche junto al andén y
 * las puertas abiertas, y se va marcha atrás. Los demás coches quedan detrás, dentro del túnel
 * negro: de lejos se ve un tren larguísimo que sale de la oscuridad. Su posición es una función
 * pura del estado de la visita (`trainOffset`), sin animación propia que pueda desfasarse del
 * horario. El interior jugable es otra escena (`trainCar.ts`).
 */

/** Largo de cada coche (m). */
export const TRAIN_LENGTH = 18;
/**
 * Ancho de la caja (m). La vía más estrecha mide una celda (3 m) y los muros se comen 15 cm a cada
 * lado: quedan 2,7 m libres, así que con los salientes el tren no puede pasar de ahí.
 */
export const TRAIN_WIDTH = 2 * HALF_WIDTH;
/** Semiancho real con hojas de puerta y rótulos: lo que no puede tocar ninguna pared. */
export const TRAIN_HALF_ENVELOPE = TRAIN_WIDTH / 2 + 0.085;
/** Coches máximos de un convoy y separación (pasarela) entre ellos (m). */
export const MAX_CARS = 6;
export const CAR_GAP = 1.2;
const PITCH = TRAIN_LENGTH + CAR_GAP;
/** Distancia (m) del centro del tren a cada puerta, a lo largo del tren. */
export const DOOR_OFFSET = 3.6;
/**
 * A cuántos metros de la parada (hacia atrás) está la cabeza del tren cuando empieza a entrar: más que
 * el andén más largo (60 m) y la niebla (20 m), para que no se vea aparecer.
 */
export const TRAIN_START = 90;
/** Metros que la cola del tren se adentra en el túnel de delante antes de ocultarlo (más allá de la niebla). */
const DEPART_CLEAR = 42;

/** Altura (m) del punto más alto del tren, ventilaciones del techo incluidas. */
export const TRAIN_TOP = 2.65;

export interface TrainMesh {
  group: THREE.Group;
  /** Apertura de las puertas: 0 = cerradas … 1 = abiertas del todo (las hojas corren a los lados). */
  setDoors(open: number): void;
  /** Cuántos coches se ven (1..`MAX_CARS`); el primero es el del andén. */
  setCars(count: number): void;
  /**
   * Rótulos rojos en los costados: «DIRECTO -n» en un tren directo, «ULTIMO» en el último de la run.
   * `null` = tren normal.
   */
  setBanner(banner: number | 'last' | null): void;
  /** Faro delantero (extremo +Z local), por si hay que poner una luz. */
  front: THREE.Object3D;
  dispose(): void;
}

/** Ancho de cada hoja de puerta (m) y lo que corre al abrir (m). */
const LEAF_W = 0.7;
const LEAF_TRAVEL = 0.72;

/**
 * Planos de recorte de un tren: solo se dibuja lo que cae dentro del corredor de su vía. El convoy
 * mide más que los túneles; sin esto, la cola y la cabeza atravesarían las salas que hay detrás.
 */
export function corridorPlanes(stop: TrainStop): THREE.Plane[] {
  const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
  const at = stop.position.x * dx + stop.position.z * dz;
  const [back, front] = stop.corridor;
  return [
    new THREE.Plane(new THREE.Vector3(dx, 0, dz), -(at + back)),
    new THREE.Plane(new THREE.Vector3(-dx, 0, -dz), at + front),
  ];
}

/** Qué tren es: su modelo, lo sucio que está, su semilla y el número de su línea. */
export interface TrainSkin {
  stock: StockId;
  dirt: number;
  seed: number;
  route?: string;
}

const LAMP_COLORS: Record<Lamp['color'], number> = {
  white: 0xfff4dc,
  red: 0xff2020,
  green: 0x30d060,
  amber: 0xffb040,
};

/**
 * `clip`: planos del corredor (`corridorPlanes`); requieren `renderer.localClippingEnabled`.
 * `parked`: un solo coche apagado, el de las cocheras (sin luces, faros ni pilotos).
 */
export function createTrainMesh(
  skin: TrainSkin,
  clip: THREE.Plane[] = [],
  parked = false,
): TrainMesh {
  const stock = ROLLING_STOCK[skin.stock];
  const paint: Paint = { stock, dirt: skin.dirt, seed: skin.seed };
  const group = new THREE.Group();
  group.name = 'train';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T): T => (owned.push(o), o);
  const material = (params: Parameters<typeof createPsxMaterial>[0]) => {
    const m = own(createPsxMaterial(params));
    m.clippingPlanes = clip;
    m.clipShadows = true;
    return m;
  };

  // Aparcado, todo apagado: los cristales oscuros y ninguna lámpara encendida
  const lit = (intensity: number): number => (parked ? 0 : intensity);
  const unlit = parked ? 0x34363a : 0xffffff;
  /** Superficie que además brilla por sí misma según `glow`. */
  const glowing = (map: THREE.Texture, glow: THREE.Texture, intensity: number, color = 0xffffff) =>
    material({
      map,
      color,
      emissive: 0xffffff,
      emissiveMap: glow,
      emissiveIntensity: lit(intensity),
    });

  const sideMat = material({ map: own(makeSideTexture(paint)) });
  const endMat = material({ map: own(makeEndTexture(paint)) });
  const roofMat = material({ map: own(makeRoofTexture(paint)) });
  const cabTex = makeCabTexture(paint, skin.route ?? '1');
  const cabMat = glowing(own(cabTex.map), own(cabTex.glow), 1);
  const underMat = material({ color: 0x1a1a1c });
  const metal = material({ color: 0x3a3c40 });
  const lightMetal = material({ color: 0x8a8e92 });
  const frameMat = material({ color: 0x15161a });
  const gangMat = material({ color: 0x2c2d31 });
  const roofTint = new THREE.Color(`rgb(${stock.roof.color.join(',')})`);
  const fittingMat = material({ color: roofTint });
  const bayTex = own(
    makeBayTexture({
      body: stock.interior.wall,
      stripe: stock.interior.stripe,
      dirt: skin.dirt,
      seed: skin.seed,
    }),
  );
  const bayMat = glowing(bayTex, bayTex, 0.7, unlit);
  // Con las ventanas a oscuras de la guerra, la luz de dentro se ve menos
  const windowGlow = stock.windows.netting ? 0.45 : 0.75;
  const leafTex = makeDoorLeafTexture(paint);
  const leafMat = glowing(own(leafTex.map), own(leafTex.glow), windowGlow, unlit);
  /** Ventanas: una textura por cada ancho distinto. */
  const windowMats = new Map<number, THREE.MeshLambertMaterial>();
  const windowHeight = stock.windows.top - stock.windows.bottom;
  const windowY = (stock.windows.top + stock.windows.bottom) / 2;
  const windowGeos = new Map<number, THREE.BufferGeometry>();
  for (const { width } of stock.windows.list) {
    if (windowMats.has(width)) continue;
    const tex = makeSideWindowTexture(paint, width);
    const m = glowing(own(tex.map), own(tex.glow), windowGlow, unlit);
    m.alphaTest = 0.5;
    windowMats.set(width, m);
    windowGeos.set(
      width,
      own(new THREE.PlaneGeometry(width, windowHeight, Math.ceil(width * 2), 2)),
    );
  }
  const red = material({
    color: parked ? 0x401010 : 0xff2020,
    emissive: 0xff2020,
    emissiveIntensity: lit(1),
  });
  const amber = material({
    color: parked ? 0x3a2a14 : 0xffb040,
    emissive: 0xffb040,
    emissiveIntensity: lit(0.9),
  });
  const lampOff = material({ color: 0x401010 });
  const lampOn = material({ color: 0xff3020, emissive: 0xff3020, emissiveIntensity: 1 });

  // Geometrías compartidas por todos los coches
  const headGeo = own(shellGeometry(stock, TRAIN_LENGTH, true));
  const carGeo = own(shellGeometry(stock, TRAIN_LENGTH, false));
  const box = (w: number, h: number, d: number) => own(new THREE.BoxGeometry(w, h, d));
  // Subdivididos: de cerca, la textura afín doblaba las franjas de una puerta de un solo quad
  const bayGeo = own(new THREE.BoxGeometry(0.04, 2.1, LEAF_W * 2, 1, 5, 4));
  const leafGeo = own(new THREE.BoxGeometry(0.07, 2.1, LEAF_W, 1, 5, 2));
  const railGeo = box(0.05, 0.04, LEAF_W * 2 + 0.7); // carril de la puerta, arriba
  const lampGeo = box(0.5, 0.3, 0.06);
  const doorLampGeo = box(0.06, 0.1, 0.2);
  const gangGeo = box(1.9, 2.9, CAR_GAP + 0.3);
  const gangFrameGeo = box(2.1, 3.05, 0.12);
  const bogieGeo = box(1.8, 0.4, 3.2);
  const axleGeo = box(2.1, 0.22, 0.22);
  const motorGeo = box(0.9, 0.35, 1.2);
  const couplerGeo = box(0.18, 0.14, 0.34);
  const signTex = own(makeRollsignTexture(paint));
  const signMat = glowing(signTex, signTex, 0.6);
  const signGeo = own(new THREE.PlaneGeometry(1.1, 0.24, 2, 1));
  const louvreMat = stock.louvres ? material({ map: own(makeLouvreTexture(paint)) }) : null;
  const louvreGeo = stock.louvres
    ? own(new THREE.PlaneGeometry(stock.louvres[1] - stock.louvres[0], windowHeight, 4, 1))
    : null;

  // Lo que lleva el techo de cada modelo, sin pasar nunca de `TRAIN_TOP`
  const crown = stock.roof.profile[stock.roof.profile.length - 1]![1];
  const roofFittings = (car: THREE.Group): void => {
    const room = TRAIN_TOP - crown;
    const put = (w: number, h: number, d: number, z: number, mat: THREE.Material, y = 0) => {
      const mesh = new THREE.Mesh(box(w, h, d), mat);
      mesh.position.set(0, crown + y + h / 2 - 0.02, z);
      mesh.castShadow = true;
      car.add(mesh);
    };
    switch (stock.roof.fittings) {
      case 'ac':
        for (const z of [-4.8, 4.8]) put(1.5, room, 3.2, z, metal);
        for (const z of [-1.2, 1.2]) put(0.9, 0.08, 0.9, z, lightMetal);
        break;
      case 'vents':
        for (const z of [-6, -2, 2, 6]) put(0.7, Math.min(0.1, room), 1.0, z, fittingMat);
        break;
      case 'mushroom':
        for (const z of [-6.5, -3.9, -1.3, 1.3, 3.9, 6.5])
          put(0.3, Math.min(0.12, room), 0.3, z, frameMat);
        break;
      case 'clerestory': {
        // Linternón: cuerpo estrecho de la madera del coche, con ventanillos encendidos y su tapa
        const wood = material({ color: new THREE.Color(`rgb(${stock.body.join(',')})`) });
        put(1.2, room - 0.03, 15, 0, wood);
        for (let z = -6.6; z <= 6.6; z += 2.2) put(1.24, 0.08, 1.2, z, amber, 0.05);
        put(1.4, 0.05, 15.3, 0, fittingMat, room - 0.04);
        break;
      }
      case 'beacon':
        put(0.34, Math.min(0.2, room), 0.34, 7.2, amber);
        break;
      case 'none':
        break;
    }
  };

  // Rótulo de tren directo: se ve desde el andén, antes de subir
  const expressGeo = box(0.06, 0.4, 1.5);
  const expressMats = new Map<string, THREE.Material>();
  const expressSigns: THREE.Mesh[] = [];
  const expressMaterial = (level: number | 'last'): THREE.Material => {
    const cacheKey = drawnKey(String(level));
    let mat = expressMats.get(cacheKey);
    if (!mat) {
      const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 16 });
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = '#7a0c08';
      ctx.fillRect(0, 0, 64, 16);
      ctx.fillStyle = '#ffe0c0';
      const text = level === 'last' ? t('train.last') : t('train.express', { level });
      paintText(ctx, text, Math.floor((64 - lineWidth(text)) / 2), 5);
      const map = own(psxTexture(new THREE.CanvasTexture(canvas), { crisp: true }));
      mat = material({
        map,
        emissive: 0xffffff,
        emissiveMap: map,
        emissiveIntensity: 0.9,
      });
      expressMats.set(cacheKey, mat);
    }
    return mat;
  };

  const leaves: { mesh: THREE.Mesh; base: number; dir: number }[] = [];
  const doorLamps: THREE.Mesh[] = [];
  const cars: THREE.Group[] = [];
  const gangways: THREE.Group[] = [];
  const tails: THREE.Group[] = [];
  let front: THREE.Object3D | null = null;

  const put = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  /** Un plano pegado al costado `s` (1 o −1), mirando hacia fuera. */
  const onSide = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    s: number,
    y: number,
    z: number,
  ): void => {
    const m = put(parent, geo, mat, s * (HALF_WIDTH + 0.015), y, z);
    m.rotation.y = (s * Math.PI) / 2;
    m.castShadow = false;
  };

  const midY = 0.7;
  for (let k = 0; k < (parked ? 1 : MAX_CARS); k++) {
    const car = new THREE.Group();
    car.position.z = -k * PITCH;
    const head = k === 0;
    // Grupos de la carrocería: costados, techo, bajos, testero de delante y de detrás
    put(
      car,
      head ? headGeo : carGeo,
      [sideMat, roofMat, underMat, head ? cabMat : endMat, endMat],
      0,
      0,
      0,
    );
    for (const s of [-1, 1]) {
      const x = s * HALF_WIDTH;
      for (const w of stock.windows.list) {
        // Tras la cabina, algunos modelos llevan el compartimento de equipos en vez de ventanas
        if (head && stock.louvres && w.z + w.width / 2 > stock.louvres[0]) continue;
        onSide(car, windowGeos.get(w.width)!, windowMats.get(w.width)!, s, windowY, w.z);
      }
      if (head && stock.louvres)
        onSide(car, louvreGeo!, louvreMat!, s, windowY, (stock.louvres[0] + stock.louvres[1]) / 2);
      for (const z of [-DOOR_OFFSET, DOOR_OFFSET]) {
        // Hueco con el interior iluminado, dos hojas que corren a los lados por delante de la
        // carrocería (puerta de tapón) y su carril; un piloto rojo sobre la puerta mientras se mueve
        put(car, bayGeo, bayMat, x + s * 0.015, 0.95, z);
        put(car, railGeo, metal, x + s * 0.045, 2.03, z);
        for (const dir of [-1, 1]) {
          const base = z + dir * (LEAF_W / 2);
          const mesh = put(car, leafGeo, leafMat, x + s * 0.045, 0.95, base);
          leaves.push({ mesh, base, dir });
        }
        doorLamps.push(put(car, doorLampGeo, lampOff, x + s * 0.03, 2.11, z));
      }
      // Rótulo lateral de destino, entre las puertas, sobre las ventanas
      onSide(car, signGeo, signMat, s, 1.92, 0);
      const express = put(car, expressGeo, amber, x + s * 0.03, 1.95, 0); // pegado a la chapa
      express.visible = false;
      expressSigns.push(express);
      // Bajos: eje con ruedas, bogies, motores y cajas de equipo
      for (const z of [-5.5, 5.5]) {
        put(car, bogieGeo, metal, s * 0.1, BODY_BOTTOM - 0.05, z);
        put(car, motorGeo, frameMat, s * 0.7, BODY_BOTTOM - 0.35, z + 0.8);
      }
    }
    for (const z of [-5.5, 5.5]) put(car, axleGeo, lightMetal, 0, BODY_BOTTOM - 0.25, z - 0.6);
    roofFittings(car);

    if (head) {
      // La cabina va pintada en su testero; en relieve, los faros con su carcasa y el enganche
      const zf = TRAIN_LENGTH / 2;
      for (const lamp of stock.cab.lamps) {
        const z = zf - noseSetback(stock, lamp.y);
        const color = LAMP_COLORS[lamp.color];
        const glass = material({
          color: parked ? 0x4a4a44 : color,
          emissive: color,
          emissiveIntensity: lit(1),
        });
        const shape = (grow: number, depth: number): THREE.BufferGeometry => {
          if (lamp.h !== undefined) return box(lamp.w + grow, lamp.h + grow, depth);
          const r = lamp.w + grow / 2;
          return own(new THREE.CylinderGeometry(r, r, depth, 8).rotateX(Math.PI / 2));
        };
        put(car, shape(0.07, 0.07), frameMat, lamp.x, lamp.y, z + 0.035);
        const mesh = put(car, shape(0, 0.05), glass, lamp.x, lamp.y, z + 0.075);
        if (lamp.color === 'white') front = mesh;
      }
      put(car, couplerGeo, metal, 0, -0.52, zf + 0.17);
    }
    // Último coche: pilotos rojos (solo se ven en él)
    const tail = new THREE.Group();
    put(tail, lampGeo, red, 0.75, 0.5, -TRAIN_LENGTH / 2 - 0.03);
    put(tail, lampGeo, red, -0.75, 0.5, -TRAIN_LENGTH / 2 - 0.03);
    car.add(tail);
    tails.push(tail);
    // Pasarela al coche de detrás: fuelle y marcos de goma en cada extremo
    const gang = new THREE.Group();
    put(gang, gangGeo, gangMat, 0, midY - 0.1, -(TRAIN_LENGTH + CAR_GAP) / 2);
    put(gang, gangFrameGeo, frameMat, 0, midY - 0.1, -TRAIN_LENGTH / 2 - 0.02);
    put(gang, gangFrameGeo, frameMat, 0, midY - 0.1, -TRAIN_LENGTH / 2 - CAR_GAP - 0.1);
    car.add(gang);
    gangways.push(gang);
    cars.push(car);
    group.add(car);
  }

  const setCars = (count: number): void => {
    const n = Math.max(1, Math.min(MAX_CARS, Math.round(count)));
    cars.forEach((c, k) => (c.visible = k < n));
    gangways.forEach((g, k) => (g.visible = k < n - 1));
    tails.forEach((t, k) => (t.visible = k === n - 1));
  };
  setCars(1);

  let shown = -1;
  return {
    group,
    front: front as unknown as THREE.Object3D,
    setCars,
    setBanner(banner) {
      for (const sign of expressSigns) {
        sign.visible = banner !== null;
        if (banner !== null) sign.material = expressMaterial(banner);
      }
    },
    setDoors(open) {
      const t = Math.max(0, Math.min(1, open));
      if (t === shown) return;
      shown = t;
      const e = t * t * (3 - 2 * t); // arranque y parada suaves
      for (const l of leaves) l.mesh.position.z = l.base + l.dir * e * LEAF_TRAVEL;
      // Piloto rojo mientras las puertas se mueven (ni cerradas del todo ni abiertas del todo)
      const moving = t > 0.001 && t < 0.999;
      for (const lamp of doorLamps) lamp.material = moving ? lampOn : lampOff;
    },
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}

/**
 * Cuánto están abiertas las puertas (0..1) según el estado de la visita: se abren nada más parar
 * (el primer 8 % de la espera) y se cierran antes de arrancar (el último 8 %). Con el tren en
 * marcha están cerradas. Función pura del estado, como la posición del tren.
 */
export function doorOpenness(state: TrainState, progress: number): number {
  if (state !== 'dwelling') return 0;
  const ramp = 0.08;
  return Math.max(0, Math.min(1, Math.min(progress / ramp, (1 - progress) / ramp)));
}

/** ¿Están lo bastante abiertas para entrar o salir? */
export const DOORS_PASSABLE = 0.6;

/**
 * Metros que el centro del primer coche está desplazado de su parada, contados hacia ATRÁS (positivo)
 * respecto al sentido de la marcha. Entra desde el túnel de atrás frenando (cuadrática), espera
 * quieto y sigue de largo hacia el túnel de delante acelerando (negativo): nunca da marcha atrás.
 * Al irse recorre lo que mide el convoy más `DEPART_CLEAR` m, para que la cola quede perdida en la
 * niebla del túnel antes de ocultar el tren.
 */
export function trainOffset(state: TrainState, progress: number, cars = 1): number {
  if (state === 'arriving') return TRAIN_START * (1 - progress) ** 2;
  if (state === 'dwelling') return 0;
  return -((Math.max(1, cars) - 1) * PITCH + DEPART_CLEAR) * progress ** 2;
}

/** Coloca el tren en su vía. `null` = no hay tren (se oculta). */
export function placeTrain(
  mesh: TrainMesh,
  stop: TrainStop,
  visit: { state: TrainState; progress: number; cars?: number } | null,
): void {
  mesh.group.visible = visit !== null;
  if (!visit) return;
  mesh.setCars(visit.cars ?? 1);
  mesh.setDoors(doorOpenness(visit.state, visit.progress));
  const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
  const off = trainOffset(visit.state, visit.progress, visit.cars ?? 1);
  mesh.group.position.set(stop.position.x - dx * off, 0, stop.position.z - dz * off);
  mesh.group.rotation.y = Math.atan2(dx, dz); // +Z local → sentido de la marcha al entrar
}

/**
 * Las puertas de todos los coches que dan al andén (puntos de interacción, a 1 m del suelo), dos
 * por coche; `car` 0 es la cabeza y los demás van detrás. Las que quedan más allá del andén, dentro
 * del túnel, no cuentan: desde la sala de al lado se alcanzarían a través de la pared.
 */
export function carDoorPoints(stop: TrainStop): { point: Vec3; car: number }[] {
  const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
  const [sx, sz] = DIR_VEC[stop.platformSide] as readonly [number, number];
  const out: { point: Vec3; car: number }[] = [];
  for (let car = 0; car < MAX_CARS; car++)
    for (const d of [-DOOR_OFFSET, DOOR_OFFSET]) {
      const along = d - car * PITCH;
      if (along < stop.platformSpan[0] || along > stop.platformSpan[1]) continue;
      out.push({
        car,
        point: {
          x: stop.position.x + sx * (TRAIN_WIDTH / 2) + dx * along,
          y: 1.0,
          z: stop.position.z + sz * (TRAIN_WIDTH / 2) + dz * along,
        },
      });
    }
  return out;
}

/** Las dos puertas del coche de cabeza. */
export function doorPoints(stop: TrainStop): Vec3[] {
  return carDoorPoints(stop)
    .filter((d) => d.car === 0)
    .map((d) => d.point);
}

/** Dónde aparece el jugador al bajar en un andén: en el borde, mirando al tren. */
export function platformSpawn(stop: TrainStop): { position: Vec3; yaw: number } {
  const [sx, sz] = DIR_VEC[stop.platformSide] as readonly [number, number];
  const d = spawnFromTrack(stop.trackWidth);
  return {
    position: { x: stop.position.x + sx * d, y: 0.02, z: stop.position.z + sz * d },
    yaw: Math.atan2(sx, sz), // mira hacia −(lado del andén), es decir, hacia la vía
  };
}
