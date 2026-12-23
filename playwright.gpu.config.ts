// Gli stessi test con la scheda grafica vera e due copie insieme (con quattro le connessioni locali si bloccano).
import base from './playwright.config';
const gpu = { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] };
export default { ...base, workers: 2, fullyParallel: true, webServer: { ...(base.webServer as object), command: 'npm run preview' }, projects: base.projects!.map((p) => ({ ...p, use: { ...p.use, launchOptions: gpu } })) };
