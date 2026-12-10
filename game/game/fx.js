'use strict';
// What this game's events and state look like: which sparks, rings and numbers each sim event sets off,
// what follows the run every frame, and the game's own layers of the picture (telegraphs, burning
// ground, auras, health bars). The effects themselves are kept and drawn by the kit (kit/effects.js).
// It listens to the sim's events and reads the run's state; it never writes to either.
const FX = (() => {
  const { PAL, between: R_, paint: u, spark, burst, ring, pulse, kick, bolts, arcs, coins } = Effects;
  let look = { H: heroStats({}), power: 0 }; // the hero as the frame loop last described him: see Game's view()
  // How wild the dungeon has become: 0 down to floor 15, 1 on the last floors. The deeper the run, the more of
  // everything there is: sparks from every blow, light on every death, the room itself alive.
  let heat = 0;
  const heatOf = run => (run ? clamp((run.floor - 15) / 70, 0, 1) : 0);
  const RAINBOW = ['fire', 'frost', 'gold', 'dark', 'heal', 'bolt', 'phoenix'];
  // a number over a creature's head
  const number = (e, text, color, o = {}) => Effects.number(e.x, e.y, e.z + (o.z || Creatures.heightOf(e)), text, color, o);
  const tint = e => (e.def ? e.def.color : [200, 200, 210]);

  /* ---------- what each sim event looks like ---------- */
  const NUM = { sword: rgb(255, 255, 255), art: rgb(255, 176, 70), bolt: rgb(140, 230, 255), pet: rgb(190, 240, 150), blade: rgb(160, 240, 255), frost: rgb(170, 214, 255) };
  const on = {
    hit(e, amount, o) {
      if (o.dot) { if (Math.random() < .5) number(e, shortAmount(amount), rgb(255, 150, 60), { life: .5 }); return; }
      const foe = e.team === 1;
      number(e, shortAmount(amount) + (o.crit ? '!' : ''), foe ? (o.crit ? SIGNAL : NUM[o.src] || NUM.sword) : rgb(240, 80, 70), { scale: o.crit || e === Sim.run.hero && amount > e.maxHp * .2 ? 2 : 1 });
      burst(e.x, e.y, e.z + .7, o.crit ? 12 : 4, foe ? [[255, 255, 255], tint(e), tint(e)] : 'fire', { spd: o.crit ? 6 : 3.5, life: .4 });
      if (o.crit) { kick(2.2, .045); Sfx.play('crit'); } else Sfx.play(foe ? 'hit' : 'hurt');
      if (!foe && e === Sim.run.hero) kick(1.6);
    },
    die(e) {
      const c = e.team === 1 ? tint(e) : [200, 220, 230], big = e.scale > 1.4;
      burst(e.x, e.y, e.z + .5, big ? 30 : 16, [[255, 255, 255], c, c.map(v => v * .6)], { spd: big ? 7 : 5, size: 2, life: .8 });
      ring(e.x, e.y, e.r * 2.4, 'dust', .3);
      if (e.team === 1 && heat > .15) { // deep down, every death is a flare
        pulse(e.x, e.y, .8, c, 26 + heat * 40, .3);
        if (Math.random() < heat) bolts.push({ a: [e.x, e.y, 0], b: [e.x, e.y, 5 + heat * 6], t: 0, max: .28, pal: [[255, 255, 255], c, c], jag: 0 });
        if (heat > .5) ring(e.x, e.y, e.r * 4, RAINBOW[Math.random() * RAINBOW.length | 0], .4, .14);
        streak(e);
      }
      Sfx.play('die');
    },
    bossdead(e) {
      for (let k = 0; k < 5; k++) ring(e.x, e.y, 3 + k * 1.6, 'gold', .5 + k * .12, .25);
      burst(e.x, e.y, 1, 120, [[255, 255, 255], [255, 220, 90], tint(e)], { spd: 11, size: 2, life: 1.4 });
      pulse(e.x, e.y, 1, [255, 230, 150], 120, .6);
      Effects.flash = .5; kick(7, .12); Sfx.play('bossdead');
    },
    coin(e, g, lucky) {
      number(e, '+' + shortAmount(g), rgb(250, 206, 70), { z: .6, life: lucky ? 1.6 : 1, scale: lucky ? 2 : 1 });
      const n = Math.min(8, 1 + Math.ceil(Math.log2(g + 1) / 2)) + (e.def.boss ? 16 : 0) + (lucky ? 40 : 0);
      if (lucky) { for (let k = 0; k < 3; k++) ring(e.x, e.y, 1.5 + k * 1.2, 'gold', .4 + k * .1, .2); burst(e.x, e.y, 1, 50, 'gold', { spd: 8, up: 9, life: 1 }); pulse(e.x, e.y, 1, [255, 220, 120], 80, .4); kick(3); Sfx.play('clear'); }
      for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, s = R_(1, 3.4); coins.push({ x: e.x, y: e.y, z: .5, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: R_(5, 8), t: 0, wait: R_(.45, .8) }); }
    },
    land(e) { burst(e.x, e.y, .1, e.scale > 1.4 ? 22 : 7, 'dust', { spd: 3.5, up: 1.5, life: .45 }); ring(e.x, e.y, e.r * 2.2, 'dust', .25); if (e.scale > 1.4) { kick(4, .05); Sfx.play('boom'); } },
    pop(e) { burst(e.x, e.y, e.z + .4, 10, 'dust', { spd: 3, life: .4 }); },
    // the sweep is as wide as the swing really cuts, and takes its colour from the sword
    swing(h) {
      const H = look.H, lv = H.edge, wide = H.cleaveArc > 3;
      arcs.push({ x: h.x, y: h.y, face: h.face, r: H.cleave ? H.cleaveReach - .1 : 1.5, span: !H.cleave ? .9 : wide ? 3.15 : H.cleaveArc + .1, t: 0, max: wide ? .22 : .16, pal: lv >= 10 ? 'dark' : lv >= 6 ? 'frost' : lv >= 3 ? 'gold' : 'dust', full: wide });
      Sfx.play('swing');
    },
    whirl(h, reach) {
      arcs.push({ x: h.x, y: h.y, face: 0, r: reach, span: 3.15, t: 0, max: .34, pal: 'gold', full: true });
      if (reach > 3) arcs.push({ x: h.x, y: h.y, face: 2, r: reach * .62, span: 3.15, t: 0, max: .28, pal: 'steel', full: true });
      ring(h.x, h.y, reach + .3, 'gold', .35, .22);
      burst(h.x, h.y, .8, Math.round(reach * 10), 'gold', { spd: reach * 3, up: 2, life: .45 });
      kick(reach); Sfx.play('whirl');
    },
    // the room drawn in to him: a line of light from where each monster stood
    vortex(h, from) {
      for (const [x, y] of from) bolts.push({ a: [x, y, .6], b: [h.x, h.y, .8], t: 0, max: .22, pal: 'howl', jag: 2 });
      ring(h.x, h.y, 7, 'howl', .3, .12); ring(h.x, h.y, 4, 'howl', .22, .12);
      pulse(h.x, h.y, 1, [196, 212, 255], 80, .3);
    },
    // a shaft of light out of the dark overhead
    lance(e) {
      for (const dx of [-.12, 0, .12]) bolts.push({ a: [e.x + dx, e.y - dx, 16], b: [e.x + dx, e.y - dx, 0], t: 0, max: .38, pal: 'gold', jag: 0 });
      ring(e.x, e.y, 2, 'gold', .4, .3);
      pulse(e.x, e.y, 1, [255, 236, 150], 110, .4);
      Effects.flash = Math.max(Effects.flash, .25); kick(4, .04); Sfx.play('zap');
    },
    // time stops: the whole room goes pale and the frost runs out to the walls
    still(h) {
      for (let k = 0; k < 4; k++) ring(h.x, h.y, 3 + k * 3.2, 'frost', .5 + k * .12, .16);
      pulse(h.x, h.y, 1, [170, 214, 255], 200, .7);
      Effects.hush = 1; kick(2.5, .08); Sfx.play('freeze');
    },
    wind(h) { for (let k = 0; k < 3; k++) ring(h.x, h.y, 1.4 + k, 'heal', .4 + k * .1, .2); burst(h.x, h.y, 1, 40, 'heal', { spd: 5, up: 6, g: -2, life: .9 }); pulse(h.x, h.y, 1, [130, 236, 140], 70, .4); Sfx.play('heal'); },
    echo(h) { const H = look.H; arcs.push({ x: h.x, y: h.y, face: h.face + 3.14, r: (H.cleave ? H.cleaveReach : 1.5) + .3, span: 3.15, t: 0, max: .2, pal: 'howl', full: true }); },
    dodge(e) { burst(e.x, e.y, e.z + .8, 6, 'howl', { spd: 3, life: .3 }); number(e, 'x', rgb(196, 212, 255), { life: .4 }); Sfx.play('block'); },
    guard(e) { ring(e.x, e.y, e.r * 2.6, 'frost', .3, .2); pulse(e.x, e.y, e.z + 1, [140, 190, 255], 30, .3); },
    enrage(e) { for (let k = 0; k < 5; k++) ring(e.x, e.y, 2 + k * 2, 'phoenix', .5 + k * .1, .22); burst(e.x, e.y, 1, 90, 'dark', { spd: 10, size: 2, life: 1 }); Effects.flash = .4; kick(6, .12); Sfx.play('roar'); },
    // a beam fired down the line that was drawn for it
    ray(z) {
      const c = z.color || [255, 120, 120], end = [z.x + z.dx * z.len, z.y + z.dy * z.len, .9];
      for (const lift of [0, .12]) bolts.push({ a: [z.x, z.y, .9 + lift], b: [end[0], end[1], .9 + lift], t: 0, max: .3, pal: [[255, 255, 255], c, c], jag: 0 });
      for (let k = 0; k < 14; k++) { const f = Math.random(); spark(z.x + z.dx * z.len * f, z.y + z.dy * z.len * f, .9, R_(-1.5, 1.5), R_(-1.5, 1.5), R_(0, 3), R_(.2, .5), [u([255, 255, 255]), u(c), u(c)], { g: 2 }); }
      kick(2); Sfx.play('zap');
    },
    lunge(h) { burst(h.x, h.y, .15, 10, 'dust', { spd: 4, up: 2, life: .4 }); Sfx.play('lunge'); },
    // where he ended up: a line of light back along the way he came
    lunged(h, x0, y0) {
      bolts.push({ a: [x0, y0, 1], b: [h.x, h.y, 1], t: 0, max: .24, pal: 'steel', jag: 0 });
      const n = Math.ceil(Math.hypot(h.x - x0, h.y - y0) * 3), colors = PAL.steel.map(u);
      for (let k = 0; k < n; k++) spark(lerp(x0, h.x, k / n), lerp(y0, h.y, k / n), R_(.5, 1.3), R_(-1, 1), R_(-1, 1), R_(0, 1.5), R_(.2, .4), colors, { g: 0 });
      ring(h.x, h.y, 1.3, 'dust', .25);
      kick(1.6);
    },
    pounce(e) { burst(e.x, e.y, .1, 8, 'dust', { spd: 3.5, up: 2, life: .4 }); Sfx.play('pounce'); },
    pounced(e) { ring(e.x, e.y, 1.3 * e.scale, 'dust', .28, .2); burst(e.x, e.y, .1, 12, 'dust', { spd: 4, up: 2.5, life: .4 }); kick(e.scale > 1.2 ? 2.4 : 1.2); },
    howl(w) {
      ring(w.x, w.y, 2.8, 'howl', .6, .14); ring(w.x, w.y, 1.7, 'howl', .45, .12);
      for (let k = 0; k < 14; k++) spark(w.x + R_(-.3, .3), w.y + R_(-.3, .3), .9, R_(-.6, .6), R_(-.6, .6), R_(3, 7), R_(.3, .6), PAL.howl.map(u), { g: 0 });
      pulse(w.x, w.y, 1, [196, 212, 255], 52, .4);
      Sfx.play('howl');
    },
    strafe(e) { pulse(e.x, e.y, e.z, [255, 170, 70], 60, .3); Sfx.play('roar'); },
    dive(e) { burst(e.x, e.y, e.z, 4, [[255, 255, 255], tint(e), tint(e)], { spd: 2, life: .25 }); },
    bolt(a, b) {
      bolts.push({ a: [a.x, a.y, a.z + 1], b: [b.x, b.y, b.z + .8], t: 0, max: .2, pal: 'bolt', jag: 5 });
      burst(b.x, b.y, b.z + .8, 6, 'bolt', { spd: 5, life: .3 });
      pulse(b.x, b.y, 1, [140, 210, 255], 34, .18);
      Sfx.play('zap');
    },
    beam(a, b, color) {
      bolts.push({ a: [a.x, a.y, a.z + 1.2 * (a.scale || 1)], b: [b.x, b.y, b.z + .9], t: 0, max: .3, pal: [[255, 255, 255], color, color], jag: 0 });
      burst(b.x, b.y, b.z + .9, 8, [[255, 255, 255], color, color], { spd: 2.5, g: -3, life: .6 });
    },
    boom(x, y, r, kind) {
      const pal = PAL[kind] ? kind : 'fire';
      ring(x, y, r, pal, .38, .26);
      burst(x, y, .5, Math.round(14 + r * 12), pal, { spd: 3 + r * 2.4, size: 2, life: .7 });
      pulse(x, y, .8, PAL[pal][1], 24 + r * 18, .3);
      kick(kind === 'meteor' ? 4.5 : kind === 'phoenix' ? 7 : 1.5 + r * .7, kind === 'meteor' ? .05 : 0);
      if (kind === 'meteor') burst(x, y, .3, 14, [[90, 70, 70], [130, 100, 90], [60, 50, 56]], { spd: 7, size: 2, life: 1 });
      Sfx.play(kind === 'frost' ? 'freeze' : 'boom');
    },
    slam(x, y, r) { ring(x, y, r, 'dust', .35, .24); burst(x, y, .1, 16 + r * 6, 'dust', { spd: 3 + r * 1.6, up: 3, life: .5 }); kick(2 + r * .8, .03); Sfx.play('boom'); },
    nova(h, r) {
      ring(h.x, h.y, r, 'frost', .45, .3); ring(h.x, h.y, r * .6, 'frost', .35, .2);
      burst(h.x, h.y, .6, 46, 'frost', { spd: 9, up: 2.5, g: 2, life: .7 });
      pulse(h.x, h.y, 1, [150, 210, 255], 90, .35); kick(2); Sfx.play('freeze');
    },
    heal(e, amount) {
      if (amount >= e.maxHp * .03 || e.team === 1) number(e, '+' + amount, rgb(130, 236, 140), { life: .7 });
      burst(e.x, e.y, e.z + .6, 5, 'heal', { spd: 1.6, up: 3, g: -2, life: .7 });
      if (e.team === 0) Sfx.play('heal');
    },
    blink(x, y) { for (let k = 0; k < 16; k++) spark(x + R_(-.3, .3), y + R_(-.3, .3), R_(0, 2), 0, 0, R_(2, 7), R_(.25, .5), PAL.dark.map(u), { g: 0 }); pulse(x, y, 1, [200, 110, 255], 40, .25); Sfx.play('blink'); },
    block(e) { ring(e.x, e.y, e.r * 2, 'frost', .22, .2); burst(e.x, e.y, e.z + .8, 6, 'frost', { spd: 4, life: .3 }); number(e, '0', rgb(140, 190, 255), { life: .4 }); Sfx.play('block'); },
    phase(e) { burst(e.x, e.y, e.z + .8, 8, [[255, 255, 255], [200, 210, 240], [150, 160, 200]], { spd: 2, g: -2, life: .5 }); },
    raise(s) { ring(s.x, s.y, 1.3, 'bone', .5, .22); for (let k = 0; k < 24; k++) spark(s.x + R_(-.5, .5), s.y + R_(-.5, .5), 0, 0, 0, R_(3, 8), R_(.4, .8), PAL.bone.map(u), { g: 0 }); pulse(s.x, s.y, 1, [120, 240, 200], 44, .4); Sfx.play('raise'); },
    revive(h) {
      for (let k = 0; k < 4; k++) ring(h.x, h.y, 2 + k * 1.6, 'phoenix', .5 + k * .1, .3);
      burst(h.x, h.y, 1, 110, 'phoenix', { spd: 12, size: 2, g: 2, life: 1.2 });
      Effects.flash = .6; kick(7, .15); Sfx.play('revive');
    },
    dead(h) { burst(h.x, h.y, 1, 40, [[255, 255, 255], [240, 80, 70], [120, 40, 50]], { spd: 6, size: 2, life: 1.1 }); kick(6, .2); Sfx.play('dead'); },
    // fire poured straight down from a dragon on its run, carried along a little by its speed
    breath(e) {
      const colors = PAL.fire.map(u), fx = Math.cos(e.face), fy = Math.sin(e.face);
      for (let k = 0; k < 12; k++) spark(e.x + fx * .8 + R_(-.3, .3), e.y + fy * .8 + R_(-.3, .3), e.z + .2, fx * R_(1, 5) + R_(-2.5, 2.5), fy * R_(1, 5) + R_(-2.5, 2.5), R_(-9, -4), R_(.25, .5), colors, { g: 4, size: 2 });
      pulse(e.x, e.y, .4, [255, 150, 50], 46 * e.scale, .22);
      Sfx.play('breath');
    },
    shoot(e) { if (e.team === 0) Sfx.play('shoot'); },
    shothit(s) { burst(s.x, s.y, s.z, 7, [[255, 255, 255], s.color, s.color], { spd: 4, life: .35 }); },
    fuse() { Sfx.play('fuse'); },
    dash(e) { burst(e.x, e.y, .2, 12, 'dust', { spd: 4, up: 2, life: .5 }); Sfx.play('whirl'); },
    clear() {
      const h = Sim.run.hero;
      burst(h.x, h.y, 1.5, 40, 'gold', { spd: 6, up: 8, life: 1.1 }); ring(h.x, h.y, 2.5, 'gold', .5);
      for (let k = 0; k < Math.round(heat * 10); k++) firework(R_(-ARENA.x, ARENA.x) * .8, R_(-ARENA.y, ARENA.y) * .8);
      Sfx.play('clear');
    },
    bossmove(e, move) { if (move === 'summon') { ring(e.x, e.y, 2.6, 'dark', .4); Sfx.play('raise'); } },
    buy(e) { ring(e.x, e.y, 2, 'gold', .45, .22); burst(e.x, e.y, 1, 34, 'gold', { spd: 6, up: 7, life: .9 }); pulse(e.x, e.y, 1, [255, 220, 120], 60, .35); },
  };
  const handle = (type, ...args) => { if (on[type]) on[type](...args); };
  // a burst high over the floor, in one of every colour the game has
  function firework(x, y, z = R_(3, 6)) {
    const pal = RAINBOW[Math.random() * RAINBOW.length | 0];
    burst(x, y, z, 26, pal, { spd: 5, up: 2, g: 3, life: 1.1, size: 2 });
    pulse(x, y, z, PAL[pal][1], 46, .45);
  }
  // Kills that come on each other's heels are counted, and every tenth is called out over the hero.
  let run10 = 0, lastKill = 0, clock = 0;
  function streak(e) {
    run10 = clock - lastKill < 1.5 ? run10 + 1 : 1; lastKill = clock;
    if (run10 % 10) return;
    const h = Sim.run.hero;
    number(h, 'x' + run10, rgb(255, 236, 150), { scale: 2, life: 1.2, z: 3.4 });
    for (let k = 0; k < 2; k++) ring(h.x, h.y, 2 + k * 1.5, RAINBOW[(run10 / 10 + k) % RAINBOW.length | 0], .4, .16);
  }

  /* ---------- ambient effects that follow the state every frame ---------- */
  function ambient(dt, ents, run, view) {
    const chance = rate => Math.random() < rate * dt;
    for (const e of ents) {
      if (e.dead) continue;
      const top = e.z + Creatures.heightOf(e) * .6;
      if (e.burn > 0 && chance(22)) spark(e.x + R_(-.3, .3), e.y + R_(-.3, .3), top, 0, 0, R_(2, 4), R_(.25, .5), PAL.fire.map(u), { g: -2 });
      if (e.chill > 0 && chance(10)) spark(e.x + R_(-.4, .4), e.y + R_(-.4, .4), top + .4, 0, 0, -1, .5, PAL.frost.map(u), { g: 0 });
      if (e.freeze > 0 && chance(8)) spark(e.x + R_(-.4, .4), e.y + R_(-.4, .4), top, 0, 0, .6, .5, PAL.frost.map(u), { g: 0 });
      if (e.warded > 0 && chance(12)) spark(e.x + R_(-.4, .4), e.y + R_(-.4, .4), e.z + .1, 0, 0, R_(2, 4), R_(.3, .5), PAL.frost.map(u), { g: 0 });
      if (e.raged > 0 && chance(18)) spark(e.x + R_(-.4, .4), e.y + R_(-.4, .4), top, R_(-1, 1), R_(-1, 1), R_(2, 5), R_(.2, .4), PAL.phoenix.map(u), { g: 0 });
      if (e.sunder > 0 && chance(14)) spark(e.x + R_(-.3, .3), e.y + R_(-.3, .3), top, 0, 0, -2, .35, PAL.dark.map(u), { g: 0 });
      if (e.enraged && chance(50)) spark(e.x + R_(-1, 1), e.y + R_(-1, 1), e.z + R_(0, 3), R_(-1, 1), R_(-1, 1), R_(3, 7), R_(.3, .7), PAL.phoenix.map(u), { g: 0 });
      if (e.stun > 0 && chance(14)) spark(e.x + Math.cos(e.anim * 9) * .4, e.y + Math.sin(e.anim * 9) * .4, e.z + Creatures.heightOf(e) + .2, 0, 0, 0, .2, PAL.gold.map(u), { g: 0 });
      if (e.elite && chance(16)) { const c = ELITES[e.elite].color; spark(e.x + R_(-.5, .5), e.y + R_(-.5, .5), e.z + .1, 0, 0, R_(1.5, 3.5), R_(.4, .8), [u([255, 255, 255]), u(c), u(c)], { g: 0 }); }
      if (e.def && e.def.boss && chance(20)) spark(e.x + R_(-1, 1), e.y + R_(-1, 1), e.z + R_(0, 2), 0, 0, R_(1, 3), R_(.4, .9), [u([255, 255, 255]), u(tint(e)), u(tint(e))], { g: 0 });
      if (e.kind === 'wisp' && chance(40)) spark(e.x, e.y, e.z, R_(-.6, .6), R_(-.6, .6), R_(.5, 2), R_(.25, .5), PAL.fire.map(u), { g: -1 });
      if (e.kind === 'fairy' && chance(22)) spark(e.x, e.y, e.z, R_(-.5, .5), R_(-.5, .5), -1, R_(.4, .8), [u([255, 255, 255]), u([255, 190, 230]), u([220, 120, 200])], { g: 1 });
      if (e.fuse > 0 && chance(60)) spark(e.x, e.y, e.z + 1, R_(-2, 2), R_(-2, 2), R_(2, 5), .25, PAL.fire.map(u));
      if (e.ch && e.ch.phase === 'dash' && chance(70)) spark(e.x, e.y, .2, R_(-1, 1), R_(-1, 1), R_(1, 3), .4, PAL.dust.map(u));
      if (e.dash && chance(160)) spark(e.x + R_(-.2, .2), e.y + R_(-.2, .2), R_(.3, 1.6), 0, 0, 0, .2, PAL.steel.map(u), { g: 0 });
      if (e.leap && chance(60)) spark(e.x, e.y, e.z + .4, R_(-.5, .5), R_(-.5, .5), 0, .25, PAL.dust.map(u), { g: 0 });
      if (e.dive && chance(50)) spark(e.x, e.y, e.z, 0, 0, 0, .2, [u([255, 255, 255]), u(tint(e)), u(tint(e))], { g: 0 });
      // while the pack's howl lasts, the whole party streams with it
      if (run && run.t < run.frenzyEnd && e.team === 0 && e.target && chance(30)) spark(e.x + R_(-.35, .35), e.y + R_(-.35, .35), e.z + .2, 0, 0, R_(4, 7), R_(.2, .4), PAL.howl.map(u), { g: 0 });
      if (e.kind === 'hero') {
        // the stronger the hero, the more he glows
        const power = view.power;
        if (power > 4 && chance(Math.min(40, power * .9))) spark(e.x + R_(-.5, .5), e.y + R_(-.5, .5), .1, 0, 0, R_(1.5, 4), R_(.4, .9), (power > 40 ? PAL.dark : power > 18 ? PAL.frost : PAL.gold).map(u), { g: 0 });
        if (e.swing > 0 && e.tip && view.H.edge >= 2) for (let k = 0; k < 2; k++) spark(e.tip[0], e.tip[1], e.tip[2], R_(-1, 1), R_(-1, 1), R_(0, 1), .3, (view.H.edge >= 6 ? PAL.frost : PAL.gold).map(u), { g: 2 });
      }
    }
    if (run && heat > 0) { // the room itself: motes rising off the whole floor, and now and then a flare overhead
      const c = biomeOf(run.floor).flame, colors = [u([255, 255, 255]), u(c), u(c.map(v => v * .5))];
      if (chance(heat * 90)) spark(R_(-ARENA.x, ARENA.x), R_(-ARENA.y, ARENA.y), 0, R_(-.3, .3), R_(-.3, .3), R_(1, 3 + heat * 4), R_(.6, 1.4), colors, { g: -1 });
      if (run.phase === 'fight' && chance(heat * heat * 1.4)) firework(R_(-ARENA.x, ARENA.x) * .8, R_(-ARENA.y, ARENA.y) * .8, R_(4, 7));
    }
    if (run && run.t < run.surgeEnd && run.surge > 2 && chance(run.surge * 6)) { const h = run.hero; spark(h.x + R_(-.4, .4), h.y + R_(-.4, .4), R_(.2, 2), 0, 0, R_(3, 6), R_(.2, .4), PAL.fire.map(u), { g: 0 }); }
    if (run) {
      for (const s of run.shots) if (chance(50)) spark(s.x, s.y, s.z, R_(-.5, .5), R_(-.5, .5), R_(0, 1), .28, [u([255, 255, 255]), u(s.color), u(s.color)], { g: 0 });
      for (const z of run.zones) {
        if (z.type === 'fire' && chance(26 * z.r * z.r)) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * z.r; spark(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, .05, 0, 0, R_(1.5, 4), R_(.25, .55), PAL.fire.map(u), { g: -1 }); }
        if (z.type === 'meteor' && chance(90)) { const k = z.t / z.max; spark(z.x - k * 5, z.y - k * 2, .5 + k * 16, R_(-1, 1), R_(-1, 1), R_(0, 2), .45, PAL.meteor.map(u), { g: -1, size: 2 }); }
      }
    }
    for (const l of Scenes.lights) {
      if (!chance(l.fire ? 70 : 26)) continue;
      const w = l.fire ? .35 : .08;
      spark(l.x + R_(-w, w), l.y + R_(-w, w), l.z - .1, R_(-.3, .3), R_(-.3, .3), R_(1.2, l.fire ? 4.5 : 2.6), R_(.25, l.fire ? .7 : .45), [u([255, 250, 210]), u(l.color), u(l.color.map(v => v * .55))], { g: -1, size: l.fire ? 2 : 1 });
    }
  }
  function update(dt, ents, run, view) {
    look = view; heat = heatOf(run); clock += dt;
    Effects.plenty = 1 + heat * 1.5;
    ambient(dt, ents, run, view);
    Effects.step(dt);
  }

  /* ---------- drawing ---------- */
  // on the floor, under everything: telegraphs, burning ground, shockwaves, auras
  function drawFloor(run, ents, t) {
    if (run) for (const z of run.zones) {
      const k = 1 - z.t / z.max;
      if (z.type === 'tele' || z.type === 'meteor') {
        const hot = z.type === 'meteor' ? [255, 170, 60] : z.fx === 'frost' ? [120, 190, 255] : [226, 60, 60];
        floorCircle(z.x, z.y, z.r, (i, ix, iy, nn) => {
          if (nn > .86) mixPixel(i, hot, .9);
          else if (nn < k * k) mixPixel(i, hot, .55);
          else if (bayerAt(ix, iy) < .3) mixPixel(i, hot, .35);
        });
      } else if (z.type === 'fire') {
        const fade = Math.min(1, z.t / .6);
        floorCircle(z.x, z.y, z.r, (i, ix, iy, nn) => {
          const f = hash(ix + Math.floor(t * 10) * 3, iy) * (1.15 - nn);
          if (f > .42) mixPixel(i, f > .75 ? [255, 226, 110] : [248, 120, 40], .8 * fade);
          else mixPixel(i, [60, 30, 30], .35 * fade);
        });
      } else if (z.type === 'line' || z.type === 'ray') {
        const mx = z.x + z.dx * z.len / 2, my = z.y + z.dy * z.len / 2, hot = z.color || [226, 60, 60];
        floorCircle(mx, my, z.len / 2 + z.w, (i, ix, iy) => {
          const g = unproject(ix + .5, iy + .5), px = g.x - z.x, py = g.y - z.y, along = px * z.dx + py * z.dy, side = Math.abs(px * z.dy - py * z.dx);
          if (along < 0 || along > z.len || side > z.w) return;
          if (side > z.w - .16 || along < k * z.len || bayerAt(ix, iy) < .3) mixPixel(i, hot, .6);
        });
      }
    }
    for (const e of ents) { // how far an aura reaches: a turning dashed ring
      if (e.dead || !e.def || !e.def.aura) continue;
      const c = e.def.shot, turn = t * 1.5;
      floorCircle(e.x, e.y, e.def.reach, (i, ix, iy, nn) => {
        if (nn < .88) { if (bayerAt(ix, iy) < .08) mixPixel(i, c, .5); return; }
        const g = unproject(ix + .5, iy + .5);
        if ((Math.atan2(g.y - e.y, g.x - e.x) + turn + 6.3) % .52 < .34) mixPixel(i, c, .8);
      });
    }
    for (const e of ents) {
      if (e.dead || !e.elite) continue;
      const c = ELITES[e.elite].color;
      floorCircle(e.x, e.y, e.r * 1.9, (i, ix, iy, nn) => { if (nn > .62 && (nn > .84 || bayerAt(ix, iy) < .5)) mixPixel(i, c, .75); });
    }
    Effects.drawRings();
  }
  // in the world, depth-tested against creatures and walls
  function drawWorld(run, t) {
    if (run) {
      for (const s of run.shots) { sphere(s.x, s.y, s.z, s.r * .7, C(s.color[0], s.color[1], s.color[2]), 'gloss'); castShadow(s.x, s.y, s.z, .14); }
      for (const z of run.zones) if (z.type === 'meteor') {
        const k = z.t / z.max;
        sphere(z.x - k * 5, z.y - k * 2, .5 + k * 16, .5, C(120, 84, 74), 'rough');
        sphere(z.x - k * 5 + .12, z.y - k * 2 + .12, .38 + k * 16, .34, C(255, 150, 50), 'gloss');
        castShadow(z.x - k * 5, z.y - k * 2, k * 16, .5);
      }
    }
    Effects.drawWorld();
  }
  // on top of everything: light, lightning, health bars, numbers
  function drawOverlay(run, ents, t, lit = true) {
    Effects.drawHush();
    if (lit && run && heat > .1) { // light that roams the edges of the room, in the colour of the place, beating faster the deeper it is
      const c = biomeOf(run.floor).flame, beat = .6 + .4 * Math.sin(t * (2 + heat * 5));
      for (let k = 0; k < 4; k++) {
        const a = t * (.3 + heat * .5) + k * 1.571, p = project(Math.cos(a) * ARENA.x * .95, Math.sin(a) * ARENA.y * .95, 1.5);
        glow(p.sx, p.sy, 50 + heat * 50, k % 2 ? c : [c[2], c[0], c[1]], heat * .32 * beat);
      }
    }
    if (lit) {
      for (const l of Scenes.lights) { const p = project(l.x, l.y, l.z), flick = .82 + .18 * Math.sin(t * 13 + l.x * 3) * Math.sin(t * 7.3 + l.y); glow(p.sx, p.sy, l.rad * flick, l.color, .5 * flick); }
      Effects.drawPulses();
      if (run) {
        for (const s of run.shots) { const p = project(s.x, s.y, s.z); glow(p.sx, p.sy, 12, s.color, .55); }
        for (const z of run.zones) if (z.type === 'fire') { const p = project(z.x, z.y, .3); glow(p.sx, p.sy, z.r * 14, [255, 130, 40], .28 * Math.min(1, z.t)); }
      }
      for (const e of ents) {
        if (e.dead) continue;
        const p = project(e.x, e.y, e.z + .6);
        if (e.kind === 'wisp') glow(p.sx, p.sy, 16, [255, 150, 50], .6);
        else if (e.kind === 'fairy') glow(p.sx, p.sy, 9, [255, 160, 220], .5);
        else if (e.burn > 0) glow(p.sx, p.sy, 12, [255, 130, 40], .35);
        else if (e.def && (e.def.shape === 'ember' || e.def.trail)) glow(p.sx, p.sy, 14 * e.scale, [255, 130, 40], .4);
        else if (e.def && (e.def.aura || e.def.shape === 'eye')) glow(p.sx, p.sy + (e.def.aura ? -14 * e.scale : 0), 12 * e.scale, e.def.shot, .5);
        else if (e.kind === 'hero' && look.power > 60) glow(p.sx, p.sy, 14 + Math.min(20, look.power * .12), look.power > 110 ? [255, 150, 240] : [150, 220, 255], .3);
      }
    }
    Effects.drawBolts();
    for (const e of ents) {
      if (e.dead || e.follower || e.hp >= e.maxHp && e.kind !== 'hero' || e.def && e.def.boss || !run) continue;
      const p = project(e.x, e.y, e.z + Creatures.heightOf(e) + .25), hero = e.kind === 'hero';
      const w = hero ? 16 : e.elite ? 12 : 9, left = Math.round(p.sx - w / 2), top = Math.round(p.sy), full = Math.max(0, Math.round(w * e.hp / e.maxHp));
      for (let x = -1; x <= w; x++) for (let y = -1; y <= (hero ? 2 : 1); y++) pset(left + x, top + y, INK);
      const c = e.team === 0 ? rgb(110, 220, 120) : e.elite ? u(ELITES[e.elite].color) : rgb(236, 80, 70);
      for (let x = 0; x < full; x++) for (let y = 0; y < (hero ? 2 : 1); y++) pset(left + x, top + y, c);
      if (e.shield > 0) for (let n = 0; n < e.shield; n++) { pset(left + n * 3, top - 3, rgb(120, 190, 255)); pset(left + n * 3 + 1, top - 3, rgb(120, 190, 255)); }
    }
    Effects.drawNumbers();
    Effects.drawFlash();
  }
  return { handle, update, drawFloor, drawWorld, drawOverlay, number, firework };
})();
