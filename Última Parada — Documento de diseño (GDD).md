# Última Parada — Documento de diseño (GDD)

Dec 15, 2026 @Matt

## Visión general

*Última Parada* (título provisional) es un juego de terror en primera persona con estética PSX en el que el jugador despierta en un metro vacío y debe encontrar la salida a lo largo de muchas runs de 20 minutos. Cada run reinicia el mundo, pero el jugador conserva conocimiento y ciertos desbloqueos (tarjetas, pases, rutas abiertas) que le permiten llegar más lejos la siguiente vez.

La ironía central: el jugador quiere subir a la superficie, pero cada puerta que abre le lleva más abajo. La salida existe, pero está en el fondo.

**Género:** terror de exploración + roguelite (progresión persistente entre runs).

**Plataforma:** navegador web (escritorio primero; mando y teclado/ratón). Móvil fuera del alcance inicial.

**Duración objetivo:** 4–6 horas para encontrar la salida (12–18 runs).

### Pilares de diseño

1. **Descenso inevitable.** Todo el diseño refuerza la sensación de bajar: escaleras que solo bajan, ascensores con botones de subida rotos, señalética con niveles negativos (-1, -2, -3…), temperatura y humedad que aumentan.
2. **El metro como laberinto vivo.** Los trenes vacíos circulan por rutas aleatorias. Subirse a uno es una apuesta: puede llevarte a un andén nuevo o devolverte a uno conocido.
3. **Conocimiento como progresión.** Lo más valioso que el jugador gana en cada run es lo que aprende: códigos, dónde están las salas de control, qué línea lleva a dónde. Los objetos persistentes son pocos y significativos.
4. **El tiempo aprieta y la luz se apaga.** Los 20 minutos no son solo un límite: el mundo se degrada visiblemente (menos luz, más niebla, más ruido) a medida que avanza el reloj.
5. **Baja fidelidad, alta atmósfera.** Polígonos bajos, texturas pequeñas, niebla densa y audio cuidado. Lo que no se ve asusta más que lo que se ve.

### Sensación buscada

Soledad, desorientación y una calma inquietante que se convierte en urgencia. El jugador debe sentir que el metro le observa y le quiere dentro.

## Referencias y dirección artística

El juego toma su lenguaje visual de la PlayStation original y su tono de los clásicos del survival horror japonés.

| Referencia | Qué tomamos | Qué evitamos |
| --- | --- | --- |
| Silent Hill (1999) | Niebla como límite de visión, linterna como única luz fiable, radio/estática como aviso, mundo que se "pudre" | Combate frecuente |
| Clock Tower (1995) | Vulnerabilidad total, escondites, tensión de ser perseguido sin poder luchar | Control point-and-click |
| Koudelka (1999) | Arquitectura opresiva, iluminación teatral, sensación gótica de lugar antiguo y vivo | Combate por turnos |
| Exit 8 / Platform 8 | Espacio de tránsito repetido donde los detalles cambian; leer anomalías | Bucle único sin progresión |
| Puppet Combo / Haunted PS1 | Pipeline moderno de estética PSX en indie | Gore gratuito |

### Reglas visuales PSX

- **Resolución interna baja:** renderizar a 320×240 (o 426×240 para 16:9) y escalar con filtrado *nearest*.
- **Vertex snapping (jitter):** los vértices se redondean a una rejilla en espacio de pantalla, imitando la falta de precisión subpíxel de la PS1.
- **Texturas afines (sin corrección de perspectiva):** deformación ligera de texturas en suelos y paredes cercanos.
- **Texturas pequeñas:** 64×64 a 128×128 px, paleta reducida, filtrado *nearest*, sin mipmaps.
- **Color de 15 bits + dithering:** cuantizar a 5 bits por canal con patrón Bayer 4×4 en post-proceso.
- **Niebla por distancia:** niebla lineal hacia negro (no gris como Silent Hill) a 8–20 m según el momento de la run.
- **Iluminación por vértice (Gouraud):** sin sombras dinámicas costosas; la linterna es un foco con atenuación fuerte.
- **Modelos low-poly:** 300–1.500 triángulos por prop, personajes hasta 2.000.

### Paleta y materiales del metro

Azulejos blancos sucios, verde hospital, amarillo de seguridad desgastado, óxido y hormigón. Fluorescentes que parpadean como fuente principal de luz ambiente. Cada nivel de profundidad desplaza la paleta: superficie fría y limpia, fondo cálido, rojizo y húmedo.

## Bucle de juego

Cada run dura 20 minutos de tiempo real y siempre empieza igual: el jugador despierta en un banco de la estación inicial, *Estación Central (Nivel -1)*.

