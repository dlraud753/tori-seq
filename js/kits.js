// Sampled drum kits from oramics/sampled (https://github.com/oramics/sampled)
//   Pearl Master Studio by enoe — CC BY 3.0
//   LinnDrum LM-2, Roland TR-505, Roland CR-78 — Public Domain
// Each kit maps GM drum notes to [file, playbackRate, gain].
const ROOT = 'https://oramics.github.io/sampled/';

const pearl = {
  35: ['kick-01', 0.92], 36: ['kick-01'], 37: ['snare-03', 1, 0.6], 38: ['snare-01'], 39: ['snare-02', 1.3, 0.7], 40: ['snare-02'],
  41: ['tom-03', 0.9], 43: ['tom-03'], 45: ['tom-02', 0.95], 47: ['tom-02'], 48: ['tom-01', 0.95], 50: ['tom-01'],
  42: ['hihat-closed'], 44: ['hihat-closed', 1, 0.6], 46: ['hihat-open'],
  49: ['crash-01'], 57: ['crash-02'], 55: ['splash-01'], 52: ['splash-02', 0.85], 51: ['ride-01'], 59: ['ride-02'], 53: ['ride-02', 1.1],
};
const lm2 = {
  35: ['kick-alt'], 36: ['kick'], 37: ['stick-m'], 38: ['snare-m'], 39: ['clap'], 40: ['snare-h'],
  41: ['tom-ll'], 43: ['tom-l'], 45: ['tom-m', 0.95], 47: ['tom-m'], 48: ['tom-h'], 50: ['tom-hh'],
  42: ['hihat-closed'], 44: ['hihat-closed-short'], 46: ['hihat-open'],
  49: ['crash'], 57: ['crash', 0.95], 55: ['crash', 1.2], 52: ['crash', 0.8], 51: ['ride'], 59: ['ride', 0.95], 53: ['ride', 1.1],
  54: ['tamb'], 56: ['cowb'], 60: ['conga-hh'], 61: ['conga-h'], 62: ['conga-m'], 63: ['conga-l'], 64: ['conga-ll'], 69: ['cabasa'], 70: ['cabasa', 1.2],
};
const tr505 = {
  35: ['tr505-kick', 0.9], 36: ['tr505-kick'], 37: ['tr505-rim'], 38: ['tr505-snare'], 39: ['tr505-clap'], 40: ['tr505-snare', 1.08],
  41: ['tr505-tom-l', 0.9], 43: ['tr505-tom-l'], 45: ['tr505-tom-m', 0.95], 47: ['tr505-tom-m'], 48: ['tr505-tom-h', 0.95], 50: ['tr505-tom-h'],
  42: ['tr505-hihat-closed'], 44: ['tr505-hihat-closed', 1, 0.6], 46: ['tr505-hihat-open'],
  49: ['tr505-crash'], 57: ['tr505-crash', 0.95], 55: ['tr505-crash', 1.2], 52: ['tr505-crash', 0.8], 51: ['tr505-ride'], 59: ['tr505-ride', 0.95], 53: ['tr505-ride', 1.1],
  56: ['tr505-cowb-h'], 67: ['tr505-cowb-h'], 68: ['tr505-cowb-l'], 62: ['tr505-conga-h'], 63: ['tr505-conga-h', 0.95], 64: ['tr505-conga-l'], 65: ['tr505-timbal'], 66: ['tr505-timbal', 0.85],
};
const cr78 = {
  35: ['kick'], 36: ['kick-accent'], 37: ['rim'], 38: ['snare'], 40: ['snare-accent'],
  41: ['conga-l', 0.8], 43: ['conga-l', 0.9], 45: ['conga-l'], 47: ['bongo-l'], 48: ['bongo-l', 1.1], 50: ['bongo-h'],
  42: ['hihat'], 44: ['hihat', 1, 0.6], 46: ['hihat-metal'],
  49: ['cymbal'], 57: ['cymbal', 0.95], 55: ['cymbal', 1.2], 52: ['cymbal', 0.8], 51: ['cymbal', 1.1, 0.7], 59: ['cymbal', 1.05, 0.7],
  54: ['tamb-short'], 56: ['cowbell'], 60: ['bongo-h'], 61: ['bongo-l'], 62: ['conga-l', 1.1], 63: ['conga-l', 1.05], 64: ['conga-l'], 73: ['guiro-short'], 74: ['guiro-long'],
};

export const KITS = {
  pearl: { path: 'DRUMS/pearl-master-studio/samples/', map: pearl, name: '어쿠스틱 (Pearl 실제 녹음)', license: 'Pearl Master Studio by enoe, CC BY 3.0' },
  lm2: { path: 'DM/LM-2/samples/', map: lm2, name: '80년대 LinnDrum', license: 'LinnDrum LM-2, Public Domain' },
  tr505: { path: 'DM/TR-505/samples/', map: tr505, name: '80년대 Roland TR-505', license: 'Roland TR-505, Public Domain' },
  cr78: { path: 'DM/CR-78/samples/', map: cr78, name: '빈티지 Roland CR-78', license: 'Roland CR-78, Public Domain' },
};

export const kitUrl = (kit, file) => ROOT + KITS[kit].path + file + '.wav';
