import { EXTRA_SETS, synthVoice } from './extra.js';
import { PACKS, readPack, hasPack, hasPackNow, savePresets, savedPresets } from './packs.js';

// Sound sets a track can use:
//   gu / ms: SoundFont packs played by the spessasynth engine (AudioWorklet), stored on the device
//   synth: a drum kit made with Web Audio (no download), drum track only
//   syn:*: Web Audio synth voices for bass, guitar and strings
export const SOUND_SETS = {
  gu: { pack: 'gu', name: '기본 팩 · GeneralUser GS', short: '' },
  ms: { pack: 'ms', name: '고급 팩 · MuseScore General', short: 'HQ' },
  synth: { name: '전자 드럼 (합성)', short: 'Synth', drumOnly: true },
  ...EXTRA_SETS,
};
// can this set be used on channel ch with this GM program?
export function setFits(key, drum, program) {
  const s = SOUND_SETS[key];
  if (!s) return false;
  if (drum) return !s.fam;
  if (s.drumOnly) return false;
  return !s.fam || (program >= s.fam[0] && program <= s.fam[1]);
}

// swallow a promise rejection (closed context etc.) so it never surfaces as an error
const quiet = p => { if (p && p.catch) p.catch(() => {}); return p; };
const PROCESSOR = new URL('./vendor/spessasynth_processor.min.js', import.meta.url).href;

export class Synth {
  constructor() {
    this.ctx = null;
    this.voices = new Set();
    this.onStatus = () => {};
    this.set = 'gu';
    this.trackSets = [];    // per-track set (null = default)
    this.trackBanks = [];   // per-track variation (bank MSB)
    this.trackDrum = [];    // per-track: drum track?
    this.mix = [];          // per-track {vol, pan, rev, cho}
    this.nTracks = 0;
    this.volume = 1;
    // 'normal' or 'light' (fewer voices, no reverb/chorus, bigger audio buffer for slower phones)
    this.quality = 'normal';
    this.stuck = 0;
    this.eng = {};          // pack key -> {ctx, ws, ok, ready, ch: [patch per channel], warm: Set}
    this.offs = [];         // pending note-offs for the engines {e, ch, n, t}
    this.quietUntil = 0;
    this.background = false; // page hidden (screen off / other app)
    this.aheadUsed = 0;      // the longest lead used since the last stop: queued events reach this far
    this.isPlaying = () => false;
  }

