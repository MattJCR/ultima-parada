import { Random, subSeed } from '../core/prng';
import type { TextKey } from '../i18n';
import type { PieceName, Placement } from './kitSpec';

/**
 * Qué se puede hacer con cada mueble: puertas y cajones que se abren, grifos, máquinas, motores,
 * asientos… Puro (sin Three.js): los puntos van en coordenadas locales de la pieza (x a lo ancho,
 * y arriba, z hacia delante) y `planProps` los pasa a las de la estación. Los efectos y los sonidos
 * los pone `systems/propInteractions.ts`.
 */

export type Vec = readonly [number, number, number];

export type DoorSound = 'metal' | 'fridge' | 'stall';

/** Una puerta que gira sobre su bisagra. */
export interface DoorDef {
  kind: 'door';
  /** Pieza del kit: origen en la bisagra, hacia +x. */
  piece: PieceName;
  hinge: Vec;
  /** La bisagra está a la derecha: la pieza se refleja. */
  mirror?: boolean;
  /** Cuánto se abre (rad); el signo lo pone `mirror`. */
  angle: number;
  /** Donde se apunta con la puerta cerrada. */
  aim: Vec;
  /** Clave del catálogo del nombre con artículo: «la taquilla», «la nevera»… */
  label: TextKey;
  sound: DoorSound;
  /** Hueco libre detrás de la puerta donde alguien pudo guardar algo (en la pieza). */
  stash?: Vec;
}

/** Un cajón que sale en línea recta. */
export interface DrawerDef {
  kind: 'drawer';
  piece: PieceName;
  at: Vec;
  /** Metros en z local (negativo: hacia atrás). */
  slide: number;
  aim: Vec;
  label: TextKey;
}

export type UseKind =
  | 'tap'
  | 'shower'
  | 'flush'
  | 'urinal'
  | 'snack'
  | 'dryer'
  | 'coffee'
  | 'kettle'
  | 'vend'
  | 'ticket'
  | 'rummage'
  | 'look'
  | 'notice'
  | 'poster'
  | 'map'
  | 'sit'
  | 'motor'
  | 'valve'
  | 'phone'
  | 'intercom'
  | 'clock'
  | 'extinguisher'
  | 'relays'
  | 'console'
  | 'breakers'
  | 'highvoltage'
  | 'knock';

export interface UseDef {
  kind: 'use';
  use: UseKind;
  aim: Vec;
  /** Clave del catálogo de lo que se lee al apuntarlo («Abrir el grifo»). */
  prompt: TextKey;
  /** De dónde sale el efecto (chorro, humo, luz) o dónde se sienta uno. */
  at?: Vec;
  /** Solo con la puerta nº `behind` de la misma pieza abierta. */
  behind?: number;
  /** Margen (m) para apuntar a través del propio colisor del mueble. */
  tolerance?: number;
}

export type PropDef = DoorDef | DrawerDef | UseDef;

const use = (
  u: UseKind,
  aim: Vec,
  prompt: TextKey,
  extra: Partial<Omit<UseDef, 'kind' | 'use' | 'aim' | 'prompt'>> = {},
): UseDef => ({ kind: 'use', use: u, aim, prompt, ...extra });

const sit = (x: number, y: number, z: number): UseDef =>
  use('sit', [x, 0.55, z], 'prop.prompt.sentarse', { at: [x, y, z] });

const rummage = (aim: Vec, prompt: TextKey): UseDef => use('rummage', aim, prompt);

/** Las ocho taquillas de un bloque: cuatro columnas, dos alturas. */
const LOCKERS: DoorDef[] = [1.42, 0.52].flatMap((y) =>
  [0, 1, 2, 3].map((i): DoorDef => {
    const x = -0.5625 + i * 0.375;
    return {
      kind: 'door',
      piece: 'locker_small_door',
      hinge: [x - 0.17, y, 0.462],
      angle: 1.9,
      aim: [x + 0.08, y, 0.49],
      label: 'prop.label.la_taquilla',
      sound: 'metal',
      // Las dos taquillas vacías del bloque (ver `locker_bank` en el kit)
      ...(y > 1 && i === 3 ? { stash: [x, 0.992, 0.3] as Vec } : {}),
      ...(y < 1 && i === 1 ? { stash: [x, 0.092, 0.3] as Vec } : {}),
    };
  }),
);

