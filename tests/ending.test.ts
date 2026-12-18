import { describe, expect, it } from 'vitest';
import { newSave } from '../src/core/save';
import { SOUND_NAMES } from '../src/audio/synth';
import { LORE } from '../src/gen/lore';
import {
  ENDING_CUES,
  ENDING_SECONDS,
  DRAG_FROM,
  DRAG_TO,
  GRIP_AT,
  REACH_AT,
  SHOVE_AT,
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
    // Sube sin retroceder ni dar saltos, hasta que la empujan
    let before = -Infinity;
    for (const { t, f } of frames()) {
      if (t < SWAP_AT || t >= SHOVE_AT) continue;
      const u = f.camera!.u;
      expect(u).toBeGreaterThanOrEqual(before);
      if (before > -Infinity) expect(u - before).toBeLessThan(0.1);
      before = u;
    }
  });

  it('la Sombra aparece detrás al girarse, siempre por debajo, y llega hasta ti', () => {
    expect(endingFrame(TURN_AT - 0.5).shadow).toBeNull();
    for (const { t, f } of frames()) {
      if (!f.shadow || !f.camera) continue;
      expect(t).toBeGreaterThanOrEqual(TURN_AT);
      expect(f.shadow.u).toBeLessThan(f.camera.u);
      // Siempre sobre algún escalón o rellano
      expect(stairY(f.shadow.u)).toBeGreaterThanOrEqual(0);
    }
    // Se le dobla encima al empujarte, no antes
    expect(endingFrame(SHOVE_AT - 0.1).shadow?.catching).toBeNull();
    expect(endingFrame(SHOVE_AT + 0.2).shadow?.catching).toBeCloseTo(0.2, 5);
    // Llega a una distancia de brazo
    const near = endingFrame(REACH_AT);
    expect(near.camera!.u - near.shadow!.u).toBeLessThan(1.1);
  });

  it('te agarra del hombro, miras la mano y luego su cara, y te empuja: sin cortes a negro', () => {
    expect(endingFrame(REACH_AT - 0.1).grip).toBe(0);
    expect(endingFrame(GRIP_AT).grip).toBeGreaterThan(0.8);
    expect(endingFrame(SHOVE_AT - 0.05).grip).toBe(1);
    // Mirando la mano: la cabeza gira a un lado y baja; después vuelve a su cara
    const hand = endingFrame(GRIP_AT + 1.1).camera!;
    const face = endingFrame(SHOVE_AT - 0.05).camera!;
    expect(hand.pitch).toBeLessThan(face.pitch - 0.4);
    expect(Math.abs(hand.yaw - Math.PI)).toBeGreaterThan(0.5);
    expect(Math.abs(face.yaw - Math.PI)).toBeLessThan(0.1);
    // Suelta el hombro mientras caes
    expect(endingFrame(SHOVE_AT + 1).grip).toBe(0);
    // Del agarre al arrastre nunca se va a negro del todo: la caída se ve
    for (const { t, f } of frames())
      if (t > GRIP_AT && t < DRAG_TO - 1.4) expect(f.fade).toBeLessThan(0.7);
    // Y cae de espaldas: la cabeza se echa atrás y los ojos bajan
    const lying = endingFrame(DRAG_FROM - 0.2).camera!;
    expect(lying.pitch).toBeGreaterThan(0.9);
    expect(lying.eye).toBeLessThan(0.5);
  });

  it('te arrastra hacia dentro, despacio y suave, hasta cruzar el rellano', () => {
    let lowest = Infinity;
    let top = 0;
    let spin = 0;
    let previous = endingFrame(DRAG_FROM).camera!;
    for (let t = DRAG_FROM + 0.02; t <= DRAG_TO; t += 0.02) {
      const c = endingFrame(t).camera!;
      // Nunca da la vuelta atrás, y ni un metro por segundo de más
      expect(c.u).toBeLessThanOrEqual(previous.u + 1e-9);
      top = Math.max(top, (previous.u - c.u) / 0.02);
      // Ni gira la cámara a lo loco: radianes por segundo, en cualquiera de los tres ejes
      spin = Math.max(
        spin,
        Math.abs(c.yaw - previous.yaw) / 0.02,
        Math.abs(c.pitch - previous.pitch) / 0.02,
        Math.abs(c.roll - previous.roll) / 0.02,
      );
      lowest = Math.min(lowest, c.u);
      expect(c.eye).toBeLessThan(0.5);
      previous = c;
    }
    expect(top).toBeLessThan(2.1);
    expect(spin).toBeLessThan(2.6);
    expect(lowest).toBeLessThan(0);
    expect(lowest).toBeGreaterThan(-LANDING_BELOW);
    // Para entonces ya no hay Sombra a la vista: mira escalera arriba, hacia la luz
    expect(endingFrame(DRAG_TO - 1).camera!.yaw).toBeCloseTo(0, 5);
  });

  it('los tubos se apagan uno tras otro y el de abajo el último', () => {
    expect(tubeLevel(0, 8, 12, 1)).toBe(1);
    expect(tubeLevel(13, 8, 12, 1)).toBeLessThan(0.1);
    const at = (t: number): readonly number[] => endingFrame(t).tubes;
    expect(at(5)).toEqual([1, 1, 1]);
    expect(at(14.5)[0]).toBe(1);
    expect(at(14.5)[1]).toBeLessThan(0.1);
    expect(at(14.5)[2]).toBeLessThan(0.1);
    expect(at(25)[0]).toBe(1);
    expect(at(DRAG_TO + 0.5)[0]).toBeLessThan(0.1);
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
