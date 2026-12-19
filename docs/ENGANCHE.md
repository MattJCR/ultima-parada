# Enganche y narrativa: encargo, objetivo y plan

Documento de trabajo para **retomar el encargo en otra sesión sin perder contexto**. Lo pidió el diseñador el 2026-12-18. Estado: **🟡 A, B y C hechas el 2026-12-19, sin jugar en tiempo real; D, empezada en los documentos; E–H, pendientes**. Los apartados §3, §5 y el «Hoy» de cada ficha describen cómo estaba antes. El resumen en una línea vive en [ESTADO.md](ESTADO.md) («Enganche y narrativa»); el detalle, aquí. Si algo de aquí choca con el GDD, **manda el GDD y se pregunta**.

> Cómo usarlo: leer §1–§3 (qué y por qué), elegir una tarea de §6 siguiendo el orden de §8, hacer su «Antes de empezar» (§9), y al terminar actualizar ESTADO.md y marcar aquí su casilla.

## 1. El problema, en palabras del diseñador

> «El juego está muy chulo, estoy contento con los resultados y los detalles, pero no termina de atraparme. ¿A qué se puede deber?»

Es decir: **la ejecución no es el problema** (render PSX, estaciones, audio, ambiente creepy funcionan). Falta **el deseo de seguir**: que el jugador se haga preguntas, quiera respuestas y sienta que la siguiente run le acerca a ellas. Lo que se pide es **diseño de enganche y de narrativa**, no más cantidad de detalle.

## 2. Objetivo en el juego e impacto buscado en el jugador

**Objetivo de diseño:** que en una partida nueva el jugador, antes de salir de la primera estación, tenga (a) algo **inexplicable** que le haga fruncir el ceño y (b) **una pregunta concreta** («¿quién estuvo aquí antes?», «¿por qué me llaman por mi nombre?») con la **promesa** de que la respuesta está más abajo. Y que cada run le deje **una pieza más** de esa respuesta que **sienta y recuerde**.

**Impacto en el jugador (lo que debe sentir, en orden):**
1. **Primeros 3 min:** inquietud curiosa, no miedo. «Esto no es normal.» Lo observa con atención porque quiere entenderlo.
2. **Primera run:** deseo de seguir bajando por saber, no solo por superar el reto. Al acabar la run (por tiempo o muerte) piensa «quiero ver qué hay en el siguiente nivel» o «quiero saber quién es esa persona».
3. **Runs 2–5:** reconocimiento («ya he leído esto», «este nombre me suena») y sensación de **juntar un puzle narrativo**. Las notas dejan de ser papeles sueltos: son capítulos.
4. **Niveles −3 a −5:** dread con anticipación (oír, sospechar, decidir) y revelaciones que reordenan lo anterior. La salida pesa porque el jugador sabe qué cuesta.
5. **Al terminar:** el final (la Sombra en la escalera) **cierra una historia que el jugador ha ido armando**, no es solo un golpe de efecto.

**Cómo se sabrá que funciona** (criterios de éxito, para probar con jugadores; hoy no se ha medido ninguno):
- Antes del minuto 3 de la run 1 ocurre algo inexplicable **que el jugador percibe** (no hace falta un susto).
- Antes del minuto 5 puede formular al menos una pregunta sobre el misterio sin ayuda.
- Tras la run 1, la mayoría quiere hacer la run 2 **por la historia**, no solo por la llave.
- Tras 3 runs, el jugador sabe nombrar a **2–3 personajes** del metro y qué les pasó hasta ahora.
- Lee las notas porque quiere, no porque el diario las anote.
- Los programas largos de radio y tele se escuchan **enteros** (el jugador se queda a oírlos, o vuelve a por ellos).

## 3. Diagnóstico (con la evidencia del código y los textos)

Es el análisis de la conversación, hecho leyendo el GDD, ESTADO.md y los textos; **no** de jugarlo. Numeración de la conversación: el diseñador **eligió** 1, 3, 4, 5 y 6; **no** eligió 2 ni 7 (se anotan al final de la tabla por si se retoman).

