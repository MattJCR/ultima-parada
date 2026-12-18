import READINGS from './nameReadings.json';
import type { StyleId } from './styles';

/**
 * El idioma de la rotulación: cada estación rotula en el de su metro (inglés en Nueva York,
 * Londres y los refugios; japonés; ruso; español). El diario, el mapa y la megafonía siguen en
 * español, así que un nombre que cambia de idioma lleva debajo, en pequeño, el del mapa (como los
 * rótulos de Tokio o Moscú con su transcripción).
 */

export type SignLang = 'es' | 'en' | 'ja' | 'ru';

export const LANG_OF: Readonly<Record<StyleId, SignLang>> = {
  us: 'en',
  uk: 'en',
  jp: 'ja',
  es: 'es',
  retro: 'es',
  soviet: 'ru',
  ww2: 'en',
};

/**
 * Nombres de estación que en un cartel no se escriben como en el mapa. En inglés, los genéricos
 * se traducen (los propios, como «Ventas», no); en japonés y ruso se parte de cómo los dice la
 * megafonía (`nameReadings.json`) y aquí van solo los que en un rótulo se abrevian.
 */
const NAMES: Readonly<Record<Exclude<SignLang, 'es'>, Readonly<Record<string, string>>>> = {
  en: {
    'Estación Central': 'Central Station',
    Intercambiador: 'Interchange',
    'Andenes Profundos': 'Deep Platforms',
    Cocheras: 'Depot',
    'Estación Abandonada': 'Abandoned Station',
    Mercado: 'Market',
    Universidad: 'University',
    'Plaza Mayor': 'Main Square',
    Biblioteca: 'Library',
    'Cruce Norte': 'North Junction',
    'Cruce Sur': 'South Junction',
    Pasarela: 'Footbridge',
    Transbordo: 'Transfer',
    Galería: 'Gallery',
    'Andén Hondo': 'Low Platform',
    Cisterna: 'Cistern',
    Filtración: 'Seepage',
    Bombeo: 'Pumping House',
    Sumidero: 'Drain',
    'Nave A': 'Shed A',
    'Nave B': 'Shed B',
    Taller: 'Workshop',
    Depósito: 'Store Yard',
    Lavadero: 'Wash Bay',
    Mosaicos: 'Mosaics',
    'Vestíbulo Viejo': 'Old Hall',
    Clausurada: 'Closed',
    Cripta: 'Crypt',
    Olvido: 'Oblivion',
    'Refugio 7': 'Shelter 7',
    'Puesto de Socorro': 'First Aid Post',
    'Sala de Mapas': 'Map Room',
    'Depósito Civil': 'Civil Depot',
    'Cuarto de Guardia': 'Guard Room',
    Sirena: 'Siren',
  },
  ru: {
    'Refugio 7': 'Убежище 7',
    'Shelter 14': 'Убежище 14',
    'Avenida 70': 'Проспект 70',
    '42nd Street': '42-я улица',
  },
  ja: {
    'Avenida 70': '70番通り',
  },
};

/** El nombre de una estación tal como lo rotula un cartel en `lang` (sin pasar a mayúsculas). */
export function signName(lang: SignLang, name: string): string {
  if (lang === 'es') return name;
  const own = NAMES[lang][name];
  if (own) return own;
  if (lang === 'en') return name;
  return (READINGS[lang] as Readonly<Record<string, string>>)[name] ?? name;
}

interface SignWords {
  /** Nivel `n` bajo la calle (0 o negativo: en la calle o por encima). */
  level(n: number): string;
  line(number: string): string;
  links: Readonly<Record<'stairs' | 'elevator' | 'tunnel' | 'other', string>>;
}

const above = (n: number): string => (n === 0 ? '0' : `+${-n}`);

export const SIGN_WORDS: Readonly<Record<SignLang, SignWords>> = {
  es: {
    level: (n) => (n > 0 ? `NIVEL -${n}` : `NIVEL ${above(n)}`),
    line: (n) => `LÍNEA ${n}`,
    links: { stairs: 'ESCALERA', elevator: 'ASCENSOR', tunnel: 'TÚNEL', other: 'BAJADA' },
  },
  en: {
    level: (n) => (n > 0 ? `LEVEL -${n}` : `LEVEL ${above(n)}`),
    line: (n) => `LINE ${n}`,
    links: { stairs: 'STAIRS', elevator: 'LIFT', tunnel: 'TUNNEL', other: 'WAY DOWN' },
  },
  ja: {
    level: (n) => (n > 0 ? `地下${n}階` : n === 0 ? '地上' : `地上${-n}階`),
    line: (n) => `${n}号線`,
    links: { stairs: '階段', elevator: 'エレベーター', tunnel: 'トンネル', other: '下り' },
  },
  ru: {
    level: (n) => (n > 0 ? `УРОВЕНЬ -${n}` : `УРОВЕНЬ ${above(n)}`),
    line: (n) => `ЛИНИЯ ${n}`,
    links: { stairs: 'ЛЕСТНИЦА', elevator: 'ЛИФТ', tunnel: 'ТУННЕЛЬ', other: 'СПУСК' },
  },
};

