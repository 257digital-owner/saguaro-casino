/* Shapes, sign artwork and characters for the hall. Pure construction: world.js lights it and runs it. */
window.Build = (function () {
'use strict';
const G = window.GL3, TAU = Math.PI * 2;
const PAL = { cyan: '#25e6ff', pink: '#ff2e93', violet: '#8b5cff', lime: '#b6ff3a', orange: '#ff8a1f', sun: '#ffd23f', red: '#ff3b4e', gold: '#f0b548', marble: '#efe9dd', wine: '#4a1230', royal: '#241a63', ink: '#0d0a1c', steel: '#8f95a8' };
const ARC = '"Hall Arcade", "Century Gothic", "Arial Black", sans-serif', GOD = '"Hall Godz", Palatino, Georgia, serif', BODY = '"Hall Text", system-ui, sans-serif';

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
function smooth(g) { // work the shading out again after a shape has been bent
  const acc = new Map(), key = (i) => [0, 1, 2].map((k) => Math.round(g.v[i * 8 + k] * 2e4)).join(), P = (i) => g.v.slice(i * 8, i * 8 + 3);
  for (let i = 0; i < g.ix.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => g.ix[i + k]), A = P(a), n = G.cross(P(b).map((v, k) => v - A[k]), P(c).map((v, k) => v - A[k])); for (const q of [a, b, c]) { const k = key(q), o = acc.get(k) || [0, 0, 0], s = n[0] * g.v[q * 8 + 3] + n[1] * g.v[q * 8 + 4] + n[2] * g.v[q * 8 + 5] < 0 ? -1 : 1; acc.set(k, o.map((v, j) => v + n[j] * s)); } }
  for (let i = 0; i < g.v.length / 8; i++) { const n = G.norm(acc.get(key(i)) || [0, 1, 0]); g.v[i * 8 + 3] = n[0]; g.v[i * 8 + 4] = n[1]; g.v[i * 8 + 5] = n[2]; } return g;
}
const star = (r, q, n = 5, d = .05) => { const pts = Array.from({ length: n * 2 }, (_, i) => { const a = i / n / 2 * TAU + Math.PI / 2, k = i % 2 ? q : r; return [k * Math.cos(a), k * Math.sin(a)]; }); return plate(pts, d); };
function plate(pts, d) { // a flat shape cut from board d thick, facing +z
  const f = pts.map(([x, y]) => [x, y, d / 2]), b = pts.map(([x, y]) => [x, y, -d / 2]), list = [[poly(f, [0, 0, 1]), {}], [poly(b, [0, 0, -1]), {}]];
  pts.forEach((p, i) => { const j = (i + 1) % pts.length; list.push([quad(b[i], b[j], f[j], f[i]), {}]); }); return join(...list);
}
const BOLT = [[.10, .5], [-.26, -.06], [-.03, -.06], [-.14, -.5], [.28, .1], [.05, .1], [.22, .5]];

// ---------- people: jointed figures about 1.75 tall ----------
const SHIRTS = ['#ff2e93', '#12b5d6', '#7a48ff', '#ffa51f', '#2fbf5f', '#ff4d2e', '#2450f0', '#ece8df'], SKINS = ['#f3c6a5', '#dfa074', '#bd7a48', '#935430', '#693a22', '#452717'], HAIR = ['#4a2a18', '#1d1412', '#c98f33', '#0f0d10', '#8a2f1f', '#d8d2c8'], TRIM = ['#2a0b22', '#0b1f3a', '#ffd23f', '#1a1430', '#ffffff', '#1a1430', '#ff8a1f', '#7a48ff'];
const STYLES = ['Short', 'Curly', 'Long', 'Bun', 'Spiky', 'Buzz', 'Ponytail', 'Bob'];
let shapes = null, kit = null;
function figureShapes() {
  if (shapes) return shapes; const S = shapes = {}, arcPts = (r, a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n, r));
  S.torso = sized(join([lathe([[0, 0], [.15, .0], [.178, .025], [.172, .10], [.176, .22], [.198, .36], [.206, .43], [.192, .50], [.15, .555], [.09, .585], [.07, .62], [0, .63]], 28), {}]), 1.04, 1, .72);
  S.hem = sized(lathe([[.170, -.005], [.186, .005], [.188, .045], [.174, .055]], 28), 1.04, 1, .73); S.zip = join([box(.012, .46, .012, .004), { y: .05, z: .127, rx: .035 }], [box(.03, .03, .012, .005), { y: .47, z: .142 }]);
  S.pockets = join(...[-1, 1].map((q) => [box(.085, .012, .012, .004), { x: q * .092, y: .15, z: .117, ry: q * .38, rz: q * .35 }])); S.stripe = sized(lathe([[.196, .295], [.2075, .30], [.2115, .345], [.206, .352]], 28), 1.04, 1, .725);
  S.hood = join([sized(tube(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU; return [Math.cos(a) * .115, .56 + Math.sin(a) * -.02, Math.sin(a) * .105]; }), .034, true, 9), 1, 1, .92), {}], [sized(ball(.115, 16, 10), 1, .8, .55), { y: .52, z: -.115 }]); S.neck = join([cyl(.062, .12, 16), { y: .57 }]);
  S.hips = sized(lathe([[0, -.10], [.12, -.095], [.168, -.03], [.17, .05], [.155, .07]], 24), 1.03, 1, .74); S.belt = sized(lathe([[.168, .035], [.178, .04], [.178, .07], [.165, .075]], 26), 1.03, 1, .745);
  S.head = join([sized(ball(.168, 28, 20), 1, 1.1, 1.04), { y: .02 }], [sized(ball(.118, 22, 14), 1.02, .85, .95), { y: -.085, z: .028 }]); S.nose = join([sized(ball(.024, 12, 9), .85, 1, 1), { y: -.028, z: .178 }]); S.ears = join(...[-1, 1].map((q) => [sized(ball(.036, 12, 9), .45, 1, .75), { x: q * .168, y: -.005, rz: q * -.12 }]));
  S.white = join(...[-1, 1].map((q) => [sized(ball(.031, 14, 10), 1, 1.12, .55), { x: q * .062, y: .02, z: .155 }])); S.iris = join(...[-1, 1].map((q) => [sized(ball(.0195, 12, 9), 1, 1.12, .6), { x: q * .060, y: .02, z: .168 }])); S.glint = join(...[-1, 1].map((q) => [ball(.0055, 6, 5), { x: q * .060 + .007, y: .029, z: .1795 }]));
  S.brows = join(...[-1, 1].map((q) => [tube([[q * .033, .068, .166], [q * .062, .078, .160], [q * .094, .068, .143]], .0075, false, 6), {}])); S.mouth = tube(arcPts(1, -.72, .72, 8, (a) => [Math.sin(a) * .052, -.112 + (1 - Math.cos(a)) * .055, .152 - Math.abs(a) * .012]), .0062, false, 6);
  S.upper = join([pill(.066, .30, .055, 16), { y: -.26 }]); S.fore = join([pill(.056, .27, .046, 16), { y: -.225 }]); S.cuff = join([lathe([[.044, 0], [.056, .004], [.057, .034], [.05, .04]], 18), { y: -.235 }]);
  S.hand = join([sized(ball(.046, 14, 10), .72, 1.05, 1), { y: -.268 }], [sized(ball(.036, 12, 9), .62, 1.35, 1.05), { y: -.315, z: .004 }], [pill(.0155, .06, .014, 8), { y: -.262, z: .036, rx: 2.5 }]);
  S.thigh = join([pill(.088, .47, .07, 18), { y: -.41 }]); S.shin = join([pill(.069, .38, .056, 18), { y: -.345 }]); S.ankle = join([lathe([[.056, 0], [.069, .004], [.069, .036], [.06, .042]], 18), { y: -.33 }]);
  S.shoe = join([sized(ball(.07, 16, 10), .86, .82, 1.15), { y: -.352, z: -.005 }], [sized(ball(.062, 16, 10), .92, .68, 1.5), { y: -.372, z: .085 }]); S.sole = join([bend(box(.125, .032, .27, .014), (x, y, z) => [x * (1 - .16 * Math.max(0, z / .135) ** 2 - .1 * Math.max(0, -z / .135) ** 2), y + Math.max(0, z - .07) * .16, z]), { y: -.42, z: .045 }]); S.lace = join(...[0, 1, 2].map((i) => [tube([[-.03, -.322 - i * .011, .045 + i * .024], [0, -.309 - i * .011, .046 + i * .024], [.03, -.322 - i * .011, .045 + i * .024]], .0048, false, 5), {}]));
  // hair
  const cap = (r, lo, tilt, y = .03, sy = 1.12) => [sized(lathe(Array.from({ length: 10 }, (_, i) => { const a = lo + i / 9 * (Math.PI / 2 - lo); return [r * Math.cos(a), r * Math.sin(a)]; }), 28), 1, sy, 1.05), { rx: tilt, y }], blob = (r, x, y, z, a = 1, b = 1, c = 1) => [sized(ball(r, 14, 10), a, b, c), { x, y, z }];
  const under = [sized(lathe(Array.from({ length: 7 }, (_, i) => { const a = -.55 + i / 6 * 1.15; return [.176 * Math.cos(a), .176 * Math.sin(a)]; }), 28), 1, 1.12, 1.05), { rx: -.62, y: .015, z: -.006 }];
  S.under = join(under); S.hair0 = join(cap(.178, -.05, -.36), under, blob(.062, -.07, .165, .095, 1.3, .8, 1.1), blob(.068, .015, .182, .105, 1.35, .85, 1.1), blob(.055, .09, .165, .09, 1.1, .8, 1));
  S.hair1 = join(cap(.172, -.05, -.4), under, ...Array.from({ length: 46 }, (_, i) => { const y = 1 - (i + .5) / 46 * 1.25, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; const z = Math.cos(a) * r; return z > .55 && y < .5 ? null : blob(.052, Math.sin(a) * r * .185, .04 + y * .2, z * .185 - .012); }).filter(Boolean));
  S.hair2 = join(cap(.181, -.12, -.3), under, [sized(pill(.15, .5, .12, 20), 1.12, 1, .5), { y: -.36, z: -.1 }], ...[-1, 1].map((q) => [sized(pill(.05, .34, .035, 12), .7, 1, 1.25), { x: q * .165, y: -.19, z: .03 }]), blob(.075, -.06, .165, .085, 1.5, .7, 1), blob(.07, .07, .165, .085, 1.4, .7, 1));
  S.hair3 = join(cap(.178, -.05, -.38), under, blob(.082, 0, .235, -.05), [tube(Array.from({ length: 14 }, (_, i) => [Math.cos(i / 14 * TAU) * .05, .19, -.04 + Math.sin(i / 14 * TAU) * .05]), .014, true), {}]);
  S.hair4 = join(cap(.176, -.02, -.4), under, ...Array.from({ length: 19 }, (_, i) => { const a = i * 2.4, r = .02 + i / 19 * .15; return [lathe([[.036, 0], [.022, .06], [0, .13]], 9), { x: Math.sin(a) * r, y: .20 - r * r * 3.4, z: Math.cos(a) * r * .9 - .005, rx: Math.cos(a) * r * 5 + .15, rz: -Math.sin(a) * r * 5 }]; }));
  S.hair5 = join(cap(.1735, -.02, -.36), under); S.hair6 = join(cap(.178, -.05, -.36), under, blob(.05, 0, .13, -.19), [sized(pill(.062, .36, .025, 14), 1, 1, .8), { y: -.2, z: -.235, rx: -.12 }], blob(.06, -.05, .172, .1, 1.5, .7, 1));
  S.hair7 = join(cap(.183, -.12, -.24), [sized(lathe([[.172, -.15], [.196, -.13], [.192, .02], [.17, .07]], 28), 1, 1, 1), { z: -.022 }], ...[-3, -2, -1, 0, 1, 2, 3].map((i) => blob(.034, i * .036, .098 - Math.abs(i) * .004, .16 - Math.abs(i) * .012, 1, 1.5, .7)));
  S.beard = join([sized(ball(.112, 18, 12), 1.05, 1.0, .72), { y: -.135, z: .058 }], ...[-2, -1, 0, 1, 2].map((i) => blob(.034, i * .038, -.205 + Math.abs(i) * .02, .098, 1, 1.5, .9)), [tube([[-.06, -.082, .15], [0, -.07, .176], [.06, -.082, .15]], .016, false, 7), {}]);
  // robes for the dealers
  S.robe = sized(smooth(bend(lathe([[.16, .09], [.172, 0], [.19, -.2], [.225, -.62], [.235, -.73], [.225, -.74]].reverse(), 60), (x, y, z) => { const a = Math.atan2(z, x), k = 1 + (y < .05 ? Math.min(1, (.05 - y) * 2.2) : 0) * .085 * Math.sin(a * 11); return [x * k, y, z * k]; })), 1.02, 1, .82); S.drape = join([sized(tube(Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU; return [Math.cos(a) * .205, .29 + Math.cos(a) * .235, Math.sin(a) * .205]; }), .042, true, 9), 1, 1, .74), {}]); S.sash = join([sized(tube(Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU; return [Math.cos(a) * .216, .245 + Math.cos(a) * .225, Math.sin(a) * .216]; }), .014, true, 8), 1, 1, .76), {}], [sized(tube(Array.from({ length: 26 }, (_, i) => [Math.cos(i / 26 * TAU) * .186, .055, Math.sin(i / 26 * TAU) * .186]), .017, true, 8), 1, 1, .74), {}], [ball(.03, 14, 10), { x: .165, y: .5, z: .06 }]); S.armlet = join([lathe([[.058, 0], [.069, .003], [.069, .03], [.06, .034]], 18), { y: -.13 }]);
  // headgear
  const leaf = sized(ball(.05, 10, 7), .46, 1.15, .24), ring = (n, f) => join(...Array.from({ length: n }, (_, i) => f(i, i / n * TAU))), R = (r, y, t, n = 26) => tube(Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * r, y, Math.sin(i / n * TAU) * r * 1.04]), t, true);
  S.h1a = join([sized(lathe(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI / 2; return [.19 * Math.cos(a), .165 * Math.sin(a)]; }), 26), 1, 1, 1.05), { y: .07 }], [bend(sized(cyl(.135, .016, 26), 1, 1, .95), (x, y, z) => [x, y - x * x * 1.2, z]), { y: .075, z: .16, rx: .16 }]); S.h1b = join([ball(.017, 10, 7), { y: .238 }], [tube([[-.07, .11, .19], [0, .125, .2], [.07, .11, .19]], .008), {}]);
  S.h2a = join([tube(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI; return [.192 * Math.cos(a), .02 + .225 * Math.sin(a), 0]; }), .017), {}], ...[-1, 1].map((q) => [cyl(.066, .05, 24, .058), { x: q * .172, y: -.005, rz: -q * Math.PI / 2 }])); S.h2b = join(...[-1, 1].map((q) => [tube(Array.from({ length: 18 }, (_, i) => [0, Math.cos(i / 18 * TAU) * .043, Math.sin(i / 18 * TAU) * .043]), .008, true, 6), { x: q * .224, y: -.005 }]));
  S.h3a = join([lathe([[.118, 0], [.085, .13], [0, .36]], 26), { y: .165 }]); S.h3b = join([ball(.04, 14, 10), { y: .53 }], [R(.12, .17, .017), {}], ...Array.from({ length: 9 }, (_, i) => { const a = i * 2.2, q = i / 9; return [ball(.014, 8, 6), { x: Math.sin(a) * (.112 - q * .085), y: .2 + q * .24, z: Math.cos(a) * (.112 - q * .085) }]; }));
  S.h4 = ring(24, (i, a) => [leaf, { x: Math.sin(a) * .184, z: Math.cos(a) * .19, y: .085 + (i % 2) * .032, ry: a, rz: i % 2 ? .78 : -.78 }]);
  S.h5a = join([lathe([[0, 0], [.255, 0], [.262, .014], [.155, .022], [.148, .15], [.166, .31], [.158, .325], [0, .32]], 32), { y: .135, rx: -.07 }]); S.h5b = join([lathe([[.153, .025], [.158, .03], [.153, .075], [.148, .08]], 30), { y: .135, rx: -.07 }]);
  S.h6a = join([sized(lathe(Array.from({ length: 10 }, (_, i) => { const a = i / 9 * Math.PI / 2; return [.194 * Math.cos(a), .19 * Math.sin(a)]; }), 28), 1, 1, 1.05), { y: .06 }], [R(.196, .065, .014), {}], [box(.03, .1, .014, .005), { y: -.02, z: .2 }], [sized(tube(Array.from({ length: 12 }, (_, i) => { const a = -.4 + i / 11 * 2.6; return [0, .07 + Math.sin(a) * .2, Math.cos(a) * .21]; }), .012), 1, 1, 1), {}]); S.h6b = join(...[-1, 1].flatMap((q) => [0, 1, 2, 3].map((k) => [sized(ball(.055, 12, 8), .24, 2.3 - k * .42, .62), { x: q * .208, y: .2 - k * .036, z: -.02 - k * .045, rx: -.45 - k * .28, rz: q * -.14 }])));
  S.h7a = join([lathe([[.158, 0], [.176, .004], [.188, .085], [.182, .09], [.166, .012]], 34), { y: .125 }], ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return [sized(lathe([[.036, 0], [.012, .07], [0, .11]], 10), 1, 1, .5), { x: Math.sin(a) * .182, z: Math.cos(a) * .182, y: .205, ry: a }]; }), [R(.178, .135, .011), {}]); S.h7b = ring(8, (i, a) => [ball(.0185, 10, 8), { x: Math.sin(a) * .184, z: Math.cos(a) * .184, y: .325 }]); S.h7c = ring(8, (i, a) => [sized(ball(.02, 10, 8), 1, 1.2, .5), { x: Math.sin(a + .39) * .184, z: Math.cos(a + .39) * .184, y: .175, ry: a + .39 }]);
  return S;
}
const HAT_PARTS = [[], [['h1a', '#ff2e93', .3], ['h1b', '#ffffff', .4]], [['h2a', '#15122a', .75], ['h2b', '#25e6ff', .4, 0, 1.3]], [['h3a', '#7a48ff', .55], ['h3b', '#ffd23f', .5]], [['h4', '#f0b548', .88, 1]], [['h5a', '#121019', .8], ['h5b', '#d8283c', .5]], [['h6a', '#f0b548', .9, 1], ['h6b', '#f6f2ea', .35]], [['h7a', '#f0b548', .95, 1], ['h7b', '#ff2e93', .9, 0, .5], ['h7c', '#25a8ff', .95, 0, .4]]];
function figure(mesh) { if (!kit) { const S = figureShapes(); kit = {}; for (const k in S) kit[k] = mesh('fig_' + k, () => S[k]); } return kit; }
/* One figure as a list of [shape, matrix, colour, gloss, metal, light]. o: look, god (0 none, 1 to 4), step, go (0 to 1 walking), t seconds, arms */
function pose(root, o) {
  const out = [], M = (m, p) => G.mul(m, G.model({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, ...p })), add = (k, m, c, g = .25, mt = 0, e = 0) => out.push([k, m, c, g, mt, e]);
  const { look: L, god = 0, step = 0, go = 0, t = 0, arms = '' } = o, S = Math.sin(step), breath = Math.sin(t * 1.8 + (o.id || 0)) * .004, bob = Math.abs(Math.cos(step)) * .03 * go, shirt = SHIRTS[L[0]] || SHIRTS[0], trim = TRIM[L[0]] || TRIM[0], skin = SKINS[L[1]] || SKINS[0], white = '#f3eee2', gold = '#f0b548', old = god === 1 || god === 4;
  const hip = M(root, { y: .815 + bob - .025 * go, ry: S * .07 * go }), chest = M(hip, { y: .02 + breath, rx: .09 * go, ry: -S * .16 * go }), head = M(chest, { y: .755, rx: -.06 * go + Math.sin(t * .8 + (o.id || 0)) * .03 * (1 - go), ry: S * .08 * go + Math.sin(t * .45 + (o.id || 0) * 2) * .16 * (1 - go) });
  add('torso', chest, god ? white : shirt, .3); add('neck', chest, skin); if (god) { add('robe', hip, white, .15); add('drape', chest, ['#4a24c0', '#a01f38', '#1b6b8a', '#6a22c9'][god - 1] || '#4a24c0', .25); add('sash', chest, gold, .85, 1); } else { add('hem', chest, trim, .25); add('zip', chest, '#d9dde8', .8, 1); add('pockets', chest, trim, .3); add('stripe', chest, trim === '#ffffff' ? '#ffffff' : L[0] === 7 ? '#ff2e93' : '#ffffff', .3); add('hood', chest, shirt, .25); add('hips', hip, '#1c1a30', .25); add('belt', hip, '#0f0d18', .5); }
  for (const q of [-1, 1]) {
    if (!god) { const f = -S * q, th = M(hip, { x: q * .088, y: -.03, rx: f * .62 * go }), kn = M(th, { y: -.405, rx: (Math.max(0, Math.cos(step) * q) * .95 + .12) * go }); add('thigh', th, '#1c1a30', .22); add('shin', kn, '#1c1a30', .22); add('ankle', kn, '#2b2846', .25); add('shoe', kn, '#f4f2ee', .5); add('sole', kn, shirt, .45); add('lace', kn, trim, .3); }
    let a = { rx: S * q * .55 * go - .05, rz: q * (.13 + .03 * go) }, e = -.22 - .55 * go; if (arms === 'deal') { a = { rx: -.52 + Math.sin(t * 1.3 + q) * .08, rz: q * .16, ry: -q * .2 }; e = -1.05 + Math.sin(t * 1.3 + q * 2) * .16; } if (arms === 'wave' && q > 0) { a = { rx: -.1, rz: 2.35 }; e = 0; } if (arms === 'raise' && q > 0) { a = { rx: -.35, rz: 2.5 }; e = -.3; }
    const up = M(chest, { x: q * .222, y: .485, ...a }), el = M(up, { y: -.262, rx: e, rz: arms === 'wave' && q > 0 ? Math.sin(t * 10) * .45 + .2 : 0 }); add('upper', up, god ? skin : shirt, .28); add('fore', el, god ? skin : shirt, .28); add('hand', el, skin, .3); if (god) add('armlet', up, gold, .88, 1); else add('cuff', el, trim, .3);
  }
  add('head', head, skin, .32); add('nose', head, skin, .34); add('ears', head, skin, .28); add('white', head, '#f8f6f2', .7); add('iris', head, ['#3a2416', '#1f3f5c', '#2c4a2a'][(L[0] + L[1]) % 3], .9); add('glint', head, '#ffffff', .5, 0, 1.2); const st = L[3] ?? 0, hc = old ? '#e9e5dc' : HAIR[(st * 2 + L[1]) % 6], h = L[2]; add('brows', head, old ? '#d8d2c6' : HAIR[(st * 2 + L[1]) % 6] === '#d8d2c8' ? '#8a8276' : hc, .2); add('mouth', head, '#7c2f33', .35); if (old) add('beard', head, '#efeae0', .15);
  add([1, 3, 5, 6].includes(h) ? (st === 2 || st === 6 ? 'hair' + st : 'under') : 'hair' + st, head, hc, .38); for (const q of HAT_PARTS[h] || []) add(q[0], head, q[1], q[2], q[3] || 0, q[4] || 0);
  return out;
}

