import { describe, expect, it } from 'vitest';
import { Random } from '../src/core/prng';
import { SHADOW, SUMMONS } from '../src/core/tension';
import { generateWorld } from '../src/gen/world';
import { ShadowStalker, type Point, type Route, type ShadowFrame } from '../src/systems/shadow';
import { computeStationGeometry } from '../src/world/stationGeometry';

const DT = 0.05;
/** Una sala despejada de 30 × 30 m con un punto cada 3 m. */
const SPOTS: Point[] = Array.from({ length: 121 }, (_, n) => ({
  x: (n % 11) * 3 - 15,
  z: Math.floor(n / 11) * 3 - 15,
}));

const frame = (over: Partial<ShadowFrame> = {}): ShadowFrame => ({
  dt: DT,
  player: { x: 0, z: 0 },
  forward: { x: 0, z: 1 },
  tension: 0.5,
  active: true,
  busy: false,
  waiting: false,
  sight: 14,
  canSee: () => true,
  ...over,
});

/** Mira hacia donde está la figura. */
const facing = (s: ShadowStalker): Point => {
  const f = s.figure!;
  const d = Math.hypot(f.x, f.z) || 1;
  return { x: f.x / d, z: f.z / d };
};
/** Mira hacia el lado contrario. */
const away = (s: ShadowStalker): Point => {
  const f = facing(s);
  return { x: -f.x, z: -f.z };
};

const summoned = (seed: number): ShadowStalker => {
  const s = new ShadowStalker(new Random(seed));
  expect(s.summon(frame(), SPOTS)).toBe(true);
  return s;
};

/** Segundos que pasan hasta `until`, o `Infinity`. */
function run(
  s: ShadowStalker,
  seconds: number,
  look: (s: ShadowStalker) => Partial<ShadowFrame>,
  until: (event: string | null) => boolean,
): number {
  for (let t = 0; t < seconds; t += DT) {
    const event = s.update(frame(s.figure ? look(s) : {}), SPOTS);
    if (until(event)) return t;
  }
  return Infinity;
}

