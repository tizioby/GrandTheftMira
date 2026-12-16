import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base relativo: funziona sia in locale sia su GitHub Pages (/GrandTheftMira/)
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { port: 5173 },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Grand Theft Mira',
        short_name: 'GT Mira',
        description: 'Open world in terza persona ambientato a Mira (VE)',
        lang: 'it',
        start_url: './',
        scope: './',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#1b2430',
        theme_color: '#1b2430',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // tutto in cache per giocare offline: codice, mappa a blocchi, modelli, texture
        globPatterns: ['**/*.{js,css,html,png,jpg,webp,json,glb,ktx2,webmanifest}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
});
