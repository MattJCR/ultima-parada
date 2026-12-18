import { STYLES, type StyleId } from '../gen/styles';

export type RGB = [number, number, number];

const mix = (a: RGB, b: RGB, t: number): RGB =>
  a.map((v, i) => v + ((b[i] as number) - v) * t) as RGB;

/** Hacia dónde se vira un color con la profundidad: cálido, rojizo y húmedo (GDD). */
const warm = (c: RGB): RGB => [Math.min(255, c[0] * 0.95), c[1] * 0.68, c[2] * 0.58];

/** Color de un nivel: el «limpio», virado a cálido con la profundidad. */
export function atLevel(c: RGB, level: number): RGB {
  return mix(c, warm(c), ((level - 1) / 4) * 0.8);
}

/**
 * Paleta de un estilo a un nivel: los colores «limpios» del estilo, virados a cálido con la
 * profundidad (GDD: superficie fría y limpia arriba, fondo cálido, rojizo y húmedo).
 */
export function palette(style: StyleId, level: number) {
  const st = STYLES[style];
  return {
    wall: atLevel(st.wall, level),
    floor: atLevel(st.floor, level),
    ceil: atLevel(st.ceil, level),
    pit: atLevel(st.floor.map((v) => v * 0.55) as RGB, level),
  };
}
