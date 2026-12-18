import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/gen/world';
import { newSave } from '../src/core/save';
import { runSeed } from '../src/core/prng';
import { planFuses } from '../src/gen/consumables';
import {
  DEPOT_PUZZLE,
  isAligned,
  planDepotPuzzle,
  solveSequence,
  turnCrank,
} from '../src/gen/puzzles';
import type { RunState } from '../src/gen/types';
import {
  INVENTORY_SLOTS,
  addItem,
  countItem,
  grantKey,
  hasKey,
  removeItems,
} from '../src/systems/inventory';
import { checkDescend, checkKeyPickup } from '../src/systems/access';

const freshRun = (): RunState => ({
  runNumber: 1,
  runSeed: 1,
  elapsed: 0,
  inventory: [],
  collected: [],
  puzzleState: {},
  solved: [],
});

describe('inventario y llavero', () => {
  it('tiene 6 casillas y se llena', () => {
    const run = freshRun();
    for (let i = 0; i < INVENTORY_SLOTS; i++) expect(addItem(run, 'fuse')).toBe(true);
    expect(addItem(run, 'fuse')).toBe(false);
    expect(countItem(run, 'fuse')).toBe(INVENTORY_SLOTS);
  });

  it('gasta solo si hay suficientes', () => {
    const run = freshRun();
    addItem(run, 'fuse');
    addItem(run, 'fuse');
    expect(removeItems(run, 'fuse', 3)).toBe(false);
    expect(countItem(run, 'fuse')).toBe(2);
    expect(removeItems(run, 'fuse', 2)).toBe(true);
    expect(run.inventory).toEqual([]);
  });

  it('el llavero es persistente y no duplica', () => {
    const save = newSave(1);
    expect(hasKey(save, 'card_blue')).toBe(false);
    grantKey(save, 'card_blue');
    grantKey(save, 'card_blue');
    expect(hasKey(save, 'card_blue')).toBe(true);
    expect(save.persistentUnlocks).toEqual(['key:card_blue']);
  });
});

describe('reglas de acceso', () => {
  const net = generateWorld(42).network;
  const placement = (key: string) => net.keys.find((k) => k.key === key)!;

  it('la tarjeta azul no pide nada; la palanca pide la tarjeta azul', () => {
    const save = newSave(42);
    const run = freshRun();
    expect(checkKeyPickup(placement('card_blue'), save, run).ok).toBe(true);
    const denied = checkKeyPickup(placement('lever_l2'), save, run);
    expect(denied.ok).toBe(false);
    grantKey(save, 'card_blue');
    expect(checkKeyPickup(placement('lever_l2'), save, run).ok).toBe(true);
  });

  it('el pase de la Línea 4 pide 3 fusibles y los gasta', () => {
    const save = newSave(42);
    const run = freshRun();
    addItem(run, 'fuse');
    addItem(run, 'fuse');
    const short = checkKeyPickup(placement('pass_l4'), save, run);
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.message).toContain('2/3');
    addItem(run, 'fuse');
    const ok = checkKeyPickup(placement('pass_l4'), save, run);
    expect(ok).toEqual({ ok: true, consumes: { item: 'fuse', count: 3 } });
  });

  it('el puzle de cocheras bloquea hasta que se resuelva', () => {
    const save = newSave(42);
    const run = freshRun();
    expect(checkKeyPickup(placement('card_red'), save, run).ok).toBe(false);
    run.solved.push('depot_panel');
    expect(checkKeyPickup(placement('card_red'), save, run).ok).toBe(true);
  });

  it('un enlace vertical cerrado exige la llave de su candado', () => {
    const locked = net.edges.filter((e) => e.line === undefined && e.lock);
    expect(locked.length).toBeGreaterThan(0);
    for (const e of locked) {
      const save = newSave(42); // partida nueva por enlace: varios comparten candado
      expect(checkDescend(e, net, save).ok).toBe(false);
      const key = net.locks.find((l) => l.id === e.lock)!.key;
      grantKey(save, key);
      expect(checkDescend(e, net, save).ok).toBe(true);
    }
  });
});

/**
 * Un bot juega la cadena entera con las mismas reglas que el juego: en cada nivel recorre todas
 * las estaciones (se llega a todas por línea), coge fusibles y llaves que pueda, y baja por un
 * enlace abierto. Si algo del generador o de las reglas se rompe, no llega a la salida.
 */
function playThrough(seed: number, solvePuzzle: boolean): { level: number; exit: boolean } {
  const net = generateWorld(seed).network;
  const save = newSave(seed);
  const run: RunState = { ...freshRun(), runSeed: runSeed(seed, 1) };
  const fuses = planFuses(net, run.runSeed);
  let level = 1;
  for (let step = 0; step < 20; step++) {
    const stations = new Set(net.stations.filter((s) => s.level === level).map((s) => s.id));
    // Fusibles del nivel
    for (const f of fuses) if (stations.has(f.station)) addItem(run, f.item);
    // Si el nivel tiene el cuadro de mandos, el bot gira las manivelas de verdad con las reglas del puzle
    if (
      solvePuzzle &&
      net.keys.some((k) => stations.has(k.station) && k.requires?.type === 'puzzle')
    ) {
      const puzzle = planDepotPuzzle(net.worldSeed);
      let state = (run.puzzleState[DEPOT_PUZZLE] ??= [...puzzle.start]);
      for (const crank of solveSequence(puzzle.moves, state) ?? []) {
        state = turnCrank(puzzle.moves, state, crank);
      }
      run.puzzleState[DEPOT_PUZZLE] = state;
      if (isAligned(state)) run.solved.push(DEPOT_PUZZLE);
    }
    // Llaves del nivel, repetido hasta que no entre ninguna más (unas desbloquean otras)
    const pending = net.keys.filter((k) => stations.has(k.station));
    let progress = true;
    while (progress) {
      progress = false;
      for (const k of pending.slice()) {
        const a = checkKeyPickup(k, save, run);
        if (!a.ok) continue;
        if (a.consumes) removeItems(run, a.consumes.item, a.consumes.count);
        grantKey(save, k.key);
        pending.splice(pending.indexOf(k), 1);
        progress = true;
      }
    }
    if (net.exit && stations.has(net.exit.station)) return { level, exit: true };
    const down = net.edges.find(
      (e) => e.line === undefined && stations.has(e.from) && checkDescend(e, net, save).ok,
    );
    if (!down) return { level, exit: false };
    level = net.stations.find((s) => s.id === down.to)!.level;
  }
  return { level, exit: false };
}

describe('la cadena se puede jugar con las reglas reales', () => {
  it('llega a la salida en 200 semillas (resolviendo el puzle girando manivelas)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(playThrough(seed, true), `semilla ${seed}`).toEqual({ level: 5, exit: true });
    }
  });

  it('sin resolver el puzle de cocheras se queda en el Nivel -4', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(playThrough(seed, false), `semilla ${seed}`).toEqual({ level: 4, exit: false });
    }
  });
});
