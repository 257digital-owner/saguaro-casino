// Ben's Arcade & Godz Casino server: web page, live tables over WebSocket, and the Godot add-on download.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { House } = require('./public/engine.js'), ws = require('./ws.js');

const PORT = process.env.PORT || 10000, PUB = path.join(__dirname, 'public'), GODOT = path.join(__dirname, 'godot');
const SECRET = process.env.CHIP_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.CHIP_SECRET) console.warn('CHIP_SECRET is not set, so saved chip balances reset whenever this server restarts.');

// A player's balance travels with them as a signed pass, so it survives a restart without a database.
const mac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const sign = (o) => { const b = Buffer.from(JSON.stringify(o)).toString('base64url'); return b + '.' + mac(b); };
const read = (s) => {
  const [b, m] = String(s).split('.'); if (!b || !m) return null;
  const a = Buffer.from(m), c = Buffer.from(mac(b));
  if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return null;
  try { return JSON.parse(Buffer.from(b, 'base64url').toString()); } catch { return null; }
};
const house = new House({ sign, read, pace: +process.env.PACE || 1 });
setInterval(() => house.tick(), 2500); setInterval(() => house.crowdTick(), 125);

function zip(files) { // [{name, data}] to a standard .zip
  const out = [], dir = []; let at = 0;
  for (const f of files) {
    const name = Buffer.from(f.name), body = zlib.deflateRawSync(f.data), h = Buffer.alloc(30), d = Buffer.alloc(46), crc = zlib.crc32(f.data);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x5d21, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(f.data.length, 22); h.writeUInt16LE(name.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4); d.writeUInt16LE(20, 6); d.writeUInt16LE(8, 10); d.writeUInt16LE(0x5d21, 14); d.writeUInt32LE(crc, 16); d.writeUInt32LE(body.length, 20); d.writeUInt32LE(f.data.length, 24); d.writeUInt16LE(name.length, 28); d.writeUInt32LE(at, 42);
    out.push(h, name, body); dir.push(d, name); at += 30 + name.length + body.length;
  }
  const c = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...out, c, e]);
}
function walk(dir, base = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((f) => !f.name.startsWith('.')).flatMap((f) => f.isDirectory() ? walk(path.join(dir, f.name), base + f.name + '/') : [{ name: base + f.name, data: fs.readFileSync(path.join(dir, f.name)) }]);
}
function liveUrl(req) {
  const host = /^[a-z0-9.-]+(:\d+)?$/i.test(req.headers.host || '') ? req.headers.host : 'localhost:' + PORT;
  const secure = String(req.headers['x-forwarded-proto'] || '').startsWith('https');
  return process.env.RENDER_EXTERNAL_URL || (secure ? 'https://' : 'http://') + host;
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff' };

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  const reply = (code, type, body, more) => { res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*', ...more }); res.end(req.method === 'HEAD' ? undefined : body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, 'text/plain', 'Use GET');
  if (url === '/healthz') return reply(200, 'application/json', JSON.stringify({ ok: true, online: house.lobby().online }));
  if (url === '/godot.zip' || url === '/godot-project.zip') { // add-on alone, or a whole project, with this server's own address filled in
    const whole = url === '/godot-project.zip', name = whole ? 'godz_casino_project.zip' : 'godz_casino_godot.zip';
    const files = walk(GODOT).filter((f) => whole || f.name.startsWith('addons/'))
      .map((f) => /\.(gd|md)$/.test(f.name) ? { ...f, data: Buffer.from(f.data.toString().replaceAll('https://saguaro-casino.onrender.com', liveUrl(req))) } : f);
    return reply(200, 'application/zip', zip(files), { 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
  }
  const file = path.join(PUB, path.normalize(url === '/' ? '/index.html' : decodeURIComponent(url.replace(/%(?![0-9a-f]{2})/gi, '%25'))));
  if (!file.startsWith(PUB + path.sep)) return reply(404, 'text/plain', 'Not found');
  fs.readFile(file, (err, data) => err ? reply(404, 'text/plain', 'Not found') : reply(200, TYPES[path.extname(file)] || 'application/octet-stream', data, { 'Cache-Control': 'no-cache' }));
});

let live = 0;
server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => {});
  if ((req.url || '').split('?')[0] !== '/ws' || live >= 1500) return socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n');
  let link = null;
  const conn = ws.accept(req, socket, head, {
    onText: (text) => { let m; try { m = JSON.parse(text); } catch { return; } link?.recv(m); },
    onClose: () => { live--; link?.close(); }
  });
  if (!conn) return;
  live++;
  link = house.connect((m) => conn.send(JSON.stringify(m)), () => conn.close());
});
server.listen(PORT, '0.0.0.0', () => console.log("Ben's Arcade & Godz Casino is open on port " + PORT));
process.on('SIGTERM', () => { server.close(); setTimeout(() => process.exit(0), 500); });
