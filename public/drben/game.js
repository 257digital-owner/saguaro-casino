/* Dr Ben: a 3D pinball table. Original art, music and code. Table units: x 0..480, y 0..960 (top is 0). */
'use strict';
const $ = (id) => document.getElementById(id), TAU = Math.PI * 2;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- Dr Ben himself: ginger curls and beard, green flat cap, round specs, white coat, shamrock ---------- */
function shamrock(x, cx, cy, r, c = '#1fae57') {
  x.fillStyle = c; x.strokeStyle = c; x.lineWidth = r * .22;
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * TAU / 3, px = cx + Math.cos(a) * r * .55, py = cy + Math.sin(a) * r * .55; x.beginPath(); x.arc(px - Math.sin(a) * r * .22, py + Math.cos(a) * r * .22, r * .34, 0, TAU); x.arc(px + Math.sin(a) * r * .22, py - Math.cos(a) * r * .22, r * .34, 0, TAU); x.fill(); x.beginPath(); x.moveTo(cx, cy); x.lineTo(px, py); x.stroke(); }
  x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx, cy + r * .7, cx + r * .4, cy + r); x.stroke();
}
function face(x, cx, cy, s) { // head only; s is the head radius
  const dot = (a, b, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx + a * s, cy + b * s, r * s, 0, TAU); x.fill(); };
  for (const q of [-1, 1]) for (let i = 0; i < 4; i++) dot(q * (.86 + (i % 2) * .08), -.3 + i * .2, .2, '#d2601a'); // curls
  dot(0, 0, .86, '#f4c7a1'); dot(-.9, .05, .17, '#f4c7a1'); dot(.9, .05, .17, '#f4c7a1');
  for (let i = 0; i <= 10; i++) { const a = .12 + i / 10 * (Math.PI - .24); dot(Math.cos(a) * .66, .2 + Math.sin(a) * .66, .27, i % 2 ? '#d2601a' : '#e2731f'); } // beard
  dot(0, .55, .46, '#e2731f'); dot(0, .5, .17, '#7a241c'); dot(0, .45, .12, '#fff');
  dot(-.17, .36, .14, '#c5540f'); dot(.17, .36, .14, '#c5540f'); // neat moustache into the beard
  dot(0, .17, .12, '#eca886');
  x.strokeStyle = '#263238'; x.lineWidth = s * .055;
  for (const q of [-1, 1]) { dot(q * .32, -.08, .2, '#e8fbff'); dot(q * .31, -.06, .08, '#1c7a48'); dot(q * .29, -.09, .025, '#fff'); x.beginPath(); x.arc(cx + q * .32 * s, cy - .08 * s, .23 * s, 0, TAU); x.stroke(); }
  x.beginPath(); x.moveTo(cx - .09 * s, cy - .08 * s); x.lineTo(cx + .09 * s, cy - .08 * s); x.stroke();
  x.fillStyle = '#1c6b3c'; x.beginPath(); x.ellipse(cx, cy - .6 * s, .98 * s, .42 * s, 0, Math.PI, TAU); x.fill(); // flat cap
  x.fillStyle = '#12502b'; x.beginPath(); x.ellipse(cx, cy - .58 * s, 1.02 * s, .13 * s, 0, 0, TAU); x.fill();
  x.strokeStyle = '#4a9a68'; x.lineWidth = s * .025; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(cx + i * .2 * s, cy - .66 * s); x.lineTo(cx + i * .1 * s, cy - .98 * s); x.stroke(); }
  dot(0, -.78, .2, '#b9c6cc'); dot(0, -.78, .13, '#f4fdff'); dot(0, -.78, .04, '#55666e'); // head mirror
}
function doctor(x, w, h) {
  const cx = w / 2, s = w * .25;
  x.fillStyle = '#f7fbff'; x.beginPath(); x.moveTo(cx - w * .36, h); x.quadraticCurveTo(cx - w * .32, h * .62, cx, h * .6); x.quadraticCurveTo(cx + w * .32, h * .62, cx + w * .36, h); x.fill();
  x.fillStyle = '#14884a'; x.beginPath(); x.moveTo(cx - w * .12, h * .65); x.lineTo(cx, h); x.lineTo(cx + w * .12, h * .65); x.fill();
  x.strokeStyle = '#33424a'; x.lineWidth = w * .018; x.beginPath(); x.moveTo(cx - w * .17, h * .65); x.bezierCurveTo(cx - w * .26, h * .98, cx - w * .04, h * .96, cx - w * .07, h * .84); x.stroke();
  x.fillStyle = '#b9c6cc'; x.beginPath(); x.arc(cx - w * .07, h * .84, w * .032, 0, TAU); x.fill();
  shamrock(x, cx + w * .2, h * .82, w * .055);
  face(x, cx, h * .38, s);
}

