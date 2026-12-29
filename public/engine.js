/* Ben's Arcade & Godz Casino, the engine: every rule, shuffle and payout lives here.
   The Node server runs it for online play. The web page can also run it by itself for solo practice.
   Play chips only. Nothing here buys, sells or cashes out anything. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.CasinoEngine = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const START_CHIPS = 2000;
  const PHRASES = ['Good luck', 'Nice hand', 'Ouch', 'So close', 'Well played', 'One more'];

  // ---------- chance ----------
  function rnd(n) { // unbiased whole number from 0 to n-1, from the system's secure generator
    const limit = Math.floor(4294967296 / n) * n, buf = new Uint32Array(1);
    do globalThis.crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % n;
  }
  function randomId(len) {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = ''; for (let i = 0; i < len; i++) s += abc[rnd(abc.length)];
    return s;
  }
  const RANKS = '23456789TJQKA', SUITS = 'SHDC';
  function deck(count) {
    const d = [];
    for (let k = 0; k < count; k++) for (const s of SUITS) for (const r of RANKS) d.push(r + s);
    for (let i = d.length - 1; i > 0; i--) { const j = rnd(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }
  const whole = (v) => (Number.isSafeInteger(v) ? v : NaN);

  // ---------- blackjack values ----------
  function bjValue(cards) {
    let total = 0, aces = 0;
    for (const c of cards) {
      const r = c[0];
      if (r === 'A') { aces++; total += 11; } else total += 'TJQK'.includes(r) ? 10 : +r;
    }
    while (total > 21 && aces) { total -= 10; aces--; }
    return { total, soft: aces > 0 };
  }
  const isBlackjack = (cards) => cards.length === 2 && bjValue(cards).total === 21;

  // ---------- poker hand ranking: best five of up to seven ----------
  const ONE = ['twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];
  const HIGH = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  function straightTop(mask) {
    for (let t = 12; t >= 4; t--) if (((mask >> (t - 4)) & 31) === 31) return t;
    return (mask & 0b1000000001111) === 0b1000000001111 ? 3 : -1;
  }
  function rank(cards) {
    const n = new Array(13).fill(0), suitMask = { S: 0, H: 0, D: 0, C: 0 }, suitN = { S: 0, H: 0, D: 0, C: 0 };
    let mask = 0;
    for (const c of cards) {
      const r = RANKS.indexOf(c[0]), s = c[1];
      n[r]++; mask |= 1 << r; suitMask[s] |= 1 << r; suitN[s]++;
    }
    const pack = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] || 0); return v; };
    const tops = (m, k) => { const o = []; for (let r = 12; r >= 0 && o.length < k; r--) if (m >> r & 1) o.push(r); return o; };
    for (const s of SUITS) if (suitN[s] >= 5) {
      const t = straightTop(suitMask[s]);
      if (t >= 0) return { score: pack(8, [t]), name: t === 12 ? 'Royal flush' : 'Straight flush' };
    }
    const quads = [], trips = [], pairs = [];
    for (let r = 12; r >= 0; r--) { if (n[r] === 4) quads.push(r); else if (n[r] === 3) trips.push(r); else if (n[r] === 2) pairs.push(r); }
    if (quads.length) return { score: pack(7, [quads[0], ...tops(mask & ~(1 << quads[0]), 1)]), name: 'Four ' + ONE[quads[0]] };
    if (trips.length && (trips.length > 1 || pairs.length)) {
      const p = Math.max(trips[1] ?? -1, pairs[0] ?? -1);
      return { score: pack(6, [trips[0], p]), name: 'Full house, ' + ONE[trips[0]] };
    }
    for (const s of SUITS) if (suitN[s] >= 5) { const k = tops(suitMask[s], 5); return { score: pack(5, k), name: 'Flush, ' + HIGH[k[0]] + ' high' }; }
    const st = straightTop(mask);
    if (st >= 0) return { score: pack(4, [st]), name: 'Straight to the ' + HIGH[st] };
    if (trips.length) return { score: pack(3, [trips[0], ...tops(mask & ~(1 << trips[0]), 2)]), name: 'Three ' + ONE[trips[0]] };
    if (pairs.length > 1) return { score: pack(2, [pairs[0], pairs[1], ...tops(mask & ~(1 << pairs[0]) & ~(1 << pairs[1]), 1)]), name: 'Two pair, ' + ONE[pairs[0]] + ' and ' + ONE[pairs[1]] };
    if (pairs.length) return { score: pack(1, [pairs[0], ...tops(mask & ~(1 << pairs[0]), 3)]), name: 'Pair of ' + ONE[pairs[0]] };
    const k = tops(mask, 5);
    return { score: pack(0, k), name: HIGH[k[0]][0].toUpperCase() + HIGH[k[0]].slice(1) + ' high' };
  }

  // ---------- roulette ----------
  const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const SPOTS = { // what each outside bet covers, and what it pays to one
    red: [(n) => RED.has(n), 1], black: [(n) => n > 0 && !RED.has(n), 1],
    odd: [(n) => n % 2 === 1, 1], even: [(n) => n > 0 && n % 2 === 0, 1],
    low: [(n) => n >= 1 && n <= 18, 1], high: [(n) => n >= 19, 1],
    d1: [(n) => n >= 1 && n <= 12, 2], d2: [(n) => n >= 13 && n <= 24, 2], d3: [(n) => n >= 25, 2],
    c1: [(n) => n > 0 && n % 3 === 1, 2], c2: [(n) => n > 0 && n % 3 === 2, 2], c3: [(n) => n > 0 && n % 3 === 0, 2]
  };
  for (let i = 0; i <= 36; i++) SPOTS['n' + i] = [(n) => n === i, 35];
  function rouletteReturn(bets, n) {
    let back = 0;
    for (const k in bets) { const [hit, pays] = SPOTS[k]; if (hit(n)) back += bets[k] * (pays + 1); }
    return back;
  }

  // ---------- craps ----------
  // Spots: pass, dp (don't pass), po/dpo (their odds), come, dc (don't come), c4..c10 and co4..co10 (come bets that
  // have travelled, and their odds), d4..d10 and do4..do10 (the same for don't come), p4..p10 (place), h4..h10 (hard
  // ways), field, any7, craps, yo.
  const POINTS = [4, 5, 6, 8, 9, 10];
  const TRUE_ODDS = { 4: [2, 1], 5: [3, 2], 6: [6, 5], 8: [6, 5], 9: [3, 2], 10: [2, 1] };
  const PLACE_PAYS = { 4: [9, 5], 5: [7, 5], 6: [7, 6], 8: [7, 6], 9: [7, 5], 10: [9, 5] };
  const ODDS_TIMES = { 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3 }, LAY_TIMES = 6;
  const CRAPS_SPOTS = ['pass', 'dp', 'po', 'dpo', 'come', 'dc', 'field', 'any7', 'craps', 'yo', 'h4', 'h6', 'h8', 'h10',
    ...POINTS.flatMap((n) => ['p' + n, 'c' + n, 'co' + n, 'd' + n, 'do' + n])];
  // The most that may sit on a spot, or 0 when it can't be bet right now
  function crapsLimit(spot, bets, point) {
    if (spot === 'pass' || spot === 'dp') return point ? 0 : 1000;
    if (spot === 'come' || spot === 'dc') return point ? 1000 : 0;
    if (spot === 'po') return point ? (bets.pass || 0) * ODDS_TIMES[point] : 0;
    if (spot === 'dpo') return point ? (bets.dp || 0) * LAY_TIMES : 0;
    if (spot === 'field') return 1000;
    if (['any7', 'craps', 'yo', 'h4', 'h6', 'h8', 'h10'].includes(spot)) return 200;
    const n = +spot.replace(/^\D+/, '');
    if (!POINTS.includes(n)) return 0;
    if (spot === 'p' + n) return 1200;
    if (spot === 'co' + n) return (bets['c' + n] || 0) * ODDS_TIMES[n];
    if (spot === 'do' + n) return (bets['d' + n] || 0) * LAY_TIMES;
    return 0; // c and d spots are only reached by a come bet travelling there
  }
  const crapsLocked = (spot, point) => (spot === 'pass' && point > 0) || /^c\d/.test(spot); // contract bets stay until decided
  // One roll. Returns what goes back to the player's chips, the bets left on the felt, and the new point.
  function crapsRoll(bets, point, a, b) {
    const s = a + b, hard = a === b, keep = {}; let back = 0;
    const add = (k, v) => { keep[k] = (keep[k] || 0) + v; };
    const paid = (stake, [num, den]) => Math.floor(stake * num / den);
    const win = (stake, odds) => { back += stake + paid(stake, odds); }; // bet comes down
    for (const k in bets) {
      const v = bets[k], n = +k.replace(/^\D+/, '');
      if (k === 'field') { if ([2, 3, 4, 9, 10, 11, 12].includes(s)) win(v, s === 2 || s === 12 ? [2, 1] : [1, 1]); }
      else if (k === 'any7') { if (s === 7) win(v, [4, 1]); }
      else if (k === 'craps') { if (s === 2 || s === 3 || s === 12) win(v, [7, 1]); }
      else if (k === 'yo') { if (s === 11) win(v, [15, 1]); }
      else if (k === 'pass') {
        if (point ? s === point : s === 7 || s === 11) win(v, [1, 1]);
        else if (point ? s !== 7 : ![2, 3, 12].includes(s)) add(k, v);
      } else if (k === 'dp') {
        if (point ? s === 7 : s === 2 || s === 3) win(v, [1, 1]);
        else if (point ? s !== point : s !== 7 && s !== 11) add(k, v); // a come-out 12 is a push: the bet just stays
      } else if (k === 'po') { if (s === point) win(v, TRUE_ODDS[point]); else if (s !== 7) add(k, v); }
      else if (k === 'dpo') { if (s === 7) win(v, [TRUE_ODDS[point][1], TRUE_ODDS[point][0]]); else if (s !== point) add(k, v); }
      else if (k === 'come') {
        if (s === 7 || s === 11) win(v, [1, 1]);
        else if (POINTS.includes(s)) add('c' + s, v);
      } else if (k === 'dc') {
        if (s === 2 || s === 3) win(v, [1, 1]);
        else if (s === 12) add(k, v);
        else if (POINTS.includes(s)) add('d' + s, v);
      } else if (k === 'p' + n) { // place bets are off on the come-out
        if (point && s === n) { back += paid(v, PLACE_PAYS[n]); add(k, v); }
        else if (!(point && s === 7)) add(k, v);
      } else if (k === 'h' + n) { // so are the hard ways
        if (!point) add(k, v);
        else if (s === n && hard) { back += v * (n === 4 || n === 10 ? 7 : 9); add(k, v); }
        else if (s !== n && s !== 7) add(k, v);
      } else if (k === 'c' + n) { if (s === n) win(v, [1, 1]); else if (s !== 7) add(k, v); }
      else if (k === 'co' + n) { // come odds are off on the come-out, and are handed back if their bet is decided then
        if (!point && (s === n || s === 7)) back += v;
        else if (s === n) win(v, TRUE_ODDS[n]);
        else if (s !== 7) add(k, v);
      } else if (k === 'd' + n) { if (s === 7) win(v, [1, 1]); else if (s !== n) add(k, v); }
      else if (k === 'do' + n) { if (s === 7) win(v, [TRUE_ODDS[n][1], TRUE_ODDS[n][0]]); else if (s !== n) add(k, v); }
    }
    let next = point;
    if (!point && POINTS.includes(s)) next = s; else if (point && (s === point || s === 7)) next = 0;
    return { back, bets: keep, point: next };
  }
  function crapsCall(point, a, b) {
    const s = a + b, word = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][s];
    if (!point) return s === 7 || s === 11 ? word + ', a winner' : s === 2 || s === 3 || s === 12 ? word + ', craps' : 'The point is ' + s;
    if (s === point) return word + ', the point is made';
    if (s === 7) return 'Seven out';
    return word + (POINTS.includes(s) && a === b && s !== 5 && s !== 9 ? ' the hard way' : '');
  }

  // ---------- slots ----------
  // J saguaro, 7 seven, H horseshoe, D dice, T star, C cherries, W sun (wild, reels 2-4), S moon (free spins)
  const STRIPS = [
    'CTDJHTC7DTCSDHTCDJTCHDCT', 'CDTWCHJTC7TSCDHTDCJTCHDT', 'TCDJCWTDC7CTHSDCTJDCTHCH',
    'DCTHDWCTJCH7TCSDTCJHDCTD', 'TCDHJCD7CTDHSCTDCJTHDCTC'
  ];
  const PAY = { J: [30, 150, 0], 7: [50, 200, 1000], H: [18, 60, 250], D: [7, 30, 120], T: [6, 22, 90], C: [4, 12, 50] };
  const LINES = [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1]];
  const JACKPOT_SEED = 50000, FREE_SPINS = 8, LINE_BETS = [1, 2, 5, 10, 25, 50, 100];
  function lineWin(syms) { // symbols left to right on one line
    const first = syms.find((s) => s !== 'W');
    if (!first || first === 'S') return null;
    let n = 0; while (n < 5 && (syms[n] === first || syms[n] === 'W')) n++;
    if (n < 3) return null;
    if (first === 'J' && n === 5) return syms.includes('W') ? { sym: 'J', n, pay: 1000 } : { sym: 'J', n, pay: 0, jackpot: true };
    return { sym: first, n, pay: PAY[first][n - 3] };
  }
  function spinReels(stops) {
    const at = stops || STRIPS.map((s) => rnd(s.length));
    return STRIPS.map((s, i) => [0, 1, 2].map((r) => s[(at[i] + r) % s.length])); // grid[reel][row]
  }
  function scoreGrid(grid) {
    const wins = [];
    LINES.forEach((l, i) => { const w = lineWin(l.map((row, reel) => grid[reel][row])); if (w) wins.push({ line: i, ...w }); });
    return { wins, moons: grid.flat().filter((s) => s === 'S').length };
  }
  function slotsReturn() { // exact long-run return, worked out from the reel strips
    let line = 0, jack = 0;
    const odds = STRIPS.map((s) => { const o = {}; for (const c of s) o[c] = (o[c] || 0) + 1 / s.length; return Object.entries(o); });
    const walk = (i, syms, p) => {
      if (i === 5) { const w = lineWin(syms); if (w) { line += p * w.pay; if (w.jackpot) jack += p; } return; }
      for (const [s, q] of odds[i]) walk(i + 1, [...syms, s], p * q);
    };
    walk(0, [], 1);
    const see = STRIPS.map((s) => [...s].filter((c) => c === 'S').length * 3 / s.length);
    let trig = 0;
    for (let m = 0; m < 32; m++) { let p = 1, k = 0; for (let i = 0; i < 5; i++) if (m >> i & 1) { p *= see[i]; k++; } else p *= 1 - see[i]; if (k >= 3) trig += p; }
    const base = line + jack * 10 * JACKPOT_SEED / 1000;
    return { line, trig, jackpotOdds: 1 / (jack * 10), total: base / (1 - trig * FREE_SPINS) + 0.01 };
  }

  // ---------- tables ----------
  class Table {
    constructor(house, code, open) {
      this.house = house; this.code = code; this.open = open;
      this.ids = new Set(); this.until = 0; this.timer = null; this.dead = false;
    }
    get full() { return this.ids.size >= this.max; }
    wait(ms, fn) {
      clearTimeout(this.timer); this.until = Date.now() + ms * this.house.pace;
      this.timer = setTimeout(() => { this.timer = null; this.until = 0; if (!this.dead) fn(); }, ms * this.house.pace);
    }
    stopWait() { clearTimeout(this.timer); this.timer = null; this.until = 0; }
    join(p) { this.ids.add(p.id); p.table = this; this.sit(p); this.push(); }
    leave(p) {
      this.unsit(p); this.ids.delete(p.id); p.table = null;
      if (!this.ids.size) this.idle(); else this.push();
    }
    idle() { if (!this.busy()) { this.dead = true; this.stopWait(); this.house.tables.delete(this.code); } }
    busy() { return false; }
    held() { return 0; }
    pushTo(p) {
      if (!p || !p.send) return;
      p.send({ t: 'state', game: this.game, code: this.code, open: this.open, left: this.until ? Math.max(0, this.until - Date.now()) : 0, chips: p.chips, pass: this.house.passFor(p), ...this.view(p) });
    }
    push() { for (const id of this.ids) this.pushTo(this.house.players.get(id)); }
    tell(msg) { for (const id of this.ids) this.house.players.get(id)?.send?.(msg); }
  }

  class Blackjack extends Table {
    constructor(...a) { super(...a); this.game = 'blackjack'; this.max = 5; this.seats = Array(5).fill(null); this.phase = 'bet'; this.dealer = []; this.shoe = []; this.turn = null; }
    get full() { return !this.seats.includes(null); }
    sit(p) { this.seats[this.seats.indexOf(null)] = { id: p.id, bet: 0, last: 0, ready: false, hands: [] }; }
    seatOf(p) { return this.seats.find((s) => s && s.id === p.id); }
    unsit(p) {
      const i = this.seats.findIndex((s) => s && s.id === p.id), s = this.seats[i];
      if (!s) return;
      if (this.phase === 'bet') { p.chips += s.bet; this.seats[i] = null; if (!this.seats.some((x) => x && x.bet)) this.stopWait(); else this.maybeDeal(); }
      else if (this.phase === 'pay' || !s.hands.length) { this.seats[i] = null; if (this.phase === 'pay') this.maybeNext(); }
      else { s.gone = true; s.hands.forEach((h) => h.done = true); if (this.turn && this.turn.seat === i) this.next(); }
    }
    busy() { return this.phase === 'play' || this.phase === 'dealer'; }
    held(p) { const s = this.seatOf(p); if (!s) return 0; if (this.phase === 'bet') return s.bet; return this.phase === 'pay' ? 0 : s.hands.reduce((a, h) => a + h.bet, 0); }
    draw() { return this.shoe.pop(); }
    act(p, m) {
      const s = this.seatOf(p); if (!s) return;
      if (this.phase === 'bet') {
        if (m.a === 'bet') {
          const amt = whole(m.amount);
          if (!(amt === 0 || (amt >= 10 && amt <= 1000))) return p.err('Bets here run from 10 to 1,000.');
          if (amt > p.chips + s.bet) return p.err('You don’t have enough chips for that bet.');
          p.chips += s.bet - amt; s.bet = amt; s.ready = false;
          if (amt && !this.timer) this.wait(15000, () => this.deal());
          if (!this.seats.some((x) => x && x.bet)) this.stopWait();
          this.push();
        } else if (m.a === 'deal') { if (!s.bet) return p.err('Place a bet first.'); s.ready = true; this.maybeDeal(); this.push(); }
        return;
      }
      if (this.phase === 'pay') { if (m.a === 'next') { s.ready = true; this.maybeNext(); } return; }
      if (this.phase !== 'play' || !this.turn || this.seats[this.turn.seat] !== s) return;
      const h = s.hands[this.turn.hand], can = this.options(p, s, h);
      if (!can.includes(m.a)) return;
      if (m.a === 'hit') { h.cards.push(this.draw()); if (bjValue(h.cards).total >= 21) h.done = true; }
      else if (m.a === 'stand') h.done = true;
      else if (m.a === 'double') { p.chips -= h.bet; h.bet *= 2; h.doubled = true; h.cards.push(this.draw()); h.done = true; }
      else if (m.a === 'split') {
        p.chips -= h.bet;
        const ace = h.cards[0][0] === 'A', other = { cards: [h.cards.pop()], bet: h.bet, split: true };
        h.split = true; h.cards.push(this.draw()); other.cards.push(this.draw());
        s.hands.splice(this.turn.hand + 1, 0, other);
        for (const x of [h, other]) if (ace || bjValue(x.cards).total === 21) x.done = true;
      }
      this.next();
    }
    options(p, s, h) {
      const o = ['hit', 'stand'];
      if (h.cards.length === 2 && p.chips >= h.bet) {
        o.push('double');
        if (s.hands.length < 4 && bjValue([h.cards[0]]).total === bjValue([h.cards[1]]).total) o.push('split');
      }
      return o;
    }
    maybeDeal() { const on = this.seats.filter(Boolean); if (on.length && on.every((s) => s.ready && s.bet)) this.deal(); }
    maybeNext() { const on = this.seats.filter((s) => s && !s.gone); if (on.length && on.every((s) => s.ready)) this.reset(); }
    deal() {
      this.stopWait();
      if (this.phase !== 'bet') return;
      const live = this.seats.filter((s) => s && s.bet); if (!live.length) return this.push();
      this.fresh = this.shoe.length < 80; if (this.fresh) this.shoe = deck(6);
      for (const s of live) { s.hands = [{ cards: [this.draw()], bet: s.bet }]; s.last = s.bet; s.bet = 0; s.ready = false; }
      this.dealer = [this.draw()];
      for (const s of live) { const h = s.hands[0]; h.cards.push(this.draw()); if (isBlackjack(h.cards)) { h.bj = true; h.done = true; } }
      this.dealer.push(this.draw());
      this.phase = 'play'; this.turn = null;
      if (isBlackjack(this.dealer)) { this.push(); return this.wait(1600, () => this.settle()); }
      this.push(); this.wait(900, () => this.next());
    }
    next() {
      for (let i = 0; i < 5; i++) {
        const s = this.seats[i]; if (!s) continue;
        const k = s.hands.findIndex((h) => !h.done);
        if (k >= 0) { this.turn = { seat: i, hand: k }; this.wait(25000, () => { s.hands[k].done = true; this.next(); }); return this.push(); }
      }
      this.turn = null; this.phase = 'dealer'; this.push(); this.wait(800, () => this.dealerStep());
    }
    dealerStep() {
      const need = this.seats.some((s) => s && s.hands.some((h) => !h.bj && bjValue(h.cards).total <= 21));
      if (need && bjValue(this.dealer).total < 17) { this.dealer.push(this.draw()); this.push(); this.wait(750, () => this.dealerStep()); }
      else this.settle();
    }
    settle() {
      const d = bjValue(this.dealer).total, dbj = isBlackjack(this.dealer);
      this.phase = 'pay'; this.turn = null;
      this.seats.forEach((s, i) => {
        if (!s) return;
        const p = this.house.players.get(s.id); s.net = s.hands.length ? 0 : null;
        for (const h of s.hands) {
          const v = bjValue(h.cards).total; let back = 0;
          if (h.bj) { back = dbj ? h.bet : h.bet + Math.floor(h.bet * 1.5); h.result = dbj ? 'Push' : 'Blackjack'; }
          else if (v > 21) h.result = 'Bust';
          else if (dbj) h.result = 'Lose';
          else if (d > 21 || v > d) { back = h.bet * 2; h.result = 'Win'; }
          else if (v === d) { back = h.bet; h.result = 'Push'; }
          else h.result = 'Lose';
          h.net = back - h.bet; s.net += h.net; if (p) p.chips += back;
        }
        s.ready = false; if (s.gone) this.seats[i] = null;
      });
      if (!this.ids.size) return this.idle();
      this.wait(7000, () => this.reset()); this.push();
    }
    reset() {
      this.stopWait(); this.phase = 'bet'; this.dealer = []; this.fresh = false;
      for (const s of this.seats) if (s) { s.hands = []; s.ready = false; s.bet = 0; delete s.net; }
      this.push();
    }
    view(p) {
      const hide = this.phase === 'play', me = this.seats.findIndex((s) => s && s.id === p.id), s = this.seats[me];
      const mine = this.turn && this.turn.seat === me;
      return {
        phase: this.phase, me, turn: this.turn, fresh: !!this.fresh,
        dealer: hide && this.dealer.length ? [this.dealer[0], '??'] : this.dealer,
        dealerTotal: this.dealer.length ? bjValue(hide ? [this.dealer[0]] : this.dealer).total : 0,
        seats: this.seats.map((x) => x && ({
          name: this.house.nameOf(x.id), bet: x.bet, last: x.last, ready: x.ready, net: x.net ?? null,
          hands: x.hands.map((h) => ({ cards: h.cards, bet: h.bet, total: bjValue(h.cards).total, soft: bjValue(h.cards).soft, done: !!h.done, bj: !!h.bj, result: h.result || '', net: h.net || 0 }))
        })),
        options: mine ? this.options(p, s, s.hands[this.turn.hand]) : []
      };
    }
  }

  class Roulette extends Table {
    constructor(...a) { super(...a); this.game = 'roulette'; this.max = 8; this.phase = 'bet'; this.number = null; this.past = []; this.bets = new Map(); this.ready = new Set(); this.nets = new Map(); }
    sit() {}
    sum(id) { return Object.values(this.bets.get(id) || {}).reduce((a, b) => a + b, 0); }
    held(p) { return this.phase === 'result' ? 0 : this.sum(p.id); }
    busy() { return this.phase === 'spin' && this.bets.size > 0; }
    unsit(p) { this.ready.delete(p.id); if (this.phase === 'bet') { p.chips += this.sum(p.id); this.bets.delete(p.id); if (!this.bets.size) this.stopWait(); else setTimeout(() => this.check(), 0); } }
    check() { if (this.phase === 'bet' && this.ids.size && [...this.ids].every((id) => this.ready.has(id) && this.bets.has(id))) this.spin(); }
    act(p, m) {
      if (this.phase === 'result' && m.a === 'next') { this.ready.add(p.id); if ([...this.ids].every((id) => this.ready.has(id))) this.reset(); return; }
      if (this.phase !== 'bet') return;
      if (m.a === 'bets') {
        const src = m.bets && typeof m.bets === 'object' ? m.bets : {}, clean = {}; let sum = 0;
        for (const k of Object.keys(src).slice(0, 60)) {
          const v = whole(src[k]);
          if (!Object.hasOwn(SPOTS, k) || !(v > 0) || v > 5000) return p.err('That bet isn’t valid here.');
          clean[k] = v; sum += v;
        }
        if (sum > 5000) return p.err('This table takes up to 5,000 a spin.');
        const had = this.sum(p.id);
        if (sum > p.chips + had) return p.err('You don’t have enough chips for that bet.');
        p.chips += had - sum; this.ready.delete(p.id);
        if (sum) this.bets.set(p.id, clean); else this.bets.delete(p.id);
        if (!this.bets.size) this.stopWait(); else if (!this.timer) this.wait(20000, () => this.spin());
        this.push();
      } else if (m.a === 'spin') { if (!this.bets.has(p.id)) return p.err('Place a bet first.'); this.ready.add(p.id); this.push(); this.check(); }
    }
    spin() {
      if (this.phase !== 'bet' || !this.bets.size) return;
      this.phase = 'spin'; this.number = rnd(37); this.ready.clear(); this.nets.clear();
      this.wait(7000, () => {
        for (const [id, b] of this.bets) { const back = rouletteReturn(b, this.number), p = this.house.players.get(id); if (p) p.chips += back; this.nets.set(id, back - this.sum(id)); }
        this.past = [this.number, ...this.past].slice(0, 16); this.phase = 'result';
        if (!this.ids.size) return this.idle();
        this.wait(6000, () => this.reset()); this.push();
      });
      this.push();
    }
    reset() { this.stopWait(); this.phase = 'bet'; this.bets.clear(); this.ready.clear(); this.nets.clear(); this.push(); }
    view(p) {
      return {
        phase: this.phase, number: this.phase === 'bet' ? null : this.number, past: this.past, bets: this.bets.get(p.id) || {}, net: this.nets.get(p.id) ?? null, ready: this.ready.has(p.id),
        others: [...this.ids].filter((id) => id !== p.id).map((id) => ({ name: this.house.nameOf(id), bets: this.bets.get(id) || {}, net: this.nets.get(id) ?? null }))
      };
    }
  }

  class Slots extends Table {
    constructor(...a) { super(...a); this.game = 'slots'; this.max = 8; this.info = new Map(); this.feed = []; }
    sit(p) { this.info.set(p.id, p.slots ||= { free: 0, lineBet: 0, last: 0, best: 0, bank: 0 }); }
    unsit(p) { this.info.delete(p.id); }
    act(p, m) {
      if (m.a !== 'spin') return;
      const s = this.info.get(p.id), now = Date.now();
      if (!s || now - s.last < 500 * this.house.pace) return;
      const free = s.free > 0, lb = free ? s.lineBet : whole(m.line), cost = lb * 10;
      if (!LINE_BETS.includes(lb)) return p.err('Pick one of the listed bets.');
      if (!free) {
        if (cost > p.chips) return p.err('You don’t have enough chips for that spin.');
        p.chips -= cost; this.house.jackpot += cost / 100; s.bank = 0;
      } else s.free--;
      s.last = now; s.lineBet = lb;
      const grid = spinReels(), { wins, moons } = scoreGrid(grid);
      let win = 0, jackpot = 0;
      for (const w of wins) {
        if (w.jackpot && !jackpot) { jackpot = Math.floor(this.house.jackpot * cost / 1000); this.house.jackpot = Math.max(JACKPOT_SEED, this.house.jackpot - jackpot); w.pay = jackpot; }
        else w.pay *= lb;
        win += w.pay;
      }
      const award = moons >= 3 ? FREE_SPINS : 0; s.free += award; if (free || award) s.bank += win;
      p.chips += win; s.best = Math.max(s.best, win);
      p.send?.({ t: 'spin', grid, wins, win, moons, award, free: s.free, wasFree: free, bank: s.bank, jackpot, line: lb, chips: p.chips, pass: this.house.passFor(p), pot: Math.floor(this.house.jackpot) });
      if (win >= cost * 5 || award) setTimeout(() => {
        if (this.dead) return;
        this.feed = [{ name: p.name, win, award, jackpot: !!jackpot }, ...this.feed].slice(0, 6);
        for (const id of this.ids) if (id !== p.id) this.pushTo(this.house.players.get(id));
      }, 3200 * this.house.pace);
    }
    view(p) {
      const s = this.info.get(p.id) || {};
      return { pot: Math.floor(this.house.jackpot), free: s.free || 0, line: s.lineBet || 0, feed: this.feed, others: [...this.ids].filter((id) => id !== p.id).map((id) => ({ name: this.house.nameOf(id), best: this.info.get(id)?.best || 0 })) };
    }
  }

  class Craps extends Table {
    constructor(...a) { super(...a); this.game = 'craps'; this.max = 8; this.phase = 'bet'; this.point = 0; this.dice = [3, 4]; this.shooter = null; this.bets = new Map(); this.logs = new Map(); this.ready = new Set(); this.nets = new Map(); this.call = ''; this.past = []; this.rolls = 0; }
    sit(p) { this.shooter ||= p.id; }
    of(id) { return this.bets.get(id) || {}; }
    sum(id) { return Object.values(this.of(id)).reduce((a, b) => a + b, 0); }
    held(p) { return this.sum(p.id); }
    put(id, bets) { if (Object.keys(bets).length) this.bets.set(id, bets); else this.bets.delete(id); }
    pass() { const ids = [...this.ids], i = ids.indexOf(this.shooter); this.shooter = ids[(i + 1) % ids.length] ?? null; }
    unsit(p) {
      let b = { ...this.of(p.id) }, point = this.point;
      // Dice already in the air count. Leaving must never be a way to dodge them.
      if (this.phase === 'roll') { const r = crapsRoll(b, point, ...this.dice); p.chips += r.back; b = r.bets; point = r.point; }
      for (const k in b) if (!crapsLocked(k, point)) { p.chips += b[k]; delete b[k]; }
      for (let i = 0; i < 500 && Object.keys(b).length; i++) { // contract bets are rolled out to a finish, so leaving changes no odds
        const r = crapsRoll(b, point, 1 + rnd(6), 1 + rnd(6)); p.chips += r.back; b = r.bets; point = r.point;
      }
      this.bets.delete(p.id); this.logs.delete(p.id); this.ready.delete(p.id); this.nets.delete(p.id);
      if (this.shooter === p.id) { this.pass(); if (this.shooter === p.id) this.shooter = null; }
      if (this.phase === 'bet') { if (!this.bets.size) this.stopWait(); else setTimeout(() => this.check(), 0); }
    }
    check() {
      if (this.dead || this.phase !== 'bet' || !this.bets.size || !this.ready.has(this.shooter)) return;
      if ([...this.bets.keys()].every((id) => this.ready.has(id))) this.roll();
    }
    trim(p, b) { // odds can never outgrow the bet under them
      for (const k of Object.keys(b)) if (/^(po|dpo|co\d+|do\d+)$/.test(k)) {
        const most = crapsLimit(k, b, this.point); if (b[k] > most) { p.chips += b[k] - most; if (most) b[k] = most; else delete b[k]; }
      }
    }
    act(p, m) {
      if (this.phase !== 'bet') return;
      const b = { ...this.of(p.id) }, log = this.logs.get(p.id) || [];
      if (m.a === 'bet') {
        const spot = String(m.spot), amt = whole(m.amount);
        if (!CRAPS_SPOTS.includes(spot) || !(amt > 0)) return p.err('That bet isn’t valid here.');
        const most = crapsLimit(spot, b, this.point), now = b[spot] || 0;
        if (!most) return p.err(/^(po|dpo|co|do)/.test(spot) ? 'Odds go behind a bet that already has a number.' : this.point ? 'That bet opens on the next come-out roll.' : 'Come bets open once there’s a point.');
        const add = Math.min(amt, most - now);
        if (add <= 0) return p.err('That spot is full. Its most is ' + most.toLocaleString('en-US') + '.');
        if (add > p.chips) return p.err('You don’t have enough chips for that bet.');
        if (this.sum(p.id) + add > 5000) return p.err('This table takes up to 5,000 at once.');
        p.chips -= add; b[spot] = now + add; log.push([spot, add]);
      } else if (m.a === 'down') {
        const spot = String(m.spot);
        if (!Object.hasOwn(b, spot)) return;
        if (crapsLocked(spot, this.point)) return p.err('That bet stays until it wins or loses.');
        p.chips += b[spot]; delete b[spot]; this.trim(p, b);
        for (let i = log.length - 1; i >= 0; i--) if (log[i][0] === spot) log.splice(i, 1);
      } else if (m.a === 'undo') {
        const last = log.pop(); if (!last) return;
        const [spot, amt] = last, off = Math.min(amt, b[spot] || 0);
        p.chips += off; b[spot] -= off; if (!b[spot]) delete b[spot]; this.trim(p, b);
      } else if (m.a === 'roll') {
        if (!this.bets.size) return p.err('Place a bet first.');
        this.ready.add(p.id);
        // once the shooter is ready, everyone else gets a few seconds to finish
        if (p.id === this.shooter && this.until - Date.now() > 6000 * this.house.pace) this.wait(6000, () => this.roll());
        this.push(); return this.check();
      } else return;
      this.put(p.id, b); this.logs.set(p.id, log); this.ready.delete(p.id);
      if (!this.bets.size) this.stopWait(); else if (!this.timer) this.wait(25000, () => this.roll());
      this.push();
    }
    roll() {
      if (this.phase !== 'bet' || !this.bets.size) return;
      this.phase = 'roll'; this.dice = [1 + rnd(6), 1 + rnd(6)]; this.ready.clear(); this.nets.clear(); this.rolls++;
      this.wait(3600, () => this.settle()); this.push();
    }
    settle() {
      const [a, b] = this.dice, was = this.point;
      for (const [id, bets] of [...this.bets]) {
        const p = this.house.players.get(id), r = crapsRoll(bets, was, a, b), before = this.sum(id);
        if (p) p.chips += r.back;
        this.put(id, r.bets); this.nets.set(id, r.back + this.sum(id) - before);
      }
      this.logs.clear(); this.call = crapsCall(was, a, b); this.point = crapsRoll({}, was, a, b).point; this.past = [a + b, ...this.past].slice(0, 14);
      if (was && a + b === 7) this.pass();
      this.phase = 'bet';
      if (!this.ids.size) return this.idle();
      this.stopWait(); if (this.bets.size) this.wait(30000, () => this.roll());
      this.push();
    }
    view(p) {
      return {
        phase: this.phase, point: this.point, dice: this.dice, roll: this.rolls, call: this.phase === 'bet' ? this.call : '', past: this.past,
        bets: this.of(p.id), net: this.phase === 'bet' ? this.nets.get(p.id) ?? null : null, ready: this.ready.has(p.id), canUndo: !!this.logs.get(p.id)?.length,
        shooter: this.shooter === p.id, shooterName: this.house.nameOf(this.shooter),
        others: [...this.ids].filter((id) => id !== p.id).map((id) => ({ name: this.house.nameOf(id), bets: this.of(id) }))
      };
    }
  }

  const BOTS = ['Dusty', 'Marisol', 'Hank', 'Opal', 'Rusty', 'Juniper'];
  class Holdem extends Table {
    constructor(...a) { super(...a); this.game = 'holdem'; this.max = 6; this.seats = Array(6).fill(null); this.phase = 'wait'; this.board = []; this.button = -1; this.turn = -1; this.sb = 10; this.bb = 20; this.wins = []; }
    humans() { return this.seats.filter((s) => s && !s.bot && !s.gone); }
    blank(o) { return { stack: 0, cards: [], bet: 0, total: 0, folded: true, allin: false, acted: false, said: '', ...o }; }
    sit(p) {
      let i = this.seats.indexOf(null);
      if (i < 0) i = this.seats.findIndex((s) => s && s.bot && !(s.total && this.playing()));
      if (i < 0) { this.waiting = [...(this.waiting || []), p.id]; return; } // dealt in next hand
      this.seats[i] = this.blank({ id: p.id }); this.buy(p, this.seats[i]);
      if (this.phase === 'wait') this.wait(1200, () => this.start());
    }
    buy(p, s) { const add = Math.min(1000 - s.stack, p.chips); if (add > 0) { p.chips -= add; s.stack += add; } }
    seatOf(p) { return this.seats.find((s) => s && s.id === p.id && !s.gone); }
    inHand(s) { return !!s && !s.folded && s.cards.length > 0 && this.phase !== 'wait'; }
    held(p) { const s = this.seatOf(p); return s ? s.stack + (this.phase === 'show' || this.phase === 'wait' ? 0 : s.total) : 0; }
    unsit(p) {
      this.waiting = (this.waiting || []).filter((id) => id !== p.id);
      const i = this.seats.findIndex((s) => s && s.id === p.id && !s.gone), s = this.seats[i];
      if (!s) return;
      p.chips += s.stack; s.stack = 0;
      const live = this.inHand(s) && this.phase !== 'show';
      if (!live && !(s.total && this.playing())) { this.seats[i] = null; return; }
      s.gone = true; s.bot = false;
      if (live) { s.folded = true; s.said = 'Left'; if (this.turn === i || this.live().length < 2) this.advance(); }
    }
    playing() { return this.phase !== 'wait' && this.phase !== 'show'; }
    idle() { this.dead = true; this.stopWait(); this.house.tables.delete(this.code); }
    live() { return this.seats.filter((s) => this.inHand(s)); }
    tidy() {
      this.seats = this.seats.map((s) => (s && s.gone ? null : s));
      for (const id of this.waiting || []) {
        let i = this.seats.indexOf(null); if (i < 0) i = this.seats.findIndex((s) => s && s.bot);
        const p = this.house.players.get(id); if (i >= 0 && p) { this.seats[i] = this.blank({ id }); this.buy(p, this.seats[i]); }
      }
      this.waiting = [];
      const people = this.humans().filter((s) => s.stack > 0).length, want = people === 1 ? 2 : people === 2 && this.open ? 1 : 0;
      let bots = this.seats.filter((s) => s && s.bot);
      while (bots.length > want) { this.seats[this.seats.indexOf(bots.pop())] = null; }
      while (bots.length < want && this.seats.includes(null)) {
        const used = this.seats.map((s) => s && s.name), name = BOTS.filter((n) => !used.includes(n)); const b = this.blank({ bot: true, name: name[rnd(name.length)], stack: 1000 });
        const spots = this.seats.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0); this.seats[spots[rnd(spots.length)]] = b; bots.push(b);
      }
      for (const b of bots) if (b.stack < 200) b.stack = 1000;
    }
    after(i, ok) { for (let k = 1; k <= 6; k++) { const j = (i + k) % 6; if (this.seats[j] && ok(this.seats[j])) return j; } return -1; }
    post(s, amt) { const a = Math.min(amt, s.stack); s.stack -= a; s.bet += a; s.total += a; if (!s.stack) s.allin = true; }
    start() {
      this.phase = 'wait';
      for (const s of this.humans()) if (s.missed >= 2) { // two missed turns in a row: give the seat back
        const p = this.house.players.get(s.id); if (!p) continue;
        this.leave(p); p.send?.({ t: 'left', msg: 'You missed two turns, so your seat was given up. Your chips are safe.' }); this.house.lobbyTo(p);
      }
      if (this.dead) return;
      this.tidy(); this.board = []; this.wins = []; this.turn = -1;
      for (const s of this.seats) if (s) Object.assign(s, { cards: [], bet: 0, total: 0, folded: true, allin: false, acted: false, said: '', shown: false, hand: '' });
      const ok = (s) => s.stack > 0, on = this.seats.filter((s) => s && ok(s));
      if (on.length < 2 || !this.humans().some(ok)) { this.stopWait(); return this.push(); }
      this.deck = deck(1); this.button = this.after(this.button < 0 ? rnd(6) : this.button, ok);
      for (const s of on) { s.cards = [this.deck.pop(), this.deck.pop()]; s.folded = false; }
      const sb = on.length === 2 ? this.button : this.after(this.button, ok), bb = this.after(sb, ok);
      this.post(this.seats[sb], this.sb); this.post(this.seats[bb], this.bb);
      this.seats[sb].said = 'Small blind'; this.seats[bb].said = 'Big blind';
      this.phase = 'preflop'; this.high = this.bb; this.minRaise = this.bb; this.from = bb; this.seek();
    }
    needs(s) { return !s.folded && !s.allin && (s.bet < this.high || !s.acted); }
    seek() {
      if (this.live().length < 2) return this.finish();
      const able = this.live().filter((s) => !s.allin);
      if (able.length === 0 || (able.length === 1 && able[0].bet >= this.high)) return this.street(true);
      const n = this.after(this.from, (s) => this.inHand(s) && this.needs(s));
      if (n < 0) return this.street(false);
      this.turn = n; const s = this.seats[n];
      if (s.bot) this.wait(900 + rnd(1300), () => this.botMove(s));
      else this.wait(30000, () => { s.missed = (s.missed || 0) + 1; this.move(s, s.bet >= this.high ? 'check' : 'fold'); });
      this.push();
    }
    advance() { this.from = this.turn >= 0 ? this.turn : this.from; this.turn = -1; this.seek(); }
    move(s, a, to) {
      const call = Math.min(this.high - s.bet, s.stack);
      if (a === 'fold') { s.folded = true; s.said = 'Fold'; }
      else if (a === 'check') { if (call > 0) return false; s.said = 'Check'; }
      else if (a === 'call') { if (call <= 0) return false; this.post(s, call); s.said = s.allin ? 'All in' : 'Call ' + call; }
      else if (a === 'raise') {
        const max = s.bet + s.stack, min = Math.min(max, this.high + this.minRaise);
        if (s.acted || !(to >= min && to <= max) || to <= this.high) return false;
        const by = to - this.high, full = by >= this.minRaise, fresh = this.high === 0;
        this.post(s, to - s.bet); if (full) { this.minRaise = by; for (const x of this.seats) if (x && x !== s) x.acted = false; }
        this.high = to; s.said = s.allin ? 'All in' : (fresh ? 'Bet ' : 'Raise to ') + to;
      } else return false;
      s.acted = true; this.advance(); return true;
    }
    act(p, m) {
      const s = this.seatOf(p); if (!s) return;
      if (m.a === 'buy') {
        if (this.inHand(s) && this.playing()) return p.err('You can top up between hands.');
        this.buy(p, s); if (this.phase === 'wait' && !this.timer) this.wait(800, () => this.start()); return this.push();
      }
      if (m.a === 'next' && this.phase === 'show' && this.humans().length === 1) { this.stopWait(); return this.start(); }
      if (!this.playing() || this.seats[this.turn] !== s) return;
      s.missed = 0;
      if (!this.move(s, m.a, whole(m.to))) p.err('You can’t do that right now.');
    }
    street(runout) {
      this.turn = -1;
      for (const s of this.seats) if (s) { s.bet = 0; s.acted = false; if (!s.folded && !s.allin && !runout) s.said = ''; }
      this.high = 0; this.minRaise = this.bb;
      if (runout) for (const s of this.live()) s.shown = true;
      if (this.board.length === 5) return this.finish();
      const n = this.board.length ? 1 : 3; this.deck.pop();
      for (let i = 0; i < n; i++) this.board.push(this.deck.pop());
      this.phase = { 3: 'flop', 4: 'turn', 5: 'river' }[this.board.length]; this.from = this.button;
      this.push(); this.wait(runout ? 1300 : 700, () => this.seek());
    }
    finish() {
      const live = this.live(), all = this.seats.filter((s) => s && s.total > 0);
      const byTotal = [...all].sort((a, b) => b.total - a.total), extra = byTotal[0].total - (byTotal[1] ? byTotal[1].total : 0);
      const back = byTotal[0]; if (extra > 0 && !back.folded) { back.stack += extra; back.total -= extra; }
      this.phase = 'show'; this.turn = -1; this.wins = []; const won = new Map();
      if (live.length === 1) won.set(live[0], all.reduce((a, s) => a + s.total, 0));
      else {
        for (const s of live) { s.shown = true; s.eval = rank([...s.cards, ...this.board]); s.hand = s.eval.name; }
        let prev = 0; const levels = [...new Set(live.map((s) => s.total))].sort((a, b) => a - b), top1 = levels[levels.length - 1];
        for (const lvl of levels) {
          const cap = lvl === top1 ? Infinity : lvl, pot = all.reduce((a, s) => a + Math.max(0, Math.min(s.total, cap) - prev), 0), inIt = live.filter((s) => s.total >= lvl);
          const best = Math.max(...inIt.map((s) => s.eval.score)), top = inIt.filter((s) => s.eval.score === best);
          const order = top.sort((a, b) => (this.seats.indexOf(a) - this.button + 5) % 6 - (this.seats.indexOf(b) - this.button + 5) % 6);
          order.forEach((s, i) => won.set(s, (won.get(s) || 0) + Math.floor(pot / top.length) + (i < pot % top.length ? 1 : 0))); prev = lvl;
        }
      }
      for (const [s, amt] of won) { s.stack += amt; s.allin = false; this.wins.push({ seat: this.seats.indexOf(s), amount: amt, hand: s.hand || '' }); }
      this.push(); this.wait(live.length === 1 ? 3500 : 7000, () => this.start());
    }
    botMove(s) { // plays from its own two cards and the board only
      const foes = this.live().length - 1, known = new Set([...s.cards, ...this.board]), rest = deck(1).filter((c) => !known.has(c));
      let win = 0; const N = 160;
      for (let k = 0; k < N; k++) {
        for (let i = 0; i < foes * 2 + 5; i++) { const j = i + rnd(rest.length - i); [rest[i], rest[j]] = [rest[j], rest[i]]; }
        const b = [...this.board, ...rest.slice(foes * 2, foes * 2 + 5 - this.board.length)], me = rank([...s.cards, ...b]).score;
        let best = 0; for (let f = 0; f < foes; f++) best = Math.max(best, rank([rest[f * 2], rest[f * 2 + 1], ...b]).score);
        win += me > best ? 1 : me === best ? 0.5 : 0;
      }
      const eq = win / N, call = Math.min(this.high - s.bet, s.stack), pot = this.pot(), odds = call / (pot + call || 1), mood = rnd(100) / 100;
      const max = s.bet + s.stack, size = (f) => Math.min(max, Math.max(this.high + this.minRaise, Math.round((this.high + pot * f) / 10) * 10));
      if (!s.acted && ((eq > 0.62 && mood < 0.7) || (call === 0 && mood < 0.12)) && max > this.high && this.move(s, 'raise', size(eq > 0.8 ? 0.8 : 0.5))) return;
      if (call <= 0) return this.move(s, 'check');
      this.move(s, eq > odds + 0.05 || (call <= this.bb && eq > 0.3) ? 'call' : 'fold');
    }
    pot() { return this.seats.reduce((a, s) => a + (s ? s.total : 0), 0); }
    view(p) {
      const me = this.seats.findIndex((s) => s && s.id === p.id && !s.gone), my = this.seats[me], mine = me >= 0 && this.turn === me;
      let legal = null;
      if (mine) { const max = my.bet + my.stack; legal = { call: Math.min(this.high - my.bet, my.stack), min: Math.min(max, this.high + this.minRaise), max, raise: !my.acted && max > this.high && this.live().some((s) => s !== my && !s.allin) }; }
      return {
        phase: this.phase, me, turn: this.turn, button: this.button, board: this.board, pot: this.phase === 'show' ? this.wins.reduce((a, w) => a + w.amount, 0) : this.pot(), blinds: [this.sb, this.bb], wins: this.wins, legal,
        hand: my && my.cards.length && !my.folded && this.board.length ? rank([...my.cards, ...this.board]).name : '',
        seats: this.seats.map((s, i) => s && !s.gone ? { name: s.bot ? s.name : this.house.nameOf(s.id), bot: !!s.bot, stack: s.stack, bet: s.bet, folded: s.folded, allin: s.allin, said: s.said, hand: this.phase === 'show' ? s.hand || '' : '', cards: i === me || s.shown ? s.cards : s.cards.map(() => '??') } : null)
      };
    }
  }

  // ---------- Ben's Arcade: free to play, pays in tickets, tickets buy things to wear. Tickets never turn into chips. ----------
  // rate: the most points a second a real run can score, plus a head start; per: points for each ticket
  const ARCADE = {
    racer: { name: 'Neon Drift', rate: 420, start: 1500, per: 150, cap: 120 },
    stars: { name: 'Star Guard', rate: 160, start: 800, per: 45, cap: 120 },
    hoops: { name: 'Hoop Fever', rate: 9, start: 12, per: 1.2, cap: 90 },
    alley: { name: 'Alley Roll', rate: 60, start: 200, per: 9, cap: 100 },
    bonk: { name: 'Bonk!', rate: 90, start: 200, per: 14, cap: 90 },
    claw: { name: 'Lucky Claw', rate: 40, start: 300, per: 10, cap: 90 }
  };
  const HATS = [['None', 0], ['Ball cap', 60], ['Headphones', 120], ['Party cone', 180], ['Laurel wreath', 300], ['Top hat', 450], ['Winged helm', 700], ['Gold crown', 1200]];
  const LOOKS = { c: 8, k: 6, h: 8 }, HALL = { x: 23.5, z0: -19.5, z1: 15.5 };
  const ticketsFor = (game, score) => (score > 0 ? Math.min(ARCADE[game].cap, 1 + Math.floor(score / ARCADE[game].per)) : 0);

  // ---------- the house: people, tables, messages ----------
  const GAMES = { blackjack: Blackjack, roulette: Roulette, craps: Craps, slots: Slots, holdem: Holdem };
  class House {
    constructor(opt = {}) {
      this.pace = opt.pace ?? 1; this.sign = opt.sign || JSON.stringify; this.read = opt.read || ((s) => { try { return JSON.parse(s); } catch { return null; } });
      this.players = new Map(); this.tables = new Map(); this.jackpot = JACKPOT_SEED; this.solo = !!opt.solo; this.grace = opt.grace ?? 30000; this.best = {}; this.count = 0;
    }
    nameOf(id) { return this.players.get(id)?.name || 'Guest'; }
    worth(p) { return p.chips + (p.table ? p.table.held(p) : 0); }
    passFor(p) { return this.sign({ id: p.id, name: p.name, chips: this.worth(p), k: p.tickets, w: p.owned, l: p.look }); }
    meOf(p) { return { name: p.name, chips: p.chips, tickets: p.tickets, owned: p.owned, look: p.look, pass: this.passFor(p) }; }
    cleanName(n) { return String(n ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14); }
    connect(send, close) {
      const link = { p: null, tokens: 30, at: Date.now() };
      return {
        recv: (m) => {
          const now = Date.now(); link.tokens = Math.min(30, link.tokens + (now - link.at) * 0.012); link.at = now;
          if (link.tokens < 1) return; link.tokens--;
          if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
          if (!link.p) { if (m.t === 'hello') link.p = this.enter(m, send, close); return; }
          if (link.p.send === send) this.handle(link.p, m);
        },
        close: () => { const p = link.p; if (p && p.send === send) this.drop(p); }
      };
    }
    enter(m, send, close) {
      const pass = typeof m.pass === 'string' && m.pass.length < 600 ? this.read(m.pass) : null;
      let p = pass && this.players.get(pass.id);
      if (!p) {
        p = { id: pass ? pass.id : randomId(10), name: '', chips: pass ? Math.max(0, whole(pass.chips) || 0) : START_CHIPS, table: null, send: null, no: ++this.count, at: null, run: null };
        p.tickets = Math.max(0, whole(pass?.k) || 0); p.owned = [0, ...(Array.isArray(pass?.w) ? pass.w : []).filter((h) => h > 0 && HATS[h])]; p.look = [rnd(LOOKS.c), rnd(LOOKS.k), 0, rnd(LOOKS.h)]; if (Array.isArray(pass?.l)) this.dress(p, pass.l);
        p.name = (pass && this.cleanName(pass.name)) || 'Guest ' + (100 + rnd(900)); p.err = (msg) => p.send?.({ t: 'error', msg });
        this.players.set(p.id, p);
      }
      if (p.send) { p.send({ t: 'bye', msg: 'Your seat was opened somewhere else.' }); p.close?.(); }
      clearTimeout(p.gone); p.send = send; p.close = close;
      p.name = this.cleanName(m.name) || p.name;
      p.at = null; p.run = null;
      send({ t: 'welcome', id: p.id, no: p.no, ...this.meOf(p), phrases: PHRASES });
      if (p.table) p.table.pushTo(p); else this.lobbyTo(p);
      return p;
    }
    drop(p) {
      p.send = null; clearTimeout(p.gone);
      p.gone = setTimeout(() => { if (p.table) p.table.leave(p); p.gone = setTimeout(() => this.players.delete(p.id), 36e5); p.gone.unref?.(); }, this.grace);
      p.gone.unref?.();
    }
    handle(p, m) {
      if (m.t === 'name') { const n = this.cleanName(m.name); if (!n) return p.err('Pick a name with letters or numbers.'); p.name = n; p.changed = true; p.send({ t: 'me', ...this.meOf(p) }); return p.table?.push(); }
      if (m.t === 'refill') {
        if (this.worth(p) >= 100) return p.err('Free chips come when you’re under 100.');
        p.chips += START_CHIPS; p.send({ t: 'me', ...this.meOf(p) }); return p.table?.pushTo(p);
      }
      if (m.t === 'join') return this.seat(p, m);
      if (m.t === 'leave') { if (p.table) p.table.leave(p); p.send({ t: 'me', ...this.meOf(p) }); return this.lobbyTo(p); }
      if (m.t === 'lobby') { if (!p.table) this.lobbyTo(p); return; }
      if (m.t === 'say') {
        if (!PHRASES[m.k]) return; const msg = { t: 'say', id: p.id, no: p.no, name: p.name, text: PHRASES[m.k] };
        if (p.table) p.table.tell(msg); else if (p.at) for (const o of this.inHall()) if (!o.table) o.send(msg);
        return;
      }
      if (m.t === 'walk') { // where a player is standing in the hall
        const [x, z, r] = [m.x, m.z, m.r].map(Number); if (![x, z, r].every(Number.isFinite)) return;
        const c = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)) * 100) / 100;
        if (!p.at) p.fresh = true;
        p.at = [c(x, -HALL.x, HALL.x), c(z, HALL.z0, HALL.z1), c(r % (Math.PI * 2), -7, 7)]; p.changed = true; return;
      }
      if (m.t === 'look') { if (Array.isArray(m.l)) { this.dress(p, m.l); p.changed = true; p.send({ t: 'me', ...this.meOf(p) }); } return; }
      if (m.t === 'prize') {
        const h = whole(m.h), item = h > 0 && HATS[h]; if (!item || p.owned.includes(h)) return;
        if (p.tickets < item[1]) return p.err('That one takes ' + item[1].toLocaleString('en-US') + ' tickets.');
        p.tickets -= item[1]; p.owned.push(h); p.look[2] = h; p.changed = true; return p.send({ t: 'me', ...this.meOf(p) });
      }
      if (m.t === 'play') { if (!Object.hasOwn(ARCADE, m.game) || p.table) return; p.run = { game: m.game, at: Date.now() }; p.changed = true; return; }
      if (m.t === 'stop') { p.run = null; p.changed = true; return; }
      if (m.t === 'score') { // the game runs in the player's browser, so a score has to be possible in the time it took
        const r = p.run, score = whole(m.score); p.run = null; p.changed = true;
        if (!r || r.game !== m.game || !(score >= 0)) return;
        const g = ARCADE[r.game], secs = (Date.now() - r.at) / 1000; if (score > g.start + g.rate * secs) return p.err('That score didn’t add up, so it wasn’t counted.');
        const won = ticketsFor(r.game, score), list = this.best[r.game] ||= [];
        p.tickets = Math.min(1e6, p.tickets + won);
        const mine = list.find((b) => b.no === p.no); let place = 0;
        if (score > 0 && (!mine || score > mine.score)) { if (mine) list.splice(list.indexOf(mine), 1); list.push({ no: p.no, name: p.name, score }); list.sort((a, b) => b.score - a.score); list.length = Math.min(list.length, 5); place = list.findIndex((b) => b.no === p.no) + 1; }
        return p.send({ t: 'result', game: r.game, score, won, place, best: list, ...this.meOf(p) });
      }
      if (m.t === 'act' && p.table) p.table.act(p, m);
    }
    dress(p, l) { const [c, k, h, s] = l.map(whole); if (c >= 0 && c < LOOKS.c && k >= 0 && k < LOOKS.k) p.look = [c, k, p.owned.includes(h) ? h : 0, s >= 0 && s < LOOKS.h ? s : p.look[3]]; }
    inHall() { return [...this.players.values()].filter((p) => p.send && p.at); }
    crowdTick() { // tell everyone walking around who moved, who arrived and who left
      const all = this.inHall(), here = new Set(all.map((p) => p.no)), gone = [...(this.lastHall || [])].filter((n) => !here.has(n)); this.lastHall = here;
      const row = (p) => ({ n: p.no, a: p.at, name: p.name, l: p.look, g: p.table ? p.table.game : p.run ? p.run.game : '' });
      const moved = all.filter((p) => p.changed || p.busyWas !== !!p.table).map((p) => [p.no, row(p)]);
      for (const p of all) {
        if (p.table) { p.fresh = true; continue; } // sitting at a table: catch up on the way back
        const on = (p.fresh ? all.map((o) => [o.no, row(o)]) : moved).filter(([n]) => n !== p.no).slice(0, 60).map(([, r]) => r);
        if (on.length || gone.length || p.fresh) p.send({ t: 'crowd', all: !!p.fresh, on, off: gone }); p.fresh = false;
      }
      for (const p of all) { p.changed = false; p.busyWas = !!p.table; }
    }
    seat(p, m) {
      let table = null;
      if (m.code) {
        table = this.tables.get(String(m.code).toUpperCase().trim());
        if (!table) return p.err('No table has that code. Check it with your friend.');
        if (table === p.table) return table.pushTo(p);
        if (table.full) return p.err('That table is full.');
      } else {
        if (!Object.hasOwn(GAMES, m.game)) return;
        if (!m.private) table = [...this.tables.values()].find((x) => x.game === m.game && x.open && !x.full);
        if (table && table === p.table) return table.pushTo(p);
        if (!table) { let code; do code = randomId(4); while (this.tables.has(code)); table = new GAMES[m.game](this, code, !m.private); this.tables.set(code, table); }
      }
      if (p.table) p.table.leave(p);
      p.run = null; table.join(p);
    }
    lobby() {
      const count = {}; for (const g in GAMES) count[g] = 0;
      for (const t of this.tables.values()) count[t.game] += t.ids.size;
      const on = [...this.players.values()].filter((p) => p.send);
      return { t: 'lobby', online: on.length, count, jackpot: Math.floor(this.jackpot), best: this.best, top: on.map((p) => ({ name: p.name, chips: this.worth(p) })).sort((a, b) => b.chips - a.chips).slice(0, 5) };
    }
    lobbyTo(p) { p.send?.(this.lobby()); }
    tick() { const l = this.lobby(), s = JSON.stringify(l); if (s === this.lastLobby) return; this.lastLobby = s; for (const p of this.players.values()) if (p.send && !p.table) p.send(l); }
  }

  return { House, ARCADE, HATS, LOOKS, HALL, PHRASES, ticketsFor, crapsRoll, crapsLimit, crapsLocked, crapsCall, CRAPS_SPOTS, POINTS, ODDS_TIMES, rank, bjValue, isBlackjack, rouletteReturn, WHEEL, RED: [...RED], SPOTS: Object.keys(SPOTS), STRIPS, PAY, LINES, LINE_BETS, FREE_SPINS, spinReels, scoreGrid, slotsReturn, rnd, deck, GAMES };
});
