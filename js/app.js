import { PPQ, MAX_TRACKS, newTrack, newSong, barTicks, songEnd, pack, unpack } from './song.js';
import { GM_NAMES, GM_FAMILIES } from './gm.js';
import { Synth, SOUND_SETS, setFits } from './synth.js';
import { Player } from './player.js';
import { PianoRoll, trackColor } from './pianoroll.js';
import { exportMidi, importMidi } from './midi.js';
import * as store from './store.js';
import { VERSION } from './version.js';
import { primeKeepAlive, setKeepAlive, onMediaKeys } from './keepalive.js';
import { demoSong, DEMOS } from './demo.js';
import { ROOTS, QUALITY_BUTTONS, qualityLabel, chordName, parseChord, PROGRESSIONS, progressionIn, DRUM_PATTERNS, CHORD_PATTERNS, DRUM_FILLS, INSTRUMENTS, instrumentOf, isFill, chordSpans, detectChord, SOLFEGE, defaultPattern, generate } from './patterns.js';
import { PACKS, hasPack, hasPackNow, downloadPack, isDownloading, progress as packProgress, deletePack, readPack, mb } from './packs.js';
import { bpmAtBar, setTempoAt, tempoMap, secAt } from './song.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const LENGTHS = [[1920, '온음표 1'], [960, '2분 1/2'], [480, '4분 1/4'], [240, '8분 1/8'], [120, '16분 1/16'], [60, '32분 1/32'], [320, '4분 셋잇단'], [160, '8분 셋잇단'], [80, '16분 셋잇단']];
const VELS = [127, 120, 110, 100, 90, 80, 70, 60, 50, 40, 30, 20];

const synth = new Synth();
const player = new Player(synth);

const app = {
  song: null, track: 0, mode: 'view', len: store.getPref('len', 240), vel: store.getPref('vel', 100),
  playTick: 0, loop: false, ghost: true, view: 'song', scope: store.getPref('scope', 'all'),
  projectId: null, hist: [], hi: -1,
  bsel: null,      // block selection {t0,t1,b0,b1}
  bclip: null,     // block clipboard
  nclip: null,     // note clipboard
  unlocked: false,
  noteLen: null,   // length for new notes (last deleted/resized note), null = use the length menu
  get showVel() { return true; },   // velocity numbers on notes in every mode (hidden when notes are too small)
  setNoteLen(d) { this.noteLen = d; updateLenInfo(); },
  unlock() {
    synth.unlock();
    if (this.unlocked) return;
    this.unlocked = true;
    preload();
  },
  preview(n, v = this.vel) {
    this.unlock(); const t = this.song.tracks[this.track];
    if (!t.drum) n = Math.max(0, Math.min(127, n + (this.song.transpose || 0))); synth.setTrackMix(this.track, t.volume, t.pan); synth.preview(this.track, t.program, n, v); },
  setPlayhead(t) {
    if (player.playing) { const r = player.range; player.start(this.song, t, this.loop, r && t >= r.start && t < r.end ? r : null); } this.playTick = t; updatePos(); pr.invalidate(); renderSongHead(); },
  onSelection() { updateEditTools(); },
  commit() {
    // a note written past the last bar adds bars for the whole song
    const bt = barTicks(this.song);
    let last = 0;
    for (const t of this.song.tracks) for (const n of t.notes) if (n.t + n.d > last) last = n.t + n.d;
    const need = Math.ceil(last / bt);
    if (need > this.song.bars) { const add = need - this.song.bars; this.song.bars = need; setTimeout(() => toast(`마디 ${add}개가 늘어났어요 (지금 ${need}마디)`, 1800), 0); }
    this.hist = this.hist.slice(0, this.hi + 1);
    this.hist.push(pack(this.song));
    if (this.hist.length > 100) this.hist.shift();
    // keep undo memory reasonable on phones (big imported songs)
    let total = this.hist.reduce((a, h) => a + h.length, 0);
    while (total > 25e6 && this.hist.length > 2) total -= this.hist.shift().length;
    this.hi = this.hist.length - 1;
    afterChange();
  },
};
const pr = new PianoRoll($('#roll'), app);

// ---------- helpers ----------
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); if (ms) toast.h = setTimeout(() => t.classList.remove('show'), ms);
}
let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { store.saveProject(app.projectId, app.song); }
    catch (e) { toast('저장 실패: 저장 공간이 부족해요. MIDI로 내보내 주세요.', 5000); }
  }, 600);
}
let songDirty = false;
function renderSongSoon() { if (app.view === 'song') renderSong(); else songDirty = true; }
function afterChange() {
  synth.syncSong(app.song); updateKeyBtn();
  updateUndo(); scheduleSave(); renderSongSoon(); pr.invalidate(); updateEditTools();
  player.refresh(app.song);
  $('#songName').textContent = app.song.name;
  $('#btnTempo').textContent = app.song.bpm;
}
function setSong(song, id) {
  player.stop(); starting = 0; updatePlayBtn();
  app.song = song; app.projectId = id || store.newId();
  app.hist = [pack(song)]; app.hi = 0; app.bsel = null; app.playTick = 0;
  app.track = song.tracks.findIndex(t => !t.drum); if (app.track < 0) app.track = 0;
  pr.sel.clear();
  fillTrackSelect();
  afterChange();
  pr.centerOn(0); app.liveTick = null; updatePos();
  if (app.unlocked) preload();
}
function updateUndo() { $('#btnUndo').disabled = app.hi <= 0; $('#btnRedo').disabled = app.hi >= app.hist.length - 1; }
function restore(i) {
  app.hi = i; app.song = unpack(app.hist[i]); pr.sel.clear(); app.track = Math.min(app.track, app.song.tracks.length - 1); synth.syncSong(app.song); updateKeyBtn();
  if (app.bsel && (app.bsel.b0 >= app.song.bars || app.bsel.t1 >= app.song.tracks.length)) app.bsel = null;
  fillTrackSelect();
  updateUndo(); scheduleSave(); renderSongSoon(); pr.invalidate(); updateEditTools(); player.refresh(app.song);
  $('#songName').textContent = app.song.name; $('#btnTempo').textContent = app.song.bpm;
}
function preload() {
  if (!app.song.tracks.some(t => t.notes.length)) return;
  synth.prepare(app.song).catch(e => console.warn(e));
}
function fmtPos(t) { const b = barTicks(app.song); return `${Math.floor(t / b) + 1}:${Math.floor((t % b) / PPQ) + 1}`; }
function updatePos() {
  const s = app.song, t = app.liveTick ?? app.playTick, bar = Math.floor(t / barTicks(s));
  $('#pos').textContent = fmtPos(t) + ((s.tempos || []).length ? ` · ♩${bpmAtBar(s, bar)}` : '');
}
function updatePlayBtn() {
  $('#btnPlay').textContent = player.playing ? '■' : '▶'; $('#btnPlay').classList.toggle('on', player.playing);
  $('#btnBPlay').textContent = player.playing ? '■ 정지' : '▶ 구간';
  if (app.song) updateBlockTools();
  if (!player.playing && app.song) { app.liveTick = null; updatePos(); drawSongHead(); pr.invalidate(); }
  setKeepAlive(player.playing, app.song && app.song.name);
}

// ---------- transport ----------
let starting = 0;
async function play(range = null) {
  if (player.playing) { player.stop(); updatePlayBtn(); return; }
  if (starting) { starting = 0; toast('재생 취소'); updatePlayBtn(); return; }   // pressed again while still loading
  // a context that is not running at this point is stuck (iOS interruption): replace it while we still have the tap
  if (synth.ctx && synth.ctx.state !== 'running') synth.reset();
  app.unlock();
  primeKeepAlive();
  const id = starting = Date.now();
  let missing = false;
  try {
    const need = synth.needs(app.song);
    missing = need.load.length > 0;
    if (need.missing.length && !need.load.length && !PACK_KEYS.some(hasPackNow)) toast('소리 팩을 아직 안 받아서 간단한 소리로 재생해요. 메뉴 → 소리 팩', 4000);
    if (missing) toast('악기 소리 준비 중… (▶ 다시 누르면 취소)', 0);
    await Promise.race([synth.prepare(app.song).catch(e => console.warn(e)), new Promise(r => setTimeout(r, 8000))]);
    if (starting !== id) return;
    if (missing) toast('', 1);
    player.only = playOnly();
    player.start(app.song, range ? range.start : app.playTick, range ? true : app.loop, range);
    watchClock(player.ctx);
  } catch (e) {
    console.error(e); player.stop();
    toast('재생 오류: ' + (e && e.message || e) + ' — ▶를 다시 눌러 주세요', 6000);
  } finally {
    if (starting === id) starting = 0;
    updatePlayBtn();
  }
}
// iOS can leave a context "running" with a frozen clock: nothing plays and the line never moves
function watchClock(ctx) {
  const t0 = ctx.currentTime;
  setTimeout(() => {
    if (!player.playing || player.ctx !== ctx || ctx.currentTime > t0) return;
    player.stop(); updatePlayBtn(); synth.reset();
    toast('소리 장치가 멈춰 있어서 다시 연결했어요. ▶를 한 번 더 눌러 주세요', 5000);
  }, 1200);
}
function resetAudio() {
  player.stop(); starting = 0; synth.reset(); synth.unlock(); updatePlayBtn();
}
player.onEnd = () => { updatePlayBtn(); };
const PACK_KEYS = Object.keys(PACKS);
// "Stereo Grand", "Jazz Drums"…: the preset name when a variation or kit is chosen
function soundLabel(i, t) {
  const drum = !!t.drum, key = synth.setFor(i, t.program);
  if (SOUND_SETS[key].pack && (drum ? t.program : t.bank)) {
    const n = synth.presetName(key, t.program, t.bank || 0, drum);
    if (n) return n;
  }
  return drum ? 'Drums' : GM_NAMES[t.program];
}
function playOnly() { return app.view === 'edit' && app.scope === 'track' ? app.track : null; }
function syncScope() {
  const o = playOnly();
  if (player.only !== o) { player.only = o; player.refresh(app.song); if (player.playing) synth.stopAll(); }
}
document.querySelectorAll('#scopeSeg button').forEach(b => {
  b.classList.toggle('on', b.dataset.scope === app.scope);
  b.onclick = () => {
    app.scope = b.dataset.scope; store.setPref('scope', app.scope);
    document.querySelectorAll('#scopeSeg button').forEach(x => x.classList.toggle('on', x === b));
    syncScope();
    toast(app.scope === 'track' ? '편집 중인 트랙만 재생해요' : '모든 트랙을 재생해요');
  };
});
$('#btnPlay').onclick = () => play();
// section playback: the selected bars
$('#btnBPlay').onclick = () => {
  if (player.playing) { play(); return; }
  const s = app.bsel, bt = barTicks(app.song);
  play({ start: s.b0 * bt, end: (s.b1 + 1) * bt });
  toast(`마디 ${s.b0 + 1}–${s.b1 + 1} 반복 재생`);
};
$('#btnRew').onclick = () => {
  app.setPlayhead(0);
  pr.sx = 0; pr.clamp();
  $('#gridWrap').scrollTo({ left: 0, behavior: 'smooth' });
};
$('#btnLoop').onclick = () => { app.loop = !app.loop; $('#btnLoop').classList.toggle('on', app.loop); if (player.playing && !player.range) player.loop = app.loop; };
$('#btnUndo').onclick = () => app.hi > 0 && restore(app.hi - 1);
$('#btnRedo').onclick = () => app.hi < app.hist.length - 1 && restore(app.hi + 1);
let lastBar = -1, frameN = 0;
(function frame() {
  // light sound mode: redraw the screen less often so the phone has more time for audio
  if (player.playing && (synth.quality !== 'light' || ++frameN % 3 === 0)) {
    app.liveTick = player.tick();
    updatePos();
    // behind an open sheet nobody sees the screen: skip the redraw and leave the time to audio
    if (sheet.hidden) { if (app.view === 'edit') pr.follow(app.liveTick); else drawSongHead(); }
  }
  requestAnimationFrame(frame);
})();

// ---------- views ----------
function setView(v) {
  // entering the editor always starts in view mode, so a stray tap can't change notes
  if (v === 'edit' && app.view !== 'edit') resetEditMode();
  app.view = v;
  document.body.dataset.view = v;
  if (v === 'song' && songDirty) { songDirty = false; renderSong(); }
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  if (v === 'edit') { pr.resize(); pr.invalidate(); fillTrackSelect(); }
  syncScope();
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => setView(b.dataset.view));

// ---------- song (block) view ----------
// display order: drum tracks first (the first one pinned on top). Block selection uses rows of this order.
let ORDER = [];
function calcOrder() {
  const t = app.song.tracks;
  ORDER = [...t.keys()].filter(i => t[i].drum).concat([...t.keys()].filter(i => !t[i].drum));
  return ORDER;
}
const lastRow = () => app.song.tracks.length - 1;
const grid = $('#grid');
const view = { tracks: store.getPref('viewTracks', 8), bars: store.getPref('viewBars', 4) };
function layoutGrid() {
  const wrap = $('#gridWrap');
  const thw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--thw')) || 124;
  const cw = Math.max(24, Math.floor((wrap.clientWidth - thw) / view.bars));
  const ch = Math.max(28, Math.floor((wrap.clientHeight - 30) / view.tracks));
  grid.style.setProperty('--cw', cw + 'px');
  grid.style.setProperty('--ch', ch + 'px');
  grid.classList.toggle('compact', ch < 36);
}
new ResizeObserver(layoutGrid).observe($('#gridWrap'));
const BAR_STEPS = [1, 2, 3, 4, 6, 8, 12, 16];
function setViewBars(n) {
  view.bars = n; store.setPref('viewBars', n); layoutGrid();
  toast(`한 화면에 ${n}마디`, 1200);
}
$('#btnSZoomIn').onclick = () => { const i = BAR_STEPS.indexOf(view.bars); setViewBars(BAR_STEPS[Math.max(0, (i < 0 ? 3 : i) - 1)]); };
$('#btnSZoomOut').onclick = () => { const i = BAR_STEPS.indexOf(view.bars); setViewBars(BAR_STEPS[Math.min(BAR_STEPS.length - 1, (i < 0 ? 3 : i) + 1)]); };

