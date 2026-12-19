import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import { createPsxMaterial } from '../render/psxMaterial';
import { bakedMaterial, setBakedAttributes } from '../render/bakedLight';
import { createLightBaker } from './lightBake';
import { makeGrainTexture, makeTileTexture } from '../render/textures';
import { createPlates } from './plates';
import { createTrainMesh } from './trainMesh';
import { segment, stitch, visibleQuads, type Quad } from './boxSurface';
import { vaultGeometry } from './vaults';
import type { Kit } from './kit';
import type { Placement } from './kitSpec';
import { kitMaterial } from './kitMaterials';
import { palette } from './stationPalette';
import type { Station } from '../gen/types';
import { STYLES, STYLE_IDS, type StyleId } from '../gen/styles';
import {
  computeStationGeometry,
  type StationGeometry,
  type TaggedBox,
  type TiltedBox,
  PIT_DEPTH,
} from './stationGeometry';
import { createStationPhysics, type StationPhysics } from './stationPhysics';

/**
 * Construye en 3D una estación a partir de su layout: la arquitectura son cajas con textura
 * procedural y encima van las piezas del kit (`kit.glb`). Se carga solo la estación actual y se
 * descarga al salir (los trenes llevan a otra estación en 20–60 s, tiempo de sobra para cargar la
 * siguiente).
 */

export interface BuiltStation {
  root: THREE.Group;
  station: Station;
  geometry: StationGeometry;
  physics: StationPhysics;
  /** El kit de piezas: para las que se mueven (puerta de taquilla, persiana). */
  kit: Kit;
  /** Hornea la luz de algo que se coloca aparte (puertas de mueble), en su posición actual. */
  bakeObject(object: THREE.Object3D): void;
  /** Quita la física y libera las mallas. El que la llama quita `root` de la escena. */
  dispose(world: RAPIER.World): void;
}

export const TEX_SCALE = 2; // metros por repetición de textura
const SEGMENT = 1; // m: subdivisión mínima para que las texturas afines no se deformen en exceso

/** Color con el que se tiñe el suelo de cada sala con función de juego (depuración: coincide con la vista de red). */
const ROOM_TINT: Record<string, number> = {
  ticket_office: 0x6fb2ff,
  control_room: 0xffc870,
  cargo_dock: 0x95e895,
  depot_panel: 0xff7a7a,
  exit: 0xffffff,
};

const materials = new Map<string, THREE.Material>();

