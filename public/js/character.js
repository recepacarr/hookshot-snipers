// Character: loads the user's GLB (16 rigid R15-style parts, no skeleton),
// builds a jointed rig (pivot hierarchy), and drives procedural animations.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V3 = THREE.Vector3;
export const CHAR_HEIGHT = 1.9;   // metres, feet to hat top

// normalised node name -> part key
const PART_OF = {
  torso: 'torso', head: 'head', face: 'head', hat: 'head',
  armleftupper: 'uArmL', armleftlower: 'lArmL', armlefthand: 'handL',
  armrightupper: 'uArmR', armrightlower: 'lArmR', armrighthand: 'handR',
  legleftupper: 'uLegL', legleftlower: 'lLegL', legleftfoot: 'footL',
  legrightupper: 'uLegR', legrightlower: 'lLegR', legrightfoot: 'footR',
};
const HIT_OF = { head: 'head', torso: 'body', uArmL: 'body', lArmL: 'body', handL: 'body', uArmR: 'body', lArmR: 'body', handR: 'body' };
const norm = (s) => (s || '').toLowerCase().replace(/[^a-z]/g, '');

let template = null;      // rigged, scaled model (Group)
export let fpArms = null; // { right: Object3D, left: Object3D } first-person forearm+hand templates
export const charColors = { sleeve: 0x1f232b, skin: 0xd8d8d8, torso: 0x1f232b };

