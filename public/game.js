// Hookshot Snipers — client
import * as THREE from 'three';
import { buildCity, addSky, rayBoxes } from './js/city.js';
import { loadCharacter, createCharacter, animateCharacter, charColors } from './js/character.js';
import { SNIPERS, KNIVES, isSniper, isKnife, weaponInfo, buildSniper, buildKnife, buildLauncher, buildHookHead, buildArm,
  Particles, muzzleFlash, renderIcon, GLOW_TEX, RING_TEX, setEnv } from './js/weapons.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Music } from './js/music.js';

const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now() / 1000;
const smooth = (t) => t * t * (3 - 2 * t);
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const bump = (t, a, b) => Math.sin(seg(t, a, b) * Math.PI);
const backOut = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

// ---------------------------------------------------------------- save
const BEAMS = [
  { name: 'Buz', color: 0x6fe4ff, price: 0 }, { name: 'Pembe', color: 0xff5fd2, price: 100 },
  { name: 'Zehir', color: 0x7dff5a, price: 150 }, { name: 'Mor', color: 0xa86bff, price: 200 },
  { name: 'Altın', color: 0xffd24a, price: 250 }, { name: 'Kızıl', color: 0xff4545, price: 300 },
  { name: 'Beyaz', color: 0xffffff, price: 400 },
  { name: 'Plazma', color: 0x6a5cff, price: 600, fx: 2 }, { name: 'Gökkuşağı', color: 0xff4fd8, price: 900, fx: 1 },
  { name: 'Galaksi', color: 0xb06bff, price: 1200, fx: 3 },
];
const SNIPER_IDS = Object.keys(SNIPERS), KNIFE_IDS = Object.keys(KNIVES);
const save = Object.assign({ coins: 0, owned: [0], beam: 0, sens: 1, bots: 7, diff: 1, vol: 0.6, music: 0.45, fov: 85, name: '',
  guns: ['frost', 'magma'], knives: ['knife'], lo: { a: 'frost', b: 'magma', k: 'knife' } }, JSON.parse(localStorage.getItem('hss_save2') || '{}'));
for (const g of ['frost', 'magma']) if (!save.guns.includes(g)) save.guns.push(g);
if (!save.knives.includes('knife')) save.knives.push('knife');
if (!save.guns.includes(save.lo.a)) save.lo.a = 'frost';
if (save.lo.b && !save.guns.includes(save.lo.b)) save.lo.b = null;
if (!save.knives.includes(save.lo.k)) save.lo.k = 'knife';
const persist = () => localStorage.setItem('hss_save2', JSON.stringify(save));
const beamColor = (i = save.beam) => (BEAMS[i] || BEAMS[0]).color;
const beamFx = (i = save.beam) => (BEAMS[i] || BEAMS[0]).fx || 0;
const loadout = () => [save.lo.a, save.lo.b, save.lo.k].filter(Boolean);

// ---------------------------------------------------------------- audio
let AC = null, NOISE = null, music = null, windGain = null, sfxBus = null, sfxVerb = null;
// kill voice lines (random one plays on every kill)
const KILL_SAMPLES = ['/sfx/kill1.mp3', '/sfx/kill2.mp3'], killBufs = [];
let lastKillSample = -1;
function loadKillSamples() {
  KILL_SAMPLES.forEach((url, i) => fetch(url).then(r => r.arrayBuffer()).then(b => AC.decodeAudioData(b)).then(buf => { killBufs[i] = buf; }).catch(() => {}));
}
function playKillSample() {
  const ready = killBufs.map((b, i) => b ? i : -1).filter(i => i >= 0);
  if (!AC || !ready.length) return false;
  let i = ready[Math.floor(Math.random() * ready.length)];
  if (ready.length > 1 && i === lastKillSample && Math.random() < 0.6) i = ready.find(j => j !== i);   // avoid repeats
  lastKillSample = i;
  const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = killBufs[i];
  g.gain.value = save.vol * 1.1; s.connect(g).connect(sfxBus); s.start();
  return true;
}
function initAudio() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    NOISE = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // sfx bus -> glue compressor -> speakers, with a short "city" reverb send for shots
    const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    sfxBus = AC.createGain(); sfxBus.connect(comp).connect(AC.destination);
    const len = Math.floor(AC.sampleRate * 1.8), ir = AC.createBuffer(2, len, AC.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4) * (i < AC.sampleRate * 0.012 ? 0.3 : 1); }
    const conv = AC.createConvolver(); conv.buffer = ir; const vg = AC.createGain(); vg.gain.value = 0.45;
    sfxVerb = AC.createGain(); sfxVerb.connect(conv).connect(vg).connect(sfxBus);
    music = new Music(AC); music.setVolume(save.music);
    loadKillSamples();
    // looping wind (grapple / fall speed)
    const n = AC.createBufferSource(); n.buffer = NOISE; n.loop = true;
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7;
    windGain = AC.createGain(); windGain.gain.value = 0; n.connect(f).connect(windGain).connect(sfxBus); n.start();
  }
  if (AC.state === 'suspended') AC.resume();
}
function tone(out, t, f0, f1, dur, type = 'sine', vol = 1) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function noise(out, t, dur, freq, type = 'lowpass', vol = 1, f1, q = 1) {
  const n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  n.buffer = NOISE; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + dur + 0.02);
}
// layered rifle shot: transient crack + body thump + mid blast + echo tail (via reverb)
function gunshot(out, t, { crack = 1, body = 1, low = 50, tail = 1, tone2 = 0 } = {}) {
  const rev = AC.createGain(); rev.gain.value = 0.9 * tail; rev.connect(sfxVerb);
  noise(out, t, 0.03, 9000, 'highpass', 0.9 * crack);                    // supersonic crack
  noise(out, t, 0.12, 4500, 'bandpass', 0.8 * crack, 1200, 0.8);         // blast
  noise(out, t, 0.45, 1800, 'lowpass', 1.0 * body, 220);                 // body
  tone(out, t, 140, low, 0.35, 'sine', 1.0 * body);                      // chest thump
  tone(out, t, 70, 30, 0.6, 'sine', 0.6 * body);                         // sub
  noise(rev, t, 0.9, 2500, 'lowpass', 0.6 * tail, 300);                  // echo off the buildings
  if (tone2) tone(out, t, tone2, tone2 * 0.4, 0.3, 'sawtooth', 0.05);
  for (const dt of [0.16, 0.31]) noise(out, t + dt, 0.25, 900, 'lowpass', 0.18 * tail / (dt * 6), 300);   // slap-back
}
function sfx(type, vol = 1) {
  if (!AC || vol <= 0.01) return;
  const t = AC.currentTime, out = AC.createGain();
  out.gain.value = vol * save.vol * 0.6; out.connect(sfxBus);
  switch (type) {
    case 'frost': gunshot(out, t, { low: 45 }); tone(out, t, 2600, 900, 0.3, 'triangle', 0.06); noise(out, t + 0.01, 0.4, 7000, 'highpass', 0.08, 3000); break;
    case 'magma': gunshot(out, t, { body: 1.25, low: 35, crack: 0.8 }); tone(out, t, 110, 28, 0.5, 'sawtooth', 0.18); noise(out, t + 0.05, 0.5, 600, 'lowpass', 0.25, 120); break;
    case 'volt': gunshot(out, t, { body: 0.8, crack: 1.1 }); tone(out, t, 2400, 150, 0.25, 'square', 0.07); for (let i = 0; i < 4; i++) noise(out, t + 0.02 + i * 0.03, 0.03, 6000, 'bandpass', 0.15, 0, 4); break;
    case 'toxic': noise(out, t, 0.18, 1400, 'lowpass', 0.9, 200); tone(out, t, 110, 45, 0.18, 'sine', 0.7); noise(out, t, 0.1, 5000, 'bandpass', 0.25, 2000, 2); tone(out, t + 0.01, 900, 600, 0.05, 'square', 0.05); break;
    case 'galaxy': gunshot(out, t, { body: 1.3, low: 32, tail: 1.4 }); tone(out, t, 3000, 600, 0.5, 'sine', 0.08); tone(out, t + 0.05, 4400, 1200, 0.45, 'sine', 0.05); tone(out, t, 55, 25, 1.0, 'sine', 0.5); break;    case 'boltup': noise(out, t, 0.02, 4200, 'bandpass', 0.9, 0, 3); tone(out, t, 1900, 1500, 0.03, 'square', 0.08); noise(out, t + 0.03, 0.06, 2200, 'bandpass', 0.5, 1400, 2); break;
    case 'boltback': noise(out, t, 0.09, 1800, 'bandpass', 0.8, 3200, 2); noise(out, t + 0.1, 0.03, 4500, 'bandpass', 1, 0, 3); tone(out, t + 0.1, 2300, 1800, 0.04, 'square', 0.1); break;
    case 'shell': for (const [dt, v] of [[0, 0.14], [0.13, 0.09], [0.22, 0.05], [0.28, 0.03]]) { tone(out, t + dt, 4200, 3900, 0.07, 'sine', v); tone(out, t + dt, 6100, 5900, 0.04, 'sine', v * 0.5); } break;
    case 'magout': noise(out, t, 0.06, 1800, 'bandpass', 0.8); break;
    case 'magin': noise(out, t, 0.05, 2600, 'bandpass', 1); noise(out, t + 0.06, 0.04, 1200, 'bandpass', 0.6); break;
    case 'hook': noise(out, t, 0.06, 1200, 'lowpass', 1); tone(out, t, 180, 70, 0.12, 'sine', 0.7); noise(out, t + 0.01, 0.35, 1500, 'bandpass', 0.5, 7500, 2); tone(out, t + 0.01, 500, 1500, 0.3, 'sawtooth', 0.04); break;
    case 'hookhit': noise(out, t, 0.05, 3500, 'bandpass', 1.1, 0, 2); tone(out, t, 1700, 1650, 0.35, 'sine', 0.22); tone(out, t, 2550, 2500, 0.25, 'sine', 0.12); tone(out, t, 160, 60, 0.15, 'sine', 0.6); break;
    case 'reel': for (let i = 0; i < 10; i++) noise(out, t + i * 0.028, 0.018, 2400 + i * 180, 'bandpass', 0.4 - i * 0.025, 0, 4); tone(out, t, 300, 900, 0.3, 'sawtooth', 0.03); break;
    case 'hookmiss': tone(out, t, 600, 200, 0.2, 'triangle', 0.12); break;
    case 'hit': noise(out, t, 0.08, 900, 'lowpass', 0.9); tone(out, t, 180, 80, 0.09, 'sine', 0.6); tone(out, t + 0.01, 1250, 1250, 0.07, 'triangle', 0.3); break;
    case 'head': noise(out, t, 0.05, 5500, 'highpass', 0.7); tone(out, t, 2600, 2580, 0.5, 'sine', 0.3); tone(out, t, 3900, 3870, 0.35, 'sine', 0.15); tone(out, t, 5200, 5160, 0.2, 'sine', 0.08); noise(out, t, 0.1, 700, 'lowpass', 0.7); break;
    case 'kill': tone(out, t, 80, 35, 0.4, 'sine', 0.9); noise(out, t, 0.5, 6000, 'highpass', 0.12, 2000); for (const [dt, f] of [[0, 784], [0.07, 988], [0.14, 1319]]) { tone(out, t + dt, f, f, 0.25, 'triangle', 0.25); tone(out, t + dt, f * 2, f * 2, 0.12, 'sine', 0.06); } break;
    case 'streak': for (let i = 0; i < 4; i++) tone(out, t + i * 0.07, 660 * Math.pow(1.26, i), 660 * Math.pow(1.26, i), 0.12, 'square', 0.18); break;
    case 'knife': noise(out, t, 0.18, 1500, 'bandpass', 0.6, 6000, 1.5); noise(out, t + 0.04, 0.1, 7000, 'highpass', 0.25); tone(out, t + 0.02, 3200, 2800, 0.12, 'sine', 0.04); break;
    case 'hurt': noise(out, t, 0.12, 600, 'lowpass', 0.9); tone(out, t, 120, 50, 0.2, 'sine', 0.9); tone(out, t, 4000, 3950, 0.6, 'sine', 0.035); break;
    case 'jump': noise(out, t, 0.07, 700, 'lowpass', 0.5); noise(out, t + 0.01, 0.12, 1500, 'bandpass', 0.15, 3500); break;
    case 'land': noise(out, t, 0.14, 500, 'lowpass', 0.9, 150); tone(out, t, 110, 45, 0.15, 'sine', 0.5); noise(out, t + 0.02, 0.1, 2500, 'bandpass', 0.12); break;
    case 'wallkick': noise(out, t, 0.12, 700, 'lowpass', 1.2); tone(out, t, 140, 55, 0.18, 'sine', 0.9); noise(out, t + 0.03, 0.25, 2500, 'bandpass', 0.3, 900); break;
    case 'slide': noise(out, t, 0.5, 900, 'bandpass', 0.35, 400); break;
    case 'start': noise(out, t, 0.7, 300, 'bandpass', 0.6, 6000, 1.5); tone(out, t + 0.45, 110, 38, 0.9, 'sine', 1); noise(out, t + 0.45, 1.2, 4000, 'lowpass', 0.5, 200); tone(out, t + 0.45, 440, 440, 0.8, 'sawtooth', 0.04); tone(out, t + 0.45, 659, 659, 0.8, 'sawtooth', 0.03); { const v = AC.createGain(); v.gain.value = 1; v.connect(sfxVerb); noise(v, t + 0.45, 1, 2000, 'lowpass', 0.5, 300); } break;
    case 'heart': tone(out, t, 70, 40, 0.14, 'sine', 0.9); tone(out, t + 0.17, 62, 38, 0.16, 'sine', 0.7); break;
    case 'equip': noise(out, t, 0.08, 1200, 'bandpass', 0.35, 2600); noise(out, t + 0.14, 0.03, 3500, 'bandpass', 0.6, 0, 3); tone(out, t + 0.14, 2100, 1900, 0.04, 'square', 0.06); break;
    case 'buy': tone(out, t, 880, 880, 0.08, 'triangle', 0.4); tone(out, t + 0.08, 1320, 1320, 0.15, 'triangle', 0.4); break;
    case 'coin': tone(out, t, 1568, 1568, 0.05, 'square', 0.12); tone(out, t + 0.05, 2093, 2093, 0.12, 'square', 0.12); break;
  }
}
const distVol = (p) => clamp(1 - p.distanceTo(camera.position) / 170, 0.04, 1);

// ---------------------------------------------------------------- renderer / scenes
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfe3ff, 160, 620);
const camera = new THREE.PerspectiveCamera(save.fov, innerWidth / innerHeight, 0.05, 2600);
camera.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight(0xe6f3ff, 0x6a7380, 1.25));
const sun = new THREE.DirectionalLight(0xfff3dc, 2.6);
const SUN_OFF = new V3(80, 160, 50);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 10, far: 420 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun); scene.add(sun.target);
addSky(scene);

const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.3));
// reflections for weapons, arms and shop icons (makes the skins read as real metal / glass / paint)
const ENV_TEX = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
vmScene.environment = ENV_TEX; vmScene.environmentIntensity = 0.75; setEnv(ENV_TEX);
const vmSun = new THREE.DirectionalLight(0xffffff, 2.2); vmSun.position.set(1.5, 2, 1); vmScene.add(vmSun);
const vmFlashLight = new THREE.PointLight(0xffc080, 0, 3); vmScene.add(vmFlashLight);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = vmCam.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
});

