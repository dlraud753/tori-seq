import { PPQ, newSong, barTicks, setTempoAt } from './song.js';

// ---------- export ----------
function vlq(n) {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
}
const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (type, s) => { const b = [...new TextEncoder().encode(s)]; return [0xff, type, ...vlq(b.length), ...b]; };

function chunk(id, data) { return [...id].map(c => c.charCodeAt(0)).concat(u32(data.length), data); }

function trackBytes(events) {
  // events: {t, order, bytes}
  events.sort((a, b) => a.t - b.t || a.order - b.order);
  const out = []; let last = 0;
  for (const e of events) { out.push(...vlq(e.t - last), ...e.bytes); last = e.t; }
  out.push(0, 0xff, 0x2f, 0);
  return out;
}

export function exportMidi(song) {
  const tracks = [];
  const tempoEv = (t, bpm) => { const us = Math.round(60000000 / bpm); return { t, order: 2, bytes: [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] }; };
  const bt = barTicks(song);
  tracks.push(trackBytes([
    { t: 0, order: 0, bytes: text(3, song.name || 'Song') },
    { t: 0, order: 1, bytes: [0xff, 0x58, 4, song.beats, 2, 24, 8] },
    tempoEv(0, song.bpm),
    ...(song.tempos || []).map(c => tempoEv(c.bar * bt, c.bpm)),
  ]));
  song.tracks.forEach((tr, ch) => {
    if (!tr.notes.length) return;
    const ev = [
      { t: 0, order: 0, bytes: text(3, tr.name) },
      ...(tr.set ? [{ t: 0, order: 0, bytes: text(1, 'tori:set=' + tr.set) }] : []),
      ...(ch !== 9 && tr.bank ? [{ t: 0, order: 1, bytes: [0xb0 | ch, 0, tr.bank & 127] }] : []),
      { t: 0, order: 1, bytes: [0xc0 | ch, tr.program & 127] },
      { t: 0, order: 3, bytes: [0xb0 | ch, 91, (tr.rev ?? 40) & 127] },
      { t: 0, order: 3, bytes: [0xb0 | ch, 93, (tr.cho ?? 0) & 127] },
      { t: 0, order: 2, bytes: [0xb0 | ch, 7, tr.volume & 127] },
      { t: 0, order: 3, bytes: [0xb0 | ch, 10, tr.pan & 127] },
    ];
    const k = ch === 9 ? 0 : (song.transpose || 0);
    for (const o of tr.notes) {
      const nn = Math.max(0, Math.min(127, o.n + k));
      ev.push({ t: o.t, order: 5, bytes: [0x90 | ch, nn, Math.max(1, o.v)] });
      ev.push({ t: o.t + o.d, order: 4, bytes: [0x80 | ch, nn, 0] });
    }
    tracks.push(trackBytes(ev));
  });
  const bytes = chunk('MThd', [0, 1, 0, tracks.length, PPQ >> 8, PPQ & 255]);
  for (const t of tracks) bytes.push(...chunk('MTrk', t));
  return new Uint8Array(bytes);
}

