// Hookshot Snipers — client
import * as THREE from 'three';
const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now() / 1000;

// ---------------------------------------------------------------- save / skins
const SKINS = [
  { id: 'classic', name: 'Klasik',  price: 0,   gun: 0x3b3f46, acc: 0x9aa4b1, blade: 0xd7dde4, rope: 0xf5e6c8, body: 0xf97316 },
  { id: 'forest',  name: 'Orman',   price: 100, gun: 0x3f5b2e, acc: 0x8a7f4f, blade: 0xb9c7a5, rope: 0x9acd32, body: 0x4d7c0f },
  { id: 'desert',  name: 'Çöl',     price: 150, gun: 0xc2a26b, acc: 0x7a5c3a, blade: 0xe8d5a8, rope: 0xf4d28c, body: 0xd6a756 },
  { id: 'arctic',  name: 'Kutup',   price: 200, gun: 0xe8eef3, acc: 0x8fb3cc, blade: 0xffffff, rope: 0xbfe7ff, body: 0x93c5fd },
  { id: 'crimson', name: 'Kızıl',   price: 300, gun: 0x7f1d1d, acc: 0x1f1f1f, blade: 0xff4d4d, rope: 0xff6b6b, body: 0xdc2626 },
  { id: 'neon',    name: 'Neon',    price: 400, gun: 0x111827, acc: 0x22d3ee, blade: 0xf0abfc, rope: 0x22d3ee, body: 0xa855f7, glow: true },
  { id: 'night',   name: 'Gece',    price: 250, gun: 0x1e1b4b, acc: 0x6366f1, blade: 0xa5b4fc, rope: 0x818cf8, body: 0x312e81 },
  { id: 'gold',    name: 'Altın',   price: 800, gun: 0xd4a017, acc: 0x7c5a0b, blade: 0xffe38a, rope: 0xffd700, body: 0xeab308, glow: true },
];
const save = Object.assign({ coins: 0, owned: ['classic'], skin: 'classic', sens: 1, bots: 7, diff: 1, vol: 0.6, fov: 85, name: '' },
  JSON.parse(localStorage.getItem('hss_save') || '{}'));
const persist = () => localStorage.setItem('hss_save', JSON.stringify(save));
const skinIndex = (id) => Math.max(0, SKINS.findIndex(s => s.id === id));
const curSkin = () => SKINS[skinIndex(save.skin)];

// ---------------------------------------------------------------- audio
let AC = null, NOISE = null;
function initAudio() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    NOISE = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (AC.state === 'suspended') AC.resume();
}
function tone(out, t, f0, f1, dur, type = 'sine', vol = 1) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function noise(out, t, dur, freq, type = 'lowpass', vol = 1, f1) {
  const n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  n.buffer = NOISE; f.type = type; f.frequency.setValueAtTime(freq, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + dur + 0.02);
}
function sfx(type, vol = 1) {
  if (!AC || vol <= 0.01) return;
  const t = AC.currentTime, out = AC.createGain();
  out.gain.value = vol * save.vol * 0.6; out.connect(AC.destination);
  switch (type) {
    case 'shot': noise(out, t, 0.55, 5000, 'lowpass', 1, 250); tone(out, t, 140, 35, 0.35, 'sine', 0.9); break;
    case 'bolt': noise(out, t, 0.04, 3000, 'bandpass', 0.6); noise(out, t + 0.22, 0.05, 2200, 'bandpass', 0.6); break;
    case 'reload': [0, 0.5, 1.1, 1.5].forEach(d => noise(out, t + d, 0.05, 2500, 'bandpass', 0.7)); break;
    case 'hook': tone(out, t, 300, 1200, 0.18, 'square', 0.15); noise(out, t, 0.2, 1500, 'highpass', 0.3); break;
    case 'hookhit': noise(out, t, 0.08, 1800, 'bandpass', 0.8); break;
    case 'hit': tone(out, t, 1100, 900, 0.07, 'square', 0.25); break;
    case 'head': tone(out, t, 1500, 1500, 0.06, 'square', 0.3); tone(out, t + 0.07, 2000, 2000, 0.09, 'square', 0.3); break;
    case 'kill': tone(out, t, 660, 660, 0.1, 'triangle', 0.5); tone(out, t + 0.1, 990, 990, 0.18, 'triangle', 0.5); break;
    case 'knife': noise(out, t, 0.12, 3000, 'highpass', 0.5, 8000); break;
    case 'kick': noise(out, t, 0.2, 600, 'lowpass', 0.8); tone(out, t, 90, 40, 0.2, 'sine', 0.8); break;
    case 'hurt': tone(out, t, 220, 110, 0.18, 'sawtooth', 0.25); break;
    case 'jump': tone(out, t, 200, 380, 0.1, 'sine', 0.15); break;
    case 'whoosh': noise(out, t, 0.4, 400, 'bandpass', 0.5, 1600); break;
  }
}
const distVol = (p) => clamp(1 - p.distanceTo(camera.position) / 160, 0.04, 1);

// ---------------------------------------------------------------- renderer / scenes
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const SKY = 0x87c3f0;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 90, 300);
const camera = new THREE.PerspectiveCamera(save.fov, innerWidth / innerHeight, 0.05, 700);
camera.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight(0xdbeeff, 0x3a4a5a, 1.1));
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.position.set(60, 120, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 300 });
sun.shadow.bias = -0.0005;
scene.add(sun);

const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
const vmSun = new THREE.DirectionalLight(0xffffff, 1.6); vmSun.position.set(1, 2, 1); vmScene.add(vmSun);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = vmCam.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
});

// ---------------------------------------------------------------- world
function gridTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const GRID = gridTexture();
const matCache = {};
const worldMat = (color) => matCache[color] ||= new THREE.MeshStandardMaterial({ color, map: GRID, roughness: 0.85 });

const boxes = [];          // collision AABBs
const worldMeshes = [];    // raycast targets
const walkables = [];      // big platforms (bot navigation)
function addBox(x, y, z, w, h, d, color, walk = false) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / 4, uv.getY(k) * dims[f][1] / 4);
  }
  const m = new THREE.Mesh(geo, worldMat(color));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  scene.add(m); worldMeshes.push(m);
  const b = { min: new V3(x - w / 2, y - h / 2, z - d / 2), max: new V3(x + w / 2, y + h / 2, z + d / 2), walk };
  boxes.push(b); if (walk) walkables.push(b);
  return b;
}
const C = { stone: 0xb8c2cc, dark: 0x4b5563, accent: 0xf59e0b, accent2: 0x38bdf8, grass: 0x7cc46a, crate: 0xb7793f, wall: 0x94a3b8, stone2: 0xc4b5fd };
const SPAWNS = [];
function buildArena() {
  addBox(0, -1.5, 0, 32, 3, 32, C.stone, true);
  addBox(0, 6, 0, 5, 12, 5, C.dark);
  addBox(0, 12.5, 0, 10, 1, 10, C.accent, true);
  [[8, 8], [-8, 8], [8, -8], [-8, -8]].forEach(([x, z]) => addBox(x, 1, z, 2.5, 2, 2.5, C.crate));
  [[11, 0, 1, 6], [-11, 0, 1, 6], [0, 11, 6, 1], [0, -11, 6, 1]].forEach(([x, z, w, d]) => addBox(x, 0.75, z, w, 1.5, d, C.wall));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = 52 * sx, z = 52 * sz;
    addBox(x, 2, z, 24, 3, 24, C.grass, true);
    addBox(x + 7 * sx, 13, z + 7 * sz, 4, 19, 4, C.dark);
    addBox(x + 7 * sx, 23, z + 7 * sz, 8, 1, 8, C.accent, true);
    addBox(x - 5 * sx, 4.5, z, 1, 2, 8, C.wall);
    addBox(x, 4.5, z - 5 * sz, 8, 2, 1, C.wall);
    addBox(x - 6 * sx, 4.5, z - 6 * sz, 2, 2, 2, C.crate);
    SPAWNS.push(new V3(x, 3.6, z));
  }
  [[70, 0, 8], [-70, 0, 14], [0, 70, 4], [0, -70, 18]].forEach(([x, z, y]) => {
    addBox(x, y - 1, z, 14, 2, 14, C.stone2, true);
    addBox(x, y + 1, z, 3, 2, 3, C.crate);
    SPAWNS.push(new V3(x + 4, y + 0.1, z + 4));
  });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 8;
    addBox(Math.cos(a) * 32, 9 + (i % 3) * 4, Math.sin(a) * 32, 5, 1, 5, C.accent2, true);
  }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    addBox(Math.cos(a) * 95, 5, Math.sin(a) * 95, 4, 70, 4, C.dark);
  }
  addBox(0, 30, 0, 60, 1.5, 1.5, C.dark);
  addBox(0, 30, 0, 1.5, 1.5, 60, C.dark);
  // decorative abyss + clouds
  const abyss = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshBasicMaterial({ color: 0x1e3a5f }));
  abyss.rotation.x = -Math.PI / 2; abyss.position.y = -90; scene.add(abyss);
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 26; i++) {
    const g = new THREE.Group(); const a = Math.random() * Math.PI * 2, r = rand(130, 260);
    for (let j = 0; j < 4; j++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(rand(10, 22), rand(4, 7), rand(8, 16)), cloudMat);
      m.position.set(rand(-10, 10), rand(-2, 2), rand(-6, 6)); g.add(m);
    }
    g.position.set(Math.cos(a) * r, rand(-40, 70), Math.sin(a) * r); scene.add(g);
  }
}
buildArena();

