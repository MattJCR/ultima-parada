import { Random, subSeed } from '../core/prng';
import { WORLD_ANOMALIES } from '../core/tension';

/**
 * Anomalías de mundo (GDD: «una puerta que antes no estaba, un pasillo que se repite»). Todo son
 * funciones puras de la semilla de la run, la estación y la fase: el mismo sorteo sale siempre
 * igual, y solo se coloca en sitios que la geometría ha declarado libres (`WorldSpots`).
 *
 * Los tipos:
 *  - `door`: una puerta cerrada en una pared lisa, que antes no estaba;
 *  - `writing`: una frase pintada en una pared, cada vez más directa;
 *  - `blackout`: una sala o un pasillo sin luz mientras el jugador está en la estación;
 *  - `loop`: un pasillo largo que devuelve al jugador unos metros atrás (`WORLD_ANOMALIES.loopMax`
 *    veces) cuando lo recorre en un sentido; después lo deja pasar, así que nunca bloquea el avance.
 *
 * Las puertas y pintadas `late` no están al principio: la pared se ve lisa y aparecen cuando el
 * jugador ya ha pasado por delante y se ha alejado (`world/worldAnomalies.ts`).
 */

export type WorldAnomalyKind = 'door' | 'writing' | 'blackout' | 'loop';
export const WORLD_ANOMALY_KINDS: readonly WorldAnomalyKind[] = [
  'door',
  'writing',
  'blackout',
  'loop',
];

/** Un trozo de pared lisa donde cabe algo: el punto de la cara interior y la normal hacia dentro. */
export interface WallSlot {
  x: number;
  /** Suelo de su planta (m); 0 si no se indica. */
  y?: number;
  z: number;
  nx: number;
  nz: number;
  category: string;
}

/** Un pasillo recto largo, con sus dos extremos abiertos. */
export interface CorridorSpan {
  id: string;
  /** Suelo de su planta (m). */
  y?: number;
  axis: 'x' | 'z';
  /** Coordenadas (a lo largo del eje) de los dos extremos: `from` < `to`. */
  from: number;
  to: number;
  /** Coordenada del eje central del pasillo en el otro eje. */
  lateral: number;
}

