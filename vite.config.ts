import { defineConfig } from 'vite';

// base relativo: funziona sia in locale sia su GitHub Pages (/GrandTheftMira/)
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { port: 5173 },
});
