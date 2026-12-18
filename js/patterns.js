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
  { name: 'J-POP 왕도 (8마디) · IV–V–iii–vi–IV–V–I', bars: P([5, 'M7'], [7, '7'], [4, 'm7'], [9, 'm'], [5, 'M7'], [7, '7'], [0, ''], [0, '']) },
  { name: 'J-POP 소울 · IVM7–III7–vi7–v7 I7', bars: P([5, 'M7'], [4, '7'], [9, 'm7'], [[7, 'm7'], [0, '7']]) },
  { name: 'J-POP 고양감 · vi–IV–V–I', bars: P([9, 'm7'], [5, 'M7'], [7, ''], [0, '']) },
  { name: 'J-POP 애니 (8마디) · IV–V–iii–vi–ii–V–I', bars: P([5, ''], [7, ''], [4, 'm'], [9, 'm'], [2, 'm7'], [7, ''], [0, ''], [[5, ''], [7, '']]) },
  { name: 'J-POP · I–V–vi–iii–IV–I–IV–V', bars: P([0, ''], [7, ''], [9, 'm'], [4, 'm'], [5, ''], [0, ''], [5, ''], [7, '']) },
  { name: 'K-POP 발라드 (8마디) · 베이스 내려가기', bars: P([0, ''], [7, '', 11], [9, 'm'], [0, '', 7], [5, ''], [0, '', 4], [2, 'm7'], [[7, 'sus4'], [7, '']]) },
  { name: 'K-POP 발라드 · IM7–iii7–vi7–IVM7', bars: P([0, 'M7'], [4, 'm7'], [9, 'm7'], [5, 'M7']) },
  { name: 'K-POP 발라드 후렴 · IV–V–iii–vi–ii–V–I', bars: P([5, 'M7'], [7, ''], [4, 'm7'], [9, 'm7'], [2, 'm7'], [7, '7sus4'], [0, ''], [0, '']) },
  { name: 'K-POP 발라드 · I–V/VII–vi–IV', bars: P([0, 'add9'], [7, '', 11], [9, 'm7'], [5, 'M7']) },
  { name: '시티팝 · IVM7–iii7–vi7–V', bars: P([5, 'M7'], [4, 'm7'], [9, 'm7'], [[2, 'm7'], [7, '7']]) },
  { name: 'J-POP 보카로 · vi–IV–V–iii', bars: P([9, 'm7'], [5, 'M7'], [7, ''], [4, 'm7']) },
  { name: 'J-POP 하강 클리셰 (8마디) · 베이스 반음씩', bars: P([0, ''], [0, '', 11], [0, '7', 10], [5, '', 9], [5, 'm', 8], [0, '', 7], [2, 'm7'], [7, '7']) },
  { name: 'J-POP 애틋함 · IV–iv–iii–vi (서브도미넌트 마이너)', bars: P([5, 'M7'], [5, 'm6'], [4, 'm7'], [9, 'm7']) },
  { name: 'J-POP 프리코러스 · ii–iii–IV–V', bars: P([2, 'm7'], [4, 'm7'], [5, 'M7'], [[7, 'sus4'], [7, '']]) },
  { name: 'J-POP 후렴 (8마디) · IV–V–III7–vi 세컨더리', bars: P([5, 'M7'], [7, '7'], [4, '7'], [9, 'm7'], [2, 'm7'], [7, '7'], [0, ''], [[5, ''], [7, '']]) },
  { name: '애니 클라이맥스 · ♭VI–♭VII–I (동주조 차용)', bars: P([5, ''], [7, ''], [[8, ''], [10, '']], [0, '']) },
  { name: '펑크 J-POP · ii7–V7–iii7–vi7', bars: P([2, 'm9'], [7, '9'], [4, 'm7'], [9, 'm7']) },
  { name: '반음 전조 준비 (8마디) · 마지막에 새 키의 V7', bars: P([0, ''], [7, ''], [9, 'm'], [4, 'm'], [5, ''], [7, ''], [5, 'M7'], [[7, 'sus4'], [8, '7']]) },
];
export function progressionIn(key, prog, nBars) {
  const out = [];
  for (let i = 0; i < nBars; i++) out.push(prog.bars[i % prog.bars.length].map(([s, q, b]) => ({ r: (key + s) % 12, q, b: b == null ? null : (key + b) % 12 })));
  return out;
}