| # | Problema | Evidencia | Elegido |
| --- | --- | --- | --- |
| 1 | **Los primeros minutos son los más vacíos, y lo es por diseño** | Calma 0–8 min, «eventos: ninguno» (`TRAINS.phaseStarts = [0, 480, 1080, 2400, 3420]`, `core/tension.ts`); primera llamada por megafonía a los 50–110 s *tras* acabar la Calma, ≈ minuto 9–10 (`SUMMONS.early`; decisión del diseñador, 2026-12-18: **sin llamadas en la Calma**); la Sombra en el −1 no antes del minuto 18 (`SHADOW.minPhase = 2`), y en −3…−5 desde el 8 (`deepMinPhase`) | ✅ |
| 2 | La run de 60 min rompe el «una más y paro» | GDD pensaba 20 min; el reloj no aprieta al experto (`ESTADO.md`, «Ritmo medido»); pocas iteraciones por sesión | ⬜ no elegido (el diseñador rediseñará la duración) |
| 3 | **El misterio no tiene un hilo que perseguir** | `LORE`: 6 notas + 3 objetos por nivel (`gen/lore.ts`, textos en `i18n/*/lore.ts`), del mismo peso, repartidas al azar, leídas en el diario. Los hilos *existen* pero implícitos y sin recurrencia (ver §5) | ✅ |
| 4 | **El miedo no tiene anticipación** | Decisión previa: «nada hasta que la miras» (`ESTADO.md`, «Enemigos»; `⏸ Que la oigan o la delate algo: descartado`). Una sola regla («no mires»). `geometry.hideSpots` y `systems/noise.ts` existen pero «hoy no los usa nadie» | ✅ |
| 5 | **Mucho detalle y pocas decisiones** | Gore, teles, radios, cuerpos, bichos, comida y aseos dan ambiente; casi no cambian lo que hace el jugador. Verbos: andar, recoger, abrir, linterna, minipuzles | ✅ |
| 6 | **No se siente progreso entre runs** | Persisten llavero, diario, mapa, atajos y palancas; morir = sin inventario y al banco. Lo aprendido no se ve | ✅ |
| 7 | No hay momentos de autor | Casi todo es modular y procedural; solo el final (escalera) está escrito a mano; bajar de nivel = cambio de paleta | ⬜ no elegido |

**Matiz importante:** el material narrativo ya escrito es **bueno** («Ortega, si lees esto, ya es tu turno otra vez»; «La Línea 2 no sale de aquí, llega»; la gorra «para quien venga después»). El problema no es la calidad de las frases, sino que **no se encadenan, no avanzan y no prometen nada**. Antes de escribir más, hay que **ordenar lo que hay**.

## 4. Reglas y decisiones que condicionan todo esto

Ya decididas (no reabrir sin preguntar al diseñador):
- **GDD, «Narrativa»:** la historia se cuenta solo con entorno y notas, **nunca con cinemáticas largas**; el jugador reconstruye qué pasó mientras busca la salida. Megafonía «cada vez más directa».
- **Sin HUD permanente:** nada de marcadores de misión en pantalla. El objetivo se comunica por el mundo.
- **Decisión de contenido:** los anuncios **no** dicen «no hay salida» para no dar información falsa sobre cómo se sale (`ESTADO.md`, «Refinamiento y pulido»).
- **Sin llamadas por megafonía durante la Calma** (2026-12-18). Un incidente temprano **no puede ser una llamada**.
- **Final único:** sales, la Sombra te atrapa a mitad de la escalera y te arrastra de vuelta; créditos y se borra todo el progreso (2026-12-18). Lo que se escriba debe **llevar a eso** (o sobrescribirlo con permiso).
- **Ambiente creepy** (memoria del proyecto): gore y detalles estilo Silent Hill, **más intensos cuanto más abajo**; el GDD pide evitar el gore gratuito: cada cosa debe contar algo del sitio.
- **La Sombra, estando ya aquí, no se nota hasta mirarla** (petición del diseñador). Desde el 2026-12-19 sí se anuncia antes de salir (tarea F).
- **Idiomas:** todo texto del jugador sale del catálogo `src/i18n/` (es, en, en-gb, ja; ru pendiente). Textos dibujados en texturas llevan el idioma en la clave de caché. Las voces pregrabadas se regeneran con `npm run audio:pa` (obligatorio al tocar `gen/announcementTexts.json`, `gen/nameReadings.json` o `gen/names.json`; un test lo exige). Con japonés nuevo: `node tools/fonts/kanji.mjs` (otro test lo exige). **Una tarea de traducción por idioma y por sesión** ([TRADUCCIONES.md](TRADUCCIONES.md)).
- **Las `id` de las notas (`lore.<id>`) no pueden cambiar:** el diario guardado las usa. Si cambia la forma de `SaveData`, subir `SAVE_VERSION` y añadir migración en `core/save.ts`.
- **Nunca `Math.random()`:** `core/prng.ts` (`Random`, `runSeed`, `subSeed`). `worldSeed` = macro (fijo en la partida); `runSeed` = micro (cambia cada run). Lo narrativo que deba ser *estable en la partida* cuelga de `worldSeed` o de ids de estación; lo que deba variar por run, de `runSeed`.
- **Cambios en la generación** → test Vitest con 1.000 semillas con salida alcanzable.
- **Tamaño:** objetivo de descarga < 30 MB (hoy ≈ 27 MB sin comprimir; las voces son ≈ 17 MB, el kit ≈ 5 MB). Queda poco margen para otro idioma con voz.

