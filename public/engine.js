/* Ben's Arcade, the engine: who is in the hall, where they stand, what they wear and which machine they're on.
   The Node server runs it for online play; the web page can also run it by itself. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.ArcadeEngine = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PHRASES = ['Hi', 'Good game', 'Ouch', 'So close', 'Nice one', 'Play with me'];
  const HATS = ['None', 'Ball cap', 'Headphones', 'Party cone', 'Laurel wreath', 'Top hat', 'Winged helm', 'Gold crown'];
  const LOOKS = { c: 8, k: 6, h: 8 }, HALL = { x: 11.5, z0: -19.5, z1: 15.5 };
  const MACHINES = 21;
  // The first three machines are the house's own (the third is a pinball table). The other 18 are for games people send in.
  const OWN = [
    { title: 'Cryptbreakers', by: 'Ben', url: 'https://cryptbreakers.onrender.com/', art: 'art/cryptbreakers.png' },
    { title: 'Hellrift', by: 'Ben', url: 'https://257digital-owner.github.io/Hellrift/', art: 'art/hellrift.jpg' },
    { title: 'Dr Ben', by: 'Ben', url: 'drben/', art: 'art/drben.jpg' }
  ];
  const text = (v, max) => String(v ?? '').replace(/[^\p{L}\p{N} ._'!?:&-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
  function gameUrl(v) { // only secure web links, with no sign-in details hidden in them
    try { const u = new URL(String(v)); return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') && u.href.length <= 300 ? u.href : ''; } catch { return ''; }
  }
  // The list of 21 machines. `sent` is what the owner has approved; anything odd in it is left off.
  function lineup(sent, ownHost = '') {
    const out = OWN.slice(), seen = new Set(OWN.map((g) => g.url));
    for (const g of Array.isArray(sent) ? sent : []) {
      const url = gameUrl(g?.url), title = text(g?.title, 24);
      if (out.length >= MACHINES || !url || !title || seen.has(url) || new URL(url).host === ownHost) continue;
      seen.add(url); out.push({ title, by: text(g.by, 24), url });
    }
    while (out.length < MACHINES) out.push(null);
    return out;
  }

  function rnd(n) { const limit = Math.floor(4294967296 / n) * n, buf = new Uint32Array(1); do globalThis.crypto.getRandomValues(buf); while (buf[0] >= limit); return buf[0] % n; }
  const randomId = () => Array.from({ length: 10 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[rnd(32)]).join('');
  const whole = (v) => (Number.isFinite(+v) ? Math.trunc(+v) : -1);

  class House {
    constructor(opt = {}) {
      this.sign = opt.sign || JSON.stringify; this.read = opt.read || ((s) => { try { return JSON.parse(s); } catch { return null; } });
      this.players = new Map(); this.grace = opt.grace ?? 30000; this.count = 0; this.games = lineup([]);
    }
    meOf(p) { return { name: p.name, look: p.look, pass: this.sign({ id: p.id, name: p.name, l: p.look }) }; }
    cleanName(n) { return text(n, 14); }
    setGames(list) {
      if (JSON.stringify(list) === JSON.stringify(this.games)) return;
      this.games = list; for (const p of this.players.values()) p.send?.({ t: 'games', games: list });
    }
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
        p = { id: pass ? pass.id : randomId(), name: '', send: null, no: ++this.count, at: null, on: -1 };
        p.look = [rnd(LOOKS.c), rnd(LOOKS.k), 0, rnd(LOOKS.h)]; if (Array.isArray(pass?.l)) this.dress(p, pass.l);
        p.name = (pass && this.cleanName(pass.name)) || 'Guest ' + (100 + rnd(900));
        this.players.set(p.id, p);
      }
      if (p.send) { p.send({ t: 'bye', msg: 'You opened the arcade somewhere else.' }); p.close?.(); }
      clearTimeout(p.gone); p.send = send; p.close = close;
      p.name = this.cleanName(m.name) || p.name; p.at = null; p.on = -1;
      send({ t: 'welcome', id: p.id, no: p.no, ...this.meOf(p), phrases: PHRASES, games: this.games });
      this.tick(true);
      return p;
    }
    drop(p) { p.send = null; clearTimeout(p.gone); p.gone = setTimeout(() => this.players.delete(p.id), this.grace); p.gone.unref?.(); }
    handle(p, m) {
      if (m.t === 'name') { const n = this.cleanName(m.name); if (!n) return p.send({ t: 'error', msg: 'Pick a name with letters or numbers.' }); p.name = n; p.changed = true; return p.send({ t: 'me', ...this.meOf(p) }); }
      if (m.t === 'say') { if (!PHRASES[m.k]) return; if (p.at) for (const o of this.inHall()) o.send({ t: 'say', no: p.no, name: p.name, text: PHRASES[m.k] }); return; }
      if (m.t === 'walk') {
        const [x, z, r] = [m.x, m.z, m.r].map(Number); if (![x, z, r].every(Number.isFinite)) return;
        const c = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)) * 100) / 100;
        if (!p.at) p.fresh = true;
        p.at = [c(x, -HALL.x, HALL.x), c(z, HALL.z0, HALL.z1), c(r % (Math.PI * 2), -7, 7)]; p.changed = true; return;
      }
      if (m.t === 'look') { if (Array.isArray(m.l)) { this.dress(p, m.l); p.changed = true; p.send({ t: 'me', ...this.meOf(p) }); } return; }
      if (m.t === 'play') { const k = whole(m.k); if (this.games[k]) { p.on = k; p.changed = true; } return; }
      if (m.t === 'stop') { p.on = -1; p.changed = true; }
    }
    dress(p, l) { const [c, k, h, s] = l.map(whole); if (c >= 0 && c < LOOKS.c && k >= 0 && k < LOOKS.k) p.look = [c, k, h >= 0 && h < HATS.length ? h : 0, s >= 0 && s < LOOKS.h ? s : p.look[3]]; }
    inHall() { return [...this.players.values()].filter((p) => p.send && p.at); }
    crowdTick() { // tell everyone who moved, who arrived and who left
      const all = this.inHall(), here = new Set(all.map((p) => p.no)), gone = [...(this.lastHall || [])].filter((n) => !here.has(n)); this.lastHall = here;
      const row = (p) => ({ n: p.no, a: p.at, name: p.name, l: p.look, g: this.games[p.on]?.title || '' });
      const moved = all.filter((p) => p.changed).map((p) => [p.no, row(p)]);
      for (const p of all) {
        const on = (p.fresh ? all.map((o) => [o.no, row(o)]) : moved).filter(([n]) => n !== p.no).slice(0, 60).map(([, r]) => r);
        if (on.length || gone.length || p.fresh) p.send({ t: 'crowd', all: !!p.fresh, on, off: gone }); p.fresh = false;
      }
      for (const p of all) p.changed = false;
    }
    tick(force) {
      const on = [...this.players.values()].filter((p) => p.send).length; if (on === this.online && !force) return; this.online = on;
      for (const p of this.players.values()) p.send?.({ t: 'lobby', online: on });
    }
  }

  return { House, HATS, LOOKS, HALL, PHRASES, MACHINES, OWN, lineup, gameUrl };
});
