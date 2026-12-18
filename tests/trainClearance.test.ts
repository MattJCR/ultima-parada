import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import {
  computeStationGeometry,
  vaultHeight,
  PIT_DEPTH,
  type Box,
  type TrainStop,
} from '../src/world/stationGeometry';
import { TRAIN_HALF_ENVELOPE, TRAIN_TOP } from '../src/world/trainMesh';
import type { Placement } from '../src/world/kitSpec';

/**
 * El volumen que barre un tren (todo su corredor, con hojas de puerta y rótulos) no puede tocar
 * nada de la estación: ni paredes, ni techos, ni escaleras, ni muebles, ni piezas del kit.
 */

interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

function readKit(): Map<string, Bounds> {
  const file = readFileSync('public/assets/models/kit.glb');
  const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8'));
  const out = new Map<string, Bounds>();
  for (const node of json.nodes) {
    const b: Bounds = {
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    };
    for (const p of json.meshes[node.mesh].primitives) {
      const pos = json.accessors[p.attributes.POSITION];
      for (let i = 0; i < 3; i++) {
        b.min[i] = Math.min(b.min[i]!, pos.min[i]);
        b.max[i] = Math.max(b.max[i]!, pos.max[i]);
      }
    }
    out.set(node.name, b);
  }
  return out;
}

const kit = readKit();

function placedBox(p: Placement): Box {
  const info = kit.get(p.piece)!;
  const [c, s] = [Math.cos(p.yaw), Math.sin(p.yaw)];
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

/** Volumen barrido por los trenes de una parada: desde encima de los carriles hasta el techo. */
function swept(stop: TrainStop): Box {
  const alongX = stop.arriveDir % 2 === 1;
  const sign = stop.arriveDir < 2 ? 1 : -1;
  const at = alongX ? stop.position.x : stop.position.z;
  const [a, b] = stop.corridor.map((s) => at + sign * s) as [number, number];
  const mid = (a + b) / 2;
  const length = Math.abs(b - a);
  const [y0, y1] = [-PIT_DEPTH + 0.2, TRAIN_TOP];
  const width = TRAIN_HALF_ENVELOPE * 2;
  return {
    x: alongX ? mid : stop.position.x,
    y: (y0 + y1) / 2,
    z: alongX ? stop.position.z : mid,
    sx: alongX ? length : width,
    sy: y1 - y0,
    sz: alongX ? width : length,
  };
}

/** Cuánto se meten una en otra (m); ≤ 0 = no se tocan. */
const overlap = (a: Box, b: Box): number =>
  Math.min(
    (a.sx + b.sx) / 2 - Math.abs(a.x - b.x),
    (a.sy + b.sy) / 2 - Math.abs(a.y - b.y),
    (a.sz + b.sz) / 2 - Math.abs(a.z - b.z),
  );

const TOL = 0.005;

describe('gálibo de los trenes', () => {
  it('los carriles tampoco se meten en ninguna pared', () => {
    const problems: string[] = [];
    for (let seed = 1; seed <= 120; seed++)
      for (const st of generateWorld(seed).network.stations) {
        const geo = computeStationGeometry(st);
        for (const p of geo.pieces) {
          if (p.piece !== 'track') continue;
          const box = placedBox(p);
          // Solo de lado: los extremos se meten en la pared del fondo del túnel, donde no se ve
          if (box.sx > box.sz) box.sx -= 0.4;
          else box.sz -= 0.4;
          const wall = geo.walls.find((w) => overlap(box, w) > TOL);
          if (wall) problems.push(`semilla ${seed}, ${st.id}: ${box.x}, ${box.z} en ${wall.mat}`);
        }
      }
    expect(problems.slice(0, 10)).toEqual([]);
  }, 600_000);

  it('ningún tren atraviesa paredes, techos, escaleras, muebles ni piezas', () => {
    const problems = new Map<string, string>();
    let stops = 0;
    for (let seed = 1; seed <= 120; seed++) {
      for (const st of generateWorld(seed).network.stations) {
        const geo = computeStationGeometry(st);
        const types = st.modules.map((m) => m.module).filter((m) => m.includes('platform'));
        for (const stop of geo.trainStops) {
          stops++;
          const volume = swept(stop);
          const hit = (kind: string, box: Box): void => {
            if (overlap(volume, box) <= TOL) return;
            const key = `${kind} · ${types.map((t) => t.replace(/^mod_l\d_/, '')).join('+')}`;
            if (!problems.has(key))
              problems.set(
                key,
                `semilla ${seed}, ${st.id}: ${overlap(volume, box).toFixed(2)} m en ` +
                  `${box.x.toFixed(1)}, ${box.y.toFixed(1)}, ${box.z.toFixed(1)}`,
              );
          };
          for (const b of geo.walls) hit(`pared ${b.mat}`, b);
          for (const b of geo.ceilings) hit('techo', b);
          for (const b of geo.floors) hit('suelo', b);
          for (const b of geo.props) if (b.mat !== 'planks') hit(`objeto ${b.mat}`, b);
          for (const b of geo.tilted) hit(`inclinado ${b.mat}`, b);
          for (const p of geo.pieces)
            if (p.piece !== 'track') hit(`pieza ${p.piece}`, placedBox(p));
          // Bóvedas: su arranque no puede bajar del techo del tren
          for (const v of geo.vaults) {
            for (const side of [-TRAIN_HALF_ENVELOPE, 0, TRAIN_HALF_ENVELOPE]) {
              const alongX = stop.arriveDir % 2 === 1;
              const x = alongX ? stop.centre.x : stop.position.x + side;
              const z = alongX ? stop.position.z + side : stop.centre.z;
              if (x <= v.x0 || x >= v.x1 || z <= v.z0 || z >= v.z1) continue;
              if (vaultHeight(v, x, z) < TRAIN_TOP + 0.05)
                problems.set(`bóveda · ${types.join('+')}`, `semilla ${seed}, ${st.id}`);
            }
          }
        }
      }
    }
    expect(stops).toBeGreaterThan(3000);
    expect(Object.fromEntries(problems)).toEqual({});
  }, 600_000);
});
