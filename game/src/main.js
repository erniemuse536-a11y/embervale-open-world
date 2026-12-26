// Embervale — The Twelve Sunshards. A hand-drawn open world adventure in one canvas:
// a 2600x2600 vale with five biomes, three villages, roads, a river and lake, landmarks,
// a rideable horse, wandering villagers and wildlife, slime combat, a day/night cycle,
// a minimap with a quest compass, and twelve sunshards to recover. No libraries, no assets,
// no network: every sprite is drawn with canvas paths and every sound is synthesized.
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
}
window.addEventListener('resize', resize); resize();

// ---------- deterministic random + value noise ----------
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rng = mulberry(20261226);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const TAU = Math.PI * 2;
const noiseGrid = new Float32Array(64 * 64);
for (let i = 0; i < noiseGrid.length; i++) noiseGrid[i] = rng();
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const s = (a, b) => noiseGrid[((b & 63) << 6) | (a & 63)];
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(s(xi, yi), s(xi + 1, yi), u), lerp(s(xi, yi + 1), s(xi + 1, yi + 1), u), v);
}
const fbm = (x, y) => noise(x, y) * 0.6 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.12;

// ---------- world layout ----------
const WORLD = 2600;
const VILLAGES = [
  { name: 'Emberbrook', x: 1300, y: 1500, houses: 7, roof: '#b5542d' },
  { name: 'Pinehollow', x: 560, y: 720, houses: 5, roof: '#5d7a4a' },
  { name: 'Dunemarket', x: 2050, y: 1980, houses: 6, roof: '#c98a3d' },
];
const LANDMARKS = [
  { name: 'Frostspire Peak', x: 1250, y: 260, kind: 'peak' },
  { name: 'Old Windmill', x: 920, y: 1180, kind: 'windmill' },
  { name: 'Sunken Ruins', x: 1750, y: 900, kind: 'ruins' },
  { name: 'Lake Miren', x: 1980, y: 620, kind: 'lake' },
  { name: 'Ember Lighthouse', x: 2380, y: 1420, kind: 'lighthouse' },
  { name: 'Whisperwood Heart', x: 420, y: 1350, kind: 'hearttree' },
  { name: 'Crystal Hollow', x: 760, y: 2050, kind: 'crystals' },
  { name: 'The Broken Crown', x: 1500, y: 480, kind: 'crown' },
];
const SHARD_SPOTS = [
  [1250, 330], [920, 1090], [1750, 830], [1980, 540], [2380, 1330], [420, 1260],
  [760, 1970], [1500, 400], [300, 300], [2300, 2300], [350, 2320], [1300, 1420],
];
const riverX = (y) => 1650 + Math.sin(y * 0.0022) * 260 + Math.sin(y * 0.006) * 60;
const inLake = (x, y) => ((x - 1980) / 330) ** 2 + ((y - 620) / 210) ** 2 < 1;
const inRiver = (x, y) => Math.abs(x - riverX(y)) < 46 && y > 500;
const inWater = (x, y) => inLake(x, y) || inRiver(x, y);
function biome(x, y) {
  if (inWater(x, y)) return 'water';
  const n = fbm(x * 0.0016, y * 0.0016);
  if (y < 430 + n * 160) return 'snow';
  if (y > 1850 + n * 200 && x > 900) return 'desert';
  if (x < 900 && n > 0.42) return 'forest';
  if (n > 0.68) return 'forest';
  return 'meadow';
}
const ROADS = [
  [1300, 1500, 560, 720], [1300, 1500, 2050, 1980], [1300, 1500, 920, 1180],
  [560, 720, 420, 1350], [1300, 1500, 1750, 900], [2050, 1980, 2380, 1420],
  [920, 1180, 760, 2050], [1750, 900, 1500, 480],
];
function roadDist(x, y) {
  let best = 1e9;
  for (const [ax, ay, bx, by] of ROADS) {
    const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
  }
  return best;
}