export async function loadCharacter(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const src = gltf.scene;
  src.updateMatrixWorld(true);

  // 1) collect the part nodes (the named parents of each mesh)
  const parts = {};
  src.traverse((o) => {
    if (!o.isMesh) return;
    const key = PART_OF[norm(o.parent && o.parent.name)];
    if (!key) { o.visible = false; return; }
    (parts[key] ||= []).push(o);
    o.castShadow = true;
    o.userData.hit = key.startsWith('uLeg') || key.startsWith('lLeg') || key.startsWith('foot') ? 'leg' : (HIT_OF[key] || 'body');
    if (o.material) { o.material = o.material.clone(); o.material.side = THREE.FrontSide; }
  });
  const box = (k) => { const b = new THREE.Box3(); parts[k].forEach(m => b.expandByObject(m)); return b; };
  const B = {}; for (const k in parts) B[k] = box(k);
  const C = (k) => B[k].getCenter(new V3());
  const all = new THREE.Box3(); Object.values(B).forEach(b => all.union(b));

  // 2) joint positions in model space (derived from the part bounds)
  const J = {
    root:      new V3(0, B.torso.min.y + 0.1, C('torso').z),
    neck:      new V3(0, B.head.min.y + 0.05, C('head').z),
    shoulderL: new V3(C('uArmL').x + 0.12, B.uArmL.max.y - 0.25, C('uArmL').z),
    elbowL:    new V3(C('lArmL').x, B.lArmL.max.y - 0.22, C('lArmL').z),
    wristL:    new V3(C('handL').x, B.handL.max.y - 0.12, C('handL').z),
    shoulderR: new V3(C('uArmR').x - 0.12, B.uArmR.max.y - 0.25, C('uArmR').z),
    elbowR:    new V3(C('lArmR').x, B.lArmR.max.y - 0.22, C('lArmR').z),
    wristR:    new V3(C('handR').x, B.handR.max.y - 0.12, C('handR').z),
    hipL:      new V3(C('uLegL').x, B.uLegL.max.y - 0.15, C('uLegL').z),
    kneeL:     new V3(C('lLegL').x, B.lLegL.max.y - 0.12, C('lLegL').z),
    ankleL:    new V3(C('footL').x, B.footL.max.y - 0.1, C('lLegL').z),
    hipR:      new V3(C('uLegR').x, B.uLegR.max.y - 0.15, C('uLegR').z),
    kneeR:     new V3(C('lLegR').x, B.lLegR.max.y - 0.12, C('lLegR').z),
    ankleR:    new V3(C('footR').x, B.footR.max.y - 0.1, C('lLegR').z),
  };
  const PARENT = {
    neck: 'root', shoulderL: 'root', elbowL: 'shoulderL', wristL: 'elbowL',
    shoulderR: 'root', elbowR: 'shoulderR', wristR: 'elbowR',
    hipL: 'root', kneeL: 'hipL', ankleL: 'kneeL', hipR: 'root', kneeR: 'hipR', ankleR: 'kneeR',
  };
  const OWNS = {
    root: ['torso'], neck: ['head'], shoulderL: ['uArmL'], elbowL: ['lArmL'], wristL: ['handL'],
    shoulderR: ['uArmR'], elbowR: ['lArmR'], wristR: ['handR'],
    hipL: ['uLegL'], kneeL: ['lLegL'], ankleL: ['footL'], hipR: ['uLegR'], kneeR: ['lLegR'], ankleR: ['footR'],
  };

  // 3) build the pivot hierarchy, then re-parent meshes while keeping their world transform
  const rig = new THREE.Group(); rig.name = 'rig';
  const piv = {};
  for (const name of Object.keys(J)) { const g = new THREE.Group(); g.name = 'J_' + name; piv[name] = g; }
  piv.root.position.copy(J.root); rig.add(piv.root);
  for (const [name, parent] of Object.entries(PARENT)) {
    piv[name].position.copy(J[name]).sub(J[parent]);
    piv[parent].add(piv[name]);
  }
  rig.updateMatrixWorld(true);
  for (const [name, keys] of Object.entries(OWNS)) for (const k of keys) for (const m of parts[k]) piv[name].attach(m);

  // 4) scale so feet sit at y=0 and the model is CHAR_HEIGHT tall, facing -Z
  const s = CHAR_HEIGHT / (all.max.y - all.min.y);
  const model = new THREE.Group(); model.name = 'character';
  rig.scale.setScalar(s); rig.position.y = -all.min.y * s;
  model.add(rig);
  template = model;

  // 5) first-person arm templates: elbow subtree (forearm + wrist + hand)
  const armClone = (side) => {
    const src = piv['elbow' + side];
    const g = new THREE.Group();
    const c = src.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0);
    c.traverse(o => { if (o.isMesh) { o.castShadow = false; o.material = o.material.clone(); } });
    c.scale.setScalar(s); g.add(c);
    g.updateMatrixWorld(true);
    // hand centre and forearm bounds in the (unscaled) outer group's space
    const wrist = c.getObjectByName('J_wrist' + side);
    const hand = new THREE.Box3().setFromObject(wrist);
    const fore = new THREE.Box3();
    c.children.forEach(ch => { if (ch !== wrist) fore.expandByObject(ch); });
    g.userData = { hand: hand.getCenter(new V3()), fore };
    return g;
  };
  fpArms = { right: armClone('R'), left: armClone('L'), scale: s };
  const col = (k, d) => { const m = parts[k] && parts[k][0] && parts[k][0].material; return m && m.color ? m.color.getHex() : d; };
  charColors.sleeve = col('lArmR', 0x1f232b); charColors.skin = col('handR', 0xd8d8d8); charColors.torso = col('torso', 0x1f232b);
  return model;
}

// ------------------------------------------------------------------ instances
export function createCharacter(ent, { tint = null, name = '' } = {}) {
  const g = template.clone(true);
  const j = {};
  g.traverse((o) => {
    if (o.name && o.name.startsWith('J_')) j[o.name.slice(2)] = o;
    if (o.isMesh) {
      o.material = o.material.clone();
      if (tint && o.userData.hit !== 'head') o.material.color.multiply(new THREE.Color(tint).lerp(new THREE.Color(0xffffff), 0.35));
      o.userData.ent = ent; o.userData.part = o.userData.hit;
      ent.hitMeshes.push(o);
    }
  });
  // weapon socket in front of the chest, pitched with aim
  const aim = new THREE.Group(); aim.position.set(0.18, 1.32, -0.1); g.add(aim);
  return { g, j, aim, deadT: 0 };
}

const lerpA = (o, x, y, z, k) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };

/**
 * Procedural animation. st = { speed, onGround, vy, pitch, grapple, kicking, sliding, alive, weapon, dt }
 */
