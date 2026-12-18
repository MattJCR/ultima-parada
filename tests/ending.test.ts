import { describe, expect, it } from 'vitest';
import { newSave } from '../src/core/save';
import { SOUND_NAMES } from '../src/audio/synth';
import { LORE } from '../src/gen/lore';
import {
  BLACK_UNTIL,
  ENDING_CUES,
  ENDING_SECONDS,
  GRAB_AT,
  SWAP_AT,
  TURN_AT,
  U_START,
  U_STOP,
  WALK_TO,
  creditCards,
  endingCuesBetween,
  endingFrame,
  endingStats,
  playedTime,
  tubeLevel,
} from '../src/systems/ending';
import { HEIGHT, LANDING_BELOW, LENGTH, STEPS, slope, stairY } from '../src/world/exitSpec';

const frames = (): { t: number; f: ReturnType<typeof endingFrame> }[] => {
  const out = [];
  for (let t = 0; t <= ENDING_SECONDS; t += 0.02) out.push({ t, f: endingFrame(t) });
  return out;
};

describe('la salida: cinemática', () => {
  it('todo suena antes de los créditos, y cada cosa una sola vez', () => {
    const heard: number[] = [];
    let t = 0;
    while (t < ENDING_SECONDS) {
      heard.push(...endingCuesBetween(t, t + 0.05).map((c) => c.at));
      t += 0.05;
    }
    expect(heard).toEqual(ENDING_CUES.map((c) => c.at));
    for (const cue of ENDING_CUES) expect(SOUND_NAMES).toContain(cue.sound);
  });

  it('empieza en la sala, con negro en el cambio de escena, y termina en negro', () => {
    expect(endingFrame(0).scene).toBe('room');
    expect(endingFrame(0).fade).toBe(0);
    expect(endingFrame(SWAP_AT - 0.01).fade).toBe(1);
    expect(endingFrame(SWAP_AT).scene).toBe('stairs');
    expect(endingFrame(SWAP_AT).fade).toBe(1);
    expect(endingFrame(ENDING_SECONDS).fade).toBe(1);
    for (const { f } of frames()) {
      expect(f.fade).toBeGreaterThanOrEqual(0);
      expect(f.fade).toBeLessThanOrEqual(1);
    }
  });

  it('la escalera se sube hasta la mitad y la Sombra te coge ahí', () => {
    // A mitad: ni al principio ni cerca de la salida
    expect(U_STOP).toBeGreaterThan(LENGTH * 0.4);
    expect(U_STOP).toBeLessThan(LENGTH * 0.6);
    expect(endingFrame(SWAP_AT + 0.5).camera?.u).toBeCloseTo(U_START, 1);
    expect(endingFrame(WALK_TO + 0.5).camera?.u).toBeCloseTo(U_STOP, 3);
    // Sube sin retroceder ni dar saltos, hasta que la cogen
    let before = -Infinity;
    for (const { t, f } of frames()) {
      if (t < SWAP_AT || t >= GRAB_AT) continue;
      const u = f.camera!.u;
      expect(u).toBeGreaterThanOrEqual(before);
      if (before > -Infinity) expect(u - before).toBeLessThan(0.1);
      before = u;
    }
  });

  it('la Sombra aparece detrás al girarse, siempre por debajo, y te alcanza', () => {
    expect(endingFrame(TURN_AT - 0.5).shadow).toBeNull();
    let reached = false;
    for (const { t, f } of frames()) {
      if (!f.shadow || !f.camera) continue;
      expect(t).toBeGreaterThanOrEqual(TURN_AT);
      expect(f.shadow.u).toBeLessThan(f.camera.u);
      // Siempre sobre algún escalón o rellano
      expect(stairY(f.shadow.u)).toBeGreaterThanOrEqual(0);
      if (f.shadow.catching !== null) {
        expect(t).toBeGreaterThan(GRAB_AT - 0.1);
        reached = true;
      }
    }
    expect(reached).toBe(true);
    // Te coge: corte a negro, y de ahí a la escalera arrastrada
    expect(endingFrame(GRAB_AT + 0.2).fade).toBe(1);
    expect(endingFrame(BLACK_UNTIL - 0.01).fade).toBe(1);
    expect(endingFrame(BLACK_UNTIL + 0.4).fade).toBeLessThan(1);
  });

  it('te arrastra hacia dentro: de vuelta escalera abajo, hasta cruzar el rellano', () => {
    let before = Infinity;
    let lowest = Infinity;
    for (const { t, f } of frames()) {
      if (t < BLACK_UNTIL || !f.camera) continue;
      expect(f.shadow).toBeNull();
      expect(f.camera.u).toBeLessThanOrEqual(before + 1e-9);
      before = f.camera.u;
      lowest = Math.min(lowest, f.camera.u);
      // Tumbada: los ojos casi a ras de suelo
      expect(f.camera.eye).toBeLessThan(0.4);
    }
    expect(lowest).toBeLessThan(0);
    expect(lowest).toBeGreaterThan(-LANDING_BELOW);
  });

  it('los tubos se apagan uno tras otro y el de abajo el último', () => {
    expect(tubeLevel(0, 8, 12, 1)).toBe(1);
    expect(tubeLevel(13, 8, 12, 1)).toBeLessThan(0.1);
    const at = (t: number): readonly number[] => endingFrame(t).tubes;
    expect(at(5)).toEqual([1, 1, 1]);
    expect(at(14.5)[0]).toBe(1);
    expect(at(14.5)[1]).toBeLessThan(0.1);
    expect(at(14.5)[2]).toBeLessThan(0.1);
    expect(at(22)[0]).toBeLessThan(0.1);
  });

  it('la cámara va sobre la rampa, a la altura de los ojos', () => {
    expect(slope(0)).toBe(0);
    expect(slope(LENGTH)).toBe(HEIGHT);
    expect(stairY(LENGTH - 0.01)).toBeCloseTo(HEIGHT);
    expect(stairY(-1)).toBe(0);
    expect(STEPS).toBeGreaterThan(30);
    for (const { f } of frames()) {
      if (!f.camera) continue;
      expect(f.camera.eye).toBeGreaterThan(0.05);
      expect(f.camera.eye).toBeLessThan(1.7);
    }
  });
});

