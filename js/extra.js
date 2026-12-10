// Extra synth voices for bass, guitar and strings, built with Web Audio (no download):
// analog bass, sub bass, pluck, strings.
const BASS = [32, 39], GUITAR = [24, 31], STRINGS = [40, 51];
// shown in the track's "소리 종류" menu when the track's instrument is in `fam`
export const EXTRA_SETS = {
  'syn:bass': { syn: 'bass', fam: BASS, name: '합성 · 아날로그 신스 베이스', short: 'Syn' },
  'syn:sub': { syn: 'sub', fam: BASS, name: '합성 · 묵직한 서브 베이스', short: 'Syn' },
  'syn:pluck': { syn: 'pluck', fam: GUITAR, name: '합성 · 플럭 기타 (줄 튕김)', short: 'Syn' },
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
