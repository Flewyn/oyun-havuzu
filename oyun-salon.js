'use strict';
/* Tavla, Kelime Tahtası, Mini Bilardo, Tank Savaşı. Arayüz ortak.js'te anlatılıyor. */
const { Hata, need, rnd, pick, shuffle, range, isInt } = require('./ortak');
const F = require('./oyun-fizik');
const gauss = () => (rnd(1000) + rnd(1000) + rnd(1000) - 1498.5) / 500; // yaklaşık normal dağılım, sapma ~1

/* ================= TAVLA =================
 * b[i] > 0: koltuk 0'ın taşı (23'ten 0'a gider), < 0: koltuk 1'in taşı (0'dan 23'e).
 * Kurallar oyuncunun gözünden konumla yazılı: 25 = kırık (bar), 24..1 haneler, 0 = toplanmış. */
const T_BAS = [0, 0, 0, 0, 0, 5, 0, 3, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];
const tavla = {
  id: 'tavla', min: 2, max: 2,
  create(n, o) { const G = { n, o, no: 0, hand: 0, hands: o.el, total: [0, 0], ilk: -1 }; tavla.kur(G); return G; },
  kur(G) {
    G.b = range(24).map((i) => T_BAS[i] - T_BAS[23 - i]); G.bar = [0, 0]; G.off = [0, 0]; G.hand++; G.sum = null; G.last = null; G.msg = ''; G.geri = null; G.no++;
    let a, c; do { a = 1 + rnd(6); c = 1 + rnd(6); } while (a === c); // açılış zarı: büyük atan başlar
    G.t = G.ilk >= 0 ? G.ilk : a > c ? 0 : 1; G.acilis = G.ilk < 0 ? [a, c] : null;
    if (G.ilk < 0) { G.zar = [Math.max(a, c), Math.min(a, c)]; tavla.zarla(G); G.anim = 1500; } else { G.zar = null; G.d = []; G.ph = 'zar'; }
  },
  ix: (s, p) => (s ? 24 - p : p - 1),
  say(S, s, p) { if (p === 25) return S.bar[s]; const v = S.b[tavla.ix(s, p)]; return s ? -v : v; }, // benim taşım artı, rakibinki eksi
  kopya: (S) => ({ b: S.b.slice(), bar: S.bar.slice(), off: S.off.slice() }),
  yapar(S, s, p, z) { // p konumundan z ile oynanabilir mi
    if (tavla.say(S, s, p) < 1 || (S.bar[s] && p !== 25)) return false; const h = p - z;
    if (h > 0) return tavla.say(S, s, h) > -2;
    if (S.bar[s]) return false; for (let q = 7; q <= 24; q++) if (tavla.say(S, s, q) > 0) return false; if (h === 0) return true;
    for (let q = p + 1; q <= 6; q++) if (tavla.say(S, s, q) > 0) return false; return true; // büyük zarla en geridekini topla
  },
  oyna(S, s, p, z) { const h = p - z, k = s ? -1 : 1; let vur = 0; if (p === 25) S.bar[s]--; else S.b[tavla.ix(s, p)] -= k; if (h <= 0) S.off[s]++; else { const i = tavla.ix(s, h); if (S.b[i] === -k) { S.b[i] = 0; S.bar[1 - s]++; vur = 1; } S.b[i] += k; } return vur; },
  enCok(S, s, d) { if (!d.length) return 0; let m = 0; for (const z of new Set(d)) { const k = d.slice(); k.splice(k.indexOf(z), 1); for (let p = 25; p > 0; p--) if (tavla.yapar(S, s, p, z)) { const q = tavla.kopya(S); tavla.oyna(q, s, p, z); m = Math.max(m, 1 + tavla.enCok(q, s, k)); if (m === d.length) return m; } } return m; },
  yasal(S, s, d) { // zar sayısını en çok kullanan ilk hamleler; tek zar oynanabiliyorsa büyüğü zorunlu
    const m = tavla.enCok(S, s, d); if (!m) return []; const L = [];
    for (const z of new Set(d)) { const k = d.slice(); k.splice(k.indexOf(z), 1); for (let p = 25; p > 0; p--) if (tavla.yapar(S, s, p, z)) { if (m > 1) { const q = tavla.kopya(S); tavla.oyna(q, s, p, z); if (1 + tavla.enCok(q, s, k) < m) continue; } L.push([p, z]); } }
    if (m === 1 && d.length === 2 && d[0] !== d[1]) { const b = Math.max(...L.map((x) => x[1])); return L.filter((x) => x[1] === b); } return L;
  },
  zarla(G) { const [a, c] = G.zar; G.d = a === c ? [a, a, a, a] : [a, c]; G.ph = 'oyna'; G.geri = null; G.last = null; G.L = tavla.yasal(G, G.t, G.d); if (!G.L.length) { G.msg = 'Oynayacak yer yok, sıra geçti.'; G.pause = 2400; } else G.msg = ''; },
  nisanMs: (G, m) => (m.t === 'oyna' ? 450 : 0), nisan: (G, s, m, f) => ({ sec: m.p }),
  turn: (G) => (G.over ? [] : [G.t]),
  act(G, s, m) {
    need(s === G.t, 'Sıra sende değil.'); G.anim = 0;
    if (m.t === 'zar') { need(G.ph === 'zar', 'Zarı attın.'); G.zar = [1 + rnd(6), 1 + rnd(6)]; G.no++; tavla.zarla(G); G.anim = 750; return; }
    need(G.ph === 'oyna', 'Önce zar at.');
    if (m.t === 'geri') { need(G.geri, 'Geri alınacak hamle yok.'); Object.assign(G, tavla.kopya(G.geri), { d: G.geri.d.slice(), geri: null, last: null }); G.L = tavla.yasal(G, s, G.d); G.no++; return; }
    need(m.t === 'oyna' && isInt(m.p, 1, 26) && isInt(m.z, 1, 7), 'Bozuk hamle.'); need(G.L.some(([p, z]) => p === m.p && z === m.z), 'Bu hamle olmaz.');
    if (!G.geri) G.geri = { ...tavla.kopya(G), d: G.d.slice() }; const vur = tavla.oyna(G, s, m.p, m.z); G.d.splice(G.d.indexOf(m.z), 1); G.no++; G.last = { s, p: m.p, h: Math.max(0, m.p - m.z), vur, no: G.no }; G.anim = 260;
    if (G.off[s] === 15) { const mars = !G.off[1 - s], p = mars ? 2 : 1; G.total[s] += p; const d = [0, 0]; d[s] = p; G.sum = { title: mars ? 'Mars!' : 'El bitti', rows: [0, 1].map((i) => ({ seat: i, note: i === s ? (mars ? 'mars yaptı' : 'taşlarını topladı') : `${G.off[i]} taş topladı`, delta: d[i], total: G.total[i] })), hand: G.hand, hands: G.hands };
      if (G.total[s] >= G.hands) G.over = { win: [s], text: `Sonuç ${G.total[s]}-${G.total[1 - s]}.${mars ? ' Son el mars.' : ''}` }; else { G.ilk = s; G.pause = 4500; } return; }
    G.L = G.d.length ? tavla.yasal(G, s, G.d) : []; if (!G.L.length) { if (G.d.length) { G.msg = 'Kalan zar oynanamıyor.'; G.pause = 1500; } else tavla.devret(G); }
  },
  devret(G) { G.t = 1 - G.t; G.ph = 'zar'; G.d = []; G.L = []; G.geri = null; G.msg = ''; },
  step(G) { G.no++; if (G.sum) tavla.kur(G); else tavla.devret(G); },
  view: (G, s) => ({ no: G.no, b: G.b, bar: G.bar, off: G.off, t: G.t, ph: G.ph, zar: G.zar, d: G.d, acilis: G.acilis, msg: G.msg, last: G.last, total: G.total, hands: G.hands, geri: s === G.t && !!G.geri, L: s === G.t && G.ph === 'oyna' && !G.pause ? G.L : [] }),
  puan(S, s, lv) { // konum değeri: yarış, açık taş, kapı, kırık
    const r = 1 - s, say = (k, p) => tavla.say(S, k, p); let yol = S.bar[s] * 25, ry = S.bar[r] * 25, v = 0; for (let p = 1; p <= 24; p++) { const a = say(s, p); if (a > 0) yol += a * p; else ry += -a * (25 - p); }
    v += (ry - yol) * .55 + S.off[s] * 5 + S.bar[r] * 14; let temas = S.bar[s] + S.bar[r] > 0, ger = 0; for (let p = 24; p > 0; p--) if (say(s, p) > 0) { ger = p; break; } for (let p = 1; p < ger; p++) if (say(s, p) < 0) temas = true; if (!temas) return v;
    let ev = 0; for (let p = 1; p <= 6; p++) if (say(s, p) >= 2) ev++; v += ev * (S.bar[r] ? 7 : 4); let dizi = 0; for (let p = 1; p <= 12; p++) { if (say(s, p) >= 2) { dizi++; v += dizi * 1.6; } else dizi = 0; }
    for (let p = 1; p <= 24; p++) { const a = say(s, p); if (a > 5) v -= (a - 5) * 1.6; if (a !== 1) continue; let ihtimal = 0; for (let q = 0; q < p; q++) { const n = q === 0 ? S.bar[r] : say(s, q) < 0 ? 1 : 0; if (!n) continue; const u = p - q; ihtimal += u <= 6 ? 10 + u : u <= 12 ? 3 : 1; } v -= Math.min(30, ihtimal) / 36 * (lv ? (25 - p) * .9 + 7 : 6); }
    return v;
  },
  bot(G, s, lv) {
    if (G.ph === 'zar') return { t: 'zar' }; let en = null, ev = -1e9; const gor = new Set(), gur = [16, 5, 0][lv];
    (function ara(S, d, ilk) { const L = tavla.yasal(S, s, d); if (!L.length || !d.length) { const k = S.b.join() + S.bar + S.off; if (gor.has(k)) return; gor.add(k); const v = tavla.puan(S, s, lv) + (gur ? gauss() * gur : 0); if (v > ev && ilk) { ev = v; en = ilk; } return; }
      for (const [p, z] of L) { const q = tavla.kopya(S); tavla.oyna(q, s, p, z); const k = d.slice(); k.splice(k.indexOf(z), 1); const an = q.b.join() + q.bar + k; if (gor.has('*' + an)) continue; gor.add('*' + an); ara(q, k, ilk || [p, z]); } })(tavla.kopya(G), G.d, null);
    const h = en || G.L[0]; return { t: 'oyna', p: h[0], z: h[1] };
  },
};

