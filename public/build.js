/* Shapes, sign artwork and characters for the hall. Pure construction: world.js lights it and runs it. */
window.Build = (function () {
'use strict';
const G = window.GL3, TAU = Math.PI * 2;
const PAL = { cyan: '#25e6ff', pink: '#ff2e93', violet: '#8b5cff', lime: '#b6ff3a', orange: '#ff8a1f', sun: '#ffd23f', red: '#ff3b4e', gold: '#f0b548', marble: '#efe9dd', wine: '#4a1230', royal: '#241a63', ink: '#0d0a1c', steel: '#8f95a8' };
const ARC = 'Bungee, "Arial Black", Impact, sans-serif', GOD = 'Cinzel, "Trajan Pro", Georgia, serif', BODY = '"Familjen Grotesk", system-ui, sans-serif';

// ---------- geometry: arrays of [x,y,z, nx,ny,nz, u,v] with an index ----------
const geo = () => ({ v: [], ix: [] });
const vert = (g, p, n, u, v) => { g.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v); return g.v.length / 8 - 1; };
function quad(a, b, c, d, nu = 1, nv = 1) { // bottom-left, bottom-right, top-right, top-left; split into nu by nv so light can vary across it
  const g = geo(), e1 = b.map((q, i) => q - a[i]), e2 = d.map((q, i) => q - a[i]), n = G.norm(G.cross(e1, e2));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, t = j / nv; vert(g, [0, 1, 2].map((k) => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t), n, s, 1 - t); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i; g.ix.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1); }
  return g;
}
function box(w, h, d, r = .012) { // standing on y = 0, edges softened so they catch the light
  const g = geo(), H = [w / 2, h / 2, d / 2], R = Math.min(r, w / 2, h / 2, d / 2);
  for (const [n, a, b] of [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]]) {
    const dim = (q) => Math.abs(q[0]) * H[0] + Math.abs(q[1]) * H[1] + Math.abs(q[2]) * H[2], A = dim(a), C = dim(b), N = dim(n), at = g.v.length / 8, S = [-A, -A + R, A - R, A], T = [-C, -C + R, C - R, C];
    for (const t of T) for (const s of S) { const p = [0, 1, 2].map((k) => n[k] * N + a[k] * s + b[k] * t), q = p.map((c, k) => Math.max(R - H[k], Math.min(H[k] - R, c))), m = G.norm(p.map((c, k) => c - q[k])); vert(g, [q[0] + m[0] * R, q[1] + m[1] * R + H[1], q[2] + m[2] * R], m, (s + A) / 2 / A, 1 - (t + C) / 2 / C); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const o = at + j * 4 + i; g.ix.push(o, o + 1, o + 5, o, o + 5, o + 4); }
  }
  return g;
}
function poly(pts, n) { // flat outline in 3D, fanned from its middle; u,v run over its own bounds
  const g = geo(), ax = Math.abs(n[0]) > .5 ? 2 : 0, ay = Math.abs(n[1]) > .5 ? 2 : 1, xs = pts.map((p) => p[ax]), ys = pts.map((p) => p[ay]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const put = (p) => vert(g, p, n, (p[ax] - x0) / (x1 - x0), 1 - (p[ay] - y0) / (y1 - y0)), mid = put([0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)), id = pts.map(put);
  id.forEach((a, i) => g.ix.push(mid, a, id[(i + 1) % id.length])); return g;
}
function tube(path, r, closed = false, seg = 7) {
  const g = geo(), n = path.length, rows = closed ? n + 1 : n;
  for (let i = 0; i < rows; i++) {
    const p = path[i % n], a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = G.norm(b.map((q, k) => q - a[k])), s = G.norm(G.cross(Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0], t)), u = G.cross(t, s);
    for (let k = 0; k <= seg; k++) { const q = k / seg * TAU, m = [0, 1, 2].map((c) => s[c] * Math.cos(q) + u[c] * Math.sin(q)); vert(g, m.map((c, j) => p[j] + c * r), m, i / rows, k / seg); }
  }
  for (let i = 0; i < rows - 1; i++) for (let k = 0; k < seg; k++) { const o = i * (seg + 1) + k; g.ix.push(o, o + 1, o + seg + 2, o, o + seg + 2, o + seg + 1); }
  return g;
}
function lathe(p, seg = 24) { // turned shape; gentle bends are shaded smooth, sharp ones stay crisp
  const g = geo(), N = p.slice(1).map((q, i) => { const d = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) || 1; return [(q[1] - p[i][1]) / d, (p[i][0] - q[0]) / d]; });
  const at = (i, j) => { const a = N[i], b = N[j]; if (!b || a[0] * b[0] + a[1] * b[1] < .55) return a; const L = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / L, (a[1] + b[1]) / L]; };
  for (let j = 0; j < N.length; j++) { const o = g.v.length / 8; [[p[j], at(j, j - 1), 0], [p[j + 1], at(j, j + 1), 1]].forEach(([q, n, v]) => { for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = Math.sin(a), c = -Math.cos(a); vert(g, [q[0] * s, q[1], q[0] * c], [n[0] * s, n[1], n[0] * c], i / seg, v); } }); for (let i = 0; i < seg; i++) g.ix.push(o + i, o + i + seg + 1, o + i + seg + 2, o + i, o + i + seg + 2, o + i + 1); }
  return g;
}
const ball = (r, a = 16, b = 10) => lathe(Array.from({ length: b + 1 }, (_, i) => { const q = -Math.PI / 2 + Math.PI * i / b; return [r * Math.cos(q), r * Math.sin(q)]; }), a);
const cyl = (r, h, seg = 20, r2 = r) => lathe([[0, 0], [r, 0], [r, .0001], [r2, h - .0001], [r2, h], [0, h]], seg);
const pill = (r, len, r2 = r, seg = 14) => { const p = []; for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i / 5 * Math.PI / 2; p.push([r2 * Math.cos(a), r2 + r2 * Math.sin(a)]); } for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; p.push([r * Math.cos(a), len - r + r * Math.sin(a)]); } return lathe(p, seg); };
function bend(g, f) { for (let i = 0; i < g.v.length; i += 8) { const q = f(g.v[i], g.v[i + 1], g.v[i + 2]); g.v[i] = q[0]; g.v[i + 1] = q[1]; g.v[i + 2] = q[2]; } return g; }
function sized(g, x, y, z) { bend(g, (a, b, c) => [a * x, b * y, c * z]); for (let i = 0; i < g.v.length; i += 8) { const n = G.norm([g.v[i + 3] / x, g.v[i + 4] / y, g.v[i + 5] / z]); g.v[i + 3] = n[0]; g.v[i + 4] = n[1]; g.v[i + 5] = n[2]; } return g; }
function join(...list) { // [geometry, pose] pairs made into one shape
  const g = geo(); for (const [h, p] of list) { const m = G.model({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, ...p }), at = g.v.length / 8;
    for (let i = 0; i < h.v.length; i += 8) { const [x, y, z, a, b, c] = h.v.slice(i, i + 6); vert(g, [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]), G.norm([0, 1, 2].map((k) => m[k] * a + m[4 + k] * b + m[8 + k] * c)), h.v[i + 6], h.v[i + 7]); }
    for (const q of h.ix) g.ix.push(at + q); } return g;
}
const star = (r, q, n = 5, d = .05) => { const pts = Array.from({ length: n * 2 }, (_, i) => { const a = i / n / 2 * TAU + Math.PI / 2, k = i % 2 ? q : r; return [k * Math.cos(a), k * Math.sin(a)]; }); return plate(pts, d); };
function plate(pts, d) { // a flat shape cut from board d thick, facing +z
  const f = pts.map(([x, y]) => [x, y, d / 2]), b = pts.map(([x, y]) => [x, y, -d / 2]), list = [[poly(f, [0, 0, 1]), {}], [poly(b, [0, 0, -1]), {}]];
  pts.forEach((p, i) => { const j = (i + 1) % pts.length; list.push([quad(b[i], b[j], f[j], f[i]), {}]); }); return join(...list);
}
const BOLT = [[.10, .5], [-.26, -.06], [-.03, -.06], [-.14, -.5], [.28, .1], [.05, .1], [.22, .5]];

