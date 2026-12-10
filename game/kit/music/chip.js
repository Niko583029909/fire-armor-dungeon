'use strict';
// The chip: the handful of sounds an old console could make. Pulse waves of three widths, a triangle
// for the bass and filtered noise for the drums. It plays one note at a time into whatever it is given.
const Chip = (() => {
  const HARMONICS = 32, WIDTH = { p12: .125, p25: .25, p50: .5 };
  // level: how loud. hold: the level a note settles to while held, as a share (0: plucked, it dies away).
  const VOICES = {
    lead: { level: .15, hold: .7, vibrato: true }, // its wave is the song's
    harmony: { wave: 'p50', level: .06, hold: .6 },
    arp: { wave: 'p12', level: .06, hold: 0 },
    bass: { wave: 'triangle', level: .34, hold: .9 },
    tense: { wave: 'p12', level: .07, hold: 0 },
  };
  const ATTACK = .004, DECAY = .06, VIBRATO = { after: .16, rate: 5.5, depth: .006 };
  const pulses = {};
  function shape(osc, wave) {
    if (!WIDTH[wave]) return void (osc.type = wave);
    if (!pulses[wave]) {
      const real = new Float32Array(HARMONICS), imag = new Float32Array(HARMONICS);
      for (let n = 1; n < HARMONICS; n++) real[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * WIDTH[wave]);
      pulses[wave] = Sfx.context.createPeriodicWave(real, imag);
    }
    osc.setPeriodicWave(pulses[wave]);
  }
  function note(out, voice, wave, midi, t, dur) {
    const ac = Sfx.context, v = VOICES[voice], osc = ac.createOscillator(), g = ac.createGain(), hz = 440 * Math.pow(2, (midi - 69) / 12);
    shape(osc, v.wave || wave); osc.frequency.value = hz;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v.level, t + ATTACK);
    if (v.hold) {
      g.gain.linearRampToValueAtTime(v.level * v.hold, t + DECAY);
      g.gain.setValueAtTime(v.level * v.hold, t + dur * .85); g.gain.linearRampToValueAtTime(0, t + dur);
    } else g.gain.setTargetAtTime(0, t + ATTACK, Math.max(.03, dur * .4));
    const end = t + (v.hold ? dur : Math.max(dur * 2.5, .2)) + .03;
    if (v.vibrato && dur > VIBRATO.after * 2) {
      const lfo = ac.createOscillator(), amount = ac.createGain();
      lfo.frequency.value = VIBRATO.rate; amount.gain.value = hz * VIBRATO.depth;
      lfo.connect(amount).connect(osc.frequency); lfo.start(t + VIBRATO.after); lfo.stop(end);
    }
    osc.connect(g).connect(out); osc.start(t); osc.stop(end);
  }
  function burst(out, t, dur, level, type, freq) {
    const ac = Sfx.context, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = Sfx.noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    src.connect(f).connect(g).connect(out); src.start(t, (t * 7.3) % .4); src.stop(t + dur + .02);
  }
  function thump(out, t, from, to, dur, level, type) {
    const ac = Sfx.context, osc = ac.createOscillator(), g = ac.createGain();
    osc.type = type; osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    osc.connect(g).connect(out); osc.start(t); osc.stop(t + dur + .02);
  }
  const DRUMS = {
    kick: (out, t) => thump(out, t, 160, 42, .13, .5, 'sine'),
    snare: (out, t) => { burst(out, t, .11, .2, 'bandpass', 1900); thump(out, t, 220, 140, .06, .12, 'triangle'); },
    hat: (out, t) => burst(out, t, .035, .07, 'highpass', 8000),
    crash: (out, t) => { burst(out, t, .9, .13, 'highpass', 4500); burst(out, t, .25, .1, 'bandpass', 2600); },
  };
  // One note of a track, sounding at time t for dur seconds. The song's wave is the lead's.
  function play(out, track, wave, n, t, dur) {
    if (track === 'drums') DRUMS[n](out, t); else note(out, track, wave, n, t, dur);
  }
  return { play };
})();
