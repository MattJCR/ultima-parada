import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { cabArrival, cabStation } from '../src/gen/cab';
import { STYLE_IDS } from '../src/gen/styles';
import { planArrivals, platformsOf } from '../src/gen/trains';
import { generateWorld } from '../src/gen/world';
import {
  HALF_WIDTH,
  ROLLING_STOCK,
  ROOF_LIMIT,
  WALL_TOP_MIN,
  liveryStrips,
  stockFor,
  type StockId,
} from '../src/world/rollingStock';
import {
  DOOR_OFFSET,
  TRAIN_HALF_ENVELOPE,
  TRAIN_LENGTH,
  TRAIN_TOP,
  createTrainMesh,
} from '../src/world/trainMesh';
import { SHELL_BACK, SHELL_FRONT, SHELL_UNDER, shellGeometry } from '../src/world/trainShell';

/** Las texturas del tren se pintan en un lienzo: aquí no hay DOM y da igual lo que se pinte. */
const context: unknown = new Proxy(
  {},
  { get: () => () => ({ data: [], width: 0, addColorStop: () => {} }), set: () => true },
);
vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });

const STOCKS = Object.values(ROLLING_STOCK);
/** Media hoja de puerta cerrada: hasta ahí no puede llegar una ventana. */
const DOOR_HALF = 0.7;

describe('parque móvil', () => {
  it('hay un modelo por cada estilo de estación, y el de mantenimiento', () => {
    expect(Object.keys(ROLLING_STOCK).sort()).toEqual([...STYLE_IDS, 'service'].sort());
    for (const [id, stock] of Object.entries(ROLLING_STOCK)) expect(stock.id).toBe(id);
    // Que se distingan: ni dos con el mismo color de caja ni con el mismo frontal
    expect(new Set(STOCKS.map((s) => s.body.join())).size).toBe(STOCKS.length);
    expect(new Set(STOCKS.map((s) => s.cab.kind)).size).toBe(STOCKS.length);
  });

  it('las ventanas no pisan las puertas, ni unas a otras, ni se salen del coche', () => {
    for (const stock of STOCKS) {
      const sorted = [...stock.windows.list].sort((a, b) => a.z - b.z);
      sorted.forEach((w, i) => {
        const [from, to] = [Math.abs(w.z) - w.width / 2, Math.abs(w.z) + w.width / 2];
        const clear = to < DOOR_OFFSET - DOOR_HALF || from > DOOR_OFFSET + DOOR_HALF;
        expect(clear, `${stock.id} z=${w.z}`).toBe(true);
        expect(to, `${stock.id} z=${w.z}`).toBeLessThan(TRAIN_LENGTH / 2 - 0.2);
        const next = sorted[i + 1];
        if (next) expect(w.z + w.width / 2, stock.id).toBeLessThan(next.z - next.width / 2);
      });
    }
  });

  it('las secciones suben del costado al centro sin pasarse del gálibo', () => {
    for (const stock of STOCKS) {
      const { profile } = stock.roof;
      expect(profile[0]![0], stock.id).toBe(HALF_WIDTH);
      expect(profile[0]![1], stock.id).toBeGreaterThanOrEqual(WALL_TOP_MIN);
      expect(profile[profile.length - 1]![0], stock.id).toBe(0);
      for (let i = 1; i < profile.length; i++) {
        expect(profile[i]![0], stock.id).toBeLessThan(profile[i - 1]![0]);
        expect(profile[i]![1], stock.id).toBeGreaterThan(profile[i - 1]![1]);
        expect(profile[i]![1], stock.id).toBeLessThanOrEqual(ROOF_LIMIT);
      }
      expect(stock.windows.top, stock.id).toBeLessThan(profile[0]![1]);
      for (const lamp of stock.cab.lamps)
        expect(Math.abs(lamp.x) + lamp.w, stock.id).toBeLessThan(HALF_WIDTH);
    }
  });

  it('las caras de la carrocería miran hacia fuera', () => {
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const normal = new THREE.Vector3();
    for (const stock of STOCKS) {
      for (const head of [true, false]) {
        const geometry = shellGeometry(stock, TRAIN_LENGTH, head);
        const position = geometry.getAttribute('position') as THREE.BufferAttribute;
        let wrong = 0;
        for (const group of geometry.groups) {
          for (let i = group.start; i < group.start + group.count; i += 3) {
            a.fromBufferAttribute(position, i);
            b.fromBufferAttribute(position, i + 1);
            c.fromBufferAttribute(position, i + 2);
            THREE.Triangle.getNormal(a, b, c, normal);
            if (normal.lengthSq() === 0) continue; // tira de ancho cero en la punta del techo
            const centre = a.add(b).add(c).divideScalar(3);
            const out =
              group.materialIndex === SHELL_FRONT
                ? normal.z
                : group.materialIndex === SHELL_BACK
                  ? -normal.z
                  : group.materialIndex === SHELL_UNDER
                    ? -normal.y
                    : normal.x * centre.x + normal.y * Math.max(0, centre.y - 1.5);
            if (out <= 0) wrong++;
          }
        }
        expect(wrong, `${stock.id} ${head ? 'cabeza' : 'coche'}`).toBe(0);
        geometry.dispose();
      }
    }
  });

  it('ningún modelo se sale del volumen que se le reserva en la vía', () => {
    for (const id of Object.keys(ROLLING_STOCK) as StockId[]) {
      const train = createTrainMesh({ stock: id, dirt: 0.5, seed: 3 });
      train.setCars(6);
      train.setBanner(3);
      train.setDoors(1);
      train.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(train.group);
      expect(box.max.x, id).toBeLessThanOrEqual(TRAIN_HALF_ENVELOPE + 1e-6);
      expect(box.min.x, id).toBeGreaterThanOrEqual(-TRAIN_HALF_ENVELOPE - 1e-6);
      expect(box.max.y, id).toBeLessThanOrEqual(TRAIN_TOP + 1e-6);
      // Por delante, solo el enganche sobresale de la cabeza
      expect(box.max.z, id).toBeLessThanOrEqual(TRAIN_LENGTH / 2 + 0.51);
      expect(train.front, id).toBeTruthy();
      train.dispose();
    }
  });

  it('la librea cubre toda la altura sin huecos ni solapes', () => {
    for (const stock of STOCKS) {
      const strips = liveryStrips(stock);
      expect(strips[0]!.from).toBe(-1);
      expect(strips[strips.length - 1]!.to).toBe(ROOF_LIMIT);
      for (let i = 1; i < strips.length; i++) expect(strips[i]!.from).toBe(strips[i - 1]!.to);
    }
  });

  it('cada tren es del metro al que va, y por los andenes pasan todos', () => {
    const seen = new Set<StockId>();
    for (let seed = 1; seed <= 40; seed++) {
      const net = generateWorld(seed).network;
      for (const station of net.stations)
        for (const platform of platformsOf(net, station.id))
          for (const arrival of planArrivals(net, seed, platform).slice(0, 4)) {
            const to = net.stations.find((s) => s.id === arrival.legs[0]!.to)!;
            const stock = stockFor(net, arrival);
            expect(stock).toBe(to.style);
            seen.add(stock);
          }
      if (!cabStation(net)) continue;
      expect(stockFor(net, cabArrival(net, net.startStation, 0))).toBe('service');
    }
    expect([...seen].sort()).toEqual([...STYLE_IDS].sort());
  });
});
