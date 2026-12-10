// Built-in demo songs for Tori Sequencer, written part by part like a real arrangement:
// open voicings with colour tones, grooves with accents and ghost notes, pushes into the next bar,
// fills and drops between sections, and melodies built from short repeated motifs.
// Demos 2-4 sit on the 8-bar chord loops the user chose; every melody, line and part is newly written.
import { PPQ, newSong, newTrack, setTempoAt } from './song.js';
import { parseChord, QUALITIES } from './patterns.js';

const BAR = PPQ * 4, S = PPQ / 4;   // S = one 16th
const MAJ = [0, 2, 4, 5, 7, 9, 11];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pc = n => ((n % 12) + 12) % 12;
let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const jit = a => (rnd() * 2 - 1) * a;
// accent of each 16th in a bar: downbeats lean, off-16ths lighter
const ACC = [8, -9, -3, -9, 3, -9, -3, -9, 6, -9, -3, -9, 3, -9, -3, -9];

function put(tr, t, d, n, v) {
  tr.notes.push({ t: Math.max(0, Math.round(t)), d: Math.max(30, Math.round(d)), n: clamp(Math.round(n), 0, 127), v: clamp(Math.round(v), 1, 127) });
}

// ---------- harmony ----------
// the colour notes a pop arranger would play for a chord in this key (root left to the bass)
function colorPcs(ch, key) {
  const dia = p => MAJ.includes(pc(p - key));
  const r = ch.r, q = ch.q;
  const set = [...new Set(QUALITIES[q].filter(i => i % 12).map(i => pc(r + i)))];
  const add = i => { const p = pc(r + i); if (dia(p) && !set.includes(p)) set.push(p); };
  if (q === '') { add(2); if (pc(r - key) === 5) add(11); }
  else if (q === 'm') { add(10); add(2); }
  else if (q === 'm7' || q === 'M7' || q === '7') add(2);
  else if (q === 'sus4' || q === '7sus4') add(2);
  let out = set;
  if (out.length > 4) out = out.filter(p => p !== pc(r + 7));
  if (out.length < 4 && !out.includes(r)) out = [r, ...out];
  return out;
}
// spread those notes inside [lo, hi], no semitone rubs, moving little from the last voicing
function voicing(pcs, lo, hi, center, prev) {
  const opts = pcs.map(p => { const o = []; for (let n = lo; n <= hi; n++) if (pc(n) === p) o.push(n); return o; });
  let best = null, bs = 1e9;
  const rec = (i, acc) => {
    if (i === opts.length) {
      const s = [...acc].sort((a, b) => a - b);
      for (let k = 1; k < s.length; k++) { const d = s[k] - s[k - 1]; if (d < 2 || d > 9) return; }
      const mean = s.reduce((a, b) => a + b, 0) / s.length;
      let sc = Math.abs(mean - center);
      if (prev) sc = sc * 0.5 + s.reduce((a, n) => a + Math.min(...prev.map(p => Math.abs(p - n))), 0) * 0.7;
      if (sc < bs) { bs = sc; best = s; }
      return;
    }
    for (const n of opts[i]) rec(i + 1, [...acc, n]);
  };
  rec(0, []);
  if (!best) best = pcs.map(p => { let n = Math.round(center) - 6; while (pc(n) !== p) n++; return n; }).sort((a, b) => a - b);
  return best;
}
const bassPc = ch => ch.b != null ? ch.b : ch.r;
const low = (p, lo, hi) => { let n = lo; while (pc(n) !== p) n++; return n > hi ? n - 12 : n; };

// ---------- song + sections ----------
function makeSong({ name, bpm, key, tracks }) {
  seed = 12345;
  const s = newSong();
  s.name = name; s.bpm = bpm; s.beats = 4; s.tempos = [];
  const ids = Object.keys(tracks);
  s.tracks = ids.map(id => newTrack(tracks[id]));
  const T = {}; ids.forEach((id, i) => { T[id] = s.tracks[i]; });
  return { s, key, at: 0, T, prev: {} };
}
// one section: bars of chord names in C, moved to the song key (+ shift); fn writes the parts
function section(X, bars, fn, o = {}) {
  const key = pc(X.key + (o.shift || 0)), t0 = X.at * BAR;
  const spans = [];
  bars.forEach((b, i) => {
    const cs = b.split(' ').map(parseChord), len = BAR / cs.length;
    cs.forEach((c, k) => spans.push({ t: t0 + i * BAR + k * len, end: t0 + i * BAR + (k + 1) * len, c: { r: pc(c.r + key), q: c.q, b: c.b == null ? null : pc(c.b + key) } }));
  });
  if (o.tempo) setTempoAt(X.s, X.at, o.tempo);
  const c = { X, key, t0, n: bars.length, spans, shift: o.shift || 0 };
  c.at = t => spans.find(sp => t >= sp.t && t < sp.end) || spans[spans.length - 1];
  c.next = t => { const i = spans.indexOf(c.at(t)); return spans[i + 1] || spans[i]; };
  fn(c);
  X.at += bars.length;
}
const range = (c, o) => [c.t0 + (o.from || 0) * BAR, c.t0 + (o.to ?? c.n) * BAR];

