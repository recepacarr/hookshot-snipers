// Procedural weapons: 5 sniper rifles, 5 knives, the grapple launcher and first-person arms.
// Gun space: origin at the pistol-grip top, forward = -Z, up = +Y, units = metres.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const V3 = THREE.Vector3;

// ------------------------------------------------------------------ catalogue
export const SNIPERS = {
  frost:  { id: 'frost',  name: 'BUZKIRAN', color: 0x6fe4ff, tracer: 0x9ff3ff, mag: 5, cd: 1.15, body: 90,  leg: 60, price: 0,    bolt: 0.75, desc: 'Dengeli, sert vuruş' },
  magma:  { id: 'magma',  name: 'MAGMA',    color: 0xff7a1a, tracer: 0xffa040, mag: 7, cd: 0.8,  body: 75,  leg: 55, price: 0,    bolt: 0.6,  desc: 'Hızlı atış, büyük şarjör' },
  volt:   { id: 'volt',   name: 'VOLTAJ',   color: 0xffd21f, tracer: 0xfff27a, mag: 6, cd: 0.9,  body: 85,  leg: 58, price: 400,  bolt: 0.55, desc: 'Elektrikli, çok hızlı sürgü' },
  toxic:  { id: 'toxic',  name: 'ZEHİR',    color: 0x7dff4a, tracer: 0xb6ff7a, mag: 8, cd: 0.7,  body: 72,  leg: 52, price: 650,  bolt: 0.5,  desc: 'Susturuculu, seri' },
  galaxy: { id: 'galaxy', name: 'GALAKSİ',  color: 0xb06bff, tracer: 0xd7a8ff, mag: 4, cd: 1.3,  body: 100, leg: 66, price: 1000, bolt: 0.85, desc: 'Gövdeden tek atış' },
};
export const KNIVES = {
  knife:    { id: 'knife',    name: 'TAKTİK',        color: 0x6fe4ff, dmg: 60, cd: 0.42, price: 0 },
  karambit: { id: 'karambit', name: 'NEON KARAMBİT', color: 0xff4fd8, dmg: 55, cd: 0.32, price: 200 },
  crystal:  { id: 'crystal',  name: 'BUZ HANÇERİ',   color: 0x9ff3ff, dmg: 65, cd: 0.45, price: 350 },
  cleaver:  { id: 'cleaver',  name: 'LAV SATIRI',    color: 0xff7a1a, dmg: 80, cd: 0.62, price: 500 },
  katana:   { id: 'katana',   name: 'GECE KILICI',   color: 0xb06bff, dmg: 70, cd: 0.5,  price: 750 },
};
export const isSniper = (w) => !!SNIPERS[w];
export const isKnife = (w) => !!KNIVES[w];
export const weaponInfo = (w) => SNIPERS[w] || KNIVES[w];

// ------------------------------------------------------------------ helpers
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// side profile (f = forward, y = up) extruded across X
function profile(pts, width, mat, bevel = 0.006, holes = []) {
  const s = new THREE.Shape(pts.map(([f, y]) => new THREE.Vector2(f, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([f, y]) => new THREE.Vector2(f, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(Math.PI / 2);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
const box = (p, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
const rbox = (p, w, h, d, r, m, x, y, z) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), m); o.position.set(x, y, z); p.add(o); return o; };
const tube = (p, rRear, rFront, f0, f1, m, x = 0, y = 0, seg = 16) => {
  const g = new THREE.CylinderGeometry(rFront, rRear, f1 - f0, seg); g.rotateX(-Math.PI / 2);
  const o = new THREE.Mesh(g, m); o.position.set(x, y, -(f0 + f1) / 2); p.add(o); return o;
};
const ring = (p, r, t, f, m, x = 0, y = 0, seg = 20) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, seg), m); o.position.set(x, y, -f); p.add(o); return o; };

const glowTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
export const GLOW_TEX = glowTex;
const flakeTex = canvasTex(64, 64, (g) => {
  g.translate(32, 32); g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26); g.moveTo(0, -14); g.lineTo(-7, -21); g.moveTo(0, -14); g.lineTo(7, -21); g.stroke(); }
});
const sparkTex = canvasTex(64, 64, (g) => {
  g.translate(32, 32); g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 4); g.lineWidth = i % 2 ? 2 : 4; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 30); g.stroke(); }
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 14); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-14, -14, 28, 28);
});
const ringTex = canvasTex(128, 128, (g) => {
  g.translate(64, 64); g.strokeStyle = '#fff';
  g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 34, 0, 7); g.stroke();
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 20); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill();
});
export const RING_TEX = ringTex;
const flashTex = canvasTex(128, 128, (g) => {
  g.translate(64, 64);
  for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); const gr = g.createLinearGradient(0, 0, 0, -60); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(1, 'rgba(255,180,60,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(-7, 0); g.lineTo(0, -(i % 2 ? 40 : 62)); g.lineTo(7, 0); g.fill(); }
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 26); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill();
});
function sprite(tex, color, size, additive = true) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.scale.setScalar(size); return s;
}
const std = (o) => new THREE.MeshStandardMaterial(o);

