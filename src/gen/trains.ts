import { Random, subSeed } from '../core/prng';
import { TRAINS, runPhase } from '../core/tension';
import { planControlRooms } from './controlRooms';
import type { KeyId, Line, Network, PlatformId, StationId } from './types';

/**
 * Generación micro de trenes (por run, con `runSeed`): cuándo llega un tren a cada andén y qué
 * ruta hace. Es una función pura del reloj de la run: dado un andén y un instante, siempre se
 * sabe qué hay. No hay estado, así que da igual qué estación esté cargada.
 *
 * Los viajes en vagón no cuentan para el reloj de la run, así que los horarios se miden en
 * tiempo de run (el que el jugador gasta fuera del tren).
 */

export type SignMode = 'real' | 'fake' | 'broken';

export interface TrainLeg {
  /** Parada a la que llega este tramo. */
  to: StationId;
  /** Duración del tramo en vagón (s). */
  seconds: number;
  /** Qué enseña el panel de destino de este tramo. */
  sign: SignMode;
  /** Si el panel miente, el nombre de otra parada de la línea que enseña. */
  fake: StationId;
  /** Línea del andén en el que se baja, si no es la del tren (trenes directos y desvíos). */
  line?: string;
}

export interface TrainArrival {
  platform: PlatformId;
  line: string;
  /** Estación del andén. */
  station: StationId;
  /** Nº de llegada a este andén en la run (0, 1, 2…). */
  index: number;
  /** Instante de la llegada (s de run). */
  time: number;
  /** Ruta desde este andén: 1 a 4 tramos (la ruta pasa por 2–5 estaciones contando esta). */
  legs: TrainLeg[];
  /** Coches del convoy visto desde el andén (el interior jugable es uno solo). */
  cars: number;
  /** Anomalías de vagón. */
  long: boolean;
  redLight: boolean;
  /** Tren directo de un atajo: nivel al que baja. */
  express?: number;
  /** El último de la run: el único de la fase «Fin». */
  last?: boolean;
  /** El tren de mantenimiento (se conduce desde su cabina; no está en ningún horario). */
  service?: boolean;
}

export type TrainState = 'arriving' | 'dwelling' | 'departing';

/** Duración total de una visita del tren al andén. */
export const VISIT_SECONDS = TRAINS.arriveSeconds + TRAINS.dwellSeconds + TRAINS.departSeconds;

export function parsePlatform(platform: PlatformId): { station: StationId; line: string } {
  const [station, line] = platform.split('/');
  return { station: station as StationId, line: line as string };
}

/**
 * Atajos entre niveles (GDD: «los atajos persistentes reducen el tiempo de llegada a niveles
 * profundos»): con la llave, parte de los trenes de un andén de la estación inicial bajan directos
 * al ancla de un nivel más hondo, es decir, a donde se llega bajando a pie. El más hondo va primero.
 */
export const SHORTCUTS: readonly { key: KeyId; level: number }[] = [
  { key: 'pass_l4', level: 4 },
  { key: 'lever_l2', level: 3 },
];

/** Andén del que salen los trenes directos: el de la primera línea de la estación inicial. */
export function expressPlatform(net: Network): PlatformId {
  return platformsOf(net, net.startStation)[0] as PlatformId;
}

/**
 * Cambia una de cada dos llegadas del andén de origen por un tren directo. Los horarios no se
 * mueven y los trenes normales que quedan se reparten los destinos en el mismo orden que sin
 * atajos, así que la garantía de vuelta se mantiene.
 */
function withExpress(
  net: Network,
  base: TrainArrival[],
  stops: readonly { level: number; to: StationId }[],
): TrainArrival[] {
  const targets = stops.map((s) => ({
    ...s,
    line: parsePlatform(platformsOf(net, s.to)[0]!).line,
  }));
  if (targets.length === 0) return base;

  const { first, every } = TRAINS.express;
  let regular = 0;
  let direct = 0;
  return base.map((a) => {
    if (a.last || a.index < first || (a.index - first) % every !== 0) {
      return { ...a, legs: base[regular++]!.legs };
    }
    const t = targets[direct++ % targets.length]!;
    const leg: TrainLeg = {
      to: t.to,
      line: t.line,
      seconds: a.legs[0]!.seconds,
      sign: 'real', // un atajo que mintiera no se podría aprender
      fake: a.station,
    };
    return { ...a, express: t.level, legs: [leg] };
  });
}

