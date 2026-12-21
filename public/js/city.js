// Procedural city arena. Deterministic (seeded) so every client builds the same map.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3;
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ textures
function tex(w, h, draw, rep = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function noise(g, w, h, a, n = 900, r = 1.5) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, r, r); } }
function glassGrad(g, x, y, w, h, top, bot) {
  const gr = g.createLinearGradient(x, y, x + w * 0.4, y + h); gr.addColorStop(0, top); gr.addColorStop(1, bot);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,.28)';
  g.beginPath(); g.moveTo(x + w * 0.55, y); g.lineTo(x + w * 0.8, y); g.lineTo(x + w * 0.3, y + h); g.lineTo(x + w * 0.05, y + h); g.fill();
}
const FACADES = {
  glass: () => tex(128, 128, (g) => {
    glassGrad(g, 0, 0, 128, 128, '#8fd0ff', '#3d8fe0');
    g.fillStyle = '#e8f1f8'; g.fillRect(0, 0, 5, 128); g.fillRect(123, 0, 5, 128); g.fillRect(0, 118, 128, 10);
    g.fillStyle = 'rgba(30,70,120,.25)'; g.fillRect(62, 0, 3, 118);
  }),
  office: () => tex(128, 128, (g) => {
    g.fillStyle = '#eceff2'; g.fillRect(0, 0, 128, 128); noise(g, 128, 128, 0.05);
    glassGrad(g, 14, 18, 100, 86, '#6fb8f2', '#2e6fb0');
    g.strokeStyle = '#3c4b59'; g.lineWidth = 4; g.strokeRect(14, 18, 100, 86);
    g.fillStyle = '#3c4b59'; g.fillRect(62, 18, 4, 86);
    g.fillStyle = '#c9d0d6'; g.fillRect(8, 106, 112, 6);
  }),
  brick: () => tex(128, 128, (g) => {
    g.fillStyle = '#9b3f2c'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#7a2f20';
    for (let y = 0; y < 128; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < 128; x += 16) { g.fillStyle = Math.random() < .3 ? '#8c3624' : '#a5452f'; g.fillRect(x + 1, y + 1, 14, 6); }
    g.fillStyle = '#f1ece2'; g.fillRect(30, 22, 68, 78);
    glassGrad(g, 35, 27, 58, 68, '#4f86b8', '#1d3a57');
    g.fillStyle = '#f1ece2'; g.fillRect(62, 27, 4, 68); g.fillRect(35, 58, 58, 4);
    g.fillStyle = '#d9d3c5'; g.fillRect(26, 100, 76, 7);
  }),
  beige: () => tex(128, 128, (g) => {
    g.fillStyle = '#e4d3a6'; g.fillRect(0, 0, 128, 128); noise(g, 128, 128, 0.07, 1400);
    g.fillStyle = '#5a4630'; g.fillRect(34, 24, 60, 74);
    glassGrad(g, 38, 28, 52, 66, '#88c1ea', '#3b6f9c');
    g.fillStyle = '#5a4630'; g.fillRect(62, 28, 4, 66);
    g.fillStyle = '#c9b98d'; g.fillRect(0, 0, 128, 6); g.fillRect(30, 98, 68, 6);
  }),
  navy: () => tex(128, 128, (g) => {
    glassGrad(g, 0, 0, 128, 128, '#3e6fb0', '#152c55');
    g.fillStyle = '#9fb3c8'; g.fillRect(0, 0, 3, 128); g.fillRect(0, 0, 128, 3); g.fillRect(64, 0, 2, 128);
  }),
  white: () => tex(128, 128, (g) => {
    g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 128, 128);
    glassGrad(g, 6, 30, 116, 64, '#9ad6ff', '#4b9be0');
    g.fillStyle = '#f4f6f8'; g.fillRect(40, 30, 4, 64); g.fillRect(84, 30, 4, 64);
    g.fillStyle = '#d7dde3'; g.fillRect(0, 94, 128, 8);
  }),
};
const T = {};
function mats() {
  if (T.ready) return T;
  for (const k in FACADES) T[k] = new THREE.MeshStandardMaterial({ map: FACADES[k](), roughness: 0.45, metalness: 0.1 });
  T.roof = new THREE.MeshStandardMaterial({ roughness: 0.95, map: tex(128, 128, (g) => { g.fillStyle = '#a7a9ac'; g.fillRect(0, 0, 128, 128); noise(g, 128, 128, 0.12, 2500); g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128); }) });
  T.asphalt = new THREE.MeshStandardMaterial({ roughness: 0.95, map: tex(256, 256, (g) => { g.fillStyle = '#4a4d52'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 0.18, 6000); }) });
  T.sidewalk = new THREE.MeshStandardMaterial({ roughness: 0.9, map: tex(128, 128, (g) => { g.fillStyle = '#c8c3bb'; g.fillRect(0, 0, 128, 128); noise(g, 128, 128, 0.08, 1500); g.strokeStyle = '#a9a49c'; g.lineWidth = 3; for (let i = 0; i <= 128; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); } }) });
  T.plaza = new THREE.MeshStandardMaterial({ roughness: 0.85, map: tex(128, 128, (g) => { g.fillStyle = '#d9cfc0'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#c4b8a6'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); noise(g, 128, 128, 0.06, 1200); }) });
  T.grass = new THREE.MeshStandardMaterial({ roughness: 1, map: tex(128, 128, (g) => { g.fillStyle = '#6dbb4f'; g.fillRect(0, 0, 128, 128); noise(g, 128, 128, 0.15, 3000, 2); }) });
  T.yellow = new THREE.MeshBasicMaterial({ color: 0xf2c230 });
  T.whiteLine = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 });
  T.concrete = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.9 });
  T.darkMetal = new THREE.MeshStandardMaterial({ color: 0x3d4248, roughness: 0.5, metalness: 0.6 });
  T.metal = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.4, metalness: 0.7 });
  T.wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.8, flatShading: true });
  T.tank = new THREE.MeshStandardMaterial({ color: 0x5b5f66, roughness: 0.7, metalness: 0.3, flatShading: true });
  T.leaf = new THREE.MeshStandardMaterial({ color: 0x4f9e3a, roughness: 0.9, flatShading: true });
  T.leaf2 = new THREE.MeshStandardMaterial({ color: 0x3f8a2e, roughness: 0.9, flatShading: true });
  T.trunk = new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.9 });
  T.red = new THREE.MeshStandardMaterial({ color: 0xc8312a, roughness: 0.5 });
  T.lamp = new THREE.MeshBasicMaterial({ color: 0xfff4c4 });
  T.outerGround = new THREE.MeshStandardMaterial({ roughness: 0.95, map: tex(256, 256, (g) => { g.fillStyle = '#55585d'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, 0.15, 5000); }) });
  T.outerGround.map.repeat.set(120, 120);
  T.fountainWater = new THREE.MeshStandardMaterial({ color: 0x6cc7ff, roughness: 0.1, emissive: 0x0b3b5c });
  T.carGlass = new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.1, metalness: 0.6 });
  T.tire = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.9 });
  T.carCols = [0xd23b3b, 0x2f6fd6, 0xf0f0f0, 0x222222, 0xf2b632, 0x3aa35b, 0x8a8f96].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.4 }));
  T.awning = [0x2f8f6a, 0xc0392b, 0x2c6db5, 0xe08a1e].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  T.ready = true;
  return T;
}

