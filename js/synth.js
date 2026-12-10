import { GM_FILES } from './gm.js';
import { DRUM_CH } from './song.js';
import { KITS, kitUrl } from './kits.js';
import { EXTRA_SETS, TJ_SAMPLES, tjUrl, synthVoice } from './extra.js';

const SF_ROOT = 'https://gleitz.github.io/midi-js-soundfonts/';
// sample sets from gleitz/midi-js-soundfonts:
//   FluidR3_GM (CC BY 3.0, small), MusyngKite (CC BY-SA 3.0, rich, big), FatBoy (CC BY-SA 3.0, bright)
// plus 'synth': a drum kit made with Web Audio (no download), drum track only.
export const SOUND_SETS = {
  fluid: { dir: 'FluidR3_GM', name: 'Fluid (기본, 가벼움)', short: '' },
  musyng: { dir: 'MusyngKite', name: 'Musyng Kite (풍부함, 용량 큼)', short: 'MK' },
  fatboy: { dir: 'FatBoy', name: 'FatBoy (선명함)', short: 'FB' },
  synth: { dir: null, name: '전자 드럼 (합성, 다운로드 없음)', short: 'Synth', drumOnly: true },
  ...Object.fromEntries(Object.entries(KITS).map(([k, v]) => ['kit:' + k, { dir: null, kit: k, name: v.name, short: v.name.split(' ').pop(), drumOnly: true }])),
  ...EXTRA_SETS,
};
// can this set be used on channel ch with this GM program?
export function setFits(key, ch, program) {
  const s = SOUND_SETS[key];
  if (!s) return false;
  if (ch === DRUM_CH) return !s.fam;
  if (s.drumOnly) return false;
  return !s.fam || (program >= s.fam[0] && program <= s.fam[1]);
}
const FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const keyToMidi = k => { const m = /^([A-G]b?)(-?\d)$/.exec(k); return m ? FLAT.indexOf(m[1]) + (+m[2] + 1) * 12 : -1; };

// swallow a promise rejection (closed context etc.) so it never surfaces as an error
const quiet = p => { if (p && p.catch) p.catch(() => {}); return p; };

export class Synth {
  constructor() {
    this.ctx = null;
    this.banks = new Map();   // file -> {state, samples: Map(midi -> base64), buffers: Map(midi -> Promise<AudioBuffer>)}
    this.voices = new Set();
    this.onStatus = () => {};
    this.set = 'fluid';
    this.trackSets = new Array(16).fill(null);   // per-track set (null = default)
    this.volume = 1;
    this.stuck = 0;
  }