describe('el recuento y los créditos', () => {
  it('cuenta solo las notas del catálogo, las veces en el banco, el tiempo y las capturas', () => {
    const save = newSave(7);
    const note = LORE[0]!;
    save.journal.push(
      { id: note.id, kind: 'note', text: note.text, runDiscovered: 1 },
      { id: 'pista:x', kind: 'hint', text: '…', runDiscovered: 2 },
    );
    save.discoveredStations.push('s1_0', 's1_1');
    save.travelledLinks.push('a', 'b', 'c');
    save.stats = { seconds: 7200, caught: 2 };
    const lines = endingStats(save, 3, 1500, 20);
    expect(lines[0]).toBe('Has despertado 3 veces en el banco.');
    expect(lines[1]).toBe('Tiempo en las vías: 2 h 25 min');
    expect(lines[2]).toBe('La Sombra te ha cogido 2 veces.');
    expect(lines[3]).toBe('Tramos de la red recorridos: 3');
    expect(lines[4]).toMatch(/^Notas y objetos: 1 de \d+$/);
    expect(lines[5]).toBe('Estaciones visitadas: 2 de 20');
  });

  it('el tiempo se redondea a minutos', () => {
    expect(playedTime(0)).toEqual({ hours: 0, minutes: 0 });
    expect(playedTime(3600 * 5 + 90)).toEqual({ hours: 5, minutes: 2 });
    expect(playedTime(3599)).toEqual({ hours: 1, minutes: 0 });
  });

  it('los créditos: gracias, recuento, autoría y despertar, cada uno con su tiempo', () => {
    const cards = creditCards(['uno', 'dos']);
    expect(cards).toHaveLength(4);
    expect(cards[0]!.lines.join(' ')).toMatch(/Gracias por jugar/);
    expect(cards[1]!.lines).toEqual(['uno', 'dos']);
    expect(cards.at(-1)!.lines).toHaveLength(3);
    for (const c of cards) expect(c.seconds).toBeGreaterThan(3);
  });
});