/* ---------- sound: an original little jig ---------- */
let ac = null, muted = store.get('drben.mute') === '1', beat = 0, nextNote = 0;
function tone(f, len = .1, vol = .1, type = 'square', at = 0) { if (!ac || muted) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
const JIG = [62, 66, 69, 71, 69, 66, 74, 73, 71, 69, 71, 66, 64, 67, 71, 73, 71, 67, 69, 66, 64, 62, 64, 66];
function music() { if (!ac || muted || state !== 'play' || ac.state !== 'running') return; if (nextNote < ac.currentTime) nextNote = ac.currentTime + .05; while (nextNote < ac.currentTime + .2) { const n = JIG[beat % JIG.length]; tone(440 * 2 ** ((n - 69) / 12), .14, .028, 'triangle', nextNote - ac.currentTime); if (beat % 3 === 0) tone(440 * 2 ** ((n - 93) / 12), .3, .045, 'sine', nextNote - ac.currentTime); nextNote += .17; beat++; } }
const fanfare = () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .25, .09, 'square', i * .09));

/* ---------- table layout ---------- */
const R = 12, GRAV = 900, COLS = [['#ff3b4e', 'RED'], ['#ffd23f', 'GOLD'], ['#3aa0ff', 'BLUE']];
const walls = []; // [x1,y1,x2,y2,bounce,kick,look]
const path = (pts, bounce = .45, look = 'rail') => { for (let i = 1; i < pts.length; i++) walls.push([...pts[i - 1], ...pts[i], bounce, 0, look]); };
path([[16, 960], [16, 150], [30, 80], [90, 30], [180, 14], [300, 14], [390, 30], [450, 80], [466, 150], [466, 920], [430, 920], [430, 250]]);
path([[50, 725], [129, 858]]); path([[396, 725], [317, 858]]); // the gaps outside these are the side drains
for (const x of [114, 187, 260, 333]) path([[x, 98], [x, 150]], .4, 'post');
const slings = [[[82, 660], [82, 720], [124, 784]], [[364, 660], [364, 720], [322, 784]]];
for (const [a, b, c] of slings) { walls.push([...a, ...b, .4, 0, 'sling'], [...b, ...c, .4, 0, 'sling'], [...a, ...c, .5, 430, 'sling']); }
const bumpers = [[140, 248], [306, 248], [223, 326]].map(([x, y]) => ({ x, y, r: 27, hit: 0 }));
const lanes = [150.5, 223.5, 296.5].map((x, c) => ({ x, y: 124, c }));
const targets = ['B', 'E', 'N'].map((l, i) => ({ x: 27, y: 540 + i * 46, r: 11, l, down: false }));
const boosts = [{ x: 46, y: 420 }, { x: 402, y: 420 }];
const pot = { x: 396, y: 168, r: 17, hold: 0, ball: null, cool: 0 };
const flippers = [{ x: 129, y: 858, side: 1, a: .48, w: 0, on: false }, { x: 317, y: 858, side: -1, a: .48, w: 0, on: false }], FL = 72;
const tip = (f) => [f.x + f.side * Math.cos(f.a) * FL, f.y + Math.sin(f.a) * FL];

/* ---------- game state ---------- */
let state = 'title', score = 0, spare = 3, level = 1, balls = [], germs = [], pill = 0, save = 0, charge = -1, zapped = 0, fever = 0, swapCool = 0, nudgeCool = 0, tilt = 0, note = '', noteT = 0, shake = 0, played = 0, promo = 0, multi = false;
let keys = []; try { keys = JSON.parse(store.get('drben.keys') || '[]').filter((k) => ['level', 'ben', 'score'].includes(k)); } catch {}
let champ = null, board = [], hellUrl = '';
const say = (s, t = 2) => { note = s; noteT = t; };
const addScore = (n) => { score += n; if (score >= 750000) award('score', '750,000 points'); };
function award(k, why) { if (keys.includes(k)) return; keys.push(k); store.set('drben.keys', JSON.stringify(keys)); say(keys.length === 3 ? 'HELLRIFT 3D UNLOCKED!' : 'RIFT KEY ' + keys.length + '/3: ' + why, 3.5); fanfare(); }
function fillBottle() {
  const spots = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) spots.push([95 + i * 64, 430 + j * 62]);
  spots.sort(() => Math.random() - .5);
  germs = spots.slice(0, Math.min(15, 6 + (level - 1) * 3)).map(([x, y], i) => ({ x, y, r: 15, c: i % 3, t: Math.random() * 9 }));
}
const inLane = () => balls.find((b) => !b.out && b.x > 430 && b.y > 880);
const newBall = () => ({ x: 448, y: 906, vx: 0, vy: 0, out: false, spin: 0, roll: 0, still: 0 });
function serve() { balls.push(newBall()); save = 0; say('HOLD, THEN LET GO', 3); }
function start() {
  score = 0; spare = 3; level = 1; balls = []; zapped = 0; fever = 0; tilt = 0; multi = false; pill = 0; promo = 0; pot.ball = null; pot.cool = 0; charge = -1;
  targets.forEach((t) => (t.down = false)); fillBottle(); state = 'play'; serve();
  $('title').hidden = true; $('end').hidden = true;
}
function lose(b) {
  balls.splice(balls.indexOf(b), 1);
  if (save > 0) { balls.push(Object.assign(newBall(), { auto: .8 })); say('BALL SAVED'); return; }
  tone(200, .4, .12, 'sawtooth');
  if (balls.length) return;
  multi = false; tilt = 0; spare--;
  if (spare > 0) { targets.forEach((t) => (t.down = false)); serve(); } else gameOver();
}
function launch(b, power, auto) { b.vx = 0; b.vy = -(1280 + power * 420); if (!auto) save = Math.max(save, 10); // a saved ball earns no new saver, or a game could never end
  tone(330, .2, .12, 'sawtooth'); }