const drawer = (y: number): DrawerDef => ({
  kind: 'drawer',
  piece: 'desk_drawer',
  at: [0.52, y, 0.752],
  slide: 0.36,
  aim: [0.52, y, 0.77],
  label: 'prop.label.el_cajon',
});

const kitchenDoor = (x: number): DoorDef => ({
  kind: 'door',
  piece: 'kitchen_door',
  hinge: [x, 0, 0.605],
  angle: 1.8,
  aim: [x + 0.4, 0.55, 0.63],
  label: 'prop.label.el_armario',
  sound: 'metal',
});

const cabinetDoor = (side: -1 | 1): DoorDef => ({
  kind: 'door',
  piece: 'cabinet_door',
  hinge: [side * 0.448, 0, 0.475],
  mirror: side > 0,
  angle: 2,
  aim: [side * 0.18, 1.05, 0.5],
  label: 'prop.label.el_armario',
  sound: 'metal',
  // En la balda de en medio, entre las cajas y los archivadores
  ...(side > 0 ? { stash: [0.04, 0.934, 0.36] as Vec } : {}),
});

export const PROPS: Partial<Record<PieceName, readonly PropDef[]>> = {
  // --- Agua ---
  sink: [use('tap', [0, 1, 0.13], 'prop.prompt.abrir_el_grifo', { at: [0, 0.985, 0.2] })],
  urinal: [
    use('urinal', [0, 1.3, 0.1], 'prop.prompt.tirar_de_la_cisterna', { at: [0, 1.15, 0.1] }),
  ],
  shower: [
    use('shower', [0, 1.12, 0.1], 'prop.prompt.abrir_la_ducha', {
      at: [0, 1.97, 0.25],
      tolerance: 1.1,
    }),
  ],
  stall: [
    {
      kind: 'door',
      piece: 'stall_door',
      hinge: [-0.38, 0, 0.97],
      angle: 1.75,
      aim: [0.2, 1.1, 1.0],
      label: 'prop.label.la_cabina',
      sound: 'stall',
    },
    use('flush', [0, 0.95, 0.2], 'prop.prompt.tirar_de_la_cadena', { behind: 0, tolerance: 1.3 }),
  ],
  hand_dryer: [
    use('dryer', [0, 1.25, 0.18], 'prop.prompt.usar_el_secamanos', { at: [0, 1.06, 0.14] }),
  ],

  // --- Máquinas ---
  vending: [
    use('vend', [0.33, 1.25, 0.79], 'prop.prompt.sacar_una_bebida', { at: [-0.11, 0.3, 0.8] }),
  ],
  ticket: [
    use('ticket', [0, 1.2, 0.43], 'prop.prompt.sacar_un_billete', { at: [0.12, 0.84, 0.49] }),
  ],
  coffee_machine: [
    use('coffee', [0, 1.34, 0.48], 'prop.prompt.pedir_un_cafe', { at: [0, 1.11, 0.5] }),
  ],

  // --- Cocina ---
  kitchenette: [
    kitchenDoor(-0.89),
    kitchenDoor(-0.29),
    kitchenDoor(0.31),
    use('tap', [-0.45, 1.13, 0.2], 'prop.prompt.abrir_el_grifo', { at: [-0.45, 1.135, 0.27] }),
    use('kettle', [0.34, 1.04, 0.42], 'prop.prompt.poner_la_tetera', { at: [0.34, 1.12, 0.33] }),
  ],
  fridge: [
    {
      kind: 'door',
      piece: 'fridge_door_bottom',
      hinge: [0.34, 0, 0.62],
      mirror: true,
      angle: 1.9,
      aim: [-0.2, 0.8, 0.68],
      label: 'prop.label.la_nevera',
      sound: 'fridge',
    },
    {
      kind: 'door',
      piece: 'fridge_door_top',
      hinge: [0.34, 0, 0.62],
      mirror: true,
      angle: 1.9,
      aim: [-0.2, 1.42, 0.68],
      label: 'prop.label.el_congelador',
      sound: 'fridge',
      stash: [0.17, 1.196, 0.4],
    },
    // Un bocadillo en la balda de en medio de algunas neveras
    use('snack', [0.02, 0.85, 0.46], 'prop.prompt.comer_el_bocadillo', { behind: 0, tolerance: 1 }),
  ],

  // --- Muebles que se abren ---
  cabinet: [cabinetDoor(-1), cabinetDoor(1)],
  locker_bank: LOCKERS,
  medcab: [
    {
      kind: 'door',
      piece: 'medcab_door_cross',
      hinge: [-0.395, 1.5, 0.305],
      angle: 1.9,
      aim: [-0.15, 1.45, 0.33],
      label: 'prop.label.el_botiquin',
      sound: 'metal',
    },
    {
      kind: 'door',
      piece: 'medcab_door',
      hinge: [0.395, 1.5, 0.305],
      mirror: true,
      angle: 1.9,
      aim: [0.15, 1.45, 0.33],
      label: 'prop.label.el_botiquin',
      sound: 'metal',
    },
  ],
  desk: [drawer(0.585), drawer(0.362), drawer(0.14)],
  register: [
    {
      kind: 'drawer',
      piece: 'register_drawer',
      at: [0, 0, 0],
      slide: -0.2,
      aim: [0, 1.2, -0.13],
      label: 'prop.label.la_caja',
    },
  ],

  // --- Sentarse ---
  bench: [sit(0, 1.16, 0.34)],
  bench_double: [sit(0, 1.16, 0.22)],
  chair: [sit(0, 1.16, 0)],
  table_chairs: [rummage([0, 0.8, 0], 'prop.prompt.mirar_la_mesa')],
  bed: [sit(0, 1.22, 1.55)],
  bunk: [sit(0, 1.05, 0.5)],

  // --- Rebuscar y mirar ---
  bin: [rummage([0, 0.86, 0.27], 'prop.prompt.rebuscar_en_la_papelera')],
  shelf: [rummage([0, 1.2, 0.46], 'prop.prompt.registrar_las_baldas')],
  crates: [use('knock', [0, 1.2, 0.92], 'prop.prompt.golpear_la_caja')],
  luggage_pile: [rummage([0, 0.7, 0.7], 'prop.prompt.revisar_las_maletas')],
  toolbench: [rummage([0.2, 0.93, 0.5], 'prop.prompt.revisar_las_herramientas')],
  gasmask_rack: [rummage([0, 1.4, 0.2], 'prop.prompt.mirar_las_mascaras')],
  mop_cart: [rummage([0, 0.7, 0.5], 'prop.prompt.mirar_el_carro')],
  coat_hooks: [rummage([0, 1.35, 0.14], 'prop.prompt.registrar_los_abrigos')],
  magazine_rack: [rummage([0, 1.2, 0.3], 'prop.prompt.hojear_una_revista')],
  table: [rummage([0, 0.8, 0], 'prop.prompt.mirar_la_mesa')],
  counter_ledger: [use('look', [0, 0.06, 0], 'prop.prompt.leer_el_libro_de_registro')],
  counter_papers: [use('look', [0, 0.1, 0], 'prop.prompt.mirar_los_periodicos')],
  counter_scale: [use('look', [0, 0.15, 0], 'prop.prompt.mirar_la_bascula')],
  counter_jars: [use('look', [0, 0.18, 0], 'prop.prompt.mirar_los_tarros')],
  counter_cups: [use('look', [0, 0.1, 0], 'prop.prompt.mirar_las_tazas')],

  // --- Carteles ---
  noticeboard: [use('notice', [0, 1.55, 0.06], 'prop.prompt.leer_el_tablon')],
  poster: [use('poster', [0, 1.7, 0.06], 'prop.prompt.mirar_el_cartel')],
  mapboard: [use('map', [0, 1.65, 0.06], 'prop.prompt.consultar_el_plano')],
  hazard_sign: [use('look', [0, 1.66, 0.05], 'prop.prompt.leer_la_senal')],
  wall_clock: [use('clock', [0, 2.06, 0.08], 'prop.prompt.mirar_la_hora')],

  // --- Instalaciones ---
  generator: [
    use('motor', [0.68, 0.8, 0.95], 'prop.prompt.arrancar_el_grupo', { at: [-0.62, 1.5, 0.3] }),
  ],
  pump: [
    use('motor', [-0.28, 0.66, 0.72], 'prop.prompt.arrancar_la_bomba', { at: [-0.56, 0.76, 0.45] }),
  ],
  fan_unit: [
    use('motor', [0, 0.96, 0.8], 'prop.prompt.arrancar_el_ventilador', { at: [0.68, 1.6, 0.72] }),
  ],
  winch: [
    use('motor', [0.52, 0.85, 0.9], 'prop.prompt.arrancar_el_cabrestante', {
      at: [0.52, 1.1, 0.6],
    }),
  ],
  machinery: [
    use('motor', [-0.2, 1.05, 0.9], 'prop.prompt.poner_en_marcha', { at: [-0.14, 1.25, 0.87] }),
  ],
  pipes: [
    use('valve', [-0.7, 1.15, 0.33], 'prop.prompt.girar_la_llave_de_paso', {
      at: [-0.7, 1.2, 0.34],
    }),
  ],
  relay_rack: [use('relays', [0, 1.1, 0.44], 'prop.prompt.tocar_los_reles')],
  console: [
    use('console', [0, 1.02, 0.66], 'prop.prompt.pulsar_los_mandos', { at: [0, 1.36, 0.33] }),
  ],
  electric_panel: [use('breakers', [-0.35, 1.4, 0.47], 'prop.prompt.accionar_un_magnetotermico')],
  transformer: [
    use('highvoltage', [0, 1.2, 0.62], 'prop.prompt.tocar_la_carcasa', { tolerance: 1 }),
  ],
  battery_rack: [use('highvoltage', [0, 0.85, 0.54], 'prop.prompt.tocar_un_borne')],
  extinguisher: [
    use('extinguisher', [0, 1.2, 0.14], 'prop.prompt.probar_el_extintor', {
      at: [0.08, 1.05, 0.2],
    }),
  ],

  // --- Teléfonos ---
  counter_phone: [use('phone', [-0.08, 0.1, -0.02], 'prop.prompt.descolgar_el_telefono')],
  call_post: [use('intercom', [0, 1.14, 0.1], 'prop.prompt.llamar_por_el_interfono')],
};