export function animateCharacter(c, st) {
  const { j } = c; const dt = st.dt; const k = Math.min(1, dt * 14);
  c.phase = (c.phase || 0) + st.speed * dt * 1.25;
  const run = Math.min(1, st.speed / 8);
  const sw = Math.sin(c.phase);

  if (!st.alive) {             // death: topple backwards
    c.deadT += dt;
    lerpA(j.root, -1.45, 0, 0.2, Math.min(1, dt * 6));
    j.root.position.y += ((j.root.userData.y0 ??= j.root.position.y) * 0.25 - j.root.position.y) * Math.min(1, dt * 6);
    return;
  }
  if (c.deadT > 0) { c.deadT = 0; j.root.rotation.set(0, 0, 0); if (j.root.userData.y0 != null) j.root.position.y = j.root.userData.y0; }

  const p = st.pitch || 0;
  const melee = st.weapon === 'knife';
  // torso
  let rootX = 0, rootZ = 0;
  if (st.kicking) rootX = -0.45; else if (st.sliding) rootX = -0.7; else if (st.grapple && !st.onGround) rootX = 0.35; else if (st.onGround) rootX = 0.14 * run;
  lerpA(j.root, rootX, Math.sin(c.phase) * 0.08 * run, rootZ, k);
  lerpA(j.neck, p * 0.6 - rootX * 0.5, 0, 0, k);

  // legs
  if (st.kicking) {
    lerpA(j.hipR, 1.7, 0, 0, k); lerpA(j.kneeR, 0, 0, 0, k);
    lerpA(j.hipL, -0.3, 0, 0, k); lerpA(j.kneeL, -0.9, 0, 0, k);
  } else if (st.sliding) {
    lerpA(j.hipR, 1.3, 0, 0, k); lerpA(j.kneeR, -0.2, 0, 0, k);
    lerpA(j.hipL, 0.6, 0, 0, k); lerpA(j.kneeL, -1.4, 0, 0, k);
  } else if (st.grapple && !st.onGround) {        // flying on the rope: legs trail behind, slight swing
    const s2 = Math.sin(performance.now() / 180);
    lerpA(j.hipL, -0.35 + s2 * 0.15, 0, 0.08, k); lerpA(j.kneeL, -0.7, 0, 0, k);
    lerpA(j.hipR, -0.15 - s2 * 0.15, 0, -0.08, k); lerpA(j.kneeR, -1.0, 0, 0, k);
  } else if (!st.onGround) {
    const tuck = st.vy > 0 ? 1 : 0.5;
    lerpA(j.hipL, 0.9 * tuck, 0, 0, k); lerpA(j.kneeL, -1.3 * tuck, 0, 0, k);
    lerpA(j.hipR, 0.2, 0, 0, k); lerpA(j.kneeR, -0.6, 0, 0, k);
  } else {
    lerpA(j.hipL, sw * 0.85 * run, 0, 0, k); lerpA(j.hipR, -sw * 0.85 * run, 0, 0, k);
    lerpA(j.kneeL, -Math.max(0, -sw) * 1.3 * run, 0, 0, k);
    lerpA(j.kneeR, -Math.max(0, sw) * 1.3 * run, 0, 0, k);
  }
  lerpA(j.ankleL, 0, 0, 0, k); lerpA(j.ankleR, 0, 0, 0, k);

  // arms: hold the rifle (right on grip, left on handguard), or swing a knife,
  // and raise the left (gauntlet) arm toward the grapple point
  if (melee) {
    lerpA(j.shoulderR, 0.9 + p * 0.5, 0, 0.15, k); lerpA(j.elbowR, -0.9, 0, 0, k);
  } else {
    lerpA(j.shoulderR, 1.35 + p, 0.25, 0.0, k); lerpA(j.elbowR, -0.55, 0, 0, k);
  }
  if (st.grapple) {
    lerpA(j.shoulderL, 2.6 + p * 0.5, 0, -0.15, k); lerpA(j.elbowL, 0, 0, 0, k);
  } else if (melee) {
    lerpA(j.shoulderL, sw * 0.6 * run, 0, -0.1, k); lerpA(j.elbowL, -0.4, 0, 0, k);
  } else {
    lerpA(j.shoulderL, 1.45 + p, -0.55, 0.15, k); lerpA(j.elbowL, -0.25, 0, 0, k);
  }
  lerpA(j.wristR, 0, 0, 0, k); lerpA(j.wristL, 0, 0, 0, k);
  c.aim.rotation.x = p;
}
