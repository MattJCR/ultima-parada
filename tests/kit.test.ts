import { FLOOR_H } from '../src/gen/geometry';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { KIT_PIECES, lampFor, pillarFor, type Placement } from '../src/world/kitSpec';
import { SHADOW_JOINTS } from '../src/world/shadowSpec';
import { STYLE_IDS } from '../src/gen/styles';
import {
  computeStationGeometry,
  PIT_DEPTH,
  type Box,
  type StationGeometry,
} from '../src/world/stationGeometry';

/**
 * El kit (`kit.glb`, generado por `npm run art:kit`) tiene que cuadrar con lo que el juego da por
 * hecho: nombres, color de vértice, tamaño de cada pieza y que lo colocado quepa en su sitio.
 */

interface Info {
  min: [number, number, number];
  max: [number, number, number];
  triangles: number;
  attributes: string[];
}

function readKit(): Map<string, Info> {
  const file = readFileSync('public/assets/models/kit.glb');
  const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8'));
  const out = new Map<string, Info>();
  for (const node of json.nodes) {
    const info: Info = {
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
      triangles: 0,
      attributes: [],
    };
    // Las piezas se colocan por su origen: el objeto no puede traer su propia transformación
    expect(node.translation ?? node.rotation ?? node.scale, node.name).toBeUndefined();
    for (const p of json.meshes[node.mesh].primitives) {
      info.triangles += json.accessors[p.indices].count / 3;
      const pos = json.accessors[p.attributes.POSITION];
      for (let i = 0; i < 3; i++) {
        info.min[i] = Math.min(info.min[i]!, pos.min[i]);
        info.max[i] = Math.max(info.max[i]!, pos.max[i]);
      }
      info.attributes = Object.keys(p.attributes);
    }
    out.set(node.name, info);
  }
  return out;
}

const kit = readKit();
const stations = (seeds: number) =>
  Array.from({ length: seeds }, (_, n) => generateWorld(n + 1).network.stations).flat();

/** Caja en el mundo de una pieza colocada (los giros son siempre de 90°). */
function placedBox(p: Placement): Box {
  const info = kit.get(p.piece)!;
  const [c, s] = [Math.round(Math.cos(p.yaw)), Math.round(Math.sin(p.yaw))];
  const xs: number[] = [];
  const zs: number[] = [];
  for (const x of [info.min[0], info.max[0]])
    for (const z of [info.min[2], info.max[2]]) {
      xs.push(p.x + c * x * (p.sx ?? 1) + s * z);
      zs.push(p.z - s * x * (p.sx ?? 1) + c * z);
    }
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const [y0, y1] = [p.y + info.min[1] * (p.sy ?? 1), p.y + info.max[1] * (p.sy ?? 1)];
  return {
    x: (x0 + x1) / 2,
    y: (y0 + y1) / 2,
    z: (z0 + z1) / 2,
    sx: x1 - x0,
    sy: y1 - y0,
    sz: z1 - z0,
  };
}

const inside = (a: Box, b: Box, tolerance: number): boolean =>
  (['x', 'y', 'z'] as const).every((axis) => {
    const size = `s${axis}` as const;
    return Math.abs(a[axis] - b[axis]) + a[size] / 2 <= b[size] / 2 + tolerance;
  });