/** Un punto local de una pieza colocada, en coordenadas de la estación. */
export function worldPoint(p: Placement, v: Vec): { x: number; y: number; z: number } {
  const x = v[0] * (p.sx ?? 1);
  const sin = Math.sin(p.yaw);
  const cos = Math.cos(p.yaw);
  return {
    x: p.x + cos * x + sin * v[2],
    y: p.y + v[1] * (p.sy ?? 1),
    z: p.z - sin * x + cos * v[2],
  };
}

export interface PropInstance {
  id: string;
  placement: Placement;
  def: PropDef;
  /** Punto al que se apunta, en la estación. */
  aim: { x: number; y: number; z: number };
  /** Id de la puerta que hay que abrir antes, si la hay. */
  behind?: string;
  /** Así estaba al llegar: abierto, encendido o con algo ya servido. */
  on?: boolean;
}

/**
 * Probabilidad de encontrar cada cosa ya abierta o en marcha. Bajas a propósito: lo raro es que
 * alguien se haya dejado algo así.
 */
const LEFT_ON: Partial<Record<UseKind, number>> = {
  tap: 0.07,
  shower: 0.06,
  motor: 0.18,
  vend: 0.09,
  ticket: 0.08,
  coffee: 0.09,
  console: 0.16,
};
const LEFT_OPEN = { door: 0.1, drawer: 0.09 } as const;
/** Las cabinas de aseo entornadas son lo más corriente. */
const STALL_OPEN = 0.28;

