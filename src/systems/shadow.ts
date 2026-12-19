import { clamp, lerp } from '../core/math';
import type { Random } from '../core/prng';
import { HIDE, SHADOW, SUMMONS } from '../core/tension';

/**
 * La Sombra: una figura negra sin rostro que aparece y desaparece. Solo reglas (sin Three.js ni
 * Rapier), para poder probarlas.
 *
 * No se la nota hasta que se la mira (como en Slender): ni ruido ni estática mientras está a tu
 * espalda. El susto es encontrársela.
 *
 * Lo que el jugador tiene que aprender:
 * - Mirarla duele. Si la miras demasiado, caes.
 * - Quieta mientras la miras; cuando no, se acerca (siempre por donde no ves).
 * - Se le escapa dejando de mirarla y alejándose; si la dejas llegar a tu lado, te coge.
 * - Quedarse esperando en el andén la atrae: perder un tren tiene un precio.
 * - Antes de salir se anuncia (el presagio): hay tiempo de irse o de esconderse.
 * - Escondido y a oscuras, si no te ha visto meterte, se va. Correr y los portazos la traen antes.
 */

export interface Point {
  x: number;
  /** Suelo donde está (m); 0 si no se indica. */
  y?: number;
  z: number;
}

/** Con más desnivel que esto, está en otra planta. */
const OTHER_FLOOR = 3;
const rise = (a: Point, b: Point): number => Math.abs((a.y ?? 0) - (b.y ?? 0));

export interface ShadowFrame {
  dt: number;
  player: Point;
  /** Hacia dónde mira el jugador (unitario en XZ). */
  forward: Point;
  /** Tensión 0..1: la hace más insistente. */
  tension: number;
  /** ¿Puede aparecer ahora (fase y nivel)? */
  active: boolean;
  /** El jugador tiene una pantalla abierta (puzle, diario…): se acerca, pero no le coge. */
  busy: boolean;
  /** Está en un andén y no hay ningún tren al que subir. */
  waiting: boolean;
  /** Hasta dónde se distingue algo (m), según la niebla. */
  sight: number;
  /** ¿Hay línea de visión desde los ojos del jugador hasta una figura en ese punto? */
  canSee(at: Point): boolean;
  /** Metido en un escondite con la linterna apagada; `front`: dónde se planta quien se asome. */
  hidden?: { front: Point } | null;
  /** Hay algo sonando a su lado. */
  noisy?: boolean;
}

/**
 * Lo que acaba de pasar: para el sonido. `omen`: va a salir (ver `omenAt`). `sighted`: la
 * encuentras (por primera vez o movida).
 */
export type ShadowEvent = 'omen' | 'sighted' | 'vanished' | 'caught' | null;

/** Medio ángulo (rad) en el que se considera que la está mirando. */
export const STARE_CONE = (35 * Math.PI) / 180;
const CONE_COS = Math.cos(STARE_CONE);
/** Más cerca que esto no se planta al acercarse con una pantalla abierta (m). */
const BUSY_DISTANCE = 3.5;
const MIN_DISTANCE = 1.2;
/** Desde esta distancia, el siguiente paso es plantarse justo detrás (m). */
const POUNCE_FROM = 4.5;
const BEHIND = 1.3;

/** Por dónde se va de `from` a `to` andando (puntos del suelo), o `null` si no se llega. */
export type Route = (from: Point, to: Point) => Point[] | null;

/** Cada cuánto (s) vuelve a mirar por dónde ir mientras persigue. */
const REROUTE = 0.4;
/** A esta distancia (m), viéndote, va derecha. */
const STRAIGHT = 3;

const walkLength = (path: readonly Point[]): number =>
  path.reduce(
    (sum, p, i) => (i ? sum + Math.hypot(p.x - path[i - 1]!.x, p.z - path[i - 1]!.z) : 0),
    0,
  );

export class ShadowStalker {
  /** Dónde está, o `null` si no hay nadie. */
  figure: Point | null = null;
  /** Cuánto lleva encima el jugador, 0..1. A 1, cae. */
  stress = 0;
  /** El jugador la está mirando en este fotograma. */
  seen = false;
  private rest = 0;
  /** Segundos desde que se entró en la estación y seguidos esperando en el andén. */
  private age = 0;
  private waited = 0;
  private step = 0;
  private life = 0;
  private watched = 0;
  private away = 0;
  private grab = 0;
  private done = false;
  /** Ha cambiado de sitio desde la última vez que la miraste: encontrarla vuelve a ser un susto. */
  private unfound = false;
  /** Segundos de persecución que quedan (ver `hunt`); 0 = no persigue. */
  private chase = 0;
  private omen: { at: Point; left: number } | null = null;
  private hiding: { found: boolean; time: number; visited: boolean } | null = null;
  private route: Route = () => null;
  private path: Point[] = [];
  private reroute = 0;

