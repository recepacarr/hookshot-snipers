// Hookshot Snipers - Colyseus game server
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server, Room } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 2567;

const KILL_LIMIT = 20;
const MATCH_TIME = 300;      // seconds
const RESPAWN_TIME = 3;      // seconds
const SPAWN_COUNT = 8;       // must match client spawn list
// must match public/js/weapons.js (cd = minimum ms between hits, a little below the client cooldown)
const WEAPONS = {
  frost:    { cd: 1000, range: 600, body: 90,  leg: 60, sniper: true },
  magma:    { cd: 650,  range: 600, body: 75,  leg: 55, sniper: true },
  volt:     { cd: 750,  range: 600, body: 85,  leg: 58, sniper: true },
  toxic:    { cd: 560,  range: 600, body: 72,  leg: 52, sniper: true },
  galaxy:   { cd: 1150, range: 600, body: 100, leg: 66, sniper: true },
  knife:    { cd: 330, range: 5, dmg: 60 },
  karambit: { cd: 250, range: 5, dmg: 55 },
  crystal:  { cd: 360, range: 5, dmg: 65 },
  cleaver:  { cd: 520, range: 5, dmg: 80 },
  katana:   { cd: 400, range: 5.5, dmg: 70 },
};
const SNIPER_IDS = Object.keys(WEAPONS).filter(k => WEAPONS[k].sniper);

const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

class ArenaRoom extends Room {
  maxClients = 12;

  onCreate() {
    this.players = new Map();
    this.timeLeft = MATCH_TIME;
    this.phase = 'play';
    this.endTimer = 0;
    this.snapAcc = 0;

    this.onMessage('st', (client, m) => {
      const p = this.players.get(client.sessionId);
      if (!p || !p.alive || !m) return;
      p.x = num(m.x, p.x); p.y = num(m.y, p.y); p.z = num(m.z, p.z);
      p.yaw = num(m.yaw); p.pitch = num(m.pitch);
      p.w = WEAPONS[m.w] ? m.w : 'frost';
      p.g = Array.isArray(m.g) && m.g.length === 3 ? m.g.map(v => num(v)) : null;
      p.k = !!m.k;
      p.sc = !!m.sc;
      p.sl = !!m.sl;
    });

    this.onMessage('shot', (client, m) => {
      if (!m || !Array.isArray(m.a) || !Array.isArray(m.b)) return;
      this.broadcast('shot', { id: client.sessionId, w: SNIPER_IDS.includes(m.w) ? m.w : 'frost', a: m.a.map(v => num(v)), b: m.b.map(v => num(v)) }, { except: client });
    });

    this.onMessage('fx', (client, m) => {
      if (!m || typeof m.t !== 'string') return;
      this.broadcast('fx', { id: client.sessionId, t: m.t.slice(0, 12) }, { except: client });
    });

    this.onMessage('hit', (client, m) => this.handleHit(client, m));

    this.onMessage('void', (client) => {
      const p = this.players.get(client.sessionId);
      if (!p || !p.alive) return;
      const credit = p.lastHitBy && Date.now() - p.lastHitTime < 6000 ? this.players.get(p.lastHitBy) : null;
      this.kill(p, credit, 'void', false);
    });

    this.setSimulationInterval((dt) => this.tick(dt / 1000), 50);
  }

  onJoin(client, options = {}) {
    const name = String(options.name || 'Oyuncu').replace(/[<>]/g, '').slice(0, 16) || 'Oyuncu';
    const p = {
      id: client.sessionId, name, skin: clampN(Math.floor(num(options.skin)), 0, 31),
      x: 0, y: 5, z: 0, yaw: 0, pitch: 0, w: 'sniper', g: null, k: false, sc: false,
      hp: 100, alive: true, inv: 2, respawn: 0, regen: 0,
      kills: 0, deaths: 0, heads: 0,
      lastHitBy: null, lastHitTime: 0, last: {},
    };
    this.players.set(client.sessionId, p);
    client.send('welcome', {
      id: client.sessionId, spawn: Math.floor(Math.random() * SPAWN_COUNT),
      killLimit: KILL_LIMIT, time: this.timeLeft, phase: this.phase,
    });
    this.broadcast('feed', { msg: `${name} oyuna katıldı` });
  }

  onLeave(client) {
    const p = this.players.get(client.sessionId);
    this.players.delete(client.sessionId);
    if (p) this.broadcast('feed', { msg: `${p.name} ayrıldı` });
  }

