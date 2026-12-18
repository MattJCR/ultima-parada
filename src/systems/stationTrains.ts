import { createCrossingArms } from '../world/crossingArms';
import * as THREE from 'three';
import type { RunManager } from '../core/run';
import { TRAINS } from '../core/tension';
import { TrainPlanner, nextArrival, trainAt, type TrainArrival } from '../gen/trains';
import type { BuiltStation } from '../world/stationBuilder';
import type { TrainStop } from '../world/stationGeometry';
import {
  createTrainMesh,
  carDoorPoints,
  corridorPlanes,
  DOORS_PASSABLE,
  doorOpenness,
  placeTrain,
  TRAIN_START,
  trainOffset,
  type TrainMesh,
  CAR_GAP,
  TRAIN_LENGTH,
  TRAIN_WIDTH,
} from '../world/trainMesh';
import { DIR_VEC } from '../gen/geometry';
import type { StyleId } from '../gen/styles';
import { ROLLING_STOCK, type StockId } from '../world/rollingStock';
import { APPROACH_AUDIO_SECONDS, APPROACH_SECONDS, type TrainHear } from '../audio/mix';
import type { Interactable } from './interaction';
import { t } from '../i18n';

/**
 * Los trenes de la estación cargada: uno por andén, que aparece, para y se va según el reloj de la
 * run (`trainAt`). Mientras las puertas están abiertas se puede subir (E en una puerta).
 */

export interface StationTrainsContext {
  runs: RunManager;
  planner: TrainPlanner;
  /** Luz de faros compartida por todos los trenes (una sola, para no recompilar shaders por estación). */
  headlight: THREE.SpotLight;
  /** Posición de los pies del jugador (para no encerrarlo en el paso a nivel). */
  player?(): { x: number; y: number; z: number };
  /** Modelo del tren de una llegada. */
  stock(arrival: TrainArrival): StockId;
  /** El jugador sube al tren que está en el andén. */
  /** Sube al tren por una puerta del coche `car` (0 = cabeza). */
  board(arrival: TrainArrival, car: number): void;
  /** Está entrando (o ya está) el último tren de la run; `at`: su cabeza. Una vez por andén. */
  lastTrain?(at: THREE.Vector3): void;
}

/** Lo que se oye de un tren: dónde está y en qué momento de su visita. */
export interface TrainSound {
  id: string;
  /** Timbre de las puertas de su modelo. */
  chime: StyleId;
  /** Cabeza del tren y cola del convoy: suena desde el punto más cercano de entre los dos. */
  position: { x: number; y: number; z: number };
  tail: { x: number; y: number; z: number };
  hear: TrainHear;
  /** 0–1 dentro de `hear`. */
  progress: number;
  /** El tren en el que el jugador acaba de bajar. */
  ridden: boolean;
}

export interface StationTrains {
  items: Interactable[];
  /** ¿Atropella un tren en marcha a quien está en `p` (los pies), metido en la vía? */
  hits(p: { x: number; y: number; z: number }): boolean;
  /** ¿Están bajadas las barreras del paso a nivel? */
  crossingClosed(): boolean;
  /** Trenes audibles ahora: los que se ven y los que llegan en los próximos segundos por el túnel. */
  audio(): TrainSound[];
  /** Coloca los trenes según el reloj de la run (`dt`: segundos reales del fotograma). */
  update(dt: number): void;
  /** ¿Hay ahora algún tren con las puertas abiertas al que se pueda subir? */
  boarding(): boolean;
  /** Una línea por andén con el estado del tren, para el modo depuración. */
  debugLines(): string[];
  dispose(): void;
}

/** Segundos que el tren en el que se ha llegado sigue parado en el andén antes de irse. */
const RIDDEN_STAYS = 5;
/** Metros que la luz de los faros se queda por dentro de los extremos del corredor. */
const LIGHT_INSET = 6;
/** Metros que la fuente de sonido se queda por dentro de los extremos del corredor. */
const SOURCE_INSET = 2;
/** Por debajo de esta altura de los pies (m) se está en el foso de las vías. */
const IN_PIT = -0.4;

