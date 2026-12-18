import { getLang, td, type Lang } from '../i18n';

/**
 * Texto que se dibuja en el mundo (carteles, placas, pantallas…): la rotulación va en el idioma del
 * metro de cada estación (`gen/signLang.ts`) y no cambia con el idioma del jugador; lo que sí
 * cambia es la segunda línea (la traducción o transcripción que se ve debajo) y todo lo que le
 * habla al jugador. Quien pinta una textura recibe el idioma (por defecto el vigente) y su caché
 * lo lleva en la clave: `drawnKey`.
 */

/** Idioma al que se pinta lo que habla al jugador. */
export const drawnLang = (): Lang => getLang();

/** La clave de caché de una textura con texto: sin el idioma, un cambio de idioma enseñaría la vieja. */
export const drawnKey = (key: string, lang: Lang = getLang()): string => `${lang}|${key}`;

/**
 * La segunda línea de un rótulo: la traducción al idioma del jugador, o nada si el rótulo ya está
 * en su idioma (no se repite el texto).
 */
export function secondLine(text: string, translation: string): string | undefined {
  return text.toUpperCase() === translation.toUpperCase() ? undefined : translation;
}

/** El nombre de una sala (`gen/modules.ts`: `ticket_office`…) en el idioma del jugador. */
export const roomName = (type: string, lang: Lang = getLang()): string =>
  td(`room.${type}`, undefined, lang);
