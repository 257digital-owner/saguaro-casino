// node test/online.test.js : two real WebSocket players share a private table on a real server
const assert = require('assert'), { spawn } = require('child_process'), path = require('path');
const start = (port) => new Promise((ok) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: port, PACE: '0.05', CHIP_SECRET: 'test-secret' } }); p.stdout.on('data', () => ok(p)); p.stderr.pipe(process.stderr); });
function player(port, name, pass) {
  const c = { all: [], waits: [] }, w = new WebSocket('ws://localhost:' + port + '/ws');
  w.onopen = () => w.send(JSON.stringify({ t: 'hello', name, pass }));
  w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.pass) c.pass = m.pass; if (m.t === 'state') c.s = m; c.all.push(m); c.waits = c.waits.filter((x) => !(x.f(m) && (x.ok(m), 1))); };
  c.say = (m) => w.send(JSON.stringify(m)); c.shut = () => w.close();
  c.until = (f) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error(name + ' timed out: ' + f)), 6000); c.waits.push({ f, ok: (m) => { clearTimeout(t); ok(m); } }); });
  return c;
}
(async () => {
  let srv = await start(10555); const a = player(10555, 'Ada'), b = player(10555, '<b>Bo</b>');
  const [wa, wb] = await Promise.all([a.until((m) => m.t === 'welcome'), b.until((m) => m.t === 'welcome')]);
  assert.equal(wa.chips, 2000); assert.equal(wb.name, 'bBob');
  a.say({ t: 'join', game: 'roulette', private: true }); const s = await a.until((m) => m.t === 'state');
  b.say({ t: 'join', code: s.code.toLowerCase() }); await b.until((m) => m.t === 'state' && m.others.some((o) => o.name === 'Ada'));
  a.say({ t: 'act', a: 'bets', bets: { red: 100 } }); await b.until((m) => m.t === 'state' && m.others[0]?.bets.red === 100);
  const spun = Promise.all([a, b].map((c) => c.until((m) => m.t === 'state' && m.phase === 'result')));
  b.say({ t: 'act', a: 'bets', bets: { black: 100 } }); a.say({ t: 'act', a: 'spin' }); b.say({ t: 'act', a: 'spin' });
  const [ra, rb] = await spun; assert.equal(ra.number, rb.number); assert(ra.net !== rb.net || ra.number === 0);
  b.say({ t: 'say', k: 1 }); await a.until((m) => m.t === 'say' && m.text === 'Nice hand');
  a.say({ t: 'leave' }); await a.until((m) => m.t === 'lobby');
  a.say({ t: 'join', game: 'holdem', private: true }); await a.until((m) => m.t === 'state' && m.phase === 'preflop');
  const had = ra.chips; srv.kill('SIGKILL'); await new Promise((r) => setTimeout(r, 300));
  srv = await start(10556); const again = player(10556, '', a.pass), w2 = await again.until((m) => m.t === 'welcome');
  assert.equal(w2.chips, had, 'balance after restart'); assert.equal(w2.name, 'Ada');
  const [body, sig] = a.pass.split('.'), fake = Buffer.from(JSON.stringify({ id: 'X', name: 'X', chips: 1e9 })).toString('base64url') + '.' + sig;
  assert.equal((await player(10556, 'Cheat', fake).until((m) => m.t === 'welcome')).chips, 2000);
  const get = (u) => fetch('http://localhost:10556' + u); assert.equal((await get('/healthz')).status, 200); assert.equal((await get('/..%2fserver.js')).status, 404); assert.equal((await get('/%')).status, 404);
  const z = Buffer.from(await (await get('/godot.zip')).arrayBuffer()); assert.equal(z.readUInt32LE(0), 0x04034b50); require('fs').writeFileSync('/tmp/godot.zip', z);
  const whole = Buffer.from(await (await get('/godot-project.zip')).arrayBuffer()); require('fs').writeFileSync('/tmp/godot-project.zip', whole);
  srv.kill(); console.log('ok: shared table, restart recovery, forged balance refused, add-on download'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