// ---------- drum patterns ----------
// one line per sound; a bar is 16 steps (16th notes) or 12 (triplet 8ths).
// X = accent, x = normal, o = soft, g = ghost, - = rest
const DR = { kick: 36, snare: 38, rim: 37, clap: 39, hat: 42, pedal: 44, ohat: 46, ride: 51, bell: 53, crash: 49, tom1: 50, tom2: 47, tom3: 43, tamb: 54, cow: 56, shaker: 70, clave: 75, jingle: 83 };
const FILLS = {
  snare: { from: 12, parts: { snare: 'xxXX' } },
  toms: { from: 8, parts: { snare: 'x-x-', tom1: '----xx', tom2: '------x', tom3: '-------X' } },
  roll: { from: 8, parts: { snare: 'oxoxxxXX' } },
  funk: { from: 12, parts: { snare: 'g-x-', tom2: '--x-', tom3: '---X', kick: '---x' } },
  trip: { from: 9, parts: { snare: 'xx', tom2: '--x' } },
  jazz: { from: 6, parts: { snare: '-g-x-x', kick: '-----X' } },
  edm: { from: 8, parts: { snare: 'xxxxxxXX', kick: 'x---x---' } },
  build: { from: 0, parts: { snare: 'x---x---x-x-xxxx', kick: 'x---x---x---x---' } },
  fullToms: { from: 4, parts: { snare: 'x-x-', tom1: '----x-x-', tom2: '--------x-x-', tom3: '------------xX' } },
  traproll: { from: 8, parts: { hat: 'xxxxxxxx', snare: '----x-xX', kick: 'x-------' } },
  disco: { from: 12, parts: { snare: 'x-x-', ohat: '---X', kick: 'x---' } },
  hiphop: { from: 12, parts: { snare: '-x-X', kick: 'x-x-' } },
  latin: { from: 8, parts: { tom1: 'x-x-', tom2: '----x-', tom3: '------x-', cow: 'x---x---' } },
  half: { from: 8, parts: { snare: 'x--x--x-', tom3: '--x--x-X' } },
  balladTom: { from: 10, parts: { snare: 'ox', tom1: '--x', tom2: '---x', tom3: '----xX' } },
  rbBuild: { from: 0, parts: { snare: 'x-x-x-x-xxxxxxXX', kick: 'x---x---x---x---' } },
  kb128: { from: 6, parts: { snare: 'oox', tom2: '---xx', tom3: '-----X' } },
  rb128: { from: 6, parts: { snare: 'xxx', tom2: '---xx', tom3: '-----X' } },
  jpop: { from: 8, parts: { snare: 'xxxx', tom1: '----xx', tom2: '------xX' } },
  kime: { from: 10, parts: { kick: 'X--X--', snare: 'X--X--', crash: 'X--X--' } },
  // 2拍3連: three even hits over the last two beats
  h3: { from: 8, tuplet: 3, stopAll: true, parts: { kick: 'XXX', snare: 'XXX', crash: 'XXX' } },
  // hit on beat 4 and stop dead (a break before a quiet section)
  brk: { from: 12, stopAll: true, parts: { kick: 'X', snare: 'X', crash: 'X' } },
};
// fills as their own one-bar patterns: the groove, then the fill
export const DRUM_FILLS = [
  { id: 'f-ballad', name: '발라드 탐 필 (부드럽게)', genre: '발라드', base: 'ballad', fill: 'balladTom' },
  { id: 'f-ballad-roll', name: '발라드 스네어 롤', genre: '발라드', base: 'balladChorus', fill: 'roll' },
  { id: 'f-jpop', name: 'J-POP 16분 필', genre: 'J-POP', base: 'jpop16', fill: 'jpop' },
  { id: 'f-kime', name: 'J-POP 키메 (딱딱 맞추기)', genre: 'J-POP', base: 'jpop8', fill: 'kime' },
  { id: 'f-kb128', name: 'K-POP 발라드 셋잇단 필', genre: '발라드', base: 'kballad128', fill: 'kb128' },
  { id: 'f-2h3', name: 'J-POP 2拍3連 키메 (셋잇단 딱딱딱)', genre: 'J-POP', base: 'jpop8', fill: 'h3' },
  { id: 'f-break', name: 'J-POP 브레이크 (치고 멈추기)', genre: 'J-POP', base: 'jpop8', fill: 'brk' },
  { id: 'f-voca', name: '보카로 16분 필', genre: 'J-POP', base: 'voca16', fill: 'jpop' },
  { id: 'f-jband', name: 'J-POP 밴드 필', genre: 'J-POP', base: 'jpopBand', fill: 'jpop' },
  { id: 'f-rb-build', name: '록 발라드 빌드업', genre: '록 발라드', base: 'rockBallad8', fill: 'rbBuild' },
  { id: 'f-rb-128', name: '록 발라드 12/8 탐 필', genre: '록 발라드', base: 'rockBallad', fill: 'rb128' },
  { id: 'f-rock-toms', name: '록 탐 돌리기', genre: '록/팝', base: 'rock8', fill: 'toms' },
  { id: 'f-rock-snare', name: '록 스네어 16분', genre: '록/팝', base: 'rock8', fill: 'snare' },
  { id: 'f-rock-roll', name: '록 스네어 롤 (점점 세게)', genre: '록/팝', base: 'pop16', fill: 'roll' },
  { id: 'f-rock-full', name: '록 한 마디 탐 필', genre: '록/팝', base: 'rock8', fill: 'fullToms' },
  { id: 'f-half', name: '록 하프타임 필', genre: '록/팝', base: 'half', fill: 'half' },
  { id: 'f-dance-build', name: '댄스 빌드업 (스네어 몰아치기)', genre: '댄스', base: 'house', fill: 'build' },
  { id: 'f-dance-edm', name: '댄스 EDM 스네어 롤', genre: '댄스', base: 'house', fill: 'edm' },
  { id: 'f-disco', name: '댄스 디스코 오픈햇', genre: '댄스', base: 'disco', fill: 'disco' },
  { id: 'f-funk', name: '펑크 고스트 필', genre: '펑크/R&B', base: 'funk', fill: 'funk' },
  { id: 'f-rnb', name: 'R&B 필', genre: '펑크/R&B', base: 'rnb', fill: 'snare' },
  { id: 'f-boombap', name: '힙합 붐뱁 필', genre: '힙합', base: 'boombap', fill: 'hiphop' },
  { id: 'f-trap', name: '힙합 트랩 하이햇 롤', genre: '힙합', base: 'trap', fill: 'traproll' },
  { id: 'f-jazz', name: '재즈 필', genre: '블루스/재즈', base: 'swing', fill: 'jazz' },
  { id: 'f-shuffle', name: '셔플 필', genre: '블루스/재즈', base: 'shuffle', fill: 'trip' },
  { id: 'f-latin', name: '라틴 탐 필', genre: '라틴/월드', base: 'latin', fill: 'latin' },
];
export const INSTRUMENTS = ['피아노', '어쿠스틱 기타', '일렉 기타', '스트링 / 패드', '브라스', '베이스'];
// which pattern list a track starts on
export function instrumentOf(track) {
  const p = track.program;
  if (p === 24 || p === 25) return '어쿠스틱 기타';
  if (p >= 26 && p <= 31) return '일렉 기타';
  if (p >= 32 && p <= 39) return '베이스';
  if ((p >= 40 && p <= 55) || (p >= 88 && p <= 95)) return '스트링 / 패드';
  if (p >= 56 && p <= 71) return '브라스';
  return '피아노';
}
export const isFill = id => DRUM_FILLS.some(f => f.id === id);
export const DRUM_PATTERNS = [
  { id: 'rock8', name: '록 8비트', genre: '루프', fill: 'toms', parts: { kick: 'X-------X-x-----', snare: '----X------gX---', hat: 'X-x-X-x-X-x-X-x-' } },
  { id: 'pop16', name: '팝 16비트 (고스트노트)', genre: '루프', fill: 'snare', parts: { kick: 'X-----x-X-------', snare: '----X--g---gX---', hat: 'xoxoxoxoxoxoxoxo' } },
  { id: 'ballad', name: '발라드 사이드스틱', genre: '루프', fill: 'roll', lay: 10, parts: { kick: 'X-------x-x-----', rim: '----x-------x---', hat: 'x-o-x-o-x-o-x-o-' } },
  { id: 'balladChorus', name: '발라드 후렴 (스네어)', genre: '루프', fill: 'roll', lay: 10, parts: { kick: 'X-------X-x-----', snare: '----X-------X---', hat: 'x-o-x-o-x-o-x-o-', ohat: '--------------x-' } },
  { id: 'balladRide', name: '발라드 클라이맥스 (라이드)', genre: '루프', fill: 'toms', parts: { kick: 'X-----x-X-x-----', snare: '----X-------X---', ride: 'x-x-x-x-x-x-x-x-' } },
  { id: 'popModern', name: '모던 팝 (킥 당김 + 고스트)', genre: '루프', fill: 'roll', lay: 6, parts: { kick: 'X-----x---x-----', snare: '----X--g-g--X---', hat: 'xoxoxoxoxoxoxoxo', ohat: '--------------x-' } },
  { id: 'kbLay', name: 'K-POP 발라드 레이드백 (하프타임 느낌)', genre: '루프', fill: 'balladTom', lay: 14, parts: { kick: 'X-----x---x-----', snare: '--------X------g', hat: 'x-o-x-o-x-o-x-o-', shaker: 'oooooooooooooooo' } },
  { id: 'citypopD', name: '시티팝 16비트 (하이햇 강약)', genre: '루프', fill: 'funk', parts: { kick: 'X--x--x---X-----', snare: '----X--g----X-g-', hat: 'xoxoxoxoxoxoxoxo' } },
  { id: 'rnbHalf', name: 'R&B 하프타임 (트랩 하이햇)', genre: '루프', fill: 'traproll', lay: 8, parts: { kick: 'X------x--X-----', clap: '--------X-------', hat: 'x-x-x-xxx-x-x-xx', rim: '-----------g----' } },
  { id: 'jpop8', name: 'J-POP 8비트 드라이브', genre: '루프', fill: 'snare', parts: { kick: 'X-----x-X-x---x-', snare: '----X-------X---', hat: 'x-X-x-X-x-X-x-X-', ohat: '--------------x-' } },
  { id: 'jpop16', name: 'J-POP 16비트', genre: '루프', fill: 'jpop', parts: { kick: 'X-----x---x---x-', snare: '----X--g----X---', hat: 'xoxoxoxoxoxoxoxo' } },
  { id: 'jpopBand', name: 'J-POP 밴드 8비트 (오픈햇)', genre: '루프', fill: 'jpop', parts: { kick: 'X-x---x-X-x---x-', snare: '----X-------X---', ohat: 'x-x-x-x-x-x-x-x-' } },
  { id: 'kballad128', name: 'K-POP 발라드 12/8', genre: '루프', steps: 12, fill: 'kb128', parts: { kick: 'X-----x-x---', snare: '------X-----', hat: 'xooxooxooxoo' } },
  { id: 'kballadChorus', name: 'K-POP 발라드 후렴', genre: '루프', fill: 'roll', lay: 10, parts: { kick: 'X-----x-X-x---x-', snare: '----X-------X---', hat: 'x-x-x-x-x-x-x-x-', tamb: '----x-------x---' } },
  { id: 'anisong', name: 'J-POP 애니송 질주', genre: '루프', fill: 'jpop', parts: { kick: 'X---x-x-X---x-x-', snare: '----X-------X---', hat: 'xxxxxxxxxxxxxxxx' } },
  { id: 'dancerock', name: 'J-POP 四つ打ち 댄스록 (裏打ち 오픈햇)', genre: '루프', fill: 'jpop', parts: { kick: 'X---X---X---X---', snare: '----X-------X---', hat: 'x---x---x---x---', ohat: '--x---x---x---x-' } },
  { id: 'voca16', name: 'J-POP 보카로 16비트 질주', genre: '루프', fill: 'jpop', parts: { kick: 'X--x--x-X--x--x-', snare: '----X-------X-g-', hat: 'xoxoxoxoxoxoxoxo', ohat: '------x-------x-' } },
  { id: 'xmasPop', name: '크리스마스 팝 (썰매방울)', genre: '루프', fill: 'jpop', parts: { kick: 'X-----x-X-----x-', snare: '----X-------X---', hat: 'x-x-x-x-x-x-x-x-', jingle: 'xoxoxoxoxoxoxoxo' } },
  { id: 'rockBallad', name: '록 발라드 12/8', genre: '루프', steps: 12, fill: 'rb128', parts: { kick: 'X-----x-x---', snare: '---X-----X--', hat: 'xoxxoxxoxxox' } },
  { id: 'rockBallad8', name: '록 발라드 8비트 (라이드)', genre: '루프', fill: 'rbBuild', parts: { kick: 'X-----x-X-------', snare: '----X-------X---', ride: 'x-x-x-x-x-x-x-x-' } },
  { id: 'half', name: '록 하프타임', genre: '루프', fill: 'toms', parts: { kick: 'X-----x---x-----', snare: '--------X-------', hat: 'x-x-x-x-x-x-x-x-' } },
  { id: 'disco', name: '디스코 4비트', genre: '루프', fill: 'snare', parts: { kick: 'X---X---X---X---', snare: '----X-------X---', hat: 'x-o-x-o-x-o-x-o-', ohat: '--x---x---x---x-' } },
  { id: 'house', name: '댄스 하우스 / EDM', genre: '루프', fill: 'edm', parts: { kick: 'X---X---X---X---', clap: '----X-------X---', ohat: '--x---x---x---x-', shaker: 'oxooxoooxoooooxo' } },
  { id: 'funk', name: '펑크 그루브', genre: '루프', fill: 'funk', parts: { kick: 'X--x--x---X--x--', snare: '----X--g-g--X--g', hat: 'Xxxxxxxxxxxxxxxx' } },
  { id: 'rnb', name: 'R&B 그루브', genre: '루프', fill: 'snare', swing: 0.25, parts: { kick: 'X-----x-x--x----', snare: '----X-------X---', hat: 'x-xxx-x-x-xxx-x-' } },
  { id: 'boombap', name: '힙합 붐뱁', genre: '루프', fill: 'snare', swing: 0.35, parts: { kick: 'X------x--X-----', snare: '----X-------X---', hat: 'x-x-x-x-x-x-x-x-' } },
  { id: 'trap', name: '힙합 트랩', genre: '루프', fill: 'edm', parts: { kick: 'X------X--X-----', clap: '--------X-------', hat: 'x-x-x-xxx-x-xxxx', ohat: '-------------x--' } },
  { id: 'shuffle', name: '블루스 셔플', genre: '루프', steps: 12, fill: 'trip', parts: { kick: 'X-----X-----', snare: '---X-----X--', hat: 'x-xx-xx-xx-x' } },
  { id: 'swing', name: '재즈 스윙 (라이드)', genre: '루프', steps: 12, fill: 'jazz', parts: { ride: 'x--x-xx--x-x', pedal: '---x-----x--', kick: 'o-----o-----', snare: '-------g----' } },
  { id: 'bossa', name: '라틴 보사노바', genre: '루프', fill: 'snare', parts: { kick: 'X--xX--xX--xX--x', rim: 'x--x--x---x--x--', hat: 'oooooooooooooooo' } },
  { id: 'reggae', name: '레게 원드롭', genre: '루프', fill: 'snare', parts: { kick: '--------X-------', rim: '--------X-------', hat: 'x-x-x-x-x-x-x-x-' } },
  { id: 'latin', name: '라틴 (카우벨)', genre: '루프', fill: 'toms', parts: { kick: 'X--x--x-X--x--x-', cow: 'x-x-xx-xx-x-xx-x', clave: 'x--x---x--x-x---', hat: 'oooooooooooooooo' } },
  { id: 'waltz', name: '왈츠 (3/4)', genre: '루프', beats: 3, fill: 'snare', parts: { kick: 'X-----------', snare: '----x---x---', hat: 'x-x-x-x-x-x-' } },
];