### Secuencia de una run

1. **Despertar (0:00).** Animación en primera persona: ojos que se abren con parpadeo, mirada al techo, incorporarse del banco, mirar alrededor. Unos 6–8 segundos, saltable a partir de la tercera run.
2. **Explorar.** Recorrer andenes, pasillos, vestíbulos y túneles de servicio. Recoger objetos, leer notas, encontrar puertas cerradas.
3. **Subir a trenes.** Esperar en el andén; llega un tren vacío con destino incierto. Subir lleva a otra estación de la red (posiblemente más profunda).
4. **Resolver y desbloquear.** Usar objetos en puertas, resolver puzles, entrar en salas de control y accionar palancas o botones que abren nuevas zonas.
5. **Final de la run (20:00).** El tiempo se agota: las luces se apagan por completo, se oye un tren que se acerca, fundido a negro.
6. **Despertar de nuevo.** Vuelta al banco del Nivel -1. Se conservan los desbloqueos persistentes; el resto se reinicia.

### Fases de tiempo dentro de la run

| Fase | Minutos | Luz ambiente | Niebla (distancia) | Trenes | Eventos |
| --- | --- | --- | --- | --- | --- |
| Calma | 0–5 | 100 % | 20 m | Frecuentes, cada 45–60 s | Ninguno |
| Inquietud | 5–10 | 75 % | 15 m | Cada 60–90 s | Parpadeos, sonidos lejanos |
| Deterioro | 10–15 | 45 % | 11 m | Cada 90–120 s | Apagones de zona, puertas que se cierran solas |
| Colapso | 15–19 | 20 % | 8 m | Irregulares | Señalética que miente, linterna inestable |
| Fin | 19–20 | 0–5 % | 4 m | Un solo tren "final" | Secuencia de cierre |

Los valores son de partida para iterar en pruebas.

### Cómo termina una run

- **Tiempo agotado:** caso normal, descrito arriba.
- **Salida encontrada:** final del juego.
- **(Fase 2) Capturado por un enemigo:** la run termina antes, con una penalización (por ejemplo, perder el objeto que llevabas en la mano).

### Qué se reinicia y qué persiste

| Se reinicia cada run | Persiste entre runs |
| --- | --- |
| Inventario normal (fusibles, llaves de un uso, baterías) | Tarjetas y pases de acceso |
| Rutas de los trenes (nueva semilla) | Palancas "maestras" accionadas en salas de control |
| Posición de objetos sueltos | Atajos abiertos (puertas desbloqueadas desde el otro lado) |
| Estado de puertas normales | Notas leídas y mapa descubierto |
| Batería de la linterna | Códigos aprendidos (el jugador los recuerda; el juego los anota en el diario) |

## Progresión entre runs

La progresión es una cadena de llaves: cada nivel de profundidad se abre con un pase que se consigue en el nivel anterior, y la salida está en el último nivel.

### Tipos de llave

| Tipo | Persiste | Ejemplo | Uso |
| --- | --- | --- | --- |
| Tarjeta de acceso | Sí | Tarjeta de mantenimiento (azul) | Abre puertas de servicio de un color en toda la red |
| Pase de línea | Sí | Pase Línea 3 | Permite que los trenes de esa línea paren en tus andenes; amplía la red alcanzable |
| Palanca maestra | Sí | Desvío de agujas Nivel -2 | Cambia permanentemente la red (abre un túnel, conecta dos líneas) |
| Llave física | No | Llave de taquilla 14 | Abre un contenedor o puerta concreta en esta run |
| Consumible | No | Fusible, batería, manivela | Alimenta un panel, recarga la linterna, abre una persiana |
| Información | En el diario | Código 4-7-1-9 de una sala de control | Introducir en teclados; el código es fijo por partida guardada |

### Cadena de progresión (versión 1)

1. **Nivel -1, Estación Central:** encontrar la *tarjeta azul* en la oficina de taquillas.
2. **Nivel -2, Intercambiador:** con la tarjeta azul, entrar en la sala de control de agujas; accionar la *palanca maestra* que conecta la Línea 2.
3. **Nivel -3, Andenes profundos:** reunir 3 fusibles en una run para alimentar el ascensor de carga; obtener el *pase Línea 4*.
4. **Nivel -4, Cocheras:** resolver el puzle del cuadro de mandos de cocheras; conseguir la *tarjeta roja*.
5. **Nivel -5, Estación Abandonada:** encontrar la salida.

Cada paso requiere entre una y tres runs para un jugador nuevo. Un jugador experto debería poder completar el juego en una sola run de 20 minutos (speedrun), lo que valida que el reto es de conocimiento.

