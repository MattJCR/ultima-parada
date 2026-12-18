/** Textos de la sección «control». */
export const control = {
  // Sala de control: partes y mandos (gen/controlRooms.ts)
  'observe.0.lines': ['ULTIMO TREN A LAS 00.42.', 'NO SE QUEDE EN EL ANDEN.', 'REVISE SU BILLETE.'],
  'observe.0.changed': [
    'ULTIMO TREN A LAS 00.24.',
    'NO SE QUEDE EN EL BANCO.',
    'GUARDE SU BILLETE.',
  ],
  'observe.1.lines': ['TREN SIN PARADA POR VÍA 2.', 'MANTÉNGANSE TRAS LA LÍNEA', 'HASTA QUE PASE.'],
  'observe.1.changed': [
    'TREN SIN PARADA POR VIA 3.',
    'MANTÉNGANSE SOBRE LA LÍNEA',
    'HASTA QUE PARE.',
  ],
  'observe.2.lines': [
    'LA ESTACION CIERRA EN BREVE.',
    'SALGAN POR EL VESTIBULO.',
    'NO DEJEN NADA AL IRSE.',
  ],
  'observe.2.changed': [
    'LA ESTACION CIERRA EN BREVES.',
    'BAJEN POR EL VESTIBULO.',
    'NO DEJEN NADIE AL IRSE.',
  ],
  'sector.switches': ['LUZ', 'PERSIANAS', 'PALANCA MAESTRA'],
} as const;
