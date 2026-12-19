# Estado del desarrollo

Seguimiento de qué está hecho y qué falta, por sistema. La referencia de diseño es el GDD (raíz del repo).
**Actualizar este documento en cada cambio relevante** (la regla está en `CLAUDE.md`).

Última actualización: 2026-12-18 · Versión: generador macro completo + estaciones en 3D (arquitectura de cajas + kit de piezas de Blender) + cadena de progresión jugable + trenes + audio + botín, notas, diario, inventario, mapa, señalética con anomalías, estilos de estación y megafonía con voz + atajos entre niveles en tren + menús y ajustes + minipuzles en taquillas y persianas + la Sombra (primer enemigo) + estaciones de tres plantas con plano propio según el metro en que se inspira cada estilo, salas temáticas con puertas, tornos y paso a nivel + acústica con paredes, puertas y rebotes + luz de tubos horneada por vértice y sombras de la linterna + mobiliario que se puede usar; run de 60 min provisionales + exterior del tren en 3D por las ventanas + escenas de despertar y de fin de run + electricidad de la estación, billete para los tornos, megafonía que llama por tu nombre, comida y aseos + teles, radios, sangre y cuerpos, carteles y cuadros que se examinan + un modelo de tren por cada metro

Leyenda: ✅ hecho · 🟡 parcial · ⬜ pendiente · ⏸ fuera de la v1 (fase 2)

## Para retomar en otra sesión

**Revisión de mecánicas (pedida el 2026-12-17; primera pasada hecha el 2026-12-18).** Ver «Revisión de mecánicas» en «Refinamiento y pulido»: qué se ha mirado, los fallos que salieron y lo que queda.
- **Ya no queda nada por revisar sin jugar** (segunda pasada, 2026-12-18: electricidad, tornos y billete, escondites y minipuzles, mapa del diario y reparto de objetos). Lo que de verdad falta en todas es **jugarlas con el ratón**: el ritmo de la Sombra (tiempos de mirada y de caída), el aguante al correr y la duración de la pila solo se pueden juzgar así.
- **Sueltos:** probar el bloqueo de atajos con Ctrl en un navegador; las pruebas de 1.000 semillas (`world`, `layout`, `caches`, `shortcuts` y la de la fase Fin de `trains`) **se pasan de su tiempo con la suite entera a la vez** y solas pasan: usar `npx vitest run --no-file-parallelism <archivos>` para repetirlas (≈ 4 min las cinco); la prueba a pie de `station3d.test.ts` tarda 231 de sus 300 s.

**El encargo de «todos los pendientes» (2026-12-17) está hecho** en lo que se puede hacer sin el usuario. Lo que queda abierto:

1. ~~Mobiliario con utilidad, electricidad y megafonía con tu nombre~~: **hecho** (abajo), falta jugarlo y oírlo.
2. ~~Ambiente perturbador~~: **hecho** (abajo), falta jugarlo y oírlo.
3. **Jugarlo y oírlo** con ratón y altavoces de verdad: es lo único que puede cerrar casi todos los 🟡.
4. **Probar** en un portátil modesto y en Firefox y Safari.
5. **Publicado en GitHub Pages** (2026-12-18, a petición del diseñador): https://mattjcr.github.io/ultima-parada/ (repositorio público https://github.com/MattJCR/ultima-parada, licencia propietaria; `.github/workflows/pages.yml` publica en cada push a `main`). Falta comprobar allí HTTPS, Pointer Lock y mando, y decidir si va también a itch.io.
6. **Traducción del juego** (en, en-gb, ja, ru; **una tarea por idioma y por sesión**, precedidas de la tarea 0 de infraestructura): reglas y estado en [TRADUCCIONES.md](TRADUCCIONES.md). **Tareas 0 (infraestructura), 1 (inglés EE. UU.), 2 (inglés británico) y 3 (japonés) hechas** (2026-12-18, ver «Traducciones»): el texto del jugador sale de catálogos por idioma y existen `es`, `en`, `en-gb` y `ja`; falta `ru`.

**Backlog** (pedido por el usuario): **«Enganche y narrativa»** (2026-12-18, ver la sección del mismo nombre más abajo): 🟡 todas las tareas hechas el 2026-12-19, **sin jugar en tiempo real**. Antes estaba vacío; el último punto entonces, **los trenes por fuera según su metro**, está hecho (2026-12-17; ver «Parque móvil»): falta verlo en movimiento jugando.

**Dónde estamos.** La cadena de progresión se juega de punta a punta (tarjeta azul → Línea 4 con 3 fusibles → puzle de cocheras → tarjeta roja → salida en el −5), con trenes de 20–60 s que no cuentan para el reloj, audio sintetizado, estaciones de tres plantas (vestíbulo, andenes y galería de instalaciones) con túneles negros, plano propio por estilo, salas con su mobiliario y sus puertas, tornos y paso a nivel (ver «Estaciones por estilo»), y botín (pilas, notas, objetos de pasajero) con diario persistente, pantalla de inventario (Tab) y mapa dibujado a mano en el diario (M, A/D cambia entre notas y mapa). La palanca y el pase de la Línea 4 abren trenes directos desde Estación Central (ver Trenes). Las estaciones ya tienen la primera pasada de arte: un kit de piezas modelado con scripts de Blender (ver «Mundo, módulos y Blender»). El ritmo está medido por simulación (ver «Ritmo medido»). Cada estación tiene además un escondite opcional (taquilla o persiana) que se abre desde un panel con uno de 8 minipuzles (ver «Puzles»). Ya hay un enemigo, la Sombra (ver «Enemigos»). La última pasada (petición del usuario) rehízo la acústica (ver «Audio») y la iluminación (ver «Render PSX»), hizo que el mobiliario se pueda usar (ver «Atrezzo interactivo»), achicó los carteles colgantes y estrechó el tren para que no roce las paredes. La run dura **60 min provisionales** (el usuario la rediseñará cuando esté todo construido). Comprobado al cierre (2026-12-18): 495 tests (+1 que se salta), `eslint`, `tsc`, `prettier`, `build` y `validate:seeds` limpios. Con la suite entera a la vez (≈ 9 min), las dos pruebas de 1.000 semillas de `world.test.ts` y `caches.test.ts` pueden pasarse de sus 120 s; solas pasan.

**Cómo arrancar.** `npm install` · `npm run dev` · `http://localhost:5173/` (título) o `?seed=42` (entra directo, sin título; `?station=s2_0` aparece en esa estación). F1 abre la depuración: `H` invoca a la Sombra, `Y` hace que la megafonía te llame por tu nombre, `1`–`5` viaja a ese nivel (`0` al banco), `U` da todas las llaves, `]` adelanta el reloj, `V` + `,` `.` + `T` salta de estación, `N` mipmaps, `J/K/L` jitter/afín/dithering. Controles: WASD, Shift, C, E (interactuar), F (linterna), R (pila), Q (bengala), M (diario y mapa), Tab (inventario).

**Qué no se ha podido probar nunca:** jugar con el ratón de verdad. El navegador automatizado no admite Pointer Lock, así que todo el movimiento, la puntería y el «cómo se siente» se verificó por script. **Tampoco se ha oído nada**: la acústica nueva y los sonidos del mobiliario están medidos (nivel, sin NaN), no escuchados. Lo primero de la próxima sesión debería ser que el usuario juegue y diga qué se siente mal (tirones, centelleo de texturas, mezcla de audio, tamaño de estaciones, brillo de la linterna).

**Valores de partida por afinar jugando** (todos centralizados): `MAX_SPAN_CELLS`, número de rellenos y pesos de pasillos (`gen/layout.ts`); `BATTERIES_PER_LEVEL`, `NOTES_PER_LEVEL`, `OBJECTS_PER_LEVEL` (`gen/loot.ts`); `BEAM_INTENSITY` y `BEAM_DECAY` (`player/flashlight.ts`); `mipmaps`, `jitterGrid`, `affineAmount` (`render/PsxRenderer.ts`); `SCENERY_SPEED` (`world/outside/plan.ts`) y `RIDE` (velocidad y brusquedad de los trayectos); tensión y fases (`core/tension.ts`); mezcla de audio (`audio/`); cuánto tapan paredes, puertas y esquinas (`audio/acoustics.ts`); eco y reverberación (`audio/room.ts`); luz rebotada y alcance de los tubos (`world/lightBake.ts`); volumen de los sonidos del mobiliario (`audio/propSounds.ts`).

**Siguientes pasos propuestos, por valor:**
1. Jugarlo con el ratón real y afinar: claustrofobia (tamaño de salas, techos, escaleras), orientarse entre plantas, tornos cerrados, puertas, paso a nivel, anomalías de mundo, megafonía de oído y ritmo del vagón.
2. Jugar los minipuzles y la Sombra y afinar dificultad, premios y frecuencia (ver «Puzles» y «Enemigos»).
3. Arte: pulir las piezas viéndolas jugando. Las anclas del -2 al -5 ya tienen algo propio (ver «Mundo, módulos y Blender»): falta verlo jugando.

**Trampas conocidas para quien continúe:**
- Tras cambiar el layout hay que regenerar el snapshot en línea de `tests/layout.test.ts` (`npx vitest run -u tests/layout.test.ts`) y revisar a ojo que el cambio es el esperado. El de la semilla 42 falla a propósito si cambia el algoritmo.
- `teleport()` del jugador exige un `world.step()` antes del siguiente `update()`.
- Parar `npm run dev` como tarea en segundo plano puede dejar vivo el proceso de Vite: buscarlo por su puerto y cerrarlo (solo el propio).
- La suite tarda de 1 a 6 min según la máquina (las pruebas de 1.000 semillas y los recorridos a pie).
- **Alturas** (`HEIGHT` en `gen/modules.ts`): en la planta −1, un techo de más de 2,95 m se mete en la losa del foso de las vías, y con `vertical` por debajo de 2,95 el cartel de bajada queda bajo el techo del tren (lo cubre `signs.test.ts`; lo del foso no tiene test).
- Los recorridos a pie de `station3d.test.ts` solo aplican gravedad cuando la cápsula no está apoyada: empujar siempre hacia abajo la atasca en las rampas.
- En el navegador automatizado, la primera captura tras teleportar puede salir un fotograma atrasada: repetirla.
- Navegador automatizado: `Object.defineProperty(g.input,'locked',{get:()=>true})` (solo una vez por carga) para simular el ratón capturado; esperar ~0,5 s tras teleportar; el hook `window.__game` expone casi todo (`runs`, `player`, `psx`, `psxUniforms`, `interaction`, `journalPanel`, `useBattery`, `loadStation`, `audio`…). Si el navegador baja a ~1 fps, cerrarlo y volver a abrirlo.
- El texto de las notas (`gen/lore.ts`) es provisional; los `id` no deben cambiar (el diario guardado los usa).
- Desviaciones del GDD que conviene revisar con el diseñador: mipmaps al reducir texturas (el GDD dice «sin mipmaps»), iluminación por fragmento en lugar de por vértice, Three r187, y que las manivelas del puzle de cocheras no mueven compuertas físicas.

## Enganche y narrativa (petición del usuario, 2026-12-18) 🟡

> **El detalle completo (objetivo en el juego, impacto en el jugador, criterios de éxito, ficha de cada tarea, orden de trabajo, decisiones que condicionan y preguntas abiertas) está en [ENGANCHE.md](ENGANCHE.md). Leerlo antes de tocar nada de esto.** Lo de abajo es el resumen.

**Origen:** el diseñador está contento con el resultado y los detalles, pero **el juego no termina de atraparle** ni de intrigarle para querer saber más. Análisis de por qué (a partir del GDD, este documento y los textos; **no** de jugarlo): mucha atmósfera y pocas preguntas que el jugador quiera responder. El 2026-12-19 el diseñador pidió hacer **todo** lo de abajo y probarlo al final: está hecho y comprobado con tests y en el navegador, **falta jugarlo**.

**Los siete problemas que hay que resolver** (numeración del análisis; el usuario ha elegido estos y **no** el 2 ni el 7):
1. **Los primeros minutos son los más vacíos, y lo es por diseño.** Calma 0–8 min sin eventos (`TRAINS.phaseStarts`), primera llamada por megafonía hacia el minuto 9–10 (`SUMMONS`), la Sombra en el −1 no antes del minuto 18 (`SHADOW`). En una partida nueva, 10 minutos de estación bonita y vacía.
3. **El misterio no tiene un hilo que perseguir.** Las notas (`gen/lore.ts`, `i18n/*/lore.ts`) están bien escritas pero son fragmentos sueltos del mismo peso, repartidos al azar y leídos en el diario; los nombres (Ruiz, Ortega, Valls, Marta) casi no vuelven a salir; no hay una pregunta en la cabeza del jugador ni una promesa de revelación.
4. **El miedo no tiene anticipación.** Por decisión anterior del usuario **la Sombra no se nota hasta que se la mira** (ver «Enemigos»: «⏸ Que la oigan o la delate algo: descartado»). Hay que **revisar esa decisión con él antes de tocarla**: sin señal previa no hay «oír algo, sospechar y decidir». Una sola regla («no mires») se aprende de una vez. Los escondites (`geometry.hideSpots`) y los ruidos (`systems/noise.ts`) se usan desde el 2026-12-19.
5. **Hay mucho detalle y pocas decisiones.** Gore, teles, radios, cuerpos, bichos, comida y aseos dan ambiente pero casi no cambian lo que hace el jugador; los verbos son andar, recoger, abrir, linterna y minipuzles.
6. **No se siente progreso entre runs.** Solo persisten llavero, diario, mapa, atajos y palancas; morir deja sin inventario y de vuelta en el banco. Falta el «ahora sé algo que antes no sabía y me deja hacer X» **visible**.

**Tareas pedidas:**
- 🟡 **Calma más corta e incidente temprano** (hecho el 2026-12-19): la Calma dura 5 min (antes 8) y en la run 1 el **contador de viajeros** de la pared, sobre el banco, sube uno sin que entre nadie (marca el **número de viajero**: cuatro cifras al azar, fijas por navegador y aparte de la partida, `core/traveller.ts`; decisión del diseñador en lugar de un contador real de jugadores, que pediría un servicio externo): al cerrar la hoja del banco o, si no se lee, hacia el segundo 100 (se le espera hasta que el jugador esté a menos de 14 m, como mucho 70 s más). En las runs siguientes cambia en un momento sorteado entre 40 y 150 s (`gen/headcount.ts`, `world/headcount.ts`). **Sin jugar en tiempo real**
- 🟡 **Pregunta y promesa** (2026-12-19): junto al banco está desde la run 1 la hoja de Marta, con el nombre del jugador escrito debajo, y el despertar avisa de que alguien ha dejado un papel
- 🟡 **Personajes recurrentes** (2026-12-19): tres hilos con una pieza por nivel, terminados (Marta; el jefe de estación Ortega; las cartas de Eusebio, el capataz que vio la estación en 1919), según la biblia [NARRATIVA.md](NARRATIVA.md), versión 2 con los cambios del diseñador. Cada nivel deja dos capítulos en sus estaciones y el banco ofrece antes los no leídos. El diario los agrupa y cuenta `n/5`
- 🟡 **Documentos** (petición del usuario, 2026-12-19): textos reescritos con un castellano menos artificial y muchos nuevos: recortes, libros, periódicos de mostrador, libros de registro y 45 papeles de tablón (cada tablón enseña 2 o 3, distintos de los del de al lado; `gen/boards.ts`). **Ojo:** `en`, `en-gb` y `ja` siguen contando la **primera versión** de la historia (revisor y gorra); se traducirán cuando el diseñador dé por buena la española. Cada idioma es coherente consigo mismo. La megafonía y las emisiones de radio **no** se han reescrito
- 🟡 **Programas largos de radio y tele** (2026-12-19): cinco, uno por nivel, de 2 a 3 minutos (`gen/programmes.ts`, `systems/programmes.ts`, `i18n/*/programmes.ts`): −1 radio «Objetos recogidos», −2 documental del centenario, −3 la cinta de Rosa Cifuentes, −4 vídeo de formación del turno de noche, −5 Ortega leyendo nombres. Cada uno suena en una estación fija de su nivel (en la que siempre hay aparato); al llegar se avisa. Se oyen quedándose cerca (9 m para empezar, 13 m para seguir), se cortan al alejarse y se retoman en la frase donde iban; el subtítulo lleva el nombre del programa y la tele enseña rótulos e imágenes a la vez. Al terminar quedan transcritos en el diario («Grabaciones») y **dan algo útil**: −1 dónde está hoy la llave de la taquilla y cuál abre; −3 qué estaciones de abajo están sin luz; −2 y −4 descubren su nivel en el mapa; −5 además el puesto de mando. Voz pregrabada a 16 kbps (≈ 5,5 MB las cuatro lenguas); el juego pesa 27 MB sin comprimir
- 🟡 **Anticipación del miedo** (2026-12-19; el diseñador pidió hacer todo el punto 1, lo que se toma como visto bueno para cambiar su decisión anterior; se apaga con `SHADOW.omen.enabled`): **6–9 s antes** de que salga la Sombra suena algo donde va a salir (pasos, golpes o un crujido) y la linterna titubea (no con «Estática y mareo» a cero). La primera vez se apunta en el diario qué hacer. **Escondites** con tecla de usar (`systems/hiding.ts`): aseos, taquillas altas, camillas y literas; desde dentro se ve por la rendija. A oscuras y sin que te haya visto entrar, no sale o, si ya andaba cerca, se asoma a la puerta y se va. **Correr y los portazos la traen antes** (`SHADOW.noise`), y también un programa sonando. Estando ya aquí y sin mirarla sigue sin notarse nada
- 🟡 **Decisiones con coste** (2026-12-19): pararse a oír un programa (tiempo, y la Sombra llega antes) a cambio de una pista; acudir a la megafonía (te persigue) a cambio de lo que han dejado en la sala, una hoja sin leer o una pila, que desaparece si no se llega a tiempo; con el presagio, irse, esconderse a oscuras o seguir
- 🟡 **Progreso visible entre runs** (2026-12-19): junto al banco, clavadas en la pared, **copias de lo leído** (una columna por hilo, una fila por nivel y las cintas debajo; de lo que falta queda el cerco; `world/progressBoard.ts`); en el diario, **«Lo que sé»** (un apunte por hilo que cambia según lo más lejos leído, con su pregunta; `systems/progress.ts`, sale del diario, sin tocar `SaveData`), y al despertar, aviso de cuántos papeles hay de más
- ⬜ Anticipación del miedo (hablar antes con el diseñador), decisiones con coste y progreso visible entre runs (tareas F, G y H de [ENGANCHE.md](ENGANCHE.md))

**No incluidos por el usuario (de momento):** el 2 (la run de 60 min rompe el «una más y paro»; duración provisional, «el usuario la rediseñará») y el 7 (momentos de autor, escenas escritas a mano). Se dejan aquí anotados por si se retoman.

**Antes de empezar cada tarea:** leer el GDD (si el código y el GDD discrepan, preguntar), jugar 20 minutos de una partida nueva en tiempo real y apuntar en qué minuto se pierde el interés; ese punto es el que se arregla primero.

## Mobiliario con utilidad, electricidad y megafonía (ideas del usuario, 2026-12-17) 🟡

La idea de fondo: **dar vida al mobiliario**, que sirva para algo y sea coherente con el juego. Programado y con tests; **falta jugarlo y oírlo**.

### Megafonía que te llama por tu nombre

- 🟡 **Nombre propio** (`gen/player.ts`, lista `players` de `gen/names.json`): uno por mundo según la `worldSeed`, pregrabado en los cinco idiomas. Se descubre al sacar el billete
- 🟡 **La megafonía llama a una sala del nivel** (`systems/summons.ts`, `composeSummons` en `gen/announcements.ts`, tiempos en `SUMMONS` de `core/tension.ts`): «Atención, {nombre}. Acuda al…». **No hay llamadas en la Calma** (decisión del diseñador, 2026-12-18: antes la primera caía siempre en la Calma y solo daba un aviso sin efecto): la cuenta atrás no corre hasta la fase 1, así que la primera llega 50–110 s después de que acabe (≈ a los 6–7 min) y luego cada 4–7 min. Nunca cita salas cerradas con llave ni con persiana
- 🟡 **Si acude:** si la Sombra no está, **le persigue un rato** (`ShadowSystem.hunt`, por el grafo de navegación; avanza aunque se la mire, con la mitad del daño, y abandona al agotarse el tiempo o si se le saca mucha distancia); si ya está, **aparece en la sala al salir** (`ambush`). Con animación de andar (`world/shadowFigure.ts`)
- 🟡 Dicen el nombre real la tarjeta, la linterna grabada, una nota y una foto de `gen/lore.ts`, los anuncios personales, los carteles («{nombre}, TE ESPERAN») y el equipaje olvidado del tren
- Tecla `Y` (con F1 abierto) para forzar una llamada. Tests en `tests/summons.test.ts` y en `tests/shadow.test.ts` (persecución)

### Billete para los tornos

