/**
 * Anomalías con pasajeros (GDD): rastros de gente que no está en el vagón. Sin figuras (una quedaba
 * fea y se quitó): un móvil que suena en un asiento vacío, una maleta que se acerca mientras no la
 * miras, una mano marcada en el cristal y alguien que respira a tu espalda. Cuándo pasan lo decide
 * `carEvents.ts`; aquí se enseñan.
 */
import * as THREE from 'three';
import { Random, subSeed } from '../core/prng';
import { createPsxMaterial } from '../render/psxMaterial';
import { CAR_WIDTH, type CarGeometry } from '../world/trainCarGeometry';
import type { PassengerEvent } from './carEvents';
import type { Interactable } from './interaction';

/** Cada cuánto vuelve a sonar el móvil y cuándo se rinde (s). */
const RING_EVERY = 2.6;
const RING_FOR = 24;
/** Cuánto tiene que estar sin mirarse la maleta para moverse (s), cuánto avanza y cuántas veces. */
const CREEP_AFTER = 1.4;
const CREEP_STEP = 1.3;
const CREEP_TIMES = 3;
/** A esta distancia del jugador ya no se acerca más (m). */
const CREEP_NEAR = 1.3;
/** Lo que tarda la huella en borrarse (s). */
const PRINT_SECONDS = 28;
const BENCH_TOP = 0.45;

type Point = { x: number; y: number; z: number };

export interface CarHauntDeps {
  toast(text: string): void;
  /** Cómo se llama quien juega (ver `gen/player.ts`). */
  name: string;
  sound(name: 'phone-ring' | 'breath' | 'palm', at: Point): void;
  /** ¿Entra `point` en lo que ve el jugador? */
  sees(point: Point): boolean;
  /** Ojos del jugador y hacia dónde mira (unitario). */
  eyes(): { at: Point; forward: Point };
}

export interface CarHaunts {
  object: THREE.Group;
  items: Interactable[];
  trigger(kind: PassengerEvent): void;
  update(dt: number): void;
  dispose(): void;
}

