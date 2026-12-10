'use strict';
// The page's one audio output, and the two raw sounds every effect is made of: a tone that slides and
// a burst of filtered noise. A game names its own sounds with define(). The music plays through output.
const Sfx = (() => {
  let ac = null, master = null, muted = false, noiseBuf = null, sounds = {};
  const last = {};
  function wake() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : .22; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * .6, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function tone(type, f0, f1, dur, gain = .5, delay = 0) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + .02);
  }
  function noise(dur, freq, gain = .5, type = 'lowpass', delay = 0) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + delay;
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + .02);
  }
  // name → a function that plays it, built from the two raw sounds:
  //   Sfx.define(({ tone, noise }) => ({ hit: () => { noise(.06, 1400, .3); tone('square', 220, 110, .05, .12); } }))
  function define(build) { sounds = build({ tone, noise }); }
  function play(name) {
    if (!ac || muted || !sounds[name]) return;
    const now = ac.currentTime;
    if (now - (last[name] || 0) < .045) return;
    last[name] = now;
    sounds[name]();
  }
  function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : .22; }
  return { wake, define, play, setMuted, get muted() { return muted; }, get context() { return ac; }, get output() { return master; }, get noise() { return noiseBuf; } };
})();
