// =====================================================================
//  Puschel – Service Worker: macht das Spiel offline spielbar.
//  Beim ersten Öffnen werden alle Dateien auf dem Gerät gespeichert.
//  Mit Internet holt er immer die neueste Fassung (z. B. neue Level),
//  ohne Internet nimmt er die gespeicherte.
// =====================================================================
const CACHE = 'puschel-v6';
const DATEIEN = [
  './', './spiel.html', './manifest.webmanifest',
  './css/spiel.css',
  './js/elemente.js', './js/spiel.js', './js/start.js',
  './levels/alle_level.js', './js/musik.js',
  './musik/musik_start.mp3', './musik/musik_wiese.mp3', './musik/musik_sonnenblumen.mp3',
  './musik/musik_winter_wiese.mp3', './musik/musik_winter_hof.mp3', './musik/musik_winter_bach.mp3', './musik/musik_winter_abend.mp3',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon.png',
  ...['baum', 'biene', 'biene_vorn', 'erde', 'fahnen_stern', 'feuer_seite', 'feuer_seite_blinzeln', 'feuer_vorn', 'feuer_vorn_blinzeln',
      'gras_kante', 'hintergrund_abendwiese', 'hintergrund_bachtal', 'hintergrund_sonnenblumen', 'hintergrund_wiese',
      'igel', 'igel_vorn', 'kaefer', 'kaefer_vorn', 'kiste', 'nest_hinten', 'nest_vorn',
      'puschel_seite', 'puschel_seite_blinzeln', 'puschel_vorn', 'puschel_vorn_blinzeln',
      'schnecke', 'schnecke_vorn', 'sprungpilz', 'stein', 'stern',
      // Welt 2 – Winter
      'hintergrund_winter_wiese', 'hintergrund_winter_bachtal', 'hintergrund_winter_sonnenblumen', 'hintergrund_winter_abendwiese',
      'erde_winter', 'stein_winter', 'schnee_kante', 'eisblock', 'tanne', 'sprungpilz_winter',
      'hase', 'hase_vorn', 'eule', 'eule_vorn', 'eule_2', 'eule_3', 'eule_vorn_2', 'eule_vorn_3', 'fuchs', 'fuchs_vorn', 'muetze_vorn', 'muetze_seite'].map(n => './bilder/' + n + '.webp'),
];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys()
    .then(namen => Promise.all(namen.filter(n => n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Erst im Netz nachsehen (kurz warten), sonst die gespeicherte Datei nehmen
self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const netz = await Promise.race([
        fetch(req, { cache: 'no-cache' }),
        new Promise((_, nein) => setTimeout(() => nein(new Error('zu langsam')), 4000)),
      ]);
      if (netz && netz.ok) cache.put(req, netz.clone());
      return netz;
    } catch (_) {
      const alt = await cache.match(req, { ignoreSearch: true });
      if (alt) return alt;
      if (req.mode === 'navigate') return (await cache.match('./spiel.html')) || Response.error();
      return Response.error();
    }
  })());
});
