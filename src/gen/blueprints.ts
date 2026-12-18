import { ROOM_NAMES } from './signLang';
import type { StyleId } from './styles';

/**
 * El plano de cada estilo: qué andenes, vestíbulos, tornos, bóvedas y salas tiene una estación
 * según el metro real en el que se inspira. `styles.ts` decide cómo se ve; esto, cómo es.
 *
 * Fuentes (detalle en `docs/ESTADO.md`):
 * - `us`: subway de Nueva York — entreplanta sobre las vías con la taquilla de fichas y tornos
 *   (también de reja alta, HEET); andenes laterales o isla y pilares.
 * - `uk`: metro profundo de Londres — un túnel circular por andén, unidos por pasos transversales,
 *   ascensores y escalera estrecha.
 * - `jp`: línea Ginza (1927) — muy poco profunda, andenes enfrentados, techos bajos, oficina junto
 *   a los tornos y taquillas de monedas.
 * - `es`: Metro de Madrid de 1919 / Chamberí — bóveda sobre las dos vías, andenes estrechos,
 *   vestíbulo pequeño, caseta del jefe bajo la pasarela.
 * - `retro`: Washington (Harry Weese) y BART — bóveda de casetones con la entreplanta flotando.
 * - `soviet`: metro de Moscú — tipo pilonos: nave central y dos andenes laterales entre pilonos.
 * - `ww2`: refugios profundos de Londres — dos tubos, literas triples, cantina, botiquín, puesto
 *   del vigilante, puertas entre secciones.
 */

export type VaultKind = 'beams' | 'flat' | 'barrel' | 'coffered';
export type GateKind = 'turnstile' | 'heet' | 'paddle' | 'lattice';

export interface Blueprint {
  /** Variantes de vestíbulo y su peso. */
  halls: readonly (readonly [string, number])[];
  /** Andenes para una sola vía (`tipo_variante`) y su peso. */
  single: readonly (readonly [string, number])[];
  /** Andenes para dos vías y su peso. */
  double: readonly (readonly [string, number])[];
  vault: VaultKind;
  gate: GateKind;
  /** Salas del vestíbulo, de la planta de andenes y de la galería de instalaciones. */
  publicRooms: readonly string[];
  staffRooms: readonly string[];
  technicalRooms: readonly string[];
  /** Rótulo de cada sala en el idioma de la estación (en su placa, debajo va en español). */
  local: Readonly<Record<string, string>>;
  /** Las paredes de los andenes llevan literas de refugio. */
  bunks?: boolean;
}

const SIDE = [
  ['platform_1_a', 2],
  ['platform_1_b', 3],
  ['platform_1_c', 2],
] as const;

const TECHNICAL = [
  'electrical',
  'substation',
  'battery_room',
  'ventilation',
  'pump_room',
  'generator',
  'lift_machine',
  'workshop',
] as const;

