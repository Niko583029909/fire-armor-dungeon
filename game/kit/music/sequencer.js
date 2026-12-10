'use strict';
// Plays a song (composer.js) on the chip, in time, for as long as it is wanted. Each track has its own
// level, so the music can thin out or fill in while it plays. A new song is led in and takes over on a
// beat: with a drum roll and a crash ('hit'), or the old song fading away under it ('fade').
const Sequencer = (() => {
  const LAYERS = ['lead', 'harmony', 'arp', 'bass', 'tense', 'drums'];
  const LEVEL = .55;               // against the effects' level
  const EVERY = 60, AHEAD = .35, AHEAD_HIDDEN = 1.6; // ms between looks; seconds written ahead (a hidden tab's timers run slow)
  const BEAT = 4;                  // steps to a beat: a new song waits for one, and at least a beat of lead-in
  const DUCK = .45, ROLL = [.4, .6, .8, 1]; // the old song's level under the roll; the roll's four strokes
  const RISE = { hit: .03, fade: .35, first: .6 }; // seconds for a song to come up to level
  const ECHO = { steps: 3, back: .3, level: .35 }, ECHOED = ['lead', 'harmony'];
  const indexed = new WeakMap();   // song → for each step, the [track, note] pairs that start on it
  let rig = null, song = null, step = 0, when = 0, timer = null, pace = 1;
  let queued = null, how = null, left = null; // the song waiting, how it comes in, and the steps until it does (null: not counting yet)

  function build() {
    const ac = Sfx.context, out = ac.createGain(), filter = ac.createBiquadFilter(), echo = ac.createDelay(1), back = ac.createGain(), wet = ac.createGain();
    const fx = ac.createGain(); fx.gain.value = 1; fx.connect(Sfx.output); // the roll and the crash: over the band, never ducked
    out.gain.value = 0; filter.type = 'lowpass'; filter.frequency.value = 14000; filter.Q.value = .3;
    back.gain.value = ECHO.back; wet.gain.value = ECHO.level;
    echo.connect(back).connect(echo); echo.connect(wet).connect(filter);
    filter.connect(out).connect(Sfx.output);
    const buses = {};
    for (const layer of LAYERS) {
      buses[layer] = ac.createGain(); buses[layer].gain.value = 0; buses[layer].connect(filter);
      if (ECHOED.includes(layer)) buses[layer].connect(echo);
    }
    return { out, filter, echo, buses, fx };
  }
  function index(s) {
    if (!indexed.has(s)) {
      const steps = Array.from({ length: s.steps }, () => []);
      for (const track in s.tracks) for (const n of s.tracks[track]) steps[n.at].push([track, n]);
      indexed.set(s, steps);
    }
    return indexed.get(s);
  }
  const stepTime = () => 60 / (song.bpm * pace) / 4;
  function take(s) { song = s; queued = null; left = null; step = 0; rig.echo.delayTime.value = ECHO.steps * stepTime(); }
  // The old song makes way from time t, over the steps left to it.
  function leadIn(t) {
    left = (BEAT - step % BEAT) % BEAT + BEAT;
    rig.out.gain.cancelScheduledValues(t); rig.out.gain.setTargetAtTime(how === 'hit' ? LEVEL * DUCK : 0, t, left * stepTime() / 3);
  }
  function roll(t) {
    rig.fx.gain.setValueAtTime(LEVEL * ROLL[BEAT - left], t);
    Chip.play(rig.fx, 'drums', null, 'snare', t);
  }
  // The new song's first beat, at time t.
  function land(t, rise) {
    rig.out.gain.cancelScheduledValues(t); rig.out.gain.setTargetAtTime(LEVEL, t, rise / 3);
    if (how === 'hit') crash(t);
  }
  function crash(t = Sfx.context.currentTime + .02) {
    if (!rig) return;
    rig.fx.gain.setValueAtTime(LEVEL, t); Chip.play(rig.fx, 'drums', null, 'crash', t);
  }
  function look() {
    const now = Sfx.context.currentTime, until = now + (document.hidden ? AHEAD_HIDDEN : AHEAD);
    if (when < now) when = now + .05; // the page slept through some of it
    while (when < until) {
      if (queued && left === null) leadIn(when);
      if (queued && left === 0) { take(queued); land(when, RISE[how]); }
      const dur = stepTime();
      if (queued && how === 'hit' && left <= BEAT) roll(when);
      for (const [track, n] of index(song)[step]) Chip.play(rig.buses[track], track, song.wave, n.note, when, n.len * dur);
      when += dur; step = (step + 1) % song.steps;
      if (queued) left--;
    }
  }
  const ramp = (param, to, seconds) => { const now = Sfx.context.currentTime; param.cancelScheduledValues(now); param.setTargetAtTime(to, now, seconds / 3); };

  // play and stop are safe to call every frame.
  function play(s, style) {
    if (timer && s === song) { if (queued) { queued = left = null; ramp(rig.out.gain, LEVEL, RISE.fade); } return; } // back to the song still playing
    if (timer) { queued = s; how = style; return; }
    rig = rig || build();
    take(s); when = Sfx.context.currentTime + .06;
    ramp(rig.out.gain, LEVEL, RISE.first);
    timer = setInterval(look, EVERY); look();
  }
  function stop(seconds = 1) {
    if (!timer) return;
    clearInterval(timer); timer = null; song = queued = left = null;
    ramp(rig.out.gain, 0, seconds);
  }
  // levels: track → 0 to 1 (a track left out falls silent). cutoff muffles the whole band, in Hz.
  function mix(levels, cutoff, seconds) {
    if (!rig) return;
    for (const layer of LAYERS) ramp(rig.buses[layer].gain, levels[layer] || 0, seconds);
    ramp(rig.filter.frequency, cutoff, seconds);
  }
  return { play, stop, mix, crash, set pace(p) { pace = p; }, get playing() { return song && song.id; } };
})();
