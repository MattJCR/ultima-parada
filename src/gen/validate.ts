import { NETWORK_RULES, LEVEL_COUNT } from './network';
import { isLineEdge, reachableFrom, stationsOfLevel } from './graph';
import { CHAIN, EXIT_LEVEL } from './progression';
import { simulatePlayer } from './simulate';
import { CELL, FLOOR_H, cellKey, connectorsMatch } from './geometry';
import { instanceGeometry } from './layout';
import { ROOM_MODULE, floorsOf } from './modules';
import type { Network } from './types';

/** Comprueba las invariantes del grafo. Devuelve la lista de problemas (vacía = válido). */
export function validateNetwork(net: Network): string[] {
  const R = NETWORK_RULES;
  const errors: string[] = [];
  const ids = new Set(net.stations.map((s) => s.id));
  if (ids.size !== net.stations.length) errors.push('ids de estación duplicados');
  if (!ids.has(net.startStation)) errors.push('la estación inicial no existe');

  for (let level = 1; level <= LEVEL_COUNT; level++) {
    const stations = stationsOfLevel(net, level);
    const lines = net.lines.filter((l) => l.level === level);
    const tag = `nivel ${level}`;

    if (stations.length < R.stationsPerLevel[0] || stations.length > R.stationsPerLevel[1]) {
      errors.push(`${tag}: ${stations.length} estaciones`);
    }
    if (stations.filter((s) => s.anchor).length !== 1)
      errors.push(`${tag}: debe haber un único ancla`);
    if (lines.length < R.linesPerLevel[0] || lines.length > R.linesPerLevel[1]) {
      errors.push(`${tag}: ${lines.length} líneas`);
    }

    const served = new Set<string>();
    for (const line of lines) {
      if (line.stops.length < R.minLineStops)
        errors.push(`${line.id}: menos de ${R.minLineStops} paradas`);
      if (new Set(line.stops).size !== line.stops.length)
        errors.push(`${line.id}: parada repetida`);
      for (const stop of line.stops) {
        served.add(stop);
        if (!stations.some((s) => s.id === stop))
          errors.push(`${line.id}: parada ${stop} de otro nivel`);
      }
    }
    for (const s of stations) {
      if (!served.has(s.id)) errors.push(`${s.id}: sin línea`);
      if (s.platforms.length !== lines.filter((l) => l.stops.includes(s.id)).length) {
        errors.push(`${s.id}: andenes no coinciden con sus líneas`);
      }
    }

    const tunnels = net.edges.filter((e) => isLineEdge(e) && stations.some((s) => s.id === e.from));
    const expected = lines.reduce((sum, l) => sum + l.stops.length - 1, 0);
    if (tunnels.length !== expected)
      errors.push(`${tag}: ${tunnels.length} túneles, se esperaban ${expected}`);

    // Todo el nivel es alcanzable moviéndose solo por líneas desde su ancla
    const anchor = stations.find((s) => s.anchor);
    if (anchor) {
      const reach = reachableFrom(net, anchor.id, isLineEdge);
      if (stations.some((s) => !reach.has(s.id))) errors.push(`${tag}: estaciones inconexas`);
    }

    // Conexiones verticales hacia el nivel siguiente
    if (level < LEVEL_COUNT) {
      const down = net.edges.filter((e) => !isLineEdge(e) && stations.some((s) => s.id === e.from));
      if (down.length < R.verticalPerLevel[0] || down.length > R.verticalPerLevel[1]) {
        errors.push(`${tag}: ${down.length} conexiones verticales`);
      }
      if (new Set(down.map((e) => e.from)).size !== down.length)
        errors.push(`${tag}: origen vertical repetido`);
      const lower = stationsOfLevel(net, level + 1);
      for (const e of down) {
        const from = stations.find((s) => s.id === e.from);
        const to = lower.find((s) => s.id === e.to);
        if (!to) errors.push(`${tag}: la conexión ${e.from}→${e.to} no baja un nivel`);
        if (from?.anchor) errors.push(`${tag}: conexión vertical desde el ancla`);
      }
      if (!down.some((e) => lower.find((s) => s.id === e.to)?.anchor)) {
        errors.push(`${tag}: ninguna conexión aterriza en el ancla de abajo`);
      }
    }
  }

  // Sin candados, toda la red es alcanzable desde la estación inicial
  const all = reachableFrom(net, net.startStation);
  const lost = net.stations.filter((s) => !all.has(s.id));
  if (lost.length)
    errors.push(`inalcanzables desde el inicio: ${lost.map((s) => s.id).join(', ')}`);
  return errors;
}

