export const PPQ = 480;
export const DRUM_CH = 9;
const DEFAULT_PROGRAMS = [0, 33, 48, 25, 73, 4, 80, 89, 56, 0, 65, 11, 40, 24, 19, 52];

export function newSong() {
  return {
    name: '새 곡',
    bpm: 120,
    beats: 4,
    bars: 16,
    tracks: Array.from({ length: 16 }, (_, i) => ({
      name: i === DRUM_CH ? '드럼' : `트랙 ${i + 1}`,
      program: i === DRUM_CH ? 0 : DEFAULT_PROGRAMS[i],
      volume: 100,
      pan: 64,
      mute: false,
      solo: false,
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
