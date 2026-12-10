import { pack, unpack } from './song.js';
const K = 'toriseq.';
const ls = window.localStorage;

export function listProjects() {
  try { return JSON.parse(ls.getItem(K + 'index') || '[]'); } catch (e) { return []; }
}
function writeIndex(ix) { ls.setItem(K + 'index', JSON.stringify(ix)); }

export function saveProject(id, song) {
  ls.setItem(K + 'p.' + id, pack(song));
  const ix = listProjects().filter(p => p.id !== id);
  ix.unshift({ id, name: song.name, updated: Date.now() });
  writeIndex(ix);
  ls.setItem(K + 'current', id);
}
export function loadProject(id) {
  const s = ls.getItem(K + 'p.' + id);
  return s ? unpack(s) : null;
}
export function deleteProject(id) {
  ls.removeItem(K + 'p.' + id);
  writeIndex(listProjects().filter(p => p.id !== id));
}
export const currentId = () => ls.getItem(K + 'current');
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export function getPref(k, d) { const v = ls.getItem(K + 'pref.' + k); return v === null ? d : JSON.parse(v); }
export function setPref(k, v) { ls.setItem(K + 'pref.' + k, JSON.stringify(v)); }
