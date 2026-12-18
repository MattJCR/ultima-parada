import { describe, expect, it } from 'vitest';
import {
  createMinigame,
  MINIGAME_KINDS,
  Pipes,
  Sequence,
  type Minigame,
} from '../src/gen/minigames';

const SEEDS = 500;

/** Resuelve un puzle pulsando lo que dice `hint()`. Devuelve las pulsaciones, o -1 si no acaba. */
function solve(game: Minigame): number {
  let presses = 0;
  for (let step = 0; step < 4000; step++) {
    if (game.solved) return presses;
    game.update(0.02);
    const target = game.hint();
    if (target === null) continue;
    expect(game.press(target), `${game.kind} objetivo ${target}`).toBe('ok');
    presses++;
  }
  return -1;
}

describe('minipuzles', () => {
  it.each(MINIGAME_KINDS)('%s: empieza sin resolver y siempre tiene solución corta', (kind) => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const game = createMinigame(kind, seed);
      expect(game.solved, `semilla ${seed}`).toBe(false);
      const presses = solve(game);
      expect(presses, `semilla ${seed}`).toBeGreaterThan(0);
      expect(presses, `semilla ${seed}`).toBeLessThanOrEqual(30);
    }
  });

  it.each(MINIGAME_KINDS)('%s: la misma semilla da el mismo puzle', (kind) => {
    expect(createMinigame(kind, 7)).toEqual(createMinigame(kind, 7));
  });

  it('las tuberías no traen el agua puesta', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const game = createMinigame('pipes', seed) as Pipes;
      expect(game.solved).toBe(false);
    }
  });

  it('la botonera no admite pulsaciones mientras enseña, y fallar repite la ronda', () => {
    const game = createMinigame('sequence', 3) as Sequence;
    expect(game.press(0)).toBe('none');
    while (game.playing) game.update(0.05);
    expect(game.press((game.hint()! + 1) % 4)).toBe('wrong');
    expect(game.playing).toBe(true);
    expect(game.round).toBe(0);
  });

  it('fallar en la cerradura hace retroceder un bombín', () => {
    const game = createMinigame('lock', 3);
    if (game.kind !== 'lock') throw new Error('tipo');
    while (game.hint() === null) game.update(0.01);
    expect(game.press()).toBe('ok');
    while (Math.abs(game.marker - game.zones[1]!.centre) < game.zones[1]!.width) game.update(0.01);
    expect(game.press()).toBe('wrong');
    expect(game.pin).toBe(0);
  });
});
