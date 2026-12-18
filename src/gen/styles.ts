import { Random, subSeed } from '../core/prng';
import NAMES from './names.json';
import type { Network, Station } from './types';

/**
 * Estilos de estación: cada estación imita un tipo de metro real (EEUU, Reino Unido, Japón,
 * España) o de época (soviético, refugio de la 2.ª Guerra Mundial, años 70). Se asigna con la
 * `worldSeed` (macro: no cambia entre runs) y pesa por profundidad: arriba, metros modernos;
 * abajo, los más viejos (GDD: «cuanto más baja, más antiguas son las estaciones»).
 *
 * Decide el aspecto (paleta, azulejo, luz, carteles) y algunas convenciones de rotulación. Los
 * nombres de relleno de los niveles 1–3 salen de la reserva del estilo.
 */

export type StyleId = 'us' | 'uk' | 'jp' | 'es' | 'retro' | 'soviet' | 'ww2';
export const STYLE_IDS: readonly StyleId[] = ['us', 'uk', 'jp', 'es', 'retro', 'soviet', 'ww2'];

type RGB = [number, number, number];

export interface StationStyle {
  id: StyleId;
  label: string;
  /** Peso por nivel 1..5 al sortear el estilo de una estación. */
  weights: readonly [number, number, number, number, number];
  names: readonly string[];
  /** Colores «limpios» (nivel -1); el generador de materiales los vira a cálido con la profundidad. */
  wall: RGB;
  floor: RGB;
  ceil: RGB;
  /** Tamaño de baldosa de la pared en px de textura (0 = liso, hormigón). */
  tile: number;
  /** Ruido por texel de la pared (más = más sucia o más rugosa). */
  noise: number;
  /** Franja de seguridad del andén. */
  stripe: number;
  /** Color de los tubos de luz. */
  light: number;
  sign: {
    hall: string;
    platform: string;
    down: string;
    ink: string;
    border: string;
    /** Franja de color arriba del cartel. */
    accent: string;
  };
  /** Color de los asientos de la estación. Los trenes, en `world/rollingStock.ts`. */
  seat: number;
  /** Segunda línea del cartel del vestíbulo. */
  hallTag: string;
  /** Línea extra del cartel del andén si hay sitio (estación cabecera). */
  platformTag: string;
  /** Añade un código de estación («A-03») en la línea del cartel del andén. */
  codes: boolean;
}