// ---------- parts ----------
// rhythm strings are one bar of 16ths: x = hit, - = hold, . = rest.
// push: a hit on the last 8th of a bar already plays the next bar's chord (and ties over).
function keys(c, tk, o) {
  const tr = c.X.T[tk], [a, z] = range(c, o), lo = o.lo ?? 55, hi = o.hi ?? 76, center = o.center ?? (lo + hi) / 2;
  const rh = o.rhythm || 'x---------------', vel = o.vel ?? 70, strum = o.strum || 0;
  const pid = tk + (o.layer || '');
  for (let t0 = a; t0 < z; t0 += BAR) {
    const b = (t0 - c.t0) / BAR, hits = [];
    for (let s = 0; s < 16; s++) {
      const ch = rh[s];
      if (ch === '-') continue;
      if (hits.length && hits[hits.length - 1].end == null) hits[hits.length - 1].end = t0 + s * S;
      if (ch === 'x' || ch === 'o') hits.push({ t: t0 + s * S, end: null, soft: ch === 'o', s });
    }
    if (hits.length && hits[hits.length - 1].end == null) hits[hits.length - 1].end = t0 + BAR;
    for (const h of hits) {
      // a pushed hit at the bar end takes the next chord and rings into the next bar
      let at = h.t, end = h.end;
      if (o.push && h.s >= 14 && t0 + BAR < z) { at = t0 + BAR; end = Math.max(end, t0 + BAR + S * 2); }
      else if (o.push && h.s === 0 && b > 0 && rh[14] === 'x' && !o.nopushTie) continue;
      // split a held hit at a chord change inside it
      let t = h.t;
      while (t < end) {
        const sp = c.at(Math.max(t, at)), e = sp.end > t ? Math.min(end, sp.end) : end;
        const v = voicing(colorPcs(sp.c, c.key), lo, hi, center, c.X.prev[pid]); c.X.prev[pid] = v;
        const len = (e - t) * (o.legato ?? 0.96), vv = vel + ACC[h.s] * 0.6 + (h.soft ? -14 : 0);
        v.forEach((n, i) => put(tr, t + i * strum + jit(6), Math.min(len, o.max || 1e9), n, vv + jit(5) - (v.length - 1 - i) * 2));
        if (o.lh) {
          const bn = low(bassPc(sp.c), o.lhLo ?? 36, (o.lhLo ?? 36) + 11);
          if (o.lh === 'oct') { put(tr, t + jit(4), len, bn, vv - 4); put(tr, t + jit(4), len, bn + 12, vv - 10); }
          else put(tr, t + jit(4), len, bn, vv - 4);
        }
        t = e;
      }
    }
  }
}
// arpeggio over [bass, voicing...] (idx 0 = bass note) — pedal keeps notes ringing to the chord's end
function arp(c, tk, o) {
  const tr = c.X.T[tk], [a, z] = range(c, o), lo = o.lo ?? 52, hi = o.hi ?? 72, center = o.center ?? (lo + hi) / 2;
  const pat = o.pat.split(' '), step = BAR / pat.length, vel = o.vel ?? 66, pid = tk + 'arp';
  for (let t = a; t < z; t += step) {
    const k = Math.round((t - a) / step) % pat.length, x = pat[k];
    if (x === '.' || x === '-') continue;
    const sp = c.at(t);
    if (!sp.v || sp.vfor !== pid) { sp.v = voicing(colorPcs(sp.c, c.key), lo, hi, center, c.X.prev[pid]); sp.vfor = pid; c.X.prev[pid] = sp.v; }
    const tones = [low(bassPc(sp.c), o.bassLo ?? lo - 12, (o.bassLo ?? lo - 12) + 11), ...sp.v, ...sp.v.map(n => n + 12)];
    const n = tones[Math.min(+x, tones.length - 1)], s16 = Math.round(((t - c.t0) % BAR) / S);
    const d = o.ring ? Math.min(sp.end - t, o.ring) : step * (o.legato ?? 0.9);
    put(tr, t + jit(5), Math.max(d, step * 0.6), n, vel + ACC[s16] * 0.5 + jit(5) + (o.swell ? (t - a) / (z - a) * o.swell : 0));
  }
}
// bass line: R root (or slash bass), O octave, F fifth, A approach to the next chord, g ghost note
function bass(c, tk, o) {
  const tr = c.X.T[tk], [a, z] = range(c, o), lo = o.lo ?? 31, rh = o.rhythm, vel = o.vel ?? 88;
  for (let t0 = a; t0 < z; t0 += BAR) {
    const b = (t0 - c.t0) / BAR, hits = [];
    for (let s = 0; s < 16; s++) {
      const ch = rh[s];
      if (ch === '-') continue;
      if (hits.length && hits[hits.length - 1].end == null) hits[hits.length - 1].end = t0 + s * S;
      if (ch !== '.') hits.push({ t: t0 + s * S, end: null, ch, s });
    }
    if (hits.length && hits[hits.length - 1].end == null) hits[hits.length - 1].end = t0 + BAR;
    for (const h of hits) {
      let t = h.t, end = h.end, look = t;
      if (o.push && h.s >= 14 && t0 + BAR < z) { look = t0 + BAR; end = t0 + BAR + S * 2; }
      else if (o.push && h.s === 0 && b > 0 && rh[14] !== '.' && rh[14] !== '-' && rh[14] !== undefined && rh[14] !== 'A') continue;
      while (t < end) {
        const sp = c.at(Math.max(t, look)), e = sp.end > t ? Math.min(end, sp.end) : end;
        const root = low(bassPc(sp.c), lo, lo + 11);
        let n = root, v = vel + ACC[h.s] * 0.5;
        if (h.ch === 'O') n = root + 12;
        else if (h.ch === 'F') n = root + 7;
        else if (h.ch === 'g') v -= 30;
        else if (h.ch === 'A') { const nx = low(bassPc(c.next(t).c), lo, lo + 11); n = nx + (nx > root ? -1 : 1); if (nx === root) n = root + 7; v -= 8; }
        const len = (e - t) * (o.legato ?? 0.92);
        put(tr, t + jit(5), h.ch === 'g' ? Math.min(len, S) : Math.min(len, o.max || 1e9), n, v + jit(5));
        t = e;
        if (h.ch === 'A') break;
      }
    }
  }
}
// power chords for rock guitars: P = root-5-8, p = palm muted, - hold, . rest
function power(c, tk, o) {
  const tr = c.X.T[tk], [a, z] = range(c, o), rh = o.rhythm, vel = o.vel ?? 90;
  for (let t0 = a; t0 < z; t0 += BAR) for (let s = 0; s < 16; s++) {
    const ch = rh[s]; if (ch !== 'P' && ch !== 'p') continue;
    let k = s + 1; while (k < 16 && rh[k] === '-') k++;
    const t = t0 + s * S, sp = c.at(t), r = low(bassPc(sp.c), 40, 51), mute = ch === 'p';
    const len = Math.min((k - s) * S, sp.end - t) * 0.95;
    (mute ? [r, r + 7] : [r, r + 7, r + 12]).forEach((n, i) => put(tr, t + i * 5 + jit(5), mute ? Math.min(len, S * 0.9) : len, n, vel + ACC[s] * 0.6 + (mute ? -16 : 0) + jit(5)));
  }
}
// a written line: tokens are scale degrees (1 = key root at `base`, 8 = octave, b/# alter), - holds (also across bars), . rests
function line(c, tk, base, lines, o = {}) {
  const tr = c.X.T[tk], root = base + c.key, vel = o.vel ?? 92, from = tr.notes.length;
  let cur = null;
  lines.forEach((ln, i) => {
    if (ln == null) { cur = null; return; }
    const toks = ln.trim().split(/\s+/), step = BAR / toks.length, t0 = c.t0 + ((o.bar || 0) + i) * BAR;
    toks.forEach((x, k) => {
      if (x === '-') { if (cur) cur.d += step; return; }
      cur = null;
      if (x === '.') return;
      const m = /^([b#]?)(-?\d+)$/.exec(x), d = +m[2];
      const n = root + 12 * Math.floor((d - 1) / 7) + MAJ[((d - 1) % 7 + 7) % 7] + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0) + (o.oct || 0) * 12;
      const s16 = Math.round((k * step % BAR) / S) % 16;
      cur = { t: t0 + k * step + jit(o.loose ?? 6), d: step, n, v: vel + ACC[s16] * 0.7 + jit(4) };
      tr.notes.push(cur);
    });
  });
  const mine = tr.notes.slice(from);
  mine.forEach(n => { n.d = Math.max(60, n.d * (o.legato ?? 0.9)); n.t = Math.max(0, Math.round(n.t)); n.v = clamp(Math.round(n.v), 1, 127); n.d = Math.round(n.d); });
  // a dotted-8th delay, quieter each time
  if (o.echo) for (const n of mine) for (let r = 1; r <= 2; r++) tr.notes.push({ t: n.t + r * S * 3, d: Math.min(n.d, S * 3), n: n.n, v: Math.max(1, Math.round(n.v * (r === 1 ? 0.42 : 0.2) * o.echo)) });
}
// a smooth inner line on chord tones (3rds, 7ths, 9ths), moving by step where it can
function guide(c, tk, o) {
  const tr = c.X.T[tk], [a, z] = range(c, o), lo = o.lo ?? 62, hi = o.hi ?? 76, vel = o.vel ?? 70, every = o.every || BAR;
  let prev = c.X.prev[tk + 'g'] ?? (lo + hi) / 2;
  for (let t = a; t < z; t += every) {
    const sp = c.at(t), end = Math.min(t + every, z), pcs = colorPcs(sp.c, c.key).filter(p => p !== pc(sp.c.r + 7));
    let best = null;
    for (let n = lo; n <= hi; n++) if (pcs.includes(pc(n))) { const d = Math.abs(n - prev) + (n === prev ? 1.5 : 0); if (best == null || d < best.d) best = { n, d }; }
    prev = best.n; c.X.prev[tk + 'g'] = prev;
    // a chord change inside the span splits it
    const cut = sp.end < end ? sp.end : end;
    put(tr, t + jit(4), (cut - t) * 1.0, prev, vel + jit(4) + (o.swell ? (t - a) / (z - a) * o.swell : 0));
    if (cut < end) { const sp2 = c.at(cut), p2 = colorPcs(sp2.c, c.key); let nb = null; for (let n = lo; n <= hi; n++) if (p2.includes(pc(n)) && (nb == null || Math.abs(n - prev) < Math.abs(nb - prev))) nb = n; prev = nb; c.X.prev[tk + 'g'] = prev; put(tr, cut, end - cut, nb, vel + jit(4)); }
  }
}

// ---------- drums ----------
const KIT = { k: 36, s: 38, rim: 37, cl: 39, h: 42, oh: 46, ph: 44, ride: 51, bell: 53, cr: 49, cr2: 57, t1: 50, t2: 47, t3: 43, t4: 41, sh: 70, tb: 54, jg: 83 };
const KEEP = ['h', 'ph', 'ride', 'sh', 'jg', 'tb'];
// lanes: one bar of 16ths, digits 1-9 = loudness, . = rest
const FILL = {
  roll: { from: 8, notes: [[8, 's', 4], [9, 's', 4], [10, 's', 5], [11, 's', 5], [12, 's', 6], [13, 's', 7], [14, 's', 8], [15, 's', 9], [8, 'k', 7], [12, 'k', 7]] },
  roll4: { from: 12, notes: [[12, 's', 6], [13, 's', 7], [14, 's', 8], [15, 's', 9]] },
  toms: { from: 8, notes: [[8, 's', 8], [9, 's', 5], [10, 't1', 8], [11, 't1', 6], [12, 't2', 8], [13, 't2', 6], [14, 't3', 9], [15, 't4', 9], [8, 'k', 7], [12, 'k', 7], [15, 'k', 6]] },
  stop: { from: 12, all: true, notes: [[15, 's', 3]] },
  flam: { from: 13, notes: [[13, 's', 3], [14, 's', 5], [15, 's', 7]] },
  build: { from: 0, notes: [0, 2, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15].map((s, i) => [s, 's', 3 + Math.round(i / 2)]).concat([[0, 'k', 7], [4, 'k', 7], [8, 'k', 8], [12, 'k', 8]]) },
  ksnare: { from: 12, all: true, notes: [[12, 'k', 9], [12, 's', 9], [12, 'cr', 9]] },
};
function drums(c, g, o = {}) {
  const tr = c.X.T[o.track || 'dr'], [a, z] = range(c, o), vs = o.vel ?? 0, lay = g.lay || {};
  const nb = Math.round((z - a) / BAR);
  for (let b = 0; b < nb; b++) {
    const t0 = a + b * BAR, last = b === nb - 1, fill = last && o.fill ? FILL[o.fill] : null;
    const mini = !fill && o.mini && b % 4 === 3 ? FILL.flam : null, f = fill || mini;
    for (const [lane, pat] of Object.entries(g.lanes)) for (let s = 0; s < 16; s++) {
      const ch = pat[s]; if (ch === '.' || ch == null) continue;
      if (f && s >= f.from && (f.all || !KEEP.includes(lane))) continue;
      if (b === 0 && s === 0 && o.crash && (lane === 'h' || lane === 'ride')) continue;
      const sw = s % 2 && g.swing ? g.swing * S : 0;
      put(tr, t0 + s * S + sw + (lay[lane] || 0) + jit(lane === 'k' ? 3 : 6), S * 0.9, KIT[lane], 14 + (+ch) * 12 + vs + jit(6));
    }
    if (f) for (const [s, lane, d] of f.notes) put(tr, t0 + s * S + jit(4), S * 0.9, KIT[lane], 14 + d * 12 + vs + jit(5));
    if (b === 0 && o.crash) { put(tr, t0, PPQ, KIT.cr, 112 + vs); put(tr, t0, PPQ, KIT.k, 110 + vs); }
  }
}
// three even hits over beats 3-4 (2拍3連) on one bar, for everyone
function triplet(c, bar, parts) {
  const t0 = c.t0 + bar * BAR + BAR / 2, step = BAR / 6;
  for (let i = 0; i < 3; i++) {
    const t = t0 + i * step;
    for (const [tk, kind] of parts) {
      const tr = c.X.T[tk];
      if (kind === 'drum') { put(tr, t, step, KIT.k, 118); put(tr, t, step, KIT.s, 116); put(tr, t, step, KIT.cr, 112); }
      else if (kind === 'bass') put(tr, t, step * 0.9, low(bassPc(c.at(t).c), 31, 42), 110);
      else { const v = voicing(colorPcs(c.at(t).c, c.key), 55, 74, 64); v.forEach(n => put(tr, t, step * 0.85, n, 104)); }
    }
  }
}
// everyone hits the last chord together
function ending(c, parts) {
  const t = c.t0 + (c.n - 1) * BAR, sp = c.at(t);
  for (const [tk, lo, hi, v, d] of parts) {
    const tr = c.X.T[tk];
    if (tr.drum) { put(tr, t, PPQ, KIT.cr, 120); put(tr, t, PPQ, KIT.k, 120); put(tr, t, PPQ, KIT.cr2, 110); continue; }
    if (hi - lo < 13) { put(tr, t, d || BAR, low(bassPc(sp.c), lo, hi), v); continue; }
    voicing(colorPcs(sp.c, c.key), lo, hi, (lo + hi) / 2).forEach((n, i) => put(tr, t + i * 6, d || BAR, n, v));
  }
}
function finish(X) {
  const s = X.s;
  s.bars = X.at;
  const end = s.bars * BAR;
  s.tracks.forEach(t => { t.notes = t.notes.filter(n => n.t < end); t.notes.forEach(n => { n.d = Math.max(30, Math.min(n.d, end - n.t)); }); t.notes.sort((a, b) => a.t - b.t || a.n - b.n); });
  return s;
}

// =====================================================================
// 1. Japanese idol pop with a little Christmas (D, 164 BPM)
// =====================================================================
function idolPop() {
  const X = makeSong({
    name: '데모 1 · 일본 아이돌 팝 (크리스마스)', bpm: 164, key: 2, tracks: {
      dr: { name: '드럼', drum: true, volume: 104 },
      lead: { name: '리드 (보컬 자리)', program: 80, volume: 70, rev: 35, cho: 30 },
      ep: { name: '일렉 피아노', program: 5, volume: 78, pan: 44, rev: 40, cho: 40 },
      glk: { name: '글로켄', program: 9, volume: 70, pan: 84, rev: 60 },
      cel: { name: '첼레스타', program: 8, volume: 74, pan: 36, rev: 70 },
      gtr: { name: '커팅 기타', program: 27, volume: 64, pan: 100, rev: 25, cho: 30 },
      bs: { name: '베이스', program: 38, volume: 92, rev: 5 },
      br: { name: '브라스', program: 61, volume: 72, pan: 58, rev: 40 },
      str: { name: '스트링', program: 48, volume: 62, pan: 70, rev: 70 },
      pad: { name: '패드', program: 89, volume: 54, rev: 70 },
    },
  });
  const R = 60;
  const G = {
    verse: { lanes: { k: '9.....6.9.......', s: '....8......2....', h: '5353535353535353', jg: '6.4.6.4.6.4.6.4.' } },
    pre: { lanes: { k: '9.......9.......', s: '....8.......8...', h: '6.4.6.4.6.4.6.4.', jg: '5454545454545454', tb: '....6.......6...' } },
    chorus: { lanes: { k: '9...9...9...9...', cl: '....9.......9...', s: '....5.......5..2', h: '4.4.4.4.4.4.4.4.', oh: '..7...7...7...7.', jg: '6464646464646464' } },
    half: { lanes: { k: '9.........6.....', s: '........8.......', h: '5.3.5.3.5.3.5.3.', jg: '5.4.5.4.5.4.5.4.' } },
    bells: { lanes: { jg: '5.3.5.3.5.3.5.3.' } },
  };
  // melody: a bouncy verse, a pre-chorus that climbs in steps, a call-and-response chorus hook
  const M = {
    verse: ['5 . 5 . 6 . 5 . 3 . . . 1 . . .', '3 . 3 . 5 . 3 . 1 - - - . . . .', '4 . 4 . 6 . 4 . 2 . . . 6 . . .', '5 - - - 4 - 2 - . . . . . . . .',
      '5 . 5 . 6 . 5 . 8 . . . 10 . . .', '8 . 8 . 6 . 5 . 6 - - - . . . .', '6 . 6 . 8 . 6 . 4 . . . 6 . . .', '8 - - - - - - - 7 - - - . . . .'],
    pre: ['. . 6 - 5 - 6 - 8 - - - . . . .', '. . 7 - 6 - 7 - 9 - - - . . . .', '. . 7 - 5 - 7 - 9 - - - . . . .', '#8 - - - 10 - - - 12 - - - . . . .',
      '. . 11 - 10 - 11 - 13 - - - . . . .', '. . 12 - 11 - 12 - 14 - - - . . . .', '13 - - - 12 - 13 - 15 - - - 13 - - -', '12 - - - - - - - 11 - - - . . 12 13'],
    chorus: ['13 . 13 . 12 . 13 - - . 15 - 13 . . .', '14 . 14 . 13 . 14 - - . 16 - 14 . . .', '12 . 12 . 10 . 12 - - . 14 - 12 . . .', '13 - - - 12 - - - . . . . . . . .',
      '11 . 11 . 10 . 11 - - . 13 - 11 . . .', '12 . 12 . 11 . 12 - - . 14 - 12 . . .', '10 - - - 12 - - - 15 - - - . . . .', '. . . . . . . . . . . . . . 12 13',
      '13 . 13 . 12 . 13 - - . 15 - 13 . . .', '14 . 14 . 13 . 14 - - . 16 - 14 . . .', '12 . 12 . 10 . 12 - - . 14 - 12 . . .', '13 - - - #15 - - - 12 - - - . . . .',
      '11 . 11 . 10 . 11 - - . 13 - 11 . . .', '15 - - - b13 - - - 11 - - - 9 - - -', '10 - - - - - - - 8 - - - . . . .', '. . . . . . . . . . . . . . . .'],
    answer: [null, null, null, '. . . . . . . . 15 . 13 . 12 . 10 .', null, null, null, '15 . 13 . 12 . 10 . . . . . . . . .',
      null, null, null, '. . . . . . . . . . . . . . . .', null, null, null, '15 . 13 . 12 . 10 . 12 . 15 . 17 - - -'],
    bridge: ['. . . . 8 - - 7 8 - - 10 - - - -', '9 - - - 7 - - - . . . . . . . .', '. . . . 8 - - 7 8 - - 12 - - - -', '10 - - - . . . . . . . . . . . .',
      '. . . . 11 - - 10 11 - - 13 - - - -', '12 - - - 9 - - - 7 - - - . . . .', '13 - - - 12 - 13 - 15 - - - 13 - - -', '12 - - - 14 - - - . . . . . . . .'],
    box: ['13 . 13 . 12 . 13 - - . 15 - 13 . . .', '14 . 14 . 13 . 14 - - . 16 - 14 . . .', '12 - - - 14 - - - #15 - - - 13 - - -', '11 - - - 13 - - - 12 - - - 14 - - -'],
  };
  const verse = ['C', 'Am7', 'Dm7', 'G7', 'C', 'Am7', 'Dm7', 'Gsus4 G'];
  const pre = ['FM7', 'G', 'Em7', 'A7', 'Dm7', 'Em7', 'FM7', 'Gsus4 G'];
  const chorus = ['FM7', 'G', 'Em7', 'Am7', 'Dm7', 'G', 'C', 'C7', 'FM7', 'G', 'Em7', 'A7', 'Dm7', 'Fm6', 'C', 'C'];
  const bridge = ['Am7', 'Em7', 'FM7', 'C/E', 'Dm7', 'Em7', 'FM7', 'G Ab7'];
  const brassHits = '..x...x...x.x...';
  const chorusBand = (c, up) => {
    drums(c, G.chorus, { crash: true, vel: up, mini: true });
    bass(c, 'bs', { rhythm: 'R.O.R.O.R.O.R.OA', vel: 92 + up, legato: 0.6 });
    keys(c, 'gtr', { rhythm: 'x.ox.xo.x.ox.xo.', lo: 59, hi: 74, vel: 66 + up, max: S * 0.8, strum: 6 });
    keys(c, 'br', { rhythm: brassHits, lo: 58, hi: 74, vel: 82 + up, max: S * 1.6 });
    keys(c, 'str', { rhythm: 'x.x.x.x.x.x.x.x.', lo: 62, hi: 79, vel: 56 + up, max: S * 0.9 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 48 + up });
    keys(c, 'ep', { rhythm: '..x-..x-..x-..x-', lo: 55, hi: 72, vel: 54 + up, max: S * 1.5 });
    line(c, 'lead', R, M.chorus, { vel: 98 + up, legato: 0.8 });
    line(c, 'glk', R, M.chorus, { vel: 64 + up, oct: 1, legato: 0.6 });
    line(c, 'cel', R, M.answer, { vel: 84 + up, legato: 0.7 });
    line(c, 'glk', R, M.answer, { vel: 70 + up, legato: 0.5 });
  };
  // music box with sleigh bells
  section(X, ['FM7', 'G', 'Em7 A7', 'Dm7 G'], c => {
    line(c, 'cel', R, M.box, { vel: 88, legato: 0.85 });
    keys(c, 'pad', { lo: 60, hi: 76, vel: 44 });
    drums(c, G.bells, { vel: -10 });
    drums(c, { lanes: {} }, { from: 3, fill: 'build', vel: -20 });
  });
  // band intro: the chorus hook on brass and lead
  section(X, ['FM7', 'G', 'Em7', 'Am7', 'FM7', 'G', 'Em7', 'A7'], c => {
    drums(c, G.chorus, { crash: true, fill: 'roll' });
    bass(c, 'bs', { rhythm: 'R.O.R.O.R.O.R.OA', vel: 92, legato: 0.6 });
    line(c, 'br', R, M.chorus.slice(0, 4).concat(M.chorus.slice(0, 3), ['13 - - - #15 - - - . . . . . . . .']), { vel: 92, legato: 0.75 });
    line(c, 'glk', R, M.chorus.slice(0, 4).concat(M.chorus.slice(0, 3)), { vel: 70, oct: 1, legato: 0.6 });
    keys(c, 'gtr', { rhythm: 'x.ox.xo.x.ox.xo.', lo: 59, hi: 74, vel: 64, max: S * 0.8, strum: 6 });
    keys(c, 'str', { rhythm: 'x.x.x.x.x.x.x.x.', lo: 62, hi: 79, vel: 54, max: S * 0.9 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 46 });
  });
  const verseBand = (c, two) => {
    drums(c, G.verse, { crash: !two ? false : true, mini: true, from: two ? 0 : 0 });
    bass(c, 'bs', { rhythm: two ? 'R..R..R.R..R.gOA' : 'R-----R-R-------', vel: 86, legato: 0.7 });
    keys(c, 'ep', { rhythm: '..x-..x-..x-..x-', lo: 57, hi: 74, vel: 62, max: S * 1.6 });
    keys(c, 'gtr', { rhythm: two ? 'x.ox.xo.x.ox.xo.' : '....x.......x...', lo: 60, hi: 74, vel: 58, max: S * 0.8, strum: 6, from: two ? 0 : 4 });
    arp(c, 'cel', { pat: '. . 4 . . 5 . 4 . . 4 . . 6 . 5', lo: 64, hi: 84, vel: 52 });
    line(c, 'lead', R, M.verse, { vel: 92, legato: 0.75 });
  };
  section(X, verse, c => verseBand(c, false));
  const preBand = c => {
    drums(c, G.pre, { from: 0, to: 7 });
    drums(c, { lanes: { jg: '6666666666666666' } }, { from: 7, fill: 'roll' });
    bass(c, 'bs', { rhythm: 'R-R-R-R-R-R-R-R-', vel: 86, legato: 0.8, to: 7 });
    keys(c, 'str', { lo: 60, hi: 79, vel: 58, legato: 1 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 50 });
    keys(c, 'ep', { rhythm: 'x-x-x-x-x-x-x-x-', lo: 57, hi: 74, vel: 56, max: S * 1.5 });
    keys(c, 'br', { rhythm: 'x-----------x.x.', lo: 58, hi: 74, vel: 76, from: 6, to: 7 });
    line(c, 'lead', R, M.pre, { vel: 96, legato: 0.85 });
  };
  section(X, pre, preBand);
  section(X, chorus, c => chorusBand(c, 0));
  section(X, verse, c => verseBand(c, true));
  section(X, pre, preBand);
  section(X, chorus, c => chorusBand(c, 4));
  // bridge: half time with celesta, then a triplet kime and a key change
  section(X, bridge, c => {
    drums(c, G.half, { from: 4, to: 7 });
    drums(c, G.bells, { to: 4, vel: -12 });
    bass(c, 'bs', { rhythm: 'R---------R-----', vel: 82, to: 7 });
    arp(c, 'cel', { pat: '1 2 3 4 3 2 1 2', lo: 64, hi: 84, vel: 58, ring: S * 4 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 52, to: 7 });
    keys(c, 'ep', { rhythm: 'x-------x-------', lo: 55, hi: 72, vel: 58, to: 7 });
    guide(c, 'str', { lo: 62, hi: 76, vel: 60, to: 7, swell: 20 });
    line(c, 'lead', R, M.bridge, { vel: 90, legato: 0.85 });
    triplet(c, 7, [['dr', 'drum'], ['bs', 'bass'], ['br', 'keys'], ['gtr', 'keys'], ['str', 'keys']]);
  });
  section(X, chorus, c => chorusBand(c, 8), { shift: 1 });
  section(X, ['FM7', 'G', 'C', 'C'], c => {
    drums(c, G.chorus, { crash: true, to: 3 });
    bass(c, 'bs', { rhythm: 'R.O.R.O.R.O.R.OA', vel: 96, to: 3, legato: 0.6 });
    line(c, 'lead', R, M.chorus.slice(0, 2).concat(['10 - - - 12 - - - 15 - - - - - - -']), { vel: 100, legato: 0.8 });
    line(c, 'glk', R, M.chorus.slice(0, 2).concat(['10 - - - 12 - - - 15 - - - - - - -']), { vel: 72, oct: 1, legato: 0.6 });
    keys(c, 'br', { rhythm: brassHits, lo: 58, hi: 74, vel: 88, to: 2, max: S * 1.6 });
    keys(c, 'gtr', { rhythm: 'x.ox.xo.x.ox.xo.', lo: 59, hi: 74, vel: 66, max: S * 0.8, strum: 6, to: 2 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 50, to: 3 });
    drums(c, G.bells, { from: 3 });
    ending(c, [['dr'], ['bs', 31, 42, 104], ['br', 58, 76, 100, PPQ * 2], ['str', 62, 81, 84], ['ep', 55, 74, 80], ['gtr', 59, 74, 84, PPQ]]);
  }, { shift: 1 });
  return finish(X);
}

// =====================================================================
// 2. J-POP rock ballad (A♭, 88 BPM) on the loop C – Dm6/B E/G# – Am – Gm7 C7 – F G/F – Em Am – Dm – G
// =====================================================================
function rockBallad() {
  const X = makeSong({
    name: '데모 2 · J-POP 록 발라드', bpm: 88, key: 8, tracks: {
      dr: { name: '드럼', drum: true, volume: 108 },
      lead: { name: '리드 기타 (보컬 자리)', program: 29, volume: 84, pan: 64, rev: 55, cho: 20 },
      cg: { name: '클린 기타', program: 27, volume: 74, pan: 92, rev: 55, cho: 50 },
      gl: { name: '드라이브 기타 L', program: 29, volume: 66, pan: 14, rev: 25 },
      gr: { name: '드라이브 기타 R', program: 29, volume: 64, pan: 114, rev: 25 },
      bs: { name: '베이스', program: 33, volume: 98, rev: 8 },
      pno: { name: '피아노', program: 0, volume: 72, pan: 54, rev: 50 },
      str: { name: '스트링', program: 49, volume: 60, pan: 76, rev: 80 },
      pad: { name: '패드', program: 89, volume: 48, rev: 80 },
    },
  });
  const R = 48;
  const L = ['C', 'Dm6/B E/G#', 'Am', 'Gm7 C7', 'F G/F', 'Em Am', 'Dm', 'G'];
  const half = ['F G/F', 'Em Am', 'Dm', 'G'];
  const G = {
    rim: { lay: { rim: 8 }, lanes: { k: '8.......6.4.....', rim: '....6.......6...', h: '4.2.4.2.4.2.4.2.' } },
    verse2: { lay: { s: 8 }, lanes: { k: '9.....6.8.......', s: '....8......2.8..', h: '5.3.5.3.5.3.5.3.' } },
    pre: { lay: { s: 6 }, lanes: { k: '9.......9.......', s: '....8.......8...', ride: '6.4.6.4.6.4.6.4.' } },
    chorus: { lay: { s: 6 }, lanes: { k: '9.....7.9.6...5.', s: '....9..2....9...', h: '7.5.7.5.7.5.7.5.', oh: '..............5.' } },
    half: { lay: { s: 10 }, lanes: { k: '9.........6.....', s: '........9.......', h: '5.3.5.3.5.3.5.3.' } },
  };
  const M = {
    verse: ['. . 3 3 5 . 3 . 2 . 1 - - . . .', '. . 2 2 4 . 2 . 3 . #5 - - . . .', '. . 3 3 5 . 6 . 5 . 3 - - . . .', '. . 4 4 5 . 4 . 3 - - - . . . .',
      '. . 6 6 8 . 6 . 7 . 5 - - . . .', '. . 5 5 7 . 5 . 3 . 1 - - . . .', '. . 4 4 6 . 4 . 6 . 8 - - - 7 6', '5 - - - . . . . . . . . . . . .'],
    pre: ['6 - - - 6 - 5 6 7 - - - 5 - - -', '7 - - - 7 - 5 7 8 - - - 6 - - -', '8 - - - 8 - 6 8 9 - - - 8 - 6 -', '9 - - - - - - - . . . . . . 7 8'],
    chorus: ['10 - - - 9 - 10 - 12 - - - . . 10 12', '- - - - 11 - 10 - #12 - - - 14 - - -', '13 - - - 12 - 13 - 15 - - - . . 13 12', '11 - - - 12 - 11 - 10 - - - 9 - 8 -',
      '13 - - - 12 - 13 - 14 - - - . . 13 14', '- - - - 12 - 10 - 13 - - - 12 - 10 -', '11 - 12 - 13 - - - 15 - - - 13 - 12 -', '12 - - - - - - - . . . . . . . .'],
    bridge: ['. . . . 8 - - 7 8 - - 10 - - - -', '9 - - - 7 - - - . . . . . . . .', '. . . . 8 - - 7 8 - - 12 - - - -', '10 - - - . . . . . . . . . . . .',
      '. . . . 11 - - 10 11 - - 13 - - - -', '12 - - - 10 - - - 13 - - - 12 - - -', '13 - - - 12 - 13 - 15 - - - 13 - - -', '15 - - - - - - - 14 - - - . . . .'],
  };
  const cleanArp = '0 3 4 5 2 4 5 3';
  const chorusBand = (c, o = {}) => {
    drums(c, G.chorus, { crash: true, mini: true, fill: o.fill, vel: o.up || 0 });
    bass(c, 'bs', { rhythm: 'R-R-R-R-R-R-R-RA', vel: 92 + (o.up || 0), push: true, legato: 0.85 });
    power(c, 'gl', { rhythm: 'P-------P-----P-', vel: 92 + (o.up || 0) });
    power(c, 'gr', { rhythm: 'p.p.p.p.P-------', vel: 88 + (o.up || 0) });
    arp(c, 'cg', { pat: cleanArp, lo: 60, hi: 79, vel: 56, ring: S * 3 });
    keys(c, 'pno', { rhythm: 'x.x.x.x.x.x.x.x.', lo: 64, hi: 84, vel: 52 + (o.up || 0), max: S * 1.2, push: true });
    guide(c, 'str', { lo: 60, hi: 74, vel: 66 + (o.up || 0), every: BAR / 2 });
    keys(c, 'pad', { lo: 55, hi: 76, vel: 46 });
    line(c, 'lead', R, M.chorus, { vel: 104 + (o.up || 0), legato: 0.95, echo: 0.8 });
  };
  // intro: clean guitar with delay, the band answers
  section(X, half.concat(half), c => {
    arp(c, 'cg', { pat: cleanArp, lo: 60, hi: 79, vel: 70, ring: S * 4 });
    keys(c, 'pad', { lo: 55, hi: 76, vel: 40, from: 2 });
    drums(c, { lanes: { k: '9...............' } }, { from: 4, to: 7, crash: false, vel: -20 });
    line(c, 'lead', R, [null, null, null, null].concat(M.chorus.slice(4, 8)), { vel: 92, legato: 0.95, echo: 0.9 });
    bass(c, 'bs', { rhythm: 'R---------------', vel: 80, from: 4 });
    drums(c, { lanes: {} }, { from: 7, fill: 'roll', vel: -10 });
  });
  section(X, L, c => {
    arp(c, 'cg', { pat: cleanArp, lo: 60, hi: 79, vel: 62, ring: S * 4 });
    bass(c, 'bs', { rhythm: 'R-------R-------', vel: 80, from: 4 });
    drums(c, G.rim, { from: 4, crash: false, mini: true });
    keys(c, 'pad', { lo: 55, hi: 76, vel: 40, from: 4 });
    line(c, 'lead', R, M.verse, { vel: 84, legato: 0.9, echo: 0.7 });
  });
  const preBand = c => {
    drums(c, G.pre, { to: 3, crash: false });
    drums(c, { lanes: {} }, { from: 3, fill: 'stop' });
    bass(c, 'bs', { rhythm: 'R-R-R-R-R-R-R-R-', vel: 86, legato: 0.8, to: 3 });
    power(c, 'gl', { rhythm: 'p.p.p.p.p.p.p.p.', vel: 86, to: 3 });
    power(c, 'gr', { rhythm: 'P---------------', vel: 80, to: 3 });
    arp(c, 'cg', { pat: '0 3 4 5 3 4 5 4 0 3 4 5 3 4 5 4', lo: 60, hi: 79, vel: 56, ring: S * 2 });
    keys(c, 'str', { lo: 55, hi: 76, vel: 56, legato: 1 });
    keys(c, 'pad', { lo: 55, hi: 76, vel: 46 });
    line(c, 'lead', R, M.pre, { vel: 94, legato: 0.95, echo: 0.6 });
  };
  section(X, half, preBand);
  section(X, L, c => chorusBand(c, { fill: 'toms' }));
  // interlude: the chorus tail as a guitar hook
  section(X, half, c => {
    drums(c, G.chorus, { crash: true, fill: 'roll4' });
    bass(c, 'bs', { rhythm: 'R-R-R-R-R-R-R-RA', vel: 90, push: true });
    power(c, 'gl', { rhythm: 'P-------P-----P-', vel: 88 });
    arp(c, 'cg', { pat: cleanArp, lo: 60, hi: 79, vel: 58, ring: S * 3 });
    line(c, 'lead', R, M.chorus.slice(4, 8), { vel: 104, legato: 0.95, echo: 0.9, oct: 1 });
  });
  section(X, L, c => {
    drums(c, G.verse2, { crash: false, mini: true });
    bass(c, 'bs', { rhythm: 'R-----R-R---R---', vel: 86 });
    arp(c, 'cg', { pat: cleanArp, lo: 60, hi: 79, vel: 60, ring: S * 3 });
    power(c, 'gr', { rhythm: 'p.p.p.p.p.p.p.p.', vel: 76, from: 4 });
    keys(c, 'pno', { rhythm: '....x-------x---', lo: 60, hi: 79, vel: 50 });
    keys(c, 'pad', { lo: 55, hi: 76, vel: 42 });
    line(c, 'lead', R, M.verse, { vel: 88, legato: 0.9, echo: 0.7 });
  });
  section(X, half, preBand);
  section(X, L, c => chorusBand(c, { up: 4 }));
  // bridge: the band drops out, piano and strings carry it, then it builds
  section(X, ['Am', 'Em/G', 'F', 'C/E', 'Dm', 'Em Am', 'F', 'Gsus4 G'], c => {
    arp(c, 'pno', { pat: '0 4 5 6 5 4 0 4', lo: 60, hi: 76, vel: 62, ring: S * 4 });
    guide(c, 'str', { lo: 62, hi: 76, vel: 64, swell: 24 });
    keys(c, 'pad', { lo: 55, hi: 76, vel: 46 });
    bass(c, 'bs', { rhythm: 'R---------------', vel: 82, from: 4 });
    drums(c, G.half, { from: 4, to: 7 });
    drums(c, { lanes: {} }, { from: 7, fill: 'build' });
    power(c, 'gl', { rhythm: 'P---------------', vel: 80, from: 6, to: 7 });
    line(c, 'lead', R, M.bridge, { vel: 90, legato: 0.95, echo: 0.8 });
  });
  // 落ちサビ: the chorus over piano alone, then everyone comes back
  section(X, half.slice(0, 2).concat(['Dm', 'G']), c => {
    keys(c, 'pno', { rhythm: 'x-------x-------', lo: 57, hi: 76, vel: 58, lh: 'oct', lhLo: 33 });
    keys(c, 'pad', { lo: 55, hi: 76, vel: 38 });
    line(c, 'lead', R, M.chorus.slice(4, 7).concat(['12 - - - - - - - . . . . . . 10 12']), { vel: 86, legato: 0.95, echo: 0.6 });
    drums(c, { lanes: {} }, { from: 3, fill: 'roll' });
  });
  section(X, L.concat(['F G/F', 'Em Am', 'Dm G']), c => {
    chorusBand(c, { up: 8, fill: 'roll4' });
    line(c, 'lead', R, [null, null, null, null, null, null, null, null, '13 - - - 12 - 13 - 14 - - - . . 13 14', '- - - - 12 - 10 - 13 - - - 12 - 10 -', '11 - 12 - 13 - - - 14 - - - 12 - 14 -'], { vel: 110, legato: 0.95, echo: 0.8 });
  });
  section(X, ['Cadd9'], c => {
    line(c, 'lead', R, ['15 - - - - - - - - - - - - - - -'], { vel: 112, legato: 1, echo: 0.8 });
    ending(c, [['dr'], ['bs', 31, 42, 104], ['gl', 40, 64, 100], ['gr', 40, 64, 96], ['pno', 55, 79, 86], ['str', 55, 79, 80], ['cg', 60, 79, 70], ['pad', 55, 76, 50]]);
  });
  const s = finish(X);
  setTempoAt(s, s.bars - 2, 80);
  return s;
}

// =====================================================================
// 3. Japanese piano ballad (E, 74 BPM) on the loop F – F/G – Em – Am – Dm – C/E – F – G
// =====================================================================
function pianoBallad() {
  const X = makeSong({
    name: '데모 3 · 일본풍 피아노 발라드', bpm: 74, key: 4, tracks: {
      dr: { name: '드럼', drum: true, volume: 82 },
      mel: { name: '피아노 멜로디', program: 0, volume: 104, pan: 70, rev: 60 },
      pno: { name: '피아노 반주', program: 0, volume: 88, pan: 58, rev: 60 },
      bs: { name: '베이스', program: 33, volume: 84, rev: 20 },
      vn: { name: '바이올린', program: 48, volume: 70, pan: 40, rev: 85 },
      vc: { name: '첼로', program: 42, volume: 72, pan: 88, rev: 80 },
      pad: { name: '패드', program: 89, volume: 46, rev: 85 },
      glk: { name: '글로켄', program: 9, volume: 50, pan: 96, rev: 80 },
    },
  });
  const R = 60;
  const L = ['F', 'F/G', 'Em', 'Am', 'Dm', 'C/E', 'F', 'G'];
  const M = {
    hook: ['13 - 12 10 12 - - - 12 - 10 9 10 - - -', '12 - 10 9 10 - - - 13 - 12 10 12 - - -', '13 - 12 11 12 - - - 15 - 14 12 12 - - -', '15 - 13 12 13 - - - 12 - - - - - - -'],
    verse: ['. . . . 3 . 5 . 6 - - 5 6 - - -', '5 - - - 3 - 2 - . . . . . . . .', '. . . . 3 . 5 . 7 - - 5 7 - - -', '6 - - - 5 - 3 - . . . . . . . .',
      '. . . . 4 . 6 . 8 - - 6 8 - - -', '8 - - - 6 - 5 - . . . . . . . .', '. . . . 6 . 8 . 9 - - 8 9 - - -', '9 - - - 7 - 5 - . . . . . . . .'],
    pre: ['. . 6 - 6 - 5 - 6 - - - 8 - - -', '. . 7 - 7 - 6 - 7 - - - 10 - - -', '. . 8 - 8 - 7 - 8 - - - 12 - - -', '11 - - - 10 - - - 9 - - - . . 9 10'],
    chorus: ['13 - - - 12 - 10 - 12 - - 13 - - - -', '12 - - - 10 - 9 - . . . . . . 9 10', '12 - - - 10 - 9 - 10 - - 12 - - - -', '13 - - - 12 - 10 - . . . . . . 10 12',
      '13 - - - 12 - 11 - 12 - - 13 - - - -', '15 - - - 14 - 12 - . . . . . . 12 13', '15 - - - 13 - 15 - 17 - - - 16 - 15 -', '16 - - - - - - - 14 - - - . . . .'],
  };
  const lhPedal = '0 1 2 3 4 3 2 1';
  const bal = { lanes: { k: '8.......6.......', rim: '....5.......5...', sh: '3.2.3.2.3.2.3.2.' }, lay: { rim: 10 } };
  const balCh = { lanes: { k: '8.....5.7.......', s: '....7.......7...', h: '4.3.4.3.4.3.4.3.' }, lay: { s: 12 } };
  const lh = (c, o = {}) => arp(c, 'pno', { pat: o.pat || lhPedal, lo: 48, hi: 64, bassLo: 33, vel: o.vel ?? 62, ring: S * 6, ...o });
  section(X, ['F F/G', 'Em Am', 'Dm C/E', 'F G'], c => {
    line(c, 'mel', R, M.hook, { vel: 84, legato: 1 });
    lh(c, { vel: 56, pat: '0 2 3 4 0 2 3 4' });
  });
  section(X, L, c => {
    line(c, 'mel', R, M.verse, { vel: 80, legato: 1 });
    lh(c, { vel: 58 });
  });
  section(X, ['Dm', 'C/E', 'F', 'G'], c => {
    line(c, 'mel', R, M.pre, { vel: 86, legato: 1 });
    lh(c, { vel: 60 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 62, swell: 18 });
    keys(c, 'pad', { lo: 60, hi: 76, vel: 38 });
  });
  section(X, L, c => {
    line(c, 'mel', R, M.chorus, { vel: 94, legato: 1 });
    lh(c, { vel: 64, pat: '0 1 2 3 4 3 2 3' });
    keys(c, 'pno', { rhythm: '....x-------x---', lo: 60, hi: 74, vel: 44, layer: 'rh' });
    bass(c, 'bs', { rhythm: 'R---------------', vel: 76, lo: 28 });
    guide(c, 'vn', { lo: 60, hi: 72, vel: 60, every: BAR / 2 });
    keys(c, 'pad', { lo: 60, hi: 76, vel: 44 });
  });
  section(X, ['F F/G', 'Em Am', 'Dm C/E', 'F G'], c => {
    line(c, 'mel', R, M.hook, { vel: 88, legato: 1 });
    line(c, 'glk', R, M.hook, { vel: 60, oct: 1, legato: 0.6 });
    lh(c, { vel: 60, pat: '0 2 3 4 0 2 3 4' });
    keys(c, 'pad', { lo: 60, hi: 76, vel: 40 });
  });
  section(X, L, c => {
    line(c, 'mel', R, M.verse, { vel: 84, legato: 1 });
    lh(c, { vel: 60 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 56 });
    drums(c, bal, { from: 4, mini: true });
    bass(c, 'bs', { rhythm: 'R-----------R---', vel: 72, lo: 28, from: 4 });
  });
  section(X, ['Dm', 'C/E', 'F', 'G'], c => {
    line(c, 'mel', R, M.pre, { vel: 90, legato: 1 });
    lh(c, { vel: 62 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 66, swell: 18 });
    keys(c, 'vn', { lo: 60, hi: 79, vel: 52, legato: 1 });
    drums(c, bal, { to: 3 });
    drums(c, { lanes: {} }, { from: 3, fill: 'roll' });
    bass(c, 'bs', { rhythm: 'R-------R-------', vel: 76, lo: 28 });
  });
  const fullChorus = (c, up, tag) => {
    line(c, 'mel', R, M.chorus, { vel: 98 + up, legato: 1 });
    lh(c, { vel: 66 + up, pat: '0 1 2 3 4 3 2 3' });
    keys(c, 'pno', { rhythm: 'x-------x---x---', lo: 60, hi: 76, vel: 46 + up, layer: 'rh' });
    bass(c, 'bs', { rhythm: 'R-----R-----R-A-', vel: 82 + up, lo: 28 });
    drums(c, balCh, { crash: true, mini: true, vel: up, fill: tag ? 'roll4' : 'stop' });
    line(c, 'vn', R - 12, ['10 - - - - - - - 8 - - - - - - -', '9 - - - - - - - 7 - - - - - - -', '7 - - - - - - - 5 - - - - - - -', '8 - - - - - - - 10 - - - - - - -',
      '9 - - - - - - - 11 - - - - - - -', '10 - - - - - - - 8 - - - - - - -', '8 - - - 10 - - - 12 - - - 13 - - -', '12 - - - - - - - 11 - - - - - - -'], { vel: 66 + up, legato: 1.02 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 66 + up });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 46 + up });
    line(c, 'glk', R, [null, null, null, null, null, null, '. . . . . . . . . . . . 17 - - -', '. . . . . . . . 18 - - - . . . .'], { vel: 54, legato: 0.6 });
  };
  section(X, L, c => fullChorus(c, 0));
  // 落ちサビ: piano alone, softer
  section(X, L, c => {
    line(c, 'mel', R, M.chorus.slice(0, 7).concat(['16 - - - - - - - 14 - - - . . 9 10']), { vel: 82, legato: 1 });
    lh(c, { vel: 54, pat: '0 . 2 . 4 . 2 .' });
    keys(c, 'pad', { lo: 60, hi: 76, vel: 34, from: 4 });
    drums(c, { lanes: {} }, { from: 7, fill: 'roll', vel: -16 });
  });
  section(X, L.concat(['F G']), c => {
    fullChorus(c, 6, true);
    line(c, 'mel', R, [null, null, null, null, null, null, null, null, '15 - - - 13 - 12 - 14 - - - 12 - - -'], { vel: 100, legato: 1 });
  });
  section(X, ['Cadd9'], c => {
    line(c, 'mel', R, ['15 - - - - - - - - - - - - - - -'], { vel: 100, legato: 1 });
    ending(c, [['dr'], ['bs', 28, 39, 90], ['vn', 60, 79, 70], ['vc', 43, 55, 76], ['pad', 60, 79, 50], ['pno', 48, 72, 70]]);
  });
  section(X, ['F', 'F/G', 'Em Am', 'Dm G', 'Cadd9'], c => {
    line(c, 'mel', R, M.hook.slice(0, 2).concat(['13 - 12 11 12 - - - 14 - 12 11 12 - - -', '15 - - - - - - - - - - - - - - -']), { vel: 84, legato: 1, bar: 0 });
    lh(c, { vel: 54, to: 4 });
    keys(c, 'pad', { lo: 60, hi: 76, vel: 38 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 50, to: 4 });
    ending(c, [['pno', 36, 72, 64, BAR], ['vc', 36, 48, 60, BAR], ['pad', 60, 79, 44]]);
  });
  const s = finish(X);
  // a little time to breathe at the end
  setTempoAt(s, s.bars - 3, 66);
  // the last two notes of the 落ちサビ melody end the piano-only part; drop the extra glock taps
  return s;
}