export function createCarHaunts(
  geometry: CarGeometry,
  seed: number,
  deps: CarHauntDeps,
): CarHaunts {
  const rng = new Random(subSeed(seed, 'car:haunts'));
  const object = new THREE.Group();
  object.name = 'car-haunts';
  const made: { dispose(): void }[] = [];
  const material = (color: number, emissive: number): THREE.MeshLambertMaterial => {
    const m = createPsxMaterial({ color, emissive: color, emissiveIntensity: emissive });
    made.push(m);
    return m;
  };
  const box = (
    parent: THREE.Object3D,
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Mesh => {
    const g = new THREE.BoxGeometry(w, h, d);
    made.push(g);
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  // --- El móvil: boca arriba en un asiento, con la pantalla parpadeando mientras suena ---
  const phone = new THREE.Group();
  phone.visible = false;
  object.add(phone);
  box(phone, material(0x1c1e22, 0.1), 0.09, 0.016, 0.17);
  const screen = material(0x6ab0ff, 0.95);
  box(phone, screen, 0.072, 0.004, 0.14, 0, 0.012, 0);
  let ringing = 0;
  let nextRing = 0;

  // --- La maleta: de pie junto al pasillo ---
  const luggage = new THREE.Group();
  luggage.visible = false;
  object.add(luggage);
  const leather = material(0x6a3a26, 0.14);
  const trim = material(0x2a201a, 0.06);
  box(luggage, leather, 0.22, 0.46, 0.34, 0, 0.27, 0);
  for (const z of [-0.09, 0.09]) box(luggage, trim, 0.24, 0.47, 0.035, 0, 0.27, z);
  box(luggage, trim, 0.028, 0.08, 0.028, 0, 0.53, -0.07);
  box(luggage, trim, 0.028, 0.08, 0.028, 0, 0.53, 0.07);
  box(luggage, trim, 0.032, 0.028, 0.17, 0, 0.58, 0);
  const label = box(luggage, material(0xd8d0a8, 0.5), 0.012, 0.07, 0.05, 0.125, 0.4, 0.02);
  let unseen = 0;
  let crept = 0;

  // --- La huella: una mano en el cristal ---
  const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
  const ink = canvas.getContext('2d') as CanvasRenderingContext2D;
  ink.fillStyle = '#c4d2d4';
  // Palma, cuatro dedos y el pulgar, a manchas
  ink.fillRect(10, 17, 13, 11);
  ink.fillRect(11, 28, 11, 2);
  for (const [x, top] of [
    [10, 7],
    [14, 4],
    [18, 5],
    [22, 9],
  ] as const)
    ink.fillRect(x, top, 3, 16 - top);
  ink.fillRect(4, 18, 4, 3);
  ink.fillRect(6, 21, 4, 4);
  ink.clearRect(13, 20, 5, 4);
  for (let i = 0; i < 90; i++) ink.clearRect((i * 13 + (i % 5) * 7) % 32, (i * 29) % 32, 1, 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  const printMaterial = createPsxMaterial({
    map: texture,
    emissive: 0x304040,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });
  const printGeometry = new THREE.PlaneGeometry(0.26, 0.26);
  made.push(texture, printMaterial, printGeometry);
  const print = new THREE.Mesh(printGeometry, printMaterial);
  print.visible = false;
  object.add(print);
  let printed = 0;

  const seatsByDistance = (): CarGeometry['seats'] => {
    const at = deps.eyes().at;
    return [...geometry.seats].sort(
      (a, b) => Math.abs(b.point.z - at.z) - Math.abs(a.point.z - at.z),
    );
  };

  const hush = (): void => {
    ringing = 0;
    screen.emissiveIntensity = 0.1;
  };

  const items: Interactable[] = [
    {
      id: 'haunt:phone',
      position: new THREE.Vector3(),
      enabled: () => phone.visible,
      prompt: () => (ringing > 0 ? 'Contestar' : 'Mirar el móvil'),
      state: () => 'ready',
      use: () => {
        if (ringing <= 0)
          return deps.toast('Sin batería. La última llamada perdida es de tu número');
        hush();
        deps.sound('breath', phone.position);
        deps.toast('Al otro lado alguien respira. Cuelga él');
      },
    },
    {
      id: 'haunt:luggage',
      position: new THREE.Vector3(),
      enabled: () => luggage.visible,
      prompt: () => 'Examinar la maleta',
      state: () => 'ready',
      use: () =>
        deps.toast(`La etiqueta dice «${deps.name}», medio borrado. Pesa como si hubiera alguien`),
    },
  ];
  const [phoneItem, luggageItem] = items as [Interactable, Interactable];

  const appear: Record<PassengerEvent, () => void> = {
    phone: () => {
      const far = seatsByDistance();
      const seat = far[rng.int(0, Math.min(3, far.length - 1))];
      if (!seat || phone.visible) return;
      phone.position.set(seat.point.x, BENCH_TOP + 0.01, seat.point.z);
      phone.rotation.y = rng.range(-1, 1);
      phone.visible = true;
      phoneItem.position.set(seat.point.x, BENCH_TOP + 0.1, seat.point.z);
      ringing = RING_FOR;
      nextRing = 0;
    },
    luggage: () => {
      const seat = seatsByDistance()[0];
      if (!seat || luggage.visible) return;
      luggage.position.set(Math.sign(seat.point.x) * (CAR_WIDTH / 2 - 0.75), 0, seat.point.z);
      // La etiqueta, del lado del pasillo: es lo que se va a mirar
      label.position.x = -Math.sign(seat.point.x) * 0.125;
      luggage.visible = true;
      luggageItem.position.copy(luggage.position).setY(0.4);
      crept = 0;
      unseen = 0;
    },
    handprint: () => {
      // La ventana de delante del jugador, o la más cercana
      const { at, forward } = deps.eyes();
      const score = (w: CarGeometry['windows'][number]): number =>
        Math.hypot(w.box.x - at.x, w.box.z - at.z) -
        ((w.box.x - at.x) * forward.x + (w.box.z - at.z) * forward.z);
      const window = [...geometry.windows].sort((a, b) => score(a) - score(b))[0];
      if (!window) return;
      const { box: pane, side } = window;
      print.position.set(
        pane.x - side * 0.05,
        pane.y + rng.range(-0.1, 0.1),
        pane.z + rng.range(-0.25, 0.25) * pane.sz,
      );
      print.rotation.y = -side * (Math.PI / 2);
      print.rotation.z = rng.range(-0.3, 0.3);
      print.visible = true;
      printed = PRINT_SECONDS;
      deps.sound('palm', print.position);
    },
    breath: () => {
      const { at, forward } = deps.eyes();
      deps.sound('breath', { x: at.x - forward.x * 0.5, y: at.y, z: at.z - forward.z * 0.5 });
    },
  };

  return {
    object,
    items,
    trigger: (kind) => appear[kind](),
    update(dt) {
      if (ringing > 0) {
        ringing -= dt;
        nextRing -= dt;
        screen.emissiveIntensity = Math.floor(ringing * 4) % 2 ? 0.95 : 0.35;
        if (nextRing <= 0) {
          deps.sound('phone-ring', phone.position);
          nextRing = RING_EVERY;
        }
        if (ringing <= 0) hush();
      }
      if (luggage.visible && crept < CREEP_TIMES) {
        const p = luggage.position;
        unseen = deps.sees({ x: p.x, y: 0.35, z: p.z }) ? 0 : unseen + dt;
        const at = deps.eyes().at;
        const gap = at.z - p.z;
        if (unseen > CREEP_AFTER && Math.abs(gap) > CREEP_NEAR) {
          p.z += Math.sign(gap) * Math.min(CREEP_STEP, Math.abs(gap) - CREEP_NEAR);
          luggageItem.position.copy(p).setY(0.4);
          crept++;
          unseen = 0;
        }
      }
      if (printed > 0) {
        printed -= dt;
        // Aparece de golpe y se va borrando
        printMaterial.opacity = 0.5 * Math.min(1, printed / (PRINT_SECONDS * 0.6));
        if (printed <= 0) print.visible = false;
      }
    },
    dispose() {
      for (const d of made) d.dispose();
      object.removeFromParent();
    },
  };
}
