import { describe, expect, it } from 'vitest';
import { RUN_DURATION } from '../src/core/tension';
import { watchTime, WATCH_START_HOUR, WATCH_STEP_MINUTES } from '../src/systems/watch';

describe('reloj de pulsera', () => {
  it('empieza a la una y no enseña segundos ni minutos sueltos', () => {
    expect(watchTime(0)).toEqual({ hour: WATCH_START_HOUR, minute: 0 });
    expect(watchTime(299)).toEqual({ hour: WATCH_START_HOUR, minute: 0 });
    expect(watchTime(300)).toEqual({ hour: WATCH_START_HOUR, minute: 5 });
    for (let t = 0; t < RUN_DURATION; t += 37)
      expect(watchTime(t).minute % WATCH_STEP_MINUTES).toBe(0);
  });

  it('la aguja larga da una vuelta en toda la run', () => {
    expect(watchTime(RUN_DURATION - 1)).toEqual({ hour: WATCH_START_HOUR, minute: 55 });
    expect(watchTime(RUN_DURATION)).toEqual({ hour: WATCH_START_HOUR + 1, minute: 0 });
  });
});
