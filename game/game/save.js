'use strict';
// The save: what the player has earned and learned, kept in the browser between visits.
const Save = (() => {
  const KEY = 'floor-atlas.player.v1', VERSION = 2;
  // What each upgrade of the first shop cost: [first level, growth per level]. A save from before the
  // skill tree gets everything it spent there back as gold, to spend again in the tree.
  const OLD_SHOP = {
    blade: [10, 1.45], hide: [10, 1.45], haste: [30, 1.9], crit: [35, 1.9], cleave: [60, 2.6], leech: [120, 2.3], whirl: [30, 2.4],
    chain: [110, 2.4], blades: [260, 2.4], meteor: [450, 2.4], nova: [600, 2.4], wolf: [40, 4], magpie: [35, 2.3], wisp: [140, 2.4],
    fairy: [240, 2.4], whistle: [380, 2.5], dragon: [1200, 2.5], bandage: [25, 2.1], purse: [30, 2.5], feather: [250, 6],
  };
  const career = () => 'c' + Math.random().toString(36).slice(2, 8);
  // career names this save's sequence of runs in their recordings. bought lists what was bought since
  // the last run. wins counts the times the last floor was cleared. refund is gold handed back by a change of rules that the player has not been told of yet.
  const fresh = () => ({ v: VERSION, gold: 0, levels: {}, best: 1, runs: 0, start: 1, speed: 1, auto: 0, muted: false, career: career(), bought: [], refund: 0, wins: 0, studyIntro: 'waiting' });

  function refundOldShop(saved) {
    let refund = 0;
    for (const id in saved.levels) {
      const [first, growth] = OLD_SHOP[id];
      for (let n = 0; n < saved.levels[id]; n++) refund += Math.round(first * Math.pow(growth, n));
    }
    // a new career too: its runs are played under rules the old ones cannot be compared with
    Object.assign(saved, { gold: (saved.gold || 0) + refund, levels: {}, bought: [], start: 1, career: career(), refund });
  }
  function load() {
    const state = fresh();
    try {
      const saved = Vault.read(KEY,null);
      if (saved && !saved.v) refundOldShop(saved);
      Object.assign(state, saved, { v: VERSION });
      if (Object.values(state.levels).some(rank => rank > 0)) state.studyIntro = 'done';
      else if (saved && !saved.studyIntro && Recordings.all.some(rec => rec.career === state.career &&
        (rec.result?.kind === 'dead' || rec.decisions?.some(d => d.do === 'revive')))) state.studyIntro = 'ready';
    } catch (err) { /* storage unavailable or unreadable: play without it */ }
    return state;
  }
  function store(state) {
    Vault.write(KEY,state);
  }
  return { load, store, fresh };
})();
