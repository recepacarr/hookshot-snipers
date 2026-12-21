// Original soundtrack, synthesized live with WebAudio (no audio files).
//  - 'game': 128 BPM electro-house in F# minor with a real arrangement
//            (intro -> build with riser + snare roll -> drop with lead hook -> break -> build -> drop B)
//  - 'menu': 86 BPM lo-fi: warm electric-piano chords, swung drums, vinyl crackle
// Mixing: master compressor + limiter, convolution reverb send, tempo-synced delay send,
// and sidechain "pumping" on the pads/bass every kick.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const _ = null;

// ---------------------------------------------------------------- game track data
// F#m - D - A - E   (i - VI - III - VII)
const G_CHORDS = [[54, 57, 61, 66], [50, 54, 57, 62], [52, 57, 61, 64], [52, 56, 59, 64]];
const G_BASS = [42, 38, 45, 40];
// lead hook, 4 bars x 16 steps; [note, lengthInSteps]
const G_HOOK = [
  [[73, 2], _, [73, 1], _, [76, 2], _, [73, 2], _, [71, 3], _, _, [69, 3], _, _, [66, 2], _],
  [[69, 3], _, _, [71, 3], _, _, [73, 4], _, _, _, [74, 2], _, [73, 2], _, [71, 2], _],
  [[69, 2], _, [69, 1], _, [73, 2], _, [69, 2], _, [68, 3], _, _, [66, 3], _, _, [64, 2], _],
  [[64, 3], _, _, [66, 3], _, _, [68, 2], _, [71, 6], _, _, _, _, _, [73, 1], [76, 1]],
];
// sections, in bars
const G_FORM = [
  ['intro', 8], ['build', 8], ['drop', 16], ['break', 8], ['build', 4], ['drop2', 16], ['outro', 4],
];
const G_LEN = G_FORM.reduce((a, s) => a + s[1], 0);
function gSection(bar) {
  let b = bar % G_LEN;
  for (const [name, len] of G_FORM) { if (b < len) return { name, i: b, len }; b -= len; }
  return { name: 'intro', i: 0, len: 8 };
}

// ---------------------------------------------------------------- menu track data
// Dmaj7 - C#m7 - Bm7 - E9sus  (lo-fi, in D)
const M_CHORDS = [[50, 54, 57, 61], [49, 52, 56, 59], [47, 50, 54, 57], [52, 54, 57, 62]];
const M_BASS = [38, 37, 35, 40];
const M_MEL = [
  [_, _, [69, 3], _, _, [71, 2], _, [73, 6], _, _, _, _, _, _, _, _],
  [_, _, [71, 2], _, [69, 2], _, [68, 8], _, _, _, _, _, _, _, _, _],
  [_, _, [66, 3], _, _, [69, 2], _, [71, 4], _, _, _, [69, 2], _, [66, 2], _, _],
  [[64, 10], _, _, _, _, _, _, _, _, _, _, _, _, _, _, _],
];