  constructor(private rng: Random) {
    this.reset();
  }

  /** Al cambiar de estación o empezar otra run: nadie, y un rato de tregua. */
  reset(rng = this.rng): void {
    this.rng = rng;
    this.figure = null;
    this.stress = 0;
    this.seen = false;
    this.done = false;
    this.grab = 0;
    this.chase = 0;
    this.omen = null;
    this.hiding = null;
    this.age = 0;
    this.waited = 0;
    this.rest = SHADOW.arrivalGrace + this.rng.range(...SHADOW.rest) * 0.5;
  }

  /**
   * Cuánto se nota (0..1), para la estática. Sin mirarla solo queda el dolor de haberla mirado:
   * nada que diga dónde está ni que anda cerca.
   */
  presence(player: Point): number {
    if (!this.seen) return this.stress;
    const near = clamp(1 - (this.distance(player) - MIN_DISTANCE) / 6, 0, 1);
    return clamp(this.stress + 0.25 + near * 0.2, 0, 1);
  }

  /** Dónde va a salir, mientras dura el presagio. */
  get omenAt(): Point | null {
    return this.omen?.at ?? null;
  }

  /** Un ruido del jugador: la trae antes (pero no se va acumulando para luego). */
  hear(kind: keyof typeof SHADOW.noise): void {
    if (!this.figure && !this.omen) this.rest = Math.max(0, this.rest - SHADOW.noise[kind]);
  }

  private distance(player: Point): number {
    return this.figure ? Math.hypot(this.figure.x - player.x, this.figure.z - player.z) : Infinity;
  }

  private inView(f: ShadowFrame, at: Point): boolean {
    const dx = at.x - f.player.x;
    const dz = at.z - f.player.z;
    const d = Math.hypot(dx, dz);
    return d < 0.01 || (dx * f.forward.x + dz * f.forward.z) / d >= CONE_COS;
  }

  /** Un punto de `spots` entre `min` y `max` m donde pueda estar, o `null`. */
  private pick(
    f: ShadowFrame,
    spots: readonly Point[],
    min: number,
    max: number,
    unseen: boolean,
  ): Point | null {
    const fits = spots.filter((s) => {
      const d = Math.hypot(s.x - f.player.x, s.z - f.player.z);
      if (rise(s, f.player) > OTHER_FLOOR) return false;
      return d >= min && d <= max && !(unseen && this.inView(f, s)) && f.canSee(s);
    });
    return fits.length === 0 ? null : { ...this.rng.pick(fits) };
  }

  /** Coloca la figura en uno de esos puntos. `false` si no hay ninguno. */
  private place(
    f: ShadowFrame,
    spots: readonly Point[],
    min: number,
    max: number,
    unseen: boolean,
  ): boolean {
    const at = this.pick(f, spots, min, max, unseen);
    if (at) this.figure = at;
    return at !== null;
  }

  /** La hace aparecer ya (depuración y pruebas), delante del jugador si se puede. */
  summon(f: ShadowFrame, spots: readonly Point[]): boolean {
    const front = spots.filter((s) => this.inView(f, s));
    const ok = this.place(f, front, 4, f.sight, false) || this.place(f, spots, 2, f.sight, false);
    if (ok) this.arrive(f);
    return ok;
  }

  /** ¿Va a por el jugador ahora mismo? */
  get hunting(): boolean {
    return this.chase !== 0 && this.figure !== null;
  }

  /**
   * Te han llamado por megafonía y has acudido: sale a unos metros, por donde no miras, y va a por
   * ti un rato, la mires o no. Se la deja atrás corriendo.
   */
  hunt(f: ShadowFrame, spots: readonly Point[], route: Route): boolean {
    if (this.done) return false;
    const reach = spots.map((s) => {
      const path = rise(s, f.player) <= OTHER_FLOOR ? route(s, f.player) : null;
      return { s, length: path ? walkLength(path) : Infinity };
    });
    const at = (min: number, max: number, unseen: boolean): Point[] =>
      reach
        .filter(({ length }) => length >= min && length <= max)
        .filter(({ s }) => !unseen || !this.inView(f, s) || !f.canSee(s))
        .map(({ s }) => s);
    const fits = [at(8, 16, true), at(5, 22, true), at(4, 26, false)].find((l) => l.length > 0);
    if (!fits) return false;
    this.figure = { ...this.rng.pick(fits) };
    this.arrive(f);
    this.chase = SUMMONS.chase;
    this.route = route;
    this.path = [];
    this.reroute = 0;
    return true;
  }

  /** Te estaba esperando: aparece en `at`, haya o no alguien antes en otro sitio. */
  ambush(f: ShadowFrame, at: Point): boolean {
    if (this.done) return false;
    this.figure = { ...at };
    this.chase = 0;
    this.arrive(f);
    return true;
  }

