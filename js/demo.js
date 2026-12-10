// Built-in demo songs for Tori Sequencer. The chord progressions follow common chord charts of
// three well-known songs (chord names only); every melody, riff, line and arrangement here is
// newly written for this app.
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
    const t0 = (startBar + i) * BAR, toks = line.trim().split(/\s+/), step = BAR / toks.length;   // 8 slots = 8ths, 16 = 16ths
    let cur = null;
    toks.forEach((x, k) => {
      if (x === '-') { if (cur) cur.d += step; return; }
      cur = null;
      if (x === '.') return;
      cur = { t: t0 + k * step, d: step, n: deg(+x, root), v: vel + ((k * step) % PPQ === 0 ? 4 : -6) };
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
    // other written lines: [track, lines, root, vel]
    for (const [ti, lines, root, vel] of sec.lines || []) melody(lines, at, root + k, s.tracks[ti].notes, vel);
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

// ---------- 1. J-POP rock ballad (A♭, 92 BPM): guitars, lead and drums up front ----------
function rockBallad() {
  const DR = 0, CG = 1, DL = 2, DRR = 3, BA = 4, PI = 5, ST = 6, LD = 7, SO = 8;
  const intro = ['Abadd9 Eb/G', 'C7', 'Fm7', 'Bbm7 Bbm7/Eb'];
  const verse = ['Ab', 'Eb/G', 'C7', 'Fm7', 'Bb9', 'Bbm9', 'DbM7 DbM7/Eb', 'Abadd9'];
  const pre = ['DbM7', 'C7 C7/E', 'Fm7', 'Ebm7 Ab7', 'DbM7', 'C7', 'Bbm7', 'Bbm7/Eb'];
  const chorus = ['Ab Eb/G', 'C7/E', 'Fm9', 'Ebm7 Ab7', 'DbM7', 'Cm7', 'Bbm7 Bbm7/Eb', 'Ebsus4 Eb'];
  const chorusEnd = ['Ab Eb/G', 'C7/E', 'Fm9', 'Ebm7 Ab7', 'DbM7', 'Cm7', 'Bbm7 Bbm7/Eb', 'Ebsus4 Eb', 'Abadd9'];
  const bridge = ['DbM7', 'Ab/C', 'Bbm7', 'C7', 'Fm', 'Ab/Eb', 'Bbm7/Eb', 'Bbm7/Eb'];
  const outro = ['Abadd9 Eb/G', 'C7', 'Fm7 Bb7', 'Bbm7 Bbm7/Eb', 'Ab'];
  const M = {
    hook: ['2 - 3 - 5 - 2 -', '3 - - - 7 - 3 -', '. 1 3 5 6 - 5 3', '4 - - - 2 - - .'],
    verse: ['. 3 3 3 5 - 3 2', '2 - 1 0 1 - . .', '. 3 3 3 7 - 3 2', '1 - - - . . . .', '. 6 6 6 8 - 6 5', '5 - 4 3 4 - . .', '. 4 4 3 4 - 6 5', '3 - - - . . . .'],
    pre: ['. 6 6 5 6 - 8 -', '7 - - 3 7 - 9 -', '8 - - 6 8 - 10 -', '9 - - - 8 - 5 6', '. 6 8 10 - 11 10 8', '7 - - - 10 - 9 -', '8 - 9 8 6 - 4 -', '5 - - - . . . .'],
    chorus: ['8 - 8 9 10 - 9 8', '7 - - 10 9 - 7 -', '8 - 10 12 - 10 9 8', '9 - - - 8 - 5 6', '8 - 8 9 10 - 11 10', '10 - - 9 10 - 12 -', '11 - 10 9 - 8 - 9', '8 - - - 7 - - -'],
    bridge: ['. 4 6 8 - 6 4 3', '3 - - 1 3 - 5 -', '6 - 4 2 - 4 6 8', '7 - - - . . . .', '. 6 8 10 - 8 6 5', '5 - - 3 5 - 8 -', '9 - - 8 9 - 11 -', '12 - - - - - . .'],
    solo: ['1 - - - 3 - 5 - 7 - - - 5 - 6 7', '10 - - - 9 - 7 - 3 - - - 7 - 9 -', '8 - 10 - 12 - - - 10 - 8 - 6 - 5 -', '4 - - - 6 - 8 - 9 - - - 8 - 5 -',
      '8 9 10 12 - - 10 - 9 - 8 - 7 - - -', '10 - - - 14 - - - 16 - - - 14 - 10 -', '15 - - - 13 - 12 - 13 - 15 - 12 - 10 -', '11 - 13 - 15 - 16 - 15 - - - 12 - - -'],
  };
  // drums: quiet sidestick verse, ride for the build, a big rock-ballad chorus
  const rockChorus = { fill: 'toms', parts: { kick: 'X-----x-X-x---x-', snare: '----X-------X---', hat: 'x-x-x-x-x-x-x---', ohat: '--------------x-' } };
  const s = build({
    name: 'J-POP 록 발라드 데모', bpm: 92, root: 56, lead: LD,
    tracks: [
      { name: '드럼', drum: true, volume: 110 },
      { name: '클린 기타', program: 27, volume: 82, pan: 84, rev: 55, cho: 40 },
      { name: '디스토션 기타 L', program: 30, volume: 78, pan: 20, rev: 30 },
      { name: '디스토션 기타 R', program: 29, volume: 74, pan: 108, rev: 30 },
      { name: '베이스', program: 34, volume: 100, rev: 10 },
      { name: '피아노', program: 0, volume: 70, rev: 50 },
      { name: '스트링', program: 48, volume: 62, rev: 70 },
      { name: '리드 멜로디', program: 81, volume: 92, rev: 45, cho: 20 },
      { name: '기타 솔로', program: 30, volume: 96, pan: 56, rev: 55 },
    ],
    sections: [
      // intro: clean guitar alone, then the lead guitar hook with the band
      { bars: intro, fill: 'f-rock-roll', lines: [[SO, M.hook, 68, 100]], parts: { [CG]: ['cleanArp', { vel: 90 }], [BA]: ['bRoot', { vel: 84, from: 2 }], [DR]: [{ parts: { hat: 'x-x-x-x-x-x-x-x-' } }, { vel: 70, from: 2, to: 3, crash: false }] } },
      { bars: verse, mel: M.verse, melVel: 92, parts: { [CG]: ['rbArp', { vel: 86 }], [BA]: ['bRoot', { vel: 84 }], [DR]: ['ballad', { vel: 76, crash: false }], [PI]: ['kbWide', { vel: 60, from: 4 }] } },
      { bars: pre, mel: M.pre, melVel: 96, fill: 'f-rb-build', parts: { [CG]: ['egArp16', { vel: 80 }], [DL]: ['rbPower', { vel: 84 }], [BA]: ['b8', { vel: 86 }], [DR]: ['rockBallad8', { vel: 84, fills: false, to: 7 }], [ST]: ['strBuild', { vel: 70 }] } },
      { bars: chorus, mel: M.chorus, melVel: 106, parts: { [DR]: [rockChorus, { vel: 100 }], [DL]: ['power8', { vel: 96 }], [DRR]: ['rockDown', { vel: 88 }], [CG]: ['egArp16', { vel: 70 }], [BA]: ['b8', { vel: 96 }], [PI]: ['kbBroken', { vel: 74 }], [ST]: ['pad', { vel: 76 }] } },
      { bars: verse, mel: M.verse, melVel: 94, parts: { [CG]: ['rbArp', { vel: 84 }], [DL]: ['palm', { vel: 74 }], [BA]: ['b15', { vel: 88 }], [DR]: ['rockBallad8', { vel: 80 }], [PI]: ['kbWide', { vel: 60 }] } },
      { bars: pre, mel: M.pre, melVel: 98, fill: 'f-rb-build', parts: { [CG]: ['egArp16', { vel: 82 }], [DL]: ['rbPower', { vel: 88 }], [DRR]: ['rbPower', { vel: 80, from: 4 }], [BA]: ['b8', { vel: 90 }], [DR]: ['rockBallad8', { vel: 88, fills: false, to: 7 }], [ST]: ['strBuild', { vel: 76 }] } },
      { bars: chorus, mel: M.chorus, melVel: 108, parts: { [DR]: [rockChorus, { vel: 104 }], [DL]: ['power8', { vel: 98 }], [DRR]: ['rockDown', { vel: 92 }], [CG]: ['egArp16', { vel: 72 }], [BA]: ['b8', { vel: 98 }], [PI]: ['kbBroken', { vel: 76 }], [ST]: ['pad', { vel: 80 }] } },
      // guitar solo over the intro chords
      { bars: intro.concat(intro), lines: [[SO, M.solo, 56, 108]], parts: { [DR]: [rockChorus, { vel: 98 }], [DL]: ['power8', { vel: 86 }], [DRR]: ['rbPower', { vel: 80 }], [BA]: ['b8', { vel: 94 }], [ST]: ['pad', { vel: 72 }] } },
      // bridge: the band drops, piano and strings carry it, drums come back to build
      { bars: bridge, mel: M.bridge, melVel: 100, fill: 'f-rb-build', parts: { [PI]: ['kbArp', { vel: 84 }], [CG]: ['cleanArp', { vel: 74 }], [ST]: ['strBuild', { vel: 82 }], [BA]: ['bRoot', { vel: 84, from: 4 }], [DR]: ['half', { vel: 82, from: 4, to: 7 }] } },
      { bars: chorusEnd, mel: M.chorus.concat(['8 - - - - - - -']), melVel: 112, parts: { [DR]: [rockChorus, { vel: 108 }], [DL]: ['power8', { vel: 100, to: 8 }], [DRR]: ['rockDown', { vel: 94, to: 8 }], [CG]: ['egArp16', { vel: 74 }], [BA]: ['b8', { vel: 100, to: 8 }], [PI]: ['kbBroken', { vel: 78 }], [ST]: ['pad', { vel: 84 }] } },
      { bars: outro, lines: [[SO, M.hook, 68, 98]], parts: { [CG]: ['cleanArp', { vel: 84 }], [BA]: ['bRoot', { vel: 82 }], [ST]: ['pad', { vel: 64 }], [DR]: [{ parts: { ride: 'x-x-x-x-x-x-x-x-', kick: 'X-------X-------' } }, { vel: 72, to: 4, crash: false }] } },
    ],
    endTempo: [1, 80],
  });
  // last chord: the whole band together
  const at = s.bars - 1, end = chordsOf(['Abadd9']);
  for (const [ti, p, v] of [[DL, 'rbPower', 94], [DRR, 'block1', 86], [BA, 'bRoot', 96], [PI, 'block1', 80], [ST, 'pad', 80]]) s.tracks[ti].notes.push(...generate({ track: s.tracks[ti], patternId: p, chords: end, startBar: at, nBars: 1, beats: 4, vel: v, humanize: false }));
  s.tracks[DR].notes.push({ t: at * BAR, d: 240, n: 49, v: 124 }, { t: at * BAR, d: 240, n: 36, v: 124 }, { t: at * BAR, d: 240, n: 57, v: 116 });
  s.tracks[SO].notes.push({ t: at * BAR, d: BAR - 60, n: 68 + 12, v: 104 });
  return finish(s);
}

// ---------- 2. warm Japanese piano ballad (E, 76 BPM): the piano is the star ----------
function pianoBallad() {
  const DR = 0, LH = 1, RH = 2, BA = 3, ST = 4, FL = 5, GL = 6;
  const intro = ['AM7 Bsus4', 'G#m7 C#m', 'AM7 Bsus4', 'G#m7 C#m'];
  const verse = ['AM7', 'Bsus4', 'G#m7', 'C#m', 'Eadd9', 'F#m7 E/G#', 'C#m B', 'G#/C'];
  const pre = ['F#m7', 'G#m7', 'AM7', 'Bsus4 B'];
  const chorus = ['C#m7', 'AM7', 'Bsus4', 'E B/D#', 'C#m7', 'AM7', 'F#m7 Bsus4', 'Eadd9'];
  const lastChorus = chorus.concat(['F#m7 Bsus4', 'Eadd9']);
  const outro = ['C#m7', 'AM7', 'Bsus4', 'E B/D#', 'Bsus4', 'Eadd9'];
  const M = {
    hook: ['6 - 5 3 5 - 6 -', '5 - 3 2 3 - . .', '6 - 8 9 8 - 6 5', '3 - - - 2 3 1 -'],
    verse: ['. 3 3 5 6 - 5 3', '2 - - 1 2 - . .', '. 3 3 5 6 - 5 6', '5 - - - . . . .', '. 5 5 6 8 - 6 5', '6 - 5 3 - 2 3 -', '3 - 2 1 2 - 3 5', '7 - - - . . . .'],
    pre: ['. 6 6 5 6 - 8 -', '7 - 5 3 - 5 - 7', '9 - - 8 9 - 10 -', '9 - - - 8 - 7 -'],
    chorus: ['8 - 8 9 10 - 9 8', '6 - - 5 6 - 8 -', '9 - 8 9 - 12 - 9', '8 - - - 7 - 5 -', '6 - 8 9 - 10 9 8', '9 - - 8 9 - - -', '10 - 9 8 - 9 - 8', '8 - - - . . . .'],
    outro: ['6 - 5 3 5 - 6 -', '5 - 3 2 3 - . .', '6 - 8 9 8 - 6 5', '3 - - - 2 - - -', '2 - - - 1 - - -', '1 - - - - - - -'],
  };
  // left hand with the sustain pedal: low arpeggios that ring into each other
  const lhVerse = { layers: ['R-F-O-T-O-F-R-F-'], legato: 1.7, center: 64 };
  const lhChorus = { layers: ['RFOTOFOTRFOTOFOT'], legato: 1.5, center: 64 };
  const lhIntro = { layers: ['R-------O-------', '....F-------F---'], legato: 1.2, center: 64 };
  const rhSoft = { layers: ['....c-------c---'], center: 71 };
  const rhChorus = { layers: ['c---c---c---c---'], center: 69 };
  const s = build({
    name: '일본풍 피아노 발라드 데모', bpm: 76, root: 64, lead: RH,
    tracks: [
      { name: '드럼', drum: true, volume: 80 },
      { name: '피아노 왼손', program: 0, volume: 96, pan: 52, rev: 70 },
      { name: '피아노 오른손', program: 0, volume: 104, pan: 76, rev: 70 },
      { name: '베이스', program: 32, volume: 86, rev: 25 },
      { name: '스트링', program: 48, volume: 76, rev: 85 },
      { name: '플루트', program: 73, volume: 84, rev: 70 },
      { name: '글로켄슈필', program: 9, volume: 56, pan: 96, rev: 80 },
    ],
    sections: [
      { bars: intro, lines: [[RH, M.hook, 76, 92]], parts: { [LH]: [lhIntro, { vel: 72 }] } },
      { bars: verse, mel: M.verse, melVel: 90, parts: { [LH]: [lhVerse, { vel: 70 }], [RH]: [rhSoft, { vel: 54 }] } },
      { bars: pre, mel: M.pre, melVel: 94, parts: { [LH]: [lhVerse, { vel: 74 }], [RH]: [rhSoft, { vel: 58 }], [ST]: ['strBuild', { vel: 64 }], [BA]: ['bRoot', { vel: 74 }] } },
      { bars: chorus, mel: M.chorus, melVel: 100, parts: { [LH]: [lhChorus, { vel: 74 }], [RH]: [rhChorus, { vel: 60 }], [ST]: ['pad', { vel: 70 }], [BA]: ['bBallad', { vel: 82 }], [DR]: ['ballad', { vel: 64 }] } },
      // interlude: the hook again, an octave up, with glockenspiel
      { bars: intro, lines: [[RH, M.hook, 76, 94], [GL, M.hook, 76, 76]], parts: { [LH]: [lhVerse, { vel: 72 }], [ST]: ['pad', { vel: 54 }] } },
      { bars: verse, mel: M.verse, melVel: 92, parts: { [LH]: [lhVerse, { vel: 72 }], [RH]: [rhSoft, { vel: 56 }], [BA]: ['bBalSync', { vel: 78 }], [ST]: ['pad', { vel: 52 }], [DR]: ['ballad', { vel: 60, crash: false }] } },
      { bars: pre, mel: M.pre, melVel: 96, fill: 'f-ballad', parts: { [LH]: [lhVerse, { vel: 76 }], [RH]: [rhSoft, { vel: 60 }], [ST]: ['strBuild', { vel: 70 }], [BA]: ['bBalSync', { vel: 80 }], [DR]: ['ballad', { vel: 64, fills: false, crash: false, to: 3 }] } },
      { bars: chorus, mel: M.chorus, melVel: 102, lines: [[GL, ['. . . . 8 - - -', '. . . . 6 - - -', '. . . . 9 - - -', '. . . . 8 - - -', '. . . . 6 - - -', '. . . . 9 - - -', '. . . . 8 - - -', '. . . . 8 - - -'], 76, 70]], parts: { [LH]: [lhChorus, { vel: 78 }], [RH]: [rhChorus, { vel: 62 }], [ST]: ['pad', { vel: 78 }], [BA]: ['bBallad', { vel: 86 }], [DR]: ['balladChorus', { vel: 74 }] } },
      // quiet chorus: piano alone, then everyone
      { bars: chorus, mel: M.chorus, melVel: 88, parts: { [LH]: [lhVerse, { vel: 66 }] } },
      { bars: lastChorus, mel: M.chorus.slice(0, 7).concat(['8 - - - . . . .', '10 - 9 8 - 9 - 12', '8 - - - - - - -']), melVel: 106, lines: [[FL, M.chorus.slice(0, 7).concat(['8 - - - . . . .', '10 - 9 8 - 9 - 12', '8 - - - - - - -']), 64, 84]],
        parts: { [LH]: [lhChorus, { vel: 80 }], [RH]: [rhChorus, { vel: 64 }], [ST]: ['strBuild', { vel: 82 }], [BA]: ['bModern', { vel: 88, to: 9 }], [DR]: ['balladRide', { vel: 78, to: 9 }] } },
      { bars: outro, lines: [[RH, M.outro, 76, 90]], parts: { [LH]: [lhIntro, { vel: 70 }], [ST]: ['pad', { vel: 60 }] } },
    ],
    endTempo: [2, 64],
  });
  return finish(s);
}

// ---------- 3. K-POP ballad, mid tempo (C minor, 84 BPM): strings that play real lines ----------
function stringBallad() {
  const DR = 0, PI = 1, BA = 2, VN = 3, VC = 4, PZ = 5, PAD = 6, LD = 7;
  const intro = ['AbM7', 'Bb', 'Gm7', 'Cm'];
  const verse = ['Cm', 'Gm/Bb', 'AbM7', 'Eb/G', 'Fm7', 'Gm7', 'AbM7', 'Gsus4 G'];
  const pre = ['AbM7', 'Bb/Ab', 'Gm7 Cm7', 'Fm7 Bb7sus4'];
  const chorus = ['AbM7', 'Bb', 'Gm7', 'Cm7', 'Fm7', 'Bb', 'Eb Eb/G', 'AbM7 Bb'];
  const lastChorus = ['AbM7', 'Bb', 'Gm7', 'Cm7', 'Fm7', 'Bb', 'Fm7 G7', 'Cm'];
  const bridge = ['Ab', 'Bb', 'Gm7', 'Cm', 'Ab', 'Bb', 'Gm7', 'Bb7sus4 Bb7'];
  const outro = ['AbM7', 'Bb', 'Cm', 'Cm'];
  const R = 63;   // degrees are counted in E♭ major (C minor's relative): 6 = C, 8 = E♭
  const M = {
    verse: ['. 1 1 1 3 - 1 0', '0 - - -1 0 - . .', '. 1 1 1 4 - 3 1', '3 - - - . . . .', '. 4 4 4 6 - 4 3', '3 - 2 1 - . . 0', '1 - 0 1 3 - 4 3', '-1 - - - 0 - . .'],
    pre: ['. 3 4 5 - 4 3 1', '2 - - 3 4 - 5 -', '5 - 3 2 - 3 - 5', '6 - - - 5 4 2 -'],
    chorus: ['8 - 8 9 10 - 9 8', '9 - - 8 9 - 12 -', '10 - 10 9 10 - 12 10', '10 - - - . . 10 11', '11 - 10 9 - 8 9 11', '12 - - 11 10 - 9 -', '10 - 9 8 - 8 - 7', '8 - 9 10 - 9 - -'],
    chorusEnd: ['11 - 10 9 - 7 - -', '6 - - - - - - -'],
    bridge: ['. 6 8 9 - 8 6 4', '5 - - 4 5 - 7 -', '7 - 8 9 - 10 9 7', '6 - - - 8 - - .', '. 8 9 10 - 11 10 8', '9 - - 8 9 - 12 -', '12 - 11 10 - 9 - 10', '11 - - - - - . .'],
  };
  const S = {   // violins
    intro: ['8 - - - 7 - 8 - 10 - - - 9 - 8 -', '9 - - - 8 - 9 - 12 - - - 11 - 10 -', '10 - 12 - 14 - 12 - 10 - 9 - 7 - 9 -', '6 - - - - - - - 6 7 8 9 10 - - -'],
    answer: ['. . . . . . . . . . . . . . . .', '. . . . . . . . . . 3 4 5 - - -', '. . . . . . . . . . . . . . . .', '. . . . . . . . 5 - 6 - 8 - - -',
      '. . . . . . . . . . . . . . . .', '. . . . . . . . . . 7 6 5 4 . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . 3 4 5 6 7 - - -'],
    counter: ['10 - - - - - - - 9 - - - 8 - - -', '9 - - - - - - - 12 - - - 11 - 10 -', '12 - - - - - - - 14 - - - 12 - - -', '13 - - - 12 - 11 - 10 - 9 - 8 - 7 -',
      '11 - - - - - - - 13 - - - 11 - - -', '12 - - - - - - - 11 - - - 9 - - -', '10 - - - 12 - - - 15 - - - 14 - - -', '15 - - - 14 - 15 - 16 - - - 12 - - -'],
    counterEnd: ['13 - - - - - - - 14 - - - - - - -', '13 - - - - - - - - - - - - - - -'],
    bridge: ['13 - - - - - - - 12 - - - - - - -', '12 - - - - - - - 11 - - - - - - -', '12 - - - - - - - 14 - - - - - - -', '13 - - - - - - - 15 - - - - - - -',
      '15 - - - - - - - 13 - - - - - - -', '16 - - - - - - - 14 - - - 12 - - -', '3 5 7 10 12 14 - - 12 10 7 5 3 - - -', '4 5 8 9 11 12 15 16 - - - - - - - -'],
  };
  const cello = { bass: true, layers: ['R-------T---F---'], legato: 1 };
  const celloMove = { bass: true, layers: ['R---T---F---A---'], legato: 1 };
  const pizz = { layers: ['1...3...5...3...'], short: true, center: 64 };
  const s = build({
    name: 'K-POP 미디엄 발라드 데모', bpm: 84, root: R, lead: LD,
    tracks: [
      { name: '드럼', drum: true, volume: 90 },
      { name: '피아노', program: 0, volume: 92, rev: 60 },
      { name: '베이스', program: 33, volume: 88, rev: 20 },
      { name: '바이올린', program: 48, volume: 92, pan: 40, rev: 85 },
      { name: '첼로', program: 42, volume: 84, pan: 88, rev: 75 },
      { name: '피치카토', program: 45, volume: 74, pan: 76, rev: 60 },
      { name: '스트링 패드', program: 49, volume: 66, rev: 85 },
      { name: '리드 멜로디', program: 54, volume: 100, rev: 60 },
    ],
    sections: [
      { bars: intro, lines: [[VN, S.intro, R, 96]], parts: { [PI]: ['kbWide', { vel: 70 }], [VC]: [cello, { vel: 80 }], [PAD]: ['pad', { vel: 60 }] } },
      { bars: verse, mel: M.verse, melVel: 90, parts: { [PI]: ['kbArp', { vel: 74 }], [VC]: [cello, { vel: 70, from: 4 }] } },
      { bars: pre, mel: M.pre, melVel: 94, parts: { [PI]: ['kbBroken', { vel: 78 }], [VC]: [celloMove, { vel: 78 }], [PAD]: ['strBuild', { vel: 68 }], [BA]: ['bRoot', { vel: 76 }] } },
      { bars: chorus, mel: M.chorus, melVel: 102, lines: [[VN, S.counter, R, 86]], parts: { [PI]: ['kbBroken', { vel: 82 }], [VC]: [celloMove, { vel: 82 }], [PAD]: ['pad', { vel: 74 }], [BA]: ['bBallad', { vel: 86 }], [DR]: ['ballad', { vel: 74 }] } },
      { bars: verse, mel: M.verse, melVel: 92, lines: [[VN, S.answer, R, 88]], parts: { [PI]: ['kbArp', { vel: 74 }], [PZ]: [pizz, { vel: 84 }], [VC]: [cello, { vel: 72 }], [BA]: ['bBalSync', { vel: 78 }], [DR]: ['ballad', { vel: 66, crash: false }] } },
      { bars: pre, mel: M.pre, melVel: 96, fill: 'f-ballad-roll', parts: { [PI]: ['kbBroken', { vel: 80 }], [PZ]: [pizz, { vel: 80 }], [VC]: [celloMove, { vel: 80 }], [PAD]: ['strBuild', { vel: 74 }], [BA]: ['bBalSync', { vel: 80 }], [DR]: ['ballad', { vel: 70, fills: false, crash: false, to: 3 }] } },
      { bars: chorus, mel: M.chorus, melVel: 106, lines: [[VN, S.counter, R, 94]], parts: { [PI]: ['bChorus', { vel: 86 }], [VC]: [celloMove, { vel: 86 }], [PAD]: ['pad', { vel: 80 }], [BA]: ['bKballad', { vel: 90 }], [DR]: ['kballadChorus', { vel: 82 }], [PZ]: [pizz, { vel: 70, from: 4 }] } },
      { bars: bridge, mel: M.bridge, melVel: 104, lines: [[VN, S.bridge, R, 96]], fill: 'f-ballad-roll', parts: { [PI]: ['kbBroken', { vel: 82 }], [VC]: [celloMove, { vel: 84 }], [PAD]: ['strBuild', { vel: 84 }], [BA]: ['bRoot', { vel: 82, from: 4 }], [DR]: ['balladRide', { vel: 78, from: 4, to: 7 }] } },
      { bars: lastChorus, shift: 1, mel: M.chorus.slice(0, 6).concat(M.chorusEnd), melVel: 112, lines: [[VN, S.counter.slice(0, 6).concat(S.counterEnd), R, 100]],
        parts: { [PI]: ['bChorus', { vel: 90 }], [VC]: [celloMove, { vel: 90 }], [PAD]: ['pad', { vel: 86 }], [BA]: ['bKballad', { vel: 94 }], [DR]: ['kballadChorus', { vel: 88 }], [PZ]: [pizz, { vel: 76 }] } },
      { bars: outro, shift: 1, lines: [[VN, S.intro, R, 88]], parts: { [PI]: ['kbWide', { vel: 70 }], [VC]: [cello, { vel: 74 }], [PAD]: ['pad', { vel: 62 }] } },
    ],
    endTempo: [2, 70],
  });
  return finish(s);
}

export const DEMOS = [
  { id: 'rock', name: 'J-POP 록 발라드', desc: '클린·디스토션 기타, 기타 솔로, 록 발라드 드럼 · 92 BPM', make: rockBallad },
  { id: 'piano', name: '일본풍 피아노 발라드', desc: '왼손 아르페지오 + 오른손 멜로디로 치는 피아노가 주인공 · 76 BPM', make: pianoBallad },
  { id: 'strings', name: 'K-POP 미디엄 발라드', desc: '바이올린 대선율·응답, 첼로, 피치카토, 스트링 스웰 · 84 BPM', make: stringBallad },
];
export const demoSong = (id = 'rock') => (DEMOS.find(d => d.id === id) || DEMOS[0]).make();
