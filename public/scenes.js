/* The casino's 3D scenes. Each takes the server's table state and arranges objects; the renderer animates the rest. */
window.Scenes = function (V, E, onDeal) {
'use strict';
const G3 = window.GL3, TAU = Math.PI * 2, RED = new Set(E.RED);
const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const tex = (key, w, h, draw) => V.texture(key, () => cv(w, h, draw));
const flat = (key, outline, y, box) => V.mesh(key, () => G3.face(outline, y, true, box));
const circle = (r, n = 40, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * TAU), cz + r * Math.sin(i / n * TAU)]);
const slab = (key, w, d, h, r, o = {}) => { const out = () => G3.roundRect(w, d, r);
  return [{ mesh: V.mesh(key + 't', () => G3.face(out(), h, true)), tex: o.top, color: o.color, gloss: o.gloss, glow: o.glow },
    { mesh: V.mesh(key + 's', () => G3.wall(out(), 0, h)), color: o.side || o.color, gloss: o.gloss, glow: o.glow },
    ...(o.bottom ? [{ mesh: V.mesh(key + 'b', () => G3.face(out(), 0, false)), tex: o.bottom }] : [])]; };
const speckle = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${a})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } };
const SIGN = window.Build.GOD, B = window.Build;

// ---------- cards and chips ----------
const suitPath = {}; for (const s of 'SHDC') suitPath[s] = [...document.getElementById(s).children].map((e) => e.cloneNode());
function suit(x, s, px, py, size) {
  x.save(); x.translate(px, py); x.scale(size / 24, size / 24);
  for (const e of suitPath[s]) if (e.tagName === 'path') x.fill(new Path2D(e.getAttribute('d'))); else { x.beginPath(); x.arc(+e.getAttribute('cx'), +e.getAttribute('cy'), +e.getAttribute('r'), 0, TAU); x.fill(); }
  x.restore();
}
const goldFill = (x, y0, y1) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#ffe08a'); g.addColorStop(.5, '#e0a030'); g.addColorStop(1, '#b06f14'); return g; };
const EMBLEM = { // drawn about 0,0, roughly 150 across
  K(x) { x.beginPath(); x.moveTo(-70, 48); x.lineTo(-80, -40); x.lineTo(-42, -4); x.lineTo(0, -68); x.lineTo(42, -4); x.lineTo(80, -40); x.lineTo(70, 48); x.closePath(); x.fill(); x.stroke(); x.fillRect(-70, 54, 140, 16); x.strokeRect(-70, 54, 140, 16); for (const [a, b] of [[-80, -46], [0, -76], [80, -46]]) { x.beginPath(); x.arc(a, b, 10, 0, TAU); x.fill(); x.stroke(); } },
  Q(x) { for (const q of [-1, 1]) for (let i = 0; i < 8; i++) { const a = PI2(.62 + i * .155) , r = 62; x.save(); x.translate(q * Math.cos(a) * r, Math.sin(a) * r); x.rotate(q * (a + .5)); x.beginPath(); x.ellipse(0, 0, 9, 25, 0, 0, TAU); x.fill(); x.stroke(); x.restore(); } },
  J(x) { x.beginPath(); x.moveTo(0, -78); x.bezierCurveTo(28, -58, 56, -56, 66, -56); x.bezierCurveTo(68, 12, 44, 52, 0, 80); x.bezierCurveTo(-44, 52, -68, 12, -66, -56); x.bezierCurveTo(-56, -56, -28, -58, 0, -78); x.fill(); x.stroke(); x.save(); x.fillStyle = '#fffaf0'; x.beginPath(); B.BOLT.forEach(([a, b]) => x.lineTo(a * 95, -b * 95)); x.fill(); x.restore(); }
}, PI2 = (t) => Math.PI * (t - .5 + .02);
const cardFace = (c) => tex('card' + c, 256, 364, (x, w, h) => {
  const red = 'HD'.includes(c[1]), ink = red ? '#cf1f38' : '#191530', r = c[0] === 'T' ? '10' : c[0]; x.fillStyle = '#fffdf7'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d8b45f'; x.lineWidth = 3; x.strokeRect(9, 9, w - 18, h - 18);
  x.fillStyle = ink; x.font = `700 118px ${SIGN}`; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillText(r, 20, 108, 124); suit(x, c[1], 25, 122, 60);
  if (EMBLEM[c[0]]) { x.save(); x.translate(156, 268); x.scale(1.02, 1.02); x.fillStyle = goldFill(x, -80, 80); x.strokeStyle = ink; x.lineWidth = 5; x.lineJoin = 'round'; EMBLEM[c[0]](x); x.fillStyle = ink; suit(x, c[1], c[0] === 'K' ? -25 : -27, c[0] === 'K' ? 2 : c[0] === 'Q' ? -30 : 24, c[0] === 'J' ? 1 : c[0] === 'K' ? 48 : 56); x.restore(); }
  else { if (c[0] === 'A') { x.strokeStyle = goldFill(x, 180, 350); x.lineWidth = 7; x.beginPath(); x.arc(160, 262, 82, 0, TAU); x.stroke(); x.fillStyle = ink; suit(x, c[1], 104, 206, 112); } else suit(x, c[1], 86, 190, 152); }
});
const cardBack = () => tex('cardback', 256, 364, (x, w, h) => {
  x.fillStyle = '#fffdf7'; x.fillRect(0, 0, w, h); const g = x.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 230); g.addColorStop(0, '#5a30d8'); g.addColorStop(1, '#24106e'); x.fillStyle = g; x.fillRect(14, 14, w - 28, h - 28); x.save(); x.beginPath(); x.rect(14, 14, w - 28, h - 28); x.clip(); x.strokeStyle = '#ffffff24'; x.lineWidth = 5; for (let i = 0; i < 32; i++) { x.beginPath(); x.moveTo(w / 2, h / 2); x.lineTo(w / 2 + Math.cos(i / 32 * TAU) * 260, h / 2 + Math.sin(i / 32 * TAU) * 260); x.stroke(); } x.restore();
  x.strokeStyle = '#e8b54a'; x.lineWidth = 5; x.strokeRect(25, 25, w - 50, h - 50); x.lineWidth = 2; x.strokeRect(34, 34, w - 68, h - 68); x.fillStyle = '#24106e'; x.beginPath(); x.arc(w / 2, h / 2, 62, 0, TAU); x.fill(); x.lineWidth = 6; x.stroke(); x.save(); x.translate(w / 2, h / 2); x.fillStyle = goldFill(x, -50, 50); x.beginPath(); B.BOLT.forEach(([a, b]) => x.lineTo(a * 98, -b * 98)); x.fill(); x.restore();
});
const SHOE = { x: 3.1, y: .5, z: -3, rz: Math.PI, ry: .5, s: .8 };
/* code '??' lies face down; turning it over is a half roll about its long side */
function card(key, code, pos, s, o = {}) {
  const down = code === '??', fresh = !V.has(key);
  const parts = slab('card', 1, 1.42, .016, .09, { top: down ? cardBack() : cardFace(code), color: '#d2d0cc', side: '#b9b1a0', bottom: cardBack(), gloss: .02 });
  if (down) parts[0].tex = cardFace('AS');
  const to = { ...pos, s, rz: (pos.rz || 0) + (down ? Math.PI : 0), y: pos.y + (down ? .016 * s : 0) };
  V.put(key, parts, to, fresh && o.from !== false ? { from: o.from || SHOE, ms: 430, delay: o.delay || 0, arc: .8 } : { ms: 420, arc: .5 });
  if (fresh && o.from !== false) onDeal(o.delay || 0);
}
const CHIPS = [[500, '#6a22c9'], [100, '#d9971c'], [50, '#2f58ff'], [10, '#d8334a'], [1, '#2f9a56']];
const chipTop = (c, v) => tex('chip' + c, 256, 256, (x) => {
  x.fillStyle = c; x.fillRect(0, 0, 256, 256); x.translate(128, 128); x.fillStyle = '#fffdf7'; for (let i = 0; i < 8; i++) { x.rotate(TAU / 8); x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 127, -.17, .17); x.fill(); } x.fillStyle = c; x.beginPath(); x.arc(0, 0, 97, 0, TAU); x.fill(); x.strokeStyle = '#f0c45c'; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 88, 0, TAU); x.stroke(); for (let i = 0; i < 24; i++) { x.rotate(TAU / 24); x.fillStyle = '#ffffff50'; x.fillRect(74, -2, 9, 4); } x.fillStyle = '#fffdf7'; x.beginPath(); x.arc(0, 0, 66, 0, TAU); x.fill(); x.fillStyle = c; x.font = `700 ${v > 99 ? 58 : 72}px ${SIGN}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(v, 0, 5, 112);
});
const chipSide = (c) => tex('side' + c, 256, 16, (x) => { x.fillStyle = c; x.fillRect(0, 0, 256, 16); x.fillStyle = '#fffdf7'; for (let i = 0; i < 8; i++) x.fillRect(i * 32 + 9, 0, 14, 16); x.fillStyle = '#0003'; x.fillRect(0, 13, 256, 3); });
const chipParts = (c, v) => [{ mesh: V.mesh('chipf', () => G3.face(circle(.245, 32), .065, true)), tex: chipTop(c, v || (CHIPS.find((q) => q[1] === c) || [1])[0]), gloss: .35 }, { mesh: V.mesh('chipw', () => B.lathe([[.25, 0], [.26, .008], [.26, .055], [.245, .065]], 32)), tex: chipSide(c), gloss: .3 }];
function stack(key, amount, x, z, from) { // a bet as real chips, biggest first
  let left = amount, i = 0;
  for (const [v, c] of CHIPS) while (left >= v && i < 14) { left -= v; const k = key + '_' + i + '_' + v;
    V.put(k, chipParts(c), { x: x + Math.sin(i * 7.3) * .012, y: i * .066, z: z + Math.cos(i * 5.1) * .012, ry: i * 1.7 }, V.has(k) ? {} : { from: from || { x, y: 2.2, z: z + .8 }, delay: i * 45, ms: 330, arc: .25 }); i++; }
}

// ---------- room and tables ----------
function x0(t) { V.put('floor', [{ mesh: flat('floor', circle(15, 48), 0), tex: t, gloss: .14, noShadow: true, alpha: .999 }], { y: -2.6 }); }
function floor() { // the casino carpet, marble columns and candlelight around the table
  const t = tex('carpet', 1024, 1024, (x, w, h) => { x.fillStyle = '#571332'; x.fillRect(0, 0, w, h);
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) for (const [o, c] of [[0, '#7d1f3d'], [64, '#3b1a6b']]) { x.save(); x.translate(i * 128 + o, j * 128 + o); x.strokeStyle = '#c98f35'; x.lineWidth = 4; x.beginPath(); x.arc(0, 0, 33, 0, TAU); x.stroke(); x.fillStyle = c; x.beginPath(); x.arc(0, 0, 27, 0, TAU); x.fill(); x.fillStyle = '#e0a63f'; for (let k = 0; k < 8; k++) { x.rotate(TAU / 8); x.beginPath(); x.ellipse(0, -15, 3.5, 9, 0, 0, TAU); x.fill(); } x.restore(); } speckle(x, w, h, 14000, .09); x.globalCompositeOperation = 'destination-in'; const g = x.createRadialGradient(w / 2, h / 2, w * .24, w / 2, h / 2, w * .49); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  x0(t);
  const col = [{ mesh: V.mesh('colm', () => B.join([B.box(2, .5, 2, .06), {}], [B.lathe([[.74, .5], [.72, 9]], 40), {}])), tex: marble(), gloss: .6 }, { mesh: V.mesh('colg', () => B.join([B.lathe([[.95, .5], [1, .66], [.82, .8], [.76, .95]], 36), {}])), ...GOLD }];
  [[-8.6, -7], [8.6, -7], [-8.8, 1.5], [8.8, 1.5]].forEach(([x, z], i) => V.put('col' + i, col, { x, z, y: -2.6 }));
}
const GOLD = { color: '#f0b548', gloss: .84, metal: 1 };
const marble = () => tex('marble', 512, 512, (x, w) => { x.fillStyle = '#efe8da'; x.fillRect(0, 0, w, w); for (let i = 0; i < 46; i++) { let a = Math.random() * w, b = Math.random() * w; x.strokeStyle = i % 3 ? '#b9a98c' : '#d9b56a'; x.globalAlpha = .1 + Math.random() * .24; x.lineWidth = 1 + Math.random() * 4; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 7; k++) x.lineTo(a += Math.random() * 70 - 20, b += Math.random() * 70 - 25); x.stroke(); } });
function host(x, z, s, k) { // the dealer, in a toga and a gold laurel
  const K = B.figure(V.mesh); B.pose(G3.model({ x, y: -1.05, z, rx: 0, ry: 0, rz: 0, s }), { look: [7, [1, 3, 0, 4][k % 4], 4, [0, 1, 0, 3][k % 4]], god: k + 1, arms: 'deal', t: 1.2, id: k }).forEach((q, i) => V.put('host' + i, [{ mesh: K[q[0]], color: q[2], gloss: q[3], metal: q[4], glow: q[5] }], {}, { mat: q[1] }));
}
const felt = (key, draw, a = '#1d9a60', b = '#0a4a2e') => tex(key, 1024, 1024, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * .62); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, w, h); x.save(); x.translate(w / 2, h / 2); x.fillStyle = '#ffffff08'; for (let i = 0; i < 24; i++) { x.rotate(TAU / 24); x.beginPath(); x.moveTo(0, 0); x.lineTo(-38, -800); x.lineTo(38, -800); x.fill(); } x.restore(); speckle(x, w, h, 26000, .045); draw(x, w, h); });
function table(key, outline, top) {
  floor();
  V.put('felt', [{ mesh: flat(key + 'f', outline, 0), tex: top, gloss: 0 }], { y: -.02 });
  V.put('apron', [{ mesh: V.mesh(key + 'a', () => G3.wall(outline, -.55, 0)), tex: wood(), gloss: .7 }], {});
  V.put('rail', [{ mesh: V.mesh(key + 'r', () => G3.sweep(outline, .26, 14, .72)), color: '#4a1626', gloss: .6 }], { y: .02 });
  V.put('trim', [{ mesh: V.mesh(key + 'm', () => G3.sweep(outline.map(([a, b]) => [a * .915, b * .915]), .022, 6)), ...GOLD }], {});
  V.put('leg', [{ mesh: V.mesh('pedestal', () => G3.lathe([[1.7, -2.6], [1.5, -2.4], [.6, -2.1], [.5, -.8], [1, -.5]], 40)), tex: marble(), gloss: .6 }], {});
}
const arcText = (x, text, cx, cy, r, px) => { x.save(); x.font = `700 ${px}px ${SIGN}`; x.textAlign = 'center'; const total = x.measureText(text).width / r; let a = Math.PI / 2 + total / 2;
  for (const ch of text) { const w = x.measureText(ch).width / r; a -= w / 2; x.save(); x.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); x.rotate(a - Math.PI / 2); x.fillText(ch, 0, 0); x.restore(); a -= w / 2; } x.restore(); };
const shoeBox = (K) => { SHOE.z = -3 * K; V.put('shoe', slab('shoe', 1, 1.3, .55, .1, { color: '#2b1820', gloss: .6 }), { x: 3.1, z: -3 * K, ry: .5 }); V.put('shoec', slab('shoec', .7, .12, .38, .04, { color: '#fffaf0' }), { x: 2.85, z: -3 * K + .55, ry: .5 }); };

// ---------- blackjack ----------
const MATES = [[-2.85, .7], [-2.6, -1.25], [2.6, -1.25], [2.85, .7]];
function blackjack(m, label) {
  const K = Math.max(1, Math.min(1.35, .9 / (V.size()[0] / V.size()[1] || 1))), out = []; for (let i = 0; i <= 8; i++) out.push([4 - i, -3.9]); for (let i = 1; i < 40; i++) { const a = Math.PI - i / 40 * Math.PI; out.push([4 * Math.cos(a), -1 + 4.6 * Math.sin(a)]); } out.splice(9, 0, [-4, -2.4]); out.push([4, -1], [4, -2.4]); for (const p of out) p[1] *= K;
  V.camera({ pitch: K > 1.05 ? .78 : .92, fov: .62, at: [0, 0, 0], ext: 8, pts: [...(K > 1.05 ? [[0, 3.15, -4.7 * K]] : []), [-3.55, 0, -3.3 * K], [3.55, 0, -3.3 * K], [-3.55, 0, 1.6 * K], [3.55, 0, 1.6 * K], [0, 0, 3.55 * K], [0, .5, -3.75 * K]] });
  V.begin();
  table('bj' + K.toFixed(2), out, felt('felt-bj', (x) => { x.fillStyle = '#ffe3a6'; arcText(x, 'Blackjack pays 3 to 2', 512, 180, 420, 46); x.globalAlpha = .7; arcText(x, 'Dealer stands on 17', 512, 180, 490, 34); }));
  shoeBox(K); if (K > 1.05) host(0, -4.6 * K, 2.35, 0);
  V.put('tray', slab('tray', 3, .7, .14, .08, { color: '#2b1820', gloss: .4 }), { z: -3.35 * K });
  CHIPS.forEach(([, c], i) => { for (let k = 0; k < 4; k++) V.put(`bank${i}_${k}`, chipParts(c), { x: -1.2 + i * .6, y: .14 + k * .066, z: -3.35 * K, ry: k + i }); });
  const nd = m.dealer.length;
  m.dealer.forEach((c, i) => card('d' + i, c, { x: (i - (nd - 1) / 2) * Math.min(.95, 3.4 / nd), y: .28 + i * .006, z: -1.95 * K, rx: .38 }, 1, { delay: nd === 2 ? 250 + i * 480 : 0 }));
  if (nd) label('dealer', `Dealer <b>${m.dealerTotal}</b>`, [0, 0, -1.95 * K + 1.05]);
  const mine = m.seats[m.me], split = mine.hands.length;
  mine.hands.forEach((h, k) => {
    const cx = (k - (split - 1) / 2) * (split > 2 ? 1.55 : 2.2), s = split > 2 ? .72 : split > 1 ? .9 : 1.15, n = h.cards.length;
    h.cards.forEach((c, i) => card(`m${k}_${i}`, c, { x: cx + (i - (n - 1) / 2) * s * Math.min(.55, 1.7 / n), y: .34 * s + i * .022, z: 1.08 * K - i * .06, rx: .48, ry: (i - (n - 1) / 2) * -.05 }, s, { delay: n === 2 && !i ? 0 : n === 2 ? 480 : 0 }));
    stack('mb' + k, h.bet, cx, 2.7 * K);
    const turn = m.turn?.seat === m.me && m.turn.hand === k;
    label('mine' + k, `<b>${h.result || (h.soft && !h.done && h.total < 21 ? 'Soft ' : '') + h.total}</b> ${h.bet.toLocaleString('en-US')}`, [cx, 0, 2.1 * K], (turn ? 'act ' : '') + (h.net > 0 ? 'win' : h.net < 0 ? 'lose' : ''));
  });
  if (!split) { V.put('spot', [{ mesh: V.mesh('spot', () => G3.sweep(circle(.55, 40), .025, 6)), color: '#ffc247', gloss: .5 }], { z: 1.3 * K }); if (mine.bet) stack('mbet', mine.bet, 0, 1.3 * K);
    label('yours', mine.bet ? `Your bet <b>${mine.bet.toLocaleString('en-US')}</b>` : 'Place your bet', [0, 0, 1.3 * K + .95]); }
  let j = 0;
  m.seats.forEach((s, i) => { if (!s || i === m.me) return; const [x, z0] = MATES[j++], z = z0 * K;
    s.hands.slice(0, 2).forEach((h, k) => h.cards.forEach((c, q) => card(`o${i}_${k}_${q}`, c, { x: x + (q - (h.cards.length - 1) / 2) * .22 + k * .2, y: .02 + q * .016 + k * .05, z: z + k * .25 }, .55)));
    const h = s.hands[0]; if (h || s.bet) stack('ob' + i, h ? h.bet : s.bet, x, z + .72);
    label('seat' + i, `${esc(s.name)}<br><b>${h ? h.result || h.total : s.bet ? (s.ready ? 'Ready' : 'Betting') : 'Waiting'}</b>`, [x, 0, z - .95], m.turn?.seat === i ? 'act' : '');
  });
  V.end();
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

// ---------- hold'em ----------
const SEATS = [[0, 3.55], [-2.55, 1.75], [-2.55, -1.75], [0, -3.55], [2.55, -1.75], [2.55, 1.75]];
function holdem(m, label) {
  const wide = V.size()[0] > V.size()[1] * 1.15, SP = wide ? [[0, 2.7], [-4, 1.6], [-4, -1.6], [0, -2.7], [4, -1.6], [4, 1.6]] : SEATS;
  const hx = wide ? 5 : 3.2, hz = wide ? 3.2 : 4.3, r = Math.min(hx, hz), out = [];
  for (let i = 0; i < 56; i++) { const a = i / 56 * TAU, c = Math.cos(a), s = Math.sin(a); out.push([(hx - r) * Math.sign(Math.round(c * 1e3)) + r * c, (hz - r) * Math.sign(Math.round(s * 1e3)) + r * s]); }
  V.camera({ pitch: 1.14, fov: .55, at: [0, 0, 0], ext: 7.5, pts: [[-hx - .1, 0, 0], [hx + .1, 0, 0], [0, 0, -hz - .7], [0, 0, hz + .7], [-hx, 0, -hz * .55], [hx, 0, hz * .55]] });
  V.begin();
  table(wide ? 'hdw' : 'hd', out, felt('felt-hd' + wide, (x) => { x.fillStyle = '#ffe3a6'; x.globalAlpha = .35; x.textAlign = 'center'; x.font = `700 84px ${SIGN}`; x.save(); x.translate(512, 660); x.scale(hz / hx, 1); x.globalAlpha = .85; B.goldText(x, 'Godz', 0, 0, 92, 300); x.restore(); x.save(); x.globalAlpha = .6; x.translate(512, 512); x.strokeStyle = '#e8b54a'; x.lineWidth = 5; const n = 40, rx = 300, rz = 300; for (const q of [-26, 26]) { x.beginPath(); x.ellipse(0, 0, rx + q, rz + q, 0, 0, TAU); x.stroke(); } for (let i = 0; i < n; i++) { const a = i / n * TAU; x.save(); x.translate(Math.cos(a) * rx, Math.sin(a) * rz); x.rotate(a + Math.PI / 2); x.lineWidth = 4; x.beginPath(); [[-17, 15], [-17, -13], [13, -13], [13, 7], [-5, 7], [-5, -2], [4, -2]].forEach(([u, v]) => x.lineTo(u, v)); x.stroke(); x.restore(); } x.restore(); }, '#8f2447', '#3b0c20'));
  const deck = { x: wide ? 2.9 : 1.6, y: .1, z: wide ? -.9 : -1.6, rz: Math.PI, s: .6 };
  for (let i = 0; i < 6; i++) V.put('deck' + i, slab('card', 1, 1.42, .016, .09, { top: cardBack(), color: '#ffffff', side: '#e9e1cf' }), { x: deck.x, y: i * .017, z: deck.z, s: .6 });
  m.board.forEach((c, i) => card('b' + i, c, { x: (i - 2) * (wide ? .86 : .8), y: .2, z: 0, rx: .4 }, wide ? .84 : .8, { from: deck, delay: m.board.length === 3 ? i * 150 : 0 }));
  if (m.pot) stack('pot', m.pot, wide ? -2.9 : -1.6, wide ? -.9 : -1.15);
  const base = m.me < 0 ? 0 : m.me, won = new Map(m.wins.map((w) => [w.seat, w.amount]));
  m.seats.forEach((s, i) => {
    if (!s) return; const [x, z] = SP[(i - base + 6) % 6], mine = i === m.me, out2 = s.folded && m.phase !== 'wait';
    const cs = mine ? .9 : .6, cz = z - (mine ? .2 : 0);
    if (!out2 || mine) s.cards.forEach((c, k) => card(`s${i}_${k}`, c, { x: x + (k - .5) * cs * (mine ? .72 : .6), y: (mine ? .3 : .12) + k * .02, z: cz - (mine ? 0 : .1), rx: mine ? .5 : .3, ry: (k - .5) * -.14 }, cs, { from: deck, delay: k * 420 + ((i - m.button + 5) % 6) * 70 }));
    if (s.bet) stack('bet' + i, s.bet, x * .56, z * .6);
    const said = won.has(i) ? '+' + won.get(i).toLocaleString('en-US') : m.turn === i && !mine ? 'Thinking' : s.said;
    label('hs' + i, `${esc(s.name)}${m.button === i && m.phase !== 'wait' ? ' <i>D</i>' : ''}<br><b>${s.stack.toLocaleString('en-US')}</b>${said ? '<br><small>' + esc(said) + '</small>' : ''}`, [x, 0, z + (mine ? .9 : .5)], (m.turn === i ? 'act ' : '') + (won.has(i) ? 'win ' : '') + (out2 ? 'out' : ''));
  });
  const w = m.wins[0], line = m.phase === 'show' && w ? (w.seat === m.me ? 'You win' : esc(m.seats[w.seat]?.name || 'Winner') + ' wins') + (w.hand ? ' with ' + w.hand.toLowerCase() : '') : m.hand;
  label('pot', m.pot ? `Pot <b>${m.pot.toLocaleString('en-US')}</b>` : `Blinds ${m.blinds.join(' and ')}`, [0, 0, -.9]);
  if (line) label('line', line, [0, 0, .95]);
  V.end();
}

// ---------- roulette ----------
const STEP = TAU / 37, wh = { turn: 0, ball: 0, out: 0 };
const wheelTex = () => tex('wheelface', 1024, 1024, (x) => {
  x.translate(512, 512); const R = 512 * 2.3 / 2.45;
  E.WHEEL.forEach((n, i) => { const a = i * STEP - Math.PI / 2; x.fillStyle = n === 0 ? '#23804f' : RED.has(n) ? '#d23a2e' : '#1b2b2d'; x.beginPath(); x.arc(0, 0, 512, a - STEP / 2, a + STEP / 2); x.arc(0, 0, 250, a + STEP / 2, a - STEP / 2, true); x.fill();
    x.save(); x.rotate(i * STEP); x.fillStyle = '#fff'; x.font = 'bold 44px "Familjen Grotesk", sans-serif'; x.textAlign = 'center'; x.fillText(n, 0, -R + 62); x.restore(); });
  x.strokeStyle = '#ffc247'; x.lineWidth = 5; for (const r of [360, R - 2]) { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); }
});
const wood = () => tex('wood', 512, 64, (x, w, h) => { x.fillStyle = '#7a3a2c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.strokeStyle = i % 2 ? '#5d2734aa' : '#a5583caa'; x.lineWidth = 1 + Math.random() * 3; const y = Math.random() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(170, y + 8, 340, y - 8, 512, y); x.stroke(); } });
function wheel(spinning) {
  V.camera({ pitch: spinning ? .98 : .8, fov: .5, at: [0, 0, 0], ext: 4.6, pts: [[-3.15, .3, 0], [3.15, .3, 0], [0, .5, -3.15], [0, .3, 3.15], [2.23, .3, 2.23], [-2.23, .3, 2.23], [0, -.5, 3.15]] });
  V.begin(); floor();
  const gold = '#f0b548';
  V.put('bowl', [{ mesh: V.mesh('bowl', () => G3.lathe([[2.75, -.9], [3.1, -.3], [3.15, .3], [3.02, .48], [2.86, .42], [2.6, .16], [2.34, .1]], 72)), tex: wood(), gloss: .6 }, { mesh: V.mesh('track', () => G3.lathe([[2.62, .175], [2.34, .1], [2.3, -.1]], 72)), color: '#4a2130', gloss: .5 }], {});
  V.put('lip', [{ mesh: V.mesh('lip', () => G3.sweep(circle(3.02, 72), .07, 10)), color: gold, gloss: .86, metal: 1 }], { y: .48 });
  V.put('rotor', [{ mesh: V.mesh('ring', () => G3.lathe([[2.3, .06], [1.2, .16]], 74, 2.45)), tex: wheelTex(), gloss: .3 },
    { mesh: V.mesh('cone', () => G3.lathe([[1.2, .16], [1.12, .26], [.5, .46], [.2, .52], [0, .53]], 48)), color: '#a63b3a', gloss: .7 },
    { mesh: V.mesh('hub', () => G3.lathe([[.3, .5], [.14, .66], [.09, .95], [.16, 1.05], [0, 1.14]], 24)), color: gold, gloss: .86, metal: 1 }], { ry: -wh.turn });
  for (let i = 0; i < 37; i++) { const a = (i + .5) * STEP; V.put('fret' + i, slab('fret', .035, .55, .09, .012, { color: gold, gloss: .86, metal: 1 }), { x: Math.sin(a) * 1.5, y: .09, z: -Math.cos(a) * 1.5, ry: -a }, { parent: 'rotor' }); }
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4; V.put('arm' + i, slab('arm', .09, .75, .07, .03, { color: gold, gloss: .86, metal: 1 }), { x: Math.sin(a) * .48, y: .8, z: -Math.cos(a) * .48, ry: -a }, { parent: 'rotor' });
    V.put('knob' + i, [{ mesh: V.mesh('knob', () => G3.sphere(.11)), color: gold, gloss: .86, metal: 1 }], { x: Math.sin(a) * .88, y: .84, z: -Math.cos(a) * .88 }, { parent: 'rotor' }); }
  V.put('ball', [{ mesh: V.mesh('ball', () => G3.sphere(.115)), color: '#ffffff', gloss: 1 }], ballPose());
  V.end();
}
const ballPose = (hop = 0) => { const r = 1.5 + wh.out * 1.02, y = .27 + wh.out * .08 + hop; return { x: Math.sin(wh.ball) * r, y, z: -Math.cos(wh.ball) * r }; };
function roll(number, ms) {
  const i = E.WHEEL.indexOf(number), a0 = wh.turn % TAU, a1 = a0 + 2 * TAU + Math.random() * TAU, b0 = wh.ball % TAU;
  let b1 = a1 + i * STEP; while (b1 > b0 - 5 * TAU) b1 -= TAU;
  const t0 = performance.now(), T = V.calm ? 1 : ms;
  V.tick((now) => {
    const rotor = V.node('rotor'), ball = V.node('ball'); if (!rotor || !ball) return false;
    const k = Math.min(1, (now - t0) / T), e = 1 - (1 - k) ** 3;
    wh.turn = a0 + (a1 - a0) * e; wh.ball = b0 + (b1 - b0) * e;
    const d = Math.max(0, Math.min(1, (k - .55) / .3)); wh.out = 1 - d * d;
    const hop = d > 0 && k < .95 ? Math.abs(Math.sin((k - .55) * 34)) * .34 * (1 - Math.min(1, (k - .55) / .4)) : 0;
    rotor.pose.ry = rotor.to.ry = -wh.turn; Object.assign(ball.pose, ballPose(hop)); Object.assign(ball.to, ballPose(hop));
    return k < 1;
  });
  wh.out = 1;
}
function rest(number) { if (number === null || number === undefined) return; wh.ball = wh.turn + E.WHEEL.indexOf(number) * STEP; wh.out = 0; }

// ---------- slots ----------
const D = TAU / 24, RAD = 1.05 / D, art = {}, reels = { a: [0, 0, 0, 0, 0], lines: [] };
let onArt = () => {};
const loaded = Promise.all([...document.querySelectorAll('symbol[id^=s]')].map((s) => new Promise((ok) => {
  const img = new Image(); img.onload = () => { art[s.id.slice(1)] = img; ok(); }; img.onerror = ok;
  img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100">${s.innerHTML.replace(/<text[^]*?<\/text>/g, '')}</svg>`);
}))).then(() => { V.retexture('strip'); onArt(); });
const stripTex = (i) => tex('strip' + i, 170, 170 * 24, (x, w) => {
  [...E.STRIPS[i]].forEach((s, j) => { const y = j * 170; const g = x.createLinearGradient(0, y, w, y); g.addColorStop(0, '#e8dfcb'); g.addColorStop(.3, '#fffaf0'); g.addColorStop(.7, '#fffaf0'); g.addColorStop(1, '#e8dfcb'); x.fillStyle = g; x.fillRect(0, y, w, 170);
    if (art[s]) x.drawImage(art[s], 11, y + 11, 148, 148); if (s === 'W') { x.fillStyle = '#7d2417'; x.font = `700 38px ${SIGN}`; x.textAlign = 'center'; x.fillText('Wild', 85, y + 98); } });
});
const reelMesh = () => V.mesh('reel', () => { const n = 96, v = [], ix = [];
  for (let k = 0; k <= n; k++) { const t = k / n, phi = -(t * 24 - .5) * D, s = Math.sin(phi), c = Math.cos(phi); for (const u of [0, 1]) v.push(u - .5, RAD * s, RAD * c, 0, s, c, u, t); }
  for (let k = 0; k < n; k++) { const a = k * 2; ix.push(a, a + 2, a + 3, a, a + 3, a + 1); } return { v, ix }; });
