'use strict';
/* Web Worker: oda çekirdeğini ve botları telefonun içinde çalıştırır. Ayrı iş parçacığında olduğu için
 * satranç botu düşünürken ekran takılmaz. Dosyalar Node ile aynı; aşağıdaki küçük 'require' onları tarayıcıda yükler. */
const surum = location.search, yuk = {}, DOS = ['ortak', 'taslar', 'oyun-tahta', 'oyun-kart', 'oyun-tas', 'oyun-tapu', 'oyun-fizik', 'oyun-sozcuk', 'oyun-salon', 'oyun-basket', 'oda'];
const kripto = { randomInt(a, b) { if (b === undefined) { b = a; a = 0; } const n = b - a, sn = Math.floor(2 ** 32 / n) * n, u = new Uint32Array(1); do crypto.getRandomValues(u); while (u[0] >= sn); return a + u[0] % n; } }; // sınır üstünü atmak yanlılığı önler
const mod = {}, kaynak = {};
function iste(ad) { ad = ad.replace('./', ''); if (ad === 'crypto') return kripto; if (!mod[ad]) { const m = { exports: {} }; new Function('module', 'exports', 'require', kaynak[ad] + '\n//# sourceURL=' + ad + '.js')(m, m.exports, iste); mod[ad] = m.exports; } return mod[ad]; }
let merkez = null; const bag = {};
const hazir = (async () => { await Promise.all(DOS.map(async (d) => { const r = await fetch(d + '.js' + surum); if (!r.ok) throw new Error(d); kaynak[d] = await r.text(); })); const hz = Number(new URLSearchParams(surum).get('hiz')) || 1; merkez = iste('./oda')({ GRACE_MS: 180_000, HIZ: hz }); setInterval(merkez.tick, 100); })();
onmessage = async ({ data: d }) => {
  try { await hazir; } catch { return postMessage({ t: 'cevap', id: d.id, kod: 500, cevap: { error: 'Oyun dosyaları yüklenemedi. Sayfayı yenile.' } }); }
  if (d.t === 'komut') { const r = merkez.komut(d.m); postMessage({ t: 'cevap', id: d.id, ...r }); }
  else if (d.t === 'bagla') { bag[d.kanal]?.(); bag[d.kanal] = merkez.bagla(d.token, (v) => postMessage({ t: 'gorunum', kanal: d.kanal, v }), () => postMessage({ t: 'degisti', kanal: d.kanal })); }
  else if (d.t === 'kopar') { bag[d.kanal]?.(); delete bag[d.kanal]; }
};