// ---------------------------------------------------------------- physics
const HW = 0.4, HH = 1.8, EYE = 1.6, GRAV = 28, VOID_Y = -35;
function collide(e, dt) {
  e.onGround = false;
  for (const axis of ['x', 'y', 'z']) {
    e.pos[axis] += e.vel[axis] * dt;
    for (const b of boxes) {
      if (e.pos.x + HW > b.min.x && e.pos.x - HW < b.max.x && e.pos.y + HH > b.min.y && e.pos.y < b.max.y &&
          e.pos.z + HW > b.min.z && e.pos.z - HW < b.max.z) {
        if (axis === 'y') {
          if (e.vel.y <= 0) { e.pos.y = b.max.y; e.onGround = true; e.ground = b; } else e.pos.y = b.min.y - HH;
          e.vel.y = 0;
        } else {
          const mid = (b.min[axis] + b.max[axis]) / 2;
          // small step-up for ledges
          if (b.max.y - e.pos.y < 0.55 && e.wasGround) { e.pos.y = b.max.y; continue; }
          e.pos[axis] = e.pos[axis] < mid ? b.min[axis] - HW : b.max[axis] + HW;
          e.vel[axis] = 0;
        }
      }
    }
  }
  e.wasGround = e.onGround;
}
const ray = new THREE.Raycaster();
function losClear(a, b) {
  const d = a.distanceTo(b); if (d < 0.01) return true;
  ray.set(a, b.clone().sub(a).normalize()); ray.far = d - 0.3;
  return ray.intersectObjects(worldMeshes, false).length === 0;
}

// ---------------------------------------------------------------- characters
function nameSprite(text, color = '#fff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.font = 'bold 34px Segoe UI, sans-serif'; g.textAlign = 'center';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(text, 128, 44); g.fillStyle = color; g.fillText(text, 128, 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  s.scale.set(2.6, 0.65, 1); s.position.y = 2.75; return s;
}
function makeCharMesh(ent, color) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
  const visorM = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.2, metalness: 0.5, emissive: 0x0a4a6a });
  const add = (geo, mat, x, y, z, parent = g, part) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m);
    if (part) { m.userData = { ent, part }; ent.hitMeshes.push(m); }
    return m;
  };
  add(new THREE.BoxGeometry(0.8, 0.85, 0.45), body, 0, 1.25, 0, g, 'body');
  add(new THREE.BoxGeometry(0.52, 0.52, 0.52), skin, 0, 1.96, 0, g, 'head');
  add(new THREE.BoxGeometry(0.46, 0.14, 0.06), visorM, 0, 2.0, -0.27);
  add(new THREE.BoxGeometry(0.56, 0.12, 0.56), body, 0, 2.25, 0);  // cap
  const mkLimb = (x, y, w, h, mat, part) => {
    const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p);
    add(new THREE.BoxGeometry(w, h, w), mat, 0, -h / 2, 0, p, part); return p;
  };
  const legL = mkLimb(-0.2, 0.82, 0.34, 0.82, dark, 'leg');
  const legR = mkLimb(0.2, 0.82, 0.34, 0.82, dark, 'leg');
  const armL = mkLimb(-0.53, 1.62, 0.24, 0.72, body);
  const armR = mkLimb(0.53, 1.62, 0.24, 0.72, body);
  armL.rotation.set(1.35, 0, 0.35); armR.rotation.set(1.45, 0, -0.1);
  const gun = new THREE.Group(); gun.position.set(0.25, 1.55, -0.45); g.add(gun);
  add(new THREE.BoxGeometry(0.09, 0.14, 0.75), dark, 0, 0, 0, gun);
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6).rotateX(Math.PI / 2), dark, 0, 0.02, -0.65, gun);
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 8).rotateX(Math.PI / 2), dark, 0, 0.11, -0.05, gun);
  const knife = new THREE.Group(); knife.position.set(0.53, 1.0, -0.6); g.add(knife); knife.visible = false;
  add(new THREE.BoxGeometry(0.03, 0.06, 0.4), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.8, roughness: 0.2 }), 0, 0, -0.1, knife);
  const tag = nameSprite(ent.name); g.add(tag);
  scene.add(g);
  return { g, legL, legR, armL, armR, gun, knife, tag, bodyMat: body };
}
const tmpV = new V3(), tmpV2 = new V3();
function animChar(e, dt) {
  const m = e.mesh; if (!m) return;
  m.g.visible = e.alive;
  if (!e.alive) return;
  m.g.position.copy(e.pos); m.g.rotation.y = e.yaw;
  const hs = Math.hypot(e.vel.x, e.vel.z);
  e.phase = (e.phase || 0) + hs * dt * 1.4;
  const sw = e.onGround ? Math.sin(e.phase) * 0.8 * Math.min(1, hs / 6) : 0.5;
  if (e.kicking > 0) { m.legR.rotation.x = 1.5; m.legL.rotation.x = -0.4; }
  else { m.legL.rotation.x = sw; m.legR.rotation.x = e.onGround ? -sw : -0.3; }
  m.gun.visible = e.weapon !== 'knife'; m.knife.visible = e.weapon === 'knife';
  m.armR.rotation.x = 1.45 + (e.pitch || 0) * 0.6;
  m.armL.rotation.x = 1.35 + (e.pitch || 0) * 0.6;
  m.gun.rotation.x = (e.pitch || 0);
}

// ---------------------------------------------------------------- entities
let ONLINE = false;
class Ent {
  constructor(name, opts = {}) {
    this.name = name; this.isBot = !!opts.bot; this.rid = opts.rid || null;
    this.pos = new V3(); this.vel = new V3(); this.yaw = 0; this.pitch = 0;
    this.hp = 100; this.alive = true; this.kills = 0; this.deaths = 0; this.heads = 0;
    this.onGround = false; this.wasGround = false; this.grapple = null; this.grappleCd = 0;
    this.kicking = 0; this.kickCd = 0; this.weapon = 'sniper'; this.inv = 0;
    this.lastHitBy = null; this.lastHitTime = 0; this.regenT = 0; this.respawnT = 0;
    this.hitMeshes = []; this.mesh = null; this.airJumps = 1;
    this.rope = null;
  }
}
const ROPE_GEO = new THREE.CylinderGeometry(0.035, 0.035, 1, 5, 1).translate(0, 0.5, 0);
function makeRope(color) {
  const m = new THREE.Mesh(ROPE_GEO, new THREE.MeshBasicMaterial({ color })); m.visible = false; scene.add(m); return m;
}
const UP = new V3(0, 1, 0);
function setBeam(mesh, a, b) {
  tmpV.copy(b).sub(a); const len = tmpV.length();
  mesh.position.copy(a); mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(UP, tmpV.divideScalar(len || 1)); mesh.visible = true;
}

