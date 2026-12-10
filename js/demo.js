// Built-in demo songs for Tori Sequencer. Each is built on an 8-bar chord loop the user chose
// (written in C here, then moved to the song's key); every melody, riff, line and arrangement
// is newly written for this app.
// Each has intro, verse 1, pre-chorus, chorus, verse 2, pre-chorus, chorus, bridge, last chorus, outro.
import { PPQ, newSong, newTrack, setTempoAt } from './song.js';
import { parseChord, generate, DRUM_PATTERNS } from './patterns.js';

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

// spec: { name, bpm, key (semitones up from C), root, lead, tracks, sections: [{ bars, mel, parts: {track: pattern | [pattern, opts]}, shift, tempo, melVel, fill }] }
// opts: vel, fills, crash, oct, from / to (only those bars of the section)
function build(spec) {
  const s = newSong();
  s.name = spec.name; s.bpm = spec.bpm; s.beats = 4; s.tempos = [];
  s.tracks = spec.tracks.map(o => newTrack(o));
  let at = 0;
  for (const sec of spec.sections) {
    const k = (sec.shift || 0) + (spec.key || 0), ch = shift(chordsOf(sec.bars), (k + 12) % 12), n = ch.length;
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

// ---------- 1. Japanese idol pop, a little Christmas (D, 168 BPM): synth lead, guitars, brass, sleigh bells, call and response ----------
// a drum loop from the library with sleigh bells on top
const jingle = (id, pat = 'x-o-x-o-x-o-x-o-') => { const d = DRUM_PATTERNS.find(x => x.id === id); return { ...d, parts: { ...d.parts, jingle: pat } }; };
function idolPop() {
  const DR = 0, LD = 1, BR = 2, GC = 3, GP = 4, BA = 5, PI = 6, ST = 7, BL = 8, CE = 9;
  const box = ['F', 'G', 'C', 'C'];   // music-box opening
  const intro = ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'];
  const verse = ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm7', 'G'];
  const pre = ['F', 'G', 'Em', 'Am', 'Dm', 'Em', 'F', 'Gsus4 G'];
  const half = ['F', 'G', 'E7', 'Am', 'Dm7', 'G', 'C'];
  const chorus = half.concat(['F G'], half, ['C']);
  const bridge = ['Am', 'Em', 'F', 'C', 'Dm', 'Em', 'F', 'G Ab7'];
  const outro = ['F', 'G', 'C', 'C'];
  const R = 60;
  const hook = ['8 - 10 - 12 - 10 - 13 - 12 - 10 - 8 -', '9 - 11 - 12 - 14 - 12 - 11 - 9 - 7 -', '10 - 12 - 14 - 12 - 10 - 9 - 7 - 5 -', '8 - - - 10 - - - 12 - 13 - 12 - 10 -'];
  const hookEnd = ['15 - 14 - 12 - 10 - 12 - 14 - 15 - - -', '15 - - - - - - - . . . . . . . .'];
  const M = {
    verse: ['5 5 6 5 3 - 1 -', '. 3 3 2 3 - 5 -', '6 6 5 6 8 - 6 -', '7 - - 5 5 - . .', '5 5 6 5 3 - 1 -', '. 3 3 2 1 - 3 -', '4 4 3 4 6 - 4 -', '5 - - - . . . .'],
    pre: ['. 6 6 6 6 - 5 6', '7 - 5 - 2 - . .', '. 5 5 5 5 - 4 5', '6 - 3 - 1 - . .', '. 4 4 4 4 - 3 4', '5 - 3 - 7 - . .', '6 - 8 - 10 - 8 -', '9 - - - 7 - - -'],
    bridge: ['. 3 3 3 3 - 1 2', '3 - - - . . . .', '. 4 4 4 4 - 3 4', '5 - - - . . . .', '. 6 6 6 6 - 5 4', '5 - - - 7 - - -', '8 - - - 9 - - -', '7 - - - . . . .'],
  };
  // the chorus calls, the bells answer in the gaps
  const call = ['8 - 8 9 10 - . .', '9 - 9 10 11 - . .', '10 - - 9 10 - 7 -', '8 - - - . . . .', '11 - 11 10 11 - . .', '12 - 12 11 12 - 14 -', '15 - 14 12 - 10 - 8'];
  const answer = ['. . . . . . 12 10', '. . . . . . 12 14', '. . . . . . . .', '. . 10 12 15 - 12 -', '. . . . . . 13 11', '. . . . . . . .', '. . . . . . . .'];
  M.chorus = call.concat(['8 - - - . . 5 7'], call, ['8 - - - - - . .']);
  const A = answer.concat(['. . . . . . . .'], answer, ['. . . . 10 12 15 -']);
  const idolChorus = { fill: 'jpop', parts: { kick: 'X---X---X---X---', snare: '----X-------X---', clap: '----X-------X---', hat: 'x-x-x-x-x-x-x-x-', ohat: '--x---x---x---x-', jingle: 'xoxoxoxoxoxoxoxo' } };
  const chorusParts = v => ({ [DR]: [idolChorus, { vel: 98 + v }], [BR]: ['brHit', { vel: 88 + v }], [GC]: ['funk16', { vel: 78 + v }], [GP]: ['power8', { vel: 78 + v }], [BA]: ['bOct', { vel: 96 + v }], [PI]: ['vocaPiano', { vel: 66 + v }], [ST]: ['jStrings', { vel: 70 + v }], [CE]: [{ layers: ['5.6.7.6.5.6.7.6.'], center: 76 }, { vel: 58 + v }] });
  const s = build({
    name: '데모 1 · 일본 아이돌 팝 (크리스마스)', bpm: 168, key: 2, root: R, lead: LD,
    tracks: [
      { name: '드럼', drum: true, volume: 108 },
      { name: '리드 (보컬 자리)', program: 80, volume: 84, rev: 40, cho: 20 },
      { name: '브라스', program: 61, volume: 80, pan: 48, rev: 45 },
      { name: '커팅 기타', program: 27, volume: 74, pan: 96, rev: 30 },
      { name: '파워 기타', program: 30, volume: 62, pan: 30, rev: 25 },
      { name: '베이스', program: 34, volume: 100, rev: 10 },
      { name: '피아노', program: 0, volume: 74, pan: 76, rev: 45 },
      { name: '스트링', program: 48, volume: 64, rev: 70 },
      { name: '글로켄 (응답)', program: 9, volume: 78, pan: 88, rev: 65 },
      { name: '첼레스타', program: 8, volume: 80, pan: 40, rev: 75 },
    ],
    sections: [
      // a music box with sleigh bells, then the band
      { bars: box, lines: [[CE, ['8 - 10 12 13 - 12 10', '9 - 11 12 14 - 12 11', '10 - 12 14 15 - 14 12', '15 - - - - - - -'], R, 92], [BL, ['. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '15 - - - 12 - 10 -'], R + 12, 70]],
        parts: { [ST]: ['pad', { vel: 58 }], [DR]: [{ parts: { jingle: 'x-o-x-o-x-o-x-o-' } }, { vel: 74, crash: false, to: 3 }] } },
      { bars: intro, lines: [[LD, hook.concat(hook.slice(0, 2), hookEnd), R, 98], [BL, hook.concat(hook.slice(0, 2), hookEnd), R, 64]], fill: 'f-jpop',
        parts: { [DR]: [jingle('anisong'), { vel: 94, to: 7 }], [BR]: ['brHit', { vel: 90 }], [GP]: ['power8', { vel: 80 }], [BA]: ['bAnime', { vel: 92 }], [ST]: ['strAnime', { vel: 66 }] } },
      { bars: verse, mel: M.verse, melVel: 92, parts: { [DR]: [jingle('jpop8'), { vel: 80 }], [CE]: [{ layers: ['....5-6-....5-7-'], center: 76 }, { vel: 66 }], [GC]: ['egCutBreak', { vel: 80 }], [BA]: ['bOctPulse', { vel: 90 }], [PI]: ['jpopRiff', { vel: 66, from: 4 }] } },
      { bars: pre, mel: M.pre, melVel: 96, fill: 'f-kime', parts: { [DR]: ['jpop16', { vel: 86, fills: false, to: 7 }], [GC]: ['egArp16', { vel: 74 }], [GP]: ['rbPower', { vel: 76, from: 4, to: 7 }], [BA]: ['b8', { vel: 92, to: 7 }], [BR]: ['brLong', { vel: 80, from: 4, to: 7 }], [ST]: ['strBuild', { vel: 70 }], [PI]: ['jpopRiff', { vel: 66 }] } },
      { bars: chorus, mel: M.chorus, melVel: 104, lines: [[BL, A, R, 88]], parts: chorusParts(0) },
      { bars: verse, mel: M.verse, melVel: 94, parts: { [DR]: [jingle('voca16', 'xoxoxoxoxoxoxoxo'), { vel: 84 }], [CE]: [{ layers: ['....5-6-....5-7-'], center: 76 }, { vel: 66 }], [GC]: ['egCutBreak', { vel: 82 }], [BA]: ['bSlap', { vel: 92 }], [PI]: ['jpopRiff', { vel: 68 }], [BR]: ['brKime', { vel: 80, from: 7 }] } },
      { bars: pre, mel: M.pre, melVel: 98, fill: 'f-kime', parts: { [DR]: ['dancerock', { vel: 88, fills: false, to: 7 }], [GC]: ['egArp16', { vel: 76 }], [GP]: ['rbPower', { vel: 80, from: 4, to: 7 }], [BA]: ['b8', { vel: 94, to: 7 }], [BR]: ['brLong', { vel: 84, from: 4, to: 7 }], [ST]: ['strBuild', { vel: 74 }], [PI]: ['jpopRiff', { vel: 68 }] } },
      { bars: chorus, mel: M.chorus, melVel: 106, lines: [[BL, A, R, 90]], parts: chorusParts(4) },
      // bridge: the band drops to half time, then a 2-beat triplet kime and a semitone lift
      { bars: bridge, mel: M.bridge, melVel: 96, fill: 'f-2h3', parts: { [DR]: [jingle('half'), { vel: 80, from: 4, to: 7 }], [PI]: ['kbArp', { vel: 70 }], [CE]: [{ layers: ['5-6-7-6-5-6-7-6-'], center: 76, ring: true }, { vel: 70, to: 7 }], [ST]: ['pad', { vel: 72 }], [BA]: ['bRoot', { vel: 86, to: 7 }], [GC]: ['cleanArp', { vel: 70, from: 4, to: 7 }],
        [BR]: [{ steps: 12, layers: ['......C.C.C-'] }, { vel: 100, from: 7 }], [GP]: [{ steps: 12, layers: ['......P.P.P-'] }, { vel: 96, from: 7 }] } },
      { bars: chorus, shift: 1, mel: M.chorus, melVel: 110, lines: [[BL, A, R, 94]], parts: chorusParts(8) },
      { bars: outro, shift: 1, lines: [[LD, hook.slice(0, 2).concat(hookEnd), R, 100], [BL, hook.slice(0, 2).concat(hookEnd), R, 70]],
        parts: { [DR]: [jingle('anisong'), { vel: 96, to: 3 }], [BR]: ['brHit', { vel: 92, to: 3 }], [GP]: ['power8', { vel: 82, to: 3 }], [BA]: ['bAnime', { vel: 94, to: 3 }], [ST]: ['strAnime', { vel: 68, to: 3 }] } },
    ],
  });
  // last bar: one big hit together
  const at = s.bars - 1, end = shift(chordsOf(['C']), 3);
  for (const [ti, p, v] of [[BR, 'block1', 100], [GP, 'rbPower', 96], [BA, 'bRoot', 100], [PI, 'block1', 86], [ST, 'pad', 80]]) s.tracks[ti].notes.push(...generate({ track: s.tracks[ti], patternId: p, chords: end, startBar: at, nBars: 1, beats: 4, vel: v, humanize: false }).map(n => ({ ...n, d: Math.min(n.d, PPQ * 2) })));
  s.tracks[DR].notes.push({ t: at * BAR, d: 240, n: 49, v: 124 }, { t: at * BAR, d: 240, n: 36, v: 124 }, { t: at * BAR, d: 240, n: 38, v: 118 });
  return finish(s);
}

// ---------- 2. J-POP rock ballad (A♭, 92 BPM): guitars, lead and drums up front ----------
function rockBallad() {
  const DR = 0, CG = 1, DL = 2, DRR = 3, BA = 4, PI = 5, ST = 6, LD = 7, SO = 8;
  const L = ['C', 'Dm6/B E/G#', 'Am', 'Gm7 C7', 'F G/F', 'Em Am', 'Dm', 'G'];   // the 8-bar loop
  const intro = ['F G/F', 'Em Am', 'Dm', 'G'];
  const verse = L, chorus = L;
  const pre = ['F G/F', 'Em Am', 'Dm', 'G'];
  const chorusEnd = L.concat(['C']);
  const bridge = ['Am', 'Em/G', 'F', 'C/E', 'Dm', 'Em Am', 'F', 'G'];
  const outro = ['F G/F', 'Em Am', 'Dm', 'G', 'C'];
  const M = {
    hook: ['6 - 5 - 7 - 5 -', '5 - 3 - 6 - 8 -', '4 - 6 - 8 - 9 -', '7 - - - 5 - 2 -'],
    verse: ['. 3 3 3 5 - 3 2', '4 - 2 4 0 - . .', '. 3 3 3 6 - 5 3', '2 - - 1 3 - . .', '. 6 6 6 8 - 7 5', '5 - 3 5 6 - 5 3', '4 - 2 4 6 - 5 4', '2 - - - . . . .'],
    pre: ['. 4 5 6 - 7 6 5', '5 - 3 - 6 - 5 -', '4 - 6 8 - 9 - 8', '7 - - - 5 - - -'],
    chorus: ['8 - 8 9 10 - 9 8', '9 - 11 9 7 - - -', '8 - 8 7 8 - 10 -', '9 - - 8 10 - 12 -', '13 - 12 11 12 - 14 -', '12 - 10 - 13 - 12 -', '11 - 10 9 - 11 - 13', '12 - - - . . . .'],
    bridge: ['. 3 5 6 - 5 3 2', '3 - - 2 3 - 5 -', '6 - 5 4 - 5 6 8', '8 - - - 7 - . .', '. 6 8 9 - 8 6 4', '5 - - 3 6 - 8 -', '8 - 9 10 - 11 - 13', '12 - - - - - . .'],
    solo: ['8 - - - 10 - 12 - 15 - - - 12 - 10 -', '11 - 9 - 13 - 11 - 14 - - - 10 - - -', '13 - 12 - 13 - 15 - 17 - - - 15 - 13 -', '12 - - - 9 - 11 - 10 - 12 - 15 - - -',
      '13 - 15 - 13 - 11 - 12 - 14 - 16 - - -', '14 - 12 - 10 - 12 - 13 - 15 - 17 - 15 -', '16 - - - 15 - 13 - 11 - 13 - 15 - 16 -', '14 - - - - - - - 12 - 14 - 16 - - -'],
  };
  // strings: a slow line under the chorus melody (root 48)
  const SC = ['5 - - - - - - -', '4 - - - 3 - - -', '3 - - - 5 - - -', '4 - - - 3 - - -', '3 - - - 2 - - -', '2 - - - 1 - - -', '2 - - - 4 - 6 -', '7 - - - 5 - - -'];
  const kime3 = { steps: 12, layers: ['......P.P.P-'] };   // guitars on the 2-beat triplet
  // drums: quiet sidestick verse, ride for the build, a big rock-ballad chorus
  const rockChorus = { fill: 'toms', parts: { kick: 'X-----x-X-x---x-', snare: '----X-------X---', hat: 'x-x-x-x-x-x-x---', ohat: '--------------x-' } };
  const s = build({
    name: '데모 2 · J-POP 록 발라드', bpm: 92, key: 8, root: 48, lead: LD,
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
      { bars: intro, fill: 'f-rock-roll', lines: [[SO, M.hook, 60, 100]], parts: { [CG]: ['cleanArp', { vel: 90 }], [BA]: ['bRoot', { vel: 84, from: 2 }], [DR]: [{ parts: { hat: 'x-x-x-x-x-x-x-x-' } }, { vel: 70, from: 2, to: 3, crash: false }] } },
      { bars: verse, mel: M.verse, melVel: 92, parts: { [CG]: ['rbArp', { vel: 86 }], [BA]: ['bRoot', { vel: 84 }], [DR]: ['ballad', { vel: 76, crash: false }], [PI]: ['kbWide', { vel: 60, from: 4 }] } },
      { bars: pre, mel: M.pre, melVel: 96, fill: 'f-rb-build', parts: { [CG]: ['egArp16', { vel: 80 }], [DL]: ['rbPower', { vel: 84 }], [BA]: ['b8', { vel: 86 }], [DR]: ['rockBallad8', { vel: 84, fills: false, to: 3 }], [ST]: ['strBuild', { vel: 70 }] } },
      { bars: chorus, mel: M.chorus, melVel: 106, parts: { [DR]: [rockChorus, { vel: 100 }], [DL]: ['power8', { vel: 96 }], [DRR]: ['rockDown', { vel: 88 }], [CG]: ['egArp16', { vel: 70 }], [BA]: ['b8', { vel: 96 }], [PI]: ['kbBroken', { vel: 74 }], [ST]: ['pad', { vel: 76 }] } },
      { bars: verse, mel: M.verse, melVel: 94, parts: { [CG]: ['rbArp', { vel: 84 }], [DL]: ['palm', { vel: 74 }], [BA]: ['b15', { vel: 88 }], [DR]: ['rockBallad8', { vel: 80 }], [PI]: ['kbWide', { vel: 60 }] } },
      { bars: pre, mel: M.pre, melVel: 98, fill: 'f-kime', parts: { [CG]: ['egArp16', { vel: 82 }], [DL]: ['rbPower', { vel: 88, to: 3 }], [DRR]: ['rbPower', { vel: 80, from: 2, to: 3 }], [BA]: ['b8', { vel: 90 }], [DR]: ['rockBallad8', { vel: 88, fills: false, to: 3 }], [ST]: ['strBuild', { vel: 76 }] } },
      { bars: chorus, mel: M.chorus, melVel: 108, lines: [[ST, SC, 48, 84]], parts: { [DR]: [rockChorus, { vel: 104 }], [DL]: ['power8', { vel: 98 }], [DRR]: ['rockDown', { vel: 92 }], [CG]: ['egArp16', { vel: 72 }], [BA]: ['b8', { vel: 98 }], [PI]: ['kbBroken', { vel: 76 }] } },
      // guitar solo over the intro chords
      { bars: L, lines: [[SO, M.solo, 48, 108]], parts: { [DR]: [rockChorus, { vel: 98 }], [DL]: ['power8', { vel: 86 }], [DRR]: ['rbPower', { vel: 80 }], [BA]: ['b8', { vel: 94 }], [ST]: ['pad', { vel: 72 }] } },
      // bridge: the band drops, piano and strings carry it, drums come back to build
      { bars: bridge, mel: M.bridge, melVel: 100, fill: 'f-break', parts: { [PI]: ['kbArp', { vel: 84 }], [CG]: ['cleanArp', { vel: 74 }], [ST]: ['strBuild', { vel: 82 }], [BA]: ['bRoot', { vel: 84, from: 4 }], [DR]: ['half', { vel: 82, from: 4, to: 7 }] } },
      // 落ちサビ: the chorus quietly over clean guitar and piano, then a 2-beat triplet kime into the last chorus
      { bars: chorus, mel: M.chorus, melVel: 94, fill: 'f-2h3', parts: { [CG]: ['cleanArp', { vel: 76 }], [PI]: ['kbWide', { vel: 66 }], [ST]: ['strBuild', { vel: 66, from: 4 }], [DL]: [kime3, { vel: 98, from: 7 }], [DRR]: [kime3, { vel: 92, from: 7 }], [BA]: [{ bass: true, steps: 12, layers: ['......R.R.R-'] }, { vel: 98, from: 7 }] } },
      { bars: chorusEnd, mel: M.chorus.concat(['8 - - - - - - -']), melVel: 112, lines: [[ST, SC, 60, 88]], parts: { [DR]: [rockChorus, { vel: 108 }], [DL]: ['power8', { vel: 100, to: 8 }], [DRR]: ['rockDown', { vel: 94, to: 8 }], [CG]: ['egArp16', { vel: 74 }], [BA]: ['b8', { vel: 100, to: 8 }], [PI]: ['kbBroken', { vel: 78 }] } },
      { bars: outro, lines: [[SO, M.hook, 60, 98]], parts: { [CG]: ['cleanArp', { vel: 84 }], [BA]: ['bRoot', { vel: 82 }], [ST]: ['pad', { vel: 64 }], [DR]: [{ parts: { ride: 'x-x-x-x-x-x-x-x-', kick: 'X-------X-------' } }, { vel: 72, to: 4, crash: false }] } },
    ],
    endTempo: [1, 80],
  });
  // last chord: the whole band together
  const at = s.bars - 1, end = shift(chordsOf(['Cadd9']), 8);
  for (const [ti, p, v] of [[DL, 'rbPower', 94], [DRR, 'block1', 86], [BA, 'bRoot', 96], [PI, 'block1', 80], [ST, 'pad', 80]]) s.tracks[ti].notes.push(...generate({ track: s.tracks[ti], patternId: p, chords: end, startBar: at, nBars: 1, beats: 4, vel: v, humanize: false }));
  s.tracks[DR].notes.push({ t: at * BAR, d: 240, n: 49, v: 124 }, { t: at * BAR, d: 240, n: 36, v: 124 }, { t: at * BAR, d: 240, n: 57, v: 116 });
  s.tracks[SO].notes.push({ t: at * BAR, d: BAR - 60, n: 68, v: 104 });
  return finish(s);
}

// ---------- 3. warm Japanese piano ballad (E, 76 BPM): the piano is the star ----------
function pianoBallad() {
  const DR = 0, LH = 1, RH = 2, BA = 3, ST = 4, FL = 5, GL = 6;
  const L = ['F', 'F/G', 'Em', 'Am', 'Dm', 'C/E', 'F', 'G'];   // the 8-bar loop
  const intro = ['F F/G', 'Em Am', 'Dm C/E', 'F G'];
  const verse = L, chorus = L;
  const pre = ['Dm', 'C/E', 'F', 'G'];
  const lastChorus = L.concat(['F G', 'C']);
  const outro = ['F', 'F/G', 'Em Am', 'Dm G', 'C', 'C'];
  const M = {
    hook: ['6 - 5 3 5 - 6 -', '5 - 3 2 3 - . .', '2 - 3 5 3 - 2 1', '6 - - 5 5 - - -'],
    verse: ['. 3 3 5 6 - 5 3', '2 - - 1 2 - . .', '. 3 3 5 6 - 5 3', '3 - - - . . . .', '. 4 4 5 6 - 5 4', '3 - 2 1 - 2 3 -', '6 - 5 3 - 2 1 -', '2 - - - . . . .'],
    pre: ['. 6 6 5 6 - 8 -', '8 - - 5 8 - 10 -', '9 - - 8 9 - 10 -', '9 - - - 7 - 5 -'],
    chorus: ['8 - 8 9 10 - 9 8', '6 - - 5 6 - 8 -', '7 - - 5 7 - 10 -', '8 - - - 6 - 5 -', '6 - 8 9 - 10 9 8', '10 - - 9 10 - 12 -', '13 - 12 10 - 9 - 8', '9 - - - . . . .'],
    outro: ['6 - 5 3 5 - 6 -', '5 - 3 2 3 - . .', '2 - 3 5 3 - 2 1', '6 - - 5 5 - - -', '3 - 2 1 - - - -', '1 - - - - - - -'],
  };
  // a slow answering line for the chorus (C here, root 48 = strings, 60 = flute)
  const CL = ['8 - - - - - 6 -', '9 - - - - - - -', '7 - - - - - 5 -', '8 - - - - - 10 -', '9 - - - 6 - - -', '5 - - - 8 - - -', '6 - - - 8 - 10 -', '9 - - - 7 - - -'];
  // left hand with the sustain pedal: low arpeggios that ring into each other
  const lhVerse = { layers: ['R-F-O-T-O-F-R-F-'], legato: 1.7, center: 64 };
  const lhChorus = { layers: ['RFOTOFOTRFOTOFOT'], legato: 1.5, center: 64 };
  const lhIntro = { layers: ['R-------O-------', '....F-------F---'], legato: 1.2, center: 64 };
  const rhSoft = { layers: ['....c-------c---'], center: 71 };
  const rhChorus = { layers: ['c---c---c---c---'], center: 69 };
  const s = build({
    name: '데모 3 · 일본풍 피아노 발라드', bpm: 76, key: 4, root: 60, lead: RH,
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
      { bars: intro, lines: [[RH, M.hook, 72, 92]], parts: { [LH]: [lhIntro, { vel: 72 }] } },
      { bars: verse, mel: M.verse, melVel: 90, parts: { [LH]: [lhVerse, { vel: 70 }], [RH]: [rhSoft, { vel: 54 }] } },
      { bars: pre, mel: M.pre, melVel: 94, parts: { [LH]: [lhVerse, { vel: 74 }], [RH]: [rhSoft, { vel: 58 }], [ST]: ['strBuild', { vel: 64 }], [BA]: ['bRoot', { vel: 74 }] } },
      { bars: chorus, mel: M.chorus, melVel: 100, parts: { [LH]: [lhChorus, { vel: 74 }], [RH]: [rhChorus, { vel: 60 }], [ST]: ['pad', { vel: 70 }], [BA]: ['bBallad', { vel: 82 }], [DR]: ['ballad', { vel: 64 }] } },
      // interlude: the hook again, an octave up, with glockenspiel
      { bars: intro, lines: [[RH, M.hook, 72, 94], [GL, M.hook, 72, 76]], parts: { [LH]: [lhVerse, { vel: 72 }], [ST]: ['pad', { vel: 54 }] } },
      { bars: verse, mel: M.verse, melVel: 92, parts: { [LH]: [lhVerse, { vel: 72 }], [RH]: [rhSoft, { vel: 56 }], [BA]: ['bBalSync', { vel: 78 }], [ST]: ['pad', { vel: 52 }], [DR]: ['ballad', { vel: 60, crash: false }] } },
      { bars: pre, mel: M.pre, melVel: 96, fill: 'f-ballad', parts: { [LH]: [lhVerse, { vel: 76 }], [RH]: [rhSoft, { vel: 60 }], [ST]: ['strBuild', { vel: 70 }], [BA]: ['bBalSync', { vel: 80 }], [DR]: ['ballad', { vel: 64, fills: false, crash: false, to: 3 }] } },
      { bars: chorus, mel: M.chorus, melVel: 102, fill: 'f-break', lines: [[FL, CL, 72, 72], [GL, ['. . . . 6 - - -', '. . . . 5 - - -', '. . . . 7 - - -', '. . . . 6 - - -', '. . . . 6 - - -', '. . . . 5 - - -', '. . . . 8 - - -', '. . . . 9 - - -'], 72, 70]], parts: { [LH]: [lhChorus, { vel: 78 }], [RH]: [rhChorus, { vel: 62 }], [ST]: ['pad', { vel: 78 }], [BA]: ['bBallad', { vel: 86 }], [DR]: ['balladChorus', { vel: 74, to: 7 }] } },
      // quiet chorus: piano alone, then everyone
      { bars: chorus, mel: M.chorus, melVel: 88, parts: { [LH]: [lhVerse, { vel: 66 }] } },
      { bars: lastChorus, mel: M.chorus.slice(0, 7).concat(['9 - - - . . 5 6', '8 - 9 10 - 9 - 12', '8 - - - - - - -']), melVel: 106, lines: [[FL, M.chorus.slice(0, 7).concat(['9 - - - . . 5 6', '8 - 9 10 - 9 - 12', '8 - - - - - - -']), 60, 84], [ST, CL, 60, 84]],
        parts: { [LH]: [lhChorus, { vel: 80 }], [RH]: [rhChorus, { vel: 64 }], [ST]: ['pad', { vel: 62 }], [BA]: ['bModern', { vel: 88, to: 9 }], [DR]: ['balladRide', { vel: 78, to: 9 }] } },
      { bars: outro, lines: [[RH, M.outro, 72, 90]], parts: { [LH]: [lhIntro, { vel: 70 }], [ST]: ['pad', { vel: 60 }] } },
    ],
    endTempo: [2, 64],
  });
  return finish(s);
}

// ---------- 4. K-POP ballad, mid tempo (C minor, 84 BPM): strings that play real lines ----------
function stringBallad() {
  const DR = 0, PI = 1, BA = 2, VN = 3, VC = 4, PZ = 5, PAD = 6, LD = 7;
  const L = ['C', 'G/B', 'Am', 'Em/G', 'F', 'C/E', 'Dm', 'G'];   // the 8-bar loop
  const intro = ['F', 'C/E', 'Dm', 'G'];
  const verse = L, chorus = L, lastChorus = L;
  const pre = ['F', 'G/F', 'Em Am', 'Dm G'];
  const bridge = ['Am', 'Em/G', 'F', 'C/E', 'Dm', 'Em', 'F', 'Gsus4 G'];
  const outro = ['F', 'C/E', 'Dm G', 'C'];
  const R = 60;   // melody degrees in the loop's key (1 = tonic)
  const M = {
    verse: ['. 3 3 2 3 - 5 3', '2 - - 1 0 - . .', '. 3 3 2 3 - 6 5', '5 - - - . . . .', '. 4 4 3 4 - 6 5', '3 - 2 1 - . . 1', '2 - 1 2 4 - 6 4', '2 - - - . . . .'],
    pre: ['. 4 5 6 - 5 4 3', '5 - - 4 5 - 7 -', '7 - 5 3 6 - 8 -', '9 - - 8 7 - - .'],
    chorus: ['8 - 8 9 10 - 9 8', '9 - - 8 7 - 5 -', '8 - 8 7 8 - 10 8', '7 - - - . . 7 8', '11 - 10 9 - 8 9 11', '12 - - 11 10 - 9 -', '9 - 10 11 - 13 - 12', '12 - - - 11 - - -'],
    chorusEnd: ['9 - 10 11 - 13 - 12', '12 - - - - - . .'],
    bridge: ['. 6 8 9 - 8 6 5', '5 - - 3 5 - 7 -', '6 - 8 10 - 11 10 8', '10 - - - 8 - - .', '. 9 10 11 - 10 9 8', '10 - 9 10 - 12 - 10', '13 - 12 11 - 10 11 13', '12 - - - - - . .'],
  };
  const S = {   // violins
    intro: ['13 - - - 12 - 13 - 15 - - - 13 - 12 -', '12 - - - 10 - 12 - 15 - - - 14 - 12 -', '11 - 13 - 15 - 13 - 11 - 9 - 8 - 9 -', '7 - - - - - - - 5 6 7 8 9 - - -'],
    answer: ['. . . . . . . . . . . . . . . .', '. . . . . . . . . . 5 6 7 - - -', '. . . . . . . . . . . . . . . .', '. . . . . . . . 7 - 8 - 10 - - -',
      '. . . . . . . . . . . . . . . .', '. . . . . . . . . . 5 4 3 2 . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . 5 6 7 8 9 - - -'],
    counter: ['10 - - - - - - - 12 - - - 10 - - -', '12 - - - - - - - 14 - - - 12 - - -', '13 - - - - - - - 12 - - - 10 - - -', '14 - - - 12 - 10 - 9 - 8 - 7 - 5 -',
      '13 - - - - - - - 15 - - - 13 - - -', '12 - - - - - - - 10 - - - 12 - - -', '11 - - - 13 - - - 16 - - - 15 - - -', '14 - - - 12 - 14 - 16 - - - 12 - - -'],
    bridge: ['13 - - - - - - - 12 - - - - - - -', '12 - - - - - - - 14 - - - - - - -', '13 - - - - - - - 15 - - - - - - -', '15 - - - - - - - 12 - - - - - - -',
      '16 - - - - - - - 13 - - - - - - -', '14 - - - - - - - 12 - - - 10 - - -', '4 6 8 11 13 15 - - 13 11 8 6 4 - - -', '5 7 9 12 14 16 19 - - - - - - - - -'],
  };
  const cello = { bass: true, layers: ['R-------T---F---'], legato: 1 };
  const celloMove = { bass: true, layers: ['R---T---F---A---'], legato: 1 };
  const pizz = { layers: ['1...3...5...3...'], short: true, center: 64 };
  const s = build({
    name: '데모 4 · K-POP 미디엄 발라드', bpm: 84, key: -2, root: R, lead: LD,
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
      { bars: chorus, mel: M.chorus, melVel: 106, fill: 'f-break', lines: [[VN, S.counter, R, 94]], parts: { [PI]: ['bChorus', { vel: 86 }], [VC]: [celloMove, { vel: 86 }], [PAD]: ['pad', { vel: 80 }], [BA]: ['bKballad', { vel: 90 }], [DR]: ['kballadChorus', { vel: 82, to: 7 }], [PZ]: [pizz, { vel: 70, from: 4 }] } },
      { bars: bridge, mel: M.bridge, melVel: 104, lines: [[VN, S.bridge, R, 96]], fill: 'f-2h3', parts: { [PI]: ['kbBroken', { vel: 82 }], [VC]: [celloMove, { vel: 84 }], [PAD]: ['strBuild', { vel: 84 }], [BA]: ['bRoot', { vel: 82, from: 4 }], [DR]: ['balladRide', { vel: 78, from: 4, to: 7 }] } },
      { bars: lastChorus, shift: 1, mel: M.chorus.slice(0, 6).concat(M.chorusEnd), melVel: 112, lines: [[VN, S.counter, R, 100]],
        parts: { [PI]: ['bChorus', { vel: 90 }], [VC]: [celloMove, { vel: 90 }], [PAD]: ['pad', { vel: 86 }], [BA]: ['bKballad', { vel: 94 }], [DR]: ['kballadChorus', { vel: 88 }], [PZ]: [pizz, { vel: 76 }] } },
      { bars: outro, shift: 1, lines: [[VN, S.intro, R, 88]], parts: { [PI]: ['kbWide', { vel: 70 }], [VC]: [cello, { vel: 74 }], [PAD]: ['pad', { vel: 62 }] } },
    ],
    endTempo: [2, 70],
  });
  return finish(s);
}

export const DEMOS = [
  { id: 'idol', name: '데모 1 · 일본 아이돌 팝 (크리스마스)', desc: '밝은 아이돌 팝에 썰매방울·글로켄·첼레스타, 콜앤리스폰스 후렴, 반음 전조 · 168 BPM', make: idolPop },
  { id: 'rock', name: '데모 2 · J-POP 록 발라드', desc: '클린·디스토션 기타, 기타 솔로, 록 발라드 드럼 · 92 BPM', make: rockBallad },
  { id: 'piano', name: '데모 3 · 일본풍 피아노 발라드', desc: '왼손 아르페지오 + 오른손 멜로디로 치는 피아노가 주인공 · 76 BPM', make: pianoBallad },
  { id: 'strings', name: '데모 4 · K-POP 미디엄 발라드', desc: '바이올린 대선율·응답, 첼로, 피치카토, 스트링 스웰 · 84 BPM', make: stringBallad },
];
export const demoSong = (id = 'idol') => (DEMOS.find(d => d.id === id) || DEMOS[0]).make();
