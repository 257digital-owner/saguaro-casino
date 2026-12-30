/* The hall you walk around in: Ben's Arcade: twenty-one machines. Three are the house's own games, eighteen are for games people send in.
   Still objects are merged into a few big batches and lit once at start-up (with shadows), so phones only draw them.
   Glossy things reflect the finished room, and the floor mirrors it live. */
window.World = function (V, E, hooks) {
'use strict';
const B = window.Build, G = window.GL3, gl = V.gl, { PAL, ARC, GOD, TAU } = B, PI = Math.PI;
const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2), hexes = new Map(), col = (h) => { let c = hexes.get(h); if (!c) hexes.set(h, c = lin(h)); return c; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HX = 12, Z0 = -20, Z1 = 16, HY = 6.6, EDGE = 3.6;

// ---------- the builder ----------
const SIZE = 18, batches = {}, lights = [], solids = [], stations = [], movers = [];
let grp = G.model({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 }), base = grp;
const M4 = (p) => p.length === 16 ? p : G.model({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, ...p }), tp = (m, x, y, z, w = 1) => [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k] * w);
/* mat: c colour, e own light, g gloss, m metal, a blinking, t texture batch, uv its cell, sh gets sharp shadows */
function add(g, p, mat = {}) {
  const b = batches[mat.t || 'plain'] ||= { v: [], ix: [], sh: [] }, m = p ? G.mul(grp, M4(p)) : grp, at = b.v.length / SIZE, c = mat.c ? col(mat.c) : [1, 1, 1], q = mat.uv || [0, 0, 1, 1];
  for (let i = 0; i < g.v.length; i += 8) { const P = tp(m, g.v[i], g.v[i + 1], g.v[i + 2]), N = G.norm(tp(m, g.v[i + 3], g.v[i + 4], g.v[i + 5], 0));
    b.v.push(...P, ...N, q[0] + (q[2] - q[0]) * g.v[i + 6], q[1] + (q[3] - q[1]) * g.v[i + 7], ...c, 0, 0, 0, mat.e || 0, mat.g ?? .2, mat.m || 0, mat.a || 0); b.sh.push(mat.sh ? 1 : 0); }
  for (const k of g.ix) b.ix.push(at + k);
}
const place = (p, f) => { const was = grp; grp = G.mul(was, M4(p)); f(); grp = was; };
const lamp = (x, y, z, c, i, r, sh = true) => { const p = tp(grp, x, y, z); lights.push({ p, c: col(c).map((v) => v * i), r, sh }); };
function solid(x0, z0, x1, z1, h, walk = true) { const a = tp(grp, x0, 0, z0), b = tp(grp, x1, 0, z1); solids.push({ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), h, walk }); }
function station(kind, game, dist, focus, o = {}) { const s = tp(grp, o.dx || 0, 0, dist), f = tp(grp, ...focus), d = tp(grp, 0, 0, -1, 0); stations.push({ kind, game, x: s[0], z: s[2], r: Math.atan2(d[0], d[2]), at: f, reach: o.reach || 1.15 }); }
const gold = { c: PAL.gold, g: .72, m: 1 }, chrome = { c: '#c9cede', g: .86, m: 1 }, black = { c: '#0e0c18', g: .55 }, glow = (c, e = 2.2, a = 0) => ({ c, e, g: .2, a });

// ---------- artwork ----------
const cells = {}, sheet = (name, w, h) => { let x = 0, y = 0, row = 0; const list = [];
  return { name, w, h, list, cell(id, cw, ch, draw) { if (x + cw > w) { x = 0; y += row; row = 0; } if (y + ch > h) console.error('sheet full at ' + id); list.push([x, y, cw, ch, draw]); cells[id] = [(x + 1) / w, (y + 1) / h, (x + cw - 1) / w, (y + ch - 1) / h]; x += cw; row = Math.max(row, ch); },
    paint() { return B.cv(w, h, (c) => { for (const [a, b, cw, ch, draw] of list) { c.save(); c.translate(a, b); c.beginPath(); c.rect(0, 0, cw, ch); c.clip(); draw(c, cw, ch); c.restore(); } }); } }; };
