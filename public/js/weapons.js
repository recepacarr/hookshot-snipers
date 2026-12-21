// Detailed procedural weapons: two sniper rifles (BUZKIRAN / MAGMA), knife, grapple gauntlet.
// Gun space: origin at the pistol-grip top, forward = -Z, up = +Y, units = metres.
import * as THREE from 'three';
const V3 = THREE.Vector3;

// ------------------------------------------------------------------ helpers
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// side profile (f = forward, y = up) extruded across X
function profile(pts, width, mat, bevel = 0.006, holes = []) {
  const s = new THREE.Shape(pts.map(([f, y]) => new THREE.Vector2(f, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([f, y]) => new THREE.Vector2(f, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(Math.PI / 2);           // shape x (forward) -> -Z
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
const box = (p, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
// cylinder along Z: z0 rear, z1 front (both in "forward" metres, i.e. -Z world)
const tube = (p, rRear, rFront, f0, f1, m, x = 0, y = 0, seg = 16) => {
  const g = new THREE.CylinderGeometry(rFront, rRear, f1 - f0, seg); g.rotateX(-Math.PI / 2);
  const o = new THREE.Mesh(g, m); o.position.set(x, y, -(f0 + f1) / 2); p.add(o); return o;
};
const ring = (p, r, t, f, m, x = 0, y = 0) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 20), m); o.position.set(x, y, -f); p.add(o); return o; };

const glowTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
export const GLOW_TEX = glowTex;
const flakeTex = canvasTex(64, 64, (g) => {
  g.translate(32, 32); g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26); g.moveTo(0, -14); g.lineTo(-7, -21); g.moveTo(0, -14); g.lineTo(7, -21); g.stroke(); }
});
const flashTex = canvasTex(128, 128, (g) => {
  g.translate(64, 64);
  for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); const gr = g.createLinearGradient(0, 0, 0, -60); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(1, 'rgba(255,180,60,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(-7, 0); g.lineTo(0, -(i % 2 ? 40 : 62)); g.lineTo(7, 0); g.fill(); }
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 26); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill();
});
function sprite(tex, color, size, additive = true) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.scale.setScalar(size); return s;
}

// ------------------------------------------------------------------ themes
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
export const SNIPERS = {
  frost: { id: 'frost', name: 'BUZKIRAN', color: 0x6fe4ff, tracer: 0x9ff3ff, mag: 5, cd: 1.15, body: 90, leg: 60 },
  magma: { id: 'magma', name: 'MAGMA', color: 0xff7a1a, tracer: 0xffa040, mag: 7, cd: 0.8, body: 75, leg: 55 },
};
function themeMaterials(id) {
  if (id === 'frost') {
    return {
      body: new THREE.MeshStandardMaterial({ color: 0xeef4fa, roughness: 0.32, metalness: 0.15 }),
      body2: new THREE.MeshStandardMaterial({ color: 0xc9dbe8, roughness: 0.35, metalness: 0.3 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x8ea4b6, roughness: 0.28, metalness: 0.85 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x27313c, roughness: 0.45, metalness: 0.6 }),
      accent: new THREE.MeshStandardMaterial({ color: 0x9fe9ff, emissive: 0x2fb6ff, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85, flatShading: true }),
      lens: new THREE.MeshBasicMaterial({ color: 0xa8f4ff }),
    };
  }
  const { map, em } = lavaTextures();
  return {
    body: new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xff6a10, emissiveIntensity: 1.6, roughness: 0.85, metalness: 0.05, flatShading: true }),
    body2: new THREE.MeshStandardMaterial({ color: 0x3a302b, map, emissiveMap: em, emissive: 0xff5000, emissiveIntensity: 1.0, roughness: 0.9, flatShading: true }),
    trim: new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.4, metalness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x141010, roughness: 0.35, metalness: 0.7 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xffb040, emissive: 0xff5a00, emissiveIntensity: 2.2, roughness: 0.4, flatShading: true }),
    obsidian: new THREE.MeshStandardMaterial({ color: 0x120c0b, roughness: 0.08, metalness: 0.6, flatShading: true }),
    lens: new THREE.MeshBasicMaterial({ color: 0xffc070 }),
  };
}

