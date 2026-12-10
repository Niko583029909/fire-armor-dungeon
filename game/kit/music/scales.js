'use strict';
// The scales a tune can be written in, and the chords that sit well in each. A theme is the brief the
// composer (composer.js) writes a tune from: a key, a scale, a speed and how each instrument plays.
//   key: the keynote, in semitones above C. scale: a name below. bpm. wave: the lead's pulse width
//   (p12, p25 or p50). busy: 0 a slow tune, 1 a run of quick notes. bass, arp, drums: a way of playing
//   named in composer.js. seed: which tune.
const Scales = (() => {
  // semitones above the keynote
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10],
    harmonic: [0, 2, 3, 5, 7, 8, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], spanish: [0, 1, 4, 5, 7, 8, 10],
  };
  // Four-bar chord rounds that sit well in each scale, as steps of the scale (0 is the home chord).
  const ROUNDS = {
    major: [[0, 4, 5, 3], [0, 3, 4, 4], [0, 5, 3, 4], [3, 4, 0, 0]],
    lydian: [[0, 1, 0, 1], [0, 1, 4, 0], [0, 4, 1, 0]],
    dorian: [[0, 3, 0, 6], [0, 6, 3, 0], [0, 2, 3, 0]],
    minor: [[0, 5, 6, 0], [0, 3, 6, 4], [0, 6, 5, 6], [0, 5, 2, 6]],
    harmonic: [[0, 3, 4, 0], [0, 5, 3, 4], [0, 0, 3, 4], [5, 3, 4, 0]],
    phrygian: [[0, 1, 0, 6], [0, 1, 2, 1], [0, 6, 1, 0]],
    spanish: [[0, 1, 0, 1], [0, 1, 6, 0], [0, 3, 1, 0]],
  };
  const made = {};
  // A brief made ready for the composer, under a name. The same name always gives the same theme.
  const theme = (id, brief) => made[id] || (made[id] = Object.assign({ id, steps: SCALES[brief.scale], rounds: ROUNDS[brief.scale] }, brief));
  return { theme, SCALES };
})();