/* ================= KELİME TAHTASI ================= */
const KN = 13, KM = 84, ALF = 'abcçdefgğhıijklmnoöprsştuüvyz', HP = [...ALF].map((h) => ({ a: 1, e: 1, i: 1, k: 1, l: 1, n: 1, r: 1, t: 1, d: 2, ı: 2, m: 2, s: 2, u: 2, y: 2, b: 3, o: 3, ü: 3, c: 4, z: 4, ş: 4, h: 4, ç: 5, g: 5, p: 5, v: 6, f: 7, ö: 7, ğ: 8, j: 9 })[h]);
const HA = { a: 11, b: 2, c: 2, ç: 2, d: 4, e: 9, f: 1, g: 2, ğ: 1, h: 2, ı: 4, i: 7, j: 1, k: 6, l: 6, m: 4, n: 5, o: 3, ö: 1, p: 1, r: 6, s: 3, ş: 2, t: 4, u: 3, ü: 2, v: 1, y: 3, z: 2, '*': 2 };
const KARE = (() => { const K = Array(KN * KN).fill(0), kon = (v, L) => { for (const [a, b] of L) for (const [x, y] of [[a, b], [b, a]]) for (const [p, q] of [[x, y], [12 - x, y], [x, 12 - y], [12 - x, 12 - y]]) K[p * KN + q] = v; }; kon(4, [[0, 2]]); kon(3, [[1, 1], [2, 6], [4, 4]]); kon(2, [[1, 5], [5, 5]]); kon(1, [[0, 6], [2, 4], [3, 3], [6, 4]]); K[KM] = 3; return K; })(); // 1: harf x2, 2: harf x3, 3: kelime x2, 4: kelime x3
let SOZ = null;
function sozluk() {
  if (SOZ) return SOZ; const D = require('./oyun-sozcuk'), ac = (s) => { const o = []; let p = '', m; const r = /(\d)([^\d]*)/g; while ((m = r.exec(s))) { p = p.slice(0, +m[1]) + m[2]; o.push(p); } return o; };
  const y = ac(D.yaygin), d = ac(D.diger), W = [...y, ...d], mask = new Int32Array(W.length); W.forEach((w, i) => { let k = 0; for (const h of w) k |= 1 << ALF.indexOf(h); mask[i] = k; }); return SOZ = { W, mask, yay: y.length, set: new Set(W) };
}
const kelime = {
  id: 'kelime', min: 2, max: 4, KARE,
  create(n, o, start) { sozluk(); const G = { n, o, no: 0, t: start, B: Array(KN * KN).fill(null), torba: shuffle(Object.entries(HA).flatMap(([h, k]) => Array(k).fill(h))), P: Array(n).fill(0), pas: 0, ilk: true, log: [], son: [] }; G.el = range(n).map(() => G.torba.splice(0, 7)); return G; },
  sureDoldu: () => ({ t: 'pas' }), // süre bitince kimsenin yerine kelime yazılmaz
  nisanMs: (G, m) => (m.t === 'koy' ? 500 + m.h.length * 260 : 0), nisan: (G, s, m, f) => ({ k: m.h.slice(0, Math.ceil(f * m.h.length)).map(([i, r, h]) => [i, h || G.el[s][r], h ? 1 : 0]) }),
  turn: (G) => (G.over ? [] : [G.t]),
  // Y: [[kare, harf, joker]]. Kurala uygunsa {kel, puan} döner
  hesapla(G, Y) {
    const B = G.B, yeni = new Map(Y.map((y) => [y[0], y])), al = (i) => (yeni.has(i) ? yeni.get(i) : B[i]), sat = new Set(Y.map((y) => y[0] / KN | 0)), sut = new Set(Y.map((y) => y[0] % KN)); need(sat.size === 1 || sut.size === 1, 'Harfler tek sırada olmalı.');
    const uz = (i, d) => { const ok = (j, e) => (d === 1 ? (j / KN | 0) === (e / KN | 0) : true) && j >= 0 && j < KN * KN; let a = i; while (ok(a - d, a) && al(a - d)) a -= d; const L = [a]; while (ok(a + d, a) && al(a + d)) { a += d; L.push(a); } return L; };
    const yon = Y.length === 1 ? (uz(Y[0][0], 1).length > 1 ? 1 : KN) : sat.size === 1 ? 1 : KN, ana = uz(Y[0][0], yon); need(Y.every((y) => ana.includes(y[0])), 'Harflerin arasında boşluk kalmasın.'); need(ana.length > 1, 'En az iki harfli bir kelime yap.');
    if (G.ilk) need(yeni.has(KM), 'İlk kelime ortadaki yıldızdan geçmeli.'); else { const komsu = Y.some(([i]) => [[i - 1, i % KN > 0], [i + 1, i % KN < KN - 1], [i - KN, i >= KN], [i + KN, i < KN * (KN - 1)]].some(([j, k]) => k && B[j])); need(komsu, 'Yeni kelime tahtadaki harflere değmeli.'); }
    const D = [ana, ...Y.map((y) => uz(y[0], yon === 1 ? KN : 1)).filter((l) => l.length > 1)]; let puan = 0; const kel = [], S = sozluk().set;
    for (const L of D) { let w = '', p = 0, c = 1; for (const i of L) { const y = yeni.get(i), q = y ? [y[1], y[2]] : B[i]; w += q[0]; let v = q[1] ? 0 : HP[ALF.indexOf(q[0])]; if (y) { const k = KARE[i]; if (k === 1) v *= 2; else if (k === 2) v *= 3; else if (k === 3) c *= 2; else if (k === 4) c *= 3; } p += v; } need(S.has(w), `"${w.toLocaleUpperCase('tr')}" sözlükte yok.`); puan += p * c; kel.push(w); }
    if (Y.length === 7) puan += 40; return { kel, puan };
  },
  act(G, s, m) {
    need(s === G.t, 'Sıra sende değil.'); const el = G.el[s];
    if (m.t === 'pas') { G.pas++; G.log.unshift({ s, t: 'pas geçti', p: 0 }); }
    else if (m.t === 'degis') { need(Array.isArray(m.r) && m.r.length && m.r.length < 8 && new Set(m.r).size === m.r.length && m.r.every((i) => isInt(i, 0, el.length)), 'Değiştirilecek harfleri seç.'); need(G.torba.length >= m.r.length, `Torbada ${G.torba.length} harf kaldı.`); const v = m.r.map((i) => el[i]); G.el[s] = el.filter((_, i) => !m.r.includes(i)).concat(G.torba.splice(0, v.length)); G.torba.push(...v); shuffle(G.torba); G.pas++; G.log.unshift({ s, t: `${v.length} harf değiştirdi`, p: 0 }); }
    else {
      need(m.t === 'koy' && Array.isArray(m.h) && m.h.length > 0 && m.h.length < 8, 'Bozuk hamle.'); const kul = new Set(), kr = new Set(), Y = m.h.map((h) => { need(Array.isArray(h) && isInt(h[0], 0, KN * KN) && isInt(h[1], 0, el.length) && !G.B[h[0]] && !kul.has(h[1]) && !kr.has(h[0]), 'Bozuk hamle.'); kul.add(h[1]); kr.add(h[0]); const jk = el[h[1]] === '*'; if (jk) need(typeof h[2] === 'string' && h[2].length === 1 && ALF.includes(h[2]), 'Joker için harf seç.'); return [h[0], jk ? h[2] : el[h[1]], jk ? 1 : 0]; });
      const { kel, puan } = kelime.hesapla(G, Y); for (const [i, h, j] of Y) G.B[i] = [h, j]; G.ilk = false; G.P[s] += puan; G.pas = 0; G.son = Y.map((y) => y[0]); G.el[s] = el.filter((_, i) => !kul.has(i)).concat(G.torba.splice(0, Y.length)); G.log.unshift({ s, t: kel.map((k) => k.toLocaleUpperCase('tr')).join(', '), p: puan }); G.anim = 500;
    }
    G.log.length = Math.min(G.log.length, 30); G.no++; if (!G.el[s].length || G.pas >= G.n * 2) return kelime.bitir(G, G.el[s].length ? -1 : s); G.t = (G.t + 1) % G.n;
  },
  bitir(G, s) { const d = G.el.map((e) => e.reduce((a, h) => a + (h === '*' ? 0 : HP[ALF.indexOf(h)]), 0)); d.forEach((x, i) => { G.P[i] -= x; if (s >= 0 && i !== s) G.P[s] += x; }); const m = Math.max(...G.P); G.over = { win: range(G.n).filter((i) => G.P[i] === m), text: `${s >= 0 ? 'Harfler bitti.' : 'Kimse kelime koyamadı.'} Puanlar: ${G.P.join(' - ')}. Elde kalan harfler düşüldü.` }; },
  view: (G, s) => ({ no: G.no, B: G.B, el: G.el[s] || [], say: G.el.map((e) => e.length), torba: G.torba.length, P: G.P, t: G.t, K: KARE, log: G.log.slice(0, 8), son: G.son }),
  bul(G, s, lv) { // bütün satır ve sütunlarda sözlüğü dener; harf maskesi kelimelerin çoğunu baştan eler
    const { W, mask, yay } = sozluk(), el = G.el[s], jk = el.filter((h) => h === '*').length, sayi = Array(29).fill(0); let em = 0; for (const h of el) if (h !== '*') { sayi[ALF.indexOf(h)]++; em |= 1 << ALF.indexOf(h); } const SON = [], son = lv < 2 ? yay : W.length, B = G.B, bit = (x) => { let c = 0; while (x) { x &= x - 1; c++; } return c; }, S = sozluk().set;
    for (const d of [1, KN]) for (let l = 0; l < KN; l++) {
      const K = range(KN).map((i) => (d === 1 ? l * KN + i : i * KN + l)), dol = K.map((k) => B[k] && B[k][0]); let lm = 0; for (const h of dol) if (h) lm |= 1 << ALF.indexOf(h);
      const dik = d === 1 ? KN : 1, cap = K.map((k, i) => { if (dol[i]) return null; const u = (q) => { let r = '', j = k; for (;;) { const e = j + q; if (e < 0 || e >= KN * KN || (dik === 1 && (e / KN | 0) !== (j / KN | 0)) || !B[e]) break; r = q < 0 ? B[e][0] + r : r + B[e][0]; j = e; } return r; }, a = u(-dik), b = u(dik); if (!a && !b) return null; return new Set([...ALF].filter((h) => S.has(a + h + b))); });
      const cap2 = K.map((k, i) => dol[i] || cap[i] || (G.ilk && k === KM)); if (!cap2.some(Boolean)) continue; const izin = em | lm;
      for (let w = 0; w < son; w++) { if (bit(mask[w] & ~izin) > jk) continue; const s0 = W[w], n = s0.length;
        for (let a = 0; a + n <= KN; a++) { if ((a && dol[a - 1]) || (a + n < KN && dol[a + n])) continue; let j = jk, deg = false, y = 0; const kul = {}; let ok = true; for (let i = 0; i < n; i++) { const h = s0[i], q = dol[a + i]; if (q) { if (q !== h) { ok = false; break; } deg = true; continue; } if (cap[a + i]) { if (!cap[a + i].has(h)) { ok = false; break; } deg = true; } if (G.ilk && K[a + i] === KM) deg = true; y++; const x = ALF.indexOf(h); kul[x] = (kul[x] || 0) + 1; if (kul[x] > sayi[x] && --j < 0) { ok = false; break; } }
          if (!ok || !deg || !y) continue; const kl = {}, Y = []; for (let i = 0; i < n; i++) if (!dol[a + i]) { const x = ALF.indexOf(s0[i]); kl[x] = (kl[x] || 0) + 1; Y.push([K[a + i], s0[i], kl[x] > sayi[x] ? 1 : 0]); } try { SON.push([kelime.hesapla(G, Y).puan, Y]); } catch (e) { if (!(e instanceof Hata)) throw e; } } } }
    return SON.sort((a, b) => b[0] - a[0]);
  },
  bot(G, s, lv) {
    const L = kelime.bul(G, s, lv), el = G.el[s]; if (!L.length) { return G.torba.length >= 1 && G.pas < G.n ? { t: 'degis', r: shuffle(range(el.length)).slice(0, Math.min(el.length, G.torba.length, 5)) } : { t: 'pas' }; }
    const sec = lv === 2 ? L[0] : lv === 1 ? L[Math.min(L.length - 1, L.length * .12 * rnd(100) / 100 | 0)] : L[Math.min(L.length - 1, L.length * (.35 + .5 * rnd(100) / 100) | 0)], kul = new Set();
    return { t: 'koy', h: sec[1].map(([k, h, j]) => { const i = el.findIndex((x, q) => !kul.has(q) && x === (j ? '*' : h)); kul.add(i); return j ? [k, i, h] : [k, i]; }) };
  },
};

