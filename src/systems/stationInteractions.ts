import * as THREE from 'three';
import { createPsxMaterial } from '../render/psxMaterial';
import { writeSave } from '../core/save';
import type { RunManager } from '../core/run';
import { planCaches, type Cache } from '../gen/caches';
import {
  controlCode,
  planControlRooms,
  SectorBoard,
  type ControlGame,
  type ControlRoom,
} from '../gen/controlRooms';
import { stationsOfLevel } from '../gen/graph';
import { createControlPanel } from '../world/controlPanel';
import { createCab } from '../world/cabMesh';
import { CabSelector, cabStops } from '../gen/cab';
import {
  controlFlag,
  controlPuzzle,
  gatesFlag,
  grantMaster,
  hasMaster,
  lightFlag,
} from './control';
import type { RoomDoor } from '../world/roomDoors';
import type { DoorLock } from '../world/serviceDoor';
import { discoverStation } from './map';
import { advanceLore, planBench } from '../gen/bench';
import { planFuses } from '../gen/consumables';
import { createMinigame, type Minigame } from '../gen/minigames';
import { subSeed } from '../core/prng';
import { planLoot } from '../gen/loot';
import { planLockerKey } from '../gen/lockerKey';
import { TICKET_FLAG, motorFlag } from '../gen/power';
import { CODE_CARD, getLore, type LoreEntry } from '../gen/lore';
import { HEADCOUNT_FLAG, headcountDue, headcountFlips } from '../gen/headcount';
import { travellerNumber } from '../core/traveller';
import { createHeadcount } from '../world/headcount';
import type { KeyId, StationId } from '../gen/types';
import type { BuiltStation } from '../world/stationBuilder';
import type { CacheSite } from '../world/cacheSite';
import { kitMaterial } from '../world/kitMaterials';
import { createGateFlaps } from '../world/gateFlaps';
import { BLUEPRINTS } from '../gen/blueprints';
import type { PieceName } from '../world/kitSpec';
import {
  itemName,
  KEY_LABEL,
  KEY_THE,
  checkDescend,
  checkKeyPickup,
  keyRef,
  verticalEdge,
} from './access';
import { DEPOT_PUZZLE, isAligned, planDepotPuzzle, turnCrank } from '../gen/puzzles';
import { BOARD_ALONG, type PanelLayout } from '../world/stationGeometry';
import { createProgressBoard } from '../world/progressBoard';
import { progressOf } from './progress';
import { addItem, countItem, grantKey, hasKey, removeItems } from './inventory';
import { addRefToJournal } from './journal';
import { keyLabel } from '../core/bindings';
import { shortcutNote } from './shortcuts';
import { createTallyMarks, benchThing } from '../world/benchThings';
import { planLockedLocker, planStashes } from '../world/props';
import {
  glow,
  crankMesh,
  haloMesh,
  lockerKeyMesh,
  lorePrompt,
  paperMesh,
  supplyMesh,
  takeSupply,
  type Supply,
} from './pickups';
import type { Interactable } from './interaction';
import type { Hud } from '../ui/hud';
import { t, type MsgRef } from '../i18n';

/**
 * Lo que se puede tocar en una estación: llaves en sus salas, fusibles sueltos (Nivel -3),
 * enlaces verticales (cerrados con candado o abiertos) y el panel de la salida. Crea los objetos
 * 3D y las reglas; las reglas en sí viven en `access.ts`.
 */

export type OpenSound = 'gate' | 'locker' | 'turnstiles' | 'door-open' | 'door-close';

export interface InteractionContext {
  runs: RunManager;
  hud: Hud;
  /** Baja a otra estación (el enlace vertical ya está comprobado). */
  descend(to: StationId): void;
  /** El jugador abre la salida: fin del juego. */
  finish(): void;
  /**
   * Lee una nota u objeto: la abre en el panel y la anota en el diario. Los objetos se pueden
   * girar; `card` dice qué hay por detrás y qué pasa al verlo.
   */
  read(lore: LoreEntry, card?: CardBack): void;
  /** ¿Hay algo abierto en el lector? */
  reading(): boolean;
  /** El contador de viajeros acaba de cambiar. */
  clack(at: { x: number; y: number; z: number }): void;
  /** ¿Está abierta la puerta de ese mueble? (para lo que hay guardado dentro) */
  isOpen(prop: string): boolean;
  /** Abre la pantalla de un puzle; `solved` se llama si el jugador lo resuelve. */
  solve(game: Minigame | ControlGame, solved: () => void): void;
  /** Arranca el tren de mantenimiento hacia `to`. */
  drive(to: StationId): void;
  /** Se acciona un mando de una sala de control. */
  thrown(kind: 'switch' | 'master'): void;
  /** Algo se acaba de abrir o cerrar (para que se oiga). */
  opened(kind: OpenSound, at: { x: number; y: number; z: number }): void;
  /** Pies del jugador: una puerta no se cierra con alguien en el umbral. */
  player(): { x: number; y: number; z: number } | null;
  /** Lo que dice el horario de la oficina del jefe de estación. */
  schedule(): string;
  /** Fase de la run (los apagones empiezan en la de Deterioro). */
  phase(): number;
  /** ¿Hay corriente en la estación? Sin ella no van ni tornos ni puzles (ver `gen/power.ts`). */
  powered(): boolean;
  /** Se acaba de arrancar el motor desde el armario que está en `at`. */
  motorStarted(at: { x: number; y: number; z: number }): void;
}

/** Lo que tiene escrito por detrás un objeto que se examina. */
export interface CardBack {
  /** Lo de delante, si no es lo de siempre (el nombre del billete). */
  front?: string[];
  /** El frente ya pintado (ver `ui/examine.ts`). */
  art?: HTMLCanvasElement;
  back: string[];
  onBack?(): void;
}

/** Una puerta de sala, para lo que la mueve sin que la toques (`systems/doorDrift.ts`). */
export interface DoorControl {
  id: string;
  center: { x: number; y?: number; z: number };
  isOpen(): boolean;
  /** ¿Hay alguien donde quedaría la hoja al cerrarse? */
  blocked(): boolean;
  /** Abre o cierra, con su sonido. */
  toggle(): void;
}

/** La cerradura de una puerta de mueble (la taquilla de la llave). */
export interface PropLock {
  /** El número de la chapa. */
  number: number;
  locked(): boolean;
  hasKey(): boolean;
  /** Intenta abrirla: gasta la llave. `false` si no la lleva. */
  unlock(): boolean;
}

export interface StationInteractions {
  doors: readonly DoorControl[];
  items: Interactable[];
  /**
   * Deja algo en el suelo en `at` con la estación ya cargada: lo que espera a quien acude a la
   * megafonía (una nota sin leer; si no queda ninguna, una pila). Devuelve con qué se apunta a
   * ello y cómo quitarlo.
   */
  leave(id: string, at: THREE.Vector3, seed: number): { item: Interactable; remove(): void };
  /** La cerradura de la puerta de mueble `id`, si la tiene. */
  lockOf(prop: string): PropLock | undefined;
  /** Quitar de la escena y liberar. */
  dispose(): void;
}