/**
 * Los desvíos (GDD: «con probabilidad de desvíos a otras líneas si hay agujas accionadas»): con la
 * palanca maestra del nivel bajada, algunos trenes que acaban en una estación con otra línea siguen
 * un tramo más por ella. Se añade al final, así que la ruta de la línea no pierde ninguna parada.
 */
function withDetours(
  net: Network,
  runSeed: number,
  base: TrainArrival[],
  line: Line,
  masters: readonly number[],
): TrainArrival[] {
  if (!masters.includes(line.level)) return base;
  return base.map((a) => {
    const at = a.legs[a.legs.length - 1]!.to;
    // Como mucho cinco estaciones por ruta, contando la de partida (GDD)
    if (a.legs.length >= 4) return a;
    const rng = new Random(subSeed(runSeed, `detour:${a.platform}:${a.index}`));
    const others = net.lines.filter((l) => l.id !== line.id && l.stops.includes(at));
    if (!others.length || !rng.chance(TRAINS.detour)) return a;
    const next = rng.pick(others);
    const to = rng.pick(next.stops.filter((s) => s !== at && s !== a.station));
    if (!to) return a;
    const odds = TRAINS.sign[runPhase(a.time)] as { fake: number; broken: number };
    const roll = rng.float();
    const leg: TrainLeg = {
      to,
      line: next.id,
      seconds: Math.round(rng.range(TRAINS.tripSeconds[0], TRAINS.tripSeconds[1])),
      sign: roll < odds.fake ? 'fake' : roll < odds.fake + odds.broken ? 'broken' : 'real',
      fake: rng.pick(next.stops.filter((s) => s !== to)),
    };
    return { ...a, legs: [...a.legs, leg] };
  });
}

/**
 * Todas las llegadas a un andén durante la run. Los destinos salen de un «saco» barajado de las
 * demás paradas de la línea que se vacía antes de repetir: así, en como mucho `paradas − 1`
 * trenes consecutivos hay uno que va a cada una de las otras estaciones de la línea, incluida
 * de la que vienes (garantía de que siempre hay forma de volver).
 *
 * Además (GDD, «garantía de avance»: en menos de 3 trenes ha de haber ruta a algo nuevo), dos
 * trenes seguidos pasan entre los dos por todas las paradas: cada uno recoge lo que se dejó el
 * anterior. Así cualquier estación de la línea está como mucho a dos trenes.
 */
export function planArrivals(
  net: Network,
  runSeed: number,
  platform: PlatformId,
  /** Llaves del llavero: abren los atajos (`SHORTCUTS`). */
  keys: readonly KeyId[] = [],
  /** Niveles con la palanca maestra de su sala de control bajada. */
  masters: readonly number[] = [],
): TrainArrival[] {
  const { station, line: lineId } = parsePlatform(platform);
  const line = net.lines.find((l) => l.id === lineId);
  if (!line || !line.stops.includes(station)) return [];
  const others = line.stops.filter((s) => s !== station);
  if (others.length === 0) return [];

  const rng = new Random(subSeed(runSeed, `trains:${platform}`));
  const out: TrainArrival[] = [];
  let bag: StationId[] = [];
  /** Paradas del tren anterior. */
  let served: StationId[] = [];
  let time = rng.range(TRAINS.firstArrival[0], TRAINS.firstArrival[1]);

  const finStart = TRAINS.phaseStarts[4];
  let last = false;
  while (!last) {
    // En la fase «Fin» solo pasa uno más, y nunca encima del anterior
    last = time >= finStart;
    if (last) {
      const before = out[out.length - 1]?.time ?? 0;
      const [lo, hi] = TRAINS.lastTrain.after;
      time = Math.max(
        before + VISIT_SECONDS + TRAINS.lastTrain.margin,
        finStart + rng.range(lo, hi),
      );
    }
    const phase = runPhase(time);
    if (bag.length === 0) bag = rng.shuffle(others);
    const first = bag.pop() as StationId;
    // Tramos extra: paradas distintas que no repiten la primera, las que se dejó el anterior antes
    const rest = rng.shuffle(others.filter((s) => s !== first));
    const missing = rest.filter((s) => out.length > 0 && !served.includes(s));
    const most = Math.min(4, others.length);
    // Con la mitad de las paradas como poco, lo que se deja uno cabe siempre en el siguiente
    const legCount = Math.max(rng.int(Math.ceil(others.length / 2), most), missing.length + 1);
    const stops = [first, ...missing, ...rest.filter((s) => !missing.includes(s))].slice(
      0,
      Math.min(legCount, most),
    );
    served = stops;
    const odds = TRAINS.sign[phase] as { fake: number; broken: number };
    const legs: TrainLeg[] = stops.map((to) => {
      const roll = rng.float();
      const sign: SignMode =
        roll < odds.fake ? 'fake' : roll < odds.fake + odds.broken ? 'broken' : 'real';
      return {
        to,
        seconds: Math.round(rng.range(TRAINS.tripSeconds[0], TRAINS.tripSeconds[1])),
        sign,
        fake: rng.pick(line.stops.filter((s) => s !== to)),
      };
    });
    out.push({
      platform,
      line: lineId,
      station,
      index: out.length,
      time,
      legs,
      // Con su propia semilla: así no se altera nada de lo ya sorteado en esta función
      cars: new Random(subSeed(runSeed, `cars:${platform}:${out.length}`)).int(
        TRAINS.cars[0],
        TRAINS.cars[1],
      ),
      long: rng.chance(TRAINS.longCarChance),
      redLight: rng.chance(TRAINS.redLightChance[phase] as number) || last,
      ...(last && { last }),
    });
    const [lo, hi] = TRAINS.gaps[phase] as readonly [number, number];
    time += rng.range(lo, hi);
  }
  const routed = withDetours(net, runSeed, out, line, masters);
  return withExpress(net, routed, expressStops(net, platform, keys, masters));
}

