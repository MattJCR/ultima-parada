import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { Flashlight } from '../src/player/flashlight';

const DT = 1 / 30;

/** Diez minutos encendida (sin que se le acabe la pila): tirones y cortes largos. */
function watch(
  tension: number,
  phase: number,
): { dark: number; dropouts: number; longest: number } {
  const light = new Flashlight(new PerspectiveCamera(), 11);
  let dark = 0;
  let dropouts = 0;
  let longest = 0;
  let run = 0;
  for (let i = 0; i < 600 / DT; i++) {
    light.recharge();
    if (light.update(DT, tension, phase)) dropouts++;
    if (light.light.intensity === 0) {
      dark++;
      run += DT;
      longest = Math.max(longest, run);
    } else run = 0;
  }
  return { dark: dark * DT, dropouts, longest };
}

describe('linterna inestable', () => {
  it('con poca tensión y antes del Colapso no falla nunca', () => {
    for (const phase of [0, 1, 2]) expect(watch(0.3, phase).dark).toBe(0);
  });

  it('en el Colapso falla aunque la tensión no llegue a 0,6 (niveles altos)', () => {
    const w = watch(0.31, 3);
    expect(w.dark).toBeGreaterThan(5);
    expect(w.dropouts).toBeGreaterThan(3);
    expect(w.longest).toBeGreaterThan(0.6);
    expect(w.longest).toBeLessThan(2.5);
    // Sigue siendo una linterna: la mayor parte del tiempo alumbra
    expect(w.dark).toBeLessThan(60);
  });

  it('en Fin falla más que en Colapso', () => {
    expect(watch(0.65, 4).dark).toBeGreaterThan(watch(0.31, 3).dark);
  });

  it('se gasta en 6 minutos y no gasta nada con dt 0 (pausa)', () => {
    const light = new Flashlight(new PerspectiveCamera(), 11);
    for (let i = 0; i < 60 / DT; i++) light.update(0, 0.1, 0);
    expect(light.battery).toBe(1);
    for (let i = 0; i < 360 / DT; i++) light.update(DT, 0.1, 0);
    expect(light.battery).toBe(0);
    expect(light.on).toBe(false);
  });

  it('en el vagón no gasta pila pero sigue funcionando', () => {
    const light = new Flashlight(new PerspectiveCamera(), 11);
    for (let i = 0; i < 120 / DT; i++) light.update(DT, 0.1, 0, false);
    expect(light.battery).toBe(1);
    expect(light.light.intensity).toBeGreaterThan(0);
  });

  it('sin pila se apaga sola y con una nueva vuelve a encenderse', () => {
    const light = new Flashlight(new PerspectiveCamera(), 11);
    light.battery = 0.001;
    light.update(1, 0.1, 0);
    expect(light.on).toBe(false);
    light.toggle(); // sin pila no hace nada
    expect(light.on).toBe(false);
    light.recharge(0.7);
    expect(light.on).toBe(true);
    expect(light.battery).toBeCloseTo(0.7);
  });

  it('apagada a mano, una pila nueva no la enciende', () => {
    const light = new Flashlight(new PerspectiveCamera(), 11);
    light.battery = 0.5;
    light.toggle();
    expect(light.on).toBe(false);
    light.recharge(0.3);
    expect(light.on).toBe(false);
  });

  it('apagada no da cortes', () => {
    const light = new Flashlight(new PerspectiveCamera(), 11);
    light.toggle();
    let dropouts = 0;
    for (let i = 0; i < 300 / DT; i++) if (light.update(DT, 0.9, 4)) dropouts++;
    expect(dropouts).toBe(0);
  });
});