export const STYLES: Record<StyleId, StationStyle> = {
  us: {
    id: 'us',
    label: 'Subway (EEUU)',
    weights: [3, 3, 2, 1, 0.5],
    names: NAMES.styles.us,
    wall: [200, 208, 198],
    floor: [112, 110, 104],
    ceil: [72, 78, 72],
    tile: 8,
    noise: 14,
    stripe: 0xb59b2e,
    light: 0xdfffe0,
    sign: {
      hall: '#14161a',
      platform: '#14161a',
      down: '#14161a',
      ink: '#f4f4f0',
      border: '#e4e4e0',
      accent: '#e0a020',
    },
    seat: 0xc0602a,
    hallTag: 'SUBWAY',
    platformTag: 'DOWNTOWN',
    codes: false,
  },
  uk: {
    id: 'uk',
    label: 'Underground (Reino Unido)',
    weights: [3, 3, 2, 1, 0.5],
    names: NAMES.styles.uk,
    wall: [214, 200, 168],
    floor: [98, 94, 86],
    ceil: [58, 64, 88],
    tile: 16,
    noise: 14,
    stripe: 0xb59b2e,
    light: 0xfff0d0,
    sign: {
      hall: '#0f2a63',
      platform: '#0f2a63',
      down: '#0f2a63',
      ink: '#f4f1e6',
      border: '#d8d4c4',
      accent: '#d0202a',
    },
    seat: 0x3a4a8a,
    hallTag: 'UNDERGROUND',
    platformTag: 'MIND THE GAP',
    codes: false,
  },
  jp: {
    id: 'jp',
    label: 'Chikatetsu (Japón)',
    weights: [3, 2, 1, 0.5, 0.2],
    names: NAMES.styles.jp,
    wall: [222, 224, 228],
    floor: [150, 150, 146],
    ceil: [120, 122, 126],
    tile: 0,
    noise: 8,
    stripe: 0xd0c850,
    light: 0xf2fbff,
    sign: {
      hall: '#eeeee8',
      platform: '#eeeee8',
      down: '#eeeee8',
      ink: '#161616',
      border: '#1a5ea8',
      accent: '#1a5ea8',
    },
    seat: 0x2a7a4a,
    hallTag: '地下鉄',
    platformTag: 'のりば',
    codes: true,
  },
  es: {
    id: 'es',
    label: 'Metro (España)',
    weights: [3, 3, 2, 1, 0.5],
    names: NAMES.styles.es,
    wall: [190, 200, 216],
    floor: [124, 112, 100],
    ceil: [74, 86, 112],
    tile: 8,
    noise: 12,
    stripe: 0xb59b2e,
    light: 0xe8ffee,
    sign: {
      hall: '#1a3f8f',
      platform: '#1a3f8f',
      down: '#1a3f8f',
      ink: '#ffffff',
      border: '#ffffff',
      accent: '#d02020',
    },
    seat: 0x2a5aa8,
    hallTag: 'METRO',
    platformTag: 'ANDÉN',
    codes: false,
  },
  retro: {
    id: 'retro',
    label: 'Años 70',
    weights: [1, 2, 3, 3, 2],
    names: NAMES.styles.retro,
    wall: [200, 130, 72],
    floor: [98, 72, 52],
    ceil: [94, 72, 52],
    tile: 16,
    noise: 18,
    stripe: 0xd8c040,
    light: 0xffe2b0,
    sign: {
      hall: '#6a3a14',
      platform: '#6a3a14',
      down: '#4a2a10',
      ink: '#f6dca0',
      border: '#e8a030',
      accent: '#e8a030',
    },
    seat: 0x7a3a14,
    hallTag: 'METROPOLITANO',
    platformTag: 'SERVICIO CONTINUO',
    codes: false,
  },
  soviet: {
    id: 'soviet',
    label: 'Metro soviético',
    weights: [0.5, 1, 3, 3, 3],
    names: NAMES.styles.soviet,
    wall: [198, 170, 128],
    floor: [122, 100, 84],
    ceil: [140, 112, 72],
    tile: 32,
    noise: 12,
    stripe: 0x8a6a2a,
    light: 0xffd89a,
    sign: {
      hall: '#2a1210',
      platform: '#2a1210',
      down: '#1c0c0a',
      ink: '#e8c872',
      border: '#c9a24a',
      accent: '#a01818',
    },
    seat: 0x6a2c2c,
    hallTag: 'МЕТРО ИМЕНИ ЛЕНИНА',
    platformTag: 'НЕ ПРИСЛОНЯТЬСЯ',
    codes: false,
  },
  ww2: {
    id: 'ww2',
    label: 'Refugio antiaéreo (2.ª G. M.)',
    weights: [0.2, 0.5, 2, 3, 4],
    names: NAMES.styles.ww2,
    wall: [122, 118, 106],
    floor: [80, 76, 68],
    ceil: [58, 56, 50],
    tile: 0,
    noise: 26,
    stripe: 0x6e6a3a,
    light: 0xffc880,
    sign: {
      hall: '#2c2c26',
      platform: '#2c2c26',
      down: '#201f1b',
      ink: '#d8d0a0',
      border: '#d8d0a0',
      accent: '#8a2a20',
    },
    seat: 0x4a4430,
    hallTag: 'AIR RAID SHELTER',
    platformTag: 'QUIET PLEASE',
    codes: false,
  },
};

/** Probabilidad de que una estación (no ancla) tome el nombre de la reserva de su estilo, por nivel. */
const STYLE_NAME_CHANCE = [1, 0.85, 0.5, 0.25, 0.1] as const;

/**
 * La estación ancla de cada nivel es siempre la misma (GDD: «fija, hecha a mano»): su estilo no se
 * sortea, y su plano tampoco depende de la partida (`layout.ts`).
 */
export const ANCHOR_STYLE: readonly StyleId[] = ['es', 'us', 'uk', 'soviet', 'ww2'];

/**
 * Asigna un estilo a cada estación y, a veces, el nombre de su reserva. Se hace aparte del grafo
 * y con semillas propias, para que no cambie ninguna otra generación. Los anclas conservan su
 * nombre (GDD) y tienen el estilo fijo de su nivel.
 */
export function applyStyles(net: Network): Network {
  const used = new Set(net.stations.filter((s) => s.anchor).map((s) => s.name));
  const stations: Station[] = net.stations.map((s) => {
    const rng = new Random(subSeed(net.worldSeed, `style:${s.id}`));
    const weights = STYLE_IDS.map((id) => STYLES[id].weights[s.level - 1] ?? 0);
    const drawn = rng.weighted(STYLE_IDS, weights);
    const style = s.anchor ? (ANCHOR_STYLE[s.level - 1] ?? drawn) : drawn;
    let name = s.name;
    if (!s.anchor && rng.chance(STYLE_NAME_CHANCE[s.level - 1] ?? 0)) {
      const pick = rng.shuffle([...STYLES[style].names]).find((n) => !used.has(n));
      if (pick) name = pick;
    }
    used.add(name);
    return { ...s, name, style };
  });
  return { ...net, stations };
}
