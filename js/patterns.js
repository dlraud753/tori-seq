// "샘플 추가": chord progressions -> accompaniment, and drum grooves with fills.
// All patterns here are written for Tori Sequencer (rule based, no recorded loops).
// To add a pattern, add an entry to DRUM_PATTERNS or CHORD_PATTERNS below.
import { PPQ } from './song.js';

// ---------- chords ----------
export const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
// quality -> intervals above the root
export const QUALITIES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8],
  sus4: [0, 5, 7], sus2: [0, 2, 7], '7sus4': [0, 5, 7, 10], add9: [0, 4, 7, 14],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], mM7: [0, 3, 7, 11],
};
export const QUALITY_BUTTONS = ['', 'm', '7', 'M7', 'm7', 'dim', 'aug', 'sus4', 'sus2', 'add9', '6', 'm7b5', '9', 'dim7', '7sus4', 'm6'];
export const qualityLabel = q => q === '' ? '메이저' : q.replace('b5', '♭5');
export const chordName = c => ROOTS[c.r] + c.q.replace('b5', '♭5') + (c.b != null && c.b !== c.r ? '/' + ROOTS[c.b] : '');

// read "C#m7/G", "Bbmaj7", "F#ø" … (for typing chords)
export function parseChord(s) {
  const m = /^\s*([A-Ga-g])([#♯b♭]?)(.*?)(?:\/([A-Ga-g])([#♯b♭]?))?\s*$/.exec(s || '');
  if (!m) return null;
  const pc = (l, acc) => (({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[l.toUpperCase()] + (acc === '#' || acc === '♯' ? 1 : acc === 'b' || acc === '♭' ? -1 : 0) + 12) % 12;
  let q = m[3].replace(/maj/i, 'M').replace(/min/, 'm').replace('ø', 'm7b5').replace('°', 'dim').replace('+', 'aug').replace('♭', 'b').replace('-', 'm');
  if (q === 'M') q = '';
  if (!(q in QUALITIES)) return null;
  return { r: pc(m[1], m[2]), q, b: m[4] ? pc(m[4], m[5]) : null };
}

// progressions in a key: [semitones above the key root, quality]; a bar can hold several chords
const P = (...bars) => bars.map(b => Array.isArray(b[0]) ? b : [b]);
export const PROGRESSIONS = [
  { name: '팝 · I–V–vi–IV', bars: P([0, ''], [7, ''], [9, 'm'], [5, '']) },
  { name: '감성 · vi–IV–I–V', bars: P([9, 'm'], [5, ''], [0, ''], [7, '']) },
  { name: '50년대 · I–vi–IV–V', bars: P([0, ''], [9, 'm'], [5, ''], [7, '']) },
  { name: '캐논 (8마디)', bars: P([0, ''], [7, ''], [9, 'm'], [4, 'm'], [5, ''], [0, ''], [5, ''], [7, '']) },
  { name: '왕도 진행 · IV–V–iii–vi', bars: P([5, 'M7'], [7, '7'], [4, 'm7'], [9, 'm']) },
  { name: '재즈 · ii–V–I', bars: P([2, 'm7'], [7, '7'], [0, 'M7'], [0, 'M7']) },
  { name: '재즈 턴어라운드 · I–vi–ii–V', bars: P([0, 'M7'], [9, 'm7'], [2, 'm7'], [7, '7']) },
  { name: '블루스 (8마디)', bars: P([0, '7'], [5, '7'], [0, '7'], [0, '7'], [5, '7'], [5, '7'], [0, '7'], [7, '7']) },
  { name: '록 · I–♭VII–IV–I', bars: P([0, ''], [10, ''], [5, ''], [0, '']) },
  { name: '단조 · i–VI–III–VII', bars: P([0, 'm'], [8, ''], [3, ''], [10, '']) },
  { name: '단조 · i–iv–v–i', bars: P([0, 'm'], [5, 'm'], [7, 'm'], [0, 'm']) },
  { name: '단조 발라드 · i–♭VII–♭VI–V', bars: P([0, 'm'], [10, ''], [8, ''], [7, '7']) },
  { name: '한 마디 두 코드 · I V | vi IV', bars: P([[0, ''], [7, '']], [[9, 'm'], [5, '']]) },
  { name: '시티팝 · IVM7–iii7–vi7–V', bars: P([5, 'M7'], [4, 'm7'], [9, 'm7'], [[2, 'm7'], [7, '7']]) },
];
export function progressionIn(key, prog, nBars) {
  const out = [];
  for (let i = 0; i < nBars; i++) out.push(prog.bars[i % prog.bars.length].map(([s, q]) => ({ r: (key + s) % 12, q, b: null })));
  return out;
}

// ---------- drum patterns ----------
// one line per sound; a bar is 16 steps (16th notes) or 12 (triplet 8ths).
// X = accent, x = normal, o = soft, g = ghost, - = rest
const DR = { kick: 36, snare: 38, rim: 37, clap: 39, hat: 42, pedal: 44, ohat: 46, ride: 51, bell: 53, crash: 49, tom1: 50, tom2: 47, tom3: 43, tamb: 54, cow: 56, shaker: 70, clave: 75 };
const FILLS = {
  snare: { from: 12, parts: { snare: 'xxXX' } },
  toms: { from: 8, parts: { snare: 'x-x-', tom1: '----xx', tom2: '------x', tom3: '-------X' } },
  roll: { from: 8, parts: { snare: 'oxoxxxXX' } },
  funk: { from: 12, parts: { snare: 'g-x-', tom2: '--x-', tom3: '---X', kick: '---x' } },
  trip: { from: 9, parts: { snare: 'xx', tom2: '--x' } },
  jazz: { from: 6, parts: { snare: '-g-x-x', kick: '-----X' } },
  edm: { from: 8, parts: { snare: 'xxxxxxXX', kick: 'x---x---' } },
};
export const DRUM_PATTERNS = [
  { id: 'rock8', name: '록 8비트', genre: '록/팝', fill: 'toms', parts: { kick: 'X-------X-x-----', snare: '----X-------X---', hat: 'x-x-x-x-x-x-x-x-' } },
  { id: 'pop16', name: '팝 16비트', genre: '록/팝', fill: 'snare', parts: { kick: 'X-----x-X-------', snare: '----X-------X---', hat: 'xoxoxoxoxoxoxoxo' } },
  { id: 'ballad', name: '발라드', genre: '록/팝', fill: 'roll', parts: { kick: 'X-------x-x-----', rim: '----x-------x---', hat: 'x-o-x-o-x-o-x-o-' } },
  { id: 'half', name: '하프타임 록', genre: '록/팝', fill: 'toms', parts: { kick: 'X-----x---x-----', snare: '--------X-------', hat: 'x-x-x-x-x-x-x-x-' } },
  { id: 'metal', name: '메탈 (투베이스)', genre: '록/팝', fill: 'toms', parts: { kick: 'xxxxxxxxxxxxxxxx', snare: '----X-------X---', ride: 'x---x---x---x---' } },
  { id: 'disco', name: '디스코', genre: '댄스', fill: 'snare', parts: { kick: 'X---X---X---X---', snare: '----X-------X---', hat: 'x-o-x-o-x-o-x-o-', ohat: '--x---x---x---x-' } },
  { id: 'house', name: '하우스 / EDM', genre: '댄스', fill: 'edm', parts: { kick: 'X---X---X---X---', clap: '----X-------X---', ohat: '--x---x---x---x-', shaker: 'oxooxoooxoooooxo' } },
  { id: 'funk', name: '펑크', genre: '펑크/R&B', fill: 'funk', parts: { kick: 'X--x--x---X--x--', snare: '----X--g-g--X--g', hat: 'Xxxxxxxxxxxxxxxx' } },
  { id: 'rnb', name: 'R&B 그루브', genre: '펑크/R&B', fill: 'snare', swing: 0.25, parts: { kick: 'X-----x-x--x----', snare: '----X-------X---', hat: 'x-xxx-x-x-xxx-x-' } },
  { id: 'boombap', name: '힙합 붐뱁', genre: '힙합', fill: 'snare', swing: 0.35, parts: { kick: 'X------x--X-----', snare: '----X-------X---', hat: 'x-x-x-x-x-x-x-x-' } },
  { id: 'trap', name: '트랩', genre: '힙합', fill: 'edm', parts: { kick: 'X------X--X-----', clap: '--------X-------', hat: 'x-x-x-xxx-x-xxxx', ohat: '-------------x--' } },
  { id: 'shuffle', name: '셔플', genre: '블루스/재즈', steps: 12, fill: 'trip', parts: { kick: 'X-----X-----', snare: '---X-----X--', hat: 'x-xx-xx-xx-x' } },
  { id: 'swing', name: '재즈 스윙 (라이드)', genre: '블루스/재즈', steps: 12, fill: 'jazz', parts: { ride: 'x--x-xx--x-x', pedal: '---x-----x--', kick: 'o-----o-----', snare: '-------g----' } },
  { id: 'bossa', name: '보사노바', genre: '라틴/월드', fill: 'snare', parts: { kick: 'X--xX--xX--xX--x', rim: 'x--x--x---x--x--', hat: 'oooooooooooooooo' } },
  { id: 'reggae', name: '레게 원드롭', genre: '라틴/월드', fill: 'snare', parts: { kick: '--------X-------', rim: '--------X-------', hat: 'x-x-x-x-x-x-x-x-' } },
  { id: 'latin', name: '라틴 (카우벨)', genre: '라틴/월드', fill: 'toms', parts: { kick: 'X--x--x-X--x--x-', cow: 'x-x-xx-xx-x-xx-x', clave: 'x--x---x--x-x---', hat: 'oooooooooooooooo' } },
  { id: 'waltz', name: '왈츠 (3/4)', genre: '기타', beats: 3, fill: 'snare', parts: { kick: 'X-----------', snare: '----x---x---', hat: 'x-x-x-x-x-x-' } },
];

// ---------- accompaniment patterns ----------
// layers of 16 steps (or the bar's length). Each hit lasts until the next hit, '-' holds, '.' is a rest.
// C chord (c soft), 1-6 arpeggio tone, D/U strum down/up, R root, F fifth, O root an octave up,
// A approach to the next chord, W walking bass note, T third.
export const CHORD_PATTERNS = [
  { id: 'block1', name: '블록 코드 (온음표)', genre: '피아노', layers: ['C---------------'] },
  { id: 'block4', name: '블록 코드 (4분)', genre: '피아노', layers: ['C---c---C---c---'] },
  { id: 'ballad', name: '발라드 피아노', genre: '피아노', layers: ['R-------F-------', '....c---c---c---'], center: 64 },
  { id: 'arpUp', name: '아르페지오 ↑ (8분)', genre: '피아노', layers: ['1-2-3-4-1-2-3-4-'] },
  { id: 'arpUD', name: '아르페지오 ↑↓ (16분)', genre: '피아노', layers: ['1234543212345432'] },
  { id: 'broken', name: '분산 화음 (알베르티)', genre: '피아노', layers: ['1-3-2-3-1-3-2-3-'] },
  { id: 'gospel', name: '싱코페이션 컴핑', genre: '피아노', layers: ['R-------R-------', '..c--.c...c--.c.'] },
  { id: 'strum8', name: '기타 스트럼 (8비트)', genre: '기타', guitar: true, layers: ['D---D-U---U-D-U-'] },
  { id: 'strum16', name: '기타 스트럼 (16비트)', genre: '기타', guitar: true, layers: ['D-DUD-DU-UDUD-DU'] },
  { id: 'finger', name: '핑거 피킹', genre: '기타', guitar: true, layers: ['1-3-2-4-1-3-2-4-'] },
  { id: 'cutting', name: '펑크 커팅', genre: '기타', guitar: true, short: true, layers: ['c..c..c.c..c.c..'] },
  { id: 'skank', name: '레게 스캥크', genre: '기타', short: true, layers: ['..c...c...c...c.'] },
  { id: 'bossa', name: '보사노바 컴핑', genre: '기타', guitar: true, layers: ['R-----F-R-----F-', 'c..c..c...c..c..'] },
  { id: 'pad', name: '패드 / 스트링 (길게)', genre: '패드', layers: ['C---------------'], center: 67, legato: 1.02 },
  { id: 'padPulse', name: '패드 8분 펄스', genre: '패드', layers: ['c-c-c-c-c-c-c-c-'], center: 67 },
  { id: 'waltz', name: '왈츠 반주 (3/4)', genre: '피아노', layers: ['R-----------', '....c---c---'] },
  { id: 'bRoot', name: '베이스: 루트 (온음표)', genre: '베이스', bass: true, layers: ['R---------------'] },
  { id: 'b8', name: '베이스: 8비트 루트', genre: '베이스', bass: true, layers: ['R-R-R-R-R-R-R-R-'] },
  { id: 'b15', name: '베이스: 루트–5도', genre: '베이스', bass: true, layers: ['R---F---R---F---'] },
  { id: 'bOct', name: '베이스: 옥타브 (디스코)', genre: '베이스', bass: true, short: true, layers: ['R-O-R-O-R-O-R-O-'] },
  { id: 'bWalk', name: '베이스: 워킹 (재즈)', genre: '베이스', bass: true, layers: ['W---W---W---W---'] },
  { id: 'bFunk', name: '베이스: 펑크', genre: '베이스', bass: true, short: true, layers: ['R..R..O.R.F.R..A'] },
  { id: 'bSyn', name: '베이스: 신스 16분', genre: '베이스', bass: true, short: true, layers: ['RRRRRRRRRRRRRRRR'] },
  { id: 'bBallad', name: '베이스: 발라드 (루트+경과음)', genre: '베이스', bass: true, layers: ['R-------T---A---'] },
];

// a sensible first pattern for a track's instrument
export function defaultPattern(track) {
  if (track.drum) return 'rock8';
  const p = track.program;
  if (p >= 32 && p <= 39) return 'b8';
  if (p >= 24 && p <= 31) return 'strum8';
  if ((p >= 40 && p <= 55) || (p >= 88 && p <= 95)) return 'pad';
  return 'ballad';
}

// ---------- generation ----------
const rnd = (a) => (Math.random() * 2 - 1) * a;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// split a bar between its chords on beat boundaries
function chordSpans(bar, beats, bt) {
  const k = bar.length, beat = PPQ;
  if (!k) return [];
  let lens;
  if (k <= beats) { const base = Math.floor(beats / k), extra = beats - base * k; lens = Array.from({ length: k }, (_, i) => (base + (i < extra ? 1 : 0)) * beat); }
  else lens = Array.from({ length: k }, () => bt / k);
  const out = []; let t = 0;
  bar.forEach((c, i) => { out.push({ t, end: i === k - 1 ? bt : t + lens[i], c }); t += lens[i]; });
  return out;
}

// close voicing near `center`, moving as little as possible from the previous one
function voice(c, center, prev) {
  let pcs = [...new Set(QUALITIES[c.q].map(i => (c.r + i) % 12))];
  if (pcs.length > 4) pcs = pcs.filter(p => p !== (c.r + 7) % 12);
  let best = null, score = 1e9;
  for (let inv = 0; inv < pcs.length; inv++) {
    const order = pcs.slice(inv).concat(pcs.slice(0, inv));
    for (let base = center - 12; base <= center + 6; base++) {
      if (((base % 12) + 12) % 12 !== order[0]) continue;
      const notes = [base]; for (let i = 1; i < order.length; i++) { let n = order[i]; while (n <= notes[i - 1]) n += 12; notes.push(n); }
      const mean = notes.reduce((a, b) => a + b, 0) / notes.length;
      let s = Math.abs(mean - center) * 1.5;
      if (prev && prev.length) s = notes.reduce((a, n) => a + Math.min(...prev.map(p => Math.abs(p - n))), 0) + Math.abs(mean - center) * 0.5;
      if (s < score) { score = s; best = notes; }
    }
  }
  return best;
}
const near = (pc, center, lo, hi) => { let n = center - 6 + ((pc - (center - 6)) % 12 + 12) % 12; while (n < lo) n += 12; while (n > hi) n -= 12; return n; };
const bassOf = c => c.b != null ? c.b : c.r;
// guitar: open-ish 5-6 string voicing
function guitarVoice(c) {
  const ints = QUALITIES[c.q], r = near(bassOf(c), 45, 40, 52);
  const notes = [r];
  let cur = r;
  const want = [(c.r + 7) % 12, c.r, (c.r + (ints.find(i => i === 3 || i === 4) ?? ints[1])) % 12, (c.r + (ints.find(i => i >= 9 && i <= 11) ?? 7)) % 12, c.r];
  for (const pc of want) { let n = cur + 1; while ((n % 12 + 12) % 12 !== pc) n++; if (n > 76) break; notes.push(n); cur = n; }
  return notes.slice(0, 6);
}
function arpTones(c, center) {
  const ints = QUALITIES[c.q].filter(i => i < 12);
  const r = near(bassOf(c), center - 12, center - 18, center - 6);
  const top = ints.map(i => near((c.r + i) % 12, center, center - 6, center + 8)).sort((a, b) => a - b);
  return [r, ...top, ...top.map(n => n + 12)].filter((n, i, a) => a.indexOf(n) === i);
}

export function generate({ track, patternId, chords, startBar, nBars, beats, vel = 90, humanize = true, fills = true, crash = true, octave = 0 }) {
  const bt = beats * PPQ, step = PPQ / 4, notes = [];
  const add = (t, d, n, v) => {
    if (humanize) { t += Math.round(rnd(track.drum ? 6 : 10)); v += Math.round(rnd(8)); }
    notes.push({ t: Math.max(startBar * bt, Math.round(t)), d: Math.max(20, Math.round(d)), n: clamp(Math.round(n), 0, 127), v: clamp(Math.round(v), 1, 127) });
  };
  if (track.drum) {
    const p = DRUM_PATTERNS.find(x => x.id === patternId) || DRUM_PATTERNS[0];
    const n = p.steps || 16, per = PPQ / (n / 4);
    for (let b = 0; b < nBars; b++) {
      const t0 = (startBar + b) * bt, last = b === nBars - 1 || (b + 1) % 4 === 0;
      const fill = fills && last && nBars > 1 ? FILLS[p.fill] : null;
      const total = Math.round(bt / per);
      if (crash && (b === 0 || (fills && b % 4 === 0))) add(t0, PPQ, DR.crash, vel + 10);
      for (const [part, pat] of Object.entries(p.parts)) {
        for (let s = 0; s < total; s++) {
          if (fill && s >= fill.from && part !== 'hat' && part !== 'ride' && part !== 'shaker') continue;
          const ch = pat[s % pat.length];
          if (ch === '-' || ch === undefined) continue;
          if (b === 0 && s === 0 && crash && (part === 'hat' || part === 'ride')) continue;
          let t = t0 + s * per;
          if (p.swing && s % 2 === 1 && n === 16) t += p.swing * per;
          add(t, per * 0.9, DR[part], vel + ({ X: 25, x: 5, o: -20, g: -45 })[ch]);
        }
      }
      if (fill) for (const [part, pat] of Object.entries(fill.parts)) for (let i = 0; i < pat.length; i++) {
        const ch = pat[i]; if (ch === '-') continue;
        const s = fill.from + i; if (s >= total) break;
        add(t0 + s * per, per * 0.9, DR[part], vel + ({ X: 25, x: 5, o: -20, g: -45 })[ch]);
      }
    }
    return notes;
  }
  const p = CHORD_PATTERNS.find(x => x.id === patternId) || CHORD_PATTERNS[0];
  const center = (p.center || (p.bass ? 40 : 60)) + octave * 12;
  const spans = [];
  for (let b = 0; b < nBars; b++) for (const sp of chordSpans(chords[b % chords.length] || [], beats, bt)) spans.push({ t: (startBar + b) * bt + sp.t, end: (startBar + b) * bt + sp.end, c: sp.c });
  const spanAt = t => spans.find(s => t >= s.t && t < s.end);
  const nextChord = t => { const i = spans.findIndex(s => t >= s.t && t < s.end); return (spans[i + 1] || spans[i] || {}).c; };
  let prevVoice = null;
  const voices = new Map();
  const voiceFor = sp => { if (!voices.has(sp)) { const v = p.guitar ? guitarVoice(sp.c) : voice(sp.c, center, prevVoice); voices.set(sp, v); prevVoice = v; } return voices.get(sp); };
  const bassNote = (pc, oct = 0) => near(pc, (p.bass ? center : center - 24), (p.bass ? 28 : 33), (p.bass ? 52 : 57)) + oct;
  for (const layer of p.layers) {
    const L = layer.length, total = Math.round(bt / step);
    // hits: [startTick, endTick, char]
    for (let b = 0; b < nBars; b++) {
      const t0 = (startBar + b) * bt;
      const hits = [];
      for (let s = 0; s < total; s++) {
        const ch = layer[s % L];
        if (ch === '-' ) continue;
        if (hits.length && hits[hits.length - 1].end == null) hits[hits.length - 1].end = t0 + s * step;
        if (ch === '.') continue;
        hits.push({ t: t0 + s * step, end: null, ch });
      }
      if (hits.length && hits[hits.length - 1].end == null) hits[hits.length - 1].end = t0 + bt;
      // a chord change inside a held note: end it there and strike again
      const split = [];
      for (const h of hits) {
        let t = h.t;
        while (t < h.end) { const sp = spanAt(t); if (!sp) break; const e = Math.min(h.end, sp.end); split.push({ ...h, t, end: e, sp }); t = e; }
      }
      for (const h of split) {
        let len = (h.end - h.t) * (p.legato || 0.94);
        if (p.short) len = Math.min(len, step * 0.8);
        const c = h.sp.c, ch = h.ch, accent = h.t === t0 ? 8 : 0;
        if (ch === 'C' || ch === 'c') voiceFor(h.sp).forEach((n, i) => add(h.t + i * 3, len, n, vel + accent + (ch === 'c' ? -15 : 0) - i * 2));
        else if (ch === 'D' || ch === 'U') {
          const vs = voiceFor(h.sp), order = ch === 'D' ? vs : vs.slice(-4).reverse();
          order.forEach((n, i) => add(h.t + i * 14, len - i * 14, n, vel + accent + (ch === 'U' ? -18 : 0) - i * 2));
        } else if (/[1-6]/.test(ch)) {
          const tones = p.guitar ? voiceFor(h.sp) : arpTones(c, center);
          add(h.t, Math.max(len, step * 2), tones[(+ch - 1) % tones.length], vel + accent - 5);
        } else if (ch === 'R') add(h.t, len, bassNote(bassOf(c)), vel + accent + 5);
        else if (ch === 'O') add(h.t, len, bassNote(bassOf(c)) + 12, vel + accent - 5);
        else if (ch === 'F') add(h.t, len, bassNote((c.r + 7) % 12), vel + accent);
        else if (ch === 'T') add(h.t, len, bassNote((c.r + QUALITIES[c.q][1]) % 12), vel + accent - 5);
        else if (ch === 'A') { const nc = nextChord(h.t) || c, tgt = bassNote(bassOf(nc)); add(h.t, len, tgt + (Math.random() < 0.5 ? -1 : 1), vel + accent - 5); }
        else if (ch === 'W') {
          // walking: root on the chord's first beat, chord tones in between, approach note before a change
          const beatIn = Math.round((h.t - h.sp.t) / PPQ), beatsLeft = Math.round((h.sp.end - h.t) / PPQ);
          const root = bassNote(bassOf(c)), ints = QUALITIES[c.q];
          let n;
          if (beatIn === 0) n = root;
          else if (beatsLeft === 1) { const nc = nextChord(h.t) || c; const tgt = bassNote(bassOf(nc)); n = tgt + (tgt > root ? -1 : 1); }
          else n = root + [ints[1], 7, ints[ints.length - 1] % 12, 12][(beatIn - 1) % 4];
          add(h.t, len, n, vel + (beatIn === 0 ? 8 : 0));
        }
      }
    }
  }
  return notes;
}