// ------------------------------------------------------------------ batching
class Batch {
  constructor() { this.groups = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new V3(1, 1, 1));
    g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.groups.has(mat)) this.groups.set(mat, []);
    this.groups.get(mat).push(g);
  }
  flush(scene, { shadows = true } = {}) {
    for (const [mat, geos] of this.groups) {
      const merged = mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = shadows && !mat.isMeshBasicMaterial; mesh.receiveShadow = true;
      scene.add(mesh);
    }
    this.groups.clear();
  }
}
// box geometry with UVs in metres / tile size; optionally only some faces
const FACE = { px: 0, nx: 1, py: 2, ny: 3, pz: 4, nz: 5 };
function boxGeo(w, h, d, tile = 4, faces = null) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  if (faces) {
    const idx = geo.index.array, keep = [];
    for (const f of faces) for (let i = 0; i < 6; i++) keep.push(idx[FACE[f] * 6 + i]);
    geo.setIndex(keep);
  }
  return geo;
}

// ------------------------------------------------------------------ city
export const CITY = { N: 7, BLOCK: 36, PITCH: 50 };
export function buildCity(scene) {
  const M = mats();
  const rnd = mulberry32(20261221);
  const R = (a, b) => a + rnd() * (b - a);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const batch = new Batch();
  const colliders = [], walkables = [], roofSpawns = [], streetPts = [];
  const solid = (cx, cy, cz, w, h, d, walk = false) => {
    const b = { min: new V3(cx - w / 2, cy - h / 2, cz - d / 2), max: new V3(cx + w / 2, cy + h / 2, cz + d / 2), walk };
    colliders.push(b); if (walk) walkables.push(b); return b;
  };
  const { N, BLOCK, PITCH } = CITY;
  const half = (N - 1) / 2 * PITCH + BLOCK / 2 + 12;    // edge of the playable city (outer ring road)

  // ground: playable asphalt + a wide visual ground under the surrounding city
  batch.add(M.asphalt, boxGeo(half * 2, 1, half * 2, 16), 0, -0.5, 0);
  solid(0, -0.5, 0, half * 2 + 80, 1, half * 2 + 80, true);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), M.outerGround);
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; outer.receiveShadow = true; scene.add(outer);

  // boundary: a continuous wall of tall buildings lining the outer ring road (hookable),
  // the player is clamped inside, so it feels like the city just keeps going
  const wallBuildings = [];
  for (let side = 0; side < 4; side++) {
    let s = -half - 26;
    while (s < half + 26) {
      const w = R(14, 26), h = Math.round(R(44, 110) / 4) * 4, d = R(18, 26);
      const style = pick(['glass', 'navy', 'office', 'white', 'brick', 'beige']);
      const c = s + w / 2, off = half + 1 + d / 2;
      const [x, z, bw, bd] = side === 0 ? [c, off, w, d] : side === 1 ? [c, -off, w, d] : side === 2 ? [off, c, d, w] : [-off, c, d, w];
      wallBuildings.push([x, z, bw, bd, h, style]);
      s += w + R(0, 0.6);
    }
  }

  // road markings
  for (let i = 0; i < N - 1; i++) {
    const c = (i - (N - 2) / 2) * PITCH;
    for (let s = -half + 2; s < half - 2; s += 6) {
      batch.add(M.yellow, new THREE.PlaneGeometry(0.25, 3).rotateX(-Math.PI / 2), c, 0.02, s);
      batch.add(M.yellow, new THREE.PlaneGeometry(3, 0.25).rotateX(-Math.PI / 2), s, 0.021, c);
    }
    // crosswalks at intersections
    for (let jx = 0; jx < N - 1; jx++) {
      const cz = (jx - (N - 2) / 2) * PITCH;
      for (const [ox, oz, rot] of [[0, 9.5, 0], [0, -9.5, 0], [9.5, 0, 1], [-9.5, 0, 1]]) {
        for (let k = -4; k <= 4; k += 1.6) {
          const g = new THREE.PlaneGeometry(rot ? 2.6 : 0.8, rot ? 0.8 : 2.6).rotateX(-Math.PI / 2);
          batch.add(M.whiteLine, g, c + ox + (rot ? 0 : k), 0.025, cz + oz + (rot ? k : 0));
        }
      }
    }
  }

  // blocks
  const lampAt = (x, z, ry) => {
    batch.add(M.darkMetal, new THREE.CylinderGeometry(0.09, 0.12, 6, 8), x, 3.25, z);
    batch.add(M.darkMetal, new THREE.BoxGeometry(0.1, 0.1, 1.4), x, 6.1, z - 0.6, ry);
    batch.add(M.lamp, new THREE.BoxGeometry(0.35, 0.15, 0.5), x, 6.0, z - 1.2, ry);
  };
  const treeAt = (x, y, z, s = 1) => {
    batch.add(M.trunk, new THREE.CylinderGeometry(0.18 * s, 0.25 * s, 2.6 * s, 7), x, y + 1.3 * s, z);
    batch.add(M.leaf, new THREE.IcosahedronGeometry(1.7 * s, 0), x, y + 3.4 * s, z);
    batch.add(M.leaf2, new THREE.IcosahedronGeometry(1.2 * s, 0), x + 0.7 * s, y + 4.3 * s, z - 0.3 * s);
    batch.add(M.leaf, new THREE.IcosahedronGeometry(1.0 * s, 0), x - 0.8 * s, y + 4.0 * s, z + 0.5 * s);
    solid(x, y + 1.3 * s, z, 0.5, 2.6 * s, 0.5);
  };
  const hydrantAt = (x, z) => {
    batch.add(M.red, new THREE.CylinderGeometry(0.16, 0.2, 0.7, 10), x, 0.6, z);
    batch.add(M.red, new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), x, 0.95, z);
    batch.add(M.red, new THREE.CylinderGeometry(0.07, 0.07, 0.5, 6).rotateZ(Math.PI / 2), x, 0.7, z);
  };
  const carAt = (x, z, ry) => {
    const mat = pick(M.carCols);
    const body = new THREE.BoxGeometry(1.9, 0.75, 4.3), cab = new THREE.BoxGeometry(1.7, 0.65, 2.2);
    const rot = (g) => g.rotateY(ry);
    batch.add(mat, rot(body), x, 0.75, z);
    const off = new V3(0, 0, 0.2).applyAxisAngle(new V3(0, 1, 0), ry);
    batch.add(M.carGlass, rot(cab), x + off.x, 1.45, z + off.z);
    for (const [wx, wz] of [[0.85, 1.4], [-0.85, 1.4], [0.85, -1.4], [-0.85, -1.4]]) {
      const p = new V3(wx, 0, wz).applyAxisAngle(new V3(0, 1, 0), ry);
      batch.add(M.tire, new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12).rotateZ(Math.PI / 2).rotateY(ry), x + p.x, 0.38, z + p.z);
    }
    const sz = new V3(1.9, 0, 4.3).applyAxisAngle(new V3(0, 1, 0), ry);
    solid(x, 0.9, z, Math.abs(sz.x) + 0.1, 1.8, Math.abs(sz.z) + 0.1);
  };
  const waterTower = (x, y, z) => {
    const legH = 3.2;
    for (const [lx, lz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) batch.add(M.darkMetal, new THREE.CylinderGeometry(0.1, 0.1, legH, 6), x + lx * 1.1, y + legH / 2, z + lz * 1.1);
    batch.add(M.darkMetal, new THREE.BoxGeometry(2.4, 0.12, 0.12), x, y + legH * 0.5, z + 1.1);
    batch.add(M.darkMetal, new THREE.BoxGeometry(2.4, 0.12, 0.12), x, y + legH * 0.5, z - 1.1);
    batch.add(M.darkMetal, new THREE.BoxGeometry(0.12, 0.12, 2.4), x + 1.1, y + legH * 0.5, z);
    batch.add(M.darkMetal, new THREE.BoxGeometry(0.12, 0.12, 2.4), x - 1.1, y + legH * 0.5, z);
    batch.add(M.tank, new THREE.CylinderGeometry(1.7, 1.7, 3.4, 14), x, y + legH + 1.7, z);
    batch.add(M.tank, new THREE.ConeGeometry(1.85, 1.1, 14), x, y + legH + 3.95, z);
    for (let i = 0; i < 3; i++) batch.add(M.darkMetal, new THREE.TorusGeometry(1.72, 0.05, 4, 20).rotateX(Math.PI / 2), x, y + legH + 0.5 + i * 1.2, z);
    solid(x, y + legH + 2.1, z, 3.4, 4.4, 3.4);
  };

  const building = (cx, cz, w, d, h, style) => {
    const side = M[style];
    batch.add(side, boxGeo(w, h, d, 4, ['px', 'nx', 'pz', 'nz']), cx, h / 2, cz);
    batch.add(M.roof, boxGeo(w, h, d, 4, ['py']), cx, h / 2, cz);
    solid(cx, h / 2, cz, w, h, d, true);
    // parapet
    const ph = 0.8, pt = 0.35, pm = style === 'glass' || style === 'navy' ? M.metal : M.concrete;
    batch.add(pm, boxGeo(w, ph, pt, 2), cx, h + ph / 2, cz + d / 2 - pt / 2);
    batch.add(pm, boxGeo(w, ph, pt, 2), cx, h + ph / 2, cz - d / 2 + pt / 2);
    batch.add(pm, boxGeo(pt, ph, d - pt * 2, 2), cx + w / 2 - pt / 2, h + ph / 2, cz);
    batch.add(pm, boxGeo(pt, ph, d - pt * 2, 2), cx - w / 2 + pt / 2, h + ph / 2, cz);
    solid(cx, h + ph / 2, cz + d / 2 - pt / 2, w, ph, pt); solid(cx, h + ph / 2, cz - d / 2 + pt / 2, w, ph, pt);
    solid(cx + w / 2 - pt / 2, h + ph / 2, cz, pt, ph, d); solid(cx - w / 2 + pt / 2, h + ph / 2, cz, pt, ph, d);
    // cornice band on brick/beige
    if (style === 'brick' || style === 'beige') batch.add(M.concrete, boxGeo(w + 0.5, 0.5, d + 0.5, 2), cx, h - 0.25, cz);
    // ground-floor awnings
    if (h > 6 && rnd() < 0.6) {
      const aw = pick(M.awning);
      batch.add(aw, new THREE.BoxGeometry(Math.min(8, w - 2), 0.15, 1.6).rotateX(0.25), cx, 3.4, cz + d / 2 + 0.7);
    }
    // roof items
    const items = Math.floor(R(1, 4));
    for (let i = 0; i < items; i++) {
      const ax = cx + R(-w / 2 + 2.5, w / 2 - 2.5), az = cz + R(-d / 2 + 2.5, d / 2 - 2.5);
      const t = rnd();
      if (t < 0.45) { const aw = R(1.5, 3), ah = R(1, 1.6), ad = R(1.5, 2.5); batch.add(M.metal, boxGeo(aw, ah, ad, 1), ax, h + ah / 2, az); batch.add(M.darkMetal, new THREE.CylinderGeometry(0.45, 0.45, 0.2, 12), ax, h + ah + 0.1, az); solid(ax, h + ah / 2, az, aw, ah, ad); }
      else if (t < 0.7 && w > 9 && d > 9 && (style === 'brick' || style === 'beige' || style === 'office')) { waterTower(ax, h, az); }
      else if (t < 0.85) { batch.add(M.concrete, boxGeo(3, 2.6, 3, 2), ax, h + 1.3, az); batch.add(M.darkMetal, new THREE.BoxGeometry(1.1, 2, 0.08), ax, h + 1.0, az + 1.52); solid(ax, h + 1.3, az, 3, 2.6, 3); }
      else { batch.add(M.darkMetal, new THREE.CylinderGeometry(0.05, 0.08, 6, 6), ax, h + 3, az); }
    }
    if (h >= 8 && h <= 32 && w >= 8 && d >= 8) roofSpawns.push(new V3(cx, h + 0.05, cz));
  };

  for (let ix = 0; ix < N; ix++) for (let iz = 0; iz < N; iz++) {
    const bx = (ix - (N - 1) / 2) * PITCH, bz = (iz - (N - 1) / 2) * PITCH;
    const centre = ix === (N - 1) / 2 && iz === (N - 1) / 2;
    const park = !centre && rnd() < 0.12;
    // sidewalk slab
    batch.add(M.sidewalk, boxGeo(BLOCK + 4, 0.25, BLOCK + 4, 2), bx, 0.125, bz);
    solid(bx, 0.125, bz, BLOCK + 4, 0.25, BLOCK + 4, true);
    // street furniture around the block
    for (let k = -BLOCK / 2 + 4; k <= BLOCK / 2 - 4; k += 12) {
      lampAt(bx + k, bz + BLOCK / 2 + 1.2, 0); lampAt(bx + k, bz - BLOCK / 2 - 1.2, Math.PI);
      streetPts.push(new V3(bx + k, 0.05, bz + BLOCK / 2 + 6), new V3(bx + BLOCK / 2 + 6, 0.05, bz + k));
    }
    hydrantAt(bx + BLOCK / 2 + 1, bz + R(-10, 10));
    if (rnd() < 0.7) carAt(bx + BLOCK / 2 + 4, bz + R(-12, 12), 0);
    if (rnd() < 0.5) carAt(bx + R(-12, 12), bz - BLOCK / 2 - 4, Math.PI / 2);

    if (centre) {
      // plaza with fountain and trees
      batch.add(M.plaza, boxGeo(BLOCK, 0.3, BLOCK, 4), bx, 0.4, bz);
      batch.add(M.concrete, new THREE.CylinderGeometry(6, 6.3, 1, 24), bx, 0.9, bz);
      batch.add(M.fountainWater, new THREE.CylinderGeometry(5.5, 5.5, 0.2, 24), bx, 1.35, bz);
      batch.add(M.concrete, new THREE.CylinderGeometry(0.9, 1.2, 3.2, 12), bx, 2.2, bz);
      batch.add(M.concrete, new THREE.CylinderGeometry(2.2, 1.6, 0.4, 16), bx, 3.9, bz);
      solid(bx, 0.9, bz, 9, 1, 9); solid(bx, 2.2, bz, 2, 3.4, 2);
      for (const [tx, tz] of [[-12, -12], [12, -12], [-12, 12], [12, 12], [0, -14], [0, 14], [-14, 0], [14, 0]]) treeAt(bx + tx, 0.55, bz + tz, 1.1);
      // a few low cover walls/planters
      for (const [px, pz, w, d] of [[-7, -16, 6, 1.2], [7, 16, 6, 1.2], [16, -7, 1.2, 6], [-16, 7, 1.2, 6]]) { batch.add(M.concrete, boxGeo(w, 1.1, d, 2), bx + px, 1.1, bz + pz); solid(bx + px, 1.1, bz + pz, w, 1.1, d); }
      streetPts.push(new V3(bx + 8, 0.6, bz), new V3(bx - 8, 0.6, bz), new V3(bx, 0.6, bz + 8), new V3(bx, 0.6, bz - 8));
      continue;
    }
    if (park) {
      batch.add(M.grass, boxGeo(BLOCK, 0.3, BLOCK, 4), bx, 0.4, bz);
      for (let t = 0; t < 9; t++) treeAt(bx + R(-14, 14), 0.55, bz + R(-14, 14), R(0.9, 1.4));
      streetPts.push(new V3(bx, 0.6, bz));
      continue;
    }
    // building lots: 1, 2 or 4
    const split = rnd();
    const lots = [];
    const inner = BLOCK - 4;
    if (split < 0.25) lots.push([bx, bz, inner, inner]);
    else if (split < 0.6) { const w2 = inner / 2 - 0.5; lots.push([bx - inner / 4, bz, w2, inner], [bx + inner / 4, bz, w2, inner]); }
    else { const s2 = inner / 2 - 0.5; for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lots.push([bx + ox * inner / 4, bz + oz * inner / 4, s2, s2]); }
    const distC = Math.hypot(bx, bz) / PITCH;
    for (const [lx, lz, lw, ld] of lots) {
      const style = pick(['glass', 'glass', 'office', 'brick', 'brick', 'beige', 'navy', 'white']);
      const tall = style === 'glass' || style === 'navy' || style === 'white';
      let h = Math.round((tall ? R(22, 56) : R(10, 26)) * (1.15 - distC * 0.12) / 4) * 4;
      h = Math.max(8, h);
      const bw = lw - R(0, 2), bd = ld - R(0, 2);
      building(lx, lz, bw, bd, h, style);
      if (tall && h > 32 && bw > 10 && rnd() < 0.6) {   // setback tower on top
        const sh = Math.round(R(8, 18) / 4) * 4;
        building(lx, lz, bw * 0.6, bd * 0.6, h + sh, style);
      }
    }
  }
  // outer ring road markings
  const ring = half - 6;
  for (let s = -ring; s < ring; s += 6) for (const sg of [-1, 1]) {
    batch.add(M.yellow, new THREE.PlaneGeometry(0.25, 3).rotateX(-Math.PI / 2), sg * ring, 0.02, s);
    batch.add(M.yellow, new THREE.PlaneGeometry(3, 0.25).rotateX(-Math.PI / 2), s, 0.021, sg * ring);
  }
  // boundary wall buildings (solid + hookable)
  for (const [x, z, w, d, h, style] of wallBuildings) {
    building(x, z, w, d, h, style);
    batch.add(M.sidewalk, boxGeo(w + 2, 0.25, d + 2, 2), x, 0.125, z);
  }
  batch.flush(scene);

  // the city keeps going outside the arena: a second ring of buildings + far skyline (decor only)
  const sky = new Batch();
  for (let side = 0; side < 4; side++) {
    let s = -half - 90;
    while (s < half + 90) {
      const w = R(16, 34), h = R(50, 170), d = R(18, 34), style = pick(['glass', 'navy', 'office', 'white', 'beige']);
      const c = s + w / 2, off = half + 30 + R(0, 40) + d / 2;
      if (side === 0) sky.add(M[style], boxGeo(w, h, d, 4, ['px', 'nx', 'pz', 'nz', 'py']), c, h / 2, off);
      else if (side === 1) sky.add(M[style], boxGeo(w, h, d, 4, ['px', 'nx', 'pz', 'nz', 'py']), c, h / 2, -off);
      else if (side === 2) sky.add(M[style], boxGeo(d, h, w, 4, ['px', 'nx', 'pz', 'nz', 'py']), off, h / 2, c);
      else sky.add(M[style], boxGeo(d, h, w, 4, ['px', 'nx', 'pz', 'nz', 'py']), -off, h / 2, c);
      s += w + R(2, 8);
    }
  }
  for (let i = 0; i < 110; i++) {
    const a = i / 110 * Math.PI * 2 + rnd() * 0.04, r = R(360, 520);
    const w = R(16, 40), h = R(40, 220), style = pick(['glass', 'navy', 'office', 'white']);
    sky.add(M[style], boxGeo(w, h, w, 4, ['px', 'nx', 'pz', 'nz']), Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r, -a);
  }
  sky.flush(scene, { shadows: false });

  // spawns: 4 rooftops + 4 street corners (exactly 8, deterministic)
  roofSpawns.sort((a, b) => a.x - b.x || a.z - b.z);
  const spawns = [];
  for (let i = 0; i < 4 && roofSpawns.length; i++) spawns.push(roofSpawns[Math.floor(i * roofSpawns.length / 4)]);
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (const [sx, sz] of corners) spawns.push(new V3(sx * PITCH * 0.5 + sx * 3, 0.05, sz * PITCH * 0.5));
  while (spawns.length < 8) spawns.push(streetPts[spawns.length]);
  return { colliders, walkables, spawns, streetPts, bounds: half - 0.5 };
}

