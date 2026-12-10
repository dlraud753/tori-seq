// Built-in demo songs. All three are original compositions written for Tori Sequencer:
// the melodies, chord choices and arrangements use only generic genre idioms.
// Each has intro, verse 1, pre-chorus, chorus, verse 2, pre-chorus, chorus, bridge, last chorus, outro.
import { PPQ, newSong, newTrack, setTempoAt } from './song.js';
import { parseChord, generate } from './patterns.js';

const BAR = PPQ * 4, E8 = PPQ / 2;
const SCALE = [0, 2, 4, 5, 7, 9, 11];
// scale degree (1 = key root at `root`, 8 = an octave up, 0 = leading tone below) -> MIDI note
const deg = (d, root) => root + 12 * Math.floor((d - 1) / 7) + SCALE[((d - 1) % 7 + 7) % 7];

// one bar of melody per line: 8 eighth-note slots; a number starts a note, '-' holds, '.' rests
function melody(lines, startBar, root, notes, vel) {
  const from = notes.length;
  lines.forEach((line, i) => {
    const t0 = (startBar + i) * BAR;
    let cur = null;
    line.trim().split(/\s+/).forEach((x, k) => {
      if (x === '-') { if (cur) cur.d += E8; return; }
      cur = null;
      if (x === '.') return;
      cur = { t: t0 + k * E8, d: E8, n: deg(+x, root), v: vel + (k % 2 ? -8 : 4) };
      notes.push(cur);
    });
  });
  notes.slice(from).forEach(n => { n.d = Math.max(60, n.d - 24); });   // sung, not smeared
}
const chordsOf = list => list.map(b => b.split(' ').map(parseChord));
const shift = (chords, k) => chords.map(bar => bar.map(c => ({ r: (c.r + k) % 12, q: c.q, b: c.b == null ? null : (c.b + k) % 12 })));

// spec: { name, bpm, root, lead, tracks, sections: [{ bars, mel, parts: {track: pattern | [pattern, opts]}, shift, tempo, melVel, fill }] }
// opts: vel, fills, crash, oct, from / to (only those bars of the section)
function build(spec) {
  const s = newSong();
  s.name = spec.name; s.bpm = spec.bpm; s.beats = 4; s.tempos = [];
  s.tracks = spec.tracks.map(o => newTrack(o));
  let at = 0;
  for (const sec of spec.sections) {
    const k = sec.shift || 0, ch = shift(chordsOf(sec.bars), k), n = ch.length;
    if (sec.tempo) setTempoAt(s, at, sec.tempo);
    for (const [ti, v] of Object.entries(sec.parts || {})) {
      const [pid, o = {}] = Array.isArray(v) ? v : [v];
      const tr = s.tracks[ti], a = o.from ?? 0, z = o.to ?? n;
      tr.notes.push(...generate({
        track: tr, patternId: typeof pid === 'string' ? pid : null, _pattern: typeof pid === 'string' ? null : pid,
        chords: ch.slice(a, z), startBar: at + a, nBars: z - a, beats: 4,
        vel: o.vel || 88, humanize: true, fills: o.fills ?? true, crash: o.crash ?? true, octave: o.oct || 0,
      }));
    }
    // a one-bar drum fill on the section's last bar
    if (sec.fill) { const tr = s.tracks[0]; tr.notes.push(...generate({ track: tr, patternId: sec.fill, chords: [], startBar: at + n - 1, nBars: 1, beats: 4, vel: 90 })); }
    if (sec.mel) melody(sec.mel, at, spec.root + k, s.tracks[spec.lead].notes, sec.melVel || 96);
    at += n;
  }
  s.bars = at;
  if (spec.endTempo) setTempoAt(s, at - spec.endTempo[0], spec.endTempo[1]);
  return s;
}
function finish(s) {
  s.tracks.forEach(t => t.notes.forEach(n => { n.d = Math.min(n.d, s.bars * BAR - n.t); }));
  s.tracks.forEach(t => t.notes.sort((a, b) => a.t - b.t || a.n - b.n));
  return s;
}
const holdBass = { bass: true, layers: ['R---------------'], legato: 0.98 };

