// The built-in demo: an original, upbeat J-POP / anime-opening style arrangement in D that lifts
// to E♭ for the last chorus. Written for Tori Sequencer with its own pattern generators;
// the melody and arrangement are original (generic pop idioms only).
import { PPQ, newSong, newTrack, setTempoAt } from './song.js';
import { parseChord, generate } from './patterns.js';

const BAR = PPQ * 4, E8 = PPQ / 2;
const SCALE = [0, 2, 4, 5, 7, 9, 11];
// scale degree in D major (1 = D4, 8 = D5, 0 = C#4) -> MIDI note
const deg = (d, root) => root + 12 * Math.floor((d - 1) / 7) + SCALE[((d - 1) % 7 + 7) % 7];

// a bar of melody: 8 eighth-note slots, a number starts a note, '-' holds, '.' rests
function melody(lines, startBar, root, notes, vel = 100) {
  const from = notes.length;
  lines.forEach((line, i) => {
    const slots = line.trim().split(/\s+/), t0 = (startBar + i) * BAR;
    let cur = null;
    slots.forEach((x, k) => {
      if (x === '-') { if (cur) cur.d += E8; return; }
      cur = null;
      if (x === '.') return;
      cur = { t: t0 + k * E8, d: E8, n: deg(+x, root), v: vel + (k % 2 ? -10 : 4) };
      notes.push(cur);
    });
  });
  // a small gap between notes so the line is sung, not smeared
  notes.slice(from).forEach(n => { n.d = Math.max(60, n.d - 30); });
}

const bars = (...names) => names.map(b => b.split(' ').map(parseChord));
const up = (chords, k) => chords.map(bar => bar.map(c => ({ r: (c.r + k) % 12, q: c.q, b: c.b == null ? null : (c.b + k) % 12 })));

