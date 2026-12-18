/**
 * Lo que se oye en las radios abandonadas. Cada emisión son varias frases pregrabadas con las voces
 * de la megafonía (`npm run audio:pa`); el nombre del jugador va en su propio trozo.
 */

export interface Broadcast {
  id: string;
  /** Voz que la lee (ver `VoiceRole` en `gen/announcements.ts`). */
  role: 'alt' | 'address';
  /** Desde qué nivel se puede oír. */
  from: number;
  /** Frases en orden; `{nombre}` es el nombre del jugador. */
  parts: readonly string[];
}

const NAME = '{nombre}';

export const BROADCASTS: readonly Broadcast[] = [
  {
    id: 'good-night',
    role: 'alt',
    from: 1,
    parts: ['Buenas noches.', 'Duerma tranquilo.', 'El servicio cuidará de usted.'],
  },
  {
    id: 'numbers',
    role: 'alt',
    from: 1,
    parts: ['Siete. Cuatro. Uno. Nueve.', 'Repito.', 'Siete. Cuatro. Uno. Nueve.'],
  },
  {
    id: 'bulletin',
    role: 'alt',
    from: 2,
    parts: [
      'Boletín de madrugada.',
      'La línea cuatro circula con normalidad.',
      'No hay viajeros atrapados.',
      'No hay viajeros.',
      'No hay.',
    ],
  },
  {
    id: 'own-face',
    role: 'address',
    from: 3,
    parts: [
      'Llevaba tres noches esperando el último tren.',
      'La cuarta, el tren llegó.',
      'Venía lleno.',
      'Todos tenían mi cara.',
    ],
  },
  {
    id: 'bench',
    role: 'address',
    from: 4,
    parts: [
      'Si estás oyendo esto, no te sientes en el banco.',
      'Yo me senté.',
      'Llevo sentado mucho tiempo.',
    ],
  },
  {
    id: 'wanted',
    role: 'alt',
    from: 4,
    parts: [
      'Se busca a',
      NAME,
      'La última vez se le vio durmiendo en un andén.',
      'Si lo encuentra, no intente despertarlo.',
    ],
  },
];

/** Las frases de una emisión, con el nombre puesto. */
export const broadcastLines = (b: Broadcast, name: string): string[] =>
  b.parts.map((p) => (p === NAME ? `${name}.` : p));
