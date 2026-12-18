import * as THREE from 'three';
import { Random, hashString } from '../core/prng';
import type { ObjectShape } from '../gen/lore';
import { tList } from '../i18n';
import { lineWidth, paintText } from '../world/signFont';

/**
 * Examinar un objeto en primer plano (GDD: «rotar con el ratón para buscar pistas»). El objeto se
 * dibuja en una escena aparte, encima de la del juego y a la misma resolución; el ratón (o
 * WASD/cruceta) lo gira. Por detrás puede haber algo escrito: al verlo se avisa una vez.
 */

export interface ExamineSpec {
  shape: ObjectShape;
  /** Lo que tiene por delante, si no es lo de siempre. */
  front?: string[];
  /** Lo que tiene por detrás, si no es lo de siempre. */
  back?: string[];
  /** El frente ya pintado (carteles, fotos y cuadros; ver `world/exhibitArt.ts`). */
  art?: HTMLCanvasElement;
  /** Se llama la primera vez que se le ve el dorso. */
  onBack?(): void;
}

/** Radianes por píxel de ratón. */
const TURN_SPEED = 0.012;
/** Radianes por segundo con las teclas. */
const KEY_SPEED = 2.4;
/** Cuánto tiene que mirar el dorso hacia aquí (coseno) y durante cuánto (s) para darlo por visto. */
const SEEN_DOT = 0.7;
const SEEN_SECONDS = 0.25;

/** Margen (téxeles) entre el borde de una cara y el texto. */
const MARGIN = 5;

/** Kana, kanji y signos japoneses: no llevan espacios y se pueden partir entre letras. */
const CJK = /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/;
/** Lo que no puede abrir una línea (cierres, puntos y la raya de las vocales largas). */
const NO_LINE_START = /[。、」』)・ー!?:]/;

/** Parte `text` por palabras en trozos que quepan en `max` téxeles (el japonés, entre letras). */
export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const last = out.at(-1);
    if (last !== undefined && lineWidth(`${last} ${word}`) <= max) {
      out[out.length - 1] = `${last} ${word}`;
    } else if (!CJK.test(word) || lineWidth(word) <= max) {
      out.push(word);
    } else {
      let line = '';
      for (const ch of word) {
        if (line && lineWidth(line + ch) > max) {
          // Un punto o un cierre no abre línea: se lleva abajo la letra anterior
          const letters = [...line];
          const carry = NO_LINE_START.test(ch) && letters.length > 1 ? letters.pop()! : '';
          out.push(letters.join(''));
          line = carry;
        }
        line += ch;
      }
      out.push(line);
    }
  }
  return out;
}

/** Lo que lleva un objeto por detrás cuando nadie ha escrito otra cosa. */
const defaultBack = (shape: ObjectShape): string[] => {
  switch (shape) {
    case 'ticket':
      return [...tList('examine.ticketBack')];
    case 'bag':
      return [...tList('examine.bagBack')];
    case 'phone':
      return [...tList('examine.phoneBack')];
    case 'card':
      return [...tList('examine.cardBack')];
    default:
      return [];
  }
};

/** Lo que lleva por delante. */
const defaultFront = (shape: ObjectShape): string[] => {
  switch (shape) {
    case 'ticket':
      return [...tList('examine.ticketFront')];
    case 'phone':
      return [...tList('examine.phoneFront')];
    case 'card':
      return [...tList('examine.cardFront')];
    default:
      return [];
  }
};