### Reglas de diseño de la progresión

- Cada run debe dar al menos un avance tangible: un desbloqueo, una nota, una zona del mapa nueva.
- Nunca bloquear la progresión por azar: el generador garantiza que las llaves necesarias sean alcanzables (ver *Generación procedural*).
- Los atajos persistentes reducen el tiempo de llegada a niveles profundos para que el jugador no repita lo mismo cada run.
- El diario del jugador registra códigos, notas y pistas automáticamente.

## Estructura del mundo

El mundo es una red de metro de 5 niveles de profundidad, cada uno con 3–6 estaciones; las estaciones se construyen con módulos hechos a mano y ensamblados por el generador.

### Jerarquía espacial

- **Red:** todo el metro. Un grafo de estaciones (nodos) unidas por túneles (aristas).
- **Nivel de profundidad (-1 a -5):** cada nivel tiene su paleta, su densidad de luz y su tipo de puzle dominante.
- **Estación:** conjunto de andenes, vestíbulo y salas. Una estación "ancla" por nivel es fija (hecha a mano); el resto se genera.
- **Andén:** donde paran los trenes. Puede tener 1 o 2 vías.
- **Sala:** vestíbulo, pasillo, escaleras, taquillas, aseos, sala de control, túnel de servicio, almacén.

### Niveles de profundidad

| Nivel | Nombre | Ambiente | Puzle dominante | Elemento nuevo |
| --- | --- | --- | --- | --- |
| -1 | Estación Central | Fluorescentes, azulejo blanco, limpio pero vacío | Encontrar objetos | Trenes, taquillas |
| -2 | Intercambiador | Pasillos largos, escaleras mecánicas paradas | Salas de control y agujas | Mapa de líneas |
| -3 | Andenes Profundos | Humedad, filtraciones, luces de emergencia | Energía (fusibles, paneles) | Ascensores de carga |
| -4 | Cocheras | Naves enormes, trenes aparcados, óxido | Mecánicos (manivelas, compuertas) | Vías a pie |
| -5 | Estación Abandonada | Arquitectura antigua, mosaicos, casi sin luz | Combinación de todo lo aprendido | La salida |

### Trenes

- Los trenes son espacios jugables: el jugador camina por los vagones durante el trayecto.
- Un trayecto dura 20–60 segundos de juego; las ventanas muestran el túnel pasando (shader de desplazamiento + luces que cruzan).
- Los vagones pueden contener objetos, notas o anomalías (un vagón más largo de lo normal, un vagón con la luz roja).
- El panel de destino del tren puede estar roto, mostrar un destino falso o mostrar el real.
- El jugador no controla el tren. En el Nivel -4 se desbloquea la cabina de un tren de mantenimiento como recompensa tardía.

### Señalética como herramienta

Los carteles son la principal ayuda de orientación: nombre de estación, nivel, línea y salida. A medida que avanza la run, la señalética se degrada (letras que faltan, flechas que apuntan al revés) para aumentar la desorientación.

## Generación procedural

La generación trabaja en dos capas: una **macro** (el grafo de la red y la colocación de llaves) que se fija al empezar la partida guardada, y una **micro** (rutas de trenes, objetos sueltos, eventos) que cambia en cada run. Así el jugador puede aprender el mundo, pero nunca lo domina del todo.

### Semillas

- `worldSeed`: se crea al empezar una partida nueva. Decide el grafo de estaciones, la disposición de salas y dónde están las llaves persistentes. No cambia entre runs.
- `runSeed = hash(worldSeed, numeroDeRun)`: decide rutas de trenes, objetos consumibles, eventos y anomalías de esa run.
- Todo el código de generación usa un PRNG determinista (por ejemplo, *mulberry32* o *sfc32*) a partir de la semilla; nunca `Math.random()`. Esto permite reproducir errores y compartir semillas.

### Pipeline de generación (macro, una vez por partida)

1. **Grafo de red.** Para cada nivel, generar 3–6 estaciones. Conectar las estaciones del nivel con 2–3 líneas (caminos que recorren varias estaciones). Añadir 1–2 conexiones verticales (escaleras, ascensor, túnel inclinado) hacia el nivel siguiente.
2. **Candados.** Recorrer el grafo desde la estación inicial y asignar candados a algunas aristas y puertas (tarjeta azul, pase de línea, palanca maestra) siguiendo la cadena de progresión.
3. **Llaves.** Colocar cada llave en una sala alcanzable *antes* de su candado. Validar con un recorrido BFS que simula al jugador: empieza sin llaves, recoge todo lo alcanzable, abre candados, repite. Si no llega a la salida, regenerar con la siguiente semilla.
4. **Layout de estaciones.** Para cada estación, ensamblar módulos prefabricados (vestíbulo, pasillo recto, pasillo en L, escalera, andén de 1 o 2 vías, sala de control, taquillas) conectándolos por sus "conectores" (puntos de unión con orientación y tamaño). Rechazar solapamientos con cajas de colisión simples.
5. **Decoración.** Rellenar puntos de interés de cada módulo con props (bancos, papeleras, máquinas expendedoras, carteles) según la paleta del nivel.

