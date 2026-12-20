import { defineConfig, devices } from '@playwright/test';

// Il test di fumo gira sulla build di produzione (vite preview).
export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  workers: 1, // la grafica emulata satura il processore: con piu' copie insieme l'avvio supera il tempo limite
  use: { baseURL: 'http://localhost:4173/' },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } },
    { name: 'iphone', use: { ...devices['iPhone 15 landscape'], browserName: 'chromium', launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } },
  ],
});
