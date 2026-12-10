'use strict';
// The room and the rules every creature in it shares: the run's state and its seeded dice, taking
// damage and dying, burning, walking, shots in flight and ground that hurts. It decides nothing for
// anyone and draws nothing. What happens is reported through emit(), and the effects layer turns those
// reports into particles, numbers and sound.
const World = (() => {
  let R = null, report = () => {}, uid = 1;
  const WARD = .4, RAGE = 1.5; // what a warded monster takes of a blow; how much faster a raging one strikes and runs
  const wounds = [], deaths = []; // what the other rule books do when a creature is hurt, or dies
  const emit = (...args) => report(...args);

  // Every random choice in a run comes from the run's seeded generator, so the same seed and choices replay exactly.
  const rand = (a, b) => a + R.rng() * (b - a);
  const chance = p => R.rng() < p;
  const pick = list => list[R.rng() * list.length | 0];
  const hyp = (a, b) => Math.sqrt(a * a + b * b);
  const dist = (a, b) => hyp(a.x - b.x, a.y - b.y);
  // how far apart two headings are, 0 to π
  const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const lerpTo = (a, b, k) => a + (b - a) * Math.min(1, k);
  const monsters = () => R.ents.filter(e => e.team === 1 && !e.dead);
  // of a list of creatures, the one standing in the thickest of the others
  function thickest(list, r) {
    let best = null, most = -1;
    for (const e of list) {
      let n = 0;
      for (const o of list) if (dist(e, o) < r) n++;
      if (n > most) { most = n; best = e; }
    }
    return best;
  }

  function begin(run) { R = run; uid = 1; return R; }
  function mk(o) {
    const e = Object.assign({
      id: uid++, x: 0, y: 0, z: 0, kx: 0, ky: 0, face: 0, r: .4, scale: 1, hp: 1, maxHp: 1, dmg: 0, spd: 0, atk: 1, range: .6,
      atkT: rand(.2, .8), wind: 0, swing: 0, flash: 0, freeze: 0, stun: 0, burn: 0, burnD: 0, burnT: 0, chill: 0, bladeT: 0,
      anim: rand(0, 10), moving: false, dead: false, target: true, team: 1, hover: 0, foe: null, pickT: 0,
      warded: 0, raged: 0, sunder: 0, dodge: 0, // an aura's ward or rage, the hero's Sunder, a chance to step aside
    }, o);
    R.ents.push(e);
    return e;
  }

  /* ---------- damage ---------- */
  // o: from (who or where it came from), kb (knockback), dot (burning and the like: shields ignore it),
  // crit, src (the colour of the number) and by (the label the damage is booked under).
  function hurt(e, amount, o = {}) {
    if (e.dead || e.phased || amount <= 0) return 0;
    if (e.dodge && !o.dot && chance(e.dodge)) { emit('dodge', e); return 0; }
    if (e.shield > 0 && !o.dot) { e.shield--; e.flash = .1; emit('block', e); return 0; }
    if (e.elite === 'armored') amount *= .5;
    if (e.warded > 0) amount *= WARD;
    if (e.team === 1 && e.freeze > 0) amount *= R.H.shatter;
    if (e.sunder > 0) amount *= R.H.sunder;
    const dealt = Math.max(1, Math.round(amount)), felt = Math.min(dealt, Math.ceil(e.hp)); // felt: the part that was not overkill
    e.hp -= dealt; e.flash = .12;
    if (o.kb && o.from && e.spd > 0) {
      const dx = e.x - o.from.x, dy = e.y - o.from.y, d = hyp(dx, dy) || 1, k = o.kb * (e.def && e.def.boss ? .12 : 1) / (e.scale > 1.4 ? 1.6 : 1);
      e.kx += dx / d * k; e.ky += dy / d * k;
    }
    emit('hit', e, dealt, o, felt);
    if (e.hp <= 0) die(e);
    else for (const fn of wounds) fn(e);
    return dealt;
  }
  function heal(e, amount, by) {
    const before = e.hp;
    e.hp = Math.min(e.maxHp, e.hp + amount);
    if (e.hp - before >= 1) emit('heal', e, Math.round(e.hp - before), by);
  }
  function ignite(e, dps, time, by) { e.burn = Math.max(e.burn, time); e.burnD = Math.max(e.burnD, dps); e.burnBy = by; }
  // who: the team that gets hurt (0 the party, 1 monsters) or 'both'.
  // o: kb, fx (how it looks), self (one creature it spares), stun, burn, freeze, src and by.
  function boom(x, y, r, dmg, who, o = {}) {
    emit('boom', x, y, r, o.fx || 'fire');
    for (const e of [...R.ents]) {
      if (e.dead || !e.target || (who !== 'both' && e.team !== who) || e === o.self) continue;
      if (hyp(e.x - x, e.y - y) > r + e.r) continue;
      if (hurt(e, dmg, { from: { x, y }, kb: o.kb || 4, src: o.src, by: o.by }) && !e.dead) {
        if (o.stun) e.stun = Math.max(e.stun, o.stun);
        if (o.burn) ignite(e, o.burn, 3, o.by);
        if (o.freeze) e.freeze = Math.max(e.freeze, o.freeze);
      }
    }
  }
  // What a death sets off belongs to whoever owns that rule: the hero may rise again, a slime may split.
  function die(e) {
    e.dead = true;
    for (const fn of deaths) fn(e);
  }

  /* ---------- moving and striking ---------- */
  function moveTo(e, x, y, dt, speed = e.spd) {
    const dx = x - e.x, dy = y - e.y, d = hyp(dx, dy);
    if (d < .01) return;
    const s = Math.min(d, speed * (e.chill > 0 ? .7 : 1) * (e.raged > 0 ? RAGE : 1) * dt);
    e.x += dx / d * s; e.y += dy / d * s;
    e.face = Math.atan2(dy, dx); e.moving = true;
  }
  const faceTo = (e, t) => { e.face = Math.atan2(t.y - e.y, t.x - e.x); };
  // the nearest monster a blow could land on
  function pickEnemy(e, maxD = 1e9) {
    let best = null, score = 1e9;
    for (const o of R.ents) {
      if (o.team !== 1 || o.dead || o.falling) continue;
      const d = dist(e, o);
      if (d > maxD) continue;
      const s = d + (o.phased ? 50 : 0);
      if (s < score) { score = s; best = o; }
    }
    return best;
  }
  // how close a creature has to be to land a blow on another
  const reach = (e, tg) => e.range + tg.r + e.r * .5;
  // walk into reach, wind up, strike
  function melee(e, tg, dt, onHit) {
    const near = reach(e, tg);
    if (e.wind > 0) {
      e.wind -= dt; e.moving = false;
      if (e.wind <= 0) {
        e.atkT = e.atk * (e.chill > 0 ? 1.5 : 1);
        if (!tg.dead && dist(e, tg) <= near + .8) onHit(tg);
      }
      return;
    }
    if (dist(e, tg) > near) return moveTo(e, tg.x, tg.y, dt);
    faceTo(e, tg); e.moving = false;
    if (e.atkT <= 0) { e.wind = (e.def && e.def.windup) || .25; e.swing = e.wind + .15; }
  }
  // o: dmg, color, spd, spread (radians off the line to the target), homing, burn, chill, blast (a radius it bursts over), src, by
  function shoot(e, tg, o) {
    const a = Math.atan2(tg.y - e.y, tg.x - e.x) + (o.spread || 0), spd = o.spd || 6.5;
    R.shots.push({ x: e.x, y: e.y, z: e.z + .9 * e.scale, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, spd, team: e.team, dmg: o.dmg, r: .28, life: 3.2, color: o.color, homing: o.homing ? tg : null, burn: o.burn, chill: o.chill, blast: o.blast || 0, src: o.src, by: o.by || e.kind });
    emit('shoot', e);
  }
  // Marked ground that erupts when its time is up. hits: the team it hurts. The rest are boom's options.
  function erupt(type, x, y, r, t, dmg, hits, o) {
    R.zones.push(Object.assign({ type, x, y, r, t, max: t, dmg, hits }, o));
  }
  // A line drawn across the floor that strikes everything of one team standing on it when its time is up.
  function ray(x, y, a, len, w, t, dmg, hits, o) {
    R.zones.push(Object.assign({ type: 'ray', x, y, dx: Math.cos(a), dy: Math.sin(a), len, w, t, max: t, dmg, hits }, o));
  }
  function strikeRay(z) {
    emit('ray', z);
    for (const e of [...R.ents]) {
      if (e.dead || !e.target || e.team !== z.hits) continue;
      const px = e.x - z.x, py = e.y - z.y, along = px * z.dx + py * z.dy;
      if (along < 0 || along > z.len || Math.abs(px * z.dy - py * z.dx) > z.w + e.r * .5) continue;
      hurt(e, z.dmg, { from: z, kb: 3, by: z.by });
    }
  }
  const burnGround = (x, y, r, t, dmg, hits, by, tick = 0) => R.zones.push({ type: 'fire', x, y, r, t, max: t, dmg, hits, tick, by });

  /* ---------- the clock ---------- */
  function tick(e, dt) {
    e.anim += dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.swing > 0) e.swing -= dt;
    if (e.chill > 0) e.chill -= dt;
    if (e.bladeT > 0) e.bladeT -= dt;
    if (e.stun > 0) e.stun -= dt;
    if (e.warded > 0) e.warded -= dt;
    if (e.raged > 0) e.raged -= dt;
    if (e.sunder > 0) e.sunder -= dt;
    if (e.freeze > 0) e.freeze -= dt; else e.atkT -= dt * (e.team === 0 && R.t < R.frenzyEnd ? HOWL.haste : e.raged > 0 ? RAGE : 1);
    if (e.burn > 0) {
      e.burn -= dt; e.burnT -= dt;
      if (e.burnT <= 0) { e.burnT = .5; hurt(e, e.burnD * .5, { dot: true, by: e.burnBy }); }
    }
    e.x += e.kx * dt; e.y += e.ky * dt;
    const damp = Math.exp(-9 * dt);
    e.kx *= damp; e.ky *= damp;
    if (e.falling) {
      e.z -= 20 * dt;
      if (e.z <= e.hover) { e.z = e.hover; e.falling = false; emit('land', e); }
    }
    keepIn(e);
  }
  // Nobody stands in a wall, wherever a blow, a shove or a summoning put them.
  function keepIn(e) {
    e.x = Math.max(-ARENA.x + e.r, Math.min(ARENA.x - e.r, e.x));
    e.y = Math.max(-ARENA.y + e.r, Math.min(ARENA.y - e.r, e.y));
  }
  function stepShots(dt) {
    for (const s of R.shots) {
      s.life -= dt;
      if (s.homing && !s.homing.dead) {
        const a = Math.atan2(s.homing.y - s.y, s.homing.x - s.x);
        s.vx = lerpTo(s.vx, Math.cos(a) * s.spd, dt * 8); s.vy = lerpTo(s.vy, Math.sin(a) * s.spd, dt * 8);
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.abs(s.x) > ARENA.x + 1 || Math.abs(s.y) > ARENA.y + 1) s.life = 0;
      for (const e of R.ents) {
        if (s.life <= 0) break;
        if (e.team === s.team || e.dead || !e.target || e.phased || e.falling || hyp(e.x - s.x, e.y - s.y) > e.r + s.r) continue;
        s.life = 0;
        emit('shothit', s);
        if (hurt(e, s.dmg, { from: s, kb: 1.5, src: s.src, by: s.by }) && !e.dead) {
          if (s.burn) ignite(e, s.dmg * .2, 2.5, s.by);
          if (s.chill) e.chill = 2.5;
        }
        if (s.blast) boom(s.x, s.y, s.blast, s.dmg * .7, 1 - s.team, { self: e, kb: 2, burn: s.burn ? s.dmg * .2 : 0, src: s.src, by: s.by });
      }
    }
    R.shots = R.shots.filter(s => s.life > 0);
  }
  function stepZones(dt) {
    for (const z of [...R.zones]) {
      z.t -= dt;
      if (z.type === 'fire') {
        z.tick -= dt;
        if (z.tick <= 0) {
          z.tick = .5;
          for (const e of [...R.ents]) if (e.team === z.hits && e.target && !e.dead && !e.hover && hyp(e.x - z.x, e.y - z.y) < z.r + e.r * .5) hurt(e, z.dmg, { dot: true, by: z.by });
        }
      } else if (z.t <= 0 && z.type === 'ray') strikeRay(z);
      else if (z.t <= 0 && z.type !== 'line') boom(z.x, z.y, z.r, z.dmg, z.hits, z);
    }
    R.zones = R.zones.filter(z => z.t > 0);
  }
  // Bodies do not overlap. Flyers pass over walkers, whoever is in mid leap, dash or dive passes through,
  // and the hero's own company never stands in his way.
  function separate() {
    const list = R.ents.filter(e => !e.dead && !e.follower && !e.falling && !e.leap && !e.dash && !e.dive);
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const p = list[a], q = list[b];
      if ((p.hover >= 1) !== (q.hover >= 1) || (p.team === 0 && q.team === 0 && (p === R.hero || q === R.hero))) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy) || .01, min = (p.r + q.r) * .85;
      if (d >= min) continue;
      const push = (min - d) / 2, nx = dx / d, ny = dy / d, pw = p.spd ? 1 : 0, qw = q.spd ? 1 : 0;
      p.x -= nx * push * pw; p.y -= ny * push * pw; q.x += nx * push * qw; q.y += ny * push * qw;
    }
    for (const e of list) keepIn(e);
  }
  return {
    begin, emit, rand, chance, pick, hyp, dist, turn, monsters, thickest, mk, hurt, heal, ignite, boom, die,
    moveTo, faceTo, pickEnemy, reach, melee, shoot, erupt, ray, burnGround, tick, keepIn, stepShots, stepZones, separate,
    on: fn => { report = fn; }, onHurt: fn => wounds.push(fn), onDeath: fn => deaths.push(fn), get run() { return R; },
  };
})();
