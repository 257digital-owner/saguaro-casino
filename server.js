// Ben's Arcade server: the web page, who is in the hall over WebSocket, and the list of games on the machines.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { House, lineup } = require('./public/engine.js'), ws = require('./ws.js');

const PORT = process.env.PORT || 10000, PUB = path.join(__dirname, 'public');
// games.json on the main branch holds what the owner has approved, so a new game shows up without a redeploy.
const GAMES_URL = process.env.GAMES_URL ?? 'https://raw.githubusercontent.com/257digital-owner/saguaro-casino/main/games.json';
const SECRET = process.env.CHIP_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.CHIP_SECRET) console.warn('CHIP_SECRET is not set, so saved names and looks reset whenever this server restarts.');

// A player's name and look travel with them as a signed pass, so it survives a restart without a database.
const mac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const sign = (o) => { const b = Buffer.from(JSON.stringify(o)).toString('base64url'); return b + '.' + mac(b); };
const read = (s) => {
  const [b, m] = String(s).split('.'); if (!b || !m) return null;
  const a = Buffer.from(m), c = Buffer.from(mac(b));
  if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return null;
  try { return JSON.parse(Buffer.from(b, 'base64url').toString()); } catch { return null; }
};
const house = new House({ sign, read });
const OWN_HOST = (() => { try { return new URL(process.env.RENDER_EXTERNAL_URL).host; } catch { return ''; } })();
async function loadGames() {
  try {
    const sent = GAMES_URL ? await (await fetch(GAMES_URL, { signal: AbortSignal.timeout(8000) })).json() : JSON.parse(fs.readFileSync(path.join(__dirname, 'games.json'), 'utf8'));
    house.setGames(lineup(sent, OWN_HOST));
  } catch (e) { console.warn('Could not read the games list:', e.message); }
}
try { house.setGames(lineup(JSON.parse(fs.readFileSync(path.join(__dirname, 'games.json'), 'utf8')), OWN_HOST)); } catch (e) { console.warn(e.message); }
loadGames(); setInterval(loadGames, 120000).unref();
setInterval(() => house.tick(), 2500); setInterval(() => house.crowdTick(), 125);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff', '.jpg': 'image/jpeg', '.zip': 'application/zip' };

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  const reply = (code, type, body, more) => { res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*', ...more }); res.end(req.method === 'HEAD' ? undefined : body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, 'text/plain', 'Use GET');
  if (url === '/healthz') return reply(200, 'application/json', JSON.stringify({ ok: true, online: house.online || 0 }));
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
