# Traducción del juego

El juego está escrito en **español** (idioma fuente). Se traduce a los idiomas que ya hablan las estaciones (`gen/announcements.ts`, tipo `Lang`): **inglés** (`en`, EE. UU.), **inglés británico** (`en-gb`), **japonés** (`ja`) y **ruso** (`ru`). Cada idioma es **una tarea independiente, de una en una**, y hay una tarea previa (la 0) que prepara la infraestructura. Estado de cada una al final de este documento.

Lo que hay que conseguir: que el juego se pueda jugar entero en ese idioma **sin cambiar nada más** (ni el diseño, ni el estilo, ni la generación, ni el ritmo). Hay que ser fino: es reconstruir cada texto, no pasarlo por un traductor.

## Reglas comunes

- **Qué se traduce:** todo lo que lee o escucha el jugador *en su idioma*: menús, HUD, opciones, controles, diario, mapa, inventario, nombres y descripciones de objetos, avisos en pantalla, pistas, notas y documentos (`gen/lore.ts`), minipuzles, textos de interacción, pantallas de título, de muerte y de fin, créditos, mensajes de la Sombra y de las anomalías, pintadas, subtítulos de la megafonía y llamadas al jugador. **Los carteles, pantallas y documentos dibujados en píxeles se rehacen por idioma** (sección siguiente).
- **Qué NO se traduce:** la señalética de cada estación va en **el idioma de su metro** (`gen/signLang.ts`: inglés en `us`, `uk`, `ww2`; japonés en `jp`; ruso en `soviet`; español en `es` y `retro`) y se queda así, venga el jugador del idioma que venga. Tampoco se tocan los comentarios del código, el GDD ni los nombres de ficheros.
- **Lo que hoy está en español a propósito y debe seguir al idioma del jugador:** los mensajes anómalos dirigidos al jugador («TE ESTAMOS ESPERANDO»…), las pintadas, las placas de puerta (llevan el español debajo del idioma del metro) y los subtítulos de la megafonía. En la versión traducida van en el idioma elegido; en el cartel y en el audio, el idioma del metro se conserva.
- **Adaptar, no calcar:** tono de survival horror japonés/Silent Hill (frío, sobrio, sugerente: nada de exclamaciones ni humor), juegos de palabras, nombres propios, tratamiento (tú/usted/お客様), unidades, formato de hora, nombres de billetes, tarjetas y líneas. Si un texto juega con una palabra que no existe en el otro idioma, se reescribe con el mismo efecto. Mantener **la longitud parecida**: la fuente de píxeles es de ancho fijo y los paneles no se redimensionan.
- **La generación no puede cambiar con el idioma:** ningún texto traducido se elige consumiendo el `Random` ni altera el orden o el número de tiradas. Las mismas semillas deben dar el mismo mundo en todos los idiomas.
- **Fuentes:** `world/glyphs.ts` (y `ui/pixelFont.ts`, que la convierte en fuente del interfaz) cubre latino y cirílico; el japonés se dibuja con `world/kanji.ts`, que se regenera con `node tools/fonts/kanji.mjs <fusion-pixel-12px-monospaced-ja.bdf>` (el `.bdf` hay que descargarlo; un test avisa de los caracteres que faltan). Los caracteres acentuados del idioma han de existir en la fuente: si falta uno, se dibuja en el mismo estilo (11×11 / pixel de la fuente), nunca con la fuente del navegador.
- **Audio:** los clips de voz dirigidos al jugador hoy son en español (`es`). Al traducir, hay que grabarlos en el idioma nuevo con `npm run audio:pa` (voces neuronales locales, ver `CLAUDE.md`); cambiar `gen/announcementTexts.json`, `gen/nameReadings.json` o `gen/names.json` **obliga** a regenerarlos (un test lo exige).
- **Guardado:** si el idioma se guarda en `SaveData`, sube `SAVE_VERSION` y añade la migración (`core/save.ts`).
- **Tests:** los que comparan textos en español se adaptan sin debilitarlos. Antes de dar la tarea por terminada: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, y jugar el juego entero en ese idioma comprobando que nada se sale de su caja, que no queda ningún texto en español y que ningún carácter cae en la fuente del navegador.
- **Al terminar:** actualizar este documento (estado de la tarea) y `docs/ESTADO.md`. Cada tarea terminada y revisada se sube (commit y push a `main`, decisión del diseñador del 2026-12-18): un commit por tarea, solo con lint, typecheck, tests y build en verde.

## Carteles, pantallas y documentos dibujados en píxeles (en el mundo)

