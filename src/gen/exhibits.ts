/**
 * Lo que cuelga de las paredes y se examina: carteles, fotos y cuadros. Cada uno tiene una imagen
 * (`tools/blender/pictures.py`), algo escrito delante, algo por detrás y su entrada en el diario.
 * Como el resto de la narrativa, se vuelve más extraño y más personal cuanto más abajo.
 * `{nombre}` es el nombre del jugador.
 */
import type { LoreEntry } from './lore';

export type ExhibitShape = 'poster' | 'photo' | 'painting';

export interface Exhibit extends LoreEntry {
  kind: 'object';
  shape: ExhibitShape;
  /** Nombre del PNG en `public/assets/textures/pictures`. */
  picture: string;
  /** Titular (solo carteles). */
  header?: string;
  /** Lo escrito delante, bajo la imagen (los cuadros no llevan). */
  caption?: string;
  back: string[];
}

const exhibit = (
  id: string,
  level: Exhibit['level'],
  shape: ExhibitShape,
  picture: string,
  title: string,
  text: string,
  back: string[],
  front: { header?: string; caption?: string } = {},
): Exhibit => ({ id, kind: 'object', level, shape, picture, title, text, back, ...front });

export const EXHIBITS: readonly Exhibit[] = [
  exhibit(
    'ex1-cartel',
    1,
    'poster',
    'sleeper',
    'Aviso con foto',
    'Un aviso de la empresa: «Viajero sin billete en el banco 3. No consta en ningún recuento». La foto está hecha desde muy cerca. Quien la hizo no quiso despertarlo.',
    ['NO LO DESPIERTEN'],
    { header: 'AVISO', caption: 'VIAJERO SIN BILLETE EN EL BANCO 3' },
  ),
  exhibit(
    'ex1-foto',
    1,
    'photo',
    'platform',
    'Foto del andén',
    'El andén vacío, a la hora del último tren. Por detrás, a bolígrafo: «Cuando la hice no había nadie». Hay que mirarla mucho rato para entender por qué lo aclara.',
    ['CUANDO LA HICE', 'NO HABIA NADIE'],
    { caption: 'ANDEN 2  00:42' },
  ),
  exhibit(
    'ex2-cartel',
    2,
    'poster',
    'smile',
    'Cartel de búsqueda',
    'Alguien busca a una persona que salió a las 00:42 y no llegó. El único rasgo que dan es que siempre sonríe. En la foto sonríe.',
    ['SI TE SONRIE', 'NO SONRIAS'],
    { header: 'SE BUSCA', caption: 'SALIO A LAS 00:42. SIEMPRE SONRIE' },
  ),
  exhibit(
    'ex2-cuadro',
    2,
    'painting',
    'tunnel',
    'Cuadro del túnel',
    'Un túnel pintado con mucha paciencia. En el bastidor: «De memoria. La luz está un poco más cerca cada semana; no la retoco yo».',
    ['DE MEMORIA', 'LA LUZ SE ACERCA', 'CADA SEMANA'],
  ),
  exhibit(
    'ex3-plantilla',
    3,
    'photo',
    'crowd',
    'Foto de la plantilla',
    'El turno de noche posando junto a la vía. Por detrás están apuntados los nombres. Sobran caras y faltan nombres, y el último renglón es una raya larga, como de alguien que se duerme escribiendo.',
    ['CUENTA LAS CABEZAS', 'Y VUELVE A CONTARLAS'],
    { caption: 'TURNO DE NOCHE' },
  ),
  exhibit(
    'ex3-vagon',
    3,
    'photo',
    'glass',
    'Foto desde el vagón',
    'Una foto de la ventanilla de un vagón en marcha. Al dorso: «Iba completamente vacío». No dice qué es lo que iba vacío.',
    ['IBA VACIO', 'COMPLETAMENTE VACIO'],
    { caption: 'VAGON 4' },
  ),
  exhibit(
    'ex4-cartel',
    4,
    'poster',
    'sleeper',
    'Se busca: tú',
    'Un cartel de búsqueda viejísimo, amarillo, con tu nombre. La foto es de alguien que duerme en un banco. El papel es más viejo que tú.',
    ['NO HA VUELTO', 'NO BUSQUEN ARRIBA'],
    { header: 'SE BUSCA', caption: '{nombre}. VISTO POR ULTIMA VEZ DORMIDO' },
  ),
  exhibit(
    'ex4-retrato',
    4,
    'painting',
    'scream',
    'Retrato sin firma',
    'Un retrato al óleo con la boca demasiado abierta. En el bastidor hay arañazos por dentro y una frase: «No quería posar. Sigue sin querer».',
    ['NO QUERIA POSAR', 'SIGUE SIN QUERER'],
  ),
  exhibit(
    'ex5-cara',
    5,
    'photo',
    'close',
    'Foto demasiado cerca',
    'Una cara pegada al objetivo. Debajo está escrito tu nombre. Al dorso, con tu letra: «La hice yo para acordarme». No te acuerdas.',
    ['LA HICE YO', 'PARA ACORDARME'],
    { caption: '{nombre}' },
  ),
  exhibit(
    'ex5-cuadro',
    5,
    'painting',
    'glass',
    'El que mira',
    'Un marco pesado en una pared que no tiene otra cosa. Por detrás: «No es un cuadro». El barniz está empañado por dentro.',
    ['NO ES UN CUADRO'],
  ),
];
