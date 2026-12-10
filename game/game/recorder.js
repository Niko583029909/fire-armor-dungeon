'use strict';
// Builds the recording of one run: what is needed to replay it exactly (seed, build, the player's
// choices and the ticks they were made on) and what happened in it (telemetry). No DOM, no storage.
const Recorder = (() => {
  let rec = null, tele = null;

  // meta: career, run, at, seed, levels, start, and for a real run the bank and what was bought before it
  function begin(meta) {
    tele = Telemetry.create();
    rec = Object.assign({ format: 1, game: 'one-more-floor', rules: Replay.rulesId() }, meta, { decisions: [], marks: [], note: '' });
  }
  function event(run, type, ...args) { if (rec) tele.event(run, type, ...args); }
  function tick(run) { if (rec) tele.tick(run); }

  // what: 'descend', 'leave' (bank the loot on a cleared floor) or 'flee' (run from a fight).
  // Call it before the sim acts on the choice, so the tick is the one the choice applies from.
  function decision(run, what) {
    if (rec) rec.decisions.push({ floor: run.floor, tick: run.tick, since: run.tick - (what === 'flee' ? run.floorTick : run.clearTick), do: what });
  }
  // the sim refused the choice just recorded
  function retract() { if (rec) rec.decisions.pop(); }
  // The player saw something worth a second look. Remember when, and what was on the floor.
  function mark(run) {
    if (!rec) return null;
    const m = { floor: run.floor, tick: run.tick, hp: Math.round(run.hero.hp), foes: Telemetry.crowd(run) };
    rec.marks.push(m);
    return m;
  }
  // result is null for a replay that was cut short
  function finish(result, extra) {
    const done = Object.assign(rec, { result, floors: tele.floors, samples: tele.samples, bugs: tele.bugs }, extra);
    rec = tele = null;
    return done;
  }
  // abandon the recording in progress
  function drop() { rec = tele = null; }
  return {
    begin, event, tick, decision, retract, mark, finish, drop, get active() { return !!rec; },
    // the figures of the floor being played, as telemetry has them so far
    get floor() { return tele ? tele.floors[tele.floors.length - 1] : null; },
  };
})();
