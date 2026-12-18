/** Textos de la sección «journal». */
export const journal = {
  // Notas del diario que escribe el propio juego (se apuntan como referencia: `<clave>.title` y `.text`)
  'journal.keyClosed.title': 'Algo cerrado',
  'journal.keyClosed.text': 'En {station} (-{level}) está {key}. {reason}.',
  'journal.door.card.title': 'Una puerta de servicio',
  'journal.door.card.text':
    'En {station} hay una puerta de mantenimiento que se abre con la tarjeta azul. Ahorra un rodeo.',
  'journal.door.bolt.title': 'Una puerta de servicio',
  'journal.door.bolt.text':
    'En {station} hay una puerta atrancada desde el otro lado. Si la abro por allí, no se volverá a cerrar el cerrojo.',
  'journal.door.blue.title': 'Una puerta azul',
  'journal.door.blue.text':
    'En {station} (-{level}), la puerta del puesto de mando tiene un lector: pide la tarjeta azul.',
  'journal.descend.title': 'Paso cerrado',
  'journal.descend.text': 'En {station} hay un paso al nivel -{level}. {reason}.',
  'journal.master.title': 'Palanca maestra',
  'journal.master.text':
    'Bajada la del sector -{level}: desde {station} salen trenes directos a {stationTarget}.',
  'journal.control.code.title': 'Sala de control del sector -{level}',
  'journal.control.code.text':
    'Está en {station}. El panel pide cuatro cifras. Alguien las tendrá apuntadas en alguna parte de este nivel.',
  'journal.control.stations.title': 'Sala de control del sector -{level}',
  'journal.control.stations.text':
    'Está en {station}. El panel quiere las estaciones de una línea en su orden. El orden se aprende viajando: el mapa del diario lo va dibujando.',
  'journal.control.energy.title': 'Sala de control del sector -{level}',
  'journal.control.energy.text':
    'Está en {station}. Cinco circuitos y solo tres fusibles. Cada circuito cambia unas luces: hay que dejar las cuatro encendidas.',
  'journal.control.slot.title': 'Sala de control del sector -{level}',
  'journal.control.slot.text':
    'Está en {station}. Falta la manivela en su eje. Tiene que estar en otra estación de este nivel.',
  'journal.control.observe.title': 'Sala de control del sector -{level}',
  'journal.control.observe.text':
    'Está en {station}. Cuatro grabaciones y un parte oficial. Una no dice lo mismo: esa es la del andén de verdad.',
  'journal.code.title': 'Código apuntado',
  'journal.code.text': 'Sala de control de {stationWhere} (-{level}): {code}',
  'journal.cab.title': 'El tren de mantenimiento',
  'journal.cab.text':
    'En {station} hay una locomotora de maniobras con la cabina cerrada. El lector es de la tarjeta roja.',
  'journal.ticketHint.title': 'El billete',
  'journal.ticketHint.text':
    'La apertura de emergencia de los tornos pide un billete. Se sacan en las máquinas, a los dos lados de la línea.',
  'journal.power.title': 'Sin corriente',
  'journal.power.text':
    'Hay estaciones con el motor parado: ni tornos ni máquinas ni paneles. Unas balizas verdes en el suelo llevan a la sala de máquinas; allí está la palanca.',
  'journal.ticket.title': 'Tu billete',
  'journal.ticket.text':
    'Billete sencillo, válido esta noche. Debajo, en mayúsculas, un nombre: «{name}». Es el tuyo.',
  'journal.shortcut.card.title': 'La tarjeta azul',
  'journal.shortcut.card.text':
    'Es de mantenimiento. Además de la sala de agujas, abre las puertas de servicio con el rótulo SERVICIO de cualquier estación: atajos que ahorran rodeos.',
  'journal.shortcut.level.title': 'Atajo al Nivel -{level}',
  'journal.shortcut.level.text':
    'Algo ha cambiado en las vías. En {station}, andén de la Línea {line}, algunos trenes bajan ahora directos al Nivel -{level}.\nSe distinguen por el rótulo rojo del costado: DIRECTO -{level}.',
} as const;
