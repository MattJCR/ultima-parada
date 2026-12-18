import type { PieceName } from './kitSpec';

/**
 * Esqueleto de la Sombra: qué pieza del kit cuelga de cada articulación y dónde. Las piezas se
 * modelan en `tools/blender/kit.py` con el origen en su articulación; los dedos y los jirones son
 * una misma pieza repetida a distintos tamaños. Sin Three.js, para poder comprobarlo en los tests.
 */

type Triple = readonly [number, number, number];

export interface ShadowJoint {
  name: string;
  /** Articulación de la que cuelga; `root` son los pies. Las madres van antes que las hijas. */
  parent: string;
  /** Posición respecto a la madre (m). */
  at: Triple;
  piece?: PieceName;
  /** Tamaño y giro propios de esta copia de la pieza (no se heredan). */
  scale?: Triple;
  yaw?: number;
}

export const SIDES = [
  { id: 'l', side: -1, length: 1 },
  // El brazo derecho, el del asidero, es un poco más largo
  { id: 'r', side: 1, length: 1.07 },
] as const;

/** Dedos (desplazamiento desde el centro de la palma y largo de cada falange); el último, el pulgar. */
export const FINGERS = [
  { x: -0.031, a: 0.125, b: 0.115 },
  { x: -0.01, a: 0.155, b: 0.15 },
  { x: 0.011, a: 0.145, b: 0.135 },
  { x: 0.032, a: 0.105, b: 0.095 },
  { x: -0.024, a: 0.095, b: 0.085 },
] as const;
export const THUMB = FINGERS.length - 1;

/** Jirones del bajo del abrigo: ángulo alrededor del cuerpo (90° = delante), largo y medio ancho. */
export const SKIRT_STRIPS = [
  { deg: 8, length: 0.26, width: 0.062 },
  { deg: 46, length: 0.44, width: 0.042 },
  { deg: 132, length: 0.38, width: 0.055 },
  { deg: 172, length: 0.22, width: 0.042 },
  { deg: 208, length: 0.46, width: 0.066 },
  { deg: 246, length: 0.3, width: 0.046 },
  { deg: 288, length: 0.52, width: 0.07 },
  { deg: 322, length: 0.34, width: 0.052 },
] as const;

/** Mechones que le cuelgan de la nuca. */
export const HAIR = [
  { at: [-0.082, 0.26, -0.075], length: 0.3, yaw: 0.9 },
  { at: [-0.03, 0.315, -0.1], length: 0.44, yaw: 0.25 },
  { at: [0.035, 0.305, -0.105], length: 0.36, yaw: -0.35 },
  { at: [0.085, 0.245, -0.07], length: 0.26, yaw: -1.0 },
] as const;

function skeleton(): ShadowJoint[] {
  const joints: ShadowJoint[] = [
    { name: 'hips', parent: 'root', at: [0, 1.12, 0], piece: 'shadow_hips' },
    { name: 'abdomen', parent: 'hips', at: [0, 0.14, 0], piece: 'shadow_abdomen' },
    { name: 'chest', parent: 'abdomen', at: [0, 0.22, 0], piece: 'shadow_chest' },
    { name: 'neck', parent: 'chest', at: [0, 0.4, 0.03], piece: 'shadow_neck' },
    { name: 'head', parent: 'neck', at: [0.035, 0.15, 0.066], piece: 'shadow_head' },
    { name: 'jaw', parent: 'head', at: [0, 0.08, 0], piece: 'shadow_jaw' },
  ];
  for (const name of ['coat_fr', 'coat_fl', 'coat_back'] as const)
    joints.push({ name, parent: 'hips', at: [0, 0.14, 0], piece: `shadow_${name}` });
  for (const { id, side, length } of SIDES) {
    joints.push(
      { name: `thigh_${id}`, parent: 'hips', at: [side * 0.095, -0.02, 0], piece: 'shadow_thigh' },
      { name: `shin_${id}`, parent: `thigh_${id}`, at: [0, -0.54, 0.03], piece: 'shadow_shin' },
      {
        name: `shoulder_${id}`,
        parent: 'chest',
        at: [side * 0.255, 0.32, 0],
        piece: 'shadow_upperarm',
        scale: [1, length, 1],
      },
      {
        name: `elbow_${id}`,
        parent: `shoulder_${id}`,
        at: [0, -0.6 * length, 0],
        piece: 'shadow_forearm',
        scale: [1, length, 1],
      },
      {
        name: `wrist_${id}`,
        parent: `elbow_${id}`,
        at: [0, -0.58 * length, 0],
        piece: 'shadow_hand',
      },
    );
    FINGERS.forEach((f, i) => {
      const thumb = i === THUMB;
      joints.push(
        {
          name: `finger_${id}_${i}_a`,
          parent: `wrist_${id}`,
          at: [side * f.x, thumb ? -0.03 : -0.09, thumb ? 0.022 : 0.006],
          piece: 'shadow_finger_a',
          scale: [1, f.a, 1],
        },
        {
          name: `finger_${id}_${i}_b`,
          parent: `finger_${id}_${i}_a`,
          at: [0, -f.a, 0],
          piece: 'shadow_finger_b',
          scale: [1, f.b, 1],
        },
      );
    });
  }
  joints.push({ name: 'strap', parent: 'wrist_r', at: [0, -0.012, 0], piece: 'shadow_strap' });

  /** Un jirón en dos tramos, para que ondee. `yaw` lo pone de cara hacia fuera. */
  const strip = (
    name: string,
    parent: string,
    at: Triple,
    length: number,
    width: number,
    yaw: number,
  ): void => {
    const half = length / 2;
    const scale: Triple = [width, half, width];
    joints.push(
      { name: `${name}_a`, parent, at, piece: 'shadow_strip_a', scale, yaw },
      {
        name: `${name}_b`,
        parent: `${name}_a`,
        at: [0, -half, 0],
        piece: 'shadow_strip_b',
        scale,
        yaw,
      },
    );
  };
  SKIRT_STRIPS.forEach(({ deg, length, width }, i) => {
    const a = (deg * Math.PI) / 180;
    const panel = deg < 90 ? 'coat_fr' : deg < 205 ? 'coat_fl' : 'coat_back';
    const at: Triple = [0.265 * Math.cos(a), -0.57, 0.225 * Math.sin(a) - 0.012];
    strip(`skirt_${i}`, panel, at, length, width, Math.PI / 2 - a);
  });
  HAIR.forEach(({ at, length, yaw }, i) => strip(`hair_${i}`, 'head', at, length, 0.012, yaw));
  return joints;
}

export const SHADOW_JOINTS: readonly ShadowJoint[] = skeleton();