const signs = sheet('signs', 2048, 2048);
const COUNT = E.MACHINES, HUES = [[PAL.sun, PAL.orange], [PAL.red, PAL.sun], [PAL.pink, PAL.violet], [PAL.cyan, PAL.violet], [PAL.lime, PAL.cyan], [PAL.orange, PAL.pink], [PAL.violet, PAL.cyan]], hue = (k) => HUES[k < E.OWN.length ? k : 2 + (k - E.OWN.length) % 5];
let games = E.lineup([]);
const art = {}; // the house games' own pictures, shown on their screens and posters
for (const g of E.OWN) { const im = new Image(); im.onload = () => { art[g.url] = im; }; im.src = g.art; }
const panel = (x, w, h, c = '#0a0618') => { x.fillStyle = c; x.fillRect(0, 0, w, h); };
signs.cell('big1', 1024, 280, (x, w, h) => { panel(x, w, h); B.neon(x, 'Ben’s Arcade', w / 2, h / 2 + 8, 134, PAL.pink, ARC, w - 90); });
signs.cell('big2', 1024, 280, (x, w, h) => { panel(x, w, h); B.neon(x, 'Bring your game', w / 2, h / 2 + 8, 104, PAL.cyan, ARC, w - 90); });
signs.cell('prizes', 1024, 200, (x, w, h) => { panel(x, w, h); B.neon(x, 'Wardrobe', w / 2, h / 2 + 6, 128, PAL.sun, ARC, w - 60); });
signs.cell('free', 512, 192, (x, w, h) => { panel(x, w, h); B.neon(x, 'Free play', w / 2, h / 2 + 4, 74, PAL.cyan, ARC, w - 40); });
signs.cell('vend', 256, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1fd2ff'); g.addColorStop(1, '#7a2bff'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#0a0a18'; x.fillRect(16, 60, 172, 400); for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) { x.fillStyle = ['#ff2e93', '#ffd23f', '#25e6ff', '#b6ff3a', '#ff5a36'][(r + c * 2) % 5]; x.fillRect(26 + c * 32, 74 + r * 64, 24, 44); x.fillStyle = '#ffffffb0'; x.fillRect(29 + c * 32, 76 + r * 64, 4, 40); } x.fillStyle = '#fff'; x.fillRect(198, 150, 42, 30); x.fillStyle = '#0a0a18'; for (let i = 0; i < 9; i++) x.fillRect(200 + i % 3 * 14, 196 + (i / 3 | 0) * 16, 10, 11); x.font = `700 40px ${ARC}`; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText('Fizz', w / 2, 44); });
signs.cell('coin', 256, 192, (x, w, h) => { x.fillStyle = '#14101f'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3a3550'; x.lineWidth = 5; for (const a of [30, 138]) { x.strokeRect(a, 26, 88, 140); x.fillStyle = '#05040a'; x.fillRect(a + 38, 50, 12, 44); x.fillStyle = PAL.red; x.fillRect(a + 24, 112, 40, 26); } });
for (let k = 0; k < COUNT; k++) signs.cell('mq_' + k, 512, 150, (x, w, h) => { const [a, b] = hue(k), g = games[k], name = g ? g.title : 'Your game', q = x.createLinearGradient(0, 0, w, h); q.addColorStop(0, a); q.addColorStop(1, b); panel(x, w, h, '#0d0820'); x.fillStyle = q; x.globalAlpha = g ? .85 : .4; for (let i = -2; i < 9; i++) { x.beginPath(); x.moveTo(i * 70, h); x.lineTo(i * 70 + 60, 0); x.lineTo(i * 70 + 88, 0); x.lineTo(i * 70 + 28, h); x.fill(); } x.globalAlpha = 1; x.font = `700 70px ${ARC}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 18; x.strokeStyle = '#0d0820'; x.strokeText(name, w / 2, h / 2 + 5, w - 44); x.fillStyle = '#fff'; x.fillText(name, w / 2, h / 2 + 5, w - 44); });
const floors = {
  tile: () => B.cv(1024, 1024, (x, w) => { x.fillStyle = '#1b1730'; x.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#15122a' : '#262042'; x.fillRect(i * 256 + 2, j * 256 + 2, 252, 252); } x.globalAlpha = .16; x.strokeStyle = '#cfc6ff'; for (let i = 0; i < 60; i++) { let a = Math.random() * w, b = Math.random() * w; x.lineWidth = .6 + Math.random() * 1.6; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 6; k++) x.lineTo(a += Math.random() * 60 - 20, b += Math.random() * 70 - 30); x.stroke(); } x.globalAlpha = 1; x.fillStyle = '#f0b548'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.save(); x.translate(i * 256, j * 256); x.rotate(PI / 4); x.fillRect(-16, -16, 32, 32); x.restore(); } }),
  arcade: () => B.cv(1024, 1024, (x, w) => { x.fillStyle = '#0c0822'; x.fillRect(0, 0, w, w); const c = [PAL.pink, PAL.cyan, PAL.lime, PAL.violet, PAL.sun]; let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647; x.lineCap = 'round'; for (let i = 0; i < 74; i++) { const a = R() * w, b = R() * w, k = i % 4; for (const [ox, oy] of [[0, 0], [w, 0], [0, w], [-w, 0], [0, -w]]) { x.save(); x.translate(a + ox, b + oy); x.rotate(i * 1.7); x.fillStyle = x.strokeStyle = c[i % 5]; x.lineWidth = 9; x.beginPath(); if (k === 0) { x.moveTo(0, -30); x.lineTo(28, 22); x.lineTo(-28, 22); x.closePath(); x.stroke(); } else if (k === 1) { x.arc(0, 0, 21, 0, TAU); x.stroke(); } else if (k === 2) { x.moveTo(-46, 0); x.lineTo(-23, -18); x.lineTo(0, 0); x.lineTo(23, -18); x.lineTo(46, 0); x.stroke(); } else { x.arc(0, 0, 9, 0, TAU); x.fill(); } x.restore(); } } B.speck(x, w, w, 16000, .1); }),
  panel: () => B.cv(512, 512, (x, w) => { x.fillStyle = '#7d74c8'; x.fillRect(0, 0, w, w); const H = 64, W = H * Math.sqrt(3) / 2; for (let r = -1; r < 10; r++) for (let c = -1; c < 10; c++) { const X = c * 512 / 9 * 1 + (r % 2 ? 28.4 : 0), Y = r * 51.2; x.fillStyle = ['#6a61b4', '#7a70c6', '#5f56a6', '#857bd0'][(r * 5 + c * 3 + 40) % 4]; x.beginPath(); for (let k = 0; k < 6; k++) x.lineTo(X + Math.sin(k * PI / 3) * 31, Y + Math.cos(k * PI / 3) * 32); x.fill(); x.strokeStyle = '#3a3275'; x.lineWidth = 3; x.stroke(); } }),
  marble: () => B.cv(512, 512, (x, w) => { x.fillStyle = '#efe8da'; x.fillRect(0, 0, w, w); for (let i = 0; i < 46; i++) { let a = Math.random() * w, b = Math.random() * w; x.strokeStyle = i % 3 ? '#b9a98c' : '#d9b56a'; x.globalAlpha = .1 + Math.random() * .24; x.lineWidth = 1 + Math.random() * 4; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 7; k++) x.lineTo(a += Math.random() * 70 - 20, b += Math.random() * 70 - 25); x.stroke(); } }),
  wood: () => B.cv(512, 128, (x, w, h) => { x.fillStyle = '#5a2a1a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.strokeStyle = i % 2 ? '#3b170dcc' : '#87492caa'; x.lineWidth = 1 + Math.random() * 3; const y = Math.random() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(170, y + 9, 340, y - 9, w, y); x.stroke(); } })
};

B.carpet = floors.arcade;
// ---------- machines ----------
const COLS = 5, ROWS = Math.ceil(COUNT / COLS), scr = (k) => { const i = k % COLS, j = k / COLS | 0; return [i / COLS + .001, j / ROWS + .001, (i + 1) / COLS - .001, (j + 1) / ROWS - .001]; };
const strip = (a, b, w, mat) => add(B.quad([-w / 2, a[1], a[0]], [w / 2, a[1], a[0]], [w / 2, b[1], b[0]], [-w / 2, b[1], b[0]]), null, mat); // [z,y] to [z,y]
function sides(polys, w, uvOf, mat) { // art panels; every piece shares one picture
  for (const s of [-1, 1]) for (const P of polys) { const g = B.poly(P.map(([z, y]) => [s * w / 2, y, z]), [s, 0, 0]); for (let i = 0; i < g.v.length; i += 8) { const [u, v] = uvOf(g.v[i + 2], g.v[i + 1]); g.v[i + 6] = s > 0 ? 1 - u : u; g.v[i + 7] = v; } add(g, null, mat); }
}
function cabinet(k) {
  const [a, b] = hue(k), w = .86, body = { c: k < 2 ? '#3a1a63' : '#1d1548', g: .65 };
  sides([[[-.42, 0], [.3, 0], [.3, .8], [.46, .9], [.46, 1.0], [.12, 1.1], [-.42, 1.1]], [[-.42, 1.1], [.12, 1.1], [-.04, 1.6], [-.42, 1.6]], [[-.42, 1.6], [-.04, 1.6], [.27, 1.66], [.3, 1.95], [-.42, 1.95]]], w, () => [0, 0], body);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(B.box(.012, .07, .62 - i * .1, .004), { x: s * (w / 2 + .006), y: .35 + i * .17, z: -.1 - i * .03 }, glow(i % 2 ? b : a, .9));
  strip([.3, .08], [.3, .8], w, { t: 'signs', uv: cells.coin, g: .4 }); strip([.3, 0], [.3, .08], w, black); strip([.3, .8], [.46, .9], w, black); strip([.46, .9], [.46, 1], w, black);
  strip([.46, 1], [.12, 1.1], w, { c: '#1a1433', g: .6 }); add(B.quad([-.38, 1.12, .1], [.38, 1.12, .1], [.38, 1.58, -.033], [-.38, 1.58, -.033]), null, { t: 'screens', uv: scr(k), e: 1.2, g: .75 });
  strip([.12, 1.1], [-.045, 1.6], w, black); strip([-.04, 1.6], [.27, 1.66], w, { c: '#1a1433', g: .3 }); strip([.27, 1.66], [.3, 1.95], w, { t: 'signs', uv: cells['mq_' + k], e: 1.45, g: .5 }); strip([.3, 1.95], [-.42, 1.95], w, black); add(B.quad([w / 2, 0, -.42], [-w / 2, 0, -.42], [-w / 2, 1.95, -.42], [w / 2, 1.95, -.42]), null, black);
  const edge = [[.31, .02], [.31, .795], [.47, .895], [.47, 1.0], [.13, 1.105], [-.03, 1.6], [.28, 1.655], [.31, 1.96], [-.42, 1.96]]; for (const s of [-1, 1]) add(B.tube(edge.map(([z, y]) => [s * w / 2, y, z]), .013, false, 6), null, glow(s < 0 ? a : b, 1.9));
  add(B.cyl(.012, .1, 8), { x: -.22, y: 1.04, z: .3 }, chrome); add(B.ball(.034, 14, 10), { x: -.22, y: 1.15, z: .3 }, { c: a, g: .85 }); for (let i = 0; i < 6; i++) add(B.cyl(.022, .022, 12), { x: .05 + i % 3 * .09, y: 1.035 + (i / 3 | 0) * .021, z: .36 - (i / 3 | 0) * .085, rx: .28 }, glow([a, b, PAL.sun][i % 3], 1.1));
  solid(-w / 2 - .02, -.44, w / 2 + .02, .48, 1.95); lamp(0, 1.4, 1, a, .9, 2.6, false); station('arcade', k, 1.0, [0, 1.35, 0]);
}
function pinball(k) { // legs, a sloped playfield under glass, and an upright backbox with the screen
  const [a, b] = hue(k), w = .72, body = { c: '#0f4a2c', g: .7 }, q = (p1, p2, p3, p4, mat) => add(B.quad(p1, p2, p3, p4), null, mat);
  for (const x of [-.31, .31]) for (const [z, h] of [[-.56, .84], [.6, .7]]) add(B.box(.05, h, .05, .01), { x, z }, chrome);
  const fy = .82, by = 1.0, fz = .68, bz = -.62, l = -w / 2, r = w / 2;
  q([l + .05, fy + .012, fz - .05], [r - .05, fy + .012, fz - .05], [r - .05, by + .012, bz + .05], [l + .05, by + .012, bz + .05], { t: 'screens', uv: scr(k), e: .6, g: .85 });
  q([l, fy, fz], [r, fy, fz], [r, by, bz], [l, by, bz], black);
  q([l, fy - .2, fz], [r, fy - .2, fz], [r, fy, fz], [l, fy, fz], body);
  for (const x of [l, r]) { q([x, fy - .2, fz], [x, by - .24, bz], [x, by, bz], [x, fy, fz], body); add(B.tube([[x, fy + .03, fz], [x, by + .03, bz]], .02, false, 6), null, glow(x < 0 ? a : b, 1.9)); add(B.ball(.03, 12, 9), { x: x * 1.06, y: fy - .08, z: fz - .12 }, glow('#ff3b4e', 1)); }
  add(B.tube([[l, fy + .04, fz], [r, fy + .04, fz]], .022, false, 8), null, chrome); add(B.ball(.035, 14, 10), { x: .24, y: fy - .1, z: fz + .05 }, { c: '#ff3b4e', g: .9 });
  add(B.box(w + .06, .8, .16, .03), { y: by - .04, z: bz - .08 }, black);
  q([l + .02, by + .24, bz + .012], [r - .02, by + .24, bz + .012], [r - .02, by + .68, bz + .012], [l + .02, by + .68, bz + .012], { t: 'signs', uv: cells['mq_' + k], e: 1.5, g: .6 });
  add(B.tube([[l, by + .22, bz + .02], [r, by + .22, bz + .02], [r, by + .71, bz + .02], [l, by + .71, bz + .02]], .016, true, 6), null, glow('#ffd23f', 2));
  solid(-w / 2 - .03, -.82, w / 2 + .03, .72, 1.1); lamp(0, 1.5, .7, a, .9, 2.6, false); station('arcade', k, 1.2, [0, 1.15, -.2]);
}
const staff = [];
// ---------- the building ----------
function hall() {
  const grid = (x0, x1, z0, z1, y, up, mat, s, uvs) => { const nu = Math.ceil((x1 - x0) / s), nv = Math.ceil((z1 - z0) / s), g = up ? B.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], nu, nv) : B.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], nu, nv); if (uvs) for (let i = 0; i < g.v.length; i += 8) { g.v[i + 6] = g.v[i] / uvs; g.v[i + 7] = g.v[i + 2] / uvs; } add(g, null, mat); };
  grid(-EDGE, EDGE, Z0, Z1, 0, true, { t: 'tile', g: .9, sh: 1 }, .45, 4); grid(-HX, -EDGE, Z0, Z1, 0, true, { t: 'arcade', g: .5, sh: 1, e: .05 }, .45, 5); grid(EDGE, HX, Z0, Z1, 0, true, { t: 'arcade', g: .5, sh: 1, e: .05 }, .45, 5);
  for (const s of [-1, 1]) add(B.box(.1, .03, Z1 - Z0, .01), { x: s * EDGE, z: (Z0 + Z1) / 2 }, glow(s < 0 ? PAL.cyan : PAL.pink, 2));
  grid(-HX, HX, Z0, Z1, HY, false, { c: '#0e0a26', g: .15 }, 1.4);
  const wall = (a, b, mat) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .8); const g = B.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], HY, b[1]], [a[0], HY, a[1]], n, 8), L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let i = 0; i < g.v.length; i += 8) { g.v[i + 6] *= L / 3.3; g.v[i + 7] *= 2; } add(g, null, mat); };
  const aw = { t: 'panel', c: '#4d477f', g: .5 };
  wall([-HX, Z0], [HX, Z0], aw); wall([-HX, Z1], [-HX, Z0], aw); wall([HX, Z0], [HX, Z1], aw); wall([HX, Z1], [-HX, Z1], aw);
  const run = (pts, c, r = .03, e = 2.4) => add(B.tube(pts, r, false, 6), null, glow(c, e)), I = .07;
  for (const s of [-1, 1]) { const x = s * (HX - .07); for (const [y, c] of [[3.3, s < 0 ? PAL.pink : PAL.cyan], [3.55, s < 0 ? PAL.cyan : PAL.pink]]) run([[s * 4, y, Z0 + .07], [x, y, Z0 + .07], [x, y, Z1 - .07], [s * 4, y, Z1 - .07]], c);
    for (let i = 0; i < 9; i++) { const z = Z0 + 2.2 + i * 4, hh = i % 2 ? 5.9 : 5.3, c = [PAL.violet, PAL.lime, PAL.orange][i % 3]; run([[x, 3.9, z - 1.4], [x, hh, z], [x, 3.9, z + 1.4]], c, .026); }
    run(Array.from({ length: 30 }, (_, k) => [s * 7.5 + Math.cos(k / 29 * TAU) * .85, 5 + Math.sin(k / 29 * TAU) * .85, Z0 + .07]), s < 0 ? PAL.cyan : PAL.sun, .03);
    add(B.box(.12, .12, Z1 - Z0 - 1, .02), { x: s * 8, y: 5.6, z: -2 }, { c: '#2b2740', g: .5, m: .6 }); for (let i = 0; i < 6; i++) { const z = -17 + i * 6, c = [PAL.pink, PAL.cyan, PAL.violet][(i + (s > 0 ? 1 : 0)) % 3]; add(B.cyl(.17, .34, 16, .11), { x: s * 8, y: 5.24, z }, black); add(B.cyl(.15, .02, 16), { x: s * 8, y: 5.225, z }, glow(c, 5)); add(B.lathe([[.15, 5.2], [1.5, .4]], 20), { x: s * 8, z }, { t: 'beam', c, e: .10 }); lamp(s * 8, 5.1, z, c, 9, 10); lamp(s * 8, 3.4, z + 2, '#9d8fff', 2, 8.5, false); }
  }
  for (const z of [-15, -8.5, -2, 4.5, 11]) { lamp(0, 6, z, '#cfc4ff', 7, 10); add(B.cyl(.34, .05, 28), { y: HY - .07, z }, glow('#efe9ff', 3)); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 10; j++) { const x = -10 + i * 3.7 + (j % 2) * 1.85 - .9, z = Z0 + 2.2 + j * 3.6; if (Math.abs(x) < 1.6 || Math.abs(x) > 10.4) continue; add(B.tube(Array.from({ length: 6 }, (_, k) => [x + Math.sin(k * PI / 3) * 1.55, HY - .1, z + Math.cos(k * PI / 3) * 1.55]), .028, true, 5), null, glow([PAL.violet, PAL.pink, PAL.cyan][(i + j) % 3], 1.5, .001 + ((i * 3 + j) % 8) / 8)); }
  // the sign over the middle of the hall
  place({ y: 3.15, z: -3.4 }, () => { add(B.box(6.3, 2.75, .3, .06), { y: -.08 }, black); add(B.quad([-3, 1.38, .16], [3, 1.38, .16], [3, 2.56, .16], [-3, 2.56, .16]), null, { t: 'signs', uv: cells.big1, e: 1.35 }); add(B.quad([-3, .05, .16], [3, .05, .16], [3, 1.28, .16], [-3, 1.28, .16]), null, { t: 'signs', uv: cells.big2, e: 1.5 }); add(B.quad([3, 0, -.16], [-3, 0, -.16], [-3, 1.28, -.16], [3, 1.28, -.16]), null, { t: 'signs', uv: cells.big2, e: 1.5 }); add(B.quad([3, 1.38, -.16], [-3, 1.38, -.16], [-3, 2.56, -.16], [3, 2.56, -.16]), null, { t: 'signs', uv: cells.big1, e: 1.35 });
    let k = 0; const N = 56; for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const q = i / N * 18.1, w = 6.3, h = 2.75, p = q < w ? [q - w / 2, 0] : q < w + h ? [w / 2, q - w] : q < 2 * w + h ? [w / 2 - (q - w - h), h] : [-w / 2, h - (q - 2 * w - h)]; add(B.ball(.045, 8, 6), { x: p[0] * .985, y: p[1] * .97 - .04, z: s * .17 }, glow('#ffdf9a', 3, .001 + (k++ % 8) / 8)); } for (const s of [-1, 1]) add(B.cyl(.03, .9, 8), { x: s * 2.4, y: 2.65 }, chrome); lamp(0, 1.3, 2, PAL.pink, 3, 7, false); lamp(1, .4, 2, '#ffc46a', 3, 7, false); });
  // prize counter at the far end
  place({ z: -16.6 }, () => { add(B.box(5.6, 1.0, .8, .04), {}, { c: '#2a1468', g: .6 }); add(B.box(5.8, .07, .95, .03), { y: 1 }, { t: 'marble', g: .8 }); for (let i = 0; i < 14; i++) add(B.box(.03, .85, .02), { x: -2.6 + i * .4, y: .08, z: .41 }, glow([PAL.pink, PAL.cyan, PAL.sun][i % 3], 1.5)); add(B.box(5.8, 3.4, .2, .03), { z: -3.1 }, { c: '#1c1145', g: .4 });
    add(B.quad([-2, 3.05, -2.96], [2, 3.05, -2.96], [2, 3.8, -2.96], [-2, 3.8, -2.96]), null, { t: 'signs', uv: cells.prizes, e: 1.7 }); const C = [PAL.pink, PAL.cyan, PAL.sun, PAL.lime, PAL.violet, PAL.orange]; let n = 0; for (let j = 0; j < 3; j++) { add(B.box(5.4, .05, .45, .01), { y: 1.05 + j * .65, z: -2.8 }, { c: '#ffffff', g: .6 }); add(B.tube([[-2.7, 1.04 + j * .65, -2.57], [2.7, 1.04 + j * .65, -2.57]], .012), null, glow(C[j], 1.8)); for (let i = 0; i < 9; i++) { const x = -2.4 + i * .6, y = 1.1 + j * .65, c = { c: C[(n++) % 6], g: .2, e: .1 }; if ((i + j) % 3 === 0) { add(B.cyl(.13, .02, 18), { x, y, z: -2.8 }, chrome); add(B.lathe([[.0, 0], [.07, 0], [.02, .08], [.02, .14], [.11, .22], [.12, .36], [0, .34]], 18), { x, y: y + .02, z: -2.8 }, gold); } else { add(B.ball(.13, 14, 9), { x, y: y + .13, z: -2.8 }, c); add(B.ball(.1, 12, 8), { x, y: y + .31, z: -2.77 }, c); for (const s of [-1, 1]) { add(B.ball(.042, 8, 6), { x: x + s * .075, y: y + .4, z: -2.78 }, c); add(B.ball(.015, 6, 5), { x: x + s * .035, y: y + .33, z: -2.675 }, black); } } } }
    lamp(0, 3.4, -1.3, '#ffffff', 5, 6, false); lamp(0, 3, 1.4, PAL.sun, 2.5, 5, false); solid(-2.9, -.45, 2.9, .45, 1.05); solid(-2.9, -3.3, 2.9, -2.5, 3.4); const p = tp(grp, 0, 0, -1.1); staff.push({ x: p[0], z: p[2], r: 0, look: [0, 2, 1, 6] }); station('wardrobe', -1, 1.25, [0, 1.6, -2.4], { reach: 2.6 }); });
  // the two house games stand in the middle, bigger than the rest
  [[0, -2.5, .35], [1, 2.5, -.35]].forEach(([k, x, ry]) => { place({ x, z: 2, ry, s: 1.35 }, () => cabinet(k)); add(B.tube(Array.from({ length: 48 }, (_, i) => [x + Math.cos(i / 48 * TAU) * 1.05, .006, 2 + Math.sin(i / 48 * TAU) * 1.05]), .02, true, 5), null, gold); stations[stations.length - 1].reach = 1.4; lamp(x, 3.2, 3.2, '#ffd98a', 3, 5, false); });
  // Dr Ben's pinball table stands between them
  place({ x: 0, z: 2, s: 1.35 }, () => pinball(2)); add(B.tube(Array.from({ length: 48 }, (_, i) => [Math.cos(i / 48 * TAU) * 1.05, .007, 2 + Math.sin(i / 48 * TAU) * 1.05]), .02, true, 5), null, glow(PAL.lime, 1.6)); stations[stations.length - 1].reach = 1.4; lamp(0, 3.2, 3.2, '#8dffb8', 3, 5, false);
  // eighteen machines for everyone else, nine down each wall
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) place({ x: s * (HX - .8), z: 9 - i * 2.75, ry: -s * PI / 2 }, () => cabinet((s < 0 ? 3 : 12) + i));
  // the giant joystick, facing its golden twin across the hall
  for (const jx of [-6, 6]) place({ x: jx, z: -7.5, s: .9 }, () => { add(B.cyl(.82, .16, 40), null, { c: '#1a1433', g: .7 }); add(B.tube(Array.from({ length: 40 }, (_, i) => [Math.cos(i / 40 * TAU) * .8, .17, Math.sin(i / 40 * TAU) * .8]), .022, true), null, glow(PAL.cyan, 2.2)); add(B.box(1.05, .62, 1.05, .12), { y: .16 }, { c: '#2a1a8a', g: .8 }); add(B.cyl(.24, .07, 30, .19), { y: .78 }, black); add(B.cyl(.07, .85, 18), { y: .8, rz: -.1 }, chrome); add(B.ball(.34, 34, 22), { x: .1, y: 1.92 }, { c: '#ff1f4b', g: .95 }); [[PAL.sun, -.3], [PAL.lime, 0], [PAL.pink, .3]].forEach(([c, x], i) => add(B.cyl(.085, .05, 22, .075), { x, y: .47, z: .52, rx: PI / 2 }, glow(c, 1.4, .1 + i * .3))); solid(-.72, -.72, .72, .72, 1.4); lamp(0, 2.7, 1, '#ff7ab8', 2.4, 4.5, false); });
  // mirror ball
  add(B.cyl(.02, 1, 8), { x: BALL[0], y: BALL[1] + .5, z: BALL[2] }, chrome); movers.push({ at: BALL, geo: (() => { const g = B.geo(), r = .62; for (let j = 0; j < 14; j++) { const a0 = -PI / 2 + j / 14 * PI, a1 = a0 + PI / 14, n = Math.max(4, Math.round(Math.cos((a0 + a1) / 2) * 30)); for (let i = 0; i < n; i++) { const p = (a, k) => { const q = k / n * TAU; return [Math.cos(a) * Math.cos(q) * r, Math.sin(a) * r, Math.cos(a) * Math.sin(q) * r]; }, m = p((a0 + a1) / 2, i + .5), N = G.norm(m), at = g.v.length / 8; for (const c of [p(a0, i + 1), p(a0, i), p(a1, i), p(a1, i + 1)]) { const d = c.map((v, k) => m[k] + (v - m[k]) * .93); g.v.push(...d, ...N, 0, 0); } g.ix.push(at, at + 1, at + 2, at, at + 2, at + 3); } } return g; })(), mat: { c: '#f4f6ff', g: .97, m: 1, e: 0 }, spin: .25, still: true });
  const sofa = (x, z, ry, c) => place({ x, z, ry }, () => { add(B.box(2.3, .3, .85, .1), { y: .12 }, { c, g: .45 }); add(B.box(2.3, .52, .24, .1), { y: .3, z: -.33 }, { c, g: .45 }); for (const q of [-1, 1]) add(B.box(.24, .42, .85, .1), { x: q * 1.08, y: .14 }, { c, g: .45 }); for (const q of [-1, 0, 1]) add(B.box(.66, .13, .58, .06), { x: q * .68, y: .4, z: .1 }, { c, g: .4 }); add(B.box(2.1, .04, .7, .02), { y: .07 }, glow(PAL.cyan, 2.4)); solid(-1.2, -.45, 1.2, .45, .8); });
  sofa(-9, 12.9, PI, '#e02a86'); sofa(9, 12.9, PI, '#5a2be0');
  for (const x of [-6.4, -5.2, 5.2, 6.4]) place({ x, z: Z1 - .5, ry: PI }, () => { add(B.box(1.05, 2.1, .8, .05), null, { c: '#e6ecff', g: .7 }); add(B.quad([-.48, .1, .41], [.48, .1, .41], [.48, 2.02, .41], [-.48, 2.02, .41]), null, { t: 'signs', uv: cells.vend, e: 1.1, g: .8 }); solid(-.55, -.42, .55, .42, 2.1); lamp(0, 1.3, 1, PAL.cyan, 1.4, 3, false); });
  // posters of the house games on the far wall
  [[0, -7.6], [1, 7.6]].forEach(([k, x]) => place({ x, y: 1.3, z: Z0 + .08 }, () => { add(B.box(3.3, 2.55, .08, .02), { y: -.07 }, black); add(B.quad([-1.55, 0, .05], [1.55, 0, .05], [1.55, 2.4, .05], [-1.55, 2.4, .05]), null, { t: 'screens', uv: scr(k), e: 1.1, g: .8 }); add(B.tube([[-1.62, -.04, .05], [1.62, -.04, .05], [1.62, 2.45, .05], [-1.62, 2.45, .05]], .022, true, 6), null, glow(hue(k)[0], 2.2)); lamp(0, 1, 1.4, hue(k)[0], 1.4, 4, false); }));
  add(B.quad([-1.6, 4.15, 0], [1.6, 4.15, 0], [1.6, 5.35, 0], [-1.6, 5.35, 0]), { x: -HX + .1, z: 12.6, ry: PI / 2 }, { t: 'signs', uv: cells.free, e: 1.5 });
  // the front doors, and the medallion you start on
  place({ z: Z1 - .06, ry: PI }, () => { add(B.box(5.4, 3.7, .12, .04), null, { c: '#120d28', g: .7 }); for (const q of [-1, 1]) { add(B.quad([q * 1.2 - 1.05, .12, .08], [q * 1.2 + 1.05, .12, .08], [q * 1.2 + 1.05, 2.75, .08], [q * 1.2 - 1.05, 2.75, .08]), null, { c: '#243a86', g: .97, e: .35 }); add(B.cyl(.022, 1.2, 10), { x: q * .26, y: .85, z: .16 }, gold); add(B.tube([[q * 2.36, .02, .1], [q * 2.36, 2.85, .1], [q * .1, 2.85, .1], [q * .1, .02, .1]], .022), null, q < 0 ? glow('#ffc94d', 2) : glow(PAL.pink, 2.2)); } add(B.quad([-2.5, 2.95, .08], [0, 2.95, .08], [0, 3.62, .08], [-2.5, 3.62, .08]), null, { t: 'signs', uv: cells.big2, e: 1.2 }); add(B.quad([0, 2.95, .08], [2.5, 2.95, .08], [2.5, 3.62, .08], [0, 3.62, .08]), null, { t: 'signs', uv: cells.big1, e: 1.5 }); lamp(0, 2.4, 1.4, '#c9b8ff', 3, 6, false); });
  for (const [r, m] of [[1.9, gold], [1.72, glow(PAL.pink, 1.2)], [1.05, gold]]) add(B.tube(Array.from({ length: 60 }, (_, i) => [Math.cos(i / 60 * TAU) * r, .004, 8 + Math.sin(i / 60 * TAU) * r]), .018, true, 5), null, m); add(B.star(.85, .36, 8, .012), { y: .006, z: 8, rx: -PI / 2 }, gold);
}
const BALL = [0, 5.1, -9];
const probes = new Map();
function probe(x, z) { const key = Math.round(x * 2) + ',' + Math.round(z * 2); let c = probes.get(key); if (c) return c; const w = clamp(x / 5 + .5, 0, 1); c = [mix(.16, .26, w), mix(.12, .14, w), mix(.24, .3, w)]; for (const l of lights) { const dx = l.p[0] - x, dy = l.p[1] - 1.2, dz = l.p[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const f = (1 - d2 / l.r / l.r) ** 2 / (1 + .22 * d2) * .8; for (let k = 0; k < 3; k++) c[k] += l.c[k] * f; } const m = Math.max(...c); if (m > 1.5) c = c.map((q) => q * 1.5 / m); const lo = (c[0] + c[1] + c[2]) / 3; if (lo < .72) c = c.map((q) => q + (.72 - lo) * .85); probes.set(key, c); return c; }

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t; layout(location=3) in vec3 c; layout(location=4) in vec3 l; layout(location=5) in vec4 k;
uniform mat4 M, VP; out vec3 wp, wn, vc, vl; out vec2 uv; out vec4 mt; void main(){ vec4 w = M * vec4(p, 1.); wp = w.xyz; wn = mat3(M) * n; uv = t; vc = c; vl = l; mt = k; gl_Position = VP * w; }`;
const FS = `#version 300 es
precision highp float; in vec3 wp, wn, vc, vl; in vec2 uv; in vec4 mt; out vec4 o;
uniform sampler2D tex, mir; uniform samplerCube cubeA, cubeB; uniform vec3 eye; uniform vec2 res; uniform float time, mode, live, cubes; // mode 0 solid, 1 floor with live mirror, 2 light beam, 3 glass
void main(){
  vec4 b = texture(tex, uv); vec3 base = pow(b.rgb, vec3(2.2)) * vc; vec3 N = normalize(wn), V = normalize(eye - wp); if (dot(N, V) < 0.) N = -N; float nv = max(dot(N, V), 0.);
  if (mode == 2.) { float f = pow(nv, 1.6) * smoothstep(0., .25, uv.y) * (1. - uv.y); o = vec4(vc * mt.x * f, 1.); return; }
  float gloss = mt.y, metal = mt.z, rough = 1. - gloss, fr = pow(1. - nv, 5.); vec3 light = vl * (live > 0. ? .62 + .5 * N.y + .5 * pow(1. - nv, 2.) : 1.);
  vec3 R = reflect(-V, N), refl = vec3(0.); if (cubes > 0.) { float s = smoothstep(-3., 3., wp.x), lod = rough * 5.5; refl = mix(textureLod(cubeA, R, lod).rgb, textureLod(cubeB, R, lod).rgb, s); }
  if (mode == 3.) { o = vec4(refl * (.12 + fr) * 1.4 + vc * .012, 1.); return; }
  vec3 f0 = mix(vec3(.045), base, metal), F = f0 + (max(vec3(gloss * .9), f0) - f0) * fr; vec3 col = base * light * (1. - .9 * metal);
  if (mode == 1.) { vec2 q = gl_FragCoord.xy / res, j = (b.rg - .3) * .006; float w = .0014 + rough * .009; vec3 m = vec3(0.); float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 437.5) - .5; for (int i = -3; i <= 3; i++) for (int k = 0; k < 2; k++) m += texture(mir, q + j + vec2((float(k) - .5) * 1.2, float(i) + g) * w * .8).rgb; col += m / 14. * mix(.05, .42, gloss) * (.45 + 1.6 * pow(1. - nv, 2.5)) * step(.5, live + 1.); }
  else col += refl * F * mix(.6, 2.2, gloss * metal + gloss * .3);
  if (live == 0.) { vec3 d = wp - vec3(0., 5.1, -9.); float r = length(d); d /= r; vec2 g = vec2(atan(d.z, d.x) * 6.4 + time * .55, d.y * 11.), id = floor(g), f = fract(g) - .5; float h = fract(sin(dot(id, vec2(41.3, 17.7))) * 4375.5); float spot = smoothstep(.34, .16, length(f * vec2(1.15, 1.))) * step(.45, h) * max(dot(N, -d), 0.) / (1. + r * r * .02); vec3 tint = h < .62 ? vec3(1., .25, .7) : h < .8 ? vec3(.25, .85, 1.) : vec3(.95, .9, 1.); col += (base * 1.5 + .05) * tint * spot * 1.5; }
  float e = mt.x; if (mt.w > 0.) e *= .25 + .95 * smoothstep(.35, .65, abs(fract(time * .55 + mt.w) * 2. - 1.));
  col += base * e; o = vec4(mix(col, vec3(.02, .012, .045), 1. - exp(-max(length(eye - wp) - 9., 0.) * .012)), 1.);
}`;
const SVS = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 M, VP; out vec2 q; void main(){ q = p.xz * 2.; gl_Position = VP * M * vec4(p, 1.); }`, SFS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform vec4 c; void main(){ float d = length(q), a = c.a > 1. ? smoothstep(.12, .0, abs(d - .86)) * (c.a - 1.) : smoothstep(1., .15, d) * c.a; o = vec4(c.rgb * (c.a > 1. ? a : 1.), a); }`;
let P, blob, tex = {}, cube = [], mirror = null, screenTex, ready = false, T0 = 0;
const upload = (img, wrap, mip = true) => { const t = gl.createTexture(), an = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (!wrap) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); } if (an && mip) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
const scratch = B.cv(256, 192), sx = scratch.getContext('2d'); let nextScreen = 0;
function paintScreen(k, t) {
  sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalAlpha = 1; const g = games[k], [a, b] = hue(k), im = g && art[g.url], words = (s, y, size) => { sx.font = `700 ${size}px ${ARC}`; sx.textAlign = 'center'; sx.lineJoin = 'round'; sx.lineWidth = size / 4; sx.strokeStyle = '#000'; sx.strokeText(s, 128, y, 236); sx.fillStyle = '#fff'; sx.fillText(s, 128, y, 236); };
  if (im) { const z = Math.max(256 / im.width, 192 / im.height) * (1.04 + Math.sin(t * .5 + k) * .03); sx.drawImage(im, 128 - im.width * z / 2, 96 - im.height * z / 2, im.width * z, im.height * z); }
  else { const q = sx.createLinearGradient(0, 0, 256, 192); q.addColorStop(0, '#140c38'); q.addColorStop(1, '#05030f'); sx.fillStyle = q; sx.fillRect(0, 0, 256, 192); sx.strokeStyle = a; sx.lineWidth = 2; const m = t * .5 % 1; for (let i = 0; i < 9; i++) { const y = 96 + ((i + m) / 9) ** 2 * 100; sx.globalAlpha = .7; sx.beginPath(); sx.moveTo(0, y); sx.lineTo(256, y); sx.moveTo(128 + (i - 4) * 12, 96); sx.lineTo(128 + (i - 4) * 70, 192); sx.stroke(); } sx.globalAlpha = 1; sx.fillStyle = b; sx.beginPath(); sx.arc(128, 96, 34 + Math.sin(t * 2 + k) * 3, PI, 0); sx.fill();
    if (g) { words(g.title, 62, 34); if (g.by) words('by ' + g.by, 92, 18); } else { words('Your game', 54, 34); words('goes here', 90, 34); } }
  if (Math.floor(t * 1.2 + k) % 2) words(g ? 'Press play' : 'Add it', 172, 22);
  gl.bindTexture(gl.TEXTURE_2D, screenTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, k % COLS * 256, (k / COLS | 0) * 192, gl.RGBA, gl.UNSIGNED_BYTE, scratch);
}
function shade() {
  const walls = solids.filter((s) => s.h > .3), LITE = [.085, .06, .17], WARM = [.11, .055, .14];
  const blocked = (p, l, list) => { const d = [l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]]; for (const s of list) { let a = .02, b = .98; const lo = [s.x0, 0, s.z0], hi = [s.x1, s.h, s.z1]; for (let k = 0; k < 3 && a < b; k++) { const q = 1 / (d[k] || 1e-6), t0 = (lo[k] - p[k]) * q, t1 = (hi[k] - p[k]) * q; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); } if (a < b) return true; } return false; };
  const near = lights.map((l) => walls.filter((s) => l.p[0] + l.r > s.x0 && l.p[0] - l.r < s.x1 && l.p[2] + l.r > s.z0 && l.p[2] - l.r < s.z1));
  for (const name in batches) { const b = batches[name], v = b.v; for (let i = 0, k = 0; i < v.length; i += SIZE, k++) {
    const p = [v[i], v[i + 1], v[i + 2]], n = [v[i + 3], v[i + 4], v[i + 5]], w = clamp(p[0] / 5 + .5, 0, 1); let r = mix(LITE[0], WARM[0], w), g = mix(LITE[1], WARM[1], w), c = mix(LITE[2], WARM[2], w); const hemi = .75 + .25 * n[1]; r *= hemi; g *= hemi; c *= hemi;
    lights.forEach((l, q) => { const x = l.p[0] - p[0], y = l.p[1] - p[1], z = l.p[2] - p[2], d2 = x * x + y * y + z * z; if (d2 > l.r * l.r) return; const d = Math.sqrt(d2) || 1e-4, f = (1 - d2 / (l.r * l.r)) ** 2 / (1 + .22 * d2), a = Math.max(0, ((x * n[0] + y * n[1] + z * n[2]) / d) * .85 + .15) * f; if (a < .002) return; let see = 1; if (b.sh[k] && l.sh) { see = 0; for (const [ox, oz] of [[-.25, .1], [.22, .2], [.05, -.28]]) see += blocked(p, { p: [l.p[0] + ox, l.p[1], l.p[2] + oz] }, near[q]) ? 0 : 1 / 3; } r += l.c[0] * a * see; g += l.c[1] * a * see; c += l.c[2] * a * see; });
    if (b.sh[k]) { let ao = 1; for (const s of solids) { const dx = Math.max(s.x0 - p[0], 0, p[0] - s.x1), dz = Math.max(s.z0 - p[2], 0, p[2] - s.z1), d = Math.hypot(dx, dz); if (d < .7) ao = Math.min(ao, .3 + d); } r *= ao; g *= ao; c *= ao; }
    v[i + 11] = r; v[i + 12] = g; v[i + 13] = c;
  } }
}
const FLOORS = ['tile', 'arcade'], ORDER = ['plain', 'marble', 'wood', 'signs', 'screens', 'panel'];
function build() {
  hall(); shade(); P = V.prog(VS, FS); blob = V.prog(SVS, SFS);
  for (const k in batches) { const b = batches[k]; b.vao = gl.createVertexArray(); gl.bindVertexArray(b.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.v), gl.STATIC_DRAW); let at = 0; [3, 3, 2, 3, 3, 4].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, SIZE * 4, at); at += n * 4; }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b.ix), gl.STATIC_DRAW); b.n = b.ix.length; b.v = b.ix = b.sh = null; }
  gl.bindVertexArray(null); tex.plain = tex.beam = tex.glass = upload(B.cv(2, 2, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2); }), true); for (const k in floors) tex[k] = upload(floors[k](), true); paintSheets();
  screenTex = tex.screens = upload(B.cv(COLS * 256, ROWS * 192), false, false); for (let i = 0; i < COUNT; i++) paintScreen(i, i);
  for (const m of movers) m.mesh = V.mesh('mover' + movers.indexOf(m), () => m.geo); B.figure(V.mesh); shadowQuad = V.mesh('blob', () => B.quad([-.5, 0, .5], [.5, 0, .5], [.5, 0, -.5], [-.5, 0, -.5]));
  bakeCubes(); ready = true;
}
let shadowQuad;
function paintSheets() { if (tex.signs) gl.deleteTexture(tex.signs); tex.signs = upload(signs.paint(), false); }
function setup(VP, eye, o) { gl.useProgram(P.p); const u = P.u; gl.uniformMatrix4fv(u.VP, false, VP); gl.uniform3fv(u.eye, eye); gl.uniform1f(u.time, now); gl.uniform2f(u.res, o.w, o.h); gl.uniform1f(u.cubes, o.cubes ? 1 : 0); gl.uniform1i(u.tex, 0); gl.uniform1i(u.mir, 1); gl.uniform1i(u.cubeA, 2); gl.uniform1i(u.cubeB, 3); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.mirror || tex.plain); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_CUBE_MAP, o.cubes ? cube[0] : null); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_CUBE_MAP, o.cubes ? cube[1] : null); gl.activeTexture(gl.TEXTURE0); }
const IDENT = M4({});
function still(names, mode) { gl.uniformMatrix4fv(P.u.M, false, IDENT); gl.uniform1f(P.u.live, 0); gl.uniform1f(P.u.mode, mode); for (const k of names) { const b = batches[k]; if (!b) continue; gl.bindTexture(gl.TEXTURE_2D, tex[k]); gl.bindVertexArray(b.vao); gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0); } }
function part(mesh, m, c, g = .3, mt = 0, e = 0, t = null) { const q = col(c); gl.vertexAttrib3f(3, q[0], q[1], q[2]); gl.vertexAttrib4f(5, e, g, mt, 0); gl.uniformMatrix4fv(P.u.M, false, m); gl.bindTexture(gl.TEXTURE_2D, t || tex.plain); gl.bindVertexArray(mesh.vao); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0); }
let now = 0;
const FINE = new Set(['zip', 'pockets', 'lace', 'glint', 'brows', 'mouth', 'nose', 'white', 'iris', 'ankle', 'cuff', 'hem', 'belt', 'armlet', 'h7b', 'h7c', 'h2b', 'h3b']);
function person(a, eye) {
  const K = B.figure(), l = a === me && cam.mode === 'locker' ? [1.1, 1.04, 1.1] : probe(a.x, a.z), far = Math.hypot(a.x - eye[0], a.z - eye[2]) > 12; gl.vertexAttrib3f(4, l[0], l[1], l[2]);
  for (const q of B.pose(M4({ x: a.x, y: .01, z: a.z, ry: a.r }), { look: a.look, god: a.god, step: a.step, go: a.go, t: now, id: a.x, arms: a.wave > now ? 'wave' : a.god ? 'deal' : '' })) if (!far || !FINE.has(q[0])) part(K[q[0]], q[1], q[2], q[3], q[4], q[5]);
}
function lively(eye, far) {
  gl.uniform1f(P.u.mode, 0); gl.uniform1f(P.u.live, 1); for (const a of everyone()) if (Math.hypot(a.x - eye[0], a.z - eye[2]) < far) person(a, eye);
  for (const m of movers) { const l = probe(m.at[0], m.at[2]); gl.vertexAttrib3f(4, ...l); part(m.mesh, M4({ x: m.at[0], y: m.at[1] + (m.still ? 0 : Math.sin(now * 1.2) * .05), z: m.at[2], ry: now * m.spin }), m.mat.c, m.mat.g, m.mat.m, m.mat.e); }
}
function through() { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); still(['glass'], 3); still(['beam'], 2); gl.depthMask(true); gl.disable(gl.BLEND); }
function bakeCubes() {
  const S = V.coarse ? 192 : 256, fb = gl.createFramebuffer(), rb = gl.createRenderbuffer(), F = V.hdr ? gl.RGBA16F : gl.RGBA8, D = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]]; gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, S, S);
  for (const at of [[-4, 1.9, .8], [4, 2.1, -1.6]]) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.floor(Math.log2(S)) + 1, F, S, S); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); gl.viewport(0, 0, S, S); gl.enable(gl.DEPTH_TEST);
    D.forEach(([d, up], i) => { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t, 0); gl.clearColor(.02, .015, .04, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); setup(G.mul(G.persp(PI / 2, 1, .1, 60), G.lookAt(at, at.map((v, k) => v + d[k]), up)), at, { w: S, h: S }); still([...ORDER, ...FLOORS], 0); }); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); cube.push(t); } V.rooms.arcade = cube[0];
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb);
}

