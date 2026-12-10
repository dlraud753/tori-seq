import { PPQ, DRUM_CH, MAX_TRACKS, newTrack, newSong, barTicks, setTempoAt } from './song.js';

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
  // a MIDI port has 16 channels: drum tracks use channel 10, the others share the remaining 15.
  // Every track is its own MTrk, with its settings in a text event so Tori Sequencer reads it back exactly.
  const MELODIC = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
  let mi = 0;
  song.tracks.forEach(tr => {
    const ch = tr.drum ? DRUM_CH : MELODIC[mi++ % MELODIC.length];
    const info = { drum: !!tr.drum, set: tr.set || null, bank: tr.bank || 0, rev: tr.rev ?? 40, cho: tr.cho ?? 0, mute: !!tr.mute, solo: !!tr.solo, program: tr.program, volume: tr.volume, pan: tr.pan };
    const ev = [
      { t: 0, order: 0, bytes: text(3, tr.name) },
      { t: 0, order: 0, bytes: text(1, 'tori:trk=' + JSON.stringify(info)) },
      ...(tr.set ? [{ t: 0, order: 0, bytes: text(1, 'tori:set=' + tr.set) }] : []),
      ...(!tr.drum && tr.bank ? [{ t: 0, order: 1, bytes: [0xb0 | ch, 0, tr.bank & 127] }] : []),
      { t: 0, order: 1, bytes: [0xc0 | ch, tr.program & 127] },
      { t: 0, order: 2, bytes: [0xb0 | ch, 7, tr.volume & 127] },
      { t: 0, order: 3, bytes: [0xb0 | ch, 10, tr.pan & 127] },
      { t: 0, order: 3, bytes: [0xb0 | ch, 91, (tr.rev ?? 40) & 127] },
      { t: 0, order: 3, bytes: [0xb0 | ch, 93, (tr.cho ?? 0) & 127] },
    ];
    const k = tr.drum ? 0 : (song.transpose || 0);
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
  let sigSet = false, maxTick = 0;
  const tempoEvents = [];
  // channel settings seen anywhere in the file (format 0 files and files that set programs in another track)
  const chInfo = Array.from({ length: 16 }, () => ({}));
  const out = [];   // tracks in file order: one per (MTrk, channel) with notes

  for (let ti = 0; ti < ntrks && p < d.byteLength - 8; ti++) {
    const id = str(4), len = d.getUint32(p + 4);
    p += 8;
    const end = Math.min(p + len, d.byteLength);
    if (id !== 'MTrk') { p = end; continue; }
    let tick = 0, status = 0, trackName = null, toriSet = null, toriTrk = null;
    const open = new Map(); // ch*128+note -> [start ticks...]
    const byCh = new Map(); // ch -> {notes, info}
    const part = ch => { if (!byCh.has(ch)) byCh.set(ch, { notes: [], info: {} }); return byCh.get(ch); };
    const setInfo = (ch, k, v) => { const pi = part(ch).info; if (!(k in pi)) pi[k] = v; if (!(k in chInfo[ch])) chInfo[ch][k] = v; };
    const readVlq = () => { let v = 0, b; do { b = d.getUint8(p++); v = (v << 7) | (b & 0x7f); } while (b & 0x80 && p < end); return v; };
    const textAt = ml => new TextDecoder().decode(new Uint8Array(d.buffer, d.byteOffset + p, ml));
    while (p < end) {
      tick += readVlq();
      let b = d.getUint8(p);
      if (b & 0x80) { status = b; p++; } else if (status < 0x80) break;
      const type = status & 0xf0, ch = status & 0x0f;
      if (status === 0xff) {
        const mt = d.getUint8(p++); const ml = readVlq();
        if (mt === 0x51 && ml === 3) tempoEvents.push({ t: Math.round(tick * scale), bpm: Math.round(60000000 / ((d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2))) });
        if (mt === 0x58 && !sigSet) { song.beats = Math.min(12, Math.max(1, d.getUint8(p))); sigSet = true; }
        if (mt === 0x01) {
          const txt = textAt(ml);
          const m = /^tori:set=([\w:.-]+)$/.exec(txt); if (m) toriSet = m[1];
          if (txt.startsWith('tori:trk=')) { try { toriTrk = JSON.parse(txt.slice(9)); } catch (e) {} }
        }
        if (mt === 0x03 && trackName === null) trackName = textAt(ml).trim();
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
        open.get(k).push({ t, v }); part(ch);
      } else if (type === 0x80 || (type === 0x90 && v === 0)) {
        const st = open.get(ch * 128 + a);
        if (st && st.length) { const s = st.shift(); part(ch).notes.push({ t: s.t, d: Math.max(1, t - s.t), n: a, v: s.v }); maxTick = Math.max(maxTick, t); }
      } else if (type === 0xc0) setInfo(ch, 'program', a);
      else if (type === 0xb0 && a === 7) setInfo(ch, 'volume', v);
      else if (type === 0xb0 && a === 10) setInfo(ch, 'pan', v);
      else if (type === 0xb0 && a === 0 && !('program' in part(ch).info)) setInfo(ch, 'bank', v);
      else if (type === 0xb0 && a === 91) setInfo(ch, 'rev', v);
      else if (type === 0xb0 && a === 93) setInfo(ch, 'cho', v);
    }
    // close hanging notes
    for (const [k, arr] of open) for (const s of arr) part(k >> 7).notes.push({ t: s.t, d: PPQ, n: k & 127, v: s.v });
    const parts = [...byCh.entries()].filter(([, x]) => x.notes.length);
    if (toriTrk && parts.length <= 1) {
      // written by Tori Sequencer: restore the track exactly (also empty ones)
      const x = parts[0] ? parts[0][1] : { notes: [] };
      out.push({ ch: parts[0] ? parts[0][0] : -1, notes: x.notes, info: { ...toriTrk }, name: trackName });
    } else {
      for (const [ch, x] of parts) out.push({ ch, notes: x.notes, info: x.info, name: trackName ? (parts.length > 1 ? `${trackName} ${ch + 1}` : trackName) : null, set: parts.length === 1 ? toriSet : null });
    }
    p = end;
  }
  song.tracks = out.slice(0, MAX_TRACKS).map((x, i) => {
    const drum = 'drum' in x.info ? !!x.info.drum : x.ch === DRUM_CH;
    const base = x.ch >= 0 ? chInfo[x.ch] : {};
    const pick = key => key in x.info ? x.info[key] : base[key];
    const t = newTrack({ drum, name: (x.name || (drum ? '드럼' : `트랙 ${i + 1}`)).slice(0, 24) });
    for (const key of ['program', 'volume', 'pan', 'bank', 'rev', 'cho']) { const v = pick(key); if (v !== undefined) t[key] = v; }
    if (drum) t.bank = 0;
    if (x.info.set !== undefined) t.set = x.info.set; else if (x.set) t.set = x.set;
    if (x.info.mute) t.mute = true;
    if (x.info.solo) t.solo = true;
    t.notes = x.notes.sort((a, b) => a.t - b.t || a.n - b.n);
    return t;
  });
  if (!song.tracks.length) song.tracks = newSong().tracks;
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