const KEY_COLOR: Record<KeyId, number> = {
  card_blue: 0x3a6fff,
  lever_l2: 0xff8a2a,
  pass_l4: 0xffd23a,
  card_red: 0xff3a3a,
};
const FUSE_COLOR = 0xffe14a;
/** Altura (m) a la que flota un fusible sobre el suelo. */
const FUSE_HEIGHT = 0.45;
const EXIT_COLOR = 0x4aff7a;
const LOCKED_COLOR = 0xff3030;
const OPEN_COLOR = 0x40ff70;
const LAMP_ON = 0xffb030;
const LAMP_OFF = 0x24242a;
const CARD_BLUE = 0x3070ff;
const LAMP_TARGET = 0x203a78; // fila 0: la posición alineada, siempre marcada en azul
/** Cuánto gira (rad) la puerta de una taquilla al abrirse. */
const LOCKER_SWING = 1.9;
/** Cuánto sube (m) la persiana al abrirse: queda recogida tras el dintel. */
const GATE_LIFT = 2.6;

/** Cuánto tarda (s) una puerta de sala en abrirse o cerrarse. */
const DOOR_TIME = 0.55;

function keyMesh(key: KeyId): THREE.Mesh {
  // Tarjetas: placa plana. Palanca: barra alta. Pase: placa más grande.
  const geo =
    key === 'lever_l2'
      ? new THREE.BoxGeometry(0.1, 0.45, 0.1)
      : new THREE.BoxGeometry(key === 'pass_l4' ? 0.42 : 0.34, 0.22, 0.04);
  return new THREE.Mesh(geo, glow(KEY_COLOR[key]));
}

/** Margen (m) para apuntar a lo guardado a través del colisor del mueble. */
const STASH_AIM = 0.9;
/** Escala de una nota u objeto guardado, y lo que tarda (s) en cerrarse la puerta que lo tapa. */
const STASH_SCALE = 0.65;
const STASH_LINGER = 0.4;

