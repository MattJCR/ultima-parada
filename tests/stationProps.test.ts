import { CELL, FLOOR_H } from '../src/gen/geometry';
import { instanceGeometry } from '../src/gen/layout';
import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry } from '../src/world/stationGeometry';

const world = (seed: number) => generateWorld(seed).network;

describe('objetos de estación', () => {
  it('casi todas las estaciones llevan objetos de varias clases, y siempre en el mismo sitio', () => {
    let withDecor = 0;
    let total = 0;
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      for (const st of world(seed).stations) {
        const a = computeStationGeometry(st).props.filter((p) => p.mat.startsWith('deco:'));
        const b = computeStationGeometry(st).props.filter((p) => p.mat.startsWith('deco:'));
        expect(b).toEqual(a);
        total++;
        if (a.length > 0) withDecor++;
        for (const p of a) kinds.add(p.mat);
      }
    }
    expect(withDecor / total).toBeGreaterThan(0.9);
    // bancos, máquinas, papeleras, carteles y mobiliario de sala
    for (const k of [
      'deco:bench',
      'deco:vending',
      'deco:bin',
      'deco:poster',
      'deco:crates',
      'deco:desk',
    ])
      expect(kinds.has(k), k).toBe(true);
  });

  it('cada objeto con colisión está dentro de su estación y no flota', () => {
    for (let seed = 1; seed <= 8; seed++) {
      for (const st of world(seed).stations) {
        const geo = computeStationGeometry(st);
        for (const p of geo.props.filter((x) => x.mat.startsWith('deco:'))) {
          expect(p.y - p.sy / 2).toBeGreaterThanOrEqual(-FLOOR_H - 1e-6); // la galería de servicio
          expect(p.x).toBeGreaterThan(geo.bounds.minX);
          expect(p.x).toBeLessThan(geo.bounds.maxX);
          expect(p.z).toBeGreaterThan(geo.bounds.minZ);
          expect(p.z).toBeLessThan(geo.bounds.maxZ);
        }
      }
    }
  });
});

describe('andenes con dos vías', () => {
  it('las estaciones con 2 o más líneas suelen tener una isla con dos trenes independientes', () => {
    let multi = 0;
    let island = 0;
    for (let seed = 1; seed <= 40; seed++) {
      for (const st of world(seed).stations) {
        if (st.platforms.length < 2) continue;
        multi++;
        if (st.modules.some((m) => (m.platforms?.length ?? 0) === 2)) island++;
      }
    }
    expect(multi).toBeGreaterThan(20);
    expect(island / multi).toBeGreaterThan(0.7);
  });
});

describe('muebles en medio de las salas', () => {
  /** La pieza principal de cada sala que la lleva en medio: sin ella la sala no se reconoce. */
  const CENTRE: Record<string, readonly string[]> = {
    generator: ['generator'],
    cafe: ['table_chairs', 'table'],
    break_room: ['table_chairs', 'table'],
    lost_property: ['luggage_pile'],
    civil_defense: ['crates'],
    control_room: ['chair'],
    pump_room: ['pump'],
  };

  it('ninguna sala se queda sin ella por falta de sitio', () => {
    const missing: string[] = [];
    let rooms = 0;
    for (let seed = 1; seed <= 4; seed++) {
      for (const st of world(seed).stations) {
        const { pieces } = computeStationGeometry(st);
        for (const m of st.modules) {
          const g = instanceGeometry(m)!;
          const want = CENTRE[g.def.type];
          if (!want) continue;
          rooms++;
          const xs = g.cells.map((c) => c[0] * CELL);
          const zs = g.cells.map((c) => c[1] * CELL);
          const found = pieces.some(
            (p) =>
              want.includes(p.piece) &&
              p.x >= Math.min(...xs) &&
              p.x <= Math.max(...xs) + CELL &&
              p.z >= Math.min(...zs) &&
              p.z <= Math.max(...zs) + CELL &&
              Math.abs(p.y - g.floor * FLOOR_H) < 1.5,
          );
          if (!found) missing.push(`${seed} ${st.id} ${g.def.type}`);
        }
      }
    }
    expect(rooms).toBeGreaterThan(50);
    expect(missing).toEqual([]);
  });
});