### Generación por run (micro)

- **Rutas de trenes.** Cada tren recibe una ruta: una secuencia de 2–5 estaciones dentro de su línea, con probabilidad de desvíos a otras líneas si hay agujas accionadas. Los pases de línea amplían los destinos posibles.
- **Garantía de avance.** El planificador asegura que, desde cualquier andén alcanzado, en menos de 3 trenes exista una ruta hacia una estación con algo útil y nuevo para el jugador.
- **Consumibles.** Fusibles, baterías y llaves de un uso se esparcen en puntos de spawn marcados en los módulos.
- **Anomalías.** De 0 a 3 por estación, elegidas de una tabla ponderada por la fase de la run (por ejemplo, una puerta que antes no estaba, un pasillo que se repite, un cartel con otro nombre).

### Por qué módulos y no generación total

Los módulos hechos a mano garantizan composición, iluminación y legibilidad cuidadas (lo que hace que el terror funcione). El generador solo decide **qué** módulos usar y **cómo** se conectan. Es el mismo enfoque que usan muchos roguelikes 3D y es mucho más fácil de mantener.

### Estructuras de datos clave

```ts
interface Station { id: string; level: number; anchor: boolean; modules: ModuleInstance[]; platforms: PlatformId[]; }
interface Edge { from: string; to: string; kind: 'tunnel' | 'stairs' | 'elevator'; lock?: LockId; }
interface TrainRoute { line: string; stops: string[]; departEvery: number; }
interface RunState { runNumber: number; runSeed: number; elapsed: number; inventory: ItemId[]; }
interface SaveData { worldSeed: number; persistentUnlocks: string[]; journal: JournalEntry[]; discoveredStations: string[]; }
```

## Sistemas de juego

La primera versión se apoya en cinco sistemas: movimiento, interacción, inventario, puzles y salas de control. Todos son pequeños y se combinan entre sí.

### Movimiento y exploración

- Primera persona, caminar (2,2 m/s), correr corto (4 m/s, con resistencia limitada), agacharse.
- Linterna con batería (unos 6 minutos de uso continuo por batería). Es la herramienta principal en las fases oscuras.
- Sin salto: refuerza la sensación de peso y simplifica el diseño de niveles.

### Interacción

- Un único botón de interacción con un indicador pequeño en el centro de la pantalla.
- Objetos examinables en primer plano (rotar con el ratón) para buscar pistas, como en Silent Hill y Resident Evil.
- Puertas con tres estados visibles: abierta, cerrada con candado (icono de tarjeta o cerradura), bloqueada desde el otro lado.

### Inventario

- Limitado a 6 casillas para consumibles y llaves de un uso; las tarjetas y pases van a un llavero aparte sin límite.
- Abrir el inventario **no** pausa el juego: el reloj sigue corriendo.
- Diario: notas, códigos y mapa. Tampoco pausa.

### Tipos de puzle

| Tipo | Ejemplo | Nivel donde aparece |
| --- | --- | --- |
| Objeto en ranura | Llevar un fusible a un panel apagado | -1 en adelante |
| Código | Teclado numérico con código de una nota o un cartel | -1 en adelante |
| Secuencia | Pulsar botones en el orden del mapa de líneas | -2 |
| Energía | Repartir 3 fusibles entre 5 circuitos para alimentar ascensor y puerta a la vez | -3 |
| Mecánico | Girar manivelas para alinear compuertas | -4 |
| Observación | Detectar qué anuncio ha cambiado para saber qué andén es el real | -5 |

### Salas de control

Las salas de control son el lugar donde el jugador cambia el mundo. Cada una tiene un panel con palancas, botones e indicadores luminosos, y un mapa del sector.

- **Palancas de agujas:** conectan o desconectan tramos de vía, cambiando las rutas posibles de los trenes.
- **Interruptores de energía:** encienden la luz de un sector (reduce la oscuridad allí durante la run) o activan ascensores.
- **Botones de puertas:** abren persianas o puertas remotas, a veces en otra estación (el jugador lo descubre más tarde).
- **Palanca maestra:** un cambio persistente por sala, marcado con color distinto y un sonido mecánico largo.