const leftOn = (def: PropDef): number => {
  if (def.kind === 'use') return LEFT_ON[def.use] ?? 0;
  return def.piece === 'stall_door' ? STALL_OPEN : LEFT_OPEN[def.kind];
};

/** Un servicio de juego (cuadro eléctrico, horario) tiene prioridad sobre el mueble. */
const BUSY_RADIUS = 1;

/**
 * Las interacciones de todos los muebles de una estación. `busy`: puntos que ya tienen una
 * interacción de juego, donde el mueble no pone la suya encima. `seed` (de la run y la estación):
 * decide qué se encuentra ya abierto o en marcha; sin ella, todo está cerrado y parado.
 */
export function planProps(
  pieces: readonly Placement[],
  busy: readonly { x: number; y: number; z: number }[] = [],
  seed?: number,
): PropInstance[] {
  const out: PropInstance[] = [];
  pieces.forEach((placement, i) => {
    const defs = PROPS[placement.piece];
    defs?.forEach((def, k) => {
      const aim = worldPoint(placement, def.aim);
      if (busy.some((b) => Math.hypot(b.x - aim.x, b.y - aim.y, b.z - aim.z) < BUSY_RADIUS)) return;
      const inst: PropInstance = { id: `prop:${placement.piece}:${i}:${k}`, placement, def, aim };
      if (def.kind === 'use' && def.behind !== undefined)
        inst.behind = `prop:${placement.piece}:${i}:${def.behind}`;
      // Cada cosa tira su propio dado: no cambia aunque cambie el resto de la estación
      if (seed !== undefined && new Random(subSeed(seed, inst.id)).chance(leftOn(def)))
        inst.on = true;
      out.push(inst);
    });
  });
  return out;
}

