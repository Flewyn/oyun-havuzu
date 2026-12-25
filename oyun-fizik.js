'use strict';
/* Bilardo fiziği. Sunucu ve telefonlar aynı dosyayı çalıştırır: yalnızca + - * / ve karekök kullanıldığı için
 * (IEEE 754, sabit adım) aynı başlangıçtan her cihazda aynı sonuç çıkar. Telefon yalnızca canlandırır, sonucu sunucu belirler.
 * Yavaşlama: çuhada yuvarlanma (S0, hızdan bağımsız) + hızla artan kayma payı (S1 v). Sert vuruş masayı birkaç kez dolaşır.
 * Birim: masa 1000 x 500, top yarıçapı R. Adım DT sabit; en hızlı top bir adımda yarıçapından az yol alır, içinden geçemez. */
const FIZIK = (() => {
  const W = 1000, H = 500, R = 15, DT = 1 / 240, S0 = 52, S1 = .2, VMAX = 2150, E_TOP = .97, E_BANT = .87;
  const CEP = [[4, 4], [W / 2, -7], [W - 4, 4], [4, H - 4], [W / 2, H + 7], [W - 4, H - 4]], CR = 33, AGIZ = 40;
  // T: [{n, x, y, vx, vy, d}] d=1 deliğe düştü. L: olay günlüğü
  function adim(T, L) {
    let hareket = false;
    for (const b of T) {
      if (b.d) continue; const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy), f = (S0 + S1 * v) * DT; if (v <= f) { b.vx = b.vy = 0; } else { const k = (v - f) / v; b.vx *= k; b.vy *= k; b.x += b.vx * DT; b.y += b.vy * DT; hareket = true; }
      let agiz = false; for (let c = 0; c < 6; c++) { const dx = b.x - CEP[c][0], dy = b.y - CEP[c][1], q = dx * dx + dy * dy; if (q < CR * CR) { b.d = 1; b.vx = b.vy = 0; if (L) L.push(['cep', b.n, c]); break; } if (q < AGIZ * AGIZ) agiz = true; }
      if (b.d || agiz) { if (!b.d) { if (b.x < 0) b.x = 0; if (b.x > W) b.x = W; if (b.y < 0) b.y = 0; if (b.y > H) b.y = H; } continue; }
      if (b.x < R && b.vx < 0) { b.x = 2 * R - b.x; b.vx = -b.vx * E_BANT; if (L) L.push(['bant', b.n]); } else if (b.x > W - R && b.vx > 0) { b.x = 2 * (W - R) - b.x; b.vx = -b.vx * E_BANT; if (L) L.push(['bant', b.n]); }
      if (b.y < R && b.vy < 0) { b.y = 2 * R - b.y; b.vy = -b.vy * E_BANT; if (L) L.push(['bant', b.n]); } else if (b.y > H - R && b.vy > 0) { b.y = 2 * (H - R) - b.y; b.vy = -b.vy * E_BANT; if (L) L.push(['bant', b.n]); }
    }
    if (hareket) for (let i = 0; i < T.length; i++) { const a = T[i]; if (a.d) continue; for (let j = i + 1; j < T.length; j++) { const b = T[j]; if (b.d) continue; const dx = b.x - a.x, dy = b.y - a.y, q = dx * dx + dy * dy; if (q >= 4 * R * R || q === 0) continue;
      const m = Math.sqrt(q), nx = dx / m, ny = dy / m, g = (2 * R - m) / 2; a.x -= nx * g; a.y -= ny * g; b.x += nx * g; b.y += ny * g; // iç içe girmeyi ayır
      const u = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; if (u > 0) { const p = u * (1 + E_TOP) / 2; a.vx -= p * nx; a.vy -= p * ny; b.vx += p * nx; b.vy += p * ny; if (L) L.push(['top', a.n, b.n, u]); } } }
    return hareket;
  }
  function calistir(T, L) { let n = 0; while (adim(T, L) && n < 240 * 30) n++; return n * DT; }
  return { W, H, R, DT, VMAX, CEP, CR, adim, calistir };
})();
/* Basketbol fiziği. Ölçek: 1 metre = 71 birim, süre saniye. Pota 3,05 m, top gerçek yarıçapta (12 cm), çember oynanabilirlik için biraz geniş.
 *   Uçuş : m a = m g + sürükleme (-KD |v| v) + Magnus (KM w x v). Geri dönüşlü (backspin) top biraz süzülür.
 *   Sekme: normal yönde v' = -e v; teğet yönde sürtünme, temas noktasındaki kaymayı durdurmaya çalışır (en çok MU (1+e) |vn|).
 *          Top içi boş küre: I = 2/3 m r^2, kaymayı durduran darbe = kayma / 2,5. Dönüş hıza, hız dönüşe böyle aktarılır. */
