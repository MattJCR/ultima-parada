# Despliegue

Estado a 2026-12-18: **el paquete está listo y probado en local, pero no se ha publicado en ningún sitio.** Elegir destino y subirlo lo decide el diseñador (ver «Antes de subir»).

El juego es una web estática: `npm run build` deja todo en `dist/` y sirve cualquier hosting estático. Todas las rutas son relativas (`base: './'` en `vite.config.ts`), así que funciona igual en la raíz de un dominio, en una subcarpeta o dentro del iframe de itch.io.

## Generar el paquete

```bash
npm ci
npm run package     # compila (tsc + vite build) y crea release/ultima-parada-<versión>.zip
```

- `release/` está fuera de git. El zip lleva `index.html` en la raíz (lo que pide itch.io), se genera siempre igual desde el mismo `dist/` y el script imprime su `sha256`.
- Tamaño actual: **7,8 MB el zip, 15 MB descomprimido, 985 archivos** (el GDD pide menos de 30 MB: sobra). El JavaScript pesa 5,6 MB (2 MB comprimido) porque lleva las tablas de texto y los kanji; no hace falta dividirlo.
- La versión sale de `package.json` (`0.0.1`); súbela antes de publicar una versión nueva.

## Qué hay en la versión publicada

- **Sin depuración de ningún tipo:** `window.__game`, la superposición F1 y los parámetros `?seed=` y `?station=` existen solo en desarrollo (`npm run dev`); en la versión publicada no hay parámetro que los active, y `?seed=` tampoco puede pisar el guardado de nadie.
- **Si el navegador no puede (sin WebGL 2 o sin WebAssembly)**, en vez de quedarse en «Cargando…» dice que hace falta un navegador reciente.
- **Guardado** en `localStorage` (partida y ajustes en claves distintas), versionado: al cambiar la forma de `SaveData` hay que subir `SAVE_VERSION` y añadir migración (`core/save.ts`). Cada origen (dominio) tiene su propio guardado: cambiar de dominio empieza de cero.
- **Licencias** en `licenses/` (se copian a `dist/`): fuente Fusion Pixel (OFL) y `THIRD-PARTY-NOTICES.txt` (three, Rapier, voces). Si se añade una dependencia o un recurso de terceros, apuntarlo ahí.
- `npm audit --omit=dev`: 0 vulnerabilidades (2026-12-18).

## Destinos

### itch.io (juego HTML5)

1. Crear el proyecto en itch.io con tipo **HTML**.
2. Subir `release/ultima-parada-<versión>.zip` y marcar «This file will be played in the browser».
3. Ajustes de la página: _Embed options_ → _Click to launch in fullscreen_ o un marco de 1280×720 o mayor, y activar el botón de pantalla completa. Dentro del iframe, Pointer Lock lo concede itch.io tras el primer clic.
4. Probar la página en privado (visibilidad _Draft_ o _Restricted_) antes de hacerla pública.

### Cloudflare Pages / Netlify

- Comando de compilación: `npm run build` · directorio de salida: `dist` · Node 22.12 o superior.
- `public/_headers` ya está en `dist/`: lo que lleva hash (`assets/index-*`) se cachea un año y lo demás se revalida siempre, para que una versión nueva no mezcle audio o modelos viejos. HTTPS lo ponen ellos.
- Despliegue automático por cada push, con URL de vista previa por rama (necesita repositorio en GitHub: hoy el proyecto no tiene commits ni remoto, por decisión del diseñador).

### GitHub Pages

Activo en https://mattjcr.github.io/ultima-parada/ (repositorio público). `.github/workflows/pages.yml` compila (`npm run build`) y publica `dist/` en cada push a `main`; también se puede lanzar a mano desde la pestaña Actions. `base: './'` evita tocar la configuración; `_headers` no se aplica (GitHub pone su propia caché de ~10 min).

## Antes de subir

Hecho (2026-12-18):

- [x] `npm run lint`, `format:check`, `typecheck`, `npm test` y `npm run build` limpios (los mismos pasos que `.github/workflows/ci.yml`). Los tiempos máximos de las pruebas de 1.000 semillas suben a 300 s para que un equipo de integración modesto no las corte.
- [x] Build de producción servido con `vite preview` y abierto en Chrome: arranca en el título, sin errores ni avisos en consola, carga `kit.glb`, sin `__game`, y `?seed=`, `?station=` y `?debug` se ignoran.
- [x] Descarga inicial por debajo de 30 MB, sin Draco ni KTX2.
- [x] Avisos de licencias de terceros incluidos.

**Pendiente, y solo puede hacerlo una persona:**

- [ ] **Elegir destino** (itch.io o Cloudflare Pages) y **confirmar la subida**.
- [ ] Jugarlo con ratón y altavoces reales: nada de lo del GDD sobre cómo se siente (Sombra, aguante, pila, mezcla de audio) está comprobado (ver `ESTADO.md`).
- [ ] Probar en **Firefox y Safari** de escritorio (solo se ha visto en Chrome) y en un portátil modesto (render, sombras de la linterna y horneado de luz al cargar cada estación: ≈ 1,5 s en una RTX 4080).
- [ ] Comprobar en el sitio real, con HTTPS: captura del puntero, audio tras el primer clic, mando y pantalla completa.
- [ ] Revisar el ritmo de la run de 60 min (decidido por el diseñador; el GDD dice 20) y los textos provisionales de las notas (`gen/lore.ts`), que es lo que va a leer el jugador.

## Si hay que retirar una versión

Subir otra y, en itch.io, borrar el zip anterior. Los guardados de los jugadores siguen siendo válidos mientras `SAVE_VERSION` se mantenga o tenga migración.