## 5. Lo que ya hay narrativamente (para ordenarlo, no para tirarlo)

Hilos que **ya están escritos** y podrían volverse personajes con arco (lista de partida, **a validar con el diseñador**; ver los textos en `src/i18n/es/lore.ts`):

| Hilo | Dónde aparece hoy | Qué insinúa |
| --- | --- | --- |
| **El turno sin relevo (Ruiz, Ortega, Valls)** | `l1-n6` hoja de turnos (se repiten los mismos nombres, semanas tachadas), `l2-n4` «Ortega, si lees esto, ya es tu turno otra vez», `l2-n5` fecha sin cambiar, `l5-n6` «Relevo: nadie… Relevo: tú» | El trabajo no se acaba; el jugador es el siguiente relevo |
| **El viajero que baja (móviles, cartas, Marta)** | `l1-o3` («Llevo tres horas en la salida 3»), `l2-o3` («No bajes más… ya lo hice yo»), `l3-o3` («mamá, no te asustes»), `l3-n6` carta a Marta, `l5-o3` llamada con «Yo» | Alguien (varios, o uno solo, o el propio jugador) bajó antes; el último mensaje es una llamada a sí mismo |
| **El primer revisor y la gorra** | `l2-o2` tarjeta «Revisor en prácticas» con tu nombre, `l4-o1` pase con nombres raspados, `l4-n4` «el último tren no es el último», `l5-n2` diario del primer revisor, `l5-n5` «quiere que le devuelvas la gorra», `l5-o2` sombrero «para quien venga después» | El metro necesita a alguien que «deje que se queden»; el jugador está siendo preparado para serlo |
| **La Sombra («el Rezagado»)** | `docs/sombra.png`: un viajero que el metro recogió hace mucho, con el asidero de un vagón en la muñeca | Probablemente conecta con el revisor/viajero; **nadie lo dice** |
| **La estación que se esperaba sola** | `l5-n1` («la encontraron al excavar, con los bancos puestos y la luz encendida, esperando») | El origen del metro/estación |
| **El banco** | `gen/bench.ts`, `world/benchThings.ts`: una marca de tiza por run (desde la run 2), vaso (run 2), notas (3, 6, 9, 12), guante (4), monedas (8); `wake.lines` | «No eres el primero en despertar aquí» (GDD) |

Observaciones de partida:
- La **recurrencia** es casi nula: los nombres aparecen en 1–2 notas y no vuelven. Un jugador que lee `l1-n6` y no ve otra vez «Ortega» hasta otro nivel no lo vive como hilo.
- Las notas se leen en el **diario** (fuera de escena) y son **optativas**; no hay nada que obligue (o invite) a recorrer el hilo en orden.
- No existe **«biblia» narrativa**: ni cronología, ni quién es quién, ni qué se revela en cada nivel. Hay que crearla antes de escribir más (§8, paso 1).

## 6. Tareas (fichas)

Cada una: **estado actual → qué se espera → impacto → restricciones → cómo se comprueba → preguntas abiertas.** Marcar la casilla al terminar.

