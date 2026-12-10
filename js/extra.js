// Extra instrument sounds for bass, guitar and strings.
// Recorded samples: nbrosowsky/tonejs-instruments (https://github.com/nbrosowsky/tonejs-instruments), samples CC BY 3.0.
// Synth voices: built here with Web Audio (no download): analog bass, sub bass, pluck, strings.
const TJ_ROOT = 'https://nbrosowsky.github.io/tonejs-instruments/samples/';
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const fileMidi = f => { const m = /^([A-G])(s?)(\d)$/.exec(f); return NOTE[m[1]] + (m[2] ? 1 : 0) + (+m[3] + 1) * 12; };
const list = s => s.split(' ');

const TJ = {
  'bass-electric': list('As1 As2 As3 As4 Cs1 Cs2 Cs3 Cs4 E1 E2 E3 E4 G1 G2 G3 G4'),
  contrabass: list('C2 Cs3 D2 E2 E3 Fs1 Fs2 G1 Gs2 Gs3 A2 As1 B3'),
  'guitar-acoustic': list('F4 Fs2 Fs3 Fs4 G2 G3 G4 Gs2 Gs3 Gs4 A2 A3 A4 As2 As3 As4 B2 B3 B4 C3 C4 C5 Cs3 Cs4 Cs5 D2 D3 D4 D5 Ds2 Ds3 E2 E3 E4 F2 F3'),
  'guitar-nylon': list('Fs2 Fs3 Fs4 Fs5 G3 Gs2 Gs4 Gs5 A2 A3 A4 A5 As5 B1 B2 B3 B4 Cs3 Cs4 Cs5 D2 D3 D5 Ds4 E2 E3 E4 E5'),
  'guitar-electric': list('Ds3 Ds4 Ds5 E2 Fs2 Fs3 Fs4 Fs5 A2 A3 A4 A5 C3 C4 C5 C6 Cs2'),
  violin: list('A3 A4 A5 A6 C4 C5 C6 C7 E4 E5 E6 G4 G5 G6'),
  cello: list('E3 E4 F2 F3 F4 Fs3 Fs4 G2 G3 G4 Gs2 Gs3 Gs4 A2 A3 A4 As2 As3 B2 B3 B4 C2 C3 C4 C5 Cs3 Cs4 D2 D3 D4 Ds2 Ds3 Ds4 E2'),
  harp: list('C5 D2 D4 D6 D7 E1 E3 E5 F2 F4 F6 F7 G1 G3 G5 A2 A4 A6 B1 B3 B5 B6 C3'),
};
export const TJ_SAMPLES = Object.fromEntries(Object.entries(TJ).map(([k, files]) => [k, files.map(f => [fileMidi(f), f]).sort((a, b) => a[0] - b[0])]));
export const tjUrl = (inst, file) => TJ_ROOT + inst + '/' + file + '.mp3';

const BASS = [32, 39], GUITAR = [24, 31], STRINGS = [40, 51];
// shown in the track's "소리 종류" menu when the track's instrument is in `fam`
export const EXTRA_SETS = {
  'tj:bass-electric': { tj: 'bass-electric', fam: BASS, name: '실제 녹음 · 일렉 베이스', short: 'Rec' },
  'tj:contrabass': { tj: 'contrabass', fam: [32, 51], name: '실제 녹음 · 콘트라베이스', short: 'Rec' },
  'syn:bass': { syn: 'bass', fam: BASS, name: '합성 · 아날로그 신스 베이스', short: 'Syn' },
  'syn:sub': { syn: 'sub', fam: BASS, name: '합성 · 묵직한 서브 베이스', short: 'Syn' },
  'tj:guitar-acoustic': { tj: 'guitar-acoustic', fam: GUITAR, name: '실제 녹음 · 어쿠스틱 기타', short: 'Rec' },
  'tj:guitar-nylon': { tj: 'guitar-nylon', fam: GUITAR, name: '실제 녹음 · 나일론(클래식) 기타', short: 'Rec' },
  'tj:guitar-electric': { tj: 'guitar-electric', fam: GUITAR, name: '실제 녹음 · 일렉 기타', short: 'Rec' },
  'syn:pluck': { syn: 'pluck', fam: GUITAR, name: '합성 · 플럭 기타 (줄 튕김)', short: 'Syn' },
  'tj:violin': { tj: 'violin', fam: STRINGS, name: '실제 녹음 · 바이올린 솔로', short: 'Rec' },
  'tj:cello': { tj: 'cello', fam: STRINGS, name: '실제 녹음 · 첼로 솔로', short: 'Rec' },
  'tj:harp': { tj: 'harp', fam: STRINGS, name: '실제 녹음 · 하프', short: 'Rec' },
  'syn:strings': { syn: 'strings', fam: STRINGS, name: '합성 · 따뜻한 신스 스트링', short: 'Syn' },
};

// Web Audio synth voices. Each returns the source nodes to track.
export function synthVoice(c, kind, midi, amp, when, dur, out) {
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const end = when + Math.max(dur, 0.05);
  const nodes = [];
  const env = c.createGain(); env.connect(out);
  if (kind === 'bass' || kind === 'sub') {
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = kind === 'bass' ? 'sawtooth' : 'sine'; o2.type = kind === 'bass' ? 'square' : 'triangle';
    o1.frequency.value = f; o2.frequency.value = f / 2; o2.detune.value = 4;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = kind === 'bass' ? 8 : 1;
    const top = kind === 'bass' ? Math.min(8000, f * 14) : f * 4;
    lp.frequency.setValueAtTime(top, when); lp.frequency.exponentialRampToValueAtTime(Math.max(80, f * 1.5), when + 0.25);
    const mix = c.createGain(); mix.gain.value = kind === 'bass' ? 0.35 : 0.7;
    o1.connect(mix); o2.connect(mix); mix.connect(lp); lp.connect(env);
    env.gain.setValueAtTime(0, when); env.gain.linearRampToValueAtTime(amp, when + 0.005);
    env.gain.setTargetAtTime(amp * 0.7, when + 0.01, 0.15);
    env.gain.setTargetAtTime(0, end, 0.04);
    [o1, o2].forEach(o => { o.start(when); o.stop(end + 0.3); nodes.push(o); });
  } else if (kind === 'pluck') {
    // plucked string: bright attack that quickly mellows, like a picked guitar
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'triangle'; o1.frequency.value = f; o2.frequency.value = f * 2; o2.detune.value = 3;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(Math.min(12000, f * 16), when);
    lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.2), when + 0.4);
    const mix = c.createGain(); mix.gain.value = 0.4;
    o1.connect(mix); o2.connect(mix); mix.connect(lp); lp.connect(env);
    env.gain.setValueAtTime(0, when); env.gain.linearRampToValueAtTime(amp * 1.6, when + 0.003);
    env.gain.setTargetAtTime(amp * 0.05, when + 0.005, 0.6);
    env.gain.setTargetAtTime(0, end, 0.06);
    [o1, o2].forEach(o => { o.start(when); o.stop(end + 0.3); nodes.push(o); });
  } else { // strings
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, f * 6); lp.Q.value = 0.5;
    lp.connect(env);
    for (const det of [-9, 0, 8]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5 + Math.random(); lg.gain.value = 4;
      lfo.connect(lg); lg.connect(o.detune);
      o.connect(lp);
      [o, lfo].forEach(x => { x.start(when); x.stop(end + 1); nodes.push(x); });
    }
    env.gain.setValueAtTime(0, when); env.gain.linearRampToValueAtTime(amp * 0.28, when + 0.25);
    env.gain.setTargetAtTime(0, end, 0.25);
  }
  return { nodes, env };
}
