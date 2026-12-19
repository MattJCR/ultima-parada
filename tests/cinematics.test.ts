import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import {
  CLOSING_CUES,
  CLOSING_SECONDS,
  closingAt,
  closingCuesBetween,
  STANDING_EYE,
  WAKE_CUES,
  WAKE_SECONDS,
  wakePose,
  yawFacing,
} from '../src/systems/cinematics';
import { SOUND_NAMES } from '../src/audio/synth';
import { computeStationGeometry, type WakeBench } from '../src/world/stationGeometry';

const bench: WakeBench = {
  x: 10,
  z: 20,
  nx: 1,
  nz: 0,
  floor: 0,
  board: null,
  spawn: { x: 11.1, y: 0.02, z: 20 },
};

const times = (step: number): number[] =>
  Array.from({ length: Math.ceil(WAKE_SECONDS / step) + 1 }, (_, i) => i * step);

describe('despertar', () => {
  it('empieza a oscuras, tumbado y mirando al techo', () => {
    const p = wakePose(0, bench);
    expect(p.lids).toBe(1);
    expect(p.pitch).toBeGreaterThan(0.8);
    expect(p.y).toBeLessThan(0.8);
  });

  it('acaba de pie en el punto de aparición, mirando a la sala: ahí sigue el control', () => {
    const p = wakePose(WAKE_SECONDS, bench);
    expect(p.x).toBeCloseTo(bench.spawn.x, 6);
    expect(p.z).toBeCloseTo(bench.spawn.z, 6);
    expect(p.y).toBeCloseTo(bench.spawn.y + STANDING_EYE, 6);
    expect(p.yaw).toBeCloseTo(yawFacing(bench.nx, bench.nz), 6);
    expect(p.pitch).toBeCloseTo(0, 6);
    expect(p.roll).toBeCloseTo(0, 6);
    expect(p.lids).toBe(0);
  });

  it('la cámara no da saltos, mire el banco a donde mire', () => {
    for (const [nx, nz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const b = { ...bench, nx, nz, spawn: { x: 10 + nx * 1.1, y: 0.02, z: 20 + nz * 1.1 } };
      let prev = wakePose(0, b);
      for (const t of times(1 / 60)) {
        const p = wakePose(t, b);
        expect(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z)).toBeLessThan(0.04);
        expect(Math.abs(p.yaw - prev.yaw)).toBeLessThan(0.09);
        expect(Math.abs(p.pitch - prev.pitch)).toBeLessThan(0.06);
        prev = p;
      }
    }
  });

  it('los ojos parpadean antes de abrirse del todo', () => {
    const lids = times(0.05).map((t) => wakePose(t, bench).lids);
    let closings = 0;
    for (let i = 2; i < lids.length; i++)
      if (lids[i - 1]! <= lids[i - 2]! && lids[i]! > lids[i - 1]!) closings++;
    expect(closings).toBeGreaterThanOrEqual(2);
  });

  it('la estación inicial tiene su banco y las demás no', () => {
    const net = generateWorld(7).network;
    for (const station of net.stations.slice(0, 4)) {
      const geo = computeStationGeometry(station, { isStart: station.id === net.startStation });
      if (station.id !== net.startStation) {
        expect(geo.wakeBench).toBeNull();
        continue;
      }
      const b = geo.wakeBench!;
      expect(b.spawn).toEqual(geo.spawn);
      expect(Math.hypot(b.spawn.x - b.x, b.spawn.z - b.z)).toBeCloseTo(1.1, 6);
    }
  });

  it('sus sonidos existen y caben en la escena', () => {
    for (const c of WAKE_CUES) {
      expect(SOUND_NAMES).toContain(c.sound);
      expect(c.at).toBeLessThan(WAKE_SECONDS);
    }
  });
});

describe('cierre de la run', () => {
  it('no empieza hasta los últimos segundos', () => {
    expect(closingAt(CLOSING_SECONDS + 1)).toBeNull();
    expect(closingAt(CLOSING_SECONDS)).not.toBeNull();
  });

  it('solo va a peor, y termina a oscuras', () => {
    let prev = closingAt(CLOSING_SECONDS)!;
    for (let r = CLOSING_SECONDS; r >= 0; r -= 0.1) {
      const c = closingAt(r)!;
      expect(c.lightsOut).toBeGreaterThanOrEqual(prev.lightsOut);
      expect(c.ambient).toBeLessThanOrEqual(prev.ambient);
      expect(c.shake).toBeGreaterThanOrEqual(prev.shake);
      expect(c.fade).toBeGreaterThanOrEqual(prev.fade);
      expect(c.flashlight).toBeLessThanOrEqual(prev.flashlight);
      prev = c;
    }
    const end = closingAt(0)!;
    expect(end.lightsOut).toBe(1);
    expect(end.fade).toBe(1);
    expect(end.flashlight).toBe(0);
  });

  it('cada sonido suena una sola vez al avanzar el reloj fotograma a fotograma', () => {
    let heard = 0;
    let before = CLOSING_SECONDS + 1;
    while (before > 0) {
      const after = before - 1 / 60;
      heard += closingCuesBetween(before, after).length;
      before = after;
    }
    expect(heard).toBe(CLOSING_CUES.length);
    for (const c of CLOSING_CUES) expect(SOUND_NAMES).toContain(c.sound);
  });

  it('las juntas se aceleran y un salto de reloj no lo dispara todo de golpe', () => {
    const clacks = CLOSING_CUES.filter((c) => c.sound === 'wheel-clack').map((c) => c.at);
    const first = clacks[0]! - clacks[1]!;
    const last = clacks[clacks.length - 2]! - clacks[clacks.length - 1]!;
    expect(last).toBeLessThan(first / 2);
    expect(closingCuesBetween(45, 1)).toEqual([]);
  });
});