const P = new Ent('Sen');
P.ammo = 5; P.reloadT = 0; P.fireCd = 0; P.boltT = 0; P.knifeCd = 0; P.scoped = false;
P.rope = makeRope(curSkin().rope);
let bots = [];
const remotes = new Map();
const allEnts = () => ONLINE ? [P, ...remotes.values()] : [P, ...bots];

// ---------------------------------------------------------------- viewmodel
const vm = { root: new THREE.Group(), sniper: new THREE.Group(), knife: new THREE.Group(), hook: new THREE.Group(), leg: new THREE.Group(),
  kick: 0, swing: 0, recoil: 0, bob: 0, swayX: 0, swayY: 0, mats: {} };
vmScene.add(vm.root); vm.root.add(vm.sniper, vm.knife, vm.hook, vm.leg);
function buildViewmodel() {
  for (const g of [vm.sniper, vm.knife, vm.hook, vm.leg]) while (g.children.length) g.remove(g.children[0]);
  const s = curSkin();
  const em = (c) => s.glow ? c : 0x000000;
  const gunM = new THREE.MeshStandardMaterial({ color: s.gun, roughness: 0.45, metalness: 0.5 });
  const accM = new THREE.MeshStandardMaterial({ color: s.acc, roughness: 0.5, metalness: 0.3, emissive: em(s.acc), emissiveIntensity: 0.35 });
  const blackM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4, metalness: 0.6 });
  const lensM = new THREE.MeshStandardMaterial({ color: 0x3fa9f5, roughness: 0.05, metalness: 0.9, emissive: 0x0b3a5a });
  const bladeM = new THREE.MeshStandardMaterial({ color: s.blade, roughness: 0.15, metalness: 0.95, emissive: em(s.blade), emissiveIntensity: 0.3 });
  const box = (g, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  const cyl = (g, r, l, m, x, y, z, rx = Math.PI / 2) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 14), m); o.rotation.x = rx; o.position.set(x, y, z); g.add(o); return o; };
  // sniper
  const S = vm.sniper;
  box(S, 0.075, 0.1, 0.5, gunM, 0, 0, -0.08);
  cyl(S, 0.018, 0.75, blackM, 0, 0.015, -0.68);
  cyl(S, 0.03, 0.08, accM, 0, 0.015, -1.03);              // muzzle brake
  cyl(S, 0.034, 0.32, blackM, 0, 0.095, -0.1);           // scope
  cyl(S, 0.042, 0.06, blackM, 0, 0.095, -0.27);
  cyl(S, 0.04, 0.05, blackM, 0, 0.095, 0.07);
  const lens = cyl(S, 0.035, 0.005, lensM, 0, 0.095, -0.3); lens.rotation.x = Math.PI / 2;
  box(S, 0.02, 0.04, 0.03, blackM, 0, 0.06, -0.18); box(S, 0.02, 0.04, 0.03, blackM, 0, 0.06, -0.02);
  box(S, 0.07, 0.13, 0.32, accM, 0, -0.03, 0.3);          // stock
  box(S, 0.072, 0.05, 0.12, gunM, 0, 0.055, 0.25);        // cheek rest
  box(S, 0.055, 0.12, 0.08, blackM, 0, -0.1, -0.08);      // mag
  box(S, 0.04, 0.12, 0.05, accM, 0, -0.1, 0.07).rotation.x = -0.3; // grip
  const bolt = cyl(S, 0.01, 0.07, blackM, 0.055, 0.02, 0.05, 0); bolt.rotation.z = Math.PI / 2;
  box(S, 0.02, 0.02, 0.02, blackM, 0.095, 0.02, 0.05);
  box(S, 0.06, 0.03, 0.25, accM, 0, -0.06, -0.4);         // handguard
  S.userData.bolt = bolt;
  // knife
  const K = vm.knife;
  box(K, 0.035, 0.035, 0.13, accM, 0, 0, 0.06);
  box(K, 0.08, 0.02, 0.02, blackM, 0, 0, -0.01);
  const blade = box(K, 0.008, 0.045, 0.24, bladeM, 0, 0.005, -0.14);
  box(K, 0.006, 0.02, 0.06, bladeM, 0, 0.022, -0.27).rotation.x = 0.4;
  blade.userData.tip = true;
  // grapple launcher (left hand)
  const H = vm.hook;
  box(H, 0.07, 0.07, 0.2, gunM, 0, 0, 0);
  cyl(H, 0.028, 0.12, accM, 0, 0, -0.14);
  const claw = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4), bladeM); claw.rotation.x = -Math.PI / 2; claw.position.set(0, 0, -0.23); H.add(claw);
  box(H, 0.05, 0.08, 0.05, blackM, 0, -0.07, 0.03);
  H.position.set(-0.24, -0.22, -0.42);
  // kick leg
  const L = vm.leg;
  const pants = new THREE.MeshStandardMaterial({ color: 0x1f2937 });
  box(L, 0.16, 0.16, 0.7, pants, 0, 0, -0.35);
  box(L, 0.18, 0.22, 0.3, new THREE.MeshStandardMaterial({ color: 0xf8fafc }), 0, -0.04, -0.75);
  L.position.set(0.05, -0.55, -0.1); L.visible = false;
  vm.sniper.position.set(0.2, -0.2, -0.38);
  vm.knife.position.set(0.2, -0.2, -0.4);
  P.rope.material.color.set(s.rope);
}
buildViewmodel();

