/**
 * Notas de empleados y objetos de pasajeros (GDD, "Narrativa"): la historia se cuenta solo con el
 * entorno. Cada nivel tiene su tono: limpio y burocrático arriba, cada vez más extraño y más antiguo
 * abajo. Textos breves (caben en el panel de lectura); el jugador los reconstruye en el diario.
 *
 * Los textos son provisionales y pueden reescribirse sin tocar el resto: solo importan `id`
 * (único, estable: es lo que guarda el diario), `level`, `kind` y, en los objetos, `shape`.
 */

import { EXHIBITS, type ExhibitShape } from './exhibits';

export type LoreKind = 'note' | 'object';
/** Aspecto en el mundo de un objeto de pasajero. */
export type ObjectShape = 'ticket' | 'bag' | 'phone' | 'card' | ExhibitShape;

export interface LoreEntry {
  id: string;
  kind: LoreKind;
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  text: string;
  shape?: ObjectShape;
}

const n = (id: string, level: LoreEntry['level'], title: string, text: string): LoreEntry => ({
  id,
  kind: 'note',
  level,
  title,
  text,
});
const o = (
  id: string,
  level: LoreEntry['level'],
  shape: ObjectShape,
  title: string,
  text: string,
): LoreEntry => ({ id, kind: 'object', level, title, text, shape });

