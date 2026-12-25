'use strict';
/*
 * Oyun Odası sunucusu.  Çalıştırma: node server.js  (Node.js 18+, npm paketi gerekmez)
 *   istemci -> sunucu : POST api      (komut ve hamleler, JSON)
 *   sunucu -> istemci : GET  events   (Server-Sent Events)
 * Oda ve oyun mantığı oda.js ile oyun-*.js dosyalarındadır; burada yalnızca HTTP var.
 */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), zlib = require('zlib');
const PORT = Number(process.env.PORT) || 3000, HEARTBEAT_MS = 15_000, MAX_BODY = 8192;
const merkez = require('./oda')({ GRACE_MS: Number(process.env.GRACE_MS) || 90_000, HIZ: Number(process.env.HIZ) || 1 });

/* ---------- HTTP ---------- */
function lanAddresses() {
  const score = (ip) => (ip.startsWith('192.168.56.') ? 3 : ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2); let ifs;
  try { ifs = os.networkInterfaces(); } catch { return []; } // yeni Android'de (Termux) izin hatası verebiliyor
  return Object.values(ifs).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address).sort((a, b) => score(a) - score(b));
}
const sendJson = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
function handleApi(req, res) {
  if (!String(req.headers['content-type']).startsWith('application/json')) return sendJson(res, 415, { error: 'JSON bekleniyor.' });
  const chunks = []; let size = 0; req.on('data', (d) => { size += d.length; if (size > MAX_BODY) req.destroy(); else chunks.push(d); }); req.on('error', () => {});
  req.on('end', () => {
    let m; try { m = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return sendJson(res, 400, { error: 'Bozuk istek.' }); }
    const { kod, cevap } = merkez.komut(m); if (cevap.token) Object.assign(cevap, { lan: lanAddresses()[0] || null, port: PORT }); sendJson(res, kod, cevap);
  });
}
const akis = new Set();
function handleEvents(req, res, url) {
  const yaz = (v) => res.write(`data: ${JSON.stringify(v)}\n\n`), basla = [];
  // Başlık, ilk görünümden önce yazılsın diye ilk veri kuyruğa alınır
  let acik = false; const kopar = merkez.bagla(url.searchParams.get('t'), (v) => (acik ? yaz(v) : basla.push(v)), () => { res.write('event: replaced\ndata: 1\n\n'); res.end(); });
  if (!kopar) return sendJson(res, 401, { error: 'Oturum yok.' });
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }); req.socket.setNoDelay(true); res.write('retry: 1500\n\n');
  acik = true; basla.forEach(yaz); akis.add(res); res.on('close', () => { akis.delete(res); kopar(); });
}
// Tarayıcı dosyaları. Kurallar da istemciye açık: sunucusuz kipte telefonda çalışıyorlar.
const DOSYA = { '/': 'index.html' };
for (const f of fs.readdirSync(__dirname)) if (/^((ekran|oyun)-[a-z0-9]+\.(js|css)|(ortak|oda|taslar|isci|sw|peerjs\.min)\.js|index\.html|icon\.png|manifest\.webmanifest)$/.test(f)) DOSYA['/' + f] = f;
const TIP = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', webmanifest: 'application/manifest+json; charset=utf-8' }, bellek = {};
function handleFile(req, res, f) {
  let b = bellek[f]; if (!b) { try { const d = fs.readFileSync(path.join(__dirname, f)); b = bellek[f] = { d, z: f.endsWith('png') ? null : zlib.gzipSync(d), e: '"' + crypto.createHash('md5').update(d).digest('hex') + '"' }; } catch { res.writeHead(404); return res.end('Dosya eksik: ' + f); } }
  const h = { 'Content-Type': TIP[f.split('.').pop()], 'Cache-Control': 'no-cache', ETag: b.e, Vary: 'Accept-Encoding' }; if (req.headers['if-none-match'] === b.e) { res.writeHead(304, h); return res.end(); }
  if (b.z && /gzip/.test(req.headers['accept-encoding'] || '')) { h['Content-Encoding'] = 'gzip'; res.writeHead(200, h); return res.end(b.z); } res.writeHead(200, h); res.end(b.d);
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/saglik') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok ' + merkez.odaSayisi() + ' oda, surum 12252125'); }
  if (req.method === 'POST' && url.pathname === '/api') return handleApi(req, res);
  if (req.method === 'GET' && url.pathname === '/events') return handleEvents(req, res, url);
  if ((req.method === 'GET' || req.method === 'HEAD') && Object.hasOwn(DOSYA, url.pathname)) return handleFile(req, res, DOSYA[url.pathname]);
  res.writeHead(404); res.end();
});
// Son güvenlik ağı: yakalanmayan hata süreci kapatmasın, kayda düşsün
process.on('uncaughtException', (e) => console.error('yakalanmayan hata', e && e.stack));
process.on('unhandledRejection', (e) => console.error('yakalanmayan söz', e));
if (require.main === module) {
  setInterval(merkez.tick, 100); setInterval(() => { for (const r of akis) r.write(': hb\n\n'); }, HEARTBEAT_MS);
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} kullanımda. Başka port dene: PORT=8080 node server.js` : e); process.exit(1); });
  server.listen(PORT, '0.0.0.0', () => { console.log('\n  Oyun Odası hazır:\n'); for (const ip of lanAddresses()) console.log(`    http://${ip}:${PORT}`); console.log(`    http://localhost:${PORT}\n`); });
}