// ---------------------------------------------------------------- input
const keys = {};
let rmb = false, locked = false, state = 'menu';
addEventListener('keydown', (e) => {
  if (e.code === 'Tab') e.preventDefault();
  if (keys[e.code]) return;
  keys[e.code] = true;
  if (state !== 'playing' || !P.alive) return;
  if (e.code === 'Space') tryJump();
  if (e.code === 'KeyE') fireGrapple();
  if (e.code === 'KeyF') dropkick();
  if (e.code === 'KeyR') startReload();
  if (e.code === 'Digit1') setWeapon('sniper');
  if (e.code === 'Digit2') setWeapon('knife');
  if (e.code === 'KeyQ') setWeapon(P.weapon === 'sniper' ? 'knife' : 'sniper');
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyE') releaseGrapple(P); });
addEventListener('mousedown', (e) => {
  if (state !== 'playing') return;
  if (!locked) { lock(); return; }
  if (e.button === 0 && P.alive) attack();
  if (e.button === 2) rmb = true;
});
addEventListener('mouseup', (e) => { if (e.button === 2) rmb = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', () => { if (state === 'playing' && P.alive) setWeapon(P.weapon === 'sniper' ? 'knife' : 'sniper'); });
addEventListener('mousemove', (e) => {
  if (!locked || state !== 'playing') return;
  const s = 0.0022 * save.sens * (P.scoped ? 0.3 : 1);
  P.yaw -= e.movementX * s; P.pitch = clamp(P.pitch - e.movementY * s, -1.55, 1.55);
  vm.swayX = clamp(vm.swayX - e.movementX * 0.0004, -0.05, 0.05); vm.swayY = clamp(vm.swayY + e.movementY * 0.0004, -0.05, 0.05);
});
const lock = () => { try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) {} };
window.__hss = { P, get bots() { return bots; }, get remotes() { return remotes; }, get state() { return state; }, attack: () => attack() }; // debug handle
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (!locked && state === 'playing') { state = 'paused'; show('pause'); }
});

// ---------------------------------------------------------------- player actions
const camFwd = () => new V3(0, 0, -1).applyEuler(new THREE.Euler(P.pitch, P.yaw, 0, 'YXZ'));
const flatFwd = (yaw) => new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
const eyePos = (e) => new V3(e.pos.x, e.pos.y + EYE, e.pos.z);
function setWeapon(w) {
  if (P.weapon === w) return;
  P.weapon = w; P.scoped = false; P.reloadT = w === 'sniper' && P.reloadT > 0 ? P.reloadT : 0;
  vm.swing = 0; vm.recoil = 0.25;
  $('weap').textContent = w === 'sniper' ? 'KESKİN NİŞANCI' : 'BIÇAK';
  $('cross').classList.toggle('knife', w === 'knife');
}
function tryJump() {
  if (P.onGround) { P.vel.y = 11; sfx('jump', 0.6); }
  else if (P.airJumps > 0) { P.airJumps--; P.vel.y = Math.max(P.vel.y, 9.5); sfx('jump', 0.6); }
}
function startReload() {
  if (P.weapon !== 'sniper' || P.reloadT > 0 || P.ammo >= 5) return;
  P.reloadT = 1.8; P.scoped = false; sfx('reload', 0.8);
}
function attack() { P.weapon === 'sniper' ? fireSniper() : swingKnife(); }

function hitTargets() {
  const list = [...worldMeshes];
  for (const e of allEnts()) if (e !== P && e.alive) list.push(...e.hitMeshes);
  return list;
}
function fireSniper() {
  if (P.fireCd > 0 || P.reloadT > 0) return;
  if (P.ammo <= 0) { startReload(); return; }
  P.ammo--; P.fireCd = 1.15; P.boltT = 0.95;
  const dir = camFwd();
  if (!P.scoped) {   // hip fire is inaccurate
    const sp = 0.05 + Math.min(0.05, P.vel.length() * 0.002);
    dir.add(new V3(rand(-sp, sp), rand(-sp, sp), rand(-sp, sp))).normalize();
  }
  const from = camera.position.clone();
  ray.set(from, dir); ray.far = 450;
  const hit = ray.intersectObjects(hitTargets(), false)[0];
  const end = hit ? hit.point.clone() : from.clone().addScaledVector(dir, 450);
  const muzzle = P.scoped ? camera.localToWorld(new V3(0, -0.15, -0.6)) : camera.localToWorld(new V3(0.2, -0.16, -1.1));
  tracer(muzzle, end, curSkin().rope); sfx('shot', 1);
  if (ONLINE && room) room.send('shot', { a: muzzle.toArray(), b: end.toArray() });
  if (hit) {
    impact(hit.point);
    const u = hit.object.userData;
    if (u && u.ent) {
      const head = u.part === 'head';
      dealDamage(u.ent, head ? 150 : u.part === 'leg' ? 55 : 80, P, 'sniper', head, null, u.part);
    }
  }
  P.pitch = Math.min(1.55, P.pitch + (P.scoped ? 0.035 : 0.06));
  vm.recoil = 1;
  const wasScoped = P.scoped; P.scoped = false; P.rescope = wasScoped;
  setTimeout(() => sfx('bolt', 0.7), 350);
  if (P.ammo === 0) setTimeout(startReload, 700);
}
function swingKnife() {
  if (P.knifeCd > 0) return;
  P.knifeCd = 0.42; vm.swing = 1; sfx('knife', 0.8);
  const f = camFwd(), eye = camera.position;
  let best = null, bd = 3.2;
  for (const e of allEnts()) {
    if (e === P || !e.alive) continue;
    const c = tmpV.copy(e.pos); c.y += 1.1;
    const d = c.distanceTo(eye); if (d > bd) continue;
    if (c.clone().sub(eye).normalize().dot(f) < 0.55) continue;
    best = e; bd = d;
  }
  if (best) dealDamage(best, 60, P, 'knife', false);
}
function dropkick() {
  if (P.kickCd > 0) return;
  const f = camFwd(); f.y = Math.max(f.y, -0.2);
  P.vel.copy(f.multiplyScalar(30)); P.vel.y += 4;
  P.kicking = 0.7; P.kickCd = 3.5; P.kickHit = false;
  releaseGrapple(P); sfx('whoosh', 0.8);
  if (ONLINE && room) room.send('fx', { t: 'kick' });
}
function fireGrapple() {
  if (P.grappleCd > 0 || P.grapple) return;
  const dir = camFwd(), from = camera.position.clone();
  ray.set(from, dir); ray.far = 110;
  const hit = ray.intersectObjects(hitTargets(), false)[0];
  sfx('hook', 0.7);
  if (!hit) { P.grappleCd = 0.35; missRope(from, dir); return; }
  const u = hit.object.userData;
  P.grapple = { point: hit.point.clone(), ent: u && u.ent ? u.ent : null, t: 0 };
  P.airJumps = 1;
  sfx('hookhit', 0.7);
  if (ONLINE && room) room.send('fx', { t: 'hook' });
}
function releaseGrapple(e) {
  if (!e.grapple) return;
  e.grapple = null; e.grappleCd = e === P ? 0.6 : rand(1.5, 2.5);
  if (e.rope) e.rope.visible = false;
}
let missT = 0, missFrom = new V3(), missDir = new V3();
function missRope(from, dir) { missT = 0.25; missFrom.copy(from); missDir.copy(dir); }

function grapplePhysics(e, dt) {
  const g = e.grapple; if (!g) return;
  if (g.ent) {
    if (!g.ent.alive) { releaseGrapple(e); return; }
    g.point.copy(g.ent.pos); g.point.y += 1.2;
  }
  const eye = eyePos(e);
  const to = g.point.clone().sub(eye); const d = to.length();
  g.t += dt;
  if (d < (g.ent ? 1.6 : 2.4) || g.t > 3) {
    if (g.t <= 3 && !g.ent) { e.vel.multiplyScalar(0.3); e.vel.y = Math.max(e.vel.y, 7); }  // arrive with a hop instead of overshooting
    releaseGrapple(e); return;
  }
  to.divideScalar(d);
  if (d < 7) e.vel.multiplyScalar(1 - Math.min(0.9, 5 * dt));   // ease in near the anchor
  e.vel.addScaledVector(to, (g.ent ? 85 : 70) * dt);
  e.vel.y += GRAV * 0.45 * dt;   // partially cancel gravity while reeling
  const sp = e.vel.length(); if (sp > 48) e.vel.multiplyScalar(48 / sp);
}

// ---------------------------------------------------------------- damage / kills
let lastHurtT = 0;
function dealDamage(target, dmg, attacker, weapon, head, knock, part) {
  if (!target.alive) return;
  if (attacker === P) hitMarker(head);
  if (ONLINE) {
    if (attacker === P && room) room.send('hit', { t: target.rid, w: weapon, part: part || (head ? 'head' : 'body'), v: knock ? knock.toArray() : null });
    return;
  }
  if (target.inv > 0) return;
  if (knock) target.vel.add(knock);
  target.hp -= dmg; target.regenT = 4;
  target.lastHitBy = attacker; target.lastHitTime = now();
  if (target === P) onHurt();
  if (target.hp <= 0) killEnt(target, attacker, weapon, head);
}
function onHurt() {
  $('dmg').style.opacity = 1; setTimeout(() => $('dmg').style.opacity = 0, 180);
  sfx('hurt', 0.8); lastHurtT = now();
}
const WICON = { sniper: '🎯', knife: '🔪', kick: '🦶', void: '🕳️' };
function feed(html, mine = false) {
  const d = document.createElement('div'); d.innerHTML = html; if (mine) d.className = 'me';
  $('feed').prepend(d); setTimeout(() => d.remove(), 6000);
  while ($('feed').children.length > 6) $('feed').lastChild.remove();
}
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let session = { kills: 0, heads: 0, coins: 0 };
function announceKill(killerName, victimName, weapon, head, killerIsMe, victimIsMe) {
  const kn = killerName && killerName !== victimName ? `<b>${esc(killerName)}</b> ` : '';
  feed(`${kn}${WICON[weapon] || '💥'}${head ? ' 💀' : ''} ${esc(victimName)}`, killerIsMe || victimIsMe);
  if (killerIsMe && !victimIsMe) {
    const c = head ? 15 : 10; session.kills++; if (head) session.heads++;
    session.coins += c; save.coins += c; persist();
    sfx('kill', 1);
    centerMsg(`${head ? 'KAFADAN! ' : ''}${esc(victimName)} elendi <small>+${c} 🪙</small>`, 1.6);
  }
  if (victimIsMe) {
    centerMsg(killerName && !killerIsMe ? `${esc(killerName)} seni ${weapon === 'void' ? 'boşluğa uçurdu' : 'vurdu'}!<small>Yeniden doğuyorsun…</small>` : `Boşluğa düştün!<small>Yeniden doğuyorsun…</small>`, 3);
  }
}
function killEnt(victim, killer, weapon, head) {
  victim.alive = false; victim.deaths++; victim.respawnT = 3; releaseGrapple(victim); victim.hp = 0;
  if (killer && killer !== victim) { killer.kills++; if (head) killer.heads++; }
  announceKill(killer?.name, victim.name, weapon, head, killer === P, victim === P);
  if (victim === P) { P.scoped = false; }
  if (killer && killer.kills >= KILL_LIMIT) endMatch(killer);
}
function spawnEnt(e, idx) {
  const sp = SPAWNS[idx ?? Math.floor(Math.random() * SPAWNS.length)];
  e.pos.set(sp.x + rand(-2, 2), sp.y + 0.2, sp.z + rand(-2, 2)); e.vel.set(0, 0, 0);
  e.hp = 100; e.alive = true; e.inv = 1.5; e.grapple = null; e.kicking = 0; e.lastHitBy = null;
  e.yaw = Math.atan2(sp.x, sp.z); // face center
  if (e === P) { P.ammo = 5; P.reloadT = 0; P.pitch = 0; P.scoped = false; }
}

// ---------------------------------------------------------------- effects
const fx = [];
function tracer(a, b, color = 0xffffff) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 5, 1).translate(0, 0.5, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
  setBeam(m, a, b); scene.add(m); fx.push({ m, life: 0.35, max: 0.35 });
}
function impact(p) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, depthWrite: false }));
  m.position.copy(p); scene.add(m); fx.push({ m, life: 0.3, max: 0.3, grow: 3 });
}
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt;
    f.m.material.opacity = Math.max(0, f.life / f.max) * 0.9;
    if (f.grow) f.m.scale.multiplyScalar(1 + f.grow * dt);
    if (f.life <= 0) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); fx.splice(i, 1); }
  }
}
let hitmT = 0;
function hitMarker(head) {
  const h = $('hitm'); h.classList.toggle('head', !!head); hitmT = 0.25; sfx(head ? 'head' : 'hit', 0.9);
}
let centerT = 0;
function centerMsg(html, t) { $('center').innerHTML = html; centerT = t; }