// ---------------------------------------------------------------- world
const CITYDATA = buildCity(scene);
const boxes = CITYDATA.colliders;
const walkables = CITYDATA.walkables;
const SPAWNS = CITYDATA.spawns;
const BOUND = CITYDATA.bounds;
const CELL = 16, grid = new Map();
const cellKey = (cx, cz) => cx * 10007 + cz;
for (const b of boxes) {
  const x0 = Math.floor((b.min.x - 1) / CELL), x1 = Math.floor((b.max.x + 1) / CELL);
  const z0 = Math.floor((b.min.z - 1) / CELL), z1 = Math.floor((b.max.z + 1) / CELL);
  if ((x1 - x0) * (z1 - z0) > 400) { (grid.big ||= []).push(b); continue; }    // the ground slab
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = cellKey(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
}
const nearBoxes = (x, z) => { const l = grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))); return l ? l.concat(grid.big) : grid.big; };

// ray vs world with hit normal
function rayWorld(o, d, maxT) {
  let best = maxT, bn = null;
  const ix = 1 / d.x, iy = 1 / d.y, iz = 1 / d.z;
  for (const b of boxes) {
    let t1 = (b.min.x - o.x) * ix, t2 = (b.max.x - o.x) * ix;
    let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2), ax = 0;
    t1 = (b.min.y - o.y) * iy; t2 = (b.max.y - o.y) * iy;
    let m = Math.min(t1, t2); if (m > tmin) { tmin = m; ax = 1; } tmax = Math.min(tmax, Math.max(t1, t2));
    t1 = (b.min.z - o.z) * iz; t2 = (b.max.z - o.z) * iz;
    m = Math.min(t1, t2); if (m > tmin) { tmin = m; ax = 2; } tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmax >= Math.max(tmin, 0) && tmin < best && tmin > 0) { best = tmin; bn = { ax, b }; }
  }
  if (!bn) return null;
  const n = new V3(); n.setComponent(bn.ax, -Math.sign(d.getComponent(bn.ax)));
  return { t: best, n, box: bn.b };
}

// ---------------------------------------------------------------- physics
const HW = 0.4, HH = 1.8, EYE = 1.62, GRAV = 28;
function collide(e, dt) {
  e.onGround = false; e.wallHit = null;
  const list = nearBoxes(e.pos.x, e.pos.z);
  for (const axis of ['x', 'y', 'z']) {
    e.pos[axis] += e.vel[axis] * dt;
    for (const b of list) {
      if (e.pos.x + HW > b.min.x && e.pos.x - HW < b.max.x && e.pos.y + HH > b.min.y && e.pos.y < b.max.y &&
          e.pos.z + HW > b.min.z && e.pos.z - HW < b.max.z) {
        if (axis === 'y') {
          if (e.vel.y <= 0) { e.pos.y = b.max.y; e.onGround = true; } else e.pos.y = b.min.y - HH;
          e.vel.y = 0;
        } else {
          if (b.max.y - e.pos.y < 0.55 && e.wasGround) { e.pos.y = b.max.y; continue; }
          const mid = (b.min[axis] + b.max[axis]) / 2;
          const sgn = e.pos[axis] < mid ? -1 : 1;
          e.pos[axis] = sgn < 0 ? b.min[axis] - HW : b.max[axis] + HW;
          const into = -e.vel[axis] * sgn;
          if (into > (e.wallHit ? e.wallHit.speed : 0)) e.wallHit = { axis, sgn, speed: into, tall: b.max.y - e.pos.y > 1.6 };
          e.vel[axis] = 0;
        }
      }
    }
  }
  // city limits: the boundary buildings stop you, you can never leave the city
  for (const ax of ['x', 'z']) if (Math.abs(e.pos[ax]) > BOUND - HW) { e.pos[ax] = Math.sign(e.pos[ax]) * (BOUND - HW); if (Math.sign(e.vel[ax]) === Math.sign(e.pos[ax])) e.vel[ax] = 0; }
  if (e.pos.y > 260) { e.pos.y = 260; e.vel.y = Math.min(0, e.vel.y); }
  e.wasGround = e.onGround;
}
const tmpDir = new V3();
function losClear(a, b) {
  tmpDir.copy(b).sub(a); const d = tmpDir.length(); if (d < 0.01) return true;
  tmpDir.divideScalar(d);
  return rayBoxes(boxes, a, tmpDir, d - 0.3) >= d - 0.3;
}

