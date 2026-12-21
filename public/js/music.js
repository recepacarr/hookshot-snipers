// Original procedural soundtrack (WebAudio): an energetic synth track for matches
// and a calmer one for the menu. Everything is synthesized, no audio files.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

// A minor: Am - F - C - G, then Am - F - G - E
const PROG = [
  [57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62],
  [57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59],
];
const ARP = [0, 1, 2, 1, 2, 0, 1, 2];
const LEAD = [ // per bar: 16 steps, null = rest (scale degrees as MIDI offsets from root)
  [12, null, null, 15, null, 17, null, 15, 12, null, 10, null, 12, null, null, null],
  [12, null, 13, null, 12, null, 8, null, 12, null, null, 13, 15, null, null, null],
  [7, null, null, 12, null, 14, null, 12, 7, null, 5, null, 7, null, null, null],
  [14, null, 12, null, 11, null, 7, null, 11, null, 14, null, 19, null, null, null],
];

export class Music {
  constructor(ac) {
    this.ac = ac; this.track = null; this.step = 0; this.nextT = 0; this.timer = null;
    this.out = ac.createGain(); this.out.gain.value = 0;
    // master bus: gentle compression
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    this.out.connect(comp).connect(ac.destination);
    // feedback delay for the lead/arp
    this.delay = ac.createDelay(1); this.delay.delayTime.value = 0.32;
    const fb = ac.createGain(); fb.gain.value = 0.32; const dl = ac.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2600;
    this.delay.connect(dl).connect(fb).connect(this.delay); dl.connect(this.out);
    this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.vol = 0.5;
  }
  setVolume(v) { this.vol = v; if (this.track) this.out.gain.setTargetAtTime(v * 0.42, this.ac.currentTime, 0.3); }
  play(track) {
    if (this.track === track) return;
    this.track = track;
    this.bpm = track === 'game' ? 124 : 92;
    this.out.gain.cancelScheduledValues(this.ac.currentTime);
    this.out.gain.setTargetAtTime(this.vol * 0.42, this.ac.currentTime, 0.6);
    this.step = 0; this.nextT = this.ac.currentTime + 0.1;
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 25);
  }
  stop() { this.track = null; this.out.gain.setTargetAtTime(0, this.ac.currentTime, 0.4); }
  schedule() {
    if (!this.track) return;
    const spb = 60 / this.bpm / 4; // 16th note
    while (this.nextT < this.ac.currentTime + 0.12) { this.playStep(this.step, this.nextT, spb); this.nextT += spb; this.step++; }
  }
  // ---- instruments
  env(g, t, a, peak, d, sus = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + d); }
  osc(type, f, t, dur, peak, dest, { a = 0.005, detune = 0, cutoff = 0, q = 1, glideTo = 0 } = {}) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    let node = o;
    if (cutoff) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(cutoff, t); fl.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.3), t + dur); fl.Q.value = q; o.connect(fl); node = fl; }
    node.connect(g); g.connect(dest);
    this.env(g, t, a, peak, dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  hit(t, dur, freq, type, peak, dest = this.out) {
    const ac = this.ac, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = this.noise; f.type = type; f.frequency.value = freq; n.connect(f).connect(g).connect(dest);
    this.env(g, t, 0.002, peak, dur); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
  }
  kick(t) { this.osc('sine', 150, t, 0.35, 0.9, this.out, { glideTo: 40 }); }
  snare(t) { this.hit(t, 0.18, 1800, 'bandpass', 0.45); this.osc('triangle', 220, t, 0.1, 0.25, this.out, { glideTo: 140 }); }
  hat(t, open) { this.hit(t, open ? 0.16 : 0.04, 8000, 'highpass', open ? 0.16 : 0.12); }
  playStep(step, t, spb) {
    const game = this.track === 'game';
    const s = step % 16, bar = Math.floor(step / 16), chord = PROG[bar % PROG.length];
    const section = Math.floor(bar / 8) % 4;              // simple arrangement: intro, build, drop, break
    const drums = game ? section !== 0 || bar % 8 >= 4 : section >= 2;
    // drums
    if (drums) {
      if (game ? s % 4 === 0 : s === 0 || s === 10) this.kick(t);
      if (game ? s === 4 || s === 12 : s === 8) this.snare(t);
      if (game ? s % 2 === 0 : s % 4 === 2) this.hat(t, game && s % 4 === 2);
      if (game && s === 14 && bar % 2) this.snare(t + spb * 0.5);
    }
    // bass (root, octave pumping)
    const root = chord[0] - 24;
    if (game ? s % 2 === 0 : s % 4 === 0) this.osc('sawtooth', NOTE(root + (game && s % 4 === 2 ? 12 : 0)), t, spb * 1.8, game ? 0.28 : 0.22, this.out, { cutoff: game ? 900 : 600, q: 4 });
    // pad (bar start)
    if (s === 0) for (const n of chord) for (const dt of [-8, 8]) this.osc('sawtooth', NOTE(n), t, spb * 15, 0.035, this.out, { a: 0.4, detune: dt, cutoff: game ? 2200 : 1400 });
    // arpeggio
    if (game || section >= 1) {
      const n = chord[ARP[s % 8]] + 12 + (s >= 8 ? 12 : 0);
      if (s % (game ? 1 : 2) === 0) this.osc('square', NOTE(n), t, spb * 0.9, game ? 0.035 : 0.03, this.delay, { cutoff: 3000 });
    }
    // lead melody in the drop sections
    if (game && (section === 2 || section === 3)) {
      const m = LEAD[bar % 4][s];
      if (m != null) this.osc('sawtooth', NOTE(57 + m), t, spb * 2.2, 0.06, this.delay, { a: 0.01, cutoff: 3500, q: 2 });
    }
  }
}