export const LORE: readonly LoreEntry[] = [
  // ---------------------------------------------------------------- Nivel −1: Estación Central
  n(
    'l1-n1',
    1,
    'Aviso al personal',
    'Recordatorio: el último tren sale a las 00:42. Se ruega revisar bancos y vagones antes del cierre. Los viajeros dormidos se despiertan con cortesía.',
  ),
  n(
    'l1-n2',
    1,
    'Parte de incidencias, turno de noche',
    'Sin novedad. Fluorescente del andén 2 parpadea. Un viajero dormido en el banco 3 del vestíbulo; no consta en el recuento de cierre. Vuelvo a mirar en media hora.',
  ),
  n(
    'l1-n3',
    1,
    'Objetos perdidos',
    'Hoy: un paraguas, dos bufandas, un cargador. Recordad que lo que no se reclama en 30 días se retira. Nadie ha reclamado nada desde marzo. Tampoco nadie ha venido a preguntar.',
  ),
  n(
    'l1-n4',
    1,
    'Nota en la taquilla',
    'Cerrado por descanso. Vuelvo enseguida. (Escrito a lápiz. Debajo, con otra letra: "Vuelvo enseguida" lleva ahí tanto tiempo que la tinta se ha comido el papel.)',
  ),
  n(
    'l1-n5',
    1,
    'Cartel de megafonía',
    'Los anuncios del sistema se emiten solos. Si oye su nombre por los altavoces, no es necesario que acuda a ninguna ventanilla. Le encontraremos nosotros.',
  ),
  n(
    'l1-n6',
    1,
    'Hoja de turnos',
    'Semana 14: Ruiz, Ortega, Valls. Semana 15: Ruiz, Ortega, Valls. Semana 16: Ruiz, Ortega, Valls. Alguien ha tachado las semanas con un rotulador, una por una, hasta el borde de la hoja.',
  ),
  o(
    'l1-o1',
    1,
    'ticket',
    'Billete de ida',
    'Un billete sencillo, sin picar. La fecha impresa es la de mañana. La estación de destino ha sido borrada con la uña.',
  ),
  o(
    'l1-o2',
    1,
    'bag',
    'Bolsa de la compra',
    'Dentro, un pan duro y una lista a lápiz: "leche, huevos, llamar a mamá". Todo lo tachado está tachado dos veces.',
  ),
  o(
    'l1-o3',
    1,
    'phone',
    'Móvil sin batería',
    'La pantalla está apagada, pero el último mensaje se lee en el reflejo: "¿Dónde estás? Llevo tres horas en la salida 3. Ya no sé cuál es la salida 3."',
  ),

  // ---------------------------------------------------------------- Nivel −2: Intercambiador
  n(
    'l2-n1',
    2,
    'Orden de servicio',
    'Las agujas del intercambiador se maniobran desde la sala de control. Queda prohibido cambiarlas con un tren en el túnel. Queda prohibido, también, preguntar qué tren.',
  ),
  n(
    'l2-n2',
    2,
    'Parte de averías',
    'Escalera mecánica 4 parada. La 5 también. Las demás funcionan, pero suben a un sitio distinto del que bajan. Ruego dejen de reparar lo que no está roto.',
  ),
  n(
    'l2-n3',
    2,
    'Plano de líneas (a mano)',
    'Alguien ha dibujado las líneas con bolígrafo azul y ha escrito al margen: "La Línea 2 no sale de aquí, llega". Dos veces subrayado. En otro margen: "Cuenta los trasbordos. Siempre son los mismos."',
  ),
  n(
    'l2-n4',
    2,
    'Nota de relevo',
    'Dejo el turno a Ortega. Ortega, si lees esto, ya es tu turno otra vez. El café de la sala de control sigue caliente. No sé cuánto lleva así.',
  ),
  n(
    'l2-n5',
    2,
    'Aviso interno',
    'La fecha del parte lleva catorce días sin cambiar. Se ha avisado a Administración. Administración ha respondido con la misma fecha.',
  ),
  n(
    'l2-n6',
    2,
    'Cuaderno del operador de agujas',
    'Anoto los trenes que veo pasar sin que nadie los pida: 02:14, 02:14, 02:14. Todos van llenos. Ninguno para. Todos los pasajeros miran hacia dentro, nunca por la ventana.',
  ),
  o(
    'l2-o1',
    2,
    'ticket',
    'Abono transporte',
    'Un abono mensual con una foto sonriente. La fecha de caducidad es dentro de cuarenta años. Al fondo de la foto se ve este mismo pasillo.',
  ),
  o(
    'l2-o2',
    2,
    'bag',
    'Maletín abierto',
    'Papeles de oficina, una corbata enrollada, una tarjeta con un nombre: «{nombre}». Es la tuya. En el reverso: "Revisor en prácticas". No recuerdas haberla pedido.',
  ),
  o(
    'l2-o3',
    2,
    'phone',
    'Móvil con la pantalla rota',
    'En la pantalla agrietada, medio legible: "No bajes más. Ya lo hice yo y ahora no puedo volver a subir. Estoy en un andén que no está en ningún plano."',
  ),

  // ---------------------------------------------------------------- Nivel −3: Andenes Profundos
  n(
    'l3-n1',
    3,
    'Parte de filtraciones',
    'Humedad en los túneles 3 y 4. Bomba de achique al límite. El agua que sale no tiene el mismo color que la que entra. Se recomienda no beberla y no mirarla mucho rato.',
  ),
  n(
    'l3-n2',
    3,
    'Instrucción de emergencia',
    'Si se apagan las luces: mantenga la calma, siga la línea amarilla hasta la salida de emergencia y no responda si alguien le llama por su nombre desde el túnel.',
  ),
  n(
    'l3-n3',
    3,
    'Hoja de fusibles',
    'Cuadro del ascensor de carga: tres fusibles de 40 A. Los repuestos están donde menos se espera. Llevamos el stock contado tres veces y siempre sale distinto. Anotad lo que encontréis.',
  ),
  n(
    'l3-n4',
    3,
    'Nota pegada a una linterna',
    'No la apagues entre estaciones. Yo la apagué para ahorrar pila y cuando volví a encenderla había alguien más en el andén. Estaba de espaldas. Seguía de espaldas cuando me fui.',
  ),
  n(
    'l3-n5',
    3,
    'Registro de pasos',
    'Pasos en el túnel 4 a las 03:10. Pasos en el túnel 4 a las 03:11. Pasos en el túnel 4 a las 03:12. Ya no los apunto con la hora; los oigo todo el rato.',
  ),
  n(
    'l3-n6',
    3,
    'Carta sin enviar',
    'Querida Marta: dicen que estos andenes son más antiguos que el resto del metro. Aquí las paredes son de otro tiempo. Si no llego esta noche, no me esperes despierta. Ya no estoy seguro de que sea de noche.',
  ),
  o(
    'l3-o1',
    3,
    'ticket',
    'Billete de 1987',
    'Un billete amarillento de una tarifa que ya no existe. Los números de serie han sido numerados a mano, uno por uno, a lo largo de toda una pared que ya no está aquí.',
  ),
  o(
    'l3-o2',
    3,
    'bag',
    'Mochila empapada',
    'Pesa como si llevara algo vivo. Dentro hay un bocadillo, un gorro y una linterna sin pilas. Todo huele a agua estancada. La linterna tiene un nombre grabado: {nombre}.',
  ),
  o(
    'l3-o3',
    3,
    'phone',
    'Móvil sin batería',
    'Un mensaje a medio escribir: "mamá, no te asustes, estoy en un tren que no para en ningún" — y se corta. El indicador de grabación sigue encendido.',
  ),

  // ---------------------------------------------------------------- Nivel −4: Cocheras
  n(
    'l4-n1',
    4,
    'Libro de cocheras',
    'Trenes aparcados esta noche: 41. Trenes que salieron: 0. Trenes que han vuelto: 12. Ninguno de los doce ha vuelto de donde salió. Los conductores no recuerdan la ruta.',
  ),
  n(
    'l4-n2',
    4,
    'Nota del jefe de taller',
    'Los coches nunca están donde los dejamos. Hoy encontré el 2207 en la vía 9 con el motor caliente y las puertas abiertas. Dentro había un asiento recién ocupado. Estaba tibio.',
  ),
  n(
    'l4-n3',
    4,
    'Instrucción: manivelas',
    'Las compuertas de las naves se alinean con las manivelas del cuadro. No hay orden que valga: gírelas hasta que las luces coincidan. Lo que haya al otro lado no es asunto nuestro.',
  ),
  n(
    'l4-n4',
    4,
    'Pintada en la pared',
    'EL ÚLTIMO TREN NO ES EL ÚLTIMO. Debajo, con otro color: "El primero tampoco". Debajo todavía, una flecha que apunta hacia abajo.',
  ),
  n(
    'l4-n5',
    4,
    'Parte de óxido',
    'El óxido avanza por los coches a un ritmo imposible. Ayer era una mancha en un bajo. Hoy es el vagón entero. En su interior, alguien ha dibujado un reloj con las manecillas clavadas en la hora de cierre.',
  ),
  n(
    'l4-n6',
    4,
    'Cabina del tren de mantenimiento',
    'Si lees esto es que ya has subido a la cabina. No toques nada que no entiendas. No intentes volver arriba con ella. La cabina solo va hacia donde el metro quiere.',
  ),
  o(
    'l4-o1',
    4,
    'ticket',
    'Pase de empleado',
    'Foto en blanco y negro de un hombre con gorra. El nombre está raspado; debajo hay otro, y otro debajo de ese. El último es «{nombre}», en tinta fresca.',
  ),
  o(
    'l4-o2',
    4,
    'bag',
    'Fiambrera oxidada',
    'La tapa está soldada por el óxido. Algo dentro hace un ruido seco al moverla, como un reloj de pulsera. No quieres abrirla.',
  ),
  o(
    'l4-o3',
    4,
    'phone',
    'Móvil sin batería',
    'La carcasa está cubierta de una pátina de óxido que no debería tener. En el protector de pantalla, apenas legible: "Última parada. Todos los viajeros deben bajar del tren."',
  ),

  // ---------------------------------------------------------------- Nivel −5: Estación Abandonada
  n(
    'l5-n1',
    5,
    'Inscripción en el mosaico',
    'Esta estación se abrió antes de que hubiera línea. Los obreros dicen que no la construyeron: la encontraron al excavar, con los bancos puestos y la luz encendida, esperando.',
  ),
  n(
    'l5-n2',
    5,
    'Diario del primer revisor',
    'Me dieron la gorra y un silbato. Dijeron: "Tú cuida que nadie se quede". Llevo cuidando mucho tiempo. Creo que el trabajo es dejar que se queden, y por eso el metro me necesita.',
  ),
  n(
    'l5-n3',
    5,
    'Anuncio grabado',
    'Estimado viajero: gracias por su paciencia. Hemos reconocido su ficha. Su viaje ha sido largo. Por favor, no abandone el tren hasta que se lo indiquemos. La salida es la de siempre.',
  ),
  n(
    'l5-n4',
    5,
    'Nota en un banco',
    'Ya la he leído tres veces y cada vez dice algo distinto. La primera decía "sal". La segunda, "quédate". Esta dice «{nombre}» y no dice nada más.',
  ),
  n(
    'l5-n5',
    5,
    'Carta sin firmar',
    'Si encuentras la salida, no mires atrás. Si no la encuentras, mira atrás: alguien lleva tiempo siguiéndote con una linterna y quiere que le devuelvas la gorra.',
  ),
  n(
    'l5-n6',
    5,
    'Última hoja del libro de turnos',
    'Relevo: nadie. Relevo: nadie. Relevo: tú. Cuando termines de leer esta hoja el turno empieza. Todo lo que has aprendido hasta aquí sirve para la salida y para lo contrario.',
  ),
  o(
    'l5-o1',
    5,
    'ticket',
    'Billete antiguo',
    'Un billete de cartón con las esquinas redondeadas, de antes de que existieran las máquinas. Pone: "Válido para un viaje. Sin vuelta." La fecha está en blanco, esperando.',
  ),
  o(
    'l5-o2',
    5,
    'bag',
    'Sombrero de revisor',
    'Una gorra de uniforme, vieja y pulcra. Por dentro, en el forro: "Para quien venga después". La talla es exactamente la tuya.',
  ),
  o(
    'l5-o3',
    5,
    'phone',
    'Móvil sin batería',
    'Aún marca una llamada en curso con el contacto "Yo". Duración: 000 días. La pantalla se apaga. Al otro lado, tu respiración.',
  ),
];