### 🟡 A. Acortar la Calma y garantizar un incidente temprano (problema 1)
- **Hoy:** Calma = minutos 0–8 sin eventos; el despertar solo varía con la run (`wakeVariant`, `systems/cinematics.ts`: la run 1 es neutra, `{ mirror: false, sound: null, line: '' }`); el banco no tiene marcas hasta la run 2.
- **Se espera:** que en los **primeros 2–3 min de la run 1** pase algo **inexplicable y no un susto** (una anomalía legible: «esto no es normal»). La Calma se acorta (o se llena) sin que la run 1 se vuelva un recorrido de sustos: el contraste «calma inquietante → urgencia» del GDD debe seguir.
- **Candidatos a evaluar** (ninguno elegido): el banco con **marcas ya en la run 1** (no eres el primero; hoy solo desde la run 2); un reloj de estación detenido en la hora del último tren (00:42, ver `l1-n1`); un tren que llega vacío y con un cartel/anuncio que dice algo que no debería; un objeto de pasajero **con tu nombre** muy cerca del banco; un sonido aislado y breve (de los «sonidos del catálogo») que no se repite. Mejor 1 incidente **firme** que 3 vagos.
- **Impacto:** el jugador pasa de «paseo bonito» a «hay algo aquí» antes del minuto 3. Es el primer eslabón de la pregunta (B).
- **Restricciones:** no puede ser una llamada por megafonía (decisión del 2026-12-18); no tocar la estación del despertar de forma que rompa la garantía de avance (`advanceLore`); si cambian fases, repetir `npm run measure:runs`; valores en `core/tension.ts` (`TRAINS.phaseStarts`, `SUMMONS`, `SHADOW`). Decidir si es **igual en todas las runs** (la run 1 escrita) y **variable** después (con `runSeed`), para que no se vuelva rutina.
- **Comprobar:** jugar la run 1 con cronómetro; ¿qué pasa en 3 min y lo notas? Probarlo con alguien que no conozca el juego.
- **Abiertas:** ¿se acorta solo la Calma de la run 1 o la de todas? ¿El incidente reaparece en runs siguientes con variaciones, o se «consume»?

### 🟡 B. Dar al jugador una pregunta y una promesa desde el principio (problema 3)
- **Hoy:** el despertar es mudo (salvo `wake.lines` desde la run 2); el jugador no sabe qué buscar ni por qué.
- **Se espera:** **una pregunta** concreta («¿quién estuvo aquí antes?», «¿por qué hay un billete con mi nombre?») y **una promesa** («la respuesta está más abajo»). Sin cinemáticas ni texto flotante: por el mundo (un objeto, una frase del banco, un anuncio, una inscripción).
- **Impacto:** da dirección emocional al descenso. Hoy el jugador baja por la cadena de llaves (mecánica); esto añade el *porqué* (narrativa). Conecta con la ironía central del GDD: «cada puerta que abre le lleva más abajo».
- **Restricciones:** el mensaje no puede ser un spoiler ni dar información falsa sobre cómo se sale; debe **sobrevivir** a las runs 2, 3…: no repetirse tal cual, sino **mutar** (la pregunta se transforma en otra más profunda). Considerar el despertar, el primer vestíbulo, el banco y el primer anuncio.
- **Comprobar:** tras 5 min, preguntar al jugador «¿qué crees que está pasando y qué quieres averiguar?». Si no responde, falla.
- **Abiertas:** ¿cuál es la pregunta central? (propuesta provisional: «el metro recoge pasajeros; ¿quién te recogió a ti y para qué?»). ¿Se resuelve al final o queda abierta (hoy el final cierra con la Sombra y créditos)?

### 🟡 C. Conectar las notas con 2–3 personajes recurrentes que avancen nivel a nivel (problema 3)
- **Hoy:** `LORE` en `gen/lore.ts` = 6 notas + 3 objetos por nivel (+ un objeto y una nota por nivel en los trenes, `t1`…`t5`, y `bench-*`), independientes. Los ids son estables; el texto se puede reescribir.
- **Se espera:** **2 o 3 personajes** (propuesta de partida en §5: el turno sin relevo, el viajero que baja, el primer revisor) con **una aparición por nivel** (o casi) donde su historia **avanza** y cambia de tono con la profundidad (el mismo patrón que ya tiene el juego: limpio y burocrático arriba, antiguo y extraño abajo). Que el jugador, al leer la nota del nivel −3, **reconozca** al personaje del −1 y vea qué le pasó. Y que **cada run** pueda descubrir al menos una pieza nueva de esos hilos (`advanceLore` ya garantiza una nota nueva junto al banco).
- **Impacto:** convierte notas sueltas en una historia que se junta; da razón para leer, recordar y volver. Alimenta «No se siente progreso» (H): el progreso es saber más.
- **Restricciones:** no cambiar `id`s existentes; si se añaden notas nuevas, ids nuevos y **migración** si el diario guardado necesita saber de ellas; añadir **tests** (todo id referenciado existe, cada hilo tiene aparición en cada nivel pensado, no hay dos con el mismo id, `tests/` de `lore`/`exhibits`). Los textos nuevos entran en **todos los catálogos** (el inglés y el japonés ya están hechos: son trabajo por idioma). Respetar el panel de lectura (los textos de nota deben caber; ver `ui/`).
- **Comprobar:** leer **todas** las notas de un hilo seguidas, en el orden de nivel: ¿cuenta una historia con principio, giro y final? Y jugar: ¿se las encuentra el jugador en un orden que tenga sentido, o en cualquiera (sin que se rompa)? Los hilos deben funcionar **en cualquier orden de lectura** (el jugador descubre al azar) con la información clave repetida con variación.
- **Abiertas:** ¿cuántos personajes? ¿Es la Sombra uno de ellos (el Rezagado = el primer revisor o un viajero)? ¿Son el mismo en todas las partidas o cambian con el `worldSeed` (nombres, ya hay `gen/names.json`)?

