import { describe, expect, it } from 'vitest';
import { levelLines, nextAtLevel } from '../src/ui/debugOverlay';

const stations = [
  { id: 'a', level: 1 },
  { id: 'b', level: 2 },
  { id: 'c', level: 2 },
];

describe('depuración: ir a un nivel', () => {
  it('lleva a su primera estación y repetir las recorre en círculo', () => {
    expect(nextAtLevel(stations, 2, 'a')).toBe('b');
    expect(nextAtLevel(stations, 2, 'b')).toBe('c');
    expect(nextAtLevel(stations, 2, 'c')).toBe('b');
    expect(nextAtLevel(stations, 2, null)).toBe('b');
    expect(nextAtLevel(stations, 5, 'a')).toBeNull();
  });

  it('lista los cinco niveles y marca dónde estás', () => {
    expect(levelLines(stations, 'c')).toHaveLength(5);
    expect(levelLines(stations, 'c')[1]).toBe('-2  b  [c]');
  });
});
