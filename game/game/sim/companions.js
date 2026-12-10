'use strict';
// The hero's company, and the part each plays so that they do not all stand in one knot:
//   wolves    take a monster each, the back line first, pounce on it and circle it between bites
//   skeletons guard: each takes on what is closest to the hero and turns it on itself
//   wisps     ride a wide ring round the room and shell the fight from outside
//   the fairy keeps by whoever is worst hurt
//   the magpie flies a figure of eight and stoops on the dead
//   the dragon glides the walls and makes strafing runs through the thickest crowd
const Companions = (() => {
  const { emit, rand, chance, hyp, dist, monsters, thickest, mk, hurt, heal, ignite, boom, moveTo, faceTo, pickEnemy, reach, melee, shoot, burnGround } = World;
  const LABEL = { wolf: 'wolf', bones: 'whistle' }; // the skill a ground companion's damage is booked under
  const STRAFE = 11;                                // the dragon's speed on a run
  const SHARE = 8;                                  // how much a companion would sooner have a monster to itself
  const PACK = 2;                                   // how many of the company set on one monster. A boss takes them all

  /* ---------- joining and rejoining ---------- */
  // Where a ground companion keeps itself when it has nothing to fight. Wolves prowl a wide ring round
  // the hero, each its own way round, and skeletons stand a closer one: a camp, never a heap at his feet.
  function post(kind, slot) {
    const R = World.run, h = R.hero, wolf = kind === 'wolf', inside = (v, wall) => Math.max(.6 - wall, Math.min(wall - .6, v));
    const a = slot * 2.4 + 1 + (wolf ? R.t * (slot % 2 ? .3 : -.3) : 0), d = wolf ? 3.3 + slot % 3 * .5 : 2.8;
    return { x: inside(h.x + Math.cos(a) * d, ARENA.x), y: inside(h.y + Math.sin(a) * d, ARENA.y) };
  }
  function addWolf(n) {
    const H = World.run.H, hp = Math.round(H.hp * .35 * H.wolfMul);
    mk(Object.assign({ kind: 'wolf', team: 0, slot: n, r: H.dire ? .52 : .4, scale: H.dire ? 1.35 : 1, hp, maxHp: hp, dmg: H.dmg * .45 * H.wolfMul, spd: 5.6, atk: .8, range: H.dire ? .65 : .5, room: 2, leapT: rand(.4, 1.4) }, post('wolf', n)));
  }
  function raise(at) {
    const R = World.run, H = R.H, hp = Math.round(H.hp * .3 * H.pet);
    let slot = H.wolf;
    while (R.ents.some(e => e.kind === 'bones' && !e.dead && e.slot === slot)) slot++;
    emit('raise', mk({ kind: 'bones', team: 0, slot, x: at.x, y: at.y, r: .42, hp, maxHp: hp, dmg: H.dmg * .6 * H.pet, spd: 3.6, atk: 1, range: .7, stun: .5, room: 2, shield: H.legion ? 2 : 0 }));
  }
  function gather() {
    const H = World.run.H;
    for (let n = 0; n < H.wolf; n++) addWolf(n);
    const flyer = (kind, hover, o) => { const e = mk(Object.assign({ kind, team: 0, target: false, follower: true, hover, z: hover, atkT: 1 }, o)); return Object.assign(e, beat(e)); };
    if (H.magpie) flyer('magpie', 2.7);
    for (let n = 0; n < H.wisp; n++) flyer('wisp', 1.6, { slot: n });
    if (H.fairy) flyer('fairy', 2.1);
    if (H.dragon) flyer('dragon', H.wyrm ? 3 : 2.5, { scale: H.wyrm ? 1.5 : 1 });
  }
  // A new floor: fallen wolves are back, and the ground company forms up round the hero.
  function regroup() {
    const R = World.run;
    for (let n = 0; n < R.H.wolf; n++) if (!R.ents.some(e => e.kind === 'wolf' && e.slot === n)) addWolf(n);
    for (const e of R.ents) if (e.team === 0 && e.target && e !== R.hero) Object.assign(e, post(e.kind, e.slot), { burn: 0, foe: null, leap: null, z: 0 });
  }

  /* ---------- on the ground: wolves and skeletons ---------- */
  // How much a ground companion wants each monster: the lowest wins.
  const WEIGH = {
    wolf: e => o => dist(e, o) * .5 - (BACK_LINE[o.def.ai] || 0) * 1.5,
    bones: () => o => dist(World.run.hero, o),
  };
  // The monster one of the party has in hand. The hero's is the one he is dashing at, or fighting.
  const marked = w => (w.dash ? w.dash.tg : w.foe);
  // Its pick of the monsters by its own lights, steered off those another of the party has in hand.
  // The company takes the room on in pairs: it doubles up only when there are no monsters to spare,
  // and whoever finds every monster spoken for holds back until one comes free.
  function mark(e) {
    const R = World.run, weigh = WEIGH[e.kind](e);
    let best = null, score = 1e9;
    for (const o of monsters()) {
      if (o.falling) continue;
      let s = weigh(o) + (o.phased ? 50 : 0) - (o === e.foe ? 1.5 : 0), pack = 0;
      for (const w of R.ents) if (w !== e && w.team === 0 && !w.dead && marked(w) === o) { s += SHARE; if (w !== R.hero) pack++; }
      if (s < score && (pack < PACK || o.def.boss)) { score = s; best = o; }
    }
    return best;
  }
  // A companion's blow. A skeleton's also turns the monster on the skeleton: that is how it guards.
  const bite = e => o => {
    if (hurt(o, e.dmg * rand(.9, 1.1), { from: e, kb: 1.5, src: 'pet', by: LABEL[e.kind] }) && !o.dead && e.kind === 'bones') Monsters.provoke(o, e, 2);
  };
  function leap(e, tg) {
    e.leap = { tg, x: e.x, y: e.y, tx: tg.x, ty: tg.y, t: 0, time: Math.max(.26, Math.min(.5, dist(e, tg) / 13)) };
    faceTo(e, tg);
    emit('pounce', e, tg);
  }
  function fly(e, dt) {
    const R = World.run, H = R.H, v = e.leap, tg = v.tg;
    v.t += dt;
    if (!tg.dead) { v.tx = tg.x; v.ty = tg.y; } // it follows a mark that moves, and lands where the mark fell if it dies
    const p = Math.min(1, v.t / v.time), d = hyp(v.tx - v.x, v.ty - v.y) || 1, short = Math.max(0, 1 - (tg.r + e.r) * .8 / d);
    e.x = v.x + (v.tx - v.x) * short * p; e.y = v.y + (v.ty - v.y) * short * p;
    e.z = Math.sin(p * Math.PI) * 1.5; e.moving = true;
    if (p < 1) return;
    e.leap = null; e.z = 0; e.leapT = rand(3.5, 4.5); e.atkT = e.atk * .5;
    emit('pounced', e);
    if (!tg.dead && hurt(tg, e.dmg * 1.6, { from: e, kb: 3, src: 'pet', by: 'wolf' }) && !tg.dead) {
      tg.stun = Math.max(tg.stun, (H.dire ? 1.4 : .8) * (tg.def.boss ? .3 : 1));
      Monsters.provoke(tg, e, 3);
    }
    if (H.howl && R.t >= R.howlAt) {
      R.howlAt = R.t + HOWL.every; R.frenzyEnd = R.t + HOWL.lasts;
      for (const w of R.ents) if (w.kind === 'wolf' && !w.dead) emit('howl', w);
    }
  }
  function ground(e, dt) {
    if (e.leap) return fly(e, dt);
    if ((e.pickT -= dt) <= 0 || !e.foe || e.foe.dead || e.foe.phased) { e.foe = mark(e); e.pickT = 1.2; }
    const tg = e.foe;
    e.moving = false;
    if (!tg) { // nothing to fight: it keeps its post, at a walk unless it has fallen behind
      const p = post(e.kind, e.slot), d = hyp(p.x - e.x, p.y - e.y);
      if (d > .3) moveTo(e, p.x, p.y, dt, d > 2 ? e.spd : 2.2);
      return;
    }
    if (e.kind === 'wolf') {
      const d = dist(e, tg);
      if ((e.leapT -= dt) <= 0 && e.wind <= 0 && !tg.phased && d > 2 && d < 7.5) return leap(e, tg);
      if (e.wind <= 0 && e.atkT > .2 && d <= reach(e, tg)) return circle(e, tg, dt);
    }
    melee(e, tg, dt, bite(e));
  }
  // A wolf is never still at its work: between bites it circles what it is fighting.
  function circle(e, tg, dt) {
    const a = Math.atan2(e.y - tg.y, e.x - tg.x) + (e.slot % 2 ? .9 : -.9), d = reach(e, tg) * .9;
    moveTo(e, tg.x + Math.cos(a) * d, tg.y + Math.sin(a) * d, dt, e.spd * .45);
  }

  /* ---------- in the air ---------- */
  // Where a flyer is on its round of the room at this moment. They keep to different rings and turn
  // different ways, so the air over the fight is never one knot.
  function beat(e) {
    const t = World.run.t;
    if (e.kind === 'wisp') { const a = t * .6 + e.slot * Math.PI; return { x: Math.cos(a) * 5.4, y: Math.sin(a) * 3.8 }; }
    if (e.kind === 'magpie') { const a = 2 - t * .5; return { x: Math.cos(a) * 6.6, y: Math.sin(a * 2) * 3.6 }; }
    if (e.kind === 'dragon') { const a = t * .42 + 4; return { x: Math.cos(a) * 7.6, y: Math.sin(a) * 5.6 }; }
    const w = e.ward || World.run.hero; // the fairy: circling the one she is tending
    return { x: w.x + Math.cos(2 - t * .9) * 1.1, y: w.y + Math.sin(2 - t * .9) * 1.1 };
  }
  function glide(e, x, y, dt, k) {
    const dx = x - e.x, dy = y - e.y;
    if (hyp(dx, dy) > .05) e.face = Math.atan2(dy, dx);
    e.x += dx * Math.min(1, dt * k); e.y += dy * Math.min(1, dt * k);
  }
  const climb = (e, z, dt, k) => { e.z += (z - e.z) * Math.min(1, dt * k); };
  const AIR = {
    wisp(e, dt) {
      const H = World.run.H, p = beat(e);
      glide(e, p.x, p.y, dt, 4);
      if (e.atkT > 0) return;
      const tg = pickEnemy(e, 13);
      if (!tg || tg.phased) return;
      e.atkT = H.wispCd;
      shoot(e, tg, { dmg: H.dmg * H.wispDmg, color: [255, 150, 50], homing: true, burn: true, spd: 9, blast: H.inferno ? 1.7 : 0, src: 'pet', by: 'wisp' });
    },
    fairy(e, dt) {
      const R = World.run, H = R.H;
      // she keeps by the hero, or with the ring by whoever of the party is worst hurt
      let ward = R.hero;
      if (H.ring) for (const o of R.ents) if (o.team === 0 && o.target && !o.dead && o.hp / o.maxHp < ward.hp / ward.maxHp) ward = o;
      e.ward = ward;
      const p = beat(e);
      glide(e, p.x, p.y, dt, 5);
      if (H.guardian && R.phase === 'fight' && (e.wardT = (e.wardT == null ? 4 : e.wardT) - dt) <= 0) {
        e.wardT = 8;
        if (!R.hero.shield) { R.hero.shield = 1; emit('guard', R.hero); emit('beam', e, R.hero, [150, 210, 255]); }
      }
      // she only mends while there is a fight on, so waiting on a cleared floor is never free health
      if (e.atkT > 0 || R.phase !== 'fight' || ward.hp >= ward.maxHp || dist(e, ward) > 2.5) return;
      e.atkT = 3;
      heal(ward, ward.maxHp * H.fairyHeal, 'fairy');
      emit('beam', e, ward, [255, 170, 220]);
    },
    magpie(e, dt) {
      if (e.goal && (e.goal.t -= dt) <= 0) e.goal = null;
      const p = e.goal || beat(e);
      glide(e, p.x, p.y, dt, e.goal ? 7 : 3);
      climb(e, e.goal ? .6 : e.hover, dt, 6);
    },
    dragon(e, dt) {
      const R = World.run, H = R.H;
      if (e.run) return strafe(e, dt);
      const p = beat(e);
      glide(e, p.x, p.y, dt, 2.5);
      climb(e, e.hover, dt, 3);
      if ((R.cd.dragon -= dt) > 0) return;
      const crowd = monsters().filter(o => !o.falling && !o.phased);
      if (!crowd.length) return;
      const tg = thickest(crowd, 2.5), d = dist(e, tg) || 1;
      R.cd.dragon = H.dragonCd;
      e.run = { dx: (tg.x - e.x) / d, dy: (tg.y - e.y) / d, left: d + 3.5, tick: 0, drop: 0 };
      faceTo(e, tg);
      emit('strafe', e);
    },
  };
  // The dragon's run: low and straight through the crowd, burning what is under it and the ground behind.
  function strafe(e, dt) {
    const H = World.run.H, v = e.run, wide = H.wyrm ? 2 : 1.5, dmg = H.dmg * H.dragonDmg;
    e.x += v.dx * STRAFE * dt; e.y += v.dy * STRAFE * dt; v.left -= STRAFE * dt;
    climb(e, 1.4, dt, 8);
    if ((v.tick -= dt) <= 0) {
      v.tick = .12;
      emit('breath', e);
      for (const o of monsters()) {
        if (o.falling || dist(e, o) > wide + o.r) continue;
        if (hurt(o, dmg, { from: e, kb: 1, src: 'pet', by: 'dragon' }) && !o.dead) ignite(o, dmg * .35, 2.5, 'dragon');
      }
    }
    if ((v.drop -= dt) <= 0) { v.drop = .22; burnGround(e.x, e.y, wide * .7, (H.wyrm ? 4.5 : 2.5) * H.scorch, dmg * .3, 1, 'dragon', .3); }
    if (v.left <= 0) e.run = null;
  }
  const think = (e, dt) => (e.follower ? AIR[e.kind](e, dt) : ground(e, dt));

  /* ---------- what a death means to the company ---------- */
  World.onDeath(e => {
    const R = World.run, H = R.H;
    if (e.team === 0) {
      if (e === R.hero) return;
      emit('die', e);
      if (e.kind === 'bones' && H.marrow) boom(e.x, e.y, 2.4, H.dmg * H.marrow * H.pet, 1, { kb: 6, fx: 'bone', src: 'pet', by: 'whistle' });
      return;
    }
    if (!e.dead) return; // it got up again
    if (H.feast) for (const o of R.ents) if (o.team === 0 && o.target && !o.dead && o !== R.hero) heal(o, o.maxHp * H.feast, 'feast');
    if (e.noLoot) return;
    const magpie = R.ents.find(o => o.kind === 'magpie');
    if (magpie) magpie.goal = { x: e.x, y: e.y, t: 1.1 };
    if (H.whistle && !e.def.boss && chance(H.raiseChance) && R.ents.filter(o => o.kind === 'bones' && !o.dead).length < H.raiseMax) raise(e);
  });
  return { gather, regroup, think };
})();
