import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/prng';
import { DOOR_DRIFT } from '../src/core/tension';
import { canDrift, DoorDrift, type DriftDoor, type DriftViewer } from '../src/systems/doorDrift';

// Mirando hacia +x, con una puerta abierta a 5 m a la espalda
const viewer: DriftViewer = { x: 0, y: 0, z: 0, fx: 1, fz: 0 };
const behind: DriftDoor = { id: 'door:1', x: -5, y: 0, z: 0, open: true, blocked: false };

/** Segundos hasta que se cierra, o `null` si no lo hace en `limit`. */
function until(
  phase: number,
  door: DriftDoor,
  drift = new DoorDrift(new Random(3)),
  limit = 120,
): number | null {
  for (let t = 0.1; t <= limit; t += 0.1)
    if (drift.update(0.1, phase, viewer, [door]) === door.id) return t;
  return null;
}

describe('puertas que se cierran solas', () => {
  it('no pasa en Calma ni en Inquietud', () => {
    expect(until(0, behind)).toBeNull();
    expect(until(1, behind)).toBeNull();
  });

  it('desde Deterioro, a la espalda, dentro del plazo de la fase', () => {
    for (const phase of [2, 3, 4]) {
      const [min, max] = DOOR_DRIFT.wait[phase]!;
      const t = until(phase, behind)!;
      expect(t).toBeGreaterThan(min - 0.2);
      expect(t).toBeLessThan(max + 0.2);
    }
  });

  it('nunca a la vista, ni pegada, ni lejos, ni en otra planta, ni con alguien en el umbral', () => {
    expect(canDrift(behind, viewer)).toBe(true);
    expect(canDrift({ ...behind, x: 5 }, viewer)).toBe(false);
    expect(canDrift({ ...behind, x: -1 }, viewer)).toBe(false);
    expect(canDrift({ ...behind, x: -DOOR_DRIFT.far - 1 }, viewer)).toBe(false);
    expect(canDrift({ ...behind, y: 4 }, viewer)).toBe(false);
    expect(canDrift({ ...behind, blocked: true }, viewer)).toBe(false);
    expect(canDrift({ ...behind, open: false }, viewer)).toBe(false);
  });

  it('deja un respiro entre un portazo y el siguiente', () => {
    const drift = new DoorDrift(new Random(5));
    const doors = [behind, { ...behind, id: 'door:2', z: 1 }];
    const at: number[] = [];
    for (let t = 0; t < 120 && at.length < 2; t += 0.1) {
      const id = drift.update(0.1, 4, viewer, doors);
      if (!id) continue;
      at.push(t);
      doors.find((d) => d.id === id)!.open = false;
    }
    expect(at).toHaveLength(2);
    expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(DOOR_DRIFT.rest - 0.2);
  });
});
