import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // './' permite desplegar en itch.io / GitHub Pages sin tocar la ruta base.
  base: './',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 6000 },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // La generación es determinista pero las pruebas de 1.000 semillas con estaciones grandes tardan (más aún en un equipo de CI modesto)
    testTimeout: 300_000,
  },
});