/** Comprueba candados, llaves y salida, y que un jugador perfecto puede llegar a la salida. */
export function validateProgression(net: Network): string[] {
  const errors: string[] = [];
  const station = new Map(net.stations.map((s) => [s.id, s]));

  if (net.locks.length !== CHAIN.length)
    errors.push(`${net.locks.length} candados, se esperaban ${CHAIN.length}`);

  for (const step of CHAIN) {
    const tag = `paso del nivel ${step.level}`;
    const lock = net.locks.find((l) => l.id === step.lock.id);
    if (!lock) {
      errors.push(`${tag}: falta el candado ${step.lock.id}`);
      continue;
    }
    const gates = net.edges.filter(
      (e) => !isLineEdge(e) && station.get(e.from)?.level === step.level,
    );
    if (gates.some((e) => e.lock !== lock.id))
      errors.push(`${tag}: una conexión vertical no tiene el candado`);
    if (step.edgeKind && gates.some((e) => e.kind !== step.edgeKind))
      errors.push(`${tag}: tipo de conexión incorrecto`);

    const placements = net.keys.filter((k) => k.key === step.key);
    if (placements.length !== 1) {
      errors.push(`${tag}: la llave ${step.key} está colocada ${placements.length} veces`);
      continue;
    }
    const placed = station.get((placements[0] as (typeof placements)[number]).station);
    if (!placed) errors.push(`${tag}: la llave está en una estación inexistente`);
    else {
      if (placed.level !== step.level)
        errors.push(`${tag}: la llave está en el nivel ${placed.level}`);
      if (placed.anchor) errors.push(`${tag}: la llave está en el ancla`);
    }
  }

  // Los candados solo van en conexiones verticales
  if (net.edges.some((e) => e.lock && isLineEdge(e))) errors.push('candado en un túnel de línea');

  if (!net.exit) errors.push('no hay salida');
  else {
    const exit = station.get(net.exit.station);
    if (exit?.level !== EXIT_LEVEL) errors.push('la salida no está en el último nivel');
    if (exit?.anchor) errors.push('la salida está en el ancla');
  }

  const sim = simulatePlayer(net);
  if (sim.collected.length !== net.keys.length)
    errors.push('hay llaves inalcanzables para un jugador perfecto');
  if (!sim.exitReached) errors.push('la salida es inalcanzable para un jugador perfecto');
  return errors;
}

