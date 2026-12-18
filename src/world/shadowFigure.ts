import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random } from '../core/prng';
import { applyPsx } from '../render/psxMaterial';
import { psxTexture } from '../render/textures';
import type { Kit } from './kit';
import { FINGERS, HAIR, SHADOW_JOINTS, SIDES, SKIRT_STRIPS, THUMB } from './shadowSpec';

/**
 * La figura de la Sombra, «el Rezagado». La forma sale del kit de Blender (`tools/blender/kit.py`)
 * y el esqueleto de `shadowSpec.ts`; aquí van el material y la animación.
 *
 * Casi negra y sin que le afecte ninguna luz: el volumen son facetas de un negro azulado, cada una
 * con su tono horneado en el color de vértice. Lleva además un contorno apenas gris al que no afecta
 * la niebla: sin él, a oscuras sería negro sobre negro, y haría daño sin poder verse.
 *
 * Las piezas se juntan en tres mallas con esqueleto rígido (cada vértice sigue un solo hueso, como
 * los personajes de PS1). La pose se calcula a saltos (`STEP`), a propósito: se mueve a tirones.
 *
 * Cómo se comporta (nada de esto cambia sus reglas, que están en `systems/shadow.ts`):
 * - Sola, respira, cambia el peso de pierna, mueve los dedos uno tras otro y tiene espasmos.
 * - Mirada, se queda quieta: el cuerpo no gira y solo la cabeza te sigue; se le va abriendo la boca.
 * - Cerca, dobla las rodillas, se inclina y levanta las manos.
 * - Cuando te coge, se te echa encima con la mandíbula desencajada.
 */

/** El tono de la cara más iluminada; las demás salen de oscurecerlo. */
const BODY_COLOR = 0x23252f;
const RIM_COLOR = 0x20222c;
/** Segundos entre poses: 15 por segundo. */
const STEP = 1 / 15;
/** Cuánto ladea siempre la cabeza (rad). */
const HEAD_TILT = 0.4;
/** A partir de esta distancia (m) empieza a levantar los brazos hacia el jugador. */
const REACH_FROM = 3.4;
/** Hasta dónde (m) respira de forma que se oiga. */
const BREATH_RANGE = 12;

/** Algo que acaba de hacer la figura y que se tiene que oír, al compás de la animación. */
export type ShadowCue =
  'breath' | 'snap' | 'crack' | 'shoulder' | 'claw' | 'chatter' | 'jaw' | 'lunge';

export interface ShadowPose {
  dt: number;
  /** 0..1: cuánto la lleva encima el jugador. */
  stress: number;
  /** Metros hasta el jugador. */
  distance: number;
  /** Ángulo (rad, en Y) desde la figura hacia el jugador. */
  bearing: number;
  /** El jugador la está mirando. */
  seen: boolean;
  /** Viene andando a por él (la persecución). */
  walking?: boolean;
  /** Segundos desde que te cogió, o `null` si no lo ha hecho. */
  catching: number | null;
  /**
   * Un brazo se estira hasta `target` (mundo) y lo agarra con la mano: el hombro del jugador en
   * el final. `weight` (0..1) es cuánto manda sobre la pose de siempre.
   */
  grip?: { target: THREE.Vector3; weight: number };
}

export interface ShadowFigure {
  /** Se coloca y se oculta desde fuera; el giro lo decide la figura. */
  object: THREE.Group;
  joints: ReadonlyMap<string, THREE.Bone>;
  /** Anima un fotograma y devuelve lo que acaba de hacer, para el sonido. */
  update(pose: ShadowPose): readonly ShadowCue[];
  /** La quita sin más (al cambiar de estación). */
  reset(): void;
}

