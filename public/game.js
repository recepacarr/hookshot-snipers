// Hookshot Snipers — client
import * as THREE from 'three';
import { buildCity, addSky, rayBoxes } from './js/city.js';
import { loadCharacter, createCharacter, animateCharacter, fpArms } from './js/character.js';
import { buildSniper, buildKnife, buildGauntlet, Particles, muzzleFlash, renderIcon, SNIPERS, GLOW_TEX } from './js/weapons.js';

const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now() / 1000;
const smooth = (t) => t * t * (3 - 2 * t);
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);       // 0..1 within [a,b]
const bump = (t, a, b) => Math.sin(seg(t, a, b) * Math.PI);    // 0..1..0 within [a,b]

// ---------------------------------------------------------------- save / beam colours
const BEAMS = [
  { name: 'Buz', color: 0x6fe4ff, price: 0 }, { name: 'Pembe', color: 0xff5fd2, price: 100 },
  { name: 'Zehir', color: 0x7dff5a, price: 150 }, { name: 'Mor', color: 0xa86bff, price: 200 },
  { name: 'Altın', color: 0xffd24a, price: 250 }, { name: 'Kızıl', color: 0xff4545, price: 300 },
  { name: 'Beyaz', color: 0xffffff, price: 400 },
];
const save = Object.assign({ coins: 0, owned: [0], beam: 0, sens: 1, bots: 7, diff: 1, vol: 0.6, fov: 85, name: '' },
  JSON.parse(localStorage.getItem('hss_save2') || '{}'));
const persist = () => localStorage.setItem('hss_save2', JSON.stringify(save));
const beamColor = (i = save.beam) => (BEAMS[i] || BEAMS[0]).color;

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
    case 'frost': noise(out, t, 0.6, 6000, 'lowpass', 1, 300); tone(out, t, 150, 35, 0.4, 'sine', 0.9); tone(out, t, 2400, 900, 0.25, 'triangle', 0.08); break;
    case 'magma': noise(out, t, 0.7, 3500, 'lowpass', 1.1, 150); tone(out, t, 110, 28, 0.5, 'sawtooth', 0.35); break;
    case 'boltup': noise(out, t, 0.04, 3200, 'bandpass', 0.7); break;
    case 'boltback': noise(out, t, 0.07, 2200, 'bandpass', 0.8); break;
    case 'shell': tone(out, t, 3200, 2600, 0.05, 'triangle', 0.12); tone(out, t + 0.12, 3000, 2500, 0.04, 'triangle', 0.08); break;
    case 'magout': noise(out, t, 0.06, 1800, 'bandpass', 0.8); break;
    case 'magin': noise(out, t, 0.05, 2600, 'bandpass', 1); noise(out, t + 0.06, 0.04, 1200, 'bandpass', 0.6); break;
    case 'hook': tone(out, t, 400, 1600, 0.16, 'square', 0.12); noise(out, t, 0.2, 2500, 'highpass', 0.35); break;
    case 'hookhit': noise(out, t, 0.08, 1800, 'bandpass', 0.9); tone(out, t, 900, 400, 0.12, 'sine', 0.2); break;
    case 'hit': tone(out, t, 1100, 900, 0.07, 'square', 0.25); break;
    case 'head': tone(out, t, 1500, 1500, 0.06, 'square', 0.3); tone(out, t + 0.07, 2000, 2000, 0.09, 'square', 0.3); break;
    case 'kill': tone(out, t, 660, 660, 0.1, 'triangle', 0.5); tone(out, t + 0.1, 990, 990, 0.18, 'triangle', 0.5); break;
    case 'knife': noise(out, t, 0.12, 3000, 'highpass', 0.5, 8000); break;
    case 'kick': noise(out, t, 0.2, 600, 'lowpass', 0.8); tone(out, t, 90, 40, 0.2, 'sine', 0.8); break;
    case 'hurt': tone(out, t, 220, 110, 0.18, 'sawtooth', 0.25); break;
    case 'jump': tone(out, t, 200, 380, 0.1, 'sine', 0.15); break;
    case 'slide': noise(out, t, 0.5, 900, 'bandpass', 0.35, 400); break;
    case 'whoosh': noise(out, t, 0.4, 400, 'bandpass', 0.5, 1600); break;
    case 'equip': noise(out, t, 0.05, 2500, 'bandpass', 0.4); break;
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
scene.fog = new THREE.Fog(0xbfe3ff, 150, 560);
const camera = new THREE.PerspectiveCamera(save.fov, innerWidth / innerHeight, 0.05, 1500);
camera.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight(0xe6f3ff, 0x6a7380, 1.25));
const sun = new THREE.DirectionalLight(0xfff3dc, 2.6);
sun.position.set(80, 160, 50);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 10, far: 400 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun);
addSky(scene);

const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.9));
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
const VOID_Y = -3;
// broad-phase grid for collisions
const CELL = 16, grid = new Map();
const cellKey = (cx, cz) => cx * 10007 + cz;
for (const b of boxes) {
  const x0 = Math.floor((b.min.x - 1) / CELL), x1 = Math.floor((b.max.x + 1) / CELL);
  const z0 = Math.floor((b.min.z - 1) / CELL), z1 = Math.floor((b.max.z + 1) / CELL);
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = cellKey(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
}
const EMPTY = [];
const nearBoxes = (x, z) => grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) || EMPTY;

// ---------------------------------------------------------------- physics
const HW = 0.4, HH = 1.8, EYE = 1.62, GRAV = 28;
function collide(e, dt) {
  e.onGround = false;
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
          if (b.max.y - e.pos.y < 0.55 && e.wasGround) { e.pos.y = b.max.y; continue; }   // step up kerbs/ledges
          const mid = (b.min[axis] + b.max[axis]) / 2;
          e.pos[axis] = e.pos[axis] < mid ? b.min[axis] - HW : b.max[axis] + HW;
          e.vel[axis] = 0;
        }
      }
    }
  }
  e.wasGround = e.onGround;
}
const tmpDir = new V3();
function losClear(a, b) {
  tmpDir.copy(b).sub(a); const d = tmpDir.length(); if (d < 0.01) return true;
  tmpDir.divideScalar(d);
  return rayBoxes(boxes, a, tmpDir, d - 0.3) >= d - 0.3;
}