// ------------------------------------------------------------------ sniper
export function buildSniper(id, { lite = false } = {}) {
  const M = themeMaterials(id);
  const frost = id === 'frost';
  const G = new THREE.Group(); G.name = 'sniper_' + id;
  const P = { emit: [], glow: [], mats: M };

  // stock (thumbhole) + cheek riser + butt pad
  const stockPts = frost
    ? [[-0.1, 0.065], [-0.3, 0.075], [-0.5, 0.085], [-0.53, 0.09], [-0.535, -0.125], [-0.47, -0.135], [-0.34, -0.075], [-0.16, -0.045], [-0.09, -0.005]]
    : [[-0.1, 0.07], [-0.26, 0.095], [-0.46, 0.1], [-0.52, 0.08], [-0.54, -0.13], [-0.44, -0.15], [-0.32, -0.085], [-0.15, -0.05], [-0.09, -0.005]];
  const hole = [[-0.15, -0.005], [-0.27, 0.01], [-0.29, -0.035], [-0.16, -0.035]];
  G.add(profile(stockPts, frost ? 0.056 : 0.066, M.body, 0.008, [hole]));
  box(G, 0.048, 0.022, 0.16, M.body2, 0, 0.098, 0.26);                 // cheek riser
  for (const zz of [0.2, 0.32]) tube(G, 0.009, 0.009, -zz - 0.004, -zz + 0.004, M.trim, 0, 0.085).rotation.z = 0;
  box(G, 0.062, 0.235, 0.03, M.dark, 0, -0.018, 0.545);                // butt pad
  for (let i = 0; i < 5; i++) box(G, 0.064, 0.004, 0.032, M.trim, 0, -0.11 + i * 0.05, 0.545);
  // pistol grip
  G.add(profile([[0.0, -0.012], [0.035, -0.012], [0.012, -0.15], [-0.032, -0.158], [-0.048, -0.135], [-0.018, -0.02]], 0.044, M.dark, 0.006));
  for (let i = 0; i < 6; i++) box(G, 0.046, 0.003, 0.012, M.trim, 0, -0.04 - i * 0.018, 0.008 + i * 0.004);
  // receiver
  G.add(profile([[-0.11, -0.014], [0.3, -0.014], [0.3, 0.062], [0.27, 0.078], [-0.07, 0.078], [-0.11, 0.058]], 0.062, M.trim, 0.005));
  box(G, 0.004, 0.028, 0.09, M.dark, 0.032, 0.04, -0.1);                // ejection port
  // trigger + guard
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0045, 6, 16, Math.PI), M.trim);
  guard.rotation.set(0, Math.PI / 2, Math.PI); guard.position.set(0, -0.018, -0.05); G.add(guard);
  const trig = box(G, 0.008, 0.032, 0.008, M.dark, 0, -0.03, -0.045); trig.rotation.x = 0.35;
  // rail with ridges
  box(G, 0.03, 0.012, 0.36, M.dark, 0, 0.086, -0.11);
  if (!lite) for (let i = 0; i < 17; i++) box(G, 0.034, 0.006, 0.008, M.dark, 0, 0.094, 0.06 - i * 0.021);

  // bolt (animated)
  const bolt = new THREE.Group(); bolt.position.set(0.0, 0.042, 0.02); G.add(bolt);
  tube(bolt, 0.014, 0.014, -0.03, 0.12, M.trim, 0.012, 0);
  const handle = tube(bolt, 0.006, 0.006, 0, 0.07, M.trim); handle.rotation.set(0, Math.PI / 2, -0.4); handle.position.set(0.05, -0.012, -0.0);
  const knob = new THREE.Mesh(frost ? new THREE.OctahedronGeometry(0.019, 0) : new THREE.IcosahedronGeometry(0.017, 0), M.accent);
  knob.position.set(0.085, -0.03, 0); bolt.add(knob);
  P.bolt = bolt; P.boltHome = bolt.position.clone();

  // magazine (animated)
  const mag = new THREE.Group(); mag.position.set(0, -0.012, -0.2); G.add(mag);
  const mg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.085), M.dark); mg.position.y = -0.05; mg.rotation.x = -0.12; mag.add(mg);
  box(mag, 0.054, 0.014, 0.09, M.trim, 0, -0.1, 0.006);
  if (!lite) for (let i = 0; i < 3; i++) box(mag, 0.052, 0.004, 0.087, M.trim, 0, -0.03 - i * 0.022, 0.0);
  const magGlow = box(mag, 0.03, 0.05, 0.004, M.accent, 0.026, -0.05, 0); magGlow.rotation.y = Math.PI / 2;
  P.mag = mag; P.magHome = mag.position.clone();

  // handguard (octagonal) with M-LOK slots, inner glow core
  const hg = tube(G, 0.033, 0.031, 0.29, 0.64, M.body, 0, 0.032, 8); hg.rotation.z = Math.PI / 8;
  if (!lite) for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) box(G, 0.005, 0.012, 0.045, frost ? M.dark : M.accent, sx * 0.032, 0.032, -0.34 - i * 0.075);
  for (let i = 0; i < 3; i++) box(G, 0.016, 0.006, 0.05, M.dark, 0, 0.0, -0.36 - i * 0.09);    // bottom slots
  // barrel + fluting + muzzle brake
  tube(G, 0.0135, 0.0125, 0.3, 1.02, M.trim, 0, 0.032, 14);
  if (!lite) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; box(G, 0.003, 0.003, 0.33, M.dark, Math.cos(a) * 0.0128, 0.032 + Math.sin(a) * 0.0128, -0.82); }
  const brake = new THREE.Group(); brake.position.set(0, 0.032, -1.06); G.add(brake);
  box(brake, 0.044, 0.036, 0.085, M.trim, 0, 0, 0);
  for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) box(brake, 0.006, 0.026, 0.012, M.dark, sx * 0.022, 0, 0.028 - i * 0.026);
  tube(brake, 0.017, 0.017, 0.04, 0.055, M.trim);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.032, -1.12); G.add(muzzle); P.muzzle = muzzle;
  const eject = new THREE.Object3D(); eject.position.set(0.04, 0.045, -0.1); G.add(eject); P.eject = eject;

  // scope
  const sy = 0.128;
  tube(G, 0.024, 0.024, -0.04, 0.28, M.dark, 0, sy);
  tube(G, 0.031, 0.024, -0.1, -0.04, M.dark, 0, sy);                 // ocular bell
  tube(G, 0.024, 0.037, 0.28, 0.35, M.dark, 0, sy);                  // objective bell
  tube(G, 0.037, 0.037, 0.35, 0.42, M.body2, 0, sy);                 // sunshade
  for (const f of [-0.08, 0.3, 0.4]) ring(G, 0.033, 0.004, f, M.trim, 0, sy);
  tube(G, 0.015, 0.015, 0.1, 0.13, M.trim, 0, sy + 0.025).rotation.x = 0; // elevation turret (vertical)
  const elev = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 14), M.trim); elev.position.set(0, sy + 0.033, -0.115); G.add(elev);
  const elevCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 14), M.accent); elevCap.position.set(0, sy + 0.05, -0.115); G.add(elevCap);
  const wind = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 14).rotateZ(Math.PI / 2), M.trim); wind.position.set(0.033, sy, -0.115); G.add(wind);
  const par = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.024, 14).rotateZ(Math.PI / 2), M.trim); par.position.set(-0.031, sy, -0.115); G.add(par);
  // scope rings + mounts
  for (const f of [0.02, 0.21]) { ring(G, 0.026, 0.006, f, M.trim, 0, sy); box(G, 0.022, 0.034, 0.018, M.trim, 0, 0.105, -f); }
  // lenses
  const lensF = new THREE.Mesh(new THREE.CircleGeometry(0.034, 24), M.lens); lensF.position.set(0, sy, -0.421); lensF.rotation.y = Math.PI; G.add(lensF);
  const lensR = new THREE.Mesh(new THREE.CircleGeometry(0.028, 24), new THREE.MeshStandardMaterial({ color: 0x0a1a24, roughness: 0.05, metalness: 0.9 })); lensR.position.set(0, sy, 0.101); G.add(lensR);
  const lg = sprite(glowTex, SNIPERS[id].color, 0.12); lg.position.set(0, sy, -0.43); G.add(lg); P.glow.push(lg);
  const lg2 = sprite(glowTex, SNIPERS[id].color, 0.05); lg2.position.set(0, sy, 0.105); G.add(lg2); P.glow.push(lg2);

  // bipod (folded)
  if (!lite) for (const sx of [-1, 1]) {
    tube(G, 0.006, 0.006, 0.42, 0.62, M.dark, sx * 0.016, -0.012);
    box(G, 0.016, 0.01, 0.02, M.trim, sx * 0.016, -0.012, -0.63);
  }
  box(G, 0.04, 0.02, 0.03, M.trim, 0, 0.005, -0.42);

  // ---- theme decoration
  if (frost) {
    const shard = (x, y, z, len, rx, ry, rz, r = 0.016) => {
      const g = new THREE.ConeGeometry(r, len, 5); g.translate(0, len / 2, 0);
      const m = new THREE.Mesh(g, M.accent); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); G.add(m); return m;
    };
    // crystal fins along the stock, swept back
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) shard(sx * 0.03, 0.03 - i * 0.03, 0.18 + i * 0.07, 0.12 + i * 0.03, 0.9 + i * 0.12, 0, -sx * (0.9 + i * 0.1), 0.014);
      for (let i = 0; i < 3; i++) shard(sx * 0.03, 0.045, -0.36 - i * 0.09, 0.06 + i * 0.015, -1.1, 0, -sx * 1.2, 0.01);
    }
    // crown of crystals around the muzzle brake
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const s = shard(Math.cos(a) * 0.026, 0.032 + Math.sin(a) * 0.026, -1.03, 0.07, 0, 0, 0, 0.008); s.lookAt(new V3(Math.cos(a) * 0.4, 0.032 + Math.sin(a) * 0.4, -1.25)); s.rotateX(Math.PI / 2); }
    // big crystal on the receiver top-rear
    const big = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), M.accent); big.scale.set(0.8, 1.6, 0.8); big.position.set(0, 0.1, 0.12); big.rotation.z = 0.3; G.add(big);
    // frost crust on the stock
    if (!lite) for (let i = 0; i < 18; i++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.008 + Math.random() * 0.01, 0), M.accent); c.position.set((Math.random() < .5 ? -1 : 1) * 0.03, -0.1 + Math.random() * 0.17, 0.2 + Math.random() * 0.3); G.add(c); }
    P.emit.push(new V3(0, 0.05, -0.6), new V3(0, 0.1, 0.25), new V3(0, 0.03, -1.0), new V3(0.03, 0, 0.35));
  } else {
    const rock = (x, y, z, s, sx = 1, sy2 = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.body2); m.position.set(x, y, z); m.scale.set(sx, sy2, sz); m.rotation.set(Math.random() * 3, Math.random() * 3, 0); G.add(m); return m; };
    const spike = (x, y, z, len, rx, rz, r = 0.012) => { const g = new THREE.ConeGeometry(r, len, 4); g.translate(0, len / 2, 0); const m = new THREE.Mesh(g, M.obsidian); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); G.add(m); return m; };
    // rock plates on the stock and handguard
    for (const sx of [-1, 1]) { rock(sx * 0.03, 0.0, 0.33, 0.06, 0.5, 1, 1.4); rock(sx * 0.03, 0.02, -0.46, 0.045, 0.6, 0.9, 1.5); }
    rock(0, -0.05, -0.55, 0.04, 1.1, 0.7, 1.8);
    // obsidian spikes on the stock comb and barrel shroud
    for (let i = 0; i < 5; i++) spike(0, 0.09, 0.2 + i * 0.06, 0.05 + (i % 2) * 0.03, 0.7, 0);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) spike(sx * 0.03, 0.06, -0.33 - i * 0.1, 0.05, -0.9, -sx * 0.9, 0.009);
    // molten core visible in the handguard + glowing barrel shroud ring
    tube(G, 0.018, 0.018, 0.33, 0.6, M.accent, 0, 0.032, 10).scale.set(1.9, 1, 1);
    for (const f of [0.68, 0.76, 0.84]) ring(G, 0.017, 0.004, f, M.accent, 0, 0.032);
    // rock chunk on the muzzle brake
    const mr = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035, 0), M.body); mr.position.set(0, 0.032, -1.05); mr.scale.set(1.1, 1, 1.4); G.add(mr);
    P.emit.push(new V3(0, 0.03, -0.45), new V3(0, 0.09, 0.3), new V3(0, 0.03, -1.05), new V3(0.03, 0.0, 0.4), new V3(-0.03, 0.0, 0.4));
  }
  G.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  G.userData.parts = P;
  return G;
}

