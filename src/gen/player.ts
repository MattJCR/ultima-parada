import { Random, subSeed } from '../core/prng';
import NAMES from './names.json';

/**
 * El nombre del personaje: uno por partida (`worldSeed`). Se descubre al sacar el billete, pero la
 * megafonía puede llamar por él antes. Los nombres son cortos, sirven para quien sea y tienen
 * lectura en japonés y en ruso (`nameReadings.json`) para que se pregraben en los cinco idiomas.
 */
export function playerName(worldSeed: number): string {
  return new Random(subSeed(worldSeed, 'player-name')).pick(NAMES.players);
}

/** Donde los textos dicen «{name}» (o, en los antiguos, «{nombre}»). */
export const withName = (text: string, name: string): string =>
  text.replaceAll('{name}', name).replaceAll('{nombre}', name);
