import * as THREE from 'three';
import { TEX_SCALE } from '../world/stationBuilder';
import type { BuiltStation } from '../world/stationBuilder';
import { kitMaterial } from '../world/kitMaterials';
import type { PieceName } from '../world/kitSpec';
import {
  planProps,
  worldPoint,
  type DoorDef,
  type DrawerDef,
  type PropInstance,
  type UseDef,
  type Vec,
} from '../world/props';
import { createParticles, createStream, type ParticleSpec, type Particles } from '../render/propFx';
import { createPsxMaterial } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import { Random, hashString, subSeed } from '../core/prng';
import type { LoopKind } from '../audio/propSounds';
import type { SoundName } from '../audio/synth';
import type { Interactable } from './interaction';
import type { PropLock } from './stationInteractions';
import type { Hud } from '../ui/hud';

/**
 * El mobiliario que se puede tocar: abre puertas y cajones, da agua, echa a andar máquinas… No
 * cambia las reglas del juego: es ambiente, y no se guarda entre estaciones.
 */

type Point = { x: number; y: number; z: number };

export interface PropContext {
  /** Un golpe suelto desde `at`. */
  sound(name: SoundName, at: Point): void;
  /** Algo que queda sonando en `at` hasta `stop`; `null` si aún no se puede oír nada. */
  loop(kind: LoopKind, at: Point): { stop(fade?: number): void } | null;
  hud: Hud;
  /** Sentar al jugador con los ojos en `eyes`, mirando hacia `yaw`. */
  sit(eyes: THREE.Vector3, yaw: number): void;
  /** ¿Sigue sentado el jugador? (levantarse a mitad de algo lo deja sin hacer) */
  seated(): boolean;
  openMap(): void;
  /** Se ha bebido algo de una máquina. */
  drink(): void;
  /** Se ha comido algo. */
  eat(): void;
  /** ¿Hay corriente en la estación? (ver `gen/power.ts`) */
  powered(): boolean;
  /** El billete de la run: sin él no se abren los tornos. */
  hasTicket(): boolean;
  takeTicket(): void;
  /** Las ganas que han dado lo bebido y lo comido. */
  needs: { bladder: boolean; bowel: boolean };
  /** Semilla de la run para esta estación: decide qué se encuentra abierto o en marcha. */
  seed: number;
  /** Pies del jugador. */
  player(): Point | null;
  /** Segundos de run (para los relojes). */
  elapsed(): number;
  stationName: string;
  /** La cerradura de esa puerta, si la tiene. */
  lockOf?(id: string): PropLock | undefined;
}

export interface PropInteractions {
  items: Interactable[];
  /** ¿Está abierta esa puerta o ese cajón? */
  isOpen(id: string): boolean;
  update(dt: number): void;
  dispose(): void;
}

/** Cuánto tarda (s) una puerta o un cajón de mueble. */
const SWING_TIME = 0.4;
/** A qué distancia (m) se empieza a oír lo que suena solo, y cuántas cosas a la vez. */
const HUM_RANGE = 9;
const WATER_RANGE = 16;
const MOTOR_RANGE = 28;
const VOICES = 5;
const HUM_PIECES: Partial<Record<PieceName, { kind: LoopKind; at: Vec }>> = {
  fridge: { kind: 'hum', at: [0, 0.4, 0.3] },
  vending: { kind: 'hum', at: [0, 0.5, 0.5] },
  wall_clock: { kind: 'tick', at: [0, 2.06, 0.08] },
};
/** La hora a la que empieza la run, en minutos desde medianoche (23:40). */
const START_MINUTES = 23 * 60 + 40;
const NO_POWER = 'No hay corriente';
/** Cuántas máquinas de bebidas dan además algo de comer, y cuántas neveras guardan un bocadillo. */
const SNACK_CHANCE = { vending: 0.35, fridge: 0.45 } as const;
const URINE = 0xc8b050;

const WATER = 0x9ab8c4;
/** En las profundidades el agua sale con óxido. */
const RUSTY = 0x8a5a3c;

const LOOK: Partial<Record<PieceName, readonly string[]>> = {
  counter_ledger: [
    'La última anotación se corta a media palabra',
    'Columnas de objetos perdidos. Nadie vino a por ninguno',
  ],
  counter_papers: [
    'Periódicos de fechas distintas, todos con la misma portada',
    'El titular habla de un tren que no llegó',
  ],
  counter_scale: ['La aguja marca once kilos. El plato está vacío'],
  counter_jars: ['Caramelos pegados unos a otros', 'Botones, monedas viejas y un diente'],
  counter_cups: ['El café se secó hace mucho. Una taza aún está tibia'],
  hazard_sign: ['PELIGRO DE MUERTE · ALTA TENSIÓN'],
};