// ---------------------------------------------------------------- beams (grapple rope + tracers)
// tapered: thin at the launcher (close to the camera), full width far away
const BEAM_GEO = new THREE.CylinderGeometry(1, 0.28, 1, 12, 1, true).translate(0, 0.5, 0);
function beamMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, len: { value: 1 }, opacity: { value: 1 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float time; uniform float len; uniform float opacity; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float core = pow(f, 4.0);
        float pulse = 0.7 + 0.3 * sin(vUv.y * len * 1.6 - time * 38.0);
        vec3 c = mix(color, vec3(1.0), core * 0.85) * (0.6 + 0.6 * pulse);
        gl_FragColor = vec4(c, (0.18 + core * 1.1) * opacity); }`,
  });
}
const UP = new V3(0, 1, 0);
function setBeam(mesh, a, b, radius) {
  tmpDir.copy(b).sub(a); const len = tmpDir.length();
  mesh.position.copy(a); mesh.scale.set(radius, len, radius);
  mesh.quaternion.setFromUnitVectors(UP, tmpDir.divideScalar(len || 1));
  mesh.material.uniforms.len.value = len; mesh.visible = true;
}
function makeRope(color) {
  const m = new THREE.Mesh(BEAM_GEO, beamMaterial(color)); m.visible = false; m.frustumCulled = false; scene.add(m);
  const tip = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  tip.scale.setScalar(1.1); tip.visible = false; scene.add(tip); m.userData.tip = tip;
  return m;
}
function hideRope(r) { if (!r) return; r.visible = false; r.userData.tip.visible = false; }

// ---------------------------------------------------------------- entities
let ONLINE = false;
class Ent {
  constructor(name, opts = {}) {
    this.name = name; this.isBot = !!opts.bot; this.rid = opts.rid || null;
    this.pos = new V3(); this.vel = new V3(); this.yaw = 0; this.pitch = 0;
    this.hp = 100; this.alive = true; this.kills = 0; this.deaths = 0; this.heads = 0;
    this.onGround = false; this.wasGround = false; this.grapple = null; this.grappleCd = 0;
    this.kicking = 0; this.kickCd = 0; this.weapon = 'frost'; this.inv = 0; this.sliding = 0;
    this.lastHitBy = null; this.lastHitTime = 0; this.regenT = 0; this.respawnT = 0;
    this.hitMeshes = []; this.char = null; this.airJumps = 1; this.rope = null; this.guns = null;
  }
}
const P = new Ent('Sen');
Object.assign(P, { ammo: SNIPERS.frost.mag, ammoOf: { frost: SNIPERS.frost.mag, magma: SNIPERS.magma.mag }, reloadT: 0, fireCd: 0, knifeCd: 0, scoped: false, slideCd: 0 });
P.rope = makeRope(beamColor());
let bots = [];
const remotes = new Map();
const allEnts = () => ONLINE ? [P, ...remotes.values()] : [P, ...bots];

// third-person body
const BOT_NAMES = ['Kartal', 'Şimşek', 'Gölge', 'Panter', 'Atmaca', 'Rüzgar', 'Kobra', 'Tilki', 'Kurt', 'Bora', 'Yıldırım', 'Akrep'];
const BOT_COLORS = [0xef4444, 0x3b82f6, 0x22c55e, 0xeab308, 0xa855f7, 0x14b8a6, 0xf43f5e, 0x84cc16, 0x6366f1, 0xf97316, 0x06b6d4];
let gunTemplates = null;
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
  for (const id of ['frost', 'magma']) { const g = gunTemplates[id].clone(true); g.position.set(0, 0, -0.12); e.char.aim.add(g); e.guns[id] = g; }
  const k = gunTemplates.knife.clone(true); k.position.set(0.1, -0.25, -0.35); k.rotation.x = -0.6; e.char.aim.add(k); e.guns.knife = k;
  scene.add(e.char.g);
}
function removeBody(e) { if (e.char) scene.remove(e.char.g); hideRope(e.rope); if (e.rope) { scene.remove(e.rope); scene.remove(e.rope.userData.tip); } }
function animBody(e, dt) {
  const c = e.char; if (!c) return;
  c.g.visible = e.alive || c.deadT < 2.5;
  c.g.position.copy(e.pos); c.g.rotation.y = e.yaw;
  for (const id in e.guns) e.guns[id].visible = e.weapon === id;
  animateCharacter(c, { dt, speed: Math.hypot(e.vel.x, e.vel.z), onGround: e.onGround, vy: e.vel.y, pitch: e.pitch,
    grapple: !!e.grapple, kicking: e.kicking > 0, sliding: e.sliding > 0, alive: e.alive, weapon: e.weapon });
}

// ---------------------------------------------------------------- viewmodel
const vm = {
  root: new THREE.Group(), hold: new THREE.Group(), guns: {}, knife: null, armR: null, armL: null, gauntlet: null, leg: new THREE.Group(),
  flash: null, recoil: 0, recoilV: 0, swing: 0, bob: 0, swayX: 0, swayY: 0, ads: 0, equip: 1, boltT: 1, reloadT: 1, inspectT: 1,
  hookT: 0, slideT: 0, shells: [], particles: null, emitAcc: 0,
};
vmScene.add(vm.root); vm.root.add(vm.hold);
const HIP = new V3(0.2, -0.235, -0.62), ADS = new V3(0, -0.128, -0.26);
function setupViewmodel() {
  for (const id of ['frost', 'magma']) { const g = buildSniper(id); g.visible = false; vm.hold.add(g); vm.guns[id] = g; }
  vm.knife = buildKnife(); vm.knife.visible = false; vm.hold.add(vm.knife);
  vm.flash = muzzleFlash(); vmScene.add(vm.flash);
  vm.particles = new Particles(vmScene, 160);
  // arms from the character model
  vm.armR = fpArms.right; vm.hold.add(vm.armR); vm.armR.scale.setScalar(0.62);
  vm.armL = fpArms.left; vm.root.add(vm.armL); vm.armL.scale.setScalar(0.62);
  const fb = vm.armL.userData.fore, size = fb.getSize(new V3()), ctr = fb.getCenter(new V3());
  vm.gauntlet = buildGauntlet(size); vm.gauntlet.position.set(ctr.x, fb.max.y - size.y * 0.1, ctr.z); vm.armL.add(vm.gauntlet);
  // kick leg
  const pants = new THREE.MeshStandardMaterial({ color: 0x2b3440 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0xf1f5f9 });
  const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.75), pants); l1.position.z = -0.37; vm.leg.add(l1);
  const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.22, 0.32), shoe); l2.position.set(0, -0.03, -0.8); vm.leg.add(l2);
  vm.leg.position.set(0.05, -0.55, -0.1); vm.leg.visible = false; vm.root.add(vm.leg);
}
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), DOWN = new V3(0, -1, 0);
function placeArm(arm, hand, elbow, twist = 0) {
  tmpDir.copy(hand).sub(elbow).normalize();
  qA.setFromUnitVectors(DOWN, tmpDir); qB.setFromAxisAngle(DOWN, twist);
  arm.quaternion.copy(qA).multiply(qB);
  arm.position.copy(hand).sub(arm.userData.hand.clone().multiplyScalar(arm.scale.x).applyQuaternion(arm.quaternion));
}

// ---------------------------------------------------------------- input
const keys = {};
let rmb = false, locked = false, state = 'loading';
addEventListener('keydown', (e) => {
  if (e.code === 'Tab') e.preventDefault();
  if (keys[e.code]) return;
  keys[e.code] = true;
  if (state !== 'playing' || !P.alive) return;
  if (e.code === 'Space') tryJump();
  if (e.code === 'KeyE') fireGrapple();
  if (e.code === 'KeyF') dropkick();
  if (e.code === 'KeyC' || e.code === 'ControlLeft') trySlide();
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyV') startInspect();
  if (e.code === 'Digit1') setWeapon('frost');
  if (e.code === 'Digit2') setWeapon('magma');
  if (e.code === 'Digit3') setWeapon('knife');
  if (e.code === 'KeyQ') setWeapon(P.lastWeapon || 'knife');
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
addEventListener('wheel', (e) => {
  if (state !== 'playing' || !P.alive) return;
  const order = ['frost', 'magma', 'knife']; const i = order.indexOf(P.weapon);
  setWeapon(order[(i + (e.deltaY > 0 ? 1 : 2)) % 3]);
});
addEventListener('mousemove', (e) => {
  if (!locked || state !== 'playing') return;
  const s = 0.0022 * save.sens * (P.scoped ? 0.28 : 1);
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
const isSniper = (w) => w === 'frost' || w === 'magma';
const busy = () => vm.reloadT < 1 || vm.boltT < 1 || vm.equip < 1;
function setWeapon(w) {
  if (P.weapon === w) return;
  if (isSniper(P.weapon)) P.ammoOf[P.weapon] = P.ammo;
  P.lastWeapon = P.weapon; P.weapon = w;
  if (isSniper(w)) P.ammo = P.ammoOf[w];
  P.scoped = false; P.reloadT = 0; vm.reloadT = 1; vm.boltT = 1; vm.inspectT = 1; vm.equip = 0; vm.swing = 0;
  for (const id in vm.guns) { vm.guns[id].visible = id === w; const pp = vm.guns[id].userData.parts; pp.bolt.position.copy(pp.boltHome); pp.bolt.rotation.set(0, 0, 0); pp.mag.position.copy(pp.magHome); pp.mag.visible = true; }
  vm.knife.visible = w === 'knife';
  sfx('equip', 0.7); refreshSlots();
}
function tryJump() {
  if (P.onGround) { P.vel.y = 11; sfx('jump', 0.6); if (P.sliding > 0) { P.sliding = 0; P.vel.x *= 1.1; P.vel.z *= 1.1; } }
  else if (P.airJumps > 0) { P.airJumps--; P.vel.y = Math.max(P.vel.y, 9.5); sfx('jump', 0.6); }
}
function trySlide() {
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (!P.onGround || P.slideCd > 0 || hs < 5) return;
  const d = new V3(P.vel.x, 0, P.vel.z).normalize();
  P.vel.x = d.x * 17; P.vel.z = d.z * 17; P.sliding = 0.75; P.slideCd = 1.1; sfx('slide', 0.8);
}
function startReload() {
  if (!isSniper(P.weapon) || vm.reloadT < 1 || P.ammo >= SNIPERS[P.weapon].mag) return;
  P.reloadT = 2.1; vm.reloadT = 0; vm.boltT = 1; P.scoped = false; vm.inspectT = 1;
}
function startInspect() { if (busy() || P.scoped) return; vm.inspectT = 0; }
function attack() { if (P.weapon === 'knife') swingKnife(); else fireSniper(); }

const ray = new THREE.Raycaster();
function shootRay(from, dir, far) {
  // world (AABB) + characters (meshes)
  const wd = rayBoxes(boxes, from, dir, far);
  ray.set(from, dir); ray.far = Math.min(far, wd);
  const list = []; for (const e of allEnts()) if (e !== P && e.alive) list.push(...e.hitMeshes);
  const h = ray.intersectObjects(list, false)[0];
  if (h) return { point: h.point, ent: h.object.userData.ent, part: h.object.userData.part, dist: h.distance };
  if (wd < far) return { point: from.clone().addScaledVector(dir, wd), ent: null, dist: wd };
  return null;
}
function fireSniper() {
  if (P.fireCd > 0 || P.reloadT > 0 || vm.equip < 1 || vm.boltT < 1) return;
  const W = SNIPERS[P.weapon];
  if (P.ammo <= 0) { startReload(); return; }
  P.ammo--; P.fireCd = W.cd; vm.inspectT = 1;
  const dir = camFwd();
  if (!P.scoped) {   // hip fire is inaccurate
    const sp = 0.045 + Math.min(0.05, P.vel.length() * 0.002);
    dir.add(new V3(rand(-sp, sp), rand(-sp, sp), rand(-sp, sp))).normalize();
  }
  const from = camera.position.clone();
  const hit = shootRay(from, dir, 500);
  const end = hit ? hit.point.clone() : from.clone().addScaledVector(dir, 500);
  const muzzle = P.scoped ? camera.localToWorld(new V3(0, -0.12, -0.5)) : vmToWorld(vm.guns[P.weapon].userData.parts.muzzle);
  tracer(muzzle, end, W.tracer); sfx(P.weapon, 1);
  if (ONLINE && room) room.send('shot', { a: muzzle.toArray(), b: end.toArray(), w: P.weapon });
  if (hit) {
    impact(hit.point, W.tracer);
    if (hit.ent) {
      const head = hit.part === 'head';
      dealDamage(hit.ent, head ? 150 : hit.part === 'leg' ? W.leg : W.body, P, P.weapon, head, null, hit.part);
    }
  }
  P.pitch = Math.min(1.55, P.pitch + (P.scoped ? 0.03 : 0.055));
  vm.recoilV += 9; vm.flashT = 0.05;
  P.rescope = P.scoped; P.scoped = false;
  if (P.ammo > 0) vm.boltT = 0.0001; else setTimeout(() => startReload(), 350);
}
function swingKnife() {
  if (P.knifeCd > 0 || vm.equip < 1) return;
  P.knifeCd = 0.42; vm.swing = 1; sfx('knife', 0.8);
  const f = camFwd(), eye = camera.position;
  let best = null, bd = 3.2;
  for (const e of allEnts()) {
    if (e === P || !e.alive) continue;
    const c = e.pos.clone(); c.y += 1.1;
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
  const hit = shootRay(from, dir, 120);
  sfx('hook', 0.7); vm.hookT = 1;
  if (!hit) { P.grappleCd = 0.35; missRope(dir); return; }
  P.grapple = { point: hit.point.clone(), ent: hit.ent || null, t: 0, shoot: 0 };
  P.airJumps = 1; P.sliding = 0;
  setTimeout(() => sfx('hookhit', 0.7), 60);
  burst(hit.point, beamColor(), 10);
  if (ONLINE && room) room.send('fx', { t: 'hook' });
}
function releaseGrapple(e) {
  if (!e.grapple) return;
  e.grapple = null; e.grappleCd = e === P ? 0.5 : rand(1.5, 2.5);
  hideRope(e.rope);
}
let missT = 0; const missDir = new V3();
function missRope(dir) { missT = 0.25; missDir.copy(dir); }

function grapplePhysics(e, dt) {
  const g = e.grapple; if (!g) return;
  if (g.ent) { if (!g.ent.alive) { releaseGrapple(e); return; } g.point.copy(g.ent.pos); g.point.y += 1.2; }
  g.shoot = Math.min(1, (g.shoot || 0) + dt / 0.08);
  if (g.shoot < 1) return;                      // rope still flying
  const to = g.point.clone().sub(eyePos(e)); const d = to.length();
  g.t += dt;
  if (d < (g.ent ? 1.6 : 2.4) || g.t > 3) {
    if (g.t <= 3 && !g.ent) { e.vel.multiplyScalar(0.3); e.vel.y = Math.max(e.vel.y, 7); }
    releaseGrapple(e); return;
  }
  to.divideScalar(d);
  if (d < 7) e.vel.multiplyScalar(1 - Math.min(0.9, 5 * dt));
  e.vel.addScaledVector(to, (g.ent ? 85 : 72) * dt);
  e.vel.y += GRAV * 0.45 * dt;
  const sp = e.vel.length(); if (sp > 50) e.vel.multiplyScalar(50 / sp);
}

// ---------------------------------------------------------------- damage / kills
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
function onHurt() { $('dmg').style.opacity = 1; setTimeout(() => $('dmg').style.opacity = 0, 180); sfx('hurt', 0.8); }
const WICON = { frost: '❄️', magma: '🔥', knife: '🔪', kick: '🦶', void: '🌊' };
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
    session.coins += c; save.coins += c; persist(); refreshCoins();
    sfx('kill', 1);
    centerMsg(`${head ? 'KAFADAN! ' : ''}${esc(victimName)} ELENDİ <small>+${c} 🪙</small>`, 1.6);
  }
  if (victimIsMe) centerMsg(killerName && !killerIsMe ? `${esc(killerName)} seni ${weapon === 'void' ? 'denize uçurdu' : 'indirdi'}!<small>Yeniden doğuyorsun…</small>` : `Denize düştün!<small>Yeniden doğuyorsun…</small>`, 3);
}
function killEnt(victim, killer, weapon, head) {
  victim.alive = false; victim.deaths++; victim.respawnT = 3; releaseGrapple(victim); victim.hp = 0;
  if (killer && killer !== victim) { killer.kills++; if (head) killer.heads++; }
  announceKill(killer?.name, victim.name, weapon, head, killer === P, victim === P);
  if (victim === P) P.scoped = false;
  if (killer && killer.kills >= KILL_LIMIT) endMatch();
}
function spawnEnt(e, idx) {
  const sp = SPAWNS[idx ?? Math.floor(Math.random() * SPAWNS.length)];
  e.pos.set(sp.x + rand(-1.5, 1.5), sp.y + 0.3, sp.z + rand(-1.5, 1.5)); e.vel.set(0, 0, 0);
  e.hp = 100; e.alive = true; e.inv = 1.5; e.grapple = null; e.kicking = 0; e.sliding = 0; e.lastHitBy = null;
  e.yaw = Math.atan2(sp.x, sp.z);
  if (e === P) {
    P.ammoOf = { frost: SNIPERS.frost.mag, magma: SNIPERS.magma.mag }; P.ammo = isSniper(P.weapon) ? P.ammoOf[P.weapon] : 0;
    P.reloadT = 0; P.pitch = 0; P.scoped = false; vm.equip = 0; vm.reloadT = 1; vm.boltT = 1;
  }
}

// ---------------------------------------------------------------- effects
const fx = [];
const worldParticles = new Particles(scene, 220);
function tracer(a, b, color) {
  const m = new THREE.Mesh(BEAM_GEO, beamMaterial(color)); m.frustumCulled = false;
  setBeam(m, a, b, 0.05); scene.add(m); fx.push({ m, life: 0.3, max: 0.3 });
}
function burst(p, color, n = 14, speed = 6) {
  for (let i = 0; i < n; i++) worldParticles.spawn({ pos: p, vel: new V3(rand(-1, 1), rand(-0.5, 1.2), rand(-1, 1)).multiplyScalar(speed), life: rand(0.25, 0.5), size: rand(0.15, 0.35), size1: 0.02, color, gravity: 12 });
}
function impact(p, color) {
  burst(p, color, 12, 5);
  worldParticles.spawn({ pos: p, vel: new V3(0, 0.6, 0), life: 0.9, size: 0.4, size1: 1.6, color: 0x9aa3ab, additive: false, opacity: 0.5 });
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
const vmToWorld = (obj) => { const p = new V3(); obj.getWorldPosition(p); return camera.localToWorld(p); };
let hitmT = 0;
function hitMarker(head) { $('hitm').classList.toggle('head', !!head); hitmT = 0.25; sfx(head ? 'head' : 'hit', 0.9); }
let centerT = 0;
function centerMsg(html, t) { $('center').innerHTML = html; centerT = t; }

// ---------------------------------------------------------------- player update
function updatePlayer(dt) {
  P.fireCd -= dt; P.knifeCd -= dt; P.kickCd -= dt; P.grappleCd -= dt; P.slideCd -= dt;
  if (P.inv > 0) P.inv -= dt;
  if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0 && isSniper(P.weapon)) { P.ammo = SNIPERS[P.weapon].mag; P.ammoOf[P.weapon] = P.ammo; } }
  if (!P.alive) return;
  P.scoped = rmb && isSniper(P.weapon) && P.reloadT <= 0 && vm.boltT >= 1 && vm.equip >= 1 && vm.ads > 0.8;

  const f = flatFwd(P.yaw), r = new V3(-f.z, 0, f.x);
  const wish = new V3();
  if (keys.KeyW) wish.add(f); if (keys.KeyS) wish.sub(f);
  if (keys.KeyD) wish.add(r); if (keys.KeyA) wish.sub(r);
  if (wish.lengthSq() > 0) wish.normalize();
  const speed = P.weapon === 'knife' ? 11.5 : rmb ? 5.5 : 9;
  if (P.sliding > 0) {
    P.sliding -= dt;
    P.vel.x *= 1 - 1.4 * dt; P.vel.z *= 1 - 1.4 * dt;
    if (!P.onGround && P.sliding < 0.5) P.sliding = 0;
  } else if (P.onGround && P.kicking <= 0) {
    const k = Math.min(1, 14 * dt);
    P.vel.x += (wish.x * speed - P.vel.x) * k; P.vel.z += (wish.z * speed - P.vel.z) * k;
    P.airJumps = 1;
  } else {
    const hs = Math.hypot(P.vel.x, P.vel.z);
    P.vel.x += wish.x * 18 * dt; P.vel.z += wish.z * 18 * dt;
    const hs2 = Math.hypot(P.vel.x, P.vel.z), cap = Math.max(hs, speed);
    if (hs2 > cap) { P.vel.x *= cap / hs2; P.vel.z *= cap / hs2; }
    P.vel.x *= 1 - 0.15 * dt; P.vel.z *= 1 - 0.15 * dt;
  }
  P.vel.y -= GRAV * dt;
  grapplePhysics(P, dt);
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
    else killEnt(P, P.lastHitBy && now() - P.lastHitTime < 6 ? P.lastHitBy : null, 'void', false);
  }
}

// ---------------------------------------------------------------- bots (offline)
function makeBots(n) {
  for (const b of bots) removeBody(b);
  bots = [];
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  for (let i = 0; i < n; i++) {
    const b = new Ent(names[i % names.length], { bot: true });
    b.weapon = Math.random() < 0.5 ? 'frost' : 'magma'; b.gun = b.weapon;
    attachBody(b, BOT_COLORS[i % BOT_COLORS.length]);
    b.rope = makeRope(BEAMS[(i % (BEAMS.length - 1)) + 1].color);
    b.think = 0; b.aim = 0; b.shootCd = rand(1, 3); b.travelT = rand(2, 6); b.goal = null; b.strafe = rand(0, 6); b.stuckT = 0;
    b.reaction = rand(0.9, 1.7) / save.diff;
    bots.push(b); spawnEnt(b);
  }
}
function platUnder(e) {
  for (const b of walkables) if (b.max.y > 1 && e.pos.x > b.min.x && e.pos.x < b.max.x && e.pos.z > b.min.z && e.pos.z < b.max.z && Math.abs(e.pos.y - b.max.y) < 0.3) return b;
  return null;
}
const roofs = walkables.filter(w => w.max.y > 5 && (w.max.x - w.min.x) > 6 && (w.max.z - w.min.z) > 6);
const roofPoint = (w) => new V3(rand(w.min.x + 2, w.max.x - 2), w.max.y, rand(w.min.z + 2, w.max.z - 2));
function pickStreetGoal(b) {
  const near = CITYDATA.streetPts.filter(p => p.distanceTo(b.pos) < 34 && p.distanceTo(b.pos) > 6);
  return (near.length ? near[Math.floor(Math.random() * near.length)] : CITYDATA.streetPts[Math.floor(Math.random() * CITYDATA.streetPts.length)]).clone();
}
function botGrappleTo(b, roof) {
  const p = new V3(clamp(b.pos.x, roof.min.x + 1.5, roof.max.x - 1.5), roof.max.y + 2.5, clamp(b.pos.z, roof.min.z + 1.5, roof.max.z - 1.5));
  b.grapple = { point: p, ent: null, t: 0, shoot: 0 }; b.goal = null; b.vel.y = Math.max(b.vel.y, 6);
  if (p.distanceTo(camera.position) < 70) sfx('hook', distVol(b.pos) * 0.5);
}
function updateBot(b, dt) {
  if (!b.alive) { b.respawnT -= dt; if (b.respawnT <= 0 && state === 'playing') spawnEnt(b); return; }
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

  // travel between rooftops / streets with the grapple
  if (b.onGround && !b.grapple && b.grappleCd <= 0 && (b.travelT <= 0 || b.stuckT > 1.2)) {
    b.travelT = rand(5, 11); b.stuckT = 0;
    const opts = roofs.filter(w => w !== plat && Math.hypot((w.min.x + w.max.x) / 2 - b.pos.x, (w.min.z + w.max.z) / 2 - b.pos.z) < 75);
    const pick = opts[Math.floor(Math.random() * opts.length)];
    if (pick) {
      const tp = new V3((pick.min.x + pick.max.x) / 2, pick.max.y + 2.5, (pick.min.z + pick.max.z) / 2);
      if (losClear(eye, tp)) botGrappleTo(b, pick); else if (plat) { b.goal = pickStreetGoal(b); }
    }
  }
  // movement
  const want = new V3();
  if (b.goal && !b.grapple) { want.copy(b.goal).sub(b.pos).setY(0); if (want.lengthSq() > 0.5) want.normalize(); else want.set(0, 0, 0); }
  if (b.target && b.onGround) {
    b.strafe += dt;
    const side = flatFwd(b.yaw); want.addScaledVector(new V3(-side.z, 0, side.x), Math.sin(b.strafe * 1.3) * 0.7);
  }
  const spd = b.target ? 5.5 : 8;
  if (b.onGround && b.kicking <= 0) {
    const k = Math.min(1, 10 * dt);
    b.vel.x += (want.x * spd - b.vel.x) * k; b.vel.z += (want.z * spd - b.vel.z) * k;
    if (want.lengthSq() > 0.1 && Math.hypot(b.vel.x, b.vel.z) < 1.2) { b.stuckT += dt; if (Math.random() < 0.08) b.vel.y = 11; } else b.stuckT = Math.max(0, b.stuckT - dt);
    if (b.stuckT > 2.5) { b.goal = pickStreetGoal(b); b.stuckT = 0; }
  } else { b.vel.x *= 1 - 0.2 * dt; b.vel.z *= 1 - 0.2 * dt; }
  b.vel.y -= GRAV * dt;
  grapplePhysics(b, dt);
  collide(b, dt);
  if (b.kicking > 0) b.kicking -= dt;

  // aim / shoot
  if (b.target && b.target.alive) {
    const t = b.target, te = eyePos(t);
    const dx = te.x - eye.x, dz = te.z - eye.z;
    let dy = Math.atan2(-dx, -dz) - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    b.yaw += dy * Math.min(1, 8 * dt);
    b.pitch = Math.atan2(te.y - eye.y, Math.hypot(dx, dz));
    b.aim += dt;
    const dist = te.distanceTo(eye);
    b.weapon = dist < 6 ? 'knife' : b.gun;
    if (dist < 3 && b.shootCd <= 0) {
      b.shootCd = 0.7 / save.diff;
      if (Math.random() < 0.55 * save.diff) dealDamage(t, 60, b, 'knife', false);
      if (b.pos.distanceTo(camera.position) < 40) sfx('knife', distVol(b.pos));
    } else if (b.aim > b.reaction && b.shootCd <= 0 && Math.abs(dy) < 0.3) {
      const W = SNIPERS[b.gun];
      b.shootCd = rand(1.4, 2.4) / Math.sqrt(save.diff) * (W.cd / 1.15);
      b.aim = b.reaction * 0.35;
      let p = 0.62 - dist / 260 - t.vel.length() * 0.012;
      if (b.grapple) p -= 0.15; if (!b.onGround) p -= 0.08; if (t === P && P.grapple) p -= 0.1;
      p = clamp(p * save.diff, 0.06, 0.85);
      const hit = Math.random() < p, head = hit && Math.random() < 0.18 * save.diff;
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
  if (b.pos.y < VOID_Y) killEnt(b, b.lastHitBy && now() - b.lastHitTime < 6 ? b.lastHitBy : null, 'void', false);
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
      if (s.hp < lastSnapHp - 1 && P.alive) onHurt();
      lastSnapHp = s.hp; P.hp = s.hp; P.kills = s.kl; P.deaths = s.d;
      continue;
    }
    seen.add(s.id);
    let r = remotes.get(s.id);
    if (!r) {
      r = new Ent(s.n, { rid: s.id }); r.target = new V3(s.x, s.y, s.z); r.pos.copy(r.target);
      attachBody(r, BOT_COLORS[remotes.size % BOT_COLORS.length]);
      r.rope = makeRope(beamColor(s.s)); r.onGround = true;
      remotes.set(s.id, r);
    }
    const prev = r.target.clone();
    r.target.set(s.x, s.y, s.z);
    r.vel.copy(r.target).sub(prev).multiplyScalar(20);
    if (!r.alive && s.a) { r.pos.copy(r.target); r.char.deadT = 0; }
    r.alive = s.a; r.hp = s.hp; r.kills = s.kl; r.deaths = s.d;
    r.tyaw = s.yaw; r.pitch = s.pi; r.weapon = s.w; r.netG = s.g; r.onGround = Math.abs(r.vel.y) < 0.5;
    r.sliding = s.sl ? 0.2 : 0;
    if (s.k) r.kicking = 0.2;
  }
  for (const [id, r] of remotes) if (!seen.has(id)) { removeBody(r); remotes.delete(id); }
}
function updateRemotes(dt) {
  const k = 1 - Math.exp(-14 * dt);
  for (const r of remotes.values()) {
    r.pos.lerp(r.target, k);
    let dy = (r.tyaw || 0) - r.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.yaw += dy * k;
    if (r.kicking > 0) r.kicking -= dt;
    r.grapple = r.netG && r.alive ? { point: new V3().fromArray(r.netG), shoot: 1 } : null;
  }
}
function netSend(dt) {
  if (!room || !P.alive) return;
  netSendT -= dt; if (netSendT > 0) return; netSendT = 0.05;
  room.send('st', {
    x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, w: P.weapon,
    g: P.grapple ? P.grapple.point.toArray() : null, k: P.kicking > 0, sc: P.scoped, sl: P.sliding > 0,
  });
}

// ---------------------------------------------------------------- screens / flow
const SCREENS = ['menu', 'shop', 'settings', 'help', 'pause', 'end'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
function refreshCoins() { for (const id of ['coins', 'coins2', 'coins3']) if ($(id)) $(id).textContent = save.coins.toLocaleString('tr-TR'); }
function renderShop() {
  refreshCoins();
  const box = $('skins'); box.innerHTML = '';
  BEAMS.forEach((s, i) => {
    const owned = save.owned.includes(i), eq = save.beam === i;
    const hex = '#' + s.color.toString(16).padStart(6, '0');
    const d = document.createElement('div'); d.className = 'skin' + (eq ? ' eq' : '');
    d.innerHTML = `<div class="beam" style="--c:${hex}"></div><b>${s.name}</b><br><small>${owned ? 'Sahipsin' : '🪙 ' + s.price}</small>`;
    const btn = document.createElement('button');
    btn.textContent = eq ? 'Kuşanıldı' : owned ? 'Kuşan' : 'Satın al';
    btn.disabled = eq || (!owned && save.coins < s.price);
    btn.onclick = () => {
      if (!owned) { save.coins -= s.price; save.owned.push(i); }
      save.beam = i; persist();
      P.rope.material.uniforms.color.value.set(beamColor()); P.rope.userData.tip.material.color.set(beamColor());
      renderShop();
    };
    d.appendChild(btn); box.appendChild(d);
  });
}
function bindSettings() {
  const bind = (id, key, fmt = (v) => v) => {
    const el = $(id); el.value = save[key];
    const upd = () => { save[key] = Number(el.value); if ($(id + '-v')) $(id + '-v').textContent = fmt(save[key]); persist(); };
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
  session = { kills: 0, heads: 0, coins: 0 }; refreshSlots(); refreshCoins();
}
function enterMatch() {
  resetHud(); show(null); state = 'playing'; P.weapon = 'knife'; setWeapon('frost'); lock();
}
function startOffline() {
  ONLINE = false; matchOver = false; matchT = MATCH_TIME = 300; KILL_LIMIT = 20;
  for (const r of remotes.values()) removeBody(r); remotes.clear();
  makeBots(save.bots);
  P.kills = P.deaths = P.heads = 0; P.name = save.name || 'Sen';
  spawnEnt(P); enterMatch();
  centerMsg(`İLK ${KILL_LIMIT} LEŞE ULAŞAN KAZANIR!<small>E: Kanca · F: Tekme · C: Kayma · Sağ tık: Dürbün</small>`, 3.5);
}
async function startOnline() {
  $('btn-online').disabled = true;
  const ok = await connectOnline();
  $('btn-online').disabled = false;
  if (!ok) return;
  for (const b of bots) removeBody(b); bots = [];
  P.kills = P.deaths = 0; lastSnapHp = 100;
  spawnEnt(P); enterMatch();
  centerMsg('ONLINE ARENADASIN!<small>Kancanı at, çatılara çık, avlan</small>', 3);
}
function quitToMenu() {
  if (room) { const r = room; room = null; ONLINE = false; r.leave(); }
  for (const r of remotes.values()) removeBody(r); remotes.clear();
  for (const b of bots) removeBody(b); bots = [];
  hideRope(P.rope);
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
  return allEnts().map(e => ({ name: e === P ? (save.name || 'Sen') : e.name, kills: e.kills, deaths: e.deaths, me: e === P })).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
}
function endMatch() { if (matchOver) return; matchOver = true; showEnd(currentBoard(), false); }
function showEnd(board, online) {
  state = 'ended';
  if (online) board = board.map(b => ({ ...b, me: b.id === myId }));
  const winner = board[0], iWon = winner && winner.me;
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

// ---------------------------------------------------------------- HUD
let ICONS = {};
function refreshSlots() {
  const order = [['frost', '1'], ['magma', '2'], ['knife', '3']];
  $('slots').innerHTML = order.map(([id, k]) => {
    const name = id === 'knife' ? 'BIÇAK' : SNIPERS[id].name;
    return `<div class="slot ${P.weapon === id ? 'on' : ''} s-${id}"><img src="${ICONS[id] || ''}"><span class="nm">${name}</span><span class="key">${k}</span></div>`;
  }).join('');
}
function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
let chipsT = 0;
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
  $('ammotxt').innerHTML = P.weapon === 'knife' ? '∞' : P.reloadT > 0 ? '<small>DOLDURULUYOR</small>' : `${P.ammo}<small>/∞</small>`;
  const gReady = P.grappleCd <= 0 && !P.grapple;
  $('h-grapple').classList.toggle('cd', !gReady);
  $('h-kick').classList.toggle('cd', P.kickCd > 0);
  $('h-slide').classList.toggle('cd', P.slideCd > 0);
  $('scope').classList.toggle('on', P.scoped && P.alive);
  $('scope').style.setProperty('--sc', '#' + SNIPERS[isSniper(P.weapon) ? P.weapon : 'frost'].color.toString(16).padStart(6, '0'));
  $('cross').style.display = P.scoped ? 'none' : 'block';
  // grapple-range indicator under the crosshair
  let inRange = false;
  if (gReady && state === 'playing') inRange = rayBoxes(boxes, camera.position, camFwd(), 120) < 120;
  $('cross').classList.toggle('hook', inRange);
  $('board').classList.toggle('hidden', !keys.Tab);
  if (keys.Tab) $('board').innerHTML = boardRows(board);
  hitmT -= dt; $('hitm').style.opacity = hitmT > 0 ? 1 : 0;
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center').innerHTML = ''; }
}

// ---------------------------------------------------------------- camera + viewmodel animation
function updateCamera(dt) {
  const target = P.scoped ? 16 : save.fov + (P.grapple ? 8 : 0) + (P.sliding > 0 ? 6 : 0);
  camera.fov += (target - camera.fov) * Math.min(1, 12 * dt); camera.updateProjectionMatrix();
  const eyeH = P.sliding > 0 ? 1.0 : EYE;
  P.eyeH = (P.eyeH ?? EYE) + (eyeH - (P.eyeH ?? EYE)) * Math.min(1, 12 * dt);
  if (P.alive) camera.position.set(P.pos.x, P.pos.y + P.eyeH, P.pos.z);
  else camera.position.y += (P.pos.y + EYE + 6 - camera.position.y) * Math.min(1, 2 * dt);
  camera.rotation.set(P.pitch, P.yaw, P.sliding > 0 ? 0.06 : 0);
  camera.updateMatrixWorld();
}
const GRIP_R = new V3(0.0, -0.07, 0.02), ELBOW_R = new V3(0.2, -0.38, 0.3);
function updateViewmodel(dt, t) {
  const w = P.weapon, gun = vm.guns[w], parts = gun && gun.userData.parts;
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (P.onGround && P.sliding <= 0) vm.bob += hs * dt * 1.15;
  vm.swayX *= 1 - Math.min(1, 7 * dt); vm.swayY *= 1 - Math.min(1, 7 * dt);
  // recoil spring
  vm.recoilV -= vm.recoil * 160 * dt; vm.recoilV *= 1 - Math.min(1, 14 * dt); vm.recoil += vm.recoilV * dt;
  vm.equip = Math.min(1, vm.equip + dt / 0.45);
  vm.swing = Math.max(0, vm.swing - dt * 3.2);
  if (vm.boltT < 1) vm.boltT = Math.min(1, vm.boltT + dt / 0.75);
  if (vm.reloadT < 1) vm.reloadT = Math.min(1, vm.reloadT + dt / 2.1);
  if (vm.inspectT < 1) vm.inspectT = Math.min(1, vm.inspectT + dt / 2.6);
  vm.hookT = Math.max(0, vm.hookT - dt * 3);
  vm.ads += ((rmb && isSniper(w) && !busy() ? 1 : 0) - vm.ads) * Math.min(1, 16 * dt);

  const k = Math.min(1, hs / 9), onG = P.onGround && P.sliding <= 0;
  const bobX = Math.sin(vm.bob) * 0.014 * k * (onG ? 1 : 0), bobY = Math.abs(Math.cos(vm.bob)) * 0.016 * k * (onG ? 1 : 0);
  const breathe = Math.sin(t * 1.6) * 0.003;
  vm.root.position.set(vm.swayX + bobX * (1 - vm.ads), vm.swayY - bobY * (1 - vm.ads) + breathe, 0);
  vm.root.rotation.z = P.sliding > 0 ? 0.25 : 0;
  vm.root.visible = P.alive && !P.scoped;

  // --- hold position (hip / ADS / equip / reload / inspect / bolt)
  const pos = HIP.clone().lerp(ADS, smooth(vm.ads));
  const rot = new THREE.Euler(0, 0.035 * (1 - vm.ads), 0);
  const eq = 1 - smooth(vm.equip);
  pos.y -= eq * 0.35; rot.x -= eq * 0.9;
  pos.z += vm.recoil * 0.06; rot.x += vm.recoil * 0.12;
  if (!P.onGround) { pos.y += 0.02; rot.x += 0.05; }
  if (P.sliding > 0) { pos.y -= 0.04; rot.z += 0.35; }
  if (vm.boltT < 1) { const b = bump(vm.boltT, 0.05, 0.95); rot.z += b * 0.28; pos.x -= b * 0.03; rot.x += b * 0.05; }
  if (vm.reloadT < 1) {
    const r = bump(vm.reloadT, 0.0, 0.85);
    rot.z += r * 0.32; rot.x += r * 0.1; rot.y += r * 0.12; pos.y += r * 0.02; pos.x -= r * 0.04;
  }
  if (vm.inspectT < 1) {
    const it = vm.inspectT, a = bump(it, 0, 1);
    pos.x -= a * 0.12; pos.y += a * 0.05; pos.z += a * 0.05;
    rot.y += Math.sin(seg(it, 0.05, 0.55) * Math.PI) * 1.25;
    rot.z += Math.sin(seg(it, 0.45, 0.95) * Math.PI) * 0.9; rot.x += Math.sin(seg(it, 0.45, 0.95) * Math.PI) * 0.35;
  }
  if (w === 'knife') {
    const s = vm.swing, sw = Math.sin(s * Math.PI);
    pos.set(0.22 - sw * 0.2, -0.2 + sw * 0.07, -0.42 - sw * 0.14);
    rot.set(-0.15 - sw * 0.6, 0.35 + sw * 1.1, -0.35);
    pos.y -= eq * 0.3;
  }
  vm.hold.position.copy(pos); vm.hold.rotation.copy(rot);

  // --- bolt cycle + magazine animation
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
    // magazine: drop out, come back with the left hand
    if (vm.reloadT < 1) {
      const rt = vm.reloadT;
      const out = seg(rt, 0.12, 0.3), back = seg(rt, 0.42, 0.6);
      parts.mag.visible = !(out >= 0.95 && back <= 0);
      if (back > 0) parts.mag.position.set(parts.magHome.x, parts.magHome.y - (1 - smooth(back)) * 0.22, parts.magHome.z + (1 - back) * 0.04);
      else parts.mag.position.set(parts.magHome.x, parts.magHome.y - out * out * 0.6, parts.magHome.z);
      if (rt > 0.12 && !vm.magSfx1) { vm.magSfx1 = true; sfx('magout', 0.8); }
      if (rt > 0.58 && !vm.magSfx2) { vm.magSfx2 = true; sfx('magin', 0.9); }
    } else { parts.mag.position.copy(parts.magHome); parts.mag.visible = true; vm.magSfx1 = vm.magSfx2 = false; }
  }

  // --- right arm: grip, or reach to the bolt knob during the bolt cycle
  vm.armR.visible = true;
  if (w === 'knife') placeArm(vm.armR, new V3(0, 0.005, 0.07), new V3(0.12, -0.28, 0.42), 0.2);
  else {
    const hand = GRIP_R.clone();
    const bt = vm.boltT < 1 ? vm.boltT : vm.reloadT < 1 ? seg(vm.reloadT, 0.72, 0.98) : 1;
    if (bt < 1 && parts) {
      const reach = smooth(seg(bt, 0.0, 0.15)) - smooth(seg(bt, 0.82, 1));
      const knob = new V3(0.085, -0.03, 0).applyEuler(parts.bolt.rotation).add(parts.bolt.position);
      hand.lerp(knob.add(new V3(0.03, -0.01, 0.04)), reach);
    }
    placeArm(vm.armR, hand, hand.clone().add(ELBOW_R), 0.3);
  }

  // --- left arm with the gauntlet: idle low-left, raise to fire the grapple, fetch the magazine on reload
  const lh = new V3(-0.34, -0.36, -0.78), le = new V3(-0.46, -0.72, -0.32);
  const g = P.grapple ? 1 : vm.hookT;
  if (g > 0) { lh.lerp(new V3(-0.16, -0.17, -0.85), smooth(Math.min(1, g))); le.lerp(new V3(-0.38, -0.55, -0.4), smooth(Math.min(1, g))); }
  if (vm.reloadT < 1 && parts) {
    const fetch = smooth(seg(vm.reloadT, 0.25, 0.42)) - smooth(seg(vm.reloadT, 0.62, 0.78));
    const magW = new V3(); parts.mag.getWorldPosition(magW); vm.root.worldToLocal(magW);
    lh.lerp(magW.add(new V3(-0.02, -0.06, 0.02)), fetch); le.lerp(new V3(-0.2, -0.55, -0.15), fetch);
  }
  placeArm(vm.armL, lh, le, -0.4);
  vm.gauntlet.userData.core.emissiveIntensity = 1.6 + Math.sin(t * 6) * 0.5 + (P.grapple ? 2 : 0);
  vm.gauntlet.userData.tipGlow.material.opacity = P.grappleCd <= 0 ? 0.9 : 0.2;

  // --- kick leg
  vm.leg.visible = P.kicking > 0; vm.leg.rotation.x = -0.3;

  // --- muzzle flash
  vm.flashT = (vm.flashT || 0) - dt;
  if (vm.flashT > 0 && parts) {
    parts.muzzle.getWorldPosition(vm.flash.position); vm.flash.visible = true;
    vm.flash.material.rotation = Math.random() * 6; vm.flash.scale.setScalar(rand(0.25, 0.4));
    vm.flash.material.color.set(SNIPERS[w].color).lerp(new THREE.Color(0xffffff), 0.5);
    vmFlashLight.position.copy(vm.flash.position); vmFlashLight.intensity = 6; vmFlashLight.color.set(SNIPERS[w].color);
  } else { vm.flash.visible = false; vmFlashLight.intensity = 0; }

  // --- weapon particles
  if (parts && vm.root.visible) {
    vm.emitAcc += dt;
    const rate = w === 'frost' ? 1 / 30 : 1 / 40;
    while (vm.emitAcc > rate) {
      vm.emitAcc -= rate;
      const pt = parts.emit[Math.floor(Math.random() * parts.emit.length)].clone();
      pt.x += rand(-0.02, 0.02); pt.z += rand(-0.04, 0.04);
      gun.localToWorld(pt);
      if (w === 'frost') {
        if (Math.random() < 0.6) vm.particles.spawn({ pos: pt, vel: new V3(rand(-0.03, 0.03), rand(0.02, 0.07), rand(-0.02, 0.02)), life: rand(0.8, 1.4), size: 0.03, size1: 0.1, color: 0xbfefff, opacity: 0.35 });
        else vm.particles.spawn({ pos: pt, tex: 'flake', vel: new V3(rand(-0.05, 0.05), rand(0.0, 0.05), rand(-0.03, 0.03)), life: rand(1, 1.6), size: rand(0.012, 0.02), color: 0xffffff, spin: rand(-3, 3), gravity: 0.02 });
      } else {
        if (Math.random() < 0.75) vm.particles.spawn({ pos: pt, vel: new V3(rand(-0.04, 0.04), rand(0.06, 0.16), rand(-0.03, 0.03)), life: rand(0.5, 0.9), size: rand(0.008, 0.014), size1: 0.002, color: Math.random() < 0.5 ? 0xffa030 : 0xff5a10 });
        else vm.particles.spawn({ pos: pt, vel: new V3(rand(-0.02, 0.02), rand(0.04, 0.08), 0), life: rand(1, 1.5), size: 0.03, size1: 0.11, color: 0x3a302b, additive: false, opacity: 0.3 });
      }
    }
  }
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
  if (!vm.gauntlet) return;
  // player rope from the gauntlet claw (extends quickly when fired)
  const clawW = vmToWorld(vm.gauntlet.userData.claw);
  if (P.grapple && P.alive) {
    const g = P.grapple; const end = clawW.clone().lerp(g.point, g.shoot ?? 1);
    setBeam(P.rope, clawW, end, Math.min(0.09, 0.03 + clawW.distanceTo(end) * 0.0015));
    P.rope.userData.tip.position.copy(end); P.rope.userData.tip.visible = true;
  } else if (missT > 0) {
    missT -= dt; const end = camera.position.clone().addScaledVector(missDir, 120 * (1 - missT / 0.25) + 3);
    setBeam(P.rope, clawW, end, 0.05); P.rope.userData.tip.position.copy(end); P.rope.userData.tip.visible = true;
  } else hideRope(P.rope);
  P.rope.material.uniforms.time.value = t;
  for (const e of allEnts()) {
    if (e === P || !e.rope) continue;
    if (e.grapple && e.alive) {
      const hand = e.pos.clone(); hand.y += 1.55;
      const end = hand.clone().lerp(e.grapple.point, e.grapple.shoot ?? 1);
      setBeam(e.rope, hand, end, 0.07); e.rope.userData.tip.position.copy(end); e.rope.userData.tip.visible = true;
      e.rope.material.uniforms.time.value = t;
    } else hideRope(e.rope);
  }
}

// ---------------------------------------------------------------- boot + loop
async function boot() {
  $('loading').textContent = 'Karakter yükleniyor…';
  try {
    await loadCharacter('models/character.glb');
  } catch (e) { console.error(e); $('loading').textContent = 'Karakter yüklenemedi: ' + e.message; return; }
  gunTemplates = { frost: buildSniper('frost', { lite: true }), magma: buildSniper('magma', { lite: true }), knife: buildKnife() };
  setupViewmodel();
  ICONS = { frost: renderIcon(renderer, buildSniper('frost')), magma: renderIcon(renderer, buildSniper('magma')), knife: renderIcon(renderer, buildKnife(), 160, 60) };
  $('loading').textContent = ''; $('btn-online').disabled = false; $('btn-bots').disabled = false;
  state = 'menu';
  // menu showcase character
  menuChar = new Ent('');
  menuChar.char = createCharacter(menuChar, {}); scene.add(menuChar.char.g);
  const g = gunTemplates.frost.clone(true); g.position.set(0, 0, -0.12); menuChar.char.aim.add(g);
  menuChar.pos.set(-2.5, 0.55, 9.5);   // central plaza, in front of the fountain
  menuChar.char.g.position.copy(menuChar.pos);
}
let menuChar = null;
window.__hss = { P, get bots() { return bots; }, get remotes() { return remotes; }, get state() { return state; }, attack: () => attack(), vm, scene, camera, get menuChar() { return menuChar; },
  // dev helper: render one frame at a given size and return a PNG data URL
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
      camera.position.set(c.x - 1.3 + sw, c.y + 1.55, c.z + 3.1);
      camera.lookAt(c.x - 1.15, c.y + 1.15, c.z);
    } else { camera.position.set(Math.cos(a) * 140, 70, Math.sin(a) * 140); camera.lookAt(0, 10, 0); }
  }
  if (menuChar && state !== 'menu' && state !== 'loading') menuChar.char.g.visible = false;
  for (const e of allEnts()) if (e !== P) animBody(e, dt);
  if (inGame) { updateCamera(dt); updateViewmodel(dt, t); }
  updateRopes(dt, t); updateFx(dt, t);
  if (inGame) updateHud(dt);
  renderer.setClearColor(0xbfe3ff, 1);
  renderer.clear();
  renderer.render(scene, camera);
  if (inGame) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
loop();
boot();