// ---------------------------------------------------------------- beams + ropes
const BEAM_GEO = new THREE.CylinderGeometry(1, 0.28, 1, 12, 1, true).translate(0, 0.5, 0);
function beamMaterial(color, fx = 0) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, len: { value: 1 }, opacity: { value: 1 }, fx: { value: fx } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float time; uniform float len; uniform float opacity; uniform float fx; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      vec3 hsv(float h){ vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return k; }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float core = pow(f, 3.0);
        float pulse = 0.7 + 0.3 * sin(vUv.y * len * 1.6 - time * 38.0);
        vec3 base = color;
        if (fx > 0.5 && fx < 1.5) base = hsv(fract(vUv.y * len * 0.03 - time * 0.6));                          // rainbow
        else if (fx > 1.5 && fx < 2.5) base = mix(color, vec3(0.25, 1.0, 1.0), 0.5 + 0.5 * sin(vUv.y * len * 0.9 - time * 24.0));  // plasma
        else if (fx > 2.5) { base = mix(vec3(0.35, 0.1, 0.8), vec3(1.0, 0.4, 0.9), 0.5 + 0.5 * sin(vUv.y * len * 0.2 - time * 3.0));  // galaxy + stars
          vec2 g = floor(vec2(vUv.x * 12.0, vUv.y * len * 4.0 - time * 30.0)); base += step(0.93, hash(g)) * 1.5; }
        vec3 c = mix(base, vec3(1.0), core * 0.85) * (0.7 + 0.6 * pulse);
        gl_FragColor = vec4(c, (0.25 + core * 1.2) * opacity); }`,
  });
}
const UP = new V3(0, 1, 0);
function setBeam(mesh, a, b, radius) {
  tmpDir.copy(b).sub(a); const len = tmpDir.length();
  mesh.position.copy(a); mesh.scale.set(radius, len, radius);
  mesh.quaternion.setFromUnitVectors(UP, tmpDir.divideScalar(len || 1));
  mesh.material.uniforms.len.value = len; mesh.visible = true;
}
// grapple rope: a dynamic tube that whips while flying, plus a hook head and an anchor ring
const RN = 32, RR = 6;
class Rope {
  constructor(color, headScale = 5, fx = 0) {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array((RN + 1) * RR * 3); this.nor = new Float32Array((RN + 1) * RR * 3);
    const uv = new Float32Array((RN + 1) * RR * 2), idx = [];
    for (let i = 0; i < RN; i++) for (let j = 0; j < RR; j++) { const a = i * RR + j, b = i * RR + (j + 1) % RR, c = (i + 1) * RR + j, d = (i + 1) * RR + (j + 1) % RR; idx.push(a, c, b, b, c, d); }
    for (let i = 0; i <= RN; i++) for (let j = 0; j < RR; j++) { uv[(i * RR + j) * 2] = j / RR; uv[(i * RR + j) * 2 + 1] = i / RN; }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, beamMaterial(color, fx)); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.tip = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.tip.visible = false; scene.add(this.tip);
    this.head = buildHookHead(color, headScale); this.head.visible = false; scene.add(this.head);
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: RING_TEX, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mark.visible = false; scene.add(this.mark);
  }
  setColor(c, fx = 0) { this.mesh.material.uniforms.fx.value = fx; this.mesh.material.uniforms.color.value.set(c); this.tip.material.color.set(c); this.mark.material.color.set(c); this.head.userData.glow.emissive.set(c); }
  update(a, b, r0, r1, wave, t, attached, normal) {
    const d = tmpDir.copy(b).sub(a), len = d.length() || 0.001; d.divideScalar(len);
    const perp = new V3().crossVectors(d, UP); if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0); perp.normalize();
    const bin = new V3().crossVectors(perp, d).normalize();
    const c = new V3(), n = new V3();
    for (let i = 0; i <= RN; i++) {
      const s = i / RN, env = Math.sin(s * Math.PI);
      const off = env * wave * Math.sin(s * len * 0.45 - t * 28), off2 = env * wave * 0.6 * Math.cos(s * len * 0.3 - t * 21);
      c.copy(a).addScaledVector(d, len * s).addScaledVector(perp, off).addScaledVector(bin, off2);
      const r = r0 + (r1 - r0) * s;
      for (let j = 0; j < RR; j++) {
        const ang = j / RR * Math.PI * 2;
        n.copy(perp).multiplyScalar(Math.cos(ang)).addScaledVector(bin, Math.sin(ang));
        const k = (i * RR + j) * 3;
        this.pos[k] = c.x + n.x * r; this.pos[k + 1] = c.y + n.y * r; this.pos[k + 2] = c.z + n.z * r;
        this.nor[k] = n.x; this.nor[k + 1] = n.y; this.nor[k + 2] = n.z;
      }
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
    const u = this.mesh.material.uniforms; u.len.value = len; u.time.value = t;
    this.mesh.visible = true;
    this.tip.position.copy(b); this.tip.visible = true; this.tip.scale.setScalar(attached ? 0.9 + Math.sin(t * 20) * 0.15 : 1.4);
    this.head.visible = true; this.head.position.copy(b); this.head.quaternion.setFromUnitVectors(new V3(0, -1, 0), d);
    this.head.userData.setOpen(attached ? 1 : 0.15);
    if (attached && normal) {
      this.mark.visible = true; this.mark.position.copy(b).addScaledVector(normal, 0.06);
      this.mark.lookAt(b.clone().add(normal)); this.mark.scale.setScalar(1.3 + Math.sin(t * 9) * 0.25);
    } else this.mark.visible = false;
  }
  hide() { this.mesh.visible = this.tip.visible = this.head.visible = this.mark.visible = false; }
  dispose() { for (const o of [this.mesh, this.tip, this.head, this.mark]) scene.remove(o); }
}

// ---------------------------------------------------------------- entities
let ONLINE = false;
class Ent {
  constructor(name, opts = {}) {
    this.name = name; this.isBot = !!opts.bot; this.rid = opts.rid || null;
    this.pos = new V3(); this.vel = new V3(); this.yaw = 0; this.pitch = 0;
    this.hp = 100; this.alive = true; this.kills = 0; this.deaths = 0; this.heads = 0;
    this.onGround = false; this.wasGround = false; this.grapple = null; this.grappleCd = 0;
    this.weapon = 'frost'; this.inv = 0; this.sliding = 0; this.flashT = 0;
    this.lastHitBy = null; this.lastHitTime = 0; this.regenT = 0; this.respawnT = 0;
    this.hitMeshes = []; this.char = null; this.rope = null; this.guns = {};
  }
}
const P = new Ent('Sen');
Object.assign(P, { ammo: 5, ammoOf: {}, reloadT: 0, fireCd: 0, knifeCd: 0, scoped: false, slideCd: 0, streak: 0, multi: 0, multiT: 0 });
let bots = [];
const remotes = new Map();
const allEnts = () => ONLINE ? [P, ...remotes.values()] : [P, ...bots];

// third-person body
const BOT_NAMES = ['Kartal', 'Şimşek', 'Gölge', 'Panter', 'Atmaca', 'Rüzgar', 'Kobra', 'Tilki', 'Kurt', 'Bora', 'Yıldırım', 'Akrep'];
const BOT_COLORS = [0xef4444, 0x3b82f6, 0x22c55e, 0xeab308, 0xa855f7, 0x14b8a6, 0xf43f5e, 0x84cc16, 0x6366f1, 0xf97316, 0x06b6d4];
const tpTemplates = {};
function tpTemplate(id) {
  if (!tpTemplates[id]) tpTemplates[id] = isKnife(id) ? buildKnife(id) : buildSniper(id, { lite: true });
  return tpTemplates[id];
}
function nameSprite(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.font = '34px "Lilita One", "Arial Black", sans-serif'; g.textAlign = 'center';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(text, 128, 44); g.fillStyle = '#fff'; g.fillText(text, 128, 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  s.scale.set(2.4, 0.6, 1); s.position.y = 2.35; return s;
}
function attachBody(e, tint) {
  e.char = createCharacter(e, { tint });
  e.char.g.add(nameSprite(e.name));
  e.guns = {};
  e.mats = []; e.char.g.traverse(o => { if (o.isMesh && o.material.emissive) e.mats.push(o.material); });
  // x-ray: everyone sees everyone through walls. The silhouette mesh only draws where the body is hidden
  // (depthFunc Greater), and a marker over the head is always on top.
  const meshes = []; e.char.g.traverse(o => { if (o.isMesh) meshes.push(o); });
  // order: world (0) -> silhouettes (5, only where hidden) -> the real body (6, covers them where visible)
  for (const o of meshes) { const x = new THREE.Mesh(o.geometry, XRAY_MAT); x.renderOrder = 5; x.raycast = () => {}; o.add(x); o.renderOrder = 6; }
  e.marker = new THREE.Sprite(MARKER_MAT); e.marker.renderOrder = 20;
  e.marker.scale.set(0.022, 0.022, 1); e.marker.position.y = 2.75; e.char.g.add(e.marker);
  e.char.g.traverse(o => { if (o.isSprite && o !== e.marker) { o.material.depthTest = false; o.renderOrder = 19; } });
  scene.add(e.char.g);
}
const XRAY_MAT = new THREE.MeshBasicMaterial({ color: 0xff3b55, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false });
const MARKER_MAT = new THREE.SpriteMaterial({ map: (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.beginPath(); g.moveTo(32, 60); g.lineTo(8, 22); g.lineTo(56, 22); g.closePath();
  g.fillStyle = '#ff3b55'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})(), depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true });
function showGun(e, id) {
  if (!e.guns[id]) {
    const g = tpTemplate(id).clone(true);
    if (isKnife(id)) { g.position.set(0.1, -0.25, -0.35); g.rotation.x = -0.6; } else g.position.set(0, 0, -0.12);
    e.char.aim.add(g); e.guns[id] = g;
  }
  for (const k in e.guns) e.guns[k].visible = k === id;
}
function removeBody(e) { if (e.char) scene.remove(e.char.g); if (e.rope) e.rope.dispose(); }
function animBody(e, dt) {
  const c = e.char; if (!c) return;
  c.g.visible = e.alive || c.deadT < 2.5;
  if (e.marker) e.marker.visible = e.alive;
  c.g.position.copy(e.pos); c.g.rotation.y = e.yaw;
  showGun(e, e.weapon);
  if (e.flashT > 0) e.flashT -= dt;
  const fl = Math.max(0, e.flashT) * 9;
  if (e.mats && (fl > 0 || e.wasFlash)) { for (const m of e.mats) m.emissive.setRGB(fl, fl * 0.95, fl * 0.9); e.wasFlash = fl > 0; }
  animateCharacter(c, { dt, speed: Math.hypot(e.vel.x, e.vel.z), onGround: e.onGround, vy: e.vel.y, pitch: e.pitch,
    grapple: !!e.grapple, kicking: e.kickT > 0, sliding: e.sliding > 0, alive: e.alive, weapon: isKnife(e.weapon) ? 'knife' : e.weapon });
}

// ---------------------------------------------------------------- viewmodel
const vm = {
  root: new THREE.Group(), hold: new THREE.Group(), guns: {}, knives: {}, armR: null, armL: null, launcher: null,
  flash: null, recoil: 0, recoilV: 0, swing: 0, swingDir: 1, bob: 0, swayX: 0, swayY: 0, ads: 0, equip: 1, boltT: 1, reloadT: 1, inspectT: 1,
  hookT: 0, punch: 0, sprint: 0, land: 0, landV: 0, shells: [], particles: null, emitAcc: 0, shake: 0,
};
vmScene.add(vm.root); vm.root.add(vm.hold);
// tunables (exposed on window.__hss.tune for live adjustment)
const TUNE = {
  hip: new V3(0.22, -0.205, -0.66), ads: new V3(0, -0.128, -0.26),
  gripR: new V3(0.016, -0.085, 0.012), elbowR: new V3(0.12, -0.16, 0.3), twistR: 1.2, curlR: 1.0,
  handL: new V3(-0.2, -0.175, -0.5), elbowL: new V3(-0.36, -0.38, -0.08), twistL: -2.4, curlL: 1.0,
  handLfire: new V3(-0.17, -0.18, -0.68), elbowLfire: new V3(-0.33, -0.37, -0.26),
  knifeHand: new V3(0.0, -0.03, 0.0), knifeElbow: new V3(0.14, -0.26, 0.38), twistK: 0,
  knifePos: new V3(0.2, -0.17, -0.45), knifeRot: new V3(0.55, 0.1, -0.25),
};
function vmGun(id) {
  if (!vm.guns[id]) { const g = buildSniper(id); g.visible = false; vm.hold.add(g); vm.guns[id] = g; }
  return vm.guns[id];
}
function vmKnife(id) {
  if (!vm.knives[id]) { const k = buildKnife(id); k.visible = false; vm.hold.add(k); vm.knives[id] = k; }
  return vm.knives[id];
}
function setupViewmodel() {
  vm.flash = muzzleFlash(); vmScene.add(vm.flash);
  vm.particles = new Particles(vmScene, 200);
  const cols = { sleeve: charColors.sleeve, skin: charColors.skin, cuff: new THREE.Color(charColors.sleeve).lerp(new THREE.Color(0xffffff), 0.18).getHex() };
  vm.armR = buildArm('R', cols); vm.hold.add(vm.armR);
  vm.armL = buildArm('L', cols); vm.root.add(vm.armL);
  vm.launcher = buildLauncher(beamColor()); vm.armL.add(vm.launcher);
  vm.launcher.rotation.y = Math.PI;      // on the back of the forearm, away from the curled fingers
  // kicking leg (only shown during a wall kick); origin = knee, shin along -Y, toes toward -Z
  const leg = new THREE.Group(), pants = new THREE.MeshStandardMaterial({ color: 0x34405a, roughness: 0.85 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x23272f, roughness: 0.55 }), sole = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.7 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: beamColor(), emissiveIntensity: 1.5 });
  const shin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.15), pants); shin.position.y = -0.25; leg.add(shin);
  const cuffM = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.06, 0.145), pants); cuffM.position.y = -0.48; leg.add(cuffM);
  const sh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.27), shoe); sh.position.set(0, -0.55, -0.06); leg.add(sh);
  const so = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.29), sole); so.position.set(0, -0.615, -0.06); leg.add(so);
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.015, 0.1), accent); st.position.set(0, -0.53, -0.12); leg.add(st);
  leg.visible = false; vm.root.add(leg); vm.leg = leg;
}
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), DOWN = new V3(0, -1, 0);
function placeArm(arm, hand, elbow, twist = 0) {
  tmpDir.copy(hand).sub(elbow).normalize();
  qA.setFromUnitVectors(DOWN, tmpDir); qB.setFromAxisAngle(DOWN, twist);
  arm.quaternion.copy(qA).multiply(qB);
  arm.position.copy(hand).sub(arm.userData.hand.clone().applyQuaternion(arm.quaternion));
}

// ---------------------------------------------------------------- input
const keys = {};
let rmb = false, locked = false, state = 'loading';
addEventListener('keydown', (e) => {
  if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
  if (keys[e.code]) return;
  keys[e.code] = true;
  if (state !== 'playing' || !P.alive) return;
  if (e.code === 'Space') onSpace();
  if (e.code === 'KeyV' || e.code === 'ControlLeft' || e.code === 'KeyC') trySlide();
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyF') startInspect();
  const lo = loadout();
  if (e.code === 'Digit1' && lo[0]) setWeapon(lo[0]);
  if (e.code === 'Digit2' && lo[1]) setWeapon(lo[1]);
  if (e.code === 'Digit3' && lo[2]) setWeapon(lo[2]);
  if (e.code === 'KeyQ') setWeapon(P.lastWeapon && lo.includes(P.lastWeapon) ? P.lastWeapon : lo[lo.length - 1]);
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  // holding Space keeps you on the rope, letting go releases it
  // (a quick tap keeps the hook attached until the next Space press)
  if (e.code === 'Space' && P.grapple && state === 'playing' && now() - P.grapple.fireT > 0.22) releaseGrapple(P, true);
});
addEventListener('mousedown', (e) => {
  initAudio();
  if (state !== 'playing') return;
  if (!locked) { lock(); return; }
  if (e.button === 0 && P.alive) attack();
  if (e.button === 2) rmb = true;
});
addEventListener('mouseup', (e) => { if (e.button === 2) rmb = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => {
  if (state !== 'playing' || !P.alive) return;
  const lo = loadout(); const i = lo.indexOf(P.weapon);
  setWeapon(lo[(i + (e.deltaY > 0 ? 1 : lo.length - 1)) % lo.length]);
});
let aimOnEnemy = false;
addEventListener('mousemove', (e) => {
  if (!locked || state !== 'playing') return;
  const s = 0.0022 * save.sens * (P.scoped ? 0.28 : 1) * (aimOnEnemy ? 0.62 : 1);
  P.yaw -= e.movementX * s; P.pitch = clamp(P.pitch - e.movementY * s, -1.55, 1.55);
  vm.swayX = clamp(vm.swayX - e.movementX * 0.00035, -0.04, 0.04); vm.swayY = clamp(vm.swayY + e.movementY * 0.00035, -0.04, 0.04);
});
const lock = () => { try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) {} };
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (!locked && state === 'playing') { state = 'paused'; show('pause'); }
});

// ---------------------------------------------------------------- player actions
const camFwd = () => new V3(0, 0, -1).applyEuler(new THREE.Euler(P.pitch, P.yaw, 0, 'YXZ'));
const flatFwd = (yaw) => new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
const eyePos = (e) => new V3(e.pos.x, e.pos.y + (e.sliding > 0 ? 1.0 : EYE), e.pos.z);
const busy = () => vm.reloadT < 1 || vm.boltT < 1 || vm.equip < 0.85;
function setWeapon(w) {
  if (!w || P.weapon === w) return;
  if (isSniper(P.weapon)) P.ammoOf[P.weapon] = P.ammo;
  P.lastWeapon = P.weapon; P.weapon = w;
  if (isSniper(w)) { if (P.ammoOf[w] == null) P.ammoOf[w] = SNIPERS[w].mag; P.ammo = P.ammoOf[w]; }
  P.scoped = false; P.reloadT = 0; vm.reloadT = 1; vm.boltT = 1; vm.inspectT = 1; vm.equip = 0; vm.swing = 0;
  if (isSniper(w)) vmGun(w); else vmKnife(w);
  for (const id in vm.guns) { vm.guns[id].visible = id === w; const pp = vm.guns[id].userData.parts; pp.bolt.position.copy(pp.boltHome); pp.bolt.rotation.set(0, 0, 0); pp.mag.position.copy(pp.magHome); pp.mag.visible = true; }
  for (const id in vm.knives) vm.knives[id].visible = id === w;
  sfx('equip', 0.7); refreshSlots();
}
// Space: jump on the ground; in the air it fires the grapple (double-tap from the ground = jump + hook).
// Hold Space to stay on the rope, release it to let go.
function onSpace() {
  if (P.grapple) { releaseGrapple(P, true); return; }
  if (P.onGround) { P.vel.y = 11; P.jumpT = now(); sfx('jump', 0.6); if (P.sliding > 0) { P.sliding = 0; P.vel.x *= 1.12; P.vel.z *= 1.12; } }
  else fireGrapple();
}
// slamming into a wall in the air: plant the feet and kick off it
function wallKick(e, h) {
  const n = new V3(); n.setComponent(h.axis === 'x' ? 0 : 2, h.sgn);
  const push = 7 + Math.min(10, h.speed * 0.35);
  e.vel.addScaledVector(n, push);
  e.vel.y = Math.max(e.vel.y + 3, 8.5);
  e.wallKickCd = 0.45; e.kickT = 0.4;
  if (e.grapple) releaseGrapple(e);
  const p = e.pos.clone().addScaledVector(n, -HW); p.y += 0.6;
  burst(p, 0xd8dde2, 12, 4);
  if (e === P) {
    vm.kickT = 1; vm.kickN = n.clone(); vm.shake = 0.8; vm.landV -= 0.8;
    sfx('wallkick', 1);
  } else if (e.pos.distanceTo(camera.position) < 60) sfx('wallkick', distVol(e.pos) * 0.6);
}
function trySlide() {
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (!P.onGround || P.slideCd > 0 || hs < 4) return;
  const d = new V3(P.vel.x, 0, P.vel.z).normalize();
  P.vel.x = d.x * 17; P.vel.z = d.z * 17; P.sliding = 0.75; P.slideCd = 1.0; sfx('slide', 0.8);
}
function startReload() {
  if (!isSniper(P.weapon) || vm.reloadT < 1 || P.ammo >= SNIPERS[P.weapon].mag) return;
  P.reloadT = 2.0; vm.reloadT = 0; vm.boltT = 1; P.scoped = false; vm.inspectT = 1;
}
function startInspect() { if (busy() || P.scoped) return; vm.inspectT = 0; }
function attack() { if (isKnife(P.weapon)) swingKnife(); else fireSniper(); }

// --- hit detection with generous capsules (aim assist)
const _a = new V3(), _b = new V3(), _w = new V3(), _c1 = new V3(), _c2 = new V3();
function raySeg(o, d, a, b, r) {
  const v = _b.copy(b).sub(a), c = v.lengthSq();
  const w = _w.copy(o).sub(a);
  let tc = 0;
  if (c > 1e-9) {
    const bb = d.dot(v), dd = d.dot(w), ee = v.dot(w), den = c - bb * bb;
    tc = den > 1e-9 ? (ee - bb * dd) / den : ee / c;
    tc = clamp(tc, 0, 1);
  }
  const p = _c1.copy(a).addScaledVector(v, tc);
  const s = Math.max(0, _c2.copy(p).sub(o).dot(d));
  const q = _c2.copy(o).addScaledVector(d, s);
  const dist = q.distanceTo(p);
  if (dist > r) return Infinity;
  return Math.max(0, s - Math.sqrt(r * r - dist * dist));
}
function rayEnt(o, d, e, maxT, assist) {
  const p = e.pos, sl = e.sliding > 0 ? 0.6 : 1;
  const dist = _a.copy(p).sub(o).length();
  const as = assist ? assist + Math.min(0.4, dist * 0.0032) : 0;
  const test = (y0, y1, r) => {
    const t = raySeg(o, d, new V3(p.x, p.y + y0 * sl, p.z), new V3(p.x, p.y + y1 * sl, p.z), r);
    return t < maxT ? t : Infinity;
  };
  // the head always wins when the ray touches it (the aim-assisted body capsule is fat and would
  // otherwise be hit first, which is why headshots never registered)
  const head = test(1.64, 1.74, 0.27 + as * 0.15);
  const body = test(0.62, 1.32, 0.34 + as);
  const leg = test(0.1, 0.6, 0.26 + as * 0.6);
  if (head < Infinity && head < Math.min(body, leg) + 0.8) return { t: head, part: 'head' };
  if (body === Infinity && leg === Infinity) return null;
  // an exact (un-assisted) hit decides between body and legs; otherwise the nearer fat capsule
  if (test(0.8, 1.3, 0.3) < Infinity) return { t: body, part: 'body' };
  if (test(0.1, 0.62, 0.24) < Infinity) return { t: leg, part: 'leg' };
  return body <= leg ? { t: body, part: 'body' } : { t: leg, part: 'leg' };
}
function shootRay(from, dir, far, assist = 0, worldOnly = false) {
  const wh = rayWorld(from, dir, far);
  const wd = wh ? wh.t : far;
  let best = null;
  if (!worldOnly) for (const e of allEnts()) {
    if (e === P || !e.alive) continue;
    const h = rayEnt(from, dir, e, Math.min(wd, best ? best.t : wd), assist);
    if (h && (!best || h.t < best.t)) best = { ...h, ent: e };
  }
  if (best) return { point: from.clone().addScaledVector(dir, best.t), ent: best.ent, part: best.part, dist: best.t };
  if (wh) return { point: from.clone().addScaledVector(dir, wh.t), ent: null, dist: wh.t, normal: wh.n, box: wh.box };
  return null;
}
function damageFor(w, part) {
  if (isKnife(w)) return KNIVES[w].dmg;
  const S = SNIPERS[w]; return part === 'head' ? 150 : part === 'leg' ? S.leg : S.body;
}
function fireSniper() {
  if (P.fireCd > 0 || P.reloadT > 0 || vm.equip < 0.85 || vm.boltT < 1) return;
  const W = SNIPERS[P.weapon];
  if (P.ammo <= 0) { startReload(); return; }
  P.ammo--; P.fireCd = W.cd; vm.inspectT = 1;
  const dir = camFwd();
  const aimed = P.scoped || vm.ads > 0.6;
  if (!aimed) { const sp = 0.012 + Math.min(0.03, Math.hypot(P.vel.x, P.vel.z) * 0.0016) + (P.onGround ? 0 : 0.01); dir.add(new V3(rand(-sp, sp), rand(-sp, sp), rand(-sp, sp))).normalize(); }
  const from = camera.position.clone();
  const hit = shootRay(from, dir, 600, aimed ? 0.17 : 0.3);
  const end = hit ? hit.point.clone() : from.clone().addScaledVector(dir, 600);
  const muzzle = P.scoped ? camera.localToWorld(new V3(0, -0.12, -0.5)) : vmScreenToWorld(vmGun(P.weapon).userData.parts.muzzle, 0.9);
  tracer(muzzle, end, W.tracer); sfx(P.weapon, 1);
  if (ONLINE && room) room.send('shot', { a: muzzle.toArray(), b: end.toArray(), w: P.weapon });
  if (hit) {
    impact(hit.point, W.tracer, hit.normal);
    if (hit.ent) dealDamage(hit.ent, damageFor(P.weapon, hit.part), P, P.weapon, hit.part === 'head', hit.part, hit.point, dir);
  }
  P.pitch = Math.min(1.55, P.pitch + (P.scoped ? 0.03 : 0.05));
  vm.recoilV += 11; vm.flashT = 0.05; vm.shake = 0.6; vm.fovKick = P.scoped ? 1.5 : 4;
  P.rescope = P.scoped; P.scoped = false;
  if (P.ammo > 0) vm.boltT = 0.0001; else setTimeout(() => startReload(), 350);
}
function swingKnife() {
  const K = KNIVES[P.weapon];
  if (P.knifeCd > 0 || vm.equip < 0.85) return;
  P.knifeCd = K.cd; vm.swing = 1; vm.swingDir *= -1; sfx('knife', 0.8); vm.inspectT = 1;
  const f = camFwd(), eye = camera.position;
  let best = null, bd = P.weapon === 'katana' ? 3.8 : 3.4;
  for (const e of allEnts()) {
    if (e === P || !e.alive) continue;
    const c = e.pos.clone(); c.y += 1.1;
    const d = c.distanceTo(eye); if (d > bd) continue;
    if (c.clone().sub(eye).normalize().dot(f) < 0.5) continue;
    best = e; bd = d;
  }
  if (best) { const pt = best.pos.clone(); pt.y += 1.2; dealDamage(best, K.dmg, P, P.weapon, false, 'body', pt, f); }
}

// --- grapple
const HOOK_RANGE = 140, HOOK_SPEED = 240;
let hookTarget = null, hookScanT = 0;
function findHookTarget() {
  const o = camera.position, f = camFwd();
  const h = shootRay(o, f, HOOK_RANGE, 0);
  if (h) return { ...h, assisted: false };
  // nothing under the crosshair: search a cone around it and take the closest surface to the aim
  const r = new V3().crossVectors(f, UP); if (r.lengthSq() < 1e-4) r.set(1, 0, 0); r.normalize();
  const u = new V3().crossVectors(r, f).normalize();
  for (let k = 1; k <= 6; k++) {
    const ang = k * 2.6 * Math.PI / 180, n = 6 + k * 6;
    let best = null, bestScore = 1e9;
    for (let i = 0; i < n; i++) {
      const phi = i / n * Math.PI * 2;
      const d = f.clone().multiplyScalar(Math.cos(ang)).addScaledVector(r, Math.cos(phi) * Math.sin(ang)).addScaledVector(u, Math.sin(phi) * Math.sin(ang)).normalize();
      const wh = rayWorld(o, d, HOOK_RANGE);
      if (!wh) continue;
      const score = wh.t * 0.002 - d.y * 0.4;        // prefer higher points (rooftops) and closer ones
      if (score < bestScore) { bestScore = score; best = { point: o.clone().addScaledVector(d, wh.t), ent: null, dist: wh.t, normal: wh.n, box: wh.box, assisted: true }; }
    }
    if (best) return best;
  }
  return null;
}
function fireGrapple() {
  if (P.grappleCd > 0 || P.grapple || !P.alive) return;
  const h = findHookTarget();
  vm.hookT = 1; vm.punch = 1;
  sfx('hook', 0.8);
  if (!h) { P.grappleCd = 0.4; missRope(camFwd()); sfx('hookmiss', 0.5); return; }
  const start = camera.position.clone();
  // ledge assist: if we hooked near the top of a building, remember the roof height to vault over it
  let vault = null;
  if (h.box && h.normal && h.normal.y === 0 && h.box.max.y - h.point.y < 3.2 && h.box.max.y > 2) vault = h.box.max.y;
  P.grapple = { fireT: now(), point: h.point.clone(), normal: h.normal || null, ent: h.ent || null, t: 0, shoot: 0, dist0: Math.max(1, start.distanceTo(h.point)), vault, yanked: false };
  P.sliding = 0;
  if (ONLINE && room) room.send('fx', { t: 'hook' });
}
function releaseGrapple(e, manual = false) {
  if (!e.grapple) return;
  if (manual && e.grapple.shoot >= 1) { e.vel.y = Math.max(e.vel.y + 4, 6); }
  e.grapple = null; e.grappleCd = e === P ? 0.25 : rand(1.5, 2.5);
}
let missT = 0; const missDir = new V3();
function missRope(dir) { missT = 0.36; missDir.copy(dir); }

function grapplePhysics(e, dt) {
  const g = e.grapple; if (!g) return;
  if (g.ent) { if (!g.ent.alive) { releaseGrapple(e); return; } g.point.copy(g.ent.pos); g.point.y += 1.2; }
  if (g.shoot < 1) {
    g.shoot = Math.min(1, g.shoot + dt * HOOK_SPEED / g.dist0);
    if (g.shoot >= 1) {
      if (e === P) { sfx('hookhit', 0.9); setTimeout(() => sfx('reel', 0.6), 40); burst(g.point, beamColor(), 16, 7); }
      else if (g.point.distanceTo(camera.position) < 80) sfx('hookhit', distVol(g.point) * 0.5);
    }
    return;
  }
  const to = g.point.clone().sub(eyePos(e)); const d = to.length();
  g.t += dt;
  const arrive = g.ent ? 1.8 : 2.4;
  if (d < arrive || g.t > 3.5) {
    if (g.vault != null && e.pos.y < g.vault + 0.5) { e.vaultT = 0.9; e.vel.y = Math.max(e.vel.y, Math.sqrt(2 * GRAV * (g.vault - e.pos.y + 1.6))); const h = to.setY(0).normalize(); e.vel.x = h.x * 8; e.vel.z = h.z * 8; }
    else if (!g.ent) e.vel.y = Math.max(e.vel.y, 5);
    releaseGrapple(e); return;
  }
  to.divideScalar(d);
  if (!g.yanked) { g.yanked = true; e.vel.multiplyScalar(0.55).addScaledVector(to, 16); }
  // strong, direct pull: accelerate along the rope, cancel sideways drift, partially cancel gravity
  e.vel.addScaledVector(to, (g.ent ? 105 : 92) * dt);
  const along = e.vel.dot(to);
  const perp = e.vel.clone().addScaledVector(to, -along);
  e.vel.addScaledVector(perp, -Math.min(1, 3 * dt));
  e.vel.y += GRAV * 0.6 * dt;
  if (g.vault != null && d < 8) e.vel.y += 30 * dt;
  const sp = e.vel.length(), max = 58; if (sp > max) e.vel.multiplyScalar(max / sp);
}

// ---------------------------------------------------------------- damage / kills
function dealDamage(target, dmg, attacker, weapon, head, part, point, dir) {
  if (!target.alive) return;
  if (attacker === P) {
    hitMarker(head); target.flashT = 0.12;
    if (point) dmgNumber(point, Math.min(dmg, Math.ceil(target.hp)), head);
  }
  if (ONLINE) {
    if (attacker === P && room) room.send('hit', { t: target.rid, w: weapon, part: part || (head ? 'head' : 'body') });
    return;
  }
  if (target.inv > 0) return;
  target.hp -= dmg; target.regenT = 4;
  target.lastHitBy = attacker; target.lastHitTime = now();
  if (target === P) onHurt(attacker);
  if (target.hp <= 0) {
    if (dir && target !== P) { target.vel.addScaledVector(dir, 9); target.vel.y += 5; }
    killEnt(target, attacker, weapon, head);
  }
}
let hurtDir = null;
function onHurt(attacker) {
  $('dmg').style.opacity = 1; setTimeout(() => $('dmg').style.opacity = 0, 180); sfx('hurt', 0.8); vm.shake = 1;
  if (attacker && attacker.pos) hurtDir = { p: attacker.pos.clone(), t: 1.6 };
}
const WICON = { frost: '❄️', magma: '🔥', volt: '⚡', toxic: '☣️', galaxy: '🌌', knife: '🔪', karambit: '🔪', crystal: '🔪', cleaver: '🪓', katana: '🗡️' };
function feed(html, mine = false) {
  const d = document.createElement('div'); d.innerHTML = html; if (mine) d.className = 'me';
  $('feed').prepend(d); setTimeout(() => d.remove(), 6000);
  while ($('feed').children.length > 6) $('feed').lastChild.remove();
}
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let session = { kills: 0, heads: 0, coins: 0 };
function announceKill(killerName, victimName, weapon, head, killerIsMe, victimIsMe, selfKill = killerName === victimName) {
  const kn = killerName && !selfKill ? `<b>${esc(killerName)}</b> ` : '';
  feed(`${kn}${WICON[weapon] || '💥'}${head ? ' 💀' : ''} ${esc(victimName)}`, killerIsMe || victimIsMe);
  if (killerIsMe && !victimIsMe) {
    const c = head ? 15 : 10; session.kills++; if (head) session.heads++;
    save.tk = (save.tk || 0) + 1; if (head) save.th = (save.th || 0) + 1;
    session.coins += c; save.coins += c; persist(); refreshCoins();
    P.streak++; const t = now(); P.multi = t - P.multiT < 4.5 ? P.multi + 1 : 1; P.multiT = t;
    killBanner(victimName, head, c);
  }
  if (victimIsMe) {
    P.streak = 0; P.multi = 0;
    centerMsg(killerName && !killerIsMe && !selfKill ? `${esc(killerName)} seni indirdi!<small>Yeniden doğuyorsun…</small>` : `Elendin!<small>Yeniden doğuyorsun…</small>`, 3);
  }
}
function killEnt(victim, killer, weapon, head) {
  victim.alive = false; victim.deaths++; victim.respawnT = 3; releaseGrapple(victim); victim.hp = 0;
  if (killer && killer !== victim) { killer.kills++; if (head) killer.heads++; }
  const c = victim.pos.clone(); c.y += 1.1;
  deathBurst(c, weaponInfo(weapon) ? weaponInfo(weapon).color : 0xffffff);
  announceKill(killer?.name, victim.name, weapon, head, killer === P, victim === P);
  if (victim === P) P.scoped = false;
  if (killer && killer.kills >= KILL_LIMIT) endMatch();
}
function spawnEnt(e, idx) {
  const sp = SPAWNS[idx ?? Math.floor(Math.random() * SPAWNS.length)];
  e.pos.set(sp.x + rand(-1.5, 1.5), sp.y + 0.3, sp.z + rand(-1.5, 1.5)); e.vel.set(0, 0, 0);
  e.hp = 100; e.alive = true; e.inv = 1.5; e.grapple = null; e.sliding = 0; e.lastHitBy = null;
  e.yaw = Math.atan2(sp.x, sp.z);
  if (e.char) { e.char.deadT = 0; }
  if (e === P) {
    P.ammoOf = {}; for (const id of SNIPER_IDS) P.ammoOf[id] = SNIPERS[id].mag;
    P.ammo = isSniper(P.weapon) ? P.ammoOf[P.weapon] : 0;
    P.reloadT = 0; P.pitch = 0; P.scoped = false; vm.equip = 0; vm.reloadT = 1; vm.boltT = 1;
  }
}

// ---------------------------------------------------------------- effects
const fx = [];
const worldParticles = new Particles(scene, 400);
function tracer(a, b, color) {
  const m = new THREE.Mesh(BEAM_GEO, beamMaterial(color)); m.frustumCulled = false;
  setBeam(m, a, b, 0.06); scene.add(m); fx.push({ m, life: 0.35, max: 0.35 });
}
function burst(p, color, n = 14, speed = 6) {
  for (let i = 0; i < n; i++) worldParticles.spawn({ pos: p, vel: new V3(rand(-1, 1), rand(-0.5, 1.2), rand(-1, 1)).multiplyScalar(speed), life: rand(0.25, 0.5), size: rand(0.15, 0.35), size1: 0.02, color, gravity: 12 });
}
function impact(p, color, normal) {
  burst(p, color, 12, 5);
  for (let i = 0; i < 6; i++) worldParticles.spawn({ pos: p, tex: 'spark', vel: (normal ? normal.clone().multiplyScalar(4) : new V3()).add(new V3(rand(-4, 4), rand(-1, 5), rand(-4, 4))), life: rand(0.2, 0.4), size: 0.3, size1: 0.05, color: 0xffffff, gravity: 18 });
  worldParticles.spawn({ pos: p, vel: new V3(0, 0.6, 0), life: 0.9, size: 0.4, size1: 1.6, color: 0x9aa3ab, additive: false, opacity: 0.5 });
}
function deathBurst(p, color) {
  for (let i = 0; i < 26; i++) worldParticles.spawn({ pos: p, vel: new V3(rand(-1, 1), rand(-0.3, 1.5), rand(-1, 1)).normalize().multiplyScalar(rand(3, 9)), life: rand(0.5, 1), size: rand(0.25, 0.5), size1: 0.02, color, gravity: 6, drag: 1.5 });
  for (let i = 0; i < 8; i++) worldParticles.spawn({ pos: p, tex: 'spark', vel: new V3(rand(-6, 6), rand(2, 8), rand(-6, 6)), life: rand(0.4, 0.7), size: 0.6, size1: 0.1, color: 0xffffff, gravity: 10 });
  worldParticles.spawn({ pos: p, vel: new V3(0, 2.5, 0), life: 1.1, size: 1.2, size1: 3.5, color, opacity: 0.6 });
}
function updateFx(dt, t) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt;
    f.m.material.uniforms.opacity.value = Math.max(0, f.life / f.max);
    f.m.material.uniforms.time.value = t;
    if (f.life <= 0) { scene.remove(f.m); f.m.material.dispose(); fx.splice(i, 1); }
  }
  worldParticles.update(dt);
}
// viewmodel point -> the world point that appears at the same spot on screen, `depth` metres from the eye
const _ndc = new V3();
function vmScreenToWorld(obj, depth = 0.6) {
  obj.getWorldPosition(_ndc); _ndc.project(vmCam);
  const p = _ndc.clone().unproject(camera);
  return camera.position.clone().add(p.sub(camera.position).normalize().multiplyScalar(depth));
}
let hitmT = 0;
function hitMarker(head) {
  const h = $('hitm'); h.classList.toggle('head', !!head);
  h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop');
  hitmT = 0.35; sfx(head ? 'head' : 'hit', 0.9);
}
const dmgNums = [];
function dmgNumber(p, v, head) {
  const d = document.createElement('div'); d.className = 'dnum' + (head ? ' head' : '');
  d.textContent = head ? `💀 ${v}` : v; $('dnums').appendChild(d);
  dmgNums.push({ d, p: p.clone(), t: 0, vx: rand(-30, 30) });
}
function updateDmgNums(dt) {
  for (let i = dmgNums.length - 1; i >= 0; i--) {
    const n = dmgNums[i]; n.t += dt;
    if (n.t > 0.9) { n.d.remove(); dmgNums.splice(i, 1); continue; }
    const s = n.p.clone().project(camera);
    if (s.z > 1) { n.d.style.opacity = 0; continue; }
    const x = (s.x * 0.5 + 0.5) * innerWidth + n.vx * n.t, y = (-s.y * 0.5 + 0.5) * innerHeight - n.t * 70;
    const sc = n.t < 0.1 ? 0.6 + n.t * 8 : 1.4 - Math.min(0.4, (n.t - 0.1) * 1.5);
    n.d.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%) scale(${sc})`;
    n.d.style.opacity = n.t > 0.6 ? 1 - (n.t - 0.6) / 0.3 : 1;
  }
}
function killBanner(name, head, coins) {
  const kb = $('killban');
  const multi = ['', '', 'ÇİFT LEŞ!', 'ÜÇLÜ LEŞ!', 'DÖRTLÜ LEŞ!'][P.multi] || (P.multi >= 5 ? 'DURDURULAMAZ!' : '');
  const streak = P.streak >= 3 ? `${P.streak} SERİ` : '';
  kb.innerHTML = `<div class="kicon ${head ? 'head' : ''}">${head ? '💀' : '✖'}</div>
    <div class="ktxt"><div class="kt1">${head ? 'KAFADAN VURUŞ' : 'ELENDİ'}</div><div class="kt2">${esc(name)}</div>
    ${multi || streak ? `<div class="kt3">${[multi, streak].filter(Boolean).join(' · ')}</div>` : ''}</div>
    <div class="kcoin">+${coins} 🪙</div>`;
  kb.classList.remove('show'); void kb.offsetWidth; kb.classList.add('show');
  if (!playKillSample()) sfx('kill', 1); else sfx('kill', 0.35);
  if (multi || P.streak >= 3) setTimeout(() => sfx('streak', 0.8), 200); setTimeout(() => sfx('coin', 0.6), 350);
}
let centerT = 0;
function centerMsg(html, t) { $('center').innerHTML = html; centerT = t; }