El panel muestra el resultado de cada acción con luces en el mapa del sector, para que el jugador entienda qué ha cambiado sin texto explicativo.

## Oscuridad y dificultad

La dificultad sube por dos ejes independientes: el **reloj de la run** (cada minuto es más oscuro) y la **profundidad** (cada nivel parte de un punto más oscuro). Ambos se combinan en un único valor de *tensión* entre 0 y 1 que controla todos los parámetros.

```ts
const t = elapsed / 1200;               // 0..1 a lo largo de 20 minutos
const depth = (level - 1) / 4;          // 0..1 de -1 a -5
const tension = clamp(0.7 * easeIn(t) + 0.3 * depth, 0, 1);
```

### Qué controla la tensión

- **Luz ambiente** y número de fluorescentes encendidos.
- **Distancia de niebla** (de 20 m a 4 m).
- **Probabilidad de parpadeo** y apagones de zona.
- **Frecuencia de trenes** (más espaciados e irregulares).
- **Fallos de linterna** (parpadeos breves a partir de tensión 0,6).
- **Degradación de señalética** y probabilidad de anomalías.
- **Audio:** volumen del zumbido de fondo y del sonido de tren lejano.
- **(Fase 2)** agresividad y número de enemigos.

### Herramientas del jugador contra la oscuridad

- Baterías de linterna (consumible).
- Interruptores de energía en salas de control: restauran la luz de un sector durante el resto de la run.
- Bengalas (consumible raro, Nivel -3 en adelante): iluminan una zona 60 segundos.

### Accesibilidad

Un ajuste de "brillo mínimo" evita que la pantalla llegue a negro total en monitores oscuros, sin alterar la lógica de juego.

## Enemigos (fase 2)

Los enemigos quedan fuera de la primera versión, pero la arquitectura los prevé desde el principio: navegación, sistema de ruido y escondites se diseñan ya en la fase 1.

### Principios

- **Sin combate.** Como en Clock Tower, el jugador huye, se esconde o engaña. Como mucho, un objeto aturde unos segundos.
- **Pocos y memorables.** De 3 a 4 tipos en todo el juego, cada uno con una regla clara que el jugador puede aprender.
- **Ligados a la tensión.** Aparecen a partir de la fase *Deterioro* y en niveles profundos.

### Conceptos iniciales

| Enemigo | Regla | Contramedida |
| --- | --- | --- |
| El Revisor | Recorre los vagones pidiendo el billete; si te encuentra sin pase de esa línea, te persigue | Llevar el pase correcto o bajarse en la siguiente parada |
| La Silueta del andén | Solo se mueve cuando no la miras | Mantener la linterna sobre ella mientras retrocedes |
| Los Pasajeros | Aparecen sentados en trenes en fases avanzadas; se levantan si haces ruido | Caminar agachado, no correr dentro del tren |
| Lo del túnel | Se oye antes de verse; sigue el sonido | Esconderse en nichos de seguridad del túnel |

### Preparación en la fase 1

- Malla de navegación generada por estación (aunque nadie la use todavía).
- Eventos de ruido emitidos por el jugador (correr, puertas, objetos caídos).
- Escondites marcados en los módulos: taquillas, bajo andenes, nichos de túnel.

## Audio y ambiente

El audio carga al menos la mitad del terror: con texturas de 64 px, el sonido es lo que hace real el espacio.

- **Capas ambientales por nivel:** zumbido eléctrico (-1), eco de pasillos (-2), goteo y agua (-3), metal que cruje (-4), silencio casi total con viento (-5).
- **Audio posicional 3D** para trenes, puertas y fuentes de luz. Los trenes se oyen llegar por el túnel antes de verse.
- **Megafonía de la estación:** anuncios con voz distorsionada que dan pistas o mienten. Usar síntesis o grabaciones propias procesadas con filtro de banda y bitcrush.
- **Banda sonora mínima,** al estilo de Akira Yamaoka: drones industriales que aparecen en momentos clave, no música continua.
- **Fidelidad PSX:** remuestrear efectos a 22 kHz y aplicar una reverb sencilla por tipo de sala (andén grande, pasillo, sala pequeña, vagón).
- **Sonido del reloj:** sin temporizador visible en pantalla por defecto; el paso del tiempo se comunica con cambios en el ambiente y un tono lejano cada 5 minutos.

## Cámara, controles e interfaz

Cámara en primera persona con interfaz mínima: casi toda la información llega por el mundo, no por el HUD.

### Cámara