describe('la Sombra', () => {
  it('no aparece si no toca, ni nada más llegar a una estación', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = new ShadowStalker(new Random(seed));
      expect(
        run(
          s,
          300,
          () => ({}),
          () => s.figure !== null,
        ),
      ).toBeGreaterThanOrEqual(SHADOW.arrivalGrace);
      const off = new ShadowStalker(new Random(seed));
      for (let t = 0; t < 300; t += DT) off.update(frame({ active: false }), SPOTS);
      expect(off.figure).toBeNull();
    }
  });

  it('esperando en el andén aparece antes y más veces, sin saltarse la tregua de llegada', () => {
    const haunt = (waiting: boolean) => {
      let first = 0;
      let shortest = Infinity;
      let appearances = 0;
      for (let seed = 0; seed < 50; seed++) {
        const s = new ShadowStalker(new Random(seed));
        let was = false;
        let began = Infinity;
        for (let t = 0; t < 300; t += DT) {
          // sin mirarla de cerca: se descarta que coja al jugador y corte la cuenta
          s.update(frame({ waiting, busy: true }), SPOTS);
          if (s.figure && !was) {
            appearances++;
            began = Math.min(began, t);
          }
          was = s.figure !== null;
        }
        first += began;
        shortest = Math.min(shortest, began);
      }
      return { first: first / 50, shortest, appearances };
    };
    const calm = haunt(false);
    const waiting = haunt(true);
    expect(waiting.first).toBeLessThan(calm.first * 0.7);
    expect(waiting.appearances).toBeGreaterThan(calm.appearances * 1.25);
    expect(waiting.shortest).toBeGreaterThanOrEqual(SHADOW.arrivalGrace - DT);
  });

  it('mirarla sin apartar la vista te tira, y no antes de unos segundos', () => {
    for (let seed = 0; seed < 100; seed++) {
      const s = summoned(seed);
      expect(s.update(frame({ forward: facing(s) }), SPOTS)).toBe('sighted');
      const at = { ...s.figure! };
      const t = run(
        s,
        20,
        (x) => ({ forward: facing(x) }),
        (e) => e === 'caught',
      );
      expect(t).toBeGreaterThan(SHADOW.stareNear - 0.5);
      expect(t).toBeLessThan(SHADOW.stareFar + 0.5);
      expect(s.figure).toEqual(at); // quieta mientras la miras
    }
  });

  it('sin mirarla no se nota nada, por cerca que esté', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = summoned(seed);
      const forward = away(s);
      for (let t = 0; t < 20 && s.figure; t += DT) {
        s.update(frame({ forward }), SPOTS);
        if (s.stress === 1) break; // te ha cogido
        expect(s.presence({ x: 0, z: 0 })).toBe(0);
      }
    }
  });

  it('encontrarla vuelve a ser un sobresalto cada vez que se ha movido, y solo entonces', () => {
    let again = 0;
    for (let seed = 0; seed < 100; seed++) {
      const s = summoned(seed);
      expect(s.update(frame({ forward: facing(s) }), SPOTS)).toBe('sighted');
      // Apartar la vista un momento sin que se mueva no repite el golpe
      s.update(frame({ forward: away(s) }), SPOTS);
      if (!s.figure) continue;
      expect(s.update(frame({ forward: facing(s) }), SPOTS)).toBeNull();
      const before = s.figure;
      const forward = away(s);
      for (let t = 0; t < 8 && s.figure === before; t += DT) s.update(frame({ forward }), SPOTS);
      if (!s.figure || s.figure === before) continue;
      expect(s.update(frame({ forward: facing(s) }), SPOTS)).toBe('sighted');
      again++;
    }
    expect(again).toBeGreaterThan(20);
  });

  it('sin mirarla se acerca, siempre fuera de la vista', () => {
    for (let seed = 0; seed < 100; seed++) {
      const s = summoned(seed);
      const start = Math.hypot(s.figure!.x, s.figure!.z);
      const forward = away(s);
      for (let t = 0; t < 14 && s.figure; t += DT) {
        const before = s.figure;
        s.update(frame({ forward }), SPOTS);
        if (s.figure && s.figure !== before) {
          const d = Math.hypot(s.figure.x, s.figure.z);
          const cos = (s.figure.x * forward.x + s.figure.z * forward.z) / d;
          expect(cos).toBeLessThan(Math.cos((35 * Math.PI) / 180));
        }
      }
      if (start > 8 && s.figure) {
        expect(Math.hypot(s.figure.x, s.figure.z)).toBeLessThan(start);
      }
    }
  });

  it('si te quedas quieto sin mirar, a veces llega a cogerte', () => {
    let caught = 0;
    for (let seed = 0; seed < 200; seed++) {
      const s = summoned(seed);
      const forward = away(s);
      if (
        run(
          s,
          40,
          () => ({ forward }),
          (e) => e === 'caught',
        ) < 40
      )
        caught++;
    }
    expect(caught).toBeGreaterThan(100);
  });

  it('con una pantalla abierta se acerca pero no te coge', () => {
    for (let seed = 0; seed < 100; seed++) {
      const s = summoned(seed);
      expect(
        run(
          s,
          40,
          () => ({ busy: true }),
          (e) => e === 'caught',
        ),
      ).toBe(Infinity);
      if (s.figure) expect(Math.hypot(s.figure.x, s.figure.z)).toBeGreaterThan(2);
    }
  });

  it('apartando la vista a tiempo te recuperas', () => {
    const s = summoned(3);
    for (let t = 0; t < 2; t += DT) s.update(frame({ forward: facing(s) }), SPOTS);
    const high = s.stress;
    expect(high).toBeGreaterThan(0.2);
    for (let t = 0; t < 2 && s.figure; t += DT) s.update(frame({ forward: away(s) }), SPOTS);
    expect(s.stress).toBeLessThan(high);
  });

  it('alejándose lo bastante se la pierde', () => {
    const s = summoned(5);
    expect(s.update(frame({ player: { x: 100, z: 100 } }), SPOTS)).toBe('vanished');
    expect(s.figure).toBeNull();
  });

  it('no aparece donde no hay línea de visión', () => {
    const s = new ShadowStalker(new Random(9));
    for (let t = 0; t < 200; t += DT) s.update(frame({ canSee: () => false }), SPOTS);
    expect(s.figure).toBeNull();
  });

  it('en toda estación hay sitios despejados donde plantarse', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const net = generateWorld(seed).network;
      for (const st of net.stations) {
        const geo = computeStationGeometry(st);
        expect(geo.standing.length, `semilla ${seed} ${st.id}`).toBeGreaterThan(10);
        for (const p of geo.standing) expect(geo.areaAt(p.x, p.z, p.y)).not.toBeNull();
      }
    }
  });
});

describe('la persecución (has acudido a la llamada)', () => {
  const straight: Route = (from, to) => [from, to];
  const hunted = (seed: number): ShadowStalker => {
    const s = new ShadowStalker(new Random(seed));
    expect(s.hunt(frame({ canSee: () => false }), SPOTS, straight)).toBe(true);
    return s;
  };
  const gap = (s: ShadowStalker, p: Point): number =>
    Math.hypot(s.figure!.x - p.x, s.figure!.z - p.z);

  it('sale a unos metros y viene aunque la mires', () => {
    const s = hunted(3);
    expect(s.hunting).toBe(true);
    const start = gap(s, { x: 0, z: 0 });
    expect(start).toBeGreaterThanOrEqual(5);
    for (let t = 0; t < 2; t += DT) s.update(frame({ forward: facing(s) }), SPOTS);
    expect(s.seen).toBe(true);
    expect(gap(s, { x: 0, z: 0 })).toBeCloseTo(start - 2 * SUMMONS.speed, 0);
  });

  it('quien se queda quieto cae', () => {
    const s = hunted(4);
    const took = run(
      s,
      SUMMONS.chase,
      (x) => ({ forward: away(x) }),
      (e) => e === 'caught',
    );
    expect(took).toBeLessThan(SUMMONS.chase);
  });

  it('corriendo se la deja atrás, y al rato ya no está', () => {
    const s = hunted(5);
    const player = { x: 0, z: 0 };
    let caught = false;
    for (let t = 0; t < SUMMONS.chase + 5 && s.figure; t += DT) {
      const d = gap(s, player) || 1;
      const forward = { x: (player.x - s.figure.x) / d, z: (player.z - s.figure.z) / d };
      player.x += forward.x * 4 * DT;
      player.z += forward.z * 4 * DT;
      caught = s.update(frame({ player, forward }), SPOTS) === 'caught' || caught;
    }
    expect(caught).toBe(false);
    expect(s.figure).toBeNull();
    expect(s.hunting).toBe(false);
  });
});