  /** Un paso de la persecución: siguiendo el camino y, ya cerca, derecha. */
  private walk(f: ShadowFrame, figure: Point): void {
    const gap = this.distance(f.player);
    const near = gap < STRAIGHT && rise(figure, f.player) < 1 && f.canSee(figure);
    this.reroute -= f.dt;
    if (this.reroute <= 0) {
      this.reroute = REROUTE;
      const path = this.route(figure, f.player) ?? [];
      // El primer punto es el más cercano a ella: si ya lo ha pasado, no vuelve atrás
      const [a, b] = path;
      if (a && b && Math.hypot(figure.x - b.x, figure.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z))
        path.shift();
      this.path = path;
    }
    while (this.path.length > 0) {
      const next = this.path[0]!;
      if (Math.hypot(next.x - figure.x, next.z - figure.z) > 0.15) break;
      this.path.shift();
    }
    const target = near ? f.player : (this.path[0] ?? f.player);
    const dx = target.x - figure.x;
    const dz = target.z - figure.z;
    const d = Math.hypot(dx, dz);
    // Con una pantalla abierta no se echa encima
    const stop = f.busy ? BUSY_DISTANCE : SHADOW.grabDistance * 0.6;
    if (d < 1e-3 || (gap <= stop && rise(figure, f.player) < 1)) return;
    const step = Math.min(d, SUMMONS.speed * f.dt);
    const k = step / d;
    this.figure = {
      x: figure.x + dx * k,
      y: (figure.y ?? 0) + ((target.y ?? 0) - (figure.y ?? 0)) * k,
      z: figure.z + dz * k,
    };
  }

  private arrive(f: ShadowFrame): void {
    this.omen = null;
    this.watched = 0;
    this.away = 0;
    this.grab = 0;
    this.unfound = true;
    this.life = this.rng.range(...SHADOW.life);
    this.step = this.nextStep(f);
  }

  private nextStep(f: ShadowFrame): number {
    return this.rng.range(...SHADOW.step) * (1 - 0.4 * f.tension);
  }

  private vanish(f: ShadowFrame, soon = false): ShadowEvent {
    this.figure = null;
    this.omen = null;
    this.chase = 0;
    this.grab = 0;
    this.seen = false;
    this.rest = this.rng.range(...SHADOW.rest) * (1 - 0.5 * f.tension) * (soon ? 0.4 : 1);
    return 'vanished';
  }

  /** Un paso hacia el jugador, sin que lo vea: primero a otro sitio y, ya cerca, a su espalda. */
  private approach(f: ShadowFrame, spots: readonly Point[], distance: number): void {
    if (!f.busy && distance <= POUNCE_FROM) {
      const behind = {
        x: f.player.x - f.forward.x * BEHIND,
        y: f.player.y,
        z: f.player.z - f.forward.z * BEHIND,
      };
      if (f.canSee(behind)) {
        this.figure = behind;
        return;
      }
    }
    const floor = f.busy ? BUSY_DISTANCE : MIN_DISTANCE;
    this.place(
      f,
      spots,
      Math.max(floor, distance * 0.35),
      Math.max(floor + 2.5, distance * 0.8),
      true,
    );
  }

  /** Sin nadie todavía: corre el tiempo, avisa y, al acabar el aviso, sale. */
  private wait(f: ShadowFrame, spots: readonly Point[]): ShadowEvent {
    const { dt } = f;
    // A lo lejos, donde se la pueda descubrir
    const min = Math.min(6, f.sight * 0.5);
    if (this.omen) {
      this.omen.left -= dt;
      if (this.omen.left > 0) return null;
      // Donde sonaba, si aún puede ser; si el jugador se ha movido mucho, donde toque
      const there = this.pick(f, [this.omen.at], min * 0.5, f.sight, false);
      this.omen = null;
      if (there) this.figure = there;
      if (there || this.place(f, spots, min, f.sight, this.rng.chance(0.5))) this.arrive(f);
      else this.rest = 2;
      return null;
    }
    const hurry = this.waited > SHADOW.waitDelay ? SHADOW.waitRate : 1;
    this.rest -= dt * hurry * (f.noisy ? SHADOW.noisyRate : 1);
    // Por mucho que se espere, la tregua de llegada se respeta
    if (this.rest > 0 || this.age < SHADOW.arrivalGrace) return null;
    // Unas veces delante y otras a la espalda
    const behind = this.rng.chance(0.5);
    const at = this.pick(f, spots, min, f.sight, behind);
    if (!at) {
      this.rest = 2;
      return null;
    }
    if (!SHADOW.omen.enabled) {
      this.figure = at;
      this.arrive(f);
      return null;
    }
    this.omen = { at, left: this.rng.range(...SHADOW.omen.seconds) };
    return 'omen';
  }