/* ---------- physics ---------- */
function collide(b, px, py, nx, ny, depth, bounce, kick = 0, sv = [0, 0]) {
  b.x += nx * depth; b.y += ny * depth;
  const vn = (b.vx - sv[0]) * nx + (b.vy - sv[1]) * ny;
  if (vn < 0) { b.vx -= (1 + bounce) * vn * nx; b.vy -= (1 + bounce) * vn * ny; if (kick && vn < -60) { b.vx += nx * kick; b.vy += ny * kick; addScore(50); tone(520, .06, .08); } return -vn; }
  return 0;
}
function segment(b, x1, y1, x2, y2, rad, bounce, kick, f) {
  const dx = x2 - x1, dy = y2 - y1, t = clamp(((b.x - x1) * dx + (b.y - y1) * dy) / (dx * dx + dy * dy), 0, 1), px = x1 + dx * t, py = y1 + dy * t, d = Math.hypot(b.x - px, b.y - py), min = R + rad;
  if (d >= min || d === 0) return;
  const sv = f ? [-f.w * (py - f.y) * f.side, f.w * (px - f.x) * f.side] : [0, 0];
  collide(b, px, py, (b.x - px) / d, (b.y - py) / d, min - d, bounce, kick, sv);
}
const circle = (b, c, bounce, kick) => { const d = Math.hypot(b.x - c.x, b.y - c.y), min = R + c.r; if (d >= min || d === 0) return false; collide(b, 0, 0, (b.x - c.x) / d, (b.y - c.y) / d, min - d, bounce, kick); return true; };
function step(dt) {
  for (const f of flippers) { const goal = f.on && tilt <= 0 ? -.48 : .48, old = f.a; f.a += clamp(goal - f.a, -17 * dt, 17 * dt); f.w = (f.a - old) / dt; }
  for (const b of [...balls]) {
    if (b === pot.ball) continue;
    if (b.auto !== undefined) { if ((b.auto -= dt) <= 0) { delete b.auto; launch(b, .6, true); } continue; }
    b.vy += GRAV * dt; b.vx *= 1 - .08 * dt; b.vy *= 1 - .08 * dt;
    const sp = Math.hypot(b.vx, b.vy); if (sp > 1900) { b.vx *= 1900 / sp; b.vy *= 1900 / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.spin += b.vx * dt / R; b.roll += b.vy * dt / R;
    if (b.x < 416) b.out = true;
    for (const w of walls) segment(b, w[0], w[1], w[2], w[3], 2, w[4], w[5]);
    if (b.out) segment(b, 430, 250, 466, 214, 2, .4, 0); // one-way gate
    for (const f of flippers) { const [tx, ty] = tip(f); segment(b, f.x, f.y, tx, ty, 8, .25, 0, f); }
    for (const m of bumpers) if (circle(b, m, .7, 330)) { if (m.hit <= 0) { addScore(500); tone(660 + Math.random() * 200, .09, .1); } m.hit = .18; }
    for (const g of [...germs]) if (Math.hypot(b.x - g.x, b.y - g.y) < R + g.r) {
      const match = fever > 0 || g.c === pill; circle(b, g, .65, match ? 60 : 110);
      if (match) { germs.splice(germs.indexOf(g), 1); zapped++; addScore(1000 * level); tone(880, .08, .1); tone(1320, .12, .1, 'square', .07); burst(g.x, g.y, COLS[g.c][0]); }
      else if (!(g.wob > 0)) { g.wob = .4; addScore(10); tone(140, .08, .1, 'sawtooth'); say('NEEDS ' + COLS[g.c][1] + ' PILL', 1.2); }
    }
    for (const t of targets) if (circle(b, t, .5, 90) && !t.down) { t.down = true; addScore(2500); tone(990, .12, .1);
      if (targets.every((q) => q.down)) { addScore(10000); award('ben', 'B-E-N'); if (!multi) { multi = true; say('MULTIBALL!'); for (let i = 0; i < 2; i++) balls.push(Object.assign(newBall(), { x: 180 + i * 90, y: 60, vx: (i ? -1 : 1) * 120, out: true })); save = Math.max(save, 8); } targets.forEach((q) => (q.down = false)); } }
    for (const l of lanes) if (Math.abs(b.x - l.x) < 24 && Math.abs(b.y - l.y) < 14 && pill !== l.c) { pill = l.c; addScore(250); tone(740, .08, .08); say(COLS[pill][1] + ' PILL', 1); }
    for (const z of boosts) if (Math.abs(b.x - z.x) < 24 && Math.abs(b.y - z.y) < 28 && b.vy > -500) { b.vy = -1050; b.vx += (223 - z.x) * .25; addScore(750); tone(400, .15, .09, 'sawtooth'); }
    if (pot.cool <= 0 && !pot.ball && Math.hypot(b.x - pot.x, b.y - pot.y) < pot.r + 4 && Math.hypot(b.vx, b.vy) < 1100) { pot.ball = b; pot.hold = 1.2; b.x = pot.x; b.y = pot.y; b.vx = b.vy = 0; addScore(5000); fever = 8; say('POT OF GOLD: ANY PILL WORKS'); fanfare(); }
    // never leave a ball balanced on something
    if (b.out && Math.hypot(b.vx, b.vy) < 25 && b.y < 820) { if ((b.still += dt) > 1.2) { b.vx = (Math.random() - .5) * 300; b.vy = -200; b.still = 0; } } else b.still = 0;
    if (!b.out && b.y > 880 && b.x > 430 && Math.abs(b.vy) < 40) b.vy = 0;
    if (b.y > 975 || b.x < 0 || b.x > 480 || b.y < -20) lose(b);
  }
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) { const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d > 0 && d < R * 2 && a !== pot.ball && b !== pot.ball) { const nx = dx / d, ny = dy / d, p = (R * 2 - d) / 2, v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p; if (v < 0) { a.vx += v * nx; a.vy += v * ny; b.vx -= v * nx; b.vy -= v * ny; } } }
}
function update(dt) {
  for (let i = 0; i < 10 && state === 'play'; i++) step(dt / 10);
  if (state !== 'play') return;
  save = balls.length === 1 && inLane() ? save : save - dt; fever -= dt; swapCool -= dt; nudgeCool -= dt; tilt -= dt; noteT -= dt; pot.cool -= dt; shake *= .85;
  bumpers.forEach((m) => (m.hit -= dt)); germs.forEach((g) => (g.wob -= dt));
  if (charge >= 0) charge = Math.min(1, charge + dt * 1.1);
  if (pot.ball && (pot.hold -= dt) <= 0) { const b = pot.ball; pot.ball = null; pot.cool = 1.5; b.vx = -380; b.vy = 160; }
  if (!germs.length) { addScore(25000 * level); level++; if (level >= 4) award('level', 'bottle cleared'); say('BOTTLE CLEAR! LEVEL ' + level, 3); fanfare(); fillBottle(); save = Math.max(save, 6); }
  // the Hellrift promo: 5 seconds after every 3 minutes of play
  if (promo > 0) promo -= dt; else if ((played += dt) >= 180) { played = 0; promo = 5; }
}
function swap() { if (state !== 'play' || swapCool > 0) return; pill = (pill + 1) % 3; swapCool = 1.5; tone(600, .08, .08); }
function nudge() { if (state !== 'play' || tilt > 0) return; if (nudgeCool > 1.5) { tilt = 4; say('TILT!', 4); tone(90, .6, .15, 'sawtooth'); return; } nudgeCool = Math.max(0, nudgeCool) + 1; shake = 9; for (const b of balls) if (b.out && b !== pot.ball) { b.vx += (Math.random() - .5) * 220; b.vy -= 160; } }