/** A dónde salen trenes directos desde un andén: los atajos y las palancas maestras. */
export function expressStops(
  net: Network,
  platform: PlatformId,
  keys: readonly KeyId[],
  masters: readonly number[] = [],
): { level: number; to: StationId }[] {
  if (platform === expressPlatform(net))
    return SHORTCUTS.filter((s) => keys.includes(s.key)).map((s) => ({
      level: s.level,
      to: net.stations.find((st) => st.level === s.level && st.anchor)!.id,
    }));
  // La palanca maestra: desde el primer andén de su sala de control
  if (masters.length === 0) return [];
  return planControlRooms(net)
    .filter((r) => masters.includes(r.level) && platformsOf(net, r.station)[0] === platform)
    .map((r) => ({ level: r.level, to: r.target }));
}

/** El tren que hay en el andén en este instante, si lo hay, y cuánto lleva en su estado (0..1). */
export function trainAt(
  arrivals: readonly TrainArrival[],
  elapsed: number,
  /** Se ignoran las llegadas que empezaron en este instante o antes (p. ej. la que ya se llevó el jugador). */
  hideBefore = -Infinity,
): { arrival: TrainArrival; state: TrainState; progress: number } | null {
  for (const a of arrivals) {
    if (a.time <= hideBefore) continue;
    const t = elapsed - a.time;
    if (t < 0) break; // las llegadas están ordenadas
    if (t >= VISIT_SECONDS) continue;
    if (t < TRAINS.arriveSeconds) {
      return { arrival: a, state: 'arriving', progress: t / TRAINS.arriveSeconds };
    }
    const d = t - TRAINS.arriveSeconds;
    if (d < TRAINS.dwellSeconds) {
      return { arrival: a, state: 'dwelling', progress: d / TRAINS.dwellSeconds };
    }
    return {
      arrival: a,
      state: 'departing',
      progress: (d - TRAINS.dwellSeconds) / TRAINS.departSeconds,
    };
  }
  return null;
}

/** La siguiente llegada que aún no ha empezado (o `null` si ya no quedan en la run). */
export function nextArrival(
  arrivals: readonly TrainArrival[],
  elapsed: number,
): TrainArrival | null {
  return arrivals.find((a) => a.time > elapsed) ?? null;
}

/** Los andenes (estación + línea) de una estación, según el grafo. */
export function platformsOf(net: Network, station: StationId): PlatformId[] {
  return net.lines.filter((l) => l.stops.includes(station)).map((l) => `${station}/${l.id}`);
}

/** Horarios de una run con caché: se calculan una vez por andén. */
export class TrainPlanner {
  private readonly cache = new Map<string, TrainArrival[]>();
  constructor(
    private readonly net: Network,
    /** Llaves que se tienen ahora (pueden cambiar a mitad de run). */
    private readonly keys: () => readonly KeyId[] = () => [],
    private readonly masters: () => readonly number[] = () => [],
  ) {}

  arrivals(runSeed: number, platform: PlatformId): readonly TrainArrival[] {
    const keys = this.keys();
    const masters = this.masters();
    const key = `${runSeed}:${platform}:${keys.join()}:${masters.join()}`;
    let list = this.cache.get(key);
    if (!list) {
      list = planArrivals(this.net, runSeed, platform, keys, masters);
      this.cache.set(key, list);
    }
    return list;
  }
}
