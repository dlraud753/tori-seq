import { PPQ, barTicks, songEnd } from './song.js';
import { DRUM_NAMES, noteName, isBlack } from './gm.js';

export const TRACK_COLORS = ['#ff7a59','#ffc145','#9be15d','#36d1a5','#3ec6ff','#6c8cff','#b07cff','#ff6fb5','#ff9f43','#e8e46a','#58e0c0','#7ad3ff','#a3a1ff','#e58cff','#ff8a8a','#c2f07a'];
export const trackColor = i => TRACK_COLORS[((i % 16) + 16) % 16];
const RH = 26; // ruler height

export class PianoRoll {
  constructor(canvas, app) {
    this.cv = canvas; this.app = app;
    this.ctx = canvas.getContext('2d');
    this.ppt = 0.12; this.rowH = 24;
    this.sx = 0; this.sy = 0;
    this.sel = new Set();
    this.ptrs = new Map();
    this.g = null;
    this.dirty = true;
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    canvas.addEventListener('pointerup', e => this.up(e, false));
    canvas.addEventListener('pointercancel', e => this.up(e, true));
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.sx += e.shiftKey ? e.deltaY : e.deltaX; this.sy += e.shiftKey ? 0 : e.deltaY; this.clamp(); }, { passive: false });
    new ResizeObserver(() => this.resize()).observe(canvas);
    const loop = () => { if (this.dirty) { this.dirty = false; this.draw(); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  get song() { return this.app.song; }
  get ti() { return this.app.track; }
  get tr() { return this.song.tracks[this.ti]; }
  get drum() { const t = this.app.song.tracks[this.ti]; return !!(t && t.drum); }
  get kw() { return this.drum ? 88 : 44; }
  get grid() { return this.app.len; }
  invalidate() { this.dirty = true; }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    this.w = this.cv.clientWidth; this.h = this.cv.clientHeight;
    this.cv.width = Math.round(this.w * dpr); this.cv.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.clamp();
  }

  tx(t) { return this.kw + t * this.ppt - this.sx; }
  ny(n) { return RH + (127 - n) * this.rowH - this.sy; }
  xt(x) { return (x - this.kw + this.sx) / this.ppt; }
  yn(y) { return Math.max(0, Math.min(127, 127 - Math.floor((y - RH + this.sy) / this.rowH))); }

  clamp() {
    const maxX = Math.max(0, (songEnd(this.song) + barTicks(this.song)) * this.ppt - (this.w - this.kw));
    const maxY = Math.max(0, 128 * this.rowH - (this.h - RH));
    this.sx = Math.max(0, Math.min(maxX, this.sx));
    this.sy = Math.max(0, Math.min(maxY, this.sy));
    this.dirty = true;
  }

  // zoom both directions (fy defaults to fx); anchors keep the point under them still
  zoom(f, anchorX, fy = f, anchorY) {
    const ax = anchorX ?? this.kw;
    const ay = anchorY ?? (26 + (this.h - 26) / 2);
    const t = this.xt(ax), rows = (ay - 26 + this.sy) / this.rowH;
    this.ppt = Math.max(0.02, Math.min(0.8, this.ppt * f));
    this.rowH = Math.max(8, Math.min(40, this.rowH * fy));
    this.sx = t * this.ppt + this.kw - ax;
    this.sy = rows * this.rowH - (ay - 26);
    this.clamp();
  }

  centerOn(bar = null) {
    const notes = this.tr.notes;
    let mid = this.drum ? 42 : 66;
    if (notes.length) { const ps = notes.map(n => n.n).sort((a, b) => a - b); mid = ps[ps.length >> 1]; }
    this.sy = (127 - mid) * this.rowH - (this.h - RH) / 2;
    if (bar !== null) this.sx = bar * barTicks(this.song) * this.ppt;
    this.sel.clear();
    this.clamp();
  }

  follow(tick) {
    const x = this.tx(tick);
    if (x > this.w - 30 || x < this.kw) { this.sx = tick * this.ppt - 10; this.clamp(); }
    this.dirty = true;
  }

  hit(x, y) {
    const n = this.yn(y), t = this.xt(x);
    const notes = this.tr.notes;
    for (let i = notes.length - 1; i >= 0; i--) {
      const o = notes[i];
      if (o.n !== n) continue;
      const x0 = this.tx(o.t), x1 = Math.max(this.tx(o.t + o.d), x0 + 10);
      if (x >= x0 && x <= x1) return { note: o, edge: x1 - x0 > 26 && x > x1 - 14 };
    }
    return null;
  }

  pos(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  down(e) {
    e.preventDefault();
    this.app.unlock();
    this.cv.setPointerCapture(e.pointerId);
    const p = this.pos(e);
    this.ptrs.set(e.pointerId, p);
    if (this.ptrs.size === 2) {
      if (this.g && this.g.moved && (this.g.type === 'move' || this.g.type === 'resize')) this.app.commit();
      const [a, b] = [...this.ptrs.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.g = { type: 'pan2', mid0: mid, anchor: this.xt(mid.x), rowA: (mid.y - RH + this.sy) / this.rowH, ppt0: this.ppt, rowH0: this.rowH, dist0: Math.max(30, Math.abs(a.x - b.x)), distY0: Math.max(30, Math.abs(a.y - b.y)) };
      this.dirty = true;
      return;
    }
    if (this.ptrs.size > 2) return;
    const base = { x0: p.x, y0: p.y, sx0: this.sx, sy0: this.sy, moved: false };
    if (p.y < RH) { this.g = { ...base, type: 'ruler' }; return; }
    if (p.x < this.kw) {
      const n = this.yn(p.y);
      this.app.preview(n);
      this.pressed = n; this.dirty = true;
      this.g = { ...base, type: 'keys' };
      return;
    }
    if (this.app.mode === 'view') { this.g = { ...base, type: 'tap' }; return; }
    const h = this.hit(p.x, p.y);
    const selectMode = this.app.mode === 'select';
    if (h) {
      let added = false;
      let notes = [h.note];
      if (selectMode) {
        if (!this.sel.has(h.note)) { this.sel.add(h.note); added = true; }
        notes = [...this.sel];
      }
      this.g = { ...base, type: h.edge ? 'resize' : 'move', note: h.note, added, notes, orig: notes.map(o => ({ t: o.t, n: o.n, d: o.d })), lastDn: 0 };
      this.app.preview(h.note.n, h.note.v);
    } else if (selectMode) {
      this.g = { ...base, type: 'rubber', x1: p.x, y1: p.y, at: this.xt(p.x), ar: (p.y - RH + this.sy) / this.rowH, base: new Set(this.sel) };
    } else {
      this.g = { ...base, type: 'tap' };
    }
    this.dirty = true;
  }

  move(e) {
    if (!this.ptrs.has(e.pointerId)) return;
    const p = this.pos(e);
    this.ptrs.set(e.pointerId, p);
    const g = this.g; if (!g) return;
    if (g.type === 'pan2') {
      if (this.ptrs.size < 2) return;
      const [a, b] = [...this.ptrs.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const dist = Math.max(30, Math.abs(a.x - b.x));
      const distY = Math.max(30, Math.abs(a.y - b.y));
      this.ppt = Math.max(0.02, Math.min(0.8, g.ppt0 * dist / g.dist0));
      this.rowH = Math.max(8, Math.min(40, g.rowH0 * distY / g.distY0));
      this.sx = g.anchor * this.ppt + this.kw - mid.x;
      this.sy = g.rowA * this.rowH - (mid.y - RH);
      this.clamp();
      return;
    }
    const dx = p.x - g.x0, dy = p.y - g.y0;
    if (!g.moved && Math.hypot(dx, dy) > 8) g.moved = true;
    if (!g.moved) return;
    switch (g.type) {
      case 'ruler': this.sx = g.sx0 - dx; this.clamp(); break;
      case 'keys': this.sy = g.sy0 - dy; this.clamp(); break;
      case 'tap': this.sx = g.sx0 - dx; this.sy = g.sy0 - dy; this.clamp(); break;
      case 'move': {
        const grid = this.grid;
        let dt = Math.round(dx / this.ppt / grid) * grid;
        const minT = Math.min(...g.orig.map(o => o.t));
        if (minT + dt < 0) dt = -minT;
        let dn = Math.round(-dy / this.rowH);
        const maxN = Math.max(...g.orig.map(o => o.n)), minN = Math.min(...g.orig.map(o => o.n));
        dn = Math.max(-minN, Math.min(127 - maxN, dn));
        g.notes.forEach((o, i) => { o.t = g.orig[i].t + dt; o.n = g.orig[i].n + dn; });
        if (dn !== g.lastDn) { g.lastDn = dn; this.app.preview(g.note.n, g.note.v); }
        this.dirty = true; break;
      }
      case 'resize': {
        const grid = this.grid;
        g.notes.forEach((o, i) => {
          const end = Math.round((g.orig[i].t + g.orig[i].d + dx / this.ppt) / grid) * grid;
          o.d = Math.max(Math.min(grid, g.orig[i].d), end - o.t);
        });
        this.dirty = true; break;
      }
      case 'rubber': {
        g.x1 = p.x; g.y1 = p.y;
        this.rubber(g);
        if (!this.autoTimer) this.autoTimer = requestAnimationFrame(() => this.autoScroll());
        break;
      }
    }
  }

  // update the rubber-band selection: anchor is in song coordinates so it survives scrolling
  rubber(g) {
    const ax = this.tx(g.at), ay = RH + g.ar * this.rowH - this.sy;
    g.x0 = ax; g.y0 = ay;
    const t0 = this.xt(Math.min(ax, g.x1)), t1 = this.xt(Math.max(ax, g.x1));
    const n0 = this.yn(Math.max(ay, g.y1)), n1 = this.yn(Math.min(ay, g.y1));
    this.sel = new Set(g.base);
    for (const o of this.tr.notes) if (o.n >= n0 && o.n <= n1 && o.t < t1 && o.t + o.d > t0) this.sel.add(o);
    this.dirty = true; this.app.onSelection();
  }

  // while dragging a selection near an edge, keep scrolling (and extending the selection)
  autoScroll() {
    this.autoTimer = null;
    const g = this.g;
    if (!g || g.type !== 'rubber' || !g.moved) return;
    const edge = 36, sp = 14;
    let dx = 0, dy = 0;
    if (g.x1 > this.w - edge) dx = sp * Math.min(2, (g.x1 - (this.w - edge)) / edge + 0.3);
    else if (g.x1 < this.kw + edge) dx = -sp;
    if (g.y1 > this.h - edge) dy = sp;
    else if (g.y1 < RH + edge) dy = -sp;
    if (dx || dy) {
      const sx = this.sx, sy = this.sy;
      this.sx += dx; this.sy += dy; this.clamp();
      if (this.sx !== sx || this.sy !== sy) this.rubber(g);
    }
    this.autoTimer = requestAnimationFrame(() => this.autoScroll());
  }

  up(e, cancel) {
    if (!this.ptrs.has(e.pointerId)) return;
    const p = this.ptrs.get(e.pointerId);
    this.ptrs.delete(e.pointerId);
    const g = this.g; if (!g) return;
    if (g.type === 'pan2') { if (!this.ptrs.size) this.g = null; return; }
    this.g = null; this.dirty = true; this.pressed = null;
    const notes = this.tr.notes;
    if (cancel) { if (g.moved && (g.type === 'move' || g.type === 'resize')) this.app.commit(); return; }
    switch (g.type) {
      case 'ruler': if (!g.moved) this.app.setPlayhead(Math.max(0, Math.round(this.xt(p.x) / PPQ) * PPQ)); break;
      case 'tap': if (!g.moved && this.app.mode === 'input') {
        const t = Math.floor(this.xt(p.x) / this.grid) * this.grid;
        if (t < 0) break;
        const n = this.yn(p.y);
        const note = { t, d: this.app.noteLenOrLen, n, v: this.app.vel };
        notes.push(note); notes.sort((a, b) => a.t - b.t || a.n - b.n);
        this.app.preview(n, note.v);
        this.app.commit();
      } break;
      case 'move': case 'resize':
        if (g.moved) {
          notes.sort((a, b) => a.t - b.t || a.n - b.n);
          if (g.type === 'resize') this.app.setNoteLen(g.note.d);
          this.app.commit();
        }
        else if (this.app.mode === 'input') {
          // remember the deleted note's length: the next new note gets it
          this.app.setNoteLen(g.note.d);
          notes.splice(notes.indexOf(g.note), 1); this.app.commit();
        }
        else if (!g.added) { this.sel.delete(g.note); }
        this.app.onSelection(); break;
      case 'rubber': if (!g.moved) this.sel.clear(); this.app.onSelection(); break;
    }
  }

  draw() {
    const c = this.ctx, w = this.w, h = this.h, kw = this.kw, rowH = this.rowH;
    if (!w || !h) return;
    const song = this.song, bar = barTicks(song), end = songEnd(song);
    c.fillStyle = '#141824'; c.fillRect(0, 0, w, h);
    const nTop = this.yn(RH), nBot = this.yn(h);
    // rows
    for (let n = nTop; n >= nBot; n--) {
      const y = this.ny(n);
      c.fillStyle = this.drum ? (n % 2 ? '#1a2030' : '#1e2537') : isBlack(n) ? '#171c2a' : '#1f2638';
      c.fillRect(kw, y, w - kw, rowH);
      if (!this.drum && n % 12 === 0) { c.fillStyle = '#2c3550'; c.fillRect(kw, y + rowH - 1, w - kw, 1); }
    }
    // beyond song end
    const xe = this.tx(end);
    if (xe < w) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(Math.max(kw, xe), RH, w, h); }
    // vertical grid
    const g = this.grid, t0 = Math.max(0, Math.floor(this.xt(kw) / g) * g), t1 = this.xt(w);
    const showGrid = g * this.ppt >= 5;
    for (let t = t0; t <= t1; t += g) {
      const x = Math.round(this.tx(t)) + 0.5;
      if (t % bar === 0) c.strokeStyle = '#5a6788';
      else if (t % PPQ === 0) c.strokeStyle = '#36405c';
      else if (showGrid) c.strokeStyle = '#262e44';
      else continue;
      c.beginPath(); c.moveTo(x, RH); c.lineTo(x, h); c.stroke();
    }
    if (!showGrid) for (let t = Math.floor(t0 / PPQ) * PPQ; t <= t1; t += PPQ) {
      const x = Math.round(this.tx(t)) + 0.5; c.strokeStyle = t % bar === 0 ? '#5a6788' : '#36405c';
      c.beginPath(); c.moveTo(x, RH); c.lineTo(x, h); c.stroke();
    }
    // ghost notes of other tracks
    if (this.app.ghost && !this.drum) {
      c.fillStyle = 'rgba(255,255,255,0.07)';
      song.tracks.forEach((tr, i) => {
        if (i === this.ti || tr.drum) return;
        for (const o of tr.notes) {
          const x = this.tx(o.t); if (x > w) break;
          const x2 = this.tx(o.t + o.d); if (x2 < kw) continue;
          c.fillRect(x, this.ny(o.n) + 2, Math.max(3, x2 - x), rowH - 4);
        }
      });
    }
    // notes
    const col = trackColor(this.ti);
    for (const o of this.tr.notes) {
      const x = this.tx(o.t); if (x > w) break;
      const x2 = this.tx(o.t + o.d); if (x2 < kw) continue;
      const y = this.ny(o.n); if (y > h || y < RH - rowH) continue;
      const sel = this.sel.has(o);
      c.globalAlpha = 0.45 + 0.55 * (o.v / 127);
      c.fillStyle = sel ? '#ffffff' : col;
      const nw = Math.max(this.drum ? 8 : 4, x2 - x - 1);
      roundRect(c, x + 0.5, y + 1.5, nw, rowH - 3, 4); c.fill();
      c.globalAlpha = 1;
      if (sel) { c.strokeStyle = col; c.lineWidth = 2; c.stroke(); c.lineWidth = 1; }
      if (this.app.showVel && rowH >= 11) {
        // pitch name + velocity ("F4 100"); the pitch name alone when the note is too short (zoom in to see both).
        // Drum notes show only the velocity: the drum name is already on the left.
        const fs = rowH >= 22 ? 11 : rowH >= 16 ? 10 : 9;
        const fB = `600 ${fs}px -apple-system, system-ui, sans-serif`, fN = `${fs}px -apple-system, system-ui, sans-serif`;
        c.textBaseline = 'middle';
        const room = nw - 7, ty = y + rowH / 2 + 0.5;
        const vs = String(o.v), nm = this.drum ? '' : noteName(o.n);
        c.font = fB; const nmW = nm ? c.measureText(nm).width : 0;
        c.font = fN; const spW = c.measureText(' ').width, vW = c.measureText(vs).width;
        const ink = sel ? '#111' : 'rgba(0,0,0,0.75)', soft = sel ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.5)';
        if (nm && nmW + spW + vW <= room) {
          c.font = fB; c.fillStyle = ink; c.fillText(nm, x + 4, ty);
          c.font = fN; c.fillStyle = soft; c.fillText(vs, x + 4 + nmW + spW, ty);
        } else if (nm && nmW <= room) {
          c.font = fB; c.fillStyle = ink; c.fillText(nm, x + 4, ty);
        } else if (!nm && vW <= room) {
          c.font = fN; c.fillStyle = ink; c.fillText(vs, x + 4, ty);
        }
      }
    }
    // rubber band
    const gg = this.g;
    if (gg && gg.type === 'rubber' && gg.moved) {
      c.fillStyle = 'rgba(120,170,255,0.15)'; c.strokeStyle = '#8fb3ff';
      const rx = Math.min(gg.x0, gg.x1), ry = Math.min(gg.y0, gg.y1);
      c.fillRect(rx, ry, Math.abs(gg.x1 - gg.x0), Math.abs(gg.y1 - gg.y0));
      c.strokeRect(rx + 0.5, ry + 0.5, Math.abs(gg.x1 - gg.x0), Math.abs(gg.y1 - gg.y0));
    }
    // playhead
    const px = this.tx(this.app.playTick);
    if (px >= kw && px <= w) { c.fillStyle = 'rgba(255,211,77,0.7)'; c.fillRect(px - 1, RH, 2, h); }
    const lt = this.app.liveTick;
    const lx = lt == null ? -1 : this.tx(lt);
    if (lx >= kw && lx <= w) { c.fillStyle = '#ff4d4d'; c.fillRect(lx - 1, RH, 2.5, h); }
    // keyboard
    c.save(); c.beginPath(); c.rect(0, RH, kw, h - RH); c.clip();
    c.font = '11px -apple-system, system-ui, sans-serif'; c.textBaseline = 'middle';
    for (let n = nTop; n >= nBot; n--) {
      const y = this.ny(n);
      if (this.drum) {
        c.fillStyle = n === this.pressed ? trackColor(this.ti) : n % 2 ? '#2a3146' : '#30384f'; c.fillRect(0, y, kw, rowH);
        c.fillStyle = DRUM_NAMES[n] ? '#e6e9f2' : '#6b7390';
        if (rowH >= 11) c.fillText(DRUM_NAMES[n] || noteName(n), 5, y + rowH / 2);
      } else {
        const blk = isBlack(n);
        c.fillStyle = n === this.pressed ? trackColor(this.ti) : blk ? '#20242e' : '#e9ecf3'; c.fillRect(0, y, kw, rowH);
        c.fillStyle = '#9aa1b5'; c.fillRect(0, y + rowH - 1, kw, 1);
        if (n % 12 === 0 && rowH >= 11) { c.fillStyle = '#3a4260'; c.fillText(noteName(n), 4, y + rowH / 2); }
      }
    }
    c.restore();
    c.fillStyle = '#0d1018'; c.fillRect(kw - 1, RH, 1, h);
    // ruler
    c.fillStyle = '#0f1320'; c.fillRect(0, 0, w, RH);
    c.save(); c.beginPath(); c.rect(kw, 0, w - kw, RH); c.clip();
    c.font = '12px -apple-system, system-ui, sans-serif'; c.textBaseline = 'middle';
    for (let t = Math.floor(this.xt(kw) / PPQ) * PPQ; t <= t1; t += PPQ) {
      const x = Math.round(this.tx(t)) + 0.5;
      if (t % bar === 0) { c.fillStyle = '#c9d1e8'; c.fillRect(x, 4, 1, RH - 4); c.fillText(String(t / bar + 1), x + 4, RH / 2); }
      else { c.fillStyle = '#4d587a'; c.fillRect(x, RH - 8, 1, 8); }
    }
    if (px >= kw) { c.fillStyle = '#ffd34d'; c.beginPath(); c.moveTo(px - 6, 0); c.lineTo(px + 6, 0); c.lineTo(px, 10); c.fill(); }
    if (lx >= kw) { c.fillStyle = '#ff4d4d'; c.beginPath(); c.moveTo(lx - 6, RH); c.lineTo(lx + 6, RH); c.lineTo(lx, RH - 10); c.fill(); }
    c.restore();
    c.fillStyle = '#0f1320'; c.fillRect(0, 0, kw, RH);
    c.fillStyle = trackColor(this.ti); c.fillRect(0, RH - 3, kw, 3);
  }
}

function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