/** Un módulo con luces propias (para apagarlas). */
export interface Zone {
  mod: number;
  category: string;
  /** Suelo de su planta (m). */
  y?: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldSpots {
  wallSlots: readonly WallSlot[];
  corridors: readonly CorridorSpan[];
  zones: readonly Zone[];
}

export type WorldAnomaly =
  | { id: string; kind: 'door'; slot: WallSlot; late?: boolean }
  | { id: string; kind: 'writing'; slot: WallSlot; lines: readonly string[]; late?: boolean }
  | { id: string; kind: 'blackout'; zone: Zone }
  | { id: string; kind: 'loop'; loop: LoopSpec };

/** Un pasillo que se repite: por dónde se entra, cuánto devuelve y cuántas veces. */
export interface LoopSpec {
  corridor: CorridorSpan;
  /** +1: se entra por el extremo `from` y se sale por `to`; −1, al revés. */
  dir: 1 | -1;
  length: number;
  /** Metros que devuelve: múltiplo de 6 m (el paso de los fluorescentes), para que las luces encajen. */
  back: number;
  max: number;
}

/** Frases de las paredes, de las más tímidas a las más directas (sin tildes: la fuente no las lleva). */
export const WRITINGS: readonly (readonly string[])[] = [
  ['ESTUVE AQUÍ'],
  ['NO PARES'],
  ['NO MIRES', 'ATRAS'],
  ['ELLOS', 'SABEN'],
  ['SIGUE', 'BAJANDO'],
  ['NO HAY', 'SALIDA'],
  ['YA ESTÁS', 'AQUÍ'],
  ['VUELVE'],
];

/** Un pasillo debe medir al menos esto (m) para poder repetirse con sentido. */
export const LOOP_MIN_LENGTH = 18;
/** Distancia al final del pasillo (m) a la que te devuelve, y a la entrada a la que se «arma». */
export const LOOP_TRIGGER_FROM_END = 3;
export const LOOP_ARM_FROM_START = 3;
/** Separación mínima entre dos anomalías de pared (m). */
const MIN_APART = 4;

export const loopBack = (length: number): number => (length >= 24 ? 12 : 6);

export function loopSpecOf(corridor: CorridorSpan, dir: 1 | -1): LoopSpec {
  const length = corridor.to - corridor.from;
  return { corridor, dir, length, back: loopBack(length), max: WORLD_ANOMALIES.loopMax };
}

/** Distancia (m) recorrida desde la entrada del bucle hasta la coordenada `along`. */
export function loopS(loop: LoopSpec, along: number): number {
  return loop.dir === 1 ? along - loop.corridor.from : loop.corridor.to - along;
}

export interface LoopState {
  armed: boolean;
  count: number;
}

/**
 * Un paso del bucle con la distancia `s` recorrida desde la entrada. Devuelve cuántos metros hay que
 * devolver al jugador hacia la entrada, o `null`. Solo actúa en el sentido de entrada→salida (hay
 * que haber pasado por la entrada antes) y como mucho `max` veces: después deja pasar.
 */
export function loopStep(loop: LoopSpec, state: LoopState, s: number): number | null {
  if (s < LOOP_ARM_FROM_START) state.armed = true;
  if (state.armed && state.count < loop.max && s >= loop.length - LOOP_TRIGGER_FROM_END) {
    state.count++;
    return loop.back;
  }
  return null;
}

/**
 * Sortea las anomalías de la estación para esta run y fase. 0–3, según `WORLD_ANOMALIES`: ninguna
 * en la Calma. Cada una cae en un sitio libre distinto; si no hay sitio para un tipo, se pasa al
 * siguiente (puede salir menos de lo sorteado).
 */
export function planWorldAnomalies(
  runSeed: number,
  stationId: string,
  phase: number,
  spots: WorldSpots,
): WorldAnomaly[] {
  const rng = new Random(subSeed(runSeed, `world-anomalies:${stationId}:${phase}`));
  const counts = WORLD_ANOMALIES.count[phase] ?? WORLD_ANOMALIES.count[0];
  const weights = WORLD_ANOMALIES.kinds[phase] ?? WORLD_ANOMALIES.kinds[0];
  const n = rng.weighted([0, 1, 2, 3], counts as unknown as number[]);
  const out: WorldAnomaly[] = [];
  const used: WallSlot[] = [];
  let kinds: WorldAnomalyKind[] = [...WORLD_ANOMALY_KINDS];
  const free = (): WallSlot[] =>
    spots.wallSlots.filter((s) => used.every((u) => Math.hypot(u.x - s.x, u.z - s.z) >= MIN_APART));

  for (let k = 0; k < n && kinds.length; k++) {
    const w = kinds.map((kind) => weights[WORLD_ANOMALY_KINDS.indexOf(kind)] as number);
    if (w.every((x) => x <= 0)) break;
    const kind = rng.weighted(kinds, w);
    const id = `wa${k}:${kind}`;
    if (kind === 'door' || kind === 'writing') {
      const slots = free();
      if (!slots.length) {
        kinds = kinds.filter((x) => x !== kind);
        k--;
        continue;
      }
      const slot = rng.pick(slots);
      used.push(slot);
      // Con su propio sorteo, para no mover lo demás
      const late = new Random(subSeed(runSeed, `late:${stationId}:${phase}:${k}`)).chance(
        WORLD_ANOMALIES.lateChance[kind],
      );
      if (kind === 'door') out.push({ id, kind, slot, late });
      else {
        // Cuanto más avanzada la fase, más directa la frase
        const lo = Math.min(WRITINGS.length - 2, phase * 2 - 2);
        const lines = WRITINGS[rng.int(Math.max(0, lo), WRITINGS.length - 1)] as readonly string[];
        out.push({ id, kind, slot, lines, late });
      }
    } else if (kind === 'blackout') {
      const zones = spots.zones.filter((z) => z.category !== 'hall' && z.category !== 'platform');
      if (!zones.length) {
        kinds = kinds.filter((x) => x !== kind);
        k--;
        continue;
      }
      out.push({ id, kind, zone: rng.pick(zones) });
      kinds = kinds.filter((x) => x !== kind); // una sola zona a oscuras
    } else {
      const long = spots.corridors.filter((c) => c.to - c.from >= LOOP_MIN_LENGTH);
      if (!long.length) {
        kinds = kinds.filter((x) => x !== kind);
        k--;
        continue;
      }
      out.push({ id, kind, loop: loopSpecOf(rng.pick(long), rng.chance(0.5) ? 1 : -1) });
      kinds = kinds.filter((x) => x !== kind); // un solo bucle
    }
  }
  return out;
}
