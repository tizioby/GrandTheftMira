// Aggiornamento forzato: il gioco salvato per l'offline passerebbe alla versione nuova solo dopo
// aver riscaricato tutto (25 MB, sul telefono anche più riaperture). Qui si chiede al sito l'ultima
// versione (version.json, mai in cache): se è diversa si buttano copia offline e addetto e si ricarica.
// Senza rete non succede niente e si gioca offline.
declare const __BUILD__: string;

const KEY = 'gtm-agg';

async function check() {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const { v } = await r.json() as { v: string };
    if (!v || v === __BUILD__) { sessionStorage.removeItem(KEY); return; }
    // una sola volta per versione: se il sito non è ancora allineato non si ricarica all'infinito
    if (sessionStorage.getItem(KEY) === v) return;
    sessionStorage.setItem(KEY, v);
    const regs = await navigator.serviceWorker?.getRegistrations() ?? [];
    await Promise.all(regs.map((g) => g.unregister()));
    if ('caches' in self) for (const k of await caches.keys()) await caches.delete(k);
    location.reload();
  } catch { /* offline */ }
}

if (import.meta.env.PROD) {
  check();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setInterval(check, 5 * 60_000);
}