/* ================= MİNİ BİLARDO =================
 * 0 beyaz, 8 siyah. 1..k bir takım, 9..8+k öteki takım. Fizik oyun-fizik.js'te. */
const bilardo = {
  id: 'bilardo', min: 2, max: 2,
  create(n, o, start) {
    const k = o.top === 7 ? 7 : 4, G = { n, o, no: 0, t: start, k, tk: [null, null], serbest: true, ilk: true, msg: '', last: null }, yer = [], x0 = 690, sat = k === 7 ? 5 : 4, a = 2 * F.R + .6; for (let i = 0; i < sat; i++) for (let j = 0; j <= i; j++) yer.push([x0 + i * a * .87, F.H / 2 + (j - i / 2) * a]);
    const orta = k === 7 ? 4 : 4, top = shuffle([...range(k).map((i) => i + 1), ...range(k).map((i) => i + 9)]); let y = yer.map((p, i) => i).filter((i) => i !== orta).slice(0, 2 * k); G.T = [{ n: 0, x: 250, y: F.H / 2 }, { n: 8, x: yer[orta][0], y: yer[orta][1] }, ...top.map((t, i) => ({ n: t, x: yer[y[i]][0], y: yer[y[i]][1] }))].map((b) => ({ ...b, vx: 0, vy: 0, d: 0 })); return G;
  },
  takim: (n) => (n === 8 || n === 0 ? -1 : n < 8 ? 0 : 1),
  kalan: (G, s) => (G.tk[s] === null ? G.k : G.T.filter((b) => !b.d && bilardo.takim(b.n) === G.tk[s]).length),
  turn: (G) => (G.over ? [] : [G.t]),
  nisanMs: () => 1300, nisan: (G, s, m, f) => ({ a: Math.round(m.a * 1000) / 1000, g: Math.round(m.g * Math.max(0, f - .4) / .6), ...(m.x !== undefined ? { x: m.x, y: m.y } : {}) }),
  bosMu(G, x, y) { return x >= F.R && x <= (G.ilk ? 260 : F.W - F.R) && y >= F.R && y <= F.H - F.R && G.T.every((b) => b.n === 0 || b.d || (b.x - x) ** 2 + (b.y - y) ** 2 >= 4 * F.R * F.R) && F.CEP.every(([a, c]) => (a - x) ** 2 + (c - y) ** 2 > 45 * 45); },
  degerlendir(G, s, T, L) { // atıştan sonra kural: {faul, bitti, kazan, devam, tk, dusen}
    const vuru = L.find((e) => e[0] === 'top' && (e[1] === 0 || e[2] === 0)), ilk = vuru ? (vuru[1] === 0 ? vuru[2] : vuru[1]) : null, dus = L.filter((e) => e[0] === 'cep').map((e) => e[1]), tk = G.tk[s]; let faul = '';
    const benim = tk === null ? G.k : G.T.filter((b) => !b.d && bilardo.takim(b.n) === tk).length; // atıştan önceki sayım
    if (dus.includes(0)) faul = 'beyaz deliğe düştü'; else if (ilk === null) faul = 'hiçbir topa değmedi'; else if (tk !== null && (benim ? bilardo.takim(ilk) !== tk : ilk !== 8)) faul = benim ? 'önce yanlış topa değdi' : 'önce siyaha değmeliydi'; else if (tk === null && ilk === 8 && !G.ilk) faul = 'önce siyaha değdi';
    const renkli = dus.filter((n) => n !== 0 && n !== 8); if (dus.includes(8)) return { faul, dus, bitti: true, kazan: !faul && tk !== null && !benim };
    let yeni = null; if (tk === null && renkli.length && !faul) yeni = bilardo.takim(renkli[0]); const t = yeni ?? tk; return { faul, dus, yeni, devam: !faul && renkli.some((n) => bilardo.takim(n) === t) };
  },
  act(G, s, m) {
    need(s === G.t, 'Sıra sende değil.'); need(m.t === 'vur' && Number.isFinite(m.a) && Number.isFinite(m.g), 'Bozuk hamle.'); const g = Math.max(4, Math.min(100, m.g)), b0 = G.T[0];
    if (G.serbest && m.x !== undefined) { need(Number.isFinite(m.x) && Number.isFinite(m.y) && bilardo.bosMu(G, m.x, m.y), G.ilk ? 'Beyazı çizginin gerisine koy.' : 'Beyaz oraya konamaz.'); b0.x = Math.round(m.x * 100) / 100; b0.y = Math.round(m.y * 100) / 100; }
    b0.d = 0; b0.vx = Math.round(Math.cos(m.a) * F.VMAX * g) / 100; b0.vy = Math.round(Math.sin(m.a) * F.VMAX * g) / 100; const ilk = G.T.map((b) => ({ ...b })), T = G.T.map((b) => ({ ...b })), L = [], sure = F.calistir(T, L), D = bilardo.degerlendir(G, s, T, L);
    G.last = { s, T: ilk, sure: Math.round(sure * 1000), no: ++G.no, faul: D.faul, dus: D.dus }; G.T = T; G.ilk = false; G.serbest = false; G.anim = Math.min(26000, sure * 1000 + 700); const ad = D.yeni === 0 ? 'mavi' : 'kırmızı';
    if (D.bitti) { const w = D.kazan ? s : 1 - s; G.over = { win: [w], text: D.kazan ? 'Siyah top deliğe girdi, masa tamam.' : D.faul ? `Siyah top faulle düştü: ${D.faul}.` : 'Siyah top erken düştü.' }; return; }
    if (D.yeni !== null && D.yeni !== undefined) { G.tk[s] = D.yeni; G.tk[1 - s] = 1 - D.yeni; G.msg = `Takım belli oldu: ${ad}.`; } else G.msg = '';
    if (D.faul) { const b = T[0]; if (b.d) { b.d = 0; b.x = 250; b.y = F.H / 2; for (let i = 0; i < 40 && !bilardo.bosMu(G, b.x, b.y); i++) { b.x = 60 + rnd(300); b.y = 40 + rnd(420); } } G.serbest = true; G.msg = `Faul: ${D.faul}. Beyaz sürüklenebilir.`; }
    if (!D.devam) G.t = 1 - s;
  },
  view: (G) => ({ no: G.no, T: G.T.map((b) => [b.n, b.x, b.y, b.d]), last: G.last && { ...G.last, T: G.last.T.map((b) => [b.n, b.x, b.y, b.vx, b.vy, b.d]) }, t: G.t, tk: G.tk, serbest: G.serbest, ilk: G.ilk, msg: G.msg, k: G.k, kalan: [0, 1].map((s) => bilardo.kalan(G, s)) }),
  bot(G, s, lv) {
    const tk = G.tk[s], ben = tk === null ? G.T.filter((b) => !b.d && bilardo.takim(b.n) >= 0) : G.T.filter((b) => !b.d && bilardo.takim(b.n) === tk), hedef = ben.length ? ben : G.T.filter((b) => b.n === 8 && !b.d), R2 = 4 * F.R * F.R; const c0 = { x: G.T[0].x, y: G.T[0].y }; let ek = {};
    const acik = (x0, y0, x1, y1, yok) => { const dx = x1 - x0, dy = y1 - y0, u = Math.hypot(dx, dy) || 1; return G.T.every((b) => { if (b.d || yok.includes(b.n)) return true; const t = ((b.x - x0) * dx + (b.y - y0) * dy) / u; if (t < 0 || t > u) return true; return ((b.x - x0) * dy - (b.y - y0) * dx) ** 2 / u / u > R2 * .98; }); };
    if (G.ilk) return { t: 'vur', a: gauss() * [.03, .015, .006][lv], g: 82 + rnd(18), x: 240, y: F.H / 2 + rnd(61) - 30 };
    const yerler = G.serbest && lv ? range(lv === 2 ? 26 : 10).map(() => ({ x: 40 + rnd(920), y: 40 + rnd(420) })).filter((p) => bilardo.bosMu(G, p.x, p.y)) : []; const A = [];
    for (const c of [c0, ...yerler]) for (const b of hedef) for (const [px, py] of F.CEP) { const cx = Math.max(12, Math.min(F.W - 12, px)), cy = Math.max(6, Math.min(F.H - 6, py)), u = Math.hypot(cx - b.x, cy - b.y) || 1, gx = b.x - (cx - b.x) / u * 2 * F.R, gy = b.y - (cy - b.y) / u * 2 * F.R, v = Math.hypot(gx - c.x, gy - c.y) || 1, kes = ((gx - c.x) * (cx - b.x) + (gy - c.y) * (cy - b.y)) / u / v; if (kes < .2 || !acik(b.x, b.y, cx, cy, [0, b.n]) || !acik(c.x, c.y, gx, gy, [0, b.n])) continue; A.push({ c, a: Math.atan2(gy - c.y, gx - c.x), g: Math.min(95, 13 + (v + u / kes) * .03), p: kes * 2 - (u + v) / 900 }); }
    A.sort((a, b) => b.p - a.p); const dene = (a, g, c) => { const T = G.T.map((b) => ({ ...b })); T[0].x = c.x; T[0].y = c.y; T[0].d = 0; T[0].vx = Math.cos(a) * F.VMAX * g / 100; T[0].vy = Math.sin(a) * F.VMAX * g / 100; const L = []; F.calistir(T, L); const D = bilardo.degerlendir(G, s, T, L); return D.bitti ? (D.kazan ? 100 : -100) : D.faul ? -20 : (D.devam ? 20 : 0) + D.dus.length; };
    let en = null, ep = -1e9; const N = [3, 8, 22][lv]; for (const q of A.slice(0, N)) for (const g of lv === 2 ? [q.g, q.g * .75, Math.min(100, q.g * 1.4)] : [q.g]) { const v = dene(q.a, g, q.c) + q.p; if (v > ep) { ep = v; en = { a: q.a, g, c: q.c }; } }
    if (!en || ep < 0) for (let i = 0; i < [6, 30, 90][lv]; i++) { const b = pick(hedef), a = i < hedef.length * 2 ? Math.atan2(b.y - c0.y, b.x - c0.x) + gauss() * .05 : rnd(6283) / 1000, g = 30 + rnd(60), v = dene(a, g, c0) - 1; if (v > ep) { ep = v; en = { a, g, c: c0 }; } }
    en = en || { a: rnd(6283) / 1000, g: 40, c: c0 }; if (G.serbest) ek = { x: en.c.x, y: en.c.y }; return { t: 'vur', a: en.a + gauss() * [.028, .009, .0018][lv], g: Math.max(8, en.g * (1 + gauss() * [.12, .05, .015][lv])), ...ek };
  },
};

