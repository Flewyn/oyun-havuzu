'use strict';
/* Basket Atışı: kurucu topu istediği yere koyup atar. Girerse, atışta olan özelliklerle (duvar, yer, panya, taşma)
 * birlikte bir görev olur; sıradaki herkes aynı yerden, aynı özelliklerle sokmaya çalışır. Yapamayan bir harf alır. */
const { need, rnd, range } = require('./ortak');
const B = require('./oyun-fizik').basket;
const OZ = ['duvar', 'arka', 'yer', 'pota', 'tasma'], KEL = { 3: 'TOP', 4: 'POTA', 6: 'BASKET' };
const gauss = () => (rnd(1000) + rnd(1000) + rnd(1000) - 1498.5) / 500;
function simule(x, y, a, p, yol) {
  const r = a * Math.PI / 180, v = B.VMAX * p / 100, b = B.at(x, y, Math.cos(r) * v, Math.sin(r) * v); let n = 0; if (yol) yol.push(Math.round(x), Math.round(y), 0);
  while (B.adim(b)) if (yol && ++n % 5 === 0) yol.push(Math.round(b.x * 2) / 2, Math.round(b.y * 2) / 2, Math.round(b.a * 10) / 10); return b;
}
const ozellik = (b) => OZ.filter((k) => b.L.some((l) => l[1] === k));
const basket = {
  id: 'basket', min: 2, max: 6, simule, ozellik,
  create(n, o, start) { return { n, o, no: 0, t: start, kur: start, gorev: null, sira: [], harf: Array(n).fill(0), kel: KEL[o.harf], x: 420, y: B.YUK, last: null, atis: 0 }; },
  sag: (G) => range(G.n).filter((i) => G.harf[i] < G.kel.length),
  sonra(G, s) { do s = (s + 1) % G.n; while (G.harf[s] >= G.kel.length); return s; },
  nisanMs: () => 1300, nisan: (G, s, m, f) => ({ x: G.gorev ? G.x : m.x, cek: f > .3 ? 1 : 0, a: Math.round(m.a), p: Math.round(m.p * Math.min(1, Math.max(0, f - .3) * 1.7)) }),
  turn: (G) => (G.over ? [] : [G.t]),
  uygun: (G, oz) => { const g = G.gorev.oz; return g.every((k) => oz.includes(k)) && (!G.o.siki || oz.length === g.length); },
  yeniKur(G) { G.gorev = null; G.kur = basket.sonra(G, G.kur); G.t = G.kur; },
  act(G, s, m) {
    need(s === G.t, 'Sıra sende değil.'); need(Number.isFinite(m.a) && Number.isFinite(m.p), 'Bozuk hamle.'); const p = Math.max(8, Math.min(100, m.p)), a = ((m.a % 360) + 360) % 360;
    if (!G.gorev) { need(Number.isFinite(m.x) && m.x >= 40 && m.x <= B.W - 20, 'Sahanın içinde bir yer seç.'); G.x = Math.round(m.x); }
    const yol = [], b = simule(G.x, G.y, a, p, yol), oz = ozellik(b); G.no++; G.atis++; let tur, harf = 0;
    if (!G.gorev) { if (b.gir) { G.gorev = { x: G.x, y: G.y, oz, s }; tur = 'gorev'; G.sira = []; for (let i = basket.sonra(G, s); i !== s; i = basket.sonra(G, i)) G.sira.push(i); G.t = G.sira.shift(); } else { tur = 'kacti'; G.kur = s; basket.yeniKur(G); } }
    else { const ok = b.gir && basket.uygun(G, oz); tur = ok ? 'tamam' : b.gir ? 'eksik' : 'kacti'; if (!ok) { harf = 1; G.harf[s]++; } if (G.sira.length) G.t = G.sira.shift(); else basket.yeniKur(G); }
    G.last = { s, x: G.x, y: G.y, a, p, yol, olay: b.L, gir: b.gir, oz, tur, harf, ist: tur !== 'gorev' && (tur === 'tamam' || harf) ? (G.gorevSon || []) : null }; if (G.gorev) G.gorevSon = G.gorev.oz; if (tur === 'gorev') G.gorevSon = oz; G.anim = yol.length / 3 * 5 * B.DT * 1000 + 1700;
    const L = basket.sag(G); if (L.length === 1) G.over = { win: L, text: `Diğerleri ${G.kel} kelimesini tamamladı.` }; else if (G.atis >= G.n * 45) { const k = Math.min(...G.harf); G.over = { win: L.filter((i) => G.harf[i] === k), text: 'Atış sınırı doldu, en az harfi olan kazandı.' }; }
  },
  view: (G) => ({ no: G.no, t: G.t, kur: G.kur, gorev: G.gorev, harf: G.harf, kel: G.kel, x: G.x, y: G.y, sira: G.sira, siki: !!G.o.siki, last: G.last }),
  ara(x, y, kosul, deneme) { let en = null; for (let i = 0; i < deneme; i++) { const a = rnd(1800) / 10, p = 24 + rnd(620) / 10, b = simule(x, y, a, p); if (b.gir) { const v = kosul(ozellik(b), b); if (v > 0 && (!en || v > en.v)) { en = { a, p, v }; if (v >= 9) break; } } } return en; },
  saglam(x, y, h, kosul) { let k = 0; for (const [da, dp] of [[.6, 0], [-.6, 0], [0, .6], [0, -.6]]) { const b = simule(x, y, h.a + da, h.p + dp); if (b.gir && kosul(ozellik(b), b) > 0) k++; } return k; },
  bot(G, s, lv) {
    let x, y, h = null; if (G.gorev) { x = G.x; y = G.y; const f = (oz) => (basket.uygun(G, oz) ? 1 : 0); let ek = -1; for (let i = 0; i < [3, 6, 10][lv]; i++) { const q = basket.ara(x, y, (oz) => (f(oz) ? 9 : 0), 700); if (!q) continue; const k = basket.saglam(x, y, q, f); if (k > ek) { ek = k; h = q; } if (k === 4) break; } }
    else { let ek = -1; for (let i = 0; i < 3; i++) { const X = lv && rnd(5) === 0 ? 960 + rnd(170) : 80 + rnd(680), Y = B.YUK, q = basket.ara(X, Y, (oz) => 1 + (lv && rnd(3) === 0 ? oz.length : 0) + (oz.length === lv ? 2 : 0), 260); if (!q) continue; const k = basket.saglam(X, Y, q, () => 1) + rnd(2); if (k > ek) { ek = k; h = q; x = X; y = Y; } } x = x ?? 500; y = B.YUK; }
    h = h || { a: x > 860 ? 115 : 60, p: 50 }; const sp = [1.1, .5, .2][lv]; return { a: h.a + gauss() * sp, p: Math.max(8, Math.min(100, h.p + gauss() * sp)), x, y };
  },
};
module.exports = { basket };
