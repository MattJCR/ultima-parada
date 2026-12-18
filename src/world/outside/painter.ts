/**
 * Pintor de la geometría que se ve por las ventanas: cuadros y cajas con color por vértice y la luz
 * de las lámparas horneada (esa geometría no usa las luces de la escena). Sin THREE, para probarlo
 * en Node. Las caras largas se parten en trozos de ≤ 1 m: así la luz horneada tiene dónde
 * guardarse y las texturas afines no se doblan.
 */

/**
 * Con qué material se dibuja cada cara: `wall` hormigón, `tile8/16/32` azulejo, `floor` losas,
 * `flat` color liso, `halo` resplandor aditivo, `art` carteles (atlas), `name` rótulo de estación.
 */
export type Surface =
  'wall' | 'tile8' | 'tile16' | 'tile32' | 'floor' | 'flat' | 'halo' | 'art' | 'ads' | 'name';

export type V3 = readonly [number, number, number];
export type UV = readonly [number, number];

export interface PaintLight {
  x: number;
  y: number;
  z: number;
  /** Color lineal 0..1 multiplicado por la potencia. */
  color: V3;
  radius: number;
}

export interface Buffers {
  position: Float32Array;
  color: Float32Array;
  uv: Float32Array;
}

interface Quad {
  surface: Surface;
  p: [V3, V3, V3, V3];
  uv: [UV, UV, UV, UV] | null;
  rgb: V3;
  /** Brilla por sí misma: no la afectan las lámparas. */
  glow: boolean;
}