const stopFor = (i, col) => { const s = E.STRIPS[i]; for (let k = 0; k < 24; k++) if (col.every((c, r) => s[(k + r) % 24] === c)) return k; return 0; };
const angle = (stop) => -(stop + 1) * D;
function slots(grid) {
  V.camera({ pitch: .06, fov: .42, at: [0, 0, RAD], ext: 8, pts: [[-4.4, 3.95, RAD], [4.4, 3.95, RAD], [-4.4, -2.75, RAD + .6], [4.4, -2.75, RAD + .6]] });
  V.begin();
  const red = '#4a24c0', dk = '#3a1a22', gold = '#f0b548';
  V.put('stand', [{ mesh: V.mesh('stand', () => B.join([B.box(7.6, 3.4, 2.6, .12), { y: -6.05, z: -.1 }])), tex: marble(), gloss: .6 }, { mesh: V.mesh('standg', () => B.join([B.box(7.9, .16, 2.9, .05), { y: -2.78, z: -.1 }])), ...GOLD }], { z: RAD - 1 });
  V.put('temple', [{ mesh: V.mesh('ped', () => B.join([B.plate([[-3.55, 0], [3.55, 0], [0, 1.25]], .55), { y: 2.42 }])), color: '#2c1590', gloss: .7 }, { mesh: V.mesh('pedg', () => B.join([B.tube([[-3.6, 2.42, .3], [3.6, 2.42, .3], [0, 3.72, .3]], .085, true, 10), {}], [B.star(.42, .2, 12, .1), { y: 2.9, z: .34 }], [B.ball(.17, 24, 14), { y: 2.9, z: .38 }], ...[-1, 0, 1].map((q) => [B.ball(.15, 18, 12), { x: q * 3.6, y: q ? 2.5 : 3.8, z: .2 }]))), ...GOLD }, { mesh: V.mesh('pcol', () => B.join(...[-1, 1].map((q) => [B.smooth(B.bend(B.lathe([[.3, 0], [.27, 4.1]], 60), (a, b, c) => { const k = 1 - .09 * Math.abs(Math.sin(Math.atan2(c, a) * 7)); return [a * k, b, c * k]; })), { x: q * 3.42, y: -2.1, z: .1 }]))), tex: marble(), gloss: .5 }, { mesh: V.mesh('pcap', () => B.join(...[-1, 1].flatMap((q) => [[B.box(.78, .2, .78, .04), { x: q * 3.42, y: 2.05, z: .1 }], [B.box(.78, .22, .78, .04), { x: q * 3.42, y: -2.3, z: .1 }]]))), ...GOLD }], { z: RAD - .1 });
  for (let i = 0; i < 5; i++) { if (grid && !reels.busy) reels.a[i] = angle(stopFor(i, grid[i])); V.put('reel' + i, [{ mesh: reelMesh(), tex: stripTex(i), gloss: .12, noShadow: true, clip: 1.75 }], { x: (i - 2) * 1.07, rx: reels.a[i] }, { ms: 1 }); V.node('reel' + i).pose.rx = reels.a[i]; }
  const z = RAD + .08;
  const bar = (key, w, h, x, y, color, depth = .5, gl = .5) => V.put(key, slab(key.replace(/\d+$/, ''), w, depth, h, .12, { color, gloss: gl }), { x, y: y - h / 2, z: z - .1 });
  bar('top', 6.3, .72, 0, 2.0, red); bar('bot', 6.3, .72, 0, -2.0, red); bar('sidel', .4, 3.3, -2.92, 0, red); bar('sider', .4, 3.3, 2.92, 0, red);
  bar('sill', 7.7, .22, 0, -2.45, gold, .9, .8);
  for (let i = 0; i < 4; i++) bar('sep' + i, .05, 3.3, (i - 1.5) * 1.07, 0, gold, .12, .9);
  let b = 0; const bulb = (x, y) => { const k = b++; V.put('bulb' + k, [{ mesh: V.mesh('bulb', () => G3.sphere(.085, 10, 8)), color: '#ffe9a8', glow: () => reels.party ? (Math.floor(performance.now() / 140 + k) % 2 ? 1 : .1) : .75, noShadow: true }], { x, y, z: z + .2 }); };
  for (let i = 0; i <= 14; i++) { bulb(-3 + i * 6 / 14, 2.0); bulb(-3 + i * 6 / 14, -2.0); } for (let i = 1; i < 8; i++) { bulb(-2.92, -1.65 + i * .41); bulb(2.92, -1.65 + i * .41); }
  V.put('stem', slab('stem', .14, .14, 1.9, .06, { color: '#cfd8da', gloss: 1 }), { x: 3.98, y: -.9, z: z + .1 });
  V.put('grip', [{ mesh: V.mesh('grip', () => G3.sphere(.27)), color: '#d23a2e', gloss: 1 }], { x: 3.98, y: reels.busy ? -.2 : 1.12, z: z + .1 }, { ms: 250 });
  reels.lines.forEach((l, q) => { for (let i = 0; i < l.n - 1; i++) { const p = (k) => [(k - 2) * 1.07, (1 - E.LINES[l.line][k]) * 1.04], [x0, y0] = p(i), [x1, y1] = p(i + 1);
    V.put(`win${q}_${i}`, slab('wl' + Math.abs(y1 - y0).toFixed(2), Math.hypot(x1 - x0, y1 - y0), .07, .07, .03, { color: '#ff3b4e', glow: 1.2 }), { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: z + .25, rz: Math.atan2(y1 - y0, x1 - x0) }, { ms: 1 }); } });
  V.end();
}
function reelSpin() {
  reels.busy = true; reels.lines = []; reels.party = false; V.drop('win'); reels.land = null;
  let last = performance.now();
  V.tick((now) => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; let moving = false;
    for (let i = 0; i < 5; i++) {
      const n = V.node('reel' + i); if (!n) return void (reels.busy = false) || false;
      const L = reels.land?.[i];
      if (!L) { reels.a[i] += dt * 14; moving = true; }
      else { const k = Math.max(0, Math.min(1, (now - L.t0) / L.ms)); if (k < 1) moving = true; const e = 1 - (1 - k) ** 2; reels.a[i] = L.from + (L.to - L.from) * e + Math.sin(k * Math.PI) * .03; if (k >= 1 && !L.done) { L.done = true; L.hit(); } }
      n.pose.rx = n.to.rx = reels.a[i];
    }
    if (!moving) reels.busy = false; return moving;
  });
}
function reelLand(grid, hit) { // returns how long until the last reel stops
  const now = performance.now(); let end = 0;
  reels.land = grid.map((col, i) => { const ms = V.calm ? 1 : 800 + i * 280, from = reels.a[i]; let to = angle(stopFor(i, col));
    const speed = 14, need = from + speed * ms / 1000 / 2; to += Math.ceil((need - to) / TAU) * TAU; end = Math.max(end, ms); return { from, to, t0: now, ms, hit }; });
  return end;
}
function reelWins(wins, party, grid) { reels.busy = false; reels.lines = wins; reels.party = party; slots(grid); if (party) { const t0 = performance.now(); V.tick((now) => { if (now - t0 > 3500) reels.party = false; return reels.party; }); } }
function reelStop() { reels.busy = false; reels.land = null; }

