# Última Parada

Terror PSX en primera persona con runs de 60 minutos (provisional; el GDD pide 20), en el navegador. Diseño completo en el GDD (`.md` de esta carpeta).

```bash
npm install
npm run dev      # http://localhost:5173  (título; ?seed=42 entra directo)
npm run build    # genera dist/ (web estática, apta para itch.io)
npm run package  # build + release/ultima-parada-<versión>.zip para itch.io (no sube nada)
```

Requiere Node ≥ 22.12.

## Controles

Ratón para mirar y clic para capturarlo · WASD · Shift correr · C agacharse · E interactuar · F linterna · R pila · Q bengala · M diario y mapa · Tab inventario · X reloj. Las teclas se reasignan en Opciones; también funciona con mando. F1 abre la depuración.

## Comprobaciones y herramientas

| Comando | Para qué |
| --- | --- |
| `npm test` · `npm run lint` · `npm run typecheck` · `npm run format` | Tests, ESLint, tipos y Prettier |
| `npm run validate:seeds [cuántas] [primera]` | Genera esos mundos, comprueba sus reglas y construye todas sus estaciones |
| `npm run measure:runs [semillas]` | Informe de ritmo por simulación |
| `npm run art:kit` | Regenera `kit.glb` con Blender 4.2 |
| `npm run art:pictures` | Regenera las imágenes de teles, carteles y cuadros |
| `node tools/fonts/kanji.mjs <fuente.bdf>` | Regenera los kanji de los carteles ([Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font) 12 px, OFL; licencias en `public/licenses/`) |
| `npm run package` | Compila y empaqueta `dist/` en un zip listo para subir (guía: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)) |
| `npm run audio:pa` | Regenera las voces de la megafonía (la primera vez, `npm run setup:tts`) |

## Estado

El juego se puede terminar de punta a punta, pero **falta jugarlo y oírlo de verdad**, probarlo en otros equipos y navegadores, y publicarlo. Sistema por sistema: [docs/ESTADO.md](docs/ESTADO.md).