// ---------- people and movement ----------
const me = { x: (Math.random() - .5) * 4, z: 11 + Math.random() * 2.6, r: PI, look: [0, 0, 0, 0], go: 0, step: 0, name: '' }, others = new Map(); let shown = false;
const everyone = () => [...(shown ? [me] : []), ...staff, ...others.values()];
const cam = { yaw: PI, pitch: .16, eye: [0, 2.4, 16], at: [0, 2, 0], mode: 'title', from: null, t0: 0, ms: 1, spot: null }, input = { x: 0, y: 0, lx: 0, ly: 0 };
const TOUR = [[[0, 2.3, 9.5], [0, 1.8, 0]], [[-6.5, 2.1, 7], [-10.5, 1.4, 0]], [[-5.5, 2.3, -5], [-10, 1.5, -12]], [[0, 2.4, -10], [0, 2.2, -19]], [[5.5, 2.3, -5], [10, 1.5, -12]], [[6.5, 2.1, 7], [10.5, 1.4, 0]], [[-3, 1.9, 6], [1.5, 1.4, 0]]];
const spline = (k, w) => { const n = TOUR.length, i = Math.floor(k) % n, f = ease(k % 1), g = (j) => TOUR[(j + n) % n][w], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return [0, 1, 2].map((q) => .5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f * f * f)); };
function view(mode, ms = 900, spot = null) { cam.from = { eye: [...cam.eye], at: [...cam.at] }; cam.t0 = now; cam.ms = V.calm ? .001 : ms / 1000; cam.mode = mode; cam.spot = spot; }
function reach(head, d, dist) { // how far the camera can back away before something is in the way
  let L = dist; for (const s of solids) { let a = 0, b = dist; const lo = [s.x0 - .12, 0, s.z0 - .12], hi = [s.x1 + .12, s.h + .1, s.z1 + .12]; for (let k = 0; k < 3 && a < b; k++) { const q = 1 / (d[k] || 1e-6), t0 = (lo[k] - head[k]) * q, t1 = (hi[k] - head[k]) * q; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); } if (a < b && a > 0) L = Math.min(L, a); }
  L = Math.max(.9, L); for (const [k, lo, hi] of [[0, -HX + .3, HX - .3], [2, Z0 + .3, Z1 - .3], [1, .3, HY - .4]]) { if (d[k] > 0) L = Math.min(L, (hi - head[k]) / d[k]); if (d[k] < 0) L = Math.min(L, (lo - head[k]) / d[k]); } return L;
}
function wanted() {
  if (cam.mode === 'title') { const k = V.calm ? 0 : Math.max(0, now - T0 - 2.5) / 6.5; return { eye: spline(k, 0), at: spline(k, 1) }; }
  if (cam.mode === 'locker') { const s = Math.sin(me.r), c = Math.cos(me.r), up = V.size()[1] > V.size()[0]; const L = reach([me.x, 1.2, me.z], [s, .08, c], up ? 4.1 : 3); return { eye: [me.x + s * L, 1.25 + .06 * L, me.z + c * L], at: [me.x + (up ? 0 : c * .75), up ? 1.8 - .47 * L : 1, me.z - (up ? 0 : s * .75)] }; }
  if (cam.mode === 'focus') { const s = cam.spot, dx = s.x - s.at[0], dz = s.z - s.at[2], d = Math.hypot(dx, dz) || 1; return { eye: [s.at[0] + dx / d * 1.0, s.at[1] + .5, s.at[2] + dz / d * 1.0], at: s.at }; }
  const up = V.size()[1] > V.size()[0], dist = up ? 3.5 : 3.9, cp = Math.cos(cam.pitch), head = [me.x, 1.5, me.z], d = [-Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp]; const L = reach(head, d, dist);
  cam.len = cam.len === undefined || L < cam.len ? L : Math.min(L, cam.len + .06); return { eye: head.map((v, k) => v + d[k] * cam.len), at: [me.x, 1.62, me.z] };
}
const free = (x, z) => x > -HX + .4 && x < HX - .4 && z > Z0 + .4 && z < Z1 - .4 && !solids.some((s) => s.walk && x > s.x0 - .26 && x < s.x1 + .26 && z > s.z0 - .26 && z < s.z1 + .26);
let near = null, sent = 0, lastPos = '';
function walk(dt) {
  if (cam.mode !== 'follow') { me.go = Math.max(0, me.go - dt * 6); return; }
  const m = Math.min(1, Math.hypot(input.x, input.y)), was = [me.x, me.z];
  if (m > .08) { const a = cam.yaw + Math.atan2(-input.x, input.y), v = 4.3 * m * dt, nx = me.x + Math.sin(a) * v, nz = me.z + Math.cos(a) * v; if (free(nx, nz)) { me.x = nx; me.z = nz; } else if (free(nx, me.z)) me.x = nx; else if (free(me.x, nz)) me.z = nz; me.r += turn(a - me.r) * Math.min(1, dt * 12); cam.yaw -= input.x * 1.35 * dt * (input.y < -.7 ? .3 : 1); }
  const sp = Math.hypot(me.x - was[0], me.z - was[1]) / Math.max(dt, .001); me.go += (Math.min(1, sp / 3) - me.go) * Math.min(1, dt * 12); const was2 = Math.floor((me.step || 0) / PI); me.step = (me.step || 0) + sp * dt * 2.7; if (Math.floor(me.step / PI) !== was2 && sp > .5) hooks.step?.();
  let best = null, bd = 9; for (const s of stations) { const d = Math.hypot(s.x - me.x, s.z - me.z) / s.reach; if (d < 1 && d < bd) { bd = d; best = s; } } if (best !== near) { near = best; hooks.near(best); }
  if (now - sent > .16) { const k = [me.x.toFixed(2), me.z.toFixed(2), me.r.toFixed(1)].join(); if (k !== lastPos) { lastPos = k; sent = now; hooks.walk(+me.x.toFixed(2), +me.z.toFixed(2), +turn(me.r).toFixed(2)); } }
}
function follow(dt) { for (const o of others.values()) { const k = Math.min(1, dt * 9), x = o.x, z = o.z; o.x += (o.to[0] - o.x) * k; o.z += (o.to[1] - o.z) * k; o.r += turn(o.to[2] - o.r) * k; const sp = Math.hypot(o.x - x, o.z - z) / Math.max(dt, .001); o.go += (Math.min(1, sp / 2.5) - o.go) * Math.min(1, dt * 10); o.step += sp * dt * 2.7; } }

