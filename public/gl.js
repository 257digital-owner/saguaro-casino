/* The WebGL2 renderer behind every 3D view: shadowed, reflective materials in high dynamic range, then glow and film tone mapping. No libraries. */
window.GL3 = (function () {
'use strict';
// ---------- matrices (column-major) ----------
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
const ortho = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lookAt = (eye, at, up = [0, 1, 0]) => { const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); };
function model(p) { // translate * Ry * Rx * Rz * scale
  const cx = Math.cos(p.rx), sx = Math.sin(p.rx), cy = Math.cos(p.ry), sy = Math.sin(p.ry), cz = Math.cos(p.rz), sz = Math.sin(p.rz), s = p.s;
  return new Float32Array([(cy * cz + sy * sx * sz) * s, cx * sz * s, (-sy * cz + cy * sx * sz) * s, 0, (-cy * sz + sy * sx * cz) * s, cx * cz * s, (sy * sz + cy * sx * cz) * s, 0, sy * cx * s, -sx * s, cy * cx * s, 0, p.x, p.y, p.z, 1]);
}

// ---------- geometry ----------
function Geo() {
  const v = [], ix = [];
  return {
    v, ix,
    add(p, n, u = 0, w = 0) { v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, w); return v.length / 8 - 1; },
    tri(a, b, c) { ix.push(a, b, c); },
    quad(a, b, c, d) { ix.push(a, b, c, a, c, d); }
  };
}
function roundRect(w, d, r, k = 5) { // outline in x,z
  const o = [], c = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]];
  for (const [x, z, q] of c) for (let i = 0; i <= k; i++) { const a = (q + i / k) * Math.PI / 2; o.push([x + r * Math.cos(a), z + r * Math.sin(a)]); }
  return o;
}
function face(outline, y, up, box) { // flat polygon, texture mapped over its bounding box
  const g = Geo(), xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]);
  const [x0, x1, z0, z1] = box || [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const uv = (x, z) => [up ? (x - x0) / (x1 - x0) : (x1 - x) / (x1 - x0), (z - z0) / (z1 - z0)];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = [0, up ? 1 : -1, 0], c = g.add([cx, y, cz], n, ...uv(cx, cz));
  const ids = outline.map(([x, z]) => g.add([x, y, z], n, ...uv(x, z)));
  for (let i = 0; i < ids.length; i++) { const a = ids[i], b = ids[(i + 1) % ids.length]; up ? g.tri(c, b, a) : g.tri(c, a, b); }
  return g;
}
function wall(outline, y0, y1) {
  const g = Geo(), n = outline.length; let len = 0;
  for (let i = 0; i < n; i++) {
    const a = outline[i], b = outline[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-5) continue;
    const nx = (b[1] - a[1]) / d, nz = -(b[0] - a[0]) / d, nn = [nx, 0, nz];
    g.quad(g.add([a[0], y0, a[1]], nn, len, 1), g.add([a[0], y1, a[1]], nn, len, 0), g.add([b[0], y1, b[1]], nn, len + d, 0), g.add([b[0], y0, b[1]], nn, len + d, 1)); len += d;
  }
  return g;
}
function lathe(profile, seg = 48, planar = 0) { // profile: [radius, y] pairs, turned around the y axis
  const g = Geo(), rows = profile.length - 1;
  for (let j = 0; j < rows; j++) {
    const [r0, y0] = profile[j], [r1, y1] = profile[j + 1], d = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / d, ny = (r0 - r1) / d;
    for (let i = 0; i < seg; i++) {
      const q = [[r0, y0, i], [r1, y1, i], [r1, y1, i + 1], [r0, y0, i + 1]].map(([r, y, k]) => { const a = k / seg * Math.PI * 2, s = Math.sin(a), c = -Math.cos(a);
        const nl = norm([nr * s, ny, nr * c]); return g.add([r * s, y, r * c], nl, planar ? .5 + r * s / (2 * planar) : k / seg, planar ? .5 + r * c / (2 * planar) : (y === y0 ? 0 : 1)); });
      g.quad(...q);
    }
  }
  return g;
}
function sweep(path, r, seg = 12, squash = 1) { // padded rail: a round profile run along a closed x,z path
  const g = Geo(), n = path.length, rows = [];
  for (let i = 0; i <= n; i++) {
    const p = path[i % n], a = path[(i + n - 1) % n], b = path[(i + 1) % n], t = norm([b[0] - a[0], 0, b[1] - a[1]]), side = [t[2], 0, -t[0]], row = [];
    for (let k = 0; k <= seg; k++) { const q = k / seg * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
      row.push(g.add([p[0] + side[0] * c * r, s * r * squash, p[1] + side[2] * c * r], norm([side[0] * c, s / squash, side[2] * c]), i / n, k / seg)); }
    rows.push(row);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) g.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
  return g;
}
function sphere(r, a = 16, b = 12) { const p = []; for (let i = 0; i <= b; i++) { const q = -Math.PI / 2 + Math.PI * i / b; p.push([r * Math.cos(q), r * Math.sin(q)]); } return lathe(p, a); }