- 🟡 **La apertura de emergencia de los tornos exige billete.** Uno por run, sin casilla de inventario; el diario guarda la entrada con el nombre. Sin él, el poste rojo lo dice y apunta una pista
- 🟡 **Máquina de billetes junto a la valla, a los dos lados de la línea de tornos** (`world/fareGates.ts`), así que se llega a una venga del tren o de la escalera. Imprime el billete si no se tiene; en la mano se ve «METRO / BILLETE SENCILLO / NOMBRE»

### Electricidad de la estación

- 🟡 **Qué estaciones están apagadas** (`gen/power.ts`): se sortea en cada run, del 15 % en el −1 al 75 % en el −5 (`POWER` en `core/tension.ts`). La del despertar nunca
- 🟡 **Sin corriente** no hay tubos, carteles retroiluminados, pantallas ni pilotos de los tornos; no abren los tornos, no funcionan las máquinas ni los puzles y el mobiliario eléctrico calla. Sí funcionan los trenes, la megafonía, los enlaces entre niveles y la salida
- 🟡 **Cuadro de arranque** (pieza `motor_starter`): se baja la palanca y vuelven las luces. El motor está en el lado por el que se llega; las estaciones con llegadas por los dos lados (o sin sala adecuada) tienen siempre corriente
- 🟡 **Pilotos de emergencia** (`world/powerLights.ts`): balizas verdes en el suelo desde cada punto de llegada hasta el motor, sin cruzar tornos, y pilotos rojos en el cuadro y en la puerta de su sala
- Medido en 1.000 mundos: nunca hace falta cruzar tornos para llegar al motor. Del andén al motor hay 84 m de mediana (p90 129, máximo 195); del banco del despertar a la máquina de billetes, 3 m (p90 9, máximo 12). `measure:runs` sigue pasando, pero su modelo no cuenta el billete ni el motor
- Tests en `tests/power.test.ts`

### Bichos

- 🟡 Ratas e insectos solo se esconden en **muebles cerrados por abajo** (papeleras, cajas, mueble de cocina, equipaje, expendedora, nevera, maquinaria, armarios, taquillas, máquina de billetes): buscan el camino por el suelo hasta la boca del mueble, entran y luego vuelven a asomar. Ya no se esfuman aunque se les tenga encima; nunca se meten bajo asientos ni bajo nada con patas

### Comer, beber y aseos

- 🟡 **Comida:** bocadillo en algunas neveras y chocolatina en algunas expendedoras. Duplica el aguante; la bebida lo triplica. No se acumulan y se pierden al cambiar de estación
- 🟡 Avisos sin cifras: «Te sientes energizado» y «Te sientes saciado»
- 🟡 **Orinar** (urinario o cabina) solo después de café o refresco; **defecar** (sentarse en la cabina y tirar de la cadena) solo después de comer

## Ambiente perturbador (petición del usuario, 2026-12-17) 🟡

El toque _creepy_ de los juegos de referencia, con el detalle que ya tiene el juego y más intenso cuanto más se baja. **Programado, con tests y mirado en capturas; falta jugarlo y oírlo.** Nada de esto aparece en la estación del despertar. Todo sale del id de la estación (fijo en cada mundo), salvo lo que hacen teles y radios, que varía por run.

- 🟡 **Imágenes** (`tools/blender/pictures.py`, `npm run art:pictures`): 8 renders de Blender degradados (grises, grano, líneas, roturas, fantasma), 160 × 120, deterministas
- 🟡 **Teles de tubo** (`world/tvs.ts`, `systems/tvs.ts`, `world/tvScreens.ts`; valores en `TVS` de `core/tension.ts`): sueltas arriba y en montones abajo. Estática, imágenes según el nivel y mensajes con tu nombre; desde el −3 todas pueden ponerse a lo mismo si las miras de cerca. Se pueden apagar, y vuelven a encenderse solas cuando dejas de mirar. Sin corriente están apagadas, salvo en el −4 y el −5. Tests en `tests/tvs.test.ts`
- 🟡 **Sangre, cuerpos y restos** (`world/remains.ts`, cuerpos y miembros en `tools/blender/corpses.py`; solo adultos): en el −1 unas gotas; cuerpos desde el −3; en el −5, varios, con esqueleto, miembros (brazo, pierna, cabeza) y sangre en la pared. Moscas sobre los cuerpos (`systems/critters.ts`). Los tendidos casi no estorban (se puede pasar por encima). Tests en `tests/remains.test.ts`
- 🟡 **Radios** (`gen/radio.ts`, `systems/radios.ts`, `world/radios.ts`; `RADIOS` en `core/tension.ts`): como mucho una por estación, más probable cuanto más abajo, lejos de las teles. Seis emisiones (buenas noches, números, parte, tu cara, el banco, se busca), pregrabadas como la megafonía, en español y con subtítulo «RADIO». Se apagan y se encienden. Tests en `tests/radios.test.ts`
- 🟡 **Carteles, fotos y cuadros** (`gen/exhibits.ts`, `world/exhibits.ts`, `world/exhibitArt.ts`): dos por nivel, como mucho uno por estación colgado en una pared libre. Se examinan en la mano, se les da la vuelta para leer el dorso y quedan en el diario. Algunos llevan tu nombre. Tests en `tests/exhibits.test.ts`

Decisiones: lo que cuelga y las emisiones van en español (los dirigidos al jugador se entienden). El GDD pone como contraejemplo el «gore gratuito» (Puppet Combo / Haunted PS1): la petición del usuario manda, pero cada cosa cuenta algo del sitio.