function materialFor(tag: string, level: number, style: StyleId): THREE.Material {
  const key = `${style}:${level}:${tag}`;
  const cached = materials.get(key);
  if (cached) return cached;
  const p = palette(style, level);
  const st = STYLES[style];
  const seed = level * 100 + STYLE_IDS.indexOf(style) * 1000;
  let mat: THREE.Material;
  if (tag === 'wall')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.wall, seed: seed + 1, tile: st.tile, noise: st.noise }),
    });
  else if (tag === 'floor')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.floor, seed: seed + 2, tile: 0, noise: 14 }),
    });
  else if (tag === 'ceil')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.ceil, seed: seed + 3, tile: 0, noise: 14 }),
    });
  else if (tag === 'pit')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.pit, seed: seed + 4, tile: 0, noise: 16 }),
    });
  else if (tag === 'tunnel')
    // Túnel: casi negro. Solo se adivina con la luz de los faros del tren y la linterna
    mat = createPsxMaterial({
      map: makeTileTexture({ base: [11, 11, 13], seed: seed + 5, tile: 0, noise: 5 }),
    });
  else if (tag === 'stripe') mat = createPsxMaterial({ color: st.stripe });
  else if (tag === 'prop') mat = createPsxMaterial({ color: 0x4a3a28 });
  else if (tag === 'skirting')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.pit, seed: seed + 6, tile: 0, noise: 12 }),
    });
  else if (tag === 'band') mat = createPsxMaterial({ color: st.sign.accent });
  else if (tag === 'cornice')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.ceil, seed: seed + 7, tile: 0, noise: 10 }),
      color: 0x999999,
    });
  else if (tag === 'floor:tile')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: [184, 188, 186], seed: seed + 8, tile: 8, noise: 10 }),
    });
  else if (tag === 'floor:check') mat = createPsxMaterial({ map: checkerTexture(seed + 9) });
  else if (tag === 'floor:wood' || tag === 'planks')
    mat = createPsxMaterial({
      map: makeGrainTexture({ base: [104, 76, 50], seed: seed + 10, grain: 20, noise: 10 }),
    });
  else if (tag === 'floor:metal')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: [96, 100, 104], seed: seed + 11, tile: 16, noise: 22 }),
    });
  else if (tag === 'stair')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.floor, seed: seed + 12, tile: 0, noise: 18 }),
      color: 0xb8b4ac,
    });
  else if (tag === 'escalator')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: [70, 72, 76], seed: seed + 13, tile: 4, noise: 12 }),
    });
  else if (tag === 'rail') mat = createPsxMaterial({ color: 0x8a8e94 });
  else if (tag === 'deck')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.floor, seed: seed + 14, tile: 0, noise: 20 }),
    });
  else if (tag === 'pylon')
    mat = createPsxMaterial({
      map:
        style === 'soviet'
          ? makeGrainTexture({ base: [190, 168, 148], seed: seed + 15, grain: 26, noise: 14 })
          : makeTileTexture({ base: p.wall, seed: seed + 15, tile: st.tile, noise: st.noise }),
    });
  else if (tag === 'vault')
    mat = createPsxMaterial({
      map: makeTileTexture({
        base: p.wall,
        seed: seed + 16,
        tile: st.tile,
        noise: st.noise + 4,
      }),
      color: 0xd0d0d0,
      side: THREE.DoubleSide,
    });
  else if (tag === 'rib')
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.ceil, seed: seed + 17, tile: 0, noise: 14 }),
      side: THREE.DoubleSide,
    });
  else if (tag === 'vertical') {
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.floor, seed: seed + 2, tile: 0, noise: 14 }),
      color: 0xcc8878,
    });
  } else {
    const tint = ROOM_TINT[tag.replace('room:', '')] ?? 0xffffff;
    mat = createPsxMaterial({
      map: makeTileTexture({ base: p.floor, seed: seed + 2, tile: 0, noise: 14 }),
      color: tint,
    });
  }
  materials.set(key, mat);
  return mat;
}

/** Damero de baldosa de dos tonos (cafeterías y salas del personal). */
function checkerTexture(seed: number): THREE.Texture {
  const tex = makeTileTexture({ base: [150, 144, 132], seed, tile: 0, noise: 8 });
  const canvas = tex.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = 'rgba(30, 26, 22, 0.55)';
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) if ((x + y) % 2) ctx.fillRect(x * 16, y * 16, 16, 16);
  tex.needsUpdate = true;
  return tex;
}

/** La superficie visible de la arquitectura (ver `boxSurface.ts`), por material. */
export function surfaceByMaterial(geometry: StationGeometry): Map<string, Quad[]> {
  return quadsByMaterial(
    [
      ...geometry.floors,
      ...geometry.pitFloors,
      ...geometry.ceilings,
      ...geometry.walls,
      ...geometry.stripes,
      ...geometry.trims,
      ...geometry.props,
    ].filter((b) => !b.hidden),
  );
}

function quadsByMaterial(boxes: readonly TaggedBox[]): Map<string, Quad[]> {
  const out = new Map<string, Quad[]>();
  for (const q of stitch(visibleQuads(boxes).flatMap(segment)))
    (out.get(q.mat) ?? out.set(q.mat, []).get(q.mat)!).push(q);
  return out;
}

/** Las cajas como mallas por material, sin caras superpuestas ni tapadas. */
export function boxSurfaces(boxes: readonly TaggedBox[]): Map<string, THREE.BufferGeometry> {
  return new Map([...quadsByMaterial(boxes)].map(([mat, q]) => [mat, quadGeometry(q)]));
}

/**
 * Geometría de unos trozos de cara, con UV por proyección de caja en coordenadas de mundo. Las
 * caras con vértices de vecinos en sus lados (`rim`) se abren en abanico desde el centro.
 */