// ---------------------------------------------------------------- player update
function updatePlayer(dt) {
  P.fireCd -= dt; P.knifeCd -= dt; P.grappleCd -= dt; P.slideCd -= dt;
  if (P.inv > 0) P.inv -= dt;
  if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0 && isSniper(P.weapon)) { P.ammo = SNIPERS[P.weapon].mag; P.ammoOf[P.weapon] = P.ammo; } }
  if (!P.alive) return;
  P.scoped = rmb && isSniper(P.weapon) && P.reloadT <= 0 && vm.boltT >= 1 && vm.equip >= 0.85 && vm.ads > 0.8;

  const f = flatFwd(P.yaw), r = new V3(-f.z, 0, f.x);
  const wish = new V3();
  if (keys.KeyW) wish.add(f); if (keys.KeyS) wish.sub(f);
  if (keys.KeyD) wish.add(r); if (keys.KeyA) wish.sub(r);
  if (wish.lengthSq() > 0) wish.normalize();
  const speed = isKnife(P.weapon) ? 11.5 : rmb ? 5.5 : 9;
  if (P.sliding > 0) {
    P.sliding -= dt;
    P.vel.x *= 1 - 1.4 * dt; P.vel.z *= 1 - 1.4 * dt;
    if (!P.onGround && P.sliding < 0.5) P.sliding = 0;
  } else if (P.onGround) {
    const k = Math.min(1, 14 * dt);
    P.vel.x += (wish.x * speed - P.vel.x) * k; P.vel.z += (wish.z * speed - P.vel.z) * k;
  } else {
    const hs = Math.hypot(P.vel.x, P.vel.z);
    P.vel.x += wish.x * 20 * dt; P.vel.z += wish.z * 20 * dt;
    const hs2 = Math.hypot(P.vel.x, P.vel.z), cap = Math.max(hs, speed);
    if (hs2 > cap) { P.vel.x *= cap / hs2; P.vel.z *= cap / hs2; }
    P.vel.x *= 1 - 0.12 * dt; P.vel.z *= 1 - 0.12 * dt;
  }
  P.vel.y -= GRAV * dt;
  grapplePhysics(P, dt);
  const vyBefore = P.vel.y, wasG = P.onGround;
  collide(P, dt);
  P.wallKickCd -= dt;
  P.vaultT -= dt; P.kickT -= dt;
  if (P.wallHit && !P.onGround && P.wallHit.tall && P.wallHit.speed > 5 && !(P.wallKickCd > 0) && !(P.vaultT > 0) && P.vel.y < 7) wallKick(P, P.wallHit);
  if (P.onGround && !wasG && vyBefore < -8) { vm.landV -= Math.min(1.5, -vyBefore / 14); sfx('land', Math.min(1, -vyBefore / 25)); }
  if (!ONLINE && P.hp < 100) { P.regenT -= dt; if (P.regenT <= 0) P.hp = Math.min(100, P.hp + 20 * dt); }
  if (P.pos.y < -20) spawnEnt(P);         // safety net
}

