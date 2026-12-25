'use strict';
/* Ağ katmanı. Üç kip vardır, ekranlar farkı bilmez:
 *   sunucu : sayfa server.js'ten geldiyse (Render, Termux, bilgisayar)
 *   kurucu : sunucu yoksa odayı kuranın telefonu sunucu olur (isci.js)
 *   konuk  : odaya katılan, kurucunun telefonuna WebRTC ile doğrudan bağlanır
 * Eşleşme için PeerJS'in ücretsiz tanışma sunucusu kullanılır; hamleler onun üzerinden geçmez. */
const Ag = (() => {
  const param = new URLSearchParams(location.search), surum = '?v=' + (document.querySelector('script[src*="ekran-ag"]').src.split('v=')[1] || '0');
  const ONEK = 'oyunodasi-flewyn-', yerelTest = /^(localhost|127\.)/.test(location.hostname) && param.get('es'); // ?es=9000: testte yerel tanışma sunucusu
  const secenek = yerelTest ? { host: location.hostname, port: +yerelTest, path: '/', debug: 0 } : { debug: 0 };
  let kip = null, isci = null, no = 0, peer = null, baglanti = null, kod = '', gorunum = () => {}, durum = () => {}; const bekle = {}, konuklar = new Map();
  const cevapla = ({ kod: k, cevap }) => { if (k === 401) { const e = new Error(cevap.error); e.oturum = true; throw e; } if (k !== 200) throw new Error(cevap.error); return cevap; };

  /* --- telefonun içindeki merkez --- */
  function isciAc() {
    if (isci) return; isci = new Worker('isci.js' + surum + (yerelTest ? '&hiz=' + (param.get('hiz') || 1) : ''));
    isci.onmessage = ({ data: d }) => { if (d.t === 'cevap') { bekle[d.id]?.(d); delete bekle[d.id]; } else if (d.t === 'gorunum') { if (d.kanal === 'ben') { gorunum(d.v); } else konuklar.get(d.kanal)?.send({ v: d.v }); } };
  }
  const isciKomut = (m) => new Promise((r) => { const id = ++no; bekle[id] = r; isciAc(); isci.postMessage({ t: 'komut', id, m }); });

  /* --- kurucu: konukları karşıla --- */
  let kurDeneme = 0;
  function kapiAc(k) {
    kod = k; if (typeof Peer === 'undefined' || !navigator.onLine && !yerelTest) return durum('cevrimdisi'); durum('aciliyor'); const p = peer = new Peer(ONEK + k, secenek); let acildi = false, bekleT = 0;
    // Tanışma sunucusu yalnızca yeni konuk için gerekir: koparsa süren oyunlara dokunmadan yeniden dene
    const tekrar = () => { clearTimeout(bekleT); bekleT = setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) { p.reconnect(); tekrar(); } }, Math.min(15000, 1500 * 2 ** kurDeneme++)); };
    p.on('open', () => { acildi = true; kurDeneme = 0; clearTimeout(bekleT); durum('acik'); });
    p.on('connection', (c) => {
      const kanal = c.connectionId; let son = Date.now(); konuklar.set(kanal, c);
      c.on('data', async (d) => { son = Date.now(); if (!d || typeof d !== 'object') return; if (d.nabiz) return c.send({ nabiz: 1 }); if (JSON.stringify(d).length > 8192) return;
        if (d.bagla) return isci.postMessage({ t: 'bagla', kanal, token: d.bagla }); if (d.m && d.m.type !== 'create') { if (d.m.type === 'join') d.m.code = kod; const r = await isciKomut(d.m); c.open && c.send({ id: d.id, kod: r.kod, cevap: r.cevap }); } });
      const bit = () => { clearInterval(t); if (konuklar.delete(kanal)) isci.postMessage({ t: 'kopar', kanal }); }, t = setInterval(() => { if (Date.now() - son > 12000) { bit(); c.close(); } }, 3000); c.on('close', bit); c.on('error', bit);
    });
    p.on('disconnected', () => { if (peer === p && !p.destroyed) { durum(navigator.onLine || yerelTest ? 'aciliyor' : 'cevrimdisi'); tekrar(); } });
    p.on('error', (e) => { if (peer !== p) return; if (e.type === 'peer-unavailable') return; if (acildi && !p.destroyed) return; p.destroy(); peer = null; durum(navigator.onLine ? 'aciliyor' : 'cevrimdisi'); setTimeout(() => kod === k && !peer && kapiAc(k), Math.min(15000, 1500 * 2 ** kurDeneme++)); });
  }
  function kapiKapat() { kod = ''; for (const c of konuklar.values()) c.close(); konuklar.clear(); if (peer) { const p = peer; peer = null; p.destroy(); } }

  /* --- konuk: kurucuya bağlan --- */
  let konukKod = '', nabiz = null;
  function konukBaglan(k) {
    return new Promise((tamam, olmadi) => {
      kesKonuk(); konukKod = k; if (typeof Peer === 'undefined') return olmadi(new Error('Bağlantı bileşeni yüklenemedi. Sayfayı yenile.')); const p = peer = new Peer(secenek); let bitti = false; const son = (e) => { if (!bitti) { bitti = true; clearTimeout(z); e ? olmadi(e) : tamam(); } };
      const z = setTimeout(() => son(new Error('Kurucunun telefonuna ulaşılamadı. Kurucunun oyun sayfası açık olmalı. İkiniz de aynı Wi-Fi\'a bağlanıp tekrar deneyin.')), 15000);
      p.on('open', () => { const c = baglanti = p.connect(ONEK + k, { reliable: true, serialization: 'json' }); let canli = Date.now();
        c.on('open', () => { son(); clearInterval(nabiz); nabiz = setInterval(() => { if (Date.now() - canli > 12000) { c.close(); kopuk(c); } else if (c.open) c.send({ nabiz: 1 }); }, 3000); });
        c.on('data', (d) => { canli = Date.now(); if (d.v) gorunum(d.v); else if (d.id && bekle[d.id]) { bekle[d.id](d); delete bekle[d.id]; } }); c.on('close', () => kopuk(c)); c.on('error', () => kopuk(c)); });
      p.on('error', (e) => son(new Error(e.type === 'peer-unavailable' ? 'Bu kodla açık bir oda yok. Kodu kontrol et; kurucunun oyun sayfası açık olmalı.' : 'Bağlantı kurulamadı. İnternetini kontrol et.')));
    });
  }
  function kesKonuk() { clearInterval(nabiz); const p = peer; baglanti = null; if (kip === 'konuk' && p) { peer = null; p.destroy(); } }
  let kopT; function kopuk(c) { if (c !== baglanti || kip !== 'konuk') return; baglanti = null; clearInterval(nabiz); durum('koptu'); clearTimeout(kopT); kopT = setTimeout(() => kip === 'konuk' && konukKod && api.yenidenBaglan(), 1500); }
  const konukKomut = (m) => new Promise((r, x) => { if (!baglanti || !baglanti.open) return x(new Error('Kurucuyla bağlantı koptu, yeniden bağlanılıyor.')); const id = ++no; bekle[id] = r; baglanti.send({ id, m }); setTimeout(() => { if (bekle[id]) { delete bekle[id]; x(new Error('Kurucudan cevap gelmedi.')); } }, 8000); });

  /* --- sunucu kipi --- */
  let es = null;
  const sunucuKomut = async (m) => { const r = await fetch('api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) }); return cevapla({ kod: r.status, cevap: await r.json() }); };

  const api = {
    get kip() { return kip; }, get sunucusuz() { return kip !== 'sunucu'; }, get kod() { return kod; },
    kur(g, d) { gorunum = g; durum = d; },
    // Sayfa bir sunucudan mı geldi? GitHub Pages POST isteğine 404/405 verir.
    async bul() { if (param.get('kip') === 'yerel') return (kip = 'kurucu'); try { const r = await fetch('api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"yokla"}' }); const j = await r.json(); if (!j.sunucu) throw 0; kip = 'sunucu'; } catch { kip = 'kurucu'; } return kip; },
    async komut(m) { if (kip === 'sunucu') return sunucuKomut(m); return cevapla(await (kip === 'konuk' ? konukKomut(m) : isciKomut(m))); },
    akis(token, h) { // canlı görünüm akışını aç
      if (kip === 'sunucu') { if (es) es.close(); es = new EventSource('events?t=' + encodeURIComponent(token)); es.onmessage = (e) => gorunum(JSON.parse(e.data)); es.addEventListener('replaced', () => { es.close(); h.degisti(); }); es.onerror = () => { if (es.readyState === 2) h.koptu(); }; } else if (kip === 'konuk') baglanti.send({ bagla: token }); else isci.postMessage({ t: 'bagla', kanal: 'ben', token });
    },
    kapiAc(k) { if (kip === 'kurucu' && kod !== k) kapiAc(k); }, kapiKapat() { if (kip === 'kurucu' && kod) kapiKapat(); },
    async konukOl(k) { await konukHazir(k); }, konukBirak() { if (kip === 'konuk') { kesKonuk(); konukKod = ''; kip = 'kurucu'; } },
    yenidenBaglan: () => {}, uyan() { if (kip === 'kurucu' && peer && peer.disconnected && !peer.destroyed) peer.reconnect(); else if (kip === 'konuk' && konukKod && (!baglanti || !baglanti.open)) api.yenidenBaglan(); },
    konukSayisi: () => konuklar.size,
  };
  async function konukHazir(k) { kip = 'konuk'; try { await konukBaglan(k); } catch (e) { kesKonuk(); throw e; } }
  return api;
})();
