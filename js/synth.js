import { GM_FILES } from './gm.js';
import { DRUM_CH } from './song.js';

export const SF_BASE = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';
const FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const keyToMidi = k => { const m = /^([A-G]b?)(-?\d)$/.exec(k); return m ? FLAT.indexOf(m[1]) + (+m[2] + 1) * 12 : -1; };

export class Synth {
  constructor() {
    this.ctx = null;
    this.banks = new Map();   // file -> {state, samples: Map(midi -> base64), buffers: Map(midi -> Promise<AudioBuffer>)}
    this.voices = new Set();
    this.onStatus = () => {};
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -12; this.comp.ratio.value = 4;
    this.master = c.createGain(); this.master.gain.value = 0.8;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.tracks = Array.from({ length: 16 }, () => {
      const g = c.createGain();
      const p = c.createStereoPanner ? c.createStereoPanner() : null;
      if (p) { g.connect(p); p.connect(this.master); } else g.connect(this.master);
      return { g, p };
    });
    return c;
  }

  // Must be called from a user gesture (iOS Safari). Safe to call on every tap:
  // iOS suspends/"interrupts" the audio context after the app goes to the background,
  // the screen locks, or a call comes in, and only a tap can wake it again.
  unlock() {
    let c = this.ensure();
    if (c.state === 'closed') { this.ctx = null; c = this.ensure(); }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (c.state !== 'running') c.resume();
    const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
    s.buffer = b; s.connect(c.destination); s.start(0);
    // if the old context refuses to wake up, replace it (decoded samples are kept)
    clearTimeout(this.wakeCheck);
    this.wakeCheck = setTimeout(() => {
      if (this.ctx === c && c.state !== 'running') {
        console.warn('audio context stuck in', c.state, '- recreating');
        try { c.close(); } catch (e) {}
        this.ctx = null; this.voices.clear();
        this.onStatus('recreated');
      }
    }, 600);
  }

  setTrackMix(i, volume, pan) {
    if (!this.ctx) return;
    const t = this.tracks[i];
    t.g.gain.value = Math.pow(volume / 127, 2);
    if (t.p) t.p.pan.value = (pan - 64) / 64;
  }

  fileFor(ch, program) { return ch === DRUM_CH ? 'percussion' : GM_FILES[program] || GM_FILES[0]; }