// ---------------------------------------------------------------- bots (offline)
function makeBots(n) {
  for (const b of bots) removeBody(b);
  bots = [];
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  for (let i = 0; i < n; i++) {
    const b = new Ent(names[i % names.length], { bot: true });
    b.gun = SNIPER_IDS[Math.floor(Math.random() * SNIPER_IDS.length)];
    b.knife = KNIFE_IDS[Math.floor(Math.random() * KNIFE_IDS.length)];
    b.weapon = b.gun;
    attachBody(b, BOT_COLORS[i % BOT_COLORS.length]);
    { const bm = BEAMS[(i % (BEAMS.length - 1)) + 1]; b.rope = new Rope(bm.color, 5, bm.fx || 0); }
    b.think = 0; b.aim = 0; b.shootCd = rand(1, 3); b.travelT = rand(2, 6); b.goal = null; b.strafe = rand(0, 6); b.stuckT = 0;
    b.reaction = rand(0.9, 1.7) / save.diff;
    bots.push(b); spawnEnt(b);
  }
}
function platUnder(e) {
  for (const b of walkables) if (b.max.y > 1 && e.pos.x > b.min.x && e.pos.x < b.max.x && e.pos.z > b.min.z && e.pos.z < b.max.z && Math.abs(e.pos.y - b.max.y) < 0.3) return b;
  return null;
}
const roofs = walkables.filter(w => w.max.y > 5 && w.max.y < 70 && (w.max.x - w.min.x) > 6 && (w.max.z - w.min.z) > 6 && Math.abs(w.min.x + w.max.x) / 2 < BOUND - 5 && Math.abs(w.min.z + w.max.z) / 2 < BOUND - 5);
const roofPoint = (w) => new V3(rand(w.min.x + 2, w.max.x - 2), w.max.y, rand(w.min.z + 2, w.max.z - 2));
function pickStreetGoal(b) {
  const near = CITYDATA.streetPts.filter(p => p.distanceTo(b.pos) < 34 && p.distanceTo(b.pos) > 6);
  return (near.length ? near[Math.floor(Math.random() * near.length)] : CITYDATA.streetPts[Math.floor(Math.random() * CITYDATA.streetPts.length)]).clone();
}
function botGrappleTo(b, roof) {
  const p = new V3(clamp(b.pos.x, roof.min.x + 1.5, roof.max.x - 1.5), roof.max.y + 2.5, clamp(b.pos.z, roof.min.z + 1.5, roof.max.z - 1.5));
  b.grapple = { point: p, ent: null, t: 0, shoot: 0, dist0: Math.max(1, p.distanceTo(eyePos(b))), vault: null, yanked: false }; b.goal = null; b.vel.y = Math.max(b.vel.y, 6);
  if (p.distanceTo(camera.position) < 70) sfx('hook', distVol(b.pos) * 0.5);
}
function updateBot(b, dt) {
  if (!b.alive) { b.respawnT -= dt; b.vel.y -= GRAV * dt; b.vel.x *= 1 - 2 * dt; b.vel.z *= 1 - 2 * dt; collide(b, dt); if (b.respawnT <= 0 && state === 'playing') spawnEnt(b); return; }
  b.shootCd -= dt; b.grappleCd -= dt; b.travelT -= dt;
  if (b.inv > 0) b.inv -= dt;
  const eye = eyePos(b);
  b.think -= dt;
  if (b.think <= 0) {
    b.think = rand(0.25, 0.4);
    let best = null, bd = 150;
    for (const e of allEnts()) {
      if (e === b || !e.alive) continue;
      const d = e.pos.distanceTo(b.pos);
      if (d < bd && losClear(eye, eyePos(e))) { best = e; bd = d; }
    }
    if (best !== b.target) { b.target = best; b.aim = 0; }
  }
  const plat = b.onGround ? platUnder(b) : null;
  if (b.onGround && (!b.goal || b.goal.distanceTo(b.pos) < 1.5)) b.goal = plat ? roofPoint(plat) : pickStreetGoal(b);

  if (b.onGround && !b.grapple && b.grappleCd <= 0 && (b.travelT <= 0 || b.stuckT > 1.2)) {
    b.travelT = rand(5, 11); b.stuckT = 0;
    const opts = roofs.filter(w => w !== plat && Math.hypot((w.min.x + w.max.x) / 2 - b.pos.x, (w.min.z + w.max.z) / 2 - b.pos.z) < 75);
    const pick = opts[Math.floor(Math.random() * opts.length)];
    if (pick) {
      const tp = new V3((pick.min.x + pick.max.x) / 2, pick.max.y + 2.5, (pick.min.z + pick.max.z) / 2);
      if (losClear(eye, tp)) botGrappleTo(b, pick); else if (plat) { b.goal = pickStreetGoal(b); }
    }
  }
  const want = new V3();
  if (b.goal && !b.grapple) { want.copy(b.goal).sub(b.pos).setY(0); if (want.lengthSq() > 0.5) want.normalize(); else want.set(0, 0, 0); }
  if (b.target && b.onGround) {
    b.strafe += dt;
    const side = flatFwd(b.yaw); want.addScaledVector(new V3(-side.z, 0, side.x), Math.sin(b.strafe * 1.3) * 0.7);
  }
  const spd = b.target ? 5.5 : 8;
  if (b.onGround) {
    const k = Math.min(1, 10 * dt);
    b.vel.x += (want.x * spd - b.vel.x) * k; b.vel.z += (want.z * spd - b.vel.z) * k;
    if (want.lengthSq() > 0.1 && Math.hypot(b.vel.x, b.vel.z) < 1.2) { b.stuckT += dt; if (Math.random() < 0.08) b.vel.y = 11; } else b.stuckT = Math.max(0, b.stuckT - dt);
    if (b.stuckT > 2.5) { b.goal = pickStreetGoal(b); b.stuckT = 0; }
  } else { b.vel.x *= 1 - 0.2 * dt; b.vel.z *= 1 - 0.2 * dt; }
  b.vel.y -= GRAV * dt;
  grapplePhysics(b, dt);
  collide(b, dt);

  if (b.target && b.target.alive) {
    const t = b.target, te = eyePos(t);
    const dx = te.x - eye.x, dz = te.z - eye.z;
    let dy = Math.atan2(-dx, -dz) - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    b.yaw += dy * Math.min(1, 8 * dt);
    b.pitch = Math.atan2(te.y - eye.y, Math.hypot(dx, dz));
    b.aim += dt;
    const dist = te.distanceTo(eye);
    b.weapon = dist < 6 ? b.knife : b.gun;
    if (dist < 3 && b.shootCd <= 0) {
      b.shootCd = 0.7 / save.diff;
      if (Math.random() < 0.55 * save.diff) dealDamage(t, KNIVES[b.knife].dmg, b, b.knife, false);
      if (b.pos.distanceTo(camera.position) < 40) sfx('knife', distVol(b.pos));
    } else if (b.aim > b.reaction && b.shootCd <= 0 && Math.abs(dy) < 0.3) {
      const W = SNIPERS[b.gun];
      b.shootCd = rand(1.4, 2.4) / Math.sqrt(save.diff) * (W.cd / 1.15);
      b.aim = b.reaction * 0.35;
      let p = 0.6 - dist / 260 - t.vel.length() * 0.012;
      if (b.grapple) p -= 0.15; if (!b.onGround) p -= 0.08; if (t === P && P.grapple) p -= 0.1;
      p = clamp(p * save.diff, 0.06, 0.85);
      const hit = Math.random() < p, head = hit && Math.random() < 0.16 * save.diff;
      const muzzle = eye.clone().addScaledVector(flatFwd(b.yaw), 1.1); muzzle.y -= 0.25;
      const aimPt = te.clone(); aimPt.y -= head ? 0 : 0.5;
      if (!hit) aimPt.add(new V3(rand(-2, 2), rand(-1.5, 1.5), rand(-2, 2))).sub(muzzle).normalize().multiplyScalar(dist + 30).add(muzzle);
      tracer(muzzle, aimPt, W.tracer);
      sfx(b.gun, distVol(b.pos) * 0.8);
      if (hit) dealDamage(t, head ? 150 : W.body, b, b.gun, head);
    }
  } else {
    b.aim = 0; b.weapon = b.gun; b.pitch = 0;
    if (b.goal) { const w = b.goal.clone().sub(b.pos); if (w.lengthSq() > 1) { let dy = Math.atan2(-w.x, -w.z) - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * Math.min(1, 5 * dt); } }
  }
  if (b.hp < 100) { b.regenT -= dt; if (b.regenT <= 0) b.hp = Math.min(100, b.hp + 20 * dt); }
  if (b.pos.y < -20) spawnEnt(b);
}

// ---------------------------------------------------------------- online (Colyseus)
let room = null, myId = null, netSendT = 0, serverTime = 300, lastSnapHp = 100;
let KILL_LIMIT = 20, MATCH_TIME = 300, matchT = 300, matchOver = false;
async function connectOnline() {
  const ns = $('netstat'); ns.textContent = 'Sunucuya bağlanılıyor…';
  try {
    const client = new Colyseus.Client(location.origin);
    room = await client.joinOrCreate('arena', { name: save.name || 'Oyuncu', skin: save.beam });
  } catch (err) {
    console.error(err); ns.textContent = 'Bağlanılamadı: ' + (err.message || err); room = null; return false;
  }
  ns.textContent = '';
  ONLINE = true;
  room.onMessage('welcome', (m) => { myId = m.id; KILL_LIMIT = m.killLimit; spawnEnt(P, m.spawn); });
  room.onMessage('snap', onSnap);
  room.onMessage('shot', (m) => {
    const a = new V3().fromArray(m.a), b = new V3().fromArray(m.b), W = SNIPERS[m.w] || SNIPERS.frost;
    tracer(a, b, W.tracer); impact(b, W.tracer); sfx(W.id, distVol(a) * 0.85);
  });
  room.onMessage('fx', (m) => { const r = remotes.get(m.id); if (r && m.t === 'hook') sfx('hook', distVol(r.pos) * 0.5); });
  room.onMessage('hitok', () => {});
  room.onMessage('kill', (m) => {
    const victimIsMe = m.v === myId, killerIsMe = m.k === myId;
    if (victimIsMe) { P.alive = false; P.deaths++; releaseGrapple(P); P.scoped = false; }
    const r = remotes.get(m.v); if (r) { r.alive = false; r.grapple = null; const c = r.pos.clone(); c.y += 1.1; deathBurst(c, weaponInfo(m.w) ? weaponInfo(m.w).color : 0xffffff); }
    announceKill(m.kn, m.vn, m.w, m.h, killerIsMe, victimIsMe, !m.k || m.k === m.v);
  });
  room.onMessage('spawn', (m) => spawnEnt(P, m.i));
  room.onMessage('feed', (m) => feed(esc(m.msg)));
  room.onMessage('end', (m) => showEnd(m.board, true));
  room.onMessage('restart', () => { if (state === 'ended') { show(null); state = 'playing'; lock(); } centerMsg('Yeni maç başladı!', 2); session = { kills: 0, heads: 0, coins: 0 }; });
  room.onLeave(() => { if (ONLINE) { ONLINE = false; room = null; quitToMenu(); $('netstat').textContent = 'Sunucu bağlantısı koptu.'; } });
  return true;
}
function onSnap(m) {
  serverTime = m.t;
  const seen = new Set();
  for (const s of m.p) {
    if (s.id === myId) {
      if (s.hp < lastSnapHp - 1 && P.alive) onHurt(null);
      lastSnapHp = s.hp; P.hp = s.hp; P.kills = s.kl; P.deaths = s.d;
      continue;
    }
    seen.add(s.id);
    let r = remotes.get(s.id);
    if (!r) {
      r = new Ent(s.n, { rid: s.id }); r.target = new V3(s.x, s.y, s.z); r.pos.copy(r.target);
      attachBody(r, BOT_COLORS[remotes.size % BOT_COLORS.length]);
      r.rope = new Rope(beamColor(s.s), 5, beamFx(s.s)); r.onGround = true;
      remotes.set(s.id, r);
    }
    const prev = r.target.clone();
    r.target.set(s.x, s.y, s.z);
    r.vel.copy(r.target).sub(prev).multiplyScalar(20);
    if (!r.alive && s.a) { r.pos.copy(r.target); r.char.deadT = 0; }
    r.alive = s.a; r.hp = s.hp; r.kills = s.kl; r.deaths = s.d;
    r.tyaw = s.yaw; r.pitch = s.pi; r.weapon = weaponInfo(s.w) ? s.w : 'frost'; r.onGround = Math.abs(r.vel.y) < 0.5;
    r.sliding = s.sl ? 0.2 : 0; r.kickT = s.k ? 0.15 : 0;
    if (s.g && r.alive) {
      const pt = new V3().fromArray(s.g);
      if (!r.grapple || r.grapple.point.distanceTo(pt) > 0.5) r.grapple = { point: pt, shoot: 0, dist0: Math.max(1, pt.distanceTo(r.target)) };
    } else r.grapple = null;
  }
  for (const [id, r] of remotes) if (!seen.has(id)) { removeBody(r); remotes.delete(id); }
}
function updateRemotes(dt) {
  const k = 1 - Math.exp(-14 * dt);
  for (const r of remotes.values()) {
    r.pos.lerp(r.target, k);
    let dy = (r.tyaw || 0) - r.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.yaw += dy * k;
    if (r.grapple && r.grapple.shoot < 1) r.grapple.shoot = Math.min(1, r.grapple.shoot + dt * HOOK_SPEED / r.grapple.dist0);
  }
}
function netSend(dt) {
  if (!room || !P.alive) return;
  netSendT -= dt; if (netSendT > 0) return; netSendT = 0.05;
  room.send('st', {
    x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, w: P.weapon,
    g: P.grapple ? P.grapple.point.toArray() : null, k: P.kickT > 0, sc: P.scoped, sl: P.sliding > 0,
  });
}