/**
 * `ridden`: andén en el que el jugador acaba de bajar de un tren. Ahí se ve su tren, parado unos
 * segundos y luego marchándose, en lugar de un andén vacío. No se puede volver a subir a él.
 */
export function createStationTrains(
  built: BuiltStation,
  ctx: StationTrainsContext,
  ridden?: string,
  /** Modelo del tren del que se acaba de bajar (el horario no lo trae). */
  riddenStock?: StockId,
): StationTrains {
  const group = new THREE.Group();
  group.name = 'trains';
  built.root.add(group);
  /** Un tren por andén y modelo que haya pasado por él. */
  const meshes: TrainMesh[] = [];
  const items: Interactable[] = [];
  let stops_index = 0;
  /** Coches del último tren visto en cada andén (el del que se acaba de bajar no trae horario). */
  const lastCars = new Map<string, number>();
  /** Andenes cuyo último tren ya se ha anunciado. */
  const heralded = new Set<string>();
  const stops = built.geometry.trainStops.map((stop) => {
    const index = stops_index++;
    const platform = stop.platform;
    const route = platform.split('/')[1]?.split('-')[1] ?? '1';
    const byStock = new Map<StockId, TrainMesh>();
    /** La malla del modelo `id` en este andén; se crea la primera vez que pasa uno. */
    const meshFor = (id: StockId): TrainMesh => {
      let mesh = byStock.get(id);
      if (!mesh) {
        mesh = createTrainMesh(
          // Cuanto más profundo, más sucio y oxidado
          {
            stock: id,
            dirt: 0.15 + 0.17 * (built.station.level - 1),
            seed: built.station.level * 31 + index,
            route,
          },
          corridorPlanes(stop),
        );
        mesh.group.visible = false;
        group.add(mesh.group);
        meshes.push(mesh);
        byStock.set(id, mesh);
      }
      return mesh;
    };
    /** Modelo del tren que se ve o se oye ahora en este andén. */
    let stock: StockId = (platform === ridden && riddenStock) || built.station.style;
    const arrivals = () => ctx.planner.arrivals(ctx.runs.run.runSeed, platform);
    let rid = platform === ridden ? 0 : -1; // segundos desde que se bajó; -1 = no aplica
    // El tren en el que viajó el jugador sustituye a la visita del horario que estuviera en curso: al
    // irse, esa visita no puede reaparecer (el reloj de la run estuvo parado durante el viaje). Se
    // ocultan todas las visitas que empezaron antes de que el tren del jugador se fuera.
    let hideBefore = -Infinity;
    const visit = (): ReturnType<typeof trainAt> => {
      if (rid >= 0) {
        // Parado un rato con las puertas abiertas (se cierran al final), como una parada normal
        if (rid < RIDDEN_STAYS)
          return { arrival: null as never, state: 'dwelling', progress: rid / RIDDEN_STAYS };
        const p = (rid - RIDDEN_STAYS) / TRAINS.departSeconds;
        if (p < 1) return { arrival: null as never, state: 'departing', progress: p };
        rid = -1; // ya se fue: vuelve el horario normal
        hideBefore = ctx.runs.run.elapsed;
      }
      return trainAt(arrivals(), ctx.runs.run.elapsed, hideBefore);
    };
    const tickRidden = (dt: number): void => {
      if (rid >= 0) rid += dt;
    };
    carDoorPoints(stop).forEach(({ point: p, car }, k) =>
      items.push({
        id: `board:${platform}:${k}`,
        position: new THREE.Vector3(p.x, p.y, p.z),
        enabled: () => rid < 0 && car < (lastCars.get(platform) ?? 3) && doorsPassable(visit()),
        prompt: () => t('prompt.boardTrain'),
        state: () => 'ready',
        use: () => {
          const v = visit();
          if (v?.state === 'dwelling') ctx.board(v.arrival, car);
        },
      }),
    );
    return {
      stop,
      arrivals,
      visit,
      tickRidden,
      isRidden: () => rid >= 0,
      /** El modelo del tren de `arrival` (sin ella, el último visto). */
      stockOf(arrival: TrainArrival | null | undefined): StockId {
        if (arrival) stock = ctx.stock(arrival);
        return stock;
      },
      /** Deja a la vista solo el modelo que toca. */
      show(id: StockId): TrainMesh {
        const mesh = meshFor(id);
        for (const other of byStock.values()) if (other !== mesh) other.group.visible = false;
        return mesh;
      },
    };
  });

  const doorsPassable = (v: ReturnType<typeof trainAt>): boolean =>
    v !== null && doorOpenness(v.state, v.progress) >= DOORS_PASSABLE;

  const world = new THREE.Vector3();
  /** La luz de los faros tampoco sale del túnel: sin sombras, alumbraría la sala de al otro lado. */
  const keepInCorridor = (p: THREE.Vector3, stop: TrainStop): void => {
    const [dx, dz] = DIR_VEC[stop.arriveDir] as readonly [number, number];
    const along = (p.x - stop.position.x) * dx + (p.z - stop.position.z) * dz;
    const [back, front] = stop.corridor;
    const move = THREE.MathUtils.clamp(along, back + LIGHT_INSET, front - LIGHT_INSET) - along;
    p.x += dx * move;
    p.z += dz * move;
  };
  const crossing = built.geometry.crossing;
  const arms = crossing ? createCrossingArms(group, crossing) : null;
  let closed = false;
  /** Hay un tren en el andén del paso, o está a punto de entrar. */
  const trainAtCrossing = (): boolean =>
    crossing !== null &&
    stops.some((s) => {
      if (!crossing.platforms.includes(s.stop.platform)) return false;
      if (s.visit()) return true;
      const next = nextArrival(s.arrivals(), ctx.runs.run.elapsed);
      return next !== null && next.time - ctx.runs.run.elapsed <= APPROACH_SECONDS;
    });
  /** Con alguien dentro no se baja el collider: se le deja salir. */
  const occupied = (): boolean => {
    const p = ctx.player?.();
    if (!p || !crossing) return false;
    const a = crossing.area;
    return (
      Math.abs(p.x - a.x) < a.sx / 2 + 0.4 &&
      Math.abs(p.z - a.z) < a.sz / 2 + 0.4 &&
      p.y < a.y + 0.8 &&
      p.y > a.y - 2
    );
  };

  return {
    items,
    crossingClosed: () => closed,
    hits(p) {
      if (p.y > IN_PIT || p.y < IN_PIT - 2) return false;
      return stops.some((s) => {
        const v = s.visit();
        if (!v || v.state === 'dwelling') return false;
        const [dx, dz] = DIR_VEC[s.stop.arriveDir] as readonly [number, number];
        const rx = p.x - s.stop.position.x;
        const rz = p.z - s.stop.position.z;
        if (Math.abs(rx * dz - rz * dx) > TRAIN_WIDTH / 2) return false;
        const along = rx * dx + rz * dz;
        // El tren sigue lejos por los dos lados, pero fuera de su túnel no existe (se recorta al
        // dibujarlo): sin esto mataría a quien baja una escalera alineada con la vía
        if (along < s.stop.corridor[0] || along > s.stop.corridor[1]) return false;
        const cars = lastCars.get(s.stop.platform) ?? 3;
        const head = TRAIN_LENGTH / 2 - trainOffset(v.state, v.progress, cars);
        const tail = head - cars * TRAIN_LENGTH - (cars - 1) * CAR_GAP;
        return along >= tail && along <= head;
      });
    },
    update(dt) {
      closed = trainAtCrossing();
      arms?.update(dt, closed);
      built.physics.setCrossing(closed && !occupied());
      let lit = false;
      for (const s of stops) {
        s.tickRidden(dt);
        const v = s.visit();
        if (v?.arrival) lastCars.set(s.stop.platform, v.arrival.cars);
        const mesh = s.show(s.stockOf(v?.arrival));
        mesh.setBanner(v?.arrival?.last ? 'last' : (v?.arrival?.express ?? null));
        placeTrain(mesh, s.stop, v && { ...v, cars: lastCars.get(s.stop.platform) ?? 3 });
        if (v?.arrival?.last && !heralded.has(s.stop.platform)) {
          heralded.add(s.stop.platform);
          mesh.front.getWorldPosition(world);
          keepInCorridor(world, s.stop);
          ctx.lastTrain?.(world.clone());
        }
        if (v && !lit) {
          // Los faros iluminan el túnel al entrar y se apagan al irse
          lit = true;
          mesh.front.getWorldPosition(world);
          keepInCorridor(world, s.stop);
          ctx.headlight.position.copy(world).add(new THREE.Vector3(0, 0.5, 0));
          // Los faros alumbran hacia delante, hacia donde va el tren
          const [hx, hz] = DIR_VEC[s.stop.arriveDir] as readonly [number, number];
          ctx.headlight.target.position.set(world.x + hx * 8, -0.6, world.z + hz * 8);
          ctx.headlight.intensity =
            v.state === 'arriving'
              ? 3 + 5 * v.progress
              : v.state === 'dwelling'
                ? 8
                : 8 * (1 - v.progress);
        }
      }
      if (!lit) ctx.headlight.intensity = 0;
    },
    boarding: () => stops.some((s) => !s.isRidden() && doorsPassable(s.visit())),
    audio() {
      const out: TrainSound[] = [];
      const now = ctx.runs.run.elapsed;
      for (const s of stops) {
        const [dx, dz] = DIR_VEC[s.stop.arriveDir] as readonly [number, number];
        // La fuente no sale de su propio túnel: así se oye siempre por la boca por la que viene, y
        // no por la de la vía de al lado
        const [back, front] = s.stop.corridor;
        const at = (off: number) => {
          const along = THREE.MathUtils.clamp(-off, back + SOURCE_INSET, front - SOURCE_INSET);
          return {
            x: s.stop.position.x + dx * along,
            y: 1.5,
            z: s.stop.position.z + dz * along,
          };
        };
        const cars = lastCars.get(s.stop.platform) ?? 3;
        const length = (cars - 1) * (TRAIN_LENGTH + CAR_GAP);
        const v = s.visit();
        if (v) {
          const off = trainOffset(v.state, v.progress, cars);
          out.push({
            id: s.stop.platform,
            chime: ROLLING_STOCK[s.stockOf(v.arrival)].chime,
            position: at(off),
            tail: at(off + length),
            hear: v.state,
            progress: v.progress,
            ridden: s.isRidden(),
          });
          continue;
        }
        const next = nextArrival(s.arrivals(), now);
        if (next && next.time - now <= APPROACH_AUDIO_SECONDS) {
          const progress = 1 - (next.time - now) / APPROACH_AUDIO_SECONDS;
          out.push({
            id: s.stop.platform,
            chime: ROLLING_STOCK[s.stockOf(next)].chime,
            position: at(TRAIN_START + 80 * (1 - progress)),
            tail: at(TRAIN_START + 80 * (1 - progress) + length),
            hear: 'approaching',
            progress,
            ridden: false,
          });
        }
      }
      return out;
    },
    debugLines() {
      const now = ctx.runs.run.elapsed;
      return stops.map((s) => {
        const v = s.visit();
        const line = s.stop.platform.split('/')[1];
        if (v && s.isRidden()) return `${line}: tu tren, parado en el andén`;
        if (v) {
          const dest = v.arrival.legs.map((l) => l.to).join('→');
          const state = {
            arriving: 'llegando',
            dwelling: 'puertas abiertas',
            departing: 'saliendo',
          }[v.state];
          return `${line}: tren ${state} → ${dest}`;
        }
        const next = nextArrival(s.arrivals(), now);
        return next
          ? `${line}: próximo tren en ${Math.max(0, Math.round(next.time - now))} s → ${next.legs.map((l) => l.to).join('→')}`
          : `${line}: sin más trenes`;
      });
    },
    dispose() {
      built.root.remove(group);
      ctx.headlight.intensity = 0;
      arms?.dispose();
      for (const m of meshes) m.dispose();
    },
  };
}
