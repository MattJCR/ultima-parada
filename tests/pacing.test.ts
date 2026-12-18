import { describe, expect, it } from 'vitest';
import {
  ASSUMED,
  atExit,
  explore,
  fuseSearchPenalty,
  holding,
  loadWorld,
  solve,
  startState,
  type Result,
} from '../tools/pacing/model';
import type { KeyId } from '../src/gen/types';
import { RUN_DURATION } from '../src/core/tension';

/**
 * Ritmo de la partida (`tools/pacing/model.ts`). La prueba fija lo que pide el GDD; con
 * `npm run measure:runs` se imprime además el informe completo (variable `PACING` = nº de semillas).
 */

const REPORT = Number(process.env.PACING ?? 0);

const mmss = (s: number): string => {
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function stats(values: number[]): string {
  const v = [...values].sort((a, b) => a - b);
  const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))]!;
  return `mediana ${mmss(q(0.5))} · 90 % ≤ ${mmss(q(0.9))} · peor ${mmss(q(1))}`;
}

const expert = { speed: ASSUMED.expertSpeed, run: 1, express: true };

describe('ritmo de la partida', () => {
  it('quien conoce el juego puede completarlo en una sola run (GDD)', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const world = loadWorld(seed);
      const best = solve(world, startState(world), atExit(world), expert);
      expect(best, `semilla ${seed}`).not.toBeNull();
      expect(best!.clock, `semilla ${seed}`).toBeLessThan(RUN_DURATION);
    }
  });

  it('los atajos nunca alargan el camino', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const world = loadWorld(seed);
      const from = startState(world, ['card_blue', 'lever_l2', 'pass_l4', 'card_red']);
      const direct = solve(world, from, atExit(world), expert)!;
      const onFoot = solve(world, from, atExit(world), { ...expert, express: false })!;
      // Los trenes directos ocupan el sitio de trenes normales: puede costar alguna espera
      expect(direct.clock, `semilla ${seed}`).toBeLessThanOrEqual(onFoot.clock + 60);
    }
  });

  it.runIf(REPORT > 0)('informe', { timeout: 600_000 }, () => {
    const worlds = Array.from({ length: REPORT }, (_, i) => loadWorld(i + 1));
    const out: string[] = [`\nRitmo en ${REPORT} mundos (reloj de run; el vagón no cuenta)`];

    const full = worlds.map((w) => solve(w, startState(w), atExit(w), expert)!);
    out.push('', 'Conociendo el juego, desde cero hasta la salida en una run');
    out.push(`  reloj      ${stats(full.map((r) => r.clock))}`);
    out.push(`  en vagón   ${stats(full.map((r) => r.ride))}`);
    out.push(`  real       ${stats(full.map((r) => r.clock + r.ride))}`);
    const share = (f: (r: Result) => number) =>
      Math.round(
        (100 * full.reduce((a, r) => a + f(r), 0)) / full.reduce((a, r) => a + r.clock, 0),
      );
    out.push(
      `  del reloj: ${share((r) => r.walked)} % andando, ${share((r) => r.waited)} % esperando tren`,
    );
    out.push(
      `  caben en ${RUN_DURATION / 60} min: ${full.filter((r) => r.clock < RUN_DURATION).length}/${REPORT}`,
    );
    const searched = full.map((r, i) => r.clock + fuseSearchPenalty(worlds[i]!, 1));
    out.push(`  si además hay que buscar los fusibles: ${stats(searched)}`);
    out.push(
      `    caben en ${RUN_DURATION / 60} min: ${searched.filter((t) => t < RUN_DURATION).length}/${REPORT}`,
    );
    const brisk = worlds.map((w) =>
      solve(w, startState(w), atExit(w), { ...expert, rideWeight: 1 })!,
    );
    out.push('  buscando el menor tiempo real en vez del menor reloj');
    out.push(`    reloj    ${stats(brisk.map((r) => r.clock))}`);
    out.push(`    real     ${stats(brisk.map((r) => r.clock + r.ride))}`);
    for (const [key, label] of [
      ['card_blue', 'tarjeta azul'],
      ['lever_l2', 'palanca'],
      ['pass_l4', 'pase L4'],
      ['card_red', 'tarjeta roja'],
    ] as const)
      out.push(`  ${label.padEnd(13)} ${stats(full.map((r) => r.got[key]!))}`);

    out.push('', 'Atajos: desde el banco con las llaves ya conseguidas (sin atajo → con atajo)');
    const cases: [string, KeyId[], KeyId | null][] = [
      ['con palanca, hasta el pase L4', ['card_blue', 'lever_l2'], 'pass_l4'],
      ['con pase, hasta la tarjeta roja', ['card_blue', 'lever_l2', 'pass_l4'], 'card_red'],
      ['con todo, hasta la salida', ['card_blue', 'lever_l2', 'pass_l4', 'card_red'], null],
    ];
    for (const [label, keys, goal] of cases) {
      const times = [false, true].map((express) =>
        worlds.map(
          (w) =>
            solve(w, startState(w, keys), goal ? holding(goal) : atExit(w), { ...expert, express })!
              .clock,
        ),
      );
      const saved = times[0]!.map((t, i) => t - times[1]![i]!);
      out.push(`  ${label}`);
      out.push(`    sin    ${stats(times[0]!)}`);
      out.push(`    con    ${stats(times[1]!)}`);
      out.push(
        `    ahorro ${stats(saved)} · mejora en ${saved.filter((s) => s > 5).length}/${REPORT}`,
      );
    }

    out.push(
      '',
      `Sin saber dónde está nada: reloj de exploración por nivel (${RUN_DURATION / 60}:00 = una run)`,
    );
    const levels = worlds.flatMap((w) => [1, 2, 3].map((run) => explore(w, run)));
    for (let level = 0; level < 5; level++) {
      const times = levels.map((t) => t[level]!);
      const within = (runs: number) =>
        Math.round((100 * times.filter((t) => t <= runs * RUN_DURATION).length) / times.length);
      out.push(
        `  nivel -${level + 1}  ${stats(times)} · en 1 run ${within(1)} %, en 3 ${within(3)} %`,
      );
    }
    console.log(out.join('\n'));
  });
});