// ---------------------------------------------------------------- screens / flow
const SCREENS = ['menu', 'shop', 'settings', 'help', 'pause', 'end'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
function refreshCoins() {
  for (const id of ['coins', 'coins2', 'coins3']) if ($(id)) $(id).textContent = save.coins.toLocaleString('tr-TR');
  if ($('st-kills')) { $('st-kills').textContent = (save.tk || 0).toLocaleString('tr-TR'); $('st-heads').textContent = (save.th || 0).toLocaleString('tr-TR'); }
}
let ICONS = {};
function icon(id, w = 220, h = 80) {
  const k = id + w;
  if (!ICONS[k]) ICONS[k] = renderIcon(renderer, isKnife(id) ? buildKnife(id) : buildSniper(id), w, h);
  return ICONS[k];
}
let shopTab = 'snipers';
function statBar(label, v) { return `<div class="stat"><span>${label}</span><i><b style="width:${Math.round(clamp(v, 0.05, 1) * 100)}%"></b></i></div>`; }
function renderShop() {
  refreshCoins();
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === shopTab));
  const box = $('skins'); box.innerHTML = '';
  const RAR = [[0, 'common', 'SIRADAN'], [1, 'rare', 'NADİR'], [450, 'epic', 'EPİK'], [800, 'legend', 'EFSANEVİ']];
  const card = (html, cls = '', price = 0) => {
    const r = RAR.filter(x => price >= x[0]).pop();
    const d = document.createElement('div'); d.className = 'skin r-' + r[1] + ' ' + cls; d.innerHTML = `<i class="rar">${r[2]}</i>` + html; box.appendChild(d); return d;
  };
  const btn = (d, label, on, dis = false, cls = '') => { const b = document.createElement('button'); b.textContent = label; b.disabled = dis; b.className = cls; b.onclick = on; d.querySelector('.acts').appendChild(b); return b; };
  if (shopTab === 'snipers') {
    for (const id of SNIPER_IDS) {
      const S = SNIPERS[id], owned = save.guns.includes(id), slot = save.lo.a === id ? 1 : save.lo.b === id ? 2 : 0;
      const hex = '#' + S.color.toString(16).padStart(6, '0');
      const d = card(`<img src="${icon(id)}"><b style="color:${hex}">${S.name}</b><small>${S.desc}</small>
        ${statBar('Hasar', S.body / 100)}${statBar('Hız', (1.4 - S.cd) / 0.8)}${statBar('Şarjör', S.mag / 8)}
        <div class="price">${owned ? (slot ? `${slot}. SLOTTA` : 'SAHİPSİN') : '🪙 ' + S.price}</div><div class="acts"></div>`, slot ? 'eq' : '', S.price);
      if (!owned) btn(d, 'Satın al', () => { if (save.coins < S.price) return; save.coins -= S.price; save.guns.push(id); if (!save.lo.b) save.lo.b = id; persist(); sfx('buy', 1); renderShop(); }, save.coins < S.price, 'buy');
      else {
        btn(d, '1. Slot', () => { if (save.lo.b === id) save.lo.b = save.lo.a; save.lo.a = id; persist(); renderShop(); }, slot === 1);
        btn(d, '2. Slot', () => { if (save.lo.a === id) { if (!save.lo.b) return; save.lo.a = save.lo.b; } save.lo.b = id; persist(); renderShop(); }, slot === 2);
      }
    }
  } else if (shopTab === 'knives') {
    for (const id of KNIFE_IDS) {
      const K = KNIVES[id], owned = save.knives.includes(id), eq = save.lo.k === id;
      const hex = '#' + K.color.toString(16).padStart(6, '0');
      const d = card(`<img src="${icon(id, 200, 80)}"><b style="color:${hex}">${K.name}</b><small>Yakın dövüş</small>
        ${statBar('Hasar', K.dmg / 80)}${statBar('Hız', (0.7 - K.cd) / 0.4)}
        <div class="price">${owned ? (eq ? 'KUŞANILDI' : 'SAHİPSİN') : '🪙 ' + K.price}</div><div class="acts"></div>`, eq ? 'eq' : '', K.price);
      if (!owned) btn(d, 'Satın al', () => { if (save.coins < K.price) return; save.coins -= K.price; save.knives.push(id); save.lo.k = id; persist(); sfx('buy', 1); renderShop(); }, save.coins < K.price, 'buy');
      else btn(d, eq ? 'Kuşanıldı' : 'Kuşan', () => { save.lo.k = id; persist(); renderShop(); }, eq);
    }
  } else {
    BEAMS.forEach((s, i) => {
      const owned = save.owned.includes(i), eq = save.beam === i;
      const hex = '#' + s.color.toString(16).padStart(6, '0');
      const d = card(`<div class="beam fx${s.fx || 0}" style="--c:${hex}"></div><b>${s.name}</b><div class="price">${owned ? (eq ? 'KUŞANILDI' : 'SAHİPSİN') : '🪙 ' + s.price}</div><div class="acts"></div>`, eq ? 'eq' : '', s.price);
      btn(d, eq ? 'Kuşanıldı' : owned ? 'Kuşan' : 'Satın al', () => {
        if (!owned) { if (save.coins < s.price) return; save.coins -= s.price; save.owned.push(i); sfx('buy', 1); }
        save.beam = i; persist(); applyBeam(); renderShop();
      }, eq || (!owned && save.coins < s.price), owned ? '' : 'buy');
    });
  }
}
function applyBeam() {
  const c = beamColor();
  if (P.rope) P.rope.setColor(c, beamFx());
  if (vm.launcher) {
    vm.launcher.userData.core.emissive.set(c); vm.launcher.userData.tipGlow.material.color.set(c);
    vm.launcher.userData.hook.userData.glow.emissive.set(c);
  }
  document.documentElement.style.setProperty('--beam', '#' + c.toString(16).padStart(6, '0'));
}
document.querySelectorAll('.tab').forEach(t => t.onclick = () => { shopTab = t.dataset.tab; renderShop(); });
function bindSettings() {
  const bind = (id, key, fmt = (v) => v, cb) => {
    const el = $(id); el.value = save[key];
    const upd = () => { save[key] = Number(el.value); if ($(id + '-v')) $(id + '-v').textContent = fmt(save[key]); persist(); if (cb) cb(); };
    el.oninput = upd; upd();
  };
  bind('s-sens', 'sens', (v) => v.toFixed(2));
  bind('s-bots', 'bots');
  bind('s-diff', 'diff');
  bind('s-vol', 'vol', (v) => Math.round(v * 100) + '%');
  bind('s-music', 'music', (v) => Math.round(v * 100) + '%', () => { if (music) music.setVolume(save.music); });
  bind('s-fov', 'fov');
}
function resetHud() {
  $('hud').classList.remove('hidden'); $('feed').innerHTML = ''; $('center').innerHTML = '';
  session = { kills: 0, heads: 0, coins: 0 }; P.streak = 0; P.multi = 0; refreshSlots(); refreshCoins();
}
// quick fade-from-black between menu and match
function curtain() {
  const el = $('fade'); el.style.transition = 'none'; el.classList.add('on'); void el.offsetWidth; el.style.transition = '';
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('on')));
}
function enterMatch() {
  curtain(); resetHud(); show(null); state = 'playing'; P.weapon = null; setWeapon(save.lo.a); lock();
  if (music) music.play('game');
}
function startOffline() {
  ONLINE = false; matchOver = false; matchT = MATCH_TIME = 300; KILL_LIMIT = 20;
  for (const r of remotes.values()) removeBody(r); remotes.clear();
  makeBots(save.bots);
  P.kills = P.deaths = P.heads = 0; P.name = save.name || 'Sen';
  spawnEnt(P); enterMatch();
  centerMsg(`İLK ${KILL_LIMIT} LEŞE ULAŞAN KAZANIR!<small>Havada SPACE: Kanca · V: Kayma · Sağ tık: Dürbün</small>`, 3.5);
}
async function startOnline() {
  $('btn-online').disabled = true;
  const ok = await connectOnline();
  $('btn-online').disabled = false;
  if (!ok) return;
  for (const b of bots) removeBody(b); bots = [];
  P.kills = P.deaths = 0; lastSnapHp = 100;
  spawnEnt(P); enterMatch();
  centerMsg('ONLINE ARENADASIN!<small>Zıpla, havada SPACE ile kancanı at, çatılara çık</small>', 3);
}
function quitToMenu() {
  if (room) { const r = room; room = null; ONLINE = false; r.leave(); }
  for (const r of remotes.values()) removeBody(r); remotes.clear();
  for (const b of bots) removeBody(b); bots = [];
  P.grapple = null; P.rope.hide();
  curtain(); menuIntroT = 0.35;
  state = 'menu'; $('hud').classList.add('hidden'); refreshCoins(); show('menu');
  if (music) music.play('menu');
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
  return allEnts().map(e => ({ name: e === P ? (save.name || 'Sen') : e.name, kills: e.kills, deaths: e.deaths, me: e === P })).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
}
function endMatch() { if (matchOver) return; matchOver = true; showEnd(currentBoard(), false); }
function showEnd(board, online) {
  state = 'ended';
  if (online) board = board.map(b => ({ ...b, me: b.id === myId }));
  const winner = board[0], iWon = winner && winner.me;
  const bonus = (iWon ? 50 : 0) + 5; save.coins += bonus; persist();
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
addEventListener('pointerdown', () => { initAudio(); if (music && !music.track && (state === 'menu' || state === 'loading')) music.play('menu'); });

// ---------------------------------------------------------------- HUD
function refreshSlots() {
  const lo = loadout();
  $('slots').innerHTML = lo.map((id, i) => {
    const info = weaponInfo(id);
    return `<div class="slot ${P.weapon === id ? 'on' : ''}" style="--wc:#${info.color.toString(16).padStart(6, '0')}"><img src="${ICONS.ready ? icon(id, isKnife(id) ? 200 : 220, 80) : ''}"><span class="nm">${info.name}</span><span class="key">${i + 1}</span></div>`;
  }).join('');
}
function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
let chipsT = 0;
let heartT = 0;
function updateHud(dt) {
  $('timer').textContent = fmtTime(ONLINE ? serverTime : matchT);
  const board = currentBoard();
  $('mykills').textContent = P.kills;
  $('leadkills').textContent = board[0] ? board[0].kills : 0;
  chipsT -= dt;
  if (chipsT <= 0) {
    chipsT = 0.5;
    $('chips').innerHTML = board.slice(0, 8).map((e, i) => {
      const hue = (e.name.charCodeAt(0) * 47) % 360;
      return `<div class="chip ${e.me ? 'me' : ''}"><small>#${i + 1}</small><i style="background:hsl(${hue},70%,45%)">${esc(e.name[0] || '?')}</i><b>${e.kills}</b></div>`;
    }).join('');
  }
  const hp = Math.max(0, Math.round(P.hp));
  $('hpnum').textContent = hp; $('hpbar').style.width = hp + '%';
  $('hpbar').className = hp > 50 ? '' : hp > 25 ? 'mid' : 'low';
  // low health: pulsing red edges + heartbeat
  const low = P.alive && hp > 0 && hp <= 35 && state === 'playing';
  $('lowhp').style.opacity = low ? (0.45 + 0.35 * Math.max(0, Math.sin(now() * 7.5))) * (1 - hp / 50) * 1.6 : 0;
  if (low) { heartT -= dt; if (heartT <= 0) { heartT = 0.85; sfx('heart', 0.9); } } else heartT = 0;
  $('ammotxt').innerHTML = isKnife(P.weapon) ? '∞' : P.reloadT > 0 ? '<small>DOLDURULUYOR</small>' : `${P.ammo}<small>/${SNIPERS[P.weapon].mag}</small>`;
  $('h-slide').classList.toggle('cd', P.slideCd > 0);
  $('scope').classList.toggle('on', P.scoped && P.alive);
  const wc = '#' + weaponInfo(P.weapon || 'frost').color.toString(16).padStart(6, '0');
  $('scope').style.setProperty('--sc', wc);
  // crosshair: dynamic spread
  const hs = Math.hypot(P.vel.x, P.vel.z);
  const gap = isKnife(P.weapon) ? 10 : (vm.ads > 0.6 ? 3 : 7 + Math.min(14, hs * 0.7) + (P.onGround ? 0 : 6)) + vm.recoil * 30;
  $('cross').style.setProperty('--g', gap.toFixed(1) + 'px');
  $('cross').style.display = P.scoped || !P.alive ? 'none' : 'block';
  // grapple target marker (shows exactly where the hook will land, including auto-aim)
  hookScanT -= dt;
  const gReady = P.grappleCd <= 0 && !P.grapple && P.alive;
  if (hookScanT <= 0) { hookScanT = 1 / 14; hookTarget = gReady && state === 'playing' ? findHookTarget() : null; aimOnEnemy = false;
    if (P.alive && isSniper(P.weapon)) { const h = shootRay(camera.position, camFwd(), 600, P.scoped ? 0.12 : 0.2); aimOnEnemy = !!(h && h.ent); } }
  const mk = $('hookmk');
  if (hookTarget && gReady) {
    const s = hookTarget.point.clone().project(camera);
    const x = (s.x * 0.5 + 0.5) * innerWidth, y = (-s.y * 0.5 + 0.5) * innerHeight;
    mk.style.transform = `translate(${x}px, ${y}px)`; mk.className = 'on' + (hookTarget.assisted ? ' assist' : '') + (hookTarget.ent ? ' ent' : '');
    mk.querySelector('b').textContent = Math.round(hookTarget.dist) + 'm';
  } else mk.className = '';
  $('cross').classList.toggle('hook', !!(hookTarget && gReady));
  $('cross').classList.toggle('enemy', aimOnEnemy);
  $('board').classList.toggle('hidden', !keys.Tab);
  if (keys.Tab) $('board').innerHTML = boardRows(board);
  hitmT -= dt;
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center').innerHTML = ''; }
  // speed lines + damage direction
  const sp = P.vel.length();
  $('speedfx').style.opacity = clamp((sp - 20) / 25, 0, 0.85).toFixed(2);
  if (hurtDir && hurtDir.t > 0) {
    hurtDir.t -= dt;
    const d = hurtDir.p.clone().sub(P.pos); const a = Math.atan2(d.x, d.z) - Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw));
    $('hurtdir').style.transform = `translate(-50%,-50%) rotate(${-a}rad)`; $('hurtdir').style.opacity = Math.min(1, hurtDir.t);
  } else $('hurtdir').style.opacity = 0;
  updateDmgNums(dt);
}

