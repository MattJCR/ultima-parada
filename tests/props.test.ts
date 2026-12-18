import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry } from '../src/world/stationGeometry';
import { PROPS, planProps, planStashes, worldPoint } from '../src/world/props';
import { planLoot } from '../src/gen/loot';
import { runSeed } from '../src/core/prng';
import { loopSamples, LOOP_GAIN, type LoopKind } from '../src/audio/propSounds';
import type { PieceName } from '../src/world/kitSpec';

/** Medidas de cada pieza del kit (`[min, max]` en x, y, z). */
function readKit(): Map<string, { min: number[]; max: number[] }> {
  const file = readFileSync('public/assets/models/kit.glb');
  const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8'));
  const out = new Map<string, { min: number[]; max: number[] }>();
  for (const node of json.nodes) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const p of json.meshes[node.mesh].primitives) {
      const pos = json.accessors[p.attributes.POSITION];
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i]!, pos.min[i]);
        max[i] = Math.max(max[i]!, pos.max[i]);
      }
    }
    out.set(node.name, { min, max });
  }
  return out;
}
const kit = readKit();

describe('mobiliario que se toca', () => {
  it('las piezas móviles existen y sus puertas cerradas no sobresalen del mueble', () => {
    for (const [piece, defs] of Object.entries(PROPS)) {
      const body = kit.get(piece);
      expect(body, piece).toBeDefined();
      for (const def of defs) {
        if (def.kind !== 'door') continue;
        const door = kit.get(def.piece);
        expect(door, def.piece).toBeDefined();
        const sign = def.mirror ? -1 : 1;
        const xs = [door!.min[0]!, door!.max[0]!].map((x) => def.hinge[0] + sign * x);
        const ys = [door!.min[1]!, door!.max[1]!].map((y) => def.hinge[1] + y);
        expect(Math.min(...xs), `${piece}/${def.piece}`).toBeGreaterThan(body!.min[0]! - 0.02);
        expect(Math.max(...xs), `${piece}/${def.piece}`).toBeLessThan(body!.max[0]! + 0.02);
        expect(Math.min(...ys), `${piece}/${def.piece}`).toBeGreaterThan(-0.02);
        expect(Math.max(...ys), `${piece}/${def.piece}`).toBeLessThan(body!.max[1]! + 0.02);
      }
    }
  });

  it('en las estaciones generadas todo se alcanza desde el suelo y los ids no se repiten', () => {
    const unreachable = new Map<string, string>();
    const used = new Set<PieceName>();
    let total = 0;
    for (let seed = 1; seed <= 25; seed++)
      for (const st of generateWorld(seed).network.stations) {
        const geo = computeStationGeometry(st);
        const list = planProps(geo.pieces, geo.services);
        total += list.length;
        expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
        for (const inst of list) {
          used.add(inst.placement.piece);
          const near = geo.standing.some(
            (p) =>
              inst.aim.y - p.y > -0.1 &&
              inst.aim.y - p.y < 2.4 &&
              Math.hypot(p.x - inst.aim.x, p.z - inst.aim.z) < 2.4,
          );
          if (!near && !unreachable.has(inst.placement.piece))
            unreachable.set(inst.placement.piece, `semilla ${seed}, ${st.id}`);
        }
      }
    expect(total).toBeGreaterThan(10_000);
    expect(Object.fromEntries(unreachable)).toEqual({});
    // Lo que se pidió: máquinas, lavabos, grifos, armarios…
    for (const piece of ['vending', 'ticket', 'sink', 'cabinet', 'locker_bank', 'stall'] as const)
      expect(used, piece).toContain(piece);
  }, 300_000);

  it('donde ya hay un servicio de juego, el mueble no le quita la interacción', () => {
    const panel = { piece: 'electric_panel' as const, x: 0, y: 0, z: 0, yaw: 0 };
    expect(planProps([panel])).toHaveLength(1);
    expect(planProps([panel], [{ x: 0, y: 1.3, z: 0.55 }])).toHaveLength(0);
  });

  it('los puntos giran con la pieza', () => {
    const p = { piece: 'sink' as const, x: 10, y: 4.5, z: 20, yaw: Math.PI / 2 };
    const front = worldPoint(p, [0, 1, 0.5]);
    expect(front.x).toBeCloseTo(10.5);
    expect(front.y).toBeCloseTo(5.5);
    expect(front.z).toBeCloseTo(20);
  });

  it('la cisterna solo se alcanza con la cabina abierta', () => {
    const [door, flush] = planProps([{ piece: 'stall', x: 0, y: 0, z: 0, yaw: 0 }]);
    expect(door!.def.kind).toBe('door');
    expect(flush!.behind).toBe(door!.id);
  });

  it('los bucles de sonido son válidos, se oyen y son repetibles', () => {
    for (const kind of Object.keys(LOOP_GAIN) as LoopKind[]) {
      const data = loopSamples(kind, 8000);
      let peak = 0;
      let sum = 0;
      for (const s of data) {
        expect(Number.isFinite(s)).toBe(true);
        peak = Math.max(peak, Math.abs(s));
        sum += s * s;
      }
      expect(peak, kind).toBeLessThanOrEqual(1);
      expect(Math.sqrt(sum / data.length), kind).toBeGreaterThan(0.01);
      expect(loopSamples(kind, 8000)).toEqual(data);
    }
  });
});

describe('botín guardado en muebles', () => {
  it('parte del botín acaba tras una puerta cercana, uno por hueco y siempre igual', () => {
    let hidden = 0;
    let total = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const net = generateWorld(seed).network;
      const rs = runSeed(seed, 1);
      const loot = planLoot(net, rs);
      for (const station of net.stations) {
        const geometry = computeStationGeometry(station);
        const here = loot.filter((s) => s.station === station.id);
        const stashes = planStashes(here, geometry.pieces, geometry.services, rs);
        expect(planStashes(here, geometry.pieces, geometry.services, rs)).toEqual(stashes);
        total += here.length;
        hidden += stashes.size;
        const doors = [...stashes.values()].map((s) => s.door);
        expect(new Set(doors).size).toBe(doors.length);
        const opens = new Set(planProps(geometry.pieces, geometry.services).map((p) => p.id));
        for (const [id, s] of stashes) {
          const item = here.find((l) => l.id === id)!;
          expect(opens.has(s.door)).toBe(true);
          expect(Math.hypot(s.x - item.x, s.z - item.z)).toBeLessThan(18);
          expect(s.y - item.y).toBeGreaterThan(-0.1);
          expect(s.y - item.y).toBeLessThan(2);
        }
      }
    }
    // Algo se esconde, pero la mayoría sigue a la vista
    expect(hidden / total).toBeGreaterThan(0.03);
    expect(hidden / total).toBeLessThan(0.5);
  });
});
