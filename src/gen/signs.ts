import { playerName, withName } from './player';
import { stationName, tList, type ListKey } from '../i18n';
import { Random, subSeed } from '../core/prng';
import { SIGNAGE } from '../core/tension';
import { LANG_OF, SIGN_WORDS, signName, type SignLang } from './signLang';
import { STYLES } from './styles';
import type { Network, PlatformId, Station, StationId } from './types';

/**
 * Señalética de las estaciones (GDD: «Señalética como herramienta»): carteles colgados del techo
 * con el nombre de la estación, el nivel, la línea y los destinos. Con la tensión se degradan
 * (letras que faltan, flechas al revés) y, por anomalías, mienten. Todo son funciones puras de la
 * semilla de la run y la fase: el mismo cartel enseña siempre lo mismo en la misma fase.
 */

export type SignKind = 'hall' | 'platform' | 'down' | 'wall';
export type Arrow = 'left' | 'right' | 'down' | 'up';

/**
 * Tamaño del cartel en metros (proporción 2:1 del lienzo), como los de una estación de verdad: de
 * cerca se leen gracias a la fuente de píxeles. El del andén cuelga sobre la vía y su borde inferior
 * debe quedar por encima del techo del tren (con test), si no el convoy lo atraviesa.
 */
export const SIGN_SIZE: Record<SignKind, [number, number]> = {
  hall: [1.14, 0.57],
  platform: [1.2, 0.6],
  down: [0.9, 0.45],
  wall: [0.96, 0.48],
};
/** Lo que cuelga el panel por debajo del punto de cuelgue (m) y lo que sobresale el marco. */
export const SIGN_HANG = 0.16;
export const SIGN_FRAME = 0.035;
/** Dónde van las dos varillas, como fracción del ancho desde el centro. */
export const SIGN_ROD_AT = 0.36;

/** Un cartel: dónde cuelga y qué es (el texto sale de `signLines`). */
export interface SignSpec {
  id: string;
  kind: SignKind;
  x: number;
  y: number;
  z: number;
  /** Eje al que mira el cartel por sus dos caras. */
  axis: 'x' | 'z';
  platform?: PlatformId;
  /** Estación a la que baja el enlace (`down`). */
  peer?: StationId;
  /** Tipo de enlace (`down`): escalera, ascensor, túnel. */
  link?: string;
  /**
   * Altura del techo justo encima de cada varilla (la de −ancho y la de +ancho): bajo una bóveda o
   * en una nave alta no coincide con `y`, y las varillas tienen que llegar hasta él.
   */
  rods?: [number, number];
  /** Señal pegada a una pared (`wall`): hacia dónde mira y lo que dice. */
  normal?: [number, number];
  lines?: SignLine[];
}

export interface SignLine {
  text: string;
  arrow?: Arrow;
  /** Qué dice, cuando una anomalía tiene que encontrarlo: el nombre del mapa o el nivel. */
  role?: 'mapName' | 'level';
}

export type AnomalyKind = 'letters' | 'arrow' | 'name' | 'level' | 'message';
export const ANOMALY_KINDS: readonly AnomalyKind[] = [
  'letters',
  'arrow',
  'name',
  'level',
  'message',
];

export interface Anomaly {
  id: string;
  kind: AnomalyKind;
  /** Cartel afectado (`SignSpec.id`). */
  sign: string;
}

/** Mensajes que se dirigen al jugador (GDD: «cada vez más directamente»). */
export const SIGN_MESSAGE_COUNT = 6;
export const signMessages = (): readonly (readonly string[])[] =>
  Array.from({ length: SIGN_MESSAGE_COUNT }, (_, i) => tList(`sign.message.${i}` as ListKey));

/** Los carteles van en mayúsculas (con sus tildes, como los de verdad). */
export const signText = (s: string): string => s.toUpperCase();

const nameOf = (net: Network, id: StationId, lang: SignLang): string =>
  signText(signName(lang, net.stations.find((s) => s.id === id)?.name ?? '?'));

