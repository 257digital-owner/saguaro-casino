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
// Craps: exact long-run return of every bet, worked out over all 36 throws with the real settling code
{
  const rolls = []; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) rolls.push([a, b]);
  const STAKE = 360000, ids = new Map(), states = []; // every position the bets can reach, then solved by repeating until it settles
  const visit = (bets, point) => {
    const key = JSON.stringify([bets, point]); if (ids.has(key)) return ids.get(key);
    const id = states.push({ now: 0, to: [], v: 0 }) - 1; ids.set(key, id);
    for (const [a, b] of rolls) { const r = E.crapsRoll(bets, point, a, b); states[id].now += r.back / 36; if (Object.keys(r.bets).length) states[id].to.push(visit(r.bets, r.point)); }
    return id;
  };
  const value = (bets, point) => { // chips expected back from these bets if they ride until decided
    const id = visit(bets, point);
    for (let i = 0; i < 600; i++) for (const x of states) x.v = x.now + x.to.reduce((t, k) => t + states[k].v, 0) / 36;
    return states[id].v;
  };
  const near = (got, want, what) => assert(Math.abs(got - want) < 1e-4, what + ' returns ' + got + ', not ' + want);
  near(value({ pass: STAKE }, 0) / STAKE, 1 - 7 / 495, 'pass line');
  near(value({ dp: STAKE }, 0) / STAKE, 1 - 3 / 220 * 36 / 35, 'don’t pass');
  near(value({ come: STAKE }, 4) / STAKE, 1 - 7 / 495, 'come');
  near(value({ dc: STAKE }, 4) / STAKE, 1 - 3 / 220 * 36 / 35, 'don’t come');
  for (const p of E.POINTS) { // odds bets carry no house edge at all
    const flat = value({ pass: STAKE }, p); near((value({ pass: STAKE, po: STAKE }, p) - flat) / STAKE, 1, 'odds on ' + p);
    const dont = value({ dp: STAKE }, p); near((value({ dp: STAKE, dpo: STAKE }, p) - dont) / STAKE, 1, 'lay odds on ' + p);
    near((value({ ['c' + p]: STAKE, ['co' + p]: STAKE }, 4) - value({ ['c' + p]: STAKE }, 4)) / STAKE, 1, 'come odds on ' + p);
  }
  const one = (spot, point) => rolls.reduce((t, [a, b]) => { const r = E.crapsRoll({ [spot]: STAKE }, point, a, b); return t + r.back + (r.bets[spot] || 0); }, 0) / 36 / STAKE;
  near(one('field', 6), 1 - 2 / 36, 'field'); near(one('any7', 6), 30 / 36, 'any seven'); near(one('craps', 6), 32 / 36, 'any craps'); near(one('yo', 6), 32 / 36, 'eleven');
  near(one('p6', 4), 1 - 1 / 216, 'place six'); near(one('p4', 6), 1 - 1 / 60, 'place four');
  assert.deepEqual(E.crapsRoll({ pass: 10, p6: 12 }, 0, 3, 4), { back: 20, bets: { p6: 12 }, point: 0 }); // place bets are off on the come-out
  assert.deepEqual(E.crapsRoll({ come: 10, c6: 10, co6: 50 }, 4, 3, 3), { back: 130, bets: { c6: 10 }, point: 4 });
  assert.equal(E.crapsLimit('po', { pass: 10 }, 6), 50); assert.equal(E.crapsLimit('pass', {}, 6), 0); assert.equal(E.crapsLimit('c6', {}, 4), 0);
}
const r = E.slotsReturn(); assert(r.total > 0.94 && r.total < 0.96, 'slots return ' + r.total);
{ let inn = 0, out = 0; const n = 400000; for (let i = 0; i < n; i++) { inn += 10; out += E.scoreGrid(E.spinReels()).wins.reduce((a, w) => a + w.pay, 0); } console.log('slots exact', r.total.toFixed(4), 'line-only simulated', (out / inn).toFixed(3), 'vs', r.line.toFixed(3)); }