// ---------- pre-rendered ground ----------
const ground = document.createElement('canvas');
ground.width = ground.height = WORLD;
(function paintGround() {
  const g = ground.getContext('2d');
  const palettes = {
    meadow: ['#69a854', '#5f9c4c', '#74b35c'], forest: ['#4d7f43', '#45753c', '#558a49'],
    snow: ['#e8eef4', '#dde7f0', '#f2f6fa'], desert: ['#e0bd7e', '#d8b26f', '#e9c98d'],
    water: ['#3d7ea6', '#35759c', '#478cb4'],
  };
  const cell = 26;
  for (let y = 0; y < WORLD; y += cell) for (let x = 0; x < WORLD; x += cell) {
    const b = biome(x + cell / 2, y + cell / 2), p = palettes[b];
    g.fillStyle = p[Math.floor(fbm(x * 0.01, y * 0.01) * 3) % 3];
    g.fillRect(x, y, cell + 1, cell + 1);
  }
  // soft biome blending patches
  for (let i = 0; i < 2600; i++) {
    const x = rng() * WORLD, y = rng() * WORLD, b = biome(x, y);
    g.fillStyle = palettes[b][Math.floor(rng() * 3)] + '55';
    g.beginPath(); g.ellipse(x, y, 20 + rng() * 60, 12 + rng() * 34, rng() * TAU, 0, TAU); g.fill();
  }
  // sandy shores
  g.strokeStyle = '#e6d29a'; g.lineWidth = 15; g.lineCap = 'round';
  g.beginPath(); g.ellipse(1980, 620, 336, 216, 0, 0, TAU); g.stroke();
  g.beginPath(); for (let y = 500; y <= WORLD; y += 40) { const x = riverX(y); y === 500 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  // water body with depth gradient
  const wg = g.createRadialGradient(1980, 620, 40, 1980, 620, 340);
  wg.addColorStop(0, '#5aa3c4'); wg.addColorStop(1, '#2f6d94');
  g.fillStyle = wg; g.beginPath(); g.ellipse(1980, 620, 330, 210, 0, 0, TAU); g.fill();
  g.strokeStyle = '#35759c'; g.lineWidth = 92;
  g.beginPath(); for (let y = 500; y <= WORLD + 40; y += 40) { const x = riverX(y); y === 500 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  g.strokeStyle = '#4d93ba'; g.lineWidth = 58;
  g.beginPath(); for (let y = 500; y <= WORLD + 40; y += 40) { const x = riverX(y); y === 500 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  // roads
  for (const [ax, ay, bx, by] of ROADS) {
    g.strokeStyle = '#c9a86f'; g.lineWidth = 30;
    g.beginPath(); g.moveTo(ax, ay);
    g.quadraticCurveTo((ax + bx) / 2 + (rng() - 0.5) * 160, (ay + by) / 2 + (rng() - 0.5) * 160, bx, by); g.stroke();
    g.strokeStyle = '#dcc08a'; g.lineWidth = 20; g.stroke();
  }
  // bridge over the river on the Emberbrook-Dunemarket road
  const bx = riverX(1760);
  g.fillStyle = '#8a6238'; g.fillRect(bx - 95, 1738, 190, 44);
  g.fillStyle = '#a67c48'; for (let i = 0; i < 10; i++) g.fillRect(bx - 95 + i * 19, 1738, 15, 44);
  g.fillStyle = '#6f4e2a'; g.fillRect(bx - 95, 1732, 190, 7); g.fillRect(bx - 95, 1781, 190, 7);
  // speckles: grass tufts, pebbles, flowers
  for (let i = 0; i < 9000; i++) {
    const x = rng() * WORLD, y = rng() * WORLD, b = biome(x, y);
    if (b === 'water') continue;
    if (b === 'meadow' || b === 'forest') {
      g.strokeStyle = rng() < 0.5 ? '#4e8a3e' : '#7fbf62'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y - 7 - rng() * 5); g.moveTo(x + 3, y); g.lineTo(x + 5, y - 6 - rng() * 5); g.stroke();
      if (rng() < 0.06) { g.fillStyle = ['#ffd166', '#ef6f9c', '#ffffff', '#b388eb'][Math.floor(rng() * 4)]; g.beginPath(); g.arc(x, y - 4, 3, 0, TAU); g.fill(); }
    } else {
      g.fillStyle = b === 'snow' ? '#ffffff88' : '#c8a15e88';
      g.beginPath(); g.ellipse(x, y, 3 + rng() * 7, 2 + rng() * 4, 0, 0, TAU); g.fill();
    }
  }
})();

// ---------- world objects ----------
const objects = []; // {kind,x,y,s,hue,...} drawn y-sorted
function scatter(kind, count, test) {
  let placed = 0, guard = 0;
  while (placed < count && guard++ < count * 40) {
    const x = 60 + rng() * (WORLD - 120), y = 60 + rng() * (WORLD - 120);
    if (!test(x, y) || roadDist(x, y) < 34) continue;
    if (VILLAGES.some(v => Math.hypot(x - v.x, y - v.y) < 150)) continue;
    objects.push({ kind, x, y, s: 0.75 + rng() * 0.6, seed: rng() * TAU });
    placed++;
  }
}
scatter('pine', 340, (x, y) => biome(x, y) === 'forest' || biome(x, y) === 'snow');
scatter('oak', 210, (x, y) => biome(x, y) === 'meadow');
scatter('cactus', 70, (x, y) => biome(x, y) === 'desert');
scatter('rock', 130, (x, y) => biome(x, y) !== 'water');
scatter('bush', 160, (x, y) => ['meadow', 'forest'].includes(biome(x, y)));
scatter('crystal', 26, (x, y) => Math.hypot(x - 760, y - 2050) < 300);
for (const v of VILLAGES) for (let i = 0; i < v.houses; i++) {
  const a = (i / v.houses) * TAU + rng() * 0.5, r = 55 + rng() * 85;
  objects.push({ kind: 'house', x: v.x + Math.cos(a) * r, y: v.y + Math.sin(a) * r * 0.8, s: 0.9 + rng() * 0.35, roof: v.roof, seed: rng() * TAU });
}
objects.push({ kind: 'well', x: 1300, y: 1500, s: 1, seed: 1 });
for (const l of LANDMARKS) objects.push({ kind: l.kind, x: l.x, y: l.y, s: 1, seed: rng() * TAU, name: l.name });
const SOLIDS = new Set(['pine', 'oak', 'house', 'rock', 'windmill', 'lighthouse', 'peak', 'hearttree', 'well', 'cactus']);
const solidR = (o) => o.kind === 'house' ? 44 * o.s : o.kind === 'peak' ? 120 : o.kind === 'hearttree' ? 30 : 16 * o.s;

// ---------- game state ----------
const S = {
  screen: 'title', time: 0, dayT: 0.32, timer: 0, shards: 0, coins: 0, kills: 0,
  shake: 0, message: '', messageT: 0, banner: '', bannerT: 0, discovered: new Set(),
};
const player = { x: 1300, y: 1585, vx: 0, vy: 0, face: 1, walk: 0, hp: 6, maxHp: 6, stamina: 1, swing: 0, hurt: 0, mounted: false };
const horse = { x: 1375, y: 1605, face: -1, walk: 0, graze: 0 };
let shards = [], slimes = [], villagers = [], sheep = [], deer = [], coins = [], particles = [], floaters = [];
function resetWorld() {
  player.x = 1300; player.y = 1585; player.hp = player.maxHp; player.mounted = false; player.swing = 0; player.hurt = 0;
  horse.x = 1375; horse.y = 1605;
  S.shards = 0; S.coins = 0; S.kills = 0; S.timer = 0; S.dayT = 0.32; S.discovered = new Set(['Emberbrook']);
  shards = SHARD_SPOTS.map(([x, y], i) => ({ x, y, got: false, phase: i * 0.7 }));
  slimes = []; villagers = []; sheep = []; deer = []; coins = []; particles = []; floaters = [];
  for (let i = 0; i < 26; i++) {
    let x, y, guard = 0;
    do { x = 150 + rng() * (WORLD - 300); y = 150 + rng() * (WORLD - 300); } while ((inWater(x, y) || Math.hypot(x - 1300, y - 1500) < 420) && guard++ < 60);
    slimes.push({ x, y, hp: 3, hop: rng() * TAU, vx: 0, vy: 0, flash: 0, hue: [95, 150, 265, 330][i % 4] });
  }
  const skins = ['#f2c49b', '#c98a5e', '#8a5a3b', '#f7d7b5'], tunics = ['#4a7fb5', '#b5542d', '#5d8a4a', '#8a5aa6', '#c9a03d'];
  for (const v of VILLAGES) for (let i = 0; i < 4; i++)
    villagers.push({ x: v.x + (rng() - 0.5) * 220, y: v.y + (rng() - 0.5) * 170, home: v, tx: v.x, ty: v.y, wait: rng() * 3, walk: rng() * TAU, face: 1, skin: skins[i % 4], tunic: tunics[Math.floor(rng() * 5)], hair: ['#3a2a1a', '#6b4423', '#222', '#a67c48'][i % 4] });
  for (let i = 0; i < 14; i++) sheep.push({ x: 1000 + rng() * 700, y: 1250 + rng() * 500, tx: 0, ty: 0, wait: rng() * 4, walk: rng() * TAU, face: 1 });
  for (let i = 0; i < 10; i++) deer.push({ x: 200 + rng() * 800, y: 500 + rng() * 1200, tx: 0, ty: 0, wait: rng() * 4, walk: rng() * TAU, face: 1, flee: 0 });
  for (const s of sheep.concat(deer)) { s.tx = s.x; s.ty = s.y; }
}
resetWorld();
function say(text, secs = 3.4) { S.message = text; S.messageT = secs; }
function banner(text) { S.banner = text; S.bannerT = 3.2; }
function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) { const a = rng() * TAU, v = speed * (0.3 + rng() * 0.9); particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.7 + rng() * 0.5, t: 0, color, r: 2 + rng() * 3.5 }); }
}
function floater(x, y, text, color = '#ffe9a8') { floaters.push({ x, y, text, color, t: 0 }); }

// ---------- synthesized sound ----------
let audio = null, muted = false;
function beep(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* audio is optional */ }
}
const sfx = {
  shard() { [880, 1174, 1568].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'sine', 0.13), i * 90)); },
  coin() { beep(1318, 0.12, 'square', 0.05); setTimeout(() => beep(1760, 0.2, 'square', 0.05), 70); },
  swing() { beep(520, 0.14, 'sawtooth', 0.035, -340); },
  hit() { beep(190, 0.16, 'triangle', 0.14, -90); },
  hurt() { beep(150, 0.3, 'sawtooth', 0.1, -70); },
  neigh() { beep(620, 0.4, 'sawtooth', 0.045, -260); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => beep(f, 0.5, 'triangle', 0.12), i * 140)); },
};