- Primera persona, FOV 70–75°, balanceo suave al caminar (desactivable).
- La resolución interna baja (320×240) también se aplica a la UI para coherencia visual.
- Durante los trayectos en tren, ligero vaivén de cámara sincronizado con el traqueteo.

### Controles

| Acción | Teclado y ratón | Mando |
| --- | --- | --- |
| Moverse | WASD | Stick izquierdo |
| Mirar | Ratón (Pointer Lock) | Stick derecho |
| Correr | Shift | L3 / LB |
| Agacharse | C / Ctrl | B / Círculo |
| Interactuar | E / clic izquierdo | A / Cruz |
| Linterna | F | RB / R1 |
| Inventario | Tab | Y / Triángulo |
| Diario y mapa | M | Select / View |

Controles reasignables desde el menú. El mando se lee con la Gamepad API del navegador.

### Interfaz

- **Sin HUD permanente.** Solo un punto central pequeño que cambia de forma cuando hay algo interactuable.
- **Inventario y diario** con estética de menú PS1: fuente bitmap, cajas con borde, sonido de cursor.
- **Mapa:** se dibuja a mano en el diario a medida que el jugador descubre estaciones; las conexiones entre ellas se marcan solo cuando se han recorrido.
- **Indicador del tiempo:** el reloj de pulsera del personaje, consultable con una tecla (opcional), muestra la hora de forma imprecisa (sin segundos).

### Menús

Pantalla de título, nueva partida (con semilla opcional), continuar, opciones (gráficos: escala de píxel, jitter, dithering on/off; audio; controles; accesibilidad) y créditos.

## Narrativa y ambientación

La historia se cuenta solo con el entorno y notas sueltas, nunca con cinemáticas largas: el jugador reconstruye qué pasó mientras busca la salida.

### Premisa

El protagonista se queda dormido en el último tren de la noche. Despierta en un banco de una estación que reconoce, pero no hay nadie. Cada vez que intenta salir, algo le devuelve abajo. Cuanto más baja, más antiguas son las estaciones y más evidente es que el metro lleva mucho tiempo "recogiendo" pasajeros.

### Vías narrativas

- **Notas de empleados:** turnos de mantenimiento, avisos internos, partes de incidencias que se vuelven cada vez más extraños.
- **Objetos de pasajeros:** bolsos, billetes, móviles sin batería con fragmentos de mensajes.
- **Megafonía:** anuncios que se dirigen cada vez más directamente al jugador.
- **El banco:** pequeños cambios en el banco inicial entre runs (marcas, objetos que aparecen) indican que el jugador no es el primero en despertar ahí.

### Preguntas abiertas de guion

- ¿Es la salida real o es otra estación más? (Posible final doble: subir de verdad o quedarse como "revisor").
- ¿Hay un nombre y una ciudad concretos o un metro genérico? Un metro ficticio da libertad; uno inspirado en uno real (por ejemplo, estaciones fantasma como Chamberí en Madrid) da carácter.

## Tecnología

**Recomendación: Three.js + TypeScript + Vite**, con Rapier para colisiones y Blender como editor de niveles. Es la opción más ligera, con más ejemplos y comunidad, y la estética PSX se consigue con unos pocos shaders propios. Todo es código en un repositorio Git, sin editor propietario, así que es fácil de mantener y de desplegar como web estática.

### Comparativa de motores web

| Opción | A favor | En contra | Encaje |
| --- | --- | --- | --- |
| **Three.js** (r186, sep. 2026) | Librería más usada en 3D web; control total del render (ideal para PSX); WebGL2 y WebGPU; bundle pequeño | No es un motor completo: física, escenas y UI se montan aparte | **Recomendado** |
| Babylon.js (9.0) | Motor completo: física Havok, audio, GUI, editor de escritorio, Inspector | Más pesado; personalizar el pipeline para PSX cuesta más | Buena alternativa si prefieres motor "todo incluido" |
| Godot 4 (export web) | Editor visual excelente, GDScript sencillo | En web solo usa el renderer Compatibility (WebGL 2); C# no exporta a web; descarga inicial grande | Bueno si se piensa en escritorio primero |
| PlayCanvas | Editor en la nube colaborativo | Editor dependiente de su servicio; menos ejemplos PSX | Menos adecuado |

### Decisiones técnicas

