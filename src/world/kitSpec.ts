import type { StyleId } from '../gen/styles';

/**
 * Kit de piezas de arte: nombres y reglas de colocación. Las mallas las genera
 * `tools/blender/kit.py` en `public/assets/models/kit.glb` (un objeto por nombre); este fichero es
 * el contrato entre ambos y no depende de Three.js, para poder usarlo al calcular la geometría.
 *
 * Convención: las piezas de pared tienen el origen en la cara del muro, a ras de suelo, y miran
 * hacia +Z local; las demás van centradas en su origen (las lámparas, en el punto de luz).
 */
export const KIT_PIECES = [
  // Mobiliario
  'bench',
  'vending',
  'ticket',
  'bin',
  'poster',
  'mapboard',
  'stall',
  'sink',
  'crates',
  'shelf',
  'desk',
  'cabinet',
  'machinery',
  'toolbench',
  'pedestal',
  // Tornos del vestíbulo
  'turnstile',
  'gate_cabinet',
  'gate_heet',
  'gate_panel',
  'gate_post',
  'booth',
  'call_post',
  'fence',
  // Mobiliario de las salas
  'urinal',
  'noticeboard',
  'extinguisher',
  'counter',
  'ticket_window',
  'counter_gate',
  'register',
  'magazine_rack',
  'locker_bank',
  'bed',
  'bunk',
  'medcab',
  'kitchenette',
  'fridge',
  'coffee_machine',
  'luggage_pile',
  'mop_cart',
  'shower',
  'relay_rack',
  'console',
  'electric_panel',
  'battery_rack',
  'transformer',
  'hv_fence',
  'fan_unit',
  'pump',
  'pipes',
  'generator',
  'motor_starter',
  'crt_tv',
  'tv_antenna',
  'tv_stand',
  'tv_cables',
  'radio',
  'exhibit_frame',
  'exhibit_photo_frame',
  'body_sitting',
  'body_prone',
  'body_covered',
  'body_curled',
  'body_torso',
  'severed_arm',
  'severed_leg',
  'severed_head',
  'skeleton',
  'blood_pool',
  'blood_drips',
  'blood_drag',
  'blood_wall',
  'blood_hands',
  'winch',
  'gasmask_rack',
  // Detalles: señales, perchas, relojes, lo que hay sobre los mostradores
  'hazard_sign',
  'hand_dryer',
  'coat_hooks',
  'cable_reel',
  'wall_clock',
  'cable_tray',
  'rubber_mat',
  'floor_drain',
  'counter_papers',
  'counter_jars',
  'counter_cups',
  'counter_phone',
  'counter_ledger',
  'counter_scale',
  'table',
  'table_chairs',
  'chair',
  'bench_double',
  // Ambiente de cada nivel
  'litter_papers',
  'puddle',
  'oil_stain',
  'cone',
  'bucket',
  'barrels',
  'wheelset',
  'rubble',
  // Lo propio de Estación Central
  'departures',
  // Puertas y cajones de los muebles que se abren (origen en la bisagra o en su frente)
  'cabinet_door',
  'locker_small_door',
  'fridge_door_top',
  'fridge_door_bottom',
  'medcab_door',
  'medcab_door_cross',
  'kitchen_door',
  'stall_door',
  'desk_drawer',
  'register_drawer',
  // Columnas de andén
  'pillar_tile',
  'pillar_iron',
  'pillar_marble',
  'pillar_round',
  // Vías, vigas y marcos
  'track',
  'beam',
  'doorframe3',
  'doorframe6',
  // Enlaces verticales
  'portal_stairs',
  'portal_elevator',
  'portal_ramp',
  'portal_stairs_deep',
  'portal_ramp_deep',
  'shutter',
  // Escondites con minipuzle (la puerta de la taquilla gira sobre su origen)
  'locker',
  'locker_door',
  'gate',
  // Puertas de sala (las hojas giran sobre su origen) y paneles de los puzles
  'door_glazed',
  'door_plain',
  'door_service',
  'door_side',
  'door_casing',
  'puzzle_cables',
  'puzzle_switches',
  'puzzle_pipes',
  'puzzle_tune',
  'puzzle_lock',
  'puzzle_sequence',
  'puzzle_order',
  'puzzle_tickets',
  // Lámparas: cuerpo y parte encendida
  'lamp_tube',
  'lamp_tube_glow',
  'lamp_globe',
  'lamp_globe_glow',
  'lamp_cage',
  'lamp_cage_glow',
  // La Sombra, por piezas de su esqueleto (ver `shadowSpec.ts`)
  'shadow_hips',
  'shadow_thigh',
  'shadow_shin',
  'shadow_coat_fr',
  'shadow_coat_fl',
  'shadow_coat_back',
  'shadow_abdomen',
  'shadow_chest',
  'shadow_neck',
  'shadow_head',
  'shadow_jaw',
  'shadow_upperarm',
  'shadow_forearm',
  'shadow_hand',
  'shadow_strap',
  'shadow_finger_a',
  'shadow_finger_b',
  'shadow_strip_a',
  'shadow_strip_b',
] as const;

export type PieceName = (typeof KIT_PIECES)[number];

/** Una pieza colocada en la estación: origen, giro en Y (rad) y ajustes. */
export interface Placement {
  piece: PieceName;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Escala a lo ancho (bancos de distinto largo) y a lo alto (columnas). */
  sx?: number;
  sy?: number;
  /** Variante de la imagen (anuncios). */
  variant?: number;
}

const PILLARS: Record<StyleId, PieceName> = {
  us: 'pillar_tile',
  retro: 'pillar_tile',
  uk: 'pillar_iron',
  ww2: 'pillar_iron',
  soviet: 'pillar_marble',
  jp: 'pillar_round',
  es: 'pillar_round',
};
export const pillarFor = (style: StyleId): PieceName => PILLARS[style];

export type LampKind = 'lamp_tube' | 'lamp_globe' | 'lamp_cage';

/** Cuerpo de la lámpara de cada estilo; la parte encendida es `<nombre>_glow`. */
export function lampFor(style: StyleId): LampKind {
  if (style === 'soviet' || style === 'retro') return 'lamp_globe';
  return style === 'ww2' ? 'lamp_cage' : 'lamp_tube';
}
