export const PPQ = 480;
export const DRUM_CH = 9;
const DEFAULT_PROGRAMS = [0, 33, 48, 25, 73, 4, 80, 89, 56, 0, 65, 11, 40, 24, 19, 52];

export function newSong() {
  return {
    name: '새 곡',
    bpm: 120,
    beats: 4,
    bars: 16,
    tempos: [],
    transpose: 0,
    tracks: Array.from({ length: 16 }, (_, i) => ({
      name: i === DRUM_CH ? '드럼' : `트랙 ${i + 1}`,
      program: i === DRUM_CH ? 0 : DEFAULT_PROGRAMS[i],
      volume: 100,
      pan: 64,
      mute: false,
      solo: false,
      set: null,      // sound set for this track (null = app default)
      bank: 0,        // sound variation (bank MSB); drums: kit = program
      rev: 40,        // reverb send
      cho: 0,         // chorus send
      notes: [],
    })),
  };
}

export const barTicks = song => PPQ * song.beats;
export const songEnd = song => song.bars * barTicks(song);

// compact form for storage: notes as [t,d,n,v]
export function pack(song) {
  return JSON.stringify({ ...song, v: 1, tracks: song.tracks.map(t => ({ ...t, notes: t.notes.map(n => [n.t, n.d, n.n, n.v]) })) });
}
export function unpack(str) {
  const s = JSON.parse(str);
  const base = newSong();
  const song = { ...base, ...s };
  song.tracks = base.tracks.map((bt, i) => {
    const t = (s.tracks || [])[i] || {};
    return { ...bt, ...t, notes: (t.notes || []).map(a => Array.isArray(a) ? { t: a[0], d: a[1], n: a[2], v: a[3] } : a) };
  });
  return song;
}
export const clone = song => unpack(pack(song));

// ---------- tempo map ----------
// song.tempos: [{bar, bpm}] sorted; from that bar on the tempo is bpm. Bar 0 uses song.bpm.
export function bpmAtBar(song, bar) {
  let b = song.bpm;
  for (const c of song.tempos || []) { if (c.bar <= bar) b = c.bpm; else break; }
  return b;
}
export function setTempoAt(song, bar, bpm) {
  const list = (song.tempos || []).filter(c => c.bar !== bar);
  if (bar > 0) list.push({ bar, bpm }); else song.bpm = bpm;
  list.sort((a, b) => a.bar - b.bar);
  // drop changes that don't change anything
  const out = []; let cur = song.bpm;
  for (const c of list) { if (c.bar > 0 && c.bpm !== cur) { out.push(c); cur = c.bpm; } }
  song.tempos = out;
}
// segments with cumulative seconds: [{t, spt, s}]
export function tempoMap(song) {
  const bt = barTicks(song);
  const segs = [{ t: 0, spt: 60 / (song.bpm * PPQ), s: 0 }];
  for (const c of song.tempos || []) {
    const t = c.bar * bt, last = segs[segs.length - 1];
    if (t <= last.t) { last.spt = 60 / (c.bpm * PPQ); continue; }
    segs.push({ t, spt: 60 / (c.bpm * PPQ), s: last.s + (t - last.t) * last.spt });
  }
  return segs;
}
export function secAt(map, t) {
  let i = map.length - 1; while (i > 0 && map[i].t > t) i--;
  return map[i].s + (t - map[i].t) * map[i].spt;
}
export function tickAtSec(map, s) {
  let i = map.length - 1; while (i > 0 && map[i].s > s) i--;
  return map[i].t + (s - map[i].s) / map[i].spt;
}