// ------------------------------------------------------------------ knife
export function buildKnife() {
  const G = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.12, metalness: 0.95 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x9ff3ff, emissive: 0x2fb6ff, emissiveIntensity: 1.2, roughness: 0.2 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.7 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x8ea4b6, roughness: 0.3, metalness: 0.8 });
  // blade (tanto profile, forward = -Z)
  G.add(profile([[0.0, -0.012], [0.2, -0.012], [0.235, 0.005], [0.205, 0.024], [0.0, 0.026]], 0.008, steel, 0.0015));
  G.add(profile([[0.02, -0.014], [0.2, -0.014], [0.236, 0.004], [0.232, 0.006], [0.198, -0.009], [0.02, -0.009]], 0.009, edge, 0.0));
  box(G, 0.01, 0.004, 0.16, trim, 0, 0.018, -0.1);                         // fuller
  box(G, 0.034, 0.05, 0.012, trim, 0, 0.007, 0.004);                         // guard
  tube(G, 0.014, 0.016, -0.13, -0.005, grip, 0, 0.006, 10);
  for (let i = 0; i < 5; i++) ring(G, 0.0165, 0.0025, -0.02 - i * 0.022, trim, 0, 0.006);
  tube(G, 0.017, 0.017, -0.14, -0.128, trim, 0, 0.006, 10);
  G.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return G;
}