// The hall and the arcade: presence, scores that must be possible, prizes that must be paid for
{
  const hs = new E.House(), got = [[], []], link = [0, 1].map((i) => hs.connect((m) => got[i].push(m))); link[0].recv({ t: 'hello', name: 'Ann' }); link[1].recv({ t: 'hello', name: 'Bo' });
  const last = (i, t) => got[i].filter((m) => m.t === t).pop(), no = (i) => last(i, 'welcome').no;
  link[0].recv({ t: 'walk', x: 1, z: 2, r: 0 }); link[1].recv({ t: 'walk', x: 900, z: 'x', r: 0 }); link[1].recv({ t: 'walk', x: 900, z: 3, r: 1 }); hs.crowdTick();
  assert.equal(last(0, 'crowd').on[0].name, 'Bo'); assert.equal(last(0, 'crowd').on[0].a[0], E.HALL.x); assert.deepEqual(last(1, 'crowd').on[0].a, [1, 2, 0]);
  link[0].recv({ t: 'say', k: 0 }); assert.equal(last(1, 'say').no, no(0));
  link[0].recv({ t: 'score', game: 'hoops', score: 10 }); assert(!last(0, 'result')); // never started
  link[0].recv({ t: 'play', game: 'hoops' }); link[0].recv({ t: 'score', game: 'hoops', score: 99999 }); assert(!last(0, 'result')); assert.equal(last(0, 'error').msg.slice(0, 10), 'That score');
  link[0].recv({ t: 'play', game: 'hoops' }); link[0].recv({ t: 'score', game: 'hoops', score: 12 }); assert.equal(last(0, 'result').won, 11); assert.equal(last(0, 'result').place, 1);
  link[0].recv({ t: 'prize', h: 7 }); assert.deepEqual(last(0, 'me')?.owned ?? [0], [0]); link[0].recv({ t: 'look', l: [3, 2, 7, 5] }); assert.deepEqual(last(0, 'me').look, [3, 2, 0, 5]);
  const p = [...hs.players.values()][0]; p.tickets = 100; link[0].recv({ t: 'prize', h: 1 }); assert.equal(p.tickets, 40); assert.deepEqual(last(0, 'me').look, [3, 2, 1, 5]);
  const chips = p.chips; assert.equal(chips, 2000); // tickets never touch chips
  const again = new E.House(), out = []; again.connect((m) => out.push(m)).recv({ t: 'hello', pass: last(0, 'me').pass }); assert.equal(out[0].tickets, 40); assert.deepEqual(out[0].owned, [0, 1]); // comes back after a restart
  link[0].close(); hs.crowdTick(); assert.deepEqual(last(1, 'crowd').off, [no(0)]);
}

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
  house.crowdTick();
  for (const c of clients) {
    const s = c.s, say = (m) => c.link.recv(m), d = R(100);
    if (d > 70) say(pick([{ t: 'walk', x: R(40) - 20, z: R(30) - 15, r: 1 }, { t: 'play', game: pick(Object.keys(E.ARCADE)) }, { t: 'score', game: 'claw', score: R(300) }, { t: 'prize', h: R(9) }, { t: 'look', l: [R(9), R(9), R(9)] }, { t: 'say', k: R(9) }]));
    if (d < 1) { c.link.close(); open(c); continue; }
    if (d < 3) { say({ t: 'leave' }); c.s = null; continue; }
    if (!s || d < 5) { say({ t: 'join', game: pick(['blackjack', 'roulette', 'craps', 'slots', 'holdem', 'holdem']), private: d === 4 }); continue; }
    if (s.chips < 100) say({ t: 'refill' });
    if (s.game === 'blackjack') { say({ t: 'act', a: 'bet', amount: pick([10, 50, 25, 0, 1e9, -5]) }); say({ t: 'act', a: pick(['deal', 'next']) }); if (s.options.length) say({ t: 'act', a: pick(s.options) }); }
    if (s.game === 'roulette') { say({ t: 'act', a: 'bets', bets: { [pick(E.SPOTS)]: pick([10, 20, 300]), red: 5 } }); say({ t: 'act', a: pick(['spin', 'next']) }); }
    if (s.game === 'craps') { say({ t: 'act', a: pick(['bet', 'bet', 'bet', 'down', 'undo']), spot: pick(E.CRAPS_SPOTS), amount: pick([10, 50, 1e9, -1]) }); say({ t: 'act', a: 'roll' }); }
    if (s.game === 'slots') say({ t: 'act', a: 'spin', line: pick(E.LINE_BETS) });
    if (s.game === 'holdem') { say({ t: 'act', a: 'buy' }); say({ t: 'act', a: 'next' }); if (s.legal) { const L = s.legal; say({ t: 'act', a: pick(['fold', 'check', 'call', 'call', 'raise']), to: pick([L.min, L.max, L.min + 7]) }); } }
    if (d > 97) say({ t: 'act', a: 'bets', bets: { __proto__x: 5, constructor: 5 } }), say({ t: 'join', game: 'constructor' }), say({ t: 'join', code: { x: 1 } }), say(null), say({ t: 'act' });
  }
  if (realNow() < stop) return void setTimeout(step, 1);
  console.log('ok: states', checked, 'blackjack states', hands, 'poker showdown states', shows, 'tables', house.tables.size); process.exit(0);
})();