const RUMMAGE: Partial<Record<PieceName, readonly string[]>> = {
  bin: [
    'Billetes rotos y un vaso aplastado',
    'Un periódico mojado, nada más',
    'Algo blando. Mejor no',
    'Un guante de niño',
  ],
  shelf: ['Cajas de formularios en blanco', 'Bombillas fundidas y cinta aislante', 'Polvo. Mucho'],
  luggage_pile: [
    'Las maletas pesan y están cerradas con llave',
    'Una etiqueta con tu letra. No recuerdas haberla escrito',
    'Ropa doblada que huele a humedad',
  ],
  toolbench: ['Llaves fijas, una lima y limaduras', 'Falta justo la herramienta del panel'],
  gasmask_rack: [
    'Los filtros caducaron hace décadas',
    'Una de las máscaras está empañada por dentro',
  ],
  mop_cart: ['El agua del cubo está negra'],
  coat_hooks: ['En un bolsillo hay un billete usado', 'El abrigo aún conserva calor'],
  magazine_rack: [
    'Una revista de crucigramas, todos resueltos con la misma palabra',
    'Publicidad de un viaje que ya no existe',
    'Las páginas están pegadas por la humedad',
  ],
  table: ['Migas, cercos de vasos y un solitario a medias'],
  table_chairs: [
    'Alguien dejó la comida a medias',
    'Una silla está apartada, como si se acabaran de levantar',
  ],
};

const NOTICES = [
  '«Último servicio: 00:12. No se admiten reclamaciones.»',
  '«Se ruega no dormir en los andenes.»',
  '«Turno de noche: revisar las puertas. TODAS las puertas.»',
  '«Objetos abandonados serán retirados. Personas, también.»',
  '«Si oye su nombre por megafonía, no acuda.»',
];

const POSTERS = [
  '«Llegue a casa antes. Viaje en metro.»',
  '«Ahora más cerca de usted: nueva línea.»',
  '«Refresque su noche.» La cara del anuncio está arañada',
  '«Cuide su equipaje y a sus acompañantes.»',
];

/** Cada pieza móvil (puerta o cajón) con su estado. */
interface Moving {
  part: THREE.Group;
  open: boolean;
  amount: number;
  pose(amount: number): void;
}