Todo texto que el juego **dibuja como textura** (con la fuente de píxeles de `world/glyphs.ts` / `world/signFont.ts`) hay que **rehacerlo para cada idioma**, no solo cambiarle la cadena: carteles y rótulos de pared (`signArt`, `signs`, `wallSigns`), placas de puerta (`plates`), publicidad de estaciones y vagones (`adArt`, `adCopy`), cuadros y vitrinas (`exhibitArt`), monumentos y fachadas (`landmarkArt`, `outside/textures`), pantallas de tele y radio (`tvScreens`), consolas y cabinas (`render/cabFace`), interior y exterior de los trenes (`trainCar`, `trainMesh`), pintadas y mensajes anómalos (`worldAnomalies`), los documentos y notas que se leen en pantalla (`ui/examine`, `gen/lore.ts`), el mapa y los minipuzles (`ui/mapDrawing`, `ui/minigamePanel`). Las imágenes de `public/assets/textures/pictures/` no llevan texto: no hay que tocarlas.

- **Un resultado por idioma, con el mismo diseño:** misma composición, paleta, marcos, pictogramas, desgaste, inclinación y tamaño de letra que el original español. Si el texto nuevo es más largo o más corto, se recoloca (partir líneas, ajustar la caja) sin cambiar el aspecto del cartel ni el tamaño del panel.
- **Coherencia con la adaptación:** un cartel, una nota o una pantalla usan **exactamente** los mismos nombres, términos y glosario que el resto del idioma (estaciones, líneas, llaves, tarjetas, fusibles, pases…). Una nota que remite a un cartel, o una tele que repite un aviso de megafonía, tienen que seguir diciendo lo mismo, y los guiños del original se reescriben con el mismo efecto, no se calcan.
- **Los anuncios no se traducen literalmente:** siguen sus tres grados (normal → algo no encaja → te hablan a ti; `AdTier`) y deben dar el mismo escalofrío en cada idioma: se reescribe el eslogan, no se pasa por un traductor.
- **El idioma del metro se conserva:** un cartel de una estación `jp` sigue en japonés para cualquier jugador; lo que se adapta es la **segunda línea** (la traducción o transcripción que hoy va en español) y todo lo que habla al jugador. Cuando el idioma del jugador coincide con el del metro, no se repite el texto.
- **Texturas con idioma en la clave:** las texturas se cachean (`render/textures.ts`, `psxTexture()`): la clave tiene que incluir el idioma o se verá el cartel del idioma anterior al cambiarlo. Cambiar de idioma en Opciones debe repintar los carteles ya construidos (o aplicarse al entrar en la siguiente estación, dejándolo indicado).
- **Mismo estilo de letra:** nunca la fuente del navegador. Faltan glifos → se dibujan en la fuente de píxeles (japonés: `world/kanji.ts`, que hay que regenerar con el `.bdf` cada vez que se añada texto).
- **Comprobarlo mirando:** recorrer una estación de cada estilo (`us`, `uk`, `ww2`, `jp`, `soviet`, `es`, `retro`) y un vagón de cada uno con el idioma puesto y revisar de cerca cada cartel, tele, nota y pantalla, igual que se hizo en español (capturas con `?seed=`/`?station=` en `npm run dev`). Un cartel cortado, un texto en español que sobra o un glifo del navegador cuentan como fallo.

## Tarea 0 · Infraestructura (la primera, sola)

Sacar todos los textos del jugador del código a **catálogos por idioma** (`src/i18n/`, p. ej. `es.ts` como fuente y un tipo común que obligue a que todos los catálogos tengan las mismas claves), con una función `t(clave, parámetros)` que admita plurales y variables, y un selector de idioma en Opciones (con detección del idioma del navegador como valor por defecto). El juego en español debe quedar **idéntico**: mismos textos, mismos tests. Esta tarea no traduce nada. Parametrizar también el texto dibujado en el mundo (ver la sección anterior): las funciones que pintan carteles, anuncios, placas, pantallas y documentos reciben el idioma, y la caché de texturas lo lleva en la clave. Dejar listo cómo se añade un idioma: un fichero de catálogo y sus textos dibujados, nada más.

## Tareas por idioma (después de la 0, una por sesión)

| Tarea | Código | Particularidades |
| --- | --- | --- |
| 1 · Inglés (EE. UU.) | `en` | La más directa. Fijar el glosario (llaves, tarjetas, fusibles, pases, líneas) que usarán las demás |
| 2 · Inglés británico | `en-gb` | Variante de la 1: ortografía y léxico (torch, underground, lift, queue…). Solo lo que cambia; el resto hereda de `en` |
| 3 · Japonés | `ja` | Kana y kanji con `world/kanji.ts` (regenerar con el `.bdf`), sin saltos de palabra por espacios, registro formal. Sin cursiva ni versalitas |
| 4 · Ruso | `ru` | Cirílico (ya está en la fuente), casos y plurales (tres formas), textos más largos: vigilar el ancho de los paneles |

