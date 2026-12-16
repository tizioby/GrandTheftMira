// Impostazioni grafiche, salvate sul dispositivo.
export type Shadows = 'off' | 'low' | 'high';
export interface Settings {
  shadows: Shadows;
  resolution: number; // fattore sul devicePixelRatio (0.5 – 1)
  viewDistance: number; // metri
}

const KEY = 'gtm.settings.v1';
const isMobile = matchMedia('(pointer: coarse)').matches;
const DEFAULTS: Settings = isMobile
  ? { shadows: 'low', resolution: 0.75, viewDistance: 200 }
  : { shadows: 'high', resolution: 1, viewDistance: 300 };

export const settings: Settings = { ...DEFAULTS, ...safeLoad() };
const listeners: (() => void)[] = [];

function safeLoad(): Partial<Settings> {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}
export function saveSettings(patch: Partial<Settings>) {
  Object.assign(settings, patch);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* privato */ }
  listeners.forEach((f) => f());
}
export function onSettingsChange(f: () => void) { listeners.push(f); }
export { isMobile };