// ---------------------------------------------------------------- player update
function updatePlayer(dt) {
  P.fireCd -= dt; P.knifeCd -= dt; P.kickCd -= dt; P.grappleCd -= dt; P.boltT -= dt;
  if (P.inv > 0) P.inv -= dt;
  if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0) P.ammo = 5; }
  if (!P.alive) return;
  P.scoped = rmb && P.weapon === 'sniper' && P.reloadT <= 0 && P.boltT <= 0;

  const f = flatFwd(P.yaw), r = new V3(-f.z, 0, f.x);
  const wish = new V3();
  if (keys.KeyW) wish.add(f); if (keys.KeyS) wish.sub(f);
  if (keys.KeyD) wish.add(r); if (keys.KeyA) wish.sub(r);
  if (wish.lengthSq() > 0) wish.normalize();
  const speed = P.weapon === 'knife' ? 11.5 : P.scoped ? 5 : 9;
  if (P.onGround && P.kicking <= 0) {
    const k = Math.min(1, 14 * dt);
    P.vel.x += (wish.x * speed - P.vel.x) * k; P.vel.z += (wish.z * speed - P.vel.z) * k;
    P.airJumps = 1;
  } else {
    // air strafing: accelerate but don't exceed current speed via input
    const hs = Math.hypot(P.vel.x, P.vel.z);
    P.vel.x += wish.x * 18 * dt; P.vel.z += wish.z * 18 * dt;
    const hs2 = Math.hypot(P.vel.x, P.vel.z), cap = Math.max(hs, speed);
    if (hs2 > cap) { P.vel.x *= cap / hs2; P.vel.z *= cap / hs2; }
    P.vel.x *= 1 - 0.15 * dt; P.vel.z *= 1 - 0.15 * dt;
  }
  P.vel.y -= GRAV * dt;
  grapplePhysics(P, dt);

  // dropkick contact
  if (P.kicking > 0) {
    P.kicking -= dt;
    if (!P.kickHit) for (const e of allEnts()) {
      if (e === P || !e.alive) continue;
      if (e.pos.distanceTo(P.pos) < 2.3) {
        const kn = P.vel.clone().setY(0).normalize().multiplyScalar(30); kn.y = 9;
        dealDamage(e, 45, P, 'kick', false, kn);
        P.kickHit = true; P.vel.multiplyScalar(-0.25); P.vel.y = 6; sfx('kick', 1);
        break;
      }
    }
  }
  collide(P, dt);
  if (!ONLINE && P.hp < 100) { P.regenT -= dt; if (P.regenT <= 0) P.hp = Math.min(100, P.hp + 20 * dt); }
  if (P.pos.y < VOID_Y && P.alive) {
    if (ONLINE) { if (room) room.send('void'); P.alive = false; P.vel.set(0, 0, 0); }
    else {
      const credit = P.lastHitBy && now() - P.lastHitTime < 6 ? P.lastHitBy : null;
      killEnt(P, credit, 'void', false);
    }
  }
}