// ---------- characters: a vinyl-toy figure about 1.7 tall ----------
const SHIRTS = ['#ff2e93', '#19c8e6', '#8b5cff', '#ffb02e', '#3fce6a', '#ff5a36', '#2f58ff', '#f4f1ea'], SKINS = ['#f6cfae', '#e3a878', '#c4814f', '#9a5b34', '#6f3f26', '#4a2a1c'], HAIR = ['#5a3420', '#2a1a16', '#d9a441', '#1a1416', '#8a2f1f', '#101014'];
let kit = null;
function figure(mesh) { // meshes are shared by everybody, colours are not
  if (kit) return kit; const M = (k, g) => mesh('fig_' + k, () => g); kit = {
    torso: M('torso', sized(join([lathe([[0, 0], [.15, .01], [.175, .06], [.17, .22], [.205, .42], [.19, .50], [.12, .56], [.07, .60], [0, .61]], 22), {}]), 1, 1, .74)),
    hips: M('hips', sized(lathe([[0, -.09], [.12, -.08], [.175, -.02], [.176, .08], [.16, .1]], 20), 1, 1, .76)),
    collar: M('collar', sized(lathe([[.085, .56], [.125, .565], [.115, .61], [.08, .62]], 18), 1, 1, .85)),
    head: M('head', sized(ball(.19, 24, 16), 1, 1.08, .98)), hair: M('hair', join([sized(lathe(Array.from({ length: 9 }, (_, i) => { const a = -.12 + i / 8 * (Math.PI / 2 + .12); return [.203 * Math.cos(a), .215 * Math.sin(a)]; }), 22), 1, 1, 1), { rx: -.42, y: .012 }], [ball(.07, 10, 8), { x: -.05, y: .155, z: .12 }], [ball(.075, 10, 8), { x: .05, y: .165, z: .11 }])),
    eyes: M('eyes', join([sized(ball(.024, 10, 8), 1, 1.35, .6), { x: -.068, y: .005, z: .176 }], [sized(ball(.024, 10, 8), 1, 1.35, .6), { x: .068, y: .005, z: .176 }])),
    smile: M('smile', tube(Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - .5) * 1.5; return [Math.sin(a) * .055, -.075 - Math.cos(a) * .022 + .01, .178 - Math.abs(a) * .006]; }), .0065, false, 5)),
    ears: M('ears', join([sized(ball(.042, 10, 8), .5, 1, .8), { x: -.19 }], [sized(ball(.042, 10, 8), .5, 1, .8), { x: .19 }])),
    arm: M('arm', join([pill(.058, .30, .05), { y: -.30 }])), hand: M('hand', join([ball(.056, 12, 8), { y: -.44 }], [pill(.046, .18, .043), { y: -.45 }])),
    leg: M('leg', join([pill(.082, .60, .066), { y: -.60 }])), shoe: M('shoe', join([sized(ball(.095, 14, 8), .85, .7, 1.45), { y: -.655, z: .045 }])), sole: M('sole', join([sized(ball(.1, 14, 6), .86, .25, 1.45), { y: -.70, z: .045 }])),
    robe: M('robe', sized(lathe([[.215, -.60], [.225, -.58], [.185, -.05], [.165, .1]], 24), 1, 1, .85)), sash: M('sash', sized(tube(Array.from({ length: 22 }, (_, i) => { const a = i / 22 * TAU; return [Math.cos(a) * .2, .28 + Math.cos(a) * .19, Math.sin(a) * .2]; }), .03, true, 8), 1, 1, .8)),
    beard: M('beard', join([sized(ball(.13, 14, 10), 1, 1.05, .7), { y: -.12, z: .1 }])), stripe: M('stripe', sized(lathe([[.189, .27], [.196, .275], [.206, .335], [.201, .34]], 22), 1, 1, .745))
  };
  const leaf = sized(ball(.05, 8, 6), .5, 1.15, .28), ring = (n, f) => join(...Array.from({ length: n }, (_, i) => f(i, i / n * TAU)));
  kit.hats = [[],
    [[M('h1a', join([lathe(Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI / 2; return [.212 * Math.cos(a), .19 * Math.sin(a)]; }), 22), { y: .045 }], [sized(cyl(.16, .02, 20), 1, 1, .95), { y: .045, z: .17, rx: .12 }])), '#ff2e93', .3], [M('h1b', join([ball(.02, 8, 6), { y: .238 }])), '#ffffff', .3]],
    [[M('h2a', tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI; return [.222 * Math.cos(a), .02 + .225 * Math.sin(a), 0]; }), .018)), '#1b1830', .6], [M('h2b', join([cyl(.075, .055, 18), { x: .19, rz: -Math.PI / 2 }], [cyl(.075, .055, 18), { x: -.19, rz: Math.PI / 2 }])), '#25e6ff', .4, 0, .9]],
    [[M('h3a', join([lathe([[.13, 0], [.0, .36]], 20), { y: .15 }])), '#8b5cff', .4], [M('h3b', join([ball(.045), { y: .51 }], [tube(Array.from({ length: 16 }, (_, i) => [.132 * Math.cos(i / 16 * TAU), .155, .132 * Math.sin(i / 16 * TAU)]), .02, true), {}])), '#ffd23f', .3]],
    [[M('h4', ring(18, (i, a) => [leaf, { x: Math.sin(a) * .205, z: Math.cos(a) * .2, y: .09 + (i % 2) * .035, ry: a, rz: i % 2 ? .75 : -.75 }])), '#f0b548', .85, 1]],
    [[M('h5a', join([lathe([[0, 0], [.27, 0], [.275, .018], [.165, .025], [.16, .30], [.175, .315], [0, .32]], 26), { y: .125, rx: -.06 }])), '#17141f', .7], [M('h5b', join([cyl(.168, .05, 24), { y: .16, rx: -.06 }])), '#ff3b4e', .3]],
    [[M('h6a', join([lathe(Array.from({ length: 8 }, (_, i) => { const a = i / 7 * Math.PI / 2; return [.218 * Math.cos(a), .2 * Math.sin(a)]; }), 24), { y: .05 }], [tube(Array.from({ length: 20 }, (_, i) => [.22 * Math.cos(i / 20 * TAU), .055, .22 * Math.sin(i / 20 * TAU)]), .017, true), {}], [ball(.035), { y: .25 }])), '#f0b548', .9, 1], [M('h6b', join(...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => [sized(ball(.06, 10, 8), .28, 2.2 - k * .4, .8), { x: s * .235, y: .17 - k * .035, z: -.02 - k * .055, rx: -.5 - k * .3 }])))), '#f4f1ea', .3]],
    [[M('h7a', join([lathe([[.165, 0], [.185, 0], [.2, .1], [.185, .1], [.17, .01]], 28), { y: .12 }], ...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * TAU; return [lathe([[.038, 0], [0, .12]], 8), { x: Math.sin(a) * .192, z: Math.cos(a) * .192, y: .21 }]; }))), '#f0b548', .95, 1], [M('h7b', ring(7, (i, a) => [ball(.022, 8, 6), { x: Math.sin(a) * .192, z: Math.cos(a) * .192, y: .335 }])), '#ff2e93', .8, 0, .7]]];
  return kit;
}