// ---------- craps ----------
const dieMesh = () => V.mesh('die3', () => {
  const h = .25, r = .065, N = 10, v = [], ix = [], clamp = (a) => Math.max(r - h, Math.min(h - r, a));
  // value, outward axis, then the two axes the face is drawn along
  [[1, [0, 1, 0], [1, 0, 0], [0, 0, 1]], [6, [0, -1, 0], [1, 0, 0], [0, 0, -1]], [2, [0, 0, 1], [1, 0, 0], [0, -1, 0]], [5, [0, 0, -1], [-1, 0, 0], [0, -1, 0]], [3, [1, 0, 0], [0, 0, -1], [0, -1, 0]], [4, [-1, 0, 0], [0, 0, 1], [0, -1, 0]]].forEach(([val, n, a, b]) => {
    const base = v.length / 8;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const s = (i / N * 2 - 1) * h, t = (j / N * 2 - 1) * h, p = [0, 1, 2].map((k) => n[k] * h + a[k] * s + b[k] * t), q = p.map(clamp), d = p.map((c, k) => c - q[k]), L = Math.hypot(...d) || 1;
      v.push(q[0] + d[0] / L * r, q[1] + d[1] / L * r, q[2] + d[2] / L * r, d[0] / L, d[1] / L, d[2] / L, (val - 1 + i / N) / 6, j / N);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = base + j * (N + 1) + i; ix.push(o, o + 1, o + N + 2, o, o + N + 2, o + N + 1); }
  });
  return { v, ix };
});
const PIPS = [[[2, 2]], [[1, 1], [3, 3]], [[1, 1], [2, 2], [3, 3]], [[1, 1], [3, 1], [1, 3], [3, 3]], [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]]];
const dieTex = () => tex('dice', 768, 128, (x) => { x.fillStyle = '#d23a2e'; x.fillRect(0, 0, 768, 128); x.fillStyle = '#fffaf0'; PIPS.forEach((f, i) => f.forEach(([a, b]) => { x.beginPath(); x.arc(i * 128 + a * 32, b * 32, i ? 12 : 17, 0, TAU); x.fill(); })); });
const UP = [[0, 0], [-Math.PI / 2, 0], [0, Math.PI / 2], [0, -Math.PI / 2], [Math.PI / 2, 0], [Math.PI, 0]]; // [rx, rz] that turns each value to the top
const rest3 = (k, v) => ({ x: k ? .55 : -.4, y: .25, z: k ? .22 : .45, rx: UP[v - 1][0], ry: k ? -.45 : .3, rz: UP[v - 1][1] });
const dieParts = () => [{ mesh: dieMesh(), tex: dieTex(), gloss: .7 }];
const NUM = [4, 5, 6, 8, 9, 10], nx = (n) => -2.25 + NUM.indexOf(n) * .9;
function spotAt(k) { // where chips for each bet sit on the felt
  const n = +k.replace(/^\D+/, ''), fixed = { pass: [-1.5, 1.5], po: [-.95, 1.72], dp: [-1.5, .95], dpo: [-.9, .95], come: [.1, -.32], dc: [-3.35, -.35], field: [1.3, .36], any7: [3.3, -1.35], yo: [3.3, -.9], craps: [3.3, -.45], h4: [3.05, 0], h6: [3.55, 0], h8: [3.05, .45], h10: [3.55, .45] };
  if (fixed[k]) return fixed[k];
  const what = k.replace(/\d+$/, '');
  return what === 'p' ? [nx(n), -.85] : [nx(n) + (what.endsWith('o') ? .2 : -.2), -1.32 + (what[0] === 'd' ? -.12 : 0)];
}
const crapsFelt = () => tex('crapsfelt', 1024, 560, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * .62); g.addColorStop(0, '#2c56d0'); g.addColorStop(1, '#101f62'); x.fillStyle = g; x.fillRect(0, 0, w, h); speckle(x, w, h, 18000, .05);
  const px = (a) => (a + 4.2) / 8.4 * w, pz = (b) => (b + 2.3) / 4.6 * h;
  x.strokeStyle = '#e8f6f4'; x.lineWidth = 3; x.textAlign = 'center'; x.textBaseline = 'middle';
  const box = (x0, z0, x1, z1, text, size = 26, color = '#e8f6f4') => { x.strokeRect(px(x0), pz(z0), px(x1) - px(x0), pz(z1) - pz(z0)); x.fillStyle = color; x.font = `700 ${size}px ${SIGN}`; x.fillText(text, px((x0 + x1) / 2), pz((z0 + z1) / 2), px(x1) - px(x0) - 8); };
  NUM.forEach((n) => box(nx(n) - .45, -1.55, nx(n) + .45, -.68, String(n), 46, '#ffc247'));
  box(-2.7, -.6, 2.7, -.04, 'Come', 40, '#ff9a86'); box(-3.75, -.75, -2.8, .1, 'Don’t come', 19);
  box(-2.7, .06, 2.7, .66, 'Field  2  3  4  9  10  11  12', 30, '#ffc247'); box(-2.7, .75, 2.7, 1.17, 'Don’t pass', 26); box(-3.1, 1.27, 3.1, 1.82, 'Pass line', 38);
  box(2.82, -1.6, 3.8, -.25, '', 20); x.font = `700 20px ${SIGN}`; x.fillText('Seven', px(3.0), pz(-1.35)); x.fillText('Yo 11', px(3.0), pz(-.9)); x.fillText('Craps', px(3.0), pz(-.45)); box(2.82, -.2, 3.8, .66, '', 20);
});
let throwing = false;
function craps(m) {
  V.camera({ pitch: .9, fov: .48, at: [0, 0, 0], ext: 6, pts: [[-4.25, .2, -2.35], [4.25, .2, -2.35], [-4.25, 0, 2.35], [4.25, 0, 2.35]] });
  V.begin();
  table('craps', G3.roundRect(8.4, 4.6, 1.3, 8), crapsFelt());
  for (const [k, v] of Object.entries(m.bets)) { const [x, z] = spotAt(k); stack('cb' + k, v, x, z, { x, y: .9, z: 1.9 }); }
  const on = m.point > 0;
  V.put('puck' + (on ? 'on' : 'off'), [{ mesh: V.mesh('puckf', () => G3.face(circle(.24, 28), .08, true)), tex: tex('puck' + on, 128, 128, (x) => { x.fillStyle = on ? '#fffaf0' : '#1b2b2d'; x.fillRect(0, 0, 128, 128); x.fillStyle = on ? '#16292b' : '#fffaf0'; x.font = `700 52px ${SIGN}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(on ? 'On' : 'Off', 64, 68); }), gloss: .3 },
    { mesh: V.mesh('puckw', () => G3.lathe([[.24, 0], [.24, .08]], 28)), color: on ? '#fffaf0' : '#1b2b2d' }], on ? { x: nx(m.point), z: -1.72 } : { x: -3.4, z: -1.2 });
  const busy = throwing && V.has('d0') && m.phase === 'roll';
  [0, 1].forEach((k) => V.put('d' + k, dieParts(), busy ? V.node('d' + k).to : rest3(k, m.dice[k]), { ms: 1 }));
  V.end();
}
function throwDice(dice, ms, hit) { // across the table, off the far wall, and back to rest showing the server's numbers
  const t0 = performance.now(), T = V.calm ? 1 : ms; throwing = true;
  const spin = [0, 1].map((k) => [(2 + k) * TAU, (1 + Math.random()) * Math.PI * (k ? -1 : 1), (1 + k) * TAU]); let bounced = false;
  V.tick((now) => {
    const k = Math.min(1, (now - t0) / T);
    for (const i of [0, 1]) {
      const n = V.node('d' + i); if (!n) return (throwing = false);
      const end = rest3(i, dice[i]), wallX = -3.3 + i * .3, startX = 3.3, startZ = 1.3 - i * .6, out = k < .5, u = out ? k / .5 : 1 - (1 - (k - .5) / .5) ** 2.4;
      const x = out ? startX + (wallX - startX) * u : wallX + (end.x - wallX) * u, z = out ? startZ + (-.9 + i * .5 - startZ) * u : -.9 + i * .5 + (end.z + .9 - i * .5) * u;
      const hop = out ? Math.abs(Math.sin(u * Math.PI * 1.5)) * (1.1 - u * .5) + (1 - u) * .5 : Math.abs(Math.sin(u * Math.PI * 2.5)) * .6 * (1 - u) ** 1.5;
      const left = (1 - k) ** 2;
      Object.assign(n.pose, { x, y: .25 + hop, z, rx: end.rx + spin[i][0] * left, ry: end.ry + spin[i][1] * left, rz: end.rz + spin[i][2] * left, s: 1 }); Object.assign(n.to, n.pose);
    }
    if (!bounced && k >= .5) { bounced = true; hit?.(); }
    if (k >= 1) throwing = false;
    return k < 1;
  });
}

// ---------- lobby ----------
function lobby() {
  V.camera({ pitch: .62, fov: .55, at: [0, 0, 0], ext: 6, pts: [[-3.2, 0, 0], [3.2, 0, 0], [0, 1.4, -1.6], [0, 0, 2.1]] });
  V.begin(); floor();
  const out = circle(3.6, 56).map(([x, z]) => [x * 1.1, z * .72]);
  table('lob', out, felt('felt-lobby', () => {}));
  ['AS', 'KH', 'QS', 'JD'].forEach((c, i) => card('hero' + i, c, { x: -.75 + i * .5, y: .03 + i * .03, z: .5 + Math.abs(i - 1.5) * .12, ry: (1.5 - i) * .2 }, 1.45, { from: false }));
  [[-2.4, .1, 650], [-1.85, -.6, 1500], [2.2, -.35, 2600], [2.5, .55, 330], [1.6, -1.05, 900]].forEach(([x, z, v], i) => stack('lob' + i, v, x, z, { x, y: 0, z }));
  V.put('die1', slab('die', .55, .55, .55, .09, { color: '#fffaf0', top: pips(5), gloss: .5 }), { x: -1.6, z: 1.25, ry: .5 });
  V.put('die2', slab('die', .55, .55, .55, .09, { color: '#fffaf0', top: pips(3), gloss: .5 }), { x: 1.75, z: 1.15, ry: -.35 });
  V.end();
}
const pips = (n) => tex('pips' + n, 128, 128, (x) => { x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#d23a2e'; for (const [a, b] of { 3: [[32, 32], [64, 64], [96, 96]], 5: [[32, 32], [96, 32], [64, 64], [32, 96], [96, 96]] }[n]) { x.beginPath(); x.arc(a, b, 12, 0, TAU); x.fill(); } });

Promise.all(['Hall Godz', 'Hall Arcade'].map((f) => document.fonts.load(`700 40px "${f}"`))).catch(() => {}).then(() => { for (const p of ['chip', 'card', 'felt', 'wheelface', 'strip', 'crapsfelt', 'puck']) V.retexture(p); onArt(); });
const look = (game) => V.style({ room: 'casino', turn: game === 'slots' ? -1.2 : 0, lod: game === 'slots' ? 1.6 : 2.4, back: game === 'slots' ? .7 : .8, envA: '#7a3cff', envB: '#ffb45a', amb: '#5c5668', bloom: .7, expo: 1.06, vig: .8, lo: [.18, .04, .22], hi: [.28, .16, 0], aoR: .6, aoK: 1.2 });
return { look, craps, throwDice, blackjack, holdem, wheel, roll, rest, slots, reelSpin, reelLand, reelWins, reelStop, lobby, loaded, repaint: (f) => { onArt = f; } };
};
