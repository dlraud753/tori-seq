import { songEnd, tempoMap, secAt, tickAtSec } from './song.js';

export class Player {
  constructor(synth) { this.synth = synth; this.playing = false; this.timer = null; this.only = null; }

  build() {
    const s = this.song, ev = [];
    const solo = s.tracks.some(t => t.solo);
    s.tracks.forEach((t, ch) => {
      if (this.only !== null ? ch !== this.only : (solo ? !t.solo : t.mute)) return;
      const k = t.drum ? 0 : (s.transpose || 0);
      for (const n of t.notes) ev.push({ t: n.t, d: n.d, n: Math.max(0, Math.min(127, n.n + k)), v: n.v, ch, p: t.program, b: t.bank || 0 });
    });
    ev.sort((a, b) => a.t - b.t);
    // a note struck again while still held: end the held one first, or its note-off would cut the new one
    const held = new Map();
    for (const e of ev) {
      const k = e.ch * 128 + e.n, p = held.get(k);
      if (p && p.t + p.d > e.t) p.d = Math.max(10, e.t - p.t - 4);
      held.set(k, e);
    }
    this.events = ev;
    this.map = tempoMap(s);
  }
  first(tick) { let lo = 0, hi = this.events.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.events[m].t < tick) lo = m + 1; else hi = m; } return lo; }

  // seg: song position seg.tick is heard at AudioContext time seg.time
  at(t) { return this.seg.time + secAt(this.map, t) - secAt(this.map, this.seg.tick); }

  // range: optional {start, end} in ticks (section playback); loops back to range.start
  start(song, fromTick, loop, range = null) {
    this.stop();
    const ctx = this.synth.ensure();
    this.ctx = ctx;
    this.song = song; this.loop = loop; this.range = range;
    this.synth.syncSong(song);
    this.loopStart = range ? range.start : 0;
    this.end = range ? Math.min(range.end, songEnd(song)) : songEnd(song);
    if (fromTick >= this.end || fromTick < this.loopStart) fromTick = this.loopStart;
    this.build();
    this.seg = { time: Math.max(ctx.currentTime + 0.08, this.synth.quietUntil + 0.01), tick: fromTick };
    this.prev = null;
    this.idx = this.first(fromTick);
    this.schedTick = fromTick;
    this.playing = true;
    this.timer = setInterval(() => { try { this.pump(); } catch (e) { console.error(e); this.onError && this.onError(e); } }, 25);
    this.pump();
  }

  // re-read notes while playing (after an edit)
  refresh(song) {
    if (!this.playing) return;
    if (this.synth.ctx !== this.ctx) { this.stop(); this.onEnd && this.onEnd(); return; }
    const now = this.tick();
    this.song = song;
    this.synth.syncSong(song);
    this.end = this.range ? Math.min(this.range.end, songEnd(song)) : songEnd(song);
    this.build();
    // re-anchor timing in case the tempo map changed
    this.seg = { time: this.synth.ctx.currentTime, tick: now }; this.prev = null;
    this.idx = this.first(this.schedTick);
  }

  pump() {
    const ctx = this.synth.ctx;
    // the audio context was replaced (iOS): the old timeline is gone, so stop cleanly
    if (ctx !== this.ctx) { this.stop(); this.onEnd && this.onEnd(); return; }
    const horizon = ctx.currentTime + this.synth.ahead;
    for (;;) {
      const ev = this.events[this.idx];
      if (ev && ev.t < this.end && this.at(ev.t) < horizon) {
        this.idx++;
        // notes long overdue (the page was frozen for a while): skip them instead of playing them all at once
        if (this.at(ev.t + ev.d) < ctx.currentTime || this.at(ev.t) < ctx.currentTime - 0.25) continue;
        const when = Math.max(this.at(ev.t), ctx.currentTime);
        const dur = this.at(ev.t + ev.d) - this.at(ev.t);
        // one bad note must never stop the whole playback
        if (isFinite(when) && isFinite(dur) && dur > 0) {
          try { this.synth.note(ev.ch, ev.p, ev.n, ev.v | 0 || 100, when, dur, ev.b); } catch (e) { console.warn('note failed', e); }
        }
        continue;
      }
      const segEnd = this.at(this.end);
      if ((!ev || ev.t >= this.end) && segEnd < horizon) {
        if (this.loop) {
          this.prev = this.seg;
          this.seg = { time: segEnd, tick: this.loopStart };
          this.idx = this.first(this.loopStart);
          continue;
        }
        if (ctx.currentTime >= segEnd) { this.stop(); this.onEnd && this.onEnd(); }
      }
      this.schedTick = tickAtSec(this.map, secAt(this.map, this.seg.tick) + horizon - this.seg.time);
      break;
    }
  }

  tick() {
    if (!this.playing || !this.ctx) return 0;
    const now = this.ctx.currentTime;
    const seg = now < this.seg.time && this.prev ? this.prev : this.seg;
    const t = tickAtSec(this.map, secAt(this.map, seg.tick) + (now - seg.time));
    return Math.max(seg.tick, t);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.playing && this.synth.ctx === this.ctx) this.synth.stopAll();
    this.playing = false;
  }
}
