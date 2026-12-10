'use strict';
// Turns a run's events into numbers per floor, a sample of the state every second, and a list of
// broken invariants. No DOM and no clock: the game records with it and the node tools replay with it,
// so a recording and its replay can be compared figure for figure.
const Telemetry = (() => {
  const SAMPLE = 60;    // ticks between samples
  const STALE = 900;    // ticks without a monster taking damage before a fight counts as stuck
  const SLOW = 7200;    // ticks before a floor counts as dragging on
  const MAX_BUGS = 40;
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const r2 = v => Math.round(v * 100) / 100;

  // 'slime×3 bat(swift)': who of a team is on the floor right now
  function crowd(run, team = 1) {
    const n = {};
    for (const e of run.ents) if (e.team === team && !e.dead) add(n, e.kind + (e.elite ? '(' + e.elite + ')' : ''), 1);
    return Object.keys(n).map(k => (n[k] > 1 ? `${k}×${n[k]}` : k)).join(' ') || 'nobody';
  }

  function create() {
    const floors = [], samples = [], bugs = [], seen = new Set();
    let f = null, lastBlow = 0, lastTick = -1;

    // one report per kind of fault per floor: enough to find it, not enough to drown the list
    function bug(run, kind, detail) {
      const key = kind + '@' + run.floor;
      if (seen.has(key) || bugs.length >= MAX_BUGS) return;
      seen.add(key);
      bugs.push({ floor: run.floor, tick: run.tick, kind, detail });
    }
    const close = run => { f.ticks = run.tick - f.start; f.hp1 = Math.max(0, Math.round(run.hero.hp)); };

    function event(run, type, a, b, c, d) {
      if (type === 'floor') {
        const hp = Math.round(run.hero.hp);
        f = { floor: a, start: run.tick, ticks: 0, cleared: false, hp0: hp, hp1: 0, hpMin: hp, maxHp: run.hero.maxHp, dealt: {}, taken: {}, healed: {}, kills: {}, elites: 0, gold: 0, revives: 0, lost: 0, raised: 0, peak: 0 };
        if (b.boss) f.boss = b.boss.id;
        floors.push(f);
        lastBlow = run.tick;
        return;
      }
      if (!f) return;
      switch (type) {
        case 'hit': // (who, dealt, options, felt)
          if (!c.by) bug(run, 'unattributed-damage', `${a.kind} took ${b}`);
          if (a.team === 1) { add(f.dealt, c.by || '?', d); lastBlow = run.tick; }
          else if (a === run.hero) { add(f.taken, c.by || '?', d); if (a.hp <= 0) f.killer = c.by || '?'; }
          break;
        case 'heal': if (a === run.hero) add(f.healed, c || '?', b); break; // (who, amount, source)
        case 'die':
          if (a.team === 1) { add(f.kills, a.kind, 1); if (a.elite) f.elites++; }
          else if (a.kind === 'wolf') f.lost++;
          break;
        case 'coin': f.gold += b; break;
        case 'revive': f.revives++; break;
        case 'raise': f.raised++; break;
        case 'clear': f.gold += b; f.cleared = true; close(run); break;
        case 'over': if (!f.cleared) close(run); f.end = a.kind; break;
      }
    }

    // call once after every sim step
    function tick(run) {
      if (!f || run.phase === 'over' || run.tick === lastTick) return;
      lastTick = run.tick;
      const h = run.hero;
      if (h.hp < f.hpMin) f.hpMin = Math.max(0, Math.round(h.hp));
      let alive = 0;
      if (run.tick % SAMPLE === 0 || run.tick % 8 === 0) for (const e of run.ents) if (e.team === 1 && !e.dead) alive++;
      if (run.tick % SAMPLE === 0) samples.push([run.tick, r2(h.x), r2(h.y), Math.round(h.hp), alive, run.carried]);
      if (run.tick % 8) return;
      if (alive > f.peak) f.peak = alive;
      for (const e of run.ents) {
        if (e.dead) continue;
        if (!(isFinite(e.x) && isFinite(e.y) && isFinite(e.z) && isFinite(e.hp))) bug(run, 'not-a-number', `${e.kind}: x ${e.x} y ${e.y} z ${e.z} hp ${e.hp}`);
        else if (Math.abs(e.x) > ARENA.x + .5 || Math.abs(e.y) > ARENA.y + .5) bug(run, 'out-of-bounds', `${e.kind} at ${r2(e.x)}, ${r2(e.y)}`);
        if (e.hp > e.maxHp + .5) bug(run, 'over-max-health', `${e.kind} has ${r2(e.hp)} of ${e.maxHp}`);
      }
      if (!isFinite(run.carried) || run.carried < 0) bug(run, 'bad-gold', String(run.carried));
      if (run.ents.length > 70 || run.shots.length > 150 || run.zones.length > 150) bug(run, 'runaway-count', `${run.ents.length} creatures, ${run.shots.length} shots, ${run.zones.length} zones`);
      if (run.phase !== 'fight') return;
      if (alive && run.tick - lastBlow > STALE) bug(run, 'stuck-fight', `no monster hurt for ${STALE / 60}s: ${crowd(run)}`);
      if (run.tick - f.start > SLOW) bug(run, 'slow-floor', `still fighting after ${SLOW / 60}s: ${crowd(run)}`);
    }
    return { event, tick, floors, samples, bugs };
  }
  // Adds up one of the floors' tallies ('dealt', 'taken', 'healed' or 'kills') across floors.
  function sum(floors, field) {
    const out = {};
    for (const f of floors) for (const k in f[field]) add(out, k, f[field][k]);
    return out;
  }
  // The biggest entry of a tally and its share of the whole, e.g. ['sword', 0.54]. Null for an empty tally.
  function top(tally) {
    let best = null, total = 0;
    for (const k in tally) { total += tally[k]; if (best === null || tally[k] > tally[best]) best = k; }
    return best === null ? null : [best, tally[best] / total];
  }
  return { create, crowd, sum, top };
})();