/** Parte del botín que está guardada en un mueble en vez de por el suelo. */
export const STASH_CHANCE = 0.5;
/** Hasta qué distancia (m) del sitio que le tocaba se busca un mueble donde guardarlo. */
const STASH_REACH = 18;

export interface Stash {
  /** Puerta que hay que abrir para cogerlo. */
  door: string;
  x: number;
  y: number;
  z: number;
}

/**
 * Qué botín acaba dentro de un armario, una taquilla o la nevera: el mismo botín, escondido cerca
 * de donde habría estado tirado. Cada cosa decide con su propio dado (semilla de la run) y en cada
 * hueco cabe una.
 */
export function planStashes(
  loot: readonly { id: string; x: number; y: number; z: number }[],
  pieces: readonly Placement[],
  busy: readonly { x: number; y: number; z: number }[],
  seed: number,
  /** Puerta que no se puede usar de escondite (la taquilla cerrada con llave). */
  reserved?: string,
): Map<string, Stash> {
  const free = planProps(pieces, busy).flatMap((inst) => {
    const def = inst.def;
    if (def.kind !== 'door' || !def.stash || inst.id === reserved) return [];
    return [{ door: inst.id, ...worldPoint(inst.placement, def.stash) }];
  });
  const out = new Map<string, Stash>();
  for (const item of loot) {
    if (!new Random(subSeed(seed, `stash:${item.id}`)).chance(STASH_CHANCE)) continue;
    let best = -1;
    let reach = STASH_REACH;
    free.forEach((s, i) => {
      // La misma planta: el hueco está entre el suelo y la altura de una persona
      if (s.y < item.y - 0.1 || s.y > item.y + 2) return;
      const d = Math.hypot(s.x - item.x, s.z - item.z);
      if (d < reach) {
        best = i;
        reach = d;
      }
    });
    if (best >= 0) out.set(item.id, free.splice(best, 1)[0]!);
  }
  return out;
}

/**
 * La taquilla que se abre con la llave: una de las vacías de algún bloque de la estación. La misma
 * durante toda la run.
 */
export function planLockedLocker(
  pieces: readonly Placement[],
  busy: readonly { x: number; y: number; z: number }[],
  seed: number,
): (Stash & { yaw: number }) | null {
  const lockers = planProps(pieces, busy).flatMap((inst) => {
    const def = inst.def;
    if (inst.placement.piece !== 'locker_bank' || def.kind !== 'door' || !def.stash) return [];
    return [{ door: inst.id, ...worldPoint(inst.placement, def.stash), yaw: inst.placement.yaw }];
  });
  return lockers.length === 0 ? null : new Random(subSeed(seed, 'lockedLocker')).pick(lockers);
}
