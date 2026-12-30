// node test/engine.test.js : the 21 machines, link checks, the hall and the approval script
const assert = require('assert'), fs = require('fs'), path = require('path');
const E = require('../public/engine.js'), { apply } = require('../scripts/approve.js');
const full = E.lineup([]);
assert.equal(full.length, 21); assert.equal(full.filter(Boolean).length, 3); assert.deepEqual(full.slice(0, 2).map((g) => g.title), ['Cryptbreakers', 'Hellrift']); assert.equal(full[2].title, 'Dr Ben');
for (const bad of ['http://a.com', 'javascript:alert(1)', 'data:text/html,x', 'https://u:p@a.com', 'https://localhost', 'nonsense']) assert.equal(E.gameUrl(bad), '', bad);
assert.equal(E.lineup([{ title: 'Mine', url: 'https://me.example/' }], 'me.example')[3], null, 'the arcade cannot hold itself');
assert.equal(E.lineup(Array.from({ length: 40 }, (_, i) => ({ title: 'G' + i, url: 'https://g.example/' + i }))).length, 21);
assert.equal(E.lineup([{ title: '<img src=x>', url: 'https://g.example/' }])[3].title, 'img srcx');
const issue = (n, url) => ({ number: n, body: `### Game name\n\nSky Run\n\n### Your name\n\nAda\n\n### Game link\n\n${url}\n` });
let list = apply([], issue(1, 'https://ada.itch.io/sky'), 'approved');
assert.deepEqual(list, [{ issue: 1, title: 'Sky Run', by: 'Ada', url: 'https://ada.itch.io/sky' }]);
assert.equal(apply(list, issue(1, 'https://ada.itch.io/sky'), 'approved').length, 1);
assert.deepEqual(apply(list, issue(1, ''), 'removed'), []);
assert.throws(() => apply([], issue(2, 'http://no.example'), 'approved'));
assert.throws(() => apply(list, issue(2, 'https://ada.itch.io/sky'), 'approved'), /Not added/);

const house = new E.House({ grace: 0 }), seen = [[], []];
const [a, b] = seen.map((box) => house.connect((m) => box.push(m)));
a.recv({ t: 'hello', name: 'Ada' }); b.recv({ t: 'hello', name: 'Bo' });
a.recv({ t: 'walk', x: 99, z: 0, r: 0 }); b.recv({ t: 'walk', x: 1, z: 1, r: 0 }); a.recv({ t: 'play', k: 1 }); a.recv({ t: 'play', k: 7 }); house.crowdTick();
const crowd = seen[1].findLast((m) => m.t === 'crowd'); assert.equal(crowd.on[0].g, 'Hellrift'); assert.equal(crowd.on[0].a[0], E.HALL.x);
a.recv({ t: 'look', l: [1, 2, 7, 3] }); assert.deepEqual(seen[0].findLast((m) => m.t === 'me').look, [1, 2, 7, 3]);
house.setGames(E.lineup(list)); assert.equal(seen[1].findLast((m) => m.t === 'games').games[3].title, 'Sky Run');

// the Godot download holds exactly the add-on files in this repo
const zip = fs.readFileSync(path.join(__dirname, '..', 'public', 'bens-arcade-godot.zip')), zlib = require('zlib');
let at = 0; const inside = {};
while (zip.readUInt32LE(at) === 0x04034b50) { const size = zip.readUInt32LE(at + 18), n = zip.readUInt16LE(at + 26), x = zip.readUInt16LE(at + 28), start = at + 30 + n + x; inside[zip.toString('utf8', at + 30, at + 30 + n)] = zlib.inflateRawSync(zip.subarray(start, start + size)).toString(); at = start + size; }
const dir = 'addons/bens_arcade', files = fs.readdirSync(path.join(__dirname, '..', 'godot', dir)).map((f) => dir + '/' + f).sort();
assert.deepEqual(Object.keys(inside).sort(), files);
for (const f of files) assert.equal(inside[f], fs.readFileSync(path.join(__dirname, '..', 'godot', f), 'utf8'), f + ' is stale in the zip');
console.log('ok: machines, links, approvals, hall, Godot download');
process.exit(0);