/* ---------- the machine's screen ---------- */
const sc = $('screen').getContext('2d'), art = new Image(); art.src = '../art/hellrift.jpg';
function words(s, x, y, size, c = '#ffb52e', align = 'center', max = 620) { sc.font = `900 ${size}px ui-monospace,Menlo,monospace`; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillStyle = c; sc.fillText(s, x, y, max); }
function screen(t) {
  sc.fillStyle = '#0a0502'; sc.fillRect(0, 0, 640, 160);
  if (promo > 0) {
    if (art.complete && art.naturalWidth) { const z = Math.max(640 / art.width, 160 / art.height); sc.drawImage(art, 320 - art.width * z / 2, 80 - art.height * z / 2, art.width * z, art.height * z); }
    sc.fillStyle = '#000a'; sc.fillRect(0, 92, 640, 68); words('HELLRIFT 3D', 320, 114, 34, '#ff6a3d'); words(hellUrl ? 'Earn 3 Rift Keys to unlock' : 'Coming soon. Earn your 3 Rift Keys', 320, 144, 19, '#fff'); return;
  }
  if (noteT > 0 && state === 'play') { words(note, 320, 80, 40, Math.floor(t * 6) % 2 ? '#fff' : '#ffb52e'); }
  else {
    words(score.toLocaleString('en-US'), 14, 40, 46, '#ffb52e', 'left', 370);
    words('BALL ' + clamp(4 - spare, 1, 3) + '/3  LV ' + level, 626, 26, 20, '#54f08f', 'right'); words('GERMS ' + zapped, 626, 54, 20, '#54f08f', 'right');
    words('RIFT KEYS ' + '◆'.repeat(keys.length) + '◇'.repeat(3 - keys.length), 14, 94, 24, '#ff6a3d', 'left');
    words(champ ? 'CHAMP ' + champ.name + ' ' + champ.score.toLocaleString('en-US') : 'NO CHAMPION YET', 14, 134, 24, '#7fd8ff', 'left', 420);
  }
  if (state === 'play') { sc.fillStyle = COLS[pill][0]; sc.beginPath(); sc.roundRect(530, 112, 96, 36, 18); sc.fill(); words(fever > 0 ? 'ANY' : COLS[pill][1], 578, 131, 20, '#08130c'); }
  sc.fillStyle = '#0006'; for (let x = 0; x < 640; x += 4) sc.fillRect(x, 0, 1, 160); for (let y = 0; y < 160; y += 4) sc.fillRect(0, y, 640, 1);
}

