'use strict';
// Owns the save, switches between camp and dungeon, and runs the frame loop that ties the sim, its
// recorder, the effects and the page together.
const Game = (() => {
  const STEP = 1 / 60, WATCH_SPEEDS = [1, 3, 8];
  // Auto-descend: the least health, in percent, the hero goes down with on his own (0 is off), and the ticks
  // he waits on a cleared floor first, so there is time to leave instead.
  const AUTO = [0, 75, 50, 25], AUTO_WAIT = 150;
  const PROUD_FLOOR = 10; // walking out from this deep is worth being pleased about
  let state = Save.load();
  const save = () => Save.store(state);

  let mode = 'camp', campEnts = [], wipe = null, t = 0, acc = 0, last = 0;
  // The run on screen: its build and, when it is a recording being watched, that recording and its cursor.
  // halted: a watched run left its recording, so the sim stands still.
  let runLevels = state.levels, campH = heroStats(state.levels), watching = null, halted = false, watchSpeed = 1, startedAt = 0;
  // fall: the hero is dying or dead, and the picture closes in on him (from: how long the sim gives the fall;
  // held: seconds since it ended). home: a run just ended, for the camp to greet when it comes into view.
  // ending: the last floor is cleared, and the run plays out its ending before the camp (t: seconds into it).
  let fall = null, home = null, ending = null;
  const ENDING = { skip: 2, second: 4.2, fade: 7, lasts: 9.5 }; // when it may be skipped, when the second title comes, when the light rises, when it is over
  const FALL_PACE = .45, FALL_HOLD = 1.5; // how slowly the fall plays, whatever the speed setting; how long the dark holds after it
  const levels = () => (mode === 'run' ? runLevels : state.levels);
  // What the drawing code is told about the hero: his stats, where his spirit blades are, and how many ranks he has.
  function view() {
    const run = mode === 'run' ? Sim.run : null, H = run ? run.H : campH;
    const clearAge=run?.phase==='cleared'?(run.tick-run.clearTick)/60:-1;
    const fallAge=run?.phase==='dying'?1.6-run.dieT:1.6;
    return { H, t: run ? run.t : t, clearAge, fallAge, bladeA: run ? run.bladeA : t * 2.2, bladeR: run ? run.bladeR : bladeReach(H, t), power: Object.values(levels()).reduce((a, b) => a + b, 0), crowned: state.wins > 0, cheer: !!ending, floor: run ? run.floor : 1 };
  }
  const speed = () => (watching ? WATCH_SPEEDS[watchSpeed] : state.speed);
  const shop = () => UI.shop(state, Recordings.all.length);
  const tools = () => UI.tools(speed(), state.muted, state.auto);
  const showTapes = () => UI.tapes(Recordings.all, Replay.rulesId(), Recordings.disk);
  // What the music follows: where the player is and how the fight is going.
  function scene() {
    if (mode !== 'run') return { place: 'camp' };
    const R = Sim.run, h = R.hero;
    return { place: 'run', floor: R.floor, boss: !!(R.plan && R.plan.boss), phase: R.phase, hp: h.hp / h.maxHp, fallen: R.phase === 'dying' || R.phase === 'reviveChoice' || !!(R.result && R.result.kind === 'dead'), won: !!ending };
  }
  const campLine = () => (state.refund ? `The shop is now a skill tree. What you had spent came back as gold: ◆ ${formatAmount(state.refund)} to spend again.`
    : state.runs ? 'Spend your loot, then go back down.' : 'Your hero fights on his own. You decide when to turn back.');

  /* ---------- camp ---------- */
  function buildCamp() {
    const c = Scenes.CAMP, H = campH = heroStats(state.levels);
    const mk = (kind, x, y, o = {}) => Object.assign({ kind, x, y, z: 0, face: 0, scale: 1, r: .4, anim: Math.random() * 10, swing: 0, flash: 0, freeze: 0, stun: 0, burn: 0, chill: 0, hp: 1, maxHp: 1, team: 0, moving: false, follower: kind !== 'hero' }, o);
    const hero = mk('hero', c.hero.x, c.hero.y, { face: 1.43 });
    campEnts = [hero, mk('campbud', c.hero.x-1.05, c.hero.y+1.7, { face:1.17 })];
    for (let n = 0; n < H.wolf; n++) campEnts.push(mk('wolf', c.fire.x + 1.5 + n * .5, c.fire.y + 1.6 - n * 1.3, { face: Math.PI + n * .5, scale: H.dire ? 1.35 : 1 }));
    const orbit = (kind, ox, oy, rad, speed, z, o) => campEnts.push(mk(kind, ox, oy, Object.assign({ ox, oy, rad, speed, z, phase: Math.random() * 6 }, o)));
    for (let n = 0; n < H.wisp; n++) orbit('wisp', c.fire.x, c.fire.y, 1.5, 1.1, 1.9, { phase: n * Math.PI });
    if (H.fairy) orbit('fairy', hero.x, hero.y, .9, -1.4, 2.2);
    if (H.magpie) orbit('magpie', 3.5, -4.7, .25, 1.5, 1.7);
    if (H.dragon) orbit('dragon', c.fire.x + 1, c.fire.y - 1, 3.2, .5, 3, { scale: H.wyrm ? 1.5 : 1 });
    for (let n = 0; n < (H.whistle ? H.legion ? 2 : 1 : 0); n++) campEnts.push(mk('bones', c.gate.x + 2.6 + n * 1.5, c.gate.y + 1.6 - n * 1.1, { face: .7 }));
  }
  function campUpdate(dt) {
    for (const e of campEnts) {
      e.anim += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.swing > 0) e.swing -= dt;
      if (e.spin > 0) e.spin -= dt;
      if (e.rad == null) continue;
      const a = t * e.speed + e.phase;
      e.x = e.ox + Math.cos(a) * e.rad; e.y = e.oy + Math.sin(a) * e.rad;
      e.face = a + Math.sign(e.speed) * Math.PI / 2;
    }
  }
  // Learning a skill shows it off at the fire, where it has something to show.
  const SHOWS = {
    spiral: (h, H) => { h.spin = .45; FX.handle('whirl', h, H.whirlReach); },
    flake: h => FX.handle('nova', h, 3.8),
    bolt: h => { let from = h; for (let n = 0; n < 3; n++) { const to = { x: h.x + Math.cos(n * 2.1 + .4) * 2.4, y: h.y + Math.sin(n * 2.1 + .4) * 2.4, z: 0 }; FX.handle('bolt', from, to); from = to; } },
    comet: h => FX.handle('boom', h.x + 2.8, h.y - 2.2, 2.1, 'meteor'),
    dash: h => FX.handle('lunged', h, h.x - 3.4, h.y + .6),
    feather: h => FX.handle('boom', h.x, h.y, 2.6, 'phoenix'),
    sun: h => FX.handle('lance', { x: h.x + 2.6, y: h.y - 1.8 }),
    hour: h => FX.handle('still', h),
    wind: h => FX.handle('dodge', h),
    thorn: h => FX.handle('guard', h),
  };
  const COMPANY = { wolf: 'wolf', moon: 'wolf', bird: 'magpie', skull: 'bones', fairy: 'fairy', flame: 'wisp', dragon: 'dragon' }; // icon → who at camp it concerns
  const studyPrice = u => state.studyIntro === 'ready' && u.id === 'edge' && !state.levels.edge
    ? 0 : costOf(u, state.levels[u.id] || 0);
  function buy(id) {
    const u = upgradeById[id], n = state.levels[id] || 0, cost = studyPrice(u);
    Sfx.wake();
    if (mode !== 'camp' || wipe || !unlocked(state.levels, u) || n >= u.max) return;
    if (cost > state.gold) return Sfx.play('deny');
    state.gold -= cost; state.levels[id] = n + 1;
    state.studyIntro = 'done';
    state.bought.push({ id, level: n + 1, cost });
    save();
    buildCamp();
    const hero = campEnts[0];
    hero.swing = .24;
    FX.handle('buy', hero);
    if (cost) FX.number(hero, '-' + cost, rgb(250, 206, 70), { life: 1 });
    if (SHOWS[u.icon]) SHOWS[u.icon](hero, campH);
    for (const e of campEnts) if (e.kind === COMPANY[u.icon]) FX.handle(u.icon === 'moon' ? 'howl' : 'buy', e);
    Sfx.play('buy');
    shop(); UI.bought(id);
    UI.banner(u.name, u.max > 1 ? `rank ${n + 1} of ${u.max}` : `${u.branch} skill learned`);
  }

  /* ---------- moving between places ---------- */
  function wipeTo(fn) { if (!wipe) wipe = { t: 0, out: true, fn }; }
  function toCamp() {
    wipeTo(() => {
      if (Recorder.active) Recorder.drop(); // a replay stopped before its end
      watching = null; Field.replayParty = null; Field.replayArmor = null; halted = false;
      Scenes.camp(); Effects.clear(); Effects.setCoinTarget(null);
      mode = 'camp'; fall = null; ending = null;
      buildCamp();
      UI.mode(true); shop(); tools();
      if (home) welcome(home); else UI.status(campLine());
      home = null;
    });
  }
  // Coming home: the camp says how the run went and counts what it brought into the purse.
  const HOME = { dead: 'You fell on floor ', fled: 'You fled floor ', left: 'Home from floor ', won: 'The dungeon is beaten' };
  function welcome({ result, before }) {
    const lost = result.carried - result.kept, hero = campEnts[0];
    UI.banner(result.kind === 'won' ? HOME.won : HOME[result.kind] + result.floor, `◆ ${formatAmount(result.kept)} brought home` + (lost ? ` · ◆ ${formatAmount(lost)} lost` : ''));
    UI.tally(before, state.gold);
    nativeFrame.home = result; // home in triumph: a moment to invite them to follow (kit/follow.js)
    if (result.kept) { FX.handle('buy', hero); FX.number(hero, '+' + result.kept, rgb(250, 206, 70), { life: 1.6 }); Sfx.play('coin'); }
    const afford = UPGRADES.filter(u => unlocked(state.levels, u) && (state.levels[u.id] || 0) < u.max && studyPrice(u) <= state.gold).length;
    UI.status(result.kind === 'won' ? `You wear its crown now. ${state.wins > 1 ? 'That is ' + state.wins + ' times you have beaten it.' : 'It took you ' + state.runs + ' runs.'} The dungeon is still there whenever you want it.`
      : afford ? `You can afford ${afford === 1 ? 'a new skill' : afford + ' new skills'}.` : campLine());
  }
  // Starts a run: the player's own, or, given a recording, that run played again.
  function beginRun(rec) {
    Sfx.wake();
    if (mode !== 'camp') return;
    wipeTo(() => {
      const start = rec ? rec.start : state.start, seed = rec ? rec.seed : Math.random() * 4294967296 >>> 0;
      Field.replayParty = rec ? (rec.party || Field.party) : null;
      Field.replayArmor = rec ? (rec.armor || 'fire') : null;
      watching = rec ? { rec, next: Replay.cursor(rec, 'exact') } : null;
      halted = false;
      runLevels = Object.assign({}, rec ? rec.levels : state.levels);
      mode = 'run'; acc = 0; fall = null; ending = null; startedAt = performance.now();
      Effects.clear();
      UI.mode(false, !!rec); tools();
      if (rec) Recorder.begin({ career: rec.career, run: rec.run, seed, levels: runLevels, start });
      else {
        state.runs++; state.refund = 0;
        Recorder.begin({ party:Field.party, armor:Field.armor, career: state.career, run: state.runs, at: new Date().toISOString(), seed, levels: runLevels, start, best: state.best, bank: state.gold, bought: state.bought });
        state.bought = [];
      }
      Sim.start(runLevels, start, seed, !rec || rec.rules !== Replay.rulesId(4));
      Scenes.dungeon(Sim.run.floor);
      Effects.setCoinTarget(Sim.run.hero, () => Sfx.play('coin'));
      UI.status(rec ? `Replaying run ${rec.run}. Its choices are made for you.` : 'Clear the floor, then choose: bank the loot, or risk it one floor deeper.');
    });
  }
  const watch = rec => { if (Replay.compatible(rec)) beginRun(rec); };

  function onSim(type, ...a) {
    ArmorMotion.event(type,a[0],Sim.run.t);
    Recorder.event(Sim.run, type, ...a);
    FX.handle(type, ...a);
    if (type === 'floor') {
      const [floor, plan] = a;
      if (!watching) state.best = Math.max(state.best, floor);
      const fresh = plan.fresh ? `New: ${plan.fresh.name}, ${plan.fresh.tip}` : '';
      if (plan.boss) { UI.banner(plan.boss.name, floor >= LAST_FLOOR ? `Floor ${floor} · the last floor` : `Floor ${floor} · ${biomeOf(floor).name}`); Sfx.play('boss'); }
      else if (BIOME_FROM.includes(floor) && floor > 1) UI.banner(biomeOf(floor).name, `Floor ${floor}` + (fresh ? ' · ' + fresh : '')); // a new place
      else UI.banner('Floor ' + floor, fresh || biomeOf(floor).name);
    } else if (type === 'clear' && !watching && a[0] < LAST_FLOOR) {
      UI.choice(Sim.run, Recorder.floor);
      const R = Sim.run, hp = R.hero.hp / R.hero.maxHp * 100;
      UI.status(`Floor bonus ◆ ${formatAmount(a[1])}. ` + (!state.auto ? 'Space to descend, Esc to leave.' : hp >= state.auto ? 'Descending on his own. Esc to leave.' : `Under ${state.auto}% health, so the choice is yours: Space to descend, Esc to leave.`));
    } else if (type === 'transition') {
      Sfx.play('descend');
      wipeTo(() => { Sim.nextFloor(); Scenes.dungeon(Sim.run.floor); Effects.clear(); if (!watching) UI.status(''); });
    } else if (type === 'dead') {
      fall = { from: Sim.run.dieT, held: 0 };
      if (!watching && state.studyIntro === 'waiting') {
        state.studyIntro = 'ready';
        save();
      }
    } else if (type === 'revive') fall = null;
    else if (type === 'over') finishRun(a[0]);
  }
  function finishRun(result) {
    const rec = Recorder.finish(result, { wall: Math.round((performance.now() - startedAt) / 1000), speed: speed() });
    if (watching) return UI.replayDone(watching.rec, Replay.difference(watching.rec, rec));
    state.gold += result.kept;
    if (result.kind === 'won') state.wins = (state.wins || 0) + 1;
    state.start = Math.min(state.start, Math.floor((state.best - 1) / 5) * 5 + 1);
    save();
    Recordings.add(rec);
    home = { result, before: state.gold - result.kept };
    if (result.kind === 'won') { ending = { t: 0, said: 0 }; UI.status(''); UI.banner(KEEPER.name + ' falls', `Floor ${LAST_FLOOR} is cleared`); }
    else if (result.kind !== 'dead') toCamp(); // a fall goes home once the dark has closed over it (advance)
  }

  /* ---------- the player's choices ---------- */
  // Each is recorded before the sim acts on it, so a replay can make it on the same tick.
  function choose(what) {
    if (mode !== 'run' || wipe || watching || !Recorder.active) return;
    const R = Sim.run;
    if (what === 'leave' && R.phase === 'fight') what = 'flee';
    Recorder.decision(R, what);
    if (!Replay.act(what)) Recorder.retract();
  }
  const descend = () => { Sfx.wake(); choose('descend'); };
  const leave = () => choose('leave');
  // Auto-descend makes the player's own choice for them, through choose(), so it is recorded like any other.
  function autoDescend(R) {
    if (!state.auto || R.phase !== 'cleared' || R.floor >= LAST_FLOOR || R.tick - R.clearTick < AUTO_WAIT) return;
    if (R.hero.hp / R.hero.maxHp * 100 >= state.auto) choose('descend');
  }
  function flag() {
    const m = mode === 'run' && !watching && Recorder.mark(Sim.run);
    if (!m) return;
    Sfx.play('block');
    UI.status(`⚑ Flagged floor ${m.floor} at ${UI.clock(m.tick)}.`);
  }
  // Makes a watched recording's next choice when its tick comes. If the sim refuses, the replay has left its recording.
  function follow(R) {
    const what = watching.next(R);
    if (!what || Replay.act(what) || R.phase === 'over') return;
    halted = true;
    UI.replayDone(watching.rec, Replay.difference(watching.rec, Recorder.finish(null)));
  }

  /* ---------- frame ---------- */
  function advance(dt) {
    t += dt;
    if (wipe) {
      wipe.t += dt / .28;
      if (wipe.t >= 1 && wipe.out) { wipe.fn(); wipe.out = false; wipe.t = 0; }
      else if (wipe.t >= 1) wipe = null;
    } else if (mode === 'run') {
      const R = Sim.run, live = () => !wipe && !halted && R.phase !== 'over';
      if (fall && R.phase === 'over' && !watching && (fall.held += dt) > FALL_HOLD) toCamp();
      if (ending) celebrate(R, dt);
      if (!live()) FX.update(dt, R.ents, R, view());
      else if (!Effects.takeHitstop(dt)) {
        const rate = speed();
        acc += dt * (R.phase === 'dying' ? FALL_PACE : rate);
        for (let n = 0; acc >= STEP && n < 6 + rate * 3 && live(); n++) {
          if (R.phase === 'reviveChoice' && !watching) { acc = 0; break; }
          if (watching) follow(R); else autoDescend(R);
          if (!live()) break;
          Sim.step(STEP); Recorder.tick(R); FX.update(STEP, R.ents, R, view());
          acc -= STEP;
        }
        if (acc > STEP * 4) acc = 0;
      }
      UI.hud(R, R.H.keep);
    } else {
      campUpdate(dt);
      FX.update(dt, campEnts, null, view());
    }
    Music.follow(scene());
    render();
  }
  // The ending: the hero stands with his sword up while the room goes off round him, then the light takes it all.
  function celebrate(R, dt) {
    const e = ending, h = R.hero, before = e.t;
    e.t += dt;
    const every = (gap, fn) => { for (let n = Math.ceil(before / gap); n * gap < e.t; n++) fn(n); };
    every(.11, () => FX.firework((Math.random() * 2 - 1) * ARENA.x * .9, (Math.random() * 2 - 1) * ARENA.y * .9));
    every(.7, n => { FX.handle('buy', h); if (n % 2) FX.handle('whirl', h, 3 + n % 5); Sfx.play(n % 3 ? 'coin' : 'clear'); });
    every(1.9, () => FX.handle('lance', { x: h.x + (Math.random() * 2 - 1) * 5, y: h.y + (Math.random() * 2 - 1) * 4 }));
    if (!e.said && e.t > ENDING.second) { e.said = 1; UI.banner('The dungeon is beaten', `${state.runs} runs · ◆ ${formatAmount(R.result.kept)} carried out`); Sfx.play('bossdead'); }
    if (e.t > ENDING.fade) Effects.whiteout((e.t - ENDING.fade) / (ENDING.lasts - ENDING.fade));
    if (e.t > ENDING.lasts) toCamp();
  }
  function render() {
    const run = mode === 'run' ? Sim.run : null, ents = run ? run.ents : campEnts, v = view(), wt = STILL ? 0 : Math.floor(t * 8) / 8;
    pix.set(bakedPix); zb.set(bakedZ);
    FX.drawFloor(run, ents, t);
    const open = run && (run.phase === 'cleared' || run.phase === 'descending');
    if (open) floorCircle(STAIRS.x, STAIRS.y, 1.9, (i, ix, iy, nn) => { if (bayerAt(ix, iy) < .55 + .3 * Math.sin(t * 5) - nn * .4) mixPixel(i, [255, 220, 110], .45); });
    drawTufts(wt);
    for (const e of ents) if (!e.dead || e.kind === 'hero') Creatures.draw(e, v);
    drawLeaves(wt);
    FX.drawWorld(run, t);
    flushShadows();
    applyShadows(bakedZ);
    shadeEdges();
    FX.drawOverlay(run, ents, t);
    if (run && run.phase === 'cleared') { const p = project(STAIRS.x, STAIRS.y, .8); drawArrow(p.sx, p.sy, t); }
    if (run && fall) { // the picture closes to a ring of light on the fallen hero, drains of colour, then goes dark
      const done = run.phase === 'dying' ? 1 - run.dieT / fall.from : 1, shut = clamp((fall.held - .5) / .8, 0, 1);
      const p = project(run.hero.x, run.hero.y, .5);
      iris(p.sx, p.sy, lerp(240, 30, ease(done)) * (1 - ease(shut)), done * .75);
    }
    if (wipe) {
      const cover = wipe.out ? wipe.t : 1 - wipe.t;
      for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) if (bayerAt(ix >> 1, iy >> 1) < cover) pix[iy * W + ix] = PAPER;
    }
    const [dx, dy] = Effects.shakeOffset();
    nativeFrame.shift = [dx, dy];
  }
  function boot() {
    Sim.on(onSim);
    Sfx.setMuted(state.muted);
    UI.init({
      buy, descend, leave, flag, watch, revive: () => choose('revive'), endRun: () => choose('endRun'),
      point: () => Sfx.play('point'), enter: () => beginRun(null), back: toCamp,
      start: f => { state.start = f; save(); shop(); },
      speed: () => { if (watching) watchSpeed = (watchSpeed + 1) % WATCH_SPEEDS.length; else { state.speed = state.speed % 3 + 1; save(); } tools(); },
      auto: () => { state.auto = AUTO[(AUTO.indexOf(state.auto) + 1) % AUTO.length]; save(); tools(); },
      mute: () => { Sfx.wake(); state.muted = !state.muted; Sfx.setMuted(state.muted); save(); tools(); },
      reset: () => { state = Save.fresh(); save(); buildCamp(); shop(); tools(); UI.status(campLine()); },
      tapes: showTapes,
      tapesGet: () => Recordings.download(),
      tapesClear: () => { Recordings.clear(); showTapes(); shop(); },
    });
    save();
    Scenes.camp();
    buildCamp();
    UI.mode(true); shop(); tools();
  }
  boot();
  return {
    get levels() { return levels(); }, get state() { return state; }, get mode() { return mode; }, get changingRoom() { return !!wipe; }, get watching() { return !!watching; },
    advance, buy, studyPrice, descend, leave, flag, watch, point: () => Sfx.play('point'), toCamp, enter: () => beginRun(null),
  };
})();