export class Music {
  constructor(ac) {
    this.ac = ac; this.track = null; this.step = 0; this.nextT = 0; this.timer = null; this.vol = 0.5;
    const sr = ac.sampleRate;
    // ---- master bus: out -> compressor -> limiter -> speakers
    this.out = ac.createGain(); this.out.gain.value = 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.2;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.08;
    this.out.connect(comp).connect(lim).connect(ac.destination);
    // ---- sidechain bus (pads, bass, plucks): ducked on every kick
    this.duck = ac.createGain(); this.duck.connect(this.out);
    // ---- reverb send (generated impulse: 2.6 s stereo decaying noise)
    const len = Math.floor(sr * 2.6), ir = ac.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.verb = ac.createConvolver(); this.verb.buffer = ir;
    const verbOut = ac.createGain(); verbOut.gain.value = 0.55;
    const verbHP = ac.createBiquadFilter(); verbHP.type = 'highpass'; verbHP.frequency.value = 250;
    this.verbIn = ac.createGain(); this.verbIn.connect(verbHP).connect(this.verb).connect(verbOut).connect(this.out);
    // ---- tempo-synced ping delay send
    this.delay = ac.createDelay(2); const fb = ac.createGain(); fb.gain.value = 0.38;
    const dlf = ac.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 3200;
    this.delayIn = ac.createGain(); this.delayIn.connect(this.delay);
    this.delay.connect(dlf).connect(fb).connect(this.delay);
    const delOut = ac.createGain(); delOut.gain.value = 0.5; dlf.connect(delOut).connect(this.out); delOut.connect(this.verbIn);
    // ---- noise sources
    this.noise = ac.createBuffer(1, sr * 2, sr);
    const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.crackle = ac.createBuffer(1, sr * 2, sr);
    const cd = this.crackle.getChannelData(0); for (let i = 0; i < cd.length; i++) cd[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : (Math.random() * 2 - 1) * 0.012;
    this.crackleSrc = null;
  }
  setVolume(v) { this.vol = v; if (this.track) this.out.gain.setTargetAtTime(v * 0.55, this.ac.currentTime, 0.3); }
  play(track) {
    if (this.track === track) return;
    const ac = this.ac;
    this.track = track;
    this.bpm = track === 'game' ? 128 : 86;
    this.out.gain.cancelScheduledValues(ac.currentTime);
    this.out.gain.setValueAtTime(0.0001, ac.currentTime);
    this.out.gain.setTargetAtTime(this.vol * 0.55, ac.currentTime + 0.05, 0.5);
    this.delay.delayTime.setValueAtTime(60 / this.bpm * 0.75, ac.currentTime);   // dotted 8th
    this.step = 0; this.nextT = ac.currentTime + 0.12;
    // vinyl crackle bed for the menu
    if (this.crackleSrc) { try { this.crackleSrc.stop(); } catch (_) {} this.crackleSrc = null; }
    if (track === 'menu') {
      const s = ac.createBufferSource(); s.buffer = this.crackle; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 0.6;
      const g = ac.createGain(); g.gain.value = 0.5; s.connect(f).connect(g).connect(this.out); s.start(); this.crackleSrc = s;
    }
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 25);
  }
  stop() { this.track = null; this.out.gain.setTargetAtTime(0, this.ac.currentTime, 0.4); if (this.crackleSrc) { try { this.crackleSrc.stop(); } catch (_) {} this.crackleSrc = null; } }
  schedule() {
    if (!this.track) return;
    const spb = 60 / this.bpm / 4;
    while (this.nextT < this.ac.currentTime + 0.15) {
      // swing for the lo-fi track
      const sw = this.track === 'menu' && this.step % 2 ? spb * 0.18 : 0;
      if (this.track === 'game') this.gameStep(this.step, this.nextT, spb); else this.menuStep(this.step, this.nextT + sw, spb);
      this.nextT += spb; this.step++;
    }
  }