/** Lo que solo se encuentra en los vagones (`gen/wagon.ts`): lo deja la gente que va de paso. */
export const TRAIN_LORE: readonly LoreEntry[] = [
  o(
    't1-o1',
    1,
    'ticket',
    'Billete de ida y vuelta',
    'La mitad de ida está picada once veces. La de vuelta, intacta. Alguien ha escrito en el canto: "hoy sí".',
  ),
  n(
    't1-n1',
    1,
    'Nota en el asiento',
    'Me he bajado a mirar el plano. Si cuando vuelvas sigo sin estar, no me guardes el sitio: es que he encontrado el tuyo.',
  ),
  o(
    't2-o1',
    2,
    'bag',
    'Bolsa de gimnasio',
    'Una toalla todavía húmeda y una botella llena. La etiqueta con el nombre dice "Devolver en la próxima". No dice próxima qué.',
  ),
  n(
    't2-n1',
    2,
    'Crucigrama a medias',
    'Todas las casillas rellenas con la misma palabra, cruzada consigo misma sin un solo error: ANDÉN. La definición del 1 horizontal es "donde estás".',
  ),
  o(
    't3-o1',
    3,
    'phone',
    'Móvil con la cámara abierta',
    'La última foto es de este vagón, hecha desde este asiento. En el de enfrente hay alguien dormido con tu abrigo.',
  ),
  n(
    't3-n1',
    3,
    'Servilleta escrita',
    'Regla de la casa: si el panel dice una parada y por la ventana se lee otra, cree a la ventana. Si la ventana no dice nada, no te bajes.',
  ),
  o(
    't4-o1',
    4,
    'bag',
    'Guantes de taller',
    'Un par de guantes rígidos de grasa vieja. Huelen a hierro. Dentro del derecho hay un papel doblado muchas veces: está en blanco.',
  ),
  n(
    't4-n1',
    4,
    'Hoja de ruta del conductor',
    'Las paradas vienen impresas. La última está añadida a mano cada día, con la misma letra y una tinta distinta. Hoy todavía no la han escrito.',
  ),
  o(
    't5-o1',
    5,
    'ticket',
    'Billete sin destino',
    'No tiene estación ni precio. Solo un recuadro: "Ocupado desde". Debajo, la fecha de tu primer viaje.',
  ),
  n(
    't5-n1',
    5,
    'Escrito en el cristal',
    'Arrancado del vaho y copiado en un papel por alguien con prisa: "No vamos más rápido. Es el andén el que se aleja".',
  ),
];

