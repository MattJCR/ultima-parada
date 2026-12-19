/**
 * Qué se ve en cada tele. Sin gráficos ni sonido: estática, imágenes que se cuelan, montones que
 * de pronto enseñan todos lo mismo y teles que se vuelven a encender solas cuando no se las mira.
 */
import type { Random } from '../core/prng';
import { TVS } from '../core/tension';
import { tList } from '../i18n';
import { TV, type TvSet, type TvUnit } from '../world/tvs';

export type TvPicture =
  'platform' | 'tunnel' | 'crowd' | 'sleeper' | 'glass' | 'close' | 'scream' | 'smile';

export type TvShow =
  | { kind: 'off' }
  | { kind: 'static' }
  | { kind: 'picture'; name: TvPicture }
  | { kind: 'text'; lines: readonly string[] };

/** Las imágenes que puede haber en cada nivel: abajo salen las peores. */
export const TV_PICTURES: Record<number, readonly TvPicture[]> = {
  1: ['platform', 'tunnel'],
  2: ['platform', 'tunnel', 'crowd'],
  3: ['tunnel', 'crowd', 'sleeper', 'glass'],
  4: ['crowd', 'sleeper', 'glass', 'close', 'scream'],
  5: ['sleeper', 'glass', 'close', 'scream', 'smile'],
};

/** Lo que dice la tele cuando habla: seis mensajes, el mismo número en todos los idiomas. */
const messages = (name: string): readonly (readonly string[])[] => [
  tList('tv.message.0', { name }),
  tList('tv.message.1', { name }),
  tList('tv.message.2', { name }),
  tList('tv.message.3', { name }),
  tList('tv.message.4', { name }),
  tList('tv.message.5', { name }),
];

export interface TvInput {
  /** Ojos del jugador y hacia dónde miran (en planta, sin normalizar). */
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookZ: number;
  /** ¿Hay corriente en la estación? */
  power: boolean;
}

export interface TvEvent {
  kind: 'flash' | 'on' | 'chorus';
  at: { x: number; y: number; z: number };
}

/** Centro de la pantalla de una tele, en el mundo. */
export function screenAt(u: TvUnit): { x: number; y: number; z: number } {
  const sin = Math.sin(u.yaw);
  const cos = Math.cos(u.yaw);
  return {
    x: u.x + TV.screen.x * cos + TV.screen.z * sin,
    y: u.y + TV.screen.y,
    z: u.z - TV.screen.x * sin + TV.screen.z * cos,
  };
}

interface Unit {
  set: number;
  at: { x: number; y: number; z: number };
  show: TvShow;
  /** Segundos que le quedan a lo que enseña (imagen, mensaje o apagada a mano). */
  hold: number;
  /** Para la siguiente imagen. */
  next: number;
  /** Apagada a mano: se encenderá sola. */
  switchedOff: boolean;
}

export class TvSim {
  readonly units: Unit[] = [];
  private readonly chorused = new Set<number>();
  private live = true;
  /** El montón que está dando un programa, y lo que enseña ahora. */
  private aired: { set: number; show: TvShow } | null = null;

  /** Pone un programa en el montón `set`, o lo quita (`null`): vuelve la estática. */
  air(on: { set: number; show: TvShow } | null): void {
    if (this.aired && on?.set !== this.aired.set)
      for (const u of this.units)
        if (u.set === this.aired.set && !u.switchedOff && u.show.kind !== 'off')
          u.show = { kind: 'static' };
    this.aired = on;
  }

  constructor(
    sets: readonly TvSet[],
    private readonly level: number,
    private readonly rng: Random,
    private readonly name: string,
  ) {
    sets.forEach((set, n) => {
      for (const u of set.units)
        this.units.push({
          set: n,
          at: screenAt(u),
          show: { kind: 'static' },
          hold: 0,
          next: rng.range(...this.byLevel(TVS.every)),
          switchedOff: false,
        });
    });
  }

