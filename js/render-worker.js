// Renders a song to audio off the main thread with the same SoundFont engine the app plays with
// (spessasynth_core, Apache-2.0), then encodes WAV (16-bit) or MP3 (lamejs, LGPL-3.0, loaded only for MP3).
/* global SpessaCore, lamejs */
importScripts('vendor/spessa-core.js');

const BLOCK = 128;

onmessage = async ({ data }) => {
  try {
    const out = await render(data);
    postMessage({ done: true, bytes: out.bytes, peak: out.peak, seconds: out.seconds }, [out.bytes]);
  } catch (e) {
    postMessage({ error: (e && e.message) || String(e) });
  }
};

async function render({ packs, parts, duration, sampleRate: sr, format, kbps }) {
  // one processor per sound pack, each track on its own channel
  const procs = [];
  for (const key of Object.keys(packs)) {
    const mine = parts.filter(p => p.pack === key);
    if (!mine.length) continue;
    const proc = new SpessaCore.SpessaSynthProcessor(sr, { eventsEnabled: false });
    await proc.ready;
    proc.soundBankManager.addSoundBank(SpessaCore.SoundBankLoader.fromArrayBuffer(packs[key]), 'main');
    while (proc.midiChannels.length < mine.length) proc.createMIDIChannel();
    const ev = [];
    mine.forEach((p, ch) => {
      proc.midiChannels[ch].setDrums(!!p.drum);
      if (!p.drum) proc.controllerChange(ch, 0, p.bank || 0);
      proc.programChange(ch, p.program);
      proc.controllerChange(ch, 7, p.vol); proc.controllerChange(ch, 10, p.pan);
      proc.controllerChange(ch, 91, p.rev); proc.controllerChange(ch, 93, p.cho);
      for (const [t, d, n, v] of p.notes) {
        ev.push([Math.round(t * sr), 1, ch, n, v]);
        ev.push([Math.round((t + d) * sr) - 1, 0, ch, n, 0]);
      }
    });
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    procs.push({ proc, ev, i: 0 });
  }
  const tail = 4;   // seconds for reverb and releases; trimmed again below
  const total = Math.ceil((duration + tail) * sr / BLOCK) * BLOCK;
  const L = new Float32Array(total), R = new Float32Array(total);
  let lastReport = 0;
  for (let s = 0; s < total; s += BLOCK) {
    for (const p of procs) {
      while (p.i < p.ev.length && p.ev[p.i][0] < s + BLOCK) {
        const [, on, ch, n, v] = p.ev[p.i++];
        if (on) p.proc.noteOn(ch, n, v); else p.proc.noteOff(ch, n);
      }
      p.proc.process(L, R, s, BLOCK);
    }
    if (s - lastReport > sr) { lastReport = s; postMessage({ progress: s / total * (format === 'mp3' ? 0.75 : 0.95) }); }
  }
  // trim the silent tail, then normalize to -1 dB
  const songEnd = Math.min(total, Math.ceil(duration * sr));
  let end = total;
  while (end > songEnd && Math.abs(L[end - 1]) < 1e-4 && Math.abs(R[end - 1]) < 1e-4) end--;
  end = Math.min(total, end + Math.round(sr * 0.05));
  let peak = 0;
  for (let i = 0; i < end; i++) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > peak) peak = a; if (b > peak) peak = b; }
  const gain = peak > 0 ? 0.89 / peak : 1;
  for (let i = 0; i < end; i++) { L[i] *= gain; R[i] *= gain; }
  const bytes = format === 'mp3' ? mp3(L, R, end, sr, kbps || 192) : wav(L, R, end, sr);
  return { bytes, peak, seconds: end / sr };
}

const s16 = x => (x < -1 ? -1 : x > 1 ? 1 : x) * 32767 | 0;

function wav(L, R, n, sr) {
  const buf = new ArrayBuffer(44 + n * 4), d = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); str(8, 'WAVE');
  str(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true);
  d.setUint32(24, sr, true); d.setUint32(28, sr * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true);
  str(36, 'data'); d.setUint32(40, n * 4, true);
  for (let i = 0, o = 44; i < n; i++, o += 4) { d.setInt16(o, s16(L[i]), true); d.setInt16(o + 2, s16(R[i]), true); }
  postMessage({ progress: 1 });
  return buf;
}

function mp3(L, R, n, sr, kbps) {
  importScripts('vendor/lame.min.js');
  const enc = new lamejs.Mp3Encoder(2, sr, kbps);
  const F = 1152, l = new Int16Array(F), r = new Int16Array(F), chunks = [];
  let size = 0, last = 0;
  for (let i = 0; i < n; i += F) {
    const m = Math.min(F, n - i);
    for (let k = 0; k < m; k++) { l[k] = s16(L[i + k]); r[k] = s16(R[i + k]); }
    const o = enc.encodeBuffer(m === F ? l : l.subarray(0, m), m === F ? r : r.subarray(0, m));
    if (o.length) { chunks.push(o); size += o.length; }
    if (i - last > sr * 5) { last = i; postMessage({ progress: 0.75 + 0.25 * i / n }); }
  }
  const f = enc.flush(); if (f.length) { chunks.push(f); size += f.length; }
  const out = new Uint8Array(size); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  postMessage({ progress: 1 });
  return out.buffer;
}
