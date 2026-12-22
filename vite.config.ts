import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';

/** cambia a ogni modifica del codice e a ogni riavvio: il telefono la confronta e si ricarica */
let rev = String(Date.now());
/** versione pubblicata: scritta nel codice e in version.json, che il gioco confronta (src/update.ts) */
const BUILD = new Date().toISOString();
const versionFile = { name: 'gtm-version', apply: 'build' as const, generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => void }) { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v: BUILD }) }); } };
/** solo in sviluppo: riceve i numeri di ?prof dal telefono e li salva in .prof/log.jsonl (src/ui/prof.ts) */
const profLog = {
  name: 'gtm-prof-log',
  handleHotUpdate({ file }: { file: string }) { if (/\/src\/|index\.html$/.test(file)) rev = String(Date.now()); },
  configureServer(server: { middlewares: { use: ((path: string, fn: (req: NodeJS.ReadableStream & { method?: string }, res: { end: () => void }) => void) => void) & ((fn: (req: { url?: string; method?: string; socket: { remoteAddress?: string }; headers: Record<string, unknown> }, res: unknown, next: () => void) => void) => void) } }) {
    // richieste da altri dispositivi (il telefono): per capire cosa carica davvero
    server.middlewares.use((req, _res, next) => {
      const ip = req.socket.remoteAddress ?? '';
      if (!ip.includes('127.0.0.1') && ip !== '::1') { fs.mkdirSync('.prof', { recursive: true }); fs.appendFileSync('.prof/access.log', `${new Date().toISOString()} ${ip} ${req.method} ${req.url} ${String(req.headers['service-worker'] ?? '')}\n`); }
      next();
    });
    // in sviluppo non c'è offline: se il telefono ha ancora l'addetto offline di una versione pubblicata, questo lo cancella e ricarica la pagina vera
    server.middlewares.use('/sw.js', (_req, res) => {
      (res as unknown as { setHeader: (k: string, v: string) => void }).setHeader('Content-Type', 'text/javascript');
      res.end("self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister().then(() => self.clients.matchAll()).then((cs) => cs.forEach((c) => c.navigate(c.url)))));");
    });
    server.middlewares.use('/__prof', (req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        if (req.method === 'POST' && body) { fs.mkdirSync('.prof', { recursive: true }); fs.appendFileSync('.prof/log.jsonl', JSON.stringify({ at: new Date().toISOString(), ...JSON.parse(body) }) + '\n'); }
        (res as { end: (s: string) => void }).end(rev);
      });
    });
  },
};

// base relativo: funziona sia in locale sia su GitHub Pages (/GrandTheftMira/)
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(BUILD) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  // le misure del telefono e i risultati dei test non sono codice: non devono far ricaricare le pagine
  server: { port: 5173, watch: { ignored: ['**/.prof/**', '**/test-results/**', '**/dist/**'] } },
  plugins: [
    profLog,
    versionFile,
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
        globIgnores: ['**/version.json'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
});