// mini piano-roll of one bar as SVG
function preview(notes, a, bt, lo, hi, col) {
  const span = hi - lo + 1;
  let r = '';
  for (const n of notes) {
    if (n.t >= a + bt) break;
    if (n.t + n.d <= a) continue;
    const x = Math.max(0, n.t - a), w = Math.max(bt / 64, Math.min(n.t + n.d, a + bt) - Math.max(n.t, a));
    r += `<rect x="${x}" y="${hi - n.n}" width="${w}" height="1" fill-opacity="${(0.55 + 0.45 * n.v / 127).toFixed(2)}"/>`;
  }
  return r ? `<svg viewBox="0 0 ${bt} ${span}" preserveAspectRatio="none" fill="${col}">${r}</svg>` : '';
}

function renderSong() {
  const s = app.song, bt = barTicks(s);
  const solo = s.tracks.some(t => t.solo);
  calcOrder();
  let h = `<div class="corner">트랙 / 마디</div>`;
  const tb = [];
  for (let b = 0; b < s.bars; b++) {
    const bpm = bpmAtBar(s, b), starts = (s.tempos || []).find(c => c.bar === b);
    tb[b] = bpm !== s.bpm;
    const hsel = app.bsel && app.bsel.t0 === 0 && app.bsel.t1 === lastRow() && b >= app.bsel.b0 && b <= app.bsel.b1;
    h += `<div class="bh${tb[b] ? ' tb' : ''}${hsel ? ' hsel' : ''}" data-b="${b}">${b + 1}${starts ? `<small>♩${bpm}</small>` : ''}</div>`;
  }
  ORDER.forEach((i, row) => {
    const t = s.tracks[i];
    let lo = 127, hi = 0;
    for (const n of t.notes) { if (n.n < lo) lo = n.n; if (n.n > hi) hi = n.n; }
    if (hi - lo < 11) { const m = (lo + hi) >> 1; lo = m - 6; hi = m + 5; }
    lo -= 1; hi += 1;
    const silent = solo ? !t.solo : t.mute;
    const pin = row === 0 && t.drum ? ' pin' : '';
    h += `<div class="th${pin} ${i === app.track ? 'cur' : ''} ${silent ? 'silent' : ''}" data-t="${i}">
      <span class="dot" style="background:${trackColor(i)}"></span>
      <span class="tn"><b>${i + 1}</b> ${esc(t.name)}<small>${esc(soundLabel(i, t))}${t.set && SOUND_SETS[t.set] && SOUND_SETS[t.set].short ? ' · ' + SOUND_SETS[t.set].short : ''}</small></span>
      <button class="ms m ${t.mute ? 'on' : ''}" data-mute="${i}">M</button><button class="ms s ${t.solo ? 'on' : ''}" data-solo="${i}">S</button></div>`;
    for (let b = 0; b < s.bars; b++) {
      const svg = t.notes.length ? preview(t.notes, b * bt, bt, lo, hi, trackColor(i)) : '';
      const sel = app.bsel && row >= app.bsel.t0 && row <= app.bsel.t1 && b >= app.bsel.b0 && b <= app.bsel.b1;
      h += `<div class="cell${pin}${tb[b] ? ' tb' : ''} ${svg ? 'has' : ''} ${sel ? 'sel' : ''}" data-r="${row}" data-b="${b}"${svg ? ` style="--c:${trackColor(i)}"` : ''}>${svg}</div>`;
    }
  });
  if (s.tracks.length < MAX_TRACKS) h += `<div class="th addtr" data-add="1">＋ 트랙 추가 <small>${s.tracks.length}/${MAX_TRACKS}</small></div>`;
  grid.style.gridTemplateColumns = `var(--thw) repeat(${s.bars}, var(--cw))`;
  grid.innerHTML = h;
  layoutGrid();
  lastBar = -1; renderSongHead();
  updateBlockTools();
}
function renderSongHead() {
  const b = Math.floor(app.playTick / barTicks(app.song));
  grid.querySelectorAll('.bh').forEach(e => e.classList.toggle('now', +e.dataset.b === b));
  drawSongHead();
}
function drawSongHead() {
  let ph = $('#songPh');
  if (!ph) { ph = document.createElement('div'); ph.id = 'songPh'; grid.appendChild(ph); }
  if (app.liveTick == null) { ph.style.display = 'none'; return; }
  const cw = parseFloat(grid.style.getPropertyValue('--cw')) || 34;
  const thw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--thw')) || 124;
  const x = thw + app.liveTick / barTicks(app.song) * cw;
  ph.style.display = 'block';
  ph.style.transform = `translateX(${x}px)`;
  // keep the line in view
  const w = $('#gridWrap');
  if (x - w.scrollLeft > w.clientWidth - 20 || x - w.scrollLeft < thw) w.scrollLeft = x - thw - 10;
}
let rangeMode = false, rangeFresh = false;

$('#btnRange').onclick = () => {
  rangeMode = !rangeMode; rangeFresh = rangeMode; $('#btnRange').classList.toggle('on', rangeMode); document.body.classList.toggle('rangeMode', rangeMode);
  if (!rangeMode && app.bsel) { app.bsel = null; renderSong(); toast('선택을 해제했어요'); }
  else if (rangeMode) toast('범위: 시작 칸과 끝 칸을 탭하세요. 다시 누르면 해제');
};
const barHold = { timer: null, fired: false, x: 0, y: 0 };
grid.addEventListener('pointerdown', e => {
  const bh = e.target.closest('.bh');
  clearTimeout(barHold.timer); barHold.fired = false;
  if (!bh || rangeMode) return;
  barHold.x = e.clientX; barHold.y = e.clientY;
  barHold.timer = setTimeout(() => {
    barHold.fired = true;
    const b = +bh.dataset.b;
    if (navigator.vibrate) navigator.vibrate(15);
    app.setPlayhead(b * barTicks(app.song));
    // the click that follows the long press must not land on the sheet's backdrop and close it
    const swallow = ev => { ev.stopPropagation(); ev.preventDefault(); };
    document.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 700);
    openBarSheet(b);
  }, 500);
});
grid.addEventListener('pointermove', e => { if (barHold.timer && Math.hypot(e.clientX - barHold.x, e.clientY - barHold.y) > 10) { clearTimeout(barHold.timer); barHold.timer = null; } });
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => grid.addEventListener(t, () => { clearTimeout(barHold.timer); barHold.timer = null; }));
grid.addEventListener('contextmenu', e => { if (e.target.closest('.bh')) e.preventDefault(); });
grid.addEventListener('click', e => {
  app.unlock();
  const m = e.target.closest('[data-mute],[data-solo]');
  if (m) {
    const i = +(m.dataset.mute ?? m.dataset.solo), t = app.song.tracks[i];
    if (m.dataset.mute !== undefined) t.mute = !t.mute; else t.solo = !t.solo;
    app.commit(); return;
  }
  if (e.target.closest('[data-add]')) { openAddTrack(); return; }
  const th = e.target.closest('.th');
  if (th) { app.track = +th.dataset.t; renderSong(); openTrackSheet(app.track); return; }
  const bh = e.target.closest('.bh');
  if (bh) {
    const b = +bh.dataset.b, s = app.bsel;
    if (rangeMode) {
      // select whole bars (all tracks)
      const whole = !rangeFresh && s && s.t0 === 0 && s.t1 === lastRow();
      rangeFresh = false;
      const ab = whole ? (s.ab ?? s.b0) : b;
      app.bsel = { t0: 0, t1: lastRow(), b0: Math.min(ab, b), b1: Math.max(ab, b), at: 0, ab };
      renderSong(); return;
    }
    // a tap only moves the start position; a long press opens the bar's tempo settings
    if (barHold.fired) { barHold.fired = false; return; }
    app.setPlayhead(b * barTicks(app.song));
    return;
  }
  const c = e.target.closest('.cell');
  if (!c) return;
  const r = +c.dataset.r, b = +c.dataset.b;
  const s = app.bsel;
  if (rangeMode && s && !rangeFresh) {
    const at = s.at ?? s.t0, ab = s.ab ?? s.b0;
    app.bsel = { t0: Math.min(at, r), t1: Math.max(at, r), b0: Math.min(ab, b), b1: Math.max(ab, b), at, ab };
  } else if (!rangeMode && s && s.t0 === r && s.t1 === r && s.b0 === b && s.b1 === b) {
    openEditor(ORDER[r], b); return;
  } else {
    app.bsel = { t0: r, t1: r, b0: b, b1: b };
    rangeFresh = false;
  }
  app.track = ORDER[r];
  renderSong();
});
function openEditor(t, bar) {
  app.track = t;
  setView('edit');
  // the start position (yellow line) moves to the bar being edited
  app.setPlayhead(bar * barTicks(app.song));
  pr.centerOn(bar);
}
function updateBlockTools() {
  const has = !!app.bsel;
  ['#btnBCopy', '#btnBClear', '#btnBEdit'].forEach(s => $(s).disabled = !has);
  $('#btnBDel').disabled = app.song.bars <= 1;
  $('#btnTDel').disabled = app.song.tracks.length <= 1;
  $('#btnTAdd').disabled = app.song.tracks.length >= MAX_TRACKS;
  $('#btnBPlay').disabled = !has && !player.playing;
  $('#btnBPaste').disabled = !(has && app.bclip);
  const tn = r => ORDER[r] + 1;
  const all = has && app.bsel.t0 === 0 && app.bsel.t1 === lastRow();
  $('#selInfo').textContent = !has ? '칸을 탭해서 블록 선택 · 같은 칸을 한 번 더 탭하면 편집' : all ? `모든 트랙 · 마디 ${app.bsel.b0 + 1}${app.bsel.b1 > app.bsel.b0 ? '–' + (app.bsel.b1 + 1) : ''}` : `트랙 ${tn(app.bsel.t0)}${app.bsel.t1 > app.bsel.t0 ? '–' + tn(app.bsel.t1) : ''} · 마디 ${app.bsel.b0 + 1}${app.bsel.b1 > app.bsel.b0 ? '–' + (app.bsel.b1 + 1) : ''}`;
}
const inRange = (n, a, b) => n.t >= a && n.t < b;
$('#btnBCopy').onclick = () => {
  const s = app.bsel, bt = barTicks(app.song), a = s.b0 * bt, b = (s.b1 + 1) * bt;
  app.bclip = { bars: s.b1 - s.b0 + 1, rows: [] };
  for (let r = s.t0; r <= s.t1; r++) app.bclip.rows.push(app.song.tracks[ORDER[r]].notes.filter(n => inRange(n, a, b)).map(n => ({ ...n, t: n.t - a })));
  toast('블록을 복사했어요. 붙여넣을 칸을 선택하고 [붙여넣기]');
  updateBlockTools();
};
$('#btnBPaste').onclick = () => {
  const s = app.bsel, c = app.bclip, bt = barTicks(app.song);
  // paste repeatedly to fill a selected range that is longer than the clip
  const span = Math.max(c.bars, s.b1 - s.b0 + 1);
  const reps = Math.max(1, Math.floor(span / c.bars));
  for (let r = 0; r < reps; r++) {
    const dest = (s.b0 + r * c.bars) * bt;
    c.rows.forEach((notes, i) => {
      const tr = app.song.tracks[ORDER[s.t0 + i]]; if (!tr) return;
      tr.notes = tr.notes.filter(n => !inRange(n, dest, dest + c.bars * bt)).concat(notes.map(n => ({ ...n, t: n.t + dest })));
      tr.notes.sort((a, b) => a.t - b.t || a.n - b.n);
    });
  }
  app.song.bars = Math.max(app.song.bars, s.b0 + reps * c.bars);
  app.commit();
};
$('#btnBClear').onclick = () => {
  const s = app.bsel, bt = barTicks(app.song), a = s.b0 * bt, b = (s.b1 + 1) * bt;
  for (let r = s.t0; r <= s.t1; r++) app.song.tracks[ORDER[r]].notes = app.song.tracks[ORDER[r]].notes.filter(n => !inRange(n, a, b));
  app.commit();
};
// bars to act on: the yellow bar (start line). A selected block only widens it to several bars
// when that yellow bar is inside the selection; a selected block elsewhere is ignored.
function barRange() {
  const b = Math.min(app.song.bars - 1, Math.floor(app.playTick / barTicks(app.song)));
  const s = app.bsel;
  if (s && b >= s.b0 && b <= s.b1) return { b0: s.b0, b1: s.b1 };
  return { b0: b, b1: b };
}
$('#btnBIns').onclick = () => {
  // empty bars right after the chosen bars, as many as are chosen
  const r = barRange(), bt = barTicks(app.song), n = r.b1 - r.b0 + 1, at = r.b1 + 1, a = at * bt;
  app.song.tracks.forEach(t => t.notes.forEach(o => { if (o.t >= a) o.t += n * bt; }));
  (app.song.tempos || []).forEach(c => { if (c.bar >= at) c.bar += n; });
  app.song.bars += n;
  app.bsel = app.bsel ? { ...app.bsel, b0: at, b1: at + n - 1, ab: at } : { t0: 0, t1: lastRow(), b0: at, b1: at + n - 1, at: 0, ab: at };
  app.commit(); toast(`마디 ${r.b1 + 1} 뒤에 빈 마디 ${n}개를 넣었어요`);
};
$('#btnBDel').onclick = () => {
  const r = barRange(), bt = barTicks(app.song), n = Math.min(r.b1 - r.b0 + 1, app.song.bars - 1), a = r.b0 * bt, b = a + n * bt;
  if (n < 1) return;
  // notes that start before the deleted bars but ring into them are cut at the cut, so the song
  // does not grow back by itself (that made the last bar impossible to delete)
  app.song.tracks.forEach(t => { t.notes = t.notes.filter(o => !inRange(o, a, b)); t.notes.forEach(o => { if (o.t < a && o.t + o.d > a) o.d = Math.max(10, a - o.t); if (o.t >= b) o.t -= n * bt; }); });
  // tempo changes: keep the tempo that was active at the end of the deleted range
  const song = app.song, endBpm = bpmAtBar(song, r.b0 + n - 1);
  const hadChange = (song.tempos || []).some(c => c.bar >= r.b0 && c.bar < r.b0 + n);
  song.tempos = (song.tempos || []).filter(c => c.bar < r.b0 || c.bar >= r.b0 + n).map(c => c.bar >= r.b0 + n ? { ...c, bar: c.bar - n } : c);
  if (hadChange && !song.tempos.some(c => c.bar === r.b0)) setTempoAt(song, r.b0, endBpm); else setTempoAt(song, 0, song.bpm);
  song.bars -= n;
  // keep a selection on the bar that now sits there, so pressing again deletes the next one, not bar 1
  const keep = Math.min(r.b0, song.bars - 1);
  if (app.bsel) app.bsel = { ...app.bsel, b0: keep, b1: keep, ab: keep };
  // the yellow line stays on the bar that slid into the deleted place
  app.playTick = keep * bt;
  app.commit(); toast(`마디 ${r.b0 + 1}${n > 1 ? '–' + (r.b0 + n) : ''}을(를) 지웠어요 (↶로 되돌리기)`, 3000);
};
// track + / −: next to the selected track
$('#btnTAdd').onclick = () => openAddTrack(app.track + 1);
let tDelArm = null;
$('#btnTDel').onclick = () => {
  const btn = $('#btnTDel'), i = app.track, t = app.song.tracks[i];
  if (!t || app.song.tracks.length <= 1) return;
  if (tDelArm !== i) {
    tDelArm = i; btn.textContent = '정말?'; btn.classList.add('danger');
    toast(`"${t.name}" 트랙을 지우려면 한 번 더 누르세요`, 2500);
    setTimeout(() => { if (tDelArm === i) { tDelArm = null; btn.textContent = '트랙－'; btn.classList.remove('danger'); } }, 2500);
    return;
  }
  tDelArm = null; btn.textContent = '트랙－'; btn.classList.remove('danger');
  app.song.tracks.splice(i, 1);
  app.track = Math.min(i, app.song.tracks.length - 1);
  app.bsel = null; pr.sel.clear(); app.commit(); fillTrackSelect();
  toast(`"${t.name}" 트랙을 지웠어요. ↶로 되돌릴 수 있어요`, 3500);
};
$('#btnBEdit').onclick = () => openEditor(ORDER[app.bsel.t0], app.bsel.b0);
function updateKeyBtn() {
  const k = app.song.transpose || 0;
  $('#btnKey').textContent = `키 ${k > 0 ? '+' : ''}${k}`;
  $('#btnKey').classList.toggle('on', k !== 0);
}
$('#btnKey').onclick = () => {
  const s = app.song;
  const render = b => { const k = s.transpose || 0; b.querySelector('#kV').textContent = (k > 0 ? '+' : '') + k; };
  openSheet(`
    <h2>전체 키 (피치) <small>드럼 제외</small></h2>
    <p class="small">음표는 그대로 두고, 재생할 때만 모든 트랙(드럼 빼고)을 반음 단위로 올리거나 내려요. MIDI로 내보낼 때도 반영돼요.</p>
    <div class="row keyrow"><button id="kOm">−12</button><button id="kM">−1</button><b id="kV" class="kv"></b><button id="kP">+1</button><button id="kOp">+12</button></div>
    <div class="row"><button id="kReset">0으로 되돌리기</button></div>
    <div class="row"><button id="kApply">음표에 실제로 적용하고 0으로</button></div>
    <button data-close class="close">닫기</button>`, b => {
    render(b);
    const add = d => () => { s.transpose = Math.max(-24, Math.min(24, (s.transpose || 0) + d)); render(b); app.commit(); updateKeyBtn(); app.preview(60); };
    b.querySelector('#kOm').onclick = add(-12); b.querySelector('#kM').onclick = add(-1);
    b.querySelector('#kP').onclick = add(1); b.querySelector('#kOp').onclick = add(12);
    b.querySelector('#kReset').onclick = () => { s.transpose = 0; render(b); app.commit(); updateKeyBtn(); };
    b.querySelector('#kApply').onclick = () => {
      const k = s.transpose || 0; if (!k) return;
      s.tracks.forEach(t => { if (!t.drum) t.notes.forEach(n => { n.n = Math.max(0, Math.min(127, n.n + k)); }); });
      s.transpose = 0; render(b); app.commit(); updateKeyBtn(); toast(`음표를 ${k > 0 ? '+' : ''}${k} 옮겼어요`);
    };
  });
};

