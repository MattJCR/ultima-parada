# Última Parada

Terror PSX en primera persona, roguelite de runs de 60 min, en navegador. El diseño completo está en
`Última Parada — Documento de diseño (GDD).md` (fuente de verdad; si el código y el GDD discrepan, pregunta).

## Stack
Three.js + TypeScript + Vite · Rapier (`@dimforge/rapier3d-compat`) · Vitest · ESLint + Prettier.
Blender → `.glb`: kit de piezas de arte (`public/assets/models/kit.glb`); la arquitectura de las estaciones se genera con cajas.

## Comandos
- `npm run dev` — servidor de desarrollo (`?seed=1234` fuerza una partida nueva con esa semilla y entra sin pasar por el título; `?ending=ja` enseña el final en ese idioma)
- `npm test` · `npm run lint` · `npm run typecheck` · `npm run format` · `npm run build`
- `npm run package` — build + `release/*.zip` para itch.io; guía de despliegue en `docs/DESPLIEGUE.md`. La versión publicada **no tiene depuración** (F1, `?seed=` y `?station=` solo con `npm run dev`)
- `npm run audio:pa` — regenera los clips de voz de la megafonía (voces neuronales locales + ffmpeg; la primera vez, `npm run setup:tts`); **obligatorio al cambiar `gen/announcementTexts.json`, `gen/nameReadings.json` o `gen/names.json`** (un test lo exige)
- `npm run art:kit` — regenera `kit.glb` con Blender 4.2 sin ventana (variable `BLENDER` si no lo encuentra); **obligatorio al cambiar `tools/blender/kit.py` o `corpses.py`** (cuerpos y miembros). Los nombres de pieza van también en `world/kitSpec.ts`
- `npm run art:pictures` — regenera con Blender las imágenes de teles, carteles, fotos y cuadros (`public/assets/textures/pictures/`); **obligatorio al cambiar `tools/blender/pictures.py`**
- `node tools/fonts/kanji.mjs <fusion-pixel-12px-monospaced-ja.bdf>` — regenera los kanji y kana (`world/kanji.ts`: carteles e interfaz; lee `src/i18n/ja/` y `gen/announcementTexts.json`); **obligatorio al añadir texto japonés** (un test lo exige)
- `npm run validate:seeds [cuántas] [primera]` — genera esos mundos, comprueba sus reglas y construye todas sus estaciones
- `npm run measure:runs [semillas]` — informe de ritmo por simulación (`tools/pacing/model.ts`); repítelo al cambiar layout, trenes, atajos o fusibles

## Reglas
- **Nunca `Math.random()`**: usa `src/core/prng.ts` (`Random`, `runSeed`, `subSeed`). ESLint lo prohíbe.
  `worldSeed` → macro (grafo, llaves); `runSeed = hash(worldSeed, run)` → micro (trenes, consumibles).
- Generación macro (`gen/world.ts`): grafo → candados y llaves → layout, validada con `validateWorld`; el catálogo `gen/modules.ts` es el contrato con los `.glb` (huella y conectores).
- `gen/` es la única capa que conoce las semillas; `world/` y el resto solo recorren lo generado.
- Todo material del mundo pasa por `createPsxMaterial` / `applyPsx` (`src/render/psxMaterial.ts`).
  Texturas con `psxTexture()` (nearest al ampliar, mipmaps al reducir —desviación del GDD, ver `docs/ESTADO.md`—, 64–128 px).
- Los cambios en la generación exigen test Vitest: 1.000 semillas con salida alcanzable (BFS).
- `SaveData` está versionado: al cambiar su forma sube `SAVE_VERSION` y añade migración en `core/save.ts`.
- Valores de tensión/fases/niebla son de partida y se iteran en pruebas; centralízalos en `core/tension.ts`.
- Enemigos (fase 2): solo está la Sombra (`systems/shadow.ts`, petición del usuario); el resto queda fuera de la v1, pero no cierres puertas: malla de navegación, eventos de ruido, escondites.

- **Todo texto del jugador sale del catálogo** (`src/i18n/`: `t('clave', {…})`), nunca una cadena suelta en el código; la generación guarda ids o índices y el texto se resuelve al mostrarlo (no cambia con el idioma). Los textos dibujados en texturas llevan el idioma en la clave de caché (`world/drawnText.ts`). Cómo se añade un idioma y estado de las traducciones: `docs/TRADUCCIONES.md`.
- **Cada tarea terminada y revisada se sube** (commit y push a `main`; decisión del diseñador, 2026-12-18): con lint, typecheck, tests y build en verde.
- **Mantén `docs/ESTADO.md` al día**: al terminar o empezar un sistema, actualiza su estado y las desviaciones respecto al GDD.
- **Encargo abierto «Enganche y narrativa»** (diseñador, 2026-12-18): primeros minutos, pregunta y promesa, personajes recurrentes, relatos largos, anticipación, decisiones y progreso visible. Objetivo, plan y reglas en `docs/ENGANCHE.md`: léelo antes de tocar narrativa, notas, radios, teles, la Calma o la Sombra.

## Estructura
`src/core` bucle, PRNG, tensión, run, guardado · `src/render` renderer PSX · `src/gen` tipos y (futuro)
generador · `src/world` estaciones/módulos · `src/player` · `src/systems` · `src/ui` · `tests/` · `tools/`.

## Depuración (F1)
Overlay con semilla, tensión, reloj, FPS, lo que hay en la estación y la lista de estaciones por nivel. `1-5` viaja a ese nivel (repetir: otra estación del mismo; también desde el tren), `0` vuelve al banco del despertar, `[`/`]` ±30 s de reloj, `J/K/N/L` jitter/afín/mipmaps/dithering, `B` brillo mínimo, `G` grafo de la red, `V` layout de estación (`,` `.` cambian de estación), `M` silenciar audio (con F1 abierto; sin él, M abre el diario), `P` oír el siguiente sonido del catálogo, `O` forzar un anuncio de megafonía, `Y` que la megafonía llame al jugador por su nombre, `H` invocar a la Sombra.
