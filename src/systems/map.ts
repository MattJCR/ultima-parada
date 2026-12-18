import { isLineEdge } from '../gen/graph';
import type { Edge, Network, SaveData, StationId } from '../gen/types';

/**
 * Mapa descubierto (GDD, "Interfaz"): se dibuja en el diario a medida que el jugador descubre
 * estaciones, y las conexiones entre ellas se marcan solo cuando se han recorrido. Persiste entre
 * runs (`SaveData.discoveredStations` y `travelledLinks`). Sin nada de DOM, para poder probarlo.
 */

/** Clave estable de una conexión. Las de línea valen en ambos sentidos; las verticales, no. */
export function linkKey(e: Pick<Edge, 'from' | 'to' | 'line'>): string {
  if (e.line !== undefined) {
    const [a, b] = e.from < e.to ? [e.from, e.to] : [e.to, e.from];
    return `line:${e.line}:${a}-${b}`;
  }
  return `down:${e.from}>${e.to}`;
}

/** Apunta una estación como descubierta. `true` si era nueva (el llamador debe guardar). */
export function discoverStation(save: SaveData, id: StationId): boolean {
  if (save.discoveredStations.includes(id)) return false;
  save.discoveredStations.push(id);
  return true;
}

/** Apunta una conexión recorrida y descubre sus dos extremos. `true` si cambió algo. */
export function travelLink(save: SaveData, edge: Pick<Edge, 'from' | 'to' | 'line'>): boolean {
  const key = linkKey(edge);
  let changed = discoverStation(save, edge.from);
  changed = discoverStation(save, edge.to) || changed;
  if (!save.travelledLinks.includes(key)) {
    save.travelledLinks.push(key);
    changed = true;
  }
  return changed;
}

const EXPRESS = 'express:';

/** Apunta un trayecto en tren directo (atajo entre niveles). `true` si cambió algo. */
export function travelExpress(save: SaveData, from: StationId, to: StationId): boolean {
  const key = `${EXPRESS}${from}>${to}`;
  let changed = discoverStation(save, from);
  changed = discoverStation(save, to) || changed;
  if (!save.travelledLinks.includes(key)) {
    save.travelledLinks.push(key);
    changed = true;
  }
  return changed;
}

/**
 * Aristas que recorre un tren de `line` yendo de la parada `a` a la `b`. Un tramo del viaje puede
 * saltar paradas intermedias de la línea, así que son todas las aristas entre las dos. Vacío si
 * alguna no está en la línea.
 */
export function lineEdgesBetween(net: Network, line: string, a: StationId, b: StationId): Edge[] {
  const stops = net.lines.find((l) => l.id === line)?.stops ?? [];
  const i = stops.indexOf(a);
  const j = stops.indexOf(b);
  if (i < 0 || j < 0) return [];
  const [lo, hi] = i < j ? [i, j] : [j, i];
  const edges: Edge[] = [];
  for (let k = lo; k < hi; k++) {
    const edge = net.edges.find(
      (e) =>
        e.line === line &&
        ((e.from === stops[k] && e.to === stops[k + 1]) ||
          (e.from === stops[k + 1] && e.to === stops[k])),
    );
    if (!edge) return [];
    edges.push(edge);
  }
  return edges;
}

export interface MapNode {
  id: StationId;
  name: string;
  level: number;
  /** Posición normalizada 0..1 (x) dentro de su fila de nivel; la fila es `level`. */
  x: number;
  anchor: boolean;
}

export interface MapLink {
  from: StationId;
  to: StationId;
  kind: Edge['kind'];
  /** Índice de la línea en `net.lines` (para el color), o -1 si es una conexión vertical. */
  line: number;
  vertical: boolean;
  /** Atajo en tren directo entre niveles. */
  express?: boolean;
}

export interface MapView {
  levels: number;
  /** Estaciones descubiertas. */
  nodes: MapNode[];
  /** Conexiones recorridas: se dibujan firmes. */
  links: MapLink[];
  /** Conexiones verticales vistas desde una estación conocida pero aún sin recorrer: solo un trazo corto. */
  stubs: { from: StationId; kind: Edge['kind'] }[];
}

/**
 * Lo que enseña el mapa. Las posiciones salen de la red entera (las estaciones de una fila se
 * reparten por igual entre todas, conocidas o no) para que el dibujo no se mueva al descubrir.
 */
export function mapView(net: Network, save: SaveData): MapView {
  const levels = Math.max(...net.stations.map((s) => s.level));
  const known = new Set(save.discoveredStations);
  const travelled = new Set(save.travelledLinks);

  const nodes: MapNode[] = [];
  for (let level = 1; level <= levels; level++) {
    const row = net.stations.filter((s) => s.level === level);
    row.forEach((s, i) => {
      if (!known.has(s.id)) return;
      nodes.push({
        id: s.id,
        name: s.name,
        level,
        x: row.length === 1 ? 0.5 : i / (row.length - 1),
        anchor: s.anchor,
      });
    });
  }

  const links: MapLink[] = [];
  const stubs: MapView['stubs'] = [];
  for (const e of net.edges) {
    const vertical = !isLineEdge(e);
    if (travelled.has(linkKey(e))) {
      links.push({
        from: e.from,
        to: e.to,
        kind: e.kind,
        line: vertical ? -1 : net.lines.findIndex((l) => l.id === e.line),
        vertical,
      });
    } else if (vertical && known.has(e.from)) {
      stubs.push({ from: e.from, kind: e.kind });
    }
  }
  // Los atajos no son aristas de la red: salen de lo recorrido
  for (const key of save.travelledLinks) {
    if (!key.startsWith(EXPRESS)) continue;
    const [from = '', to = ''] = key.slice(EXPRESS.length).split('>');
    links.push({ from, to, kind: 'tunnel', line: -1, vertical: true, express: true });
  }
  return { levels, nodes, links, stubs };
}