// ---------- editor view ----------
function fillTrackSelect() {
  const sel = $('#trackSel');
  sel.innerHTML = app.song.tracks.map((t, i) => `<option value="${i}">${i + 1}. ${esc(t.name)}${t.notes.length ? ' •' : ''}</option>`).join('');
  sel.value = app.track;
}
$('#btnInst').onclick = () => openTrackSheet(app.track, true);
$('#trackSel').onchange = e => { app.track = +e.target.value; pr.centerOn(); renderSong(); updateEditTools(); syncScope(); };
$('#lenSel').innerHTML = LENGTHS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
$('#lenSel').value = app.len;
$('#lenSel').onchange = e => { if (e.target.value === 'recent') return; app.len = +e.target.value; app.noteLen = null; store.setPref('len', app.len); updateLenInfo(); pr.invalidate(); };
Object.defineProperty(app, 'noteLenOrLen', { get() { return app.noteLen || app.len; } });
function lenName(d) {
  const hit = LENGTHS.find(([v]) => v === d);
  if (hit) return hit[1].split(' ')[0];
  return `${+(d / PPQ).toFixed(2)}박`;
}
function updateLenInfo() {
  const sel = $('#lenSel');
  let opt = sel.querySelector('option[data-recent]');
  if (app.noteLen && app.noteLen !== app.len) {
    if (!opt) { opt = document.createElement('option'); opt.dataset.recent = 1; sel.prepend(opt); }
    opt.value = 'recent'; opt.textContent = `최근 ${lenName(app.noteLen)}`;
    sel.value = 'recent';
  } else { if (opt) opt.remove(); sel.value = app.len; }
}
$('#velSel').innerHTML = VELS.map(v => `<option value="${v}">세기 ${v}</option>`).join('');
app.vel = VELS.reduce((a, b) => Math.abs(b - app.vel) < Math.abs(a - app.vel) ? b : a);
$('#velSel').value = app.vel;
$('#velSel').onchange = e => {
  if (e.target.value === 'mixed') return;
  app.vel = +e.target.value; store.setPref('vel', app.vel);
  if (pr.sel.size) { pr.sel.forEach(n => n.v = app.vel); app.commit(); updateEditTools(); toast(`선택한 음표 ${pr.sel.size}개의 세기를 ${app.vel}로`); }
};
document.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => {
  app.mode = b.dataset.mode;
  document.querySelectorAll('#modeSeg button').forEach(x => x.classList.toggle('on', x === b));
  if (app.mode !== 'select') pr.sel.clear();
  pr.invalidate(); updateEditTools();
  toast({ view: '보기: 탭해도 아무것도 바뀌지 않아요 (끌어서 이동)', input: '입력: 빈 곳 탭 = 추가, 음표 탭 = 삭제', select: '선택: 음표를 골라 세기·높이를 바꿔요 (숫자 = 세기)' }[app.mode]);
});
function resetEditMode() {
  app.mode = 'view';
  document.querySelectorAll('#modeSeg button').forEach(x => x.classList.toggle('on', x.dataset.mode === 'view'));
  pr.sel.clear(); pr.invalidate(); updateEditTools();
}
$('#btnZoomIn').onclick = () => pr.zoom(1.3, undefined, 1.2);
$('#btnZoomOut').onclick = () => pr.zoom(1 / 1.3, undefined, 1 / 1.2);
function updateEditTools() {
  const n = pr.sel.size;
  document.body.classList.toggle('hasSel', n > 0);
  document.body.classList.toggle('selectMode', app.mode === 'select');
  $('#selCount').textContent = n ? `${n}개 선택` : '선택 없음';
  ['#btnNCopy', '#btnNDel', '#btnUp', '#btnDown', '#btnOctUp', '#btnOctDown'].forEach(s => $(s).disabled = !n);
  $('#btnNPaste').disabled = !app.nclip;
  // velocity menu shows the selected notes' velocity
  const near = v => VELS.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);
  const vs = new Set([...pr.sel].map(o => o.v));
  // mixed velocities: show a placeholder so picking ANY value (even the same as before) applies it
  const vsel = $('#velSel');
  let mix = vsel.querySelector('option[value=mixed]');
  if (vs.size > 1) {
    if (!mix) { mix = document.createElement('option'); mix.value = 'mixed'; mix.disabled = true; vsel.prepend(mix); }
    mix.textContent = `세기 ${Math.min(...vs)}–${Math.max(...vs)}`;
    vsel.value = 'mixed';
  } else {
    if (mix) mix.remove();
    vsel.value = near(vs.size === 1 ? [...vs][0] : app.vel);
  }
  vsel.classList.toggle('mixed', vs.size > 1);
}
$('#btnAll').onclick = () => { pr.sel = new Set(app.song.tracks[app.track].notes); pr.invalidate(); updateEditTools(); };
$('#btnNCopy').onclick = () => {
  const ns = [...pr.sel]; const t0 = Math.min(...ns.map(n => n.t));
  app.nclip = ns.map(n => ({ ...n, t: n.t - t0 }));
  toast('복사했어요. 노란 선(재생 위치)에 붙여넣어요'); updateEditTools();
};
$('#btnNPaste').onclick = () => {
  const at = Math.round(app.playTick / app.len) * app.len;
  const notes = app.song.tracks[app.track].notes;
  const added = app.nclip.map(n => ({ ...n, t: n.t + at }));
  notes.push(...added); notes.sort((a, b) => a.t - b.t || a.n - b.n);
  const endBar = Math.ceil(Math.max(...added.map(n => n.t + n.d)) / barTicks(app.song));
  app.song.bars = Math.max(app.song.bars, endBar);
  pr.sel = new Set(added);
  if (app.mode !== 'select') document.querySelector('#modeSeg [data-mode=select]').click();
  app.commit();
};
$('#btnNDel').onclick = () => { const tr = app.song.tracks[app.track]; tr.notes = tr.notes.filter(n => !pr.sel.has(n)); pr.sel.clear(); app.commit(); };
const shift = d => () => {
  const ns = [...pr.sel]; if (ns.some(n => n.n + d < 0 || n.n + d > 127)) return;
  ns.forEach(n => n.n += d); app.preview(ns[0].n); app.commit();
};
$('#btnUp').onclick = shift(1); $('#btnDown').onclick = shift(-1);
$('#btnOctUp').onclick = shift(12); $('#btnOctDown').onclick = shift(-12);

// ---------- sheets ----------
const sheet = $('#sheet');
function openSheet(html, onMount) {
  const body = sheet.querySelector('.body');
  body.innerHTML = html;
  sheet.onpresets = null;
  sheet.hidden = false;
  sheet.querySelector('.panel').scrollTop = 0;
  requestAnimationFrame(() => sheet.classList.add('open'));
  onMount && onMount(sheet.querySelector('.body'));
}
function closeSheet() { sheet.classList.remove('open'); setTimeout(() => sheet.hidden = true, 200); }
sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-close]')) closeSheet(); });