### 🟡 D. Ampliar la narrativa y hacerla natural, inspirándose en leyendas o noticias reales

> **Hecho (2026-12-19):** biblia v2 y documentos; los cinco programas largos añaden los patrones de [NARRATIVA.md](NARRATIVA.md) §7.
- **Hoy:** el tono es de «fábula burocrática» (partes de empleados, avisos), bastante universal. La premisa es un metro ficticio; la pregunta abierta del GDD (metro ficticio o inspirado en uno real) sigue sin cerrar.
- **Se espera:** **anclar el misterio en patrones reales y reconocibles** para que se sienta *natural y verosímil* (no inventado a golpe de rareza): leyendas urbanas, estaciones fantasma, comunicaciones misteriosas, noticias de personas que se quedan dormidas hasta la última parada, etc. Es una **fuente de ideas**, no de copia.
- **Fuentes a investigar (verificar antes de usar; no vienen de una búsqueda hecha, son puntos de partida):**
  - **Estaciones fantasma:** Chamberí (Madrid, cerrada en 1966, hoy visitable; ya citada en el GDD), las estaciones cerradas de París y de Londres (Aldwych, Down Street), City Hall de Nueva York. Dan el patrón «estación que sigue ahí, parada en otro tiempo».
  - **Leyendas de estación inexistente:** la estación Kisaragi (Japón, leyenda de internet de 2004: un tren llega a una estación que no existe). Patrón: la parada que no está en el plano.
  - **Metro-2** (leyenda de un metro secreto en Moscú). Patrón: red paralela y oculta.
  - **Estaciones de números** (transmisiones de radio de la Guerra Fría con series de cifras, como «Siete. Cuatro. Uno. Nueve.», que el juego ya usa) y la señal rusa «UVB-76». Patrón: voz monótona y repetitiva; ideal para la radio.
  - **Intrusiones en emisiones de TV/radio** (p. ej. el incidente «Max Headroom» de 1987 en Chicago, y los avisos de emergencia falsos). Patrón: la tele que «se mete» donde no debe; ideal para las teles.
  - **Cultura del último tren:** el viajero dormido que pasa de largo, que despierta en la cabecera de línea o que no despierta. Patrón: lo cotidiano que se vuelve trampa.
  - Mirar también: leyendas de «tren fantasma», relatos de objetos perdidos sin reclamar, y noticias de cierres de estaciones.
- **Regla ética:** tomar **el patrón**, no los nombres ni los hechos de **personas reales**; no inventar tragedias reales ni hacer pasar ficción por noticia (no es un juego de realidad alternativa).
- **Impacto:** da peso y verosimilitud; el jugador siente que «esto podría haber pasado» y le inquieta más. Y alimenta la bible (C) y los programas largos (E).
- **Comprobar:** cada elemento narrativo nuevo debe poder explicar «de qué patrón real viene» en una línea (se anota en la biblia §8.1); y debe funcionar **sin** que el jugador conozca la leyenda original.
- **Abiertas:** ¿ciudad concreta (Madrid/Chamberí) o genérica? (afecta a nombres de estación, líneas y al idioma original; el juego es en español de origen).

### 🟡 E. Notas, radio y tele más largas: programas de 2–3 minutos de narración