// ------------------------------------------------------------------ grapple gauntlet (sized to a forearm box)
export function buildGauntlet(size) {
  const G = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xe9eef3, roughness: 0.3, metalness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a323b, roughness: 0.5, metalness: 0.6 });
  const core = new THREE.MeshStandardMaterial({ color: 0x9ff3ff, emissive: 0x24c8ff, emissiveIntensity: 2, roughness: 0.2 });
  const w = size.x * 1.08, d = size.z * 1.08, L = size.y * 0.7;
  const r = Math.max(w, d) / 2;
  // rounded armour bracer along the forearm (-Y = toward the hand)
  const cyl = (rt, rb, h, m, y, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.y = y; G.add(o); return o; };
  cyl(r * 0.98, r * 1.04, L, shell, -L / 2).scale.set(w / (2 * r), 1, d / (2 * r));
  cyl(r * 1.06, r * 1.06, L * 0.1, dark, -L * 0.08).scale.set(w / (2 * r), 1, d / (2 * r));
  cyl(r * 1.08, r * 1.08, L * 0.09, dark, -L * 0.9).scale.set(w / (2 * r), 1, d / (2 * r));
  // armour plate on top with a glowing energy line
  box(G, w * 0.7, L * 0.62, 0.02, shell, 0, -L * 0.48, -d / 2 - 0.006);
  box(G, w * 0.18, L * 0.52, 0.012, core, 0, -L * 0.48, -d / 2 - 0.02);
  for (let i = 0; i < 3; i++) box(G, w * 0.5, 0.006, 0.014, core, 0, -L * (0.28 + i * 0.12), -d / 2 - 0.018);
  // launcher barrel under the wrist
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.22, w * 0.26, L * 0.7, 12), dark); bar.position.set(0, -L * 0.75, d * 0.62); G.add(bar);
  const cell = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.16, w * 0.16, L * 0.3, 12), core); cell.position.set(0, -L * 0.6, d * 0.62); G.add(cell);
  // claw at the muzzle
  const claw = new THREE.Group(); claw.position.set(0, -L * 1.12, d * 0.62); G.add(claw);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.ConeGeometry(w * 0.07, L * 0.22, 4), shell);
    p.position.set(Math.cos(a) * w * 0.15, 0, Math.sin(a) * w * 0.15); p.rotation.set(Math.PI + Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4); claw.add(p);
  }
  const tipGlow = sprite(glowTex, 0x6fe4ff, w * 1.2); claw.add(tipGlow);
  G.userData = { claw, core, tipGlow };
  G.traverse((o) => { if (o.isMesh) o.castShadow = false; });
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
    s.material.map = o.tex === 'flake' ? flakeTex : glowTex;
    s.material.color.set(o.color); s.material.blending = o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending;
    s.material.rotation = Math.random() * 6;
    s.userData = { v: o.vel || new V3(), life: o.life, max: o.life, s0: o.size, s1: o.size1 ?? o.size, g: o.gravity || 0, spin: o.spin || 0, op: o.opacity ?? 1 };
    s.scale.setScalar(o.size); s.material.opacity = s.userData.op;
    this.live.push(s);
  }
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i], u = s.userData;
      u.life -= dt;
      if (u.life <= 0) { s.visible = false; this.live.splice(i, 1); this.pool.push(s); continue; }
      const t = 1 - u.life / u.max;
      u.v.y -= u.g * dt; s.position.addScaledVector(u.v, dt);
      s.scale.setScalar(u.s0 + (u.s1 - u.s0) * t);
      s.material.opacity = u.op * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
      s.material.rotation += u.spin * dt;
    }
  }
}
export const FLASH_TEX = flashTex;
export function muzzleFlash() { const s = sprite(flashTex, 0xffffff, 0.3); s.visible = false; return s; }

// ------------------------------------------------------------------ HUD icons
export function renderIcon(renderer, obj, w = 220, h = 80, rotY = -Math.PI / 2) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2));
  const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(1, 2, 2); scene.add(dl);
  const o = obj.clone(true); o.rotation.y = rotY; scene.add(o);
  const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new V3()); const s = b.getSize(new V3());
  o.position.sub(c);
  const cam = new THREE.OrthographicCamera(-s.x * 0.55, s.x * 0.55, s.x * 0.55 * h / w, -s.x * 0.55 * h / w, -10, 10);
  cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0);
  const rt = new THREE.WebGLRenderTarget(w * 2, h * 2, { samples: 4 });
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
  const px = new Uint8Array(w * 2 * h * 2 * 4); renderer.readRenderTargetPixels(rt, 0, 0, w * 2, h * 2, px);
  const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; const g = cv.getContext('2d');
  const img = g.createImageData(w * 2, h * 2);
  for (let y = 0; y < h * 2; y++) img.data.set(px.subarray((h * 2 - 1 - y) * w * 8, (h * 2 - y) * w * 8), y * w * 8);
  g.putImageData(img, 0, 0); rt.dispose();
  return cv.toDataURL();
}