// ---------- artwork ----------
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; if (f) f(c.getContext('2d'), w, h); return c; };
const neon = (x, text, cx, cy, px, color, font = ARC, max) => { x.save(); x.font = `${px}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.shadowColor = color; x.shadowBlur = px * .35; x.fillStyle = color; x.fillText(text, cx, cy, max); x.fillText(text, cx, cy, max); x.shadowBlur = 0; x.fillStyle = '#ffffff'; x.globalAlpha = .72; x.fillText(text, cx, cy, max); x.restore(); };
const goldText = (x, text, cx, cy, px, max, font = '900 ' + '%px ' + GOD) => { x.save(); x.font = font.replace('%', px); x.textAlign = 'center'; x.textBaseline = 'middle'; const g = x.createLinearGradient(0, cy - px / 2, 0, cy + px / 2); g.addColorStop(0, '#fff3c4'); g.addColorStop(.45, '#ffc94d'); g.addColorStop(.55, '#d98a1c'); g.addColorStop(1, '#ffe08a'); x.lineJoin = 'round'; x.strokeStyle = '#5a2a08'; x.lineWidth = px * .09; x.strokeText(text, cx, cy, max); x.fillStyle = g; x.fillText(text, cx, cy, max); x.restore(); };
const speck = (x, w, h, n, a, s = 2) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${i % 2 ? '0,0,0' : '255,255,255'},${a})`; x.fillRect(Math.random() * w, Math.random() * h, s, s); } };
const GAMES = { racer: [PAL.pink, PAL.cyan], stars: [PAL.cyan, PAL.violet], hoops: [PAL.orange, PAL.sun], alley: [PAL.lime, PAL.cyan], bonk: [PAL.sun, PAL.red], claw: [PAL.violet, PAL.pink] };
/* Little moving pictures, used on cabinet screens. t in seconds, drawn in a 256 by 192 space */
const ATTRACT = {
  racer(x, t) { const g = x.createLinearGradient(0, 0, 0, 192); g.addColorStop(0, '#12063a'); g.addColorStop(.5, '#d42a86'); g.addColorStop(.51, '#0b0624'); g.addColorStop(1, '#1a0b45'); x.fillStyle = g; x.fillRect(0, 0, 256, 192); x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(128, 84, 34, Math.PI, 0); x.fill();
    x.strokeStyle = '#25e6ff'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { const k = ((i + t * 3) % 9) / 9, y = 96 + 96 * k * k; x.globalAlpha = k; x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke(); } x.globalAlpha = 1; for (let i = -6; i <= 6; i++) { x.beginPath(); x.moveTo(128 + i * 6, 96); x.lineTo(128 + i * 52, 192); x.stroke(); }
    const c = 128 + Math.sin(t * 1.3) * 46; x.fillStyle = '#ff3b4e'; x.fillRect(c - 28, 152, 56, 20); x.fillRect(c - 18, 140, 36, 14); x.fillStyle = '#ffe9a8'; x.fillRect(c - 26, 157, 12, 6); x.fillRect(c + 14, 157, 12, 6); },
  stars(x, t) { x.fillStyle = '#050318'; x.fillRect(0, 0, 256, 192); for (let i = 0; i < 40; i++) { x.fillStyle = i % 3 ? '#8f8bd8' : '#fff'; x.fillRect((i * 73) % 256, (i * 41 + t * (20 + i % 5 * 14)) % 192, 2, 2); }
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const X = 40 + i * 34 + Math.sin(t * 1.5) * 16, Y = 28 + r * 26; x.fillStyle = ['#ff2e93', '#b6ff3a', '#ffd23f'][r]; x.beginPath(); x.moveTo(X, Y - 8); x.lineTo(X + 11, Y + 2); x.lineTo(X + 5, Y + 9); x.lineTo(X - 5, Y + 9); x.lineTo(X - 11, Y + 2); x.fill(); }
    const s = 128 + Math.sin(t * .9) * 70; x.fillStyle = '#25e6ff'; x.beginPath(); x.moveTo(s, 156); x.lineTo(s + 14, 180); x.lineTo(s, 174); x.lineTo(s - 14, 180); x.fill(); x.fillStyle = '#fff'; for (let i = 0; i < 4; i++) x.fillRect(s - 1.5, 150 - ((t * 140 + i * 40) % 150), 3, 12); },
  hoops(x, t) { x.fillStyle = '#3a1206'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#fff4e0'; x.fillRect(84, 22, 88, 56); x.strokeStyle = '#ff3b4e'; x.lineWidth = 5; x.strokeRect(110, 42, 36, 26); x.beginPath(); x.ellipse(128, 86, 24, 6, 0, 0, TAU); x.stroke(); const k = (t * .8) % 1, X = 60 + 68 * Math.min(1, k * 1.25), Y = 180 - 150 * Math.sin(Math.min(1, k * 1.25) * 2.3) + (k > .8 ? (k - .8) * 300 : 0); x.fillStyle = '#ff8a1f'; x.beginPath(); x.arc(X, Y, 15, 0, TAU); x.fill(); x.strokeStyle = '#5a2208'; x.lineWidth = 2; x.stroke(); },
  alley(x, t) { x.fillStyle = '#07231c'; x.fillRect(0, 0, 256, 192); for (const [r, c] of [[64, '#25e6ff'], [46, '#ffd23f'], [28, '#ff2e93'], [12, '#b6ff3a']]) { x.fillStyle = c; x.globalAlpha = .35 + .3 * Math.sin(t * 4 - r / 12); x.beginPath(); x.arc(128, 78, r, 0, TAU); x.fill(); } x.globalAlpha = 1; x.fillStyle = '#f4efe2'; const k = (t * .7) % 1; x.beginPath(); x.arc(128, 180 - k * 104, 13 - k * 5, 0, TAU); x.fill(); },
  bonk(x, t) { x.fillStyle = '#3d2d06'; x.fillRect(0, 0, 256, 192); for (let i = 0; i < 6; i++) { const X = 50 + i % 3 * 78, Y = 74 + (i / 3 | 0) * 78, up = Math.max(0, Math.sin(t * 3 + i * 2.1)); x.fillStyle = '#120c02'; x.beginPath(); x.ellipse(X, Y, 28, 10, 0, 0, TAU); x.fill(); x.fillStyle = ['#ff2e93', '#25e6ff', '#b6ff3a'][i % 3]; x.beginPath(); x.ellipse(X, Y - up * 24, 20, 6 + up * 24, 0, Math.PI, 0); x.fill(); if (up > .4) { x.fillStyle = '#120c02'; x.fillRect(X - 9, Y - up * 34, 5, 7); x.fillRect(X + 4, Y - up * 34, 5, 7); } } },
  claw(x, t) { x.fillStyle = '#240a3d'; x.fillRect(0, 0, 256, 192); for (let i = 0; i < 9; i++) { x.fillStyle = ['#ff2e93', '#25e6ff', '#ffd23f', '#b6ff3a'][i % 4]; x.beginPath(); x.arc(24 + i * 27, 172 - i % 2 * 14, 19, 0, TAU); x.fill(); } const X = 128 + Math.sin(t) * 80, d = 50 + Math.max(0, Math.sin(t * 1.7)) * 56; x.strokeStyle = '#dfe4f2'; x.lineWidth = 4; x.beginPath(); x.moveTo(X, 0); x.lineTo(X, d); x.moveTo(X, d); x.lineTo(X - 16, d + 14); x.lineTo(X - 9, d + 30); x.moveTo(X, d); x.lineTo(X + 16, d + 14); x.lineTo(X + 9, d + 30); x.stroke(); }
};
return { PAL, ARC, GOD, BODY, geo, quad, box, poly, tube, lathe, ball, cyl, pill, bend, sized, join, star, plate, BOLT, SHIRTS, SKINS, HAIR, figure, cv, neon, goldText, speck, GAMES, ATTRACT, TAU };
})();