  handleHit(client, m) {
    if (this.phase !== 'play' || !m) return;
    const a = this.players.get(client.sessionId);
    const t = this.players.get(m.t);
    const wName = m.w;
    const w = WEAPONS[wName];
    if (!a || !t || !w || a === t || !a.alive || !t.alive || t.inv > 0) return;
    const now = Date.now();
    if (now - (a.last[wName] || 0) < w.cd) return;           // rate limit
    const dist = Math.hypot(a.x - t.x, a.y - t.y, a.z - t.z);
    if (dist > w.range + 6) return;                            // lag tolerance
    a.last[wName] = now;

    let dmg = w.dmg || 0, head = false;
    if (w.sniper) {
      head = m.part === 'head';
      dmg = head ? 150 : m.part === 'leg' ? w.leg : w.body;
    }
    t.hp -= dmg;
    t.regen = 4;
    t.lastHitBy = a.id; t.lastHitTime = now;
    client.send('hitok', { t: t.id, head, dmg: Math.min(dmg, Math.max(0, t.hp + dmg)) });
    if (t.hp <= 0) this.kill(t, a, wName, head);
  }

  kill(victim, killer, weapon, head) {
    if (!victim.alive) return;
    victim.alive = false; victim.hp = 0; victim.g = null;
    victim.respawn = RESPAWN_TIME; victim.deaths++;
    if (killer && killer !== victim) { killer.kills++; if (head) killer.heads++; }
    this.broadcast('kill', {
      k: killer ? killer.id : null, kn: killer ? killer.name : null,
      v: victim.id, vn: victim.name, w: weapon, h: !!head,
    });
    if (killer && killer.kills >= KILL_LIMIT) this.endMatch();
  }

  board() {
    return [...this.players.values()]
      .map(p => ({ id: p.id, name: p.name, kills: p.kills, deaths: p.deaths, heads: p.heads }))
      .sort((x, y) => y.kills - x.kills || x.deaths - y.deaths);
  }

  endMatch() {
    if (this.phase !== 'play') return;
    this.phase = 'end';
    this.endTimer = 10;
    this.broadcast('end', { board: this.board() });
  }

  restart() {
    this.phase = 'play';
    this.timeLeft = MATCH_TIME;
    for (const p of this.players.values()) {
      p.kills = p.deaths = p.heads = 0;
      p.alive = false; p.respawn = 0.01;
    }
    this.broadcast('restart', {});
  }

  tick(dt) {
    if (this.phase === 'play') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.endMatch(); }
    } else {
      this.endTimer -= dt;
      if (this.endTimer <= 0) this.restart();
    }

    for (const p of this.players.values()) {
      if (p.inv > 0) p.inv -= dt;
      if (!p.alive) {
        p.respawn -= dt;
        if (p.respawn <= 0) {
          p.alive = true; p.hp = 100; p.inv = 1.5; p.regen = 0;
          p.lastHitBy = null;
          const c = this.clients.find(cl => cl.sessionId === p.id);
          if (c) c.send('spawn', { i: Math.floor(Math.random() * SPAWN_COUNT) });
        }
      } else if (p.hp < 100) {
        p.regen -= dt;
        if (p.regen <= 0) p.hp = Math.min(100, p.hp + 20 * dt);
      }
    }

    const r = (v) => Math.round(v * 100) / 100;
    this.broadcast('snap', {
      t: Math.ceil(this.timeLeft), ph: this.phase,
      p: [...this.players.values()].map(p => ({
        id: p.id, n: p.name, s: p.skin,
        x: r(p.x), y: r(p.y), z: r(p.z), yaw: r(p.yaw), pi: r(p.pitch),
        a: p.alive, hp: Math.round(p.hp), kl: p.kills, d: p.deaths,
        g: p.g, w: p.w, k: p.k, sc: p.sc, sl: p.sl,
      })),
    });
  }
}

const gameServer = new Server({
  transport: new WebSocketTransport(),
  greet: false,
  express: (app) => {
    app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three/build')));
    app.use('/vendor/three-addons', express.static(path.join(__dirname, 'node_modules/three/examples/jsm')));
    app.use('/vendor/colyseus', express.static(path.join(__dirname, 'node_modules/@colyseus/sdk/dist')));
    app.get('/health', (_req, res) => res.json({ ok: true }));
    if (process.env.DEBUG_SHOT_DIR) {   // dev only: save canvas captures for visual checks
      app.post('/__shot/:name', express.text({ limit: '40mb' }), async (req, res) => {
        const fs = await import('node:fs');
        const b64 = String(req.body).replace(/^data:image\/\w+;base64,/, '');
        fs.writeFileSync(path.join(process.env.DEBUG_SHOT_DIR, req.params.name.replace(/[^\w-]/g, '') + '.png'), Buffer.from(b64, 'base64'));
        res.json({ ok: true });
      });
    }
    app.use(express.static(path.join(__dirname, 'public')));
  },
});

gameServer.define('arena', ArenaRoom);
gameServer.listen(PORT).then(() => console.log(`Hookshot Snipers running on http://localhost:${PORT}`));