// ---------------------------------------------------------------- camera + viewmodel animation
function updateCamera(dt) {
  const sp = P.vel.length();
  const target = P.scoped ? 16 : save.fov + clamp((sp - 12) * 0.45, 0, 16) + (P.sliding > 0 ? 6 : 0);
  vm.fovKick = Math.max(0, (vm.fovKick || 0) - dt * 18);
  camera.fov += (target - camera.fov) * Math.min(1, 10 * dt); camera.fov += vm.fovKick * Math.min(1, 30 * dt); camera.updateProjectionMatrix();
  const eyeH = P.sliding > 0 ? 1.0 : EYE;
  P.eyeH = (P.eyeH ?? EYE) + (eyeH - (P.eyeH ?? EYE)) * Math.min(1, 12 * dt);
  if (P.alive) camera.position.set(P.pos.x, P.pos.y + P.eyeH, P.pos.z);
  else camera.position.y += (P.pos.y + EYE + 6 - camera.position.y) * Math.min(1, 2 * dt);
  // roll into the swing while grappling, plus a small shake on shots/hits
  const r = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  const lat = P.grapple ? clamp(P.vel.dot(r) / 40, -1, 1) * 0.08 : 0;
  P.roll = (P.roll || 0) + (lat + (P.sliding > 0 ? 0.06 : 0) - (P.roll || 0)) * Math.min(1, 6 * dt);
  vm.shake = Math.max(0, vm.shake - dt * 4);
  const sh = vm.shake * vm.shake * 0.012;
  camera.rotation.set(P.pitch + rand(-sh, sh), P.yaw + rand(-sh, sh), P.roll);
  camera.updateMatrixWorld();
  // shadows follow the player
  sun.position.copy(camera.position).add(SUN_OFF); sun.target.position.copy(camera.position); sun.target.updateMatrixWorld();
  if (windGain) windGain.gain.setTargetAtTime(clamp((sp - 14) / 40, 0, 0.5) * save.vol * (state === 'playing' ? 1 : 0), AC.currentTime, 0.1);
}
function updateViewmodel(dt, t) {
  const w = P.weapon, sniper = isSniper(w), gun = sniper ? vmGun(w) : null, parts = gun && gun.userData.parts;
  const S = sniper ? SNIPERS[w] : null;
  const hs = Math.hypot(P.vel.x, P.vel.z), onG = P.onGround && P.sliding <= 0;
  const sprinting = onG && hs > 7.5 && !rmb && !busy() && vm.inspectT >= 1 && vm.swing <= 0;
  vm.sprint += ((sprinting ? 1 : 0) - vm.sprint) * Math.min(1, 8 * dt);
  if (onG) vm.bob += hs * dt * (1.1 + vm.sprint * 0.25);
  vm.swayX *= 1 - Math.min(1, 7 * dt); vm.swayY *= 1 - Math.min(1, 7 * dt);
  vm.recoilV -= vm.recoil * 170 * dt; vm.recoilV *= 1 - Math.min(1, 13 * dt); vm.recoil += vm.recoilV * dt;
  vm.landV -= vm.land * 120 * dt; vm.landV *= 1 - Math.min(1, 10 * dt); vm.land += vm.landV * dt;
  vm.equip = Math.min(1, vm.equip + dt / 0.5);
  vm.swing = Math.max(0, vm.swing - dt * 2.8);
  if (vm.boltT < 1) vm.boltT = Math.min(1, vm.boltT + dt / (S ? S.bolt : 0.75));
  if (vm.reloadT < 1) vm.reloadT = Math.min(1, vm.reloadT + dt / 2.0);
  if (vm.inspectT < 1) vm.inspectT = Math.min(1, vm.inspectT + dt / 2.6);
  vm.hookT = Math.max(0, vm.hookT - dt * 2.5); vm.punch = Math.max(0, vm.punch - dt * 5);
  vm.ads += ((rmb && sniper && !busy() ? 1 : 0) - vm.ads) * Math.min(1, 16 * dt);

  const k = Math.min(1, hs / 9), amp = onG ? 1 + vm.sprint * 0.8 : 0;
  const bobX = Math.sin(vm.bob) * 0.014 * k * amp, bobY = Math.abs(Math.cos(vm.bob)) * 0.016 * k * amp;
  const breathe = Math.sin(t * 1.6) * 0.003;
  vm.root.position.set(vm.swayX + bobX * (1 - vm.ads), vm.swayY - bobY * (1 - vm.ads) + breathe + vm.land * 0.04, 0);
  vm.root.rotation.z = P.sliding > 0 ? 0.2 : 0;
  vm.root.rotation.x = -vm.land * 0.06;
  vm.root.visible = P.alive && !P.scoped;

  // --- hold transform
  const pos = TUNE.hip.clone().lerp(TUNE.ads, smooth(vm.ads));
  const rot = new THREE.Euler(0, 0.035 * (1 - vm.ads), 0);
  const e = backOut(clamp(vm.equip, 0, 1)), eq = 1 - e;
  pos.y -= eq * 0.32; pos.x += eq * 0.06; rot.x -= eq * 0.85; rot.z += eq * 0.6; rot.y -= eq * 0.3;
  pos.z += vm.recoil * 0.09; rot.x += vm.recoil * 0.2; rot.z += vm.recoil * 0.04;
  // sprint pose
  pos.x -= vm.sprint * 0.04; pos.y -= vm.sprint * 0.05; rot.z += vm.sprint * 0.38; rot.y += vm.sprint * 0.5; rot.x -= vm.sprint * 0.18;
  // strafe tilt + vertical lag (the weapon trails behind the body's motion)
  const latV = P.vel.x * Math.cos(P.yaw) - P.vel.z * Math.sin(P.yaw);
  vm.lat = (vm.lat || 0) + (clamp(latV / 10, -1, 1) - (vm.lat || 0)) * Math.min(1, 8 * dt);
  vm.vy = (vm.vy || 0) + (clamp(P.vel.y / 20, -1, 1) - (vm.vy || 0)) * Math.min(1, 6 * dt);
  rot.z -= vm.lat * 0.09 * (1 - vm.ads * 0.8); pos.x -= vm.lat * 0.012 * (1 - vm.ads);
  pos.y -= vm.vy * 0.03 * (1 - vm.ads); rot.x -= vm.vy * 0.05 * (1 - vm.ads);
  if (!P.onGround && !P.grapple) { pos.y += 0.02; rot.x += 0.06; }
  if (vm.kickExt) { pos.y -= vm.kickExt * 0.12; pos.x += vm.kickExt * 0.06; rot.z -= vm.kickExt * 0.35; }   // arms brace out for the kick
  if (P.grapple) { rot.z -= 0.12; pos.x += 0.02; }
  if (P.sliding > 0) { pos.y -= 0.04; rot.z += 0.3; }
  if (vm.boltT < 1) { const b = bump(vm.boltT, 0.05, 0.95); rot.z += b * 0.3; pos.x -= b * 0.03; rot.x += b * 0.06; pos.y += b * 0.01; }
  if (vm.reloadT < 1) {
    const rt = vm.reloadT, r = bump(rt, 0.0, 0.9);
    rot.z += r * 0.42; rot.x += r * 0.16 + bump(rt, 0.52, 0.64) * 0.1; rot.y += r * 0.18; pos.y += r * 0.03; pos.x -= r * 0.05;
  }
  if (vm.inspectT < 1) {
    const it = vm.inspectT, a = bump(it, 0, 1);
    if (sniper) {
      pos.x -= a * 0.13; pos.y += a * 0.06; pos.z += a * 0.08;
      rot.y += Math.sin(seg(it, 0.05, 0.5) * Math.PI) * 1.3;
      rot.z += Math.sin(seg(it, 0.42, 0.95) * Math.PI) * 1.0; rot.x += Math.sin(seg(it, 0.42, 0.95) * Math.PI) * 0.4;
    }
  }
  if (!sniper) {
    // knife: idle pose, alternating slashes, flip inspect
    const s = 1 - vm.swing, d = vm.swingDir;
    const wind = s < 0.18 ? s / 0.18 : 1 - (s - 0.18) / 0.82;
    const sw = vm.swing > 0 ? (s < 0.18 ? -0.4 * (s / 0.18) : Math.sin(clamp((s - 0.18) / 0.4, 0, 1) * Math.PI * 0.5) * 1.4 - 0.4 * (1 - clamp((s - 0.18) / 0.4, 0, 1))) * (1 - seg(s, 0.6, 1)) : 0;
    const kp = TUNE.knifePos, kr = TUNE.knifeRot;
    pos.set(kp.x - sw * 0.17 * d, kp.y + Math.abs(sw) * 0.04, kp.z - Math.max(0, sw) * 0.14);
    rot.set(kr.x - Math.abs(sw) * 0.5, kr.y + sw * 1.1 * d, kr.z + sw * 0.5 * d);
    pos.y -= eq * 0.3; rot.x -= eq * 0.6;
    pos.x -= vm.sprint * 0.03; rot.z += vm.sprint * 0.2;
    if (vm.inspectT < 1) { const it = vm.inspectT; pos.x -= bump(it, 0, 1) * 0.06; pos.y += bump(it, 0, 1) * 0.04; rot.z += smooth(seg(it, 0.2, 0.7)) * Math.PI * 2; rot.y += bump(it, 0.6, 1) * 0.9; }
    void wind;
  }
  vm.hold.position.copy(pos); vm.hold.rotation.copy(rot);

  // --- bolt cycle + magazine
  if (parts) {
    let boltRot = 0, boltBack = 0;
    const bt = vm.boltT < 1 ? vm.boltT : vm.reloadT < 1 ? seg(vm.reloadT, 0.72, 0.98) : 1;
    if (bt < 1) {
      boltRot = seg(bt, 0.15, 0.3) - seg(bt, 0.7, 0.82);
      boltBack = seg(bt, 0.3, 0.48) - seg(bt, 0.55, 0.7);
      if (bt > 0.3 && !vm.boltSfx1) { vm.boltSfx1 = true; sfx('boltup', 0.8); }
      if (bt > 0.45 && !vm.shellOut) { vm.shellOut = true; ejectShell(gun); sfx('boltback', 0.8); setTimeout(() => sfx('shell', 0.6), 260); }
    } else { vm.shellOut = false; vm.boltSfx1 = false; }
    parts.bolt.rotation.z = smooth(boltRot) * 1.1;
    parts.bolt.position.z = parts.boltHome.z + smooth(boltBack) * 0.095;
    if (vm.reloadT < 1) {
      const rt = vm.reloadT;
      const out = seg(rt, 0.12, 0.3), back = seg(rt, 0.42, 0.6);
      parts.mag.visible = !(out >= 0.95 && back <= 0);
      if (back > 0) parts.mag.position.set(parts.magHome.x, parts.magHome.y - (1 - smooth(back)) * 0.22, parts.magHome.z + (1 - back) * 0.04);
      else parts.mag.position.set(parts.magHome.x, parts.magHome.y - out * out * 0.6, parts.magHome.z);
      if (rt > 0.12 && !vm.magSfx1) { vm.magSfx1 = true; sfx('magout', 0.8); }
      if (rt > 0.58 && !vm.magSfx2) { vm.magSfx2 = true; sfx('magin', 0.9); }
    } else { parts.mag.position.copy(parts.magHome); parts.mag.visible = true; vm.magSfx1 = vm.magSfx2 = false; }
    for (const sp of parts.spin) if (sp.s) sp.o.rotation[sp.ax] += sp.s * dt;
    // living skins: the glowing parts breathe, and flare up right after a shot
    const acc = parts.mats && parts.mats.accent;
    if (acc && acc.emissiveIntensity != null) {
      acc.userData.base ??= acc.emissiveIntensity;
      acc.emissiveIntensity = acc.userData.base * (0.8 + 0.3 * Math.sin(t * 3.2) + Math.max(0, vm.recoil) * 3);
    }
  }

  // --- right arm: grip, reach to the bolt knob, or hold the knife
  if (!sniper) {
    const kn = vmKnife(w);
    kn.position.set(0, 0, 0); kn.rotation.set(0, 0, 0);
    placeArm(vm.armR, TUNE.knifeHand, TUNE.knifeHand.clone().add(TUNE.knifeElbow), TUNE.twistK);
    vm.armR.userData.setCurl(1, 0.8);
  } else {
    const hand = TUNE.gripR.clone();
    const bt = vm.boltT < 1 ? vm.boltT : vm.reloadT < 1 ? seg(vm.reloadT, 0.72, 0.98) : 1;
    let open = 0;
    if (bt < 1 && parts) {
      const reach = smooth(seg(bt, 0.0, 0.15)) - smooth(seg(bt, 0.82, 1));
      const knob = new V3(0.085, -0.03, 0).applyEuler(parts.bolt.rotation).add(parts.bolt.position);
      hand.lerp(knob.add(new V3(0.02, -0.03, 0.035)), reach); open = reach;
    }
    placeArm(vm.armR, hand, hand.clone().add(TUNE.elbowR), TUNE.twistR + open * 0.6);
    vm.armR.userData.setCurl(TUNE.curlR - open * 0.35, 0.9 - open * 0.3);
  }

  // --- left arm with the launcher: idle low-left, punch forward when firing, fetch the magazine on reload
  const lh = TUNE.handL.clone(), le = TUNE.elbowL.clone();
  const g = P.grapple ? 1 : vm.hookT;
  if (g > 0) { const k2 = smooth(Math.min(1, g)); lh.lerp(TUNE.handLfire, k2); le.lerp(TUNE.elbowLfire, k2); }
  lh.z -= vm.punch * 0.05; lh.y += vm.punch * 0.015;
  if (P.grapple && P.grapple.shoot >= 1) {         // reeling: the arm is yanked forward and trembles with tension
    const ten = Math.min(1, P.grapple.t * 4);
    lh.z -= 0.03 * ten; lh.x += Math.sin(t * 47) * 0.003 * ten; lh.y += Math.cos(t * 53) * 0.003 * ten;
  }
  lh.x += vm.sprint * 0.02; lh.y -= vm.sprint * 0.03;
  if (vm.kickExt) { lh.x -= vm.kickExt * 0.1; lh.y -= vm.kickExt * 0.06; }
  lh.y += Math.sin(vm.bob + 1.2) * 0.008 * k * amp;
  if (vm.reloadT < 1 && parts) {
    const fetch = smooth(seg(vm.reloadT, 0.25, 0.42)) - smooth(seg(vm.reloadT, 0.62, 0.78));
    const magW = new V3(); parts.mag.getWorldPosition(magW); vm.root.worldToLocal(magW);
    lh.lerp(magW.add(new V3(-0.03, -0.07, 0.02)), fetch); le.lerp(new V3(-0.2, -0.55, -0.15), fetch);
  }
  placeArm(vm.armL, lh, le, TUNE.twistL);
  vm.armL.userData.setCurl(TUNE.curlL - vm.punch * 0.6, 0.8);
  // launcher details
  const L = vm.launcher.userData, reeling = P.grapple && P.grapple.shoot >= 1, out = !!P.grapple || missT > 0;
  L.hook.visible = !out;
  L.hook.userData.setOpen(0.1);
  L.spool.rotation.x += (reeling ? 30 : out ? -12 : 0) * dt;
  L.core.emissiveIntensity = 1.8 + Math.sin(t * 6) * 0.5 + (reeling ? 2.5 : 0);
  L.coils.forEach((c, i) => { c.scale.setScalar(1 + (reeling ? Math.sin(t * 30 - i) * 0.12 : vm.punch * 0.25)); });
  L.tipGlow.material.opacity = P.grappleCd <= 0 ? 0.9 : 0.25;
  L.tipGlow.scale.setScalar(0.07 + vm.punch * 0.1);

  // --- wall kick: the leg swings up into view and the sole plants on the wall
  vm.kickT = Math.max(0, (vm.kickT || 0) - dt / 0.5);
  if (vm.kickT > 0 && vm.kickN && P.alive) {
    const tk = 1 - vm.kickT;
    const ext = tk < 0.28 ? backOut(tk / 0.28) : 1 - smooth(seg(tk, 0.5, 1));
    const wl = vm.kickN.clone().negate().applyQuaternion(camera.quaternion.clone().invert());
    if (wl.z > 0.35) wl.set(0, -0.2, -1);                    // wall behind us: kick forward anyway
    wl.lerp(new V3(-0.05, -0.12, -1), 0.6); wl.y = Math.min(wl.y, -0.08); wl.normalize();   // keep the leg on screen
    const kickDir = new V3(0.05, -1, 0).lerp(wl, ext).normalize();
    const knee = new V3(0.05, -0.95, 0.05).lerp(new V3(-0.02, -0.3, -0.16), Math.min(1, ext * 1.2));
    vm.leg.visible = true;
    qA.setFromUnitVectors(DOWN, kickDir);
    vm.leg.quaternion.copy(qA); vm.leg.position.copy(knee);
    // keep the toes pointing up (sole flat against the wall)
    const toes = new V3(0, 0, -1).applyQuaternion(qA), want = new V3(0, 1, 0).addScaledVector(kickDir, -kickDir.y).normalize();
    const ang = Math.atan2(new V3().crossVectors(toes, want).dot(kickDir), toes.dot(want));
    vm.leg.quaternion.multiply(qB.setFromAxisAngle(DOWN, ang));
    vm.kickExt = ext;
  } else { vm.leg.visible = false; vm.kickExt = 0; }

  // --- muzzle flash
  vm.flashT = (vm.flashT || 0) - dt;
  if (vm.flashT > 0 && parts) {
    parts.muzzle.getWorldPosition(vm.flash.position); vm.flash.visible = true;
    vm.flash.material.rotation = Math.random() * 6; vm.flash.scale.setScalar(rand(0.25, 0.42) * (w === 'toxic' ? 0.5 : 1));
    vm.flash.material.color.set(S.color).lerp(new THREE.Color(0xffffff), 0.5);
    vmFlashLight.position.copy(vm.flash.position); vmFlashLight.intensity = 6; vmFlashLight.color.set(S.color);
  } else { vm.flash.visible = false; vmFlashLight.intensity = 0; }

  // --- weapon particles
  if (parts && vm.root.visible) {
    vm.emitAcc += dt;
    const rate = 1 / 34;
    while (vm.emitAcc > rate) {
      vm.emitAcc -= rate;
      const pt = parts.emit[Math.floor(Math.random() * parts.emit.length)].clone();
      pt.x += rand(-0.02, 0.02); pt.z += rand(-0.04, 0.04);
      gun.localToWorld(pt);
      const r = Math.random();
      switch (parts.fx) {
        case 'frost':
          if (r < 0.6) vm.particles.spawn({ pos: pt, vel: new V3(rand(-0.03, 0.03), rand(0.02, 0.07), rand(-0.02, 0.02)), life: rand(0.8, 1.4), size: 0.03, size1: 0.1, color: 0xbfefff, opacity: 0.35 });
          else vm.particles.spawn({ pos: pt, tex: 'flake', vel: new V3(rand(-0.05, 0.05), rand(0.0, 0.05), rand(-0.03, 0.03)), life: rand(1, 1.6), size: rand(0.012, 0.02), color: 0xffffff, spin: rand(-3, 3), gravity: 0.02 });
          break;
        case 'magma':
          if (r < 0.75) vm.particles.spawn({ pos: pt, vel: new V3(rand(-0.04, 0.04), rand(0.06, 0.16), rand(-0.03, 0.03)), life: rand(0.5, 0.9), size: rand(0.008, 0.014), size1: 0.002, color: Math.random() < 0.5 ? 0xffa030 : 0xff5a10 });
          else vm.particles.spawn({ pos: pt, vel: new V3(rand(-0.02, 0.02), rand(0.04, 0.08), 0), life: rand(1, 1.5), size: 0.03, size1: 0.11, color: 0x3a302b, additive: false, opacity: 0.3 });
          break;
        case 'volt':
          if (r < 0.35) vm.particles.spawn({ pos: pt, tex: 'spark', vel: new V3(rand(-0.2, 0.2), rand(-0.1, 0.2), rand(-0.2, 0.2)), life: rand(0.08, 0.18), size: rand(0.02, 0.04), size1: 0.005, color: Math.random() < 0.5 ? 0xfff6b0 : 0xbfe9ff, spin: rand(-20, 20) });
          break;
        case 'toxic':
          if (r < 0.7) vm.particles.spawn({ pos: pt, vel: new V3(rand(-0.01, 0.01), rand(0.03, 0.07), rand(-0.01, 0.01)), life: rand(0.8, 1.3), size: rand(0.006, 0.012), size1: 0.016, color: 0x8dff5a, opacity: 0.8 });
          else vm.particles.spawn({ pos: pt, vel: new V3(rand(-0.01, 0.01), rand(-0.05, -0.02), 0), life: 0.6, size: 0.008, color: 0x5aff2a, gravity: 0.3 });
          break;
        case 'galaxy':
          if (r < 0.6) vm.particles.spawn({ pos: pt, tex: 'spark', vel: new V3(rand(-0.03, 0.03), rand(-0.02, 0.04), rand(-0.03, 0.03)), life: rand(0.5, 1), size: rand(0.008, 0.02), size1: 0.002, color: Math.random() < 0.5 ? 0xd7a8ff : 0xffffff, spin: rand(-3, 3) });
          break;
      }
    }
  }
  // grapple coil sparks
  if (P.grapple && P.grapple.shoot >= 1 && Math.random() < 0.5) { const p = new V3(); L.coils[0].getWorldPosition(p); vm.particles.spawn({ pos: p, tex: 'spark', vel: new V3(rand(-0.1, 0.1), rand(-0.05, 0.1), rand(-0.1, 0.1)), life: 0.15, size: 0.02, size1: 0.004, color: beamColor() }); }
  vm.particles.update(dt);
  updateShells(dt);
}
const SHELL_GEO = new THREE.CylinderGeometry(0.006, 0.006, 0.045, 8).rotateX(Math.PI / 2);
const SHELL_MAT = new THREE.MeshStandardMaterial({ color: 0xd4a640, metalness: 0.9, roughness: 0.3 });
function ejectShell(gun) {
  const m = new THREE.Mesh(SHELL_GEO, SHELL_MAT);
  gun.userData.parts.eject.getWorldPosition(m.position); vmScene.add(m);
  vm.shells.push({ m, v: new V3(rand(0.8, 1.2), rand(0.7, 1.1), rand(0.1, 0.3)), s: new V3(rand(-20, 20), rand(-20, 20), rand(-20, 20)), life: 0.9 });
}
function updateShells(dt) {
  for (let i = vm.shells.length - 1; i >= 0; i--) {
    const s = vm.shells[i]; s.life -= dt; s.v.y -= 4 * dt;
    s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.s.x * dt; s.m.rotation.y += s.s.y * dt;
    if (s.life <= 0) { vmScene.remove(s.m); vm.shells.splice(i, 1); }
  }
}
function updateRopes(dt, t) {
  if (!vm.launcher) return;
  // player rope starts exactly at the launcher barrel on screen
  if ((P.grapple || missT > 0) && P.alive) {
    const start = vmScreenToWorld(vm.launcher.userData.tipGlow, 0.7);
    if (P.grapple) {
      const g = P.grapple, end = start.clone().lerp(g.point, g.shoot);
      const len = start.distanceTo(end);
      P.rope.update(start, end, 0.014, Math.min(0.45, 0.04 + len * 0.0035), (1 - g.shoot) * Math.min(1.2, len * 0.03) + (g.shoot >= 1 ? Math.max(0, 0.25 - g.t) * 0.6 : 0), t, g.shoot >= 1, g.normal);
    } else {
      missT -= dt; const ph = 1 - missT / 0.36, ext = ph < 0.55 ? ph / 0.55 : 1 - (ph - 0.55) / 0.45;
      const end = camera.position.clone().addScaledVector(missDir, HOOK_RANGE * ext + 2);
      P.rope.update(start, end, 0.012, 0.06, 0.8 * (1 - ext * 0.5), t, false, null);
      if (missT <= 0) P.rope.hide();
    }
  } else P.rope.hide();
  for (const e of allEnts()) {
    if (e === P || !e.rope) continue;
    if (e.grapple && e.alive && e.char) {
      const hand = new V3(); (e.char.j.wristL || e.char.g).getWorldPosition(hand);
      const g = e.grapple, end = hand.clone().lerp(g.point, g.shoot ?? 1);
      e.rope.update(hand, end, 0.05, Math.min(0.35, 0.08 + hand.distanceTo(end) * 0.003), (1 - (g.shoot ?? 1)) * 1.2, t, (g.shoot ?? 1) >= 1, null);
    } else e.rope.hide();
  }
}