// ------------------------------------------------------------------ theme textures
function lavaTextures() {
  const cracks = [];
  for (let i = 0; i < 22; i++) {
    let x = Math.random() * 256, y = Math.random() * 256; const pts = [[x, y]];
    let a = Math.random() * Math.PI * 2;
    for (let k = 0; k < 9; k++) { a += (Math.random() - 0.5) * 1.4; x += Math.cos(a) * 14; y += Math.sin(a) * 14; pts.push([x, y]); }
    cracks.push({ pts, w: 1.5 + Math.random() * 3.5 });
  }
  const drawCracks = (g, color, glow) => {
    g.strokeStyle = color; g.lineJoin = 'round'; g.shadowColor = color; g.shadowBlur = glow;
    for (const c of cracks) { g.lineWidth = c.w; g.beginPath(); c.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
  };
  const map = canvasTex(256, 256, (g) => {
    g.fillStyle = '#2b2522'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) { const v = 25 + Math.random() * 40; g.fillStyle = `rgb(${v},${v * 0.85},${v * 0.8})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
    drawCracks(g, '#ff6a00', 6);
  });
  const em = canvasTex(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); drawCracks(g, '#ffae2a', 10); drawCracks(g, '#ffe7a0', 0); });
  return { map, em };
}
function galaxyTextures() {
  const stars = []; for (let i = 0; i < 260; i++) stars.push([Math.random() * 256, Math.random() * 256, Math.random() < 0.1 ? 2.2 : 1.1]);
  const map = canvasTex(256, 256, (g) => {
    const gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#1a0b3a'); gr.addColorStop(0.5, '#2c0f5c'); gr.addColorStop(1, '#0b1440'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 7; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 30 + Math.random() * 60; const n = g.createRadialGradient(x, y, 0, x, y, r); n.addColorStop(0, i % 2 ? 'rgba(255,80,200,.35)' : 'rgba(90,140,255,.35)'); n.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = n; g.fillRect(0, 0, 256, 256); }
    g.fillStyle = '#fff'; for (const [x, y, s] of stars) g.fillRect(x, y, s, s);
  });
  const em = canvasTex(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; for (const [x, y, s] of stars) g.fillRect(x, y, s, s); });
  return { map, em };
}
function hazardTex(c1, c2) {
  return canvasTex(64, 64, (g) => { g.fillStyle = c1; g.fillRect(0, 0, 64, 64); g.fillStyle = c2; for (let i = -64; i < 128; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 11, 0); g.lineTo(i - 53, 64); g.lineTo(i - 64, 64); g.fill(); } });
}

function themeMaterials(id) {
  switch (id) {
    case 'frost': return {
      body: std({ color: 0xeef4fa, roughness: 0.32, metalness: 0.15 }),
      body2: std({ color: 0xc9dbe8, roughness: 0.35, metalness: 0.3 }),
      trim: std({ color: 0x8ea4b6, roughness: 0.28, metalness: 0.85 }),
      dark: std({ color: 0x27313c, roughness: 0.45, metalness: 0.6 }),
      accent: std({ color: 0x9fe9ff, emissive: 0x2fb6ff, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85, flatShading: true }),
      lens: new THREE.MeshBasicMaterial({ color: 0xa8f4ff }),
    };
    case 'magma': {
      const { map, em } = lavaTextures();
      return {
        body: std({ map, emissiveMap: em, emissive: 0xff6a10, emissiveIntensity: 1.6, roughness: 0.85, metalness: 0.05, flatShading: true }),
        body2: std({ color: 0x3a302b, map, emissiveMap: em, emissive: 0xff5000, emissiveIntensity: 1.0, roughness: 0.9, flatShading: true }),
        trim: std({ color: 0x2b2420, roughness: 0.4, metalness: 0.8 }),
        dark: std({ color: 0x141010, roughness: 0.35, metalness: 0.7 }),
        accent: std({ color: 0xffb040, emissive: 0xff5a00, emissiveIntensity: 2.2, roughness: 0.4, flatShading: true }),
        obsidian: std({ color: 0x120c0b, roughness: 0.08, metalness: 0.6, flatShading: true }),
        lens: new THREE.MeshBasicMaterial({ color: 0xffc070 }),
      };
    }
    case 'volt': {
      const hz = hazardTex('#1c1f26', '#ffd21f'); hz.repeat.set(3, 1);
      return {
        body: std({ color: 0x2e333d, roughness: 0.35, metalness: 0.7 }),
        body2: std({ color: 0xffd21f, roughness: 0.4, metalness: 0.2 }),
        hazard: std({ map: hz, roughness: 0.5, metalness: 0.2 }),
        trim: std({ color: 0xc9ced6, roughness: 0.18, metalness: 0.95 }),
        dark: std({ color: 0x14161b, roughness: 0.4, metalness: 0.6 }),
        copper: std({ color: 0xd2763a, roughness: 0.25, metalness: 0.95 }),
        accent: std({ color: 0xfff6b0, emissive: 0xffd21f, emissiveIntensity: 2.4, roughness: 0.3 }),
        arc: new THREE.MeshBasicMaterial({ color: 0xbfe9ff }),
        lens: new THREE.MeshBasicMaterial({ color: 0xfff27a }),
      };
    }
    case 'toxic': return {
      body: std({ color: 0x1f2a22, roughness: 0.75, metalness: 0.2 }),
      body2: std({ color: 0x3fa34d, roughness: 0.5, metalness: 0.15 }),
      trim: std({ color: 0x5b6660, roughness: 0.3, metalness: 0.85 }),
      dark: std({ color: 0x0f1411, roughness: 0.5, metalness: 0.5 }),
      accent: std({ color: 0xb6ff7a, emissive: 0x5aff2a, emissiveIntensity: 2.0, roughness: 0.2, transparent: true, opacity: 0.9 }),
      glass: std({ color: 0xd8ffe0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28 }),
      lens: new THREE.MeshBasicMaterial({ color: 0xb6ff7a }),
    };
    case 'galaxy': default: {
      const { map, em } = galaxyTextures();
      return {
        body: std({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 0.25, metalness: 0.4 }),
        body2: std({ color: 0x2a1250, roughness: 0.3, metalness: 0.7 }),
        trim: std({ color: 0xe8c66a, roughness: 0.22, metalness: 0.95 }),
        dark: std({ color: 0x120a22, roughness: 0.35, metalness: 0.6 }),
        accent: std({ color: 0xe2c6ff, emissive: 0xa45bff, emissiveIntensity: 2.2, roughness: 0.2, transparent: true, opacity: 0.9, flatShading: true }),
        lens: new THREE.MeshBasicMaterial({ color: 0xd7a8ff }),
      };
    }
  }
}

// silhouettes
const SHAPES = {
  frost:  { stock: 'thumb', barrel: 1.02, hg: 8,  hgR: 0.033, scope: 1.0,  muzzle: 'brake', stockW: 0.056 },
  magma:  { stock: 'thumb2', barrel: 1.02, hg: 8, hgR: 0.035, scope: 1.0,  muzzle: 'brake', stockW: 0.066 },
  volt:   { stock: 'skeleton', barrel: 0.94, hg: 4, hgR: 0.036, scope: 0.9, muzzle: 'coil', stockW: 0.05 },
  toxic:  { stock: 'thumb', barrel: 0.78, hg: 16, hgR: 0.034, scope: 0.92, muzzle: 'suppressor', stockW: 0.06 },
  galaxy: { stock: 'sleek', barrel: 1.12, hg: 8, hgR: 0.031, scope: 1.15, muzzle: 'crown', stockW: 0.052 },
};
const STOCKS = {
  thumb:  { pts: [[-0.1, 0.065], [-0.3, 0.075], [-0.5, 0.085], [-0.53, 0.09], [-0.535, -0.125], [-0.47, -0.135], [-0.34, -0.075], [-0.16, -0.045], [-0.09, -0.005]], holes: [[[-0.15, -0.005], [-0.27, 0.01], [-0.29, -0.035], [-0.16, -0.035]]] },
  thumb2: { pts: [[-0.1, 0.07], [-0.26, 0.095], [-0.46, 0.1], [-0.52, 0.08], [-0.54, -0.13], [-0.44, -0.15], [-0.32, -0.085], [-0.15, -0.05], [-0.09, -0.005]], holes: [[[-0.15, -0.005], [-0.27, 0.01], [-0.29, -0.035], [-0.16, -0.035]]] },
  skeleton: { pts: [[-0.1, 0.068], [-0.52, 0.082], [-0.545, 0.07], [-0.545, -0.12], [-0.5, -0.13], [-0.2, -0.045], [-0.09, -0.005]], holes: [[[-0.14, 0.0], [-0.27, 0.045], [-0.27, -0.03], [-0.17, -0.025]], [[-0.31, 0.05], [-0.5, 0.058], [-0.505, -0.09], [-0.31, -0.04]]] },
  sleek:  { pts: [[-0.1, 0.06], [-0.24, 0.07], [-0.42, 0.095], [-0.55, 0.1], [-0.56, -0.11], [-0.5, -0.12], [-0.36, -0.07], [-0.16, -0.04], [-0.09, -0.005]], holes: [[[-0.15, -0.002], [-0.3, 0.02], [-0.31, -0.03], [-0.16, -0.03]]] },
};

// ------------------------------------------------------------------ sniper
export function buildSniper(id, { lite = false } = {}) {
  const S = SNIPERS[id], sh = SHAPES[id], M = themeMaterials(id);
  const G = new THREE.Group(); G.name = 'sniper_' + id;
  const P = { emit: [], glow: [], mats: M, spin: [] };
  const L = sh.barrel;

  // stock + cheek riser + butt pad
  const st = STOCKS[sh.stock];
  G.add(profile(st.pts, sh.stockW, M.body, 0.008, st.holes));
  rbox(G, sh.stockW * 0.85, 0.024, 0.17, 0.008, M.body2, 0, 0.098, 0.26);
  for (const zz of [0.2, 0.32]) tube(G, 0.009, 0.009, -zz - 0.004, -zz + 0.004, M.trim, 0, 0.085);
  rbox(G, sh.stockW + 0.008, 0.235, 0.032, 0.01, M.dark, 0, -0.018, 0.548);
  for (let i = 0; i < 5; i++) box(G, sh.stockW + 0.01, 0.004, 0.034, M.trim, 0, -0.11 + i * 0.05, 0.548);
  tube(G, 0.006, 0.006, -0.5, -0.49, M.trim, 0, -0.1);                  // sling swivel
  // pistol grip with finger grooves
  G.add(profile([[0.0, -0.012], [0.035, -0.012], [0.03, -0.05], [0.022, -0.07], [0.026, -0.09], [0.016, -0.11], [0.012, -0.15], [-0.032, -0.158], [-0.048, -0.135], [-0.018, -0.02]], 0.044, M.dark, 0.006));
  for (let i = 0; i < 6; i++) box(G, 0.046, 0.003, 0.012, M.trim, 0, -0.04 - i * 0.018, 0.008 + i * 0.004);
  // receiver with chamfers
  G.add(profile([[-0.11, -0.014], [0.3, -0.014], [0.3, 0.062], [0.27, 0.078], [-0.07, 0.078], [-0.11, 0.058]], 0.062, M.trim, 0.006));
  box(G, 0.064, 0.012, 0.26, M.body2, 0, 0.002, -0.08);
  box(G, 0.004, 0.028, 0.09, M.dark, 0.032, 0.04, -0.1);                // ejection port
  for (let i = 0; i < 4; i++) box(G, 0.064, 0.004, 0.01, M.dark, 0, 0.055, 0.06 - i * 0.02);
  // trigger + guard
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0045, 6, 16, Math.PI), M.trim);
  guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, -0.018, -0.05); G.add(guard);
  const trig = box(G, 0.008, 0.032, 0.008, M.dark, 0, -0.03, -0.045); trig.rotation.x = 0.35;
  // rail
  box(G, 0.03, 0.012, 0.36, M.dark, 0, 0.086, -0.11);
  if (!lite) for (let i = 0; i < 17; i++) box(G, 0.034, 0.006, 0.008, M.dark, 0, 0.094, 0.06 - i * 0.021);

  // bolt (animated)
  const bolt = new THREE.Group(); bolt.position.set(0.0, 0.042, 0.02); G.add(bolt);
  tube(bolt, 0.014, 0.014, -0.03, 0.12, M.trim, 0.012, 0);
  const handle = tube(bolt, 0.006, 0.006, 0, 0.07, M.trim); handle.rotation.set(0, Math.PI / 2, -0.4); handle.position.set(0.05, -0.012, -0.0);
  const knob = new THREE.Mesh(id === 'frost' ? new THREE.OctahedronGeometry(0.019, 0) : id === 'galaxy' ? new THREE.OctahedronGeometry(0.018, 1) : new THREE.IcosahedronGeometry(0.017, 0), M.accent);
  knob.position.set(0.085, -0.03, 0); bolt.add(knob);
  P.bolt = bolt; P.boltHome = bolt.position.clone();

  // magazine (animated)
  const mag = new THREE.Group(); mag.position.set(0, -0.012, -0.2); G.add(mag);
  const mg = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.1, 0.085, 2, 0.006), M.dark); mg.position.y = -0.05; mg.rotation.x = -0.12; mag.add(mg);
  box(mag, 0.054, 0.014, 0.09, M.trim, 0, -0.1, 0.006);
  if (!lite) for (let i = 0; i < 3; i++) box(mag, 0.052, 0.004, 0.087, M.trim, 0, -0.03 - i * 0.022, 0.0);
  const magGlow = box(mag, 0.03, 0.05, 0.004, M.accent, 0.026, -0.05, 0); magGlow.rotation.y = Math.PI / 2;
  P.mag = mag; P.magHome = mag.position.clone();

  // handguard
  const hg = tube(G, sh.hgR, sh.hgR * 0.94, 0.29, 0.64, sh.hg === 4 ? M.body2 : M.body, 0, 0.032, sh.hg); hg.rotation.z = Math.PI / sh.hg;
  if (!lite) for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) box(G, 0.005, 0.012, 0.045, id === 'frost' ? M.dark : M.accent, sx * sh.hgR * 0.97, 0.032, -0.34 - i * 0.075);
  for (let i = 0; i < 3; i++) box(G, 0.016, 0.006, 0.05, M.dark, 0, 0.032 - sh.hgR, -0.36 - i * 0.09);
  // barrel + fluting
  tube(G, 0.0135, 0.0125, 0.3, L, M.trim, 0, 0.032, 14);
  if (!lite) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; box(G, 0.003, 0.003, (L - 0.69), M.dark, Math.cos(a) * 0.0128, 0.032 + Math.sin(a) * 0.0128, -(0.66 + L) / 2); }
  // muzzle device
  const md = new THREE.Group(); md.position.set(0, 0.032, -(L + 0.04)); G.add(md);
  if (sh.muzzle === 'suppressor') {
    tube(md, 0.026, 0.026, -0.04, 0.2, M.dark, 0, 0, 20);
    for (let i = 0; i < 5; i++) ring(md, 0.027, 0.003, -0.02 + i * 0.045, M.accent, 0, 0, 24);
    tube(md, 0.02, 0.02, 0.2, 0.21, M.trim);
  } else if (sh.muzzle === 'coil') {
    box(md, 0.04, 0.034, 0.07, M.trim, 0, 0, 0);
    for (let i = 0; i < 3; i++) ring(md, 0.025, 0.004, 0.04 + i * 0.022, M.copper || M.trim);
    tube(md, 0.012, 0.016, 0.1, 0.12, M.accent);
  } else if (sh.muzzle === 'crown') {
    tube(md, 0.018, 0.022, -0.02, 0.06, M.trim, 0, 0, 12);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const c = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.05, 4), M.accent); c.position.set(Math.cos(a) * 0.02, Math.sin(a) * 0.02, -0.08); c.rotation.x = -Math.PI / 2; md.add(c); }
  } else {
    box(md, 0.044, 0.036, 0.085, M.trim, 0, 0, 0);
    for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) box(md, 0.006, 0.026, 0.012, M.dark, sx * 0.022, 0, 0.028 - i * 0.026);
    tube(md, 0.017, 0.017, 0.04, 0.055, M.trim);
  }
  const muzzleOff = sh.muzzle === 'suppressor' ? 0.22 : sh.muzzle === 'crown' ? 0.1 : 0.1;
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.032, -(L + 0.04 + muzzleOff)); G.add(muzzle); P.muzzle = muzzle;
  const eject = new THREE.Object3D(); eject.position.set(0.04, 0.045, -0.1); G.add(eject); P.eject = eject;

  // scope (scaled per gun)
  const sy = 0.128, SC = new THREE.Group(); SC.position.set(0, sy, 0); SC.scale.set(1, 1, sh.scope); G.add(SC);
  tube(SC, 0.024, 0.024, -0.04, 0.28, M.dark, 0, 0);
  tube(SC, 0.031, 0.024, -0.1, -0.04, M.dark);
  tube(SC, 0.024, 0.037, 0.28, 0.35, M.dark);
  tube(SC, 0.037, 0.037, 0.35, 0.42, M.body2);
  for (const f of [-0.08, 0.3, 0.4]) ring(SC, 0.033, 0.004, f, M.trim);
  const elev = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 14), M.trim); elev.position.set(0, 0.033, -0.115); SC.add(elev);
  const elevCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 14), M.accent); elevCap.position.set(0, 0.05, -0.115); SC.add(elevCap);
  const wind = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 14).rotateZ(Math.PI / 2), M.trim); wind.position.set(0.033, 0, -0.115); SC.add(wind);
  const par = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.024, 14).rotateZ(Math.PI / 2), M.trim); par.position.set(-0.031, 0, -0.115); SC.add(par);
  for (const f of [0.02, 0.21]) { ring(SC, 0.026, 0.006, f, M.trim); box(SC, 0.022, 0.034, 0.018, M.trim, 0, -0.023, -f); }
  const lensF = new THREE.Mesh(new THREE.CircleGeometry(0.034, 24), M.lens); lensF.position.set(0, 0, -0.421); lensF.rotation.y = Math.PI; SC.add(lensF);
  const lensR = new THREE.Mesh(new THREE.CircleGeometry(0.028, 24), std({ color: 0x0a1a24, roughness: 0.05, metalness: 0.9 })); lensR.position.set(0, 0, 0.101); SC.add(lensR);
  const lg = sprite(glowTex, S.color, 0.12); lg.position.set(0, sy, -0.43 * sh.scope); G.add(lg); P.glow.push(lg);
  const lg2 = sprite(glowTex, S.color, 0.05); lg2.position.set(0, sy, 0.105 * sh.scope); G.add(lg2); P.glow.push(lg2);

  // bipod (folded)
  if (!lite) for (const sx of [-1, 1]) { tube(G, 0.006, 0.006, 0.42, 0.62, M.dark, sx * 0.016, -0.012); box(G, 0.016, 0.01, 0.02, M.trim, sx * 0.016, -0.012, -0.63); }
  box(G, 0.04, 0.02, 0.03, M.trim, 0, 0.005, -0.42);

  DECO[id](G, M, P, lite, sh);
  G.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  G.userData.parts = P;
  return G;
}

const DECO = {
  frost(G, M, P, lite) {
    const shard = (x, y, z, len, rx, ry, rz, r = 0.016) => {
      const g = new THREE.ConeGeometry(r, len, 5); g.translate(0, len / 2, 0);
      const m = new THREE.Mesh(g, M.accent); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); G.add(m); return m;
    };
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) shard(sx * 0.03, 0.03 - i * 0.03, 0.18 + i * 0.07, 0.12 + i * 0.03, 0.9 + i * 0.12, 0, -sx * (0.9 + i * 0.1), 0.014);
      for (let i = 0; i < 3; i++) shard(sx * 0.03, 0.045, -0.36 - i * 0.09, 0.06 + i * 0.015, -1.1, 0, -sx * 1.2, 0.01);
    }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const s = shard(Math.cos(a) * 0.026, 0.032 + Math.sin(a) * 0.026, -1.03, 0.07, 0, 0, 0, 0.008); s.lookAt(new V3(Math.cos(a) * 0.4, 0.032 + Math.sin(a) * 0.4, -1.25)); s.rotateX(Math.PI / 2); }
    const big = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), M.accent); big.scale.set(0.8, 1.6, 0.8); big.position.set(0, 0.1, 0.12); big.rotation.z = 0.3; G.add(big);
    P.spin.push({ o: big, ax: 'y', s: 0.6 });
    if (!lite) for (let i = 0; i < 18; i++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.008 + Math.random() * 0.01, 0), M.accent); c.position.set((Math.random() < .5 ? -1 : 1) * 0.03, -0.1 + Math.random() * 0.17, 0.2 + Math.random() * 0.3); G.add(c); }
    P.emit.push(new V3(0, 0.05, -0.6), new V3(0, 0.1, 0.25), new V3(0, 0.03, -1.0), new V3(0.03, 0, 0.35));
    P.fx = 'frost';
  },
  magma(G, M, P) {
    const rock = (x, y, z, s, sx = 1, sy2 = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.body2); m.position.set(x, y, z); m.scale.set(sx, sy2, sz); m.rotation.set(Math.random() * 3, Math.random() * 3, 0); G.add(m); return m; };
    const spike = (x, y, z, len, rx, rz, r = 0.012) => { const g = new THREE.ConeGeometry(r, len, 4); g.translate(0, len / 2, 0); const m = new THREE.Mesh(g, M.obsidian); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); G.add(m); return m; };
    for (const sx of [-1, 1]) { rock(sx * 0.03, 0.0, 0.33, 0.06, 0.5, 1, 1.4); rock(sx * 0.03, 0.02, -0.46, 0.045, 0.6, 0.9, 1.5); }
    rock(0, -0.05, -0.55, 0.04, 1.1, 0.7, 1.8);
    for (let i = 0; i < 5; i++) spike(0, 0.09, 0.2 + i * 0.06, 0.05 + (i % 2) * 0.03, 0.7, 0);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) spike(sx * 0.03, 0.06, -0.33 - i * 0.1, 0.05, -0.9, -sx * 0.9, 0.009);
    tube(G, 0.018, 0.018, 0.33, 0.6, M.accent, 0, 0.032, 10).scale.set(1.9, 1, 1);
    for (const f of [0.68, 0.76, 0.84]) ring(G, 0.017, 0.004, f, M.accent, 0, 0.032);
    const mr = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035, 0), M.body); mr.position.set(0, 0.032, -1.05); mr.scale.set(1.1, 1, 1.4); G.add(mr);
    P.emit.push(new V3(0, 0.03, -0.45), new V3(0, 0.09, 0.3), new V3(0, 0.03, -1.05), new V3(0.03, 0.0, 0.4), new V3(-0.03, 0.0, 0.4));
    P.fx = 'magma';
  },
  volt(G, M, P) {
    // hazard-stripe panels, copper tesla coils around the handguard, battery pack and lightning arcs
    for (const sx of [-1, 1]) box(G, 0.004, 0.05, 0.22, M.hazard, sx * 0.03, 0.0, 0.3);
    for (let i = 0; i < 4; i++) ring(G, 0.044, 0.007, 0.36 + i * 0.07, M.copper, 0, 0.032, 24);
    tube(G, 0.03, 0.03, 0.34, 0.6, M.accent, 0, 0.032, 12).scale.set(0.9, 0.9, 1);
    const bat = rbox(G, 0.05, 0.05, 0.12, 0.01, M.body2, 0, -0.03, 0.12);
    for (let i = 0; i < 3; i++) box(G, 0.052, 0.008, 0.012, M.accent, 0, -0.03, 0.08 + i * 0.03);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), M.accent); bulb.position.set(0, 0.1, 0.17); G.add(bulb);
    // zig-zag arcs along the stock
    for (const sx of [-1, 1]) {
      let p = new V3(sx * 0.032, 0.05, 0.22);
      for (let i = 0; i < 6; i++) {
        const q = new V3(sx * 0.032, 0.05 - (i % 2 ? 0.035 : 0), 0.22 + (i + 1) * 0.045);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, p.distanceTo(q)), M.arc);
        seg.position.copy(p).add(q).multiplyScalar(0.5); seg.lookAt(q); G.add(seg); p = q;
      }
    }
    const fin = (z) => { const f = box(G, 0.004, 0.04, 0.05, M.body2, 0, 0.065, z); f.rotation.x = -0.3; };
    fin(-0.5); fin(-0.58);
    P.emit.push(new V3(0, 0.08, -0.45), new V3(0, 0.032, -0.98), new V3(0, 0.1, 0.17), new V3(0.03, 0.03, 0.35));
    P.fx = 'volt';
  },
  toxic(G, M, P) {
    // glass canisters of glowing liquid, hoses, vented suppressor
    const can = (x, y, z, r, len, rot = 0) => {
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.x = rot; G.add(g);
      tube(g, r, r, -len / 2, len / 2, M.glass, 0, 0, 14);
      const liq = tube(g, r * 0.8, r * 0.8, -len / 2 + 0.006, len / 2 - 0.006, M.accent, 0, 0, 12);
      tube(g, r * 1.15, r * 1.15, -len / 2 - 0.01, -len / 2, M.trim, 0, 0, 14); tube(g, r * 1.15, r * 1.15, len / 2, len / 2 + 0.01, M.trim, 0, 0, 14);
      return liq;
    };
    for (const sx of [-1, 1]) can(sx * 0.045, 0.01, 0.3, 0.018, 0.16);
    const under = can(0, -0.01, -0.48, 0.022, 0.2);
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.006, 6, 20, Math.PI), M.body2); hose.rotation.y = Math.PI / 2; hose.position.set(0.045, -0.01, 0.06); G.add(hose);
    for (const sx of [-1, 1]) box(G, 0.004, 0.03, 0.14, M.body2, sx * 0.03, 0.06, 0.32);
    P.spin.push({ o: under, ax: 'z', s: 0 });
    P.emit.push(new V3(0.045, 0.03, 0.3), new V3(-0.045, 0.03, 0.3), new V3(0, 0.032, -1.0), new V3(0, 0.0, -0.48));
    P.fx = 'toxic';
  },
  galaxy(G, M, P) {
    // gold filigree, orbiting rings at the muzzle, floating crystals
    for (const sx of [-1, 1]) { box(G, 0.003, 0.006, 0.3, M.trim, sx * 0.028, 0.06, 0.3); box(G, 0.003, 0.006, 0.26, M.trim, sx * 0.028, -0.05, 0.34); }
    for (const f of [0.3, 0.64]) ring(G, 0.034, 0.004, f, M.trim, 0, 0.032);
    const orb = new THREE.Group(); orb.position.set(0, 0.032, -1.0); G.add(orb);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.004, 8, 32), M.accent); orb.add(r1);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.003, 8, 32), M.trim); r2.rotation.y = Math.PI / 2; orb.add(r2);
    P.spin.push({ o: r1, ax: 'x', s: 2.2 }, { o: r2, ax: 'z', s: -3 });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.02, 1), M.accent); core.position.set(0, 0.1, 0.15); G.add(core);
    P.spin.push({ o: core, ax: 'y', s: 1.5 });
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), M.accent); c.position.set(0.06 * Math.cos(i * 2.1), 0.02 + 0.06 * Math.sin(i * 2.1), 0.35); c.scale.y = 1.8; G.add(c); P.spin.push({ o: c, ax: 'y', s: 2 + i }); }
    P.emit.push(new V3(0, 0.032, -1.0), new V3(0, 0.1, 0.15), new V3(0.03, 0.05, 0.35), new V3(-0.03, 0.05, 0.35));
    P.fx = 'galaxy';
  },
};

// ------------------------------------------------------------------ knives (grip at origin, blade toward -Z)
export function buildKnife(id = 'knife') {
  const K = KNIVES[id] || KNIVES.knife;
  const G = new THREE.Group(); G.name = 'knife_' + K.id;
  const steel = std({ color: 0xdfe6ec, roughness: 0.12, metalness: 0.95 });
  const grip = std({ color: 0x1d2228, roughness: 0.7 });
  const trim = std({ color: 0x8ea4b6, roughness: 0.3, metalness: 0.8 });
  const glow = std({ color: K.color, emissive: K.color, emissiveIntensity: 1.6, roughness: 0.2 });
  const handle = (len = 0.13, r = 0.015, m = grip, rings = 5, tm = trim) => {
    tube(G, r, r * 1.08, -len, -0.005, m, 0, 0.006, 10);
    for (let i = 0; i < rings; i++) ring(G, r * 1.1, 0.0025, -0.02 - i * (len - 0.03) / rings, tm, 0, 0.006);
    tube(G, r * 1.12, r * 1.12, -len - 0.012, -len, tm, 0, 0.006, 10);
  };
  const P = { tip: new THREE.Object3D() };
  switch (K.id) {
    case 'karambit': {
      // curved talon blade + finger ring
      // talon curving downward
      const pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * 1.3; pts.push([Math.sin(a) * 0.15, -(1 - Math.cos(a)) * 0.12 + 0.012]); }
      const inner = []; for (let i = 10; i >= 0; i--) { const a = i / 10 * 1.3, w = 0.028 * (1 - i / 10) + 0.002; inner.push([Math.sin(a) * 0.15 - w * 0.4, -(1 - Math.cos(a)) * 0.12 + 0.012 - w]); }
      G.add(profile([...pts, ...inner], 0.006, std({ color: 0x1a1a22, roughness: 0.2, metalness: 0.9 }), 0.001));
      G.add(profile(inner.map(([f, y]) => [f, y + 0.003]).concat(inner.slice().reverse().map(([f, y]) => [f, y - 0.003])), 0.007, glow, 0));
      handle(0.1, 0.014, grip, 3, glow);
      const fr = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 20), trim); fr.position.set(0, 0.006, 0.13); fr.rotation.y = Math.PI / 2; G.add(fr);
      P.tip.position.set(0, -0.1, -0.15); break;
    }
    case 'crystal': {
      const cr = std({ color: 0xbff6ff, emissive: 0x2fb6ff, emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85, flatShading: true });
      const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), cr); b.scale.set(0.35, 1, 4.6); b.position.set(0, 0.008, -0.13); G.add(b);
      for (const sx of [-1, 1]) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.015, 0), cr); s.scale.set(0.5, 1, 2.4); s.position.set(sx * 0.022, 0.008, -0.02); s.rotation.y = sx * 0.6; G.add(s); }
      handle(0.12, 0.015, std({ color: 0xeef4fa, roughness: 0.4 }), 6, trim);
      P.tip.position.set(0, 0.008, -0.27); break;
    }
    case 'cleaver': {
      const { map, em } = lavaTextures();
      const lava = std({ map, emissiveMap: em, emissive: 0xff6a10, emissiveIntensity: 1.8, roughness: 0.7, flatShading: true });
      G.add(profile([[0.0, -0.01], [0.21, -0.02], [0.23, 0.07], [0.02, 0.075], [0.0, 0.04]], 0.009, lava, 0.002));
      G.add(profile([[0.01, -0.014], [0.212, -0.024], [0.214, -0.012], [0.01, -0.004]], 0.01, glow, 0));
      const hole = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 14), trim); hole.position.set(0, 0.055, -0.2); hole.rotation.y = Math.PI / 2; G.add(hole);
      handle(0.12, 0.016, std({ color: 0x2b2420, roughness: 0.8 }), 4, glow);
      P.tip.position.set(0, 0.02, -0.23); break;
    }
    case 'katana': {
      const blade = []; for (let i = 0; i <= 8; i++) { const t = i / 8; blade.push([t * 0.42, 0.012 + t * t * 0.02]); }
      const lower = []; for (let i = 8; i >= 0; i--) { const t = i / 8; lower.push([t * 0.42 + (i === 8 ? 0.02 : 0), -0.006 + t * t * 0.02]); }
      G.add(profile([...blade, [0.44, 0.03], ...lower], 0.006, std({ color: 0x252030, roughness: 0.15, metalness: 0.95 }), 0.001));
      G.add(profile(lower.map(([f, y]) => [f, y - 0.002]).concat(lower.slice().reverse().map(([f, y]) => [f, y + 0.006])), 0.007, glow, 0));
      const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 8).rotateX(Math.PI / 2), std({ color: 0xe8c66a, metalness: 0.9, roughness: 0.25 })); tsuba.position.set(0, 0.005, 0); G.add(tsuba);
      handle(0.16, 0.014, std({ color: 0x1a1230, roughness: 0.8 }), 7, std({ color: 0xb06bff, emissive: 0x6a2bd0, emissiveIntensity: 0.8 }));
      P.tip.position.set(0, 0.03, -0.44); break;
    }
    default: {
      G.add(profile([[0.0, -0.012], [0.2, -0.012], [0.235, 0.005], [0.205, 0.024], [0.0, 0.026]], 0.008, steel, 0.0015));
      G.add(profile([[0.02, -0.014], [0.2, -0.014], [0.236, 0.004], [0.232, 0.006], [0.198, -0.009], [0.02, -0.009]], 0.009, glow, 0.0));
      box(G, 0.01, 0.004, 0.16, trim, 0, 0.018, -0.1);
      box(G, 0.034, 0.05, 0.012, trim, 0, 0.007, 0.004);
      handle();
      P.tip.position.set(0, 0.005, -0.235);
    }
  }
  G.add(P.tip);
  G.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  G.userData.parts = P;
  return G;
}

// ------------------------------------------------------------------ hook head (used on the launcher and as the flying projectile)
export function buildHookHead(color = 0x6fe4ff, scale = 1) {
  const G = new THREE.Group();
  const metal = std({ color: 0xdfe6ec, roughness: 0.25, metalness: 0.9 });
  const dark = std({ color: 0x2a323b, roughness: 0.4, metalness: 0.7 });
  const glow = std({ color: 0xffffff, emissive: color, emissiveIntensity: 2.5, roughness: 0.3 });
  // body points along -Y (the launch direction in arm space)
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.035, 12), dark); G.add(hub);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 12), metal); nose.rotation.x = Math.PI; nose.position.y = -0.037; G.add(nose);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.003, 6, 16), glow); band.rotation.x = Math.PI / 2; G.add(band);
  const prongs = [];
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const pv = new THREE.Group(); pv.position.set(Math.cos(a) * 0.014, -0.005, Math.sin(a) * 0.014); pv.rotation.y = -a; G.add(pv);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.04, 0.008), metal); p1.position.set(0.004, -0.02, 0); pv.add(p1);
    const p2 = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.022, 4), metal); p2.position.set(0.006, -0.045, 0); p2.rotation.z = -0.9; pv.add(p2);
    prongs.push(pv);
  }
  G.scale.setScalar(scale);
  G.userData = { prongs, glow };
  G.userData.setOpen = (o) => { for (const p of prongs) p.rotation.z = 0.15 + o * 0.75; };
  G.userData.setOpen(0);
  return G;
}

// ------------------------------------------------------------------ grapple launcher (wrist mounted, arm space: forearm along -Y, back of arm = -Z)
export function buildLauncher(color = 0x6fe4ff) {
  const G = new THREE.Group();
  const shell = std({ color: 0x2c3440, roughness: 0.35, metalness: 0.75 });
  const plate = std({ color: 0xeef3f7, roughness: 0.3, metalness: 0.3 });
  const dark = std({ color: 0x14181d, roughness: 0.5, metalness: 0.6 });
  const core = std({ color: 0xffffff, emissive: color, emissiveIntensity: 2.2, roughness: 0.2 });
  // straps around the forearm
  for (const y of [-0.12, -0.235]) rbox(G, 0.098, 0.03, 0.092, 0.012, dark, 0, y, 0);
  // main housing on the back of the forearm
  rbox(G, 0.07, 0.2, 0.045, 0.014, plate, 0, -0.19, -0.06);
  rbox(G, 0.056, 0.17, 0.02, 0.008, shell, 0, -0.19, -0.088);
  const strip = box(G, 0.012, 0.13, 0.006, core, 0, -0.19, -0.099);
  for (let i = 0; i < 3; i++) box(G, 0.04, 0.005, 0.006, core, 0, -0.14 - i * 0.04, -0.099);
  // cable spool on the side
  const spool = new THREE.Group(); spool.position.set(0.048, -0.17, -0.06); G.add(spool);
  spool.add(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 16).rotateZ(Math.PI / 2), shell));
  const sp2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 6).rotateZ(Math.PI / 2), core); spool.add(sp2);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.004, 0.05), dark); b.rotation.x = i * Math.PI / 4; spool.add(b); }
  // barrel + glowing coils
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.1, 16), shell); barrel.position.set(0, -0.33, -0.068); G.add(barrel);
  const coils = [];
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.004, 8, 20), core); c.rotation.x = Math.PI / 2; c.position.set(0, -0.3 - i * 0.022, -0.068); G.add(c); coils.push(c); }
  // the hook itself sits in the barrel mouth
  const hook = buildHookHead(color); hook.position.set(0, -0.385, -0.068); G.add(hook);
  const tipGlow = sprite(glowTex, color, 0.07); tipGlow.position.set(0, -0.41, -0.068); G.add(tipGlow);
  G.userData = { hook, coils, spool, core, tipGlow, strip };
  G.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return G;
}

// ------------------------------------------------------------------ first-person arm (origin = elbow, forearm along -Y, palm faces +Z)
export function buildArm(side = 'R', { sleeve = 0x1f232b, cuff = 0x3b4352, skin = 0xd8d8d8 } = {}) {
  const G = new THREE.Group();
  const sm = std({ color: sleeve, roughness: 0.85 });
  const cm = std({ color: cuff, roughness: 0.75 });
  const km = std({ color: skin, roughness: 0.6 });
  const sx = side === 'R' ? 1 : -1;
  rbox(G, 0.088, 0.29, 0.082, 0.03, sm, 0, -0.13, 0);           // sleeve
  rbox(G, 0.094, 0.045, 0.088, 0.018, cm, 0, -0.27, 0);          // cuff
  rbox(G, 0.064, 0.04, 0.056, 0.016, km, 0, -0.3, 0);            // wrist
  const hand = new THREE.Group(); hand.position.set(0, -0.315, 0); G.add(hand);
  rbox(hand, 0.078, 0.082, 0.034, 0.014, km, 0, -0.04, 0);       // palm
  const fingers = [];
  const fx = [-0.027, -0.009, 0.009, 0.027], fl = [0.03, 0.036, 0.034, 0.027];
  for (let i = 0; i < 4; i++) {
    const f1 = new THREE.Group(); f1.position.set(fx[i] * sx, -0.08, 0.002); hand.add(f1);
    rbox(f1, 0.017, fl[i], 0.021, 0.007, km, 0, -fl[i] / 2, 0);
    const f2 = new THREE.Group(); f2.position.set(0, -fl[i], 0); f1.add(f2);
    rbox(f2, 0.016, fl[i] * 0.85, 0.019, 0.007, km, 0, -fl[i] * 0.42, 0);
    fingers.push([f1, f2]);
  }
  const th = new THREE.Group(); th.position.set(-0.04 * sx, -0.03, 0.012); th.rotation.z = -0.5 * sx; hand.add(th);
  rbox(th, 0.02, 0.038, 0.022, 0.008, km, 0, -0.019, 0);
  const th2 = new THREE.Group(); th2.position.set(0, -0.038, 0); th.add(th2);
  rbox(th2, 0.018, 0.03, 0.02, 0.008, km, 0, -0.015, 0);
  const setCurl = (c, thumb = c) => {
    fingers.forEach(([a, b], i) => { a.rotation.x = c * (1.2 + i * 0.08); b.rotation.x = c * 1.5; });
    th.rotation.x = thumb * 0.9; th2.rotation.x = thumb * 0.7;
  };
  setCurl(0.3);
  G.userData = { hand: new V3(0, -0.36, 0), handGroup: hand, setCurl };
  G.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return G;
}

// ------------------------------------------------------------------ particles (pooled sprites)
export class Particles {
  constructor(parent, max = 120) {
    this.parent = parent; this.pool = []; this.live = [];
    for (let i = 0; i < max; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false }));
      s.visible = false; parent.add(s); this.pool.push(s);
    }
  }
  spawn(o) {
    const s = this.pool.pop(); if (!s) return;
    s.visible = true; s.position.copy(o.pos);
    s.material.map = o.tex === 'flake' ? flakeTex : o.tex === 'spark' ? sparkTex : glowTex;
    s.material.color.set(o.color); s.material.blending = o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending;
    s.material.rotation = Math.random() * 6;
    s.userData = { v: o.vel ? o.vel.clone() : new V3(), life: o.life, max: o.life, s0: o.size, s1: o.size1 ?? o.size, g: o.gravity || 0, spin: o.spin || 0, op: o.opacity ?? 1, drag: o.drag || 0 };
    s.scale.setScalar(o.size); s.material.opacity = s.userData.op;
    this.live.push(s);
  }
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i], u = s.userData;
      u.life -= dt;
      if (u.life <= 0) { s.visible = false; this.live.splice(i, 1); this.pool.push(s); continue; }
      const t = 1 - u.life / u.max;
      u.v.y -= u.g * dt; if (u.drag) u.v.multiplyScalar(1 - Math.min(1, u.drag * dt));
      s.position.addScaledVector(u.v, dt);
      s.scale.setScalar(u.s0 + (u.s1 - u.s0) * t);
      s.material.opacity = u.op * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
      s.material.rotation += u.spin * dt;
    }
  }
}
export const FLASH_TEX = flashTex;
export function muzzleFlash() { const s = sprite(flashTex, 0xffffff, 0.3); s.visible = false; return s; }

// ------------------------------------------------------------------ HUD / shop icons
let ENV = null;
export function setEnv(t) { ENV = t; }
export function renderIcon(renderer, obj, w = 220, h = 80, rotY = -Math.PI / 2) {
  const scene = new THREE.Scene(); scene.environment = ENV; scene.environmentIntensity = 0.8;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2));
  const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(1, 2, 2); scene.add(dl);
  const o = obj.clone(true); o.rotation.y = rotY; scene.add(o);
  o.traverse(c => { if (c.isSprite) c.visible = false; });
  const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new V3()); const s = b.getSize(new V3());
  o.position.sub(c);
  const half = Math.max(s.x * 0.55, s.y * 0.6 * w / h);
  const cam = new THREE.OrthographicCamera(-half, half, half * h / w, -half * h / w, -10, 10);
  cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0);
  const rt = new THREE.WebGLRenderTarget(w * 2, h * 2, { samples: 4 });
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
  renderer.setClearColor(prevClear, prevAlpha);
  const px = new Uint8Array(w * 2 * h * 2 * 4); renderer.readRenderTargetPixels(rt, 0, 0, w * 2, h * 2, px);
  const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; const g = cv.getContext('2d');
  const img = g.createImageData(w * 2, h * 2);
  for (let y = 0; y < h * 2; y++) img.data.set(px.subarray((h * 2 - 1 - y) * w * 8, (h * 2 - y) * w * 8), y * w * 8);
  g.putImageData(img, 0, 0); rt.dispose();
  return cv.toDataURL();
}