  // ================================================================ instruments
  vca(t, a, peak, hold, rel, dest) {
    const g = this.ac.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
    g.connect(dest); return g;
  }
  noiseSrc(t, dur) { const n = this.ac.createBufferSource(); n.buffer = this.noise; n.start(t, Math.random() * 1.5); n.stop(t + dur + 0.05); return n; }
  sendTo(node, verb = 0, delay = 0) {
    if (verb) { const g = this.ac.createGain(); g.gain.value = verb; node.connect(g).connect(this.verbIn); }
    if (delay) { const g = this.ac.createGain(); g.gain.value = delay; node.connect(g).connect(this.delayIn); }
  }
  pump(t, depth = 0.75, rel) {
    const g = this.duck.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(1 - depth, t);
    g.setTargetAtTime(1, t + 0.02, rel ?? 60 / this.bpm * 0.18);
  }
  kick(t, v = 1) {
    const ac = this.ac, o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09); o.frequency.exponentialRampToValueAtTime(38, t + 0.4);
    const g = this.vca(t, 0.002, 1.0 * v, 0.06, 0.32, this.out); o.connect(g); o.start(t); o.stop(t + 0.5);
    // click
    const n = this.noiseSrc(t, 0.02), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    n.connect(f).connect(this.vca(t, 0.001, 0.25 * v, 0, 0.015, this.out));
    this.pump(t);
  }
  clap(t, v = 1) {
    const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2;
    const out = ac.createGain(); out.gain.value = v; f.connect(out).connect(this.out); this.sendTo(out, 0.35);
    for (const [dt, p, r] of [[0, 0.5, 0.012], [0.011, 0.45, 0.012], [0.023, 0.6, 0.16]]) this.noiseSrc(t + dt, r + 0.01).connect(this.vca(t + dt, 0.001, p, 0, r, f));
    const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    o.connect(this.vca(t, 0.001, 0.18 * v, 0, 0.08, this.out)); o.start(t); o.stop(t + 0.15);
  }
  hat(t, open = false, v = 1) {
    const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = open ? 7000 : 9000;
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null; if (p) p.pan.value = 0.25;
    this.noiseSrc(t, open ? 0.3 : 0.05).connect(f).connect(this.vca(t, 0.001, (open ? 0.16 : 0.12) * v, 0, open ? 0.22 : 0.035, p || this.out));
    if (p) p.connect(this.out);
  }
  crash(t) {
    const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 4500;
    const g = this.vca(t, 0.002, 0.22, 0, 1.8, this.out); this.noiseSrc(t, 2).connect(f).connect(g); this.sendTo(g, 0.5);
  }
  riser(t, dur) {
    const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(9000, t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    this.noiseSrc(t, dur).connect(f).connect(g).connect(this.out); this.sendTo(g, 0.4);
    // pitch-up tone
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
    const of = ac.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 2000;
    const og = ac.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.06, t + dur); og.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    o.connect(of).connect(og).connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  }
  impact(t) {   // sub drop at the start of a drop
    const o = this.ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 1.2);
    o.connect(this.vca(t, 0.005, 0.7, 0.1, 1.1, this.out)); o.start(t); o.stop(t + 1.5);
    this.crash(t);
  }
  // supersaw chord with a filter, into the sidechain bus
  supersaw(t, notes, dur, { cut = 2400, peak = 0.05, a = 0.08, verb = 0.35, open = 0 } = {}) {
    const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(cut, t); if (open) f.frequency.exponentialRampToValueAtTime(open, t + dur);
    const g = this.vca(t, a, peak, dur - a - 0.1, 0.35, this.duck); f.connect(g); this.sendTo(g, verb);
    for (const n of notes) for (const det of [-14, -6, 0, 7, 15]) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(n); o.detune.value = det + (Math.random() - 0.5) * 4;
      o.connect(f); o.start(t); o.stop(t + dur + 0.4);
    }
  }
  pluck(t, n, { peak = 0.07, cut = 4200, delay = 0.35, verb = 0.2 } = {}) {
    const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.22);
    const g = this.vca(t, 0.002, peak, 0, 0.25, this.duck); f.connect(g); this.sendTo(g, verb, delay);
    for (const det of [-7, 7]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(n); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + 0.35); }
  }
  bass(t, n, dur, { peak = 0.34, cut = 700 } = {}) {
    const ac = this.ac;
    const sub = ac.createOscillator(); sub.type = 'sine'; sub.frequency.value = NOTE(n);
    sub.connect(this.vca(t, 0.004, peak, dur * 0.6, dur * 0.35, this.duck)); sub.start(t); sub.stop(t + dur + 0.1);
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(n + 12);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(cut * 2.2, t); f.frequency.exponentialRampToValueAtTime(cut * 0.5, t + dur);
    o.connect(f).connect(this.vca(t, 0.004, peak * 0.32, dur * 0.5, dur * 0.4, this.duck)); o.start(t); o.stop(t + dur + 0.1);
  }
  lead(t, n, dur, { peak = 0.075, verb = 0.35, delay = 0.3 } = {}) {
    const ac = this.ac, f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(2200, t + dur);
    const g = this.vca(t, 0.008, peak, Math.max(0, dur - 0.08), 0.18, this.out); f.connect(g); this.sendTo(g, verb, delay);
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5.5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + Math.min(dur, 0.4));
    vib.connect(vg); vib.start(t); vib.stop(t + dur + 0.25);
    for (const [type, det, oct] of [['sawtooth', -9, 0], ['square', 9, 0], ['sawtooth', 0, 12]]) {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = NOTE(n + oct); o.detune.value = det; vg.connect(o.detune);
      const og = ac.createGain(); og.gain.value = oct ? 0.35 : 0.6; o.connect(og).connect(f); o.start(t); o.stop(t + dur + 0.25);
    }
  }
  // warm electric piano (menu): sine + soft bell partial, tremolo
  epiano(t, notes, dur, peak = 0.06) {
    const ac = this.ac, trem = ac.createOscillator(), tg = ac.createGain(); trem.frequency.value = 4.2; tg.gain.value = 0.25;
    const bus = ac.createGain(); bus.gain.value = 0.85; trem.connect(tg).connect(bus.gain); trem.start(t); trem.stop(t + dur + 0.6);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400;
    bus.connect(f).connect(this.duck); this.sendTo(f, 0.45);
    notes.forEach((n, i) => {
      const tt = t + i * 0.018;   // slight strum
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = NOTE(n);
      o.connect(this.vca(tt, 0.006, peak, 0.05, dur, bus)); o.start(tt); o.stop(tt + dur + 0.2);
      const b = ac.createOscillator(); b.type = 'sine'; b.frequency.value = NOTE(n) * 4.01;
      b.connect(this.vca(tt, 0.002, peak * 0.18, 0, 0.35, bus)); b.start(tt); b.stop(tt + 0.5);
    });
  }

  // ================================================================ arrangements
  gameStep(step, t, spb) {
    const s = step % 16, bar = Math.floor(step / 16), sec = gSection(bar), ci = bar % 4;
    const chord = G_CHORDS[ci], root = G_BASS[ci];
    const name = sec.name, last = sec.i === sec.len - 1, drop = name === 'drop' || name === 'drop2';
    // ---------- drums
    if (drop) {
      if (s % 4 === 0) this.kick(t);
      if (s === 4 || s === 12) this.clap(t);
      if (s % 4 === 2) this.hat(t, true); else if (s % 2 === 0 || name === 'drop2') this.hat(t, false, 0.7);
      if (sec.i === 0 && s === 0) this.impact(t);
    } else if (name === 'build') {
      if (s % 4 === 0 && !(last && s >= 8)) this.kick(t, 0.85);
      // snare roll that speeds up through the build
      const p = sec.i / sec.len;
      const every = p < 0.5 ? 4 : p < 0.75 ? 2 : 1;
      if (sec.i >= sec.len - 4 && s % every === 0) this.clap(t, 0.35 + 0.65 * ((sec.i - (sec.len - 4)) * 16 + s) / 64);
      if (s % 2 === 1) this.hat(t, false, 0.5);
      if (sec.i === sec.len - 2 && s === 0) this.riser(t, spb * 32);
    } else if (name === 'intro') {
      if (sec.i >= 4 && s % 4 === 0) this.kick(t, 0.7);
      if (sec.i >= 2 && s % 4 === 2) this.hat(t, false, 0.5);
      if (last && s === 0) this.riser(t, spb * 16);
    } else if (name === 'break') {
      if (s === 0 && sec.i % 4 === 0) this.crash(t);
    } else if (name === 'outro') {
      if (s % 4 === 0) this.kick(t, 0.8);
      if (s === 4 || s === 12) this.clap(t, 0.7);
    }
    // ---------- bass
    if (drop) {
      // off-beat pumping bass with an octave jump on the last 16th
      if (s % 4 === 2) this.bass(t, root, spb * 1.6);
      if (s === 15) this.bass(t, root + 12, spb * 0.9, { peak: 0.22 });
    } else if (name === 'build' && s % 2 === 0) this.bass(t, root, spb * 1.2, { peak: 0.2, cut: 400 + sec.i / sec.len * 900 });
    else if ((name === 'intro' && sec.i >= 4) && s === 0) this.bass(t, root, spb * 14, { peak: 0.2, cut: 300 });
    // ---------- pads
    if (s === 0) {
      if (drop) this.supersaw(t, chord, spb * 16, { cut: 3200, peak: 0.032, a: 0.01 });
      else if (name === 'break') this.supersaw(t, chord.map(n => n + 12), spb * 16, { cut: 1400, open: 3000, peak: 0.04, a: 0.6, verb: 0.6 });
      else if (name === 'intro' || name === 'outro') this.supersaw(t, chord, spb * 16, { cut: 500, open: 1600, peak: 0.045, a: 0.5 });
      else this.supersaw(t, chord, spb * 16, { cut: 600 + sec.i / sec.len * 2400, open: 900 + (sec.i + 1) / sec.len * 2600, peak: 0.04, a: 0.05 });
    }
    // ---------- pluck arpeggio (8th notes, two octaves)
    const ARP = [0, 2, 1, 3, 2, 1, 3, 0];
    if (name !== 'break' && s % 2 === 0) {
      const n = chord[ARP[(s / 2) % 8]] + 12 + (s >= 8 && drop ? 12 : 0);
      this.pluck(t, n, { peak: drop ? 0.05 : 0.06, cut: name === 'intro' ? 1800 + sec.i * 300 : 4200 });
    }
    // ---------- lead hook in the drops, a softer echo of it in the break
    if (drop || name === 'break') {
      const ev = G_HOOK[bar % 4][s];
      if (ev) this.lead(t, ev[0] - (name === 'break' ? 12 : 0), spb * ev[1] * 0.95, name === 'break' ? { peak: 0.05, verb: 0.7, delay: 0.5 } : {});
    }
  }

  menuStep(step, t, spb) {
    const s = step % 16, bar = Math.floor(step / 16), ci = bar % 4, chord = M_CHORDS[ci], root = M_BASS[ci];
    const phase = Math.floor(bar / 8) % 2;
    // dusty drums
    if (bar >= 2) {
      if (s === 0 || s === 10) this.kick(t, 0.55);
      if (s === 4 || s === 12) { this.clap(t, 0.32); }
      if (s % 2 === 0) this.hat(t, false, s % 4 === 2 ? 0.55 : 0.35);
      this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(1, t);   // no pumping on the chill track
    }
    // chords: e-piano on 1 and the "and" of 2
    if (s === 0) this.epiano(t, chord, spb * 10, 0.055);
    if (s === 6) this.epiano(t, chord.slice(1).map(n => n + 12), spb * 6, 0.03);
    // round bass
    if (bar >= 1 && (s === 0 || s === 7 || s === 10)) this.bass(t, root, spb * (s === 0 ? 5 : 2.5), { peak: 0.22, cut: 260 });
    // soft melody (second half of the loop)
    if (phase === 1) {
      const ev = M_MEL[bar % 4][s];
      if (ev) this.epiano(t, [ev[0]], spb * ev[1], 0.06);
    }
  }
}