FIZIK.basket = (() => {
  const R = 9, G = 696, KD = .000308, KM = .0038, DT = 1 / 240, UST = 760, W = 1180, VMAX = 1750, MU = .16, YUK = 150, CEM = { x0: 814, x1: 885, y: 217 }, PAN = { x: 893, y0: 206, y1: 296 }, E = { yer: .87, duvar: .87, pota: .76, cember: .6 };
  function sek(b, nx, ny, e) { // n: yüzeyden topa doğru birim normal
    const vn = b.vx * nx + b.vy * ny; if (vn >= 0) return false; const tx = ny, ty = -nx, kay = b.vx * tx + b.vy * ty + b.w * R, sin = MU * (1 + e) * -vn; let d = -kay / 2.5; if (d > sin) d = sin; if (d < -sin) d = -sin;
    b.vx += -(1 + e) * vn * nx + d * tx; b.vy += -(1 + e) * vn * ny + d * ty; b.w += d / (R * 2 / 3); return -vn;
  }
  function nokta(b, px, py, e) { const dx = b.x - px, dy = b.y - py, q = dx * dx + dy * dy; if (q >= R * R || q === 0) return false; const m = Math.sqrt(q); b.x = px + dx / m * R; b.y = py + dy / m * R; return sek(b, dx / m, dy / m, e); }
  const at = (x, y, vx, vy) => ({ x, y, vx, vy, w: vx >= 0 ? 16 : -16, a: 0, t: 0, gir: false, yerde: 0, L: [] });
  function adim(b) { // true: oyun sürüyor. b.L olayları: [saniye, tür, x, y]
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy), y0 = b.y, olay = (n, h) => { if (h > 25 && !b.gir) b.L.push([Math.round(b.t * 1000) / 1000, n, Math.round(b.x), Math.round(b.y)]); };
    b.vx += (-KD * v * b.vx - KM * b.w * b.vy) * DT; b.vy += (-G - KD * v * b.vy + KM * b.w * b.vx) * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.a += b.w * DT; b.t += DT;
    if (!b.gir && b.y - R > UST && !b.ust) { b.ust = 1; olay('tasma', 99); }
    if (b.x < R) { b.x = R; olay('duvar', sek(b, 1, 0, E.duvar)); } else if (b.x > W - R) { b.x = W - R; olay('arka', sek(b, -1, 0, E.duvar)); }
    if (b.y < R) { b.y = R; const h = sek(b, 0, 1, E.yer); olay('yer', h); if (h > 25) b.yerde++; if (b.vy < 40) b.vy = 0; }
    if (b.x < PAN.x + 4 && b.x + R > PAN.x && b.y > PAN.y0 && b.y < PAN.y1) { b.x = PAN.x - R; olay('pota', sek(b, -1, 0, E.pota)); } else if (b.x >= PAN.x + 4 && b.x - R < PAN.x + 8 && b.y > PAN.y0 && b.y < PAN.y1) { b.x = PAN.x + 8 + R; olay('pota', sek(b, 1, 0, E.pota)); } else { olay('pota', nokta(b, PAN.x, PAN.y1, E.pota)); nokta(b, PAN.x, PAN.y0, E.pota); }
    if (!b.gir) { olay('cember', nokta(b, CEM.x0, CEM.y, E.cember)); olay('cember', nokta(b, CEM.x1, CEM.y, E.cember)); if (y0 >= CEM.y && b.y < CEM.y && b.x > CEM.x0 && b.x < CEM.x1) { b.L.push([Math.round(b.t * 1000) / 1000, 'gir', Math.round(b.x), Math.round(b.y)]); b.gir = true; b.tg = b.t; b.vx *= .25; b.vy *= .55; } } // file topu yavaşlatır
    else if (b.y > 150) { if (b.x < CEM.x0 + R) { b.x = CEM.x0 + R; b.vx = Math.abs(b.vx) * .3; } if (b.x > CEM.x1 - R) { b.x = CEM.x1 - R; b.vx = -Math.abs(b.vx) * .3; } }
    if (b.gir) return b.t - b.tg < .75; if (b.t > 14 || b.yerde > 3) return false; // yerden üç kez sekebilir, dördüncü temasta biter
    return !(b.y <= R + .5 && b.vy === 0 && b.t > .3);
  }
  return { R, G, DT, UST, W, VMAX, YUK, CEM, PAN, at, adim };
})();
if (typeof module !== 'undefined') module.exports = FIZIK;
