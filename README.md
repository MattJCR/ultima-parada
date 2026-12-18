# Última Parada

Terror PSX en primera persona, roguelite y en el navegador. Despiertas en un metro vacío y tienes que encontrar la salida a lo largo de muchas runs: cada run reinicia el mundo, pero conservas lo que has aprendido (códigos, rutas, salas de control) y algunos desbloqueos. La ironía: quieres subir a la superficie, pero cada puerta que abres te lleva más abajo. Los trenes vacíos te mueven entre estaciones, la luz se apaga con el reloj y hay algo que te sigue en la oscuridad.

Runs de 60 minutos (provisional; el GDD pide 20). Diseño completo en el GDD (`.md` de esta carpeta). **Jugar:** https://mattjcr.github.io/ultima-parada/

```bash
npm install
npm run dev      # http://localhost:5173  (título; ?seed=42 entra directo)
npm run build    # genera dist/ (web estática, apta para itch.io)
npm run package  # build + release/ultima-parada-<versión>.zip para itch.io (no sube nada)
```

Requiere Node ≥ 22.12.

## Controles

Ratón para mirar y clic para capturarlo · WASD · Shift correr · C agacharse · E interactuar · F linterna · R pila · Q bengala · M diario y mapa · Tab inventario · X reloj. Las teclas se reasignan en Opciones; también funciona con mando. La depuración (F1, `?seed=`, `?station=`) solo existe con `npm run dev`.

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

## Licencia

Todos los derechos reservados: no se permite el uso comercial ni retribuido, copiar, modificar ni redistribuir sin autorización escrita, ni usar el proyecto para entrenar o alimentar modelos de IA. Solo está permitido jugarlo gratis y consultar el código. Detalle en [LICENSE](LICENSE); los componentes de terceros conservan sus licencias (`public/licenses/`).
