import * as THREE from 'three';
import { applyPsx, createPsxMaterial } from '../render/psxMaterial';
import { makeTileTexture, psxTexture } from '../render/textures';
import { tList, t } from '../i18n';
import {
  DOOR,
  EXIT,
  HEADROOM,
  HEIGHT,
  LANDING_ABOVE,
  LANDING_BELOW,
  LENGTH,
  RISE,
  RUN,
  STEPS,
  TUBES,
  WAINSCOT,
  WIDTH,
} from './exitSpec';
import { lineWidth, paintText } from './signFont';

/**
 * La escalera del final (`systems/ending.ts`): un hueco estrecho de hormigón y azulejo verde, con
 * la puerta de la sala abajo y, arriba, una abertura por la que entra una luz fría. Se construye
 * con caras sueltas (no hace falta física: la cámara la lleva la cinemática) y se coloca lejos de
 * cualquier estación (`EXIT_ORIGIN`), de modo que las luces y la niebla de la estación no la tocan.
 *
 * Los ejes de la escalera (`u` hacia arriba, `x` a lo ancho) están en `exitSpec.ts`; en la escena
 * la subida va hacia −z, que es hacia donde mira una cámara con el giro a cero.
 */

/** Dónde está la escalera en el mundo. */
export const EXIT_ORIGIN = new THREE.Vector3(3000, 0, 0);

const HALF = WIDTH / 2;
const TEX = 2;
const base = (u: number): number => (u <= 0 ? 0 : u >= LENGTH ? HEIGHT : (u / RUN) * RISE);

type V = readonly [number, number, number];

/** Acumula caras planas (cuatro puntos) en una malla con UV por proyección de caja. */
class Mesher {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly index: number[] = [];

  /** `facing`: hacia dónde mira la cara; si los puntos van al revés se le da la vuelta. */
  quad(a: V, b: V, c: V, d: V, facing: V): void {
    const ab = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const ac = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = ab.cross(ac).normalize();
    const flip = n.x * facing[0] + n.y * facing[1] + n.z * facing[2] < 0;
    if (flip) n.negate();
    const at = this.position.length / 3;
    const axis = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    const major = axis.indexOf(Math.max(...axis));
    for (const p of [a, b, c, d]) {
      this.position.push(...p);
      this.normal.push(n.x, n.y, n.z);
      const [s, r] = major === 1 ? [p[0], p[2]] : major === 0 ? [p[2], p[1]] : [p[0], p[1]];
      this.uv.push(s / TEX, r / TEX);
    }
    this.index.push(
      ...(flip
        ? [at, at + 2, at + 1, at, at + 3, at + 2]
        : [at, at + 1, at + 2, at, at + 2, at + 3]),
    );
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    return g;
  }
}

/** Un punto de la escalera: lado `x`, altura `y` y distancia `u` a lo largo. */
const at = (x: number, y: number, u: number): V => [x, y, -u];

export interface ExitStairs {
  root: THREE.Group;
  /** Un punto de la escalera en el mundo. */
  world(u: number, y: number, x?: number): THREE.Vector3;
  /** Luz de cada tubo, de abajo arriba (0..1). */
  setTubes(levels: readonly number[]): void;
  /** Brillo de la abertura de arriba (0..1). */
  setExit(level: number): void;
  /** El hombro y el brazo del jugador (un abrigo oscuro), que solo se ven si baja la mirada. */
  setShoulder(at: THREE.Vector3 | null): void;
  dispose(): void;
}

/** Un cartel verde de salida con la fuente de píxeles. */
function exitSign(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 20;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0c4a2a';
  ctx.fillRect(0, 0, 64, 20);
  ctx.strokeStyle = '#e8f4e0';
  ctx.strokeRect(1.5, 1.5, 61, 17);
  ctx.fillStyle = '#f2fff0';
  const text = t('ending.sign');
  paintText(ctx, text, Math.floor((64 - lineWidth(text)) / 2), 6);
  return psxTexture(new THREE.CanvasTexture(canvas), { crisp: true });
}

/** Lo que alguien escribió en la pared, descolorido: el aviso de las pantallas, a mano. */
function scrawl(): THREE.Texture {
  const lines = tList('tv.message.5');
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 8 + lines.length * 9;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#7d1c14';
  lines.forEach((line, i) =>
    paintText(ctx, line, Math.floor((64 - lineWidth(line)) / 2), 4 + i * 9),
  );
  // Chorretes de pintura bajo las letras
  for (const x of [9, 22, 37, 51]) ctx.fillRect(x, canvas.height - 6, 1, 5);
  return psxTexture(new THREE.CanvasTexture(canvas), { crisp: true });
}

