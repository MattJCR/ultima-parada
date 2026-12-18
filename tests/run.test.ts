import { describe, expect, it } from 'vitest';
import { RunManager } from '../src/core/run';
import { RUN_DURATION } from '../src/core/tension';

describe('reloj de la run', () => {
  // Con semilla explícita no se toca el almacenamiento: se puede usar en Node.
  const make = () => new RunManager(42);

  it('avanza con tick()', () => {
    const r = make();
    r.tick(10);
    expect(r.run.elapsed).toBe(10);
  });

  it('el viaje en tren no cuenta: parado el reloj, ni avanza el tiempo ni la tensión', () => {
    const r = make();
    r.tick(300);
    const before = { elapsed: r.run.elapsed, tension: r.tension };
    r.pause('train');
    expect(r.paused).toBe(true);
    for (let i = 0; i < 60; i++) r.tick(1); // un viaje de 60 s
    expect(r.run.elapsed).toBe(before.elapsed);
    expect(r.tension).toBe(before.tension);
    r.resume('train');
    expect(r.paused).toBe(false);
    r.tick(5);
    expect(r.run.elapsed).toBe(305);
  });

  it('varios motivos de pausa: sigue parado hasta que se levantan todos', () => {
    const r = make();
    r.pause('train');
    r.pause('menu');
    r.resume('train');
    r.tick(10);
    expect(r.run.elapsed).toBe(0);
    r.resume('menu');
    r.tick(10);
    expect(r.run.elapsed).toBe(10);
  });

  it('pausar dos veces por el mismo motivo se levanta con un solo resume', () => {
    const r = make();
    r.pause('train');
    r.pause('train');
    r.resume('train');
    expect(r.paused).toBe(false);
  });

  it('scrub (depuración) no se ve afectado por la pausa', () => {
    const r = make();
    r.pause('train');
    r.scrub(30);
    expect(r.run.elapsed).toBe(30);
  });

  it('se cumple el reloj de la run con viajes por medio: solo cuenta el tiempo fuera del tren', () => {
    const r = make();
    let outside = 0;
    for (let trip = 0; trip < 10; trip++) {
      r.tick(100); // 100 s explorando
      outside += 100;
      r.pause('train');
      r.tick(40); // viaje de 40 s
      r.resume('train');
    }
    expect(r.run.elapsed).toBe(outside);
    expect(r.run.elapsed).toBeLessThan(RUN_DURATION);
  });

  it('al acabar la run se reinician inventario, objetos recogidos y puzles, pero no el llavero', () => {
    const r = make();
    r.run.inventory.push('fuse');
    r.run.collected.push('fuse:0');
    r.run.puzzleState['depot_panel'] = [0, 0, 0, 0];
    r.run.solved.push('depot_panel');
    r.save.persistentUnlocks.push('key:card_blue');
    const before = r.run.runNumber;
    r.endRun();
    expect(r.run.runNumber).toBe(before + 1);
    expect(r.run.inventory).toEqual([]);
    expect(r.run.collected).toEqual([]);
    expect(r.run.puzzleState).toEqual({});
    expect(r.run.solved).toEqual([]);
    expect(r.save.persistentUnlocks).toContain('key:card_blue');
  });

  it('al acabar cada run suma su tiempo a lo que cuenta el final', () => {
    const r = make();
    r.tick(300);
    r.endRun();
    r.tick(120);
    r.endRun();
    expect(r.save.stats.seconds).toBe(420);
  });
});