- **Renderer:** `WebGLRenderer` (WebGL 2) para máxima compatibilidad; la estética PSX no necesita WebGPU. Se puede migrar a `WebGPURenderer` más adelante.
- **Resolución baja:** renderizar a un `WebGLRenderTarget` de 320×240 con `NearestFilter` y dibujarlo a pantalla completa en un quad.
- **Shaders PSX:** extender `MeshLambertMaterial` con `onBeforeCompile` para añadir vertex snapping y texturas afines; post-proceso con dithering y cuantización a 15 bits.
- **Física/colisiones:** Rapier (`@dimforge/rapier3d-compat`, WebAssembly) con controlador de personaje cinemático. Colisiones de los módulos con mallas simplificadas.
- **Audio:** Web Audio API a través de `THREE.PositionalAudio`; reverb por sala con `ConvolverNode`.
- **Entrada:** Pointer Lock API + Gamepad API.
- **Guardado:** `localStorage` (o IndexedDB) con un único objeto `SaveData` versionado.
- **Arquitectura de juego:** ECS ligero (por ejemplo, *miniplex* o *bitecs*) o componentes simples sobre `Object3D`. Para el tamaño del proyecto, componentes simples bastan.

### Arquitectura

*Diagram: El generador arma el mundo; el juego en ejecución solo lo recorre (arquitectura · entradas, generador, juego en ejecución y render)*

El generador es la única pieza que conoce las semillas: entrega un mundo ya validado y el resto de módulos solo lo recorren y lo dibujan.

### Estructura del repositorio

```text
ultima-parada/
├─ src/
│  ├─ core/          # bucle, tiempo, PRNG, eventos, guardado
│  ├─ render/        # renderer PSX, shaders, post-proceso
│  ├─ gen/           # grafo de red, candados/llaves, ensamblado de módulos, rutas de trenes
│  ├─ world/         # estaciones, módulos, puertas, trenes, salas de control
│  ├─ player/        # controlador, linterna, inventario, interacción
│  ├─ systems/       # tensión/oscuridad, anomalías, audio ambiente
│  ├─ ui/            # menús, inventario, diario, mapa
│  └─ main.ts
├─ public/assets/    # .glb, texturas, audio
├─ tools/            # scripts de validación de semillas y exportación
└─ tests/            # tests del generador (Vitest)
```

### Calidad y mantenimiento

- **Vitest** para el generador: por cada cambio, generar 1.000 semillas y comprobar que todas tienen salida alcanzable.
- **Modo depuración** (tecla `F1`): ver el grafo de la red, semilla actual, tensión, rutas de trenes y saltar de estación.
- **ESLint + Prettier** y CI en GitHub Actions que construye y ejecuta tests en cada push.

## Pipeline de arte y assets

Blender es el editor de niveles: cada módulo de estación se modela allí y se exporta como glTF (`.glb`) con metadatos que el generador lee.

### Flujo de trabajo

1. Modelar el módulo en Blender a escala real (1 unidad = 1 metro), low-poly, con texturas de 64–128 px.
2. Colocar *empties* con propiedades personalizadas para marcar puntos de juego: `connector` (con tamaño y orientación), `spawn_item`, `spawn_prop`, `light`, `hide_spot`, `door`, `train_stop`.
3. Añadir una malla de colisión simplificada con sufijo `_col` (no se renderiza).
4. Exportar a `.glb`; las propiedades personalizadas llegan como `userData` en Three.js (glTF *extras*).
5. El cargador del juego recorre el módulo, convierte los empties en componentes y registra los conectores para el generador.

### Convenciones

| Elemento | Convención |
| --- | --- |
| Nombre de módulo | `mod_<nivel>_<tipo>_<variante>.glb`, por ejemplo `mod_l1_corridor_L_a.glb` |
| Conectores | Ancho estándar 3 m (pasillo) o 6 m (vestíbulo); altura 3 m |
| Texturas | PNG indexado, potencia de 2, sin mipmaps, filtrado *nearest* |
| Polígonos | Módulo completo ≤ 3.000 triángulos; prop ≤ 1.500 |
| Iluminación | Color de vértice horneado en Blender para la luz base + luces dinámicas mínimas |

### Inventario mínimo de módulos para la versión 1

Vestíbulo (2 variantes), pasillo recto, pasillo en L, pasillo en T, escalera de bajada, andén de 1 vía, andén de 2 vías, sala de control, oficina de taquillas, aseos, almacén, vagón de tren y estación ancla del Nivel -1. Unos 15 módulos en total.

### Herramientas de apoyo

- **Audio:** Audacity o Reaper para procesar efectos; remuestrear a 22 kHz y exportar a `.ogg` y `.m4a` (Safari).
- **Texturas:** fotos propias reducidas a 64–128 px con paleta limitada (Aseprite o GIMP).
- **Fuente bitmap** para la UI en estilo PS1.

## Despliegue

El juego se compila a una web estática (`vite build` genera la carpeta `dist/`), así que puede publicarse en cualquier hosting estático sin servidor.

