import { describe, expect, it } from 'vitest';
import { validateWorld } from '../src/gen/validate';
import { generateWorld } from '../src/gen/world';
import { computeStationGeometry } from '../src/world/stationGeometry';

/**
 * Validación de semillas (GDD, «Herramientas»): genera cada mundo, comprueba sus reglas y construye
 * todas sus estaciones. En las pruebas normales mira unas pocas; `npm run validate:seeds` revisa las
 * que se pidan (variables `SEEDS` = cuántas y `FROM` = la primera) y enseña el resumen.
 */

const COUNT = Number(process.env.SEEDS ?? 0);
const FROM = Number(process.env.FROM ?? 1);

function check(seed: number): { attempts: number; stations: number; problems: string[] } {
  try {
    const { network, attempts } = generateWorld(seed);
    const problems = validateWorld(network);
    for (const st of network.stations) {
      const geo = computeStationGeometry(st, { isStart: st.id === network.startStation });
      if (geo.pieces.length === 0) problems.push(`${st.id}: sin nada dentro`);
    }
    // Las salas con llave y la salida tienen dónde ponerse
    for (const { station, room } of [...network.keys, network.exit!]) {
      const st = network.stations.find((s) => s.id === station)!;
      if (!computeStationGeometry(st).rooms.some((r) => r.kind === room))
        problems.push(`${station}: falta la sala ${room}`);
    }
    return { attempts, stations: network.stations.length, problems };
  } catch (error) {
    return { attempts: 0, stations: 0, problems: [String(error)] };
  }
}

describe('validación de semillas', () => {
  it(
    COUNT ? `${COUNT} semillas desde la ${FROM}` : 'unas cuantas semillas',
    () => {
      const count = COUNT || 5;
      const bad: string[] = [];
      let retried = 0;
      let stations = 0;
      for (let seed = FROM; seed < FROM + count; seed++) {
        const r = check(seed);
        stations += r.stations;
        if (r.attempts > 1) retried++;
        for (const p of r.problems) bad.push(`semilla ${seed}: ${p}`);
      }
      if (COUNT)
        console.log(
          `${count} mundos, ${stations} estaciones · ${retried} necesitaron reintento · ` +
            `${bad.length} problemas`,
        );
      expect(bad).toEqual([]);
    },
    3_600_000,
  );
});