## Estado

| Tarea | Estado |
| --- | --- |
| 0 · Infraestructura | **hecha** (2026-12-18, ver abajo) |
| 1 · Inglés (EE. UU.) | **hecha** (2026-12-18, ver «Glosario del inglés») |
| 2 · Inglés británico | **hecha** (2026-12-18, ver «Inglés británico») |
| 3 · Japonés | **hecha** (2026-12-18, ver «Japonés») |
| 4 · Ruso | pendiente |

## Glosario del inglés (tarea 1)

Catálogo en `src/i18n/en/` (mismas secciones que `es/`); se hereda en la tarea 2 (`en-gb`: solo lo que cambia) y sirve de referencia al japonés y al ruso.

| Español | Inglés (EE. UU.) |
| --- | --- |
| Línea N / Nivel -N / Sector -N | Line N / Level -N / Sector -N |
| tarjeta azul / roja | blue card / red card |
| palanca maestra de la Línea 2 | Line 2 master lever |
| pase de la Línea 4 | Line 4 pass |
| fusible, pila, bengala, manivela | fuse, battery, flare, crank |
| llave de taquilla / llavero | locker key / key ring |
| billete (sencillo) | ticket (single ticket) |
| tornos, persiana, taquilla | turnstiles, shutter, locker |
| andén, vestíbulo | platform, concourse |
| diario, run | journal, run |
| tren directo (DIRECTO -n / ULTIMO) | express train (EXPRESS -n / LAST) |
| megafonía | PA |
| Última Parada | Last Stop |

- **Salas y estaciones:** `room.*` y `name.*` coinciden con la rotulación inglesa de los metros (`ROOM_NAMES.en` y `NAMES.en` de `gen/signLang.ts`), de modo que en un metro inglés la segunda línea de la placa no se repite (un test lo exige). Los nombres propios (Ventas, Tribunal…) no se traducen; los genéricos de los metros `es`/`retro` (Centro Cívico, Estadio…) sí.
- **Texto en cartel:** las comillas son rectas (`"`), la fuente de píxeles no tiene tipográficas; sin tildes ni `ñ` que faltar.
- **Listas:** las que son *variantes* (`wake.lines`, `look.*`, `rummage.*`, `notice.list`…) tienen la misma longitud que en español. Las que son *líneas de un mismo texto* (`sign.message.*`, `graffiti.*`, `tv.message.*`, `exhibit.*`, `examine.*`, `radio.*`) cada idioma las parte como le conviene.
- **La Sala de control «observa»:** cada grabación (`observe.N.lines`) y su versión cambiada (`observe.N.changed`) difieren en pequeños detalles (hora, vía, un fallo gramatical, «NADIE» por «NADA»…); en inglés se rehacen con el mismo efecto (`LEAVE NOTHING BEHIND` → `LEAVE NO ONE BEHIND`).
- **Megafonía:** subtítulos `en` en las frases de los metros `es`, `retro`, `jp` y `soviet` y en las del vagón; las de los metros `us`, `uk` y `ww2` ya hablan inglés y no llevan subtítulo (inglés americano y británico cuentan como el mismo idioma). Lo que se le dice al jugador (`address`, `personal`, `readNote`), las radios, las llamadas y los títulos de las notas se dicen en inglés con la voz `am_onyx` (`tools/gen-announcements.mjs`). 161 clips nuevos.

## Inglés británico (tarea 2)

- **Catálogo:** `src/i18n/en-gb.ts` es el americano (`./en`) con solo lo que cambia (37 claves): ortografía (colour, neighbours, manoeuvring, recognised, learnt, dreamt, energised, Civic Centre), léxico (torch, mobile, mum, rucksack, spanners, biro, dialling tone) y poco más. El resto se hereda: un arreglo en `en` llega a los dos. Si más adelante un texto británico tiene que diferir, se añade su clave en `en-gb.ts`. Un test (`tests/i18n.test.ts`) avisa de americanismos que se cuelen y de que el británico no se aleje demasiado del americano.
- **Glosario:** el del inglés americano salvo flashlight → torch, phone (objetos) → mobile, mom → mum. Las placas y nombres de estación son los de la rotulación inglesa, que ya era británica (`TOILETS`, `CIVIL DEFENCE`, `LIFT`).
- **Notas y documentos (`lore.*`):** son demasiados para copiarlos uno a uno, así que `en-gb.ts` los saca del americano cambiando palabras (`SPELLING`: gray → grey, mom → mum, flashlight → torch…). Un documento nuevo en `en` se escribe con ortografía americana; si usa una palabra que falta en la lista, el test de americanismos avisa.
- **Megafonía:** los subtítulos y lo dirigido al jugador heredan el inglés americano salvo 10 frases con campo `en-gb` en el JSON (Traveller, torch, grey, mobile). Las frases heredadas las lee igualmente la voz británica (`bm_lewis` para lo dirigido al jugador; `bf_emma` y `bm_george` para el resto): clips `en-gb` propios, 161 nuevos. El inglés americano y el británico no se subtitulan entre sí.