export function createPropInteractions(built: BuiltStation, ctx: PropContext): PropInteractions {
  const station = built.station;
  const group = new THREE.Group();
  group.name = 'props';
  built.root.add(group);
  const items: Interactable[] = [];
  const disposables: { dispose(): void }[] = [];
  const loops = new Set<{ stop(fade?: number): void }>();
  const movers: Moving[] = [];
  const effects: { update(dt: number): void }[] = [];
  /** Cosas que pasan dentro de un rato. */
  let timers: { left: number; run(): void }[] = [];
  const later = (seconds: number, run: () => void): void => {
    timers.push({ left: seconds, run });
  };
  const loop = (kind: LoopKind, at: Point): { stop(fade?: number): void } => {
    const handle = ctx.loop(kind, at);
    if (!handle) return { stop: () => undefined };
    loops.add(handle);
    return {
      stop: (fade) => {
        loops.delete(handle);
        handle.stop(fade);
      },
    };
  };
  const water = station.level >= 4 ? RUSTY : WATER;
  const seed = hashString(station.id);
  const pick = (list: readonly string[], id: string, turn: number): string =>
    list[(hashString(id) + seed + turn) % list.length]!;

  // Las geometrías de las piezas móviles, con las UV en metros como las fijas
  const shapes = new Map<PieceName, { slot: string; geometry: THREE.BufferGeometry }[]>();
  const shapeOf = (piece: PieceName): { slot: string; geometry: THREE.BufferGeometry }[] => {
    let shape = shapes.get(piece);
    if (!shape) {
      shape = (built.kit.get(piece) ?? []).map(({ slot, geometry }) => {
        const g = geometry.clone();
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, uv.getX(i) / TEX_SCALE, uv.getY(i) / TEX_SCALE);
        disposables.push(g);
        return { slot, geometry: g };
      });
      shapes.set(piece, shape);
    }
    return shape;
  };

  const effect = <T extends { object: THREE.Object3D; update(dt: number): void; dispose(): void }>(
    fx: T,
  ): T => {
    group.add(fx.object);
    effects.push(fx);
    disposables.push(fx);
    return fx;
  };
  const particles = (at: Point, spec: ParticleSpec, id: string): Particles =>
    effect(createParticles(at, spec, hashString(id)));
  /** Suelta partículas un rato. */
  const burstOf = (p: Particles, seconds: number): void => {
    p.on = true;
    later(seconds, () => (p.on = false));
  };
  const solid = (geometry: THREE.BufferGeometry, color: number, glow = 0.15): THREE.Mesh => {
    const material = createPsxMaterial({ color, emissive: color, emissiveIntensity: glow });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    group.add(mesh);
    disposables.push(geometry, material);
    return mesh;
  };
  const vec = (p: Point): THREE.Vector3 => new THREE.Vector3(p.x, p.y, p.z);

  const add = (
    inst: PropInstance,
    item: Omit<Interactable, 'id' | 'position' | 'ambient'>,
  ): void => {
    items.push({
      id: inst.id,
      position: vec(inst.aim),
      ambient: true,
      tolerance: (inst.def as UseDef).tolerance,
      ...item,
    });
  };

  const opened = new Set<string>();

  /** Lo que suena mientras está encendido; solo lo que está cerca llega a sonar (`listen`). */
  interface Source {
    kind: LoopKind;
    at: Point;
    range: number;
    on: boolean;
    /** Calla mientras la estación está sin corriente. */
    mains: boolean;
  }
  const sources: Source[] = [];
  let nextListen = 0;
  const source = (kind: LoopKind, at: Point, range: number, on: boolean, mains = false): Source => {
    const s = { kind, at, range, on, mains };
    sources.push(s);
    return s;
  };
  const sounding = new Map<Source, { stop(fade?: number): void }>();

  // ------------------------------------------------------------------ puertas y cajones

  const addMover = (inst: PropInstance, def: DoorDef | DrawerDef): void => {
    const p = inst.placement;
    const part = new THREE.Group();
    for (const { slot, geometry } of shapeOf(def.piece))
      part.add(new THREE.Mesh(geometry, kitMaterial(slot, station.style, station.level)));
    let pose: (amount: number) => void;
    if (def.kind === 'door') {
      const hinge = worldPoint(p, def.hinge);
      part.position.set(hinge.x, hinge.y, hinge.z);
      part.scale.x = (def.mirror ? -1 : 1) * (p.sx ?? 1);
      const turn = (def.mirror ? 1 : -1) * def.angle;
      pose = (amount) => (part.rotation.y = p.yaw + turn * amount);
    } else {
      const home = worldPoint(p, def.at);
      part.scale.x = p.sx ?? 1;
      part.rotation.y = p.yaw;
      pose = (amount) =>
        part.position.set(
          home.x + Math.sin(p.yaw) * def.slide * amount,
          home.y,
          home.z + Math.cos(p.yaw) * def.slide * amount,
        );
    }
    group.add(part);
    // Luz horneada como la del mueble, con la pieza a medio abrir: así ninguna de sus dos caras
    // queda negra por haberse calculado metida dentro
    pose(0.7);
    built.bakeObject(part);
    pose(0);
    part.traverse((o) => {
      if (o instanceof THREE.Mesh) disposables.push(o.geometry as THREE.BufferGeometry);
    });
    const mover: Moving = { part, open: false, amount: 0, pose };
    movers.push(mover);

    const lock = ctx.lockOf?.(inst.id);
    // La taquilla de la llave lleva su número en una chapa
    if (lock) part.add(numberPlate(lock.number, Math.sign(part.scale.x)));

    if (inst.on && !lock?.locked()) {
      mover.open = true;
      mover.amount = 1;
      pose(1);
      opened.add(inst.id);
    }

    const toggle = (): void => {
      if (!mover.open && lock?.locked() && !lock.unlock())
        return ctx.hud.toast(`Cerrada con llave. En la chapa pone ${lock.number}`);
      mover.open = !mover.open;
      if (mover.open) opened.add(inst.id);
      else opened.delete(inst.id);
      const at = inst.aim;
      if (def.kind === 'drawer') {
        ctx.sound(def.piece === 'register_drawer' && mover.open ? 'register' : 'drawer-slide', at);
        return;
      }
      if (def.sound === 'fridge') ctx.sound(mover.open ? 'fridge-open' : 'fridge-close', at);
      else if (def.sound === 'stall') ctx.sound('stall-door', at);
      else ctx.sound(mover.open ? 'metal-door' : 'metal-door-close', at);
    };
    add(inst, {
      prompt: () =>
        `${mover.open ? 'Cerrar' : 'Abrir'} ${def.label}${lock ? ` ${lock.number}` : ''}`,
      state: () => (lock?.locked() && !lock.hasKey() ? 'locked' : 'ready'),
      use: toggle,
    });
  };

  /** Una chapa de latón con un número, en la cara de una puertecilla de taquilla. */
  const numberPlate = (n: number, side: number): THREE.Mesh => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 20;
    const ink = canvas.getContext('2d')!;
    ink.fillStyle = '#b89a48';
    ink.fillRect(0, 0, 32, 20);
    ink.strokeStyle = '#4a3a18';
    ink.strokeRect(1.5, 1.5, 29, 17);
    ink.fillStyle = '#20180a';
    ink.font = 'bold 14px monospace';
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.fillText(String(n), 16, 11);
    const map = psxTexture(new THREE.CanvasTexture(canvas), { crisp: true });
    const geometry = new THREE.PlaneGeometry(0.13, 0.08);
    const material = createPsxMaterial({
      map,
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: 0.35,
    });
    const plate = new THREE.Mesh(geometry, material);
    plate.position.set(0.15, 0.14, 0.026);
    plate.scale.x = side || 1;
    disposables.push(material, map);
    return plate;
  };

  // ------------------------------------------------------------------ usos

  const addUse = (inst: PropInstance, def: UseDef): void => {
    const p = inst.placement;
    const at = worldPoint(p, def.at ?? def.aim);
    const forward = [Math.sin(p.yaw), Math.cos(p.yaw)] as const;
    /** Altura en la pieza, en la estación. */
    const height = (y: number): number => p.y + y * (p.sy ?? 1);
    let turn = 0;
    const simple = (use: () => void, prompt: () => string = () => def.prompt): void =>
      add(inst, {
        prompt,
        state: () => 'ready',
        use,
        enabled: inst.behind ? () => opened.has(inst.behind!) : undefined,
      });
    const say = (text: string, seconds = 3.5): void => ctx.hud.toast(text, seconds);
    /** Avisa y devuelve `true` si la estación está sin corriente. */
    const dead = (): boolean => {
      if (ctx.powered()) return false;
      say(NO_POWER, 2.5);
      return true;
    };
    /** Esta máquina (o nevera) en concreto, ¿tiene algo de comer? */
    const hasSnack = (chance: number): boolean =>
      new Random(subSeed(ctx.seed, `snack:${inst.id}`)).chance(chance);
    /** Ocupado mientras dura lo que está haciendo. */
    let busy = false;
    const work = (seconds: number, start: () => void, end: () => void): void => {
      if (busy) return;
      busy = true;
      start();
      later(seconds, () => {
        busy = false;
        end();
      });
    };

    switch (def.use) {
      case 'tap':
      case 'shower': {
        const shower = def.use === 'shower';
        const to = shower ? height(0.09) : at.y - (p.piece === 'sink' ? 0.18 : 0.2);
        const stream = shower ? null : effect(createStream(at, to, water));
        const drops = particles(
          shower ? at : { x: at.x, y: to + 0.02, z: at.z },
          shower
            ? {
                count: 130,
                color: water,
                size: 0.016,
                life: 0.75,
                velocity: [0, -0.9, 0],
                spread: [0.32, 0.2, 0.32],
                gravity: -7,
                mouth: 0.06,
                floor: to,
              }
            : {
                count: 14,
                color: water,
                size: 0.012,
                life: 0.22,
                velocity: [0, 0.35, 0],
                spread: [0.35, 0.2, 0.35],
                gravity: -5,
                floor: to,
              },
          inst.id,
        );
        const flowing = source(
          shower ? 'shower' : 'tap',
          { x: at.x, y: to + 0.2, z: at.z },
          WATER_RANGE,
          inst.on === true,
        );
        const flow = (): void => {
          drops.on = flowing.on;
          if (stream) stream.object.visible = flowing.on;
          nextListen = 0;
        };
        flow();
        simple(
          () => {
            ctx.sound('pipe-turn', at);
            flowing.on = !flowing.on;
            if (flowing.on && water === RUSTY && turn++ === 0)
              say('El agua sale marrón, con óxido');
            flow();
          },
          () => (flowing.on ? (shower ? 'Cerrar la ducha' : 'Cerrar el grifo') : def.prompt),
        );
        break;
      }
      case 'urinal': {
        const drops = particles(
          at,
          {
            count: 70,
            color: water,
            size: 0.014,
            life: 0.55,
            velocity: [0, -0.4, 0],
            spread: [0.04, 0.1, 0.04],
            gravity: -4,
            mouth: 0.11,
            floor: height(0.52),
          },
          inst.id,
        );
        const pee = particles(
          worldPoint(p, [0, 1.0, 0.45]),
          {
            count: 40,
            color: URINE,
            size: 0.01,
            life: 0.45,
            velocity: [-forward[0] * 0.7, -0.2, -forward[1] * 0.7],
            spread: [0.06, 0.06, 0.06],
            gravity: -5,
            floor: height(0.55),
          },
          `${inst.id}:pee`,
        );
        const flush = (): void => {
          ctx.sound('urinal-flush', at);
          burstOf(drops, 2);
        };
        simple(
          () => {
            if (busy) return;
            if (!ctx.needs.bladder) return work(2.6, flush, () => undefined);
            const stream = loop('tap', at);
            work(
              4,
              () => (pee.on = true),
              () => {
                pee.on = false;
                stream.stop(0.4);
                ctx.needs.bladder = false;
                say('Te sientes aliviado', 2.5);
                flush();
              },
            );
          },
          () => (ctx.needs.bladder ? 'Orinar' : def.prompt),
        );
        break;
      }
      case 'flush': {
        const seat = worldPoint(p, [0, 0.95, 0.45]);
        simple(
          () => {
            if (busy) return;
            const flush = (): void => ctx.sound('flush', at);
            if (ctx.needs.bowel) {
              ctx.sound('sit-down', seat);
              ctx.sit(vec(seat), p.yaw + Math.PI);
              work(
                7,
                () => undefined,
                () => {
                  // Quien se levanta antes de acabar se queda con las ganas
                  if (!ctx.seated()) return say('Te has levantado sin terminar', 2.5);
                  ctx.needs.bowel = false;
                  ctx.needs.bladder = false;
                  say('Te sientes aliviado', 2.5);
                  flush();
                },
              );
              return;
            }
            if (ctx.needs.bladder) {
              const stream = loop('tap', at);
              work(
                4,
                () => undefined,
                () => {
                  stream.stop(0.4);
                  ctx.needs.bladder = false;
                  say('Te sientes aliviado', 2.5);
                  flush();
                },
              );
              return;
            }
            work(6, flush, () => undefined);
          },
          () => (ctx.needs.bowel ? 'Sentarte' : ctx.needs.bladder ? 'Orinar' : def.prompt),
        );
        break;
      }
      case 'dryer': {
        const air = particles(
          at,
          {
            count: 30,
            color: 0xd8e0e4,
            size: 0.01,
            life: 0.3,
            velocity: [0, -1.4, 0],
            spread: [0.35, 0.3, 0.35],
            gravity: 0,
            opacity: 0.35,
          },
          inst.id,
        );
        simple(() => {
          if (busy || dead()) return;
          const sound = loop('dryer', at);
          work(
            6,
            () => (air.on = true),
            () => {
              air.on = false;
              sound.stop(0.6);
            },
          );
        });
        break;
      }
      case 'coffee': {
        const streams = [-0.12, 0.12].map((dx) =>
          effect(
            createStream(worldPoint(p, [dx, def.at![1], def.at![2]]), height(0.95), 0x3a2012, 0.01),
          ),
        );
        const steam = particles(
          worldPoint(p, [0, 1.02, 0.52]),
          {
            count: 24,
            color: 0xc8ccd0,
            size: 0.03,
            life: 1.2,
            velocity: [0, 0.22, 0],
            spread: [0.08, 0.05, 0.08],
            gravity: 0.05,
            mouth: 0.12,
            opacity: 0.16,
            grow: 2,
          },
          inst.id,
        );
        const cup = solid(new THREE.CylinderGeometry(0.036, 0.028, 0.08, 8), 0xe0d8c4, 0.25);
        const spout = worldPoint(p, [0, 0.99, def.at![2]]);
        cup.position.set(spout.x, spout.y, spout.z);
        cup.visible = inst.on === true;
        const pour = (): void => {
          if (busy || dead()) return;
          ctx.sound('coin', at);
          cup.visible = true;
          const sound = loop('coffee', at);
          work(
            6,
            () => {
              later(1, () => {
                for (const s of streams) s.object.visible = true;
                steam.on = true;
              });
              later(4.6, () => {
                for (const s of streams) s.object.visible = false;
              });
            },
            () => {
              sound.stop(0.3);
              steam.on = false;
              say(
                pick(['El café sale tibio y muy negro', 'Huele a café quemado'], inst.id, turn++),
              );
            },
          );
        };
        simple(
          () => {
            if (busy) return;
            if (!cup.visible) return pour();
            cup.visible = false;
            ctx.sound('drink', spout);
            ctx.drink();
          },
          () => (cup.visible && !busy ? 'Beber el café' : def.prompt),
        );
        break;
      }
      case 'kettle': {
        const steam = particles(
          at,
          {
            count: 40,
            color: 0xd0d4d8,
            size: 0.028,
            life: 1.4,
            velocity: [0, 0.4, 0],
            spread: [0.07, 0.08, 0.07],
            gravity: 0.08,
            opacity: 0.2,
            grow: 2.5,
          },
          inst.id,
        );
        simple(() => {
          if (busy || dead()) return;
          const sound = loop('kettle', at);
          work(
            11,
            () => later(4, () => (steam.on = true)),
            () => {
              sound.stop(1.2);
              steam.on = false;
            },
          );
        });
        break;
      }
      case 'vend': {
        const can = solid(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 8), 0xb03028);
        const tray = worldPoint(p, def.at!);
        can.position.set(tray.x, tray.y, tray.z);
        can.rotation.set(0, p.yaw, Math.PI / 2);
        can.visible = inst.on === true;
        const bar = solid(new THREE.BoxGeometry(0.13, 0.025, 0.05), 0x6a3a8a, 0.3);
        const beside = worldPoint(p, [def.at![0] - 0.17, def.at![1] - 0.025, def.at![2]]);
        bar.position.set(beside.x, beside.y, beside.z);
        bar.rotation.y = p.yaw + 0.25;
        bar.visible = false;
        // La máquina que da comida la suelta una sola vez, junto con la primera lata
        let snack = hasSnack(SNACK_CHANCE.vending);
        simple(
          () => {
            if (busy) return;
            if (can.visible) {
              can.visible = false;
              ctx.sound('drink', tray);
              ctx.drink();
              return;
            }
            if (bar.visible) {
              bar.visible = false;
              ctx.sound('paper', beside);
              ctx.eat();
              return;
            }
            if (dead()) return;
            work(
              2.2,
              () => {
                ctx.sound('coin', at);
                ctx.sound('vend', tray);
              },
              () => {
                can.visible = true;
                if (snack) bar.visible = true;
                snack = false;
              },
            );
          },
          () => (can.visible ? 'Beber la lata' : bar.visible ? 'Comer la chocolatina' : def.prompt),
        );
        break;
      }
      case 'snack': {
        if (!hasSnack(SNACK_CHANCE.fridge)) break;
        const bread = solid(new THREE.BoxGeometry(0.12, 0.055, 0.12), 0xc8a060, 0.3);
        const filling = solid(new THREE.BoxGeometry(0.13, 0.012, 0.13), 0x7a8a40, 0.3);
        const spot = worldPoint(p, [0.02, 0.834, 0.42]);
        for (const mesh of [bread, filling]) {
          mesh.position.set(spot.x, spot.y, spot.z);
          mesh.rotation.y = p.yaw + Math.PI / 4;
        }
        add(inst, {
          prompt: () => def.prompt,
          state: () => 'ready',
          enabled: () => bread.visible && opened.has(inst.behind!),
          use: () => {
            bread.visible = filling.visible = false;
            ctx.sound('paper', spot);
            ctx.eat();
          },
        });
        break;
      }
      case 'ticket': {
        const ticket = solid(new THREE.BoxGeometry(0.07, 0.008, 0.11), 0xd8c890, 0.3);
        ticket.rotation.y = p.yaw;
        ticket.visible = false;
        let out = 0;
        // Un billete olvidado en la bandeja solo está si ya se tiene el propio
        const forgotten = inst.on === true && ctx.hasTicket();
        const place = (): void => {
          ticket.position.set(at.x + forward[0] * 0.06 * out, at.y, at.z + forward[1] * 0.06 * out);
        };
        if (forgotten) {
          out = 1;
          place();
          ticket.visible = true;
        }
        effects.push({
          update(dt) {
            if (!ticket.visible || out >= 1) return;
            out = Math.min(1, out + dt * 1.4);
            place();
          },
        });
        simple(
          () => {
            if (busy) return;
            if (ticket.visible) {
              ticket.visible = false;
              ctx.sound('paper', at);
              if (ctx.hasTicket())
                say(`Billete sencillo · ${ctx.stationName} · validez: esta noche`);
              else ctx.takeTicket();
              return;
            }
            if (dead()) return;
            work(
              2.2,
              () => {
                ctx.sound('beeps', at);
                ctx.sound('printer', at);
              },
              () => {
                out = 0;
                place();
                ticket.visible = true;
              },
            );
          },
          () => (ticket.visible ? 'Coger el billete' : def.prompt),
        );
        break;
      }
      case 'extinguisher': {
        const cloud = particles(
          at,
          {
            count: 170,
            color: 0xe8ecee,
            size: 0.022,
            life: 0.9,
            velocity: [forward[0] * 1.7, -0.25, forward[1] * 1.7],
            spread: [0.45, 0.4, 0.45],
            gravity: -0.7,
            opacity: 0.3,
            grow: 2.2,
          },
          inst.id,
        );
        simple(() => {
          if (turn >= 3) return say('Ya no queda presión');
          work(
            1.5,
            () => {
              turn++;
              ctx.sound('extinguisher', at);
              burstOf(cloud, 1.1);
            },
            () => undefined,
          );
        });
        break;
      }
      case 'valve': {
        const steam = particles(
          at,
          {
            count: 130,
            color: 0xc8d0d4,
            size: 0.022,
            life: 0.8,
            velocity: [forward[0] * 0.9, 0.35, forward[1] * 0.9],
            spread: [0.25, 0.25, 0.25],
            gravity: 0.2,
            opacity: 0.18,
            grow: 2.5,
          },
          inst.id,
        );
        simple(() =>
          work(
            3.4,
            () => {
              ctx.sound('valve-rush', at);
              later(0.5, () => burstOf(steam, 2));
            },
            () => undefined,
          ),
        );
        break;
      }
      case 'motor': {
        const kind: LoopKind =
          p.piece === 'generator'
            ? 'generator'
            : p.piece === 'pump'
              ? 'pump'
              : p.piece === 'fan_unit'
                ? 'fan'
                : 'winch';
        // Piloto: rojo parado, verde en marcha
        const lamp = solid(new THREE.BoxGeometry(0.05, 0.05, 0.03), 0xff3030, 0.9);
        const l = worldPoint(p, [def.aim[0] + 0.14, def.aim[1] + 0.06, def.aim[2]]);
        lamp.position.set(l.x, l.y, l.z);
        lamp.rotation.y = p.yaw;
        const material = lamp.material as THREE.MeshLambertMaterial;
        // Las aspas en movimiento se ven como una mancha que gira
        let blur: THREE.Group | null = null;
        if (p.piece === 'fan_unit') {
          blur = new THREE.Group();
          const c = worldPoint(p, [0, 0.96, 0.765]);
          blur.position.set(c.x, c.y, c.z);
          blur.rotation.y = p.yaw;
          const spin = new THREE.Group();
          blur.add(spin);
          const geo = new THREE.BoxGeometry(1.08, 0.17, 0.004);
          const mat = createPsxMaterial({
            color: 0x5a5048,
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
          });
          disposables.push(geo, mat);
          for (let k = 0; k < 3; k++) {
            const blade = new THREE.Mesh(geo, mat);
            blade.rotation.z = (k * Math.PI) / 3;
            spin.add(blade);
          }
          blur.visible = false;
          group.add(blur);
          effects.push({
            update(dt) {
              if (blur!.visible) spin.rotation.z += dt * 17;
            },
          });
        }
        const engine = source(kind, at, MOTOR_RANGE, inst.on === true && ctx.powered(), true);
        const show = (): void => {
          const color = engine.on ? 0x40ff70 : 0xff3030;
          material.color.setHex(color);
          material.emissive.setHex(color);
          if (blur) blur.visible = engine.on;
          nextListen = 0;
        };
        show();
        simple(
          () => {
            if (!ctx.powered()) {
              ctx.sound('breaker', at);
              return say(
                kind === 'generator'
                  ? 'No arranca. Falta el cuadro de arranque de la pared'
                  : NO_POWER,
              );
            }
            engine.on = !engine.on;
            ctx.sound(engine.on ? 'lever' : 'motor-stop', at);
            show();
          },
          () => (engine.on ? 'Parar' : def.prompt),
        );
        break;
      }
      case 'console': {
        const lamps = [-0.3, -0.1, 0.1, 0.3].map((dx) => {
          const lamp = solid(new THREE.BoxGeometry(0.05, 0.03, 0.03), 0xffb030, 0.9);
          const l = worldPoint(p, [dx, 1.42, 0.3]);
          lamp.position.set(l.x, l.y, l.z);
          lamp.rotation.y = p.yaw;
          lamp.visible = inst.on === true;
          return lamp;
        });
        simple(() => {
          if (dead()) return;
          ctx.sound('console', at);
          lamps.forEach((lamp, i) => {
            lamp.visible = false;
            later(0.15 + ((i * 7 + turn) % 4) * 0.22, () => (lamp.visible = true));
            later(2.5, () => (lamp.visible = false));
          });
          turn++;
        });
        break;
      }
      case 'relays':
        simple(() => {
          if (dead()) return;
          work(
            2.8,
            () => ctx.sound('relays', at),
            () => undefined,
          );
        });
        break;
      case 'breakers':
      case 'highvoltage': {
        const sparks = particles(
          at,
          {
            count: 30,
            color: 0xffe890,
            size: 0.012,
            life: 0.35,
            velocity: [forward[0] * 0.6, 0.4, forward[1] * 0.6],
            spread: [0.9, 0.9, 0.9],
            gravity: -6,
          },
          inst.id,
        );
        const shock = def.use === 'highvoltage';
        simple(() => {
          if (dead()) return;
          const zap = shock || turn % 3 === 2;
          turn++;
          ctx.sound(zap ? 'zap' : 'breaker', at);
          if (!zap) return say('Ese circuito está muerto', 2);
          burstOf(sparks, 0.25);
          say(shock ? 'Te da un calambrazo y retiras la mano' : 'Salta un chispazo');
        });
        break;
      }
      case 'phone':
        simple(() =>
          work(
            4.6,
            () => ctx.sound('phone-dial', at),
            () => say('No hay línea'),
          ),
        );
        break;
      case 'intercom':
        simple(() =>
          work(
            4,
            () => ctx.sound('intercom', at),
            () => say('Nadie contesta. Al otro lado, alguien respira'),
          ),
        );
        break;
      case 'clock':
        simple(() => {
          const minutes = (START_MINUTES + Math.floor(ctx.elapsed() / 60)) % (24 * 60);
          const two = (v: number): string => String(v).padStart(2, '0');
          say(`El reloj marca las ${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`);
        });
        break;
      case 'notice':
        simple(() => {
          ctx.sound('paper', at);
          say(pick(NOTICES, inst.id, turn++), 5);
        });
        break;
      case 'poster':
        simple(() => say(pick(POSTERS, inst.id, p.variant ?? 0), 4));
        break;
      case 'map':
        simple(() => {
          ctx.sound('paper', at);
          ctx.openMap();
        });
        break;
      case 'knock':
        simple(() => {
          ctx.sound('knock-wood', at);
          say(
            pick(['Suena a hueco', 'Está llena hasta arriba', 'Dentro algo se mueve'], inst.id, 0),
          );
        });
        break;
      case 'look':
      case 'rummage': {
        const lines = (def.use === 'look' ? LOOK : RUMMAGE)[p.piece] ?? ['No hay nada útil'];
        simple(() =>
          work(
            def.use === 'look' ? 0.3 : 1.4,
            () => {
              ctx.sound(def.use === 'look' ? 'paper' : 'rummage', at);
              if (def.use === 'look') say(pick(lines, inst.id, turn++));
            },
            () => {
              if (def.use === 'rummage') say(pick(lines, inst.id, turn++));
            },
          ),
        );
        break;
      }
      case 'sit':
        simple(() => {
          ctx.sound('sit-down', at);
          ctx.sit(vec(at), p.yaw + Math.PI);
        });
        break;
    }
  };

  const busyPoints = built.geometry.services;
  for (const inst of planProps(built.geometry.pieces, busyPoints, ctx.seed)) {
    if (inst.def.kind === 'use') addUse(inst, inst.def);
    else addMover(inst, inst.def);
  }

  // ------------------------------------------------------------------ zumbidos cercanos

  for (const p of built.geometry.pieces) {
    const hum = HUM_PIECES[p.piece];
    // Los relojes van a pilas
    if (hum) source(hum.kind, worldPoint(p, hum.at), HUM_RANGE, true, hum.kind !== 'tick');
  }
  const listen = (): void => {
    const ear = ctx.player();
    const near = ear
      ? sources
          .filter((s) => s.on && (!s.mains || ctx.powered()))
          .map((s) => ({
            s,
            d: Math.hypot(s.at.x - ear.x, s.at.y - ear.y - 1.5, s.at.z - ear.z),
          }))
          .filter((h) => h.d < h.s.range + (sounding.has(h.s) ? 2 : 0))
          // Manda lo que más se oye: la distancia en proporción al alcance de cada cosa
          .sort((a, b) => a.d / a.s.range - b.d / b.s.range)
          .slice(0, VOICES)
      : [];
    const wanted = new Set(near.map((h) => h.s));
    for (const [s, handle] of sounding)
      if (!wanted.has(s)) {
        loops.delete(handle);
        handle.stop(0.6);
        sounding.delete(s);
      }
    for (const s of wanted) {
      if (sounding.has(s)) continue;
      const handle = ctx.loop(s.kind, s.at);
      if (!handle) continue;
      loops.add(handle);
      sounding.set(s, handle);
    }
  };

  return {
    items,
    isOpen: (id) => opened.has(id),
    update(dt) {
      for (const m of movers) {
        const goal = m.open ? 1 : 0;
        if (m.amount === goal) continue;
        const step = dt / SWING_TIME;
        m.amount = m.open ? Math.min(1, m.amount + step) : Math.max(0, m.amount - step);
        m.pose(m.amount * m.amount * (3 - 2 * m.amount));
      }
      for (const fx of effects) fx.update(dt);
      // Los que vencen pueden apuntar otros nuevos
      const due = timers;
      timers = [];
      for (const t of due) {
        t.left -= dt;
        if (t.left > 0) timers.push(t);
        else t.run();
      }
      nextListen -= dt;
      if (nextListen <= 0) {
        nextListen = 0.5;
        listen();
      }
    },
    dispose() {
      for (const handle of loops) handle.stop(0.1);
      loops.clear();
      sounding.clear();
      timers = [];
      built.root.remove(group);
      for (const d of disposables) d.dispose();
    },
  };
}