  setSoundSet(name) {
    if (!SOUND_SETS[name] || !SOUND_SETS[name].pack) return;
    this.set = name;
  }
  syncSong(song) {
    this.nTracks = song.tracks.length;
    song.tracks.forEach((t, i) => {
      this.trackSets[i] = t.set || null; this.trackDrum[i] = !!t.drum;
      this.trackBanks[i] = t.drum ? 0 : (t.bank || 0);
      this.setTrackMix(i, t.volume, t.pan); this.setTrackFx(i, t.rev ?? 40, t.cho ?? 0);
    });
  }
  mixOf(i) { return this.mix[i] || (this.mix[i] = { vol: 100, pan: 64, rev: 40, cho: 0 }); }
  // per-track output (used by the Web Audio voices; the SoundFont engine does its own mixing)
  trackOut(i) {
    let t = this.tracks[i];
    if (!t) {
      const c = this.ctx, g = c.createGain();
      const p = c.createStereoPanner ? c.createStereoPanner() : null;
      if (p) { g.connect(p); p.connect(this.master); } else g.connect(this.master);
      t = this.tracks[i] = { g, p };
      const m = this.mixOf(i);
      g.gain.value = Math.pow(m.vol / 127, 2);
      if (p) p.pan.value = (m.pan - 64) / 64;
    }
    return t;
  }
  setFor(ch, program) {
    const t = this.trackSets[ch], st = SOUND_SETS[t];
    if (st && setFits(t, !!this.trackDrum[ch], program ?? (st.fam ? st.fam[0] : 0))) return t;
    return this.set;
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = 1.6 * v; }
  // how far ahead notes are handed to the engine (s); more is safer against main-thread hiccups
  // in the background (screen off) timers slow down to about once a second, so hand notes over much earlier
  get ahead() {
    const a = this.background ? 2.5 : (this.quality === 'light' ? 0.45 : 0.3);
    if (a > (this.aheadUsed || 0)) this.aheadUsed = a;
    return a;
  }
  setQuality(q) { this.quality = q === 'light' ? 'light' : 'normal'; this.eachEngine(e => this.tune(e)); }
  tune(e) {
    const light = this.quality === 'light';
    try {
      e.ws.setSystemParameter('voiceCap', light ? 48 : 128);
      e.ws.setSystemParameter('effectsEnabled', !light);
      e.ws.setSystemParameter('interpolationType', light ? 0 : 2);
    } catch (err) { console.warn('tune', err); }
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    // a bigger buffer than 'interactive': the SoundFont engine runs in JavaScript and needs headroom on phones
    this.ctx = new AC({ latencyHint: this.quality === 'light' ? 'playback' : 'balanced' });
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    // limiter-style compressor + makeup gain: louder without clipping
    // volume first, then a limiter, then a little headroom: loud settings no longer clip (crackle)
    this.comp.threshold.value = -6; this.comp.knee.value = 3; this.comp.ratio.value = 20;
    this.comp.attack.value = 0.002; this.comp.release.value = 0.2;
    this.master = c.createGain(); this.master.gain.value = 1.6 * this.volume;
    this.out = c.createGain(); this.out.gain.value = 0.9;
    this.master.connect(this.comp); this.comp.connect(this.out); this.out.connect(c.destination);
    this.tracks = [];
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
        this.ctx = null; this.voices.clear(); this.dropEngines();
        this.onStatus('recreated');
      }
    }, 800);
  }

  // throw away the audio context and start a fresh one (decoded samples are kept)
  reset() {
    const c = this.ctx;
    this.ctx = null; this.voices.clear(); this.stuck = 0; this.dropEngines();
    clearTimeout(this.wakeCheck);
    if (c) { try { quiet(c.close()); } catch (e) {} }
    return this.ensure();
  }
  dropEngines() {
    for (const e of Object.values(this.eng)) if (e.ws) { try { e.ws.destroy(); } catch (err) {} }
    this.eng = {}; this.offs = []; this.quietUntil = 0;
  }

  setTrackMix(i, volume, pan) {
    const m = this.mixOf(i); m.vol = volume; m.pan = pan;
    if (this.ctx) {
      const t = this.trackOut(i);
      t.g.gain.value = Math.pow(volume / 127, 2);
      if (t.p) t.p.pan.value = (pan - 64) / 64;
    }
    this.eachEngine(e => { if (i < e.nch) { e.ws.controllerChange(i, 7, volume); e.ws.controllerChange(i, 10, pan); } });
  }
  // reverb / chorus send (GS effects inside the engine)
  setTrackFx(i, rev, cho) {
    const m = this.mixOf(i); m.rev = rev; m.cho = cho;
    this.eachEngine(e => { if (i < e.nch) { e.ws.controllerChange(i, 91, rev); e.ws.controllerChange(i, 93, cho); } });
  }
  eachEngine(f) {
    for (const e of Object.values(this.eng)) if (e.ok && e.ctx === this.ctx) { try { f(e); } catch (err) { console.warn(err); } }
  }

  // ---------- SoundFont engine ----------
  engineReady(key) { const e = this.eng[key]; return !!(e && e.ok && e.ctx === this.ctx); }
  // start the engine for a pack (needs the pack on the device). Resolves true when it can play.
  loadEngine(key) {
    const c = this.ensure();
    let e = this.eng[key];
    if (e && e.ctx === c) return e.ready;
    if (e && e.ws) { try { e.ws.destroy(); } catch (err) {} }
    e = this.eng[key] = { ctx: c, ws: null, ok: false, ch: [], drum: [], nch: 16, warm: new Set() };
    e.ready = (async () => {
      const buf = await readPack(key);
      if (!buf) throw new Error('pack not downloaded');
      if (!this.worklet || this.worklet.ctx !== c) this.worklet = { ctx: c, p: c.audioWorklet.addModule(PROCESSOR) };
      await this.worklet.p;
      const { WorkletSynthesizer } = await import('./vendor/spessa.js');
      const ws = new WorkletSynthesizer(c);
      ws.eventHandler.addEvent('presetListChange', 'tori', l => { savePresets(key, l); this.onStatus('presets', key); });
      await ws.soundBankManager.addSoundBank(buf, 'main');
      await ws.isReady;
      if (this.ctx !== c || this.eng[key] !== e) { try { ws.destroy(); } catch (err) {} return false; }
      ws.connect(this.master);
      e.ws = ws; e.ok = true;
      this.tune(e);
      this.channels(e, this.nTracks);
      this.mix.forEach((m, i) => {
        if (!m || i >= e.nch) return;
        ws.controllerChange(i, 7, m.vol); ws.controllerChange(i, 10, m.pan);
        ws.controllerChange(i, 91, m.rev); ws.controllerChange(i, 93, m.cho);
      });
      this.onStatus('engine', key);
      return true;
    })().catch(err => {
      console.warn('sound engine', key, err);
      if (this.eng[key] === e) delete this.eng[key];
      return false;
    });
    return e.ready;
  }
  // the engine that should play this set right now (the other pack stands in if one is missing)
  engineFor(set) {
    if (this.engineReady(set)) return this.eng[set];
    const other = set === 'gu' ? 'ms' : 'gu';
    if (!hasPackNow(set) && this.engineReady(other)) return this.eng[other];
    return null;
  }
  // the engine starts with 16 channels; tracks beyond that get new ones
  channels(e, n) {
    while (e.nch < n) { e.ws.addNewChannel(); e.nch++; }
  }
  patch(e, ch, program, bank, when) {
    const drum = !!this.trackDrum[ch];
    if (ch >= e.nch) this.channels(e, ch + 1);
    if (e.drum[ch] !== drum) {
      e.drum[ch] = drum; e.ch[ch] = null;
      e.ws.post({ channelNumber: ch, type: 'setDrums', data: drum });
      const m = this.mixOf(ch);
      e.ws.controllerChange(ch, 7, m.vol); e.ws.controllerChange(ch, 10, m.pan);
      e.ws.controllerChange(ch, 91, m.rev); e.ws.controllerChange(ch, 93, m.cho);
    }
    const id = (drum ? 0 : bank) + ':' + program;
    if (e.ch[ch] === id) return;
    e.ch[ch] = id;
    const o = { time: when };
    if (!drum) e.ws.controllerChange(ch, 0, bank, o);
    e.ws.programChange(ch, program, o);
  }
  // note-offs are sent shortly before they are due, so stopping never leaves far-future events queued
  flushOffs() {
    const c = this.ctx;
    if (!c) { this.offs = []; }
    else {
      const h = c.currentTime + this.ahead + 0.05, keep = [];
      for (const o of this.offs) {
        if (o.e.ctx !== c || !o.e.ok) continue;
        if (o.t < h) { try { o.e.ws.noteOff(o.ch, o.n, { time: o.t }); } catch (err) {} } else keep.push(o);
      }
      this.offs = keep;
    }
    if (!this.offs.length) { clearInterval(this.offTimer); this.offTimer = null; }
  }
  // which packs this song needs that are not playing yet; {load: [...], missing: [...]}
  needs(song) {
    const load = new Set(), missing = new Set();
    song.tracks.forEach((t, ch) => {
      if (!t.notes.length) return;
      const set = this.setFor(ch, t.program);
      if (!SOUND_SETS[set].pack || this.engineFor(set)) return;
      if (hasPackNow(set)) load.add(set); else missing.add(set);
    });
    return { load: [...load], missing: [...missing] };
  }
  presets(key) { return savedPresets(key) || []; }
  presetName(key, program, bank, drum) {
    const p = this.presets(key).find(x => x[1] === program && (drum ? x[2] === 1 : x[2] === 0 && x[0] === bank));
    return p ? p[3] : null;
  }

  // Start the engines a song needs and get its samples ready (MuseScore's compressed samples are decoded
  // on first use, so play each note once, silently, before playback starts)
  async prepare(song) {
    this.ensure();
    const sets = new Set();
    song.tracks.forEach((t, ch) => { if (t.notes.length) { const s = this.setFor(ch, t.program); if (SOUND_SETS[s].pack) sets.add(s); } });
    for (const s of sets) {
      if (await hasPack(s)) await this.loadEngine(s);
      else if (await hasPack(s === 'gu' ? 'ms' : 'gu')) await this.loadEngine(s === 'gu' ? 'ms' : 'gu');
    }
    if (this.isPlaying()) return;
    song.tracks.forEach((t, ch) => {
      if (!t.notes.length) return;
      const set = this.setFor(ch, t.program);
      if (!SOUND_SETS[set].pack) return;
      const e = this.engineFor(set);
      if (!e || e.ctx !== this.ctx) return;
      const bank = t.drum ? 0 : (t.bank || 0), k = t.drum ? 0 : (song.transpose || 0);
      const keys = [...new Set(t.notes.map(n => Math.max(0, Math.min(127, n.n + k))))]
        .filter(n => !e.warm.has(ch + ':' + bank + ':' + t.program + ':' + n));
      if (!keys.length) return;
      try {
        this.patch(e, ch, t.program, bank, 0);
        e.ws.controllerChange(ch, 7, 0);
        for (const n of keys) { e.ws.noteOn(ch, n, 1); e.ws.noteOff(ch, n); e.warm.add(ch + ':' + bank + ':' + t.program + ':' + n); }
        e.ws.controllerChange(ch, 120, 0);
        e.ws.controllerChange(ch, 7, this.mix[ch].vol);
      } catch (err) { console.warn('warm up', err); }
    });
  }

  // Schedule a note. when/dur in AudioContext seconds.
  note(ch, program, midi, vel, when, dur, bank = this.trackBanks[ch] || 0) {
    const c = this.ensure();
    const out = this.trackOut(ch).g, drum = !!this.trackDrum[ch];
    const set = this.setFor(ch, program), st = SOUND_SETS[set];
    const amp = Math.pow(vel / 127, 1.2);
    if (set === 'synth') return this.synthDrum(midi, amp, when, out);
    if (st.syn) { const v = synthVoice(c, st.syn, midi, amp, when, dur, out); v.nodes.forEach(n => this.track(n, v.env)); return; }
    const e = this.engineFor(set);
    if (!e) {
      if (hasPackNow(set)) this.loadEngine(set);
      return drum ? this.synthDrum(midi, amp, when, out) : this.fallback(ch, midi, amp, when, dur, out);
    }
    this.patch(e, ch, program, bank, when);
    e.ws.noteOn(ch, midi, Math.max(1, Math.min(127, vel | 0)), { time: when });
    // end a hair early so a repeated note at the same time is not cut by this note-off
    this.offs.push({ e, ch, n: midi, t: when + Math.max(dur, 0.03) - 0.004 });
    if (!this.offTimer) this.offTimer = setInterval(() => this.flushOffs(), 25);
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
    if (this.trackDrum[ch]) {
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
    this.offs = [];
    // notes already handed to the engine (up to 0.2 s ahead) are released by a scheduled "all notes off"
    const lead = Math.max(this.ahead, this.aheadUsed);
    this.eachEngine(e => {
      e.ws.stopAll();
      for (let ch = 0; ch < e.nch; ch++) e.ws.controllerChange(ch, 123, 0, { time: t + lead + 0.02 });
    });
    this.quietUntil = t + lead + 0.03;
    this.aheadUsed = 0;
  }

  preview(ch, program, midi, vel = 100) {
    const c = this.ensure();
    this.note(ch, program, midi, vel, Math.max(c.currentTime + 0.01, this.quietUntil), 0.45);
  }
}