## Japonés (tarea 3)

Catálogo en `src/i18n/ja/` (mismas secciones que `es/`, sin variantes regionales). Registro: **`です・ます`** en lo que dice «la empresa» (avisos, notas oficiales, megafonía, radios) y **plano `だ・である`** en lo que habla el narrador al jugador (avisos de pantalla, indicaciones, diario). Sin exclamaciones ni humor; el jugador es «あなた» solo donde el español dice «tú/usted» de forma explícita (notas, megafonía).

| Español | Japonés |
| --- | --- |
| Línea N / Nivel -N / Sector -N | N号線 / 地下N階 / 区画-N (en las placas) · 地下N階区画 (en el texto) |
| tarjeta azul / roja | 青いカード / 赤いカード |
| palanca maestra de la Línea 2 | 2号線のマスターレバー |
| pase de la Línea 4 | 4号線の通行証 |
| fusible, pila, bengala, manivela | ヒューズ, 電池, 発炎筒, クランク |
| llave de taquilla / llavero | ロッカーの鍵 / キーリング |
| billete (sencillo) | 切符 (普通乗車券) |
| tornos, persiana, taquilla | 改札, シャッター, ロッカー |
| andén, vestíbulo | ホーム, コンコース |
| diario, run | 日記, 周回 (N周目) |
| tren directo (DIRECTO -n / ULTIMO) | 直通 -n / 最終 |
| megafonía | 構内放送 |
| Última Parada | 終点 |

