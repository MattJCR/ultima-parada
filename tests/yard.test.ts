import { describe, expect, it } from 'vitest';
import { instanceGeometry } from '../src/gen/layout';
import { lootCells } from '../src/gen/loot';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry, PARKED_HEIGHT, type Box } from '../src/world/stationGeometry';

const inside = (box: Box, x: number, z: number): boolean =>
  Math.abs(x - box.x) <= box.sx / 2 && Math.abs(z - box.z) <= box.sz / 2;

describe('cocheras', () => {
  it('cada estación del -4 tiene su nave, con vías a pie y un coche aparcado', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const net = generateWorld(seed).network;
      for (const st of net.stations) {
        const bays = st.modules.filter((m) => instanceGeometry(m)!.def.type === 'depot_bay');
        expect(bays.length, `semilla ${seed} ${st.id}`).toBe(st.level === 4 ? 1 : 0);
        if (st.level !== 4) continue;
        const geo = computeStationGeometry(st);
        const [car] = geo.parked;
        const box = geo.props.find((p) => p.mat === 'deco:parked_car')!;
        expect(geo.parked).toHaveLength(1);
        expect(box.y - box.sy / 2).toBe(car!.y);
        // Las vías de la nave, a ras de suelo: dos líneas de ocho tramos
        const rails = geo.pieces.filter((p) => p.piece === 'track' && p.y === car!.y);
        expect(rails).toHaveLength(16);
        // Nada de lo demás se mete en el coche ni queda botín debajo
        for (const p of geo.props)
          if (p !== box && p.y > car!.y && p.y - p.sy / 2 < car!.y + PARKED_HEIGHT - 0.3)
            expect(inside(box, p.x, p.z), `semilla ${seed} ${st.id}: ${p.mat}`).toBe(false);
        for (const c of lootCells(st))
          if (c.y === car!.y) expect(inside(box, c.x, c.z), `semilla ${seed} ${st.id}`).toBe(false);
      }
    }
  });
});