| Destino | Uso recomendado | Notas |
| --- | --- | --- |
| itch.io | Publicación para jugadores, demos y game jams | Subir `dist/` en un .zip como juego HTML5; comunidad de terror indie muy activa |
| Cloudflare Pages / Netlify | Web propia del juego y builds de prueba | Despliegue automático por cada push a GitHub; URL de vista previa por rama |
| GitHub Pages | Alternativa gratuita sencilla | Requiere configurar `base` en Vite si la ruta no es la raíz |
| Steam (futuro) | Versión de escritorio | Empaquetar la misma web con Tauri o Electron |

### Checklist técnica de despliegue

- Comprimir modelos con Draco o Meshopt y texturas en KTX2 si el tamaño lo requiere (objetivo: descarga inicial < 30 MB).
- Precargar el Nivel -1 y cargar el resto de módulos en segundo plano.
- Servir con HTTPS (necesario para Pointer Lock y Gamepad en algunos navegadores).
- Versionar `SaveData` para que una actualización no rompa partidas guardadas.
- Probar en Chrome, Firefox y Safari de escritorio antes de cada release.

## Hoja de ruta

La versión 1 se construye en cinco fases (unas 18–25 semanas para una persona) y termina con una demo pública en itch.io; los enemigos llegan después.

*Diagram: Cinco fases hasta la demo; el generador es la pieza crítica (hoja de ruta · 5 fases y sus hitos + fase 2)*

Cada fase solo empieza cuando su hito anterior se cumple; F1 está resaltada porque es lo que la primera versión debe resolver mejor.

### Primeros pasos (F0)

- [ ] Crear el proyecto con `npm create vite@latest` (plantilla vanilla-ts) e instalar `three` y `@dimforge/rapier3d-compat`
- [ ] Renderizar una escena a 320×240 con escalado nearest
- [ ] Escribir el material PSX (vertex snapping + texturas afines) y el post-proceso de dithering
- [ ] Controlador en primera persona con Pointer Lock y colisiones
- [ ] Modelar en Blender un pasillo y un andén de prueba con empties de conectores
- [ ] Cargar el .glb y convertir los empties en componentes
- [ ] Implementar el PRNG con semilla y un test de Vitest que lo verifique

## Riesgos y preguntas abiertas

El mayor riesgo es que la aleatoriedad de los trenes frustre en lugar de inquietar; la garantía de avance y los atajos persistentes son la primera defensa.

| Riesgo | Impacto | Mitigación |
| --- | --- | --- |
| Rutas aleatorias que hacen perder la run sin avanzar | Alto | Planificador con garantía de avance; trenes "de vuelta" a la estación anterior siempre disponibles |
| Repetir el Nivel -1 cada run se vuelve tedioso | Alto | Atajos persistentes; despertar saltable; variaciones en el banco y la megafonía |
| Oscuridad excesiva que impide jugar | Medio | Ajuste de brillo mínimo; luces restaurables en salas de control |
| Módulos que encajan mal y rompen la atmósfera | Medio | Pocos tamaños de conector estándar; revisión visual con el modo depuración |
| Rendimiento en portátiles modestos | Bajo | Resolución interna baja, pocos polígonos, niebla que limita lo que se dibuja |
| Alcance excesivo (scope creep) | Alto | Hitos cerrados; enemigos fuera de la versión 1 |

### Preguntas abiertas

- ¿Mostrar un temporizador visible o solo el reloj de pulsera? Probar ambas opciones con jugadores.
- ¿El mundo macro (`worldSeed`) debe cambiar al completar el juego para un "NG+"? (Decidido por el diseñador, 2026-12-18: al completar el juego se borra todo el progreso y empieza una partida nueva, con semilla nueva.)
- ¿Metro ficticio o inspirado en uno real?
- ¿Final único o final doble? (Decidido, 2026-12-18: único; sales, la Sombra te atrapa a mitad de la escalera y te arrastra de vuelta; créditos con estadísticas.)
- ¿Soporte de móvil a medio plazo? Afecta a controles e interfaz desde el principio.

## Fuentes

- [Three.js r186 (CGWORLD, sept. 2026)](https://cgworld.jp/flashnews/01-202610-Threejs-r186.html)
- [Three.js: WebGPURenderer (manual oficial)](https://threejs.org/manual/en/webgpurenderer)
- [Babylon.js 9.0 (web oficial)](https://www.babylonjs.com)
- [Godot: exportar para la Web (documentación oficial)](https://docs.godotengine.org/en/latest/tutorials/export/exporting_for_web.html)