// ---------- each frame ----------
let VPm = null; const REFLECT = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function paint(dt, ms) {
  if (!ready) return; now = ms / 1000; if (!T0) T0 = now; walk(dt); follow(dt);
  if (cam.mode === 'follow') { cam.yaw -= input.lx * 2.6 * dt; cam.pitch = clamp(cam.pitch + input.ly * 1.6 * dt, -.12, .95); }
  const w = wanted(); if (cam.from) { const k = Math.min(1, (now - cam.t0) / cam.ms), e = ease(k); cam.eye = w.eye.map((v, i) => mix(cam.from.eye[i], v, e)); cam.at = w.at.map((v, i) => mix(cam.from.at[i], v, e)); if (k >= 1) cam.from = null; } else { cam.eye = w.eye; cam.at = w.at; }
  const [W, H] = V.size(), asp = W / H; paintScreen(nextScreen, now); nextScreen = (nextScreen + 1) % COUNT; VPm = shoot(cam.eye, cam.at, asp < 1 ? 1.12 : .9, asp, cam.mode === 'follow'); hooks.frame?.();
}
function shoot(eye, at, fov, asp, rings) {
  const VP = G.mul(G.persp(fov, asp, .12, 70), G.lookAt(eye, at)), cw = V.canvas.width, ch = V.canvas.height, q = V.Q.mirror;
  if (q > 0) { const mw = Math.max(64, cw * q | 0), mh = Math.max(64, ch * q | 0); if (!mirror || mirror.w !== mw || mirror.h !== mh) { mirror?.free(); mirror = V.target(mw, mh, true); } gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.f); gl.viewport(0, 0, mw, mh); gl.clearColor(.01, .008, .02, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); setup(G.mul(VP, REFLECT), [eye[0], -eye[1], eye[2]], { w: mw, h: mh }); still(ORDER, 0); lively(eye, 9); }
  V.openFrame([.01, .008, .02]); setup(VP, eye, { w: cw, h: ch, mirror: q > 0 ? mirror.t : null, cubes: true }); still(ORDER, 0); still(FLOORS, q > 0 ? 1 : 0);
  gl.useProgram(blob.p); gl.uniformMatrix4fv(blob.u.VP, false, VP); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(shadowQuad.vao); for (const a of everyone()) { gl.uniformMatrix4fv(blob.u.M, false, M4({ x: a.x, y: .012, z: a.z, s: .85 })); gl.uniform4f(blob.u.c, 0, 0, 0, .75); gl.drawElements(gl.TRIANGLES, shadowQuad.n, gl.UNSIGNED_SHORT, 0); }
  if (rings) { gl.blendFunc(gl.ONE, gl.ONE); for (const s of stations) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d > 7) continue; const on = s === near, c = s.kind === 'wardrobe' || s.game < E.OWN.length ? [1, .72, .18] : games[s.game] ? [.1, .8, 1] : [.9, .2, .7]; gl.uniformMatrix4fv(blob.u.M, false, M4({ x: s.x, y: .015, z: s.z, s: on ? 1 + Math.sin(now * 5) * .05 : .7 })); gl.uniform4f(blob.u.c, ...c, 1 + (on ? 1.6 : .5 * (1 - d / 7))); gl.drawElements(gl.TRIANGLES, shadowQuad.n, gl.UNSIGNED_SHORT, 0); } }
  const s = 0; gl.depthMask(true); gl.disable(gl.BLEND); setup(VP, eye, { w: cw, h: ch, cubes: true }); lively(eye, 40); through(); V.closeFrame({ bloom: .9, expo: 1.16, vig: .7, cut: 1.1, lens: V.lens(.12, 70, fov, asp), aoR: .42, aoK: 1.25, lo: [mix(.1, .22, s), mix(.0, .06, s), mix(.5, .16, s)], hi: [mix(.1, .3, s), mix(.12, .16, s), mix(.22, 0, s)] }); return VP;
}
const project = (x, y, z) => { if (!VPm) return null; const q = tp(VPm, x, y, z), w = VPm[3] * x + VPm[7] * y + VPm[11] * z + VPm[15]; if (w < .2) return null; const [W, H] = V.size(); return [(q[0] / w * .5 + .5) * W, (.5 - q[1] / w * .5) * H, w]; };