> **Hecho (2026-12-19), falta oírlo:** cinco programas, uno por nivel, en una estación fija de cada uno; se cortan y se retoman, quedan transcritos en el diario y dan una pista útil. Detalle en ESTADO.md. «Comprobar» sigue pendiente: si se escuchan enteros sin aburrir solo se sabe jugando.
- **Hoy:** las 6 emisiones de radio son de 3–5 frases cortas cada una (`gen/radio.ts`, `i18n/*/radio.ts`; ids `good-night`, `numbers`, `bulletin`, `own-face`, `bench`, `wanted`), pregrabadas con las voces de la megafonía. Las teles solo muestran estática, imágenes y mensajes de 1–2 palabras (`tv.message.*` en `i18n/*/interact.ts`, `world/tvScreens.ts`, `systems/tvs.ts`). Las notas caben en un panel de lectura corto. Radio: se oye a ≤ 9 m (`RADIOS.hearing`), arranca a los 2–5 s y repite cada 16–34 s (`RADIOS`).
- **Se espera:** **programas largos de 2–3 min de narración** (≈ 300–450 palabras a ritmo de locución) en radio y tele, y notas más largas, que **cuenten historia**: radioteatro/boletín que avanza, un documental de la tele, una grabación de un empleado, etc., con **aportación al hilo** (C) y a la leyenda (D), no solo ambiente.
- **Impacto:** crea momentos de **escucha** (parar y oír) que son precisamente los que dan enganche narrativo; convierte la radio y la tele en recompensas de exploración. Es la herramienta más potente para «saber más» sin cinemáticas.
- **Cuestiones técnicas a resolver (diseño, no hecho):**
  - **Peso:** hoy ≈ 15 MB (< 30). 2–3 min de voz son varios cientos de KB por programa y por idioma; con 5 idiomas y varios programas puede dispararse. **Estimar con el bitrate real de `npm run audio:pa`** y decidir (menos programas, bitrate de voz bajo, cargar solo el idioma activo bajo demanda, no pregrabar en todos los idiomas).
  - **Pipeline:** cómo se pregraban las emisiones hoy (`gen/announcementTexts.json`, voces neuronales locales + ffmpeg); un programa largo se parte en **trozos** (frases) con pausas; el subtítulo (hoy «RADIO») debe seguir legible y largo.
  - **Interacción:** ¿qué pasa si el jugador se aleja (corta, se apaga, se retoma desde donde iba)? Hoy cada emisión es corta y se repite; un programa largo necesita **estado** (por radio y por run) y no debe repetirse hasta el final sin que el jugador lo haya oído.
  - **Teles:** hoy no hay audio narrado; los programas de tele necesitan **imagen** (las 8 imágenes de `art:pictures`, estática, textos) además de voz. Valorar un formato sencillo (voz sobre imagen fija con estática).
  - **Notas largas:** revisar el panel de lectura (scroll/páginas) y que el diario las muestre bien.
  - **Idiomas:** cada programa largo × 4–5 idiomas (es, en, en-gb, ja, ru). Planificar: escribir primero en **español**, estabilizar, y traducir **una tarea por idioma y sesión** (TRADUCCIONES.md).
- **Comprobar:** que un programa dure realmente 2–3 min cronometrado en voz; que el jugador **no** se aburra (si lo hace, acortar o dar ritmo); que el subtítulo sea legible; que el peso total siga < 30 MB.
- **Abiertas:** ¿cuántos programas por nivel? ¿Se oyen enteros o a trozos que se retoman? ¿Algunos solo una vez por partida?

### 🟡 F. Dar anticipación al miedo (problema 4)

> **Hecho (2026-12-19), falta jugarlo:** presagio de 6–9 s antes de que salga, escondites a oscuras, correr la atrae. El diseñador pidió hacer todo el punto 1, incluida esta tarea; se apaga con `SHADOW.omen.enabled` en `core/tension.ts` si no convence.
- **Hoy:** nada se nota hasta mirar a la Sombra; sin pasos, sin parpadeos, sin señal. Una sola regla.
- **Se espera:** un ciclo **oír → sospechar → decidir**: una **señal ambigua** previa (no un marcador) y **decisiones** con consecuencias (esconderse, correr, apagar la linterna, cambiar de ruta). Dar uso a lo que ya existe (`hideSpots`, `systems/noise.ts`, escondites, el grafo de navegación) y quizá una segunda regla para la Sombra.
- **Impacto:** convierte el miedo en tensión sostenida (pre-miedo) en lugar de un susto puntual, y da **agencia** (cruza con G).
- **Restricciones:** **choca con una petición explícita previa** del diseñador (no delatar a la Sombra). **No cambiar sin su visto bueno.** Si se acepta, hacerlo gradual y medido (p. ej. solo en niveles profundos o fases altas) y con el ajuste «Estática y mareo» respetado. Tests en `tests/shadow.test.ts`.
- **Comprobar:** jugar una sesión: ¿hay momentos de «ahí hay algo, ¿qué hago?» antes de verla? ¿Es justo (se puede evitar) y no frustrante?
- **Abiertas:** ¿qué señal (sonido, parpadeo, objeto movido)? ¿qué se puede hacer con ella? ¿se mantiene la Sombra como única amenaza o se añade una segunda regla?