function instrumentOptions(sel) {
  let h = '';
  for (let f = 0; f < 16; f++) {
    h += `<optgroup label="${GM_FAMILIES[f]}">`;
    for (let p = f * 8; p < f * 8 + 8; p++) h += `<option value="${p}" ${p === sel ? 'selected' : ''}>${p + 1}. ${GM_NAMES[p]}</option>`;
    h += '</optgroup>';
  }
  return h;
}
function openTrackSheet(i, fromEditor = false) {
  const t = app.song.tracks[i], drum = !!t.drum;
  openSheet(`
    <h2><span class="dot" style="background:${trackColor(i)}"></span> 트랙 ${i + 1} <small>${drum ? '드럼 트랙' : '악기 트랙'}</small></h2>
    ${fromEditor ? '' : `<div class="row trkops"><button id="tAdd">＋ 새 트랙</button><button id="tDup">⧉ 복제</button><button id="tDel" class="danger" ${app.song.tracks.length <= 1 ? 'disabled' : ''}>🗑 트랙 삭제</button></div>`}
    <label>이름<input id="tName" maxlength="24" value="${esc(t.name)}"></label>
    ${drum ? '' : `<label>악기 (General MIDI)<select id="tProg">${instrumentOptions(t.program)}</select></label>`}
    <label>소리 팩<select id="tSet"></select></label>
    <label id="tVarL">${drum ? '드럼 킷' : '소리 종류'} <small id="tVarN"></small><select id="tVar"></select></label>
    <div class="row"><button id="tHear">▶ 미리듣기</button></div>
    <label>볼륨 <span id="tVolV">${t.volume}</span><input type="range" id="tVol" min="0" max="127" value="${t.volume}"></label>
    <label>좌우 (팬) <span id="tPanV">${t.pan - 64}</span><input type="range" id="tPan" min="0" max="127" value="${t.pan}"></label>
    <label>리버브 (울림) <span id="tRevV">${t.rev ?? 40}</span><input type="range" id="tRev" min="0" max="127" value="${t.rev ?? 40}"></label>
    <label>코러스 (넓게 퍼짐) <span id="tChoV">${t.cho ?? 0}</span><input type="range" id="tCho" min="0" max="127" value="${t.cho ?? 0}"></label>
    <div class="row">
      <button id="tMute" class="${t.mute ? 'on' : ''}">뮤트 M</button>
      <button id="tSolo" class="${t.solo ? 'on' : ''}">솔로 S</button>
    </div>
    ${fromEditor ? '' : `<div class="row">
      <button id="tEdit" class="primary">이 트랙 편집하기 ✎</button>
    </div>
    <div class="row"><button id="tClear" class="danger">노트 모두 지우기 (${t.notes.length}개)</button></div>`}
    <button data-close class="close">닫기</button>`, b => {
    let changed = false;
    b.querySelector('#tName').oninput = e => { t.name = e.target.value || `트랙 ${i + 1}`; changed = true; };
    const prog = b.querySelector('#tProg'), setSel = b.querySelector('#tSet'), varSel = b.querySelector('#tVar');
    const fillSets = () => {
      const opts = Object.entries(SOUND_SETS).filter(([k]) => setFits(k, drum, t.program));
      const def = SOUND_SETS[synth.set];
      const groups = [['사운드폰트', opts.filter(([, v]) => v.pack)], ['합성 소리', opts.filter(([, v]) => !v.pack)]];
      setSel.innerHTML = `<option value="">기본 설정 따름 (${def.name.split(' · ')[0]})</option>` +
        groups.filter(([, o]) => o.length).map(([g, o]) => `<optgroup label="${g}">${o.map(([k, v]) => `<option value="${k}">${v.name}${v.pack && !hasPackNow(k) ? ' (안 받음)' : ''}</option>`).join('')}</optgroup>`).join('');
      setSel.value = t.set && setFits(t.set, drum, t.program) ? t.set : '';
      fillVars();
    };
    // variations of this instrument (or drum kits) in the chosen pack
    const fillVars = () => {
      const key = synth.setFor(i, t.program), st = SOUND_SETS[key];
      const list = st.pack ? synth.presets(key) : [];
      let opts;
      if (drum) opts = list.filter(p => p[2] === 1 && !/^User/.test(p[3])).sort((a, b) => a[1] - b[1]).map(p => [p[1], p[3]]);
      else opts = list.filter(p => p[2] === 0 && p[1] === t.program).sort((a, b) => a[0] - b[0]).map(p => [p[0], p[3]]);
      const seen = new Set(); opts = opts.filter(o => !seen.has(o[0]) && seen.add(o[0]));
      const cur = drum ? t.program : (t.bank || 0);
      b.querySelector('#tVarL').hidden = !st.pack;
      b.querySelector('#tVarN').textContent = st.pack ? (opts.length ? `${opts.length}가지` : '소리 팩을 받으면 고를 수 있어요') : '';
      if (!opts.some(o => o[0] === cur)) opts.unshift([cur, drum ? 'Standard' : GM_NAMES[t.program]]);
      varSel.innerHTML = opts.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
      varSel.value = cur;
    };
    fillSets();
    sheet.onpresets = () => fillVars();
    if (st0()) synth.loadEngine(synth.setFor(i, t.program));
    function st0() { const k = synth.setFor(i, t.program); return SOUND_SETS[k].pack && hasPackNow(k); }
    const hear = () => {
      synth.syncSong(app.song);
      app.preview(drum ? 36 : 60);
      if (drum) setTimeout(() => app.preview(38), 260), setTimeout(() => app.preview(42), 520);
      preload();
    };
    b.querySelector('#tHear').onclick = () => {
      synth.syncSong(app.song); preload();
      const ns = drum ? [36, 42, 38, 42] : [60, 64, 67, 72];
      ns.forEach((n, k) => setTimeout(() => app.preview(n), k * 260));
    };
    if (prog) prog.onchange = e => { t.program = +e.target.value; t.bank = 0; fillSets(); app.commit(); hear(); };
    setSel.onchange = e => {
      t.set = e.target.value || null; app.commit(); fillVars();
      const k = synth.setFor(i, t.program);
      if (SOUND_SETS[k].pack && !hasPackNow(k)) toast(`${PACKS[k].name}을 아직 안 받았어요. 메뉴 → 소리 팩`, 3500);
      else if (SOUND_SETS[k].pack) synth.loadEngine(k).then(fillVars);
      hear();
    };
    varSel.onchange = e => {
      if (drum) t.program = +e.target.value; else t.bank = +e.target.value;
      app.commit(); hear();
    };
    b.querySelector('#tVol').oninput = e => { t.volume = +e.target.value; b.querySelector('#tVolV').textContent = t.volume; synth.setTrackMix(i, t.volume, t.pan); changed = true; };
    b.querySelector('#tPan').oninput = e => { t.pan = +e.target.value; b.querySelector('#tPanV').textContent = t.pan - 64; synth.setTrackMix(i, t.volume, t.pan); changed = true; };
    const fx = () => { synth.setTrackFx(i, t.rev ?? 40, t.cho ?? 0); changed = true; };
    b.querySelector('#tRev').oninput = e => { t.rev = +e.target.value; b.querySelector('#tRevV').textContent = t.rev; fx(); };
    b.querySelector('#tCho').oninput = e => { t.cho = +e.target.value; b.querySelector('#tChoV').textContent = t.cho; fx(); };
    b.querySelector('#tRev').onchange = b.querySelector('#tCho').onchange = () => app.preview(drum ? 38 : 60);
    b.querySelector('#tMute').onclick = e => { t.mute = !t.mute; e.target.classList.toggle('on', t.mute); app.commit(); };
    b.querySelector('#tSolo').onclick = e => { t.solo = !t.solo; e.target.classList.toggle('on', t.solo); app.commit(); };
    if (!fromEditor) {
      b.querySelector('#tEdit').onclick = () => { if (changed) app.commit(); closeSheet(); openEditor(i, app.bsel ? app.bsel.b0 : 0); };
      const clr = b.querySelector('#tClear');
      clr.onclick = () => {
        if (!clr.dataset.sure) { clr.dataset.sure = 1; clr.textContent = '정말 지울까요? 한 번 더 탭'; return; }
        t.notes = []; app.commit(); closeSheet();
      };
      b.querySelector('#tAdd').onclick = () => { if (changed) app.commit(); sheet.onclose = null; closeSheet(); setTimeout(openAddTrack, 220); };
      b.querySelector('#tDup').onclick = () => {
        if (app.song.tracks.length >= MAX_TRACKS) { toast(`트랙은 ${MAX_TRACKS}개까지예요`); return; }
        if (changed) app.commit();
        const c = JSON.parse(JSON.stringify(t)); c.name = (t.name + ' 2').slice(0, 24); c.solo = false;
        app.song.tracks.splice(i + 1, 0, c);
        app.track = i + 1; app.bsel = null; sheet.onclose = null; closeSheet(); app.commit(); fillTrackSelect(); toast('트랙을 복제했어요');
      };
      const del = b.querySelector('#tDel');
      del.onclick = () => {
        if (app.song.tracks.length <= 1) return;
        if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = t.notes.length ? `음표 ${t.notes.length}개도 함께 지워져요. 한 번 더 탭` : '정말 지울까요? 한 번 더 탭'; return; }
        app.song.tracks.splice(i, 1);
        app.track = Math.min(app.track > i ? app.track - 1 : app.track, app.song.tracks.length - 1);
        app.bsel = null; pr.sel.clear(); sheet.onclose = null; closeSheet(); app.commit(); fillTrackSelect();
        toast('트랙을 지웠어요. 위의 ↶ 되돌리기로 살릴 수 있어요', 3500);
      };
    }
    sheet.onclose = () => { if (changed) { app.commit(); fillTrackSelect(); } };
  });
}