return {
  build, stations, me, others, input, cam, project, paintSheets, near: () => near, mode: () => cam.mode, isReady: () => ready, setGames(list) { games = list; if (ready) paintSheets(); },
  open() { V.setPainter(paint); V.canvas.style.background = '#0b0714'; }, close() { V.setPainter(null); input.x = input.y = input.lx = input.ly = 0; near = null; },
  enter() { shown = true; lastPos = ''; cam.yaw = PI; view('follow', 1700); }, back(ms = 700) { shown = true; lastPos = ''; view('follow', ms); if (near) hooks.near(near); }, locker() { shown = true; me.r = cam.yaw + PI; view('locker', 700); }, focus: (s) => view('focus', 520, s),
  stand(s) { me.x = s.x; me.z = s.z; me.r = s.r; cam.yaw = s.r; cam.pitch = .2; cam.len = undefined; }, look(dx, dy) { cam.yaw -= dx; cam.pitch = clamp(cam.pitch + dy, -.12, .95); },
  crowd(m) { if (m.all) others.clear(); for (const n of m.off) others.delete(n); for (const o of m.on) { const a = others.get(o.n); if (a) { a.to = o.a; a.look = o.l; a.name = o.name; a.game = o.g; } else others.set(o.n, { x: o.a[0], z: o.a[1], r: o.a[2], to: o.a, look: o.l, name: o.name, game: o.g, go: 0, step: 0 }); } },
  again() { lastPos = ''; others.clear(); },
  wave(no) { const a = no === null ? me : others.get(no); if (a) a.wave = now + 2.4; return a; }
};
};