/** El resplandor de la abertura: casi blanco, un poco azul, más frío hacia los bordes. */
function glow(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(16, 14, 2, 16, 16, 20);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.6, '#cfdcff');
  gradient.addColorStop(1, '#7f94c8');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  return psxTexture(new THREE.CanvasTexture(canvas));
}

export function buildExitStairs(): ExitStairs {
  const root = new THREE.Group();
  root.name = 'exit-stairs';
  root.position.copy(EXIT_ORIGIN);
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => (disposables.push(x), x);

  const tile = own(makeTileTexture({ base: [64, 98, 84], seed: 11, tile: 16, noise: 10 }));
  const paint = own(makeTileTexture({ base: [150, 146, 126], seed: 12, tile: 0, noise: 14 }));
  const floorTex = own(makeTileTexture({ base: [96, 93, 90], seed: 13, tile: 0, noise: 16 }));
  const ceilTex = own(makeTileTexture({ base: [112, 110, 100], seed: 14, tile: 0, noise: 12 }));
  const mat = (map: THREE.Texture) => own(createPsxMaterial({ map, side: THREE.FrontSide }));
  const meshers = {
    tile: new Mesher(),
    paint: new Mesher(),
    floor: new Mesher(),
    ceil: new Mesher(),
  };
  const UP: V = [0, 1, 0];
  const DOWN: V = [0, -1, 0];
  // Una cara que mira hacia arriba de la escalera mira a −z; hacia abajo, a +z
  const TOWARD_TOP: V = [0, 0, -1];
  const TOWARD_BOTTOM: V = [0, 0, 1];
  const end = LENGTH + LANDING_ABOVE;
  const start = -LANDING_BELOW;

  // --- Suelo: rellano de abajo, escalones y rellano de arriba ---
  meshers.floor.quad(at(-HALF, 0, start), at(HALF, 0, start), at(HALF, 0, 0), at(-HALF, 0, 0), UP);
  for (let k = 0; k < STEPS; k++) {
    const y0 = k * RISE;
    const y1 = y0 + RISE;
    const u0 = k * RUN;
    const u1 = u0 + RUN;
    meshers.floor.quad(
      at(-HALF, y1, u0),
      at(HALF, y1, u0),
      at(HALF, y1, u1),
      at(-HALF, y1, u1),
      UP,
    );
    meshers.floor.quad(
      at(-HALF, y0, u0),
      at(HALF, y0, u0),
      at(HALF, y1, u0),
      at(-HALF, y1, u0),
      TOWARD_BOTTOM,
    );
  }
  meshers.floor.quad(
    at(-HALF, HEIGHT, LENGTH),
    at(HALF, HEIGHT, LENGTH),
    at(HALF, HEIGHT, end),
    at(-HALF, HEIGHT, end),
    UP,
  );

  // --- Techo: llano abajo, en cuesta sobre los escalones, llano arriba ---
  const ceil = (u: number): number => base(u) + HEADROOM;
  for (const [u0, u1] of [
    [start, 0],
    [0, LENGTH],
    [LENGTH, end],
  ] as const)
    meshers.ceil.quad(
      at(-HALF, ceil(u0), u0),
      at(HALF, ceil(u0), u0),
      at(HALF, ceil(u1), u1),
      at(-HALF, ceil(u1), u1),
      DOWN,
    );

  // --- Paredes: azulejo hasta la cintura y pintura hasta el techo, siguiendo la cuesta ---
  for (const side of [-1, 1]) {
    const x = side * HALF;
    const inward: V = [-side, 0, 0];
    for (const [u0, u1] of [
      [start, 0],
      [0, LENGTH],
      [LENGTH, end],
    ] as const) {
      // Por debajo del suelo (un escalón de más) para que no quede ningún hueco en las esquinas
      const low = (u: number): number => base(u) - RISE;
      meshers.tile.quad(
        at(x, low(u0), u0),
        at(x, low(u1), u1),
        at(x, base(u1) + WAINSCOT, u1),
        at(x, base(u0) + WAINSCOT, u0),
        inward,
      );
      meshers.paint.quad(
        at(x, base(u0) + WAINSCOT, u0),
        at(x, base(u1) + WAINSCOT, u1),
        at(x, ceil(u1), u1),
        at(x, ceil(u0), u0),
        inward,
      );
    }
  }

  // --- Pared de abajo (con el hueco de la puerta) y de arriba (con la abertura) ---
  const door = DOOR.width / 2;
  const wallBelow = (x0: number, x1: number, y0: number, y1: number): void =>
    meshers.paint.quad(
      at(x0, y0, start),
      at(x1, y0, start),
      at(x1, y1, start),
      at(x0, y1, start),
      TOWARD_TOP,
    );
  wallBelow(-HALF, -door, 0, ceil(start));
  wallBelow(door, HALF, 0, ceil(start));
  wallBelow(-door, door, DOOR.height, ceil(start));
  // Las jambas del hueco, para que tenga fondo
  const deep = start - 0.5;
  meshers.paint.quad(
    at(-door, 0, start),
    at(-door, 0, deep),
    at(-door, DOOR.height, deep),
    at(-door, DOOR.height, start),
    [1, 0, 0],
  );
  meshers.paint.quad(
    at(door, 0, start),
    at(door, DOOR.height, start),
    at(door, DOOR.height, deep),
    at(door, 0, deep),
    [-1, 0, 0],
  );
  meshers.paint.quad(
    at(-door, DOOR.height, start),
    at(door, DOOR.height, start),
    at(door, DOOR.height, deep),
    at(-door, DOOR.height, deep),
    DOWN,
  );

  const open = EXIT.width / 2;
  const topY = HEIGHT + 0.1;
  const wallAbove = (x0: number, x1: number, y0: number, y1: number): void =>
    meshers.paint.quad(
      at(x0, y0, end),
      at(x1, y0, end),
      at(x1, y1, end),
      at(x0, y1, end),
      TOWARD_BOTTOM,
    );
  wallAbove(-HALF, -open, HEIGHT, ceil(end));
  wallAbove(open, HALF, HEIGHT, ceil(end));
  wallAbove(-open, open, HEIGHT + EXIT.height, ceil(end));

  const group = (name: keyof typeof meshers, map: THREE.Texture): void => {
    const geometry = own(meshers[name].build());
    const mesh = new THREE.Mesh(geometry, mat(map));
    mesh.name = `exit-${name}`;
    root.add(mesh);
  };
  group('floor', floorTex);
  group('ceil', ceilTex);
  group('tile', tile);
  group('paint', paint);

  // --- Barandillas ---
  const metal = own(createPsxMaterial({ color: 0x2f342f }));
  const rails = new THREE.Group();
  const bar = (length: number, y: number, x: number, u: number, tilt: number): void => {
    const geometry = own(new THREE.BoxGeometry(0.05, 0.05, length));
    const mesh = new THREE.Mesh(geometry, metal);
    mesh.position.set(x, y, -u);
    mesh.rotation.x = tilt;
    rails.add(mesh);
  };
  const slant = Math.hypot(LENGTH, HEIGHT);
  const angle = Math.atan2(HEIGHT, LENGTH);
  for (const side of [-1, 1]) {
    const x = side * (HALF - 0.1);
    bar(slant, 0.95 + HEIGHT / 2, x, LENGTH / 2, angle);
    bar(LANDING_ABOVE, HEIGHT + 0.95, x, LENGTH + LANDING_ABOVE / 2, 0);
    // Pasamanos del rellano de abajo, más corto: no llega a la puerta
    bar(1.4, 0.95, x, -0.7, 0);
    const post = own(new THREE.BoxGeometry(0.04, 0.95, 0.04));
    for (let k = 0; k <= STEPS; k += 5) {
      const mesh = new THREE.Mesh(post, metal);
      mesh.position.set(x, base(k * RUN) + 0.47, -k * RUN);
      rails.add(mesh);
    }
  }
  root.add(rails);

  // --- La puerta de la sala, abierta contra la pared ---
  const leafGeometry = own(new THREE.BoxGeometry(DOOR.width, DOOR.height, 0.06));
  const leaf = new THREE.Mesh(leafGeometry, own(createPsxMaterial({ color: 0x3d4a3f })));
  const hinge = new THREE.Group();
  hinge.position.set(door, DOOR.height / 2, -start);
  leaf.position.x = -DOOR.width / 2;
  hinge.rotation.y = -1.25;
  hinge.add(leaf);
  root.add(hinge);

  // --- Tubos ---
  const tubeLight = new THREE.Color(0xe4ffe8);
  const casing = own(new THREE.BoxGeometry(1.3, 0.05, 0.22));
  const casingMat = own(createPsxMaterial({ color: 0x1f221f }));
  const tubeGeometry = own(new THREE.BoxGeometry(1.15, 0.04, 0.1));
  const tubeMats: THREE.MeshBasicMaterial[] = [];
  const lights: THREE.PointLight[] = [];
  for (const u of TUBES) {
    const y = ceil(u) - 0.04;
    const mount = new THREE.Mesh(casing, casingMat);
    mount.position.set(0, y + 0.03, -u);
    const material = own(applyPsx(new THREE.MeshBasicMaterial({ color: tubeLight })));
    tubeMats.push(material);
    const tube = new THREE.Mesh(tubeGeometry, material);
    tube.position.set(0, y - 0.005, -u);
    const light = new THREE.PointLight(0xdfffe4, 0, 8.5, 1.5);
    light.position.set(0, y - 0.35, -u);
    lights.push(light);
    root.add(mount, tube, light);
  }

  // --- Cartel de salida sobre la abertura y pintada en la pared ---
  const signTex = own(exitSign());
  const sign = new THREE.Mesh(
    own(new THREE.PlaneGeometry(0.95, 0.3)),
    own(applyPsx(new THREE.MeshBasicMaterial({ map: signTex }), { legible: true })),
  );
  sign.position.set(0, HEIGHT + EXIT.height + 0.22, -(end - 0.02));
  root.add(sign);

  const scrawlTex = own(scrawl());
  const scrawlSize = scrawlTex.image as HTMLCanvasElement;
  const writing = new THREE.Mesh(
    own(new THREE.PlaneGeometry(1.6, (1.6 * scrawlSize.height) / scrawlSize.width)),
    own(
      applyPsx(
        new THREE.MeshLambertMaterial({ map: scrawlTex, transparent: true, alphaTest: 0.5 }),
        {
          legible: true,
        },
      ),
    ),
  );
  const writeAt = 8.4;
  writing.position.set(HALF - 0.01, base(writeAt) + 1.35, -writeAt);
  writing.rotation.y = -Math.PI / 2;
  root.add(writing);

  // --- La salida: un rectángulo de luz fría y la luz que echa sobre los últimos escalones ---
  const glowTex = own(glow());
  const glowMat = own(new THREE.MeshBasicMaterial({ map: glowTex, fog: false }));
  const opening = new THREE.Mesh(own(new THREE.PlaneGeometry(EXIT.width, EXIT.height)), glowMat);
  opening.position.set(0, HEIGHT + EXIT.height / 2, -(end + 0.01));
  root.add(opening);
  const cold = new THREE.PointLight(0xb4c8ff, 0, 11, 1.2);
  cold.position.set(0, topY + 1.4, -(end - 1));
  root.add(cold);

  // --- El jugador: un hombro y un brazo de abrigo, para que la mano de la Sombra agarre algo ---
  const sleeve = own(createPsxMaterial({ color: 0x2b303b }));
  const body = new THREE.Group();
  const top = new THREE.Mesh(own(new THREE.BoxGeometry(0.2, 0.12, 0.3)), sleeve);
  top.position.set(0.0, -0.06, 0);
  const arm = new THREE.Mesh(own(new THREE.BoxGeometry(0.1, 0.45, 0.12)), sleeve);
  arm.position.set(-0.07, -0.29, 0.03);
  arm.rotation.z = 0.12;
  body.add(top, arm);
  body.visible = false;
  root.add(body);

  const world = (u: number, y: number, x = 0): THREE.Vector3 =>
    new THREE.Vector3(EXIT_ORIGIN.x + x, EXIT_ORIGIN.y + y, EXIT_ORIGIN.z - u);

  return {
    root,
    world,
    setTubes(levels) {
      levels.forEach((level, i) => {
        tubeMats[i]?.color.copy(tubeLight).multiplyScalar(level);
        if (lights[i]) lights[i].intensity = 1.5 * level;
      });
    },
    setShoulder(at) {
      body.visible = at !== null;
      if (at) body.position.set(at.x - EXIT_ORIGIN.x, at.y - EXIT_ORIGIN.y, at.z - EXIT_ORIGIN.z);
    },
    setExit(level) {
      glowMat.color.setScalar(level);
      cold.intensity = 1.9 * level;
    },
    dispose() {
      root.parent?.remove(root);
      for (const light of [...lights, cold]) light.dispose();
      for (const x of disposables) x.dispose();
    },
  };
}