export const BLUEPRINTS: Record<StyleId, Blueprint> = {
  us: {
    halls: [
      ['c', 4],
      ['d', 3],
    ],
    single: SIDE,
    double: [
      ['platform_twin_bridge', 4],
      ['platform_2_a', 2],
      ['platform_2_b', 2],
    ],
    vault: 'beams',
    gate: 'heet',
    publicRooms: ['kiosk', 'police', 'lost_property', 'waiting_room', 'station_office'],
    staffRooms: ['janitor', 'crew_room', 'relay_room', 'storage', 'lockers'],
    technicalRooms: TECHNICAL,
    local: {
      ...ROOM_NAMES.en,
      ticket_office: 'TOKENS',
      police: 'TRANSIT POLICE',
      station_office: 'DISPATCHER',
      kiosk: 'NEWSSTAND',
    },
  },
  uk: {
    halls: [
      ['a', 3],
      ['d', 3],
    ],
    single: SIDE,
    double: [
      ['platform_tube_a', 5],
      ['platform_tube_b', 3],
      ['platform_twin_underpass', 1],
    ],
    vault: 'barrel',
    gate: 'turnstile',
    publicRooms: ['lost_property', 'luggage', 'kiosk', 'waiting_room', 'station_office', 'cafe'],
    staffRooms: ['janitor', 'relay_room', 'break_room', 'storage', 'crew_room'],
    technicalRooms: ['lift_machine', 'electrical', 'ventilation', 'pump_room', 'workshop'],
    local: {
      ...ROOM_NAMES.en,
      exit_room: 'WAY OUT',
      ticket_office: 'BOOKING OFFICE',
      luggage: 'LEFT LUGGAGE',
      lift_machine: 'LIFT MACHINERY',
    },
  },
  jp: {
    halls: [
      ['a', 4],
      ['d', 3],
    ],
    single: SIDE,
    double: [
      ['platform_twin_crossing', 2],
      ['platform_twin_bridge', 3],
    ],
    vault: 'flat',
    gate: 'paddle',
    publicRooms: ['station_office', 'kiosk', 'luggage', 'infirmary', 'lost_property'],
    staffRooms: ['break_room', 'crew_room', 'relay_room', 'storage', 'janitor', 'lockers'],
    technicalRooms: TECHNICAL,
    local: ROOM_NAMES.ja,
  },
  es: {
    halls: [['a', 1]],
    single: SIDE,
    double: [
      ['platform_twin_bridge', 3],
      ['platform_twin_underpass', 3],
      ['platform_twin_crossing', 1],
    ],
    vault: 'barrel',
    gate: 'turnstile',
    publicRooms: [
      'station_office',
      'kiosk',
      'lost_property',
      'police',
      'waiting_room',
      'infirmary',
    ],
    staffRooms: ['crew_room', 'relay_room', 'storage', 'janitor', 'break_room'],
    technicalRooms: TECHNICAL,
    local: {},
  },
  retro: {
    halls: [
      ['c', 3],
      ['d', 3],
    ],
    single: SIDE,
    double: [
      ['platform_twin_bridge', 4],
      ['platform_2_a', 2],
      ['platform_2_b', 2],
    ],
    vault: 'coffered',
    gate: 'paddle',
    publicRooms: ['police', 'station_office', 'cafe', 'lost_property', 'kiosk'],
    staffRooms: ['comms_room', 'relay_room', 'break_room', 'lockers', 'storage', 'janitor'],
    technicalRooms: TECHNICAL,
    local: {},
  },
  soviet: {
    halls: [
      ['c', 3],
      ['d', 2],
    ],
    single: SIDE,
    double: [
      ['platform_pylon_a', 4],
      ['platform_pylon_b', 3],
      ['platform_2_a', 1],
    ],
    vault: 'barrel',
    gate: 'paddle',
    publicRooms: ['police', 'infirmary', 'station_office', 'civil_defense', 'luggage'],
    staffRooms: ['crew_room', 'relay_room', 'comms_room', 'storage', 'lockers'],
    technicalRooms: TECHNICAL,
    local: ROOM_NAMES.ru,
  },
  ww2: {
    halls: [
      ['a', 3],
      ['d', 2],
    ],
    single: SIDE,
    double: [
      ['platform_tube_a', 3],
      ['platform_tube_b', 3],
      ['platform_twin_crossing', 2],
      ['platform_twin_underpass', 1],
    ],
    vault: 'barrel',
    gate: 'lattice',
    publicRooms: ['infirmary', 'cafe', 'police', 'dormitory', 'lockers'],
    staffRooms: ['dormitory', 'storage', 'janitor', 'break_room'],
    technicalRooms: ['ventilation', 'pump_room', 'generator', 'electrical', 'lift_machine'],
    local: {
      ...ROOM_NAMES.en,
      cafe: 'CANTEEN',
      infirmary: 'FIRST AID',
      police: 'SHELTER WARDEN',
      lockers: 'WASH ROOM',
    },
    bunks: true,
  },
};