  private byLevel(table: Record<number, [number, number]>): [number, number] {
    return table[this.level] ?? table[5]!;
  }

  private picture(): TvShow {
    return { kind: 'picture', name: this.rng.pick(TV_PICTURES[this.level] ?? TV_PICTURES[5]!) };
  }

  private message(): TvShow {
    return { kind: 'text', lines: this.rng.pick(messages(this.name)) };
  }

  /** ¿Se ven encendidas? Sin corriente, las de arriba no. */
  powered(power: boolean): boolean {
    return power || this.level >= TVS.alwaysOn;
  }

  /** Apagar a mano la tele `index`. */
  switchOff(index: number): void {
    const u = this.units[index];
    if (!u || u.show.kind === 'off') return;
    u.show = { kind: 'off' };
    u.switchedOff = true;
    u.hold = this.rng.range(...TVS.offFor);
  }

  /** ¿La está mirando? `min`: coseno del ángulo. */
  private sees(input: TvInput, at: Unit['at'], min: number): boolean {
    const dx = at.x - input.x;
    const dz = at.z - input.z;
    const len = Math.hypot(dx, dz) * Math.hypot(input.lookX, input.lookZ);
    return len > 0 && (dx * input.lookX + dz * input.lookZ) / len >= min;
  }

  update(dt: number, input: TvInput): TvEvent[] {
    const events: TvEvent[] = [];
    const live = this.powered(input.power);
    if (!live) {
      this.live = false;
      for (const u of this.units) u.show = { kind: 'off' };
      return events;
    }
    if (!this.live) {
      // Vuelve la luz: se encienden todas
      this.live = true;
      for (const u of this.units) {
        u.show = { kind: 'static' };
        u.switchedOff = false;
      }
      if (this.units[0]) events.push({ kind: 'on', at: this.units[0].at });
    }

    // Al acercarse a mirar un montón, todas a la vez
    if (this.level >= TVS.chorusLevel)
      for (const u of this.units) {
        if (this.chorused.has(u.set) || u.switchedOff) continue;
        if (Math.abs(u.at.y - input.y) > 2.5) continue;
        if (Math.hypot(u.at.x - input.x, u.at.z - input.z) > TVS.chorusDistance) continue;
        if (!this.sees(input, u.at, 0.85)) continue;
        this.chorused.add(u.set);
        const show = this.picture();
        for (const o of this.units)
          if (o.set === u.set && !o.switchedOff) {
            o.show = show;
            o.hold = TVS.chorusHold;
          }
        events.push({ kind: 'chorus', at: u.at });
      }

    for (const u of this.units) {
      if (u.switchedOff) {
        u.hold -= dt;
        const far = Math.hypot(u.at.x - input.x, u.at.z - input.z) > 9;
        if (u.hold > 0 || (!far && this.sees(input, u.at, 0.4))) continue;
        // Cuando no se la mira, vuelve; y no con estática
        u.switchedOff = false;
        u.show = this.level >= 2 ? { kind: 'picture', name: 'sleeper' } : this.message();
        u.hold = 2.5;
        events.push({ kind: 'on', at: u.at });
      } else if (u.show.kind === 'static') {
        u.next -= dt;
        if (u.next > 0) continue;
        u.show = this.level >= 2 && this.rng.chance(TVS.text) ? this.message() : this.picture();
        u.hold = this.rng.range(...this.byLevel(TVS.hold));
        u.next = this.rng.range(...this.byLevel(TVS.every));
        events.push({ kind: 'flash', at: u.at });
      } else {
        u.hold -= dt;
        if (u.hold <= 0) u.show = { kind: 'static' };
      }
    }
    // Lo que se está emitiendo manda sobre los fogonazos sueltos de ese montón
    if (this.aired)
      for (const u of this.units)
        if (u.set === this.aired.set && !u.switchedOff) u.show = this.aired.show;
    return events;
  }
}
