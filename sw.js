/* VBScout Service Worker
   ---------------------------------------------------------
   Strategia anti-cache-vecchia (il problema che avevi con VBJump):
   - Quando aggiorni l'app, cambia SOLO il numero di CACHE_VERSION qui sotto.
     Il vecchio cache verrà cancellato automaticamente al primo avvio.
   - HTML, CSS e JS dell'app usano "network-first": prendono sempre la versione
     più recente se sei online, e usano la copia salvata solo offline.
   - Icone, librerie e font usano "cache-first" per velocità.
   - Tutti i percorsi sono RELATIVI: funziona in qualunque cartella del repo.
*/

const CACHE_VERSION = 'vbscout-v40';     // <-- incrementa (v38, v39...) ad ogni aggiornamento
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './logo.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  // codice dell'app (diviso in file)
  './css/style.css',
  './css/extras.css',
  './css/scout-clean.css',
  './css/welcome.css',
  './css/match-tools.css',
  './js/01-i18n.js',
  './js/02-model.js',
  './js/03-db.js',
  './js/04-core.js',
  './js/05-data.js',
  './js/06-license.js',
  './js/07-teams.js',
  './js/08-match.js',
  './js/09-roster.js',
  './js/10-scout.js',
  './js/11-video.js',
  './js/12-stats-core.js',
  './js/13-stats-metrics.js',
  './js/14-stats-view.js',
  './js/15-report.js',
  './js/16-map.js',
  './js/17-export.js',
  './js/18-app.js',
  './js/19-extras.js',
  './js/20-scout-clean.js',
  './js/21-welcome-drawer.js',
  './js/22-match-tools.js',
  './vendor/jspdf.umd.min.js',      // report PDF anche offline
  './vendor/html2canvas.min.js',
  // font locali (prima arrivavano da Google Fonts: offline non erano garantiti)
  './vendor/fonts/manrope-latin.woff2',
  './vendor/fonts/saira-condensed-500-latin.woff2',
  './vendor/fonts/saira-condensed-600-latin.woff2',
  './vendor/fonts/saira-condensed-700-latin.woff2',
  './vendor/fonts/saira-condensed-800-latin.woff2'
];

// --- install: precarica l'app shell ---
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())   // attiva subito la nuova versione
  );
});

// --- activate: cancella le cache vecchie ---
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// --- fetch ---
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // solo file della nostra app: YouTube ecc. vanno direttamente in rete
  // (cache-first su script esterni rischia di tenere versioni vecchie, es. YouTube IFrame API)
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isHTML = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');
  // codice dell'app (css/ e js/): sempre aggiornato se online, così non si mescolano versioni
  const isAppCode = /\/(css|js)\/[^/]+\.(css|js)$/.test(url.pathname);

  if (isHTML || isAppCode) {
    // network-first: sempre l'ultima versione se online
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then(r => r || (isHTML ? caches.match('./index.html') : undefined)))
    );
  } else {
    // cache-first per file statici (icone, librerie, font)
    event.respondWith(
      caches.match(req).then(cached =>
        cached || fetch(req).then(res => {
          if (res.ok) {   // non salvare in cache risposte di errore (404, 500...)
            const copy = res.clone();
            caches.open(CACHE_VERSION).then(c => c.put(req, copy));
          }
          return res;
        })
      )
    );
  }
});

// Permette alla pagina di forzare l'aggiornamento immediato
self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});