// ---------- renderer ----------
const BEND = `uniform vec3 bend; vec4 curve(vec4 w){ float d = min(w.z - 4., 0.); w.x += bend.x * d * d; w.y += bend.y * d * d; return w; }`;
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t; ${BEND}
uniform mat4 M, VP, L; out vec3 wn, wp; out vec2 uv; out vec4 lp; out float hy;
void main(){ vec4 w = M * vec4(p,1.); hy = w.y; lp = L * w; w = curve(w); wp = w.xyz; wn = mat3(M) * n; uv = t; gl_Position = VP * w; }`;
/* The room as a glossy surface sees it: a dark hall, two washes of coloured light and rows of ceiling lamps */
const ENV = `uniform vec3 envA, envB; uniform samplerCube room; uniform vec3 roomOn; // roomOn: strength, turn
vec3 env(vec3 r, float blur){
  if (roomOn.x > 0.) { float c = cos(roomOn.y), s = sin(roomOn.y); return textureLod(room, vec3(c * r.x + s * r.z, r.y, c * r.z - s * r.x), .6 + blur * 5.).rgb * roomOn.x; }
  float up = r.y * .5 + .5; vec3 c = mix(vec3(.02,.015,.03), vec3(.07,.06,.09), up);
  c += envA * (.10 + .5 * smoothstep(-.1, .9, -r.x) * smoothstep(.75, .0, abs(r.y - .12)));
  c += envB * (.10 + .5 * smoothstep(-.1, .9, r.x) * smoothstep(.75, .0, abs(r.y - .12)));
  if (r.y > .04) { vec2 q = r.xz / r.y; float w = mix(.05, .42, blur); vec2 g = abs(fract(q * .55 + .25) - .5);
    float lamp = smoothstep(.17 + w, .17 - w * .5, g.x) * smoothstep(.10 + w, .10 - w * .5, g.y); c += vec3(1.,.86,.66) * lamp * 2.6 * smoothstep(.04, .4, r.y) * mix(1., .4, blur); }
  return c; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 wn, wp; in vec2 uv; in vec4 lp; in float hy; out vec4 o; ${ENV}
uniform sampler2D tex; uniform sampler2DShadow sm; uniform vec4 col, fog; uniform vec3 eye, spot, amb; uniform float gloss, glow, clipY, metal, fogD;
void main(){
  if (abs(hy) > clipY) discard;
  vec4 base = texture(tex, uv); base.rgb = pow(base.rgb, vec3(2.2)); base *= col; if (base.a < .03) discard;
  vec3 N = normalize(wn), V = normalize(eye - wp); if (dot(N,V) < 0.) N = -N;
  vec3 K = normalize(vec3(-.45, 1., .5)), F = normalize(vec3(.8, .4, -.5)), B = normalize(vec3(-.6, .35, -.8));
  vec3 s = lp.xyz / lp.w * .5 + .5; float lit = 1.;
  if (s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1.) { lit = 0.; float e = 1.6 / 2048.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) lit += texture(sm, vec3(s.xy + vec2(i,j) * e, s.z - .0025)); lit /= 9.; }
  float pool = 1. - .8 * smoothstep(spot.x, spot.y, length(wp.xz));
  float nv = max(dot(N,V), 0.), fr = pow(1. - nv, 5.), rough = 1. - gloss;
  vec3 dif = base.rgb * (1. - .85 * metal);
  vec3 c = dif * amb * mix(.55, 1.25, N.y * .5 + .5) * mix(1., pool, .6);
  c += dif * (max(dot(N,K),0.) * lit * pool * vec3(1.55,1.38,1.12) + max(dot(N,F),0.) * envB * .42 + max(dot(N,B),0.) * envA * .42);
  vec3 H = normalize(K + V); float sp = pow(max(dot(N,H),0.), mix(12., 340., gloss * gloss));
  vec3 f0 = mix(vec3(.04), base.rgb, metal); vec3 fres = f0 + (max(vec3(gloss), f0) - f0) * fr;
  c += fres * sp * lit * mix(1.5, 30., gloss * gloss) * vec3(1.,.93,.8);
  c += env(reflect(-V, N), rough) * fres * mix(.25, 1.9, gloss) * mix(1., lit * .5 + .5, .5);
  c = mix(c, base.rgb * (1. + glow * 1.7), min(glow, 1.));
  if (fogD > 0.) c = mix(fog.rgb, c, exp(-pow(max(length(eye - wp) - fog.a, 0.) * fogD, 1.5)));
  o = vec4(c, base.a);
}`;
/* Full-screen passes */
const QVS = `#version 300 es
out vec2 uv; void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const DOWN = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec2 px; uniform float cut;
void main(){ vec3 c = texture(a, uv).rgb * 4.; for (int i = 0; i < 4; i++) c += texture(a, uv + vec2(i % 2 * 2 - 1, i / 2 * 2 - 1) * px).rgb; c /= 8.;
  if (cut > 0.) { float m = max(c.r, max(c.g, c.b)); c = min(c * smoothstep(cut, cut * 2.2, m), vec3(9.)); } o = vec4(c, 1.); }`;
const UP2 = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec2 px;
void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture(a, uv + vec2(i, j) * px).rgb * float((2 - abs(i)) * (2 - abs(j))); o = vec4(c / 16., 1.); }`;
const SKY = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform samplerCube room; uniform vec3 f, r, u, roomOn; uniform float lod;
void main(){ vec2 q = uv * 2. - 1.; vec3 d = normalize(f + r * q.x + u * q.y); float c = cos(roomOn.y), s = sin(roomOn.y); d = vec3(c * d.x + s * d.z, d.y, c * d.z - s * d.x); vec3 a = normalize(cross(d, vec3(0., 1., .01))), b = cross(a, d), m = vec3(0.); float w = .011 * exp2(lod); for (int i = 0; i < 14; i++) { float g = float(i) * 2.4, q = w * sqrt((float(i) + .5) / 14.); m += min(textureLod(room, d + (a * cos(g) + b * sin(g)) * q, lod * .55).rgb, vec3(4.)); } o = vec4(m / 14. * roomOn.z, 1.); }`;
/* Contact shadows: how much nearby geometry closes in on each point, from the depth buffer alone */
const AO = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform highp sampler2D a; uniform vec4 k; uniform vec2 px, tn; // k: near, far, radius, strength
float z(vec2 q){ float d = texture(a, q).r * 2. - 1.; return 2. * k.x * k.y / (k.y + k.x - d * (k.y - k.x)); }
vec3 at(vec2 q){ float d = z(q); return vec3((q * 2. - 1.) * tn * d, d); }
void main(){ vec3 P = at(uv); if (P.z > k.y * .7) { o = vec4(1.); return; }
  vec3 l = at(uv - vec2(px.x, 0.)), r = at(uv + vec2(px.x, 0.)), d = at(uv - vec2(0., px.y)), t = at(uv + vec2(0., px.y));
  vec3 dx = abs(r.z - P.z) < abs(P.z - l.z) ? r - P : P - l, dy = abs(t.z - P.z) < abs(P.z - d.z) ? t - P : P - d, N = normalize(cross(dy, dx)); if (N.z > 0.) N = -N;
  float R = k.z, scr = min(R / (P.z * tn.y) * .5, .16), ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, sum = 0.;
  for (int i = 0; i < 11; i++) { float q = (float(i) + .5) / 11., w = ang + float(i) * 2.4; vec2 s = uv + vec2(cos(w) * px.x / px.y, sin(w)) * scr * q; vec3 v = at(s) - P; float vv = dot(v, v), vn = dot(v, N); sum += max(vn - .012 * P.z * .3, 0.) / (vv + .0012 * R) * max(1. - vv / (R * R), 0.) * R; }
  o = vec4(clamp(1. - sum / 11. * k.w, 0., 1.)); }`;
