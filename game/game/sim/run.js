'use strict';
// One dungeon run from the first floor to its end: the clock that moves everyone, and the player's
// three choices. The rules themselves live beside this file: world.js (what every creature shares),
// monsters.js, hero.js and companions.js.
const Sim = (() => {
  // Bump VERSION whenever a rule in game/sim/ changes, so recordings made under the old rules are recognised.
  const VERSION = 4;
  const { emit, dist, moveTo, heal } = World;

  function start(levels, startFloor = 1, seed = Math.random() * 4294967296 >>> 0) {
    const H = heroStats(levels);
    const R = World.begin({
      H, seed, rng: makeRng(seed), tick: 0, floorTick: 0, clearTick: 0, floor: startFloor, t: 0, carried: 0, kills: 0, phase: 'fight',
      ents: [], shots: [], zones: [], queue: [], revives: H.revives, cd: { whirl: 2, meteor: 3, nova: 0, lunge: 1.2, dragon: 2.5, lance: 4, still: 6 },
      surge: 0, surgeEnd: 0, stars: 0, winded: false, // Bloodlust's kills and when they lapse, meteors called, Second Wind spent
      bladeA: 0, bladeR: 1.7, howlAt: 0, frenzyEnd: 0, side: -1, plan: null, wave: 0, waveT: 0, result: null,
    });
    R.hero = Hero.enter();
    Companions.gather();
    Monsters.beginFloor();
    return R;
  }
  function finish(kind) {
    const R = World.run, keep = kind === 'dead' ? R.H.keep : kind === 'fled' ? FLEE_KEEP : 1; // 'left' and 'won' keep it all
    R.result = { kind, floor: R.floor, carried: R.carried, kept: Math.floor(R.carried * keep), kills: R.kills, ticks: R.tick };
    R.phase = 'over';
    emit('over', R.result);
  }
  function step(dt) {
    const R = World.run;
    if (!R || R.phase === 'over' || R.phase === 'transition') return;
    R.t += dt; R.tick++;
    if (R.phase === 'dying') { if ((R.dieT -= dt) <= 0) finish('dead'); return; }
    if (R.phase === 'fight') Monsters.arrive(dt);
    const h = R.hero;
    for (const e of [...R.ents]) {
      if (e.dead) continue;
      World.tick(e, dt);
      if (e.dead || R.phase === 'dying') continue;
      if (e.falling || e.freeze > 0 || e.stun > 0) { e.moving = false; continue; }
      if (e === h) {
        if (R.phase !== 'descending') Hero.think(h, dt);
        else if (dist(h, STAIRS) > .35) moveTo(h, STAIRS.x, STAIRS.y, dt, 6);
        else { R.phase = 'transition'; emit('transition'); return; }
      } else if (e.team === 1) Monsters.think(e, dt);
      else Companions.think(e, dt);
    }
    World.stepShots(dt);
    World.stepZones(dt);
    World.separate();
    R.ents = R.ents.filter(e => !e.dead || e === h);
    if (R.phase === 'fight' && R.wave >= R.plan.waves.length && !R.queue.length && !World.monsters().length) {
      const bonus = Math.round(floorBonus(R.floor) * R.H.bonus);
      R.phase = 'cleared'; R.clearTick = R.tick; R.carried += bonus; R.shots = []; R.zones = [];
      for (const e of R.ents) { e.burn = 0; e.chill = 0; }
      emit('clear', R.floor, bonus);
      if (R.floor >= LAST_FLOOR) finish('won'); // there is nowhere further down
    }
  }

  /* ---------- the player's three choices ---------- */
  // Each returns whether the choice was open at this moment.
  function descend() {
    const R = World.run;
    if (!R || R.phase !== 'cleared') return false;
    R.phase = 'descending';
    return true;
  }
  function leave() {
    const R = World.run;
    if (!R || (R.phase !== 'cleared' && R.phase !== 'fight')) return false;
    finish(R.phase === 'cleared' ? 'left' : 'fled');
    return true;
  }
  function nextFloor() {
    const R = World.run;
    R.floor++;
    Hero.arriveAt(0, 0);
    if (R.H.bandage) heal(R.hero, R.hero.maxHp * R.H.bandage, 'bandage');
    Companions.regroup();
    R.phase = 'fight';
    Monsters.beginFloor();
  }
  return { start, step, descend, leave, nextFloor, version: VERSION, on: World.on, get run() { return World.run; } };
})();