/* ---------- 3D: a small WebGL renderer ---------- */
const cv = $('table'), gl = cv.getContext('webgl2', { antialias: true });
if (!gl) { $('title').innerHTML = '<h1>Dr Ben</h1><p>This table needs WebGL 2. Try an up-to-date browser.</p>'; throw new Error('WebGL2 missing'); }
const VS = `#version 300 es
in vec3 p,n; in vec2 t; uniform mat4 VP,M; out vec3 N,W; out vec2 uv; void main(){ vec4 w=M*vec4(p,1.); W=w.xyz; N=mat3(M)*n; uv=t; gl_Position=VP*w; }`;
const FS = `#version 300 es
precision highp float; in vec3 N,W; in vec2 uv; uniform sampler2D T; uniform vec3 C,eye; uniform float E; out vec4 o;
void main(){ vec4 k=texture(T,uv); vec3 n=normalize(N),V=normalize(eye-W),L=normalize(vec3(-.35,.85,.4)); float d=max(dot(n,L),0.), s=pow(max(dot(n,normalize(L+V)),0.),40.);
 vec3 base=k.rgb*C; o=vec4(base*(.48+.62*d+E)+s*.35,1.); }`;
const prog = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
['p', 'n', 't'].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog); gl.useProgram(prog);
const U = {}; for (const n of ['VP', 'M', 'T', 'C', 'eye', 'E']) U[n] = gl.getUniformLocation(prog, n);
function mesh(v) { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); [[3, 0], [3, 12], [2, 24]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); }); return { vao, n: v.length / 8 }; }
const quad = (v, a, b, c, d, n, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) => { for (const i of [0, 1, 2, 0, 2, 3]) v.push(...[a, b, c, d][i], ...n, ...uv[i]); };
function boxMesh() { const v = []; for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const n = [0, 0, 0]; n[ax] = s; const u = (ax + 1) % 3, w = (ax + 2) % 3, p = (a, b) => { const q = [0, 0, 0]; q[ax] = s * .5; q[u] = a; q[w] = b; return q; }; quad(v, p(-.5, -.5), p(.5, -.5), p(.5, .5), p(-.5, .5), n); } return mesh(v); }
function ballMesh() { const v = [], A = 24, B = 16, p = (i, j) => { const a = i / A * TAU, b = j / B * Math.PI; return [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)]; }; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) for (const [x, y] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) { const q = p(x, y); v.push(...q, ...q, x / A, y / B); } return mesh(v); }
function cylMesh() { const v = [], A = 28; for (let i = 0; i < A; i++) { const a = i / A * TAU, b = (i + 1) / A * TAU, p = (t, y) => [Math.cos(t), y, Math.sin(t)], n = (t) => [Math.cos(t), 0, Math.sin(t)]; for (const [t, y] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) v.push(...p(t, y), ...n(t), .5, .5); for (const t of [null, b, a]) v.push(...(t === null ? [0, 1, 0] : p(t, 1)), 0, 1, 0, ...(t === null ? [.5, .5] : [.5 + Math.cos(t) / 2, .5 + Math.sin(t) / 2])); } return mesh(v); }
const BOX = boxMesh(), BALL = ballMesh(), CYL = cylMesh();
function texture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); return t; }
const WHITE = texture(2, 2, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2); });
const FACE = texture(512, 256, (x) => { x.fillStyle = '#d2601a'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#1c6b3c'; x.fillRect(0, 0, 512, 62); face(x, 128, 136, 76); face(x, 384, 136, 76); });
const CAPTEX = texture(128, 128, (x) => { x.fillStyle = '#10271a'; x.fillRect(0, 0, 128, 128); shamrock(x, 64, 56, 46, '#5dff9c'); });
const felt = texture(960, 1920, (x) => {
  x.scale(2, 2); const g = x.createLinearGradient(0, 0, 0, 960); g.addColorStop(0, '#0d5c38'); g.addColorStop(.5, '#127a47'); g.addColorStop(1, '#083b25'); x.fillStyle = g; x.fillRect(0, 0, 480, 960);
  x.globalAlpha = .13; for (let j = 0; j < 17; j++) for (let i = 0; i < 9; i++) shamrock(x, i * 58 + (j % 2) * 29, j * 60 + 20, 14, '#b9ffd2'); x.globalAlpha = 1;
  x.strokeStyle = '#e8c35a'; x.lineWidth = 2; for (let y = 160; y < 700; y += 16) for (const cx of [20, 462]) { x.beginPath(); x.arc(cx, y, 9, 0, TAU); x.stroke(); }
  // the medicine bottle the germs live in
  x.fillStyle = '#d8f6ff22'; x.strokeStyle = '#d8f6ff'; x.lineWidth = 4; x.beginPath(); x.moveTo(180, 372); x.lineTo(180, 388); x.quadraticCurveTo(62, 392, 62, 428); x.lineTo(62, 556); x.quadraticCurveTo(62, 588, 100, 588); x.lineTo(346, 588); x.quadraticCurveTo(384, 588, 384, 556); x.lineTo(384, 428); x.quadraticCurveTo(384, 392, 266, 388); x.lineTo(266, 372); x.closePath(); x.fill(); x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'middle';
  lanes.forEach((l) => { x.fillStyle = COLS[l.c][0]; x.beginPath(); x.roundRect(l.x - 24, l.y - 10, 48, 20, 10); x.fill(); x.fillStyle = '#fff9'; x.fillRect(l.x - 1, l.y - 10, 2, 20); });
  for (const z of boosts) for (let i = 0; i < 3; i++) { x.strokeStyle = '#ffd23f'; x.lineWidth = 7; x.beginPath(); x.moveTo(z.x - 17, z.y + 16 - i * 17); x.lineTo(z.x, z.y + 2 - i * 17); x.lineTo(z.x + 17, z.y + 16 - i * 17); x.stroke(); }
  x.fillStyle = '#04150d'; x.beginPath(); x.arc(pot.x, pot.y, 22, 0, TAU); x.fill(); x.strokeStyle = '#ffd23f'; x.lineWidth = 6; x.stroke();
  x.save(); x.translate(133, 610); doctor(x, 180, 180); x.restore();
  x.font = '900 24px system-ui'; targets.forEach((q) => { x.fillStyle = '#ffd23f'; x.fillText(q.l, q.x + 30, q.y); });
  x.font = '900 46px Georgia,serif'; x.lineWidth = 7; x.strokeStyle = '#06301c'; x.fillStyle = '#ffd23f'; x.strokeText('DR BEN', 223, 815); x.fillText('DR BEN', 223, 815);
  x.font = '800 15px system-ui'; x.fillStyle = '#fff'; x.fillText('B · E · N  =  MULTIBALL', 223, 920);
});
const mat = (x, y, z, sx, sy, sz, ry = 0) => { const c = Math.cos(ry), s = Math.sin(ry); return new Float32Array([c * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, c * sz, 0, x, y, z, 1]); };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
function draw(m, M, c, e = 0, t = WHITE) { gl.uniformMatrix4fv(U.M, false, M); gl.uniform3fv(U.C, typeof c === 'string' ? rgb(c) : c); gl.uniform1f(U.E, e); gl.bindTexture(gl.TEXTURE_2D, t); gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
const at = (x, y) => [x - 240, y - 480];
const ball3 = (x, y, h, r, c, e = 0) => { const [X, Z] = at(x, y); draw(BALL, mat(X, h, Z, r, r, r), c, e); };
const cyl3 = (x, y, h, r, tall, c, e = 0, t) => { const [X, Z] = at(x, y); draw(CYL, mat(X, h, Z, r, tall, r), c, e, t); };
const bar3 = (x1, y1, x2, y2, h, tall, thick, c, e = 0) => { const [X, Z] = at((x1 + x2) / 2, (y1 + y2) / 2), dx = x2 - x1, dy = y2 - y1; draw(BOX, mat(X, h + tall / 2, Z, Math.hypot(dx, dy) + thick * .6, tall, thick, Math.atan2(-dy, dx)), c, e); };
const table = (() => { const v = []; quad(v, [-240, 0, -480], [240, 0, -480], [240, 0, 480], [-240, 0, 480], [0, 1, 0]); return mesh(v); })();
let sparks = []; function burst(x, y, c) { for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; sparks.push({ x, y, h: 16, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, vh: 120 + Math.random() * 90, c, life: .6 }); } }
let VP, eye;
function camera() {
  const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  gl.viewport(0, 0, w, h);
  const tiltA = .98, f = [0, -Math.sin(tiltA), -Math.cos(tiltA)], up = [0, Math.cos(tiltA), -Math.sin(tiltA)], foc = 3.2, asp = w / h;
  // back the camera off until every corner of the cabinet is on screen
  const corners = []; for (const x of [-240, 240]) for (const z of [-490, 480]) for (const y of [0, 34]) corners.push([x, y, z]);
  let dist = 0, lo = 1e9, hi = -1e9;
  for (const [x, y, z] of corners) { const depth = y * f[1] + z * f[2], vy = y * up[1] + z * up[2]; dist = Math.max(dist, Math.abs(x) * foc / asp - depth, Math.abs(vy) * foc - depth); }
  for (const [, y, z] of corners) { const q = foc * (y * up[1] + z * up[2]) / (dist + y * f[1] + z * f[2]); lo = Math.min(lo, q); hi = Math.max(hi, q); }
  const shiftY = -(lo + hi) / 2, sx = (Math.random() - .5) * shake / 240;
  eye = [0, -f[1] * dist, -f[2] * dist];
  const n = 100, far = dist + 1200, A = (far + n) / (far - n), B = -2 * far * n / (far - n), ex = eye;
  const ty = -(up[1] * ex[1] + up[2] * ex[2]), tz = -(f[1] * ex[1] + f[2] * ex[2]); // view = right, up, forward
  const rows = [[foc / asp, 0, 0, 0], [0, foc * up[1] + shiftY * f[1], foc * up[2] + shiftY * f[2], foc * ty + shiftY * tz], [0, A * f[1], A * f[2], A * tz + B], [0, f[1], f[2], tz]];
  rows[0][3] = sx * dist;
  VP = new Float32Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) VP[c * 4 + r] = rows[r][c];
}
function render(t, dt) {
  camera(); gl.enable(gl.DEPTH_TEST); gl.clearColor(.015, .09, .06, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(U.VP, false, VP); gl.uniform3fv(U.eye, eye); gl.uniform1i(U.T, 0);
  draw(table, mat(0, 0, 0, 1, 1, 1), '#ffffff', 0, felt);
  for (const [x1, y1, x2, y2, , , look] of walls) if (look === 'rail') { bar3(x1, y1, x2, y2, 0, 22, 8, '#8a4b22'); bar3(x1, y1, x2, y2, 22, 4, 5, '#ffd86b', .25); } else if (look === 'post') { bar3(x1, y1, x2, y2, 0, 20, 6, '#e8edf2'); } else bar3(x1, y1, x2, y2, 0, 18, 7, '#ff8a1f', .2);
  bar3(430, 250, 466, 214, 8, 4, 3, '#e8edf2');
  for (const m of bumpers) { const lit = m.hit > 0; cyl3(m.x, m.y, 0, m.r * .72, 20, '#e8edf2'); cyl3(m.x, m.y, 20, m.r + (lit ? 3 : 0), 11, lit ? '#d9ffe6' : '#ffffff', lit ? .7 : .15, CAPTEX); }
  for (const g of germs) {
    const c = COLS[g.c][0], bob = 17 + Math.sin(t * 3 + g.t) * 3, w = g.wob > 0 ? Math.sin(t * 40) * 3 : 0, x = g.x + w;
    ball3(x, g.y, bob, 14, c, fever > 0 ? .5 : .08);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + t + g.t; ball3(x + Math.cos(a) * 15, g.y + Math.sin(a) * 15, bob, 4, c); }
    for (const q of [-1, 1]) { ball3(x + q * 5, g.y + 7, bob + 10, 4.2, '#ffffff', .35); ball3(x + q * 5, g.y + 8.5, bob + 13, 2, '#101010'); }
  }
  for (const q of targets) { const h = q.down ? 5 : 24; cyl3(q.x, q.y, 0, q.r, h, q.down ? '#ffd23f' : '#ffffff', q.down ? .5 : 0); ball3(q.x, q.y, h, 5, '#ff8a1f', .2); }
  cyl3(pot.x, pot.y - 30, 0, 15, 20, '#20242a'); for (let i = 0; i < 7; i++) ball3(pot.x + Math.cos(i * 2.4) * 8, pot.y - 30 + Math.sin(i * 2.4) * 8, 21 + (i % 3) * 2, 5, '#ffd23f', .5);
  for (const f of flippers) { const [tx, ty] = tip(f); bar3(f.x, f.y, tx, ty, 4, 14, 15, tilt > 0 ? '#666666' : '#f4f8ff', .1); cyl3(f.x, f.y, 4, 10, 15, '#1fae57'); cyl3(tx, ty, 4, 7.5, 14, '#f4f8ff', .1); }
  // plunger
  const pull = Math.max(0, charge) * 22; cyl3(448, 932 + pull, 0, 9, 16, '#ff3b4e', .2); bar3(448, 936 + pull, 448, 958 + pull, 4, 8, 6, '#c9d2da');
  const shown = state === 'play' ? balls : [];
  for (const b of shown) {
    const [X, Z] = at(b.x, b.y), a = b.spin, c = Math.cos(a), s = Math.sin(a);
    // Dr Ben curled into a ball: he rolls like a wheel, face up towards the player
    draw(BALL, new Float32Array([c * R, s * R, 0, 0, -s * R * .55, c * R * .55, -R * .84, 0, -s * R * .84, c * R * .84, R * .55, 0, X, R + (b === pot.ball ? -5 : 2), Z, 1]), '#ffffff', .25, FACE);
    ball3(b.x, b.y + 10, 1, 7, fever > 0 ? ['#ff3b4e', '#ffd23f', '#3aa0ff'][Math.floor(t * 8) % 3] : COLS[pill][0], .5);
  }
  for (const p of sparks) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; p.vh -= 500 * dt; ball3(p.x, p.y, p.h, 3.5, p.c, .8); }
  sparks = sparks.filter((p) => p.life > 0);
}