function quadGeometry(quads: readonly Quad[]): THREE.BufferGeometry {
  const vertices = quads.reduce((n, q) => n + (q.rim ? q.rim.length + 1 : 4), 0);
  const triangles = quads.reduce((n, q) => n + (q.rim ? q.rim.length : 2), 0);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const uv = new Float32Array(vertices * 2);
  const index = new Uint32Array(triangles * 3);
  let at = 0;
  let t = 0;
  for (const q of quads) {
    const u = (q.axis + 1) % 3;
    const v = (q.axis + 2) % 3;
    const put = (a: number, b: number): void => {
      const p = [0, 0, 0];
      p[q.axis] = q.at;
      p[u] = a;
      p[v] = b;
      position.set(p, at * 3);
      normal[at * 3 + q.axis] = q.sign;
      const [x, y, z] = p as [number, number, number];
      const [s, r] = q.axis === 1 ? [x, z] : q.axis === 0 ? [z, y] : [x, y];
      uv.set([s / TEX_SCALE, r / TEX_SCALE], at * 2);
      at++;
    };
    // Antihorario visto desde fuera: (u, v) es diestro respecto a +axis
    const tri = (a: number, b: number, c: number): void => {
      index.set(q.sign > 0 ? [a, b, c] : [a, c, b], t * 3);
      t++;
    };
    const first = at;
    if (q.rim) {
      put((q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2);
      for (const [a, b] of q.rim) put(a, b);
      const n = q.rim.length;
      for (let k = 0; k < n; k++) tri(first, first + 1 + k, first + 1 + ((k + 1) % n));
    } else {
      put(q.u0, q.v0);
      put(q.u1, q.v0);
      put(q.u1, q.v1);
      put(q.u0, q.v1);
      tri(first, first + 1, first + 2);
      tri(first, first + 2, first + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

/** Varias cajas enteras en una geometría (solo para las inclinadas, ver `mergeTilted`). */
function mergeBoxes(boxes: TaggedBox[]): THREE.BufferGeometry {
  const parts = boxes.map((b) => {
    const seg = (size: number) => (size < 0.5 ? 1 : Math.max(1, Math.round(size / SEGMENT)));
    const g = new THREE.BoxGeometry(b.sx, b.sy, b.sz, seg(b.sx), seg(b.sy), seg(b.sz));
    g.translate(b.x, b.y, b.z);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const [nx, ny] = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i))];
      if (ny > 0.5) uv.setXY(i, pos.getX(i) / TEX_SCALE, pos.getZ(i) / TEX_SCALE);
      else if (nx > 0.5) uv.setXY(i, pos.getZ(i) / TEX_SCALE, pos.getY(i) / TEX_SCALE);
      else uv.setXY(i, pos.getX(i) / TEX_SCALE, pos.getY(i) / TEX_SCALE);
    }
    return g;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!merged) throw new Error('no se pudieron fusionar las cajas');
  return merged;
}

/** Como `mergeBoxes`, para las cajas inclinadas: se construyen en el origen y se giran. */
function mergeTilted(boxes: readonly TiltedBox[]): THREE.BufferGeometry {
  const parts = boxes.map((b) => {
    const g = mergeBoxes([{ ...b, x: 0, y: 0, z: 0 }]);
    g.rotateX(b.rotX);
    g.rotateZ(b.rotZ);
    g.translate(b.x, b.y, b.z);
    return g;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!merged) throw new Error('no se pudieron fusionar las cajas inclinadas');
  return merged;
}

/**
 * Copia las piezas colocadas y las une por material. Las UV de las piezas van en metros; las de
 * las imágenes (carteles y planos), de 0 a 1.
 */
export function mergePieces(
  kit: Kit,
  pieces: readonly Placement[],
): Map<string, THREE.BufferGeometry> {
  const buckets = new Map<string, THREE.BufferGeometry[]>();
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const p of pieces) {
    matrix.compose(
      new THREE.Vector3(p.x, p.y, p.z),
      turn.setFromAxisAngle(up, p.yaw),
      new THREE.Vector3(p.sx ?? 1, p.sy ?? 1, 1),
    );
    for (const part of kit.get(p.piece) ?? []) {
      const g = part.geometry.clone().applyMatrix4(matrix);
      const picture = part.slot === 'ad' || part.slot === 'map';
      if (!picture) {
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, uv.getX(i) / TEX_SCALE, uv.getY(i) / TEX_SCALE);
      }
      const slot = part.slot === 'ad' ? `ad${p.variant ?? 0}` : part.slot;
      (buckets.get(slot) ?? buckets.set(slot, []).get(slot)!).push(g);
    }
  }
  const out = new Map<string, THREE.BufferGeometry>();
  for (const [slot, parts] of buckets) {
    const merged = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    if (!merged) throw new Error(`no se pudieron fusionar las piezas (${slot})`);
    out.set(slot, merged);
  }
  return out;
}

export function buildStation(
  R: typeof RAPIER,
  world: RAPIER.World,
  station: Station,
  kit: Kit,
  opts: { isStart?: boolean; hasControl?: boolean; programme?: 'radio' | 'tv' } = {},
): BuiltStation {
  const geometry = computeStationGeometry(station, opts);
  const root = new THREE.Group();
  root.name = `station:${station.id}`;

  const meshes: THREE.Mesh[] = [];
  const addMesh = (tag: string, geo: THREE.BufferGeometry): void => {
    const mesh = new THREE.Mesh(geo, materialFor(tag, station.level, station.style));
    mesh.name = tag;
    root.add(mesh);
    meshes.push(mesh);
  };
  for (const [tag, quads] of surfaceByMaterial(geometry)) addMesh(tag, quadGeometry(quads));
  const tilted = new Map<string, TiltedBox[]>();
  for (const b of geometry.tilted) {
    if (b.hidden) continue;
    (tilted.get(b.mat) ?? tilted.set(b.mat, []).get(b.mat)!).push(b);
  }
  for (const [tag, boxes] of tilted) addMesh(tag, mergeTilted(boxes));
  const vaults = vaultGeometry(geometry.vaults);
  if (vaults.shell) addMesh('vault', vaults.shell);
  if (vaults.ribs) addMesh('rib', vaults.ribs);
  const plates = createPlates(root, geometry.plates, STYLES[station.style]);
  for (const [slot, geo] of mergePieces(kit, geometry.pieces)) {
    const mesh = new THREE.Mesh(geo, kitMaterial(slot, station.style, station.level));
    mesh.name = `kit:${slot}`;
    root.add(mesh);
    meshes.push(mesh);
  }

  // Lo que no se mueve lleva la luz de los tubos horneada: las paredes la tapan de verdad
  const bake = createLightBaker({
    lamps: geometry.fixtures,
    acoustics: geometry.acoustics,
    occluders: [
      ...geometry.solids,
      ...geometry.ceilings,
      ...geometry.props.filter((b) => b.mat !== 'board'),
    ],
  });
  const light = (mesh: THREE.Mesh, position: ArrayLike<number>, normal: ArrayLike<number>) => {
    setBakedAttributes(mesh.geometry, bake(position, normal));
    mesh.material = bakedMaterial(mesh.material as THREE.Material);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
  };
  for (const mesh of meshes) {
    const g = mesh.geometry;
    light(mesh, g.getAttribute('position').array, g.getAttribute('normal').array);
  }
  const bakeObject = (object: THREE.Object3D): void => {
    object.updateMatrixWorld(true);
    object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      // Copia propia: la luz va en los vértices y cada puerta está en un sitio distinto
      o.geometry = (o.geometry as THREE.BufferGeometry).clone();
      const g = o.geometry as THREE.BufferGeometry;
      const at = g.getAttribute('position').clone() as THREE.BufferAttribute;
      at.applyMatrix4(o.matrixWorld);
      const facing = g.getAttribute('normal').clone() as THREE.BufferAttribute;
      facing.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(o.matrixWorld));
      light(o, at.array, facing.array);
    });
  };

  // Los coches aparcados de las cocheras: el tren de la estación, apagado y con más óxido. No se
  // hornean: como los que circulan, se ven con las luces y la linterna
  const parked = geometry.parked.map((car, k) => {
    const train = createTrainMesh(
      {
        stock: station.style,
        dirt: 0.3 + 0.17 * (station.level - 1),
        seed: station.level * 31 + k,
      },
      [],
      true,
    );
    // El suelo del tren queda 1,2 m sobre las vías, como junto a un andén
    train.group.position.set(car.x, car.y + PIT_DEPTH, car.z);
    train.group.rotation.y = car.yaw;
    root.add(train.group);
    return train;
  });

  const physics = createStationPhysics(R, world, geometry);
  return {
    root,
    station,
    geometry,
    physics,
    kit,
    bakeObject,
    dispose(w) {
      physics.dispose(w);
      plates.dispose();
      for (const train of parked) train.dispose();
      for (const m of meshes) m.geometry.dispose();
    },
  };
}