// ---------------------------------------------------------------- bots (offline)
const BOT_NAMES = ['Kartal', 'Şimşek', 'Gölge', 'Panter', 'Atmaca', 'Rüzgar', 'Kobra', 'Tilki', 'Kurt', 'Bora', 'Yıldırım', 'Akrep'];
const BOT_COLORS = [0xef4444, 0x3b82f6, 0x22c55e, 0xeab308, 0xa855f7, 0x14b8a6, 0xf43f5e, 0x84cc16, 0x6366f1, 0xf97316, 0x06b6d4];
function makeBots(n) {
  for (const b of bots) { scene.remove(b.mesh.g); scene.remove(b.rope); }
  bots = [];
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  for (let i = 0; i < n; i++) {
    const b = new Ent(names[i % names.length], { bot: true });
    b.mesh = makeCharMesh(b, BOT_COLORS[i % BOT_COLORS.length]);
    b.rope = makeRope(0xe5e7eb);
    b.think = 0; b.aim = 0; b.shootCd = rand(1, 3); b.travelT = rand(2, 6); b.goal = null; b.strafe = rand(0, 6);
    b.reaction = rand(0.9, 1.7) / save.diff;
    bots.push(b); spawnEnt(b);
  }
}
function platUnder(e) {
  for (const b of walkables) if (e.pos.x > b.min.x && e.pos.x < b.max.x && e.pos.z > b.min.z && e.pos.z < b.max.z && Math.abs(e.pos.y - b.max.y) < 0.3) return b;
  return null;
}
function randomOn(b) { return new V3(rand(b.min.x + 1.5, b.max.x - 1.5), b.max.y, rand(b.min.z + 1.5, b.max.z - 1.5)); }
function botGrappleTo(b, plat) {
  // aim at the platform edge closest to the bot, a bit above the surface
  const p = new V3(clamp(b.pos.x, plat.min.x + 1, plat.max.x - 1), plat.max.y + 2.5, clamp(b.pos.z, plat.min.z + 1, plat.max.z - 1));
  if (b.pos.y > plat.max.y + 2) p.set((plat.min.x + plat.max.x) / 2, plat.max.y + 2, (plat.min.z + plat.max.z) / 2);
  b.grapple = { point: p, ent: null, t: 0 }; b.goalPlat = plat; b.goal = null;
  if (p.distanceTo(camera.position) < 60) sfx('hook', distVol(b.pos) * 0.5);
}
function updateBot(b, dt) {
  if (!b.alive) {
    b.respawnT -= dt; if (b.respawnT <= 0 && state === 'playing') spawnEnt(b); return;
  }
  b.shootCd -= dt; b.grappleCd -= dt; b.travelT -= dt; b.kickCd -= dt;
  if (b.inv > 0) b.inv -= dt;
  const eye = eyePos(b);
  b.think -= dt;
  if (b.think <= 0) {
    b.think = rand(0.2, 0.4);
    let best = null, bd = 140;
    for (const e of allEnts()) {
      if (e === b || !e.alive) continue;
      const d = e.pos.distanceTo(b.pos);
      if (d < bd && losClear(eye, eyePos(e))) { best = e; bd = d; }
    }
    if (best !== b.target) { b.target = best; b.aim = 0; }
  }
  const plat = b.onGround ? platUnder(b) : null;
  if (plat && (!b.goal || b.goal.distanceTo(b.pos) < 1.5 || Math.random() < 0.004 || b.goalPlat !== plat)) { b.goal = randomOn(plat); b.goalPlat = plat; }

  // rescue: falling into the void
  if (!b.onGround && !b.grapple && b.vel.y < -10 && b.grappleCd <= 0) {
    let best = null, bd = 1e9;
    for (const w of walkables) {
      const c = tmpV2.set((w.min.x + w.max.x) / 2, w.max.y + 2, (w.min.z + w.max.z) / 2);
      const d = c.distanceTo(b.pos);
      if (d < 100 && d < bd && w.max.y > b.pos.y - 6 && losClear(eye, c)) { best = w; bd = d; }
    }
    if (best && Math.random() < 0.9 * save.diff + 0.1) botGrappleTo(b, best); else b.grappleCd = 1;
  }
  // travel to another platform
  if (b.onGround && !b.grapple && b.travelT <= 0 && b.grappleCd <= 0) {
    b.travelT = rand(5, 11);
    const options = walkables.filter(w => w !== plat && tmpV2.set((w.min.x + w.max.x) / 2, w.max.y + 2, (w.min.z + w.max.z) / 2).distanceTo(b.pos) < 90);
    const pick = options[Math.floor(Math.random() * options.length)];
    if (pick && losClear(eye, tmpV2.set((pick.min.x + pick.max.x) / 2, pick.max.y + 2, (pick.min.z + pick.max.z) / 2))) { b.vel.y = 8; botGrappleTo(b, pick); }
  }

  // movement
  const want = new V3();
  if (b.goal && !b.grapple) { want.copy(b.goal).sub(b.pos).setY(0); if (want.lengthSq() > 0.5) want.normalize(); else want.set(0, 0, 0); }
  if (b.target && b.onGround) {
    b.strafe += dt;
    const side = flatFwd(b.yaw); const sr = new V3(-side.z, 0, side.x).multiplyScalar(Math.sin(b.strafe * 1.3) * 0.8);
    const next = b.pos.clone().addScaledVector(sr, 1.5);
    if (plat && next.x > plat.min.x + 1 && next.x < plat.max.x - 1 && next.z > plat.min.z + 1 && next.z < plat.max.z - 1) want.add(sr);
  }
  const spd = b.target ? 5.5 : 7.5;
  if (b.onGround && b.kicking <= 0) {
    const k = Math.min(1, 10 * dt);
    b.vel.x += (want.x * spd - b.vel.x) * k; b.vel.z += (want.z * spd - b.vel.z) * k;
    if (want.lengthSq() > 0.1 && Math.hypot(b.vel.x, b.vel.z) < 1 && Math.random() < 0.1) b.vel.y = 11; // unstuck jump
    if (Math.random() < 0.003) b.vel.y = 11;
  } else {
    b.vel.x *= 1 - 0.2 * dt; b.vel.z *= 1 - 0.2 * dt;
  }
  b.vel.y -= GRAV * dt;
  grapplePhysics(b, dt);
  collide(b, dt);
  if (b.kicking > 0) b.kicking -= dt;

  // aim / shoot
  if (b.target && b.target.alive) {
    const t = b.target, te = eyePos(t);
    const dx = te.x - eye.x, dz = te.z - eye.z;
    const desired = Math.atan2(-dx, -dz);
    let dy = desired - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    b.yaw += dy * Math.min(1, 8 * dt);
    b.pitch = Math.atan2(te.y - eye.y, Math.hypot(dx, dz));
    b.aim += dt;
    const dist = te.distanceTo(eye);
    // close range: knife / kick
    b.weapon = dist < 6 ? 'knife' : 'sniper';
    if (dist < 3 && b.shootCd <= 0) {
      b.shootCd = 0.7 / save.diff;
      if (Math.random() < 0.55 * save.diff) dealDamage(t, 60, b, 'knife', false);
      if (b.mesh && b.pos.distanceTo(camera.position) < 40) sfx('knife', distVol(b.pos));
    } else if (b.aim > b.reaction && b.shootCd <= 0 && Math.abs(dy) < 0.3) {
      b.shootCd = rand(1.4, 2.4) / Math.sqrt(save.diff);
      b.aim = b.reaction * 0.35;
      let p = 0.62 - dist / 260 - t.vel.length() * 0.012;
      if (b.grapple) p -= 0.15; if (!b.onGround) p -= 0.08; if (t === P && P.grapple) p -= 0.1;
      p = clamp(p * save.diff, 0.06, 0.85);
      const hit = Math.random() < p, head = hit && Math.random() < 0.18 * save.diff;
      const muzzle = eye.clone().addScaledVector(flatFwd(b.yaw), 0.9); muzzle.y -= 0.1;
      const aimPt = te.clone(); aimPt.y -= head ? 0 : 0.5;
      if (!hit) aimPt.add(new V3(rand(-2, 2), rand(-1.5, 1.5), rand(-2, 2))).sub(muzzle).normalize().multiplyScalar(dist + 30).add(muzzle);
      tracer(muzzle, aimPt, 0xffffff);
      sfx('shot', distVol(b.pos) * 0.8);
      if (hit) dealDamage(t, head ? 150 : 80, b, 'sniper', head);
    }
  } else { b.aim = 0; b.weapon = 'sniper'; b.pitch = 0;
    if (b.goal) { const w = b.goal.clone().sub(b.pos); if (w.lengthSq() > 1) { let dy = Math.atan2(-w.x, -w.z) - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * Math.min(1, 5 * dt); } }
  }
  if (b.hp < 100) { b.regenT -= dt; if (b.regenT <= 0) b.hp = Math.min(100, b.hp + 20 * dt); }
  if (b.pos.y < VOID_Y) {
    const credit = b.lastHitBy && now() - b.lastHitTime < 6 ? b.lastHitBy : null;
    killEnt(b, credit, 'void', false);
  }
}