// ---------- input ----------
const keys = new Set();
let joy = null;
window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key === 'Enter' || e.key === ' ') advance();
  if (e.key.toLowerCase() === 'm') { muted = !muted; say(muted ? 'Sound off' : 'Sound on', 1.4); }
  if (e.key.toLowerCase() === 'p' || e.key === 'Escape') { if (S.screen === 'play') S.screen = 'pause'; else if (S.screen === 'pause') S.screen = 'play'; }
  if (e.key.toLowerCase() === 'e') interact();
  if (e.key.toLowerCase() === 'j') swing();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', (e) => {
  if (S.screen !== 'play') { advance(); return; }
  if (e.pointerType === 'touch') joy = { id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0 };
  else swing();
});
canvas.addEventListener('pointermove', (e) => { if (joy && e.pointerId === joy.id) { joy.dx = e.clientX - joy.sx; joy.dy = e.clientY - joy.sy; } });
canvas.addEventListener('pointerup', () => { joy = null; });
let zoom = 1;
canvas.addEventListener('wheel', (e) => { zoom = clamp(zoom - Math.sign(e.deltaY) * 0.09, 0.62, 1.5); }, { passive: true });
function advance() {
  if (S.screen === 'title') { S.screen = 'play'; banner('Emberbrook'); say('Recover the 12 sunshards scattered across Embervale. Follow the golden compass!'); }
  else if (S.screen === 'win' || S.screen === 'over') { resetWorld(); S.screen = 'play'; banner('Emberbrook'); }
  else if (S.screen === 'pause') S.screen = 'play';
}
function interact() {
  if (S.screen !== 'play') return;
  if (player.mounted) { player.mounted = false; horse.x = player.x + 34; horse.y = player.y + 8; say('You dismount.'); return; }
  if (dist(player, horse) < 74) { player.mounted = true; sfx.neigh(); say('You mount Cinder. Shift to gallop, E to dismount.'); }
}
function swing() {
  if (S.screen !== 'play' || player.swing > 0 || player.mounted) return;
  player.swing = 0.32; sfx.swing();
  for (const s of slimes) {
    if (s.hp > 0 && Math.hypot(s.x - player.x, s.y - player.y) < 86) {
      s.hp--; s.flash = 0.18; const a = Math.atan2(s.y - player.y, s.x - player.x);
      s.vx += Math.cos(a) * 260; s.vy += Math.sin(a) * 260; sfx.hit(); burst(s.x, s.y - 14, `hsl(${s.hue} 70% 65%)`, 10, 110);
      if (s.hp <= 0) {
        S.kills++; burst(s.x, s.y - 10, `hsl(${s.hue} 80% 70%)`, 26, 170);
        coins.push({ x: s.x, y: s.y, t: 0 }); floater(s.x, s.y - 44, '+1 coin');
        if (rng() < 0.35 && player.hp < player.maxHp) { player.hp++; floater(player.x, player.y - 64, '+1 heart', '#ff9db1'); }
      }
    }
  }
}

// ---------- simulation ----------
function blocked(x, y, r = 14) {
  if (x < 40 || y < 40 || x > WORLD - 40 || y > WORLD - 40) return true;
  const onBridge = Math.abs(y - 1760) < 34 && Math.abs(x - riverX(1760)) < 110;
  if (inWater(x, y) && !onBridge) return true;
  for (const o of objects) if (SOLIDS.has(o.kind) && Math.hypot(x - o.x, y - o.y) < solidR(o) * 0.62 + r) return true;
  return false;
}
function moveEntity(e, dx, dy, r = 14) {
  if (!blocked(e.x + dx, e.y, r)) e.x += dx;
  if (!blocked(e.x, e.y + dy, r)) e.y += dy;
}
function wander(e, dt, speed, home, radius) {
  e.wait -= dt;
  const d = Math.hypot(e.tx - e.x, e.ty - e.y);
  if (d < 12 || e.wait < -6) {
    e.wait = 1 + rng() * 3.5;
    e.tx = clamp(home.x + (rng() - 0.5) * radius * 2, 60, WORLD - 60);
    e.ty = clamp(home.y + (rng() - 0.5) * radius * 2, 60, WORLD - 60);
    if (inWater(e.tx, e.ty)) { e.tx = home.x; e.ty = home.y; }
  }
  if (e.wait > 0) return false;
  const a = Math.atan2(e.ty - e.y, e.tx - e.x);
  moveEntity(e, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt, 10);
  e.face = Math.cos(a) >= 0 ? 1 : -1; e.walk += dt * speed * 0.09;
  return true;
}
function update(dt) {
  S.time += dt;
  if (S.messageT > 0) S.messageT -= dt;
  if (S.bannerT > 0) S.bannerT -= dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.2);
  for (const p of particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.vx *= 0.96; }
  particles = particles.filter(p => p.t < p.life);
  for (const f of floaters) { f.t += dt; f.y -= 34 * dt; }
  floaters = floaters.filter(f => f.t < 1.5);
  for (const v of villagers) wander(v, dt, 46, v.home, 150);
  for (const s of sheep) wander(s, dt, 30, { x: 1350, y: 1500 }, 420);
  for (const d of deer) {
    const near = Math.hypot(d.x - player.x, d.y - player.y) < 170;
    if (near && S.screen === 'play') {
      const a = Math.atan2(d.y - player.y, d.x - player.x);
      moveEntity(d, Math.cos(a) * 210 * dt, Math.sin(a) * 210 * dt, 10);
      d.face = Math.cos(a) >= 0 ? 1 : -1; d.walk += dt * 18;
    } else wander(d, dt, 42, { x: 600, y: 1000 }, 520);
  }
  if (S.screen !== 'play') return;
  S.timer += dt;
  S.dayT = (S.dayT + dt / 240) % 1; // a full day every four minutes
  // player movement
  let mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  let my = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  if (joy && Math.hypot(joy.dx, joy.dy) > 14) { const a = Math.atan2(joy.dy, joy.dx); mx = Math.cos(a); my = Math.sin(a); }
  const len = Math.hypot(mx, my) || 1; mx /= len; my /= len;
  const sprinting = keys.has('shift') && player.stamina > 0.02 && (mx || my);
  const speed = player.mounted ? (sprinting ? 460 : 300) : (sprinting ? 300 : 185);
  if (sprinting && !player.mounted) player.stamina = Math.max(0, player.stamina - dt * 0.32);
  else player.stamina = Math.min(1, player.stamina + dt * 0.22);
  if (mx || my) {
    moveEntity(player, mx * speed * dt, my * speed * dt, 14);
    if (mx) player.face = mx > 0 ? 1 : -1;
    player.walk += dt * (player.mounted ? 13 : 10);
    if (player.mounted && Math.random() < dt * 22) particles.push({ x: player.x - mx * 26, y: player.y + 16, vx: -mx * 30, vy: -14, life: 0.55, t: 0, color: '#d8c49a99', r: 4 + rng() * 4 });
  }
  if (player.mounted) { horse.x = player.x; horse.y = player.y + 6; horse.face = player.face; horse.walk = player.walk; }
  else horse.graze += dt;
  if (player.swing > 0) player.swing -= dt;
  if (player.hurt > 0) player.hurt -= dt;
  // slimes: hop toward the player when close, wander otherwise
  for (const s of slimes) {
    if (s.hp <= 0) continue;
    s.hop += dt * 5.2; if (s.flash > 0) s.flash -= dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.86; s.vy *= 0.86;
    const d = Math.hypot(player.x - s.x, player.y - s.y);
    const hopPulse = Math.max(0, Math.sin(s.hop)) ** 2;
    if (d < 330 && d > 34) {
      const a = Math.atan2(player.y - s.y, player.x - s.x);
      moveEntity(s, Math.cos(a) * 88 * hopPulse * dt * 2.4, Math.sin(a) * 88 * hopPulse * dt * 2.4, 12);
    }
    if (d < 40 && player.hurt <= 0 && !player.mounted) {
      player.hp--; player.hurt = 1.1; S.shake = 0.55; sfx.hurt();
      burst(player.x, player.y - 30, '#ff8fa3', 12, 120);
      say(player.hp > 0 ? 'A slime bumps you! Click or press J to swing your sword.' : '', 2.4);
      if (player.hp <= 0) { S.screen = 'over'; }
    }
  }
  // pickups
  for (const sh of shards) if (!sh.got && Math.hypot(sh.x - player.x, sh.y - player.y) < 52) {
    sh.got = true; S.shards++; sfx.shard(); burst(sh.x, sh.y - 26, '#ffd166', 34, 200);
    floater(sh.x, sh.y - 70, `Sunshard ${S.shards} / 12`);
    say(S.shards >= 12 ? 'The vale blazes with light again!' : `${12 - S.shards} sunshards still lost in Embervale.`);
    if (S.shards >= 12) { S.screen = 'win'; sfx.win(); }
  }
  for (const c of coins) { c.t += dt; if (!c.got && Math.hypot(c.x - player.x, c.y - player.y) < 44) { c.got = true; S.coins++; sfx.coin(); } }
  coins = coins.filter(c => !c.got && c.t < 40);
  // discovery banners
  for (const place of VILLAGES.concat(LANDMARKS)) {
    if (!S.discovered.has(place.name) && Math.hypot(place.x - player.x, place.y - player.y) < 300) {
      S.discovered.add(place.name); banner(place.name); beep(784, 0.4, 'triangle', 0.07);
    }
  }
  statusEl.textContent = `Sunshards ${S.shards} of 12, health ${player.hp}, coins ${S.coins}`;
}

