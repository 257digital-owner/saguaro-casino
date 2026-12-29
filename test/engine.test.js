// node test/engine.test.js : checks hand ranking, payouts and chip accounting
const assert = require('assert'), E = require('../public/engine.js');
const h = (s) => E.rank(s.split(' '));
const order = ['2S 4H 6D 8C TS', 'AS KH 9D 5C 3S', '2S 2H 9D 5C 3S', 'AS AH 4D 5C 3S', '3S 3H 2D 2C 4S', 'KS KH 7D 7C 4S', '2S 2H 2D 5C 9S', 'AS 2H 3D 4C 5S', '6S 2H 3D 4C 5S', 'TS JH QD KC AS',
  '2S 4S 6S 8S TS', '2S 2H 2D 3C 3S', 'AS AH AD KC KS', '2S 2H 2D 2C 3S', 'AS 2S 3S 4S 5S', 'TS JS QS KS AS'].map((x) => h(x).score);
for (let i = 1; i < order.length; i++) assert(order[i] > order[i - 1], 'rank order at ' + i);
assert.equal(h('AS KS QS JS TS 2D 2C').name, 'Royal flush');
assert.equal(h('AS AH KD KC QS QD 2C').name, 'Two pair, aces and kings');
assert.equal(h('AS AH AD KC KS KD 2C').name, 'Full house, aces');
assert.equal(h('2S 3S 4S 5S 9S 6H 7D').name, 'Flush, nine high');
assert.equal(h('AS AH KD KC QS QD 2C').score, h('AS AH KD KC QS 3D 2C').score);
assert.deepEqual(E.bjValue(['AS', 'AH', '9D']), { total: 21, soft: true });
assert.equal(E.bjValue(['AS', 'TH', '9D']).total, 20);
assert.equal(E.rouletteReturn({ n17: 10, black: 20, d2: 30 }, 17), 360 + 40 + 90);
assert.equal(E.rouletteReturn({ red: 10, even: 10, low: 10, c3: 10 }, 0), 0);
for (const k of E.SPOTS) { let t = 0; for (let n = 0; n < 37; n++) t += E.rouletteReturn({ [k]: 1 }, n); assert.equal(t, 36, k); } // every bet returns 36/37
const r = E.slotsReturn(); assert(r.total > 0.94 && r.total < 0.96, 'slots return ' + r.total);
{ let inn = 0, out = 0; const n = 400000; for (let i = 0; i < n; i++) { inn += 10; out += E.scoreGrid(E.spinReels()).wins.reduce((a, w) => a + w.pay, 0); } console.log('slots exact', r.total.toFixed(4), 'line-only simulated', (out / inn).toFixed(3), 'vs', r.line.toFixed(3)); }

// Random players hammer every game, coming and going. Chips must never appear or vanish, and nothing may throw.
process.on('uncaughtException', (e) => { console.error(e); process.exit(1); });
const house = new E.House({ pace: 0.002, grace: 20 }), R = (n) => Math.floor(Math.random() * n), pick = (a) => a[R(a.length)];
let hands = 0, shows = 0, checked = 0;
const clients = Array.from({ length: 24 }, (_, i) => ({ i }));
function open(c) {
  c.link = house.connect((m) => {
    if (m.t === 'welcome') { c.pass = m.pass; c.id = m.id; }
    if (m.pass) { c.pass = m.pass; assert(JSON.parse(m.pass).chips >= 0); }
    if (m.t !== 'state') return; c.s = m; checked++;
    assert(Number.isInteger(m.chips) && m.chips >= 0, 'chips ' + m.chips);
    if (m.game === 'holdem') {
      if (m.phase === 'show') shows++;
      m.seats.forEach((s, k) => { if (s) { assert(Number.isInteger(s.stack) && s.stack >= 0); if (k !== m.me && m.phase === 'preflop' && !s.allin && m.seats.filter((x) => x && !x.folded && !x.allin).length > 1) s.cards.forEach((x) => assert.equal(x, '??')); } });
    }
    if (m.game === 'blackjack' && m.phase === 'play' && m.dealer.length) { hands++; assert.equal(m.dealer[1], '??'); }
  });
  c.link.recv({ t: 'hello', name: 'P' + c.i, pass: c.pass });
}
clients.forEach(open);
const realNow = Date.now; let skew = 0; Date.now = () => realNow() + (skew += 5); // keeps the message limit out of the way
// Poker accounting: total on a poker table only changes when someone sits, leaves, tops up or a house player reloads
const H = E.GAMES.holdem.prototype, fin = H.finish;
H.finish = function () {
  const sum = () => this.seats.reduce((a, s) => a + (s ? s.stack : 0), 0), before = sum() + this.pot(), n = this.live().length, cards = this.seats.flatMap((s) => s ? s.cards : []).concat(this.board);
  assert.equal(new Set(cards).size, cards.length, 'duplicate card'); assert(n >= 1);
  fin.call(this); assert.equal(sum(), before, 'pot not fully paid');
};
const stop = realNow() + 12000;
(function step() {
  for (const c of clients) {
    const s = c.s, say = (m) => c.link.recv(m), d = R(100);
    if (d < 1) { c.link.close(); open(c); continue; }
    if (d < 3) { say({ t: 'leave' }); c.s = null; continue; }
    if (!s || d < 5) { say({ t: 'join', game: pick(['blackjack', 'roulette', 'slots', 'holdem', 'holdem']), private: d === 4 }); continue; }
    if (s.chips < 100) say({ t: 'refill' });
    if (s.game === 'blackjack') { say({ t: 'act', a: 'bet', amount: pick([10, 50, 25, 0, 1e9, -5]) }); say({ t: 'act', a: pick(['deal', 'next']) }); if (s.options.length) say({ t: 'act', a: pick(s.options) }); }
    if (s.game === 'roulette') { say({ t: 'act', a: 'bets', bets: { [pick(E.SPOTS)]: pick([10, 20, 300]), red: 5 } }); say({ t: 'act', a: pick(['spin', 'next']) }); }
    if (s.game === 'slots') say({ t: 'act', a: 'spin', line: pick(E.LINE_BETS) });
    if (s.game === 'holdem') { say({ t: 'act', a: 'buy' }); say({ t: 'act', a: 'next' }); if (s.legal) { const L = s.legal; say({ t: 'act', a: pick(['fold', 'check', 'call', 'call', 'raise']), to: pick([L.min, L.max, L.min + 7]) }); } }
    if (d > 97) say({ t: 'act', a: 'bets', bets: { __proto__x: 5, constructor: 5 } }), say({ t: 'join', game: 'constructor' }), say({ t: 'join', code: { x: 1 } }), say(null), say({ t: 'act' });
  }
  if (realNow() < stop) return void setTimeout(step, 1);
  console.log('ok: states', checked, 'blackjack states', hands, 'poker showdown states', shows, 'tables', house.tables.size); process.exit(0);
})();
