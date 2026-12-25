'use strict';
/* Çevrimdışı çalışma. Sayfa: önce ağ (4 sn), olmazsa kayıtlı kopya. Sürüm numaralı dosyalar: önce kayıt. */
const V = 'oyun-12251949', KOK = new URL('./', location).href;
const DOS = ['./', 'manifest.webmanifest', 'icon.png', ...['ekran-stil.css', 'ekran-gorsel.css', 'ekran-yazi.css', 'taslar.js', 'peerjs.min.js', 'ekran-ag.js', 'ekran-ortak.js', 'ekran-sahne.js', 'ekran-tahta.js', 'ekran-amiral.js', 'ekran-kart.js', 'ekran-tas.js', 'ekran-tapu.js', 'isci.js', 'ortak.js', 'oda.js', 'oyun-tahta.js', 'oyun-kart.js', 'oyun-tas.js', 'oyun-tapu.js', 'oyun-fizik.js', 'oyun-salon.js', 'oyun-basket.js', 'oyun-sozcuk.js', 'ekran-salon.js', 'ekran-basket.js'].map((f) => f + '?v=12251949')];
addEventListener('install', (e) => { skipWaiting(); e.waitUntil(caches.open(V).then((c) => c.addAll(DOS.map((u) => new Request(u, { cache: 'reload' }))))); });
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('oyun-') && x !== V).map((x) => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(KOK) || /\/(events|saglik)$/.test(u.pathname)) return;
  if (e.request.mode === 'navigate') {
    const ag = fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(V).then((c) => c.put('./', k)); } return r; });
    e.respondWith(Promise.race([ag, new Promise((r) => setTimeout(r, 4000))]).catch(() => null).then(async (r) => (r && r.ok ? r : (await caches.match('./')) || ag)));
  } else if (u.search.includes('v=') || /icon|manifest/.test(u.pathname)) e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