describe('kit de piezas', () => {
  it('están todas las piezas, con UV y color de vértice, y son low-poly', () => {
    expect([...kit.keys()].sort()).toEqual([...KIT_PIECES].sort());
    for (const [name, info] of kit) {
      expect(info.attributes, name).toContain('COLOR_0');
      expect(info.attributes, name).toContain('TEXCOORD_0');
      // GDD: props de 300–1.500; los cuerpos son figuras humanas, hasta 2.000 como los personajes
      expect(info.triangles, name).toBeLessThanOrEqual(
        /^(body_|skeleton)/.test(name) ? 2000 : 1500,
      );
    }
    for (const style of STYLE_IDS) {
      expect(kit.has(pillarFor(style))).toBe(true);
      expect(kit.has(`${lampFor(style)}_glow`)).toBe(true);
    }
  });

  it('cada mueble y cada columna caben en el sitio que se les reserva', () => {
    for (const st of stations(8)) {
      const geo: StationGeometry = computeStationGeometry(st);
      // El coche aparcado no es una pieza del kit
      const reserved = geo.props.filter(
        (b) => b.mat.startsWith('deco:') && b.mat !== 'deco:parked_car',
      );
      const furniture = reserved.map((b) => b.mat.slice(5));
      const placed = geo.pieces.filter(
        (p) => furniture.includes(p.piece) || p.piece.startsWith('pillar_'),
      );
      expect(placed.length).toBe(reserved.length);
      for (const p of placed) {
        const mat = p.piece.startsWith('pillar_') ? 'deco:pillar' : `deco:${p.piece}`;
        const box = placedBox(p);
        expect(
          reserved.some((r) => r.mat === mat && inside(box, r, 0.05)),
          `${st.id} ${p.piece} en ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`,
        ).toBe(true);
      }
    }
  });

  it('hay vía bajo cada parada de tren y puertas en cada enlace vertical', () => {
    for (const st of stations(8)) {
      const geo = computeStationGeometry(st);
      // Las de la nave de cocheras van a ras de suelo (ver `tests/yard.test.ts`)
      const tracks = geo.pieces.filter(
        (p) => p.piece === 'track' && Math.abs(((p.y % FLOOR_H) + FLOOR_H) % FLOOR_H) > 0.1,
      );
      for (const stop of geo.trainStops) {
        const under = tracks.some(
          (p) => Math.abs(p.x - stop.position.x) <= 1.5 && Math.abs(p.z - stop.position.z) <= 1.5,
        );
        expect(under, `${st.id} ${stop.platform}`).toBe(true);
      }
      for (const p of tracks) {
        expect(p.y).toBe(-PIT_DEPTH);
        expect(
          geo.pitFloors.some(
            (f) => Math.abs(p.x - f.x) <= f.sx / 2 && Math.abs(p.z - f.z) <= f.sz / 2,
          ),
          `${st.id}: vía fuera del foso en ${p.x}, ${p.z}`,
        ).toBe(true);
      }
      const portals = geo.pieces.filter(
        (p) => p.piece.startsWith('portal_') || p.piece === 'shutter',
      );
      expect(portals.length).toBe(geo.verticals.length);
    }
  });

  it('la Sombra montada es alta, pisa el suelo, sus manos pasan de las rodillas y es low-poly', () => {
    const height = new Map<string, number>([['root', 0]]);
    let top = 0;
    let bottom = Infinity;
    let triangles = 0;
    let fingertips = Infinity;
    for (const j of SHADOW_JOINTS) {
      const y = height.get(j.parent);
      expect(y, `${j.name}: su madre va antes`).toBeDefined();
      height.set(j.name, y! + j.at[1]);
      if (!j.piece) continue;
      const info = kit.get(j.piece)!;
      const k = j.scale?.[1] ?? 1;
      top = Math.max(top, height.get(j.name)! + info.max[1] * k);
      bottom = Math.min(bottom, height.get(j.name)! + info.min[1] * k);
      triangles += info.triangles;
      if (j.piece === 'shadow_finger_b') fingertips = Math.min(fingertips, height.get(j.name)! - k);
    }
    expect(top).toBeGreaterThan(2.2);
    expect(top).toBeLessThan(2.6); // cabe bajo los techos (3 m)
    expect(Math.abs(bottom)).toBeLessThan(0.05);
    expect(fingertips).toBeLessThan(0.45);
    expect(triangles).toBeLessThanOrEqual(2000); // GDD: personajes hasta 2.000
  });
});