// =====================================================================
// 4. K-POP mid-tempo ballad (B♭, 80 BPM, last chorus a semitone up) on the loop C – G/B – Am – Em/G – F – C/E – Dm – G
// =====================================================================
function kBallad() {
  const X = makeSong({
    name: '데모 4 · K-POP 미디엄 발라드', bpm: 80, key: -2, tracks: {
      dr: { name: '드럼', drum: true, volume: 98 },
      gt: { name: '나일론 기타 (보컬 자리)', program: 24, volume: 92, pan: 60, rev: 55 },
      vn: { name: '스트링 멜로디', program: 48, volume: 84, pan: 56, rev: 80 },
      ep: { name: '로즈 피아노', program: 4, volume: 76, pan: 44, rev: 45, cho: 50 },
      pno: { name: '피아노', program: 0, volume: 80, pan: 72, rev: 55 },
      bs: { name: '베이스', program: 33, volume: 94, rev: 8 },
      vc: { name: '첼로', program: 42, volume: 70, pan: 90, rev: 75 },
      hp: { name: '하프', program: 46, volume: 64, pan: 30, rev: 70 },
      pad: { name: '패드', program: 89, volume: 50, rev: 85 },
    },
  });
  const R = 60;
  const L = ['C', 'G/B', 'Am', 'Em/G', 'F', 'C/E', 'Dm', 'G'];
  const tail = ['F', 'C/E', 'Dm', 'G'];
  const G = {
    verse: { lay: { rim: 10 }, lanes: { k: '8......5..6.....', rim: '....6.......6...', h: '4.2.4.2.4.2.4.2.' } },
    chorus: { lay: { s: 10 }, lanes: { k: '9.....5.8.......', s: '....9.......9...', h: '5.3.5.3.5.3.5.3.', sh: '3.3.3.3.3.3.3.3.' } },
    half: { lay: { s: 12 }, lanes: { k: '9.........7.....', s: '........9.......', h: '4.3.4.3.4.3.4.3.' } },
  };
  const M = {
    verse: ['. . . . 3 . 3 2 3 - - 5 - - . .', '. . . . 2 . 2 1 2 - - 5 - - . .', '. . . . 3 . 3 2 3 - - 6 - - . .', '5 - - - . . . . . . . . 3 - 5 -',
      '6 - - - 6 . 6 5 6 - - 8 - - . .', '5 - - - . . 3 . 2 . 1 - - . . .', '. . . . 4 . 4 3 4 - - 6 - - . .', '5 - - - . . . . . . . . . . . .'],
    pre: ['. . 6 - 8 - - - 6 - - - 5 - - -', '. . 7 - 9 - - - 7 - - - 5 - - -', '. . 9 - 7 - 5 - 8 - - - 10 - - -', '11 - - - 9 - - - 7 - - - . . 8 9'],
    chorus: ['10 - - - 9 - 10 - 12 - - 10 - - 9 -', '9 - - - 7 - - - . . . . . . 10 12', '- - - - 12 - 13 - 12 - - 10 - - 8 -', '7 - - - . . . . . . . . . . 8 9',
      '10 - - - 9 - 10 - 13 - - 12 - - 10 -', '10 - - - 8 - - - . . . . . . 8 9', '11 - - - 10 - 11 - 13 - - 12 - - 11 -', '9 - - - - - - - . . . . . . . .'],
    hook: ['13 - 12 10 - 12 13 15 - - - - . . . .', '12 - - 10 - - . . . . . . . . . .', '11 - 10 9 - 10 11 13 - - - - . . . .', '12 - - - . . . . . . . . . . . .'],
    bridge: ['. . . . 6 - - 5 6 - - 8 - - - -', '7 - - - 5 - - - . . . . . . . .', '. . . . 6 - - 5 6 - - 10 - - - -', '8 - - - . . . . . . . . . . . .',
      '. . . . 9 - - 8 9 - - 11 - - - -', '12 - - - 10 - - - 9 - - - 7 - - -', '13 - - - 12 - 13 - 15 - - - 13 - - -', '12 - - - 11 - - - . . . . . . . .'],
  };
  section(X, tail, c => {
    keys(c, 'ep', { rhythm: 'x-----x---x-----', lo: 55, hi: 74, vel: 60 });
    arp(c, 'hp', { pat: '. . 4 5 . 6 5 4 . . 4 5 . 6 5 . ', lo: 64, hi: 84, vel: 50, ring: S * 3 });
    line(c, 'gt', R, M.hook, { vel: 80, legato: 1 });
    keys(c, 'pad', { lo: 60, hi: 76, vel: 36, from: 2 });
  });
  section(X, L, c => {
    keys(c, 'ep', { rhythm: 'x-----x---x-----', lo: 55, hi: 74, vel: 58, push: false });
    bass(c, 'bs', { rhythm: 'R---------R-----', vel: 78, from: 4 });
    drums(c, G.verse, { from: 4, mini: true });
    line(c, 'gt', R, M.verse, { vel: 86, legato: 0.95 });
  });
  const preBand = c => {
    keys(c, 'ep', { rhythm: 'x-x-x-x-x-x-x-x-', lo: 55, hi: 74, vel: 54 });
    bass(c, 'bs', { rhythm: 'R-----R-R-------', vel: 82, to: 3 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 62, swell: 20 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 44 });
    drums(c, G.verse, { to: 3 });
    drums(c, { lanes: {} }, { from: 3, fill: 'roll' });
    line(c, 'gt', R, M.pre, { vel: 90, legato: 0.95 });
  };
  section(X, ['F', 'G/F', 'Em Am', 'Dm G'], preBand);
  const chorusBand = (c, up, fill) => {
    drums(c, G.chorus, { crash: true, mini: true, vel: up, fill });
    bass(c, 'bs', { rhythm: 'R-----R---R---A-', vel: 88 + up, push: true });
    keys(c, 'pno', { rhythm: 'x.x.x.x.x.x.x.x.', lo: 60, hi: 79, vel: 50 + up, lh: 'oct', lhLo: 36, max: S * 1.8, push: true });
    arp(c, 'hp', { pat: '0 2 3 4 5 4 3 2', lo: 64, hi: 84, vel: 44, ring: S * 2 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 66 + up });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 48 + up });
    line(c, 'vn', R, M.chorus, { vel: 96 + up, legato: 1.02 });
    line(c, 'vn', R, M.chorus, { vel: 76 + up, legato: 1.02, oct: -1 });
    line(c, 'gt', R, M.chorus, { vel: 70 + up, legato: 0.9 });
  };
  section(X, L, c => chorusBand(c, 0));
  section(X, tail, c => {
    drums(c, G.chorus, { crash: true, fill: 'roll4', vel: -6 });
    bass(c, 'bs', { rhythm: 'R-----R---R---A-', vel: 84 });
    keys(c, 'ep', { rhythm: 'x-----x---x-----', lo: 55, hi: 74, vel: 58 });
    line(c, 'pno', R, M.hook, { vel: 84, oct: 1, legato: 0.9 });
    arp(c, 'hp', { pat: '0 2 3 4 5 4 3 2', lo: 64, hi: 84, vel: 46, ring: S * 2 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 44 });
  });
  section(X, L, c => {
    keys(c, 'ep', { rhythm: 'x-----x---x---x-', lo: 55, hi: 74, vel: 58, push: true });
    bass(c, 'bs', { rhythm: 'R-----R---R-----', vel: 82 });
    drums(c, G.verse, { mini: true });
    arp(c, 'hp', { pat: '. . 4 5 . 6 5 4 . . 4 5 . 6 5 . ', lo: 64, hi: 84, vel: 42, ring: S * 3, from: 4 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 54, from: 4 });
    line(c, 'gt', R, M.verse, { vel: 88, legato: 0.95 });
  });
  section(X, ['F', 'G/F', 'Em Am', 'Dm G'], preBand);
  section(X, L, c => chorusBand(c, 4, 'stop'));
  // bridge: half time, strings swell, a triplet kime, then up a semitone
  section(X, ['Am', 'Em/G', 'F', 'C/E', 'Dm', 'Em', 'F', 'Gsus4 Ab7'], c => {
    keys(c, 'pno', { rhythm: 'x-------x-------', lo: 57, hi: 76, vel: 56, lh: 'root', lhLo: 33, to: 7 });
    guide(c, 'vn', { lo: 64, hi: 79, vel: 60, swell: 30, to: 7 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 60, swell: 20, to: 7 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 48, to: 7 });
    drums(c, G.half, { from: 4, to: 7 });
    bass(c, 'bs', { rhythm: 'R---------------', vel: 82, from: 2, to: 7 });
    line(c, 'gt', R, M.bridge, { vel: 92, legato: 0.95 });
    drums(c, { lanes: { k: '9...............', s: '........' } }, { from: 7, crash: false });
    triplet(c, 7, [['dr', 'drum'], ['bs', 'bass'], ['pno', 'keys'], ['vn', 'keys']]);
  });
  section(X, L, c => chorusBand(c, 8), { shift: 1 });
  section(X, tail.concat(['Cadd9']), c => {
    keys(c, 'ep', { rhythm: 'x-----x---x-----', lo: 55, hi: 74, vel: 56, to: 4 });
    line(c, 'pno', R, M.hook.concat(['15 - - - - - - - - - - - - - - -']), { vel: 80, oct: 0, legato: 0.95 });
    arp(c, 'hp', { pat: '. . 4 5 . 6 5 4 . . 4 5 . 6 5 . ', lo: 64, hi: 84, vel: 44, ring: S * 3, to: 4 });
    guide(c, 'vc', { lo: 43, hi: 55, vel: 54, to: 4 });
    keys(c, 'pad', { lo: 60, hi: 79, vel: 42 });
    ending(c, [['ep', 55, 76, 66], ['vc', 36, 48, 62], ['hp', 64, 88, 60, BAR], ['bs', 28, 39, 76]]);
  }, { shift: 1 });
  const s = finish(X);
  setTempoAt(s, s.bars - 2, 70);
  return s;
}

export const DEMOS = [
  { id: 'idol', name: '데모 1 · 일본 아이돌 팝 (크리스마스)', desc: '썰매방울·첼레스타 오르골 인트로, 四つ打ち 후렴, 콜앤리스폰스 훅, 반음 전조 · 164 BPM', make: idolPop },
  { id: 'rock', name: '데모 2 · J-POP 록 발라드', desc: '딜레이 클린 기타, 리드 기타 멜로디, 落ちサビ 뒤 터지는 마지막 후렴 · 88 BPM', make: rockBallad },
  { id: 'piano', name: '데모 3 · 일본풍 피아노 발라드', desc: '페달 아르페지오 왼손 + 오른손 멜로디, 첼로·바이올린 대선율 · 74 BPM', make: pianoBallad },
  { id: 'strings', name: '데모 4 · K-POP 미디엄 발라드', desc: '로즈 피아노, 나일론 기타 → 스트링 멜로디, 반음 전조 · 80 BPM', make: kBallad },
];
export const demoSong = (id = 'idol') => (DEMOS.find(d => d.id === id) || DEMOS[0]).make();