// ------------------------------------------------------------------ sky dome
export function addSky(scene) {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x1c64d6) }, mid: { value: new THREE.Color(0x4f9cf0) }, bottom: { value: new THREE.Color(0xbfe3ff) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.15 ? mix(mid, top, smoothstep(0.15, 0.7, h)) : mix(bottom, mid, smoothstep(-0.05, 0.15, h));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(geo, mat); sky.renderOrder = -1; scene.add(sky);
  // soft clouds
  const cm = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  const b = new Batch();
  const rnd = mulberry32(7);
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2, r = 350 + rnd() * 300, y = 120 + rnd() * 120;
    for (let j = 0; j < 5; j++) b.add(cm, new THREE.SphereGeometry(10 + rnd() * 14, 8, 6), Math.cos(a) * r + (rnd() - .5) * 40, y + (rnd() - .5) * 10, Math.sin(a) * r + (rnd() - .5) * 40);
  }
  b.flush(scene, { shadows: false });
  return sky;
}

// fast ray vs AABB list -> nearest distance (or Infinity)
export function rayBoxes(boxes, o, d, maxT) {
  let best = maxT;
  const ix = 1 / d.x, iy = 1 / d.y, iz = 1 / d.z;
  for (const b of boxes) {
    let t1 = (b.min.x - o.x) * ix, t2 = (b.max.x - o.x) * ix;
    let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
    t1 = (b.min.y - o.y) * iy; t2 = (b.max.y - o.y) * iy;
    tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    t1 = (b.min.z - o.z) * iz; t2 = (b.max.z - o.z) * iz;
    tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmax >= Math.max(tmin, 0) && tmin < best) best = Math.max(tmin, 0);
  }
  return best;
}
