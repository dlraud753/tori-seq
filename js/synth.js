import { GM_FILES } from './gm.js';
import { DRUM_CH } from './song.js';

const SF_ROOT = 'https://gleitz.github.io/midi-js-soundfonts/';
// sound sets: FluidR3_GM (MIT, small) and MusyngKite (CC BY-SA 3.0, higher quality, bigger downloads)
export const SOUND_SETS = { basic: 'FluidR3_GM', hq: 'MusyngKite' };
const FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const keyToMidi = k => { const m = /^([A-G]b?)(-?\d)$/.exec(k); return m ? FLAT.indexOf(m[1]) + (+m[2] + 1) * 12 : -1; };

export class Synth {
  constructor() {
    this.ctx = null;
    this.banks = new Map();   // file -> {state, samples: Map(midi -> base64), buffers: Map(midi -> Promise<AudioBuffer>)}
    this.voices = new Set();
    this.onStatus = () => {};
    this.set = 'basic';
    this.volume = 1;
    this.stuck = 0;
  }

  setSoundSet(name) {
    if (!SOUND_SETS[name] || name === this.set) return;
    this.set = name; this.banks.clear();
  }
  setVolume(v) { this.volume = v; if (this.out) this.out.gain.value = 1.6 * v; }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    // limiter-style compressor + makeup gain: louder without clipping
    this.comp.threshold.value = -10; this.comp.knee.value = 6; this.comp.ratio.value = 12;
    this.comp.attack.value = 0.003; this.comp.release.value = 0.15;
    this.master = c.createGain(); this.master.gain.value = 1.0;
    this.out = c.createGain(); this.out.gain.value = 1.6 * this.volume;
    this.master.connect(this.comp); this.comp.connect(this.out); this.out.connect(c.destination);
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
    // if the context refuses to wake up for several taps in a row, replace it (decoded samples are kept)
    clearTimeout(this.wakeCheck);
    this.wakeCheck = setTimeout(() => {
      if (this.ctx !== c) return;
      if (c.state === 'running') { this.stuck = 0; return; }
      if (++this.stuck >= 3) {
        console.warn('audio context stuck in', c.state, '- recreating');
        this.stuck = 0;
        try { c.close(); } catch (e) {}
        this.ctx = null; this.voices.clear();
        this.onStatus('recreated');
      }
    }, 800);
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
    const get = set => fetch(SF_ROOT + SOUND_SETS[set] + '/' + file + '-mp3.js').then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
    // high-quality set falls back to the basic one if an instrument is missing
    bank.promise = get(this.set).catch(e => { if (this.set === 'basic') throw e; return get('basic'); })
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
    const amp = Math.pow(vel / 127, 1.2);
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
    this.ensure();
    const file = this.fileFor(ch, program);
    let played = false;
    const go = () => { if (played) return; played = true; this.note(ch, program, midi, vel, this.ctx.currentTime + 0.01, 0.5); };
    const ready = () => {
      const b = this.banks.get(file);
      if (!b || b.state !== 'ready') return go();
      const p = this.decode(b, this.nearest(b, midi));
      if (p.ready) go(); else p.then(go);
    };
    const bank = this.banks.get(file);
    if (bank && bank.state === 'ready') return ready();
    this.load(file).then(ready);
    // instrument still downloading: play a simple tone right away instead of staying silent
    setTimeout(() => { if (!played) { played = true; this.fallback(ch, midi, Math.pow(vel / 127, 1.2), this.ctx.currentTime + 0.01, 0.4, this.tracks[ch].g); } }, 250);
  }

}