// ---------------------------------------------------------------- online (Colyseus)
let room = null, myId = null, netSendT = 0, serverTime = 300, serverPhase = 'play', lastSnapHp = 100;
let KILL_LIMIT = 20, MATCH_TIME = 300, matchT = 300, matchOver = false;
async function connectOnline() {
  const ns = $('netstat'); ns.textContent = 'Sunucuya bağlanılıyor…';
  try {
    const client = new Colyseus.Client(location.origin);
    room = await client.joinOrCreate('arena', { name: save.name || 'Oyuncu', skin: skinIndex(save.skin) });
  } catch (err) {
    console.error(err); ns.textContent = 'Bağlanılamadı: ' + (err.message || err); room = null; return false;
  }
  ns.textContent = '';
  ONLINE = true;
  room.onMessage('welcome', (m) => { myId = m.id; KILL_LIMIT = m.killLimit; spawnEnt(P, m.spawn); });
  room.onMessage('snap', onSnap);
  room.onMessage('shot', (m) => {
    const a = new V3().fromArray(m.a), b = new V3().fromArray(m.b);
    tracer(a, b, 0xffffff); impact(b); sfx('shot', distVol(a) * 0.85);
  });
  room.onMessage('fx', (m) => {
    const r = remotes.get(m.id); if (!r) return;
    if (m.t === 'kick') { r.kicking = 0.7; sfx('whoosh', distVol(r.pos) * 0.6); }
    if (m.t === 'hook') sfx('hook', distVol(r.pos) * 0.5);
  });
  room.onMessage('hitok', () => {});
  room.onMessage('knock', (m) => { P.vel.add(new V3().fromArray(m.v)); releaseGrapple(P); sfx('kick', 1); });
  room.onMessage('kill', (m) => {
    const victimIsMe = m.v === myId, killerIsMe = m.k === myId;
    if (victimIsMe) { P.alive = false; P.deaths++; releaseGrapple(P); P.scoped = false; }
    const r = remotes.get(m.v); if (r) { r.alive = false; releaseGrapple(r); }
    announceKill(m.kn, m.vn, m.w, m.h, killerIsMe, victimIsMe);
  });
  room.onMessage('spawn', (m) => { spawnEnt(P, m.i); });
  room.onMessage('feed', (m) => feed(esc(m.msg)));
  room.onMessage('end', (m) => showEnd(m.board, true));
  room.onMessage('restart', () => { if (state === 'ended') { hide('end'); state = 'playing'; lock(); } centerMsg('Yeni maç başladı!', 2); session = { kills: 0, heads: 0, coins: 0 }; });
  room.onLeave(() => { if (ONLINE) { ONLINE = false; room = null; quitToMenu(); $('netstat').textContent = 'Sunucu bağlantısı koptu.'; } });
  return true;
}
function onSnap(m) {
  serverTime = m.t; serverPhase = m.ph;
  const seen = new Set();
  for (const s of m.p) {
    if (s.id === myId) {
      if (s.hp < lastSnapHp - 1 && P.alive) onHurt();
      lastSnapHp = s.hp; P.hp = s.hp; P.kills = s.kl; P.deaths = s.d;
      continue;
    }
    seen.add(s.id);
    let r = remotes.get(s.id);
    if (!r) {
      r = new Ent(s.n, { rid: s.id }); r.target = new V3(s.x, s.y, s.z); r.pos.copy(r.target);
      const sk = SKINS[s.s] || SKINS[0];
      r.mesh = makeCharMesh(r, sk.body); r.rope = makeRope(sk.rope); r.onGround = true;
      remotes.set(s.id, r);
    }
    const prev = r.target.clone();
    r.target.set(s.x, s.y, s.z);
    r.vel.copy(r.target).sub(prev).multiplyScalar(20);
    if (!r.alive && s.a) r.pos.copy(r.target);   // snap on respawn
    r.alive = s.a; r.hp = s.hp; r.kills = s.kl; r.deaths = s.d;
    r.tyaw = s.yaw; r.pitch = s.pi; r.weapon = s.w; r.netG = s.g; r.onGround = Math.abs(r.vel.y) < 0.5;
    if (s.k) r.kicking = 0.2;
  }
  for (const [id, r] of remotes) if (!seen.has(id)) { scene.remove(r.mesh.g); scene.remove(r.rope); remotes.delete(id); }
}
function updateRemotes(dt) {
  const k = 1 - Math.exp(-14 * dt);
  for (const r of remotes.values()) {
    r.pos.lerp(r.target, k);
    let dy = (r.tyaw || 0) - r.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.yaw += dy * k;
    if (r.kicking > 0) r.kicking -= dt;
    if (r.netG && r.alive) { r.grapple = { point: new V3().fromArray(r.netG) }; } else r.grapple = null;
  }
}
function netSend(dt) {
  if (!room || !P.alive) return;
  netSendT -= dt; if (netSendT > 0) return; netSendT = 0.05;
  room.send('st', {
    x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, w: P.weapon,
    g: P.grapple ? P.grapple.point.toArray() : null, k: P.kicking > 0, sc: P.scoped,
  });
}

