// node test/online.test.js : two real WebSocket players meet in the hall on a real server
const assert = require('assert'), { spawn } = require('child_process'), path = require('path');
const start = (port) => new Promise((ok) => { const p = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: port, CHIP_SECRET: 'test-secret', GAMES_URL: '', SCORE_FILE: '' } }); p.stdout.on('data', () => ok(p)); p.stderr.pipe(process.stderr); });
function player(port, name, pass) {
  const c = { waits: [] }, w = new WebSocket('ws://localhost:' + port + '/ws');
  w.onopen = () => w.send(JSON.stringify({ t: 'hello', name, pass }));
  w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.pass) c.pass = m.pass; c.waits = c.waits.filter((x) => !(x.f(m) && (x.ok(m), 1))); };
  c.say = (m) => w.send(JSON.stringify(m));
  c.until = (f) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error(name + ' timed out: ' + f)), 6000); c.waits.push({ f, ok: (m) => { clearTimeout(t); ok(m); } }); });
  return c;
}
(async () => {
  let srv = await start(10555); const a = player(10555, 'Ada'), b = player(10555, '<b>Bo</b>');
  const [wa, wb] = await Promise.all([a.until((m) => m.t === 'welcome'), b.until((m) => m.t === 'welcome')]);
  assert.equal(wa.games.length, 21); assert.equal(wb.name, 'bBob');
  a.say({ t: 'walk', x: 0, z: 0, r: 0 }); b.say({ t: 'walk', x: 1, z: 1, r: 0 });
  await a.until((m) => m.t === 'crowd' && m.on.some((o) => o.name === 'bBob'));
  b.say({ t: 'say', k: 1 }); await a.until((m) => m.t === 'say' && m.text === 'Good game');
  a.say({ t: 'look', l: [2, 1, 5, 4] }); await a.until((m) => m.t === 'me');
  srv.kill('SIGKILL'); await new Promise((r) => setTimeout(r, 300));
  srv = await start(10556); const w2 = await player(10556, '', a.pass).until((m) => m.t === 'welcome');
  assert.equal(w2.name, 'Ada'); assert.deepEqual(w2.look, [2, 1, 5, 4]);
  const get = (u) => fetch('http://localhost:10556' + u);
  assert.equal((await get('/healthz')).status, 200); assert.equal((await get('/')).status, 200); assert.equal((await get('/..%2fserver.js')).status, 404); assert.equal((await get('/%')).status, 404);
  const z = await get('/bens-arcade-godot.zip'); assert.equal(z.headers.get('content-type'), 'application/zip'); assert.equal((await z.arrayBuffer()).byteLength > 1000, true);
  assert.equal((await get('/drben/')).status, 200); assert.equal((await get('/drben/game.js')).status, 200); assert.equal((await get('/art/drben.jpg')).status, 200);
  const post = async (b) => { const r = await fetch('http://localhost:10556/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return { code: r.status, ...(await r.json()) }; };
  const one = await post({ name: '<i>Ada', score: 5000 }); assert.deepEqual(one.top, [{ name: 'iAda', score: 5000 }]);
  assert.deepEqual((await post({ name: 'Ada', score: 100, pass: one.pass })).top, [{ name: 'Ada', score: 5000 }]);
  assert.equal((await post({ name: 'x', score: 1e12 })).code, 400); assert.equal((await post({ name: '', score: 5 })).code, 400);
  srv.kill(); await new Promise((r) => setTimeout(r, 300)); srv = await start(10557);
  const back = await fetch('http://localhost:10557/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: one.pass }) }); assert.deepEqual((await back.json()).top, [{ name: 'iAda', score: 5000 }]);
  srv.kill(); console.log('ok: two players, restart keeps name and look, files served'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