const FINAL = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a, b, c; uniform float bloom, t, expo, vig, aoOn; uniform vec2 px, apx; uniform vec3 lo, hi;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main(){ vec3 m = texture(a, uv).rgb, n = texture(a, uv + vec2(px.x, 0.)).rgb + texture(a, uv - vec2(px.x, 0.)).rgb + texture(a, uv + vec2(0., px.y)).rgb + texture(a, uv - vec2(0., px.y)).rgb;
  vec3 d = m - n * .25; m = max(m + clamp(d * .55, -.12 * (m + .05), .12 * (m + .05)), 0.);
  if (aoOn > 0.) { float w = 0.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) w += texture(c, uv + (vec2(i, j) * 1.3 + .3) * apx).r; w /= 9.; float L = max(m.r, max(m.g, m.b)); m *= mix(vec3(w * w * .3 + w * .7), vec3(1.), smoothstep(.7, 2., L)); }
  m += texture(b, uv).rgb * bloom; vec2 q = uv - .5; m *= 1. - vig * dot(q, q) * 1.5; m = aces(m * expo); float g = dot(m, vec3(.3, .59, .11));
  m = mix(vec3(g), m, 1.04); m = mix(m, m * m * (3. - 2. * m), .22); m += lo * (1. - g) * (1. - g) * .06 + hi * g * g * .05; m = pow(clamp(m, 0., 1.), vec3(1. / 2.2));
  o = vec4(m + (fract(sin(dot(gl_FragCoord.xy + t, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .012, 1.); }`;
const DVS = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 M, L; void main(){ gl_Position = L * M * vec4(p,1.); }`;
const DFS = `#version 300 es
precision highp float; void main(){}`;

function create() {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; canvas.setAttribute('aria-hidden', 'true');
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const main = prog(VS, FS), depth = prog(DVS, DFS), down = prog(QVS, DOWN), up = prog(QVS, UP2), final = prog(QVS, FINAL), sky = prog(QVS, SKY), aop = prog(QVS, AO), none = gl.createVertexArray();

  // ---------- high dynamic range target, glow, tone mapping ----------
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), FMT = hdr ? gl.RGBA16F : gl.RGBA8;
  const coarse = matchMedia('(pointer:coarse)').matches, Q = { dpr: coarse ? 1.6 : 1.75, msaa: 4, mirror: coarse ? .5 : .65, ao: true, level: 2 };
  let T = null;
  const target = (w, h, d) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, FMT, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let r = null;
    if (d) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
    return { t, f, r, w, h, free() { gl.deleteTexture(t); gl.deleteFramebuffer(f); if (r) gl.deleteRenderbuffer(r); } }; };
  function targets(w, h) {
    if (T && T.w === w && T.h === h && T.msaa === Q.msaa && T.hasAo === Q.ao) return T;
    if (T) { gl.deleteFramebuffer(T.f); T.rb.forEach((r) => gl.deleteRenderbuffer(r)); T.color.free(); T.ao?.free(); if (T.depthTex) { gl.deleteTexture(T.depthTex); gl.deleteFramebuffer(T.depthFb); } T.chain.forEach((c) => c.free()); }
    const f = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()], n = Math.min(Q.msaa, gl.getParameter(gl.MAX_SAMPLES)); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    [[FMT, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([k, at], i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, k, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, rb[i]); });
    const chain = []; let a = w, b = h; for (let i = 0; i < 5; i++) { a = Math.max(4, a >> 1); b = Math.max(4, b >> 1); chain.push(target(a, b)); }
    let depthTex = null, depthFb = null, ao = null; if (Q.ao) { depthTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, depthTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); depthFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, depthFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); ao = target(Math.max(4, w >> 1), Math.max(4, h >> 1)); }
    return T = { w, h, f, rb, msaa: Q.msaa, ao, depthTex, depthFb, hasAo: Q.ao, color: target(w, h), chain };
  }
  function openFrame(bg) { const t = targets(canvas.width, canvas.height); gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); return t; }
  const quad = (p, from, to) => { gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform1i(p.u.a, 0); if (p.u.px) gl.uniform2f(p.u.px, 1 / from.w, 1 / from.h); };
  let aoTried = false;
  function closeFrame({ bloom = .8, expo = 1, vig = .9, cut = .95, lens = null, aoR = .4, aoK = 1, lo = [.1, 0, .35], hi = [.25, .12, 0] } = {}) { // lens: near, far, tan of half the view across and up
    const t = T; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.color.f); gl.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    const shade = t.ao && lens; if (shade) { gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.depthFb); if (!aoTried) while (gl.getError()); gl.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); if (!aoTried) { aoTried = true; if (gl.getError()) Q.ao = false; } }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(none); let from = t.color; const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (shade) { quad(aop, { t: t.depthTex, w: t.w, h: t.h }, t.ao); gl.uniform4f(aop.u.k, lens[0], lens[1], aoR, aoK); gl.uniform2f(aop.u.tn, lens[2], lens[3]); tri(); }
    t.chain.forEach((c, i) => { quad(down, from, c); gl.uniform1f(down.u.cut, i ? 0 : hdr ? cut : .8); tri(); from = c; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = t.chain.length - 1; i > 0; i--) { quad(up, t.chain[i], t.chain[i - 1]); tri(); } gl.disable(gl.BLEND);
    quad(final, t.color, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.chain[0].t); gl.uniform1i(final.u.b, 1); gl.uniform1f(final.u.bloom, bloom * .45); gl.uniform1f(final.u.t, performance.now() % 1000); gl.uniform1f(final.u.expo, expo); gl.uniform1f(final.u.vig, vig); gl.uniform3fv(final.u.lo, lo); gl.uniform3fv(final.u.hi, hi); gl.uniform1f(final.u.aoOn, shade ? 1 : 0); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shade ? t.ao.t : null); gl.uniform1i(final.u.c, 2); if (shade) gl.uniform2f(final.u.apx, 1 / t.ao.w, 1 / t.ao.h); tri(); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(null); gl.enable(gl.DEPTH_TEST);
  }

  const SM = 2048, smTex = gl.createTexture(), smFb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, smTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, smFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const meshes = new Map(), texes = new Map(), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function mesh(key, make) {
    let m = meshes.get(key); if (m) return m;
    const g = make(), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.v), gl.STATIC_DRAW);
    for (const [i, n, at] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, at); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.ix), gl.STATIC_DRAW);
    gl.bindVertexArray(null); m = { vao, n: g.ix.length }; meshes.set(key, m); return m;
  }
  function texture(key, make) { // make() returns a canvas
    let t = texes.get(key); if (t) return t;
    const img = make(); t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    texes.set(key, t); return t;
  }
  const white = () => texture('white', () => { const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 4, 4); return c; });
  const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2), memo = new Map(), rgb = (h) => { let c = memo.get(h); if (!c) memo.set(h, c = lin(h)); return c; };

  // ---------- scene ----------
  const nodes = new Map(); let seen = null, ticks = [], dirty = true, cam = { pitch: 1, fov: .6, at: [0, 0, 0], pts: [[-3, 0, -3], [3, 0, 3]], ext: 8 }, VP = persp(1, 1, 1, 100), eye = [0, 8, 8], size = [1, 1], after = [];
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's'];
  const pose = (p) => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, ...p });
  /* put(key, parts, target, opts): parts = [{mesh, tex, color, gloss, glow}], opts = {from, ms, delay, arc, parent} */
  function put(key, parts, target, o = {}) {
    let n = nodes.get(key); const to = pose(target); if (seen) seen.add(key);
    if (!n) {
      n = { pose: pose(o.from || target), to, parts, parent: o.parent || null, tw: null, isNew: true }; nodes.set(key, n);
      if (o.from) move(n, to, o);
    } else {
      n.parts = parts; n.parent = o.parent || null; n.isNew = false;
      if (KEYS.some((k) => Math.abs(n.to[k] - to[k]) > 1e-4)) move(n, to, o);
    }
    n.mat = o.mat || null; dirty = true; return n;
  }
  function move(n, to, o) { n.to = to; const ms = calm ? 1 : o.ms ?? 380; n.tw = { from: { ...n.pose }, t0: performance.now() + (calm ? 0 : o.delay || 0), ms, arc: o.arc || 0 }; }
  const begin = () => { seen = new Set(); };
  const end = () => { if (!seen) return; for (const k of nodes.keys()) if (!seen.has(k)) nodes.delete(k); seen = null; dirty = true; };
  let epoch = 0; const clear = () => { epoch++; nodes.clear(); ticks = []; seen = null; dirty = true; };
  const drop = (prefix) => { for (const k of [...nodes.keys()]) if (k.startsWith(prefix)) nodes.delete(k); dirty = true; };

  function frame() { // fit the camera so every fit point is on screen
    const asp = size[0] / size[1], pitch = cam.pitch, dir = [0, Math.sin(pitch), Math.cos(pitch)], proj = persp(cam.fov, asp, .5, 200);
    if (cam.eye) { eye = cam.eye; cam.look = null; VP = mul(persp(cam.fov, asp, .1, 260), lookAt(eye, cam.at)); dirty = true; return; }
    let lo = 2, hi = 150, view;
    const at = [...cam.at];
    for (let pass = 0; pass < 4; pass++) {
      lo = 2; hi = 150;
      for (let i = 0; i < 24; i++) {
        const d = (lo + hi) / 2; view = mul(proj, lookAt([at[0], at[1] + dir[1] * d, at[2] + dir[2] * d], at));
        const fits = cam.pts.every((p) => { const q = clip(view, p); return q[3] > 0 && Math.abs(q[0] / q[3]) <= .97 && Math.abs(q[1] / q[3]) <= .95; });
        if (fits) hi = d; else lo = d;
      }
      view = mul(proj, lookAt([at[0], at[1] + dir[1] * hi, at[2] + dir[2] * hi], at));
      const ys = cam.pts.map((p) => { const q = clip(view, p); return q[1] / q[3]; }), off = (Math.max(...ys) + Math.min(...ys)) / 2; // centre vertically
      if (pass < 3) at[2] -= off * hi * Math.tan(cam.fov / 2) / Math.max(.35, Math.sin(pitch));
    }
    cam.look = [...at]; eye = [at[0], at[1] + dir[1] * hi, at[2] + dir[2] * hi]; VP = mul(proj, lookAt(eye, at)); dirty = true;
  }
  const clip = (m, p) => [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
  const project = (p) => { const q = clip(VP, p); return [(q[0] / q[3] * .5 + .5) * size[0], (.5 - q[1] / q[3] * .5) * size[1]]; };
  function camera(c) { cam = { ...cam, eye: null, sh: null, ...c }; frame(); }

  function world(n) { if (n.mat) return n.mat; const m = model(n.pose); const up = n.parent && nodes.get(n.parent); return up ? mul(world(up), m) : m; }
  const rooms = {}; const LOOK = { bg: '#0b0714', envA: '#7a3cff', envB: '#ff9a3c', amb: '#5c5870', spot: [4.5, 13], bend: [0, 0, 0], fog: '#0b0714', fogD: 0, fogStart: 8, bloom: .8, expo: 1.05, vig: .9, room: null, turn: 0, lod: 2.2, aoR: .55, aoK: 1.1, back: 1 };
  let look = { ...LOOK };
  function paint() {
    const list = [...nodes.values()].map((n) => ({ n, m: world(n) }));
    const s = cam.ext, L = mul(ortho(s, 1, 60), lookAt([(cam.sh || cam.at)[0] - 9, 20, (cam.sh || cam.at)[2] + 10], cam.sh || cam.at));
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, smFb); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.p); gl.uniformMatrix4fv(depth.u.L, false, L); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (const { n, m } of list) for (const p of n.parts) if (!p.noShadow && !p.alpha) { gl.uniformMatrix4fv(depth.u.M, false, m); gl.bindVertexArray(p.mesh.vao); gl.drawElements(gl.TRIANGLES, p.mesh.n, gl.UNSIGNED_SHORT, 0); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    openFrame(rgb(look.bg)); const cube = look.room && rooms[look.room]; let fw = null;
    { const z = norm(sub(cam.look || cam.at, eye)); fw = z; }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube || null);
    const ty = Math.tan(cam.fov / 2), tx = ty * size[0] / size[1];
    if (cube && look.back > 0) { const x = norm(cross(fw, [0, 1, 0])), y = cross(x, fw); gl.useProgram(sky.p); gl.uniform1i(sky.u.room, 3); gl.uniform3fv(sky.u.f, fw); gl.uniform3f(sky.u.r, x[0] * tx, x[1] * tx, x[2] * tx); gl.uniform3f(sky.u.u, y[0] * ty, y[1] * ty, y[2] * ty); gl.uniform3f(sky.u.roomOn, 1, look.turn, look.back); gl.uniform1f(sky.u.lod, look.lod); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); }
    const u = main.u; gl.useProgram(main.p); gl.uniformMatrix4fv(u.VP, false, VP); gl.uniformMatrix4fv(u.L, false, L); gl.uniform3fv(u.eye, eye);
    gl.uniform3fv(u.envA, rgb(look.envA)); gl.uniform3fv(u.envB, rgb(look.envB)); gl.uniform3fv(u.amb, rgb(look.amb)); gl.uniform3f(u.spot, look.spot[0], look.spot[1], 0); gl.uniform3fv(u.bend, look.bend); gl.uniform4f(u.fog, ...rgb(look.fog), look.fogStart); gl.uniform1f(u.fogD, look.fogD);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, smTex); gl.uniform1i(u.sm, 1); gl.uniform1i(u.room, 3); gl.uniform3f(u.roomOn, cube ? 1.15 : 0, look.turn, 0); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.tex, 0);
    const one = (p, m) => {
      gl.uniformMatrix4fv(u.M, false, m); gl.bindTexture(gl.TEXTURE_2D, p.tex || white()); const c = p.color ? rgb(p.color) : [1, 1, 1]; gl.uniform4f(u.col, c[0], c[1], c[2], p.alpha || 1);
      gl.uniform1f(u.gloss, p.gloss ?? .08); gl.uniform1f(u.metal, p.metal || 0); gl.uniform1f(u.clipY, p.clip ?? 1e6); gl.uniform1f(u.glow, p.glow ? (typeof p.glow === 'function' ? p.glow() : p.glow) : 0);
      if (p.sky) { gl.uniform1f(u.fogD, 0); gl.uniform3f(u.bend, 0, 0, 0); }
      gl.bindVertexArray(p.mesh.vao); gl.drawElements(gl.TRIANGLES, p.mesh.n, gl.UNSIGNED_SHORT, 0); if (p.sky) { gl.uniform1f(u.fogD, look.fogD); gl.uniform3fv(u.bend, look.bend); }
    };
    let clear = false; for (const { n, m } of list) for (const p of n.parts) p.alpha ? clear = true : one(p, m);
    if (clear) { gl.enable(gl.BLEND); gl.depthMask(false); for (const { n, m } of list) for (const p of n.parts) if (p.alpha) { gl.blendFunc(gl.SRC_ALPHA, p.add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); one(p, m); } gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.bindVertexArray(null); closeFrame({ ...look, lens: [cam.eye ? .1 : .5, cam.eye ? 260 : 200, tx, ty] });
  }
  // ---------- keep it smooth: lower the detail if frames run long ----------
  let painter = null, last = 0, slow = 0, seenFrames = 0, was = 0, before = null;
  function pace(dt) {
    if (dt > 250 || document.hidden) return; if (++seenFrames < 20) return;
    slow = slow * .96 + dt * .04; if (seenFrames < 90 || slow < 27 || Q.level === 0) return;
    if (was && slow > was * .9) { Q.level = 0; Object.assign(Q, before); size = [0, 0]; return; } // it didn't help, so the screen itself is capped: keep the better picture
    was = slow; before = { dpr: Q.dpr, msaa: Q.msaa, mirror: Q.mirror, ao: Q.ao }; Q.level--; seenFrames = 0; slow = 0; if (Q.level === 1) { Q.dpr = 1.2; Q.mirror = .35; } else { Q.dpr = 1; Q.msaa = 2; Q.mirror = 0; Q.ao = false; } size = [0, 0];
  }
  function loop(now) {
    requestAnimationFrame(loop);
    if (!canvas.isConnected || !canvas.offsetParent) return;
    const box = canvas.parentNode, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    const dpr = Math.min(Q.dpr, window.devicePixelRatio || 1), dt = Math.min(100, now - last), raw = now - last; last = now;
    if (w !== size[0] || h !== size[1]) { size = [w, h]; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); frame(); dirty = true; after.forEach((f) => f()); }
    if (painter) { pace(raw); painter(dt / 1000, now); return; }
    for (const n of nodes.values()) if (n.tw) {
      const k = Math.max(0, Math.min(1, (now - n.tw.t0) / n.tw.ms)), e = 1 - (1 - k) ** 3;
      for (const q of KEYS) n.pose[q] = n.tw.from[q] + (n.to[q] - n.tw.from[q]) * e;
      n.pose.y += Math.sin(Math.PI * e) * n.tw.arc; dirty = true; if (k >= 1) n.tw = null;
    }
    if (ticks.length) pace(raw);
    const run = ticks, ep = epoch; ticks = []; const keep = run.filter((f) => { if (ep !== epoch) return false; dirty = true; return f(now, dt / 1000) !== false; }); ticks = ep === epoch ? keep.concat(ticks) : ticks;
    if (dirty) { dirty = false; paint(); }
  }
  requestAnimationFrame(loop);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  return {
    gl, prog, target, targets, openFrame, closeFrame, Q, hdr, coarse, setPainter: (f) => { painter = f; dirty = true; size = [0, 0]; }, bend: (x, y) => { look.bend = [x, y, 0]; }, style: (o) => { look = { ...LOOK, ...o }; dirty = true; }, rooms, resize: () => { size = [0, 0]; dirty = true; }, lens: (n, f, fov, asp) => [n, f, Math.tan(fov / 2) * asp, Math.tan(fov / 2)], eye: () => eye, VP: () => VP,
    canvas, mesh, texture, put, begin, end, clear, drop, camera, project, calm, has: (k) => nodes.has(k), node: (k) => nodes.get(k),
    tick: (f) => ticks.push(f), dirty: () => { dirty = true; }, size: () => size, onResize: (f) => after.push(f),
    mount(el) { if (canvas.parentNode !== el) { el.prepend(canvas); size = [0, 0]; } },
    retexture(prefix) { for (const [k, t] of texes) if (k.startsWith(prefix)) { gl.deleteTexture(t); texes.delete(k); } }
  };
}
return { create, mul, persp, lookAt, norm, cross, dot, model, ENV, sub, Geo, roundRect, face, wall, lathe, sweep, sphere };
})();
