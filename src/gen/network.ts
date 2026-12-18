import { Random, subSeed } from '../core/prng';
import NAMES from './names.json';
import { applyStyles } from './styles';
import type { Edge, Line, Network, Station, StationId } from './types';

/**
 * Generación macro, paso 1: grafo de red (GDD, "Pipeline de generación").
 * Depende solo de `worldSeed`. Cada nivel usa su propia semilla derivada, así que retocar
 * el algoritmo de un nivel no cambia los demás.
 *
 * Reglas (GDD): 5 niveles, 3–6 estaciones por nivel, 2–3 líneas por nivel que recorren
 * varias estaciones, 1–2 conexiones verticales hacia el nivel siguiente.
 */

export const LEVEL_COUNT = 5;

export const NETWORK_RULES = {
  stationsPerLevel: [3, 6],
  linesPerLevel: [2, 3],
  /** Una línea "recorre varias estaciones". */
  minLineStops: 3,
  verticalPerLevel: [1, 2],
  verticalKinds: ['stairs', 'elevator', 'tunnel'] as const,
  verticalKindWeights: [0.5, 0.3, 0.2],
} as const;

/** Estación ancla de cada nivel (hecha a mano). Los nombres viven en `names.json`. */
export const LEVEL_NAMES = NAMES.anchors as readonly string[];

/** Nombres temáticos de relleno de cada nivel (placeholder). Al menos 5 por nivel. */
const STATION_POOLS = NAMES.thematic as readonly (readonly string[])[];

export const stationId = (level: number, index: number): StationId => `s${level}_${index}`;

/** Clave de un camino ignorando el sentido (A-B-C == C-B-A). */
function pathKey(stops: readonly string[]): string {
  const fwd = stops.join('>');
  const rev = [...stops].reverse().join('>');
  return fwd < rev ? fwd : rev;
}

interface LevelGraph {
  stations: Station[];
  lines: Line[];
  edges: Edge[];
}

function buildLevel(level: number, worldSeed: number): LevelGraph {
  const R = NETWORK_RULES;
  const rng = new Random(subSeed(worldSeed, `network:level:${level}`));
  const n = rng.int(R.stationsPerLevel[0], R.stationsPerLevel[1]);
  const names = rng.shuffle(STATION_POOLS[level - 1] as readonly string[]);

  const stations: Station[] = Array.from({ length: n }, (_, i) => ({
    id: stationId(level, i),
    name: i === 0 ? (LEVEL_NAMES[level - 1] as string) : (names[i - 1] as string),
    level,
    style: 'us', // provisional: `applyStyles` lo sortea al final
    anchor: i === 0,
    modules: [],
    joints: [],
    platforms: [],
  }));
  const ids = stations.map((s) => s.id);

  // La primera línea arranca desde el ancla y cubre `firstLen` estaciones; el resto de
  // estaciones se reparte entre las demás líneas, cada una enlazada con lo ya cubierto.
  // Así todo el nivel queda conectado por construcción.
  const lineCount = rng.int(R.linesPerLevel[0], R.linesPerLevel[1]);
  const order = [ids[0] as string, ...rng.shuffle(ids.slice(1))];
  const firstLen = rng.int(R.minLineStops, n);
  const covered = order.slice(0, firstLen);
  const chunks: string[][] = Array.from({ length: lineCount - 1 }, () => []);
  for (const id of order.slice(firstLen)) chunks[rng.int(0, lineCount - 2)]?.push(id);

  const lines: Line[] = [{ id: `l${level}-1`, level, stops: rng.shuffle(covered) }];
  const seen = new Set<string>([pathKey(lines[0]!.stops)]);

  chunks.forEach((chunk, j) => {
    const linkCount = Math.min(rng.int(1, 2), covered.length);
    for (let attempt = 0; ; attempt++) {
      if (attempt > 200)
        throw new Error(`network: no se pudo crear la línea ${j + 2} del nivel ${level}`);
      const links = rng.shuffle(covered).slice(0, linkCount);
      const stops = [...chunk, ...links];
      const spare = rng.shuffle(covered.filter((id) => !stops.includes(id)));
      while (stops.length < R.minLineStops && spare.length) stops.push(spare.pop() as string);
      if (rng.chance(0.4) && spare.length) stops.push(spare.pop() as string);
      const shuffled = rng.shuffle(stops);
      const key = pathKey(shuffled);
      if (seen.has(key)) continue; // no repetir una línea idéntica
      seen.add(key);
      lines.push({ id: `l${level}-${j + 2}`, level, stops: shuffled });
      covered.push(...chunk);
      return;
    }
  });

  const edges: Edge[] = [];
  const byId = new Map(stations.map((s) => [s.id, s]));
  for (const line of lines) {
    for (let i = 0; i < line.stops.length; i++) {
      byId.get(line.stops[i] as string)!.platforms.push(`${line.stops[i]}/${line.id}`);
      if (i > 0) {
        edges.push({
          from: line.stops[i - 1] as string,
          to: line.stops[i] as string,
          kind: 'tunnel',
          line: line.id,
        });
      }
    }
  }
  return { stations, lines, edges };
}

/**
 * Conexiones verticales del nivel `level` al siguiente. Siempre hacia abajo.
 * La primera aterriza en el ancla del nivel inferior; la segunda, en otra estación.
 * Nunca salen del ancla: hay que viajar en tren para encontrar el camino hacia abajo.
 */
function buildVertical(
  level: number,
  upper: Station[],
  lower: Station[],
  worldSeed: number,
): Edge[] {
  const R = NETWORK_RULES;
  const rng = new Random(subSeed(worldSeed, `network:vertical:${level}`));
  const count = rng.int(R.verticalPerLevel[0], R.verticalPerLevel[1]);
  const sources = rng.shuffle(upper.filter((s) => !s.anchor));
  const targets = [lower.find((s) => s.anchor)!, ...rng.shuffle(lower.filter((s) => !s.anchor))];
  return Array.from({ length: count }, (_, i) => ({
    from: (sources[i] as Station).id,
    to: (targets[i] as Station).id,
    kind: rng.weighted(R.verticalKinds, R.verticalKindWeights),
  }));
}

export function generateNetwork(worldSeed: number): Network {
  const levels = Array.from({ length: LEVEL_COUNT }, (_, i) => buildLevel(i + 1, worldSeed));
  const edges = levels.flatMap((l) => l.edges);
  for (let level = 1; level < LEVEL_COUNT; level++) {
    edges.push(
      ...buildVertical(level, levels[level - 1]!.stations, levels[level]!.stations, worldSeed),
    );
  }
  return applyStyles({
    worldSeed,
    stations: levels.flatMap((l) => l.stations),
    lines: levels.flatMap((l) => l.lines),
    edges,
    startStation: stationId(1, 0),
    locks: [],
    keys: [],
    exit: null,
  });
}