/* ================= TANK SAVAŞI =================
 * Arazi 4 birim aralıklı 251 yükseklik. Yol sunucuda hesaplanır, telefonlar noktaları izler. */
const TK = { n: 251, d: 4, g: 330, v: 7.6 }, SILAH = [{ ad: 'Mermi', r: 40, h: 40, n: Infinity }, { ad: 'Büyük bomba', r: 74, h: 58, n: 2 }, { ad: 'Üçlü', r: 32, h: 26, n: 2 }, { ad: 'Toprak', r: 60, h: 0, n: 2 }];
const tank = {
  id: 'tank', min: 2, max: 4, SILAH,
  create(n, o, start) { const G = { n, o, no: 0, t: start, tur: 0, last: null }, f = range(4).map(() => rnd(628) / 100), dag = 60 + rnd(80); G.h = range(TK.n).map((i) => { const x = i * TK.d; return Math.max(60, 210 + dag * Math.sin(x / 260 + f[0]) + 46 * Math.sin(x / 97 + f[1]) + 14 * Math.sin(x / 41 + f[2])); }); const y = shuffle(range(n)); G.p = range(n).map((i) => { const x = Math.round(80 + (y[i] + .5) * 840 / n + (rnd(101) - 50) * .8 / n * 2); return { x, hp: 100, a: x < 500 ? 55 : 125, s: SILAH.map((q) => q.n) }; }); for (const p of G.p) { const i = Math.round(p.x / TK.d), z = G.h[i]; for (let k = -5; k <= 5; k++) G.h[i + k] = G.h[i + k] * .25 + z * .75; } G.p.forEach((p) => { p.y = tank.yer(G.h, p.x); }); tank.ruzgar(G); tank.siraBas(G); return G; },
  // Sırası gelen, yakıtı kadar sağa sola gidebilir. Dik yamaç ve başka tank durdurur
  siraBas(G) { G.yakit = 170; G.yon = 0; G.by = null; G.bekle = G.bekle || 0; },
  adim(G, dt, bot) { const s = G.t, P = G.p[s]; if (bot(s) && !G.by) G.by = { d: rnd(2) ? 1 : -1, m: rnd(3) ? 30 + rnd(90) : 0 }; if (bot(s)) { G.yon = G.by.m > 0 && G.bekle <= 0 ? G.by.d : 0; } if (G.bekle > 0) G.bekle -= dt; if (!G.yon || G.yakit <= 0) return false; const u = Math.min(95 * dt, G.yakit), x = P.x + G.yon * u, y = tank.yer(G.h, x), dik = (y - P.y) / u; if (x < 18 || x > 982 || dik > 1.7 || G.p.some((q, i) => i !== s && q.hp > 0 && Math.abs(q.x - x) < 36)) { if (G.by) G.by.m = 0; G.yon = 0; return true; } P.x = x; P.y = y; G.yakit -= u; if (G.by) G.by.m -= u; return true; },
  anlik: (G) => ({ k: G.p.map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y)]), y: Math.round(G.yakit) }),
  canli(G, i, d) { if (i === G.t && [-1, 0, 1].includes(d.yon)) G.yon = d.yon; },
  nisanMs: () => 1100, nisan: (G, s, m, f) => ({ a: Math.round((G.p[s].a + (m.a - G.p[s].a) * f) * 2) / 2, g: Math.round(m.g * f), s: m.s }), tazele: true,
  ruzgar(G) { G.w = G.o.ruzgar ? rnd(121) - 60 : 0; },
  yer(h, x) { const q = Math.max(0, Math.min(TK.n - 1.001, x / TK.d)), i = q | 0, f = q - i; return h[i] * (1 - f) + h[i + 1] * f; },
  uc(h, P, s, a, g, w, yol) { // merminin yolu; çarptığı yeri döner
    const r = a * Math.PI / 180, dt = .02; let x = P[s].x + Math.cos(r) * 26, y = P[s].y + 16 + Math.sin(r) * 26, vx = Math.cos(r) * g * TK.v, vy = Math.sin(r) * g * TK.v; if (yol) yol.push(Math.round(x), Math.round(y));
    for (let n = 1; n < 700; n++) { vx += w * dt; vy -= TK.g * dt; x += vx * dt; y += vy * dt; if (yol && n % 2 === 0) yol.push(Math.round(x), Math.round(y)); if (x < -250 || x > 1250) return null; if (x >= 0 && x <= 1000 && y <= tank.yer(h, x)) { if (yol) yol.push(Math.round(x), Math.round(y)); return [x, Math.max(y, 0)]; } for (let i = 0; i < P.length; i++) if (P[i].hp > 0 && (i !== s || n > 25) && (P[i].x - x) ** 2 + (P[i].y + 11 - y) ** 2 < 17 * 17) { if (yol) yol.push(Math.round(x), Math.round(y)); return [x, y]; } if (y < -50) return null; }
    return null;
  },
  patlat(G, x, y, S) { const r = S.r, top = S.ad === 'Toprak'; for (let i = Math.max(0, Math.ceil((x - r) / TK.d)); i < TK.n && i * TK.d <= x + r; i++) { const k = Math.sqrt(r * r - (i * TK.d - x) ** 2); if (top) G.h[i] = Math.min(520, G.h[i] + k * .95); else { const ust = Math.min(G.h[i], y + k), alt = y - k; if (ust > alt) G.h[i] = Math.max(14, G.h[i] - (ust - alt)); } } },
  turn: (G) => (G.over ? [] : [G.t]),
  act(G, s, m) {
    need(s === G.t, 'Sıra sende değil.'); need(Number.isFinite(m.a) && Number.isFinite(m.g) && isInt(m.s, 0, SILAH.length), 'Bozuk hamle.'); const P = G.p[s], S = SILAH[m.s]; need(P.s[m.s] > 0, 'Bu silah bitti.'); P.s[m.s]--; const a = Math.max(0, Math.min(180, m.a)), g = Math.max(10, Math.min(100, m.g)); P.a = Math.round(a * 10) / 10; const h0 = G.h.map(Math.round), once = G.p.map((p) => ({ x: p.x, y: p.y, hp: p.hp })), atis = []; let en = 0;
    for (const e of m.s === 2 ? [-5, 0, 5] : [0]) { const yol = [], c = tank.uc(G.h, G.p, s, a + e, g, G.w, yol); atis.push({ yol, c: c && c.map(Math.round), r: S.r }); en = Math.max(en, yol.length / 2 * .04); }
    const zarar = Array(G.n).fill(0); for (const q of atis) if (q.c) { G.p.forEach((p, i) => { if (p.hp <= 0 || !S.h) return; const u = Math.hypot(p.x - q.c[0], p.y + 9 - q.c[1]), e = S.r + 14; if (u < e) zarar[i] += S.h * (u < 18 ? 1 : 1 - (u - 18) / (e - 18) * .85); }); tank.patlat(G, q.c[0], q.c[1], S); }
    G.p.forEach((p, i) => { const y = tank.yer(G.h, p.x), dus = p.y - y; if (p.hp > 0 && dus > 34) zarar[i] += (dus - 34) * .28; p.y = y; zarar[i] = Math.min(p.hp, Math.round(zarar[i])); p.hp -= zarar[i]; }); G.no++; G.last = { s, a: P.a, g: Math.round(g), w: G.w, silah: m.s, atis, zarar, h: h0, p: once }; G.anim = en * 1000 + 1500; G.bekle = en + 1.5;
    const sag = range(G.n).filter((i) => G.p[i].hp > 0); if (sag.length <= 1) { G.over = { win: sag, text: sag.length ? `${G.p[sag[0]].hp} canla ayakta kaldı.` : 'Son atışta herkes vuruldu.' }; return; }
    do { G.t = (G.t + 1) % G.n; } while (G.p[G.t].hp <= 0); if (++G.tur >= G.n * 25) { const b = Math.max(...G.p.map((p) => p.hp)); G.over = { win: range(G.n).filter((i) => G.p[i].hp === b), text: 'Atış sınırı doldu, canı en çok olan kazandı.' }; return; } tank.ruzgar(G); tank.siraBas(G);
  },
  view: (G, s) => ({ no: G.no, h: G.h.map(Math.round), p: G.p.map((p, i) => ({ x: p.x, y: Math.round(p.y), hp: p.hp, a: p.a, ...(i === s ? { s: p.s.map((q) => (q === Infinity ? -1 : q)) } : {}) })), w: G.w, t: G.t, yakit: Math.round(G.yakit), last: G.last, K: TK }),
  bot(G, s, lv) {
    const P = G.p, dus = range(G.n).filter((i) => i !== s && P[i].hp > 0); let en = null, eu = 1e9; const h = lv === 0 ? pick(dus) : dus.reduce((a, b) => (P[b].hp + Math.abs(P[b].x - P[s].x) * .05 < P[a].hp + Math.abs(P[a].x - P[s].x) * .05 ? b : a)), yon = P[h].x > P[s].x;
    const bak = (a, g) => { const c = tank.uc(G.h, P, s, a, g, G.w); if (!c) return; const u = Math.hypot(c[0] - P[h].x, c[1] - P[h].y - 9) + (Math.hypot(c[0] - P[s].x, c[1] - P[s].y) < 90 ? 400 : 0); if (u < eu) { eu = u; en = [a, g]; } };
    for (let q = 20; q <= 84; q += 4) for (let g = 24; g <= 100; g += 4) bak(yon ? q : 180 - q, g); if (en) { const [a0, g0] = en; for (let a = a0 - 3; a <= a0 + 3; a += 1) for (let g = g0 - 3; g <= g0 + 3; g += .5) bak(a, Math.min(100, g)); } else en = [yon ? 60 : 120, 80];
    let si = 0; if (lv && eu < 40) { if (P[s].s[1] && P[h].hp > 30 && rnd(3)) si = 1; else if (P[s].s[2] && rnd(2)) si = 2; } return { a: en[0] + gauss() * [6, 2.4, .7][lv], g: en[1] + gauss() * [6, 2.4, .6][lv], s: si };
  },
};
module.exports = { tavla, kelime, bilardo, tank };