/** El nombre propio del cartel: en su idioma y, si así no es el del mapa, también ese debajo. */
function nameLines(lang: SignLang, name: string): SignLine[] {
  const local = signText(signName(lang, name));
  const map = signText(stationName(name));
  return local === map ? [{ text: local }] : [{ text: local }, { text: map, role: 'mapName' }];
}

/** Texto del cartel sin desgaste ni anomalías. */
export function baseLines(net: Network, station: Station, spec: SignSpec): SignLine[] {
  if (spec.kind === 'wall') return (spec.lines ?? []).map((l) => ({ ...l }));
  const lang = LANG_OF[station.style];
  const words = SIGN_WORDS[lang];
  if (spec.kind === 'hall') {
    const names = nameLines(lang, station.name);
    const tag: SignLine = { text: STYLES[station.style].hallTag };
    const level: SignLine = { text: words.level(station.level), role: 'level' };
    // Si no cabe todo, se pierde de abajo arriba: con dos nombres, el lema antes que el nivel
    return names.length > 1 ? [...names, level, tag] : [...names, tag, level];
  }
  if (spec.kind === 'down') {
    const peerLevel = net.stations.find((s) => s.id === spec.peer)?.level ?? station.level + 1;
    const link = (spec.link ?? 'other') as keyof typeof words.links;
    // En Nueva York se dice «elevator»; en Londres y en los refugios, «lift»
    const lift = station.style === 'us' && link === 'elevator' ? 'ELEVATOR' : undefined;
    return [
      { text: words.level(peerLevel), arrow: 'down', role: 'level' },
      { text: lift ?? words.links[link] ?? words.links.other },
    ];
  }
  const line = net.lines.find((l) => l.id === spec.platform?.split('/')[1]);
  const lines: SignLine[] = nameLines(lang, station.name);
  if (!line) return lines;
  const first = line.stops[0] as StationId;
  const last = line.stops[line.stops.length - 1] as StationId;
  const style = STYLES[station.style];
  // Algunos metros numeran las estaciones de cada línea («A03»: letra de la línea y orden)
  const code = style.codes
    ? `  ${'ABCDEFGHI'[Number(line.id.split('-')[1]) - 1] ?? 'Z'}${String(line.stops.indexOf(station.id) + 1).padStart(2, '0')}`
    : '';
  lines.push({ text: `${words.line(line.id.slice(1).replace('-', '.'))}${code}` });
  if (first !== station.id) lines.push({ text: nameOf(net, first, lang), arrow: 'left' });
  if (last !== station.id) lines.push({ text: nameOf(net, last, lang), arrow: 'right' });
  if (lines.length < 4) lines.push({ text: style.platformTag }); // cabecera: sobra sitio
  return lines;
}

/** ¿Puede esta anomalía caer en este cartel? */
function fits(kind: AnomalyKind, spec: SignSpec): boolean {
  if (kind === 'arrow') return spec.kind !== 'hall'; // el vestíbulo no lleva flechas
  if (kind === 'name') return spec.kind !== 'down';
  if (kind === 'level') return spec.kind === 'hall' || spec.kind === 'down';
  return true;
}

function pickWeighted(rng: Random, weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let r = rng.float() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i] as number;
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/**
 * Anomalías de cartel de una estación en una fase (GDD: de 0 a 3 por estación, de una tabla
 * ponderada por la fase). Si un tipo no cabe en ningún cartel, esa anomalía se pierde.
 */
export function planAnomalies(
  runSeedValue: number,
  stationId: StationId,
  phase: number,
  signs: readonly SignSpec[],
): Anomaly[] {
  const rng = new Random(subSeed(runSeedValue, `anomalies:${stationId}:${phase}`));
  const count = pickWeighted(rng, SIGNAGE.anomalyCount[phase] ?? SIGNAGE.anomalyCount[0]);
  const weights = SIGNAGE.anomalyKinds[phase] ?? SIGNAGE.anomalyKinds[0];
  const out: Anomaly[] = [];
  const used = new Set<string>();
  for (let n = 0; n < count; n++) {
    const kind = ANOMALY_KINDS[pickWeighted(rng, weights)] as AnomalyKind;
    const targets = signs.filter((s) => fits(kind, s) && !used.has(s.id));
    if (!targets.length) continue;
    const sign = targets[rng.int(0, targets.length - 1)] as SignSpec;
    used.add(sign.id);
    out.push({ id: `${stationId}:${phase}:${n}`, kind, sign: sign.id });
  }
  return out;
}