### 🟡 G. Más decisiones, menos detalle decorativo (problema 5)

> **Hecho (2026-12-19), falta jugarlo:** «¿me quedo a oír esto?», «¿acudo a la llamada por lo que han dejado?» y «¿me voy, me escondo o sigo?».
- **Hoy:** mucho ambiente (gore, teles, radios, cuerpos, bichos, comida, aseos) con poco efecto en lo que decide el jugador.
- **Se espera:** que parte de lo que ya hay **cambie lo que se hace**: p. ej. qué escuchar y a qué distancia, a quién seguir, qué leer antes de bajar, a qué sala acudir cuando te llaman (hoy es persecución/emboscada), qué arriesgar por una nota. **No** se piden más objetos: se piden **elecciones con coste** que se apoyen en lo existente (tele/radio como fuente de pistas útiles, billetes y tornos, electricidad, comida, escondites).
- **Impacto:** el jugador siente que **elige** y que **lo aprendido sirve** (pilar «conocimiento como progresión»).
- **Restricciones:** no inflar el alcance; priorizar 2–3 elecciones bien hechas. Cualquier regla nueva a `core/tension.ts` y con test.
- **Comprobar:** ¿puedes explicar en una frase «qué decido aquí y qué cuesta»? Si no, es decoración.
- **Abiertas:** ¿qué elecciones se refuerzan primero? (candidatas: oír la radio entera vs. avanzar; acudir a la llamada o no; qué nota leer.)

### 🟡 H. Progreso visible entre runs (problema 6)

> **Hecho (2026-12-19), falta jugarlo:** copias de lo leído en la pared del banco, «Lo que sé» en el diario y aviso al despertar.
- **Hoy:** persisten llavero, diario, mapa, atajos y palancas. Morir deja sin inventario y en el banco.
- **Se espera:** que tras cada run el jugador **vea y sienta** qué ha ganado: en **saber** (una pieza más del hilo C, una pregunta respondida o abierta), en **mundo** (un atajo abierto, un sitio nuevo) y en **marca** (el banco cambia, el diario se llena). Que al despertar de nuevo pueda decir «hoy sé algo que ayer no».
- **Impacto:** da sentido a repetir; convierte la derrota en avance. Cumple la regla del GDD: «cada run debe dar al menos un avance tangible».
- **Restricciones:** `SaveData` versionado (subir `SAVE_VERSION` + migración si cambia). El banco ya reacciona a la run (`gen/bench.ts`); hacerlo reaccionar al **conocimiento** (notas leídas, hilos avanzados) y no solo al número de run sería natural. Mirar el diario: ¿muestra hilos (personajes) y no solo una lista?
- **Comprobar:** tras 3 runs, preguntar al jugador qué ha cambiado/avanzado. Si responde «nada», falla.
- **Abiertas:** ¿el diario agrupa notas por personaje/hilo? ¿Se muestra una «pregunta abierta» que mute?

## 7. Orden de dependencias entre tareas

```
playtest base (§9) ──► biblia narrativa (§8.1) ─┬─► C notas/personajes ─┬─► E programas largos
                                                 ├─► B pregunta/promesa  └─► H progreso visible (diario por hilos)
                                                 └─► D leyendas/noticias (alimenta la biblia)
                       A Calma + incidente  ◄──── B (el incidente es la primera pista de la pregunta)
                       F anticipación (hablar antes con el diseñador) ──► G decisiones
```

## 8. Plan de trabajo recomendado (una sesión por paso, mejor que todo a la vez)

1. **Biblia narrativa** (documento nuevo `docs/NARRATIVA.md`; **sin código**): premisa y la **pregunta central**; cronología real de lo ocurrido; 2–3 personajes con arco **por nivel**; qué se **revela** en cada nivel y en el final; vocabulario y tono por nivel; el patrón real de que bebe cada elemento (D); reglas de lo que *nunca* se explica. Validar con el diseñador **antes de escribir más contenido**.
2. **A + B** (primeros minutos): el incidente temprano y la pregunta/promesa. Es lo que más cambia el primer contacto y lo más barato (no exige voz nueva).
3. **C** (notas y personajes): reescribir/añadir notas **en español** sobre la biblia; tests; dejar `ru` y el resto de idiomas para sus sesiones.
4. **H** (progreso visible) apoyándose en C.
5. **F + G** (anticipación y decisiones), **tras hablar con el diseñador** (choca con una decisión suya).
6. **E** (programas largos): lo más caro (voz y peso). Empezar por **un** programa piloto en radio y comprobar peso, formato y si se escucha entero antes de escribir los demás.
7. Cada paso: actualizar ESTADO.md y este documento; commit y push (regla del proyecto).