// ---------- accompaniment patterns ----------
// layers of 16 steps (or the bar's length). Each hit lasts until the next hit, '-' holds, '.' is a rest.
// C chord (c soft), 1-9 arpeggio tone, D/U strum down/up, R root, F fifth, O root an octave up,
// A approach to the next chord, W walking bass note, T third.
// Guitar: P power chord (p palm muted), Q boogie (root+6th), x muted scratch, H tremolo note, L lead line on chord tones.
// Guitar strums: d/u light strum on the top strings, M/m palm-muted chord (m softer), K accent stab,
// X percussive palm slap, r rasgueado roll, h sus4 → 3rd pull-off. Digits 1/2 on a guitar are the bass strings.
// turn: alternative layers played on every 4th bar (and the last bar), so a loop doesn't repeat the same bar forever.
export const CHORD_PATTERNS = [
  { id: 'ballad', name: '발라드 피아노 (기본)', genre: '피아노', layers: ['R-------O-------', '....c-------c---'], center: 67 },
  { id: 'jpop8', name: 'J-POP 8분 화음', genre: '피아노', layers: ['R-------R-------', 'C-c-c-c-C-c-c-c-'], center: 67, legato: 0.85 },
  { id: 'jpop4', name: 'J-POP 4분 화음', genre: '피아노', layers: ['R-------R-------', 'C---c---C---c---'], center: 67, legato: 0.9 },
  { id: 'jpop8s', name: 'J-POP 스트링 8분 화음', genre: '스트링 / 패드', layers: ['C-c-c-c-C-c-c-c-'], center: 69, legato: 0.85 },
  { id: 'jpop4s', name: 'J-POP 스트링 4분 화음', genre: '스트링 / 패드', layers: ['C---c---C---c---'], center: 69, legato: 0.95 },
  { id: 'pPush', name: '팝 피아노 당김 화음 (다음 코드 미리)', genre: '피아노', push: true, layers: ['R-------R-----R-', 'c-----c-------c-'], center: 67 },
  { id: 'pPulse', name: 'K-POP 8분 펄스 (강약 + 당김)', genre: '피아노', push: true, short: false, layers: ['R-------R-----R-', 'c-c-c-c-c-c-c-c-'], center: 69, legato: 0.6 },
  { id: 'pRnb', name: 'R&B 로즈 컴핑 (9th 보이싱)', genre: '피아노', push: true, layers: ['R-----R---R---R-', '..c-..c-...c-.c-'], center: 64 },
  { id: 'pOpen', name: '시네마틱 오픈 보이싱 (길게)', genre: '피아노', legato: 1.02, layers: ['R---------------', '....O-----------', '........c-------'], center: 70 },
  { id: 'bLH', name: '발라드 왼손 아르페지오 + 화음', genre: '피아노', layers: ['R-F-O-T-O-F-R-F-', 'C-------c-------'], center: 67 },
  { id: 'b16', name: '발라드 16분 분산화음', genre: '피아노', layers: ['R---------------', '.2343234.2345432'], center: 64 },
  { id: 'bPulse', name: '발라드 8분 펄스 (잔잔)', genre: '피아노', layers: ['R-------F-------', 'c-c-c-c-c-c-c-c-'], center: 64 },
  { id: 'bSync', name: '발라드 당김음 화음', genre: '피아노', layers: ['R-------F-------', '..c...c...c..c..'], center: 64 },
  { id: 'bTop', name: '발라드 화음 + 탑노트 아르페지오', genre: '피아노', layers: ['R---------------', 'C-------........', '........5-6-7-6-'], center: 64 },
  { id: 'kbArp', name: 'K-POP 발라드 8분 아르페지오 (페달)', genre: '피아노', ring: true, layers: ['1-3-4-5-6-5-4-3-'], center: 64 },
  { id: 'kbBroken', name: 'K-POP 발라드 왼손 분산 + 오른손 화음', genre: '피아노', layers: ['R-F-O-F-R-F-O-F-', '....C-------c---'], center: 67 },
  { id: 'kbWide', name: 'K-POP 발라드 넓은 화음 (길게)', genre: '피아노', legato: 1.02, layers: ['R-------O-------', 'C---------------'], center: 69 },
  { id: 'kb128', name: 'K-POP 발라드 12/8 아르페지오', genre: '피아노', steps: 12, ring: true, layers: ['134543134543'], center: 64 },
  { id: 'kb128c', name: 'K-POP 발라드 12/8 화음', genre: '피아노', steps: 12, layers: ['R-----R-----', '.cc.cc.cc.cc'], center: 64 },
  { id: 'jpopRiff', name: 'J-POP 싱코페이션 피아노 리프', genre: '피아노', layers: ['R--R--R-R--R--R-', '.c-c.c-c.c-c.cc-'], center: 67 },
  { id: 'animeOp', name: 'J-POP 애니 오프닝 질주 (16분 화음)', genre: '피아노', layers: ['R-R-R-R-R-R-R-R-', 'C.ccC.ccC.ccC.cc'], center: 64 },
  { id: 'jpopBuild', name: 'J-POP 감성 빌드업 (아르페지오 → 8분 화음)', genre: '피아노', center: 64, sections: [{ ring: true, layers: ['R---------------', '.5.6.7.6.5.6.7.6'] }, { layers: ['R-R-R-R-R-R-R-R-', 'C-c-c-c-C-c-c-c-'] }] },
  { id: 'bChorus', name: '발라드 후렴 (옥타브 + 8분 화음)', genre: '피아노', layers: ['R---O---R---O---', 'C-c-c-c-C-c-c-c-'], center: 67 },
  { id: 'jDrive', name: 'J-POP 16비트 컴핑', genre: '피아노', layers: ['R-----R-R-----R-', 'C..c..c.C..c.c.c'], center: 64 },
  { id: 'jAnti', name: 'J-POP 3-3-2 당김음', genre: '피아노', layers: ['R-----R---R-----', 'C-----C---C-----'], center: 64 },
  { id: 'jArp', name: 'J-POP 반짝 아르페지오', genre: '피아노', layers: ['R-------R-------', '.567567567567567'], center: 64 },
  { id: 'vocaPiano', name: 'J-POP 보카로 16분 피아노 리프', genre: '피아노', layers: ['R-------R-------', '7656765676567656'], center: 64 },
  { id: 'shiro', name: 'J-POP 白玉 화음 + 오른손 멜로디', genre: '피아노', legato: 1.02, layers: ['R---------------', 'c---------------', 'L---L---L-L-L---'], center: 60 },
  { id: 'pFunk', name: '펑크 J-POP 16분 스타카토 피아노', genre: '피아노', short: true, layers: ['R..R..R.R..R..R.', 'c.cc.c.cc.cc.c.c'], center: 66 },
  { id: 'citypopKeys', name: '시티팝 일렉피아노 컴핑', genre: '피아노', layers: ['..c-..c-..c-.c..'], center: 64 },
  { id: 'block1', name: '블록 코드 (온음표)', genre: '피아노', layers: ['C---------------'] },
  { id: 'block4', name: '블록 코드 (4분)', genre: '피아노', layers: ['C---c---C---c---'] },
  { id: 'arpUp', name: '아르페지오 ↑ (8분)', genre: '피아노', layers: ['1-2-3-4-1-2-3-4-'] },
  { id: 'arpUD', name: '아르페지오 ↑↓ (16분)', genre: '피아노', layers: ['1234543212345432'] },
  { id: 'gospel', name: '가스펠 싱코페이션 컴핑', genre: '피아노', layers: ['R-------R-------', '..c--.c...c--.c.'] },
  { id: 'waltz', name: '왈츠 반주 (3/4)', genre: '피아노', layers: ['R-----------', '....c---c---'] },
  { id: 'gBalStrum', name: '발라드 스트럼 (여유)', genre: '어쿠스틱 기타', guitar: true, layers: ['D-----D-U-D-U---'] },
  { id: 'agPop', name: '어쿠스틱 팝 스트럼 (당김, 뮤트)', genre: '어쿠스틱 기타', guitar: true, push: true, layers: ['D-xUD-xU-UxUD-DU'] },
  { id: 'agBallad', name: '어쿠스틱 발라드 (베이스 + 아르페지오)', genre: '어쿠스틱 기타', guitar: true, ring: true, layers: ['1--4--5-2--4--6-'] },
  { id: 'strum8', name: '스트럼 (8비트)', genre: '어쿠스틱 기타', guitar: true, layers: ['D---D-U---U-D-U-'] },
  { id: 'strum16', name: '스트럼 (16비트)', genre: '어쿠스틱 기타', guitar: true, layers: ['D-DUD-DU-UDUD-DU'] },
  { id: 'finger', name: '핑거 피킹', genre: '어쿠스틱 기타', guitar: true, ring: true, layers: ['1-3-2-4-1-3-2-4-'] },
  { id: 'travis', name: '트래비스 피킹', genre: '어쿠스틱 기타', guitar: true, ring: true, layers: ['1-5-3-4-2-5-3-6-'] },
  { id: 'agKballad', name: 'K-POP 발라드 핑거 아르페지오', genre: '어쿠스틱 기타', guitar: true, ring: true, layers: ['1-4-5-6-3-4-5-6-'] },
  { id: 'ag128', name: '12/8 아르페지오 (발라드)', genre: '어쿠스틱 기타', guitar: true, ring: true, steps: 12, layers: ['134654134654'] },
  { id: 'gBallad16', name: '발라드 아르페지오 (16분)', genre: '어쿠스틱 기타', guitar: true, ring: true, layers: ['1345654323456543'] },
  { id: 'nylon', name: '나일론 클래식 (p-i-m-a)', genre: '어쿠스틱 기타', guitar: true, ring: true, layers: ['1-4-5-6-2-4-5-6-'] },
  { id: 'bossa', name: '보사노바 컴핑', genre: '어쿠스틱 기타', guitar: true, layers: ['R-----F-R-----F-', 'c..c..c...c..c..'] },
  { id: 'agBrush', name: '팝 스트럼 (강약 · 고스트 스트럼)', genre: '어쿠스틱 기타', guitar: true, layers: ['D-dUD-dUd-dUD-du'] },
  { id: 'agFolkTurn', name: '포크 스트럼 + 4마디째 변주', genre: '어쿠스틱 기타', guitar: true, layers: ['D---D-U---U-D-U-'], turn: ['D-D-D-DUD-DUK...'] },
  { id: 'agPerc', name: '퍼커시브 스트럼 (2·4박 슬랩)', genre: '어쿠스틱 기타', guitar: true, layers: ['D-dUX-dUd-dUX-dU'] },
  { id: 'agMute', name: '어쿠스틱 팜뮤트 8분 (잔잔한 벌스)', genre: '어쿠스틱 기타', guitar: true, layers: ['M-m-M-m-M-m-M-mU'] },
  { id: 'agMuteOpen', name: '팜뮤트 → 오픈 스트럼 (벌스 → 후렴)', genre: '어쿠스틱 기타', guitar: true, sections: [{ layers: ['M-m-M-mUM-m-M-mU'] }, { layers: ['D-DUd-DUD-DUd-DU'] }] },
  { id: 'agBoom', name: '컨트리 붐칩 (베이스 + 스트럼)', genre: '어쿠스틱 기타', guitar: true, ring: true, layers: ['1---d-u-2---d-u-'] },
  { id: 'agSus', name: '서스4 꾸밈 스트럼 (해머 · 풀오프)', genre: '어쿠스틱 기타', guitar: true, layers: ['D---h-U---U-D-U-'], turn: ['D---h-U---h-U-U-'] },
  { id: 'agStop', name: '스톱 & 고 (액센트 + 쉼표)', genre: '어쿠스틱 기타', guitar: true, layers: ['K...K...K.K.D-dU'] },
  { id: 'agPushStrum', name: '당김 스트럼 (다음 코드 미리)', genre: '어쿠스틱 기타', guitar: true, push: true, layers: ['D--UD--U-UD-dUD-'] },
  { id: 'agShuffle', name: '셔플 스트럼 (블루스 · 스윙)', genre: '어쿠스틱 기타', guitar: true, steps: 12, layers: ['D-uD-uD-uD-u'] },
  { id: 'ag68', name: '6/8 스트럼 (둥-둥짝)', genre: '어쿠스틱 기타', guitar: true, steps: 12, layers: ['D-uD-uD-ud-u'], turn: ['D-uD-uK--r--'] },
  { id: 'agWaltz', name: '왈츠 스트럼 (3/4, 베이스 + 짝짝)', genre: '어쿠스틱 기타', guitar: true, ring: true, layers: ['1---d-u-d-u-'] },
  { id: 'agRasg', name: '플라멩코 라스게아도', genre: '어쿠스틱 기타', guitar: true, layers: ['r---D-U-r---D-U-'], turn: ['r---r---r-U-D-U-'] },
  { id: 'agReggaeton', name: '라틴 팝 스트럼 (3-3-2)', genre: '어쿠스틱 기타', guitar: true, layers: ['D--U--D-d-UD-dU-'] },
  { id: 'rbArp', name: '록 발라드 클린 아르페지오', genre: '일렉 기타', guitar: true, ring: true, layers: ['1-2-3-4-6-4-3-2-'] },
  { id: 'rbPower', name: '록 발라드 파워코드 (길게)', genre: '일렉 기타', layers: ['P-------P-----P-'] },
  { id: 'rbBuild', name: '록 발라드 빌드업 (아르페지오 → 스트럼)', genre: '일렉 기타', guitar: true, sections: [{ ring: true, layers: ['1-2-3-4-6-4-3-2-'] }, { layers: ['D-D-D-DUD-D-D-DU'] }] },
  { id: 'power8', name: '록 파워코드 8분', genre: '일렉 기타', layers: ['P-P-P-P-P-P-P-P-'] },
  { id: 'palm', name: '록 팜뮤트 8분', genre: '일렉 기타', layers: ['p-p-p-p-p-p-P-p-'] },
  { id: 'rockDown', name: '록 다운스트로크', genre: '일렉 기타', guitar: true, layers: ['D-D-D-D-D-D-D-D-'] },
  { id: 'egJump', name: 'J-POP 통통 튀는 리듬기타 (16분)', genre: '일렉 기타', guitar: true, layers: ['D.DUD.DU.UDUD.DU'] },
  { id: 'egAnime', name: 'J-POP 애니 오프닝 파워코드 질주', genre: '일렉 기타', layers: ['PpPpPpPpPpPpPpPp'] },
  { id: 'egArp16', name: 'J-POP 밴드 클린 16분 아르페지오', genre: '일렉 기타', guitar: true, ring: true, layers: ['3456345634563456'] },
  { id: 'egCutBreak', name: 'J-POP 16분 커팅 + 마디 끝 브레이크', genre: '일렉 기타', guitar: true, top: true, short: true, layers: ['cxcxcxcxcxcx.c..'] },
  { id: 'egKime', name: '일본 밴드 3-3-2 키메 파워코드', genre: '일렉 기타', layers: ['P..P..P.P-------'] },
  { id: 'egRiff', name: '일본 밴드 고음 아르페지오 리프', genre: '일렉 기타', guitar: true, ring: true, layers: ['4-5-6-4-5-6-4-5-'] },
  { id: 'egModern', name: '모던 록 8분 뮤트 + 액센트', genre: '일렉 기타', layers: ['P-p-p-P-p-p-P-p-'] },
  { id: 'egPush', name: '록 파워코드 당김 (다음 코드 미리)', genre: '일렉 기타', push: true, layers: ['P-------P-----P-'] },
  { id: 'egShimmer', name: '앰비언트 클린 (3-3-2 아르페지오)', genre: '일렉 기타', guitar: true, ring: true, layers: ['4--5--6-4--5--6-'] },
  { id: 'cleanArp', name: '클린 아르페지오', genre: '일렉 기타', guitar: true, ring: true, layers: ['1-3-4-5-6-5-4-3-'] },
  { id: 'cutting', name: '펑크 커팅 (8분)', genre: '일렉 기타', guitar: true, top: true, short: true, layers: ['c..c..c.c..c.c..'] },
  { id: 'funk16', name: '펑크 16분 뮤트 커팅', genre: '일렉 기타', guitar: true, top: true, short: true, layers: ['c.xxx.cxx.xcx.xx'] },
  { id: 'citypop', name: '시티팝 커팅', genre: '일렉 기타', guitar: true, top: true, short: true, layers: ['..c..c.c..c..c.c'] },
  { id: 'skank', name: '레게 스캥크', genre: '일렉 기타', guitar: true, top: true, short: true, layers: ['..c...c...c...c.'] },
  { id: 'egGallop', name: '메탈 갤럽 팜뮤트 (따다닥)', genre: '일렉 기타', layers: ['p-ppp-ppp-ppP-pp'] },
  { id: 'egChug', name: '팜뮤트 칙칙 + 오픈 액센트', genre: '일렉 기타', layers: ['p.ppP-p.ppp.P---'], turn: ['p.ppP-p.P-P-PpPp'] },
  { id: 'egPalmTurn', name: '팜뮤트 8분 + 4마디째 브레이크', genre: '일렉 기타', layers: ['p-p-p-p-p-p-p-p-'], turn: ['p-p-p-p-P..P..P.'] },
  { id: 'egPunk', name: '팝펑크 (벌스 팜뮤트 → 후렴 오픈)', genre: '일렉 기타', guitar: true, sections: [{ layers: ['M-M-M-M-M-M-M-M-'] }, { layers: ['D-D-D-DUD-D-D-DU'] }] },
  { id: 'egMuteGroove', name: '뮤트 16분 그루브 + 코드 액센트', genre: '일렉 기타', guitar: true, layers: ['M.mMK.mMm.mMK.mm'] },
  { id: 'egChicken', name: '디스코 치킨 스크래치 (16분)', genre: '일렉 기타', guitar: true, top: true, short: true, layers: ['xcxcxcxcxcxcxcxc'] },
  { id: 'egOffbeat', name: '록 엇박 오픈 + 뮤트', genre: '일렉 기타', guitar: true, layers: ['m-D-m-D-m-D-mUD-'] },
  { id: 'egBoogie', name: '록 셔플 부기 (척-척)', genre: '일렉 기타', steps: 12, layers: ['p-pQ-Qp-pQ-Q'], turn: ['p-pQ-QP--P--'] },
  { id: 'egStab', name: '록 스톱 키메 (액센트 → 정지)', genre: '일렉 기타', guitar: true, layers: ['K..K..K.K.......'], turn: ['K..K..K.K.K.KKKK'] },
  { id: 'lead', name: '리드 (코드톤 멜로디)', genre: '일렉 기타', layers: ['L-L-LL--L-L-L-LL'] },
  { id: 'jStrings', name: 'J-POP 스트링 백킹', genre: '스트링 / 패드', layers: ['C-------C---c-c-'], center: 67, legato: 1.02 },
  { id: 'rbStrings', name: '록 발라드 스트링 (탑노트 이동)', genre: '스트링 / 패드', layers: ['C---------------', '4-------5-------'], center: 67, legato: 1.02 },
  { id: 'strBuild', name: 'K-POP 발라드 스트링 (마디마다 점점 크게)', genre: '스트링 / 패드', layers: ['C---------------'], center: 67, legato: 1.02, swell: true },
  { id: 'strAnime', name: 'J-POP 애니 OST 스트링 리듬', genre: '스트링 / 패드', short: true, layers: ['c-cc-cc-c-cc-cc-'], center: 67 },
  { id: 'strCounter', name: '스트링 패드 + 위 대선율', genre: '스트링 / 패드', legato: 1.02, layers: ['c---------------', 'L-------L---L---'], center: 64 },
  { id: 'str332', name: '스트링 3-3-2 밴드 리듬', genre: '스트링 / 패드', short: true, layers: ['C..c..c.C..c..c.'], center: 67 },
  { id: 'strSwell2', name: '스트링 2마디마다 숨쉬기 (크레센도)', genre: '스트링 / 패드', legato: 1.02, swell: true, layers: ['C-------c-------'], center: 70 },
  { id: 'strHigh', name: '스트링 고음 옥타브 (후렴용)', genre: '스트링 / 패드', legato: 1.02, layers: ['C---------------'], center: 79 },
  { id: 'pad', name: '스트링 / 패드 길게', genre: '스트링 / 패드', layers: ['C---------------'], center: 67, legato: 1.02 },
  { id: 'strStac', name: '스트링 스타카토 8분', genre: '스트링 / 패드', short: true, layers: ['c-c-c-c-c-c-c-c-'], center: 67 },
  { id: 'brHit', name: 'J-POP 브라스 엇박 히트', genre: '브라스', short: true, layers: ['C.....c...c.C...'], center: 67 },
  { id: 'brLong', name: 'J-POP 브라스 롱톤 + 끝 히트', genre: '브라스', layers: ['C-----------c.C.'], center: 67 },
  { id: 'brRun', name: '브라스 상행 런 → 히트 (필인용)', genre: '브라스', layers: ['C-------.4567..C'], center: 67 },
  { id: 'brKime', name: '브라스 3-3-2 키메', genre: '브라스', short: true, layers: ['C..C..C.C.......'], center: 67 },
  { id: 'bRoot', name: '루트 (온음표)', genre: '베이스', bass: true, layers: ['R---------------'] },
  { id: 'b8', name: '8비트 루트', genre: '베이스', bass: true, layers: ['R-R-R-R-R-R-R-R-'] },
  { id: 'b15', name: '루트–5도', genre: '베이스', bass: true, layers: ['R---F---R---F---'] },
  { id: 'bOct', name: '옥타브 (디스코)', genre: '베이스', bass: true, short: true, layers: ['R-O-R-O-R-O-R-O-'] },
  { id: 'bWalk', name: '워킹 (재즈)', genre: '베이스', bass: true, layers: ['W---W---W---W---'] },
  { id: 'bFunk', name: '펑크', genre: '베이스', bass: true, short: true, layers: ['R..R..O.R.F.R..A'] },
  { id: 'bJpop', name: 'J-POP 멜로딕 베이스 (경과음)', genre: '베이스', bass: true, layers: ['R-O-F-O-R-T-F-A-'] },
  { id: 'bAnime', name: 'J-POP 애니 질주 베이스 (16분)', genre: '베이스', bass: true, short: true, layers: ['RRRRORRRRRRRORRA'] },
  { id: 'bKballad', name: 'K-POP 발라드 베이스 (길게 → 4분)', genre: '베이스', bass: true, sections: [{ layers: ['R---------------'] }, { layers: ['R---R---R---A---'] }] },
  { id: 'b128', name: '12/8 발라드 베이스', genre: '베이스', bass: true, steps: 12, layers: ['R-----R--F--'] },
  { id: 'bSyn', name: '신스 16분', genre: '베이스', bass: true, short: true, layers: ['RRRRRRRRRRRRRRRR'] },
  { id: 'bModern', name: '모던 8분 (경과음)', genre: '베이스', bass: true, layers: ['R-R-R-R-R-R-F-A-'] },
  { id: 'bOctPulse', name: '옥타브 펄스 (J-POP)', genre: '베이스', bass: true, short: true, layers: ['R.O.R.ORR.O.R.OA'] },
  { id: 'bBalSync', name: '발라드 당김음', genre: '베이스', bass: true, layers: ['R-----R---F-----'] },
  { id: 'bRB', name: '록 발라드 (길게 → 8분)', genre: '베이스', bass: true, sections: [{ layers: ['R---------------'] }, { layers: ['R-R-R-R-R-R-R-A-'] }] },
  { id: 'bSlap', name: '펑크 J-POP 옥타브 슬랩 16분', genre: '베이스', bass: true, short: true, layers: ['R..OR.O.R..OR.OA'] },
  { id: 'bPush', name: '팝 베이스 (킥 따라가기 + 당김)', genre: '베이스', bass: true, push: true, layers: ['R-----R-R-----R-'] },
  { id: 'bSub', name: '808 서브 베이스 (길게 + 당김)', genre: '베이스', bass: true, layers: ['R---------R---R-'] },
  { id: 'bRnb', name: 'R&B 베이스 (고스트 + 경과음)', genre: '베이스', bass: true, short: true, layers: ['R--R--O---R-F-A-'] },
  { id: 'bBallad', name: '발라드 (루트+경과음)', genre: '베이스', bass: true, layers: ['R-------T---A---'] },
];