/** Quita letras (las sustituye por un hueco) en un orden fijo por cartel: más fracción = más huecos. */
function wear(lines: SignLine[], rng: Random, fraction: number): SignLine[] {
  const spots: [number, number][] = [];
  lines.forEach((l, i) => [...l.text].forEach((c, j) => c !== ' ' && spots.push([i, j])));
  // Orden aleatorio fijo (Fisher–Yates con el rng del cartel)
  for (let i = spots.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [spots[i], spots[j]] = [spots[j] as [number, number], spots[i] as [number, number]];
  }
  const gone = new Set(
    spots.slice(0, Math.round(spots.length * fraction)).map(([i, j]) => `${i}:${j}`),
  );
  return lines.map((l, i) => ({
    ...l,
    text: [...l.text].map((c, j) => (gone.has(`${i}:${j}`) ? ' ' : c)).join(''),
  }));
}

const flipArrow = (a?: Arrow): Arrow | undefined =>
  a === 'left' ? 'right' : a === 'right' ? 'left' : a === 'up' ? 'down' : a === 'down' ? 'up' : a;

function applyAnomaly(
  lines: SignLine[],
  a: Anomaly,
  net: Network,
  station: Station,
  seed: number,
): SignLine[] {
  const rng = new Random(subSeed(seed, `anomaly:${a.id}`));
  switch (a.kind) {
    case 'letters':
      return wear(lines, rng, 0.35);
    case 'arrow':
      return lines.map((l) => ({ ...l, arrow: flipArrow(l.arrow) }));
    case 'name': {
      const others = net.stations.filter((s) => s.id !== station.id);
      const other = others[rng.int(0, others.length - 1)] as Station;
      const lang = LANG_OF[station.style];
      return lines.map((l, i) => {
        if (i === 0) return { ...l, text: signText(signName(lang, other.name)) };
        return l.role === 'mapName' ? { ...l, text: signText(stationName(other.name)) } : l;
      });
    }
    case 'level': {
      // La línea del nivel; en el vestíbulo no es la primera
      const at = Math.max(
        0,
        lines.findIndex((l) => l.role === 'level'),
      );
      const real = Number(/\d+/.exec(lines[at]?.text ?? '')?.[0] ?? 0);
      const delta = [-1, 1, 2, -2][rng.int(0, 3)] as number;
      const words = SIGN_WORDS[LANG_OF[station.style]];
      return lines.map((l, i) => (i === at ? { ...l, text: words.level(real + delta) } : l));
    }
    default: {
      const msg = signMessages()[rng.int(0, SIGN_MESSAGE_COUNT - 1)] as readonly string[];
      const name = playerName(net.worldSeed);
      return msg.map((text) => ({ text: signText(withName(text, name)) }));
    }
  }
}

/**
 * Lo que enseña un cartel: el texto real, con las anomalías que le tocan y el desgaste de la fase.
 * El desgaste es monótono (un cartel gastado en una fase lo sigue estando en las siguientes).
 */
export function signLines(
  net: Network,
  station: Station,
  spec: SignSpec,
  runSeedValue: number,
  phase: number,
  anomalies: readonly Anomaly[],
): SignLine[] {
  let lines = baseLines(net, station, spec);
  for (const a of anomalies) {
    if (a.sign === spec.id) lines = applyAnomaly(lines, a, net, station, runSeedValue);
  }
  const rng = new Random(subSeed(runSeedValue, `wear:${spec.id}`));
  const worn = rng.float() < (SIGNAGE.wearChance[phase] ?? 0);
  const flipped = rng.float() < (SIGNAGE.arrowFlipChance[phase] ?? 0);
  if (worn) lines = wear(lines, rng, SIGNAGE.wearLetters[phase] ?? 0);
  if (flipped) lines = lines.map((l) => ({ ...l, arrow: flipArrow(l.arrow) }));
  return lines;
}