### 8.1 Plantilla para la biblia narrativa (`docs/NARRATIVA.md`)
- **Premisa en 3 líneas** y **pregunta central** del jugador.
- **Qué pasó de verdad** (la cronología real, aunque el jugador no la vea nunca entera).
- **Personajes:** nombre, rol, qué quiere, qué le pasa, **aparición por nivel** (−1…−5) y **objeto/nota/radio/tele** donde se le encuentra.
- **Revelaciones por nivel** y qué debe **sospechar** el jugador en cada momento.
- **Patrón real de referencia** de cada pieza (D) y por qué es verosímil.
- **Lo que nunca se dice** (para no sobreexplicar).
- **Mapa de piezas:** `lore.<id>` ↔ personaje ↔ nivel ↔ hilo.

## 9. Antes de empezar cada tarea (obligatorio)

1. **Leer el GDD** (si el código y el GDD discrepan, preguntar) y este documento.
2. **Jugar 20 min de una partida nueva en tiempo real** (`npm run dev`, `?seed=…`; en la versión publicada no hay depuración) y apuntar **en qué minuto se pierde el interés** y qué pregunta se hace uno (si alguna). Ese punto es el que se arregla primero. Hasta hoy **nadie ha jugado con ratón y altavoces reales** (ver ESTADO.md); sin esto, todo es especulación.
3. Si la tarea toca texto: **catálogo i18n**, no cadenas sueltas; nombres de pieza en `world/kitSpec.ts` si hay arte de Blender; `npm run audio:pa` y `kanji.mjs` cuando toquen.
4. Al terminar: tests en verde (`npm test`, `npm run lint`, `npm run typecheck`, `npm run build`; ojo, las pruebas de 1.000 semillas se pasan de tiempo con la suite entera: ver ESTADO.md «Trampas conocidas»), actualizar ESTADO.md, commit y push a `main`.

## 10. Qué **no** hacer

- **No** añadir más objetos decorativos como solución: ya hay detalle de sobra.
- **No** explicar el misterio: el jugador debe **deducirlo** (pilar del GDD: las respuestas más valiosas se aprenden, no se dan).
- **No** usar cinemáticas largas ni diálogo directo con personajes; todo por entorno, notas y grabaciones.
- **No** copiar hechos ni nombres de personas reales; **sí** patrones.
- **No** reabrir las decisiones de §4 sin preguntar (en especial: sin llamadas en la Calma, final único, la Sombra sin señal cuando ya está).
- **No** cambiar los `id` de notas existentes ni la forma de `SaveData` sin migración.
- **No** inflar el peso por encima de 30 MB con voz sin medirlo antes.

## 11. Preguntas abiertas para el diseñador

1. ¿Cuál es **la pregunta central** del misterio y se **responde** al final o queda abierta?
2. ¿Metro **ficticio** o **inspirado en uno real** (Madrid/Chamberí u otro)?
3. ¿2 o 3 personajes? ¿Los de §5 (turno sin relevo, viajero que baja, primer revisor) o otros? ¿Es la Sombra uno de ellos?
4. ¿Se acepta **dar anticipación a la Sombra** (F), a pesar de la decisión previa?
5. ¿El incidente temprano (A) es igual en la run 1 y variable después, o aleatorio siempre?
6. ¿Cuántos programas largos y de qué tipo (radio, tele, grabación)? ¿Se pregraban en todos los idiomas o solo en algunos?
7. ¿Qué hacer con la duración de la run de 60 min (problema 2, no elegido) cuando se rediseñe? Afecta a A, porque cambia lo que significa «Calma».

---

Historial: 2026-12-18, creación del documento a petición del diseñador, tras un análisis de por qué el juego no termina de atrapar (sin código). 2026-12-19: biblia ([NARRATIVA.md](NARRATIVA.md)), Calma de 5 min y contador de viajeros (A), hoja de Marta en el banco (B), tres hilos por nivel (C), documentos y lector nuevos, traducidos a `en`, `en-gb` y `ja`. Quedan sin comprobar los criterios de §2, que piden jugadores.
