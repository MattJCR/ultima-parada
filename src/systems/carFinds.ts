import * as THREE from 'three';
import { getLore, type LoreEntry } from '../gen/lore';
import type { WagonFind } from '../gen/wagon';
import type { RunState, SaveData } from '../gen/types';
import { CAR_WIDTH, type CarGeometry } from '../world/trainCarGeometry';
import { itemName } from './access';
import { t } from '../i18n';
import type { Interactable } from './interaction';
import { haloMesh, lorePrompt, paperMesh, supplyMesh, takeSupply } from './pickups';
import type { Hud } from '../ui/hud';

/** Lo que hay sobre un banco del vagón (`gen/wagon.ts`): su modelo y cómo se recoge o se lee. */

/** Altura (m) del cojín y cuánto se separa del respaldo lo que hay encima. */
const BENCH_TOP = 0.45;
const FROM_WALL = 0.34;

export interface CarFindContext {
  run: RunState;
  save: SaveData;
  hud: Hud;
  read(lore: LoreEntry): void;
}

export interface CarFind {
  object: THREE.Group;
  item: Interactable;
  /** Plaza del coche que ocupa: no se puede usar mientras siga ahí. */
  seat: number;
  occupied(): boolean;
  dispose(): void;
}

export function createCarFind(
  find: WagonFind,
  geometry: CarGeometry,
  ctx: CarFindContext,
): CarFind | null {
  if (geometry.seats.length === 0) return null;
  const seat = find.seat % geometry.seats.length;
  const { point } = geometry.seats[seat]!;
  const x = Math.sign(point.x) * (CAR_WIDTH / 2 - FROM_WALL);
  const lore = find.lore ? getLore(find.lore) : undefined;
  if (find.kind === 'lore' && !lore) return null;

  const object = new THREE.Group();
  object.name = 'car-find';
  object.position.set(x, BENCH_TOP, point.z);
  object.rotation.y = find.turn;

  const supply = find.kind === 'lore' ? null : find.kind;
  const mesh = supply ? supplyMesh(supply) : paperMesh(lore!.shape ?? 'note');
  // Pilas y bengalas van tumbadas: quien se las dejó no las puso en pie
  if (supply) mesh.rotation.x = Math.PI / 2;
  const box = new THREE.Box3().setFromObject(mesh);
  mesh.position.y = -box.min.y;
  const halo = haloMesh();
  halo.position.y = 0.3;
  object.add(mesh, halo);

  const taken = (): boolean => !!supply && ctx.run.collected.includes(find.id);
  let age = 0;
  const update = (dt: number): void => {
    age += dt;
    object.visible = !taken();
    halo.position.y = 0.3 + Math.sin(age * 2) * 0.03;
  };
  update(0);

  const item: Interactable = {
    id: find.id,
    position: new THREE.Vector3(x, BENCH_TOP + 0.12, point.z),
    enabled: () => !taken(),
    prompt: () =>
      supply ? t('prompt.take', { item: itemName(supply) }) : lorePrompt(ctx.save, lore!),
    state: () => 'ready',
    use: () => (supply ? takeSupply(ctx.run, ctx.hud, find.id, supply) : ctx.read(lore!)),
    update,
  };

  return {
    object,
    item,
    seat,
    occupied: () => !taken(),
    dispose: () => {
      for (const m of [mesh, halo]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    },
  };
}