/** La misma forma un poco hinchada según las normales suavizadas: el contorno. */
export function outline(source: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  const geometry = source.clone();
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = source.getAttribute('normal') as THREE.BufferAttribute;
  // El kit trae caras planas (vértices repetidos): sin promediar, el contorno se abre en las aristas
  const sums = new Map<string, THREE.Vector3>();
  const keys: string[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`;
    keys.push(key);
    const sum = sums.get(key) ?? new THREE.Vector3();
    sums.set(key, sum.add(v.fromBufferAttribute(normal, i)));
  }
  for (let i = 0; i < position.count; i++) {
    v.copy(sums.get(keys[i] as string) as THREE.Vector3)
      .normalize()
      .multiplyScalar(thickness);
    position.setXYZ(i, position.getX(i) + v.x, position.getY(i) + v.y, position.getZ(i) + v.z);
  }
  return geometry;
}

/** Grosor del contorno (m): más fino en manos y jirones, para que no se empasten. */
function rimOf(joint: string): number {
  if (/^(finger|skirt|hair|strap|wrist)/.test(joint)) return 0.0055;
  if (/^(shoulder|elbow|thigh|shin)/.test(joint)) return 0.01;
  return 0.015;
}

/** Ruido gris muy apagado (sin destellos): la cara es una señal que no llega. */
function staticTexture(rng: Random): THREE.Texture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const grain = rng.float();
    const value = Math.round(5 + grain * grain * 92);
    data.set([value, value, value + 7, 255], i * 4);
  }
  const texture = psxTexture(new THREE.DataTexture(data, size, size), { crisp: true });
  texture.repeat.set(13 / size, 17 / size); // pocos texeles en la cara: grano grueso
  return texture;
}

/** 0..1 con arranque y parada suaves. */
const ease = (t: number): number => {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Ángulo equivalente entre −π y π. */
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

type Twitch = 'none' | 'snap' | 'crack' | 'shoulder' | 'claw' | 'chatter';

export function createShadowFigure(kit: Kit): ShadowFigure {
  const rng = new Random(1999);
  const grain = staticTexture(rng);
  const black = applyPsx(new THREE.MeshBasicMaterial({ color: BODY_COLOR, vertexColors: true }));
  const face = applyPsx(new THREE.MeshBasicMaterial({ map: grain, fog: false }));
  const rim = applyPsx(
    new THREE.MeshBasicMaterial({ color: RIM_COLOR, side: THREE.BackSide, fog: false }),
  );

  const object = new THREE.Group();
  object.name = 'shadow';
  object.visible = false;
  const figure = new THREE.Group(); // lo que tiembla y se deforma, sin mover los pies del sitio
  object.add(figure);

  // --- Esqueleto ---
  const root = new THREE.Bone();
  figure.add(root);
  const joints = new Map<string, THREE.Bone>([['root', root]]);
  for (const j of SHADOW_JOINTS) {
    const bone = new THREE.Bone();
    bone.name = j.name;
    bone.position.set(j.at[0], j.at[1], j.at[2]);
    joints.get(j.parent)!.add(bone);
    joints.set(j.name, bone);
  }
  figure.updateMatrixWorld(true);
  const bones = [...joints.values()];

  // --- Mallas: cada pieza, en su sitio de reposo y atada a su hueso ---
  const lists: Record<'body' | 'face' | 'rim', THREE.BufferGeometry[]> = {
    body: [],
    face: [],
    rim: [],
  };
  const at = new THREE.Vector3();
  for (const j of SHADOW_JOINTS) {
    if (!j.piece) continue;
    const bone = joints.get(j.name)!;
    const index = bones.indexOf(bone);
    bone.getWorldPosition(at);
    for (const part of kit.get(j.piece) ?? []) {
      const geometry = part.geometry.clone();
      if (j.scale) geometry.scale(j.scale[0], j.scale[1], j.scale[2]);
      if (j.yaw) geometry.rotateY(j.yaw);
      const count = geometry.getAttribute('position').count;
      const skinIndex = new Uint16Array(count * 4);
      const skinWeight = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        skinIndex[i * 4] = index;
        skinWeight[i * 4] = 1;
      }
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
      // El contorno se calcula antes de mover la pieza, y se mueve igual que ella
      const hull = part.slot === 'void' ? outline(geometry, rimOf(j.name)) : null;
      geometry.translate(at.x, at.y, at.z);
      if (part.slot === 'static') lists.face.push(geometry);
      else lists.body.push(geometry);
      if (hull) lists.rim.push(hull.translate(at.x, at.y, at.z));
    }
  }
  const skeleton = new THREE.Skeleton(bones);
  for (const [name, material] of [
    ['body', black],
    ['face', face],
    ['rim', rim],
  ] as const) {
    const list = lists[name];
    if (list.length === 0) continue;
    const mesh = new THREE.SkinnedMesh(mergeGeometries(list, false)!, material);
    mesh.name = `shadow-${name}`;
    mesh.frustumCulled = false; // los brazos salen de la caja de reposo
    mesh.castShadow = true;
    figure.add(mesh);
    mesh.bind(skeleton);
    list.forEach((g) => g.dispose());
  }

  // --- Animación ---
  const rot = (name: string, x: number, y = 0, z = 0): void => {
    joints.get(name)?.rotation.set(x, y, z);
  };
  const hips = joints.get('hips')!;
  const hipsRest = hips.position.clone();

  let time = 0;
  let pending = 0;
  let started = false;
  let facing = 0;
  let look = 0;
  let reach = 0;
  let glitch = 0;
  let untilTwitch = 1.5;
  let twitch: Twitch = 'none';
  let twitchAge = 0;
  let twitchFor = 0;
  let twitchDir = 1;
  let spasmFinger = 0;
  const last = new THREE.Vector3(Infinity, 0, 0);
  /** Se ha movido y todavía no la han mirado: al encontrarla, la señal falla. */
  let unfound = false;
  let cues: ShadowCue[] = [];
  let inhaling = true;
  let gaping = false;
  let lunged = false;

  const nextTwitch = (h: number, stress: number, seen: boolean): void => {
    twitchAge += h;
    if (twitch !== 'none' && twitchAge > twitchFor) twitch = 'none';
    untilTwitch -= h;
    if (untilTwitch > 0 || twitch !== 'none') return;
    const gestureName = rng.pick<Exclude<Twitch, 'none'>>([
      'snap',
      'crack',
      'shoulder',
      'claw',
      'chatter',
    ]);
    twitch = gestureName;
    cues.push(gestureName);
    twitchAge = 0;
    twitchFor = twitch === 'crack' ? 0.9 : twitch === 'snap' ? rng.range(0.07, 0.16) : 0.45;
    twitchDir = rng.chance(0.5) ? 1 : -1;
    spasmFinger = rng.int(0, 9);
    untilTwitch = rng.range(1.6, 4.5) * (1 - 0.6 * stress) * (seen ? 1.6 : 1);
  };

  const solve = (h: number, pose: ShadowPose, moved: boolean): void => {
    const { stress, distance, seen, bearing, catching } = pose;
    time += h;
    // Al cogerte no hay espasmos: nada puede deshacer el gesto de la muerte
    if (catching === null) nextTwitch(h, stress, seen);
    else twitch = 'none';

    // Coge aire al compás del pecho
    const rising = Math.cos(time * 1.25) > 0;
    if (rising && !inhaling && catching === null && distance < BREATH_RANGE) cues.push('breath');
    inhaling = rising;
    if (catching === null) lunged = false;
    else if (!lunged && catching >= 0.85) {
      lunged = true;
      cues.push('lunge');
    }

    const caught = catching === null ? 0 : ease(catching / 0.55);
    const lunge = catching === null ? 0 : ease((catching - 0.85) / 0.45);
    const wanted =
      catching !== null
        ? 1
        : THREE.MathUtils.clamp((REACH_FROM - distance) / (REACH_FROM - 1.7), 0, 1);
    reach = moved ? wanted : reach + (wanted - reach) * Math.min(1, h * 3.5);
    /** Cuánto se permite moverse: mirada, casi nada. */
    const calm = (seen ? 0.2 : 1) * (1 - caught);

    // Hacia dónde mira el cuerpo: sin que la veas, hacia ti; mirada, se queda y gira la cabeza
    let off = wrap(bearing - facing);
    const walking = pose.walking === true && catching === null;
    if (moved || !seen || walking || catching !== null || Math.abs(off) > 1.9) {
      facing = bearing;
      off = 0;
    }
    look += (THREE.MathUtils.clamp(off, -1.15, 1.15) - look) * Math.min(1, h * 2.5);
    object.rotation.y = facing;

    // Fallo de señal: al encontrarla y, con el jugador ya tocado, de vez en cuando. Nunca sin
    // mirarla, que un parpadeo por el rabillo del ojo la delataría
    if (moved) unfound = true;
    if (seen && unfound) {
      glitch = 0.22;
      unfound = false;
    } else if (seen && stress > 0.5 && rng.chance(h * stress * 1.6)) glitch = 0.12;
    glitch = Math.max(0, glitch - h);
    const broken = glitch > 0;

    const snap = twitch === 'snap' ? twitchDir : 0;
    // El «crujido»: la cabeza se vence hacia el otro lado, se queda y vuelve
    const crack =
      twitch === 'crack' ? ease(twitchAge / 0.12) * (1 - ease((twitchAge - 0.6) / 0.3)) : 0;
    const gesture = Math.sin(Math.min(1, twitchAge / twitchFor) * Math.PI);
    const shrug = twitch === 'shoulder' ? gesture : 0;
    const claw = twitch === 'claw' ? gesture : 0;
    const chatter = twitch === 'chatter' ? Math.abs(Math.sin(twitchAge * 55)) : 0;

    const breath = Math.sin(time * 1.25);
    const sway = Math.sin(time * 0.45) * 0.028 * calm;

    // Piernas y cadera: las rodillas se doblan sin que los pies se muevan
    const bend = reach * 0.2 + caught * 0.22 + lunge * 0.12;
    hips.position.set(hipsRest.x + sway, hipsRest.y - 1.1 * (1 - Math.cos(bend)), hipsRest.z);
    rot('hips', 0, 0, sway * 0.7);
    // Al andar, zancada larga y a trompicones, con una pierna que arrastra
    const stride = walking ? Math.sin(time * 6.5) : 0;
    if (walking) hips.position.y -= Math.abs(Math.cos(time * 6.5)) * 0.045;
    for (const { id, side } of SIDES) {
      const swing = stride * side * (side > 0 ? 0.5 : 0.32);
      rot(`thigh_${id}`, -bend + swing, 0, -sway * 1.6);
      rot(`shin_${id}`, bend * 2 + (walking ? Math.max(0, -swing) * 1.3 : 0));
    }

    // Columna
    const belly = reach * 0.1 + caught * 0.22 + lunge * 0.14 + (walking ? 0.16 : 0);
    const chest = 0.05 + breath * 0.022 + reach * 0.1 + caught * 0.24 + lunge * 0.18;
    const neck = 0.04 + reach * 0.12 + caught * 0.14;
    rot('abdomen', belly, 0, -sway * 0.8);
    rot('chest', chest, look * 0.15, Math.sin(time * 0.45 + 1.4) * 0.028 * calm);
    rot('neck', neck, look * 0.35, shrug * 0.12 * twitchDir);

    // Cabeza y mandíbula
    // Al cogerte, la columna ya la dobla sobre ti: la cabeza solo tiene que no pasarse
    const headX = Math.sin(time * 0.6) * 0.05 * calm - reach * 0.08 - caught * 0.05;
    const headZ =
      HEAD_TILT +
      stress * 0.42 +
      snap * 0.38 -
      crack * 1.05 +
      caught * 0.42 +
      (broken ? rng.range(-0.3, 0.3) : 0);
    rot('head', headX, look * 0.6 + snap * 0.45, headZ);
    const jaw = stress * stress * 0.45 + reach * 0.16 + chatter * 0.18 + caught * 0.75;
    rot('jaw', Math.min(1.05, jaw + lunge * 0.3), 0, caught * 0.08);
    // Cruje cuando la abre de más (y no vuelve a sonar hasta que la ha cerrado)
    const open = jaw - chatter * 0.18;
    if (!gaping && open > 0.35) {
      gaping = true;
      cues.push('jaw');
    } else if (gaping && open < 0.2) gaping = false;

    // Brazos, manos y dedos
    for (const { id, side } of SIDES) {
      const phase = side < 0 ? 0 : 2.3;
      const lift = side === twitchDir ? shrug * 0.35 : 0;
      // En la embestida los brazos bajan a rodearte
      const shoulderX =
        Math.sin(time * 0.8 + phase) * 0.05 * calm - reach * 1.05 - caught * 0.3 + lunge * 0.4;
      const spread = 0.075 + breath * 0.014 + stress * 0.22 + reach * 0.16 - lunge * 0.25;
      const shoulderZ = side * (spread + lift * 0.5);
      const elbow = -0.14 - reach * 0.42 - caught * 0.25 - lift - lunge * 0.35;
      const wrist = Math.sin(time * 1.1 + phase) * 0.08 * calm + reach * 0.32 - caught * 0.2;
      rot(`shoulder_${id}`, shoulderX, 0, shoulderZ);
      rot(`elbow_${id}`, elbow, 0, -side * 0.045);
      rot(`wrist_${id}`, wrist, side * reach * 0.5, side * -0.03);

      FINGERS.forEach((f, i) => {
        const thumb = i === THUMB;
        // Uno tras otro, como quien cuenta con los dedos
        const ripple = (0.5 + 0.5 * Math.sin(time * 1.9 - i * 0.85 + phase)) * calm;
        const spasm = spasmFinger === (side < 0 ? 0 : 5) + i || claw > 0.8 ? claw : 0;
        const curl = 0.1 + ripple * 0.3 + reach * 0.28 + spasm * 0.8 - lunge * 0.15;
        const splay = Math.sign(f.x) * Math.abs(f.x) * (stress * 7 + reach * 11 + lunge * 6);
        rot(
          `finger_${id}_${i}_a`,
          -curl * 0.7 - (thumb ? 0.4 : 0),
          0,
          side * (splay - (thumb ? 0.5 : 0)),
        );
        rot(`finger_${id}_${i}_b`, -curl - reach * 0.25, 0, thumb ? side * 0.2 : 0);
      });

      if (side > 0) {
        // El asidero cuelga hacia el suelo, haga lo que haga el brazo
        const lean = belly + chest + shoulderX + elbow + wrist;
        rot(
          'strap',
          -lean + Math.sin(time * 2.1) * 0.13 * (0.3 + calm),
          0,
          -shoulderZ + Math.sin(time * 1.6) * 0.1,
        );
      }
    }

    // Abrigo: los faldones se mecen y los delanteros se apartan al doblar las rodillas
    const wind = 0.4 + calm * 0.6;
    rot('coat_fr', Math.sin(time * 1.3) * 0.022 * wind - bend * 0.55, 0, reach * 0.06);
    rot('coat_fl', Math.sin(time * 1.3 + 2) * 0.022 * wind - bend * 0.55, 0, -reach * 0.06);
    rot('coat_back', Math.sin(time * 1.1 + 4) * 0.028 * wind + reach * 0.08);
    SKIRT_STRIPS.forEach(({ deg }, i) => {
      const a = (deg * Math.PI) / 180;
      const wave = (lag: number, amp: number) => Math.sin(time * 1.7 + i * 0.9 - lag) * amp * wind;
      // Ondean hacia fuera y hacia dentro, y el tramo de abajo va con retraso
      for (const [part, lag, amp] of [
        ['a', 0, 0.08],
        ['b', 1.1, 0.17],
      ] as const) {
        const out = wave(lag, amp) + reach * 0.1;
        rot(`skirt_${i}_${part}`, -out * Math.sin(a), 0, out * Math.cos(a));
      }
    });
    // El pelo cae a plomo por mucho que ladee la cabeza
    const bow = belly + chest + neck + headX;
    HAIR.forEach((_, i) => {
      const drift = (lag: number) => Math.sin(time * 1.15 + i * 1.7 - lag) * (0.4 + calm);
      rot(`hair_${i}_a`, -bow + drift(0) * 0.09, 0, -headZ + drift(0.6) * 0.05);
      rot(`hair_${i}_b`, drift(0.9) * 0.16, 0, drift(1.4) * 0.09);
    });

    grain.offset.set(rng.float(), rng.float());
    face.color.setScalar(0.85 + stress * 0.9 + caught * 0.5);

    const shake = stress * 0.016 + caught * 0.012;
    figure.position.set(
      (rng.float() - 0.5) * shake + (broken ? rng.range(-0.07, 0.07) : 0),
      0,
      (rng.float() - 0.5) * shake,
    );
    figure.scale.set(broken ? rng.range(0.82, 1.28) : 1, broken ? rng.range(0.95, 1.07) : 1, 1);
  };

  // --- Agarrar: un brazo estira la mano hasta un punto del mundo (cinemática del final) ---
  /** La pose de siempre de los huesos del brazo, para mezclar con el agarre en vez de acumularlo. */
  const armBones = SIDES.flatMap(({ id }) => [
    `shoulder_${id}`,
    `elbow_${id}`,
    `wrist_${id}`,
    ...FINGERS.flatMap((_, i) => [`finger_${id}_${i}_a`, `finger_${id}_${i}_b`]),
  ]).map((name) => joints.get(name)!);
  const solved = new Map(armBones.map((b) => [b, b.quaternion.clone()]));
  const curled = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.15, 0, 0));
  const down = new THREE.Vector3(0, -1, 0);
  const tmp = {
    s: new THREE.Vector3(),
    e: new THREE.Vector3(),
    w: new THREE.Vector3(),
    c: new THREE.Vector3(),
    d: new THREE.Vector3(),
    n: new THREE.Vector3(),
    hint: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    ik: new THREE.Quaternion(),
  };

  /** Apunta el eje −Y de `bone` hacia `to` (punto del mundo) y lo mezcla con su pose `weight`. */
  const aim = (bone: THREE.Bone, to: THREE.Vector3, from: THREE.Vector3, weight: number): void => {
    bone.parent!.getWorldQuaternion(tmp.q).invert();
    tmp.d.copy(to).sub(from).normalize().applyQuaternion(tmp.q);
    tmp.ik.setFromUnitVectors(down, tmp.d);
    bone.quaternion.copy(solved.get(bone)!).slerp(tmp.ik, weight);
    bone.updateMatrixWorld(true);
  };

  const grip = (target: THREE.Vector3, weight: number): void => {
    object.updateMatrixWorld(true);
    // Con el brazo de ese lado: el que tiene el hombro más cerca del punto
    const reach = SIDES.map(({ id }) => {
      joints.get(`shoulder_${id}`)!.getWorldPosition(tmp.s);
      return { id, d: tmp.s.distanceTo(target) };
    }).sort((a, b) => a.d - b.d);
    const id = reach[0]!.id;
    const shoulder = joints.get(`shoulder_${id}`)!;
    const elbow = joints.get(`elbow_${id}`)!;
    const wrist = joints.get(`wrist_${id}`)!;
    // Todos los huesos del brazo vuelven a su pose de siempre antes de calcular, o se acumularía
    for (const b of armBones) b.quaternion.copy(solved.get(b)!);
    shoulder.updateMatrixWorld(true);
    shoulder.getWorldPosition(tmp.s);
    elbow.getWorldPosition(tmp.e);
    wrist.getWorldPosition(tmp.w);
    const upper = tmp.s.distanceTo(tmp.e);
    const fore = tmp.e.distanceTo(tmp.w);
    // La muñeca queda un poco por encima del punto: la mano lo agarra desde arriba, con los
    // dedos colgando hacia abajo
    tmp.c
      .copy(target)
      .add(new THREE.Vector3(0, 0.1, 0))
      .sub(tmp.s);
    const far = Math.min(
      Math.max(tmp.c.length(), Math.abs(upper - fore) + 0.02),
      (upper + fore) * 0.995,
    );
    tmp.c.normalize();
    // Dos huesos: el codo sale del plano que forman el hombro y el punto, hacia fuera y arriba
    const cosA = (upper * upper + far * far - fore * fore) / (2 * upper * far);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const chest = joints.get('chest')!.getWorldPosition(tmp.hint);
    tmp.hint
      .copy(tmp.s)
      .sub(chest)
      .setY(0)
      .normalize()
      .add(new THREE.Vector3(0, 0.45, 0));
    tmp.n.copy(tmp.hint).addScaledVector(tmp.c, -tmp.hint.dot(tmp.c)).normalize();
    tmp.e
      .copy(tmp.s)
      .addScaledVector(tmp.c, upper * cosA)
      .addScaledVector(tmp.n, upper * sinA);
    tmp.w.copy(tmp.s).addScaledVector(tmp.c, far);
    const wanted = tmp.w.clone();
    const elbowAt = tmp.e.clone();
    const from = tmp.s.clone();
    aim(shoulder, elbowAt, from, weight);
    elbow.getWorldPosition(tmp.e);
    aim(elbow, wanted, tmp.e, weight);
    // La mano: los dedos cuelgan hacia abajo, un poco hacia donde mira el brazo
    wrist.getWorldPosition(tmp.w);
    tmp.d.copy(tmp.c).multiplyScalar(0.35).add(down).normalize();
    tmp.n.copy(tmp.w).add(tmp.d);
    aim(wrist, tmp.n, tmp.w, weight);
    // Los dedos se cierran sobre lo que agarran
    for (const [i] of FINGERS.entries())
      for (const part of ['a', 'b'] as const) {
        const bone = joints.get(`finger_${id}_${i}_${part}`)!;
        bone.quaternion.copy(solved.get(bone)!).slerp(curled, weight * 0.85);
      }
  };

  const update = (pose: ShadowPose): readonly ShadowCue[] => {
    cues = [];
    // Ha cambiado de sitio (o acaba de aparecer): se recoloca sin esperar al siguiente paso
    const moved = !started || object.position.distanceToSquared(last) > 0.04;
    last.copy(object.position);
    pending += pose.dt;
    if (!moved && pending < STEP) {
      if (pose.grip) grip(pose.grip.target, pose.grip.weight);
      return cues;
    }
    started = true;
    solve(Math.min(pending, 0.2), pose, moved);
    pending = 0;
    for (const b of armBones) solved.get(b)!.copy(b.quaternion);
    if (pose.grip) grip(pose.grip.target, pose.grip.weight);
    return cues;
  };

  const reset = (): void => {
    started = false;
    gaping = false;
    object.visible = false;
  };

  return { object, joints, update, reset };
}
