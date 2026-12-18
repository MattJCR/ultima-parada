import { ROLLING_STOCK, liveryStrips, type RGB, type StockId } from '../rollingStock';
import { Painter } from './painter';
import { RAIL_BED } from './tunnel';

/**
 * El tren que cruza en sentido contrario por la vía de al lado (+x). La cabeza está en z = 0 y el
 * convoy se extiende hacia +z. Vacío, con las ventanillas encendidas. Lleva la librea del metro al
 * que va: el del sitio del que viene el jugador.
 */

export const CROSSING_COACHES = 3;
const COACH = 17;
export const CROSSING_LENGTH = CROSSING_COACHES * COACH;

const DARK = 0x14171c;
const LIT = 0xf0cc80;

const hex = ([r, g, b]: RGB, k = 1): number =>
  (Math.round(r * k) << 16) | (Math.round(g * k) << 8) | Math.round(b * k);

export function buildCrossingTrain(stockId: StockId): Painter {
  const stock = ROLLING_STOCK[stockId];
  const p = new Painter();
  p.ambient = 0.22;
  const x0 = 3.55;
  const x1 = 5.95;
  for (let k = 0; k < CROSSING_COACHES; k++) {
    const z = k * COACH;
    const end = z + COACH - 0.7;
    // Faldón, bogies y caja
    p.box('flat', x0 + 0.12, x1 - 0.12, RAIL_BED + 0.35, -0.35, z + 0.4, end - 0.4, DARK);
    for (const bz of [z + 2.2, end - 4])
      for (const dz of [0, 1.4])
        p.box(
          'flat',
          x0 + 0.05,
          x0 + 0.25,
          RAIL_BED + 0.12,
          RAIL_BED + 0.72,
          bz + dz,
          bz + dz + 0.6,
          0x3a3c40,
        );
    // La caja, a franjas: así la librea no va superpuesta a la chapa
    for (const band of liveryStrips(stock, -0.35, 2.55))
      p.box('flat', x0, x1, band.from, band.to, z, end, hex(band.color));
    p.box('flat', x0 + 0.25, x1 - 0.25, 2.55, 2.8, z + 0.2, end - 0.2, hex(stock.roof.color));
    // Ventanillas y puertas: el interior encendido, con respaldos y barras
    for (let w = z + 0.7; w + 1.5 < end; w += 2.05) {
      const door = Math.round((w - z) / 2.05) % 3 === 1;
      const y0 = door ? 0.0 : 0.95;
      if (door)
        p.box('flat', x0 - 0.016, x0, -0.3, 2.15, w - 0.1, w + 1.6, hex(stock.body, 0.72), {
          skip: 'sn',
        });
      p.box('flat', x0 - 0.024, x0 - 0.016, door ? 1.0 : y0, 1.9, w + 0.08, w + 1.42, LIT, {
        glow: true,
        skip: 'sn',
      });
      p.box('flat', x0 - 0.03, x0 - 0.024, 1.78, 1.9, w + 0.08, w + 1.42, 0xfff0c0, {
        glow: true,
        skip: 'sn',
      });
      p.box('flat', x0 - 0.032, x0 - 0.026, 1.0, 1.25, w + 0.2, w + 0.62, 0x7a4a24, {
        glow: true,
        k: 0.7,
        skip: 'sn',
      });
      p.box('flat', x0 - 0.034, x0 - 0.028, door ? 0.2 : 0.95, 1.9, w + 0.73, w + 0.78, 0x20242a, {
        skip: 'sn',
      });
    }
    // Fuelle hasta el coche siguiente
    if (k + 1 < CROSSING_COACHES)
      p.box('flat', x0 + 0.4, x1 - 0.4, -0.2, 2.2, end, end + 0.7, 0x1c1e22);
  }
  // Cabina: parabrisas oscuro, faros y rótulo
  p.box('flat', x0 + 0.2, x1 - 0.2, 1.05, 2.1, -0.02, 0, 0x0c1016);
  p.box('flat', x0 + 0.7, x1 - 0.7, 2.2, 2.45, -0.03, -0.02, 0xffb040, { glow: true });
  for (const x of [x0 + 0.25, x1 - 0.55]) {
    p.box('flat', x, x + 0.3, 0.1, 0.3, -0.04, -0.02, 0xfff8e0, { glow: true });
    p.light(x, 0.3, -1.2, 0xfff0d0, 2, 5);
  }
  // Resplandor de las ventanillas y de los faros
  p.halo(x0 - 0.1, 0.25, 0.2, 1.8, 1.4, 0xfff0d0, 0.55);
  for (let z = 4; z < CROSSING_LENGTH - 4; z += 7) p.halo(x0 - 0.2, 1.4, z, 7, 2.6, 0xffd890, 0.13);
  return p;
}