export function demoSong() {
  const s = newSong();
  s.name = 'Demo – J-POP 오프닝'; s.bpm = 182; s.beats = 4;
  s.tracks = [
    newTrack({ name: '드럼', drum: true, volume: 108 }),
    newTrack({ name: '피아노', program: 0, volume: 92 }),
    newTrack({ name: '베이스', program: 34, volume: 104, rev: 10 }),
    newTrack({ name: '일렉 기타', program: 30, volume: 84, pan: 44, rev: 30 }),
    newTrack({ name: '클린 기타', program: 27, volume: 72, pan: 88, rev: 50 }),
    newTrack({ name: '스트링', program: 48, volume: 80, rev: 70 }),
    newTrack({ name: '브라스', program: 61, volume: 78, rev: 50 }),
    newTrack({ name: '리드 멜로디', program: 81, volume: 100, rev: 45, cho: 30 }),
  ];
  const [DR, PI, BA, EG, CG, ST, BR, LD] = s.tracks;
  const put = (tr, patternId, chords, startBar, o = {}) => {
    tr.notes.push(...generate({ track: tr, patternId, chords, startBar, nBars: o.n || chords.length, beats: 4, vel: o.vel || 92, humanize: true, fills: o.fills ?? true, crash: o.crash ?? true, octave: o.oct || 0, _pattern: o.pat || null }));
  };

  // ---- chords ----
  const intro = bars('G', 'A', 'F#m', 'Bm');
  const verse = bars('D', 'A/C#', 'Bm', 'Bm/A', 'G', 'D/F#', 'Em7', 'A');
  const pre = bars('GM7', 'A', 'F#m Bm', 'Em7 A');
  const chorus1 = bars('GM7', 'A', 'F#m7', 'Bm', 'GM7', 'A', 'D', 'D Bb7');
  const chorus2 = up(bars('GM7', 'A', 'F#m7', 'Bm', 'GM7', 'A', 'D', 'D'), 1);
  const ending = up(bars('D', 'D'), 1);
  // sections: intro 0-3, verse 4-11, pre-chorus 12-15, chorus 16-23, last chorus (E♭) 24-31, ending 32-33
  s.bars = 34;

  // ---- drums ----
  put(DR, 'anisong', intro, 0);
  put(DR, 'jpop16', verse, 4, { crash: true });
  put(DR, 'jpopBand', pre.slice(0, 3), 12, { fills: false });
  put(DR, 'f-dance-build', pre.slice(3), 15);
  put(DR, 'anisong', chorus1, 16);
  put(DR, 'anisong', chorus2, 24, { vel: 98 });
  // ending: hits together with the band, then one long crash
  [0, 3, 6, 10, 12].forEach((st, i) => DR.notes.push({ t: 32 * BAR + st * PPQ / 4, d: 120, n: 36, v: 118 }, { t: 32 * BAR + st * PPQ / 4, d: 120, n: i % 2 ? 38 : 49, v: 112 }));
  [12, 13, 14, 15].forEach(st => DR.notes.push({ t: 32 * BAR + st * PPQ / 4, d: 100, n: 38, v: 80 + st * 2 }));
  DR.notes.push({ t: 33 * BAR, d: 240, n: 36, v: 124 }, { t: 33 * BAR, d: 240, n: 49, v: 124 }, { t: 33 * BAR, d: 240, n: 57, v: 116 });

  // ---- piano ----
  put(PI, 'animeOp', intro, 0);
  put(PI, 'jpopRiff', verse, 4, { vel: 80 });
  put(PI, 'jpopBuild', pre, 12, { vel: 84 });
  put(PI, 'animeOp', chorus1, 16, { vel: 88 });
  put(PI, 'animeOp', chorus2, 24, { vel: 92 });

  // ---- bass ----
  put(BA, 'bAnime', intro, 0);
  put(BA, 'bJpop', verse, 4);
  put(BA, 'b8', pre, 12);
  put(BA, 'bAnime', chorus1, 16);
  put(BA, 'bAnime', chorus2, 24, { vel: 96 });

  // ---- guitars ----
  put(EG, 'egAnime', intro, 0);
  put(EG, 'palm', verse.slice(4), 8, { vel: 78 });
  put(EG, 'egJump', pre, 12, { vel: 84 });
  put(EG, 'egAnime', chorus1, 16);
  put(EG, 'egAnime', chorus2, 24, { vel: 96 });
  put(CG, 'egArp16', verse, 4, { vel: 74 });
  put(CG, 'egArp16', chorus1, 16, { vel: 70 });
  put(CG, 'egArp16', chorus2, 24, { vel: 74 });

  // ---- strings and brass ----
  put(ST, 'strAnime', intro, 0, { vel: 84 });
  put(ST, 'pad', verse, 4, { vel: 62 });
  put(ST, 'strBuild', pre, 12, { vel: 80 });
  put(ST, 'pad', chorus1, 16, { vel: 84 });
  put(ST, 'strAnime', chorus2, 24, { vel: 88 });
  // brass: 3-3-2 stabs up high, no bass note
  const stabs = { layers: ['C-----C---C-----'], center: 67 };
  put(BR, null, intro, 0, { pat: stabs, vel: 92 });
  put(BR, null, chorus1.slice(4), 20, { pat: stabs, vel: 84 });
  put(BR, null, chorus2, 24, { pat: stabs, vel: 92 });

  // ending hits for the band
  const hit = { layers: ['C..C..C...C.C---'], center: 67 }, hold = { layers: ['C---------------'], center: 67, legato: 0.98 };
  for (const [tr, v] of [[PI, 100], [ST, 96], [BR, 100]]) { put(tr, null, ending.slice(0, 1), 32, { pat: hit, vel: v }); put(tr, null, ending.slice(1), 33, { pat: hold, vel: v }); }
  put(EG, null, ending.slice(0, 1), 32, { pat: { layers: ['P..P..P...P.P---'] }, vel: 100 });
  put(EG, null, ending.slice(1), 33, { pat: { layers: ['P---------------'] }, vel: 100 });
  put(BA, null, ending.slice(0, 1), 32, { pat: { bass: true, layers: ['R..R..R...R.R---'] }, vel: 104 });
  put(BA, null, ending.slice(1), 33, { pat: { bass: true, layers: ['R---------------'] }, vel: 104 });

  // ---- lead melody ----
  const hook = ['8 - 9 10 - 9 8 5', '6 - 7 8 - 7 6 5', '7 - 8 9 - 10 9 7', '10 - 9 8 6 - - .'];
  const verseMel = ['3 3 . 3 2 1 2 -', '2 . 1 0 1 - . .', '3 3 . 3 4 3 2 1', '2 - - - . . 5 5',
    '6 6 . 6 5 4 5 -', '3 - 2 3 - 5 . .', '4 4 3 2 - 1 2 3', '2 - - - . . . .'];
  const preMel = ['4 - 5 - 6 - 5 -', '5 - 6 - 7 - 8 -', '7 - 8 - 9 - 10 -', '9 - 8 - 9 - - .'];
  const chorusMel = ['10 - 9 8 - 9 - 10', '12 - 10 9 - 8 - 9', '10 - - 9 10 - 12 -', '13 - 12 10 - - . .',
    '11 - 10 9 - 10 - 11', '12 - 11 10 - 9 - 12', '10 - - - 9 - 8 -', '8 - - - . . . .'];
  melody(hook, 0, 62, LD.notes, 104);
  melody(verseMel, 4, 62, LD.notes, 94);
  melody(preMel, 12, 62, LD.notes, 98);
  melody(chorusMel, 16, 62, LD.notes, 106);
  melody(chorusMel.slice(0, 7).concat(['8 - - - - - - -']), 24, 63, LD.notes, 110);
  melody(['12 - 11 12 - 13 - 15', '15 - - - - - - -'], 32, 63, LD.notes, 112);

  // tempo: a little push into the last chorus, a broad last chord
  setTempoAt(s, 24, 186);
  setTempoAt(s, 33, 150);
  s.tracks.forEach(t => t.notes.forEach(n => { n.d = Math.min(n.d, s.bars * BAR - n.t); }));
  s.tracks.forEach(t => t.notes.sort((a, b) => a.t - b.t || a.n - b.n));
  return s;
}