/**
 * Lo que va apareciendo en el banco del despertar con las runs (`gen/bench.ts`): el jugador no es
 * el primero que despierta ahí (GDD, «Narrativa»).
 */
export const BENCH_LORE: readonly LoreEntry[] = [
  n(
    'bench-n1',
    1,
    'Papel debajo del banco',
    'Si lees esto, ya te has despertado aquí más de una vez. No cuentes las marcas de la pared. Yo las conté y desde entonces hay una más cada vez que miro.',
  ),
  n(
    'bench-n2',
    1,
    'Segundo papel, la misma letra',
    'La tarjeta, la palanca, el pase: eso te lo dejan llevar. Todo lo demás se queda. Apunta lo que veas, porque lo que sabes es lo único que no pueden recoger.',
  ),
  o(
    'bench-o1',
    1,
    'ticket',
    'Billete usado en el asiento',
    'Picado tantas veces que apenas queda papel. Todas las picadas son de la misma estación. La fecha es la de tu primera noche aquí, repetida.',
  ),
  n(
    'bench-n3',
    1,
    'Tercer papel, a medio escribir',
    'Esta es mi letra. No recuerdo haber escrito los otros dos, pero es mi letra. Si la reconoces como tuya, no sigas leyendo y baja ya, antes de que',
  ),
];

/** La ficha con el código de la sala de control del Nivel −1: las cifras van por detrás. */
export const CODE_CARD: LoreEntry = o(
  'ficha-control',
  1,
  'card',
  'Ficha de mantenimiento',
  'Una ficha plastificada, de las que se cuelgan del cinturón: "Sala de control". Por delante no dice nada más. Dale la vuelta.',
);

const byId = new Map<string, LoreEntry>(
  [...LORE, ...TRAIN_LORE, ...BENCH_LORE, ...EXHIBITS].map((e) => [e.id, e]),
);
export const getLore = (id: string): LoreEntry | undefined => byId.get(id);
export const loreOfLevel = (level: number, kind: LoreKind): LoreEntry[] =>
  LORE.filter((e) => e.level === level && e.kind === kind);
export const trainLoreOfLevel = (level: number): LoreEntry[] =>
  TRAIN_LORE.filter((e) => e.level === level);