function openAddTrack(pos = null) {
  if (app.song.tracks.length >= MAX_TRACKS) { toast(`트랙은 ${MAX_TRACKS}개까지예요`); return; }
  const presets = [['피아노', 0], ['일렉 피아노', 4], ['오르간', 16], ['어쿠스틱 기타', 25], ['일렉 기타', 27], ['베이스', 33], ['스트링', 48], ['신스 리드', 80], ['신스 패드', 89], ['브라스', 61], ['플루트', 73], ['보컬 (Aah)', 52]];
  openSheet(`
    <h2>＋ 트랙 추가 <small>${app.song.tracks.length}/${MAX_TRACKS}</small></h2>
    <div class="grid2">
      <button data-drum="1" class="primary">🥁 드럼 트랙</button>
      ${presets.map(([n, p]) => `<button data-prog="${p}">${n}</button>`).join('')}
    </div>
    <p class="small">악기는 나중에 트랙 이름을 탭해서 128가지 중에서 바꿀 수 있어요.</p>
    <button data-close class="close">닫기</button>`, b => {
    b.querySelector('.grid2').onclick = e => {
      const btn = e.target.closest('button'); if (!btn) return;
      const drum = !!btn.dataset.drum;
      const t = newTrack(drum ? { name: '드럼', drum: true } : { name: btn.textContent.split(' (')[0], program: +btn.dataset.prog });
      const at = pos == null ? app.song.tracks.length : Math.max(0, Math.min(pos, app.song.tracks.length));
      app.song.tracks.splice(at, 0, t);
      app.track = at; app.bsel = null;
      closeSheet(); app.commit(); fillTrackSelect();
      synth.syncSong(app.song); app.preview(drum ? 36 : 60);
      toast(`${t.name} 트랙을 추가했어요`);
      setTimeout(() => { const el = grid.querySelector(`.th[data-t="${app.track}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); }, 50);
    };
  });
}

// ---------- 샘플 추가: chord accompaniment and drum grooves ----------
function openPatternSheet() {
  const song = app.song, ti = app.track, t = song.tracks[ti], drum = !!t.drum, bt = barTicks(song);
  const saved = store.getPref('pattern', {});
  const st = {
    start: Math.min(song.bars - 1, Math.floor(app.playTick / bt)),
    n: saved.n || 4, key: saved.key ?? 0, prog: saved.prog ?? 0,
    chords: saved.chords && saved.chords.length ? saved.chords : progressionIn(0, PROGRESSIONS[0], 8),
    pid: null, tab: null, tabPids: { ...(saved.tabPids || {}) },
    vel: saved.vel || 90, octave: 0, humanize: saved.humanize ?? true, fills: saved.fills ?? true, crash: saved.crash ?? true, overwrite: true,
    bar: 0, slot: 0, previewing: false, kbd: false, keys: [],
  };
  // pattern lists: drums have loops and fills, other tracks one list per instrument
  const tabs = drum ? ['루프', '필인'] : INSTRUMENTS;
  const tabOf = id => drum ? (isFill(id) ? '필인' : DRUM_PATTERNS.some(p => p.id === id) ? '루프' : undefined) : (CHORD_PATTERNS.find(p => p.id === id) || {}).genre;
  const tabList = tab => drum ? (tab === '필인' ? DRUM_FILLS : DRUM_PATTERNS) : CHORD_PATTERNS.filter(p => p.genre === tab);
  if (drum) { st.pid = [saved.drumPid, 'rock8'].find(id => id && tabOf(id)); st.tab = tabOf(st.pid); }
  else {
    st.tab = instrumentOf(t);
    st.pid = [st.tabPids[st.tab], defaultPattern(t)].find(id => id && tabOf(id) === st.tab) || tabList(st.tab)[0].id;
  }
  let nGroove = st.n;
  if (drum && isFill(st.pid)) st.n = 1;
  while (st.chords.length < 8) st.chords.push([{ r: 0, q: '', b: null }]);
  const save = () => {
    store.setPref('pattern', { n: drum && isFill(st.pid) ? nGroove : st.n, key: st.key, prog: st.prog, chords: st.chords, vel: st.vel, humanize: st.humanize, fills: st.fills, crash: st.crash, drumPid: drum ? st.pid : saved.drumPid, tabPids: st.tabPids });
  };
  const notesNow = () => generate({ track: t, patternId: st.pid, chords: st.chords.slice(0, st.n), startBar: st.start, nBars: st.n, beats: song.beats, vel: st.vel, humanize: st.humanize, fills: st.fills, crash: st.crash, octave: st.octave });
  const chip = (on, attrs, label) => `<button class="chip${on ? ' on' : ''}" ${attrs}>${label}</button>`;
  const render = b => {
    const c = st.chords[st.bar] || [], cur = c[st.slot] || c[0], fm = drum && isFill(st.pid);
    const found = detectChord(st.keys);
    const W = [0, 2, 4, 5, 7, 9, 11], lo = 48, hi = 72, whites = [];
    for (let n = lo; n <= hi; n++) if (W.includes(n % 12)) whites.push(n);
    const kw = 100 / whites.length;
    const keyboard = `<div class="kbdwrap">
        <div class="kbd">${whites.map((n, i) => `<button class="wk${st.keys.includes(n) ? ' on' : ''}" data-key="${n}" style="left:${i * kw}%;width:${kw}%">${n % 12 === 0 ? `<small>도${n === 60 ? "·" : ""}</small>` : ""}</button>`).join('')}
          ${(() => { let o = ''; for (let n = lo; n < hi; n++) if (!W.includes(n % 12)) { const i = whites.indexOf(n - 1); o += `<button class="bk${st.keys.includes(n) ? ' on' : ''}" data-key="${n}" style="left:${(i + 1) * kw - kw * 0.32}%;width:${kw * 0.64}%"></button>`; } return o; })()}</div>
        <div class="prow kres"><b class="${found ? '' : 'none'}">${found ? chordName(found) : st.keys.length ? '코드를 못 찾았어요' : '건반을 눌러 화음을 만드세요'}</b>
          <small>${[...st.keys].sort((x, y) => x - y).map(n => SOLFEGE[n % 12]).join(' · ')}</small></div>
        <div class="prow"><button data-act="kclear">지우기</button><button data-act="kplay" ${st.keys.length ? '' : 'disabled'}>🔊 듣기</button><button data-act="kput" class="primary" ${found ? '' : 'disabled'}>넣기 ✓</button></div>
      </div>`;
    b.querySelector('#pBody').innerHTML = `
      <div class="prow"><span>시작 마디</span><button data-act="s-">−</button><b>${st.start + 1}</b><button data-act="s+">＋</button>
        <span>길이</span><select id="pN" ${fm ? 'disabled' : ''}>${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option ${n === st.n ? 'selected' : ''} value="${n}">${n}마디</option>`).join('')}</select>${fm ? '<small>필인은 1마디</small>' : ''}</div>
      ${drum ? '' : `
      <h3>코드 <small>마디를 탭해서 코드를 바꿔요 (한 마디에 1~4개)</small></h3>
      <div class="prow"><select id="pKey">${ROOTS.map((r, i) => `<option value="${i}" ${i === st.key ? 'selected' : ''}>${r} 키</option>`).join('')}</select>
        <select id="pProg"><option value="">진행 고르기…</option>${PROGRESSIONS.map((p, i) => `<option value="${i}">${p.name}</option>`).join('')}</select>
        <button data-act="tr-" title="반음 내리기">♭</button><button data-act="tr+" title="반음 올리기">♯</button></div>
      <div class="cstrip">${Array.from({ length: st.n }, (_, i) => `<button class="cbar${i === st.bar ? ' on' : ''}" data-bar="${i}"><small>${st.start + i + 1}</small>${st.chords[i].map((x, j) => `<span data-i="${j}">${chordName(x)}</span>`).join(' ')}</button>`).join('')}</div>
      <div class="cedit">
        <div class="prow">${c.map((x, i) => chip(i === st.slot, `data-slot="${i}"`, chordName(x))).join('')}
          ${c.length < 4 ? '<button data-act="add" class="chip">＋ 코드</button>' : ''}${c.length > 1 ? '<button data-act="del" class="chip">－</button>' : ''}
          <button data-act="kbd" class="chip kbdbtn${st.kbd ? ' on' : ''}">🎹 건반으로</button></div>
        ${st.kbd ? keyboard : ''}
        <div class="kgrid">${ROOTS.map((r, i) => chip(cur && cur.r === i, `data-root="${i}"`, r)).join('')}</div>
        <div class="kgrid q">${QUALITY_BUTTONS.map(q => chip(cur && cur.q === q, `data-q="${q}"`, q === '' ? 'M' : q.replace('b5', '♭5'))).join('')}</div>
        <div class="prow"><span>베이스</span><select id="pBass"><option value="">코드 그대로</option>${ROOTS.map((r, i) => `<option value="${i}" ${cur && cur.b === i ? 'selected' : ''}>/${r}</option>`).join('')}</select>
          <input id="pType" placeholder="직접 입력: C Am7 G/B" value="${c.map(chordName).join(' ')}"></div>
        <p class="small">${cur ? `${chordName(cur)} · ${qualityLabel(cur.q)}` : ''}</p>
      </div>`}
      <h3>${drum ? '드럼 패턴' : '반주 패턴'} <small>${tabList(st.tab).length}가지${st.tab === '필인' ? ' · 필인은 1마디' : ''}</small></h3>
      <div class="prow ptabs">${tabs.map(x => chip(x === st.tab, `data-tab="${x}"`, x)).join('')}</div>
      <div class="prow patpick"><button data-act="p-" title="이전 패턴">◀</button>
        <select id="pPat">${tabList(st.tab).map(p => `<option value="${p.id}" ${p.id === st.pid ? 'selected' : ''}>${p.name}</option>`).join('')}</select>
        <button data-act="p+" title="다음 패턴">▶</button></div>
      <div class="prow opts">
        <select id="pVel">${[60, 70, 80, 90, 100, 110, 120].map(v => `<option value="${v}" ${v === st.vel ? 'selected' : ''}>세기 ${v}</option>`).join('')}</select>
        ${drum ? (fm ? '' : `${chip(st.fills, 'data-tog="fills"', '자동 필인')}${chip(st.crash, 'data-tog="crash"', '크래시')}`)
          : `<select id="pOct">${[-1, 0, 1].map(o => `<option value="${o}" ${o === st.octave ? 'selected' : ''}>옥타브 ${o > 0 ? '+' : ''}${o}</option>`).join('')}</select>`}
        ${chip(st.humanize, 'data-tog="humanize"', '사람처럼')}${chip(st.overwrite, 'data-tog="overwrite"', '덮어쓰기')}
      </div>`;
    const setCur = f => { const x = st.chords[st.bar][st.slot]; if (x) f(x); render(b); };
    const q = s => b.querySelector(s);
    if (!drum) {
      q('#pKey').onchange = e => { const d = +e.target.value - st.key; st.key = +e.target.value; st.chords.forEach(bar => bar.forEach(x => { x.r = (x.r + d + 12) % 12; if (x.b != null) x.b = (x.b + d + 12) % 12; })); render(b); };
      q('#pProg').onchange = e => { if (e.target.value === '') return; st.prog = +e.target.value; const pr = PROGRESSIONS[st.prog]; st.chords = progressionIn(st.key, pr, 8); if (pr.bars.length > st.n && pr.bars.length <= 8) st.n = pr.bars.length; st.bar = 0; st.slot = 0; render(b); };
      q('#pBass').onchange = e => setCur(x => { x.b = e.target.value === '' ? null : +e.target.value; });
      q('#pType').onchange = e => {
        const parts = e.target.value.split(/[\s,|]+/).filter(Boolean).map(parseChord);
        if (!parts.length || parts.some(x => !x) || parts.length > 4) { toast('코드를 읽지 못했어요. 예: C Am7 G/B (한 마디에 4개까지)', 3000); return; }
        st.chords[st.bar] = parts; st.slot = 0; render(b);
      };
    }
    q('#pN').onchange = e => { st.n = nGroove = +e.target.value; st.bar = Math.min(st.bar, st.n - 1); render(b); };
    q('#pPat').onchange = e => pickPattern(e.target.value);
    q('#pVel').onchange = e => { st.vel = +e.target.value; };
    const oct = q('#pOct'); if (oct) oct.onchange = e => { st.octave = +e.target.value; };
    markPlaying();
  };
  // during preview: the chord being heard turns red
  let playTimer = null, pickPattern = () => {};
  const markPlaying = () => {
    const body = document.querySelector('#pBody'); if (!body) return;
    let key = '';
    if (st.previewing && player.playing) {
      const a = st.start * bt, rel = player.tick() - a;
      if (rel >= 0) {
        const i = Math.floor(rel / bt) % st.n, within = rel - Math.floor(rel / bt) * bt;
        const j = chordSpans(st.chords[i], song.beats, bt).findIndex(sp => within >= sp.t && within < sp.end);
        key = i + ':' + j;
      }
    }
    body.querySelectorAll('.cbar span.playing').forEach(el => { if (key !== el.parentNode.dataset.bar + ':' + el.dataset.i) el.classList.remove('playing'); });
    body.querySelectorAll('.cbar.playing').forEach(el => el.classList.remove('playing'));
    if (key) { const [i, j] = key.split(':'); const bar = body.querySelector(`.cbar[data-bar="${i}"]`); if (bar) { bar.classList.add('playing'); const sp = bar.querySelector(`span[data-i="${j}"]`); if (sp) sp.classList.add('playing'); } }
  };
  openSheet(`
    <h2>＋ 샘플 추가 <small><span class="dot" style="background:${trackColor(ti)}"></span> ${esc(t.name)}</small></h2>
    <div id="pBody"></div>
    <div class="row sticky-foot"><button id="pPlay">▶ 미리듣기</button><button id="pApply" class="primary">넣기 ✓</button></div>
    <button data-close class="close">닫기</button>`, b => {
    render(b);
    b.querySelector('#pBody').onclick = e => {
      const el = e.target.closest('button'); if (!el) return;
      const d = el.dataset;
      if (d.act === 's-') st.start = Math.max(0, st.start - 1);
      else if (d.act === 's+') st.start = st.start + 1;
      else if (d.act === 'tr-' || d.act === 'tr+') { const k = d.act === 'tr+' ? 1 : 11; st.key = (st.key + k) % 12; st.chords.forEach(bar => bar.forEach(x => { x.r = (x.r + k) % 12; if (x.b != null) x.b = (x.b + k) % 12; })); }
      else if (d.bar != null) { st.bar = +d.bar; st.slot = 0; }
      else if (d.slot != null) st.slot = +d.slot;
      else if (d.act === 'add') { const bar = st.chords[st.bar]; bar.push({ ...bar[bar.length - 1] }); st.slot = bar.length - 1; }
      else if (d.act === 'del') { const bar = st.chords[st.bar]; bar.splice(st.slot, 1); st.slot = Math.min(st.slot, bar.length - 1); }
      else if (d.root != null) { const x = st.chords[st.bar][st.slot]; x.r = +d.root; x.b = null; previewChord(x); }
      else if (d.q != null) { const x = st.chords[st.bar][st.slot]; x.q = d.q; previewChord(x); }
      else if (d.act === 'p-' || d.act === 'p+') {
        const L = tabList(st.tab), i = L.findIndex(p => p.id === st.pid);
        pickPattern(L[(i + (d.act === 'p+' ? 1 : L.length - 1)) % L.length].id); return;
      }
      else if (d.tab) { if (d.tab !== st.tab) { st.tab = d.tab; pickPattern(st.tabPids[d.tab] && tabOf(st.tabPids[d.tab]) === d.tab ? st.tabPids[d.tab] : tabList(d.tab)[0].id); } return; }
      else if (d.act === 'kbd') { st.kbd = !st.kbd; }
      else if (d.key != null) { const n = +d.key, i = st.keys.indexOf(n); if (i >= 0) st.keys.splice(i, 1); else { st.keys.push(n); app.preview(n - (song.transpose || 0), 80); } }
      else if (d.act === 'kclear') st.keys = [];
      else if (d.act === 'kplay') { st.keys.forEach(n => app.preview(n - (song.transpose || 0), 80)); return; }
      else if (d.act === 'kput') {
        const x = detectChord(st.keys); if (!x) return;
        st.chords[st.bar][st.slot] = x;
        const at = `마디 ${st.start + st.bar + 1}`;
        st.keys = [];
        if (st.slot < st.chords[st.bar].length - 1) st.slot++;
        else if (st.bar < st.n - 1) { st.bar++; st.slot = 0; }
        toast(`${chordName(x)} → ${at}에 넣었어요`, 1800);
      }
      else if (d.tog) st[d.tog] = !st[d.tog];
      else return;
      render(b);
    };
    // the song as it would sound with the pattern put in
    const previewSong = () => {
      const clone = unpack(pack(song)), a = st.start * bt, z = (st.start + st.n) * bt;
      clone.bars = Math.max(clone.bars, st.start + st.n);
      const tr = clone.tracks[ti];
      tr.notes = (st.overwrite ? tr.notes.filter(n => n.t < a || n.t >= z) : tr.notes).concat(notesNow()).sort((x, y) => x.t - y.t);
      return clone;
    };
    // swap the pattern under the running preview without stopping (no gap, no click)
    const hotSwap = () => {
      if (!player.playing || st.n * bt !== player.end - player.loopStart || player.loopStart !== st.start * bt) { stopPreview(); b.querySelector('#pPlay').click(); return; }
      player.refresh(previewSong());
    };
    // choosing a pattern; while previewing, hear the new one right away
    pickPattern = id => {
      if (drum && isFill(id) && !isFill(st.pid)) nGroove = st.n;
      st.pid = id; st.tab = tabOf(id); st.tabPids[st.tab] = id;
      st.n = drum && isFill(id) ? 1 : nGroove;
      st.bar = Math.min(st.bar, st.n - 1);
      render(b);
      if (st.previewing) hotSwap();
    };
    // hear a chord while picking it
    const previewChord = x => { if (drum) return; const ns = generate({ track: t, patternId: 'block1', chords: [[x]], startBar: 0, nBars: 1, beats: 4, humanize: false, vel: 80 }); ns.forEach(n => app.preview(n.n - (song.transpose || 0), 80)); };
    const stopPreview = () => { clearInterval(playTimer); playTimer = null; if (st.previewing) { st.previewing = false; player.stop(); player.only = playOnly(); updatePlayBtn(); b.querySelector('#pPlay').textContent = '▶ 미리듣기'; } markPlaying(); };
    b.querySelector('#pPlay').onclick = async () => {
      app.unlock();
      if (st.previewing) { stopPreview(); return; }
      if (player.playing) { player.stop(); updatePlayBtn(); }
      const clone = previewSong(), a = st.start * bt, z = (st.start + st.n) * bt;
      st.previewing = true; b.querySelector('#pPlay').textContent = '■ 멈춤';
      await Promise.race([synth.prepare(clone).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
      if (!st.previewing) return;
      player.only = ti;
      player.start(clone, a, true, { start: a, end: z });
      updatePlayBtn();
      clearInterval(playTimer); playTimer = setInterval(markPlaying, 50);
    };
    b.querySelector('#pApply').onclick = () => {
      stopPreview();
      const a = st.start * bt, z = (st.start + st.n) * bt, ns = notesNow();
      if (st.overwrite) t.notes = t.notes.filter(n => n.t < a || n.t >= z);
      t.notes = t.notes.concat(ns).sort((x, y) => x.t - y.t || x.n - y.n);
      song.bars = Math.max(song.bars, st.start + st.n);
      save(); sheet.onclose = null; closeSheet(); app.commit(); pr.centerOn(st.start);
      toast(`마디 ${st.start + 1}–${st.start + st.n}에 음표 ${ns.length}개를 넣었어요 (↶로 되돌리기)`, 3500);
    };
    sheet.onclose = () => { stopPreview(); save(); };
  });
}
$('#btnPattern').onclick = () => { app.unlock(); openPatternSheet(); };

// ---------- sound packs (downloaded once, then offline) ----------
function openPackSheet(first = false) {
  const row = k => `<div class="pack" data-k="${k}">
      <div><b>${PACKS[k].name}</b> · ${PACKS[k].full} <small>${mb(PACKS[k].size)}</small></div>
      <div class="pbar"><i></i></div>
      <div class="row"><button class="pget primary"></button><button class="pdel danger" hidden>지우기</button></div>
    </div>`;
  openSheet(`
    <h2>🎹 소리 팩</h2>
    <p class="small">${first ? '처음 한 번만 받으면 그 뒤로는 인터넷 없이 (비행기 모드에서도) 모든 소리가 나요. Wi-Fi에서 받는 걸 추천해요.' : '받아 둔 소리는 기기에 저장돼서 인터넷 없이도 재생돼요.'}</p>
    ${row('gu')}
    <p class="small">피아노·기타·베이스·스트링·신스 등 악기 약 260가지, 드럼 킷 11종</p>
    ${row('ms')}
    <p class="small">더 풍성한 피아노·스트링 등 약 300가지, 드럼 킷 30종 이상. 트랙마다 "소리 팩"에서 골라 쓸 수 있어요.</p>
    <div class="row"><button id="pAll" class="primary">둘 다 받기 (${mb(PACKS.gu.size + PACKS.ms.size)})</button></div>
    <button data-close class="close">닫기</button>
    <p class="small">GeneralUser GS © S. Christian Collins · MuseScore General (MIT) © Frank Wen, Michael Cowgill, S. Christian Collins · 소리 엔진 spessasynth (Apache-2.0)</p>`, b => {
    const paint = async () => {
      if (!b.isConnected) return;
      for (const k of PACK_KEYS) {
        const el = b.querySelector(`.pack[data-k="${k}"]`); if (!el) return;
        const have = await hasPack(k), busy = isDownloading(k), pr = packProgress[k];
        const get = el.querySelector('.pget');
        el.querySelector('.pbar').hidden = !busy;
        el.querySelector('.pbar i').style.width = pr ? (pr.got / pr.total * 100).toFixed(1) + '%' : '0';
        get.disabled = have || busy;
        get.textContent = have ? '받음 ✓' : busy ? `받는 중… ${pr ? Math.floor(pr.got / pr.total * 100) : 0}%` : `받기 (${mb(PACKS[k].size)})`;
        el.querySelector('.pdel').hidden = !have || busy;
      }
      const all = b.querySelector('#pAll');
      const haveAll = (await Promise.all(PACK_KEYS.map(hasPack))).every(Boolean);
      all.hidden = haveAll; all.disabled = PACK_KEYS.some(isDownloading);
    };
    const get = k => {
      const p = fetchPack(k, () => paint());
      paint();
      return p;
    };
    b.querySelectorAll('.pget').forEach(btn => btn.onclick = () => get(btn.closest('.pack').dataset.k));
    b.querySelectorAll('.pdel').forEach(btn => btn.onclick = async () => {
      if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = '정말 지울까요?'; return; }
      delete btn.dataset.sure; btn.textContent = '지우기';
      await deletePack(btn.closest('.pack').dataset.k); paint();
    });
    b.querySelector('#pAll').onclick = async () => { for (const k of PACK_KEYS) if (!(await hasPack(k))) await get(k).catch(() => {}); };
    paint();
  });
}
// download one pack (keeps going if the sheet is closed) and start its engine
function fetchPack(k, onProgress) {
  let last = 0;
  return downloadPack(k, (got, total) => {
    onProgress && onProgress(got, total);
    const pc = Math.floor(got / total * 100);
    if (sheet.hidden && pc >= last + 5) { last = pc; toast(`${PACKS[k].name} 받는 중… ${pc}%`, 0); }
  }).then(() => {
    toast(`${PACKS[k].name} 준비 완료! 이제 인터넷 없이도 소리가 나요`, 3500);
    onProgress && onProgress(1, 1);
    synth.loadEngine(k).then(() => preload());
  }).catch(e => {
    toast(`${PACKS[k].name}를 받지 못했어요 (${e.message}). 인터넷 연결을 확인하고 다시 시도해 주세요`, 5000);
    onProgress && onProgress(0, 1);
    throw e;
  });
}
new MutationObserver(() => { if (sheet.hidden && sheet.onclose) { const f = sheet.onclose; sheet.onclose = null; f(); } }).observe(sheet, { attributes: true, attributeFilter: ['hidden'] });

function openBarSheet(bar) {
  const s = app.song, cur = bpmAtBar(s, bar), here = (s.tempos || []).find(c => c.bar === bar);
  openSheet(`
    <h2>마디 ${bar + 1}</h2>
    <p class="small">노란 선을 이 마디로 옮겼어요. ▶를 누르면 여기서부터 재생돼요.</p>
    <label>이 마디부터 템포 (BPM) <small>기본 ${s.bpm}</small>
      <div class="row"><button id="tM">−</button><input id="tBpm" type="number" inputmode="numeric" min="20" max="300" value="${cur}"><button id="tP">+</button></div>
    </label>
    <div class="row"><button id="tApply" class="primary">이 마디부터 적용</button></div>
    ${bar > 0 ? `<div class="row"><button id="tReset">여기서부터 기본 템포(${s.bpm})로</button></div>` : ''}
    ${here ? `<div class="row"><button id="tDel" class="danger">이 마디의 템포 변경 없애기</button></div>` : ''}
    <p class="small">템포가 바뀐 마디는 보라색으로 표시돼요. 다음 템포 변경이 나올 때까지 계속 적용돼요.</p>
    <button data-close class="close">닫기</button>`, b => {
    const inp = b.querySelector('#tBpm');
    b.querySelector('#tM').onclick = () => inp.value = Math.max(20, +inp.value - 1);
    b.querySelector('#tP').onclick = () => inp.value = Math.min(300, +inp.value + 1);
    const done = msg => { app.commit(); closeSheet(); toast(msg); };
    b.querySelector('#tApply').onclick = () => {
      const v = Math.max(20, Math.min(300, Math.round(+inp.value) || cur));
      setTempoAt(s, bar, v); done(`마디 ${bar + 1}부터 ${v} BPM`);
    };
    const r = b.querySelector('#tReset'); if (r) r.onclick = () => { setTempoAt(s, bar, s.bpm); done(`마디 ${bar + 1}부터 기본 템포`); };
    const d = b.querySelector('#tDel'); if (d) d.onclick = () => { s.tempos = s.tempos.filter(c => c.bar !== bar); setTempoAt(s, 0, s.bpm); done('템포 변경을 없앴어요'); };
  });
}

function openSongSheet() {
  const s = app.song;
  openSheet(`
    <h2>곡 설정</h2>
    <label>곡 이름<input id="sName" maxlength="40" value="${esc(s.name)}"></label>
    <label>기본 템포 (BPM) <small>마디별 템포는 곡 화면의 마디 번호를 탭</small>
      <div class="row"><button id="bpmM">−</button><input id="sBpm" type="number" inputmode="numeric" min="20" max="300" value="${s.bpm}"><button id="bpmP">+</button></div>
    </label>
    <label>박자 (한 마디의 4분음표 수)
      <select id="sBeats">${[2, 3, 4, 5, 6, 7].map(n => `<option ${n === s.beats ? 'selected' : ''} value="${n}">${n}/4</option>`).join('')}</select>
    </label>
    <label>마디 수<input id="sBars" type="number" inputmode="numeric" min="1" max="999" value="${s.bars}"></label>
    <h3>소리</h3>
    <label>전체 볼륨 <span id="vVolV">${Math.round(synth.volume * 100)}%</span><input type="range" id="vVol" min="20" max="200" step="5" value="${Math.round(synth.volume * 100)}"></label>
    <label>소리 품질 <small>소리가 끊기거나 지직거리면 '가볍게'를 써 보세요</small>
      <select id="vQual"><option value="normal" ${synth.quality === 'normal' ? 'selected' : ''}>보통 (리버브 켜짐, 동시 발음 128)</option><option value="light" ${synth.quality === 'light' ? 'selected' : ''}>가볍게 (끊김 줄이기: 리버브 끔, 동시 발음 48)</option></select>
    </label>
    <label>기본 소리 세트 <small>트랙마다 따로 바꿀 수도 있어요 (트랙 이름 탭)</small>
      <select id="vSet">${Object.entries(SOUND_SETS).filter(([, v]) => v.pack).map(([k, v]) => `<option value="${k}" ${synth.set === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select>
    </label>
    <h3>곡 화면 보기</h3>
    <label>한 화면에 보이는 트랙 수
      <select id="vTracks">${[4, 6, 8, 10, 12, 16].map(n => `<option ${n === view.tracks ? 'selected' : ''} value="${n}">${n}개</option>`).join('')}</select>
    </label>
    <label>한 화면에 보이는 마디 수
      <select id="vBars">${[1, 2, 3, 4, 6, 8, 12, 16].map(n => `<option ${n === view.bars ? 'selected' : ''} value="${n}">${n}마디</option>`).join('')}</select>
    </label>
    <button data-close class="close primary">완료</button>
    <p class="small">토리 시퀀서 v${VERSION}</p>`, b => {
    const bpm = b.querySelector('#sBpm');
    b.querySelector('#vVol').oninput = e => { const v = +e.target.value / 100; synth.setVolume(v); store.setPref('volume', v); b.querySelector('#vVolV').textContent = e.target.value + '%'; };
    b.querySelector('#vQual').onchange = e => {
      player.stop(); updatePlayBtn();
      store.setPref('quality', e.target.value);
      synth.setQuality(e.target.value);
      synth.reset();   // the audio buffer size is fixed when the audio starts, so start it again
      preload();
      toast(e.target.value === 'light' ? '가볍게: 리버브를 끄고 소리를 덜 겹치게 했어요. 끊김이 줄었는지 들어 보세요.' : '보통 품질로 돌아왔어요.', 3500);
    };
    b.querySelector('#vSet').onchange = e => {
      player.stop(); updatePlayBtn();
      synth.setSoundSet(e.target.value); store.setPref('soundSet', e.target.value);
      toast(`기본 소리: ${SOUND_SETS[e.target.value].name}`, 3000);
      preload();
    };
    b.querySelector('#bpmM').onclick = () => bpm.value = Math.max(20, +bpm.value - 1);
    b.querySelector('#bpmP').onclick = () => bpm.value = Math.min(300, +bpm.value + 1);
    sheet.onclose = () => {
      s.name = b.querySelector('#sName').value.trim() || '새 곡';
      setTempoAt(s, 0, Math.max(20, Math.min(300, +bpm.value || 120)));
      s.beats = +b.querySelector('#sBeats').value;
      s.bars = Math.max(1, Math.min(999, +b.querySelector('#sBars').value || 16));
      view.tracks = +b.querySelector('#vTracks').value; view.bars = +b.querySelector('#vBars').value;
      store.setPref('viewTracks', view.tracks); store.setPref('viewBars', view.bars);
      if (player.playing) player.start(s, player.tick(), player.range ? true : app.loop, player.range);
      app.commit();
    };
  });
}
$('#btnTempo').onclick = openSongSheet;
$('#title').onclick = openSongSheet;

function openMenu() {
  const list = store.listProjects();
  openSheet(`
    <h2>메뉴 <small>토리 시퀀서 v${VERSION}</small></h2>
    <div class="grid2">
      <button id="mNew">＋ 새 곡</button>
      <button id="mSong">곡·보기 설정</button>
      <button id="mExport" class="primary">MIDI 내보내기 (.mid)</button>
      <button id="mImport">MIDI 가져오기</button>
      <button id="mWav">오디오 저장 (.wav)</button>
      <button id="mMp3">오디오 저장 (.mp3)</button>
    </div>
    <h3>저장된 곡 <small>자동 저장돼요</small></h3>
    <ul class="plist">${list.map(p => `<li data-id="${p.id}" class="${p.id === app.projectId ? 'cur' : ''}"><span>${esc(p.name)}<small>${new Date(p.updated).toLocaleString('ko-KR')}</small></span><button data-del="${p.id}">삭제</button></li>`).join('') || '<li class="empty">아직 없어요</li>'}</ul>
    <div class="row"><button id="mDup">현재 곡 복제</button><button id="mDemo">🎵 데모곡</button><button id="mHelp">도움말</button></div>
    <div class="row"><button id="mPacks">🎹 소리 팩 (오프라인 소리)</button></div>
    <div class="row"><button id="mUpdate">업데이트 확인 (지금 v${VERSION})</button></div>
    <div class="row"><button id="mAudio">소리 안 날 때: 소리 다시 연결</button></div>
    <button data-close class="close">닫기</button>`, b => {
    b.querySelector('#mNew').onclick = () => { closeSheet(); setSong(newSong()); setView('song'); toast('새 곡을 만들었어요'); };
    b.querySelector('#mDemo').onclick = () => { closeSheet(); setTimeout(openDemoSheet, 220); };
    b.querySelector('#mSong').onclick = () => { closeSheet(); setTimeout(openSongSheet, 220); };
    b.querySelector('#mExport').onclick = exportFile;
    b.querySelector('#mImport').onclick = pickMidi;
    b.querySelector('#mWav').onclick = () => { closeSheet(); setTimeout(() => exportAudio('wav'), 220); };
    b.querySelector('#mMp3').onclick = () => { closeSheet(); setTimeout(() => exportAudio('mp3'), 220); };
    b.querySelector('#mUpdate').onclick = checkUpdate;
    b.querySelector('#mPacks').onclick = () => { closeSheet(); setTimeout(() => openPackSheet(), 220); };
    b.querySelector('#mAudio').onclick = () => { resetAudio(); closeSheet(); toast('소리를 다시 연결했어요. ▶를 눌러 보세요'); };
    b.querySelector('#mHelp').onclick = () => { closeSheet(); setTimeout(openHelp, 220); };
    b.querySelector('#mDup').onclick = () => { const s = unpack(pack(app.song)); s.name += ' 복사본'; closeSheet(); setSong(s); store.saveProject(app.projectId, s); toast('복제했어요'); };
    b.querySelector('.plist').onclick = e => {
      const del = e.target.closest('[data-del]');
      if (del) {
        if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = '정말?'; return; }
        store.deleteProject(del.dataset.del); del.closest('li').remove();
        if (del.dataset.del === app.projectId) app.projectId = store.newId();
        return;
      }
      const li = e.target.closest('li[data-id]');
      if (li) { const s = store.loadProject(li.dataset.id); if (s) { closeSheet(); setSong(s, li.dataset.id); setView('song'); toast(`"${s.name}" 불러옴`); } }
    };
  });
}
$('#btnMenu').onclick = openMenu;

const fileBase = () => (app.song.name || 'song').replace(/[\\/:*?"<>|]/g, '_');
const midiFile = (song, name) => new File([exportMidi(song)], name + '.mid', { type: 'audio/midi' });
// a MIDI file has 16 channels: drums use channel 10, other tracks get one of the other 15
const needsSharing = tr => tr.filter(t => !t.drum).length > 15 || tr.filter(t => t.drum).length > 1;
function exportFile() {
  const s = app.song;
  if (!needsSharing(s.tracks)) { saveFile(midiFile(s, fileBase())); return; }
  openMidiOptions();
}
// split the tracks into groups that each fit one MIDI file without sharing channels
function midiGroups(tracks) {
  const groups = []; let cur = null;
  tracks.forEach(t => {
    const mel = cur && cur.filter(x => !x.drum).length, dr = cur && cur.filter(x => x.drum).length;
    if (!cur || (t.drum ? dr >= 1 : mel >= 15)) { cur = []; groups.push(cur); }
    cur.push(t);
  });
  return groups;
}
function openMidiOptions() {
  const s = app.song, groups = midiGroups(s.tracks);
  openSheet(`
    <h2>MIDI 내보내기 <small>트랙 ${s.tracks.length}개</small></h2>
    <div class="note warn">⚠️ MIDI 파일 하나에는 <b>채널이 16개</b>뿐이에요 (드럼은 10번 채널). 이 곡은 트랙이 많아서 한 파일로 만들면 <b>몇몇 트랙이 채널을 같이 써요</b>. GarageBand, FL Studio 같은 다른 앱에서 열면 그 트랙들의 악기가 하나로 섞일 수 있어요. 토리 시퀀서로 다시 불러올 때는 원래대로 돌아와요.</div>
    <div class="col">
      <button id="xSplit" class="primary">16트랙씩 나눠서 ${groups.length}개 파일로 <small>다른 앱용 추천</small></button>
      <button id="xEach">트랙마다 한 파일씩 (${s.tracks.filter(t => t.notes.length).length}개 파일)</button>
      <button id="xOne">한 파일로 (채널 같이 씀) <small>토리 시퀀서 백업용</small></button>
    </div>
    <button data-close class="close">닫기</button>`, b => {
    const base = fileBase();
    const part = tracks => ({ ...s, tracks });
    b.querySelector('#xOne').onclick = () => saveFile(midiFile(s, base));
    b.querySelector('#xSplit').onclick = () => saveFiles(groups.map((g, i) => midiFile(part(g), `${base} (${i + 1} of ${groups.length})`)));
    b.querySelector('#xEach').onclick = () => saveFiles(s.tracks.map((t, i) => [t, i]).filter(([t]) => t.notes.length)
      .map(([t, i]) => midiFile(part([t]), `${base} - ${String(i + 1).padStart(2, '0')} ${t.name.replace(/[\\/:*?"<>|]/g, '_')}`)));
  });
}
// several files at once: one share sheet on iPhone, separate downloads elsewhere
async function saveFiles(files) {
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  files.forEach((f, i) => setTimeout(() => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }, i * 400));
  toast(`파일 ${files.length}개를 저장했어요`);
}
// share sheet on iPhone ("파일에 저장"), download elsewhere. Needs a fresh tap on iOS.
async function saveFile(file) {
  const name = file.name;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------- audio export (WAV / MP3), rendered on the device with the sound packs ----------
let renderJob = null;
async function exportAudio(format) {
  if (renderJob) return;
  const s = app.song;
  const have = {};
  for (const k of PACK_KEYS) have[k] = await hasPack(k);
  if (!PACK_KEYS.some(k => have[k])) { toast('오디오로 저장하려면 소리 팩이 필요해요. 메뉴 → 소리 팩', 4000); openPackSheet(); return; }
  const solo = s.tracks.some(t => t.solo), map = tempoMap(s), end = songEnd(s);
  const parts = [];
  s.tracks.forEach((t, i) => {
    if ((solo ? !t.solo : t.mute) || !t.notes.length) return;
    // synth voices are not in the packs: those tracks use the pack's General MIDI sound
    let pack = synth.setFor(i, t.program);
    if (!SOUND_SETS[pack].pack) pack = synth.set;
    if (!have[pack]) pack = PACK_KEYS.find(k => have[k]);
    const k = t.drum ? 0 : (s.transpose || 0);
    const notes = t.notes.filter(n => n.t < end).map(n => {
      const a = secAt(map, n.t), b = secAt(map, Math.min(n.t + n.d, end + PPQ * 8));
      return [a, Math.max(0.01, b - a), Math.max(0, Math.min(127, n.n + k)), Math.max(1, n.v | 0)];
    });
    parts.push({ pack, drum: !!t.drum, program: t.program, bank: t.bank || 0, vol: t.volume, pan: t.pan, rev: t.rev ?? 40, cho: t.cho ?? 0, notes });
  });
  if (!parts.length) { toast('저장할 음표가 없어요'); return; }
  const duration = secAt(map, end);
  const used = [...new Set(parts.map(p => p.pack))];
  const packs = {};
  for (const k of used) packs[k] = await readPack(k);
  const ext = format === 'mp3' ? 'mp3' : 'wav';
  const estMB = format === 'mp3' ? duration * 192 / 8 / 1024 : duration * 44100 * 4 / 1048576;
  openSheet(`
    <h2>오디오 저장 (.${ext})</h2>
    <p class="small">${s.name} · ${Math.floor(duration / 60)}분 ${Math.round(duration % 60)}초 · 약 ${estMB.toFixed(1)}MB. 이 기기 안에서 만들어요 (인터넷 필요 없음).</p>
    <div class="pbar"><i id="rBar"></i></div>
    <p id="rMsg" class="small">소리 만드는 중… 0%</p>
    <div class="row"><button id="rSave" class="primary" hidden>파일로 저장 / 공유</button></div>
    <button id="rCancel" class="close">취소</button>`, b => {
    const worker = new Worker('js/render-worker.js');
    const job = renderJob = { worker, file: null };
    const finish = () => { if (renderJob === job) renderJob = null; worker.terminate(); };
    b.querySelector('#rCancel').onclick = () => { finish(); closeSheet(); };
    sheet.onclose = () => { if (!job.file) { finish(); } };
    worker.onmessage = ({ data }) => {
      if (!b.isConnected) return;
      if (data.progress != null) {
        b.querySelector('#rBar').style.width = (data.progress * 100).toFixed(1) + '%';
        b.querySelector('#rMsg').textContent = `${data.progress < (ext === 'mp3' ? 0.75 : 0.95) ? '소리 만드는 중' : ext.toUpperCase() + '로 바꾸는 중'}… ${Math.floor(data.progress * 100)}%`;
      } else if (data.error) {
        finish();
        b.querySelector('#rMsg').textContent = '만들지 못했어요: ' + data.error + (/memory|allocation|Array buffer/i.test(data.error) ? ' (곡이 너무 길어 메모리가 부족해요. MP3로 저장하거나 곡을 나눠 보세요)' : '');
      } else if (data.done) {
        finish();
        job.file = new File([data.bytes], fileBase() + '.' + ext, { type: ext === 'mp3' ? 'audio/mpeg' : 'audio/wav' });
        b.querySelector('#rBar').style.width = '100%';
        b.querySelector('#rMsg').textContent = `완성! ${(job.file.size / 1048576).toFixed(1)}MB · ${data.seconds.toFixed(1)}초`;
        const btn = b.querySelector('#rSave'); btn.hidden = false;
        btn.onclick = () => saveFile(job.file);
        b.querySelector('#rCancel').textContent = '닫기';
      }
    };
    worker.onerror = e => { finish(); if (b.isConnected) b.querySelector('#rMsg').textContent = '만들지 못했어요: ' + (e.message || '알 수 없는 오류'); };
    const transfer = Object.values(packs).filter(Boolean);
    worker.postMessage({ packs, parts, duration, sampleRate: 44100, format: ext, kbps: 192 }, transfer);
  });
}
// a fresh file input every time: iOS Safari can stop firing change on a reused one
// (after a cancelled picker or picking the same file again)
function pickMidi() {
  const old = $('#fileMidi'), inp = document.createElement('input');
  inp.type = 'file'; inp.id = 'fileMidi'; inp.accept = old ? old.accept : '.mid,.midi'; inp.hidden = true;
  if (old) old.replaceWith(inp); else document.body.appendChild(inp);
  inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) importMidiFile(f); };
  inp.click();
}
async function importMidiFile(f) {
  try {
    const s = importMidi(await f.arrayBuffer(), f.name);
    s.tracks.forEach(t => { if (t.set && !SOUND_SETS[t.set]) t.set = null; });
    closeSheet(); setSong(s); setView('song');
    toast(`"${s.name}" 가져옴 · ${s.tracks.reduce((a, t) => a + t.notes.length, 0)}개 노트`);
  } catch (err) { toast('가져오기 실패: ' + err.message, 4000); }
}
$('#fileMidi').onchange = e => { const f = e.target.files[0]; if (f) importMidiFile(f); };

function openHelp() {
  openSheet(`<h2>사용법</h2>
  <div class="help">
  <h3>곡 화면</h3>
  <p>세로줄은 트랙, 가로는 마디예요. 드럼 트랙은 항상 맨 위에 있어요. 칸마다 그 마디의 음표가 작게 보여요. 맨 아래 <b>＋ 트랙 추가</b>로 트랙을 64개까지 늘릴 수 있고, 트랙 이름을 탭하면 복제·삭제할 수 있어요.</p>
  <ul><li>칸을 탭하면 블록 선택, <b>같은 칸을 한 번 더 탭</b>하면 그 마디 편집으로 가요.</li>
  <li><b>범위</b>를 켜고 다른 칸을 탭하면 여러 트랙·마디를 한꺼번에 선택해요. 범위를 켠 채 맨 위 <b>마디 번호</b>를 탭하면 모든 트랙의 그 마디들이 선택돼요.</li>
  <li>복사 → 다른 칸 선택 → 붙여넣기. 붙여넣을 곳을 더 길게 선택하면 반복해서 채워요.</li>
  <li>트랙 이름을 탭하면 악기·볼륨·팬을 바꿔요. M=뮤트, S=솔로.</li>
  <li><b>구간 재생</b>: 칸(또는 범위)을 선택하고 <b>▶ 구간</b>을 누르면 그 마디들만 재생해요. 구간 재생은 항상 반복돼요.</li>
  <li>재생 중에는 <span style="color:#ff5a5a">빨간 선</span>이 지금 위치를, 노란색은 재생을 시작할 위치를 보여 줘요.</li>
  <li>맨 위 <b>마디 번호</b>를 탭하면 노란 선(재생 시작 위치)이 거기로 가요. <b>꾹 누르면</b> 그 마디부터 템포(BPM)를 바꿀 수 있어요. 템포가 바뀐 마디는 보라색이에요.</li>
  <li><b>지우기</b>는 선택한 칸의 음표만 지우고, <b>마디－</b>는 노란 마디를 모든 트랙에서 없애고 뒤를 당겨요. <b>마디＋</b>는 노란 마디 바로 뒤에 빈 마디를 넣어요. 기준은 항상 <b>노란 마디</b>(맨 위 마디 번호를 탭한 곳)예요. 범위로 여러 마디를 골랐고 노란 마디가 그 안에 있으면 고른 마디 전체를 지우거나 그만큼 넣어요.</li>
  <li><b>트랙＋</b>는 선택한 트랙 바로 아래에 새 트랙을 넣고, <b>트랙－</b>는 선택한 트랙을 지워요 (한 번 더 눌러 확인, ↶로 되돌리기).</li>
  <li>한 화면에 보일 트랙 수·마디 수는 메뉴 → 곡·보기 설정에서 바꿔요.</li></ul>
  <h3>편집 화면 (피아노롤)</h3>
  <ul><li><b>보기</b> 모드(기본): 탭해도 음표가 바뀌지 않아요. 끌어서 화면만 움직여요.</li>
  <li><b>입력</b> 모드: 빈 곳 탭 = 음표 추가, 음표 탭 = 삭제, 음표 끌기 = 이동, 음표 오른쪽 끝 끌기 = 길이 조절, 빈 곳 끌기 = 화면 이동.</li>
  <li>새 음표는 <b>가장 최근에 지우거나 길이를 바꾼 음표의 길이</b>로 들어가요. 길이 메뉴에서 고르면 다시 그 길이로 돼요.</li>
  <li>음표 위에 <b>음 이름과 세기</b>(예: F4 100)가 보여요. 음표가 짧으면 음 이름만 보이니, 확대하면 둘 다 보여요.</li>
  <li><b>음표별 세기(음량)</b>: 선택 모드에서 음표를 고르고 세기 메뉴를 바꾸면 고른 음표들의 세기가 바뀌어요. 진한 음표일수록 세기가 커요.</li>
  <li><b>선택</b> 모드: 음표 탭 = 선택/해제, 빈 곳 끌기 = 범위 선택, 선택한 음표 끌기 = 함께 이동. 아래 버튼으로 복사·삭제·음 높이 변경.</li>
  <li>오른쪽 아래 <b>－ ＋</b> 버튼으로 가로·세로 함께 확대/축소. 두 손가락을 옆으로 벌리면 가로, 위아래로 벌리면 세로만 확대돼요.</li>
  <li>왼쪽 <b>건반</b>을 누르면 그 음이 소리 나요. 선택 모드에서 끌다가 화면 끝에 닿으면 자동으로 넘어가며 계속 선택돼요. 두 손가락으로 끌면 화면 이동. 왼쪽 건반을 끌면 위아래, 위쪽 눈금을 끌면 좌우로 움직여요.</li>
  <li>위쪽 <b>전체 / 트랙만</b>으로 재생할 때 모든 트랙을 들을지, 편집 중인 트랙만 들을지 골라요.</li>
  <li>붙여넣기는 노란 선(재생 위치)에 붙어요. 눈금을 탭하면 노란 선이 옮겨져요.</li></ul>
  <h3>＋샘플 (코드 반주 · 드럼 패턴)</h3>
  <ul><li>편집 화면 오른쪽 위 <b>＋샘플</b>을 누르면 노란 선이 있는 마디부터 최대 8마디에 패턴을 넣어요.</li>
  <li>악기 트랙: 키와 <b>진행</b>을 고르거나, 아래 마디 칸을 탭해서 코드를 바꿔요. 루트(C~B)와 종류(m, 7, M7, dim, sus4 …)를 누르고, <b>＋ 코드</b>로 한 마디에 4개까지 넣어요. "C Am7 G/B"처럼 직접 써도 돼요. ♭ ♯는 전체를 반음씩 옮겨요.</li>
  <li><b>🎹 건반으로</b>: 건반에서 도·미·솔처럼 눌러 화음을 만들면 코드 이름(C, Am7, C/E …)이 바로 보여요. <b>넣기 ✓</b>를 누르면 고른 칸에 들어가고 다음 칸으로 넘어가요.</li>
  <li>패턴은 악기별(피아노, 어쿠스틱 기타, 일렉 기타, 스트링 / 패드, 베이스)로 나뉘어 있어요. 악기를 누르고 <b>▾ 목록</b>에서 골라요. 드럼은 <b>루프</b>와 <b>필인</b>으로 나뉘어요. ◀ ▶로 하나씩 넘기면 미리듣기 중에도 바로 바뀌어 들려요.</li>
  <li>기타 반주: 어쿠스틱(스트럼, 트래비스, 아르페지오, 나일론)과 일렉(파워코드, 팜뮤트, 갤럽, 펑크 커팅, 시티팝, 부기, 리드, 트레몰로)이 있어요.</li>
  <li>드럼 트랙: 록, 댄스, 힙합, 재즈, 라틴 등 패턴을 고르고, 4마디마다 <b>자동 필인</b>을 넣을 수 있어요. 아래 <b>필인</b> 목록에서 장르별 필인을 고르면 1마디짜리 필인만 따로 넣어요.</li>
  <li><b>▶ 미리듣기</b> 중에는 지금 나오는 코드가 빨간색으로 표시돼요. 들어 보고 <b>넣기 ✓</b>. 넣은 음표는 보통 음표라 고칠 수 있고, ↶ 한 번이면 통째로 되돌려요.</li></ul>
  <h3>아이폰에서 꼭 알아두기</h3>
  <ul><li>소리가 끊기거나 지직거리면 메뉴 → 곡·보기 설정 → <b>소리 품질: 가볍게</b>를 골라 보세요. 저전력 모드를 끄는 것도 도움이 돼요.</li>
  <li>소리가 안 나면 <b>무음 스위치</b>를 꺼 보세요. 그리고 화면을 한 번 탭해야 소리가 켜져요 (Safari 규칙).</li>
  <li>악기 소리는 메뉴 → <b>소리 팩</b>에서 처음 한 번만 받으면 돼요. 그 뒤로는 인터넷 없이 모든 소리가 나요.</li>
  <li>업데이트가 안 보이면 메뉴 → <b>업데이트 확인</b>을 눌러 주세요. 시작 화면에 버전이 나와요.</li>
  <li>소리가 작으면 메뉴 → 곡·보기 설정 → 전체 볼륨을 올려 보세요. 같은 곳에서 기본으로 쓸 소리 팩을 고를 수 있어요.</li>
  <li>곡은 이 기기 안에 자동 저장되지만, iOS가 오래 안 쓴 웹앱 데이터를 지울 수 있어요. <b>중요한 곡은 메뉴 → MIDI 내보내기</b>로 ‘파일’ 앱에 백업해 두세요.</li></ul>
  <h3>악기 고르기</h3>
  <ul><li>트랙 이름을 탭하면 <b>악기</b>(GM 128개), <b>소리 팩</b>(기본 팩 / 고급 팩), <b>소리 종류</b>를 골라요. 소리 종류에는 같은 악기의 다른 버전(예: 스테레오 그랜드, 재즈 기타, 신스 베이스 여러 종류)이 나와요.</li>
  <li><b>리버브</b>는 공간의 울림, <b>코러스</b>는 소리를 넓게 퍼뜨려요. 트랙마다 따로 정해요.</li>
  <li>베이스·기타·현악기는 <b>합성 소리</b>(신스 베이스, 서브 베이스, 플럭 기타, 신스 스트링)도 골라 쓸 수 있어요.</li>
  <li>10번 드럼 트랙은 <b>드럼 킷</b>을 골라요: 스탠다드, 룸, 파워, 일렉트로닉, 808/909, 재즈, 브러시, 오케스트라 등 (고급 팩은 30종 이상), 그리고 전자 드럼(합성).</li>
  <li>곡 화면의 <b>키</b> 버튼으로 드럼을 뺀 모든 트랙의 음높이를 반음 단위로 올리고 내려요. 음표는 그대로라 언제든 0으로 되돌릴 수 있어요.</li>
  <li>곡 화면 오른쪽 아래 <b>－ ＋</b>로 한 화면에 보이는 마디 수를 바꿔요.</li></ul>
  <p class="small">악기 소리: GeneralUser GS © S. Christian Collins (자유 이용 허락) · MuseScore General (MIT; FluidR3 © Frank Wen, FluidR3Mono © Michael Cowgill, 각색 © S. Christian Collins, Temple Blocks © Ethan Winer, Drumline Cymbals © Michael Schorsch). 소리 엔진: spessasynth_lib © Spessasus (Apache-2.0). 라이선스 전문은 sounds/, js/vendor/ 폴더에 있어요.</p>
  </div>
  <button data-close class="close">닫기</button>`);
}

// ---------- start ----------
// demo songs open as new songs; saved songs are never touched
function openDemoSheet() {
  openSheet(`
    <h2>🎵 데모곡 <small>새 곡으로 열려요 (저장된 곡은 그대로)</small></h2>
    <ul class="plist demos">${DEMOS.map(d => `<li data-demo="${d.id}"><span>${esc(d.name)}<small>${esc(d.desc)}</small></span><button data-demo="${d.id}" class="primary">열기</button></li>`).join('')}</ul>
    <p class="small">데모 1–4는 토리 시퀀서용으로 새로 만든 곡, 데모 5는 직접 만든 곡을 편곡한 거예요. 인트로 · 1절 · 후렴 · 2절 · 후렴 · 브릿지 · 마지막 후렴 · 아웃트로로 되어 있어요. 반주는 ＋샘플 패턴으로 만들어서 열 때마다 조금씩 달라요.</p>
    <button data-close class="close">닫기</button>`, b => {
    b.querySelector('.demos').onclick = e => {
      const el = e.target.closest('[data-demo]'); if (!el) return;
      const d = DEMOS.find(x => x.id === el.dataset.demo);
      closeSheet(); setSong(demoSong(d.id)); setView('song'); preload();
      toast(`데모곡 "${d.name}"을(를) 열었어요`, 2500);
    };
  });
}

function start() {
  synth.setQuality(store.getPref('quality', 'normal'));
  synth.setVolume(store.getPref('volume', 1));
  synth.setSoundSet(store.getPref('soundSet', 'gu'));
  synth.isPlaying = () => player.playing;
  $('#ver').textContent = 'v' + VERSION;
  const id = store.currentId();
  let saved = id && store.loadProject(id);
  // the old 8-bar demo, exactly as it was seeded and never edited: swap it for the new demo
  const count = x => x.tracks.reduce((a, t) => a + t.notes.length, 0);
  if (saved && saved.name === '데모' && saved.bars === 8 && saved.bpm === 110 && saved.tracks.length === 5 && count(saved) === 176) { store.deleteProject(id); saved = null; }
  // once: open the new demo 1 (idol pop) even if a song was open; saved songs stay in 내 곡
  const idolOnce = !store.getPref('demo5', false);
  if (idolOnce) store.setPref('demo5', true);
  if (saved && !idolOnce) setSong(saved, id);
  else { setSong(demoSong()); }
  setView('song');
  const go = () => {
    app.unlock();
    // once: tell people who already had the app where the new demo songs are
    store.setPref('demos3', true);
    if (idolOnce && store.listProjects().length) setTimeout(() => toast('데모 4곡을 새로 만들었어요. 내 곡은 메뉴(☰)에 그대로 있어요', 5000), 900);
    $('#splash').classList.add('gone');
    setTimeout(() => $('#splash').remove(), 400);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    // first run: the sound packs are not on the device yet
    Promise.all(PACK_KEYS.map(hasPack)).then(have => {
      const asked = store.getPref('packAsked', 0);
      if (!have[0] && !have[1] && Date.now() - asked > 3 * 864e5) setTimeout(() => {
        if (!sheet.hidden) return;
        store.setPref('packAsked', Date.now()); openPackSheet(true);
      }, 500);
      else preload();
    });
  };
  $('#splash').addEventListener('click', go, { once: true });
}
document.addEventListener('pointerdown', () => app.unlock(), { capture: true });
document.addEventListener('touchend', () => synth.unlock(), { capture: true, passive: true });
synth.onStatus = (st, key) => {
  if (st === 'recreated' && player.playing) { player.stop(); updatePlayBtn(); toast('소리를 다시 켰어요. ▶를 한 번 더 눌러 주세요'); }
  if (st === 'presets') { renderSongSoon(); if (sheet.onpresets) sheet.onpresets(key); }
};
// screen off / other app: keep playing, but hand notes to the engine further ahead (timers slow down when hidden)
document.addEventListener('visibilitychange', () => {
  synth.background = document.hidden;
  if (!player.playing) return;
  if (document.hidden) { try { player.pump(); } catch (e) { console.warn(e); } return; }
  const c = player.ctx;
  if (c && c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {});
});
onMediaKeys(() => { if (!player.playing && !starting) play(); }, () => { if (player.playing) { player.stop(); updatePlayBtn(); } });
document.addEventListener('gesturestart', e => e.preventDefault());
start();

async function checkUpdate() {
  toast('새 버전 확인 중…', 0);
  try {
    const r = await fetch('js/version.js?t=' + Date.now(), { cache: 'no-store' });
    const latest = (/'([^']+)'/.exec(await r.text()) || [])[1];
    if (!latest) throw new Error();
    if (latest === VERSION) { toast(`최신 버전이에요 (v${VERSION})`); return; }
    toast(`v${latest}로 업데이트해요…`, 0);
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.update();
    for (const k of await caches.keys()) if (k !== 'tori-soundfonts') await caches.delete(k);
    setTimeout(() => location.reload(), 600);
  } catch (e) { toast('인터넷에 연결되어 있지 않아요'); }
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(e => console.warn('sw', e));
  // a new version took over: reload once so every file is the new one
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    if (player.playing) toast('새 버전이 준비됐어요. 앱을 다시 열면 적용돼요', 4000);
    else location.reload();
  });
}
window.__tori = { synth, player, app, pr, setSong };
// show unexpected errors so they can be reported
window.addEventListener('error', e => toast('오류: ' + (e.message || e), 5000));
window.addEventListener('unhandledrejection', e => console.warn('unhandled', e.reason));
window.addEventListener('error', e => { if (e.message) toast('오류: ' + e.message, 5000); });
player.onError = e => { player.stop(); updatePlayBtn(); toast('재생 오류: ' + e.message + ' — ▶를 다시 눌러 주세요', 5000); };
// iOS can pause audio while playing (e.g. a notification); try to resume
setInterval(() => { if (player.playing && synth.ctx && synth.ctx.state === 'suspended') synth.ctx.resume().catch(() => {}); }, 1000);
