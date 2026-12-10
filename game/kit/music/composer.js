'use strict';
// Writes a tune from a theme (themes.js): sixteen bars that loop, an eight-bar tune and its answer.
// The same theme always gives the same tune. It only writes notes; chip.js makes the sound.
// A song is { id, bpm, wave, steps, tracks }; a track is a list of { at, len, note }, in sixteenths
// of a bar, with note a MIDI number (or the drum's name).
const Composer = (() => {
  const BAR = 16, HALF = 8, BARS = 16, OCTAVE = 7; // steps to a bar; bars to a song; scale steps to an octave
  // where each instrument sits: the octave of its lowest keynote
  const REGISTER = { lead: 5, harmony: 5, arp: 4, bass: 2, tense: 5 };
  const LEAD_RANGE = [-4, 8]; // the lead's reach, in scale steps round its keynote
  // One beat of rhythm: [step, length] for each note in it.
  const CELLS = {
    long: [[0, 4]], two: [[0, 2], [2, 2]], dot: [[0, 3], [3, 1]], off: [[2, 2]], rest: [],
    run: [[0, 1], [1, 1], [2, 1], [3, 1]], gallop: [[0, 2], [2, 1], [3, 1]], skip: [[0, 1], [1, 1], [2, 2]],
  };
  const SLOW = ['long', 'long', 'two', 'dot', 'off', 'rest'], QUICK = ['two', 'gallop', 'skip', 'run', 'dot', 'two'];
  const MOVES = [-2, -1, -1, 1, 1, 2, 0]; // how far the tune steps from one note to the next
  // Each way of playing a bar: [step, length, chord note]. Chord notes count up the chord: 0 its root,
  // 1 its third, 2 its fifth, 3 the root an octave up.
  const eighths = notes => notes.map((n, i) => [i * 2, 2, n]), sixteenths = notes => notes.map((n, i) => [i, 1, n]);
  const BASS = {
    slow: [[0, 8, 0], [8, 8, 2]],
    walk: [[0, 4, 0], [4, 4, 2], [8, 4, 3], [12, 4, 2]],
    pulse: eighths([0, 0, 0, 3, 0, 0, 0, 3]),
    drive: [0, 4, 8, 12].flatMap(b => [[b, 2, 0], [b + 2, 1, 0], [b + 3, 1, 3]]),
  };
  const ARP = {
    slow: [[0, 4, 0], [4, 4, 1], [8, 4, 2], [12, 4, 1]],
    up: eighths([0, 1, 2, 3, 0, 1, 2, 3]),
    broken: eighths([0, 2, 1, 2, 0, 2, 1, 2]),
    updown: sixteenths([0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3]),
  };
  const DRUMS = {
    none: {},
    light: { kick: [0, 8], hat: [2, 6, 10, 14] },
    march: { kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    rock: { kick: [0, 6, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    gallop: { kick: [0, 3, 8, 11], snare: [4, 12], hat: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15] },
  };
  const FILL = { snare: [12, 13, 14, 15] }; // the last beat of each eight bars, where there is a snare
  const CHORD = [0, 2, 4, OCTAVE];          // a chord's notes, in scale steps above its root
  const TENSE = [4, 4, OCTAVE, 4];          // the worried figure: the fifth, nagging

  const pick = (rng, list) => list[Math.floor(rng() * list.length)];
  function midi(theme, degree, octave) {
    const up = Math.floor(degree / OCTAVE);
    return 12 * (octave + 1 + up) + theme.key + theme.steps[degree - up * OCTAVE];
  }
  const inChord = (degree, root) => CHORD.includes((((degree - root) % OCTAVE) + OCTAVE) % OCTAVE);
  // the note of the chord (or, with root 0 and only = true, the keynote) nearest a degree
  function nearest(degree, fits) {
    for (let d = 0; d <= OCTAVE; d++) for (const to of [degree - d, degree + d]) if (fits(to)) return to;
    return degree;
  }

  // Two bars of tune: rhythm, and how far each note steps from the one before.
  function motif(rng, busy) {
    const notes = [];
    for (let beat = 0; beat < 8; beat++) {
      const cell = beat === 7 ? 'long' : pick(rng, rng() < busy ? QUICK : SLOW);
      for (const [at, len] of CELLS[cell]) notes.push({ at: beat * 4 + at, len, move: pick(rng, MOVES) });
    }
    return notes;
  }
  // A motif played over the chords from a bar on, starting from a degree. Notes on the half bar land
  // on the chord; the rest pass between. Returns the notes and the degree it ended on.
  function phrase(shape, bar, from, chords) {
    let degree = from;
    const notes = shape.map(n => {
      degree += n.move;
      if (degree < LEAD_RANGE[0] || degree > LEAD_RANGE[1]) degree -= 2 * n.move;
      const root = chords[bar + Math.floor(n.at / BAR)];
      if (n.at % HALF === 0) degree = nearest(degree, d => inChord(d, root));
      return { at: bar * BAR + n.at, len: n.len, degree };
    });
    return { notes, degree };
  }
  // Eight bars: the motif, the motif again over new chords, the motif, then an ending that comes to
  // rest on a degree of the scale (the fifth asks a question, the keynote answers it).
  function section(rng, theme, bar, chords, from, rest) {
    const shape = motif(rng, theme.busy), ending = shape.filter(n => n.at < BAR).concat(motif(rng, theme.busy * .6).filter(n => n.at >= BAR));
    let notes = [], degree = from;
    for (const [n, m] of [shape, shape, shape, ending].entries()) {
      const p = phrase(m, bar + n * 2, n === 2 ? from : degree, chords);
      notes = notes.concat(p.notes); degree = p.degree;
    }
    const last = notes[notes.length - 1];
    last.degree = nearest(last.degree, d => ((d - rest) % OCTAVE + OCTAVE) % OCTAVE === 0);
    last.len = (bar + 8) * BAR - last.at;
    return notes;
  }
  const played = (pattern, chords) => chords.flatMap((root, bar) => pattern.map(([at, len, n]) => ({ at: bar * BAR + at, len, degree: root + CHORD[n] })));
  function drums(style) {
    const notes = [];
    for (let bar = 0; bar < BARS; bar++) {
      const fill = bar % 8 === 7 && style.snare;
      for (const hit in style) for (const at of style[hit]) if (!fill || at < 12) notes.push({ at: bar * BAR + at, len: 1, note: hit });
      if (fill) for (const at of FILL.snare) notes.push({ at: bar * BAR + at, len: 1, note: 'snare' });
    }
    return notes;
  }

  function song(theme) {
    const rng = makeRng(theme.seed * 7919);
    const first = pick(rng, theme.rounds), second = pick(rng, theme.rounds.filter(r => r !== first));
    const chords = Array.from({ length: BARS }, (_, bar) => (bar < 8 ? first : second)[bar % 4]);
    const lead = section(rng, theme, 0, chords, 2, 4).concat(section(rng, theme, 8, chords, 4, 0));
    const voiced = (name, notes) => notes.map(n => ({ at: n.at, len: n.len, note: midi(theme, n.degree, REGISTER[name]) }));
    const tense = Array.from({ length: BARS * 8 }, (_, n) => ({ at: n * 2, len: 1, degree: TENSE[n % TENSE.length] }));
    return {
      id: theme.id, bpm: theme.bpm, wave: theme.wave, steps: BARS * BAR,
      tracks: {
        lead: voiced('lead', lead),
        harmony: voiced('harmony', lead.filter(n => n.len >= 2).map(n => ({ at: n.at, len: n.len, degree: n.degree - 2 }))), // a third below
        arp: voiced('arp', played(ARP[theme.arp], chords)),
        bass: voiced('bass', played(BASS[theme.bass], chords)),
        tense: voiced('tense', tense),
        drums: drums(DRUMS[theme.drums]),
      },
    };
  }
  return { song };
})();