export class ExamineView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 4 / 3, 0.05, 10);
  private object: THREE.Group | null = null;
  private spec: ExamineSpec | null = null;
  private readonly made: { dispose(): void }[] = [];
  private facing = 0;
  private told = false;
  /** Sin tocar nada se mece solo, para que se vea que es un cuerpo que gira. */
  private idle = 0;

  constructor() {
    this.camera.position.set(0, 0, 1.3);
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
    sun.position.set(-0.6, 0.8, 1);
    this.scene.add(sun, new THREE.AmbientLight(0x8a8a90, 1.7));
    // La estación queda detrás, apagada
    const dim = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.74 }),
    );
    dim.position.z = -0.8;
    this.scene.add(dim);
  }

  get active(): boolean {
    return this.object !== null;
  }

  open(spec: ExamineSpec, aspect: number): void {
    this.close();
    this.spec = spec;
    this.facing = 0;
    this.told = false;
    this.idle = 0;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.object = this.build(spec);
    // Debajo va el texto; la bolsa, con sus asas, algo menos arriba
    this.object.position.y = spec.shape === 'bag' ? 0.08 : 0.12;
    // Carteles y cuadros son más altos: más pequeños y algo más arriba, para que el texto no los tape
    if (spec.art) {
      this.object.scale.setScalar(0.74);
      this.object.position.y = 0.155;
    }
    this.object.rotation.set(0.1, -0.22, 0);
    this.scene.add(this.object);
  }

  close(): void {
    if (this.object) this.scene.remove(this.object);
    this.object = null;
    this.spec = null;
    for (const d of this.made) d.dispose();
    this.made.length = 0;
  }

  /** `dx`, `dy`: ratón en píxeles; `keyX`, `keyY`: −1, 0 o 1. */
  update(dt: number, dx: number, dy: number, keyX: number, keyY: number): void {
    const o = this.object;
    if (!o) return;
    const yaw = dx * TURN_SPEED + keyX * KEY_SPEED * dt;
    const pitch = dy * TURN_SPEED + keyY * KEY_SPEED * dt;
    this.idle = yaw || pitch ? 0 : this.idle + dt;
    // Se gira respecto a la pantalla, no respecto al objeto: arrastrar a la derecha gira a la derecha
    const world = new THREE.Quaternion();
    world.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'XYZ'));
    o.quaternion.premultiply(world);
    if (this.idle > 2) o.rotation.y += Math.sin(this.idle * 1.3) * dt * 0.12;

    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(o.quaternion);
    this.facing = back.z > SEEN_DOT ? this.facing + dt : 0;
    if (!this.told && this.facing >= SEEN_SECONDS) {
      this.told = true;
      this.spec?.onBack?.();
    }
  }

  /** Una cara pintada: fondo, marco y líneas centradas con la fuente de píxeles. */
  private face(
    w: number,
    h: number,
    paper: string,
    ink: string,
    lines: readonly string[],
    big = -1,
  ): THREE.Material {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    // Mugre fija, siempre igual
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    const grime = new Random(hashString(`${paper}${ink}`));
    for (let i = 0; i < (w * h) / 40; i++)
      ctx.fillRect(grime.int(0, w - 1), grime.int(0, h - 1), 1, 1);
    ctx.strokeStyle = ink;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
    ctx.fillStyle = ink;
    const step = 11;
    // La línea `big` va al doble si cabe así; las largas se parten por palabras
    const rows = lines.flatMap((line, i) => {
      const scale = i === big && lineWidth(line) * 2 <= w - MARGIN * 2 ? 2 : 1;
      return wrap(line, (w - MARGIN * 2) / scale).map((text) => ({ text, scale }));
    });
    const tall = rows.reduce((sum, r) => sum + (r.scale === 2 ? step + 8 : step), 0);
    let y = Math.round((h - tall) / 2) + 2;
    rows.forEach(({ text: line, scale }) => {
      ctx.save();
      ctx.translate(Math.round((w - lineWidth(line) * scale) / 2), y);
      ctx.scale(scale, scale);
      paintText(ctx, line, 0, 0);
      ctx.restore();
      y += scale === 2 ? step + 8 : step;
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshLambertMaterial({ map: texture });
    this.made.push(texture, material);
    return material;
  }

  private painted(canvas: HTMLCanvasElement): THREE.Material {
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.5 });
    this.made.push(texture, material);
    return material;
  }

  private plain(color: number): THREE.Material {
    const m = new THREE.MeshLambertMaterial({ color });
    this.made.push(m);
    return m;
  }

  private box(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    edge: THREE.Material,
    front: THREE.Material = edge,
    back: THREE.Material = edge,
  ): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(w, h, d);
    this.made.push(geometry);
    // Caras de BoxGeometry: +x, −x, +y, −y, +z (frente), −z (dorso)
    const mesh = new THREE.Mesh(geometry, [edge, edge, edge, edge, front, back]);
    parent.add(mesh);
    return mesh;
  }

  private build(spec: ExamineSpec): THREE.Group {
    const group = new THREE.Group();
    const { shape } = spec;
    const front = spec.front ?? defaultFront(shape);
    const back = spec.back ?? defaultBack(shape);
    switch (shape) {
      case 'ticket':
        this.box(
          group,
          0.78,
          0.44,
          0.012,
          this.plain(0xb8ae88),
          this.face(111, 62, '#d8d0a8', '#3a2a18', front),
          this.face(111, 62, '#8a8272', '#1a1612', back),
        );
        break;
      case 'poster':
      case 'photo':
      case 'painting': {
        const art = spec.art;
        if (!art) break;
        const h = shape === 'poster' ? 0.66 : 0.54;
        const w = (h * art.width) / art.height;
        const [bw, bh] = [shape === 'poster' ? 98 : 120, shape === 'poster' ? 136 : 90];
        const paper = shape === 'painting' ? '#4a3a28' : '#b8b098';
        const edge = this.plain(shape === 'painting' ? 0x3a2412 : 0x9a937c);
        const thick = shape === 'painting' ? 0.05 : 0.008;
        const front = this.painted(art);
        const rear = this.face(bw, bh, paper, '#141008', back);
        // El papel es una caja fina: los cantos, del color del papel
        this.box(group, w, h, thick, edge, shape === 'painting' ? edge : front, rear);
        if (shape !== 'painting') break;
        // El marco del cuadro, y el lienzo dentro
        const wood = this.plain(0x6a4420);
        const gilt = this.plain(0x9a7a34);
        for (const s of [-1, 1]) {
          this.box(group, w + 0.1, 0.06, 0.08, wood).position.set(0, s * (h / 2 + 0.02), 0.01);
          this.box(group, 0.06, h + 0.1, 0.08, wood).position.set(s * (w / 2 + 0.02), 0, 0.01);
          this.box(group, w - 0.02, 0.012, 0.012, gilt).position.set(0, s * (h / 2 - 0.016), 0.052);
          this.box(group, 0.012, h - 0.02, 0.012, gilt).position.set(s * (w / 2 - 0.016), 0, 0.052);
        }
        this.box(group, w - 0.02, h - 0.02, 0.01, edge, front).position.z = 0.03;
        break;
      }
      case 'card':
        this.box(
          group,
          0.72,
          0.46,
          0.016,
          this.plain(0x9a9a8a),
          this.face(102, 65, '#d0ccb8', '#1c3a52', front),
          this.face(102, 65, '#e4e0cc', '#4a1810', back, back.length - 1),
        );
        break;
      case 'phone': {
        this.box(
          group,
          0.3,
          0.56,
          0.05,
          this.plain(0x26282c),
          this.face(84, 156, '#16181a', '#5a7a6a', front),
          this.face(84, 156, '#303238', '#c8c4b0', back),
        );
        // La raja de la pantalla
        const crack = this.plain(0xd8e0dc);
        const line = this.box(group, 0.005, 0.24, 0.004, crack);
        line.position.set(0.06, 0.12, 0.028);
        line.rotation.z = 0.6;
        break;
      }
      case 'bag': {
        const cloth = this.plain(0x6a5638);
        const dark = this.plain(0x2c2218);
        const trim = this.plain(0x8a7450);
        // Cuerpo con hombros redondeados a escalón, cremallera arriba y bolsillo delante
        this.box(
          group,
          0.62,
          0.3,
          0.22,
          cloth,
          cloth,
          this.face(96, 46, '#5e4c32', '#d8d0a8', back),
        );
        this.box(group, 0.54, 0.05, 0.18, cloth).position.set(0, 0.175, 0);
        this.box(group, 0.5, 0.014, 0.024, dark).position.set(0, 0.207, 0);
        this.box(group, 0.03, 0.05, 0.008, trim).position.set(0.2, 0.186, 0.094);
        this.box(group, 0.42, 0.17, 0.03, trim).position.set(0, -0.045, 0.12);
        this.box(group, 0.36, 0.012, 0.008, dark).position.set(0, 0.015, 0.138);
        for (const x of [-0.31, 0.31]) this.box(group, 0.02, 0.3, 0.23, dark).position.x = x;
        for (const x of [-0.13, 0.13])
          this.box(group, 0.028, 0.09, 0.028, dark).position.set(x, 0.235, 0);
        this.box(group, 0.29, 0.028, 0.03, dark).position.set(0, 0.275, 0);
        break;
      }
    }
    return group;
  }
}