  setSoundSet(name) {
    name = { basic: 'fluid', hq: 'musyng' }[name] || name;
    if (!SOUND_SETS[name] || SOUND_SETS[name].drumOnly) return;
    this.set = name;
  }
  syncSong(song) { song.tracks.forEach((t, i) => { this.trackSets[i] = t.set || null; }); }
  setFor(ch, program) {
    const t = this.trackSets[ch], st = SOUND_SETS[t];
    if (st && setFits(t, ch, program ?? (st.fam ? st.fam[0] : 0))) return t;
    return setFits(this.set, ch, program ?? 0) ? this.set : 'fluid';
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
    if (c.state !== 'running') quiet(c.resume());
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
        try { quiet(c.close()); } catch (e) {}
        this.ctx = null; this.voices.clear();
        this.onStatus('recreated');
      }
    }, 800);
  }

  // throw away the audio context and start a fresh one (decoded samples are kept)
  reset() {
    const c = this.ctx;
    this.ctx = null; this.voices.clear(); this.stuck = 0;
    clearTimeout(this.wakeCheck);
    if (c) { try { quiet(c.close()); } catch (e) {} }
    return this.ensure();
  }
  setTrackMix(i, volume, pan) {
    if (!this.ctx) return;
    const t = this.tracks[i];
    t.g.gain.value = Math.pow(volume / 127, 2);
    if (t.p) t.p.pan.value = (pan - 64) / 64;
  }

  // bank key: "<set>|<instrument file>"
  fileFor(ch, program) { return this.setFor(ch, program) + '|' + (ch === DRUM_CH ? 'percussion' : GM_FILES[program] || GM_FILES[0]); }

  // one sampled drum file (WAV) for a kit
  kitBuffer(kit, file) { return this.urlBuffer(kitUrl(kit, file)); }
  // download + decode one sample file (cached; retried after a failure)
  urlBuffer(url) {
    const key = url;
    this.kitBufs = this.kitBufs || new Map();
    let p = this.kitBufs.get(key);
    if (p && !(p.failed && Date.now() > p.retry)) return p;
    p = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(ab => new Promise((res, rej) => { quiet(this.ensure().decodeAudioData(ab, res, rej)); setTimeout(() => rej(new Error('decode timeout')), 5000); }))
      .then(b => { p.ready = b; return b; })
      .catch(e => { console.warn('kit sample failed', key, e); p.failed = true; p.retry = Date.now() + 15000; return null; });
    this.kitBufs.set(key, p);
    return p;
  }
  kitFor(ch) { const s = SOUND_SETS[this.setFor(ch)]; return s && s.kit; }

  load(key) {
    const [set, file] = key.split('|');
    if (set === 'synth' || /^(kit|tj|syn):/.test(set)) return Promise.resolve();
    let bank = this.banks.get(key);
    if (bank && !(bank.state === 'error' && Date.now() > bank.retry)) return bank.promise;
    bank = { state: 'loading', samples: new Map(), buffers: new Map() };
    this.banks.set(key, bank);
    const get = st => fetch(SF_ROOT + SOUND_SETS[st].dir + '/' + file + '-mp3.js').then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
    // other sets fall back to Fluid if an instrument is missing there
    bank.promise = get(set).catch(e => { if (set === 'fluid') throw e; console.warn(set, file, 'missing, using fluid'); return get('fluid'); })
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
    // never let a decode hang or throw (closed / recreated context on iOS): give up after 5 s and retry later
    p = new Promise((res, rej) => { quiet(this.ensure().decodeAudioData(u8.buffer, res, rej)); setTimeout(() => rej(new Error('decode timeout')), 5000); })
      .catch(() => null);
    p.then(b => { p.ready = b; if (!b && bank.buffers.get(key) === p) bank.buffers.delete(key); });
    bank.buffers.set(key, p);
    return p;
  }

  // Load instruments and decode the samples a song needs
  async prepare(song, progress) {
    this.ensure();
    const jobs = [];
    song.tracks.forEach((t, ch) => { try {
      if (!t.notes.length) return;
      const file = this.fileFor(ch, t.program);
      const kit = ch === DRUM_CH && this.kitFor(ch);
      if (kit) {
        const files = new Set(t.notes.map(n => (KITS[kit].map[n.n] || [])[0]).filter(Boolean));
        jobs.push(Promise.all([...files].map(f => this.kitBuffer(kit, f))));
        return;
      }
      if (file.startsWith('synth|') || file.startsWith('syn:')) return;
      const tjSet = SOUND_SETS[file.split('|')[0]].tj;
      if (tjSet) {
        const k = song.transpose || 0;
        const files = new Set(t.notes.map(n => this.tjNearest(tjSet, n.n + k)[1]));
        jobs.push(Promise.all([...files].map(f => this.urlBuffer(tjUrl(tjSet, f)))));
        return;
      }
      jobs.push(this.load(file).then(() => {
        const bank = this.banks.get(file);
        if (!bank || bank.state !== 'ready') return;
        const keys = new Set(t.notes.map(n => this.nearest(bank, n.n)));
        return Promise.all([...keys].map(k => this.decode(bank, k)));
      }));
    } catch (e) { console.warn('prepare track', ch, e); } });
    let done = 0;
    const safe = jobs.map(j => Promise.resolve(j).catch(e => console.warn('prepare', e)).then(() => progress && progress(++done, jobs.length)));
    await Promise.all(safe);
  }

  // Schedule a note. when/dur in AudioContext seconds.
  note(ch, program, midi, vel, when, dur) {
    const c = this.ensure();
    const out = this.tracks[ch].g;
    const file = this.fileFor(ch, program);
    const amp = Math.pow(vel / 127, 1.2);
    if (file.startsWith('synth|')) return this.synthDrum(midi, amp, when, out);
    if (ch === DRUM_CH && this.kitFor(ch)) return this.kitNote(this.kitFor(ch), midi, amp, when, out);
    const set = SOUND_SETS[file.split('|')[0]];
    if (set.syn) { const v = synthVoice(c, set.syn, midi, amp, when, dur, out); v.nodes.forEach(n => this.track(n, v.env)); return; }
    if (set.tj) return this.tjNote(set.tj, ch, midi, amp, when, dur, out);
    const bank = this.banks.get(file);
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

  tjNearest(inst, midi) {
    const list = TJ_SAMPLES[inst];
    let best = list[0];
    for (const e of list) if (Math.abs(e[0] - midi) < Math.abs(best[0] - midi)) best = e;
    return best;
  }
  tjNote(inst, ch, midi, amp, when, dur, out) {
    const [key, file] = this.tjNearest(inst, midi);
    const p = this.urlBuffer(tjUrl(inst, file));
    if (!p.ready) return this.fallback(ch, midi, amp, when, dur, out);   // still downloading
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = p.ready;
    src.playbackRate.value = Math.pow(2, (midi - key) / 12);
    src.connect(g); g.connect(out);
    const end = when + Math.max(dur, 0.05);
    g.gain.setValueAtTime(amp * 1.1, when);
    g.gain.setValueAtTime(amp * 1.1, end);
    g.gain.setTargetAtTime(0, end, 0.1);
    src.start(when); src.stop(end + 0.8);
    this.track(src, g);
  }

  kitNote(kit, n, amp, when, out) {
    const m = KITS[kit].map[n];
    if (!m) return this.synthDrum(n, amp, when, out);     // the kit has no sound for this note
    const p = this.kitBuffer(kit, m[0]);
    if (!p.ready) return this.synthDrum(n, amp, when, out); // still downloading
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = p.ready; src.playbackRate.value = m[1] || 1;
    g.gain.value = amp * (m[2] ?? 1) * 1.2;
    src.connect(g); g.connect(out); src.start(when);
    this.track(src, g);
  }

  noiseBuffer() {
    if (this._noise && this._noise.ctx === this.ctx) return this._noise.buf;
    const c = this.ctx, len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = { ctx: c, buf: b };
    return b;
  }

  // a small electronic drum kit built from oscillators and noise (GM drum note numbers)
  synthDrum(n, amp, when, out) {
    const c = this.ctx;
    const voice = (src, stopAt, e) => { e.connect(out); src.start(when); src.stop(stopAt); this.track(src, e); };
    const tone = (f0, f1, decay, type = 'sine', level = 1) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, when); o.frequency.exponentialRampToValueAtTime(f1, when + decay * 0.6);
      const e = c.createGain(); e.gain.setValueAtTime(amp * level, when); e.gain.exponentialRampToValueAtTime(0.001, when + decay);
      o.connect(e); voice(o, when + decay + 0.05, e);
    };
    const noise = (fType, freq, decay, level = 1, q = 0.7) => {
      const s = c.createBufferSource(); s.buffer = this.noiseBuffer();
      const f = c.createBiquadFilter(); f.type = fType; f.frequency.value = freq; f.Q.value = q;
      const e = c.createGain(); e.gain.setValueAtTime(amp * level, when); e.gain.exponentialRampToValueAtTime(0.001, when + decay);
      s.connect(f); f.connect(e); voice(s, when + decay + 0.05, e);
    };
    if (n === 35 || n === 36) tone(150, 45, 0.45, 'sine', 1.3);
    else if (n === 38 || n === 40) { tone(220, 160, 0.12, 'triangle', 0.6); noise('highpass', 1500, 0.2, 0.8); }
    else if (n === 37) { tone(800, 600, 0.05, 'square', 0.3); }
    else if (n === 39) { noise('bandpass', 1200, 0.18, 1.2, 1.5); }
    else if (n === 42 || n === 44) noise('highpass', 8000, 0.05, 0.6);
    else if (n === 46) noise('highpass', 7500, 0.35, 0.55);
    else if ([41, 43, 45, 47, 48, 50].includes(n)) { const f = 70 + (n - 41) * 18; tone(f * 1.6, f, 0.35, 'sine', 1.0); }
    else if ([49, 52, 55, 57].includes(n)) noise('highpass', 5000, 1.2, 0.5);
    else if ([51, 53, 59].includes(n)) { noise('bandpass', 9000, 0.6, 0.35, 2); tone(3200, 3100, 0.4, 'square', 0.05); }
    else if (n === 54 || n === 69 || n === 70) noise('highpass', 6000, 0.12, 0.5);
    else if (n === 56) { tone(560, 555, 0.25, 'square', 0.25); tone(845, 840, 0.25, 'square', 0.18); }
    else if (n === 75 || n === 76 || n === 77) tone(n === 77 ? 1600 : 2400, 2300, 0.08, 'sine', 0.6);
    else if (n >= 60 && n <= 68) { const f = 180 + (68 - n) * -12 + (n % 2 ? 60 : 0); tone(f * 1.3, f, 0.2, 'sine', 0.8); }
    else if (n === 80 || n === 81) tone(4000, 4000, n === 81 ? 0.8 : 0.15, 'sine', 0.2);
    else tone(300 + n * 5, 200 + n * 4, 0.12, 'triangle', 0.5);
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
    const kit = ch === DRUM_CH && this.kitFor(ch);
    if (kit && KITS[kit].map[midi]) {
      const p = this.kitBuffer(kit, KITS[kit].map[midi][0]);
      const now = () => this.note(ch, program, midi, vel, this.ctx.currentTime + 0.01, 0.5);
      if (p.ready) return now();
      return void Promise.race([p, new Promise(r => setTimeout(r, 400))]).then(now);
    }
    const tjSet = SOUND_SETS[file.split('|')[0]].tj;
    if (tjSet) {
      const p = this.urlBuffer(tjUrl(tjSet, this.tjNearest(tjSet, midi)[1]));
      const now = () => this.note(ch, program, midi, vel, this.ctx.currentTime + 0.01, 0.6);
      if (p.ready) return now();
      return void Promise.race([p, new Promise(r => setTimeout(r, 500))]).then(now);
    }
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
