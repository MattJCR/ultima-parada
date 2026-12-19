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
  'board.prompt': 'Mirar los papeles',
  'board.empty': 'Chinchetas en la pared, y en el yeso el cerco de hojas que ya no están.',
  'board.some': 'Copias de lo que he leído. Yo no las he puesto. Quedan {count} huecos.',
  'board.newOne': 'Junto al banco hay un papel más que la otra vez.',
  'board.newMany': 'Junto al banco hay {count} papeles más que la otra vez.',
  'known.more': 'Todavía me falta lo de más abajo.',
  'known.gaps': 'Me faltan hojas de antes.',
  'known.marta.title': 'Lo que sé de Marta',
  'known.marta.0':
    'Antes que yo se despertó aquí otra persona, Marta. Dejó dicho que no salga corriendo por la primera salida que vea. Bajó andando, a buscar a su marido. ¿Llegó a encontrarlo?',
  'known.marta.1':
    'El marido de Marta, Andrés, es carpintero. Cogió el último tren, la llamó desde el andén y no llegó a casa. En las taquillas le dijeron que preguntara por Ortega, el de noche.',
  'known.marta.2':
    'Ortega dejó que Marta se quedase después del cierre. En un azulejo encontró una cruz de lápiz rojo y al lado lo que ella mide. Ortega dijo que era de ese mismo día.',
  'known.marta.3':
    'Marta ha visto al inquilino al final de un andén. No dejó de mirarlo mientras andaba hacia atrás y así llegó a una puerta. Una limpiadora le había contado que le gusta la gente dormida.',
  'known.marta.4':
    'En Cocheras hay gente sentada en un vagón apagado, esperando un tren. La chaqueta de Andrés estaba allí. Marta se sentó un momento y casi se le olvida el nombre de su calle.',
  'known.marta.5':
    'Marta encontró a Andrés abajo del todo y fueron a subir por una escalera, ella delante. Él le pidió que no se volviese. El cuaderno se quedó en el primer escalón. ¿Llegaron los dos arriba?',
  'known.ortega.title': 'Lo que sé de Ortega',
  'known.ortega.1':
    'Ortega, el de noche, escribe «sin novedad» aunque salgan menos viajeros de los que entran. Un hombre que dormía en un banco desapareció con las cancelas cerradas.',
  'known.ortega.2':
    'La Fundación Belmonte paga a Ortega un sobre cada mes, desde hace veintidós años, para que no cuente lo que ve. Aparte, él apunta los nombres.',
  'known.ortega.3':
    'Al inquilino no se le da la espalda, pero tampoco se le mira de más, y no se le contesta. A Ortega se lo enseñó un vigilante viejo. Dejó quedarse a Marta sabiendo que estaba prohibido.',
  'known.ortega.4':
    'Ortega llevó su lista a una periodista de La Linterna. Salió una entrega y la segunda no. No cierran el metro porque nadie sabría explicar quién construyó lo de abajo.',
  'known.ortega.5':
    'Ortega mandó a su hija una copia de la libreta y bajó a buscar a los que había dado por buenos. Si oigo tres pitidos en una boca cerrada, es él.',
  'known.revisor.title': 'Lo que sé de Eusebio, 1919',
  'known.revisor.1':
    'En 1919, al abrir el primer túnel, apareció al otro lado una estación terminada, con las lámparas encendidas y zapatos debajo de los bancos. ¿Quién la hizo?',
  'known.revisor.2':
    'Don Augusto Belmonte la presentó como obra suya. El ingeniero que no quiso firmar los planos dejó de ir a trabajar.',
  'known.revisor.3':
    'El capataz, Eusebio, vio cómo se quedaban con Paco, un compañero. Don Augusto no se extrañó. A la madre le mandaron un giro firmado con el nombre de él.',
  'known.revisor.4':
    'Debajo del segundo andén hay ropa y monedas más viejas que la ciudad. Lo de abajo no vino con las obras.',
  'known.revisor.5':
    'Eusebio dejó escrito que Belmonte no construyó nada. La prueba, el informe del ingeniero Aldana, la bajó adonde los Belmonte no iban a mirar. ¿Seguirá allí?',
  'journal.omen.title': 'Antes de verlo',
  'journal.omen.text':
    'Ha sonado algo donde no había nadie y la linterna ha titubeado. Me ha pasado un momento antes de tenerlo delante, así que se puede hacer algo: irme andando, sin correr ni dar portazos, o meterme en una taquilla, en un aseo o debajo de una camilla y apagar la linterna. Si me ve entrar, no sirve.',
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
