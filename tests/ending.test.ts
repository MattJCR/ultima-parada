import { describe, expect, it } from 'vitest';
import { newSave } from '../src/core/save';
import { LORE } from '../src/gen/lore';
import {
  ENDING_CUES,
  ENDING_SECONDS,
  endingCuesBetween,
  endingFade,
  endingText,
} from '../src/systems/ending';

describe('la salida', () => {
  it('todo suena antes de que salga el resumen, y cada cosa una sola vez', () => {
    const heard: number[] = [];
    let t = 0;
    while (t < ENDING_SECONDS) {
      heard.push(...endingCuesBetween(t, t + 0.05).map((c) => c.at));
      t += 0.05;
    }
    expect(heard).toEqual(ENDING_CUES.map((c) => c.at));
  });

  it('se va a negro antes del último tren', () => {
    expect(endingFade(0)).toBe(0);
    expect(endingFade(ENDING_CUES.at(-1)!.at)).toBe(1);
  });

  it('cuenta solo las notas del catálogo y las veces en el banco', () => {
    const save = newSave(7);
    const note = LORE[0]!;
    save.journal.push(
      { id: note.id, kind: 'note', text: note.text, runDiscovered: 1 },
      { id: 'pista:x', kind: 'hint', text: '…', runDiscovered: 2 },
    );
    save.discoveredStations.push('s1_0', 's1_1');
    const lines = endingText(save, 3, 20);
    expect(lines[2]).toBe('Has despertado 3 veces en el banco.');
    expect(lines[3]).toMatch(/^Notas y objetos: 1 de \d+$/);
    expect(lines[4]).toBe('Estaciones visitadas: 2 de 20');
  });
});