// ---------- import ----------
export function importMidi(buf, fileName = '') {
  const d = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer);
  let p = 0;
  const str = n => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(p + i)); return s; };
  if (str(4) !== 'MThd') throw new Error('MIDI 파일이 아닙니다 (Not a MIDI file)');
  const hlen = d.getUint32(4);
  const ntrks = d.getUint16(10);
  let division = d.getUint16(12);
  if (division & 0x8000) division = 480; // SMPTE timing: approximate
  p = 8 + hlen;
  const scale = PPQ / division;

  const song = newSong();
  song.name = fileName.replace(/\.(mid|midi)$/i, '') || '가져온 곡';
  const gotProgram = new Set(), gotVol = new Set(), gotPan = new Set();
  let sigSet = false, maxTick = 0;
  const tempoEvents = [];
  const notes = Array.from({ length: 16 }, () => []);

  for (let ti = 0; ti < ntrks && p < d.byteLength - 8; ti++) {
    const id = str(4), len = d.getUint32(p + 4);
    p += 8;
    const end = Math.min(p + len, d.byteLength);
    if (id !== 'MTrk') { p = end; continue; }
    let tick = 0, status = 0, trackName = null, toriSet = null; const chUsed = new Set();
    const open = new Map(); // ch*128+note -> [start ticks...]
    const readVlq = () => { let v = 0, b; do { b = d.getUint8(p++); v = (v << 7) | (b & 0x7f); } while (b & 0x80 && p < end); return v; };
    while (p < end) {
      tick += readVlq();
      let b = d.getUint8(p);
      if (b & 0x80) { status = b; p++; } else if (status < 0x80) break;
      const type = status & 0xf0, ch = status & 0x0f;
      if (status === 0xff) {
        const mt = d.getUint8(p++); const ml = readVlq();
        if (mt === 0x51 && ml === 3) tempoEvents.push({ t: Math.round(tick * scale), bpm: Math.round(60000000 / ((d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2))) });
        if (mt === 0x58 && !sigSet) { song.beats = Math.min(12, Math.max(1, d.getUint8(p))); sigSet = true; }
        if (mt === 0x01) { const m = /^tori:set=([\w:.-]+)$/.exec(new TextDecoder().decode(new Uint8Array(d.buffer, d.byteOffset + p, ml))); if (m) toriSet = m[1]; }
        if (mt === 0x03 && trackName === null) { trackName = new TextDecoder().decode(new Uint8Array(d.buffer, d.byteOffset + p, ml)).trim(); }
        p += ml; status = 0;
        continue;
      }
      if (status === 0xf0 || status === 0xf7) { const l = readVlq(); p += l; status = 0; continue; }
      const a = d.getUint8(p++);
      const two = type !== 0xc0 && type !== 0xd0;
      const v = two ? d.getUint8(p++) : 0;
      const t = Math.round(tick * scale);
      if (type === 0x90 && v > 0) {
        const k = ch * 128 + a; if (!open.has(k)) open.set(k, []);
        open.get(k).push({ t, v }); chUsed.add(ch);
      } else if (type === 0x80 || (type === 0x90 && v === 0)) {
        const st = open.get(ch * 128 + a);
        if (st && st.length) { const s = st.shift(); const dur = Math.max(1, t - s.t); notes[ch].push({ t: s.t, d: dur, n: a, v: s.v }); maxTick = Math.max(maxTick, t); }
      } else if (type === 0xc0 && !gotProgram.has(ch)) { song.tracks[ch].program = a; gotProgram.add(ch); }
      else if (type === 0xb0 && a === 7 && !gotVol.has(ch)) { song.tracks[ch].volume = v; gotVol.add(ch); }
      else if (type === 0xb0 && a === 10 && !gotPan.has(ch)) { song.tracks[ch].pan = v; gotPan.add(ch); }
      else if (type === 0xb0 && a === 0 && !gotProgram.has(ch) && ch !== 9) song.tracks[ch].bank = v;
      else if (type === 0xb0 && a === 91 && !gotVol.has(100 + ch)) { song.tracks[ch].rev = v; gotVol.add(100 + ch); }
      else if (type === 0xb0 && a === 93 && !gotVol.has(200 + ch)) { song.tracks[ch].cho = v; gotVol.add(200 + ch); }
    }
    // close hanging notes
    for (const [k, arr] of open) for (const s of arr) { notes[k >> 7].push({ t: s.t, d: PPQ, n: k & 127, v: s.v }); }
    if (chUsed.size === 1) {
      const ch = [...chUsed][0];
      if (trackName) song.tracks[ch].name = trackName.slice(0, 24);
      if (toriSet) song.tracks[ch].set = toriSet;
    }
    p = end;
  }
  notes.forEach((arr, ch) => { arr.sort((a, b) => a.t - b.t || a.n - b.n); song.tracks[ch].notes = arr; });
  song.bars = Math.max(16, Math.ceil(maxTick / barTicks(song)));
  // tempo: first one is the base tempo, later ones become per-bar changes (rounded to the nearest bar)
  tempoEvents.sort((a, b) => a.t - b.t);
  const bt = barTicks(song);
  tempoEvents.forEach((e, i) => {
    const bar = Math.round(e.t / bt);
    const bpm = Math.max(20, Math.min(300, e.bpm));
    if (i === 0 || bar === 0) song.bpm = bpm; else setTempoAt(song, bar, bpm);
  });
  return song;
}