// ---------------------------------------------------------------- screens / flow
const SCREENS = ['menu', 'shop', 'settings', 'help', 'pause', 'end'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
function hide(id) { $(id).classList.add('hidden'); }
function refreshCoins() { $('coins').textContent = save.coins; $('coins2').textContent = save.coins; }
function renderShop() {
  refreshCoins();
  const box = $('skins'); box.innerHTML = '';
  SKINS.forEach((s) => {
    const owned = save.owned.includes(s.id), eq = save.skin === s.id;
    const hex = (c) => '#' + c.toString(16).padStart(6, '0');
    const d = document.createElement('div'); d.className = 'skin' + (eq ? ' eq' : '');
    d.innerHTML = `<div class="sw"><i style="background:${hex(s.gun)}"></i><i style="background:${hex(s.acc)}"></i><i style="background:${hex(s.blade)}"></i><i style="background:${hex(s.body)}"></i></div>
      <b>${s.name}</b><br><small>${owned ? 'Sahipsin' : '🪙 ' + s.price}</small>`;
    const btn = document.createElement('button');
    btn.textContent = eq ? 'Kuşanıldı' : owned ? 'Kuşan' : 'Satın al';
    btn.disabled = eq || (!owned && save.coins < s.price);
    btn.onclick = () => {
      if (!owned) { save.coins -= s.price; save.owned.push(s.id); }
      save.skin = s.id; persist(); buildViewmodel(); renderShop();
    };
    d.appendChild(btn); box.appendChild(d);
  });
}
function bindSettings() {
  const bind = (id, key, fmt = (v) => v, parse = Number) => {
    const el = $(id); el.value = save[key];
    const upd = () => { save[key] = parse(el.value); if ($(id + '-v')) $(id + '-v').textContent = fmt(save[key]); persist();
      camera.fov = save.fov; camera.updateProjectionMatrix(); };
    el.oninput = upd; upd();
  };
  bind('s-sens', 'sens', (v) => v.toFixed(2));
  bind('s-bots', 'bots');
  bind('s-diff', 'diff');
  bind('s-vol', 'vol', (v) => Math.round(v * 100) + '%');
  bind('s-fov', 'fov');
}
function resetHud() {
  $('hud').classList.remove('hidden'); $('feed').innerHTML = ''; $('center').innerHTML = '';
  session = { kills: 0, heads: 0, coins: 0 };
}
function startOffline() {
  ONLINE = false; matchOver = false; matchT = MATCH_TIME = 300; KILL_LIMIT = 20;
  for (const r of remotes.values()) { scene.remove(r.mesh.g); scene.remove(r.rope); } remotes.clear();
  makeBots(save.bots);
  P.kills = P.deaths = P.heads = 0; P.name = save.name || 'Sen';
  spawnEnt(P); resetHud(); show(null); state = 'playing'; setWeapon('sniper'); lock();
  centerMsg(`İlk ${KILL_LIMIT} leşe ulaşan kazanır!<small>E: Kanca · F: Tekme · Sağ tık: Dürbün</small>`, 3.5);
}
async function startOnline() {
  $('btn-online').disabled = true;
  const ok = await connectOnline();
  $('btn-online').disabled = false;
  if (!ok) return;
  for (const b of bots) { scene.remove(b.mesh.g); scene.remove(b.rope); } bots = [];
  P.kills = P.deaths = 0; lastSnapHp = 100;
  spawnEnt(P); resetHud(); show(null); state = 'playing'; setWeapon('sniper'); lock();
  centerMsg('Online arenaya girdin!<small>Diğer oyuncuları bekle ya da avlan</small>', 3);
}
function quitToMenu() {
  if (room) { const r = room; room = null; ONLINE = false; r.leave(); }
  for (const r of remotes.values()) { scene.remove(r.mesh.g); scene.remove(r.rope); } remotes.clear();
  state = 'menu'; $('hud').classList.add('hidden'); refreshCoins(); show('menu');
  if (document.pointerLockElement) document.exitPointerLock();
}
function boardRows(list) {
  return `<div class="brow head"><span>#</span><span>OYUNCU</span><span>LEŞ</span><span>ÖLÜM</span></div>` +
    list.map((e, i) => `<div class="brow ${e.me ? 'me' : ''}"><span>${i + 1}</span><span>${esc(e.name)}</span><span>${e.kills}</span><span>${e.deaths}</span></div>`).join('');
}
function currentBoard() {
  if (ONLINE) {
    const list = [{ name: save.name || 'Sen', kills: P.kills, deaths: P.deaths, me: true },
      ...[...remotes.values()].map(r => ({ name: r.name, kills: r.kills, deaths: r.deaths }))];
    return list.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  }
  return allEnts().map(e => ({ name: e.name, kills: e.kills, deaths: e.deaths, me: e === P })).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
}
function endMatch() {
  if (matchOver) return; matchOver = true;
  showEnd(currentBoard(), false);
}
function showEnd(board, online) {
  state = 'ended';
  if (online) board = board.map(b => ({ ...b, me: b.id === myId }));
  const winner = board[0];
  const iWon = winner && winner.me;
  const bonus = iWon ? 50 : 0; save.coins += bonus; persist();
  $('end-title').textContent = iWon ? '🏆 KAZANDIN!' : `MAÇ BİTTİ — Kazanan: ${winner ? winner.name : '-'}`;
  $('end-board').innerHTML = boardRows(board);
  $('end-coins').textContent = `Bu maçta kazandığın: 🪙 ${session.coins + bonus}` + (online ? ' · Yeni maç birkaç saniye içinde başlıyor…' : '');
  $('btn-again').classList.toggle('hidden', online);
  show('end');
  if (document.pointerLockElement) document.exitPointerLock();
}

$('name').value = save.name;
$('name').oninput = () => { save.name = $('name').value.trim().slice(0, 16); persist(); };
$('btn-bots').onclick = () => { initAudio(); startOffline(); };
$('btn-online').onclick = () => { initAudio(); startOnline(); };
$('btn-shop').onclick = () => { renderShop(); show('shop'); };
$('btn-settings').onclick = () => { bindSettings(); show('settings'); };
$('btn-help').onclick = () => show('help');
document.querySelectorAll('.back').forEach(b => b.onclick = () => { refreshCoins(); show('menu'); });
$('btn-resume').onclick = () => { show(null); state = 'playing'; lock(); };
$('btn-quit').onclick = quitToMenu;
$('btn-again').onclick = () => startOffline();
$('btn-menu2').onclick = quitToMenu;
refreshCoins(); bindSettings();

// ---------------------------------------------------------------- HUD + camera + render
function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function updateHud(dt) {
  $('timer').textContent = fmtTime(ONLINE ? serverTime : matchT);
  $('myscore').textContent = `${P.kills} / ${KILL_LIMIT} leş`;
  const b = currentBoard()[0];
  $('leader').textContent = b ? `Lider: ${b.name} (${b.kills})` : '';
  const hp = Math.max(0, Math.round(P.hp));
  $('hpbar').style.width = hp + '%'; $('hptxt').textContent = hp;
  $('hpbar').style.background = hp > 50 ? 'linear-gradient(90deg,#22c55e,#86efac)' : hp > 25 ? 'linear-gradient(90deg,#eab308,#fde047)' : 'linear-gradient(90deg,#dc2626,#f87171)';
  $('ammotxt').textContent = P.weapon === 'knife' ? '∞' : P.reloadT > 0 ? 'DOLDURULUYOR' : `${P.ammo} / ∞`;
  $('ammotxt').style.fontSize = P.reloadT > 0 && P.weapon === 'sniper' ? '18px' : '30px';
  $('ab-g').classList.toggle('cd', P.grappleCd > 0 || !!P.grapple);
  $('ab-k').classList.toggle('cd', P.kickCd > 0);
  $('scope').classList.toggle('on', P.scoped && P.alive);
  $('cross').style.display = P.scoped ? 'none' : 'block';
  $('board').classList.toggle('hidden', !keys.Tab);
  if (keys.Tab) $('board').innerHTML = boardRows(currentBoard());
  hitmT -= dt; $('hitm').style.opacity = hitmT > 0 ? 1 : 0;
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center').innerHTML = ''; }
}
function updateCamera(dt) {
  const target = P.scoped ? 17 : save.fov + (P.grapple ? 6 : 0);
  camera.fov += (target - camera.fov) * Math.min(1, 14 * dt); camera.updateProjectionMatrix();
  if (P.alive) camera.position.set(P.pos.x, P.pos.y + EYE, P.pos.z);
  else camera.position.y += (P.pos.y + EYE + 6 - camera.position.y) * Math.min(1, 2 * dt);
  camera.rotation.set(P.pitch, P.yaw, 0);
  camera.updateMatrixWorld();
}
function updateViewmodel(dt) {
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (P.onGround) vm.bob += hs * dt * 1.1;
  vm.swayX *= 1 - Math.min(1, 8 * dt); vm.swayY *= 1 - Math.min(1, 8 * dt);
  vm.recoil = Math.max(0, vm.recoil - dt * 4); vm.swing = Math.max(0, vm.swing - dt * 3.2);
  const bobX = Math.sin(vm.bob) * 0.012 * Math.min(1, hs / 8), bobY = Math.abs(Math.cos(vm.bob)) * 0.012 * Math.min(1, hs / 8);
  vm.root.position.set(vm.swayX + bobX, vm.swayY - bobY, 0);
  vm.root.visible = P.alive && !P.scoped;
  vm.sniper.visible = P.weapon === 'sniper';
  vm.knife.visible = P.weapon === 'knife';
  // sniper: recoil + reload dip + bolt
  const reloadDip = P.reloadT > 0 ? Math.sin(Math.min(1, (1.8 - P.reloadT) / 1.8) * Math.PI) : 0;
  vm.sniper.position.set(0.2, -0.2 - reloadDip * 0.15, -0.38 + vm.recoil * 0.09);
  vm.sniper.rotation.set(vm.recoil * 0.18 - reloadDip * 0.5, 0, reloadDip * 0.6);
  const bolt = vm.sniper.userData.bolt;
  if (bolt) bolt.position.z = 0.05 + (P.boltT > 0 && P.boltT < 0.7 ? Math.sin((0.7 - P.boltT) / 0.7 * Math.PI) * 0.08 : 0);
  // knife swing
  const s = vm.swing;
  vm.knife.position.set(0.2 - Math.sin(s * Math.PI) * 0.18, -0.2 + Math.sin(s * Math.PI) * 0.06, -0.4 - Math.sin(s * Math.PI) * 0.12);
  vm.knife.rotation.set(-0.2 - Math.sin(s * Math.PI) * 0.6, 0.3 + Math.sin(s * Math.PI) * 1.2, -0.3);
  // hook launcher kicks when grapple active
  vm.hook.position.z = -0.42 + (P.grapple ? -0.05 : 0);
  vm.hook.rotation.x = P.grapple ? 0.15 : 0;
  vm.leg.visible = P.kicking > 0;
  vm.leg.rotation.x = P.kicking > 0 ? -0.35 : 0;
}
function updateRopes(dt) {
  // player rope from left hand
  if (P.grapple && P.alive) setBeam(P.rope, camera.localToWorld(new V3(-0.32, -0.3, -0.7)), P.grapple.point);
  else if (missT > 0) { missT -= dt; const p = camera.localToWorld(new V3(-0.32, -0.3, -0.7)); setBeam(P.rope, p, missFrom.clone().addScaledVector(missDir, 110 * (1 - missT / 0.25) + 5)); }
  else P.rope.visible = false;
  for (const e of allEnts()) {
    if (e === P || !e.rope) continue;
    if (e.grapple && e.alive) { const hand = e.pos.clone(); hand.y += 1.5; setBeam(e.rope, hand, e.grapple.point); }
    else e.rope.visible = false;
  }
}

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const active = state === 'playing' || state === 'paused' || state === 'ended';
  if (state === 'playing' || (ONLINE && active)) {
    const steps = 2, sdt = dt / steps;
    for (let i = 0; i < steps; i++) {
      if (state === 'playing') updatePlayer(sdt);
      if (!ONLINE) for (const b of bots) updateBot(b, sdt);
    }
    if (!ONLINE && state === 'playing') {
      if (!P.alive) { P.respawnT -= dt; if (P.respawnT <= 0) spawnEnt(P); }
      matchT -= dt; if (matchT <= 0) endMatch();
    }
    if (ONLINE) { updateRemotes(dt); netSend(dt); }
  } else if (state === 'menu') {
    // idle camera orbit for the title screen
    const t = performance.now() / 9000;
    camera.position.set(Math.cos(t) * 75, 32, Math.sin(t) * 75);
    camera.lookAt(0, 6, 0);
  }
  for (const e of allEnts()) if (e !== P) animChar(e, dt);
  if (state !== 'menu') { updateCamera(dt); updateViewmodel(dt); }
  updateRopes(dt); updateFx(dt);
  if (state !== 'menu') updateHud(dt);
  renderer.clear();
  renderer.render(scene, camera);
  if (state !== 'menu') { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
loop();