export function createStationInteractions(
  built: BuiltStation,
  ctx: InteractionContext,
): StationInteractions {
  const net = ctx.runs.network;
  const station = built.station;
  const group = new THREE.Group();
  group.name = 'interactions';
  built.root.add(group);
  const items: Interactable[] = [];
  const doors: DoorControl[] = [];
  const disposables: { dispose(): void }[] = [];

  const mount = (mesh: THREE.Mesh, at: THREE.Vector3): THREE.Mesh => {
    mesh.position.copy(at);
    group.add(mesh);
    // Con sus piezas, que las hay compuestas (un libro, un periódico)
    mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) disposables.push(o.geometry, o.material as THREE.Material);
    });
    return mesh;
  };
  const spin = (mesh: THREE.Mesh, baseY: number) => (dt: number, clock: { v: number }) => {
    clock.v += dt;
    mesh.rotation.y += dt * 1.2;
    mesh.position.y = baseY + Math.sin(clock.v * 2) * 0.04;
  };

  /** Avisa y devuelve `true` si la estación está sin corriente. */
  const dead = (): boolean => {
    if (ctx.powered()) return false;
    ctx.hud.toast(t('toast.noPower'), 2.5);
    return true;
  };

  // --- Cuadro de mandos de las cocheras: manivelas que giran y luces que muestran el estado ---
  const addPanel = (panel: PanelLayout): void => {
    const puzzle = planDepotPuzzle(net.worldSeed);
    const run = ctx.runs.run;
    const state = (): number[] => (run.puzzleState[DEPOT_PUZZLE] ??= [...puzzle.start]);
    const solved = (): boolean => run.solved.includes(DEPOT_PUZZLE);

    const lamps = panel.lamps.map((column) =>
      column.map((p) => {
        const material = createPsxMaterial({ color: LAMP_OFF, emissive: LAMP_OFF });
        const mesh = mount(
          new THREE.Mesh(
            panel.front.x !== 0
              ? new THREE.BoxGeometry(0.2, 0.12, 0.12)
              : new THREE.BoxGeometry(0.12, 0.12, 0.2),
            material,
          ),
          new THREE.Vector3(p.x, p.y, p.z),
        );
        return mesh.material as THREE.MeshLambertMaterial;
      }),
    );
    let lampKey = '';
    const paintLamps = (): void => {
      const key = `${state().join()}|${solved()}`;
      if (key === lampKey) return;
      lampKey = key;
      const on = solved() ? OPEN_COLOR : LAMP_ON;
      lamps.forEach((column, g) =>
        column.forEach((m, pos) => {
          const color = state()[g] === pos ? on : pos === 0 ? LAMP_TARGET : LAMP_OFF;
          m.color.setHex(color);
          m.emissive.setHex(color);
        }),
      );
    };

    const turns = panel.handles.map(() => 0);
    panel.handles.forEach((h, g) => {
      const at = new THREE.Vector3(h.x, h.y, h.z);
      const bar = mount(
        new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.06), glow(0xc8c8d0)),
        at,
      );
      items.push({
        id: `crank:${g}`,
        position: at.clone(),
        enabled: () => !solved(),
        prompt: () => t('prompt.crank'),
        state: () => 'ready',
        use: () => {
          if (dead()) return;
          run.puzzleState[DEPOT_PUZZLE] = turnCrank(puzzle.moves, state(), g);
          turns[g] = (turns[g] as number) + 1;
          if (isAligned(state())) {
            run.solved.push(DEPOT_PUZZLE);
            ctx.hud.toast(t('toast.gatesAlign'), 4);
          }
        },
        update: (dt) => {
          const target = ((turns[g] as number) * Math.PI) / 2;
          bar.rotation.y += (target - bar.rotation.y) * Math.min(1, dt * 10);
          paintLamps();
        },
      });
    });
    paintLamps();
  };

  /** Apunta una pista o un código en el diario (una vez). */
  const jot = (id: string, ref: MsgRef, kind: 'hint' | 'code' = 'hint'): boolean => {
    const fresh = addRefToJournal(ctx.runs.save, id, ref, ctx.runs.run.runNumber, kind);
    if (fresh) writeSave(ctx.runs.save);
    return fresh;
  };
  /** Para los avisos: « Apuntado en el diario (M)». */
  const noted = (): string => t('hud.noted', { key: keyLabel('journal') });

  // --- Salas: llave sobre el pedestal, o el panel de la salida ---
  for (const room of built.geometry.rooms) {
    const at = new THREE.Vector3(room.item.x, room.item.y, room.item.z);
    if (room.panel) addPanel(room.panel);

    if (room.kind === 'exit') {
      const panel = mount(
        new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.1), glow(EXIT_COLOR)),
        at,
      );
      items.push({
        id: `exit:${station.id}`,
        position: at.clone(),
        prompt: () => t('prompt.exit'),
        state: () => 'ready',
        use: () => ctx.finish(),
        update: (dt) => (panel.rotation.y += dt * 0.6),
      });
      continue;
    }

    const placement = net.keys.find((k) => k.station === station.id && k.room === room.kind);
    if (!placement) continue;
    const mesh = mount(keyMesh(placement.key), at);
    const clock = { v: 0 };
    const animate = spin(mesh, at.y);
    const owned = () => hasKey(ctx.runs.save, placement.key);
    items.push({
      id: `key:${placement.key}`,
      position: at.clone(),
      enabled: () => !owned(),
      prompt: () => t('prompt.take', { item: KEY_LABEL[placement.key] }),
      state: () => (checkKeyPickup(placement, ctx.runs.save, ctx.runs.run).ok ? 'ready' : 'locked'),
      use: () => {
        const access = checkKeyPickup(placement, ctx.runs.save, ctx.runs.run);
        if (!access.ok) {
          const fresh = jot(`hint:key:${placement.key}`, {
            key: 'journal.keyClosed',
            params: {
              station: station.name,
              level: station.level,
              key: keyRef(placement.key),
              reason: access.ref,
            },
          });
          return ctx.hud.toast(
            fresh
              ? t('toast.refusedNoted', { message: access.message, noted: noted() })
              : access.message,
            4,
          );
        }
        if (access.consumes) removeItems(ctx.runs.run, access.consumes.item, access.consumes.count);
        grantKey(ctx.runs.save, placement.key);
        writeSave(ctx.runs.save); // las tarjetas y pases persisten entre runs
        const note = shortcutNote(net, placement.key);
        if (note && addRefToJournal(ctx.runs.save, note.id, note.ref, ctx.runs.run.runNumber))
          writeSave(ctx.runs.save);
        ctx.hud.toast(
          t(note ? 'toast.tookKeyNoted' : 'toast.tookKey', {
            key: KEY_LABEL[placement.key],
            noted: note ? noted() : '',
          }),
          4,
        );
      },
      update: (dt) => {
        mesh.visible = !owned();
        animate(dt, clock);
      },
    });
  }

  // --- Fusibles sueltos de esta run en esta estación ---
  for (const f of planFuses(net, ctx.runs.run.runSeed)) {
    if (f.station !== station.id) continue;
    const at = new THREE.Vector3(f.x, f.y + FUSE_HEIGHT, f.z);
    const mesh = mount(
      new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.28, 8), glow(FUSE_COLOR)),
      at,
    );
    const clock = { v: 0 };
    const animate = spin(mesh, at.y);
    const taken = () => ctx.runs.run.collected.includes(f.id);
    items.push({
      id: f.id,
      position: at.clone(),
      enabled: () => !taken(),
      prompt: () => t('prompt.take', { item: itemName(f.item) }),
      state: () => 'ready',
      use: () => {
        if (!addItem(ctx.runs.run, f.item)) return ctx.hud.toast(t('toast.inventoryFull'));
        ctx.runs.run.collected.push(f.id);
        ctx.hud.toast(
          t('toast.itemCount', { item: itemName(f.item), count: countItem(ctx.runs.run, f.item) }),
        );
      },
      update: (dt) => {
        mesh.visible = !taken();
        animate(dt, clock);
      },
    });
  }

  // --- Pilas, notas y objetos: sueltos por el suelo o dentro del escondite ---
  /** Una pila en `p` (`lift`: a qué altura flota). `shown`: si ya está a la vista. */
  const addSupply = (
    id: string,
    item: Supply,
    p: THREE.Vector3,
    lift: number,
    shown = () => true,
    tolerance?: number,
  ): void => {
    const at = new THREE.Vector3(p.x, p.y + lift, p.z);
    const mesh = mount(supplyMesh(item), at);
    const clock = { v: 0 };
    const animate = spin(mesh, at.y);
    const taken = () => ctx.runs.run.collected.includes(id);
    const inSight = whileShown(shown);
    items.push({
      id,
      position: at.clone(),
      tolerance,
      enabled: () => shown() && !taken(),
      prompt: () => t('prompt.take', { item: itemName(item) }),
      state: () => 'ready',
      use: () => takeSupply(ctx.runs.run, ctx.hud, id, item),
      update: (dt) => {
        mesh.visible = inSight(dt) && !taken();
        animate(dt, clock);
      },
    });
  };

  /**
   * Lo guardado en un mueble solo se dibuja con la puerta abierta (y mientras se cierra): si no,
   * las hojas y las bolsas asomarían por fuera.
   */
  const whileShown = (shown: () => boolean): ((dt: number) => boolean) => {
    let left = 0;
    return (dt) => {
      left = shown() ? STASH_LINGER : left - dt;
      return left > 0;
    };
  };

  /** Una nota u objeto apoyado en `p`. */
  const addLore = (
    id: string,
    lore: LoreEntry,
    p: THREE.Vector3,
    shown = () => true,
    card?: CardBack,
    tolerance?: number,
  ): void => {
    const shape = lore.prop ?? lore.shape ?? 'note';
    const mesh = paperMesh(shape);
    // Apoyado, con un giro propio para que no parezcan colocados con regla.
    const at = new THREE.Vector3(p.x, p.y + (shape === 'bag' ? 0.1 : 0.05), p.z);
    mount(mesh, at);
    // Dentro de un mueble, más pequeño: tiene que caber entero
    if (tolerance) mesh.scale.setScalar(STASH_SCALE);
    mesh.rotation.y = ((p.x * 7.3 + p.z * 3.1) % 6.28) - 3.14;
    // Un brillo suave sobre el objeto para que se vea desde lejos sin flotar como un fusible.
    const lift = tolerance ? 0.14 : 0.28;
    const halo = mount(haloMesh(), new THREE.Vector3(p.x, at.y + lift, p.z));
    const inSight = whileShown(shown);
    const clock = { v: 0 };
    items.push({
      id,
      position: new THREE.Vector3(p.x, p.y + (tolerance ? 0.08 : 0.3), p.z),
      tolerance,
      enabled: shown,
      prompt: () => lorePrompt(ctx.runs.save, lore),
      state: () => 'ready',
      use: () => ctx.read(lore, card),
      update: (dt) => {
        clock.v += dt;
        halo.position.y = at.y + lift + Math.sin(clock.v * 2) * 0.03;
        mesh.visible = halo.visible = inSight(dt);
      },
    });
  };

  const spawn = built.geometry.spawn;
  const loot = planLoot(net, ctx.runs.run.runSeed);
  /** Lo leído ya, y lo que esta run tiene puesto en algún sitio. */
  const readIds = (): string[] => ctx.runs.save.journal.map((e) => e.id);
  const elsewhere = (): Set<string> =>
    new Set([
      ...loot.flatMap((s) => s.lore ?? []),
      ...planBench(ctx.runs.run.runNumber).items.flatMap((i) =>
        i.kind === 'lore' ? [i.lore] : [],
      ),
      ...ctx.runs.run.collected.flatMap((id) => (id.startsWith('advance:') ? [id.slice(8)] : [])),
    ]);
  const here = loot.filter((s) => s.station === station.id);
  // La taquilla de la llave: cerrada en una estación, la llave tirada en otra del nivel
  const lockerKey = planLockerKey(net, ctx.runs.run.runSeed);
  const locker =
    lockerKey?.station === station.id
      ? planLockedLocker(built.geometry.pieces, built.geometry.services, ctx.runs.run.runSeed)
      : null;
  // Parte de lo que hay está guardado en un mueble cercano (las bolsas no caben)
  const stashes = planStashes(
    here.filter((s) => !s.lore || getLore(s.lore)?.shape !== 'bag'),
    built.geometry.pieces,
    built.geometry.services,
    ctx.runs.run.runSeed,
    locker?.door,
  );
  for (const spot of here) {
    const stash = stashes.get(spot.id);
    if (stash) {
      // Dentro: solo se puede coger con la puerta abierta, y a través del hueco del mueble
      const p = new THREE.Vector3(stash.x, stash.y, stash.z);
      const open = (): boolean => ctx.isOpen(stash.door);
      if (spot.kind === 'battery') addSupply(spot.id, spot.kind, p, 0.1, open, STASH_AIM);
      else if (spot.kind === 'flare') addSupply(spot.id, spot.kind, p, 0.18, open, STASH_AIM);
      else {
        const lore = spot.lore ? getLore(spot.lore) : undefined;
        if (lore) addLore(spot.id, lore, p, open, undefined, STASH_AIM);
      }
      continue;
    }
    // El banco del despertar se queda libre: nada a menos de 3 m del punto de aparición.
    if (Math.hypot(spot.x - spawn.x, spot.z - spawn.z) < 3 && Math.abs(spot.y - spawn.y) < 1)
      continue;
    const p = new THREE.Vector3(spot.x, spot.y, spot.z);
    if (spot.kind === 'battery' || spot.kind === 'flare') addSupply(spot.id, spot.kind, p, 0.4);
    else {
      const lore = spot.lore ? getLore(spot.lore) : undefined;
      if (lore) addLore(spot.id, lore, p);
    }
  }

  // --- La llave de taquilla y lo que guarda la taquilla ---
  if (lockerKey?.at.station === station.id) {
    const at = new THREE.Vector3(lockerKey.at.x, lockerKey.at.y + 0.3, lockerKey.at.z);
    const mesh = mount(lockerKeyMesh(), at);
    const clock = { v: 0 };
    const animate = spin(mesh, at.y);
    const taken = () => ctx.runs.run.collected.includes('key:locker');
    items.push({
      id: 'key:locker',
      position: at.clone(),
      enabled: () => !taken(),
      prompt: () => t('prompt.take', { item: itemName('locker_key') }),
      state: () => 'ready',
      use: () => {
        if (!addItem(ctx.runs.run, 'locker_key')) return ctx.hud.toast(t('toast.inventoryFull'));
        ctx.runs.run.collected.push('key:locker');
        const where = net.stations.find((s) => s.id === lockerKey.station)!.name;
        ctx.hud.toast(t('toast.lockerKey', { number: lockerKey.number, stationWhere: where }), 6);
      },
      update: (dt) => {
        mesh.visible = !taken();
        animate(dt, clock);
      },
    });
  }
  if (locker) {
    const run = ctx.runs.run;
    const open = (): boolean => ctx.isOpen(locker.door);
    // Dos cosas, una a cada lado de la balda
    const shelf = (side: number): THREE.Vector3 =>
      new THREE.Vector3(
        locker.x + Math.cos(locker.yaw) * side,
        locker.y,
        locker.z - Math.sin(locker.yaw) * side,
      );
    addSupply('loot:battery:locker', 'battery', shelf(-0.1), 0.1, open, STASH_AIM);
    // Algo sin leer, que no esté ya en otro sitio. Se decide una vez por run
    let inside = run.collected.find((id) => id.startsWith('locker:'))?.slice('locker:'.length);
    if (inside === undefined) {
      inside = advanceLore(subSeed(run.runSeed, 'locker'), readIds(), elsewhere()) ?? '';
      run.collected.push(`locker:${inside}`);
    }
    const lore = inside ? getLore(inside) : undefined;
    if (lore && lore.shape !== 'bag')
      addLore(`loot:note:locker`, lore, shelf(0.035), open, undefined, STASH_AIM);
  }

  // --- El banco del despertar: cambia de una run a otra ---
  const bench = built.geometry.wakeBench;
  if (bench) {
    const run = ctx.runs.run;
    const plan = planBench(run.runNumber);
    /** `along` m desde el centro del banco hacia los pies; `out` m desde la pared. */
    const onBench = (along: number, out: number, y: number): THREE.Vector3 =>
      new THREE.Vector3(
        bench.x - bench.nz * along + bench.nx * (out - 0.3),
        bench.floor + y,
        bench.z + bench.nx * along + bench.nz * (out - 0.3),
      );
    // Algo sin leer en cada run. Se decide una vez (leerlo no hace que aparezca otro)
    let fresh = run.collected.find((id) => id.startsWith('advance:'))?.slice('advance:'.length);
    if (fresh === undefined) {
      const elsewhere = new Set([
        ...loot.flatMap((s) => s.lore ?? []),
        ...plan.items.flatMap((i) => (i.kind === 'lore' ? [i.lore] : [])),
      ]);
      const read = ctx.runs.save.journal.map((e) => e.id);
      fresh = advanceLore(run.runSeed, read, elsewhere) ?? '';
      run.collected.push(`advance:${fresh}`);
    }
    const extra = fresh ? getLore(fresh) : undefined;
    if (extra) addLore(`advance:${extra.id}`, extra, onBench(-1.25, 0.62, 0));

    // El contador de viajeros, en la pared, sobre las rayas
    const flipped = (): boolean => run.solved.includes(HEADCOUNT_FLAG);
    const traveller = travellerNumber();
    const count = (): number => traveller + (flipped() ? 1 : 0);
    const counter = createHeadcount(count());
    counter.mesh.position.copy(onBench(0, 0.03, 2.02));
    counter.mesh.rotation.y = Math.atan2(bench.nx, bench.nz);
    group.add(counter.mesh);
    disposables.push(counter);
    const due = headcountDue(run.runSeed, run.runNumber);
    let noteClosedAt: number | null = null;
    let last = run.elapsed;
    items.push({
      id: 'bench:count',
      position: onBench(0, 0.08, 1.95),
      ambient: true,
      prompt: () => t('headcount.prompt'),
      state: () => 'ready',
      use: () =>
        ctx.hud.toast(t(flipped() ? 'headcount.two' : 'headcount.one', { count: count() }), 5),
      update: () => {
        // Con el reloj de la run: en pausa no cambia nada
        const dt = Math.max(0, run.elapsed - last);
        last = run.elapsed;
        counter.update(dt);
        if (flipped() || dt === 0) return;
        const read = ctx.runs.save.journal.some((e) => e.id === 'lore:bench-m1');
        if (run.runNumber === 1 && read && !ctx.reading()) noteClosedAt ??= run.elapsed;
        const player = ctx.player();
        const distance = player
          ? Math.hypot(player.x - counter.mesh.position.x, player.z - counter.mesh.position.z)
          : Infinity;
        if (!headcountFlips(run.elapsed, due, distance, noteClosedAt)) return;
        run.solved.push(HEADCOUNT_FLAG);
        counter.set(count(), true);
        ctx.clack(counter.mesh.position);
      },
    });
    if (plan.marks > 0) {
      const marks = createTallyMarks(plan.marks);
      marks.mesh.position.copy(onBench(0, 0.012, 1.28));
      marks.mesh.rotation.y = Math.atan2(bench.nx, bench.nz);
      group.add(marks.mesh);
      disposables.push(marks);
      items.push({
        id: 'bench:marks',
        position: onBench(0, 0.05, 1.28),
        prompt: () => t('prompt.benchMarks'),
        state: () => 'ready',
        use: () => ctx.hud.toast(plan.marksText, 6),
      });
    }
    // Los papeles de lo que ya se ha leído, clavados en la pared de al lado
    if (bench.board !== null) {
      const progress = progressOf(ctx.runs.save);
      const board = createProgressBoard(progress);
      const along = bench.board * BOARD_ALONG;
      board.mesh.position.copy(onBench(along, 0.012, 1.5));
      board.mesh.rotation.y = Math.atan2(bench.nx, bench.nz);
      group.add(board.mesh);
      disposables.push(board);
      items.push({
        id: 'bench:board',
        position: onBench(along, 0.06, 1.5),
        ambient: true,
        tolerance: 0.4,
        prompt: () => t('board.prompt'),
        state: () => 'ready',
        use: () => {
          const now = progressOf(ctx.runs.save);
          const sheets = [...Object.values(now.threads).flat(), ...now.tapes];
          const read = sheets.filter(Boolean).length;
          ctx.hud.toast(
            read === 0 ? t('board.empty') : t('board.some', { count: sheets.length - read }),
            6,
          );
        },
      });
    }
    for (const item of plan.items) {
      const p = onBench(item.along, item.out, item.height);
      if (item.kind === 'lore') {
        const lore = getLore(item.lore);
        if (lore) addLore(`bench:${item.lore}`, lore, p);
        continue;
      }
      mount(benchThing(item.kind), p).rotation.y = item.along * 5;
      items.push({
        id: `bench:${item.kind}`,
        position: new THREE.Vector3(p.x, p.y + 0.06, p.z),
        prompt: () => item.prompt,
        state: () => 'ready',
        use: () => ctx.hud.toast(item.text, 5),
      });
    }
  }

  /** Copia móvil de una pieza del kit (comparte geometría y materiales). */
  const moving = (piece: PieceName): THREE.Group => {
    const part = new THREE.Group();
    for (const { slot, geometry } of built.kit.get(piece) ?? [])
      part.add(new THREE.Mesh(geometry, kitMaterial(slot, station.style, station.level)));
    for (const mesh of part.children) mesh.castShadow = mesh.receiveShadow = true;
    group.add(part);
    return part;
  };

  /**
   * Lo que se ve de la cerradura de una puerta de servicio: el lector con su piloto azul a cada
   * lado (verde al abrirla) o la barra atravesada en el lado del cerrojo, que desaparece al quitarlo.
   */
  const addLockLooks = (
    door: RoomDoor,
    lock: DoorLock,
    isOpen: () => boolean,
    unbolted: () => boolean,
  ): (() => void) => {
    const { center, out } = door;
    const floor = center.y ?? 0;
    const wall = center.z ?? 0;
    /** Caja a `along` m a lo largo del muro y `depth` hacia `toward`, a `y` del suelo. */
    const place = (
      mesh: THREE.Mesh,
      toward: { x: number; z: number },
      along: number,
      depth: number,
      y: number,
    ): THREE.Mesh =>
      mount(
        mesh,
        new THREE.Vector3(
          center.x + toward.z * along + toward.x * depth,
          floor + y,
          wall - toward.x * along + toward.z * depth,
        ),
      );
    /** Caja de `w` a lo largo del muro, `h` de alto y `d` de fondo. */
    const box = (w: number, h: number, d: number, color: number, glowing: number) =>
      new THREE.Mesh(
        out.z !== 0 ? new THREE.BoxGeometry(w, h, d) : new THREE.BoxGeometry(d, h, w),
        createPsxMaterial({ color, emissive: color, emissiveIntensity: glowing }),
      );
    if (lock.kind === 'card') {
      // La puerta azul de la sala: el cerco pintado, para reconocerla de lejos
      if (door.id !== 'shortcut') {
        for (const s of [1, -1]) {
          const toward = { x: out.x * s, z: out.z * s };
          for (const a of [-0.76, 0.76])
            place(box(0.08, 2.3, 0.02, CARD_BLUE, 0.25), toward, a, 0.2, 1.15);
        }
      }
      const lamps = [1, -1].map((s) => {
        const toward = { x: out.x * s, z: out.z * s };
        place(box(0.13, 0.2, 0.05, 0x2a2e34, 0.1), toward, 0.92, 0.175, 1.2);
        const lamp = place(box(0.07, 0.035, 0.02, CARD_BLUE, 0.9), toward, 0.92, 0.206, 1.26);
        return lamp.material as THREE.MeshLambertMaterial;
      });
      return () => {
        const color = isOpen() ? OPEN_COLOR : CARD_BLUE;
        for (const m of lamps) {
          m.color.setHex(color);
          m.emissive.setHex(color);
        }
      };
    }
    const bar = place(box(1.62, 0.085, 0.05, 0x6a4a34, 0.12), lock.side, 0, 0.19, 1.05);
    // Los soportes se quedan, vacíos
    for (const a of [-0.76, 0.76])
      place(box(0.09, 0.16, 0.07, 0x35322e, 0.08), lock.side, a, 0.185, 1.05);
    return () => {
      bar.visible = !unbolted();
    };
  };

  // --- Puertas de las salas: se abren y se cierran ---
  for (const door of built.geometry.doors) {
    let open = false;
    let amount = 0;
    const { center, out } = door;
    const leaves = door.leaves.map((leaf) => {
      const part = moving(leaf.piece);
      part.position.set(leaf.hinge.x, leaf.hinge.y ?? 0, leaf.hinge.z);
      part.rotation.y = leaf.closedYaw;
      const delta = leaf.openYaw - leaf.closedYaw;
      return { leaf, part, turn: Math.atan2(Math.sin(delta), Math.cos(delta)) };
    });
    /** Donde se apunta: el centro de cada hoja, cerrada o abierta. */
    const targets = door.leaves.map(() => new THREE.Vector3());
    const aim = (): void =>
      door.leaves.forEach((leaf, k) => {
        const yaw = open ? leaf.openYaw : leaf.closedYaw;
        targets[k]!.set(
          leaf.hinge.x + Math.cos(yaw) * (leaf.width / 2),
          (leaf.hinge.y ?? 0) + door.aimY,
          leaf.hinge.z - Math.sin(yaw) * (leaf.width / 2),
        );
      });
    aim();
    /** ¿Hay alguien donde quedaría la hoja cerrada? */
    const inDoorway = (): boolean => {
      const p = ctx.player();
      if (!p || Math.abs(p.y - (center.y ?? 0)) > 1.5) return false;
      const dx = p.x - center.x;
      const dz = p.z - (center.z ?? 0);
      const along = Math.abs(out.z !== 0 ? dx : dz);
      const depth = -(dx * out.x + dz * out.z);
      return along < door.halfWidth + 0.3 && Math.abs(depth - door.plane) < 0.38;
    };
    const lock = door.lock;
    /** El cerrojo quitado se queda quitado, run tras run. */
    const flag = `shortcut:${station.id}`;
    const unbolted = (): boolean => ctx.runs.save.persistentUnlocks.includes(flag);
    const onBoltSide = (): boolean => {
      const p = ctx.player();
      if (!p || !lock) return false;
      return (p.x - center.x) * lock.side.x + (p.z - (center.z ?? 0)) * lock.side.z > 0;
    };
    /** Qué impide abrirla ahora, o `null`. */
    const barred = (): string | null => {
      if (!lock || open) return null;
      if (lock.kind === 'card')
        return hasKey(ctx.runs.save, 'card_blue')
          ? null
          : t('access.closedNeeds', { key: KEY_THE.card_blue });
      return unbolted() || onBoltSide() ? null : t('door.barred');
    };
    const toggle = (): void => {
      if (open && inDoorway()) return ctx.hud.toast(t('toast.clearDoorway'));
      const no = barred();
      if (no) {
        const fresh =
          door.id === 'shortcut'
            ? jot(`hint:${flag}`, {
                key: lock!.kind === 'card' ? 'journal.door.card' : 'journal.door.bolt',
                params: { station: station.name },
              })
            : jot(`hint:door:${station.id}`, {
                key: 'journal.door.blue',
                params: { station: station.name, level: station.level },
              });
        return ctx.hud.toast(`${no}${fresh ? noted() : ''}`, 4);
      }
      if (lock?.kind === 'bolt' && !unbolted()) {
        ctx.runs.save.persistentUnlocks.push(flag);
        writeSave(ctx.runs.save);
        ctx.hud.toast(t('toast.boltRemoved'), 4);
      }
      open = !open;
      built.physics.setDoor(door.id, open);
      aim();
      ctx.opened(open ? 'door-open' : 'door-close', {
        x: center.x,
        y: (center.y ?? 0) + door.aimY,
        z: center.z,
      });
    };
    const animate = (dt: number): void => {
      const goal = open ? 1 : 0;
      if (amount === goal) return;
      const step = dt / DOOR_TIME;
      amount = open ? Math.min(1, amount + step) : Math.max(0, amount - step);
      const eased = amount * amount * (3 - 2 * amount);
      for (const l of leaves) l.part.rotation.y = l.leaf.closedYaw + l.turn * eased;
    };
    doors.push({ id: door.id, center, isOpen: () => open, blocked: inDoorway, toggle });
    const looks = lock && addLockLooks(door, lock, () => open, unbolted);
    // El atajo ya abierto en otra run: así se ve que sigue ahí
    if (lock?.kind === 'bolt' && unbolted()) {
      open = true;
      amount = 1;
      for (const l of leaves) l.part.rotation.y = l.leaf.openYaw;
      built.physics.setDoor(door.id, true);
      aim();
    }
    const counter = door.kind === 'counter';
    targets.forEach((position, k) =>
      items.push({
        id: `${door.id}:${k}`,
        position,
        prompt: () =>
          barred() ??
          t(
            open
              ? counter
                ? 'prompt.closeCounterDoor'
                : 'prompt.closeDoor'
              : counter
                ? 'prompt.openCounterDoor'
                : 'prompt.openDoor',
          ),
        state: () => (barred() ? 'locked' : 'ready'),
        use: toggle,
        update:
          k === 0
            ? (dt) => {
                animate(dt);
                looks?.();
              }
            : undefined,
      }),
    );
  }

  // --- Escondite: persiana o taquilla cerrada con un minipuzle, y su premio ---
  const addCache = (site: CacheSite, cache: Cache): void => {
    const run = ctx.runs.run;
    const open = () => run.solved.includes(cache.id);
    let game: Minigame | null = null; // se conserva a medias mientras no se salga de la estación

    const gate = site.type === 'gate';
    const part = moving(gate ? 'gate' : 'locker_door');
    // La bisagra de la taquilla: a la izquierda de su frente
    const right = { x: site.normal.z, z: -site.normal.x };
    part.position.set(
      gate ? site.x : site.x - right.x * 0.435 + site.normal.x * 0.45,
      site.y,
      gate ? site.z : site.z - right.z * 0.435 + site.normal.z * 0.45,
    );
    part.rotation.y = site.yaw; // la puerta de la taquilla gira luego desde aquí
    // El panel, con su piloto: es lo que se manipula (ni la persiana ni la taquilla)
    const panel = moving(`puzzle_${cache.game}`);
    panel.position.set(site.panel.x, site.panel.y, site.panel.z);
    panel.rotation.y = site.panel.yaw;
    const face = { x: Math.sin(site.panel.yaw), z: Math.cos(site.panel.yaw) };
    const lamp = mount(
      new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.04), glow(LOCKED_COLOR)),
      new THREE.Vector3(
        site.panel.x + face.x * 0.075,
        site.panel.y + 0.252,
        site.panel.z + face.z * 0.075,
      ),
    );
    lamp.rotation.y = site.panel.yaw;

    let amount = open() ? 1 : 0;
    let lit = false;
    const pose = (): void => {
      if (gate) part.position.y = site.y + amount * GATE_LIFT;
      else part.rotation.y = site.yaw - amount * LOCKER_SWING;
      if (amount === 0 || lit) return;
      lit = true;
      const m = lamp.material as THREE.MeshLambertMaterial;
      m.color.setHex(OPEN_COLOR);
      m.emissive.setHex(OPEN_COLOR);
    };
    pose();
    // La persiana puede abrirla también una sala de control, estando aquí o no
    let released = false;
    const release = (): void => {
      if (released || !open()) return;
      released = true;
      built.physics.openGate();
    };
    release();

    items.push({
      id: cache.id,
      position: new THREE.Vector3(site.use.x, site.use.y, site.use.z),
      enabled: () => !open(),
      prompt: () => (gate ? t('prompt.shutterPanel') : t('prompt.lockerPanel')),
      state: () => 'ready',
      use: () => {
        if (dead()) return;
        game ??= createMinigame(cache.game, cache.seed);
        ctx.solve(game, () => {
          run.solved.push(cache.id);
          release();
          ctx.opened(gate ? 'gate' : 'locker', { x: site.x, y: site.y + 1.5, z: site.z });
          ctx.hud.toast(gate ? t('toast.shutterUp') : t('toast.lockerOpens'), 3);
        });
      },
      update: (dt) => {
        release();
        amount = Math.max(amount, open() ? Math.min(1, amount + dt * 1.6) : 0);
        pose();
      },
    });

    // Quien pruebe la persiana o la taquilla se entera de que se abren desde el panel
    const out = gate ? 0.2 : 0.5;
    items.push({
      id: `hint:${cache.id}`,
      position: new THREE.Vector3(
        site.x + site.normal.x * out,
        site.y + 1.1,
        site.z + site.normal.z * out,
      ),
      enabled: () => !open(),
      prompt: () => t('prompt.shutterLocked'),
      state: () => 'locked',
      use: () => ctx.hud.toast(t('toast.panelAside')),
    });

    const p = new THREE.Vector3(site.item.x, site.item.y, site.item.z);
    const id = `loot:${cache.reward.kind}:cache:${station.id}`;
    if (cache.reward.kind === 'battery') addSupply(id, 'battery', p, gate ? 0.4 : 0.14, open);
    else {
      const lore = getLore(cache.reward.lore);
      if (lore) addLore(id, lore, p, open);
    }
  };

  const site = built.geometry.cache;
  const cache = planCaches(net, ctx.runs.run.runSeed).find((c) => c.station === station.id);
  if (site && cache) addCache(site, cache);

  // --- Enlaces verticales hacia abajo: abiertos o cerrados con candado ---
  for (const v of built.geometry.verticals) {
    if (v.direction !== 'down') continue;
    const edge = verticalEdge(net, station.id, v.peer);
    if (!edge) continue;
    // Se usa delante de las puertas; el piloto rojo/verde va sobre el dintel, a un lado
    const { x, z, nx, nz } = v.portal;
    const floor = v.box.y - 1;
    const at = new THREE.Vector3(x + nx * 0.7, floor + 1.1, z + nz * 0.7);
    const lamp = mount(
      new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.1), glow(LOCKED_COLOR)),
      new THREE.Vector3(x + nx * 0.36 + nz * 0.75, floor + 2.4, z + nz * 0.36 - nx * 0.75),
    );
    lamp.rotation.y = Math.atan2(nx, nz);
    const level = net.stations.find((s) => s.id === v.peer)?.level ?? 0;
    let lastOpen: boolean | null = null;
    items.push({
      id: `descend:${station.id}>${v.peer}`,
      position: at,
      prompt: () =>
        checkDescend(edge, net, ctx.runs.save).ok
          ? t('prompt.descend', { level })
          : t('prompt.closed'),
      state: () => (checkDescend(edge, net, ctx.runs.save).ok ? 'ready' : 'locked'),
      use: () => {
        const access = checkDescend(edge, net, ctx.runs.save);
        if (!access.ok) {
          const fresh = jot(`hint:descend:${station.id}>${v.peer}`, {
            key: 'journal.descend',
            params: { station: station.name, level, reason: access.ref },
          });
          return ctx.hud.toast(
            fresh
              ? t('toast.refusedNoted', { message: access.message, noted: noted() })
              : access.message,
            4,
          );
        }
        ctx.descend(v.peer);
      },
      update: () => {
        const open = checkDescend(edge, net, ctx.runs.save).ok;
        if (open === lastOpen) return;
        lastOpen = open;
        const m = lamp.material as THREE.MeshLambertMaterial;
        m.color.setHex(open ? OPEN_COLOR : LOCKED_COLOR);
        m.emissive.setHex(open ? OPEN_COLOR : LOCKED_COLOR);
      },
    });
  }

  // --- Sala de control: el panel y, en otra estación, lo que haga falta para abrirlo ---
  const rooms = planControlRooms(net);
  const addControl = (room: ControlRoom): void => {
    const site = built.geometry.control;
    if (!site) return;
    const run = ctx.runs.run;
    const { level } = room;
    const unlocked = (): boolean => run.solved.includes(controlFlag(level));
    const panel = createControlPanel(site);
    group.add(panel.group);
    disposables.push(panel);
    const paint = (): void => panel.set(unlocked(), hasMaster(ctx.runs.save, level));
    paint();

    const inSector = stationsOfLevel(net, level);
    const nameOf = (id: StationId): string => net.stations.find((s) => s.id === id)?.name ?? '?';
    const board = new SectorBoard({
      level,
      stations: inSector.map((s) => ({
        id: s.id,
        name: s.name,
        here: s.id === station.id,
        target: s.id === room.target,
      })),
      lines: net.lines
        .filter((l) => l.level === level)
        .map((l) => l.stops.map((id) => inSector.findIndex((s) => s.id === id))),
      state: () => [
        run.solved.includes(lightFlag(level)),
        run.solved.includes(gatesFlag(level)),
        hasMaster(ctx.runs.save, level),
      ],
      throw: (i) => {
        if (i === 0) {
          run.solved.push(lightFlag(level));
          ctx.hud.toast(t('toast.sectorLight'), 4);
        } else if (i === 1) {
          run.solved.push(gatesFlag(level));
          for (const c of planCaches(net, run.runSeed))
            if (inSector.some((s) => s.id === c.station) && !run.solved.includes(c.id))
              run.solved.push(c.id);
          ctx.hud.toast(t('toast.sectorGates'), 4);
        } else {
          grantMaster(ctx.runs.save, level);
          writeSave(ctx.runs.save);
          jot(`hint:master:${level}`, {
            key: 'journal.master',
            params: { level, station: station.name, stationTarget: nameOf(room.target) },
          });
          ctx.hud.toast(t('toast.masterLever', { noted: noted() }), 5);
        }
        ctx.thrown(i === 2 ? 'master' : 'switch');
        paint();
      },
    });
    const openBoard = (): void => ctx.solve(board, () => {});
    const unlock = (): void => {
      if (!unlocked()) run.solved.push(controlFlag(level));
      // El mapa de la pared enseña el sector entero
      let found = false;
      for (const s of inSector) found = discoverStation(ctx.runs.save, s.id) || found;
      if (found) writeSave(ctx.runs.save);
      paint();
      ctx.opened('locker', { x: site.x, y: site.y + 1.35, z: site.z });
    };

    let game: ReturnType<typeof controlPuzzle> = null;
    const at = new THREE.Vector3(site.x + site.nx * 0.2, site.y + 1.3, site.z + site.nz * 0.2);
    items.push({
      id: `control:${level}`,
      position: at,
      prompt: () => (unlocked() ? t('prompt.sectorBoard') : t('prompt.controlPanel')),
      state: () => 'ready',
      use: () => {
        if (dead()) return;
        if (unlocked()) return openBoard();
        const fresh = jot(`hint:control:${level}`, {
          key: `journal.control.${room.kind}`,
          params: { level, station: station.name },
        });
        if (room.kind === 'slot') {
          if (!removeItems(run, 'crank', 1))
            return ctx.hud.toast(t('toast.needCrank', { noted: fresh ? noted() : '' }), 4);
          unlock();
          ctx.hud.toast(t('toast.crankFits'), 4);
          return openBoard();
        }
        if (fresh) ctx.hud.toast(noted().trim(), 3);
        game ??= controlPuzzle(net, room, run.runSeed);
        if (game)
          ctx.solve(game, () => {
            unlock();
            openBoard();
          });
      },
    });
  };

  for (const room of rooms) {
    if (room.station === station.id) addControl(room);
    const clue = room.clue;
    if (!clue || clue.station !== station.id) continue;
    const p = new THREE.Vector3(clue.x, clue.y, clue.z);
    if (room.kind === 'code') {
      const code = controlCode(net.worldSeed);
      addLore('clue:code', CODE_CARD, p, () => true, {
        back: [t('card.sectorBack', { level: room.level }), code],
        onBack: () => {
          const where = net.stations.find((s) => s.id === room.station)?.name ?? '?';
          if (
            jot(
              `code:control:${room.level}`,
              {
                key: 'journal.code',
                params: { stationWhere: where, level: room.level, code },
              },
              'code',
            )
          )
            ctx.hud.toast(t('toast.codeNoted', { code, noted: noted() }), 5);
        },
      });
    } else {
      const run = ctx.runs.run;
      const id = `clue:crank:${room.level}`;
      const at = new THREE.Vector3(p.x, p.y + 0.4, p.z);
      const mesh = mount(crankMesh(), at);
      for (const child of mesh.children as THREE.Mesh[])
        disposables.push(child.geometry, child.material as THREE.Material);
      const clock = { v: 0 };
      const animate = spin(mesh, at.y);
      const taken = (): boolean => run.collected.includes(id);
      items.push({
        id: `fuse:crank:${room.level}`,
        position: at.clone(),
        enabled: () => !taken(),
        prompt: () => t('prompt.take', { item: itemName('crank') }),
        state: () => 'ready',
        use: () => {
          if (!addItem(run, 'crank')) return ctx.hud.toast(t('toast.inventoryFull'));
          run.collected.push(id);
          ctx.hud.toast(t('toast.crankTaken'));
        },
        update: (dt) => {
          mesh.visible = !taken();
          animate(dt, clock);
        },
      });
    }
  }

  // --- La cabina del tren de mantenimiento: con la tarjeta roja, se conduce ---
  const cabSite = built.geometry.cab;
  if (cabSite) {
    const cab = createCab(cabSite);
    group.add(cab.group);
    disposables.push(cab);
    const open = (): boolean => hasKey(ctx.runs.save, 'card_red');
    cab.set(open());
    const at = new THREE.Vector3(
      cabSite.x + cabSite.nx * 0.42,
      cabSite.y + 1.15,
      cabSite.z + cabSite.nz * 0.42,
    );
    items.push({
      id: 'cab',
      position: at,
      prompt: () => (open() ? t('prompt.cabEnter') : t('prompt.cabLocked')),
      state: () => (open() ? 'ready' : 'locked'),
      use: () => {
        if (!open()) {
          const fresh = jot('hint:cab', {
            key: 'journal.cab',
            params: { station: station.name },
          });
          return ctx.hud.toast(
            t('toast.cabNeedsKey', { key: KEY_THE.card_red, noted: fresh ? noted() : '' }),
            4,
          );
        }
        if (dead()) return;
        const selector = new CabSelector(cabStops(net, ctx.runs.save.discoveredStations));
        ctx.solve(selector, () => {
          if (selector.chosen) ctx.drive(selector.chosen);
        });
      },
      update: () => cab.set(open()),
    });
  }

  // --- Tornos: cerrados hasta que se pulsa la apertura de emergencia ---
  const line = built.geometry.gates;
  const gateId = `gate:${station.id}`;
  let flaps: ReturnType<typeof createGateFlaps> | null = null;
  if (line) {
    const run = ctx.runs.run;
    const open = () => run.solved.includes(gateId);
    const gates = createGateFlaps(group, line.lanes, BLUEPRINTS[station.style].gate, open());
    flaps = gates;
    if (open()) built.physics.openTurnstiles();
    // Quien pruebe un paso cerrado se entera de dónde está la apertura
    line.lanes.forEach((lane, k) =>
      items.push({
        id: `hint:turnstile:${k}`,
        position: new THREE.Vector3(lane.box.x, line.y + 0.85, lane.box.z),
        enabled: () => !open(),
        prompt: () => t('prompt.turnstileLocked'),
        state: () => 'locked',
        use: () => ctx.hud.toast(t('toast.turnstileButton')),
      }),
    );
    line.buttons.forEach((b, k) => {
      const at = new THREE.Vector3(b.x, b.y, b.z);
      const knob = mount(
        new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.06), glow(EXIT_COLOR)),
        at,
      );
      const hasTicket = (): boolean => run.solved.includes(TICKET_FLAG);
      let lamp = -1;
      items.push({
        id: `gatebtn:${k}`,
        position: at.clone(),
        enabled: () => !open(),
        prompt: () => t('prompt.turnstileEmergency'),
        state: () => (ctx.powered() && hasTicket() ? 'ready' : 'locked'),
        use: () => {
          if (dead()) return;
          if (!hasTicket()) {
            const fresh = jot('hint:ticket', { key: 'journal.ticketHint' });
            return ctx.hud.toast(t('toast.needTicket', { noted: fresh ? noted() : '' }), 4);
          }
          run.solved.push(gateId);
          built.physics.openTurnstiles();
          ctx.opened('turnstiles', { x: b.x, y: b.y, z: b.z });
          ctx.hud.toast(t('toast.turnstilesOpen'), 3);
        },
        update: (dt) => {
          knob.visible = !open();
          // Verde si se puede abrir; rojo si falta el billete; apagado sin corriente
          const color = !ctx.powered() ? 0x14161a : hasTicket() ? EXIT_COLOR : LOCKED_COLOR;
          if (color !== lamp) {
            lamp = color;
            const m = knob.material as THREE.MeshLambertMaterial;
            m.color.setHex(color);
            m.emissive.setHex(color);
          }
          if (k === 0) gates.update(dt, open());
        },
      });
    });
  }

  // --- Sala de máquinas: la palanca que arranca el motor de la estación ---
  const motor = built.geometry.motor;
  if (motor) {
    const run = ctx.runs.run;
    const out = { x: motor.nx, z: motor.nz };
    const right = { x: motor.nz, z: -motor.nx };
    /** Punto a `u` m a lo ancho, `y` de alto y `d` de la pared, en el frente del armario. */
    const at = (u: number, y: number, d: number): THREE.Vector3 =>
      new THREE.Vector3(
        motor.x + right.x * u + out.x * d,
        motor.y + y,
        motor.z + right.z * u + out.z * d,
      );
    // La palanca: un brazo que sale de la ranura, con su empuñadura roja
    const lever = new THREE.Group();
    const steel = createPsxMaterial({ color: 0x8a9096 });
    const grip = createPsxMaterial({ color: 0xc03028, emissive: 0xc03028, emissiveIntensity: 0.3 });
    const arm = new THREE.BoxGeometry(0.035, 0.035, 0.22);
    const handle = new THREE.BoxGeometry(0.15, 0.055, 0.055);
    disposables.push(steel, grip, arm, handle);
    const shaft = new THREE.Mesh(arm, steel);
    shaft.position.z = 0.11;
    const knob = new THREE.Mesh(handle, grip);
    knob.position.z = 0.23;
    lever.add(shaft, knob);
    lever.position.copy(at(0.22, 1.05, 0.38));
    lever.rotation.order = 'YXZ';
    lever.rotation.y = Math.atan2(out.x, out.z);
    group.add(lever);
    // Piloto del testero: rojo parado, verde en marcha
    const pilot = mount(
      new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.04), glow(LOCKED_COLOR)),
      at(0.4, 1.74, 0.4),
    );
    pilot.rotation.y = lever.rotation.y;
    const pilotMaterial = pilot.material as THREE.MeshLambertMaterial;

    const running = (): boolean => ctx.powered();
    let pose = running() ? 1 : 0;
    const place = (): void => {
      // Arriba está parado; abajo, en marcha
      lever.rotation.x = -0.85 + 1.7 * pose;
      const color = running() ? OPEN_COLOR : LOCKED_COLOR;
      pilotMaterial.color.setHex(color);
      pilotMaterial.emissive.setHex(color);
    };
    place();
    items.push({
      id: `motor:${station.id}`,
      position: at(0.22, 1.1, 0.5),
      enabled: () => !running(),
      prompt: () => t('prompt.motor'),
      state: () => 'ready',
      tolerance: 0.6,
      use: () => {
        run.solved.push(motorFlag(station.id));
        ctx.motorStarted(motor);
      },
      update: (dt) => {
        const goal = running() ? 1 : 0;
        if (pose === goal) return;
        pose = goal > pose ? Math.min(1, pose + dt * 2.5) : Math.max(0, pose - dt * 2.5);
        place();
      },
    });
  }

  // --- Salas con servicio: el cuadro eléctrico y el horario del jefe de estación ---
  built.geometry.services.forEach((s, k) => {
    const at = new THREE.Vector3(s.x, s.y, s.z);
    const breaker = s.kind === 'breaker';
    const powerId = `power:${station.id}`;
    const restored = () => ctx.runs.run.solved.includes(powerId);
    items.push({
      id: `${s.kind}:${k}`,
      position: at,
      prompt: () => (breaker ? t('prompt.breaker') : t('prompt.schedule')),
      state: () => 'ready',
      use: () => {
        if (!breaker) return ctx.hud.toast(ctx.schedule(), 6);
        if (dead()) return;
        if (ctx.phase() < 2 || restored()) return ctx.hud.toast(t('toast.circuitsOk'));
        ctx.runs.run.solved.push(powerId);
        ctx.hud.toast(t('toast.stationLights'), 3);
      },
    });
  });

  const unlocked = (): boolean => ctx.runs.run.collected.includes('unlocked:locker');

  return {
    items,
    doors,
    leave(id, at, seed) {
      let gone = false;
      const here = (): boolean => !gone;
      const unread = advanceLore(seed, readIds(), elsewhere());
      const lore = unread ? getLore(unread) : undefined;
      if (lore && lore.shape !== 'bag') addLore(id, lore, at, here);
      else addSupply(id, 'battery', at, 0.1, here);
      return {
        item: items[items.length - 1]!,
        remove: () => {
          gone = true;
        },
      };
    },
    lockOf: (prop) =>
      locker && prop === locker.door
        ? {
            number: lockerKey!.number,
            locked: () => !unlocked(),
            hasKey: () => countItem(ctx.runs.run, 'locker_key') > 0,
            unlock: () => {
              if (!removeItems(ctx.runs.run, 'locker_key', 1)) return false;
              ctx.runs.run.collected.push('unlocked:locker');
              ctx.hud.toast(t('toast.lockerKeyIn'), 3);
              return true;
            },
          }
        : undefined,
    dispose() {
      flaps?.dispose();
      built.root.remove(group);
      for (const d of disposables) d.dispose();
    },
  };
}
