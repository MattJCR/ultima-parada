import { describe, expect, it } from 'vitest';
import { newSave } from '../src/core/save';
import { generateWorld } from '../src/gen/world';
import { isLineEdge } from '../src/gen/graph';
import {
  discoverStation,
  linkKey,
  lineEdgesBetween,
  mapView,
  travelLink,
} from '../src/systems/map';

const net = generateWorld(42).network;

describe('mapa descubierto', () => {
  it('una partida nueva no enseña nada', () => {
    const v = mapView(net, newSave(42));
    expect(v.nodes).toEqual([]);
    expect(v.links).toEqual([]);
    expect(v.stubs).toEqual([]);
  });

  it('descubrir una estación la pone en el mapa, sin conexiones, una sola vez', () => {
    const save = newSave(42);
    expect(discoverStation(save, net.startStation)).toBe(true);
    expect(discoverStation(save, net.startStation)).toBe(false);
    const v = mapView(net, save);
    expect(v.nodes.map((n) => n.id)).toEqual([net.startStation]);
    expect(v.links).toEqual([]);
  });

  it('una conexión de línea solo se traza al recorrerla y vale en ambos sentidos', () => {
    const edge = net.edges.find(isLineEdge)!;
    const save = newSave(42);
    discoverStation(save, edge.from);
    discoverStation(save, edge.to);
    expect(mapView(net, save).links).toEqual([]); // conocidas las dos, pero sin recorrer
    travelLink(save, { from: edge.to, to: edge.from, line: edge.line }); // al revés
    const v = mapView(net, save);
    expect(v.links).toHaveLength(1);
    expect(linkKey({ from: edge.to, to: edge.from, line: edge.line })).toBe(linkKey(edge));
  });

  it('recorrer una conexión descubre sus dos extremos', () => {
    const edge = net.edges.find(isLineEdge)!;
    const save = newSave(42);
    expect(travelLink(save, edge)).toBe(true);
    expect(travelLink(save, edge)).toBe(false);
    expect(save.discoveredStations).toEqual(expect.arrayContaining([edge.from, edge.to]));
  });

  it('las conexiones verticales son de un sentido y, sin recorrer, solo dejan un trazo', () => {
    const down = net.edges.find((e) => !isLineEdge(e))!;
    const save = newSave(42);
    discoverStation(save, down.from);
    let v = mapView(net, save);
    expect(v.stubs.some((s) => s.from === down.from)).toBe(true);
    expect(v.links).toEqual([]);
    expect(linkKey(down)).not.toBe(linkKey({ from: down.to, to: down.from }));
    travelLink(save, down);
    v = mapView(net, save);
    expect(v.links.some((l) => l.vertical && l.from === down.from && l.to === down.to)).toBe(true);
    expect(v.stubs.some((s) => s.from === down.from && s.kind === down.kind)).toBe(
      net.edges.filter((e) => !isLineEdge(e) && e.from === down.from).length > 1,
    );
  });

  it('las posiciones no cambian al descubrir más estaciones', () => {
    const save = newSave(42);
    const level1 = net.stations.filter((s) => s.level === 1);
    discoverStation(save, level1[1]!.id);
    const before = mapView(net, save).nodes.find((n) => n.id === level1[1]!.id)!.x;
    for (const s of level1) discoverStation(save, s.id);
    const after = mapView(net, save).nodes.find((n) => n.id === level1[1]!.id)!.x;
    expect(after).toBe(before);
  });

  it('un tramo de tren que salta paradas recorre todas las aristas intermedias', () => {
    for (const line of net.lines) {
      const n = line.stops.length;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const edges = lineEdgesBetween(net, line.id, line.stops[i]!, line.stops[j]!);
          expect(edges).toHaveLength(Math.abs(i - j));
        }
      }
    }
    expect(lineEdgesBetween(net, 'no-existe', 's1_0', 's1_1')).toEqual([]);
  });
});
