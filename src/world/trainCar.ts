import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Random } from '../core/prng';
import { createPsxMaterial, applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import { createOutside, type OutsideStop } from './outside/outside';
import { SCENERY_SPEED } from './outside/plan';
import { makeGlass } from './outside/textures';
import {
  makeAdTexture,
  makeBellowsTexture,
  makeCarDoorTexture,
  makeLineMapTexture,
  makeCarCeilTexture,
  makeCarFloorTexture,
  makeCarWallTexture,
  makePlateTexture,
  makeSeatTexture,
  type TrainLook,
} from '../render/trainTextures';
import type { StyleId } from '../gen/styles';
import { ROLLING_STOCK, type StockId } from './rollingStock';
import type { SignMode } from '../gen/trains';
import { lineWidth, paintText } from './signFont';
import { boxSurfaces } from './stationBuilder';
import {
  CAR_HEIGHT,
  CAR_WIDTH,
  RAIL_X,
  RAIL_Y,
  createCarPhysics,
  computeCarGeometry,
  type CarGeometry,
} from './trainCarGeometry';
import type { Box } from './stationGeometry';

/**
 * Interior del tren construido en 3D con cajas. Las ventanas son huecos de verdad: detrás pasan el
 * túnel y las estaciones (`outside/`). El panel de destino puede decir la verdad, mentir o estar
 * roto (GDD, "Trenes"); los rótulos de la estación de fuera no mienten.
 */

export interface SignContent {
  mode: SignMode;
  /** Línea y nombre de la parada que enseña (ya sea la real o la falsa). */
  text: string;
}

export interface BuiltCar {
  root: THREE.Group;
  geometry: CarGeometry;
  /** Cambia lo que dice el panel de destino. */
  setSign(sign: SignContent): void;
  /** Puertas abiertas (verdes) o cerradas. */
  setDoorsOpen(open: boolean): void;
  /** Luz propia de los demás coches (1 = encendidos, 0 = apagón). */
  setFarLight(level: number): void;
  /** El tren parará en `stop` dentro de `meters` metros de recorrido. */
  arriveAt(stop: OutsideStop, meters: number): void;
  /**
   * `motion` 0..1: 1 = a toda marcha (ventanas a velocidad), 0 = parado. `sway`: cuánto se ha
   * inclinado la cámara (rad), para que las correas se mezan con ella.
   */
  update(dt: number, motion: number, sway?: number): void;
  dispose(world: RAPIER.World): void;
}

/** Cuánto brillan por sí mismas las superficies de los coches en los que no se puede entrar. */
const FAR_GLOW = 0.3;

/** Dibuja el panel de destino. `tick` hace que el roto parpadee de forma determinista. */
function drawSign(ctx: CanvasRenderingContext2D, sign: SignContent, tick: number): void {
  const w = 128;
  const h = 32;
  ctx.fillStyle = '#0a1630';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#3a5a9a';
  ctx.strokeRect(1, 1, w - 2, h - 2);
  ctx.fillStyle = '#ffd070';
  // La línea arriba y la parada debajo, al doble si cabe
  const [head = '', name = ''] = sign.text.split('\n');
  const line = (text: string, y: number, scale: number): void => {
    ctx.save();
    ctx.translate(Math.round((w - lineWidth(text) * scale) / 2), y);
    ctx.scale(scale, scale);
    paintText(ctx, text, 0, 0);
    ctx.restore();
  };
  const scale = lineWidth(name) * 2 <= w - 8 ? 2 : 1;
  line(head, scale === 2 ? 3 : 7, 1);
  line(name, scale === 2 ? 15 : 19, scale);
  if (sign.mode === 'broken') {
    // Tubo medio muerto: bloques apagados y ruido, cambiando varias veces por segundo
    const rng = new Random(0xbad + tick);
    ctx.fillStyle = '#05070f';
    for (let i = 0; i < 9; i++) {
      ctx.fillRect(
        Math.floor(rng.range(2, w - 20)),
        Math.floor(rng.range(2, h - 8)),
        6 + Math.floor(rng.range(0, 22)),
        3 + Math.floor(rng.range(0, 10)),
      );
    }
    ctx.fillStyle = '#7a8aa0';
    for (let i = 0; i < 18; i++)
      ctx.fillRect(Math.floor(rng.range(2, w - 2)), Math.floor(rng.range(2, h - 2)), 1, 1);
  }
}

export function buildTrainCar(
  R: typeof RAPIER,
  world: RAPIER.World,
  opts: {
    long?: boolean;
    cars?: number;
    index?: number;
    seed?: number;
    style?: StyleId;
    /** El modelo del tren (por defecto, el del estilo). */
    stock?: StockId;
    level?: number;
    /** La estación en la que se sube. */
    origin?: OutsideStop;
    /** Luz de la escena que imita las lámparas al pasar (la comparten todos los viajes). */
    passLight?: THREE.PointLight;
    /** Otro tren cruza por la vía de al lado. */
    onPass?: (at: { x: number; y: number; z: number }) => void;
  },
): BuiltCar {
  const geometry = computeCarGeometry({ long: opts.long, cars: opts.cars, index: opts.index });
  const seed = opts.seed ?? 1;
  const root = new THREE.Group();
  root.name = 'train-car';
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T): T => (owned.push(o), o);

  // --- Superficies sólidas, fusionadas por material ---
  const stock = ROLLING_STOCK[opts.stock ?? opts.style ?? 'us'];
  const look: TrainLook = {
    body: stock.interior.wall,
    stripe: stock.interior.stripe,
    dirt: 0.15 + 0.17 * ((opts.level ?? 1) - 1),
    seed,
  };
  // La pared dibuja su altura entera (2,6 m) en una sola repetición vertical: las UV de
  // `boxSurfaces` dan 2 m por repetición, así que se estira v por 2/2,6.
  const wallTex = own(makeCarWallTexture(look));
  wallTex.repeat.set(1, 2 / CAR_HEIGHT);
  const mats: Record<string, THREE.Material> = {
    floor: own(createPsxMaterial({ map: own(makeCarFloorTexture(look)) })),
    ceil: own(createPsxMaterial({ map: own(makeCarCeilTexture(look)) })),
    wall: own(createPsxMaterial({ map: wallTex })),
    prop: own(createPsxMaterial({ map: own(makeSeatTexture(look, stock.interior.seat)) })),
    // Respaldo: la misma tela, algo más oscura (da relieve al asiento)
    seatback: own(
      createPsxMaterial({
        map: own(makeSeatTexture(look, stock.interior.seat)),
        color: 0xc8c8c8,
      }),
    ),
    metal: own(createPsxMaterial({ color: 0xa8acb0 })),
    bellows: own(createPsxMaterial({ map: own(makeBellowsTexture(seed)) })),
    plate: own(createPsxMaterial({ map: own(makePlateTexture(seed)) })),
    doorpanel: own(createPsxMaterial({ color: 0x6a6f55 })),
  };
  const shell = [
    ...geometry.floor,
    ...geometry.ceiling,
    ...geometry.walls,
    ...geometry.benches,
    ...geometry.gangway,
    ...geometry.trim,
  ];
  // Las luces de verdad solo llegan cerca del jugador: los demás coches, que se ven por las
  // ventanillas de las pasarelas, llevan además luz propia o serían un agujero negro
  const mine = geometry.layout[geometry.index] as { z: number; length: number };
  const far = (b: Box): boolean => Math.abs(b.z - mine.z) > mine.length / 2 + 0.5;
  const farMats = new Map<string, THREE.MeshLambertMaterial>();
  const farMat = (tag: string): THREE.MeshLambertMaterial => {
    let m = farMats.get(tag);
    if (m) return m;
    const base = mats[tag] as THREE.MeshLambertMaterial;
    m = own(
      createPsxMaterial({
        map: base.map,
        color: base.color,
        emissive: base.map ? 0xffffff : base.color,
        emissiveMap: base.map,
        emissiveIntensity: FAR_GLOW,
        fog: false, // la niebla lo dejaría negro y la figura no se distinguiría
      }),
    );
    farMats.set(tag, m);
    return m;
  };
  for (const [tag, geo] of boxSurfaces(shell.filter((b) => !far(b))))
    root.add(new THREE.Mesh(own(geo), mats[tag]));
  for (const [tag, geo] of boxSurfaces(shell.filter(far)))
    root.add(new THREE.Mesh(own(geo), farMat(tag)));
  const addBox = (b: Box, mat: THREE.Material): THREE.Mesh => {
    const m = new THREE.Mesh(own(new THREE.BoxGeometry(b.sx, b.sy, b.sz)), mat);
    m.position.set(b.x, b.y, b.z);
    root.add(m);
    return m;
  };

  // --- Ventanas: huecos en la chapa con su goma y su cristal; detrás, el mundo que pasa ---
  const railMat = own(createPsxMaterial({ color: 0xa8acb0 }));
  const gasket = own(createPsxMaterial({ color: 0x1b1d21 }));
  const glassTex = own(makeGlass(seed));
  const glassMat = own(
    new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, depthWrite: false }),
  );
  for (const w of geometry.windows) {
    addBox(w.box, glassMat);
    // Goma del marco, un poco hacia dentro de la pared
    const x = w.side * (CAR_WIDTH / 2 - 0.008);
    const { y, z, sy, sz } = w.box;
    const F = 0.05;
    for (const dy of [-1, 1])
      addBox({ x, y: y + dy * (sy / 2 + F / 2), z, sx: 0.03, sy: F, sz: sz + 2 * F }, gasket);
    for (const dz of [-1, 1])
      addBox({ x, y, z: z + dz * (sz / 2 + F / 2), sx: 0.03, sy, sz: F }, gasket);
    // Barra del montante abatible, en la parte alta del cristal
    addBox(
      { x: w.side * (CAR_WIDTH / 2 + 0.05), y: y + sy * 0.38, z, sx: 0.02, sy: 0.025, sz },
      gasket,
    );
  }
  const outside = createOutside({
    seed,
    reach: geometry.length / 2 + 24,
    origin: opts.origin ?? { name: '', style: opts.style ?? 'us' },
    level: opts.level,
    onPass: opts.onPass,
  });
  own(outside);
  root.add(outside.object);
  /** La luz de las lámparas del túnel barre el interior al pasar. */
  const passLight = opts.passLight;
  const movePassLight = (): void => {
    if (!passLight) return;
    const lamp = outside.nearestLamp(0);
    const near = lamp ? Math.max(0, 1 - lamp.distance / 6) : 0;
    passLight.intensity = near * near * 3.2;
    if (lamp && near > 0) {
      passLight.color.setHex(lamp.color);
      passLight.position.set(lamp.side * (CAR_WIDTH / 2 - 0.25), 1.75, lamp.z);
    }
  };
  // Barras de agarre del techo (solo visuales, por encima de la cabeza), una por coche
  // Cuelgan de su extremo de arriba: se mecen con las curvas, los arranques y los frenazos
  // Cinta oscura y anilla de mano, colgando del origen
  const bandGeo = own(new THREE.BoxGeometry(0.012, 0.17, 0.035).translate(0, -0.085, 0));
  const ringGeo = own(
    new THREE.TorusGeometry(0.052, 0.011, 3, 8).rotateY(Math.PI / 2).translate(0, -0.22, 0),
  );
  const bandMat = own(createPsxMaterial({ color: 0x2c2a28 }));
  const straps: THREE.Object3D[] = [];
  /** Péndulo: ángulo y velocidad, a lo largo del tren (x) y de lado (z). */
  const swing = { along: 0, alongSpeed: 0, side: 0, sideSpeed: 0 };
  let lastMotion = 0;
  const swingStraps = (dt: number, motion: number, sway: number): void => {
    if (dt <= 0) return;
    // Al coger velocidad se van hacia atrás; al frenar, hacia delante
    const pull = THREE.MathUtils.clamp((motion - lastMotion) / dt, -0.5, 0.5);
    lastMotion = motion;
    const step = Math.min(dt, 1 / 30);
    const spring = (angle: number, speed: number, rest: number): [number, number] => {
      const next = speed + ((rest - angle) * 26 - speed * 2.2) * step;
      return [angle + next * step, next];
    };
    [swing.along, swing.alongSpeed] = spring(swing.along, swing.alongSpeed, pull * 0.5);
    [swing.side, swing.sideSpeed] = spring(swing.side, swing.sideSpeed, sway * 8);
    for (const strap of straps) strap.rotation.set(swing.along, 0, swing.side);
  };
  for (const car of geometry.layout) {
    for (const x of [-RAIL_X, RAIL_X]) {
      const rail = new THREE.Mesh(
        own(new THREE.BoxGeometry(0.05, 0.05, car.length - 0.6)),
        railMat,
      );
      rail.position.set(x, RAIL_Y, car.z);
      root.add(rail);
      for (let z = -car.length / 2 + 1.2; z < car.length / 2 - 0.5; z += 1.6) {
        const strap = new THREE.Group();
        strap.add(new THREE.Mesh(bandGeo, bandMat), new THREE.Mesh(ringGeo, railMat));
        strap.position.set(x, CAR_HEIGHT - 0.35, car.z + z);
        straps.push(strap);
        root.add(strap);
      }
    }
  }

  // Barras verticales junto a las puertas
  const poleMat = own(createPsxMaterial({ color: 0xb4b8bc }));
  for (const pole of geometry.poles) addBox(pole, poleMat);

  // Planos de línea y publicidad sobre las ventanas
  for (const p of geometry.panels) {
    const tex = own(
      p.kind === 'map'
        ? makeLineMapTexture(look)
        : makeAdTexture(look, p.n, opts.style ?? 'us', opts.level ?? 1),
    );
    // Son carteles de papel, no cajas de luz: sin atenuar parecían pantallas encendidas
    const paper = new THREE.MeshBasicMaterial({ map: tex, color: 0x8c928c });
    addBox(p.box, own(applyPsx(paper, { legible: true })));
  }

  // --- Puertas de salida: dos hojas que corren a los lados, con el andén detrás ---
  const leafMat = own(
    createPsxMaterial({
      map: own(makeCarDoorTexture(look, stock.windows.shape)),
      alphaTest: 0.5,
    }),
  );
  const lampOff = own(createPsxMaterial({ color: 0x401010 }));
  const lampOn = own(
    createPsxMaterial({ color: 0xff3020, emissive: 0xff3020, emissiveIntensity: 1 }),
  );
  const leafGeo = own(new THREE.BoxGeometry(0.07, 2.1, 0.7));
  const lampGeo = own(new THREE.BoxGeometry(0.06, 0.12, 0.2));
  const leaves: { mesh: THREE.Mesh; base: number; dir: number }[] = [];
  const lamps: THREE.Mesh[] = [];
  for (const d of geometry.doors) {
    for (const dir of [-1, 1]) {
      const mesh = new THREE.Mesh(leafGeo, leafMat);
      const base = d.box.z + dir * 0.35;
      mesh.position.set(d.box.x - 0.02, d.box.y, base);
      root.add(mesh);
      leaves.push({ mesh, base, dir });
    }
    const lamp = new THREE.Mesh(lampGeo, lampOff);
    lamp.position.set(d.box.x - 0.02, d.box.y + 1.2, d.box.z);
    root.add(lamp);
    lamps.push(lamp);
  }
  let doorTarget = 0;
  let doorT = 0;
  const DOOR_SECONDS = 0.8;
  const placeLeaves = (): void => {
    const e = doorT * doorT * (3 - 2 * doorT);
    for (const l of leaves) l.mesh.position.z = l.base + l.dir * e * 0.72;
    const moving = doorT > 0.001 && doorT < 0.999;
    for (const lamp of lamps) lamp.material = moving ? lampOn : lampOff;
  };

  // --- Paneles de destino (comparten textura) ---
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 128;
  signCanvas.height = 32;
  const signCtx = signCanvas.getContext('2d')!;
  const signTex = own(psxTexture(new THREE.CanvasTexture(signCanvas)) as THREE.CanvasTexture);
  const signMat = own(applyPsx(new THREE.MeshBasicMaterial({ map: signTex }), { legible: true }));
  const caseMat = own(createPsxMaterial({ color: 0x1c2026 }));
  for (const s of geometry.signs) {
    addBox(s.mount, caseMat);
    addBox(s.box, signMat);
  }
  let sign: SignContent = { mode: 'real', text: '' };
  let signClock = 0;
  let signTick = 0;
  const redraw = (): void => {
    drawSign(signCtx, sign, signTick);
    signTex.needsUpdate = true;
  };
  redraw();

  placeLeaves();
  const physics = createCarPhysics(R, world, geometry);
  return {
    root,
    geometry,
    setSign(next) {
      sign = next;
      redraw();
    },
    setDoorsOpen(open) {
      doorTarget = open ? 1 : 0;
    },
    arriveAt(stop, meters) {
      outside.arriveAt(stop, meters);
    },
    setFarLight(level) {
      for (const m of farMats.values()) m.emissiveIntensity = FAR_GLOW * level;
    },
    update(dt, motion, sway = 0) {
      swingStraps(dt, motion, sway);
      if (doorT !== doorTarget) {
        const step = dt / DOOR_SECONDS;
        doorT =
          doorT < doorTarget
            ? Math.min(doorTarget, doorT + step)
            : Math.max(doorTarget, doorT - step);
        placeLeaves();
      }
      outside.advance(dt * SCENERY_SPEED * motion, motion);
      movePassLight();
      if (sign.mode === 'broken') {
        signClock += dt;
        if (signClock > 0.11) {
          signClock = 0;
          signTick++;
          redraw();
        }
      }
    },
    dispose(w) {
      if (passLight) passLight.intensity = 0;
      physics.dispose(w);
      for (const o of owned) o.dispose();
    },
  };
}
