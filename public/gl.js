/* A small WebGL2 renderer for the casino: lit, textured, shadowed meshes with tweened poses. No libraries. */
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
const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t;
uniform mat4 M, VP, L; out vec3 wn, wp; out vec2 uv; out vec4 lp;
void main(){ vec4 w = M * vec4(p,1.); wp = w.xyz; wn = mat3(M) * n; uv = t; lp = L * w; gl_Position = VP * w; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 wn, wp; in vec2 uv; in vec4 lp; out vec4 o;
uniform sampler2D tex; uniform sampler2DShadow sm; uniform vec4 col; uniform vec3 eye; uniform float gloss, glow, clipY;
void main(){
  if (abs(wp.y) > clipY) discard;
  vec4 base = texture(tex, uv) * col; if (base.a < .05) discard;
  vec3 N = normalize(wn), V = normalize(eye - wp); if (dot(N,V) < 0.) N = -N;
  vec3 K = normalize(vec3(-.45, 1., .5)), F = normalize(vec3(.7, .35, -.3));
  vec3 s = lp.xyz / lp.w * .5 + .5; float lit = 1.;
  if (s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1.) { lit = 0.; float e = 1.3 / 2048.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) lit += texture(sm, vec3(s.xy + vec2(i,j) * e, s.z - .0025)); lit /= 9.; }
  float key = max(dot(N,K),0.) * lit, fill = max(dot(N,F),0.);
  vec3 amb = mix(vec3(.30,.24,.26), vec3(.52,.56,.60), N.y * .5 + .5);
  vec3 c = base.rgb * (amb + key * vec3(.72,.66,.56) + fill * vec3(.16,.20,.26));
  c += vec3(1.,.93,.80) * pow(max(dot(N, normalize(K + V)),0.), 48.) * gloss * lit;
  float fade = smoothstep(9., 20., length(wp.xz)); c *= 1. - .55 * fade;
  o = vec4(mix(c, base.rgb * 1.15, glow), base.a);
}`;
const DVS = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 M, L; void main(){ gl_Position = L * M * vec4(p,1.); }`;
const DFS = `#version 300 es
precision highp float; void main(){}`;

function create() {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl) return null;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; canvas.setAttribute('aria-hidden', 'true');
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const main = prog(VS, FS), depth = prog(DVS, DFS);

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
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).concat(1);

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
    dirty = true; return n;
  }
  function move(n, to, o) { n.to = to; const ms = calm ? 1 : o.ms ?? 380; n.tw = { from: { ...n.pose }, t0: performance.now() + (calm ? 0 : o.delay || 0), ms, arc: o.arc || 0 }; }
  const begin = () => { seen = new Set(); };
  const end = () => { if (!seen) return; for (const k of nodes.keys()) if (!seen.has(k)) nodes.delete(k); seen = null; dirty = true; };
  const clear = () => { nodes.clear(); ticks = []; seen = null; dirty = true; };
  const drop = (prefix) => { for (const k of [...nodes.keys()]) if (k.startsWith(prefix)) nodes.delete(k); dirty = true; };

  function frame() { // fit the camera so every fit point is on screen
    const asp = size[0] / size[1], pitch = cam.pitch, dir = [0, Math.sin(pitch), Math.cos(pitch)], proj = persp(cam.fov, asp, .5, 200);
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
    eye = [at[0], at[1] + dir[1] * hi, at[2] + dir[2] * hi]; VP = mul(proj, lookAt(eye, at)); dirty = true;
  }
  const clip = (m, p) => [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
  const project = (p) => { const q = clip(VP, p); return [(q[0] / q[3] * .5 + .5) * size[0], (.5 - q[1] / q[3] * .5) * size[1]]; };
  function camera(c) { cam = { ...cam, ...c }; frame(); }

  function world(n) { const m = model(n.pose); const up = n.parent && nodes.get(n.parent); return up ? mul(world(up), m) : m; }
  function paint() {
    const list = [...nodes.values()].map((n) => ({ n, m: world(n) }));
    const s = cam.ext, L = mul(ortho(s, 1, 60), lookAt([cam.at[0] - 9, 20, cam.at[2] + 10], cam.at));
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, smFb); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.p); gl.uniformMatrix4fv(depth.u.L, false, L); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (const { n, m } of list) for (const p of n.parts) if (!p.noShadow) { gl.uniformMatrix4fv(depth.u.M, false, m); gl.bindVertexArray(p.mesh.vao); gl.drawElements(gl.TRIANGLES, p.mesh.n, gl.UNSIGNED_SHORT, 0); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(main.p); gl.uniformMatrix4fv(main.u.VP, false, VP); gl.uniformMatrix4fv(main.u.L, false, L); gl.uniform3fv(main.u.eye, eye);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, smTex); gl.uniform1i(main.u.sm, 1); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(main.u.tex, 0);
    for (const { n, m } of list) for (const p of n.parts) {
      gl.uniformMatrix4fv(main.u.M, false, m); gl.bindTexture(gl.TEXTURE_2D, p.tex || white()); gl.uniform4fv(main.u.col, p.color ? rgb(p.color) : [1, 1, 1, 1]);
      gl.uniform1f(main.u.gloss, p.gloss ?? .08); gl.uniform1f(main.u.clipY, p.clip ?? 1e6); gl.uniform1f(main.u.glow, p.glow ? (typeof p.glow === 'function' ? p.glow() : p.glow) : 0);
      gl.bindVertexArray(p.mesh.vao); gl.drawElements(gl.TRIANGLES, p.mesh.n, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }
  function loop(now) {
    requestAnimationFrame(loop);
    if (!canvas.isConnected || !canvas.offsetParent) return;
    const box = canvas.parentNode, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w !== size[0] || h !== size[1]) { size = [w, h]; canvas.width = w * dpr; canvas.height = h * dpr; frame(); after.forEach((f) => f()); }
    for (const n of nodes.values()) if (n.tw) {
      const k = Math.max(0, Math.min(1, (now - n.tw.t0) / n.tw.ms)), e = 1 - (1 - k) ** 3;
      for (const q of KEYS) n.pose[q] = n.tw.from[q] + (n.to[q] - n.tw.from[q]) * e;
      n.pose.y += Math.sin(Math.PI * e) * n.tw.arc; dirty = true; if (k >= 1) n.tw = null;
    }
    ticks = ticks.filter((f) => { dirty = true; return f(now) !== false; });
    if (dirty) { dirty = false; paint(); }
  }
  requestAnimationFrame(loop);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  return {
    canvas, mesh, texture, put, begin, end, clear, drop, camera, project, calm, has: (k) => nodes.has(k), node: (k) => nodes.get(k),
    tick: (f) => ticks.push(f), dirty: () => { dirty = true; }, size: () => size, onResize: (f) => after.push(f),
    mount(el) { if (canvas.parentNode !== el) { el.prepend(canvas); size = [0, 0]; } },
    retexture(prefix) { for (const [k, t] of texes) if (k.startsWith(prefix)) { gl.deleteTexture(t); texes.delete(k); } }
  };
}
return { create, roundRect, face, wall, lathe, sweep, sphere };
})();