// ---------------------------------------------------------------- studio intro (Mardinli Games)
let introPhase = 0, introLoaded = false;
const introEl = $('intro');
function introTitle() {
  if (introPhase >= 2) return;
  introPhase = 2; introT0 = performance.now(); introEl.classList.add('p1', 'p2');
}
function introReady() {
  introLoaded = true; $('i-load').textContent = 'Hazır!'; introEl.classList.add('ready');
}
function introClose() {
  introOpen = false; introPhase = 3; menuIntroT = 0;
  initAudio(); sfx('start', 1); if (music) music.play('menu');
  introEl.classList.add('out'); setTimeout(() => introEl.remove(), 950);
  show('menu');
}
introEl.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  initAudio();
  if (introPhase < 2) introTitle();
  else if (introLoaded && introPhase === 2 && performance.now() - introT0 > 700) introClose();
});
addEventListener('keydown', (e) => { if (!introOpen) return; if (introPhase < 2) introTitle(); else if (introLoaded && (e.code === 'Enter' || e.code === 'Space')) introClose(); });
let introT0 = performance.now();
requestAnimationFrame(() => { introEl.classList.add('p1'); introPhase = 1; });
setTimeout(() => { if (introPhase < 2) introTitle(); }, 3400);
show(null);

// ---------------------------------------------------------------- boot + loop
async function boot() {
  $('loading').textContent = 'Karakter yükleniyor…';
  try {
    await loadCharacter('models/character.glb');
  } catch (e) { console.error(e); $('loading').textContent = 'Karakter yüklenemedi: ' + e.message; $('i-load').textContent = 'Yüklenemedi: ' + e.message; return; }
  P.rope = new Rope(beamColor(), 4, beamFx());
  setupViewmodel(); applyBeam();
  ICONS.ready = true;
  $('loading').textContent = ''; $('btn-online').disabled = false; $('btn-bots').disabled = false;
  introReady();
  state = 'menu';
  menuChar = new Ent('');
  menuChar.char = createCharacter(menuChar, {}); scene.add(menuChar.char.g);
  const g = tpTemplate(save.lo.a).clone(true); g.position.set(0, 0, -0.12); menuChar.char.aim.add(g);
  menuChar.pos.set(-2.5, 0.55, 9.5);
  menuChar.char.g.position.copy(menuChar.pos);
}
let menuChar = null, menuIntroT = 0, introOpen = true;
const menuMouse = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('mousemove', (e) => { menuMouse.tx = e.clientX / innerWidth * 2 - 1; menuMouse.ty = e.clientY / innerHeight * 2 - 1; });
window.__hss = { P, get bots() { return bots; }, get remotes() { return remotes; }, get state() { return state; }, attack: () => attack(), vm, scene, camera, TUNE,
  get menuChar() { return menuChar; }, fireGrapple, setWeapon, wallKick,
  // debug: render the viewmodel scene from an arbitrary camera (in camera space)
  vmShot(px, py, pz, lx, ly, lz, w = 640, h = 360) {
    const c = new THREE.PerspectiveCamera(40, w / h, 0.01, 10); c.position.set(px, py, pz); c.lookAt(lx, ly, lz);
    const ow = innerWidth, oh = innerHeight; renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    renderer.setClearColor(0x8899aa, 1); renderer.clear(); renderer.render(vmScene, c);
    const url = renderer.domElement.toDataURL('image/png'); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(ow, oh); return url;
  }, get hookTarget() { return hookTarget; }, save,
  shot(w = 1600, h = 900) {
    const ow = innerWidth, oh = innerHeight;
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = vmCam.aspect = w / h; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
    renderer.clear(); renderer.render(scene, camera); if (state !== 'menu') { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
    const url = renderer.domElement.toDataURL('image/png');
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(ow, oh); camera.aspect = vmCam.aspect = ow / oh; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
    return url;
  } };

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const inGame = state === 'playing' || state === 'paused' || state === 'ended';
  if (state === 'playing' || (ONLINE && inGame)) {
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
  } else if (state === 'menu' || state === 'loading') {
    const a = t * 0.08;
    if (menuChar) {
      menuChar.char.g.visible = true; menuChar.char.g.rotation.y = Math.PI * 0.85 + Math.sin(t * 0.4) * 0.35;
      animateCharacter(menuChar.char, { dt, speed: 0, onGround: true, vy: 0, pitch: Math.sin(t * 0.7) * 0.08, grapple: false, kicking: false, sliding: false, alive: true, weapon: 'frost' });
      const c = menuChar.pos, sw = Math.sin(t * 0.25) * 0.5;
      // dolly in from a high wide shot after the intro, plus a little mouse parallax
      if (!introOpen) menuIntroT = Math.min(1, menuIntroT + dt / 2.2);
      const k = 1 - Math.pow(1 - menuIntroT, 3);
      menuMouse.x += (menuMouse.tx - menuMouse.x) * Math.min(1, dt * 4); menuMouse.y += (menuMouse.ty - menuMouse.y) * Math.min(1, dt * 4);
      camera.position.set(c.x - 1.3 + sw + (1 - k) * 6 + menuMouse.x * 0.35, c.y + 1.55 + (1 - k) * 9 - menuMouse.y * 0.2, c.z + 3.1 + (1 - k) * 14);
      camera.lookAt(c.x - 1.15 + menuMouse.x * 0.15, c.y + 1.15 + (1 - k) * 2, c.z);
      menuChar.char.g.rotation.y += menuMouse.x * 0.25;
    } else { camera.position.set(Math.cos(a) * 140, 70, Math.sin(a) * 140); camera.lookAt(0, 10, 0); }
    sun.position.copy(camera.position).add(SUN_OFF); sun.target.position.copy(camera.position); sun.target.updateMatrixWorld();
  }
  if (menuChar && state !== 'menu' && state !== 'loading') menuChar.char.g.visible = false;
  for (const e of allEnts()) if (e !== P) animBody(e, dt);
  if (inGame) { updateCamera(dt); updateViewmodel(dt, t); }
  if (CITYDATA.water) { const o = CITYDATA.water.material.map.offset; o.x = (t * 0.004) % 1; o.y = (t * 0.0025) % 1; }
  updateRopes(dt, t); updateFx(dt, t);
  if (inGame) updateHud(dt);
  renderer.setClearColor(0xbfe3ff, 1);
  renderer.clear();
  renderer.render(scene, camera);
  if (inGame) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
loop();
boot();