// ---------- drawing helpers ----------
function shadow(x, y, rx, ry = rx * 0.32) { ctx.fillStyle = 'rgba(20,40,25,0.28)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); }
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function drawTree(o, t) {
  const sway = Math.sin(t * 1.3 + o.seed) * 2;
  shadow(o.x, o.y + 4, 30 * o.s);
  ctx.fillStyle = '#6b4423'; ctx.fillRect(o.x - 5 * o.s, o.y - 26 * o.s, 10 * o.s, 30 * o.s);
  if (o.kind === 'pine') {
    const snow = biome(o.x, o.y) === 'snow';
    for (let i = 0; i < 3; i++) {
      const w = (52 - i * 12) * o.s, y = o.y - (24 + i * 26) * o.s;
      ctx.fillStyle = ['#2f5d3a', '#376b42', '#40794c'][i];
      ctx.beginPath(); ctx.moveTo(o.x - w / 2 + sway * i * 0.4, y); ctx.lineTo(o.x + sway * (i + 1) * 0.4, y - 40 * o.s); ctx.lineTo(o.x + w / 2 + sway * i * 0.4, y); ctx.closePath(); ctx.fill();
      if (snow) { ctx.fillStyle = '#eef4f9'; ctx.beginPath(); ctx.moveTo(o.x - w * 0.26, y - 22 * o.s); ctx.lineTo(o.x, y - 40 * o.s); ctx.lineTo(o.x + w * 0.26, y - 22 * o.s); ctx.closePath(); ctx.fill(); }
    }
  } else {
    const blobs = [[0, -62, 34], [-26, -46, 25], [26, -48, 26], [-12, -78, 24], [14, -80, 22]];
    for (const [dx, dy, r] of blobs) {
      ctx.fillStyle = '#3f7d3a'; ctx.beginPath(); ctx.arc(o.x + dx * o.s + sway, o.y + dy * o.s, r * o.s, 0, TAU); ctx.fill();
      ctx.fillStyle = '#55a04a'; ctx.beginPath(); ctx.arc(o.x + (dx - 6) * o.s + sway, o.y + (dy - 7) * o.s, r * 0.62 * o.s, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#e4572e';
    for (let i = 0; i < 5; i++) { const a = o.seed + i * 1.7; ctx.beginPath(); ctx.arc(o.x + Math.cos(a) * 26 * o.s + sway, o.y - 58 * o.s + Math.sin(a) * 20 * o.s, 3.4 * o.s, 0, TAU); ctx.fill(); }
  }
}
function drawHouse(o, t) {
  const w = 92 * o.s, h = 62 * o.s, x = o.x - w / 2, y = o.y - h;
  shadow(o.x, o.y + 8, w * 0.58, 13 * o.s);
  ctx.fillStyle = '#f3e2c2'; rr(x, y, w, h, 5); ctx.fill();
  ctx.fillStyle = '#e3cda4'; ctx.fillRect(x, y + h - 12 * o.s, w, 12 * o.s);
  ctx.fillStyle = o.roof;
  ctx.beginPath(); ctx.moveTo(x - 10 * o.s, y + 4); ctx.lineTo(o.x, y - 44 * o.s); ctx.lineTo(x + w + 10 * o.s, y + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath(); ctx.moveTo(o.x, y - 44 * o.s); ctx.lineTo(x + w + 10 * o.s, y + 4); ctx.lineTo(o.x, y + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a4a26'; rr(o.x - 11 * o.s, y + h - 38 * o.s, 22 * o.s, 38 * o.s, 9 * o.s); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(o.x + 6 * o.s, y + h - 19 * o.s, 2.6 * o.s, 0, TAU); ctx.fill();
  const lit = daylight() < 0.45;
  for (const dx of [-30, 30]) {
    ctx.fillStyle = lit ? '#ffca6a' : '#9fc6d8'; rr(o.x + dx * o.s - 9 * o.s, y + 16 * o.s, 18 * o.s, 18 * o.s, 3); ctx.fill();
    ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 2.4 * o.s; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(o.x + dx * o.s, y + 16 * o.s); ctx.lineTo(o.x + dx * o.s, y + 34 * o.s); ctx.stroke();
  }
  // chimney smoke
  ctx.fillStyle = '#9a8f85'; ctx.fillRect(x + w - 24 * o.s, y - 40 * o.s, 13 * o.s, 26 * o.s);
  for (let i = 0; i < 3; i++) {
    const p = ((t * 0.24 + o.seed + i / 3) % 1);
    ctx.fillStyle = `rgba(240,244,248,${0.5 * (1 - p)})`;
    ctx.beginPath(); ctx.arc(x + w - 17 * o.s + p * 22, y - 46 * o.s - p * 44, (5 + p * 11) * o.s, 0, TAU); ctx.fill();
  }
}
function drawLandmark(o, t) {
  const { x, y } = o;
  if (o.kind === 'peak') {
    shadow(x, y + 30, 190, 34);
    ctx.fillStyle = '#7d8aa0'; ctx.beginPath(); ctx.moveTo(x - 200, y + 40); ctx.lineTo(x, y - 300); ctx.lineTo(x + 200, y + 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#95a5bb'; ctx.beginPath(); ctx.moveTo(x - 200, y + 40); ctx.lineTo(x, y - 300); ctx.lineTo(x - 30, y + 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f8fc'; ctx.beginPath(); ctx.moveTo(x - 58, y - 212); ctx.lineTo(x, y - 300); ctx.lineTo(x + 58, y - 212); ctx.lineTo(x + 26, y - 188); ctx.lineTo(x, y - 206); ctx.lineTo(x - 28, y - 186); ctx.closePath(); ctx.fill();
  } else if (o.kind === 'windmill') {
    shadow(x, y + 8, 58, 15);
    ctx.fillStyle = '#e8dcc4'; ctx.beginPath(); ctx.moveTo(x - 34, y); ctx.lineTo(x - 20, y - 150); ctx.lineTo(x + 20, y - 150); ctx.lineTo(x + 34, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5542d'; ctx.beginPath(); ctx.moveTo(x - 28, y - 148); ctx.lineTo(x, y - 196); ctx.lineTo(x + 28, y - 148); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a4a26'; rr(x - 11, y - 42, 22, 42, 9); ctx.fill();
    ctx.save(); ctx.translate(x, y - 158); ctx.rotate(t * 0.55);
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillStyle = '#f6efdd'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(13, -16); ctx.lineTo(13, -92); ctx.lineTo(0, -78); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -92); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#5d3d1e'; ctx.beginPath(); ctx.arc(x, y - 158, 8, 0, TAU); ctx.fill();
  } else if (o.kind === 'lighthouse') {
    shadow(x, y + 8, 52, 14);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#f2ede2' : '#d94f3d'; const w = 44 - i * 4; ctx.fillRect(x - w / 2, y - 34 - i * 34, w, 34); }
    ctx.fillStyle = '#33404f'; ctx.fillRect(x - 17, y - 224, 34, 26);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 211, 10 + Math.sin(t * 3) * 1.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#33404f'; ctx.beginPath(); ctx.moveTo(x - 22, y - 224); ctx.lineTo(x, y - 252); ctx.lineTo(x + 22, y - 224); ctx.closePath(); ctx.fill();
    if (daylight() < 0.5) {
      const a = t * 0.7, grad = ctx.createRadialGradient(x, y - 211, 10, x, y - 211, 330);
      grad.addColorStop(0, 'rgba(255,220,130,0.34)'); grad.addColorStop(1, 'rgba(255,220,130,0)');
      ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(x, y - 211);
      ctx.arc(x, y - 211, 330, a - 0.16, a + 0.16); ctx.closePath(); ctx.fill();
    }
  } else if (o.kind === 'ruins' || o.kind === 'crown') {
    shadow(x, y + 10, 120, 22);
    for (let i = 0; i < 7; i++) {
      const px = x - 96 + i * 32, h = 56 + ((i * 37) % 70);
      ctx.fillStyle = i % 2 ? '#b8b2a4' : '#a49d8d'; ctx.fillRect(px, y - h, 22, h);
      ctx.fillStyle = '#8f887a'; ctx.fillRect(px - 3, y - h - 8, 28, 9);
      ctx.fillStyle = '#5d8a4a'; ctx.fillRect(px, y - h + 14, 22, 7);
    }
    ctx.fillStyle = '#98917f'; ctx.fillRect(x - 110, y - 12, 220, 14);
  } else if (o.kind === 'hearttree') {
    shadow(x, y + 10, 110, 24);
    ctx.fillStyle = '#5d3d1e'; ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.quadraticCurveTo(x - 14, y - 110, x - 40, y - 170); ctx.lineTo(x - 14, y - 176); ctx.quadraticCurveTo(x, y - 120, x + 16, y - 178); ctx.lineTo(x + 42, y - 168); ctx.quadraticCurveTo(x + 16, y - 104, x + 26, y); ctx.closePath(); ctx.fill();
    for (const [dx, dy, r, c] of [[0, -230, 92, '#2f6b3c'], [-78, -190, 62, '#37804a'], [78, -196, 66, '#37804a'], [0, -292, 64, '#43945a'], [-40, -252, 56, '#4da463'], [44, -256, 54, '#4da463']]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + dx + Math.sin(t + dx) * 3, y + dy, r, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 14; i++) { const a = t * 0.6 + i * 1.9; ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t * 2 + i); ctx.beginPath(); ctx.arc(x + Math.cos(a) * 92, y - 210 + Math.sin(a * 1.3) * 58, 3.4, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
  } else if (o.kind === 'crystals') {
    for (let i = 0; i < 6; i++) {
      const px = x - 70 + i * 28, h = 44 + ((i * 29) % 66);
      ctx.fillStyle = ['#8a6fd6', '#a78bfa', '#6fd3d6'][i % 3];
      ctx.beginPath(); ctx.moveTo(px - 13, y); ctx.lineTo(px, y - h); ctx.lineTo(px + 13, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(px, y - h); ctx.lineTo(px + 5, y - h * 0.4); ctx.lineTo(px, y); ctx.closePath(); ctx.fill();
    }
  } else if (o.kind === 'well') {
    shadow(x, y + 8, 42, 12);
    ctx.fillStyle = '#9a958a'; ctx.beginPath(); ctx.ellipse(x, y, 38, 20, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3d6d8f'; ctx.beginPath(); ctx.ellipse(x, y - 3, 29, 14, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(x - 36, y - 66, 7, 62); ctx.fillRect(x + 29, y - 66, 7, 62);
    ctx.fillStyle = '#b5542d'; ctx.beginPath(); ctx.moveTo(x - 48, y - 62); ctx.lineTo(x, y - 96); ctx.lineTo(x + 48, y - 62); ctx.closePath(); ctx.fill();
  }
}
function drawObject(o, t) {
  if (o.kind === 'pine' || o.kind === 'oak') return drawTree(o, t);
  if (o.kind === 'house') return drawHouse(o, t);
  if (['peak', 'windmill', 'lighthouse', 'ruins', 'crown', 'hearttree', 'crystals', 'well'].includes(o.kind)) return drawLandmark(o, t);
  shadow(o.x, o.y + 3, 18 * o.s);
  if (o.kind === 'rock') {
    ctx.fillStyle = '#8d94a0'; ctx.beginPath(); ctx.moveTo(o.x - 22 * o.s, o.y); ctx.lineTo(o.x - 10 * o.s, o.y - 24 * o.s); ctx.lineTo(o.x + 12 * o.s, o.y - 28 * o.s); ctx.lineTo(o.x + 24 * o.s, o.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aab2bd'; ctx.beginPath(); ctx.moveTo(o.x - 10 * o.s, o.y - 24 * o.s); ctx.lineTo(o.x + 12 * o.s, o.y - 28 * o.s); ctx.lineTo(o.x + 4 * o.s, o.y - 6 * o.s); ctx.closePath(); ctx.fill();
  } else if (o.kind === 'cactus') {
    ctx.strokeStyle = '#3e7d4e'; ctx.lineWidth = 13 * o.s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x, o.y - 52 * o.s); ctx.stroke();
    ctx.lineWidth = 9 * o.s;
    ctx.beginPath(); ctx.moveTo(o.x, o.y - 30 * o.s); ctx.lineTo(o.x - 18 * o.s, o.y - 30 * o.s); ctx.lineTo(o.x - 18 * o.s, o.y - 46 * o.s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(o.x, o.y - 38 * o.s); ctx.lineTo(o.x + 17 * o.s, o.y - 38 * o.s); ctx.lineTo(o.x + 17 * o.s, o.y - 52 * o.s); ctx.stroke();
    ctx.fillStyle = '#ef6f9c'; ctx.beginPath(); ctx.arc(o.x, o.y - 56 * o.s, 5 * o.s, 0, TAU); ctx.fill();
  } else if (o.kind === 'bush') {
    for (const [dx, dy, r] of [[-13, -10, 15], [12, -12, 16], [0, -22, 17]]) {
      ctx.fillStyle = '#477f3d'; ctx.beginPath(); ctx.arc(o.x + dx * o.s, o.y + dy * o.s, r * o.s, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5da34e'; ctx.beginPath(); ctx.arc(o.x + (dx - 4) * o.s, o.y + (dy - 5) * o.s, r * 0.6 * o.s, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#e4572e'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(o.x + Math.cos(o.seed + i * 1.6) * 15 * o.s, o.y - 16 * o.s + Math.sin(o.seed + i) * 8 * o.s, 3 * o.s, 0, TAU); ctx.fill(); }
  } else if (o.kind === 'crystal') {
    ctx.fillStyle = '#8a6fd6'; ctx.beginPath(); ctx.moveTo(o.x - 10 * o.s, o.y); ctx.lineTo(o.x, o.y - 42 * o.s); ctx.lineTo(o.x + 10 * o.s, o.y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.moveTo(o.x, o.y - 42 * o.s); ctx.lineTo(o.x + 4 * o.s, o.y - 14 * o.s); ctx.lineTo(o.x, o.y); ctx.closePath(); ctx.fill();
  }
}

function drawPerson(x, y, face, walk, opts) {
  const bob = Math.abs(Math.sin(walk)) * 3, legSwing = Math.sin(walk) * 9;
  shadow(x, y + 4, 17, 6);
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(face, 1);
  ctx.strokeStyle = opts.pants; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(legSwing * 0.7, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(-legSwing * 0.7, 0); ctx.stroke();
  ctx.fillStyle = opts.tunic; rr(-11, -52, 22, 34, 8); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(-11, -28, 22, 6);
  ctx.strokeStyle = opts.skin; ctx.lineWidth = 6.5;
  ctx.beginPath(); ctx.moveTo(-8, -46); ctx.lineTo(-13 - legSwing * 0.4, -26); ctx.stroke();
  if (!opts.sword) { ctx.beginPath(); ctx.moveTo(8, -46); ctx.lineTo(13 + legSwing * 0.4, -26); ctx.stroke(); }
  ctx.fillStyle = opts.skin; ctx.beginPath(); ctx.arc(0, -64, 12.5, 0, TAU); ctx.fill();
  ctx.fillStyle = opts.hair;
  ctx.beginPath(); ctx.arc(-1, -68, 13, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  if (opts.longHair) { rr(-15, -72, 9, 40, 4.5); ctx.fill(); ctx.beginPath(); ctx.arc(0, -70, 13.5, Math.PI, TAU); ctx.fill(); }
  ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(5.5, -63, 1.9, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#a35d4a'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(6, -57, 3.6, 0.15 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  if (opts.scarf) { ctx.fillStyle = opts.scarf; rr(-11, -56, 22, 8, 4); ctx.fill(); ctx.beginPath(); ctx.moveTo(-10, -50); ctx.lineTo(-24 - Math.sin(walk * 0.7) * 3, -34); ctx.lineTo(-13, -32); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  if (opts.sword) {
    const swingA = player.swing > 0 ? (0.32 - player.swing) / 0.32 : 0;
    const base = player.swing > 0 ? lerp(-2.1, 0.7, swingA) : 0.55 + Math.sin(walk) * 0.14;
    const hx = x + face * 13, hy = y - bob - 30;
    const tx = hx + Math.cos(base) * face * 40, ty = hy + Math.sin(base) * 40;
    if (player.swing > 0) {
      ctx.strokeStyle = 'rgba(190,225,255,0.55)'; ctx.lineWidth = 13; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(hx, hy, 42, face > 0 ? -2.1 : Math.PI - 0.7, face > 0 ? 0.7 : Math.PI + 2.1, face < 0); ctx.stroke();
    }
    ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = 4.6; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hx - face * 4, hy + 3); ctx.lineTo(hx + face * 3, hy - 2); ctx.stroke();
  }
}
function drawHorse(h, t, ridden) {
  const gallop = ridden && (keys.size > 0 || joy) ? Math.sin(h.walk * 1.6) : 0;
  const bob = Math.abs(gallop) * 5;
  shadow(h.x, h.y + 16, 46, 12);
  ctx.save(); ctx.translate(h.x, h.y - bob); ctx.scale(h.face, 1);
  ctx.strokeStyle = '#5d3d24'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  const legs = ridden ? [Math.sin(h.walk * 1.6) * 20, Math.sin(h.walk * 1.6 + 0.6) * 20, Math.sin(h.walk * 1.6 + Math.PI) * 20, Math.sin(h.walk * 1.6 + Math.PI + 0.6) * 20] : [4, -4, -5, 5];
  const legX = [30, 22, -30, -22];
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(legX[i], -26); ctx.lineTo(legX[i] + legs[i], 12); ctx.stroke(); }
  ctx.fillStyle = '#8a5a33'; ctx.beginPath(); ctx.ellipse(0, -42, 47, 24, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#9c6a3e'; ctx.beginPath(); ctx.ellipse(-4, -50, 38, 17, 0, 0, TAU); ctx.fill();
  const grazeDip = ridden ? 0 : Math.max(0, Math.sin(h.graze * 0.5)) * 26;
  ctx.save(); ctx.translate(38, -56); ctx.rotate(0.5 + grazeDip * 0.012);
  ctx.fillStyle = '#8a5a33'; rr(-9, -34, 19, 46, 9); ctx.fill();
  ctx.beginPath(); ctx.ellipse(12, -38, 19, 10.5, 0.35, 0, TAU); ctx.fill();
  ctx.fillStyle = '#6f4525'; ctx.beginPath(); ctx.ellipse(24, -32, 8, 6, 0.35, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3a2413'; ctx.beginPath(); ctx.arc(8, -44, 2.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5d3d24'; ctx.beginPath(); ctx.moveTo(-4, -48); ctx.lineTo(2, -62); ctx.lineTo(7, -47); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e'; rr(-14, -40, 10, 40, 5); ctx.fill(); // ember mane
  ctx.restore();
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-45, -52); ctx.quadraticCurveTo(-62, -30 + Math.sin(t * 2.4) * 5, -56, -2); ctx.stroke();
  ctx.fillStyle = '#b5542d'; rr(-17, -68, 36, 15, 5); ctx.fill(); // saddle blanket
  ctx.fillStyle = '#6f4525'; rr(-11, -72, 24, 10, 4); ctx.fill();
  ctx.restore();
}
function drawSlime(s, t) {
  const squash = 1 + Math.sin(s.hop) * 0.16, w = 30 * squash, h = 30 / squash;
  shadow(s.x, s.y + 6, w * 0.9, 8);
  ctx.fillStyle = s.flash > 0 ? '#ffffff' : `hsl(${s.hue} 62% 52%)`;
  ctx.beginPath(); ctx.ellipse(s.x, s.y - h * 0.55, w, h * 0.72, 0, Math.PI, TAU); ctx.quadraticCurveTo(s.x + w, s.y + 4, s.x, s.y + 5); ctx.quadraticCurveTo(s.x - w, s.y + 4, s.x - w, s.y - h * 0.55); ctx.fill();
  ctx.fillStyle = `hsla(${s.hue} 80% 78% / 0.85)`;
  ctx.beginPath(); ctx.ellipse(s.x - w * 0.36, s.y - h * 0.95, w * 0.3, h * 0.2, -0.5, 0, TAU); ctx.fill();
  const look = clamp((player.x - s.x) / 90, -3, 3);
  ctx.fillStyle = '#20301f';
  ctx.beginPath(); ctx.arc(s.x - 9 + look, s.y - h * 0.62, 3.4, 0, TAU); ctx.arc(s.x + 9 + look, s.y - h * 0.62, 3.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#20301f'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(s.x + look, s.y - h * 0.42, 6, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  if (s.hp < 3) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(s.x - 18, s.y - h - 20, 36, 6, 3); ctx.fill(); ctx.fillStyle = '#7ee787'; rr(s.x - 17, s.y - h - 19, 34 * s.hp / 3, 4, 2); ctx.fill(); }
}
function drawAnimal(a, kind) {
  shadow(a.x, a.y + 6, kind === 'sheep' ? 24 : 28, 8);
  ctx.save(); ctx.translate(a.x, a.y); ctx.scale(a.face, 1);
  const step = Math.sin(a.walk) * 6;
  ctx.strokeStyle = kind === 'sheep' ? '#5a4a42' : '#7a5230'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const [lx, ph] of [[13, 0], [7, Math.PI], [-13, Math.PI], [-7, 0]]) { ctx.beginPath(); ctx.moveTo(lx, -14); ctx.lineTo(lx + Math.sin(a.walk + ph) * 5, 4); ctx.stroke(); }
  if (kind === 'sheep') {
    ctx.fillStyle = '#f4efe4';
    for (const [dx, dy, r] of [[0, -26, 19], [-15, -20, 14], [15, -21, 14], [-6, -36, 14], [8, -37, 13]]) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#6b5a52'; ctx.beginPath(); ctx.ellipse(24, -28, 9, 7.5, 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4efe4'; ctx.beginPath(); ctx.arc(19, -37, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(27, -30, 1.8, 0, TAU); ctx.fill();
  } else {
    ctx.fillStyle = '#b07a45'; ctx.beginPath(); ctx.ellipse(0, -30, 27, 15, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f7ead2'; for (const [dx, dy] of [[-12, -34], [2, -28], [12, -36]]) { ctx.beginPath(); ctx.arc(dx, dy, 3, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = '#b07a45'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(20, -38); ctx.lineTo(31, -58); ctx.stroke();
    ctx.fillStyle = '#c08a52'; ctx.beginPath(); ctx.ellipse(38, -60, 12, 8, 0.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(32, -66); ctx.lineTo(26, -84); ctx.moveTo(26, -84); ctx.lineTo(19, -88); ctx.moveTo(26, -78); ctx.lineTo(31, -88); ctx.stroke();
    ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(42, -62, 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(-27, -36, 6, 8, 0.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function daylight() { return clamp(Math.sin(S.dayT * TAU) * 1.25 + 0.28, 0, 1); }

// ---------- rendering ----------
const cam = { x: player.x, y: player.y };
function nearestShard() {
  let best = null, bd = 1e18;
  for (const sh of shards) if (!sh.got) { const d = Math.hypot(sh.x - player.x, sh.y - player.y); if (d < bd) { bd = d; best = sh; } }
  return best;
}
function drawWorld(t) {
  const viewW = W / zoom, viewH = H / zoom;
  cam.x = clamp(player.x, viewW / 2 - 160, WORLD - viewW / 2 + 160);
  cam.y = clamp(player.y, viewH / 2 - 160, WORLD - viewH / 2 + 160);
  if (viewW > WORLD + 320) cam.x = WORLD / 2;
  if (viewH > WORLD + 320) cam.y = WORLD / 2;
  const shX = S.shake ? (rng() - 0.5) * S.shake * 16 : 0, shY = S.shake ? (rng() - 0.5) * S.shake * 16 : 0;
  ctx.setTransform(DPR * zoom, 0, 0, DPR * zoom, DPR * (W / 2 - cam.x * zoom + shX), DPR * (H / 2 - cam.y * zoom + shY));
  ctx.fillStyle = '#2c4a34'; ctx.fillRect(cam.x - viewW / 2 - 200, cam.y - viewH / 2 - 200, viewW + 400, viewH + 400);
  ctx.drawImage(ground, 0, 0);
  // animated water sparkles
  ctx.strokeStyle = 'rgba(220,242,255,0.5)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const seed = i * 137.5, wx = 1980 + Math.sin(seed) * 270, wy = 620 + Math.cos(seed * 1.7) * 160;
    const ph = Math.sin(t * 1.6 + seed) * 7;
    ctx.beginPath(); ctx.moveTo(wx - 13 + ph, wy); ctx.quadraticCurveTo(wx + ph, wy - 5, wx + 13 + ph, wy); ctx.stroke();
  }
  for (let y = 560; y < WORLD; y += 130) {
    const wx = riverX(y) + Math.sin(y * 0.05 + t) * 14, ph = Math.sin(t * 2 + y) * 6;
    ctx.beginPath(); ctx.moveTo(wx - 11, y + ph); ctx.quadraticCurveTo(wx, y - 4 + ph, wx + 11, y + ph); ctx.stroke();
  }
  // sunshards: floating golden crystals with a beacon of light
  for (const sh of shards) {
    if (sh.got) continue;
    const bobY = Math.sin(t * 2.2 + sh.phase) * 7;
    const grad = ctx.createLinearGradient(sh.x, sh.y - 190, sh.x, sh.y);
    grad.addColorStop(0, 'rgba(255,209,102,0)'); grad.addColorStop(1, 'rgba(255,209,102,0.4)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(sh.x - 15, sh.y); ctx.lineTo(sh.x, sh.y - 190); ctx.lineTo(sh.x + 15, sh.y); ctx.closePath(); ctx.fill();
    shadow(sh.x, sh.y + 8, 20, 7);
    ctx.save(); ctx.translate(sh.x, sh.y - 34 + bobY); ctx.rotate(Math.sin(t * 1.4 + sh.phase) * 0.24);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(15, 0); ctx.lineTo(0, 30); ctx.lineTo(-15, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(8, 0); ctx.lineTo(0, 30); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d99a26'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(15, 0); ctx.lineTo(0, 30); ctx.lineTo(-15, 0); ctx.closePath(); ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 5; i++) { const a = t * 1.8 + sh.phase + i * 1.26; ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(sh.x + Math.cos(a) * 30, sh.y - 34 + bobY + Math.sin(a) * 22, 2.6, 0, TAU); ctx.fill(); }
  }
  for (const c of coins) {
    const bobY = Math.abs(Math.sin(t * 4 + c.x)) * 7;
    ctx.fillStyle = '#f7c948'; ctx.beginPath(); ctx.ellipse(c.x, c.y - 12 - bobY, 9, 11, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c98a1d'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#c98a1d'; ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'center'; ctx.fillText('c', c.x, c.y - 8 - bobY);
  }
  // y-sorted scene
  const scene = [];
  for (const o of objects) if (Math.abs(o.x - cam.x) < viewW / 2 + 340 && Math.abs(o.y - cam.y) < viewH / 2 + 380) scene.push({ y: o.y, draw: () => drawObject(o, t) });
  for (const v of villagers) scene.push({ y: v.y, draw: () => drawPerson(v.x, v.y, v.face, v.walk, { skin: v.skin, hair: v.hair, tunic: v.tunic, pants: '#5a4a3a' }) });
  for (const s of sheep) scene.push({ y: s.y, draw: () => drawAnimal(s, 'sheep') });
  for (const d of deer) scene.push({ y: d.y, draw: () => drawAnimal(d, 'deer') });
  for (const s of slimes) if (s.hp > 0) scene.push({ y: s.y, draw: () => drawSlime(s, t) });
  scene.push({ y: horse.y + 2, draw: () => drawHorse(horse, t, player.mounted) });
  scene.push({ y: player.y + 4, draw: () => {
    if (player.hurt > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
    const lift = player.mounted ? 52 : 0;
    drawPerson(player.x, player.y - lift, player.face, player.mounted ? 0 : player.walk,
      { skin: '#f7d7b5', hair: '#e4572e', tunic: '#2e7d74', pants: '#4a3b5c', longHair: true, scarf: '#ffd166', sword: !player.mounted });
    ctx.globalAlpha = 1;
  } });
  scene.sort((a, b) => a.y - b.y);
  for (const item of scene) item.draw();
  for (const p of particles) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'center';
  for (const f of floaters) { ctx.globalAlpha = 1 - f.t / 1.5; ctx.fillStyle = '#26331f'; ctx.fillText(f.text, f.x + 1.5, f.y + 1.5); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;
  // drifting cloud shadows + butterflies by day, fireflies by night
  ctx.fillStyle = 'rgba(30,50,70,0.13)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 613 + t * 17) % (WORLD + 700)) - 350, cy = (i * 389) % WORLD;
    ctx.beginPath(); ctx.ellipse(cx, cy, 190, 62, 0.3, 0, TAU); ctx.ellipse(cx + 110, cy + 24, 130, 48, 0.3, 0, TAU); ctx.fill();
  }
  const day = daylight();
  if (day > 0.45) for (let i = 0; i < 12; i++) {
    const bx = cam.x + Math.sin(t * 0.35 + i * 2.4) * 430, by = cam.y + Math.cos(t * 0.27 + i * 1.7) * 300 + Math.sin(t * 3 + i) * 9;
    const flap = Math.abs(Math.sin(t * 11 + i * 2)) * 6;
    ctx.fillStyle = ['#ef6f9c', '#ffd166', '#8ecae6', '#b388eb'][i % 4];
    ctx.beginPath(); ctx.ellipse(bx - 4, by, 3 + flap * 0.5, 5, -0.6, 0, TAU); ctx.ellipse(bx + 4, by, 3 + flap * 0.5, 5, 0.6, 0, TAU); ctx.fill();
  } else for (let i = 0; i < 34; i++) {
    const fx = cam.x + Math.sin(t * 0.5 + i * 2.9) * 520, fy = cam.y + Math.cos(t * 0.42 + i * 1.9) * 340;
    ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t * 1.7 + i * 1.3));
    ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(fx, fy, 2.8, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // day/night wash
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const night = 1 - day;
  if (night > 0.03) {
    ctx.fillStyle = `rgba(16,22,54,${night * 0.42})`; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, 330);
    glow.addColorStop(0, `rgba(255,196,96,${night * 0.2})`); glow.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  }
  const dusk = clamp(1 - Math.abs(day - 0.42) * 3.2, 0, 1);
  if (dusk > 0.05) { ctx.fillStyle = `rgba(255,128,64,${dusk * 0.13})`; ctx.fillRect(0, 0, W, H); }
}
function heart(x, y, s, filled) {
  ctx.fillStyle = filled ? '#ef476f' : 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.85);
  ctx.bezierCurveTo(x - s * 1.25, y, x - s * 0.62, y - s * 0.95, x, y - s * 0.3);
  ctx.bezierCurveTo(x + s * 0.62, y - s * 0.95, x + s * 1.25, y, x, y + s * 0.85); ctx.fill();
}
function drawHUD(t) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // top-left panel: hearts, stamina, counters
  ctx.fillStyle = 'rgba(18,28,24,0.62)'; rr(16, 16, 252, 96, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,168,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  for (let i = 0; i < player.maxHp; i++) heart(38 + i * 25, 42, 10, i < player.hp);
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(28, 62, 150, 9, 4.5); ctx.fill();
  ctx.fillStyle = '#7ee787'; rr(28, 62, 150 * player.stamina, 9, 4.5); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'left';
  ctx.fillText(`◆ ${S.shards} / 12`, 192, 48);
  ctx.fillStyle = '#f7c948'; ctx.fillText(`● ${S.coins}`, 192, 74);
  ctx.fillStyle = '#d8e6d0'; ctx.font = '15px Georgia';
  const mins = Math.floor(S.timer / 60), secs = Math.floor(S.timer % 60);
  ctx.fillText(`${mins}:${String(secs).padStart(2, '0')}`, 28, 98);
  ctx.fillText(daylight() > 0.55 ? '☀ day' : daylight() > 0.3 ? '◐ dusk' : '☾ night', 92, 98);
  if (player.mounted) ctx.fillText('🐴 Cinder', 176, 98);
  // minimap
  const ms = 176, mx = W - ms - 18, my = 18, k = ms / WORLD;
  ctx.save(); rr(mx, my, ms, ms, 14); ctx.clip();
  ctx.drawImage(ground, mx, my, ms, ms);
  ctx.fillStyle = 'rgba(16,28,40,0.18)'; ctx.fillRect(mx, my, ms, ms);
  for (const v of VILLAGES) { ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(mx + v.x * k, my + v.y * k, 3.4, 0, TAU); ctx.fill(); }
  for (const sh of shards) if (!sh.got) { ctx.fillStyle = '#ffd166'; ctx.save(); ctx.translate(mx + sh.x * k, my + sh.y * k); ctx.rotate(Math.PI / 4); ctx.fillRect(-3.4, -3.4, 6.8, 6.8); ctx.restore(); }
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#26331f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx + player.x * k, my + player.y * k, 5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,233,168,0.55)'; ctx.lineWidth = 2; rr(mx, my, ms, ms, 14); ctx.stroke();
  // compass arrow to nearest shard
  const target = nearestShard();
  if (target && S.screen === 'play') {
    const a = Math.atan2(target.y - player.y, target.x - player.x);
    const cx = W / 2, cy = 58, pulse = 1 + Math.sin(t * 3.4) * 0.09;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(-12, -11); ctx.lineTo(-5, 0); ctx.lineTo(-12, 11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    ctx.fillStyle = 'rgba(18,28,24,0.6)'; rr(cx - 62, cy + 22, 124, 26, 13); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 14.5px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(`sunshard · ${Math.round(Math.hypot(target.x - player.x, target.y - player.y) / 10)}m`, cx, cy + 40);
  }
  if (S.bannerT > 0) {
    ctx.globalAlpha = clamp(S.bannerT, 0, 1);
    ctx.fillStyle = '#fff7e0'; ctx.font = '600 44px Georgia'; ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14;
    ctx.fillText(S.banner, W / 2, 138);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }
  if (S.messageT > 0 && S.message) {
    ctx.font = '17px Georgia';
    const w = Math.min(W - 60, ctx.measureText(S.message).width + 44);
    ctx.fillStyle = 'rgba(18,28,24,0.72)'; rr(W / 2 - w / 2, H - 78, w, 42, 21); ctx.fill();
    ctx.strokeStyle = 'rgba(255,233,168,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#fff7e0'; ctx.textAlign = 'center'; ctx.fillText(S.message, W / 2, H - 51);
  }
  if (!player.mounted && dist(player, horse) < 74 && S.screen === 'play') {
    ctx.fillStyle = 'rgba(18,28,24,0.72)'; rr(W / 2 - 118, H - 132, 236, 36, 18); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 16px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('Press E to ride Cinder', W / 2, H - 109);
  }
  if (joy) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(joy.sx, joy.sy, 46, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,233,168,0.8)';
    ctx.beginPath(); ctx.arc(joy.sx + clamp(joy.dx, -40, 40), joy.sy + clamp(joy.dy, -40, 40), 19, 0, TAU); ctx.fill();
  }
}
function panel(title, lines, foot) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(10,18,36,0.34)'); grad.addColorStop(1, 'rgba(10,18,36,0.62)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(680, W - 48), ph = 120 + lines.length * 31 + 92;
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  ctx.fillStyle = 'rgba(16,30,28,0.88)'; rr(px, py, pw, ph, 26); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '700 52px Georgia';
  ctx.fillText(title, W / 2, py + 76);
  ctx.fillStyle = '#f3ecd9'; ctx.font = '19px Georgia';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, py + 128 + i * 31));
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 21px Georgia';
  ctx.fillText(foot, W / 2, py + ph - 36);
}
function drawScreens(t) {
  if (S.screen === 'title') panel('EMBERVALE', [
    'The Twelve Sunshards',
    '',
    'Long ago the sun broke over the vale, and its twelve',
    'shards scattered from Frostspire to the Ember Lighthouse.',
    'Explore on foot or ride Cinder the horse, help yourself',
    'past the slimes, and bring the light home.',
    '',
    'WASD / arrows — move      Shift — sprint / gallop',
    'Click or J — sword      E — ride      Wheel — zoom',
    'P — pause      M — sound      Touch — drag to move',
  ], 'Press Enter or click to begin');
  else if (S.screen === 'pause') panel('Paused', ['', 'The vale holds its breath…', '', `Sunshards ${S.shards} / 12 · Coins ${S.coins} · Slimes bested ${S.kills}`], 'Press P or click to continue');
  else if (S.screen === 'win') {
    const mins = Math.floor(S.timer / 60), secs = Math.floor(S.timer % 60);
    panel('☀ The Light Returns ☀', [
      '', 'All twelve sunshards blaze above Emberbrook.',
      'Villagers cheer, Cinder prances, and the vale is whole.',
      '',
      `Time ${mins}:${String(secs).padStart(2, '0')} · Coins ${S.coins} · Slimes bested ${S.kills}`,
      `Places discovered ${S.discovered.size} / ${VILLAGES.length + LANDMARKS.length}`,
    ], 'Press Enter to play again');
  } else if (S.screen === 'over') panel('The Slimes Prevail…', [
    '', 'You wake at the Emberbrook well, bruised but smiling.',
    `Sunshards found ${S.shards} / 12 · Coins ${S.coins}`,
  ], 'Press Enter to try again');
}

// ---------- screenshot staging (?shot=start|play|end) ----------
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  if (shotName === 'play') {
    S.screen = 'play'; S.dayT = 0.3; player.x = 1052; player.y = 1306; player.face = 1; player.walk = 2.2;
    horse.x = 975; horse.y = 1352; S.shards = 3; shards[11].got = shards[1].got = shards[5].got = true;
    S.coins = 4; S.timer = 187; banner('Old Windmill'); say('Recover the 12 sunshards scattered across Embervale. Follow the golden compass!');
    slimes[0].x = 1148; slimes[0].y = 1388; slimes[1].x = 1210; slimes[1].y = 1250;
  } else if (shotName === 'end') {
    S.screen = 'win'; S.dayT = 0.36; player.x = 1300; player.y = 1560; player.mounted = true;
    horse.x = 1300; horse.y = 1566; S.shards = 12; shards.forEach(s => s.got = true);
    S.coins = 14; S.kills = 9; S.timer = 642;
    LANDMARKS.forEach(l => S.discovered.add(l.name)); VILLAGES.forEach(v => S.discovered.add(v.name));
    for (let i = 0; i < 60; i++) burst(1300 + (rng() - 0.5) * 700, 1450 + (rng() - 0.5) * 320, ['#ffd166', '#ef6f9c', '#7ee787', '#8ecae6'][i % 4], 3, 90);
  } else {
    S.screen = 'title'; S.dayT = 0.3; player.x = 1180; player.y = 1400; horse.x = 1265; horse.y = 1445;
  }
  for (let i = 0; i < 90; i++) update(1 / 60);
  if (shotName === 'play') { S.screen = 'play'; S.bannerT = 3; S.messageT = 3; }
  if (shotName === 'end') S.screen = 'win';
  if (shotName !== 'play' && shotName !== 'end') S.screen = 'title';
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  if (!shotName) update(dt);
  drawWorld(S.time);
  if (S.screen !== 'title') drawHUD(S.time);
  drawScreens(S.time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