**Referencias** (búsqueda del 2026-12-17) y qué se ha tomado de ellas:
- _Silent Hill 2_: el miedo está en lo que no se ve; cada detalle habla del sitio o de quien juega ([Den of Geek](https://www.denofgeek.com/games/silent-hill-2-horror-masterpiece/), [Game Developer](https://gamedeveloper.com/design/visualizing-fear)). Óxido y mugre que crecen; el sonido industrial cruza lo real y lo irreal
- _Analog horror_: formatos de confianza pervertidos (avisos de emergencia, vídeos educativos, carteles oficiales), cinta y tubo degradados, caras que fallan, música amable sobre cosas horribles y ambigüedad en vez de sustos ([Backstage](https://www.backstage.com/magazine/article/analog-horror-explained-examples-78326/), [Wikipedia](https://wikipedia.com/wiki/Analog_horror))
- Low poly de terror: la abstracción juega a favor; insinuar mejor que detallar ([Fangoria](https://www.fangoria.com/?p=56265))

## Refinamiento y pulido (petición del usuario, 2026-12-17) 🟡

Repaso general de mecánicas, detalles y ambientación. **Programado y mirado en capturas; falta jugarlo y oírlo.**

**Cuerpos y miembros** («se pueden mejorar mucho»): rehechos en `tools/blender/corpses.py` — volúmenes fundidos y arrugados, manos con dedos, caras con ojos, boca y pelo, calzado y pies descalzos con etiqueta, heridas abiertas (costillas, columna, vísceras), sábana con relieve y manchas por vértice. Nuevos: cuerpo encogido, torso y cabeza cortada. Carne, ropa, hueso y sábana tienen veta (`makeMottleTexture`) en vez de color liso.

**Anuncios** (antes eran bloques de color sin letras; `world/adCopy.ts`, `world/adArt.ts`, tests en `tests/ads.test.ts`):
- Carteles de pared, carteles sobre las ventanas del vagón y carteles de las estaciones que pasan por fuera dicen lo mismo, **en el idioma del metro de cada estación**, con su dibujo. Plano de pared con título, líneas, paradas y «usted está aquí».
- Se tuercen con la profundidad: en −1/−2 venden café y viajes; en −3 buscan gente y «te vemos»; en −4/−5 hablan con quien los lee, con los retratos tachados, papel roto y chorretones. El plano va perdiendo paradas.
- Decisión: nada de «no hay salida» en los anuncios, para no dar información falsa sobre cómo se sale.
- El cartel del vagón es de 128×16 px (antes 64×16, y salía estirado al doble).

**Vagón:** las agarraderas son una cinta con anilla (antes un palo blanco) y los reposabrazos un tubo doblado (antes una tabla que se veía como un cuadrado blanco).

**Fallos corregidos:**
- La megafonía y las radios seguían sonando (con su subtítulo) al cambiar de estación, morir o despertar: `PaPlayer.stop()` y `hud.silence()`.
- Agacharse con Ctrl mientras se anda disparaba atajos del navegador: con el puntero capturado se anulan los que se pueden anular (Ctrl+W no se deja).
- La depuración (F1, con sus trampas) estaba también en la versión publicada: ahora solo en desarrollo (sin ningún parámetro que la active en la publicada; 2026-12-18).
- La ayuda de controles no nombraba Tab (inventario).

**Cambios de criterio:** el estado (llavero, inventario, linterna) ya no está fijo en pantalla: aparece 6 s cuando cambia algo (GDD, «Sin HUD permanente»; la batería avisa al 50, 25 y 10 %). Si jugando se echa de menos, es una constante (`STATUS_SECONDS`, `ui/hud.ts`).

### Revisión de mecánicas (2026-12-18) 🟡

Primera pasada, contrastando con el GDD, leyendo el código y probando en el navegador simulando entradas (sin ratón real). **Mirado:** reloj y fases, cierre de la run, morir y despertar, la Sombra, linterna, pilas y bengalas, inventario, trenes y viajes, puertas que se cierran solas, llamadas por megafonía, comida y aseos, y la entrada de ratón y teclado.

**Comprobado y correcto:** el reloj corre solo jugando (parado en pausa, en el viaje y al morir); las fases y su luz y niebla siguen la tabla del GDD reescalada a 60 min; el tono lejano del reloj suena al empezar las fases 2 a 4 (`CLOCK_TONES`); el cierre arranca a los 45 s, la run acaba a su hora y deja la nueva en el banco con inventario, pilas, puzles, llamadas y comida a cero y el reloj en marcha; morir (probado con la Sombra; el tren, solo leyendo el código) pasa por la caída, el fundido y el despertar sin dejar nada de la run anterior; el viaje no cuenta para el reloj.

**Fallos corregidos:**
- **La linterna gastaba pila con el juego en pausa** (puntero suelto: menú de pausa o pestaña sin foco), mientras el reloj y las bengalas sí se paraban: 0,8 % cada 3 s. También gastaba durante el despertar, con la luz aún apagada. Ahora solo se gasta jugando (`burning` en `main.ts`).
- **Una linterna que se apagaba por quedarse sin pila seguía apagada al poner otra** y había que acordarse de pulsar F, a oscuras. Ahora vuelve a encenderse sola (`Flashlight.recharge`); si se había apagado a mano, sigue apagada.
- **`speed = 0 / 0` con `dt` = 0** en `PlayerController.update`: dejaba el balanceo de cabeza en NaN para siempre (la fase se acumula). Una marca de `requestAnimationFrame` repetida o anterior (se contempla en el bucle) lo provocaba.
- **El tren del que se acaba de bajar se iba en tiempo real aunque se pausara**, y las barreras del paso a nivel se seguían moviendo: `trains.update` recibe `dt` 0 sin el ratón.
- **La llamada por megafonía no caducaba al irse a otra estación** (la cuenta solo corre dentro de una estación) y frenaba la siguiente llamada: ahora se cancela al cambiar de estación.
- **En la cabina del aseo, levantarse antes de los 7 s contaba igualmente como «aliviado»** al acabar el temporizador: ahora dice «Te has levantado sin terminar» y se queda con las ganas.
- **Ratón:** un solo evento no puede mover la vista más de 300 px (`MAX_MOVE`, `player/input.ts`): Chrome a veces suelta un salto enorme al capturar el puntero y la cámara daba media vuelta.
- Comentarios de `core/tension.ts` que habían quedado pegados a la tabla equivocada.

**Segunda pasada (mismo día): electricidad, tornos y billete, escondites, puzles, mapa y botín.** Probado en el navegador llamando a las interacciones reales (`__game.interaction`):
- **Tornos:** el pulsador de emergencia pasa de rojo a verde al tener el billete; sin él avisa y apunta la pista en el diario; con él abre y queda abierto toda la run. En una estación sin corriente avisa «No hay corriente» (también el cuadro eléctrico y el panel del escondite).
- **Motor:** la palanca de una estación apagada devuelve la luz, activa los tornos y queda anotada en `run.solved`; no se puede volver a usar.
- **Escondite:** el panel abre el minipuzle, cerrarlo a medias y volver a abrirlo conserva el estado.
- **Mapa:** se dibuja bien con estaciones y líneas descubiertas. **Corregido:** el trazo «?» de una bajada sin recorrer pisaba el nombre de la estación (se dibujaba después y solo tenía un sitio), y los recortes de papel bajo los rótulos eran translúcidos y dejaban ver los trazos por detrás: ahora son opacos y los interrogantes se colocan antes que los nombres.
- **Sin cambios** tras leerlos: `gen/power.ts` (el motor siempre está en el lado por el que se llega), las reglas de acceso de llaves y fusibles (`systems/access.ts`), el diario y el mapa (`systems/journal.ts`, `systems/map.ts`) y el reparto del botín (`gen/loot.ts`: 11 pilas, 3 bengalas y 5 fusibles por run, ocupan casillas del inventario de 6: con 3 fusibles quedan 3 libres).
- **Sin test directo:** `createStationInteractions` (tornos, motor, escondite, cuadro) solo se ejercita en el navegador, porque exige Rapier y el kit entero para construir una estación; si se quiere cobertura automática, habría que separar sus reglas de lo 3D.

**Decisión (reversible):** la linterna **no gasta pila en el vagón** (`Flashlight.update(…, drain)`): el viaje no cuenta para el reloj de la run y la pila era un coste escondido de esperar el tren. Para revertirlo, pasar `true` en `main.ts`.

**Anotado, sin cambiar** (valores de partida a juzgar jugando): una pila devuelve el 70 % de una batería de 6 min (≈ 4 min de luz; el GDD dice «unos 6 minutos por batería»); mirar a la Sombra de frente la hace caer en ≈ 3 s a 2 m y ≈ 9 s a 14 m; el audio ambiente sigue sonando (atenuado) con el menú de pausa abierto.

## Resumen

Desde el 2026-12-17, 🟡 quiere decir casi siempre lo mismo: está programado y con tests, pero **falta jugarlo, oírlo o probarlo en otro equipo**.

| Área | Estado |
| --- | --- |
| Proyecto y tooling | ✅ |
| Render PSX | 🟡 (afinar jugando; sin probar en un portátil modesto) |
| Jugador y entrada | 🟡 (sin probar con ratón ni mando reales) |
| Run, tiempo y tensión | 🟡 (run de 60 min, decidido por el diseñador; el ritmo sin medir con jugadores) |
| Guardado | ✅ |
| Generación procedural | ✅ (macro y micro) |
| Mundo, módulos y Blender | 🟡 (tres plantas con plano por estilo, 70 módulos y kit de 164 piezas; la arquitectura sigue siendo de cajas; falta verlo jugando) |
| Trenes | 🟡 (falta jugarlos y oírlos) |
| Puertas, llaves y progresión | ✅ (cadena jugable de punta a punta; falta pulirla) |
| Interacción, inventario y diario | 🟡 (falta jugarlo) |
| Atrezzo interactivo | 🟡 (falta jugarlo) |
| Puzles y salas de control | ✅ (falta jugarlos y afinar) |
| Anomalías y señalética | 🟡 (los tres ejemplos del GDD más pintadas y apagones; falta jugarlas) |
| Audio | 🟡 (completo, sintetizado salvo la megafonía; **sin oír**) |
| UI y menús | 🟡 (sin probar con ratón ni mando reales) |
| Narrativa | 🟡 (biblia, tres hilos y documentos; falta jugarlo y que lo lea alguien) |
| Enemigos | 🟡 (la Sombra, sin jugar; los demás, fase 2) |
| Calidad y despliegue | 🟡 (publicado en GitHub Pages con cada subida a `main`; sin probar en otros navegadores) |
| Mobiliario con utilidad, electricidad y megafonía con nombre | 🟡 (programado y con tests; falta jugarlo y oírlo) |
| Ambiente perturbador | 🟡 (programado y con tests; falta jugarlo y oírlo) |
| Traducciones | 🟡 (infraestructura, inglés EE. UU., británico y japonés hechos; falta `ru`; sin revisar por nativos ni jugar de principio a fin) |

## Proyecto y tooling

- ✅ Vite + TypeScript estricto, `three`, `@dimforge/rapier3d-compat`
- ✅ Vitest (modelos de tren, lo que se ve desde el tren, sucesos del vagón, bichos, comida, bebida y estados del mobiliario, electricidad, llamadas por megafonía, acústica, horneado de luz, mobiliario que se usa, holgura del tren, la Sombra, puertas de sala y mostradores, sonido del tren, minipuzles y escondites, ritmo de la partida, kit de piezas, ajustes y reasignación de teclas, atajos entre niveles, PRNG, tensión, guardado, reloj, red, candados y llaves, layout, geometría y física 3D de las estaciones, trenes y vagón, mezcla de audio, fusibles, botín y diario, mapa descubierto, migración del guardado, carteles y anomalías de cartel y de mundo, estilos, megafonía, puzle, reglas de acceso y un bot que juega la cadena), ESLint (prohíbe `Math.random()`), Prettier
- ✅ CI en GitHub Actions (lint, formato, typecheck, tests, build) — sin ejecutar (el usuario no quiere commits)
- ✅ `CLAUDE.md` con reglas del proyecto; `README.md` con comandos
- ✅ Scripts en `tools/`: megafonía (`audio:pa`), kit de piezas (`art:kit`), informe de ritmo (`measure:runs`) y validación de semillas (`validate:seeds`, sobre `tests/seeds.test.ts`)

## Render PSX (`src/render`)

- ✅ Render con filtrado *nearest* a 480 px de alto por defecto (decisión del diseñador, 2026-12-18; el GDD dice 240: se elige en Opciones entre 240/360/480p; ancho según la ventana, 4:3 a 21:9)
- ✅ Vertex snapping (jitter) y texturas afines, con interruptores
- ✅ Post-proceso: color de 15 bits (5 bits por canal). El dithering Bayer 4×4 sigue implementado pero **está apagado por defecto** (`defaultGraphics.dithering`, tecla `L` con F1 para probarlo): dibujaba una rejilla de puntos sobre toda la imagen que distorsionaba y desentonaba. Desviación del GDD, decidida por el diseñador
- ✅ Niebla lineal hacia negro; brillo mínimo (accesibilidad) como ajuste
- ✅ Texturas placeholder procedurales de 64×64 (`textures.ts`)
- ✅ **Corregida la deformación de texturas cerca de las paredes.** Las texturas afines usan `uv·w` y `w` como varyings; con vértices pegados a la cámara (`w` → 0, o detrás del plano de recorte) el peso se disparaba y las líneas de la textura se doblaban. Ahora `w` tiene un mínimo (`uPsxAffineMinW` = 2,5 m): por debajo de esa distancia la superficie vuelve a perspectiva correcta; a más distancia sigue el quiebro afín PSX. Además las cajas se subdividen cada 1 m (antes 1,5 m)
- ✅ **Foco de la linterna ya no se quema a bocajarro.** Con caída 1/r² (intensidad 40) a 1,5 m llegaba ~18× más luz que a 10 m y el suelo saturaba a blanco al mirar un objeto de cerca. Ahora `BEAM_INTENSITY = 5` y `BEAM_DECAY = 1` (caída lineal, diferencia ~7×) en `player/flashlight.ts`; el alcance a 10 m es parecido. Valores de partida: hay que mirarlos jugando, sobre todo en los niveles bajos
- ✅ **Centelleo de texturas al moverse** (medido con un banco en la página: se renderizan fotogramas con la cámara movida y se promedia el cambio de píxeles). Había tres causas, que juntas dan −42 % de cambio entre fotogramas al andar a 7 cm por fotograma:
  - **Reducción sin mipmaps (la mayor):** una textura de 64 px con ruido por texel, vista de lejos o en el suelo oblicuo, cambia de color en cada píxel de pantalla al moverse. Ahora `psxTexture` usa `LinearMipmapNearest` (ampliar sigue siendo nearest: píxel grueso de cerca). Ajuste `mipmaps`, tecla **N** en depuración. **Desviación del GDD** («sin mipmaps»): revertir con `mipmaps: false` en `defaultGraphics`
  - **Jitter de vértices:** la rejilla pasa de 1 píxel a medio píxel por defecto (`jitterGrid: 2`): el wobble sigue notándose pero no hace temblar los bordes
  - **Texturas afines:** `affineAmount: 0,6` (antes 1) para que sea la «deformación ligera» que pide el GDD y no un baile en el suelo cercano
  - Además el ruido por texel del suelo y del foso baja de ±26/30 a ±14/16 (menos granulado que centellea)
  - Lo medido: con movimiento de 3 mm, jitter, afín y muestreo aportan cada uno ~0,3–0,4 (sobre 255) de cambio de píxel; a la escala de caminar pesa más el muestreo. No hay z-fighting (se buscó: no hay manchas de cambio brusco en superficies planas)
- ⬜ Los valores de intensidad del jitter, de lo afín y del ruido son de partida: hay que mirarlos jugando y reducir o subir
- ✅ **Luz de los tubos horneada por vértice** (`world/lightBake.ts`, `render/bakedLight.ts`): la arquitectura y el mobiliario fijo guardan cuánto les llega de hasta 4 tubos, con las paredes y las losas tapando (antes la luz atravesaba los muros), más oclusión en esquinas y bajo los objetos. El brillo de cada tubo se aplica en cada fotograma, así que siguen parpadeando y apagándose uno a uno. Se calcula al cargar la estación: la carga tarda ≈ 1,1–1,5 s, de ellos ≈ 0,5 s de horneado (≈ 600.000 vértices). Lo que se mueve sigue con las luces de punto
- ✅ **Sombras de la linterna** (PCF, mapa de 768) y viñeta en el post-proceso; el faro del tren es ahora un foco. **Desviación del GDD** («sin sombras dinámicas costosas»): 120 fps (tope) con y sin ellas en una RTX 4080; sin probar en un portátil modesto y sin ajuste en Opciones para apagarlas
- ✅ **Aire** (`render/atmosphere.ts`): halo alrededor de cada tubo encendido y motas de polvo que se ven en el haz de la linterna
- ✅ **Decidido (desviación del GDD):** la linterna y lo que no está horneado se iluminan por fragmento, no con Gouraud: con vértices cada metro, el círculo del haz saldría a cuadros
- ✅ Ajustes de gráficos en Opciones: escala de píxel (240/360/480p), temblor de vértices, texturas deformadas, suavizado a lo lejos y tramado. `jitterGrid` y `affineAmount` siguen siendo valores internos
- ✅ Ventanas de tren: huecos de verdad en la chapa, con el túnel y las estaciones en 3D detrás (ver «Trenes»)
- ⬜ Pruebas de rendimiento en portátil modesto

## Jugador y entrada (`src/player`)

- ✅ Primera persona, FOV 72° (se abre hasta 78° con el tren a toda marcha), balanceo de cabeza (se apaga en Opciones → Accesibilidad)
- ✅ Caminar 2,2 m/s, correr 4 m/s con resistencia (6 s / 10 s de recuperación), agacharse (mantener), sin salto
- ✅ Colisiones con Rapier (controlador cinemático, autostep, snap al suelo)
- ✅ Corregido un tirón del controlador: empujar al suelo cada fotograma hacía que ~2,8 % de los fotogramas no avanzara; ahora la velocidad vertical es 0 si está en el suelo (cubierto por tests)
- ✅ `teleport()` fija también la siguiente posición cinemática; hay que llamar a `world.step()` después, antes del siguiente `update()`
- ✅ Linterna: batería de 6 min, se debilita al final, fallos a partir de tensión 0,6
- ✅ Teclado y ratón con Pointer Lock; mando con Gamepad API (movimiento, mirada, botones)
- ✅ **Agacharse:** baja la vista y la cápsula (1,1 m, con los pies quietos); si hay algo encima al soltar, se sigue agachado hasta que hay hueco. Tests en `tests/drinkAndStates.test.ts`
- ✅ Teclas reasignables en Opciones → Controles (`core/bindings.ts`), con sensibilidad del ratón e inversión del eje vertical; los textos de ayuda enseñan la tecla asignada. Los botones del mando no se reasignan
- ✅ Vaivén de cámara durante los trayectos en tren (balanceo y rebote según la velocidad y lo brusco del tramo; se aplica tras la física). El ajuste «balanceo de cabeza» ahora apaga también este vaivén y la apertura del campo de visión (antes el vaivén del tren no lo respetaba)
- ✅ **Animación de despertar** (`systems/cinematics.ts`, puro; 7,6 s): párpados que se abren a la segunda (en el shader de postproceso), el techo desde el banco, incorporarse, mirar a los lados y ponerse de pie; la linterna se enciende al final. Desde la tercera run se salta con la tecla de interactuar (aviso «Levantarse ya»). Suena al entrar desde el título y tras cada run; con `?seed` o `?station` no. Parada en pausa, sin HUD. Tests en `tests/cinematics.test.ts`
- ✅ **Reloj de pulsera** (`systems/watch.ts`, `ui/watchFace.ts`): se mira mientras se mantiene **X** (R3 en el mando). Esfera analógica de 64×64 con el cristal roto; la run empieza a la **01:00** y las agujas avanzan de 5 en 5 minutos, así que orienta sin cantar el segundo. Sin temporizador en pantalla. Tests en `tests/watch.test.ts`

## Run, tiempo y tensión (`src/core`, `src/systems`)

- ✅ Reloj de run de **60 min** (`RUN_DURATION`; el GDD dice 20; petición del usuario, a rediseñar), `runSeed = hash(worldSeed, run)`, fin de run → vuelta al banco
- ✅ **El reloj se puede parar con motivo** (`RunManager.pause('train')` / `resume`): los trayectos en tren de 20–60 s **no cuentan** para el reloj (decisión del diseñador). Hay varios motivos a la vez y se limpian al acabar la run. Lo usa el viaje en tren (`boardTrain` → `pause('train')`, `leaveTrain` → `resume`)
- ✅ Tensión `0,7·easeIn(t) + 0,3·profundidad` → luz ambiente, niebla (20 → 4 m), probabilidad de parpadeo
- ✅ Fluorescentes parpadeantes. Apagones de zona: en Deterioro muere el 30 % de los tubos y desde el Colapso el 50 %, salvo que se rearme el cuadro eléctrico de la estación
- ✅ **Fases:** Calma 0–5 min, Inquietud 5–18, Deterioro 18–40, Colapso 40–57, Fin 57–60 (`TRAINS.phaseStarts`)
- ✅ **Fases de tiempo:** la luz y la niebla siguen la tabla del GDD (100/75/45/20/5 %; 20/15/11/8/4 m), cada valor durante su fase con dos minutos de paso, y la profundidad oscurece además un poco (`PHASE_AMBIENT` en `core/tension.ts`; `ambientAt`). Antes, en el -1, no bajaba del 35 % hasta el cierre: **ahora las fases altas son bastante más oscuras**, hay que mirarlo jugando
- 🟡 Ritmo: el viaje no cuenta para el reloj, así que la duración real de una run es mayor de 60 min. Medido por simulación (abajo); falta medirlo con jugadores
- ✅ **Secuencia de cierre** (últimos 45 s del reloj, solo en estación; en el tren el reloj está parado): los tubos se apagan de lejos a cerca, la luz y la niebla se cierran, se oye un tren cada vez más cerca (retumbos, juntas que se aceleran, bocina `train-horn` y el golpe al pasar), la cámara tiembla, la linterna falla hasta morir y fundido a negro. Sin megafonía durante el cierre
  - A la tensión de la fase Fin la estación ya está muy oscura, así que el apagado de tubos se nota poco; revisar al jugarlo
- ✅ Al terminar una run se reinicia su estado: inventario, objetos recogidos, puzles y escondites (`RunManager.endRun`), y la estación inicial se recarga con las puertas cerradas, junto con jugador, linterna y fluorescentes. El llavero, el diario y el mapa se conservan
- ✅ **Puertas que se cierran solas desde Deterioro** (`systems/doorDrift.ts`, puro; `DOOR_DRIFT` en `core/tension.ts`): una puerta de sala abierta se cierra, con su golpe desde donde está, tras un rato sin mirarla (20–45 s en Deterioro, 6–16 s en Fin), solo entre 2,5 y 14 m, nunca a la vista ni con alguien en el umbral, y con 10 s de respiro entre portazos. Tests en `tests/doorDrift.test.ts`
- ✅ **Un solo tren «final» en la fase Fin** (GDD): desde el minuto 57 cada andén recibe uno y ninguno más (`TRAINS.lastTrain`; llega 10–40 s después de empezar la fase y se ha ido antes del cierre). Rótulos «ULTIMO» en los costados, interior en rojo, bocina y aviso al entrar, «Último tren» en el panel de horarios; nunca es directo. Test sobre 1.000 mundos en `tests/trains.test.ts`
- ✅ **Linterna inestable desde el Colapso** (GDD): además de fallar con tensión ≥ 0,6, en Colapso y Fin da tirones y algún corte de 0,8–1,8 s con chisporroteo, también en los niveles altos, donde la tensión no llegaba (`FLASHLIGHT` en `core/tension.ts`; `tests/flashlight.test.ts`)

## Ritmo medido (`npm run measure:runs [semillas]`)

Simulación en `tools/pacing/model.ts`, no partidas reales: usa los horarios, atajos, candados, requisitos, el puzle y las distancias andando de cada estación, escaleras incluidas. **No cuenta los tornos cerrados ni las puertas** (pulsar la apertura o abrir cuesta segundos; las cifras son de antes de cerrar todos los tornos). «Experto» = sabe dónde está todo, corre siempre que puede, sabe a dónde va cada tren y no se distrae. 100 mundos, medianas (entre paréntesis, el 90 %), medido con las estaciones de tres plantas:

| Qué | Reloj de run | Notas |
| --- | --- | --- |
| Experto, de cero a la salida, sabiendo dónde están los fusibles | 11:48 (14:52; peor 16:45) | 72 % andando, 22 % esperando |
| Lo mismo buscando los fusibles | 18:19 (28:53; peor 36:32) | cabe en 100/100 |
| Tiempo real de esa run (con vagón) | 22:27 (28:17) | ≈ 11 min van en tren, que no cuenta |
| Quien no sabe nada, cada nivel | 20–35 min de exploración (37–54; peor 63) | cabe en una run (el −4, en el 99 %) |
| Llaves: tarjeta azul / palanca / pase / tarjeta roja | 0:54 / 3:16 / 6:51 / 9:14 | experto |
| Ahorro de los atajos, con palanca / con pase / con todo | 1:15 / 2:36 / 2:38 | desde el banco, frente a bajar a pie |

- **Con la Calma de 5 min** (2026-12-19, 40 mundos) las cifras siguen en el mismo orden: experto 12:41 (90 % ≤ 16:13)
- **Con 60 min los fusibles ya no impiden terminar:** con la run de 20 min cabía en 51 de 100 mundos buscándolos; ahora en 100 de 100
- **El reloj ya no aprieta al experto** (usa un tercio): la presión la ponen la Sombra, la oscuridad y las fases. Es lo que se buscaba de momento; se rediseñará
- **«Cada paso cuesta de 1 a 3 runs a alguien nuevo» (GDD):** con 60 min cada nivel suele caber en una run; un jugador de verdad tardará más que la simulación, que no se pierde ni repite

## Guardado (`src/core/save.ts`)

- ✅ `SaveData` versionado en `localStorage`, ida y vuelta probada, migración preparada
- ✅ «Continuar» y «Nueva partida» (con semilla opcional y aviso de borrado) en el título. La partida se escribe al terminar una run y al coger llaves, notas o descubrir mapa; una run a medias no se guarda: se vuelve al banco
- ✅ Persisten las llaves, el diario y el mapa (estaciones descubiertas y conexiones recorridas); se guardan al cogerlas/leerlas/descubrirlas
- ✅ Ajustes en su propia clave de `localStorage` (`systems/settings.ts`), saneados campo a campo; empezar una partida nueva no los toca. El idioma (`Settings.language`) va aquí, no en `SaveData`.
- ✅ `SAVE_VERSION` 3 (2026-12-18): las entradas del diario pueden llevar `ref` (clave del catálogo + variables) para releerse en el idioma vigente; la migración v2→v3 no cambia nada (las antiguas conservan su texto guardado)

## Generación procedural (`src/gen`)

- ✅ Tipos del GDD (`Station`, `Edge`, `Line`, `Network`, `TrainRoute`, `RunState`, `SaveData`) y PRNG con semilla
- ✅ **Macro (una vez por partida):**
  - ✅ **Grafo de red** (`gen/network.ts`): 5 niveles, 3–6 estaciones, 2–3 líneas por nivel (≥ 3 paradas, sin líneas idénticas), 1–2 conexiones verticales por nivel. Semilla derivada por nivel. Validador `gen/validate.ts` y consultas BFS en `gen/graph.ts`. Test con 1.000 semillas. Vista en depuración (F1 → G)
  - ✅ **Candados, llaves y salida** (`gen/progression.ts`): cadena v1 como datos (`CHAIN`), candado en todas las conexiones verticales de cada paso, llave en una estación del nivel (nunca el ancla), salida en el -5. Simulador del jugador por BFS (`gen/simulate.ts`), validador (`validateProgression`) y regeneración con la semilla siguiente si fallara (`gen/world.ts`). Vista en depuración (G): cuadrado = candado, ◆ = llave, ★ = salida
  - ✅ **Layout de estaciones** (`gen/layout.ts`, `gen/modules.ts`, `gen/blueprints.ts`, `gen/geometry.ts`): rejilla de 3 m y **tres plantas** de 4,5 m (+1 vestíbulo, 0 andenes, −1 galería de instalaciones). Los conectores llevan planta, y las escaleras las unen. Cada estación sigue el plano de su estilo (ver «Estaciones por estilo»): un vestíbulo con la línea de tornos, andenes (de 1 o 2 vías), aseos y cuadro eléctrico siempre, de 2 a 4 salas públicas en el vestíbulo, 2–3 de personal junto a los andenes y 2–4 técnicas abajo, distintas en cada estación, más las salas de llave o salida y los enlaces entre niveles. Catálogo de **70 módulos**. Validador `validateLayout` (conexiones por planta y ningún módulo sobre el túnel de un andén); 1.000 semillas. Vista en depuración (V, y `,` `.` para cambiar de estación; no distingue plantas)
    - Medido en 200 mundos (4.503 estaciones): mediana de 32 módulos (16–63) y ≈ 99 × 99 m; todas tienen tornos (entonces el 41 % totalmente cerrados; hoy todos) y 354 tienen paso a nivel
  - ✅ **Objetos de estación** (`world/stationProps.ts`, puro y determinista: semilla = id de estación + celda): bancos, máquinas expendedoras y de billetes, papeleras, carteles publicitarios y planos de pared, columnas junto al borde del andén, y mobiliario por tipo de sala (puestos de aseo y lavabos, cajas y estanterías, escritorios y archivadores, maquinaria y banco de herramientas, bancos de sala de espera). Reglas: pegados a una pared, como mucho uno por celda, nunca en un hueco de puerta ni en la celda de al lado, ni cerca del punto de aparición; sin tocar salas con función ni enlaces verticales. Los objetos finos no invaden el centro de la celda (ahí va el botín). Cada objeto reserva un volumen `deco:<pieza>` (invisible) y se dibuja con su pieza del kit. Las salas tienen además su mobiliario fijo (`world/roomFurniture.ts`): cada tipo de sala se reconoce por lo que hay dentro y lleva una placa en la puerta con el nombre en el idioma de la estación. Tests: `tests/stationProps.test.ts` y el de recorrido a pie de las estaciones
  - ✅ Decoración por nivel (`LEVELS` en `world/stationProps.ts`; GDD: rellenar los puntos de interés según la paleta del nivel): papeles en el -1, obras (conos) en el -2, goteras (charcos y cubos) en el -3, bidones, ejes de vagón y manchas de aceite en el -4, cascotes y papeles en el -5. Piezas nuevas del kit; lo plano no tiene colisión y los cascotes se pisan. Vistas en el navegador; las densidades son de partida
- ✅ **Micro (por run):**
  - ✅ **Rutas de trenes** (`gen/trains.ts`, `TrainPlanner`): horario por andén según la fase, función pura del reloj; cada tren lleva 1–4 tramos de 20–60 s. Los atajos entre niveles van como capa sobre el horario (ver Trenes); con las agujas accionadas (palanca maestra del nivel), la mitad de los trenes que acaban en un intercambiador siguen un tramo más por otra línea (`TRAINS.detour`; el panel pasa a la línea nueva y un aviso lo dice; se baja en su andén y el mapa lo traza)
  - ✅ Garantía de avance (`planArrivals`): dos trenes seguidos pasan por todas las paradas de la línea, así que cualquier estación está a dos trenes como mucho (test sobre 200 mundos). El primer destino sigue saliendo de la «bolsa» (garantía de vuelta)
  - ✅ **Fusibles** (`gen/consumables.ts`): 5 por run (hacen falta 3) repartidos por celdas de pasillos, vestíbulos y salas del Nivel -3, nunca en andenes ni enlaces. Semilla de la run. Test: 200 mundos × 3 runs, todos alcanzables
  - ✅ **Botín** (`gen/loot.ts`, `planLoot`): por nivel hay 4 notas y 2 objetos de pasajero (elegidos al azar del catálogo, sin repetir en la run) y pilas (3, 3, 2, 2, 1 de −1 a −5: la linterna se vuelve un recurso escaso al bajar). Se reparten por turnos entre las estaciones del nivel, prefiriendo celdas de salas de relleno sobre pasillos y vestíbulos, y el triple en la sala donde tiene sentido (la linterna en el cuadro o el taller, el billete en la sala de espera…; `LIKELY`); nunca en andenes, enlaces ni salas con función, ni en la celda de un fusible, ni a menos de 3 m del banco. Semilla de la run: cambia en cada run. Tests: 60 mundos (reparto, ids únicos, sin celdas repetidas ni muebles pisados; verificado rompiendo la exclusión de fusibles)
  - ✅ Bengalas: una por nivel en el −3, −4 y −5 (`FLARES_PER_LEVEL` en `gen/loot.ts`, con semilla propia para no mover lo demás)
- ✅ Anomalías (0–3 por estación, ponderadas por fase): de cartel y de mundo (ver «Anomalías y señalética»)
- ✅ **Test Vitest: 1.000 semillas con salida alcanzable y sin reintentos** (requisito del GDD en cada cambio). Ampliarlo con cada regla nueva (atajos, fusibles reales)

## Mundo, módulos y Blender (`src/world`, `public/assets`)

- ✅ **Estaciones generadas construidas en 3D con cajas** (`world/stationGeometry.ts` puro, sin THREE; `stationPhysics.ts`; `stationBuilder.ts`). Suelo, paredes con aberturas en los conectores y dinteles, techos bajos (`HEIGHT`: pasillos 2,6 m, salas 2,7, vestíbulo 3,2, andenes 4,1), bóvedas y vigas según el estilo (`vaults.ts`), escaleras y escaleras mecánicas paradas entre plantas (rampas de colisión con peldaños dibujados), franja de seguridad, foso de vías y banco de despertar. Colisión con Rapier. Paleta por nivel y suelo por tipo de sala. Texturas PSX con proyección de cajas
- ✅ **Solo hay una estación cargada**: al viajar se descarga la anterior (`loadStation` en `main.ts`). Parámetros de URL `?seed=` y `?station=<id>`; en depuración, **T** viaja a la estación elegida en la vista V
- ✅ Tests de la construcción: toda unión está pasable por rayo, toda puerta sin unión queda sellada, la cápsula del jugador **sube y baja escaleras** y llega a todos los módulos, con las puertas de las salas abiertas y pasando los tornos con la apertura de emergencia (cerrados no se cruzan), la barrera del foso impide caer y al quitarla se puede entrar
- ✅ Soporte de trenes en el andén (ver Trenes): boca de túnel en la huella, túnel profundo, marcador de parada y barrera quitable del foso
- ✅ **Tornos** (`world/fareGates.ts`, `gateFlaps.ts`): línea que parte el vestíbulo de pared a pared, con caseta (y un panel macizo entre ella y la pared), valla y **todos los pasos cerrados**. Los postes rojos de **apertura de emergencia** a ambos lados los abren para toda la run; mirar un torno cerrado lo explica. Las hojas llegan hasta los armarios, sin huecos. Cuatro tipos según el estilo: trípode (UK, España), reja giratoria de altura completa (EEUU), hojas retráctiles (Japón, años 70, soviético) y cancela (refugio)
- ✅ **Paso a nivel** (`platform_twin_crossing`, `crossingArms.ts`): cruce por las vías con rampas entre los dos andenes. Cuando viene un tren se cierran dos barreras batientes con piloto rojo y un faldón de barrotes (sin hueco por debajo); **el tren mata** a quien esté en la vía, solo dentro de su túnel (`tests/stationTrains.test.ts`). No se cierra sobre alguien que ya las ocupa
- ✅ **Puertas en las salas** (petición del usuario; `world/roomDoors.ts`): cada sala tiene puerta, menos las que cierran con la persiana del escondite. De cristal en las públicas (doble en los accesos anchos), lisa o metálica de servicio en las de personal y técnicas (la de servicio, con un fijo al lado), y la puertecilla de vaivén de los mostradores. **E** las abre y las cierra (0,55 s, con su sonido); cerradas cortan el paso y no se puede usar nada a través de ellas; no se cierran con el jugador en el umbral. Empiezan cerradas y vuelven a estarlo al recargar la estación (no se guardan). El color depende del estilo. Tests en `tests/roomDoors.test.ts`
- ✅ **Detalle de las salas** (petición del usuario): reloj de pared, bandejas de cables, sumideros, alfombra aislante ante el cuadro, carteles de peligro, secamanos, percheros, bobinas y género sobre cada mostrador según lo que se atiende; filas espejadas al azar
- ✅ **Salas con uso:** el cuadro eléctrico devuelve la luz a la estación y el jefe de estación tiene el horario (dice cuánto falta para el próximo tren)
- ✅ **Túnel negro y profundo:** las 2 celdas de boca de cada vía (`ModuleDef.tunnel`) tienen paredes, suelo y techo de material `tunnel` (casi negro, sin luces) y, en lugar de una pared al fondo, el túnel sigue 42 m más (`TUNNEL_CELLS` = 14, solo visual con colisión por si alguien baja al foso) hasta perderse en la niebla. El tren aparece a 46 m, dentro de ese túnel, y sale de la oscuridad en vez de atravesar una pared. Los 42 m se reservan en el layout (`ModuleDef.reserve`) para que ningún módulo los pise
- ✅ Contrato con Blender ampliado: `ModuleDef.pit` (celdas del foso), `ModuleDef.tunnel` (boca de túnel negra) y `ModuleDef.reserve` (túnel profundo reservado) además de huella y conectores
- ✅ **Catálogo de módulos como datos** (`gen/modules.ts`): 70 entradas con huella en celdas y conectores. Es el contrato con Blender: cada `.glb` deberá respetar la huella y los conectores de su entrada. Nombres `mod_l<nivel>_<tipo>_<variante>`
- ✅ **Kit de piezas de arte** (decisión del diseñador, 2026-12-16, en lugar de modelar módulos enteros). `npm run art:kit` ejecuta `tools/blender/kit.py` con Blender sin ventana y genera `public/assets/models/kit.glb` (167 piezas: 148 de estación y 19 de la Sombra; ≈ 5 MB), que se versiona: para jugar no hace falta Blender
  - Piezas: mobiliario (banco, expendedora, billetes, papelera, cartel, plano, puesto de aseo, lavabo con espejo, cajas, estantería, escritorio, archivador, maquinaria, banco de trabajo, pedestal), 4 columnas según estilo (azulejo, hierro remachado, mármol, acero redondo), tramo de vía con traviesas y tercer carril, viga de techo, marcos de puerta de 3 y 6 m, puertas de escalera, ascensor y rampa, puertas de sala y su cerco, paneles de los ocho puzles, panel de la línea de tornos, detalles de sala y de mostrador, reja de la zona de llegada y 3 lámparas (tubo, globo, rejilla)
  - El contrato con el juego es `world/kitSpec.ts` (nombres y convención de origen). La geometría pura decide dónde va cada pieza (`StationGeometry.pieces`, `world/stationDetails.ts`); `world/kit.ts` carga el `.glb` al arrancar; `stationBuilder.ts` copia y une las mallas por material (`kitMaterials.ts`: color del estilo o textura procedural). El sombreado va horneado en el color de vértice
  - Además, sin Blender: rodapié, franja de color del estilo y cornisa en las paredes (`trims`)
  - **No cambian** huellas, conectores ni colisiones (los volúmenes que ocupan los objetos son los de antes, salvo alguna altura). El punto de «Bajar» y el piloto rojo/verde pasan del centro del módulo a las puertas
  - Corregido de paso: los muros laterales del túnel profundo compartían plano con algunas paredes de andén (rayas negras parpadeando); ahora son 4 cm más finos
  - Tests en `tests/kit.test.ts` (piezas completas, ≤ 1.500 triángulos (≤ 2.000 los cuerpos y el esqueleto, como los personajes del GDD), cada mueble cabe en su sitio, vía bajo cada parada y dentro del foso)
- ✅ **Bajadas entre niveles de verdad:** ante la escalera y la rampa el suelo está abierto (`WELL` en `world/stationGeometry.ts`, piezas `portal_stairs_deep` / `portal_ramp_deep`) y los peldaños o los carriles bajan 1,2 m hasta perderse en negro, con pasamanos y un tope invisible en el borde. El ascensor sigue igual. Si debajo hubiera sala o túnel se quedaría la bajada plana de antes (en 25 mundos de prueba no pasa). Test en `tests/wells.test.ts`; vistas en el navegador, falta jugarlas
- ✅ **Corregido (aviso del usuario): nada dentro de las escaleras.** Las rampas inclinadas no contaban como obstáculo y podían tener encima expendedoras, bancos, barriles, carteles o puntos por los que anda la Sombra. Ahora cuenta su volumen completo (`tiltedBounds` en `world/structures.ts`). Test en `tests/stairs.test.ts`
  - Comprobado en el navegador en varios estilos; **falta verlo jugando**. Por pulir: el vagón sigue hecho con cajas
- ✅ **Sin caras superpuestas ni rendijas** (petición del usuario, 2026-12-16):
  - La arquitectura de cajas solo dibuja la superficie visible (`world/boxSurface.ts`): se recorta lo tapado, de dos caras en el mismo plano queda una y los vecinos comparten vértices (`stitch`), porque donde un borde acaba a mitad de otro el temblor de vértices abre una línea de puntos. Lo cubre `tests/boxSurface.test.ts`
  - En el kit, `Piece` quita las caras coincidentes de una pieza y cierra las holguras de hasta 1 cm. Las vallas no llevan caras en los costados (se meten en garitas y marcos) y los marcos cruzados en una esquina quedan a distinta altura
  - **Al añadir piezas:** nada de detalles que sobresalgan o se separen unos milímetros; por debajo de ≈ 1 cm se ve como línea de puntos
- ✅ **Mostradores con sitio para el personal** (`SERVICE` en `world/roomFurniture.ts`): taquillas, cafetería, quiosco, objetos perdidos, policía y consigna tienen el mostrador separado de la pared y **de lado a lado de la sala**, con sillas, caja registradora y, en un extremo, una **puertecilla de vaivén** que abre hacia el personal (cerrada no hay forma de pasar detrás); la taquilla lleva ventanillas con reja y rejilla para hablar. `tests/counters.test.ts` comprueba que solo se llega al lado del personal con la puertecilla abierta
- ⏸ Módulos enteros en Blender (los del catálogo), si más adelante se quiere sustituir también la arquitectura de cajas
- ✅ **Estaciones ancla fijas** (GDD): cada nivel tiene su ancla siempre con el mismo estilo (`ANCHOR_STYLE`: España, EEUU, Londres, soviético y refugio) y un plano que no depende de la partida (`ANCHOR_LAYOUT_SEED`; solo cambia si cambian sus líneas o enlaces). Estación Central tiene además un panel de salidas colgado. **Se quitaron el reloj colgante de cuatro caras y el mosaico del suelo** (petición del usuario, 2026-12-17: sacaban del tono de terror); solo eso. Vista en el navegador
- 🟡 **Lo propio de las anclas del -2 al -5** (tabla de niveles del GDD; `world/landmarks.ts` decide dónde, `landmarkArt.ts` pinta, `landmarkMeshes.ts` construye). Solo en la ancla de cada nivel, fijo para cada estación, sin colisiones. Mirado en capturas; **falta verlo jugando y oírlo**
  - **-2, Intercambiador:** panel de pared con las líneas reales del nivel y sus paradas en orden, «aquí» en rojo, pilotos que fallan y una pintada («NINGUNA SUBE»). **Decisión a revisar:** enseña el orden que pide el puzle de secuencia del -2 (el GDD dice «en el orden del mapa de líneas»), así que lo facilita
  - **-3, Andenes Profundos:** hasta 9 goteras (gota, aro en el charco, mancha en el techo y sonido al caer, cerca) y 4 balizas rojas de emergencia
  - **-4, Cocheras:** puente grúa en la nave, sobre la vía libre, con un eje colgando de cadenas que se mece y cruje
  - **-5, Estación Abandonada:** tres mosaicos en andenes y vestíbulo (viajeros sin cara y uno que no es como ellos, la boca del túnel con ojos, la escalera que solo baja), con teselas caídas; velas encendidas al pie de uno. El mosaico de suelo de Estación Central se quitó por salirse del tono; estos van en la línea de terror
  - Las paredes elegidas quedan libres de teles, radios, restos y cuadros. Tests en `tests/landmarks.test.ts` (25 mundos)
- ⏸ Cargador de `.glb`: existe para el kit (`world/kit.ts`). Solo si se hacen módulos enteros: faltarían los *empties* → componentes (`connector`, `spawn_item`, `spawn_prop`, `light`, `hide_spot`, `door`, `train_stop`), colisión `_col`
- ✅ Paleta y materiales por nivel (frío y limpio arriba → cálido y rojizo abajo), en `world/stationPalette.ts`; los colores lisos de algunas piezas (metal, máquinas) son iguales en todos los niveles
- ✅ Los 5 niveles (Estación Central, Intercambiador, Andenes Profundos, Cocheras, Estación Abandonada): nombres, paleta, ambiente sonoro y llaves. **Cocheras:** cada estación del -4 tiene además su nave (`depot_bay`, 12 × 24 m) con dos vías a ras de suelo que se pisan y un coche aparcado, apagado y oxidado; el botín no cae debajo. La nave va junto a los andenes y, si no cabe, en la galería de instalaciones (solo donde no tiene nada encima: es más alta que ella); se coloca la última y con su propio dado, así que no cambia el resto del mundo ni los reintentos. Tests en `tests/yard.test.ts`; vista en el navegador, falta jugarla

## Trenes

- ✅ **Diseño decidido:** un trayecto dura 20–60 s dentro del vagón y **no cuenta para el reloj de la run**. El vagón es una escena aparte, no parte del layout de estaciones; solo la estación actual está construida
- ✅ **Lo que se ve por las ventanas, rehecho en 3D** (petición del usuario; `world/outside/`). Las ventanas y las puertas son **huecos reales** en la carrocería (goma, cristal con reflejo tenue y mugre) y detrás hay geometría que corre a 21 m/s, con paralaje de verdad. Sustituye a la tira plana pintada en textura
  - **Túnel por tramos** (`plan.ts`, determinista): con lámparas (salidas de emergencia, semáforos, armarios de relés, pintadas, mojones, galerías), oscuro, obras con andamio y focos, **columnas con una segunda vía** detrás, **estación clausurada** y, raro, **otro tren que cruza** con las ventanillas encendidas y su sonido (`pass-by`)
  - **Estaciones de verdad** (`station.ts`): entran en cuadro al frenar y se van al arrancar, con el azulejo, las columnas, la bóveda o el techo de su **estilo**, su **nombre real** en los rótulos (no mienten aunque el panel mienta), carteles, bancos o literas, máquinas, reloj, horario, escalera de salida y la pared del otro lado de la vía
  - **Luz** horneada por vértice (`painter.ts`), con la que sale por las ventanillas del propio tren sobre la pared del túnel; las lámparas que pasan **barren el interior** del vagón (`passLight`)
  - Sin figuras humanas fuera (petición del usuario)
  - Tests en `tests/outside.test.ts` (tramos, distancia recorrida igual a la de `Trip`, nada se mete en el volumen del tren, presupuesto de triángulos, huecos de las paredes). Mirado en el navegador en los 7 estilos; **falta verlo en movimiento jugando**
- ✅ **Soporte en el andén:** cada andén tiene túnel abierto en la vía (`trackLength`), un marcador de parada (`trainStops`: posición, dirección de llegada, lado del andén y ancho de vía) y una barrera en el foso. Los jugadores suben por las puertas, no por el foso, así que la barrera queda cerrada y sin uso
- ✅ **Horario** (`gen/trains.ts` + constantes `TRAINS` en `core/tension.ts`): primer tren a los 15–30 s; huecos entre trenes por fase (65–85 s, 90–115, 120–150, 60–180, 60–90), más largos que los del GDD para que perder un tren cueste 1–3 min de la run; llega 8 s, espera 18 s con las puertas abiertas y sale 11 s (el hueco mínimo supera siempre la visita, así que no se solapan dos trenes de una vía). Es una función pura del reloj (`trainAt`), sin estado. Semilla por andén: `subSeed(runSeed, 'trains:' + platform)`
- ✅ **Tren en el andén** (`world/trainMesh.ts`, `systems/stationTrains.ts`): convoy de **3 a 6 coches** (`TRAINS.cars`, sorteado por tren con su propia semilla `cars:<andén>:<n>` para no alterar el resto del horario), cada uno de 18 m con pasarela oscura entre coches; el primero queda junto al andén y los demás se pierden en el túnel negro con las ventanas encendidas. **Ancho de 2,4 m** (antes 3: en las vías de una celda quedan 2,7 m libres y el tren se metía en las paredes en algunos mundos); `tests/trainClearance.test.ts` comprueba en 120 mundos que el volumen que barre no toca nada. Cada tren es de un modelo (ver «Parque móvil»); cajas subdivididas para que la textura afín no baile. Puertas (verdes al abrir), faros blancos delante y luces rojas solo en el último coche, con una luz de faro compartida. Frena y sale con curva cuadrática. Subir: E en una puerta mientras espera (dos puntos de puerta por andén)
- ✅ **Vagón jugable** (`world/trainCarGeometry.ts`, `world/trainCar.ts`, `systems/trip.ts`): escena aparte, la estación se descarga al subir y el reloj se para. Viaje por tramos de 20–60 s: en marcha → frenada (3–5,5 s según el tramo) → parado con puertas abiertas (15 s, se puede bajar) → siguiente tramo. En la última parada hay que bajar. Al bajar el jugador aparece en el andén de esa estación y el reloj se reanuda; el tren que lo trajo se queda 5 s y se va
- ✅ **Interior más grande y mejor texturado:** paredes con zócalo, franja de la librea del estilo y paneles con remaches; suelo de linóleo con tacos; techo con rejillas; tapicería del color del estilo; montantes entre ventanas y barras de agarre. El convoy interior tiene **tantos coches como el tren** (3–6) unidos por pasarelas con fuelle; la puerta que separa dos coches está **cerrada**, con una ventanilla por la que se ve el siguiente (y, al fondo, la ventanilla de la puerta siguiente). **No se puede pasar:** solo el coche del jugador tiene colisión y el testero se bloquea entero (`computeCarGeometry({cars, index})`, `CarGeometry.layout`/`gangway`). Se sube por la puerta de **cualquier coche** que llegue al andén (`carDoorPoints`) y se aparece en ese coche; las puertas de los coches más atrás que quedan fuera del andén no son utilizables.
- ✅ **Puertas correderas de dos hojas** (exterior e interior): cada puerta tiene dos hojas que corren a los lados por delante de la carrocería (puerta de tapón), con el interior iluminado detrás, un carril y un piloto rojo sobre la puerta mientras se mueven. Fuera, la apertura es función pura del estado (`doorOpenness`: se abren en el primer 8 % de la espera y se cierran en el último 8 %) y solo se puede subir con ≥ 60 % de apertura; dentro se animan 0,8 s al parar y al arrancar. Cada puerta de cada coche del andén es embarcable (`carDoorPoints`)
- ✅ **Los trenes atraviesan la estación (nunca salen por donde entraron):** los andenes tienen túnel por los dos extremos (`sidePlatform` / `islandPlatform` en `gen/modules.ts`). El tren entra por el túnel de atrás desde `TRAIN_START` = 90 m (más que el andén más largo y que la niebla), frena hasta que la cabeza queda a `STOP_BEFORE_END` = 11 m del final del andén (el convoy ocupa el andén hacia atrás) y se va **hacia delante**, acelerando, hasta que la cola se pierde 42 m dentro del túnel (`trainOffset(state, progress, cars)`, offset negativo al salir). En una isla las dos vías van en sentidos contrarios; la isla tiene un cuello de 48 m para dejar sitio al túnel de entrada. `TrainStop.centre` es el centro del andén (el cartel cuelga de ahí). Coste: andenes pasantes reservan mucho sitio, y en ≈ 2 % de las semillas el layout se regenera una vez (el test de 1.000 semillas ahora exige 0 errores y menos de un 5 % de reintentos). Tests en `trainWorld.test.ts` y `station3d.test.ts`
- ✅ **Error corregido: el tren atravesaba salas.** El convoy llega a medir 114 m y cada túnel reservado mide 48 m: la cola entraba y la cabeza salía por detrás del túnel. Ahora cada `TrainStop` lleva un `corridor` (de fondo a fondo de sus dos túneles, menos `TRAIN_MARGIN` = 1,5 m) y el tren se recorta a él con dos planos de recorte (`corridorPlanes`; `renderer.localClippingEnabled`). La luz de faros tampoco sale del corredor, y las puertas de coches que quedan fuera del andén (`platformSpan`) ya no se pueden usar. Los cortes quedan a más de 30 m del andén, dentro del túnel negro y más allá de la niebla. Test en `trainWorld.test.ts` sobre 300 mundos. No se toca el sonido, que sí se sigue oyendo desde donde esté el tren
- ✅ **Error corregido: el tren reaparecía al bajar.** El reloj de la run se para durante el viaje, así que al irse el tren del jugador el horario retomaba la visita que estaba en curso en ese andén (otro tren aparecía y se iba). Ahora `trainAt(arrivals, elapsed, hideBefore)` ignora las llegadas que empezaron antes de que el tren del jugador se fuera (test en `trains.test.ts`)
- ✅ **Se puede sentar dentro del tren** (petición del usuario): dos plazas por banco del coche del jugador; moverse o agacharse levanta. Test en `tests/trainWorld.test.ts`
- ✅ **Ruido del vagón más bajo** (`CAR_MIX` en `audio/mix.ts`): retumbo, motor, traqueteo y eventos de parada/arranque/puertas a una fracción del nivel anterior. **No lo he oído**: hay que afinarlo de oído
- ✅ **Detalle de los trenes:** fuera, bajos con bogies, ejes y motores, aire acondicionado y rejillas en el techo, rótulo lateral, cabina con marco, limpiaparabrisas, faros con carcasa y enganche, y marcos de goma en las pasarelas; dentro, **asientos con cojín, respaldo contra la pared y divisores**, barras verticales junto a las puertas (con colisión), umbrales de chapa, planos de línea y publicidad sobre las ventanas, barras y asideros de techo
- ✅ **Panel de destino** (real, falso o roto con parpadeo), 2 × 0,5 m en los dos extremos, en una caja pegada al testero (petición del usuario: no puede flotar). Las barras de agarre pasaron de x = ±0,7 a ±1,15 para que no lo crucen. El rótulo de tren directo del exterior va pegado a la chapa. Probabilidad de falso/roto por fase en `TRAINS`
- ✅ **Variaciones:** vagón largo (12 %) y vagón de luz roja (por fase)
- ✅ Garantía de vuelta: un bot que solo usa trenes llega a todas las estaciones de su nivel (tests, 100 mundos)
- ✅ Depuración (F1): horarios del andén actual o estado del viaje
- ✅ **Pasan cosas dentro del tren** (petición del usuario; `systems/carEvents.ts` decide, `systems/carShow.ts` lo enseña; probabilidades por fase en `CAR_EVENTS`, `core/tension.ts`), deterministas por run y viaje: aviso de la próxima parada (la que enseña el panel: si está roto, no la dice), un aviso corriente o raro, apagón con parpadeo y golpes en el costado. **Se quitó la figura que asomaba en el vagón de al lado** (petición del usuario: quedaba fea), y con ella las siluetas de las ventanillas del tren visto desde el andén. Es solo ambiente: no hace daño. Tests en `tests/carEvents.test.ts`. **Falta jugarlo y oírlo**
- ✅ **Objetos y notas en los vagones** (`gen/wagon.ts`, `systems/carFinds.ts`): a veces (`WAGON_CHANCE` = 30 % de los trenes) alguien se ha dejado algo en un asiento del coche en el que se sube: una nota u objeto (lo más frecuente), una pila o, del -3 para abajo, muy rara vez una bengala (`WAGON_WEIGHT`). Es determinista por run y tren; nunca hay llaves ni fusibles. Los 10 textos de vagón (2 por nivel, `TRAIN_LORE` en `gen/lore.ts`) son propios y van al diario como los demás. Mientras está ahí no se puede usar ese asiento. Las pilas de vagón son un extra sobre las de las estaciones (cada tren cuesta esperarlo en el reloj de la run): valores de partida. Tests en `tests/wagon.test.ts`. Comprobado en el navegador (leer, coger pila y bengala); falta jugarlo
- ✅ **La dirección del tren se distingue de oído** (petición del usuario): los emisores del tren usan panorámica HRTF con menos reverberación, pierden volumen y agudos cuando quedan a la espalda, el retumbo lleva una banda media más localizable y los raíles «cantan» desde la boca por la que viene. **No lo he oído**
- ✅ **Anomalías con pasajeros** (`systems/carHaunts.ts`; cuándo, en `carEvents.ts`; probabilidad en `CAR_EVENTS.passenger`, una como mucho por tramo): rastros de gente que no está, sin figuras. Un **móvil** que suena en un asiento vacío (se puede contestar), una **maleta** que se acerca mientras no la miras (3 pasos como mucho), una **mano** marcada en la ventanilla que se borra sola y una **respiración** a tu espalda. Solo ambiente. Test en `tests/carEvents.test.ts`; vistas en el navegador, sin oír ni jugar
- ✅ **El sonido del tren entra y se va poco a poco** (`trainLevel`, `TRAIN_TAIL_SECONDS` en `audio/mix.ts`): se empieza a oír 18 s antes de aparecer (desde cero), crece al entrar, decae al parar y, al irse, sigue alejándose y se apaga durante 8 s más después de que el tren desaparezca; al subir o bajar del vagón también hay fundido. **No lo he oído**: comprobado por tests (`tests/trainAudio.test.ts`: continuo entre estados y desde/hasta cero)
- ✅ **Atajos entre niveles** (decisión del diseñador; `SHORTCUTS` en `gen/trains.ts`): en el andén de la **primera línea de Estación Central**, una de cada dos llegadas (la 1.ª, la 3.ª…; `TRAINS.express`) es un tren directo. Con la **palanca** (`lever_l2`) baja al ancla del -3; con el **pase** (`pass_l4`), al ancla del -4; con los dos se alternan, empezando por el -4. Es el mismo sitio al que se llega bajando a pie, así que no salta ninguna llave que no se tenga. El primero es el primer tren de la run en ese andén (antes de los 30 s)
  - Los horarios no cambian y los trenes normales se reparten los destinos en el mismo orden que sin atajos (la garantía de vuelta se mantiene, con el doble de espera en ese andén). Sin llaves no cambia nada
  - Se reconocen desde el andén por el rótulo rojo «DIRECTO -n» de los costados; el panel del vagón nunca miente ni está roto. La megafonía de «próximo tren» ya los anuncia por su destino
  - Al coger la llave se apunta solo en el diario dónde y cómo cogerlos (`systems/shortcuts.ts`), y el mapa traza el atajo en rojo discontinuo al recorrerlo
  - Tests en `tests/shortcuts.test.ts` (1.000 semillas: andén de destino válido y salida alcanzable desde él). Comprobado en el navegador simulando entradas; falta jugarlo
- ✅ **Cabina del tren de mantenimiento** (`gen/cab.ts`, `world/cabSite.ts`, `world/cabMesh.ts`): en la estación de cocheras asoma de una pared el morro de la locomotora M-4. Con la tarjeta roja (persistente) se sube y se elige destino entre las estaciones ya descubiertas del -4 y el -5 (la llegada del -5, siempre); el viaje es un coche solo, con luz roja, 35 s y sin reloj. Tests en `tests/cab.test.ts`. Probada en el navegador; falta jugarla

### Velocidad y brusquedad de los trayectos 🟡

Petición del usuario: más sensación de velocidad dentro del vagón, y trayectos unos más suaves y otros más bruscos, sin pasar del movimiento que había. Programado, con tests y mirado en capturas; **falta verlo en movimiento y oírlo jugando**. Valores de partida en `RIDE` (`core/tension.ts`).

- ✅ **Más velocidad:** el paisaje pasa de 12 a 21 m/s (unos 75 km/h); postes junto a la pasarela en los tramos de túnel con lámparas y a oscuras, que pasan a latigazos; estelas de luz tras el cristal, solo a toda marcha; el campo de visión se abre 6°; las juntas de raíl suenan más seguidas y el rodar, más agudo
- ✅ **Cada tramo sortea cómo se mueve** (`systems/ride.ts`, determinista por run, andén, llegada y tramo): suave (40 %), normal (35 %) o brusco (25 %). El más brusco posible es el vaivén de antes, y ninguno lo supera
  - Cambian el vaivén de la cámara (el suave solo se mece despacio; el brusco traquetea), lo que tarda en coger velocidad (4,5 → 2,5 s) y en frenar (5,5 → 3 s), con arranques más redondos en los suaves, y el volumen del retumbo y el traqueteo
- ✅ Las **correas del techo** se mecen: con las curvas, hacia atrás al arrancar y hacia delante al frenar
- ✅ Tests en `tests/ride.test.ts`: el tope de movimiento, el sorteo y que la estación de llegada quede en su sitio con cualquier frenada

### Parque móvil (un modelo por metro) 🟡

Petición del usuario: el tren es de una forma u otra según su metro. Programado, con tests y mirado en capturas (estudio y en el juego); **falta verlo en movimiento jugando**.

- 🟡 **Qué modelo llega:** el del metro de la estación **a la que va** (su primer tramo; `stockFor` en `world/rollingStock.ts`). Desde el andén se adivina qué clase de sitio espera sin que el tren diga adónde (GDD: «destino incierto»). El mismo tren se mantiene todo el viaje y al bajar; los trenes directos son del ancla a la que bajan y la cabina del -4, de mantenimiento
- 🟡 **Cómo es cada uno** (`ROLLING_STOCK`, el único sitio donde se decide): sección y techo, librea, chapa, ventanas, puertas, frontal con sus faros, timbre e interior

| Estilo | Evoca | Lo que lo distingue |
| --- | --- | --- |
| `us` | Nueva York, R32 | acero acanalado, puerta central, disco con el número de línea, cuatro faros |
| `uk` | Londres, 1938 | rojo de techo redondo y crema, ventanas de esquinas curvas |
| `jp` | Tokio, serie 1000 (Ginza) | amarillo, techo chocolate, un faro redondo arriba |
| `es` | Madrid, 1919 | «rojo carruaje» con filetes dorados, muchas ventanas de madera, linternón, «M-9» |
| `retro` | BART y Washington | aluminio, banda marrón y naranja, morro inclinado |
| `soviet` | Moscú, E y Ezh | dos azules, faros «de ojos», número de coche |
| `ww2` | material requisado | verde de guerra, red antiesquirlas, rejillas tras la cabina, cintas en aspa, faros tapados |
| `service` | mantenimiento | amarillo con franjas de peligro |

- ✅ La carrocería es la sección de cada modelo estirada (`world/trainShell.ts`), no una caja; las puertas siguen en el mismo sitio en todos (es lo que se juega). El frontal va pintado en textura (`render/cabFace.ts`) y en relieve solo faros y enganche. Las ventanillas de las puertas salen encendidas, como las demás
- ✅ El tren que cruza por el túnel lleva la librea del metro del que viene el jugador
- ✅ Corregido de paso: el aire acondicionado del techo sobresalía 7 cm del gálibo (`TRAIN_TOP`)
- ✅ Tests en `tests/rollingStock.test.ts`: ningún modelo se sale del volumen reservado en la vía, las ventanas no pisan las puertas, las caras miran hacia fuera y por los andenes pasan todos
- **Referencias** (búsqueda del 2026-12-17): acero acanalado del [R32](https://en.Wikipedia.com/wiki/R32_(New_York_City_Subway_car)); [material de 1938](https://en.wikipedia.org/wiki/London_Underground_1938_Stock) de Londres; [serie 1000 de la línea Ginza](https://en.wikipedia.org/wiki/Tokyo_Metro_1000_series); [coches históricos de Madrid](https://www.docutren.com/historiaferroviaria/malaga2006/pdf/IV13.pdf) («rojo carruaje»); [coche A de BART](https://bart.gov/about/history/cars) (morro inclinado); [material del metro de Moscú](https://ru.wikipedia.org/wiki/%D0%9F%D0%BE%D0%B4%D0%B2%D0%B8%D0%B6%D0%BD%D0%BE%D0%B9_%D1%81%D0%BE%D1%81%D1%82%D0%B0%D0%B2_%D0%9C%D0%BE%D1%81%D0%BA%D0%BE%D0%B2%D1%81%D0%BA%D0%BE%D0%B3%D0%BE_%D0%BC%D0%B5%D1%82%D1%80%D0%BE%D0%BF%D0%BE%D0%BB%D0%B8%D1%82%D0%B5%D0%BD%D0%B0) (dos tonos). La disposición de los frontales y varios detalles no salen de esas fuentes: son de memoria o de ambientación, y el tren de guerra es inventado en su mayor parte (en Londres siguieron siendo rojos). Sin logotipos de ningún metro

## Puertas, llaves y progresión

- ✅ Cadena v1 generada: tarjeta azul (-1) → palanca de agujas (-2, sala de control con puerta azul) → pase Línea 4 (-3, ascensor de carga con 3 fusibles) → tarjeta roja (-4, puzle del cuadro de mandos) → salida (-5)
- ✅ Puertas con tres estados: abierta, cerrada con candado o tarjeta (lámpara o lector) y **atrancada desde el otro lado** (las puertas de servicio con cerrojo, con su barra)
- ✅ **Candados jugables** (`systems/access.ts`, `systems/stationInteractions.ts`): los enlaces verticales hacia abajo muestran una lámpara (roja = cerrado, verde = abierto); con la llave del candado se baja (E) y se aparece en la zona de llegada de la estación de abajo; sin ella, aviso «Cerrado: hace falta la …». El llavero es persistente (`persistentUnlocks`, entradas `key:<id>`, guardado al coger)
- ✅ **Llaves en sus salas**: cada sala con función de juego (`ticket_office`, `control_room`, `cargo_dock`, `depot_panel`, `exit`) lleva un pedestal en una esquina con la llave flotando encima. Las llaves con requisito lo comprueban al cogerlas: palanca → tarjeta azul; pase de la Línea 4 → 3 fusibles (se gastan); tarjeta roja → puzle
- ✅ **Test con un bot** que juega la cadena con las reglas reales, girando las manivelas del puzle de verdad: 200 semillas llegan a la salida y, sin resolver el puzle, se quedan en el Nivel -4
- ✅ **Final** (petición del diseñador, 2026-12-18; `systems/ending.ts` puro, `world/exitStairs.ts` + `exitSpec.ts` la escena, `ui/credits.ts`): al abrir la salida, 32,5 s de cinemática en primera persona. Negro (1,2 s) → **escalera** de hormigón y azulejo verde (38 escalones, rellano con la puerta de la sala abierta abajo, abertura de luz fría arriba, tres tubos, barandillas, pintada «NO SUBAS» y cartel de salida) → subes 19 escalones (la mitad) con los tubos fallando uno tras otro y, desde el segundo 9,8, **otros pasos detrás de los tuyos** → te paras, te giras y ves a la Sombra abajo, a contraluz, subiendo a tirones → llega a un brazo de ti y **te atrapa con un tirón seco** (se nota, no se enseña la mano ni se mira el hombro: petición del diseñador, que lo encontró demasiado literal) → te echa hacia atrás: caes de espaldas sobre los escalones, con la figura doblándose encima (sin cortes a negro; solo un parpadeo al dar contra el escalón) → **ruedas despacio** sobre ti mismo hasta quedar boca abajo con los ojos en la luz de arriba y te **arrastra escalera abajo**: máx. 1,3 m/s (antes 3,5), giro de cámara < 2,6 rad/s (un test lo exige), golpes de escalón suaves; la luz se encoge → negro, puerta que se cierra y, debajo, un tren. **Sonido atado a la imagen** (`ENDING_CUES` en `systems/ending.ts`, con tests): el golpe y la tela del tirón caen en el fotograma en que la cámara cede, la espalda suena cuando la cámara llega abajo, cada paso cuando el pie toca (cámara en lo más bajo de la zancada), un roce por cada escalón que te pasa por debajo en el arrastre (calculado con la misma función que mueve la cámara), el corazón se acelera hasta el tirón y se corta; la figura no pone sonidos propios en el final (sus espasmos al azar desentonaban). La escena está a 3 000 m en x (las luces y la niebla de la estación no la tocan); la Sombra es la misma figura del acecho. **Créditos** (tarjetas con fundido, Intro/clic salta): «Gracias por jugar», recuento (despertares, tiempo en las vías, capturas de la Sombra, tramos recorridos, notas, estaciones), autoría y «despertarás en el banco, como la primera vez». **Al empezar los créditos se borra todo el progreso** (`writeSave(newSave(semilla nueva))`; quien cierre la pestaña no conserva nada) y «Volver al título» recarga con partida nueva. `SaveData` v4: `stats { seconds, caught }` (migración desde v3 a cero). La marca `ending:exit` desaparece. Un solo final: el GDD deja de tener la duda (ver Preguntas abiertas). Depuración (solo `npm run dev`): `__game.holdEnding(t)` congela el final en el segundo `t` para mirarlo con calma (`null` lo suelta); `?ending=ja` (o `es`, `en`, `en-gb`; `?ending=ja,18` empieza en el segundo 18) enseña el final en ese idioma sin tocar el guardado ni los ajustes, tras un clic o tecla para que suene; y `__game.beginEnding(t)` desde el segundo `t`. Vista en el navegador (escalera, la Sombra, arrastre, créditos y reinicio); **sin oír**
- ✅ **Puzle de cocheras (-4)**: ver Puzles. Con él la cadena completa se puede jugar hasta la salida
- ✅ El **puesto de mando** de la llave tiene la «puerta azul» del GDD: cerco azul y lector, se abre con la tarjeta azul (que ya se tiene para haber bajado al -2, así que es ambientación más que traba). Las demás salas de llave abren sin requisito porque el suyo va dentro (fusibles en el ascensor, puzle en las cocheras)
- ✅ **Puertas de servicio** (`world/serviceDoor.ts`): en ≈ la mitad de las estaciones, una puerta de más en la pared que más rodeo ahorra (≥ 6 celdas, 18 m) entre pasillos y salas de relleno; no cambia el layout ni hace falta para nada. Fija por mundo, de una de dos clases:
  - **De tarjeta:** rótulo «SERVICIO», lector con piloto azul (verde al abrir); se abre con la tarjeta azul, por los dos lados
  - **Atrancada:** barra en el lado más lejano a los andenes; quitarla desde allí la deja abierta para siempre (`persistentUnlocks`, `shortcut:<estación>`)
  - Al toparse con una cerrada se apunta en el diario; al coger la tarjeta azul, también para qué más sirve. Tests en `tests/serviceDoor.test.ts`. Vistas en el navegador; falta jugarlas
- ✅ **Atajos persistentes:** las puertas atrancadas (arriba), la palanca maestra de cada sala de control y los trenes directos de la palanca y el pase
- ✅ **Garantía: cada run da al menos un avance tangible** (`advanceLore`, `gen/bench.ts`): junto al banco del despertar hay siempre una nota u objeto que aún no está en el diario (de los niveles altos primero), hasta que no quede ninguno

## Interacción, inventario y diario

- ✅ **Botón de interacción** (`systems/interaction.ts`, tecla E / clic / A del mando): alcance 2,6 m, cono de 30° en torno a la mirada y línea de visión con rayo de Rapier (el pedestal no tapa su objeto). El puntero central pasa de punto a anillo (verde = se puede usar, rojo = cerrado) y debajo sale la acción («[E] Coger tarjeta azul», «× Cerrado»)
- ✅ **Pilas:** se cogen con E (ocupan casilla) y se usan con **R** (o X en el mando): devuelven 70 % de la batería (`BATTERY_RECHARGE`, ~4 min de luz); no se usa si la linterna está por encima del 95 %. La línea de estado muestra pilas y % de linterna
- ✅ **Notas y objetos de pasajero** (`gen/lore.ts`): por nivel, dos capítulos de los hilos, dos documentos de prensa o libros, dos papeles sueltos y dos objetos, además de los tablones, periódicos y libros de registro, que se leen en su mueble. El tono pasa de burocrático y limpio a antiguo y extraño al bajar. Se leen con E; **no se camina mientras se lee y el reloj no se para**, como pide el GDD. No desaparecen del mundo: se pueden releer. El título y el texto siguen al idioma elegido (hasta el 2026-12-19 se quedaban en el que había al cargar)
- ✅ **Lector** (`ui/journalPanel.ts`, reparto en `ui/documentLayout.ts`): cada documento sobre su papel (nota, oficial, carta, diario, antiguo, prensa, libro, registro, pintada, tablón, objeto), letra más grande, como mucho 15 renglones por página, lo importante en rojo y sonido de papel al pasar, al estilo de los survival horror clásicos
- ✅ **Objetos examinables** (`ui/examine.ts`): billete, bolsa, móvil y ficha se cogen en la mano y se giran con el ratón, WASD o la cruceta, a la resolución interna y con texto en la fuente de píxeles; el dorso puede esconder algo (la ficha, el código de una sala de control), que se apunta solo al verlo. Lo del mobiliario se sigue leyendo como texto
- ✅ Inventario de 6 casillas (`RunState.inventory`, se reinicia con cada run) y llavero ilimitado y persistente (`systems/inventory.ts`); línea de estado abajo a la izquierda. No pausa el reloj
- ✅ **Pantalla de inventario** (`ui/inventoryPanel.ts`, tecla **Tab** / Y del mando): las 6 casillas con icono de píxeles, el llavero, la carga de la linterna y la descripción del objeto elegido (`ITEM_INFO` en `systems/inventory.ts`). A/D eligen, **E** usa (la pila recarga la linterna) y Tab cierra. Como el diario, **no pausa el reloj** y no se camina con ella abierta; abrir una cierra la otra. La línea de estado de abajo a la izquierda sigue existiendo
- ✅ Objetos con más usos: la **manivela** acciona el panel de la sala de control del -4 (ver «Puzles y salas de control») y la **llave de taquilla**, la «llave física» del GDD (no persiste)
- ✅ **Llave de taquilla** (`gen/lockerKey.ts`): en cada run hay una taquilla cerrada, con su número en una chapa, en una estación con vestuarios, cuarto de tripulación o consigna, y la llave tirada en otra del mismo nivel (la chapa de la llave dice número y estación). Dentro, una pila y una nota sin leer. Ocupa una casilla y se gasta al abrir. Tests en `tests/lockerKey.test.ts`; vista en el navegador
- ✅ **Diario** (`systems/journal.ts`, tecla **M** o Select): guarda cada nota la primera vez que se lee y **persiste entre runs** (`SaveData.journal`, sin subir `SAVE_VERSION`: el campo ya existía). Es un índice por apartados (los tres hilos, prensa y libros, papeles sueltos, cosas, tablones y apuntes): W/S elige, E abre, A/D cambia entre notas y mapa
- ✅ **Diario: códigos y pistas automáticas** (`journal.ts`, tipos `hint` y `code`): al toparse con una sala de la llave cerrada, un paso de nivel cerrado o un panel de control que no se sabe abrir se apunta dónde está y qué pide; el código de la ficha se apunta al verlo
- ✅ **Mapa** (`systems/map.ts`, `ui/mapDrawing.ts`, sección «Mapa» del diario): una fila por nivel, trazo con temblor fijo (sale de `worldSeed`, no cambia entre aperturas) y cruz roja donde estás. Una estación aparece al llegar a ella (`SaveData.discoveredStations`) y una conexión **solo se traza al recorrerla** (`SaveData.travelledLinks`, nuevo en `SAVE_VERSION` 2 con migración desde la 1); las conexiones verticales vistas pero sin bajar salen como un trazo corto con «?». Persiste entre runs. Las posiciones salen de la red entera, así que el dibujo no se mueve al descubrir más
  - Un tramo de tren puede saltarse paradas de la línea: se marcan **todas** las aristas intermedias (`lineEdgesBetween`) y esas estaciones quedan descubiertas aunque el tren no pare en ellas
  - No he podido jugarlo con el ratón real: comprobado en el navegador simulando entradas y por tests

## Atrezzo interactivo (`world/props.ts`, `systems/propInteractions.ts`)

Petición del usuario. Casi todo es ambiente (no da llaves; a lo sumo guarda parte del botín); las reglas solo las tocan el billete, la corriente, la comida y la bebida y **no se guarda**: al recargar la estación todo vuelve a estar cerrado y parado.

- ✅ **Se abre y se cierra:** armarios, taquillas (puerta a puerta), nevera, botiquín, mueble de cocina, cabinas de aseo y cajones del escritorio y de la caja registradora. Los muebles tienen interior (baldas y cosas) y la cabina, un váter. Las puertas son piezas nuevas del kit
- ✅ **Agua y aseo:** grifos y duchas con chorro y sonido continuo (sale oxidada desde el nivel −4), urinario, cisterna y secamanos
- ✅ **Máquinas:** expendedora (cae una lata), billetes (imprime uno), cafetera, hervidor, generador, bomba, ventilador y cabrestante (arrancan y paran), válvula, consola, relés, cuadro y alta tensión (chispas), teléfono, interfono y extintor
- ✅ **Estado al azar** (petición del usuario): algunas cosas ya están encendidas o abiertas al llegar (grifos, duchas, motores, consolas, cajones, puertas de mueble, lata o billete sin recoger), con poca probabilidad cada una (`LEFT_ON`, `LEFT_OPEN` en `world/props.ts`), la misma dentro de una run
- ✅ **Bebida de máquina** (petición del usuario; no está en el GDD): beber la lata de la expendedora o el café hace aguantar corriendo **el triple**. No se acumula y se pierde al salir de la estación (también al subir al tren). El HUD lo indica. Desde el 2026-12-17 también hay comida y aseos (ver «Mobiliario con utilidad»)
- ✅ **Bichos** (petición del usuario; `systems/critters.ts`, `world/critterMesh.ts`): ratas, cucarachas y moscas en parte de las estaciones (más probables cuanto más abajo), junto a papeleras, cajas, desagües, máquinas y bancos. No se pueden atrapar: al acercarte corren a meterse en un mueble cerrado por abajo (nunca bajo asientos ni patas) y vuelven a asomar al rato. Chillidos, patitas y zumbido sintetizados. Tests en `tests/critters.test.ts`
- ✅ **Lo demás:** sentarse en los bancos (moverse o agacharse levanta), abrir el plano de la red (abre el mapa del diario), leer avisos y carteles, mirar la hora, rebuscar y examinar el género de los mostradores
- ✅ Neveras, expendedoras y relojes suenan bajito al acercarse (3 a la vez como mucho)
- ✅ Lo que sirve para jugar (llaves, pilas, notas) gana al mueble al apuntar (`AMBIENT_PENALTY`) y los muebles a menos de 1 m de un punto de servicio no se ofrecen
- ✅ 24 sonidos sueltos y 11 continuos nuevos (`audio/propSounds.ts`), sintetizados
- ✅ Tests en `tests/props.test.ts` (las puertas encajan en su mueble, todo se alcanza en 25 mundos, los sonidos continuos son válidos)
- ✅ Visto en el navegador, mueble a mueble: lavabo, cabina, taquillas, armario, nevera, expendedora, extintor, ventilador, cajones, banco, plano, cafetera, ducha, billetes, hervidor, secamanos, urinario, válvula, consola, generador, bomba, cabrestante, botiquín, cocina y caja registradora. El vapor salía como cuadrados grandes: ahora son bolas pequeñas giradas al azar que se deshacen. Falta usarlos jugando con el ratón
- ✅ **Botín guardado en muebles** (`planStashes` en `world/props.ts`): la mitad de las pilas, bengalas, notas y objetos que tendrían cerca un armario, una taquilla vacía o el congelador (a menos de 18 m, misma planta) aparecen dentro y solo se cogen con la puerta abierta. No cambia cuánto botín hay, solo dónde está; las bolsas se quedan fuera (no caben). Depende de la semilla de la run. Con la puerta cerrada no se dibuja (los papeles asomaban por fuera) y lo que se lee va reducido para que quepa

## Puzles y salas de control

- ✅ **Mecánico (-4), cuadro de mandos de cocheras** (`gen/puzzles.ts`, consola en `world/stationGeometry.ts`, lógica en `systems/stationInteractions.ts`): 4 compuertas de 5 posiciones y una manivela por compuerta; cada giro mueve **dos** compuertas (la suya y la siguiente, ±1 según el mundo), así que hay que deducir el orden probando. El panel lo muestra sin texto: una rejilla de luces (columna = compuerta, fila = posición; la fila de abajo, en azul, es la alineada) que se vuelve verde al resolverlo, y un aviso. Resuelto, las manivelas dejan de usarse y se puede coger la tarjeta roja
  - El estado inicial depende solo de `worldSeed` (el mismo en cada run): lo aprendido, la secuencia, se conserva entre runs. El estado y el «resuelto» se reinician con cada run (el estado de las puertas no persiste, GDD)
  - Garantía: el estado inicial necesita entre 5 y 8 giros (hay de 125 a 625 estados alcanzables, hasta 6–16 giros); 1.000 mundos probados con un solucionador por BFS
  - La consola va contra la pared opuesta a la puerta de la sala, mirando a ella, con cualquier giro; test en 60 mundos: se llega andando delante de cada manivela y se ven sin nada por medio
- ✅ **Minipuzles de escondite** (petición del usuario, al estilo de las tareas de *Among Us*, con temas propios del metro). Reglas puras en `gen/minigames.ts`, pantalla en `ui/minigamePanel.ts`:
  - **Cables sueltos** (unir cabos y bornes por color y forma), **Cuadro de luces** (3×3, encender las nueve), **Tuberías** (girar tramos), **Interfono** (calcar una onda), **Cerradura** (pulsar a tiempo, 3 bombines), **Botonera** (repetir secuencias de 2, 3 y 4), **Purga de válvulas** (del 1 al 10) y **Billetes perdidos** (7 billetes a su caja)
  - Ratón (puntero dibujado), WASD o cruceta para elegir; E, clic o A para pulsar; Tab, M o B para salir. **El reloj sigue corriendo** y no se camina con la pantalla abierta, como con el inventario. Al salir se conserva lo avanzado mientras no se deje la estación
- ✅ **Escondites** (`gen/caches.ts`, `world/cacheSite.ts`): uno por estación. Persiana que cierra una sala de relleno sin salida (≈ 65 % de las que tienen una) o, si no, una taquilla contra una pared libre. Sitio fijo por mundo; puzle y premio cambian cada run. **El puzle se juega en un panel en la pared junto a la persiana o la taquilla** (una pieza distinta por puzle, piloto rojo que pasa a verde); mirar la persiana o la taquilla solo dice que se abre desde él; los puzles se reparten de un saco para que no se repitan hasta salir todos
  - Premio: las notas y objetos del nivel que no han salido por el suelo y, cuando no quedan, una pila
  - **Son opcionales**: nunca guardan llaves ni fusibles (`planFuses` evita las salas cerradas). Se abren para toda la run (`run.solved`), sin cambiar `SaveData`
  - Tests: `tests/minigames.test.ts` (500 semillas por puzle, todos resolubles), `tests/caches.test.ts` (1.000 mundos) y en `station3d.test.ts` (la persiana corta el paso y abierta se llega al premio)
  - **Afinar jugando:** hay más pilas que antes (hasta una por estación, además de las del suelo), así que la linterna escasea menos; y la dificultad de cada puzle
- ✅ **Puzles de las salas de control** (`gen/controlRooms.ts`): uno distinto por nivel.
  - **-1, código:** cuatro cifras, fijas por mundo, escritas en el dorso de una ficha de mantenimiento que está en otra estación del nivel
  - **-2, secuencia:** pulsar las estaciones de una línea en su orden (se aprende viajando: el mapa del diario lo dibuja)
  - **-3, energía:** 5 circuitos y 3 fusibles; cada circuito cambia unas luces y hay que dejar las cuatro encendidas. Solución única, las mismas conexiones en cada run
  - **-4, objeto en ranura:** falta la manivela, que está en otra estación del nivel
  - **-5, observación:** un parte oficial y cuatro grabaciones; una no coincide y esa es la vía (las grabaciones se leen en el panel, sin audio propio)
- ✅ **Salas de control** (`world/controlSite.ts`, `controlPanel.ts`): una por nivel, fija por mundo, con su cuadro en una pared libre y rótulo «CONTROL». Nunca en la estación del despertar ni en la de la salida. Son **opcionales**: no guardan llaves. Abierto el panel, tres mandos:
  - **Luz** del sector (vuelven los tubos de las estaciones del nivel en esa run)
  - **Persianas** (se abren los escondites del nivel en esa run; son las «puertas remotas»)
  - **Palanca maestra**, permanente entre runs (`persistentUnlocks`, `master:<nivel>`): desde el primer andén de esa estación salen trenes directos al paso hacia abajo o a la salida del nivel. Son las «palancas de agujas»
  - Tests en `tests/controlRooms.test.ts` (puzles resolubles, panel colocado en 250 mundos, la palanca manda los trenes adonde dice)
- ✅ **Panel con mapa del sector** (`minigamePanel.ts`): las estaciones del nivel con sus líneas en color, bombilla y persiana de cada una, «estás aquí» y la flecha de la bajada. Los mandos cambian los iconos. Abrirlo además descubre las estaciones del sector en el mapa del diario

## Anomalías y señalética

- ✅ **Legibilidad de los carteles:** fuente de píxeles 5×7 propia (`world/signFont.ts`), material `legible` de `applyPsx` (sin jitter ni afín, que deformaban el cartel), textura `crisp` (nearest al ampliar, lineal al reducir, sin mipmaps), nombre al doble de tamaño y, si es largo, partido en dos líneas o en letra alta y estrecha; tamaños `SIGN_SIZE` (vestíbulo 1,14×0,57, andén 1,2×0,6, bajada 0,9×0,45, pared 0,96×0,48; achicados dos veces a petición del usuario), colgados de dos varillas, y el del andén cuelga con el borde inferior por encima del techo del tren (`signBottom` frente a `TRAIN_TOP`, con test) para que el convoy no los atraviese; 2 cm entre marco y cara (había z-fighting)
- ✅ **Diseño de los carteles según su metro** (petición del usuario; `world/signArt.ts`), inspirado en los reales sin copiar logotipos: Madrid (azulejo crema y placa azul, como los de Antonio Palacios), Londres (esmalte y banda azul con filetes rojos, **sin el círculo de TfL**, que es marca registrada), Tokio (blanco con banda de línea), Nueva York (mosaico verde con greca), años 70 (marrón con franjas), soviético (mármol granate, marco dorado y estrellas) y refugio (tablones pintados a plantilla). Envejecen con la profundidad (mugre, chorretes, óxido, desconchones)
- ✅ **Carteles en las estaciones** (`gen/signs.ts` puro, `world/signs.ts` 3D): uno en el vestíbulo (nombre, nivel, tipo de metro), uno colgado sobre cada vía (nombre, línea, destinos de los dos extremos con flecha; una línea extra en las cabeceras) y uno sobre cada enlace que baja (nivel de destino y flecha ↓). Paneles de 128×64 px visibles por las dos caras, sin iluminación propia (como un cartel retroiluminado) que se atenúan con la tensión
- ✅ **Cada metro rotula en su idioma** (petición del usuario; `gen/signLang.ts`): inglés en `us`, `uk` y `ww2`, japonés en `jp`, ruso en `soviet`, español en `es` y `retro`: nombres, destinos, nivel, línea, enlaces, lemas, directorios, «salida» y placas de puerta (estas conservan el español debajo, como antes). Para no perder la señalética como herramienta, si el nombre cambia al traducirlo el cartel lleva además, en pequeño, el del mapa y el diario (como la transcripción de Tokio o Moscú); los destinos y los directorios van solo en el idioma de la estación. **Decisión:** los mensajes anómalos al jugador («TE ESTAMOS ESPERANDO») y las pintadas siguen en español: tienen que entenderse
- ✅ **Degradación por fase** (`SIGNAGE` en `core/tension.ts`): probabilidad de cartel gastado (letras que faltan, de 0 % en Calma a 60 % en Fin) y de flechas al revés (0 → 30 %). Es **monótona**: un cartel gastado en una fase sigue gastado en las siguientes (el orden en que pierde letras es fijo por cartel). Se redibujan al cambiar de run o de fase
- ✅ **Tabla de anomalías de cartel** (`planAnomalies`): de 0 a 3 por estación con pesos por fase y tipo (letras, flecha, nombre de otra estación, nivel falso, mensaje al jugador: «TE ESTAMOS ESPERANDO»…). Cada tipo solo cae en carteles donde cabe. Antes del Deterioro solo salen las de letras y flechas; las que **mienten** (nombre, nivel, mensaje) llegan después. Se re-sortean al cambiar de fase (no son monótonas: el cartel puede cambiar delante del jugador)
- ✅ Tests: 1 cartel de vestíbulo + 1 por andén + 1 por enlace en 20 mundos; Calma intacta; determinismo; desgaste monótono; tope de 3 anomalías, carteles distintos y tipos compatibles; el promedio de anomalías sube con la fase
- ✅ **Anomalías de mundo** (`gen/worldAnomalies.ts` puro + `world/worldAnomalies.ts` 3D; tabla `WORLD_ANOMALIES` en `core/tension.ts`): 0–3 por estación según la fase (ninguna en la Calma; en Inquietud solo puertas y frases), sorteadas con `subSeed(runSeed, 'world-anomalies:<estación>:<fase>')` **al entrar en la estación** y fijas mientras el jugador está dentro (nada cambia delante de él). Los sitios los declara la geometría (`StationGeometry.spots`: paredes lisas libres, pasillos rectos de ≥ 18 m con los dos extremos abiertos, módulos con luces). Tipos:
  - **Puerta que antes no estaba:** una puerta de madera cerrada con marco, paneles y pomo en una pared lisa (con colisión; nunca en un hueco de puerta ni junto a uno, ni a menos de 5 m del banco de aparición, ni encima de un objeto)
  - **Frase en la pared:** letras rojas pintadas con la fuente de los carteles («NO MIRES ATRAS», «NO HAY SALIDA»…), más directas con la fase
  - **Apagón:** una sala o pasillo (nunca vestíbulo ni andén) con los fluorescentes apagados mientras se está en la estación (`Fluorescents.pinDead`; ni el cambio de fase los enciende)
  - **Pasillo que se repite:** en un pasillo largo, al recorrerlo en un sentido te devuelve 6 m (12 m si mide ≥ 24 m; múltiplos del paso de los fluorescentes para que las luces encajen) hacia la entrada **3 veces** (`loopMax`) y luego te deja pasar: no puede bloquear el avance. Solo actúa de entrada a salida; una placa en la pared cambia cada vuelta («PASILLO 1», «2», «3» y «0» cuando ya deja pasar). `Player.shiftBy` desplaza sin tocar la mirada
  - Tests en `tests/worldAnomalies.test.ts` (determinismo, tope de 3, ninguna en la Calma, sitios libres y separados, un bucle y un apagón como mucho, el bucle devuelve exactamente `loopMax` veces y después deja pasar, no actúa al entrar por el otro extremo)
- ✅ **Sonido de las anomalías de mundo** (`audio/synth.ts`, `AnomalyCue` y `ANOMALY_AUDIO` en `audio/mix.ts`, `AudioDirector.anomalyAudio`): se oyen antes de verse.
  - **Puerta:** `knock` (golpes de madera, dos seguidos y otro más tarde) desde la propia puerta, posicional, a partir de 12 m; la primera vez a los 0,8–2,5 s de acercarse y luego cada 25–50 s mientras sigas cerca. A menos de 2,4 m suena `handle` (alguien prueba el pomo), una vez por acercamiento
  - **Frase:** `whisper` (susurro sin palabras: soplo grave y ráfagas de aire a ritmo de sílaba) desde la pared, a partir de 7 m, cada 30–60 s
  - **Apagón:** al entrar en la zona sin luz suena `power-down` (zumbido que cae, chisporroteo y golpe sordo) y se mantiene un zumbido grave de fondo (dos senos que baten, 41/43,3 Hz) mientras estás dentro
  - **Pasillo que se repite:** `rewind` (cinta que se rebobina y golpe sordo) cada vez que te devuelve, más grave en cada vuelta
  - Medidos sin altavoces (nivel, sin NaN): picos entre 0,10 (susurro) y 0,38 (golpes), parecidos a los demás efectos. **No los he oído**: a afinar de oído. Todos entran en el catálogo de la tecla P del modo depuración
- ✅ **«Antes no estaba»:** parte de las puertas (60 %) y pintadas (40 %) no están al principio: la pared se ve lisa y aparecen cuando ya se ha pasado por delante y se está lejos (más de 15 m o en otra planta), o al volver a la estación en la misma run (`WORLD_ANOMALIES.lateChance`). Tests en `tests/worldAnomalies.test.ts`; falta jugarlo
- Del GDD están los tres ejemplos de anomalía (puerta, pasillo que se repite y cartel con otro nombre), además de pintadas y apagones; más tipos, según se vea jugando
- ✅ **Señales de pared** (`world/wallSigns.ts`): en cada planta de andenes, «salida» (en el idioma de la estación) con flecha hacia la escalera que sube al vestíbulo; en el vestíbulo de las estaciones con salas con función, un directorio de salas. Van en una pared libre (sin carteles ni placas) y sufren el mismo desgaste y las mismas anomalías que los colgados (flechas al revés, letras que faltan, mensajes)
- ✅ **Fuente de píxeles propia** (`world/glyphs.ts`, 5×7: latín con tildes, cirílico y símbolos): carteles, placas, panel del vagón y mapa del diario la pintan punto a punto; los nombres llevan ya sus tildes
- ✅ **Bengalas** (GDD; `systems/flares.ts`): se cogen como las pilas y se encienden con **Q** (LB en el mando) o desde el inventario. Caen un paso por delante, arden 60 s con siseo, chispas y luz roja, se ahogan en los últimos 10 y se pierden al salir de la estación; como mucho 2 a la vez. Es la única luz de punto que alumbra la arquitectura horneada, con sombra (se recalcula cada 0,5 s) para no atravesar paredes (`render/bakedLight.ts`). No en el tren. La Sombra las ignora. Tests en `tests/flares.test.ts`

## Estilos de estación

- ✅ **7 estilos** (`gen/styles.ts`, `StationStyle`): `us` (subway), `uk` (underground), `jp` (chikatetsu), `es` (metro español), `retro` (años 70), `soviet` y `ww2` (refugio antiaéreo). Cada uno define paleta de pared/suelo/techo, tamaño de azulejo y suciedad, color de la franja del andén y de los tubos de luz, colores del cartel, el rótulo del vestíbulo («SUBWAY», «UNDERGROUND», «REFUGIO»…), una línea extra para cabeceras («MIND THE GAP», «NO SE APOYE»…) y si numera las estaciones (`jp`: «A04»)
- ✅ **Se sortea por estación con la `worldSeed`** (macro, no cambia entre runs) y **pesa por profundidad**: arriba dominan los modernos (EEUU, UK, JP, ES) y abajo los viejos (soviético, refugio, años 70), por «cuanto más baja, más antiguas». Los pesos están en cada estilo (`weights`, por nivel) y son de partida. Se asigna en una pasada posterior (`applyStyles`) con sus sub-semillas, así que **no altera el grafo ni el layout** (el snapshot de la semilla 42 no cambia)
- ✅ **Nombres:** las estaciones no ancla toman un nombre de la reserva de su estilo con probabilidad por nivel (100 %, 85 %, 50 %, 25 %, 10 %); si no, conservan el nombre temático del nivel (Cisterna, Taller, Cripta…). Los anclas mantienen los del GDD. Los nombres son inspirados, no calcos: algunos son de estaciones reales (Canal Street, Kudanshita, Komsomolskaya…)
- ✅ **Materiales** (`world/stationPalette.ts`): la paleta del estilo vira a cálido y rojizo con la profundidad (GDD), así que una estación soviética del -2 y una del -5 se parecen pero la segunda es más oscura y rojiza
- ✅ **Decidido:** los estilos conviven en una misma red: una línea puede unir estaciones de estilos distintos y en un cartel de Japón puede aparecer un destino «Bishops Green». Se deja así (desorienta, que es lo que se busca); si no gusta, un estilo por línea es un cambio pequeño en `applyStyles`
- ✅ Cada estilo tiene además su plano, su bóveda, sus tornos y sus rótulos de sala (ver abajo)
- ✅ **Cirílico y kanji en los carteles:** el cirílico está en la fuente propia (`world/glyphs.ts`); los kanji y kana (11×11) se generan en `world/kanji.ts` desde Fusion Pixel 12 px (licencia OFL, en `public/licenses/`) con `node tools/fonts/kanji.mjs <fuente.bdf>`, solo los que usa el juego. Al añadir texto japonés hay que regenerarlo (un test de `signs.test.ts` avisa de la letra que falta)
- ✅ **Audio por estilo:** la megafonía habla en el idioma de la estación y tiene su carillón, y las puertas del tren suenan con el timbre de su modelo al abrir y al cerrar (`DOOR_CHIMES` en `audio/synth.ts`): «ding-dong» en Nueva York, pitidos en Londres, melodía de salida en Japón, zumbador en los setenta, dos notas en las soviéticas y campana de mano en el refugio. **No los he oído**

## Estaciones por estilo (`gen/blueprints.ts`)

`styles.ts` decide cómo se ve una estación; `blueprints.ts`, cómo es. Cada plano sale de la documentación del metro en que se inspira, simplificado a la rejilla de 3 m: son **evocaciones, no calcos**.

| Estilo | Referencia | Vestíbulo y andenes | Techo | Tornos | Salas propias |
| --- | --- | --- | --- | --- | --- |
| `us` | Nueva York | entreplanta sobre las vías con taquilla de fichas; laterales o isla con pasarela y pilares | vigas | reja de altura completa | quiosco, policía, despacho |
| `uk` | Metro profundo de Londres | un tubo por andén unidos por pasos transversales; escalera estrecha y maquinaria de ascensor | bóveda de cañón | trípode | consigna, objetos perdidos |
| `jp` | Línea Ginza (1927) | muy somera: andenes enfrentados con paso a nivel o pasarela, oficina junto a los tornos | plano y bajo | hojas retráctiles | taquillas, enfermería |
| `es` | Madrid 1919 / Chamberí | vestíbulo pequeño, andenes estrechos bajo una bóveda; pasarela, paso inferior o paso a nivel | bóveda | trípode | jefe de estación, quiosco, policía |
| `retro` | Washington (Harry Weese) y BART | entreplanta flotando sobre la isla | casetones | hojas retráctiles | puesto de mando, comunicaciones |
| `soviet` | Metro de Moscú, tipo pilonos | nave central y dos andenes laterales entre pilonos | bóveda | hojas retráctiles | militsiya, defensa civil, consigna |
| `ww2` | Refugios profundos de Londres | dos tubos (o andenes con paso a nivel) con literas triples | bóveda | cancela | dormitorio, cantina, botiquín, vigilante |

- Las salas técnicas (cuadro, subestación, baterías, ventilación, bombas, grupo electrógeno, maquinaria, taller) están en la planta −1; no todos los estilos tienen todas
- **Claustrofobia:** techos bajos, escaleras de 1,6 m de ancho útil y salas de 2×2 a 3×3 celdas
- Fuentes consultadas: [BART, criterios de arquitectura](https://www.bart.gov/sites/default/files/docs/Criteria%20-%20Architecture%20-%20Passenger%20Stations.pdf) · [TfL S1371, planificación de estaciones](https://foi.tfl.gov.uk/FOI-2517-1617/S1371-Station%20Planning_Redacted.pdf) · [London Underground infrastructure](https://en.wikipedia.org/wiki/London_Underground_infrastructure) · [Aldwych](https://en.wikipedia.org/wiki/Aldwych_tube_station) · [refugios profundos](https://www.subbrit.org.uk/features/deep-level-shelters-in-london/) y [Clapham South](https://www.subbrit.org.uk/sites/clapham-south-deep-shelter/) · [diseño de estaciones de Nueva York, 1920](https://nycsubway.org/wiki/Rapid_Transit_Station_Design_(1920)) · [tipos de estación soviéticos](https://subway-spb.ru/en/types) · [Inarichō (Ginza)](https://en.wikipedia.org/wiki/Inarich%C5%8D_Station) · [metro de Washington](https://ggwash.org/view/2670/metro-motifs-part-1-underground-stations) · [Chamberí](https://es.wikipedia.org/wiki/Estaci%C3%B3n_de_Chamber%C3%AD) · [TFG sobre el metro de Madrid](https://oa.upm.es/90191/1/TFG_Jul25_Ibarreta_Gallego_Paula.pdf)
- ✅ La vista de depuración (V) dibuja un panel por planta (galería, andenes, vestíbulo)
- ⬜ Falta jugarlo: comprobado con tests y mirando capturas en el navegador (andenes, tornos, salas, escalera y paso a nivel)

## Audio (`src/audio`)

Todo el sonido se **sintetiza con Web Audio**: aún no hay ficheros de audio. No lo he podido oír; lo he medido (nivel, duración, sin NaN) renderizándolo fuera de línea, y su mezcla es de partida: **hay que afinarla de oído** y sustituir las recetas por efectos propios cuando existan.

- ✅ **Paleta oscura y grave** (referencia Silent Hill / Yamaoka): golpes sordos, metal, zumbidos bajos; nada de pitidos agudos ni «blips». Los avisos de puerta son notas graves y zumbidos secos. Un paso bajo a 7 kHz y un compresor en la salida
- ✅ **Motor** (`engine.ts`): contexto a 22,05 kHz (fidelidad PSX), buses de efectos, ambiente y música, oyente ligado a la cámara, emisores posicionales (`PannerNode`), reverb según la sala (abajo) que se funde al cambiar de zona. Espera al primer clic o tecla (política de autoplay) y, sin Web Audio, calla sin fallar. Con el puntero suelto el sonido baja al 25 %
- ✅ **Acústica de la estación** (petición del usuario; `audio/acoustics.ts` sobre `world/acousticMap.ts`, probada en Node en `tests/acoustics.test.ts`): a la vista, el sonido pierde volumen y agudos con la distancia; tras una pared **rodea** por las puertas, pasillos y escaleras (llega desde la última esquina, más débil y apagado) y algo la atraviesa, muy sordo; las puertas cerradas dejan pasar poco y solo graves; lo que suena en un túnel sale por su boca
- ✅ **Corregido: una puerta cerrada sonaba a ratos como abierta al moverse** junto a ella. Las puertas se cuentan ahora a lo largo del camino por el que llega el sonido (no con rayos entre esquinas) y los rayos laterales no pueden partir de dentro de una pared. `tests/acoustics.test.ts` recorre más de 10.000 posiciones
- ✅ **Rebotes** (`audio/room.ts`): un eco por cada pared, techo y suelo a su distancia real y 6 colas de reverberación (0,4–3,3 s) según el tamaño de la sala
- 🟡 Medido sin altavoces (una ráfaga cercana da 0,22 de RMS; tras una pared queda por debajo del ambiente; la cola decae y no realimenta). **No se ha oído**
- ✅ **Capas ambientales por nivel** (`ambience.ts`, `mix.ts`): zumbido eléctrico (−1), eco de pasillos con golpes lejanos (−2), agua y goteo (−3), metal que cruje (−4), viento con casi todo en silencio (−5). La capa del nivel anterior queda de fondo. Suben con la tensión. Dentro del vagón el ambiente llega apagado
- ✅ **Pasos según lo que se pisa** (`audio/footsteps.ts`, `world/surface.ts`): baldosa, hormigón, metal, madera, mojado, grava (la vía), linóleo (vagón) y goma (alfombra aislante), cada uno con un solo golpe por paso (talón y puntera por separado sonaban dobles; corregido a petición del usuario); la zancada va con el vaivén de la cámara y al caminar son más lentos (`STRIDE` en `audio/mix.ts`)
- ✅ **El metro se oye llegar, frenar, parar y salir** (`director.ts`), con alcance largo (se oye desde el fondo del túnel) y sin cortes: el volumen sube desde cero y se apaga poco a poco (ver «Trenes»)
  - **Aproximación** (18 s antes de aparecer): retumbo sordo desde la boca del túnel que crece y se abre, con juntas lejanas
  - **Entrada:** rugido que se abre al acercarse, gemido de motor que baja, juntas más espaciadas y chirrido grave de frenos
  - **Parada:** tirón de los enganches, golpe grave, aire de frenos, siseo de puertas y aviso grave
  - **Espera:** compresor en marcha y aire que se escapa cada 5–10 s
  - **Salida:** zumbidos de aviso de cierre, puertas, aire de frenos, gemido de motor que sube y juntas cada vez más rápidas
- ✅ **Vagón:** rodadura y gemido de motor según la velocidad y lo brusco del tramo, traqueteo de juntas, y en cada parada la misma secuencia (chirrido, golpe, aire, puertas, aviso; al salir, zumbidos de cierre y aire)
- ✅ **Interacciones:** coger llaves/fusibles/pilas, papel al coger notas (roce suave, nuevo sonido `paper`), manivela, palanca (sonido mecánico largo), bajar por escalera, negativa si está cerrado; linterna
- ✅ **Fluorescente más cercano:** el zumbido típico de 100 Hz con dos armónicos, muy leve y posicional; calla cuando el tubo parpadea o está muerto
- ✅ **Reloj:** un tono lejano al empezar Inquietud, Deterioro y Colapso (min 8, 18 y 40), cada vez más grave. **Drones** industriales al entrar en las fases 3, 4 y 5 (no hay música continua). Tren lejano aleatorio, más frecuente con más tensión
- ✅ Ajustes (`engine.settings`): volumen general, zumbido de fondo y tren lejano en Opciones → Audio (el GDD los pide como accesibilidad); `M` silencia en depuración
- ✅ Depuración: **O** fuerza un anuncio de megafonía, `M` silencia y `P` reproduce el siguiente sonido del catálogo (69), para oír cada receta
- ✅ **Megafonía temática por estación** (`gen/announcements.ts`, `systems/announcer.ts`, `audio/pa.ts`, `audio/synth.ts: paChime`; ver «Megafonía»)
- ✅ **Sonido de la Sombra: solo mientras la miras** (petición del usuario, como en *Slender*: que encontrársela sea el susto). Sin mirarla no hace ningún ruido, ni al aparecer, ni al moverse, ni al irse
  - **Al encontrarla** (la primera vez y cada vez que la vuelves a ver después de haberse movido): un golpe disonante que sube, más fuerte cuanto más cerca; a menos de ~4,8 m, además un sobresalto seco (`shadow-scare`) y un estallido de estática en pantalla (`SCARE_CLOSENESS`, `closenessOf` en `mix.ts`)
  - **Mientras la miras**, desde donde está y al compás de la animación (`ShadowFigure.update` avisa de cada gesto y `SHADOW_CUE_SOUNDS` dice qué suena): respiración de altavoz roto, cuello que cruje, dedos, dientes, abrigo, mandíbula. Además latido y estática
  - **Al cogerte** (la veas venir o no): rugido de estática, embestida y caída
- ✅ **Minipuzles:** cada uno suena a lo suyo (chispa, interruptor, tubería, dial de radio, bombín, notas graves de la botonera —también al enseñar la secuencia—, válvula, billete); fallar niega y resolver suelta el pestillo
- ✅ **Persiana, taquilla, tornos y puertas:** se oyen abrirse (y las puertas cerrarse) desde donde están
- ✅ Audio de las anomalías de mundo (ver «Anomalías y señalética»)
- ✅ **Decidido (desviación del GDD):** se quedan sintetizados en el navegador (desviación del GDD, que pide `.ogg` y `.m4a` a 22 kHz): no hay grabaciones que meter y generar ficheros desde la misma síntesis no mejoraría nada y pesaría. Solo la megafonía va en ficheros. Si se consiguen grabaciones, entran en `public/assets/audio` sustituyendo recetas una a una (`SOUND_NAMES` es el catálogo)
- ✅ **Pasos a lo lejos:** desde la fase 1, cada 1–2 min, alguien anda (o corre, con la tensión alta) al fondo, desde un rumbo cualquiera y muy apagado (`farSteps` en `audio/director.ts`)
- ✅ **Fuentes posicionales más allá del fluorescente** (`audio/machines.ts`): la expendedora, la nevera, el transformador, los relés, el ventilador y las baterías zumban cada uno a lo suyo desde donde están (se oye el más cercano de la planta; sin luz, ninguno), y las bombillas apenas zumban frente a los tubos
- ✅ Menús con sonido de cursor (reutiliza el chasquido de la linterna)

## Megafonía

- ✅ **Se oye desde el principio:** antes la Calma (entonces los 5 primeros minutos) no tenía megafonía y la voz no se oía hasta pasar la fase 1, así que parecía que no existía. Ahora la Calma tiene anuncios corrientes (servicio y próximo tren, sin mentiras ni subtítulo dañado) cada 40–70 s, el primero a los 40–70 s de empezar a jugar. Solo suena con el ratón capturado y con el audio desbloqueado (primer clic o tecla); el viaje en tren no cuenta (reloj parado). `O` (con F1) sigue forzando uno

- ✅ **Voces neuronales en el idioma original, pregrabadas y distorsionadas en el juego.** El navegador no deja pasar `speechSynthesis` por Web Audio, así que los clips se generan antes (`npm run audio:pa` → `tools/gen-announcements.mjs` + `tools/pa-tts.py` + `ffmpeg`, mp3 mono 16 kHz) en `public/assets/audio/pa/` (622 clips, ≈ 4 MB, con `manifest.json`). La primera vez, `npm run setup:tts` prepara `tools/.tts-venv` (Python 3.12, ≈ 600 MB, fuera del repositorio). Las voces corren en la máquina: no se envía texto a ningún servicio
  - **Kokoro-82M** (Apache 2.0): inglés americano (EEUU), británico (UK y refugio de la guerra), español (España 70 y retro) y japonés. **Piper `ru_RU-dmitri-medium`** (datos CC0): ruso. `piper-tts` es GPL-3.0 y solo se usa para generar los clips; no forma parte del juego
  - Cada idioma tiene voz principal y segunda (algunos raros y las pistas); la que se dirige al jugador es otra, más grave. Los textos van en su escritura (kana/kanji, cirílico) y los nombres de estación llevan su lectura japonesa y rusa (`gen/nameReadings.json`); los carteles japoneses y rusos usan esos mismos nombres (ver «Estaciones por estilo»)
- ✅ **Temática por estilo de estación** (`announcementTexts.json`): cada estilo habla en su idioma con frases propias (8 de servicio, 10 raras, 2 de tren y 2 de pista) y 24 para dirigirse al jugador. El subtítulo de la parte baja del HUD trae la frase en su escritura y, debajo, su traducción. No se repite ninguna de las últimas 14 dichas
- ✅ **Cinco tipos** con pesos por fase (`ANNOUNCE` en `core/tension.ts`): aviso de servicio, próximo tren (el destino es **el real** del horario de la run: una pista), aviso al personal (pista sobre la llave del paso al nivel siguiente), anuncio raro y anuncio dirigido al jugador, siempre **en español** («Viajero, se le espera en el andén»). Los **raros** ganan intensidad con la fase («Este tren no se detiene en ningún sitio» → «¿Queda algún viajero con vida?») y algunos llevan efecto: voz arrastrada, eco o disco rayado. Suenan poco ya en la Calma; al jugador se le habla desde el Deterioro. Desde la fase 2 pueden **mentir** (otro destino, otra llave), 5 % → 60 %
- ✅ **Distorsión por idioma** (`audio/pa.ts`): cada estilo tiene su cadena (banda de altavoz, saturación, bitcrush, trémolo, oscilación de cinta, crepitar, velocidad/tono) y su **carillón** (campana en UK, melodía en JP, sirena en el refugio, acordes graves en el soviético…). Cada fase ensucia más (menos niveles, más cortes de línea, más grave); los anuncios al jugador van más lentos y graves. Se oye desde el tubo más cercano al jugador, con reverb de sala; el subtítulo también pierde letras
- ✅ Se anuncia solo dentro de una estación, con el jugador al mando y sin otro anuncio sonando; en depuración, **O** fuerza uno. Si faltan los clips suena un murmullo y el subtítulo sigue saliendo
- ✅ Tests: el manifiesto cubre todos los clips posibles (también cada nombre de estación en cada idioma: **si cambias un texto o un nombre, hay que ejecutar `npm run audio:pa`** o falla), determinismo, idioma por estilo, pesos por fase, mentiras, intervalos, destino del tren
- 🟡 **No lo he oído, solo medido** (duraciones y niveles coherentes en los 622 clips): a afinar de oído la entonación, las lecturas japonesas y rusas de los nombres, los efectos y el volumen frente a los trenes. Las traducciones al japonés y al ruso son mías: conviene que las repase alguien que hable esos idiomas
- ✅ **Megafonía de vagón** (`composeCarAnnouncement`, bloque `car` de `announcementTexts.json`): próxima parada, 3 avisos corrientes y 4 raros en los cinco idiomas, con sus clips (660 en total). Traducciones al japonés y al ruso mías, sin revisar
- ✅ **Anuncios que mencionan al jugador** (`PlayerFact` en `gen/announcements.ts`, bloque `personal`): lo que lleva encima (linterna baja, pilas, fusibles, bengala), lo que ha hecho (llaves, objetos) y el título de la última nota leída. Sustituyen al 60 % de los avisos dirigidos al jugador; en español, con clips pregrabados (729 en total). **No oídos**
- 🟡 **Las radios** usan las mismas voces (ver «Ambiente perturbador»): 967 clips en total con los de la megafonía de nombres y salas
- ✅ Clips en mp3 en lugar de ogg + m4a (vale en todos los navegadores; ver desviaciones)

## Traducciones: infraestructura (`src/i18n`) ✅

Tarea 0 de [TRADUCCIONES.md](TRADUCCIONES.md), hecha el 2026-12-18. El juego en español queda igual (mismos textos y tests); no se traduce nada.

- **Catálogo** (`src/i18n/es/*.ts`, un fichero por zona, reunidos en `es/index.ts`): claves planas con puntos. Una entrada es una cadena, un plural (`{ one, other… }`, por `count` con `Intl.PluralRules`) o una **lista** (variantes que la generación elige por índice: misma longitud en todos los idiomas). `{variable}` en el texto. `src/i18n/catalogs.ts` fija el tipo `Catalog` (las claves de `es`) y registra los idiomas: **un idioma que no tenga las mismas claves no compila**.
- **API** (`src/i18n/index.ts`): `t(clave, params)`, `td(clave)` para claves armadas al vuelo, `tList`, `resolve(ref, sufijo)`, `stationName(nombre)`, `getLang/setLang/onLangChange`, `AVAILABLE_LANGS`, `detectLang`.
- **Idioma:** `Settings.language`, por defecto el del navegador (`detectLang`); selector en Opciones; `applySettings()` llama a `setLang`.
- **Generación:** no cambia con el idioma. Las listas se eligen con los mismos sorteos que antes; el texto se resuelve al mostrarlo. El diario guarda un `MsgRef` (clave + variables, también anidadas) y los nombres de estación se guardan tal como los genera `gen/` (español) y se traducen al mostrar (`name.<nombre>`, las 86 entradas de `names.json`). Un test (`tests/i18n.test.ts`) comprueba con un idioma de pega que las anomalías salen iguales.
- **Texto dibujado** (`world/drawnText.ts`): `drawnLang()`, `drawnKey()` (la clave de caché lleva el idioma), `secondLine()` (no repite el texto si ya está en el idioma del jugador) y `roomName()`. Placas de puerta: el idioma del metro arriba y el del jugador abajo; cartel de estación, pintadas y mensajes anómalos, en el idioma del jugador. Los textos de `makeArtAtlas` y del panel del Intercambiador salen del catálogo (`art.*`, `landmark.*`).
- **Megafonía:** el JSON admite, junto a `es`, un campo por idioma (`en`, `en-gb`, `ja`, `ru`) en cada frase; es el subtítulo del jugador (si falta, `es`). `Announcement.es` ahora es `translation` y vale `''` si la estación habla ya el idioma del jugador. Las frases dirigidas al jugador (`address`, `personal`, `readNote`+`readNoteTr`) se dicen en su idioma cuando el JSON las trae todas (`addressLang`), si no en español; las radios (`radio.<id>`, catálogo) y los títulos de las notas, en el de cada idioma con catálogo: **al añadir un idioma, `npm run audio:pa`**.
- **Lo que se queda como está a propósito:** señalética de cada metro en su idioma (`gen/signLang.ts`, `blueprints.ts`, `adCopy`, rótulos de los costados de los trenes, `modules.ts`), textos de depuración (F1, `?seed=`, errores de validación) y `index.html` (antes de que cargue el JS).
- **Cambio de idioma en marcha:** lo que se lee desde el catálogo (menús, HUD, diario, avisos) cambia al momento; lo que ya está horneado en una estación (carteles, pintadas, placas) cambia al entrar en la siguiente.
- **Inglés (EE. UU.)** (tarea 1, 2026-12-18): `src/i18n/en/`, glosario y decisiones en [TRADUCCIONES.md](TRADUCCIONES.md). Con él, los rótulos rojos de los trenes (`DIRECTO -n`, `ULTIMO`) pasan al catálogo (`train.express`, `train.last`), el título y el `lang` de la página siguen al idioma, y la megafonía compone con el idioma del jugador (`composeAnnouncement({…, lang})`): subtítulos `en` en el JSON, lo dirigido al jugador y las radios en inglés (161 clips, voz `am_onyx`). Lo que el sorteo gasta del `Random` es idéntico en todos los idiomas (`garbleLike`; tests en `announcements.test.ts`). Los nombres genéricos de estación se siguen pronunciando en español en los anuncios en inglés, a propósito (decisión del diseñador: suena como si al locutor le costase).
- **Inglés británico** (tarea 2, 2026-12-18): `src/i18n/en-gb.ts` hereda `en` y sobrescribe 37 claves (ortografía y léxico); 10 subtítulos propios en el JSON y 161 clips `en-gb` (lo dirigido al jugador con la voz `bm_lewis`). Detalle en [TRADUCCIONES.md](TRADUCCIONES.md).
- **Japonés** (tarea 3, 2026-12-18): `src/i18n/ja/`, glosario y decisiones en [TRADUCCIONES.md](TRADUCCIONES.md). El interfaz dibuja los kana y kanji con la fuente de píxeles (`ui/pixelFont.ts` incluye `world/kanji.ts`, 881 caracteres), `wrap` parte el japonés entre letras, la megafonía lleva subtítulos y frases al jugador en japonés (154 clips, voz `jm_kumo` para lo dirigido al jugador) y `minigame.clear` sustituye al «BORRAR» que estaba suelto en `ui/minigamePanel.ts`. **Sin oír ni jugar con el ratón**: revisado en capturas (menú, HUD, diario, carteles de una estación `us` y `jp`).
- **Errata corregida:** «la pase de la Línea 4» → «el pase de la Línea 4» (los nombres de llave llevan su artículo: `key.<id>.the`).

## UI y menús (`src/ui`)

- ✅ Overlay de depuración (F1): semilla, tensión, reloj, FPS; reloj ±30 s, **viaje directo a un nivel con `1`–`5`** (petición del usuario: repetir la tecla recorre las estaciones de ese nivel, también desde el tren; `0` vuelve al banco; el panel lista las estaciones de cada nivel y lo que hay en la actual: teles, radio, cartel o cuadro, cuerpos, sin luz), interruptores gráficos, `M` silenciar, `P` probar sonidos
- ✅ HUD mínimo (`ui/hud.ts`): puntero, texto de acción, avisos, llavero/inventario y pantalla final provisional. Con la fuente de píxeles propia
- ✅ Vista del grafo de red (G dentro de F1) y del layout de cada estación (V, `,` y `.`)
- ✅ Saltar de estación en depuración (T, tras elegirla en la vista V) y **U** da todas las llaves
- ✅ Depuración ampliada: con F1 salen los horarios del andén y el estado del viaje
- ✅ Cruceta del mando = W/A/S/D en menús (movimiento incluido)
- ✅ **Menús** (`ui/menu.ts` genérico, `ui/gameMenus.ts` las pantallas): título (Continuar, Nueva partida, Opciones, Créditos), pausa al soltar el ratón (Seguir, Opciones, Salir al título), créditos y pantalla final. Ratón, teclado y mando (cruceta, A, B)
  - `?seed=` y `?station=` entran sin título
  - El navegador tarda ~1 s en dejar recapturar el ratón tras Esc; si se pulsa antes, sale un aviso
  - Con el mando se navega, pero para capturar el ratón hace falta un clic o Intro (límite del navegador)
  - Mientras se juega, cerrar o recargar la pestaña pide confirmación (Ctrl+W está al agacharse y avanzar)
  - Probado en el navegador con teclado, clics y la captura del ratón simulada; faltan el ratón real, el mando y la pantalla final
- ✅ Start en el mando abre la pausa (suelta el ratón)
- ✅ Menús, diario (con mapa), panel de lectura, inventario, puzles y HUD usan la fuente de píxeles como TrueType construida al arrancar (`ui/pixelFont.ts`, `tests/pixelFont.test.ts` comprueba que hay letra para todo texto del juego salvo japonés, chino y coreano, que usan la del sistema)
- ✅ **Interfaz a la resolución interna** (GDD): cada píxel de la letra mide lo que un píxel del render (`--px`), y cambia con la escala de Opciones y el tamaño de la ventana

## Narrativa

- ✅ Biblia narrativa en [NARRATIVA.md](NARRATIVA.md): premisa, pregunta y promesa, cronología, tres hilos por nivel, lo que nunca se dice y reglas de escritura. Todo texto nuevo debe salir de ahí
- ✅ Megafonía: pistas, mentiras, mensajes raros y, desde el Deterioro, frases dirigidas al jugador en español (ver «Megafonía»)
- ✅ **Cambios en el banco entre runs** (`gen/bench.ts`, `world/benchThings.ts`): marcas de tiza en la pared, una por run (hasta 90), y cosas que van apareciendo: un vaso (run 2), notas (3, 6, 9 y 12), un guante (4) y monedas (8). Tests en `tests/bench.test.ts`
- ✅ **Variaciones del despertar** (`wakeVariant` en `systems/cinematics.ts`): según la run cambian el lado al que se mira primero, un sonido a mitad y una frase. El Nivel -1 en sí solo cambia por trenes, botín, anomalías y lo del banco

## Enemigos

- ✅ **La Sombra** (idea del usuario, 2026-12-16, al estilo de *Slender*): figura humanoide, sin rostro, demasiado alta. Reglas en `systems/shadow.ts` (sin gráficos), valores en `SHADOW` (`core/tension.ts`)
  - **Diseño definitivo, «el Rezagado»** (hoja en `docs/sombra.png`): un viajero que el metro recogió hace mucho. Abrigo largo de cuello alto con el bajo hecho jirones, brazos hasta más abajo de las rodillas, dedos larguísimos, cabeza ladeada con estática donde iría la cara, mechones, columna que asoma y, en la muñeca, el asidero de un vagón. Referencias del GDD: Silent Hill, Clock Tower, Koudelka, Exit 8 y Haunted PS1
  - **Modelo** 3D low-poly (≈ 1.900 triángulos) hecho en Blender (`tools/blender/kit.py`, piezas `shadow_*`), con un tono distinto en cada faceta horneado en el color de vértice. Esqueleto rígido de datos en `world/shadowSpec.ts` (columna, mandíbula, codos, muñecas y cada dedo en dos falanges); se dibuja en tres mallas
  - **Animación** (`world/shadowFigure.ts`), a 15 poses por segundo para que se mueva a tirones: sola respira, cambia el peso de pierna, mueve los dedos uno tras otro y tiene espasmos; mirada se queda quieta, solo la cabeza te sigue y se le abre la boca; de cerca dobla las rodillas y levanta las manos; al cogerte se te echa encima con la mandíbula desencajada. El pelo, el asidero y los jirones cuelgan y se mecen
  - **Cuándo:** desde Deterioro (minuto 18); en los niveles −3 a −5 desde Inquietud (minuto 5). Nunca en el tren ni recién llegado a una estación (≥ 12 s). Aparece y se mueve en la planta del jugador; si este cambia de planta, desaparece
  - **Esperar la atrae** (para que perder un tren cueste): tras 6 s seguidos en un andén sin tren al que subir, el tiempo que falta para que aparezca corre 2,5 veces más deprisa (`SHADOW.waitDelay`, `waitRate`). No cambia desde qué fase puede aparecer
  - **Cómo actúa:** aparece a lo lejos, a la vista o a la espalda. Quieta mientras la miras; si no, cada 3,5–6 s se acerca por donde no ves y, ya cerca, se planta detrás de ti. A veces desaparece al apartar la vista
  - **Cómo se evita:** no mirarla y alejarse. Mirarla 3 s de cerca (9 s de lejos) o dejarla 4,5 s a menos de 1,8 m tira al jugador. Eran 2,2 s; como ya nada avisa de que está detrás, hace falta margen para girarse y encontrársela (`SHADOW.grabSeconds`)
  - **Qué se nota:** antes de salir, el **presagio** (6–9 s: un sonido donde va a aparecer y la linterna titubea; 2026-12-19). Una vez está, **nada hasta que la miras.** Al verla: estática, imagen ondulada, color que se va y bordes que se cierran (sin destellos), balanceo de cabeza, latido y el golpe de susto. Al apartar la vista solo queda el dolor de haberla mirado, que se pasa solo y no dice dónde está. Tampoco parpadea al moverse mientras no la miras
  - **Escondites y ruido** (2026-12-19): ver «Enganche y narrativa». Valores en `HIDE` y `SHADOW.noise` (`core/tension.ts`)
  - **Muerte:** la Sombra se planta delante, las piernas fallan, se cae de lado mirándola mientras se dobla encima, fundido a negro y la run termina (se despierta en el banco sin inventario; el llavero se conserva)
  - Con un puzle, el diario o el inventario abiertos se acerca, pero se queda a 3,5 m y no coge
  - **Persecución** (solo tras acudir a una llamada de la megafonía): anda hacia el jugador aunque la mire, por las puertas y pasillos (`SUMMONS` en `core/tension.ts`)
  - Casi negra, con un contorno gris tenue: negra sobre negro no se veía
  - Tests en `tests/shadow.test.ts`, `tests/shadowFigure.test.ts` y `tests/kit.test.ts`. Probada en el navegador con la depuración (F1 → `H`); **falta jugarla**: es lo que más hay que afinar (frecuencia, daño, si asusta o molesta) y su sonido (ver «Audio»), que no he oído
  - ✅ Ajuste «Estática y mareo» en Opciones → Accesibilidad (atenúa la estática y el balanceo al mirarla)
  - ⏸ Que algo la delate **estando ya aquí** (tubos que parpadean a su lado, pasos): sigue descartado; solo se anuncia antes de salir
- ⏸ El Revisor, los Pasajeros, Lo del túnel (fase 2). La Silueta del andén del GDD queda cubierta en parte por la Sombra
- ✅ **Grafo de navegación** por estación (`world/navGraph.ts`), **ruidos** (`systems/noise.ts`: pasos al andar y correr, nada agachado, y puertas; los oye la Sombra) y **escondites** (`geometry.hideSpots`, ya en uso). Tests en `tests/phase2.test.ts` y `tests/shadow.test.ts`

## Calidad y despliegue

- ✅ `npm run build` genera `dist/` (≈ 27 MB; Rapier embebe el WASM, las voces son ≈ 17 MB y el kit de piezas ≈ 5 MB)
- ✅ **Preparado para producción (2026-12-18), sin publicar:** `npm run package` crea `release/ultima-parada-<versión>.zip` (7,8 MB) para itch.io; `public/_headers` para Cloudflare/Netlify; avisos de licencias en `public/licenses/`; favicon y metadatos; mensaje si falta WebGL 2; **licencia propietaria «todos los derechos reservados» (`LICENSE`, 2026-12-18): sin uso comercial ni copias, ni uso para entrenar o copiar con IA; solo jugar gratis y consultar el código**; **sin depuración en la versión publicada** (F1, `?seed=` y `?station=` solo con `npm run dev`); tiempos de las pruebas largas subidos a 300 s para CI. Guía y lista de pendientes en [DESPLIEGUE.md](DESPLIEGUE.md)
- ⬜ Prueba en Chrome, Firefox y Safari
- ✅ Objetivo de < 30 MB cumplido (≈ 27 MB sin comprimir, de ellos las voces ≈ 17; se piden según suenan) sin Draco, Meshopt ni KTX2. **Queda poco margen**: añadir un idioma con voz (ruso) lo pasaría; habría que cargar solo el idioma activo o bajar el bitrate
- ⬜ Publicación en itch.io (demo) y/o Cloudflare Pages
- ⬜ Comprobar HTTPS, Pointer Lock y mando en el despliegue

## Preguntas abiertas del GDD

| Pregunta | Estado |
| --- | --- |
| ¿Temporizador visible o solo reloj de pulsera? | **Solo reloj de pulsera** (decidido al implementarlo, según el GDD; revisable) |
| ¿`worldSeed` cambia al completar el juego (NG+)? | **Sí, de golpe (2026-12-18):** al completar se borra todo y la partida nueva trae semilla nueva |
| ¿Metro ficticio o inspirado en uno real? | **Decidido (usuario):** inspirado en varios reales y de época; cada estación tiene un estilo (ver «Estilos de estación») |
| ¿Final único o doble? | Único (2026-12-18): sales, la Sombra te arrastra de vuelta, créditos y se borra todo el progreso |
| ¿Soporte móvil a medio plazo? | Sin decidir; afecta a controles e interfaz |

## Decisiones de diseño tomadas en el generador

Marcadas aquí porque el GDD no las fija; revisar si no encajan.

- **Ancla = estación de llegada.** El ancla de cada nivel es la estación hecha a mano en la que aterriza la primera conexión vertical desde arriba (y, en el -1, donde despierta el jugador).
- **Conexiones verticales de un solo sentido, siempre hacia abajo** (pilar "descenso inevitable"). Salen siempre de una estación que no es el ancla, así que hay que viajar en tren para encontrar el camino. La segunda conexión de un nivel aterriza en otra estación que no es el ancla.
- **Líneas locales a cada nivel** (`l<nivel>-<n>`). El "pase Línea 4" y la "palanca de la Línea 2" del GDD son llaves de progresión (`pass_l4`, `lever_l2`) que cierran el paso al nivel siguiente; no hay todavía líneas "dormidas" que se activen. Cómo afectan a las rutas de trenes se decide en el generador micro.
- **Cada paso de nivel está cerrado por un candado en todas sus conexiones verticales**, y su llave está en el nivel de arriba. El primer descenso (-1 → -2) también está cerrado (tarjeta azul), así que la primera meta de la partida es encontrarla. Si se prefiere que ese primer descenso esté libre y la tarjeta solo sirva para la sala de control, es un cambio de una línea en `CHAIN`.
- **Las llaves nunca están en el ancla** del nivel, para obligar a viajar en tren. Todo el nivel es alcanzable por líneas, así que cualquier estación vale.
- **Tipo de conexión vertical aleatorio** (escalera 50 %, ascensor 30 %, túnel inclinado 20 %), salvo el paso -3 → -4, que es siempre ascensor de carga.
- **Fusibles y puzles no se simulan**: el simulador asume que se pueden resolver si se llega a la sala.
- **Un andén por línea y estación** (`<estación>/<línea>`). El layout los agrupa en módulos de 1 o 2 vías (3 líneas → un módulo de 2 vías y otro de 1), así que una estación tiene como mucho 2 módulos de andén.
- **Layout sobre rejilla de 3 m.** Un módulo es un conjunto de celdas; los conectores son aberturas de 1 celda (3 m) o 2 (6 m). Los andenes (6 m) solo se acoplan a los extremos anchos de un vestíbulo; todo lo demás (3 m) va por las puertas estrechas, con 0–2 pasillos intercalados. Se rota en pasos de 90°, sin espejo: por eso hay variante `b` del pasillo en L.
- **Una sala con función de juego por módulo** (`ticket_office`, `control_room`, `cargo_dock`, `depot_panel`, `exit_room`), añadidas al catálogo porque la progresión las exige y el GDD solo lista algunas.
- **Enlaces verticales como módulos** (cabecera que baja y zona de llegada) por tipo de conexión: escalera, ascensor, rampa. El ascensor y la rampa no están en la lista de ~15 módulos del GDD.
- **Estaciones ancla fijas sin plantillas a mano** (2026-12-17): el número de andenes y enlaces depende del grafo de cada partida, así que «hecha a mano» es estilo fijo, plano de semilla fija y piezas propias, no un plano dibujado a mano.
- **El vestíbulo (primer módulo) es el punto de origen**; el banco de despertar del Nivel -1 irá como marcador en él.
- **Nombres de estación:** los anclas son los del GDD; el relleno de los niveles altos sale de la reserva de cada estilo (inspirada en metros reales) y el de los bajos conserva nombres temáticos.

- **El trayecto en tren no cuenta para el reloj** de la run (el GDD no lo precisa). Se implementa como pausa del reloj mientras dura el viaje.
- **Los trenes normales no cruzan de nivel:** un viaje recorre estaciones de la misma línea del nivel. La excepción son los trenes directos de los atajos, que solo bajan.
- **Atajos:** la palanca y el pase abren trenes directos desde Estación Central al -3 y al -4 (decisión del diseñador, 2026-12-16), en lugar de «conectar la Línea 2» y «parar la Línea 4» como sugiere el texto del GDD: los niveles ya se recorren enteros en tren y así las llaves ahorran tiempo en las runs siguientes. No hay atajo al -5.
- **Se baja del tren en cualquier parada con las puertas abiertas**, no solo en la última; en la última es obligatorio.
- **Puntos de puerta del vagón a 1,35 m de altura y spawn en el pasillo central:** con la puerta a 0,8 m y 1,0 m de altura quedaba fuera del cono de puntería de 30° y no se podía bajar. Lo cubre `tests/trainWorld.test.ts`.
- **Túnel del andén:** 2 celdas de boca dentro de la huella (negras) y 14 reservadas fuera de ella (visuales). El túnel reservado cuenta para evitar solapes, pero no para `bounds` ni para el límite de 150 m, que es solo de los módulos.
- **Estaciones aún más grandes** (más rellenos, nave de 30 × 24 m, andenes de 60 m, límite de 192 m): petición del diseñador; la estación inicial de la semilla 42 pasó de 18 a 23 módulos y ≈ 126 × 96 m. Los tests de recorrido tardan el doble. **Estaciones grandes (≈ 19 módulos de mediana) para que cada nivel dé para explorar un rato.** Los números salen de probar con 200 mundos y son de partida; hay que jugarlo para saber si son demasiado grandes o pequeños (parámetros: `MAX_SPAN_CELLS`, número de rellenos, pesos de pasillos).
- **Botín: se reparte todo cada run, sin depender del diario.** El plan sale solo de la semilla de la run (si dependiera de lo ya leído, recargar una estación cambiaría su contenido). Consecuencia: puede aparecer una nota que ya leíste; el diario no la duplica.
- **Minipuzles opcionales:** el GDD no los prevé; se usan solo para premios, nunca en la cadena de llaves, para que ningún puzle de habilidad bloquee el avance (decisión por defecto, revisable).
- **Las notas se quedan en el mundo tras leerlas** (se pueden releer) en lugar de recogerse como objetos: no gastan casilla de inventario.
- **El banco de despertar** está en el vestíbulo de la estación inicial, contra la pared noroeste, para no estorbar los pasos; el jugador despierta tumbado en él y queda de pie a su lado mirando a la sala.

- **Las llaves persisten desde que se cogen** (tarjetas, pases y palancas del llavero, como pide el GDD); el pase de la Línea 4 gasta los 3 fusibles de la run, que sí se reinician.
- **Puzle de cocheras: manivelas acopladas, no «compuertas» físicas.** El GDD pide «girar manivelas para alinear compuertas»; no hay compuertas que se muevan en el mundo, solo el tablero de luces.
- **La solución del puzle es fija por mundo**, no por run, para que sea conocimiento que se recuerda. Si se prefiere que cambie cada run, es cambiar la semilla en `planDepotPuzzle`.
- **Los enlaces de llegada no tienen interacción:** la subida bloqueada se resolverá junto con los atajos persistentes.
- **El jugador no puede volver arriba** al bajar (enlaces de un solo sentido); la lámpara del enlace y el aviso son lo único que se ve de «cerrado».
- **Llave de taquilla:** una por run, ocupa casilla y su premio es pequeño (pila y nota): es un motivo para explorar, nunca parte de la cadena.
- **Salas de control opcionales, una por nivel** (2026-12-17): el GDD las describe sin decir cuántas ni si son obligatorias. No entran en la cadena de llaves, así que ningún puzle nuevo puede bloquear la partida.
- **La palanca maestra persiste entre runs**; luz y persianas, solo en la run. Es el «cambio permanente en la red» del GDD sin tocar la forma de `SaveData`.
- **El reloj de pulsera marca de 01:00 a 02:00** (la run de 60 min), a saltos de 5 minutos.

## Desviaciones respecto al GDD

- Three.js r187 y TypeScript 6 (el GDD cita r186).
- **Run de 60 min en lugar de 20** y fases repartidas en ella (petición del usuario, 2026-12-16; se rediseñará con todo construido). Los huecos entre trenes no han cambiado.
- **Estaciones de tres plantas**, tornos, puertas en las salas, paso a nivel y muerte por tren en la vía (petición del usuario).
- **Todos los tornos empiezan cerrados** (petición del usuario: la apertura de emergencia no servía de nada); hay que usar el poste rojo una vez por estación y run, también en la inicial. Desde el 2026-12-17 exige además billete y corriente.
- **Electricidad, billete, comida, aseos, nombre propio y persecución tras la llamada** (ideas del usuario, 2026-12-17; el GDD no las prevé).
- El GDD habla de ~15 módulos; el catálogo tiene 70.
- Huecos entre trenes más largos que la tabla del GDD (65–85 / 90–115 / 120–150 / 60–180 / 60–90 s en lugar de 45–60 / 60–90 / 90–120 / irregular / final), para que perder un tren influya en la run (petición del usuario).
- Megafonía: los mensajes raros suenan (poco) desde la Calma y los dirigidos al jugador desde el Deterioro, con voces neuronales en cada idioma (petición del usuario).
- Audio con Web Audio directo (`PannerNode`) en lugar de `THREE.PositionalAudio`: el oyente se actualiza desde la cámara y no hacía falta la envoltura. Mismo resultado, menos dependencia.
- La luz de los tubos se hornea por vértice al cargar la estación (no en Blender); la linterna y lo que se mueve se iluminan por fragmento y la linterna proyecta sombras, que el GDD descarta (ver Render PSX). Las piezas del kit llevan además un sombreado horneado en el color de vértice, calculado por el script.
- Mobiliario que se puede usar (petición del usuario; el GDD no lo prevé).
- Bebida que triplica la carrera, bichos y sucesos dentro del vagón (solo de ambiente): peticiones del usuario que el GDD no prevé.
- Arte de estaciones como **kit de piezas** colocadas por el generador, no como un `.glb` por módulo (decisión del diseñador, 2026-12-16). El presupuesto de 3.000 triángulos por módulo no aplica; una estación entera ronda los 110.000 triángulos, de ellos unos 50.000 de piezas (medido en la inicial de la semilla 42; sin probar en un portátil modesto).
- Agacharse se mantiene pulsado; el GDD no especifica si alterna.
- La Sombra entra en la v1 aunque el GDD deja los enemigos para la fase 2 (petición del usuario). Sigue lo que el GDD dice de ellos (sin combate, a partir de Deterioro y en niveles profundos, capturado = fin de la run), pero su regla es la contraria a la «Silueta del andén»: a la Sombra no hay que mirarla.
- «Un experto puede completarlo en una sola run»: no está garantizado, depende de dónde caigan los fusibles (aceptado por el usuario).
- `Station` tiene un campo `name` y `Edge` un campo `line`, que no están en las interfaces del GDD.