  /** Sigue el escondite; `true` si ahí dentro está a salvo. */
  private hide(f: ShadowFrame): boolean {
    if (!f.hidden) {
      this.hiding = null;
      return false;
    }
    if (this.hiding) this.hiding.time += f.dt;
    else {
      const found =
        this.figure !== null &&
        this.distance(f.player) < HIDE.sawYou &&
        rise(this.figure, f.player) < 1.5;
      const far = this.distance(f.player) > HIDE.visitWithin;
      this.hiding = { found, time: 0, visited: far };
    }
    return !this.hiding.found;
  }

  /** Estás escondido y anda por ahí: se asoma, mira y se va. */
  private lurk(f: ShadowFrame): ShadowEvent {
    const hiding = this.hiding!;
    this.grab = 0;
    this.stress = Math.max(0, this.stress - SHADOW.recover * f.dt);
    if (hiding.time >= HIDE.lose) {
      const event = this.vanish(f);
      this.rest = Math.max(this.rest, HIDE.calm);
      return event;
    }
    let event: ShadowEvent = null;
    if (!hiding.visited && hiding.time >= HIDE.visit) {
      hiding.visited = true;
      this.figure = { ...f.hidden!.front };
      event = 'sighted';
    }
    // Desde dentro solo se la ve cuando está en la puerta
    this.seen = hiding.visited && this.distance(f.player) < 4 && this.inView(f, this.figure!);
    return event;
  }

  update(f: ShadowFrame, spots: readonly Point[]): ShadowEvent {
    if (this.done) return null;
    const { dt } = f;
    this.age += dt;
    this.waited = f.waiting ? this.waited + dt : 0;
    const safe = this.hide(f);

    if (!this.figure) {
      this.seen = false;
      this.stress = Math.max(0, this.stress - SHADOW.recover * dt);
      if (safe || !f.active) {
        this.omen = null;
        if (safe) this.rest = Math.max(this.rest, HIDE.calm);
        return null;
      }
      return this.wait(f, spots);
    }

    if (safe) return this.lurk(f);

    let distance = this.distance(f.player);
    const hunting = this.chase !== 0;
    if (hunting) {
      // Se acaba al cabo de un rato (en cuanto no la miras) o al dejarla muy atrás
      this.chase -= dt;
      if (distance > SUMMONS.escape || (this.chase < 0 && (!this.seen || this.chase < -4)))
        return this.vanish(f);
    } else if (distance > SHADOW.loseDistance || rise(this.figure, f.player) > OTHER_FLOOR)
      return this.vanish(f);

    const wasSeen = this.seen;
    this.seen =
      distance <= f.sight && this.inView(f, this.figure) && f.canSee(this.figure) && !f.busy;
    let event: ShadowEvent = null;

    if (hunting) {
      if (this.seen && !wasSeen && this.unfound) event = 'sighted';
      if (this.seen) this.unfound = false;
      // Mirarla mientras viene duele la mitad: si no, huir de espaldas sería la única salida
      this.stress = this.seen
        ? Math.min(1, this.stress + dt / (SHADOW.stareFar * 2))
        : Math.max(0, this.stress - SHADOW.recover * dt);
      this.walk(f, this.figure);
      distance = this.distance(f.player);
    } else if (this.seen) {
      if (!wasSeen && this.unfound) event = 'sighted';
      this.unfound = false;
      this.watched += dt;
      this.away = 0;
      const far = clamp((distance - 2) / 12, 0, 1);
      this.stress = Math.min(1, this.stress + dt / lerp(SHADOW.stareNear, SHADOW.stareFar, far));
    } else {
      this.stress = Math.max(0, this.stress - SHADOW.recover * dt);
      this.away += dt;
      this.life -= dt;
      // Si la has visto y apartas la vista, a veces simplemente ya no está (se sortea una vez)
      const leftNow = this.away > 1.5 && this.away - dt <= 1.5;
      if (leftNow && this.watched > 0.5 && this.rng.chance(0.5)) return this.vanish(f, true);
      if (this.life <= 0 && distance > 4) return this.vanish(f);
      this.step -= dt;
      if (this.step <= 0) {
        const before = this.figure;
        this.approach(f, spots, distance);
        if (this.figure !== before) this.unfound = true;
        this.step = this.nextStep(f);
        distance = this.distance(f.player);
      }
    }

    const reachable = rise(this.figure!, f.player) < 1.5;
    if (!f.busy && distance < SHADOW.grabDistance && reachable) this.grab += dt;
    else this.grab = Math.max(0, this.grab - dt);

    if (this.stress >= 1 || this.grab >= SHADOW.grabSeconds) {
      this.done = true;
      this.stress = 1;
      return 'caught';
    }
    return event;
  }
}
