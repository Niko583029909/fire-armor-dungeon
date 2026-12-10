'use strict';
// Reading a recording back. The cursor says what the recorded player did at each instant, so the game
// (to watch a run again) and the node tools (to measure it) can both drive a Sim from a recording.
const Replay = (() => {
  const REST = 30; // ticks a replay waits on a cleared floor when the recording has no choice for it

  // Names the rules a recording was made under: the content numbers and the sim's own version.
  const rulesId = () => rulesFingerprint() + '.' + Sim.version;

  // Returns a function to call before every sim step. It answers null, 'descend', 'leave', 'flee',
  // or 'lost' when the run has outlived its recording.
  //   'exact': each choice fires on its recorded tick. Right only under the rules the run was recorded with.
  //   'same':  the player's choice for each floor, made after the same wait. For replays under changed rules.
  //   'push':  ignore the player and always descend, to find how deep the build can go.
  function cursor(rec, mode = 'exact') {
    const list = rec.decisions;
    let i = 0;
    const rested = (run, ticks) => run.phase === 'cleared' && run.tick - run.clearTick >= ticks;
    return run => {
      if (mode === 'push') return rested(run, REST) ? 'descend' : null;
      if (mode === 'exact') {
        if (i < list.length) return run.tick >= list[i].tick ? list[i++].do : null;
        return rested(run, 600) ? 'lost' : null; // the recording ended in a death that did not happen this time
      }
      while (i < list.length && list[i].floor < run.floor) i++;
      const d = list[i];
      if (!d || d.floor > run.floor) return rested(run, REST) ? 'leave' : null; // deeper than the player got: bank it
      if (d.do !== 'flee') return rested(run, d.since) ? list[i++].do : null;
      if (run.phase === 'fight' && run.tick - run.floorTick >= d.since) { i++; return 'flee'; }
      if (rested(run, REST)) { i++; return 'leave'; } // the floor fell before the moment they ran
      return null;
    };
  }

  // Carry out a cursor's answer. False when the sim refuses it: the replay has left its recording.
  function act(what) {
    if (what === 'descend') return Sim.descend();
    return what === 'lost' ? false : Sim.leave();
  }

  // Where a replay first differs from its recording, or null when every sample and the result agree.
  function difference(rec, got) {
    const a = rec.samples || [], b = got.samples || [];
    for (let n = 0; n < Math.max(a.length, b.length); n++) {
      if (!a[n] || !b[n] || a[n].join() !== b[n].join()) return { tick: (a[n] || b[n])[0], recorded: a[n] || null, replayed: b[n] || null };
    }
    const r = rec.result, g = got.result;
    if (!g || r.kind !== g.kind || r.floor !== g.floor || r.carried !== g.carried || r.ticks !== g.ticks) return { tick: g ? g.ticks : b.length ? b[b.length - 1][0] : 0, recorded: r, replayed: g || null };
    return null;
  }
  return { cursor, act, difference, rulesId };
})();
