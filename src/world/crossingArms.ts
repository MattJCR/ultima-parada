import * as THREE from 'three';
import { createPsxMaterial } from '../render/psxMaterial';
import type { Box, Crossing } from './stationGeometry';

/**
 * Barreras del paso a nivel: una batiente a cada lado, que se cierra cuando viene un tren, y su
 * piloto rojo intermitente. Abierta queda plegada contra la pared del andén: una pluma que subiera
 * atravesaría el techo. Solo se ven; el collider lo pone la física (`setCrossing`).
 */

const ARM_Y = 1;
const ARM_T = 0.09;
/** Del brazo al travesaño del faldón (m), y separación entre sus barrotes. */
const SKIRT_DROP = 0.72;
const SKIRT_STEP = 0.16;
/** Segmentos pintados alternando rojo y blanco. */
const BANDS = 6;
/** Lo que tarda en cerrarse o abrirse (s). */
const SWING = 1.4;
const BLINK = 0.45;
const OPEN = Math.PI / 2;
/** Separación de la pared para que la hoja plegada no se hunda en ella (m). */
const WALL_GAP = 0.08;

export interface CrossingArms {
  /** `closed`: hay que cerrar las barreras y encender los pilotos. */
  update(dt: number, closed: boolean): void;
  dispose(): void;
}

export function createCrossingArms(parent: THREE.Object3D, crossing: Crossing): CrossingArms {
  const group = new THREE.Group();
  group.name = 'crossing';
  parent.add(group);
  const red = createPsxMaterial({ color: 0xb02820, emissive: 0x380806 });
  const white = createPsxMaterial({ color: 0xd8d8d0, emissive: 0x282826 });
  const dark = createPsxMaterial({ color: 0x23252a });
  // Los barrotes, en metal claro: oscuros se pierden contra las vías y parece que hay un hueco
  const metal = createPsxMaterial({ color: 0xa8aaa2, emissive: 0x161614 });
  const lamp = createPsxMaterial({ color: 0x301010, emissive: 0x000000 });
  const geometries: THREE.BufferGeometry[] = [];
  const box = (x: number, y: number, z: number): THREE.BoxGeometry => {
    const g = new THREE.BoxGeometry(x, y, z);
    geometries.push(g);
    return g;
  };

  const floor = crossing.area.y;
  const pivots = crossing.arms.map((arm: Box) => {
    const alongZ = arm.sz > arm.sx;
    const length = Math.max(arm.sx, arm.sz);
    const x = alongZ ? arm.x : arm.x - length / 2 + WALL_GAP;
    const z = alongZ ? arm.z - length / 2 + WALL_GAP : arm.z;
    // Hacia dónde se pliega: al lado del andén, fuera de la zona de vías.
    const side = Math.sign(alongZ ? arm.x - crossing.area.x : arm.z - crossing.area.z);
    const swing = alongZ ? side * OPEN : -side * OPEN;

    const post = new THREE.Mesh(box(0.18, ARM_Y + 0.15, 0.18), dark);
    post.position.set(x, floor + (ARM_Y + 0.15) / 2, z);
    const light = new THREE.Mesh(box(0.14, 0.14, 0.14), lamp);
    light.position.set(x, floor + ARM_Y + 0.28, z);
    group.add(post, light);

    const pivot = new THREE.Group();
    pivot.position.set(x, floor + ARM_Y, z);
    const piece = length / BANDS;
    const band = box(alongZ ? ARM_T : piece, ARM_T, alongZ ? piece : ARM_T);
    for (let i = 0; i < BANDS; i++) {
      const mesh = new THREE.Mesh(band, i % 2 === 0 ? red : white);
      const at = (i + 0.5) * piece;
      mesh.position.set(alongZ ? 0 : at, 0, alongZ ? at : 0);
      pivot.add(mesh);
    }
    // Faldón: travesaño bajo y barrotes colgando, o quedaría un hueco por el que colarse
    const rail = box(alongZ ? 0.045 : length, 0.045, alongZ ? length : 0.045);
    const low = new THREE.Mesh(rail, white);
    low.position.set(alongZ ? 0 : length / 2, -SKIRT_DROP, alongZ ? length / 2 : 0);
    pivot.add(low);
    const rod = box(0.03, SKIRT_DROP, 0.03);
    for (let at = SKIRT_STEP / 2; at < length; at += SKIRT_STEP) {
      const mesh = new THREE.Mesh(rod, metal);
      mesh.position.set(alongZ ? 0 : at, -SKIRT_DROP / 2, alongZ ? at : 0);
      pivot.add(mesh);
    }
    group.add(pivot);
    return { pivot, swing };
  });

  let amount = 0;
  let time = 0;
  const pose = (): void => {
    for (const { pivot, swing } of pivots) pivot.rotation.y = swing * (1 - amount);
  };
  pose();

  return {
    update(dt, closed) {
      time += dt;
      amount = THREE.MathUtils.clamp(amount + (closed ? dt : -dt) / SWING, 0, 1);
      pose();
      const on = closed && time % (BLINK * 2) < BLINK;
      lamp.color.setHex(on ? 0xff3020 : 0x301010);
      lamp.emissive.setHex(on ? 0xd01808 : 0x000000);
    },
    dispose() {
      parent.remove(group);
      for (const g of geometries) g.dispose();
      for (const m of [red, white, dark, metal, lamp]) m.dispose();
    },
  };
}
