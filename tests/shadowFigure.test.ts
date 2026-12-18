import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Kit } from '../src/world/kit';
import { KIT_PIECES, type PieceName } from '../src/world/kitSpec';
import { createShadowFigure, type ShadowCue, type ShadowPose } from '../src/world/shadowFigure';
import { SHADOW_JOINTS } from '../src/world/shadowSpec';

/** Un kit de cajas: basta para montar el esqueleto y las mallas sin cargar el `.glb`. */
const kit: Kit = new Map<PieceName, { slot: string; geometry: THREE.BufferGeometry }[]>(
  KIT_PIECES.map((name) => [
    name,
    [{ slot: 'void', geometry: new THREE.BoxGeometry(0.1, 1, 0.1) }],
  ]),
);

const pose = (over: Partial<ShadowPose> = {}): ShadowPose => ({
  dt: 1 / 15,
  stress: 0,
  distance: 9,
  bearing: 0,
  seen: false,
  catching: null,
  ...over,
});

const settle = (over: Partial<ShadowPose>, seconds = 2) => {
  const figure = createShadowFigure(kit);
  figure.update(pose());
  for (let t = 0; t < seconds; t += 1 / 15) figure.update(pose(over));
  return figure;
};

const angle = (figure: ReturnType<typeof settle>, joint: string) =>
  figure.joints.get(joint)!.rotation;

describe('la figura de la Sombra', () => {
  it('monta el esqueleto entero en tres mallas como mucho', () => {
    const figure = createShadowFigure(kit);
    expect(figure.joints.size).toBe(SHADOW_JOINTS.length + 1); // más los pies
    const meshes: THREE.Object3D[] = [];
    figure.object.traverse((o) => o instanceof THREE.SkinnedMesh && meshes.push(o));
    expect(meshes.length).toBeGreaterThanOrEqual(2);
    expect(meshes.length).toBeLessThanOrEqual(3);
  });

  it('sin mirarla se gira hacia ti; mirada, el cuerpo se queda y solo te sigue con la cabeza', () => {
    expect(settle({ bearing: 1 }).object.rotation.y).toBeCloseTo(1, 5);
    const watched = settle({ bearing: 1, seen: true });
    expect(watched.object.rotation.y).toBeCloseTo(0, 5);
    expect(angle(watched, 'head').y).toBeGreaterThan(0.3);
  });

  it('de cerca levanta las manos, dobla las rodillas y los pies no se levantan del suelo', () => {
    const far = settle({ distance: 9 });
    const near = settle({ distance: 1.6 });
    expect(angle(near, 'shoulder_l').x).toBeLessThan(angle(far, 'shoulder_l').x - 0.7);
    expect(angle(near, 'shin_l').x).toBeGreaterThan(angle(far, 'shin_l').x + 0.2);
    near.object.updateMatrixWorld(true);
    // el tobillo, a 0,5 m de la rodilla: sigue a la misma altura que en reposo
    const ankle = near.joints.get('shin_l')!.localToWorld(new THREE.Vector3(0, -0.5, -0.045));
    expect(Math.abs(ankle.y - 0.06)).toBeLessThan(0.05);
  });

  it('cuanto más la miras más abre la boca, y al cogerte la desencaja', () => {
    const calm = angle(settle({ seen: true }), 'jaw').x;
    const stressed = angle(settle({ seen: true, stress: 0.9 }), 'jaw').x;
    const caught = angle(settle({ catching: 1.5 }), 'jaw').x;
    expect(stressed).toBeGreaterThan(calm + 0.2);
    expect(caught).toBeGreaterThan(0.8);
  });

  it('se mueve a saltos: entre pose y pose no cambia nada', () => {
    const figure = createShadowFigure(kit);
    figure.update(pose());
    const before = angle(figure, 'chest').x;
    figure.update(pose({ dt: 0.01 }));
    expect(angle(figure, 'chest').x).toBe(before);
  });

  /** Todo lo que suena durante `seconds` segundos en una misma situación. */
  const cuesOf = (
    figure: ReturnType<typeof settle>,
    over: Partial<ShadowPose>,
    seconds: number,
  ) => {
    const all: ShadowCue[] = [];
    for (let t = 0; t < seconds; t += 1 / 15) all.push(...figure.update(pose(over)));
    return all;
  };

  it('al moverse no hace ni un parpadeo hasta que la miras', () => {
    const figure = settle({});
    const body = figure.object.children[0]!;
    figure.object.position.set(3, 0, 0);
    expect(figure.update(pose())).toEqual([]);
    expect(body.scale.x).toBe(1); // sin mirarla, entera y quieta
    figure.update(pose({ seen: true }));
    expect(body.scale.x).not.toBe(1); // encontrada: la señal falla
  });

  it('sola tiene gestos que se oyen y respira; de lejos la respiración no se oye', () => {
    const near = cuesOf(settle({}), { distance: 6 }, 90);
    for (const c of ['snap', 'crack', 'shoulder', 'claw', 'chatter', 'breath'] as const)
      expect(near).toContain(c);
    expect(cuesOf(settle({}), { distance: 14 }, 20)).not.toContain('breath');
  });

  it('la boca y la embestida suenan una vez al cogerte', () => {
    const figure = settle({});
    const all: ShadowCue[] = [];
    for (let t = 0; t < 3; t += 1 / 15) all.push(...figure.update(pose({ catching: t })));
    expect(all.filter((c) => c === 'jaw')).toHaveLength(1);
    expect(all.filter((c) => c === 'lunge')).toHaveLength(1);
  });
});
