import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { findServiceDoor, type WalkCell } from '../src/world/serviceDoor';
import { computeStationGeometry, type Box } from '../src/world/stationGeometry';

const inside = (b: Box, x: number, y: number, z: number): boolean =>
  Math.abs(b.x - x) < b.sx / 2 && Math.abs(b.y - y) < b.sy / 2 && Math.abs(b.z - z) < b.sz / 2;

/** Dos filas de celdas, cada una un módulo, unidas solo por un extremo. */
const hairpin = (length: number): WalkCell[] =>
  [0, 1].flatMap((row) =>
    Array.from({ length }, (_, i) => ({
      mod: row,
      i,
      j: row,
      f: 0,
      door: true,
      platform: row === 0 && i === 0,
    })),
  );
/** Se pasa de una fila a la otra solo en la última columna. */
const atTheEnd =
  (length: number) =>
  (c: WalkCell, dir: number): boolean =>
    dir % 2 === 0 && c.i === length - 1;

describe('puertas de servicio', () => {
  it('va donde más rodeo ahorra, con el cerrojo en el lado lejano', () => {
    const door = findServiceDoor({ station: 's', cells: hairpin(8), open: atTheEnd(8) })!;
    expect(door.from.i).toBe(0);
    expect(door.saves).toBe(15);
    // La fila 1 es la que queda lejos del andén
    expect(door.lock.side).toEqual({ x: 0, z: 1 });
  });

  it('no pone ninguna si el rodeo no merece la pena', () => {
    expect(findServiceDoor({ station: 's', cells: hairpin(3), open: atTheEnd(3) })).toBeNull();
  });

  const found = { card: 0, bolt: 0 };
  const problems: string[] = [];
  for (let seed = 1; seed <= 25; seed++) {
    for (const station of generateWorld(seed).network.stations) {
      const geo = computeStationGeometry(station);
      const door = geo.doors.find((d) => d.id === 'shortcut');
      if (!door) continue;
      found[door.lock!.kind]++;
      const { center, out } = door;
      const y = center.y ?? 0;
      if (!door.closed.length) problems.push(`${seed} ${station.id}: sin colisión`);
      // Por delante y por detrás hay suelo y sitio para pasar, sin muebles
      for (const s of [-0.7, 0.7]) {
        const x = center.x + out.x * s;
        const z = (center.z ?? 0) + out.z * s;
        for (const h of [0.3, 1, 1.7])
          if (geo.solids.some((b) => inside(b, x, y + h, z)))
            problems.push(`${seed} ${station.id}: tapada a ${h} m`);
        if (!geo.solids.some((b) => inside(b, x, y - 0.05, z)))
          problems.push(`${seed} ${station.id}: sin suelo`);
      }
    }
  }

  it('hay en bastantes estaciones, de las dos clases', () => {
    expect(found.card).toBeGreaterThan(30);
    expect(found.bolt).toBeGreaterThan(30);
  });

  it('se puede cruzar en todas: suelo y paso libre a los dos lados', () => {
    expect(problems).toEqual([]);
  });
});