// ---------- 1. piano-driven J-POP pop rock (E♭, lifts to E for the last chorus) ----------
function popRock() {
  const DR = 0, PI = 1, BA = 2, EG = 3, ST = 4, LD = 5;
  const intro = ['AbM7', 'Bb', 'Gm7', 'Cm7'];
  const verse = ['Eb', 'Bb/D', 'Cm7', 'Gm/Bb', 'AbM7', 'Eb/G', 'Fm7', 'Bb7sus4 Bb'];
  const pre = ['AbM7 Bb', 'Gm7 C7', 'Fm7 Gm7', 'AbM7 Bb'];
  const chorus = ['AbM7', 'Bb', 'Gm7', 'Cm7', 'Fm7', 'Bb', 'Eb', 'Eb'];
  const bridge = ['Cm', 'Gm7', 'AbM7', 'Bb', 'Cm', 'Gm7', 'Fm7', 'Bb7sus4 Bb'];
  const outro = ['AbM7', 'Bb', 'Eb', 'Eb'];
  const M = {
    intro: ['5 6 8 - 7 8 9 -', '9 - 8 7 - 6 5 -', '3 5 7 - 6 7 8 -', '8 - - 7 6 - 5 .'],
    verse: ['. 3 3 2 3 - 5 -', '5 - 4 3 2 - . .', '. 3 3 2 3 - 5 6', '5 - - - . . . .', '. 6 6 5 6 - 8 -', '7 - 6 5 3 - . 3', '4 - 3 2 4 - 3 2', '2 - - - . . . .'],
    pre: ['. 3 4 5 - 6 5 4', '5 - 4 3 - 2 3 5', '6 - 5 4 - 5 6 7', '8 - - - 7 - - .'],
    chorus: ['8 - 8 9 10 - 9 8', '9 - 8 9 - 10 - 7', '7 - 8 9 - 8 7 5', '8 - - - . . 5 6', '8 - 8 7 6 - 5 6', '7 - 6 5 - 6 - 7', '8 - - - 7 8 9 -', '8 - - - . . . .'],
    bridge: ['. 3 5 6 - 5 3 2', '5 - 3 2 - 3 5 -', '6 - 5 4 - 3 4 6', '5 - - - . . . .', '. 3 5 6 - 8 9 -', '9 - 8 7 - 8 9 -', '10 - 9 8 - 6 - 8', '9 - - - - - . .'],
    outro: ['5 6 8 - 7 8 9 -', '9 - 8 7 - 6 5 -', '8 - - - - - - -', '. . . . . . . .'],
  };
  const band = (drum, piano, bass, gtr, str, vel = 90) => ({ [DR]: [drum, { vel }], [PI]: [piano, { vel }], [BA]: [bass, { vel }], [EG]: [gtr, { vel: vel - 6 }], [ST]: [str, { vel: vel - 10 }] });
  const s = build({
    name: 'J-POP 피아노 팝록 데모', bpm: 150, root: 63, lead: LD,
    tracks: [
      { name: '드럼', drum: true, volume: 104 },
      { name: '피아노', program: 0, volume: 100 },
      { name: '베이스', program: 33, volume: 100, rev: 10 },
      { name: '기타', program: 29, volume: 78, pan: 40, rev: 30 },
      { name: '스트링', program: 48, volume: 78, rev: 70 },
      { name: '멜로디', program: 81, volume: 96, rev: 45, cho: 30 },
    ],
    sections: [
      { bars: intro, mel: M.intro, parts: band('jpopBand', 'jpopRiff', 'bJpop', 'power8', 'strAnime', 92), melVel: 100 },
      { bars: verse, mel: M.verse, parts: { [DR]: ['jpop16', { vel: 78 }], [PI]: ['jpopRiff', { vel: 82 }], [BA]: ['bJpop', { vel: 86 }], [EG]: ['palm', { vel: 70, from: 4 }] } },
      { bars: pre, mel: M.pre, fill: 'f-dance-build', parts: { [DR]: ['jpopBand', { vel: 84, fills: false, to: 3 }], [PI]: ['jpopBuild', { vel: 86 }], [BA]: ['b8', { vel: 88 }], [EG]: ['egJump', { vel: 78 }], [ST]: ['strBuild', { vel: 80 }] } },
      { bars: chorus, mel: M.chorus, parts: band('anisong', 'animeOp', 'bOctPulse', 'egAnime', 'pad', 96), melVel: 104 },
      { bars: verse, mel: M.verse, parts: { [DR]: ['jpopBand', { vel: 82 }], [PI]: ['jpopRiff', { vel: 84 }], [BA]: ['bJpop', { vel: 88 }], [EG]: ['palm', { vel: 74 }], [ST]: ['pad', { vel: 58 }] } },
      { bars: pre, mel: M.pre, fill: 'f-dance-build', parts: { [DR]: ['jpopBand', { vel: 86, fills: false, to: 3 }], [PI]: ['jpopBuild', { vel: 88 }], [BA]: ['b8', { vel: 90 }], [EG]: ['egJump', { vel: 80 }], [ST]: ['strBuild', { vel: 84 }] } },
      { bars: chorus, mel: M.chorus, parts: band('anisong', 'animeOp', 'bOctPulse', 'egAnime', 'strAnime', 98), melVel: 106 },
      { bars: bridge, mel: M.bridge, fill: 'f-rb-build', parts: { [DR]: ['half', { vel: 80, to: 7 }], [PI]: ['kbArp', { vel: 84 }], [BA]: ['bBalSync', { vel: 86 }], [ST]: ['strBuild', { vel: 86 }], [EG]: ['rbPower', { vel: 76, from: 4 }] } },
      { bars: chorus, mel: M.chorus, shift: 1, parts: band('anisong', 'animeOp', 'bAnime', 'egAnime', 'strAnime', 102), melVel: 110 },
      { bars: outro, mel: M.outro, shift: 1, parts: { [DR]: ['jpopBand', { vel: 92, to: 3 }], [PI]: ['jpopRiff', { vel: 90, to: 2 }], [BA]: ['bJpop', { vel: 90, to: 2 }], [EG]: ['power8', { vel: 86, to: 2 }], [ST]: ['strAnime', { vel: 84, to: 2 }] } },
    ],
    endTempo: [2, 132],
  });
  // last chord rings out with the whole band
  const end = shift(chordsOf(['Eb', 'Eb']), 1), at = s.bars - 2;
  for (const [ti, p, v] of [[PI, 'block1', 92], [ST, 'pad', 84], [EG, 'rbPower', 84], [BA, 'bRoot', 90]]) s.tracks[ti].notes.push(...generate({ track: s.tracks[ti], patternId: p, chords: end, startBar: at, nBars: 2, beats: 4, vel: v, humanize: false }));
  s.tracks[DR].notes.push({ t: at * BAR, d: 240, n: 49, v: 120 }, { t: at * BAR, d: 240, n: 36, v: 120 }, { t: (at + 1) * BAR, d: 240, n: 57, v: 110 });
  return finish(s);
}