/** Cómo se llaman las salas en cada idioma (placas de las puertas y directorio del vestíbulo). */
export const ROOM_NAMES: Readonly<
  Record<Exclude<SignLang, 'es'>, Readonly<Record<string, string>>>
> = {
  en: {
    ticket_office: 'TICKET OFFICE',
    control_room: 'CONTROL ROOM',
    cargo_dock: 'LOADING BAY',
    depot_panel: 'DEPOT',
    exit_room: 'EXIT',
    restrooms: 'TOILETS',
    station_office: 'STATION MASTER',
    waiting_room: 'WAITING ROOM',
    cafe: 'CAFE',
    kiosk: 'KIOSK',
    lost_property: 'LOST PROPERTY',
    luggage: 'LUGGAGE',
    infirmary: 'INFIRMARY',
    police: 'POLICE',
    janitor: 'JANITOR',
    crew_room: 'DRIVERS',
    break_room: 'STAFF ONLY',
    lockers: 'LOCKERS',
    relay_room: 'RELAY ROOM',
    storage: 'STORES',
    comms_room: 'COMMS',
    electrical: 'DANGER 600 V',
    substation: 'HIGH VOLTAGE',
    battery_room: 'BATTERIES',
    ventilation: 'VENTILATION',
    pump_room: 'PUMPS',
    generator: 'GENERATOR',
    lift_machine: 'MACHINERY',
    workshop: 'WORKSHOP',
    dormitory: 'DORMITORY',
    civil_defense: 'CIVIL DEFENCE',
    depot_bay: 'DEPOT SHED',
  },
  ja: {
    ticket_office: '切符売り場',
    control_room: '指令室',
    cargo_dock: '荷物積降場',
    depot_panel: '車両基地',
    exit_room: '出口',
    restrooms: 'お手洗い',
    station_office: '駅長室',
    waiting_room: '待合室',
    cafe: '喫茶店',
    kiosk: '売店',
    lost_property: '忘れ物',
    luggage: 'コインロッカー',
    infirmary: '医務室',
    police: '警察',
    janitor: '清掃員室',
    crew_room: '乗務員室',
    break_room: '休憩室',
    lockers: '更衣室',
    relay_room: '信号室',
    storage: '倉庫',
    comms_room: '通信室',
    electrical: '電気室',
    substation: '変電所',
    battery_room: '蓄電池室',
    ventilation: '換気室',
    pump_room: 'ポンプ室',
    generator: '発電機室',
    lift_machine: '機械室',
    workshop: '工作室',
    dormitory: '仮眠室',
    civil_defense: '防災室',
    depot_bay: '車庫',
  },
  ru: {
    ticket_office: 'КАССЫ',
    control_room: 'ДИСПЕТЧЕР',
    cargo_dock: 'ПОГРУЗКА',
    depot_panel: 'ДЕПО',
    exit_room: 'ВЫХОД',
    restrooms: 'ТУАЛЕТ',
    station_office: 'ДЕЖУРНЫЙ',
    waiting_room: 'ЗАЛ ОЖИДАНИЯ',
    cafe: 'БУФЕТ',
    kiosk: 'КИОСК',
    lost_property: 'НАХОДКИ',
    luggage: 'КАМЕРА ХРАНЕНИЯ',
    infirmary: 'МЕДПУНКТ',
    police: 'МИЛИЦИЯ',
    janitor: 'УБОРЩИК',
    crew_room: 'МАШИНИСТЫ',
    break_room: 'ПЕРСОНАЛ',
    lockers: 'РАЗДЕВАЛКА',
    relay_room: 'РЕЛЕЙНАЯ',
    storage: 'СКЛАД',
    comms_room: 'СВЯЗЬ',
    electrical: 'ЩИТОВАЯ',
    substation: 'ПОДСТАНЦИЯ',
    battery_room: 'АККУМУЛЯТОРНАЯ',
    ventilation: 'ВЕНТИЛЯЦИЯ',
    pump_room: 'НАСОСНАЯ',
    generator: 'ДИЗЕЛЬНАЯ',
    lift_machine: 'МАШИННЫЙ ЗАЛ',
    workshop: 'МАСТЕРСКАЯ',
    dormitory: 'СПАЛЬНЯ',
    civil_defense: 'ГО СССР',
    depot_bay: 'ЦЕХ ДЕПО',
  },
};

/** Las placas que no son de una sala: la puerta de servicio y el puesto de control del sector. */
export const PLATE_WORDS: Readonly<Record<SignLang, { service: string; control: string }>> = {
  es: { service: 'SERVICIO', control: 'CONTROL' },
  en: { service: 'STAFF ONLY', control: 'CONTROL' },
  ja: { service: '関係者専用', control: '制御盤' },
  ru: { service: 'СЛУЖЕБНЫЙ', control: 'ПУЛЬТ' },
};
