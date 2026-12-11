// Keep playback going when the screen would turn off.
// - Screen Wake Lock: the screen stays on while playing (the auto-lock timer does not fire).
// - A silent looping <audio> element + audioSession 'playback': iOS treats the app as a media player,
//   so sound can go on after the side button locks the phone, and it shows lock-screen controls.
// - Media Session: play/pause from the lock screen and Control Center.

let lock = null, wanted = false, silent = null;

async function acquire() {
  if (!wanted || lock || document.hidden || !('wakeLock' in navigator)) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
    if (!wanted) release();
  } catch (e) { lock = null; }
}
function release() {
  const l = lock; lock = null;
  if (l) l.release().catch(() => {});
}

// one second of silence as a WAV file
function silentUrl() {
  const rate = 8000, n = rate, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128);   // 8-bit PCM: 128 is silence
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

// Call from the tap that starts playback (iOS only lets media start inside a user gesture).
export function primeKeepAlive() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  if (!silent) {
    silent = new Audio(silentUrl());
    silent.loop = true;
    silent.setAttribute('playsinline', '');
  }
  if (silent.paused) silent.play().catch(() => {});
}

// Call whenever playback starts or stops.
export function setKeepAlive(on, title) {
  wanted = !!on;
  if (on) acquire(); else release();
  if (!on && silent && !silent.paused) silent.pause();
  const ms = navigator.mediaSession;
  if (ms) {
    try {
      if (on && window.MediaMetadata) ms.metadata = new MediaMetadata({ title: title || 'Tori', artist: 'Tori Seq' });
      ms.playbackState = on ? 'playing' : 'paused';
    } catch (e) {}
  }
}

// lock-screen / Control Center buttons
export function onMediaKeys(play, pause) {
  const ms = navigator.mediaSession;
  if (!ms) return;
  for (const [k, f] of [['play', play], ['pause', pause], ['stop', pause]]) {
    try { ms.setActionHandler(k, f); } catch (e) {}
  }
}

// the wake lock is dropped whenever the page is hidden; take it again on return
document.addEventListener('visibilitychange', () => { if (!document.hidden) acquire(); });
