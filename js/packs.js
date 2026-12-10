// Sound packs: SoundFont files hosted with the app, downloaded once and kept on the device
// (Cache Storage), so the app plays fully offline afterwards.
//   gu: GeneralUser GS 1.47 by S. Christian Collins (free use, see sounds/GeneralUser-LICENSE.txt)
//   ms: MuseScore General 0.2 (MIT, see sounds/MuseScore_General-LICENSE.md)
export const PACKS = {
  gu: { file: 'sounds/GeneralUser.sf2', size: 31281186, name: '기본 팩', full: 'GeneralUser GS' },
  ms: { file: 'sounds/MuseScore_General.sf3', size: 39900972, name: '고급 팩', full: 'MuseScore General' },
};
export const SOUND_CACHE = 'tori-sounds';
const url = k => new URL(PACKS[k].file, location.href).href;
export const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + 'MB';

const known = {};        // key -> true once seen in the cache
export const progress = {};   // key -> {got, total} while downloading
const running = {};

export async function hasPack(k) {
  if (known[k]) return true;
  try {
    const c = await caches.open(SOUND_CACHE);
    const r = await c.match(url(k));
    known[k] = !!r;
  } catch (e) { known[k] = false; }
  return known[k];
}
export const hasPackNow = k => !!known[k];

// download with progress; resolves when stored. Calling again while running returns the same promise.
export function downloadPack(k, onProgress) {
  if (running[k]) { if (onProgress) running[k].listeners.add(onProgress); return running[k].p; }
  const listeners = new Set(onProgress ? [onProgress] : []);
  const p = (async () => {
    const r = await fetch(url(k), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const total = PACKS[k].size;
    const chunks = []; let got = 0;
    if (r.body && r.body.getReader) {
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.length;
        progress[k] = { got, total };
        listeners.forEach(f => f(got, total));
      }
    } else { chunks.push(new Uint8Array(await r.arrayBuffer())); }
    const blob = new Blob(chunks);
    if (blob.size !== total) throw new Error('파일이 덜 받아졌어요 (' + mb(blob.size) + ')');
    const c = await caches.open(SOUND_CACHE);
    await c.put(url(k), new Response(blob, { headers: { 'content-type': 'application/octet-stream' } }));
    known[k] = true;
  })().finally(() => { delete running[k]; delete progress[k]; });
  running[k] = { p, listeners };
  return p;
}
export const isDownloading = k => !!running[k];

export async function readPack(k) {
  try {
    const c = await caches.open(SOUND_CACHE);
    const r = await c.match(url(k));
    return r ? await r.arrayBuffer() : null;
  } catch (e) { return null; }
}
export async function deletePack(k) {
  const c = await caches.open(SOUND_CACHE);
  await c.delete(url(k));
  known[k] = false;
}

// preset names per pack, remembered so menus work before the sound engine has started
export function savedPresets(k) { try { return JSON.parse(localStorage.getItem('toriseq.presets.' + k)) || null; } catch (e) { return null; } }
export function savePresets(k, list) {
  try { localStorage.setItem('toriseq.presets.' + k, JSON.stringify(list.map(p => [p.bankMSB, p.program, p.isDrum && p.isGMGSDrum ? 1 : p.isDrum ? 2 : 0, p.name]))); } catch (e) {}
}