/* ---------- high scores and rewards ---------- */
const nice = (n) => Number(n).toLocaleString('en-US');
function setBoard(list) { board = Array.isArray(list) ? list : []; champ = board[0] || null; $('board').replaceChildren(...board.map((e) => { const li = document.createElement('li'); li.textContent = e.name + ' · ' + nice(e.score); return li; })); }
async function api(body) { const r = await fetch('/scores', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined); if (!r.ok) throw new Error(r.status); return r.json(); }
// your saved best comes back with you, even if the server restarted and forgot the board
(async () => { try { const pass = store.get('drben.pass'); setBoard((await api(pass ? { pass } : null)).top); } catch {} })();
fetch('rewards.json', { cache: 'no-store' }).then((r) => r.json()).then((j) => { const u = j?.hellrift3d?.url; if (typeof u === 'string' && u.startsWith('https://')) hellUrl = u; }).catch(() => {});
let finalScore = 0, saved = false, endedAt = 0;
function gameOver() {
  state = 'end'; finalScore = score; saved = false; endedAt = performance.now(); flippers.forEach((f) => (f.on = false));
  $('final').textContent = 'You scored ' + nice(score) + ' and zapped ' + zapped + ' germs. Rift Keys: ' + keys.length + ' of 3.' + (keys.length === 3 && !hellUrl ? ' Hellrift 3D is unlocked for you, and is coming soon.' : '');
  $('pname').value = store.get('drben.name') || store.get('saguaro.name') || ''; $('msg').textContent = ''; $('save').disabled = false;
  $('hell').hidden = !(keys.length === 3 && hellUrl); $('end').hidden = false;
}
$('save').onclick = async () => {
  const name = $('pname').value.trim(); if (!name) return ($('msg').textContent = 'Type your name first.'); if (saved) return;
  $('save').disabled = true; $('msg').textContent = 'Saving';
  try { const j = await api({ name, score: finalScore, pass: store.get('drben.pass') || undefined }); if (j.pass) store.set('drben.pass', j.pass); store.set('drben.name', name); saved = true; setBoard(j.top); $('msg').textContent = 'Saved. Your best score is on the board.'; }
  catch { $('save').disabled = false; $('msg').textContent = 'Could not save. Check your connection and try again.'; }
};
$('hell').onclick = () => { if (hellUrl) location.href = hellUrl; };
$('start').onclick = start; $('again').onclick = () => { if (performance.now() - endedAt > 500) start(); };