- **Salas y estaciones:** `room.*` son los `ROOM_NAMES.ja` de `gen/signLang.ts` y `name.*` son las lecturas de `nameReadings.json` (con `70番通り` como en el cartel): en un metro japonés la segunda línea de la placa y del cartel no se repite (tests en `i18n.test.ts`).
- **Puntuación:** `、。「」・ー` (rango `\u3000-\u30ff`) y ASCII para `: ( ) ! ?` y las cifras. No se usan los signos de ancho completo (`：（）`) para no ampliar la fuente.
- **Fuente:** los 881 kana y kanji del juego salen de `world/kanji.ts` (generado con `node tools/fonts/kanji.mjs <fusion-pixel-12px-monospaced-ja.bdf>`, que ahora lee también `src/i18n/ja/` y `announcementTexts.json`; el `.bdf` está en https://github.com/TakWolf/fusion-pixel-font/releases). **El interfaz (DOM) también los dibuja con la fuente de píxeles:** `ui/pixelFont.ts` mete los glifos de `KANJI` en el TrueType con un ancho de 12 px (dos letras latinas) y la pista de controles no parte palabras (`#hint:lang(ja)` con `word-break: keep-all`). Un test avisa de cualquier carácter del catálogo sin dibujo.
- **Partir líneas:** `wrap` (`ui/examine.ts`, caras de objetos y carteles de `exhibitArt`) parte el japonés entre letras sin abrir línea con `。、」ー・` (kinsoku: baja la letra anterior). `art.*` de las pintadas del exterior elige el tamaño por ancho real, no por número de letras.
- **Megafonía:** `ja` en todos los subtítulos de las frases de los metros `us`, `uk`, `es`, `retro`, `soviet` y `ww2` y del vagón (en el `jp` ya hablan japonés y no llevan subtítulo); `address`, `personal` y `readNoteTr.ja` completos, así que lo dirigido al jugador se dice en japonés con la voz `jm_kumo` (rol `address` de `tools/gen-announcements.mjs`); las radios y los títulos de las notas, en japonés con `jf_alpha`. En el subtítulo japonés las partes se unen sin espacios (`joinIn` en `gen/announcements.ts`). 154 clips nuevos.
- **Rehecho, no calcado:** la grabación «observa» de la Sala de control cambia detalles pequeños (`00:42`→`00:24`, `ホーム`→`ベンチ`, `お忘れ物`→`お忘れ者`, `まもなく`→`まもなぐ`); «Se busca» pasa a `尋ね人`; «Última parada. Todos los viajeros deben bajar del tren» a la fórmula de las estaciones japonesas (`終点です。お客様は全員、電車からお降りください。`); el título del juego es `終点`.
- **Pendiente de jugar y oír:** el tono de la voz japonesa (Kokoro `jf_alpha` / `jm_kumo`) y cómo suena `{nombre}様` con los nombres en katakana; el ancho de los paneles de Opciones y Diario ya se vio en capturas y cabe.

### Para las tareas siguientes (ruso)

- **Decisión del diseñador (2026-12-18):** los nombres genéricos de estación se pronuncian en español (`spokenName('en', 'Estación Central')`) aunque el cartel diga «Central Station» y el locutor sea inglés: queda bien que suene distinto, como si le costase pronunciarlo. No hay que traducir la pronunciación en ningún idioma; solo `ja` y `ru` leen los nombres en su escritura (`nameReadings.json`), como hasta ahora.

## Documentos largos

Los hilos, la prensa y los tablones van en `threads.ts`, `press.ts` y `boards.ts`. Sus marcas (`# `, `## `, `> `, `-- `, `===`, `*rojo*`) se conservan en cada idioma; `tests/narrative.test.ts` comprueba que ningún renglón se salga de la columna y que los asteriscos vayan emparejados.

## Cómo se añade un idioma (resultado de la tarea 0)

Código y diseño en `src/i18n/` (ver `docs/ESTADO.md`, «Traducciones»). Para un idioma `xx` (`en`, `en-gb`, `ja` o `ru`; ya están en `Lang`, `LANG_NAMES` y `LOCALE` de `src/i18n/lang.ts`):

1. **Catálogo:** crear `src/i18n/xx.ts` con `export const xx: Catalog = { … }`, con **exactamente las claves de `es`** (se copia `es` y se traduce; el tipo `Catalog` impide dejar claves sin traducir o inventarlas). Reglas de las entradas: se conservan las `{variables}`; los plurales llevan las formas del idioma (`one`/`few`/`many`/`other`…; `other` siempre); las **listas de variantes** (`wake.lines`, `look.*`, `rummage.*`, `notice.list`…) tienen **el mismo número de variantes**, en el mismo orden, porque la generación elige por índice (las que son líneas de un mismo texto —`sign.message.*`, `graffiti.*`, `tv.message.*`, `exhibit.*`, `examine.*`, `radio.*`— pueden partirse como convenga). `{name}` es el nombre del jugador. Los nombres de estación están en `name.<nombre en español>`; los genéricos se traducen, los propios se repiten.
2. **Registrarlo** en `src/i18n/catalogs.ts` (`CATALOGS: { es, xx }`; la clave `en-gb` se escribe `'en-gb'`). Eso lo hace aparecer en el selector de Opciones y en la detección del idioma del navegador. `tests/i18n.test.ts` comprueba claves, variables y longitud de listas de cada catálogo registrado.
3. **Texto dibujado:** lo que pinta el juego sale del catálogo (`art.*`, `landmark.*`, `plate.*`, `room.*`, `sign.*`, `graffiti.*`…); no hay más que traducir esas claves, y repasar con `?seed=` / `?station=` que nada se sale de su caja. La rotulación de cada metro sigue en el idioma del metro (`gen/signLang.ts`): lo que cambia es la segunda línea. Si hay japonés nuevo: `node tools/fonts/kanji.mjs <.bdf>`.
4. **Megafonía:** en `gen/announcementTexts.json`, el campo `xx` junto a `es` en cada frase (subtítulos); `address`, `personal` y `readNote` (`readNoteTr.xx`) con su `xx` completo para que se digan en ese idioma (si falta alguno se dicen en español). Después **`npm run audio:pa`** (las radios, los títulos de las notas y las llamadas al jugador se graban en el idioma nuevo) y comprobar que pasa `tests/announcements.test.ts`.
5. **Fuente:** si falta algún carácter acentuado o letra, añadirlo en `world/glyphs.ts` (nunca la fuente del navegador).

Nada más: ni la generación ni el guardado dependen del idioma.

### Pendiente que deja la tarea 0 a cada idioma

- Los textos que el código aún trae en español a propósito (señalética del metro, depuración) no se traducen.
- Los rótulos de los costados de los trenes (`DIRECTO -n`, `ULTIMO`) y los carteles del exterior de las ventanillas (`makeNameSign`) siguen el idioma del metro, no el del jugador; si al revisar un idioma conviene, pasarlos por el catálogo.
- El japonés y el ruso necesitan repasar el ancho de los paneles de menús y diario (la fuente es de ancho fijo y los paneles no se redimensionan).