// ---------- 2. warm J-POP ballad, anime film soundtrack feel (D) ----------
function warmBallad() {
  const DR = 0, PI = 1, AG = 2, BA = 3, ST = 4, GL = 5, LD = 6;
  const intro = ['D', 'GM7', 'Em7', 'A7sus4 A'];
  const verse = ['D', 'A/C#', 'Bm7', 'D/A', 'GM7', 'D/F#', 'Em7', 'A7sus4 A'];
  const pre = ['GM7', 'A', 'F#m7 Bm7', 'Em7 A'];
  const chorus = ['D', 'A/C#', 'Bm7', 'F#m/A', 'GM7', 'D/F#', 'Em7 A', 'D'];
  const bridge = ['Bm', 'F#m/A', 'GM7', 'D/F#', 'Em7', 'F#m7', 'GM7', 'Asus4 A'];
  const outro = ['GM7', 'A', 'D', 'D'];
  const M = {
    intro: ['8 - 7 8 - 5 - -', '6 - 5 6 - 3 - -', '4 - 3 4 5 - 6 -', '5 - - - . . . .'],
    verse: ['3 - 3 4 3 - 2 1', '2 - - - . . 1 2', '3 - 3 4 5 - 4 3', '3 - - - . . 3 4', '5 - 5 6 5 - 4 3', '3 - 2 1 - . 1 2', '4 - 3 2 - 1 2 3', '2 - - - . . . .'],
    pre: ['. 4 5 6 - 5 4 3', '. 5 6 7 - 6 5 4', '3 - 4 5 6 - 5 6', '7 - - - 6 - 5 .'],
    chorus: ['8 - 8 9 8 - 7 5', '7 - - 6 7 - 9 -', '8 - 8 9 10 - 9 8', '7 - - - . . 5 6', '6 - 6 8 6 - 5 4', '5 - 3 5 - 6 - 8', '9 - - 8 7 - 9 -', '8 - - - . . . .'],
    bridge: ['. 3 4 5 - 6 5 3', '3 - - 2 3 - 5 -', '6 - 5 4 - 5 6 8', '8 - - - 7 - 6 .', '. 4 5 6 - 8 6 5', '5 - - 3 5 - 7 -', '8 - 9 10 - 9 8 6', '9 - - - 8 - - -'],
    outro: ['8 - 7 8 - 5 - -', '6 - 5 6 - 3 - -', '1 - - - - - - -', '. . . . . . . .'],
  };
  const sparkle = { layers: ['....5...5...5...'], center: 76, ring: true };
  const s = build({
    name: 'J-POP 따뜻한 발라드 데모', bpm: 84, root: 62, lead: LD,
    tracks: [
      { name: '드럼', drum: true, volume: 84 },
      { name: '피아노', program: 0, volume: 100, rev: 60 },
      { name: '어쿠스틱 기타', program: 25, volume: 78, pan: 40, rev: 50 },
      { name: '베이스', program: 32, volume: 92, rev: 20 },
      { name: '스트링', program: 48, volume: 80, rev: 80 },
      { name: '글로켄슈필', program: 9, volume: 62, pan: 84, rev: 70 },
      { name: '멜로디 (플루트)', program: 73, volume: 100, rev: 60 },
    ],
    sections: [
      { bars: intro, parts: { [PI]: ['kbArp', { vel: 78 }], [ST]: ['pad', { vel: 56 }] } },
      { bars: verse, mel: M.verse, melVel: 90, parts: { [PI]: ['kbArp', { vel: 80 }], [BA]: ['bRoot', { vel: 78, from: 4 }], [ST]: ['pad', { vel: 52, from: 4 }] } },
      { bars: pre, mel: M.pre, parts: { [PI]: ['bSync', { vel: 80 }], [AG]: ['agKballad', { vel: 74 }], [BA]: ['bBalSync', { vel: 82 }], [ST]: ['strBuild', { vel: 72 }], [DR]: ['ballad', { vel: 66, fills: false, crash: false }] } },
      { bars: chorus, mel: M.chorus, melVel: 100, parts: { [DR]: ['balladChorus', { vel: 78 }], [PI]: ['bLH', { vel: 86 }], [AG]: ['gBalStrum', { vel: 74 }], [BA]: ['bBallad', { vel: 88 }], [ST]: ['pad', { vel: 76 }] } },
      { bars: verse, mel: M.verse, melVel: 92, parts: { [DR]: ['ballad', { vel: 66 }], [PI]: ['kbArp', { vel: 80 }], [AG]: ['travis', { vel: 70 }], [BA]: ['bBalSync', { vel: 82 }], [ST]: ['pad', { vel: 58 }] } },
      { bars: pre, mel: M.pre, fill: 'f-ballad', parts: { [PI]: ['bSync', { vel: 82 }], [AG]: ['agKballad', { vel: 76 }], [BA]: ['bBalSync', { vel: 84 }], [ST]: ['strBuild', { vel: 76 }], [DR]: ['ballad', { vel: 70, fills: false, crash: false, to: 3 }] } },
      { bars: chorus, mel: M.chorus, melVel: 102, parts: { [DR]: ['balladChorus', { vel: 82 }], [PI]: ['bLH', { vel: 88 }], [AG]: ['gBalStrum', { vel: 78 }], [BA]: ['bBallad', { vel: 90 }], [ST]: ['pad', { vel: 80 }], [GL]: [sparkle, { vel: 70 }] } },
      { bars: bridge, mel: M.bridge, melVel: 98, parts: { [PI]: ['b16', { vel: 82 }], [BA]: ['bRoot', { vel: 82 }], [ST]: ['strBuild', { vel: 84 }], [DR]: ['balladRide', { vel: 74, from: 4 }] } },
      { bars: chorus, mel: M.chorus, melVel: 106, parts: { [DR]: ['balladRide', { vel: 84 }], [PI]: ['bChorus', { vel: 90 }], [AG]: ['gBalStrum', { vel: 80 }], [BA]: ['bModern', { vel: 90 }], [ST]: ['pad', { vel: 86 }], [GL]: [sparkle, { vel: 72 }] } },
      { bars: outro, mel: M.outro, melVel: 90, parts: { [PI]: ['kbArp', { vel: 78, to: 3 }], [ST]: ['pad', { vel: 70 }], [AG]: ['agKballad', { vel: 70, to: 2 }], [BA]: ['bRoot', { vel: 76 }] } },
    ],
    endTempo: [2, 72],
  });
  // the intro hook on the glockenspiel, and a last ringing chord on the piano
  melody(M.intro, 0, 74, s.tracks[GL].notes, 84);
  s.tracks[PI].notes.push(...generate({ track: s.tracks[PI], patternId: 'block1', chords: chordsOf(['D']), startBar: s.bars - 1, nBars: 1, beats: 4, vel: 76, humanize: false }));
  return finish(s);
}