  load(file) {
    let bank = this.banks.get(file);
    if (bank && !(bank.state === 'error' && Date.now() > bank.retry)) return bank.promise;
    bank = { state: 'loading', samples: new Map(), buffers: new Map() };
    this.banks.set(file, bank);
    bank.promise = fetch(SF_BASE + file + '-mp3.js')
      .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(txt => {
        const re = /"([A-G]b?-?\d)"\s*:\s*"data:audio\/[\w-]+;base64,([^"]+)"/g;
        let m;
        while ((m = re.exec(txt))) { const n = keyToMidi(m[1]); if (n >= 0) bank.samples.set(n, m[2]); }
        if (!bank.samples.size) throw new Error('empty');
        bank.state = 'ready';
      })
      .catch(e => { bank.state = 'error'; bank.retry = Date.now() + 15000; console.warn('soundfont load failed', file, e); this.onStatus('error', file); });
    return bank.promise;
  }

  nearest(bank, midi) {
    if (bank.samples.has(midi)) return midi;
    let best = -1, bd = 999;
    for (const k of bank.samples.keys()) { const d = Math.abs(k - midi); if (d < bd) { bd = d; best = k; } }
    return best;
  }

  decode(bank, key) {
    let p = bank.buffers.get(key);
    if (p) return p;
    const bin = atob(bank.samples.get(key));
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    p = new Promise((res, rej) => this.ctx.decodeAudioData(u8.buffer, res, rej)).catch(() => null);
    p.then(b => { p.ready = b; });
    bank.buffers.set(key, p);
    return p;
  }

  // Load instruments and decode the samples a song needs
  async prepare(song, progress) {
    this.ensure();
    const jobs = [];
    song.tracks.forEach((t, ch) => {
      if (!t.notes.length) return;
      const file = this.fileFor(ch, t.program);
      jobs.push(this.load(file).then(() => {
        const bank = this.banks.get(file);
        if (!bank || bank.state !== 'ready') return;
        const keys = new Set(t.notes.map(n => this.nearest(bank, n.n)));
        return Promise.all([...keys].map(k => this.decode(bank, k)));
      }));
    });
    let done = 0;
    jobs.forEach(j => j.then(() => progress && progress(++done, jobs.length)));
    await Promise.all(jobs);
  }

  // Schedule a note. when/dur in AudioContext seconds.
  note(ch, program, midi, vel, when, dur) {
    const c = this.ensure();
    const out = this.tracks[ch].g;
    const file = this.fileFor(ch, program);
    const bank = this.banks.get(file);
    const amp = Math.pow(vel / 127, 1.5) * 0.9;
    let buf = null, key = -1;
    if (bank && bank.state === 'ready') {
      key = this.nearest(bank, midi);
      const p = this.decode(bank, key);
      buf = p.ready || null;
    } else this.load(file);
    if (!buf) return this.fallback(ch, midi, amp, when, dur, out);

    const src = c.createBufferSource();
    src.buffer = buf;
    if (key !== midi) src.playbackRate.value = Math.pow(2, (midi - key) / 12);
    const g = c.createGain();
    src.connect(g); g.connect(out);
    g.gain.setValueAtTime(amp, when);
    if (ch !== DRUM_CH) {
      const end = when + Math.max(dur, 0.05);
      g.gain.setValueAtTime(amp, end);
      g.gain.setTargetAtTime(0, end, 0.08);
      src.start(when); src.stop(end + 0.6);
    } else {
      src.start(when);
    }
    this.track(src, g);
  }

  fallback(ch, midi, amp, when, dur, out) {
    const c = this.ctx;
    const g = c.createGain(); g.connect(out);
    let src;
    if (ch === DRUM_CH) {
      const len = Math.floor(c.sampleRate * 0.25);
      const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      const low = midi === 35 || midi === 36;
      for (let i = 0; i < len; i++) d[i] = (low ? Math.sin(i / c.sampleRate * 2 * Math.PI * (60 + 90 * Math.exp(-i / 800))) : Math.random() * 2 - 1) * Math.exp(-i / (low ? 3000 : 1200));
      src = c.createBufferSource(); src.buffer = b;
      g.gain.value = amp * 0.6;
      src.start(when);
    } else {
      src = c.createOscillator(); src.type = 'triangle';
      src.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(amp * 0.3, when + 0.01);
      g.gain.setTargetAtTime(amp * 0.15, when + 0.01, 0.2);
      const end = when + Math.max(dur, 0.05);
      g.gain.setTargetAtTime(0, end, 0.05);
      src.start(when); src.stop(end + 0.4);
    }
    src.connect(g);
    this.track(src, g);
  }

  track(src, g) {
    const v = { src, g };
    this.voices.add(v);
    src.onended = () => { this.voices.delete(v); try { g.disconnect(); } catch (e) {} };
  }

  stopAll() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const v of this.voices) {
      try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.02); v.src.stop(t + 0.1); } catch (e) {}
    }
  }

  preview(ch, program, midi, vel = 100) {
    const c = this.ensure();
    const file = this.fileFor(ch, program);
    const go = () => this.note(ch, program, midi, vel, this.ctx.currentTime + 0.01, 0.4);
    const bank = this.banks.get(file);
    if (bank && bank.state === 'ready') {
      const p = this.decode(bank, this.nearest(bank, midi));
      if (p.ready) go(); else p.then(go);
    } else this.load(file).then(() => {
      const b = this.banks.get(file);
      if (b && b.state === 'ready') this.decode(b, this.nearest(b, midi)).then(go); else go();
    });
  }
}
