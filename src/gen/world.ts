import { subSeed } from '../core/prng';
import { generateNetwork } from './network';
import { applyLayout } from './layout';
import { applyProgression } from './progression';
import { validateWorld } from './validate';
import type { Network } from './types';

const MAX_ATTEMPTS = 20;

/**
 * Generación macro completa: grafo → candados y llaves → layout de estaciones, validada con la simulación del jugador.
 * Si no es válida, se regenera con la semilla siguiente (GDD). Con las reglas actuales el primer
 * intento siempre sirve (lo comprueban los tests); el bucle es la red de seguridad.
 */
export function generateWorld(worldSeed: number): { network: Network; attempts: number } {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const seed = attempt === 0 ? worldSeed : subSeed(worldSeed, `retry:${attempt}`);
    const withLayout = applyLayout(applyProgression(generateNetwork(seed), seed), seed);
    if (!withLayout) continue; // alguna estación no cupo: siguiente semilla
    const network = { ...withLayout, worldSeed };
    if (validateWorld(network).length === 0) return { network, attempts: attempt + 1 };
  }
  throw new Error(
    `generateWorld: sin mundo válido tras ${MAX_ATTEMPTS} intentos (semilla ${worldSeed})`,
  );
}