/** Layout de cada estación: sin solapes, uniones coherentes, todo conectado y con todo lo que exige el grafo. */
export function validateLayout(net: Network): string[] {
  const errors: string[] = [];
  const family = { stairs: 'stairs', elevator: 'elevator', tunnel: 'ramp' } as const;

  for (const st of net.stations) {
    const tag = st.id;
    if (st.modules.length === 0) {
      errors.push(`${tag}: sin módulos`);
      continue;
    }
    const geo = st.modules.map((m) => instanceGeometry(m));
    const occupied = new Map<string, number>();

    st.modules.forEach((m, i) => {
      const g = geo[i];
      if (!g) {
        errors.push(`${tag}: módulo con nombre inválido ${m.module}`);
        return;
      }
      if (g.level !== st.level) errors.push(`${tag}: ${m.module} no es del nivel ${st.level}`);
      if (m.position[0] % CELL !== 0 || m.position[2] % CELL !== 0 || m.position[1] % FLOOR_H !== 0)
        errors.push(`${tag}: ${m.module} fuera de la rejilla`);
      const keys: string[] = [];
      for (let f = 0; f < floorsOf(g.def); f++)
        for (const [x, z] of g.cells) keys.push(`${cellKey(x, z)},${g.floor + f}`);
      for (const [x, z] of g.below) keys.push(`${cellKey(x, z)},${g.floor - 1}`);
      for (const key of keys) {
        if (occupied.has(key))
          errors.push(`${tag}: solape entre módulos ${occupied.get(key)} y ${i}`);
        occupied.set(key, i);
      }
    });
    if (geo.some((g) => !g)) continue;

    // El túnel profundo de cada andén (celdas reservadas) no puede pisar otro módulo ni otro túnel
    const reserved = new Map<string, number>();
    geo.forEach((g, i) => {
      for (const [x, z] of g?.reserve ?? []) {
        const key = `${cellKey(x, z)},${g!.floor}`;
        if (occupied.has(key))
          errors.push(`${tag}: el túnel de ${i} pisa el módulo ${occupied.get(key)}`);
        if (reserved.has(key))
          errors.push(`${tag}: los túneles de ${reserved.get(key)} e ${i} se solapan`);
        reserved.set(key, i);
      }
    });

    if (geo[0]?.def.type !== 'vestibule')
      errors.push(`${tag}: el primer módulo debe ser el vestíbulo`);

    // Uniones: abertura coincidente, orientaciones opuestas, anchura igual; un conector, una unión
    const usedConn = new Set<string>();
    for (const j of st.joints) {
      const a = geo[j.a]?.connectors[j.ca];
      const b = geo[j.b]?.connectors[j.cb];
      if (!a || !b) {
        errors.push(`${tag}: unión con índices inválidos`);
        continue;
      }
      if (!connectorsMatch(a, b)) errors.push(`${tag}: unión ${j.a}-${j.b} desalineada`);
      for (const key of [`${j.a}:${j.ca}`, `${j.b}:${j.cb}`]) {
        if (usedConn.has(key)) errors.push(`${tag}: conector ${key} unido dos veces`);
        usedConn.add(key);
      }
    }

    // Todo conectado con el vestíbulo
    const adj = st.modules.map(() => [] as number[]);
    for (const j of st.joints) {
      adj[j.a]?.push(j.b);
      adj[j.b]?.push(j.a);
    }
    const seen = new Set([0]);
    const queue = [0];
    for (let q = 0; q < queue.length; q++) {
      for (const n of adj[queue[q] as number] ?? []) {
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (seen.size !== st.modules.length) errors.push(`${tag}: módulos desconectados del vestíbulo`);

    // Andenes: cada uno exactamente una vez, y sin pasarse de las vías del módulo
    const hosted = st.modules.flatMap((m) => m.platforms ?? []);
    if ([...hosted].sort().join() !== [...st.platforms].sort().join())
      errors.push(`${tag}: andenes mal repartidos`);
    st.modules.forEach((m, i) => {
      if ((m.platforms?.length ?? 0) !== (geo[i]?.def.platformSlots ?? 0))
        errors.push(`${tag}: ${m.module} con andenes ≠ vías`);
    });

    // Enlaces verticales
    for (const e of net.edges.filter((x) => !isLineEdge(x))) {
      const wanted: [string, 'down' | 'landing', string][] = [];
      if (e.from === st.id) wanted.push([`${family[e.kind]}_down`, 'down', e.to]);
      if (e.to === st.id) wanted.push([`${family[e.kind]}_landing`, 'landing', e.from]);
      for (const [type, direction, peer] of wanted) {
        const found = st.modules.filter(
          (m, i) =>
            geo[i]?.def.type === type &&
            m.vertical?.direction === direction &&
            m.vertical.peer === peer,
        );
        if (found.length !== 1) errors.push(`${tag}: falta ${type} hacia ${peer}`);
      }
    }
    const verticals = st.modules.filter((m) => m.vertical).length;
    const expectedVerticals = net.edges.filter(
      (e) => !isLineEdge(e) && (e.from === st.id || e.to === st.id),
    ).length;
    if (verticals !== expectedVerticals)
      errors.push(`${tag}: ${verticals} enlaces verticales, se esperaban ${expectedVerticals}`);

    // Salas con función de juego
    const rooms = net.keys.filter((k) => k.station === st.id).map((k) => k.room);
    if (net.exit?.station === st.id) rooms.push('exit');
    const present = st.modules.flatMap((m, i) =>
      (geo[i]?.def.rooms ?? []).map((r) => [r, m] as const),
    );
    for (const room of rooms) {
      if (!present.some(([r, m]) => r === room && m.module.includes(`_${ROOM_MODULE[room]}_`))) {
        errors.push(`${tag}: falta la sala ${room}`);
      }
    }
    if (present.length !== rooms.length) errors.push(`${tag}: salas de más`);
  }
  return errors;
}

/** Grafo + progresión + layout. */
export function validateWorld(net: Network): string[] {
  return [...validateNetwork(net), ...validateProgression(net), ...validateLayout(net)];
}