// ---------- artwork ----------
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; if (f) f(c.getContext('2d'), w, h); return c; };
const neon = (x, text, cx, cy, px, color, font = ARC, max) => { x.save(); x.font = `700 ${px}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = x.lineCap = 'round'; x.shadowColor = color; x.shadowBlur = px * .3; x.strokeStyle = color; x.lineWidth = px * .085; x.strokeText(text, cx, cy, max); x.strokeText(text, cx, cy, max); x.shadowBlur = px * .1; x.lineWidth = px * .035; x.strokeStyle = '#ffffff'; x.strokeText(text, cx, cy, max); x.shadowBlur = 0; x.globalAlpha = .22; x.fillStyle = color; x.fillText(text, cx, cy, max); x.restore(); };
const goldText = (x, text, cx, cy, px, max, font = '700 ' + '%px ' + GOD) => { x.save(); x.font = font.replace('%', px); x.textAlign = 'center'; x.textBaseline = 'middle'; const g = x.createLinearGradient(0, cy - px / 2, 0, cy + px / 2); g.addColorStop(0, '#fff3c4'); g.addColorStop(.45, '#ffc94d'); g.addColorStop(.55, '#d98a1c'); g.addColorStop(1, '#ffe08a'); x.lineJoin = 'round'; x.strokeStyle = '#5a2a08'; x.lineWidth = px * .09; x.strokeText(text, cx, cy, max); x.fillStyle = g; x.fillText(text, cx, cy, max); x.restore(); };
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
return { PAL, ARC, GOD, BODY, geo, quad, box, poly, tube, lathe, ball, cyl, pill, bend, smooth, sized, join, star, plate, BOLT, SHIRTS, SKINS, HAIR, STYLES, figure, figureShapes, pose, cv, neon, goldText, speck, GAMES, ATTRACT, TAU };
})();