// ---------- 3. K-POP emotional ballad (A♭, lifts to A for the last chorus) ----------
function kBallad() {
  const DR = 0, PI = 1, BA = 2, ST = 3, AG = 4, LD = 5;
  const intro = ['DbM7', 'Eb/Db', 'Cm7 F7', 'Bbm7 Eb7sus4'];
  const verse = ['Ab', 'Eb/G', 'Fm7', 'Cm/Eb', 'DbM7', 'Ab/C', 'Bbm7', 'Eb7sus4 Eb'];
  const pre = ['DbM7', 'Eb', 'Cm7 Fm7', 'Bbm7 Eb'];
  const chorus = ['DbM7', 'Eb/Db', 'Cm7', 'Fm7', 'Bbm7', 'Eb', 'Cm7 Fm7', 'Bbm7 Eb'];
  const bridge = ['Fm', 'Cm/Eb', 'DbM7', 'Ab/C', 'Bbm7', 'Cm7', 'DbM7', 'Eb7sus4 Eb'];
  const outro = ['DbM7', 'Eb/Db', 'Ab', 'Ab'];
  const M = {
    intro: ['. . 5 6 8 - 10 8', '7 - - 5 6 - - .', '. . 3 5 6 - 5 6', '5 - - - . . . .'],
    verse: ['1 - 1 2 3 - 2 1', '2 - - 1 0 - . .', '1 - 1 2 3 - 5 3', '3 - - - . . 3 4', '5 - 4 3 4 - 6 5', '3 - 2 1 - . 1 2', '3 - 2 1 2 - 4 2', '2 - - - . . . .'],
    pre: ['. 4 5 6 - 5 4 3', '5 - 4 5 - 7 - 5', '6 - 5 6 - 8 - 6', '6 - 5 4 - 5 . .'],
    chorus: ['8 - 8 9 10 - 9 8', '9 - - 8 7 - 5 -', '10 - 10 9 10 - 12 10', '10 - - - . . 10 11', '11 - 10 9 - 8 9 11', '12 - - 11 10 - 9 -', '10 - 9 8 - 10 - 12', '11 - 10 9 - - . .'],
    bridge: ['. 6 8 10 - 8 6 5', '5 - - 3 5 - 7 -', '6 - 8 10 - 11 10 8', '10 - - - 8 - - .', '. 9 10 11 - 10 9 8', '10 - 9 10 - 12 - 10', '13 - 12 11 - 10 11 13', '12 - - - - - . .'],
    outro: ['. . 5 6 8 - 10 8', '7 - - 5 6 - - .', '8 - - - - - - -', '. . . . . . . .'],
  };
  const s = build({
    name: 'K-POP 감성 발라드 데모', bpm: 68, root: 56, lead: LD,
    tracks: [
      { name: '드럼', drum: true, volume: 88 },
      { name: '피아노', program: 0, volume: 100, rev: 60 },
      { name: '베이스', program: 33, volume: 90, rev: 20 },
      { name: '스트링', program: 48, volume: 84, rev: 80 },
      { name: '어쿠스틱 기타', program: 25, volume: 70, pan: 44, rev: 50 },
      { name: '멜로디 (바이올린)', program: 40, volume: 100, rev: 70 },
    ],
    sections: [
      { bars: intro, mel: M.intro, melVel: 86, parts: { [PI]: ['kbWide', { vel: 74 }] } },
      { bars: verse, mel: M.verse, melVel: 88, parts: { [PI]: ['kbArp', { vel: 78 }], [ST]: ['pad', { vel: 50, from: 4 }] } },
      { bars: pre, mel: M.pre, melVel: 92, parts: { [PI]: ['kbBroken', { vel: 80 }], [BA]: ['bRoot', { vel: 78 }], [ST]: ['strBuild', { vel: 70 }] } },
      { bars: chorus, mel: M.chorus, melVel: 102, parts: { [DR]: ['ballad', { vel: 72 }], [PI]: ['kbBroken', { vel: 86 }], [BA]: ['bBallad', { vel: 86 }], [ST]: ['pad', { vel: 78 }], [AG]: ['agKballad', { vel: 70 }] } },
      { bars: verse, mel: M.verse, melVel: 90, parts: { [DR]: ['ballad', { vel: 64, crash: false }], [PI]: ['kbArp', { vel: 80 }], [BA]: ['bBalSync', { vel: 80 }], [ST]: ['pad', { vel: 56 }] } },
      { bars: pre, mel: M.pre, melVel: 94, fill: 'f-ballad-roll', parts: { [DR]: ['ballad', { vel: 70, fills: false, crash: false, to: 3 }], [PI]: ['kbBroken', { vel: 82 }], [BA]: ['bBalSync', { vel: 82 }], [ST]: ['strBuild', { vel: 76 }] } },
      { bars: chorus, mel: M.chorus, melVel: 106, parts: { [DR]: ['kballadChorus', { vel: 80 }], [PI]: ['bChorus', { vel: 88 }], [BA]: ['bKballad', { vel: 88 }], [ST]: ['pad', { vel: 84 }], [AG]: ['gBalStrum', { vel: 74 }] } },
      { bars: bridge, mel: M.bridge, melVel: 104, tempo: 66, fill: 'f-kb128', parts: { [PI]: ['kb128', { vel: 84 }], [ST]: ['strBuild', { vel: 86 }], [BA]: ['b128', { vel: 82, from: 4 }], [DR]: ['kballad128', { vel: 78, from: 4, to: 7 }] } },
      { bars: chorus, mel: M.chorus, melVel: 112, shift: 1, tempo: 70, parts: { [DR]: ['kballadChorus', { vel: 86 }], [PI]: ['bChorus', { vel: 92 }], [BA]: ['bKballad', { vel: 92 }], [ST]: ['pad', { vel: 90 }], [AG]: ['gBalStrum', { vel: 78 }] } },
      { bars: outro, mel: M.outro, melVel: 88, shift: 1, parts: { [PI]: ['kbWide', { vel: 76 }], [ST]: ['pad', { vel: 68 }], [BA]: [holdBass, { vel: 74, from: 2 }] } },
    ],
    endTempo: [2, 58],
  });
  return finish(s);
}

export const DEMOS = [
  { id: 'poprock', name: 'J-POP 피아노 팝록', desc: '피아노가 이끄는 밴드 사운드 · 150 BPM · 마지막 후렴은 반음 위', make: popRock },
  { id: 'warm', name: 'J-POP 따뜻한 발라드', desc: '애니 영화 OST 느낌 · 84 BPM · 플루트, 글로켄, 어쿠스틱 기타', make: warmBallad },
  { id: 'kballad', name: 'K-POP 감성 발라드', desc: '피아노와 스트링 · 68 BPM · 12/8 브릿지 뒤 반음 올린 후렴', make: kBallad },
];
export const demoSong = (id = 'poprock') => (DEMOS.find(d => d.id === id) || DEMOS[0]).make();