/* ---------- controls ---------- */
const holds = new Map(); // pointer or key -> side
function press(id, side) { if (state !== 'play') return; holds.set(id, side); sync(); tone(180, .04, .05); const b = inLane(); if (b && charge < 0 && b.auto === undefined) charge = 0; }
function release(id) { if (!holds.delete(id)) return; sync(); if (!holds.size && charge >= 0) { const b = inLane(); if (b) launch(b, charge); charge = -1; } }
function sync() { flippers[0].on = [...holds.values()].some((s) => s === 0 || s === 2); flippers[1].on = [...holds.values()].some((s) => s === 1 || s === 2); }
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {} const r = cv.getBoundingClientRect(); press(e.pointerId, e.clientX - r.left < r.width / 2 ? 0 : 1); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, (e) => release(e.pointerId));
cv.addEventListener('contextmenu', (e) => e.preventDefault());
const KEY = { KeyZ: 0, ArrowLeft: 0, ShiftLeft: 0, Slash: 1, ArrowRight: 1, ShiftRight: 1, Space: 2 };
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (e.code === 'KeyC') swap(); if (e.code === 'KeyN') nudge(); if (e.code in KEY && state === 'play') { e.preventDefault(); if (!e.repeat) press(e.code, KEY[e.code]); } });
addEventListener('keyup', (e) => release(e.code));
const letGo = () => { holds.clear(); charge = -1; sync(); }; addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
$('swap').onclick = swap; $('nudge').onclick = nudge;
const paintMute = () => ($('mute').textContent = muted ? 'Sound off' : 'Sound on'); paintMute();
$('mute').onclick = () => { muted = !muted; store.set('drben.mute', muted ? '1' : '0'); paintMute(); };
addEventListener('pointerdown', () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} }, true);

doctor($('portrait').getContext('2d'), 340, 340);
fillBottle();
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30); last = now;
  if (state === 'play') { update(dt); music(); }
  render(now / 1000, dt); screen(now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