// a sensible first pattern for a track's instrument
export function defaultPattern(track) {
  if (track.drum) return 'rock8';
  const p = track.program;
  if (p >= 32 && p <= 39) return 'b8';
  if (p === 24 || p === 25) return 'strum8';
  if (p >= 26 && p <= 28) return 'cleanArp';
  if (p >= 29 && p <= 31) return 'power8';
  if ((p >= 40 && p <= 55) || (p >= 88 && p <= 95)) return 'pad';
  if (p >= 56 && p <= 71) return 'brHit';
  return 'ballad';
}

// ---------- generation ----------
const rnd = (a) => (Math.random() * 2 - 1) * a;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// split a bar between its chords on beat boundaries
export function chordSpans(bar, beats, bt) {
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
// pop-style colour: add9 on major, 7th on minor, 9th on maj7; root left to the bass when there is one
function colorVoice(c, center, prev, rootless) {
  const P = x => ((x % 12) + 12) % 12, I = QUALITIES[c.q];
  let pcs = [...new Set(I.map(i => P(c.r + i)))];
  if (c.q === '') pcs.push(P(c.r + 2));
  else if (c.q === 'm') pcs.push(P(c.r + 10));
  else if (c.q === 'M7') pcs.push(P(c.r + 2));
  else return null;
  if (rootless) pcs = pcs.filter(p => p !== P(c.r));
  if (pcs.length > 4) pcs = pcs.filter(p => p !== P(c.r + 7));
  const lo = center - 9, hi = center + 10;
  const opts = pcs.map(p => { const o = []; for (let n = lo; n <= hi; n++) if (P(n) === p) o.push(n); return o; });
  let best = null, bs = 1e9;
  const rec = (i, acc) => {
    if (i === opts.length) {
      const v = [...acc].sort((a, b) => a - b);
      for (let k = 1; k < v.length; k++) { const d = v[k] - v[k - 1]; if (d < 2 || d > 9) return; }
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      let sc = Math.abs(mean - center);
      if (prev && prev.length) sc = sc * 0.5 + v.reduce((a, n) => a + Math.min(...prev.map(q => Math.abs(q - n))), 0) * 0.7;
      if (sc < bs) { bs = sc; best = v; }
      return;
    }
    for (const n of opts[i]) rec(i + 1, [...acc, n]);
  };
  rec(0, []);
  return best;
}
// accent of each 16th in a bar: downbeats lean in, off-16ths lighter
const ACC = [8, -9, -3, -9, 3, -9, -3, -9, 6, -9, -3, -9, 3, -9, -3, -9];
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

export function generate({ track, patternId, chords, startBar, nBars, beats, vel = 90, humanize = true, fills = true, crash = true, octave = 0, _pattern = null, _forceFill = false }) {
  const bt = beats * PPQ, notes = [];
  let step = PPQ / 4;
  const add = (t, d, n, v) => {
    if (humanize) { t += Math.round(rnd(track.drum ? 6 : 10)); v += Math.round(rnd(8)); }
    notes.push({ t: Math.max(startBar * bt, Math.round(t)), d: Math.max(20, Math.round(d)), n: clamp(Math.round(n), 0, 127), v: clamp(Math.round(v), 1, 127) });
  };
  if (track.drum) {
    const fillEntry = DRUM_FILLS.find(x => x.id === patternId);
    if (fillEntry) {
      // one bar: the groove of its genre with the fill always played
      const base = DRUM_PATTERNS.find(x => x.id === fillEntry.base);
      const one = generate({ track, patternId: '__fill', chords, startBar, nBars: 1, beats, vel, humanize, fills: true, crash: false, octave, _pattern: { ...base, fill: fillEntry.fill }, _forceFill: true });
      return one;
    }
    const p = _pattern || DRUM_PATTERNS.find(x => x.id === patternId) || DRUM_PATTERNS[0];
    const n = p.steps || 16, per = PPQ / (n / 4);
    for (let b = 0; b < nBars; b++) {
      const t0 = (startBar + b) * bt, last = b === nBars - 1 || (b + 1) % 4 === 0;
      const fill = _forceFill || (fills && last && nBars > 1) ? FILLS[p.fill] : null;
      const total = Math.round(bt / per);
      if (crash && (b === 0 || (fills && b % 4 === 0))) add(t0, PPQ, DR.crash, vel + 10);
      for (const [part, pat] of Object.entries(p.parts)) {
        for (let s = 0; s < total; s++) {
          if (fill && s >= fill.from && (fill.stopAll || (part !== 'hat' && part !== 'ride' && part !== 'shaker' && part !== 'jingle'))) continue;
          const ch = pat[s % pat.length];
          if (ch === '-' || ch === undefined) continue;
          if (b === 0 && s === 0 && crash && (part === 'hat' || part === 'ride')) continue;
          let t = t0 + s * per + (p.lay && (part === 'snare' || part === 'rim' || part === 'clap') ? p.lay : 0);
          if (p.swing && s % 2 === 1 && n === 16) t += p.swing * per;
          const pos = n === 16 ? ACC[s % 16] * (part === 'hat' || part === 'shaker' || part === 'ride' ? 0.7 : 0.3) : 0;
          add(t, per * 0.9, DR[part], vel + ({ X: 25, x: 5, o: -20, g: -45 })[ch] + pos);
        }
      }
      if (fill) for (const [part, pat] of Object.entries(fill.parts)) for (let i = 0; i < pat.length; i++) {
        const ch = pat[i]; if (ch === '-') continue;
        // a tuplet fill spreads its hits evenly from `from` to the bar's end
        const fper = fill.tuplet ? (total - fill.from) * per / fill.tuplet : per;
        const s = fill.from + i; if (s >= total || (fill.tuplet && i >= fill.tuplet)) break;
        add(t0 + fill.from * per + i * fper, fper * 0.9, DR[part], vel + ({ X: 25, x: 5, o: -20, g: -45 })[ch]);
      }
    }
    return notes;
  }
  const p = _pattern || CHORD_PATTERNS.find(x => x.id === patternId) || CHORD_PATTERNS[0];
  if (p.steps) step = PPQ * 4 / p.steps;   // 12 = triplet 8ths (12/8 feel)
  if (p.sections) {
    // first half of the bars plays the first section, the rest the second (a build)
    const h = Math.floor(nBars / 2), out = [];
    const part = (sec, sb, n, ch) => { if (n > 0) out.push(...generate({ track, patternId, chords: ch, startBar: sb, nBars: n, beats, vel, humanize, octave, _pattern: { ...p, sections: null, ...sec } })); };
    part(p.sections[0], startBar, h, chords);
    part(p.sections[1], startBar + h, nBars - h, Array.from({ length: nBars - h }, (_, i) => chords[(h + i) % chords.length]));
    return out;
  }
  const center = (p.center || (p.bass ? 40 : 60)) + octave * 12;
  const spans = [];
  for (let b = 0; b < nBars; b++) for (const sp of chordSpans(chords[b % chords.length] || [], beats, bt)) spans.push({ t: (startBar + b) * bt + sp.t, end: (startBar + b) * bt + sp.end, c: sp.c });
  const spanAt = t => spans.find(s => t >= s.t && t < s.end);
  const nextChord = t => { const i = spans.findIndex(s => t >= s.t && t < s.end); return (spans[i + 1] || spans[i] || {}).c; };
  let prevVoice = null, lead = null;
  const voices = new Map();
  const hasBass = p.layers.some(l => /[RFOTAW1]/.test(l));
  const voiceFor = sp => { if (!voices.has(sp)) { const v = p.guitar ? (p.top ? guitarVoice(sp.c).slice(-4) : guitarVoice(sp.c)) : ((p.color !== false && colorVoice(sp.c, center, prevVoice, hasBass)) || voice(sp.c, center, prevVoice)); voices.set(sp, v); prevVoice = v; } return voices.get(sp); };
  const bassNote = (pc, oct = 0) => near(pc, (p.bass ? center : center - 24), (p.bass ? 28 : 33), (p.bass ? 52 : 57)) + oct;
  for (const [li, base] of p.layers.entries()) {
    const total = Math.round(bt / step);
    let pushed = false;
    // hits: [startTick, endTick, char]
    for (let b = 0; b < nBars; b++) {
      const t0 = (startBar + b) * bt;
      // turn: every 4th bar (and the last bar of a longer run) plays a variation so the loop breathes
      const turnBar = p.turn && (b % 4 === 3 || (b === nBars - 1 && nBars > 2));
      const layer = (turnBar && p.turn[li]) || base, L = layer.length;
      const hits = [];
      for (let s = 0; s < total; s++) {
        const ch = layer[s % L];
        if (ch === '-' ) continue;
        if (hits.length && hits[hits.length - 1].end == null) hits[hits.length - 1].end = t0 + s * step;
        if (ch === '.') continue;
        // push: the bar's first hit was already played at the end of the bar before
        if (p.push && s === 0 && b > 0 && pushed) continue;
        hits.push({ t: t0 + s * step + (p.swing8 && s % 4 === 2 ? p.swing8 * step : 0), end: null, ch, s });
      }
      if (hits.length && hits[hits.length - 1].end == null) hits[hits.length - 1].end = t0 + bt;
      pushed = false;
      // push: a hit on the bar's last 8th plays the next bar's chord and rings over the bar line
      const lastHit = hits[hits.length - 1];
      if (p.push && lastHit && b < nBars - 1 && lastHit.s * step >= bt - step * (16 / (p.steps || 16)) * 2 && /[CcDUdMKPR]/.test(lastHit.ch)) {
        const onOne = !/[-.]/.test(layer[0]);
        let k = onOne ? 1 : 0; while (k < L && layer[k] === '-') k++;
        lastHit.end = Math.max(t0 + bt + k * step, t0 + bt + step); lastHit.push = true; pushed = onOne;
      }
      // a chord change inside a held note: end it there and strike again
      const split = [];
      for (const h of hits) {
        if (h.push) { const sp = spanAt(t0 + bt); if (sp) { split.push({ ...h, sp }); continue; } }
        let t = h.t;
        while (t < h.end) { const sp = spanAt(t); if (!sp) break; const e = Math.min(h.end, sp.end); split.push({ ...h, t, end: e, sp }); t = e; }
      }
      for (const h of split) {
        let len = (h.end - h.t) * (p.legato || 0.94);
        if (p.short) len = Math.min(len, step * 0.8);
        const c = h.sp.c, ch = h.ch, accent = Math.round(ACC[Math.round((h.t - t0) / (PPQ / 4)) % 16 | 0] * 0.6) + (p.swell ? Math.round(-15 + 30 * b / Math.max(1, nBars - 1)) : 0);
        if (ch === 'C' || ch === 'c') voiceFor(h.sp).forEach((n, i) => add(h.t + i * 3, len, n, vel + accent + (ch === 'c' ? -15 : 0) - i * 2));
        else if (ch === 'D' || ch === 'U') {
          const vs = voiceFor(h.sp), order = ch === 'D' ? vs : vs.slice(-4).reverse();
          order.forEach((n, i) => add(h.t + i * 14, len - i * 14, n, vel + accent + (ch === 'U' ? -18 : 0) - i * 2));
        } else if (ch === 'd' || ch === 'u') {
          // light strum: only the top strings, brushed quickly
          const vs = voiceFor(h.sp), order = ch === 'd' ? vs.slice(-4) : vs.slice(-3).reverse();
          order.forEach((n, i) => add(h.t + i * 9, len - i * 9, n, vel + accent + (ch === 'u' ? -30 : -22) - i * 2));
        } else if (ch === 'M' || ch === 'm') {
          // palm-muted strum: low strings, choked short by the picking hand
          const vs = voiceFor(h.sp).slice(0, ch === 'M' ? 4 : 3);
          vs.forEach((n, i) => add(h.t + i * 6, Math.min(len, step * 0.75, 110), n, vel + accent + (ch === 'M' ? -6 : -20) - i * 3));
        } else if (ch === 'K') {
          // accent stab: full chord, hard and short
          voiceFor(h.sp).forEach((n, i) => add(h.t + i * 8, Math.min(len, step * 1.6), n, vel + 12 - i * 2));
        } else if (ch === 'X') {
          // percussive slap: all strings muted with the palm, a loud chunk on 2 and 4
          voiceFor(h.sp).forEach((n, i) => add(h.t + i * 4, 30, n, vel - 12 - i));
        } else if (ch === 'r') {
          // rasgueado: fingers flick out one after another, a quick rolling burst
          const vs = voiceFor(h.sp), span = Math.min(len, step * 2), k = 4;
          for (let j = 0; j < k; j++) vs.forEach((n, i) => add(h.t + j * span / k + i * 6, j === k - 1 ? len - j * span / k : span / k, n, vel + accent - 14 + j * 5 - i * 2));
        } else if (ch === 'h') {
          // sus4 → 3rd: strum with the 4th on top, then pull off to the 3rd halfway through
          const vs = voiceFor(h.sp), ints = QUALITIES[c.q], third = ints.find(i => i === 3 || i === 4);
          const ti = third == null ? -1 : vs.reduce((bi, n, i) => ((n - c.r) % 12 + 12) % 12 === third ? i : bi, -1);
          const half = Math.min(len / 2, PPQ / 2);
          vs.forEach((n, i) => {
            if (i !== ti) return add(h.t + i * 12, len - i * 12, n, vel + accent - i * 2);
            add(h.t + i * 12, half - i * 12, n + (third === 4 ? 1 : 2), vel + accent - i * 2);
            add(h.t + half, len - half, n, vel + accent - 8);
          });
        } else if (/[1-9]/.test(ch)) {
          const tones = p.guitar ? voiceFor(h.sp) : arpTones(c, center);
          add(h.t, p.ring ? Math.max(len, Math.min(h.sp.end - h.t, PPQ * 2)) : Math.max(len, step * 2), tones[(+ch - 1) % tones.length], vel + accent - 5);
        } else if (ch === 'P' || ch === 'p' || ch === 'Q') {
          const r = near(c.r, 45, 40, 52) + octave * 12, mute = ch === 'p';
          const ns = mute ? [r, r + 7] : [r, r + (ch === 'Q' ? 9 : 7), r + 12];
          ns.forEach((n, i) => add(h.t + i * 4, mute ? Math.min(len, step * 0.9) : len, n, vel + accent + (mute ? -14 : 0) - i * 3));
        } else if (ch === 'x') {
          guitarVoice(c).slice(-3).forEach((n, i) => add(h.t + i * 3, 24, n, vel - 38));
        } else if (ch === 'H') add(h.t, Math.min(len, step * 0.8), near(c.r, 76, 70, 82) + octave * 12, vel + (h.t % PPQ === 0 ? 4 : -8));
        else if (ch === 'L') {
          // a line that walks over chord tones in the upper register
          const tones = []; for (let n = 62; n <= 84; n++) if (QUALITIES[c.q].some(i => (c.r + i) % 12 === ((n % 12) + 12) % 12)) tones.push(n + octave * 12);
          let i = lead == null ? tones.findIndex(n => n >= 69 + octave * 12) : tones.reduce((bi, n, j) => Math.abs(n - lead) < Math.abs(tones[bi] - lead) ? j : bi, 0);
          if (lead != null) { const dir = lead > 78 + octave * 12 ? -1 : lead < 66 + octave * 12 ? 1 : (Math.random() < 0.5 ? -1 : 1); i = clamp(i + dir * (Math.random() < 0.75 ? 1 : 2), 0, tones.length - 1); }
          lead = tones[i]; add(h.t, len, lead, vel + accent);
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

// ---------- chord from keys pressed on the keyboard ----------
const DETECT_ORDER = ['', 'm', '7', 'M7', 'm7', 'sus4', 'sus2', 'dim', 'aug', '6', 'm6', 'm7b5', 'dim7', '7sus4', 'add9', '9', 'm9', 'mM7'];
// notes: MIDI numbers. Returns {r, q, b} (b = bass when it is not the root) or null.
export function detectChord(notes) {
  if (!notes.length) return null;
  const sorted = [...notes].sort((a, b) => a - b), bass = sorted[0] % 12;
  const pcs = [...new Set(sorted.map(n => n % 12))];
  if (pcs.length === 1) return { r: bass, q: '', b: null };
  const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  const roots = [bass, ...pcs.filter(p => p !== bass)];
  // exact match first, then allow a missing 5th (common in 7th and 9th chords)
  for (const loose of [false, true]) for (const r of roots) for (const q of DETECT_ORDER) {
    let set = [...new Set(QUALITIES[q].map(i => (r + i) % 12))];
    if (loose) { if (set.length < 4) continue; set = set.filter(p => p !== (r + 7) % 12); }
    if (same(set, pcs)) return { r, q, b: r === bass ? null : bass };
  }
  // two notes: root + 5th reads as a major chord, otherwise use the lowest note
  if (pcs.length === 2 && pcs.includes((bass + 7) % 12)) return { r: bass, q: '', b: null };
  return null;
}
export const SOLFEGE = ['도', '도#', '레', '미♭', '미', '파', '파#', '솔', '솔#', '라', '시♭', '시'];