/** Color sRGB `0xRRGGBB` a lineal (como espera Three en los colores por vértice). */
export function linear(hex: number, k = 1): V3 {
  const f = (v: number): number => {
    const c = v / 255;
    return (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * k;
  };
  return [f((hex >> 16) & 255), f((hex >> 8) & 255), f(hex & 255)];
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const lerp2 = (a: UV, b: UV, t: number): UV => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Costado del propio tren (m desde el eje de la vía). */
const TRAIN_SIDE = 1.7;
/** Metros por repetición de las texturas proyectadas. */
const TEX_M = 2;
const STEP = 1;

export class Painter {
  private readonly quads: Quad[] = [];
  readonly lights: PaintLight[] = [];
  /** Luz que llega aunque no haya lámparas. */
  ambient = 0.12;
  /**
   * Luz que sale por las ventanillas del propio tren. Solo depende de la distancia a la vía y de la
   * altura, no de `z`, así que se puede hornear aunque el mundo pase.
   */
  spill = 0;

  light(x: number, y: number, z: number, hex: number, power: number, radius: number): void {
    this.lights.push({ x, y, z, color: linear(hex, power), radius });
  }

  /**
   * Un cuadrilátero con las esquinas en orden (contorno). `uv` explícitas para carteles; si no, se
   * proyectan según hacia dónde mire la cara.
   */
  quad(
    surface: Surface,
    p: [V3, V3, V3, V3],
    hex: number,
    opts: { uv?: [UV, UV, UV, UV]; glow?: boolean; k?: number } = {},
  ): void {
    this.quads.push({
      surface,
      p,
      uv: opts.uv ?? null,
      rgb: linear(hex, opts.k ?? 1),
      glow: opts.glow ?? false,
    });
  }

  /** Caja alineada con los ejes, por sus límites. `skip` = caras que no se verán. */
  box(
    surface: Surface,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    hex: number,
    opts: { glow?: boolean; k?: number; skip?: string } = {},
  ): void {
    const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0];
    const skip = opts.skip ?? '';
    const face = (p: [V3, V3, V3, V3]): void => this.quad(surface, p, hex, opts);
    if (!skip.includes('w'))
      face([
        [a, y0, z0],
        [a, y0, z1],
        [a, y1, z1],
        [a, y1, z0],
      ]);
    if (!skip.includes('e'))
      face([
        [b, y0, z0],
        [b, y0, z1],
        [b, y1, z1],
        [b, y1, z0],
      ]);
    if (!skip.includes('s'))
      face([
        [a, y0, z0],
        [b, y0, z0],
        [b, y1, z0],
        [a, y1, z0],
      ]);
    if (!skip.includes('n'))
      face([
        [a, y0, z1],
        [b, y0, z1],
        [b, y1, z1],
        [a, y1, z1],
      ]);
    if (!skip.includes('t'))
      face([
        [a, y1, z0],
        [b, y1, z0],
        [b, y1, z1],
        [a, y1, z1],
      ]);
    if (!skip.includes('b'))
      face([
        [a, y0, z0],
        [b, y0, z0],
        [b, y0, z1],
        [a, y0, z1],
      ]);
  }

  /**
   * Cartel o rótulo en un plano x = `x`, centrado en (`z`, `y`), legible desde las vías. `side` =
   * ±1: a qué lado del tren está. `rect` = trozo de la textura [u0, v0, u1, v1].
   */
  panel(
    surface: Surface,
    side: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rect: readonly [number, number, number, number] = [0, 0, 1, 1],
    opts: { glow?: boolean; k?: number; tint?: number } = {},
  ): void {
    // Mirando hacia +x, la derecha es +z; hacia −x, −z
    const zl = z - (side * w) / 2;
    const zr = z + (side * w) / 2;
    const [u0, v0, u1, v1] = rect;
    this.quad(
      surface,
      [
        [x, y - h / 2, zl],
        [x, y - h / 2, zr],
        [x, y + h / 2, zr],
        [x, y + h / 2, zl],
      ],
      opts.tint ?? 0xffffff,
      {
        uv: [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ],
        glow: opts.glow,
        k: opts.k,
      },
    );
  }

  /** Resplandor de una lámpara: un cuadro aditivo en el plano x = `x`. */
  halo(x: number, y: number, z: number, w: number, h: number, hex: number, k = 1): void {
    this.panel('halo', 1, x, y, z, w, h, [0, 0, 1, 1], { glow: true, tint: hex, k });
  }

  /** Luz que llega a un punto de una cara de normal `n` (sin contar el color de la cara). */
  private shade(p: V3, n: V3): V3 {
    let r = this.ambient;
    let g = this.ambient;
    let b = this.ambient;
    if (this.spill > 0) {
      const away = Math.max(0, Math.abs(p[0]) - TRAIN_SIDE);
      const high = Math.max(0, Math.abs(p[1] - 1.45) - 0.7);
      const k = this.spill * Math.max(0, 1 - away / 2.2) * Math.max(0, 1 - high / 1.5);
      r += k * 0.85;
      g += k;
      b += k * 0.92;
    }
    for (const l of this.lights) {
      const d: V3 = [l.x - p[0], l.y - p[1], l.z - p[2]];
      const dist = len(d);
      if (dist >= l.radius) continue;
      const fall = (1 - dist / l.radius) ** 2;
      const facing = dist > 1e-4 ? Math.abs((d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / dist) : 1;
      const k = fall * (0.35 + 0.65 * facing);
      r += l.color[0] * k;
      g += l.color[1] * k;
      b += l.color[2] * k;
    }
    return [r, g, b];
  }

  /** Geometría por material, con la luz ya sumada al color. */
  build(): Map<Surface, Buffers> {
    const out = new Map<Surface, { position: number[]; color: number[]; uv: number[] }>();
    for (const q of this.quads) {
      let data = out.get(q.surface);
      if (!data) out.set(q.surface, (data = { position: [], color: [], uv: [] }));
      const [a, b, c, d] = q.p;
      const e1 = sub(b, a);
      const e2 = sub(d, a);
      const cross: V3 = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      const cl = len(cross) || 1;
      const n: V3 = [cross[0] / cl, cross[1] / cl, cross[2] / cl];
      // Un resplandor no se parte: es una imagen suave que se suma
      const solid = q.surface !== 'halo';
      const nu = solid
        ? Math.max(1, Math.ceil(Math.max(len(e1), len(sub(c, d))) / STEP - 1e-6))
        : 1;
      const nv = solid
        ? Math.max(1, Math.ceil(Math.max(len(e2), len(sub(c, b))) / STEP - 1e-6))
        : 1;
      const at = (i: number, j: number): { p: V3; uv: UV; c: V3 } => {
        const s = i / nu;
        const t = j / nv;
        const p = lerp3(lerp3(a, b, s), lerp3(d, c, s), t);
        let uv: UV;
        if (q.uv) uv = lerp2(lerp2(q.uv[0], q.uv[1], s), lerp2(q.uv[3], q.uv[2], s), t);
        else {
          const ax = Math.abs(n[0]);
          const ay = Math.abs(n[1]);
          const az = Math.abs(n[2]);
          uv =
            ax >= ay && ax >= az
              ? [p[2] / TEX_M, p[1] / TEX_M]
              : ay >= az
                ? [p[0] / TEX_M, p[2] / TEX_M]
                : [p[0] / TEX_M, p[1] / TEX_M];
        }
        const light = q.glow ? ([1, 1, 1] as V3) : this.shade(p, n);
        return { p, uv, c: [q.rgb[0] * light[0], q.rgb[1] * light[1], q.rgb[2] * light[2]] };
      };
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const corners = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
          for (const k of [0, 1, 2, 0, 2, 3]) {
            const v = corners[k] as ReturnType<typeof at>;
            data.position.push(...v.p);
            data.color.push(...v.c);
            data.uv.push(...v.uv);
          }
        }
      }
    }
    return new Map(
      [...out].map(([s, d]) => [
        s,
        {
          position: new Float32Array(d.position),
          color: new Float32Array(d.color),
          uv: new Float32Array(d.uv),
        },
      ]),
    );
  }
}
