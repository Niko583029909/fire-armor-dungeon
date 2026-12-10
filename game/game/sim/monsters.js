'use strict';
// The monsters' side of the rules: how a floor's waves arrive, who each monster goes for, and how
// each kind fights.
const Monsters = (() => {
  const { emit, rand, chance, pick, hyp, dist, monsters, mk, hurt, heal, ignite, boom, die, moveTo, faceTo, melee, shoot, erupt, ray, burnGround, keepIn } = World;
  const BRAWLER = { melee: 1, charger: 1 }; // the kinds that have to get close to hurt anyone
  const GUARD = 2;                          // the blows a guarding monster's shield turns
  const RING = 2.2;                         // how far out a brawler paces while it waits for room
  const telegraph = (x, y, r, t, dmg, o) => erupt('tele', x, y, r, t, dmg, 0, Object.assign({ kb: 5, fx: 'dark' }, o));

  /* ---------- arriving ---------- */
  function beginFloor() {
    const R = World.run;
    R.plan = planFloor(R.floor, R.rng);
    R.floorTick = R.tick;
    R.wave = 0; R.waveT = .9; R.queue = [];
    if (R.plan.boss) R.queue.push({ t: 1.5, def: R.plan.boss, x: 4.5, y: 2.5 });
    emit('floor', R.floor, R.plan);
  }
  // Each wave drops in along one wall, in a line: shooters against the wall, brawlers a step in front.
  // Never the wall the hero is standing at, and never the same wall twice running, so the fight keeps
  // moving round the room. Returns where the wave's nth monster lands.
  function gate(count) {
    const R = World.run, h = R.hero;
    const gap = [ARENA.x - h.x, ARENA.x + h.x, ARENA.y - h.y, ARENA.y + h.y]; // from the hero to each wall
    const side = R.side = pick([0, 1, 2, 3].filter(s => s !== R.side && gap[s] >= 5));
    const length = (side < 2 ? ARENA.y : ARENA.x) - 1.4, half = Math.min(length, count * .8), mid = rand(half - length, length - half);
    const wall = (side < 2 ? ARENA.x : ARENA.y) * (side % 2 ? -1 : 1);
    return (n, def) => {
      const along = mid + ((n + .5) / count * 2 - 1) * half + rand(-.3, .3);
      const out = wall * (1 - (BACK_LINE[def.ai] ? rand(1, 1.5) : rand(2.2, 3.2)) / Math.abs(wall));
      return side < 2 ? { x: out, y: along } : { x: along, y: out };
    };
  }
  function arrive(dt) {
    const R = World.run, waves = R.plan.waves;
    if (R.wave < waves.length) {
      R.waveT -= dt;
      if (R.waveT <= 0 && (R.wave === 0 || monsters().length + R.queue.length <= 2 || R.waveT < -12)) {
        const wave = waves[R.wave], place = gate(wave.length);
        wave.forEach((id, n) => R.queue.push(Object.assign({ t: n * .22, def: MONSTERS[id] }, place(n, MONSTERS[id]))));
        R.wave++; R.waveT = 1.2;
      }
    }
    for (const q of R.queue) if ((q.t -= dt) <= 0) spawn(q.def, q.x, q.y);
    R.queue = R.queue.filter(q => q.t > 0);
  }
  // o: pop (it appears where it stands instead of dropping in), noLoot, plain (never an elite), parent
  function spawn(def, x, y, o = {}) {
    const f = World.run.floor, lap = def.boss && !def.last ? Math.floor((f / 5 - 1) / BOSSES.length) : 0;
    const e = mk({
      kind: def.id, def, team: 1, x, y, r: def.r, scale: def.scale || 1, hp: Math.round(def.hp * hpMul(f)), dmg: def.dmg * dmgMul(f),
      spd: def.spd, atk: def.atk, range: def.range, gold: def.gold, hover: def.fly || 0, noLoot: !!o.noLoot, parent: o.parent || 0, lap, near: false,
    });
    if (!def.boss && !o.noLoot && !o.plain && chance(eliteChance(f))) {
      e.elite = pick(Object.keys(ELITES));
      e.hp = Math.round(e.hp * 2.2); e.gold *= 3; e.scale *= 1.25; e.r *= 1.15;
      if (e.elite === 'swift') { e.spd *= 1.5; e.atk *= .65; }
      if (e.elite === 'shielded') e.shield = 3;
    }
    e.maxHp = e.hp;
    if (def.guard) { e.shield = Math.max(e.shield || 0, GUARD); e.guardT = def.guard; }
    keepIn(e); // a summoner at the wall would otherwise put its brood inside it
    if (def.boss) { e.moveT = 2.6; e.moveI = 0; e.moveCd = def.moveCd * Math.pow(.82, lap); }
    if (def.phase) { e.phaseT = rand(1, 2.5); e.phased = false; }
    if (def.blink) e.blinkT = def.blink;
    if (o.pop) { e.z = e.hover; emit('pop', e); } else { e.z = 8; e.falling = true; }
    emit('spawn', e);
    return e;
  }
  function freeSpot(minD) {
    const h = World.run.hero;
    let x = 0, y = 0;
    for (let k = 0; k < 16; k++) {
      x = rand(-ARENA.x + 1.2, ARENA.x - 1.2); y = rand(-ARENA.y + 1.2, ARENA.y - 1.2);
      if (hyp(x - h.x, y - h.y) >= minD) break;
    }
    return { x, y };
  }

  /* ---------- choosing a target ---------- */
  // A monster weighs how near each of the party is against how many brawlers are on them already, so a
  // crowd splits up over the party instead of piling onto the hero. It keeps its choice for a moment.
  function target(e, dt) {
    const R = World.run;
    if ((e.pickT -= dt) > 0 && e.foe && !e.foe.dead) return e.foe;
    e.pickT = .6;
    const brawler = BRAWLER[e.def.ai];
    let best = null, score = 1e9;
    for (const o of R.ents) {
      if (o.team !== 0 || o.dead || !o.target) continue;
      let s = dist(e, o) * (o === R.hero ? .8 : 1);
      if (brawler) for (const m of R.ents) if (m !== e && m.foe === o && !m.dead && BRAWLER[m.def.ai]) s += 1.2;
      if (s < score) { score = s; best = o; }
    }
    if (best !== e.foe) { e.foe = best; e.near = false; }
    return best;
  }
  // A companion's bite turns the monster on the companion for a while. A boss is not so easily led.
  function provoke(e, by, time) {
    if (e.def.boss) return;
    if (e.foe !== by) { e.foe = by; e.near = false; }
    e.pickT = time;
  }
  // Only so many can get at one target at once: its `room`. A brawler that finds no room paces round
  // the fight until a place opens.
  function press(e, tg, dt) {
    const d = dist(e, tg), ring = RING + tg.r + e.r;
    if (e.near) e.near = d < ring + 1.5; // knocked away or left behind: the place is free again
    else if (d < ring + .6) {
      e.near = World.run.ents.filter(o => o.near && o.foe === tg && !o.dead).length < tg.room;
      if (!e.near) {
        const a = Math.atan2(e.y - tg.y, e.x - tg.x) + (e.id % 2 ? .5 : -.5);
        moveTo(e, tg.x + Math.cos(a) * ring, tg.y + Math.sin(a) * ring, dt, e.spd * .55);
        return faceTo(e, tg);
      }
    }
    melee(e, tg, dt, o => hit(e, o));
  }

  /* ---------- fighting ---------- */
  function hit(e, tg) {
    const def = e.def;
    const land = o => {
      const dealt = hurt(o, e.dmg * rand(.9, 1.1), { from: e, kb: def.slam ? 5 : 2, by: e.kind });
      if (!dealt) return;
      if (def.chill) o.chill = 2.5;
      if (def.burns) ignite(o, e.dmg * .25, 2, e.kind);
      if (def.steal || e.elite === 'vampiric') heal(e, dealt * (def.steal || .6) * 3, 'steal');
      if (o.thorns) hurt(e, o.thorns, { from: o, kb: 1, src: 'art', by: 'thorns' });
    };
    if (!def.slam) return land(tg);
    const r = def.slam * (e.scale > 1.5 ? 1.5 : 1);
    emit('slam', e.x, e.y, r);
    for (const o of [...World.run.ents]) if (o.team === 0 && o.target && !o.dead && dist(e, o) < r + o.r) land(o);
  }
  // A bat never stands and trades blows. It wheels round its target, dives straight through it, and
  // comes round for another pass.
  function swoop(e, tg, dt) {
    const v = e.dive;
    if (v) {
      e.x += v.dx * v.spd * dt; e.y += v.dy * v.spd * dt; e.moving = true;
      v.left -= v.spd * dt;
      if (!v.bit && !v.tg.dead && dist(e, v.tg) < e.r + v.tg.r + .3) { v.bit = true; hit(e, v.tg); }
      if (v.left <= 0) { e.dive = null; e.atkT = e.atk; }
      return;
    }
    const d = dist(e, tg);
    if (d > 3.4) return moveTo(e, tg.x, tg.y, dt);
    if (e.atkT <= 0) {
      faceTo(e, tg);
      e.dive = { tg, dx: Math.cos(e.face), dy: Math.sin(e.face), spd: e.spd * 2.2, left: d + rand(1.6, 2.2), bit: false };
      e.swing = .3;
      return emit('dive', e);
    }
    const a = Math.atan2(e.y - tg.y, e.x - tg.x) + (e.id % 2 ? .7 : -.7);
    moveTo(e, tg.x + Math.cos(a) * 2.8, tg.y + Math.sin(a) * 2.8, dt);
  }
  function startCharge(e, tg) {
    faceTo(e, tg);
    const dx = Math.cos(e.face), dy = Math.sin(e.face);
    e.ch = { phase: 'aim', t: .8, dx, dy, hit: new Set() };
    e.moving = false;
    World.run.zones.push({ type: 'line', x: e.x, y: e.y, dx, dy, len: 9, w: e.r + .35, t: .8, max: .8, hits: 0 });
  }
  function chargeStep(e, dt) {
    const c = e.ch;
    c.t -= dt;
    if (c.phase === 'aim') { if (c.t <= 0) { c.phase = 'dash'; c.t = .55; emit('dash', e); } return; }
    e.x += c.dx * 16 * dt; e.y += c.dy * 16 * dt; e.moving = true;
    for (const o of [...World.run.ents]) {
      if (o.team !== 0 || !o.target || o.dead || c.hit.has(o) || dist(e, o) > e.r + o.r + .3) continue;
      c.hit.add(o);
      hurt(o, e.dmg * 1.8, { from: e, kb: 9, by: e.kind });
    }
    const out = Math.abs(e.x) > ARENA.x - e.r || Math.abs(e.y) > ARENA.y - e.r;
    if (c.t > 0 && !out) return;
    e.ch = null; e.stun = e.def.boss ? .7 : 1.3; e.chT = 5; e.atkT = 1;
    if (out) emit('slam', e.x, e.y, 1.2);
  }
  function bossMove(e, tg) {
    const R = World.run, [move, kind, count] = e.def.moves[e.moveI++ % e.def.moves.length].split(':');
    emit('bossmove', e, move);
    if (move === 'summon') {
      if (monsters().length < 9) for (let n = 0; n < +count; n++) spawn(MONSTERS[kind], e.x + rand(-2.2, 2.2), e.y + rand(-2.2, 2.2), { pop: true, noLoot: true });
    } else if (move === 'slam') {
      telegraph(e.x, e.y, 3.4, 1, e.dmg * 1.6, { by: e.kind });
      e.cast = { t: 1, fn: () => emit('slam', e.x, e.y, 3.4) };
    } else if (move === 'barrage') {
      e.cast = { t: .5, fn: () => { for (let n = 0; n < 14; n++) shoot(e, tg, { dmg: e.dmg * .7, color: e.def.shot || [255, 240, 210], spread: n / 14 * Math.PI * 2, spd: 5.5 }); } };
    } else if (move === 'rain') {
      const marks = R.ents.filter(o => o.team === 0 && o.target && !o.dead);
      for (let n = 0; n < 5; n++) {
        const o = marks[n % marks.length], near = n < marks.length ? 0 : 2.6;
        telegraph(o.x + rand(-near, near), o.y + rand(-near, near), 1.6, 1.1 + n * .12, e.dmg * 1.2, { by: e.kind });
      }
    } else if (move === 'nova') {
      telegraph(e.x, e.y, 4.6, 1.3, e.dmg * 1.2, { stun: 1.2, fx: 'frost', by: e.kind });
      e.cast = { t: 1.3, fn: () => {} };
    } else if (move === 'blink') {
      emit('blink', e.x, e.y);
      const p = freeSpot(5);
      e.x = p.x; e.y = p.y;
      emit('blink', e.x, e.y);
      e.cast = { t: .45, fn: () => { for (let n = 0; n < 10; n++) shoot(e, tg, { dmg: e.dmg * .6, color: e.def.shot, spread: n / 10 * Math.PI * 2, spd: 5.5 }); } };
    } else if (move === 'charge') {
      startCharge(e, tg);
    } else if (move === 'rays') {
      const a = Math.atan2(tg.y - e.y, tg.x - e.x);
      for (let n = -2; n <= 2; n++) ray(e.x, e.y, a + n * .5, 14, .55, 1.1, e.dmg * 1.3, 0, { by: e.kind, color: e.def.shot });
      e.cast = { t: 1.1, fn: () => {} };
    }
  }
  // A leap across the room. The ground it will land on is marked as it leaves, and erupts as it lands.
  function leap(e, tg) {
    e.leap = { x: e.x, y: e.y, tx: tg.x, ty: tg.y, t: 0, time: .75 };
    faceTo(e, tg);
    telegraph(tg.x, tg.y, 1.5, .75, e.dmg * 1.5, { by: e.kind });
    emit('dive', e);
  }
  function soar(e, dt) {
    const v = e.leap, p = Math.min(1, (v.t += dt) / v.time);
    e.x = v.x + (v.tx - v.x) * p; e.y = v.y + (v.ty - v.y) * p; e.z = Math.sin(p * Math.PI) * 2.2; e.moving = true;
    if (p >= 1) { e.leap = null; e.z = 0; e.leapT = e.def.leap; e.atkT = .6; }
  }
  // It gives what it has to every monster near it, and keeps to the middle of them. Alone, it fights.
  function radiate(e, tg, dt) {
    const others = monsters().filter(o => o !== e && o.def.ai !== 'aura');
    if (!others.length) return press(e, tg, dt);
    let x = 0, y = 0;
    for (const o of others) { x += o.x; y += o.y; if (dist(e, o) < e.def.reach + o.r) o[e.def.aura] = .3; }
    x /= others.length; y /= others.length;
    if (hyp(x - e.x, y - e.y) > 1.4) moveTo(e, x, y, dt);
  }
  function think(e, dt) {
    const R = World.run, def = e.def;
    if (def.guard && (e.guardT -= dt) <= 0) {
      e.guardT = def.guard;
      if ((e.shield || 0) < GUARD) { e.shield = GUARD; emit('guard', e); }
    }
    if (def.enrage && !e.enraged && e.hp < e.maxHp * def.enrage) { e.enraged = true; e.moveCd *= .6; e.spd *= 1.25; emit('enrage', e); }
    if (def.phase) {
      e.phaseT -= dt;
      if (e.phaseT <= 0) { e.phased = !e.phased; e.phaseT = e.phased ? 1.4 : 2.6; emit('phase', e); }
    }
    if (def.trail || e.elite === 'molten') { // a molten kind burns only where it dies
      e.trailT = (e.trailT || 0) - dt;
      if (e.trailT <= 0 && e.moving) { e.trailT = .55; burnGround(e.x, e.y, .8 * Math.min(1.6, e.scale), 2.6, e.dmg * .3, 0, e.kind, .3); }
    }
    const tg = target(e, dt);
    e.moving = false;
    if (!tg) return;
    if (e.ch) return chargeStep(e, dt);
    if (e.leap) return soar(e, dt);
    const d = dist(e, tg);
    // ranged attackers share one wind-up
    const volley = fire => {
      if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) { e.atkT = e.atk; fire(); } return; }
      if (d > e.range) return moveTo(e, tg.x, tg.y, dt);
      faceTo(e, tg);
      if (e.atkT <= 0) { e.wind = .4; e.swing = .55; }
    };
    switch (def.ai) {
      case 'melee':
        if (def.swoop) return swoop(e, tg, dt);
        if (e.phased) { if (d > 1.3) moveTo(e, tg.x, tg.y, dt); return; }
        if (def.blink) {
          e.blinkT -= dt;
          if (e.blinkT <= 0 && d > 1.6) {
            emit('blink', e.x, e.y);
            e.x = tg.x - Math.cos(tg.face) * 1.1; e.y = tg.y - Math.sin(tg.face) * 1.1;
            emit('blink', e.x, e.y);
            e.blinkT = def.blink; e.atkT = .25;
          }
        }
        return press(e, tg, dt);
      case 'ranged':
        return volley(() => { const n = def.burst || 1; for (let k = 0; k < n; k++) shoot(e, tg, { dmg: e.dmg, color: def.shot, chill: def.shotChill, spread: (k - (n - 1) / 2) * .3 }); });
      case 'caster':
        return volley(() => {
          telegraph(tg.x, tg.y, 1.7, 1.1, e.dmg, { by: e.kind });
          for (let k = 1; k < (def.volley || 1); k++) telegraph(tg.x + rand(-3, 3), tg.y + rand(-3, 3), 1.7, 1.1 + k * .15, e.dmg, { by: e.kind });
        });
      case 'beam':
        if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) e.atkT = e.atk; return; }
        if (d > e.range) return moveTo(e, tg.x, tg.y, dt);
        faceTo(e, tg);
        if (e.atkT <= 0) { e.wind = 1; e.swing = 1.1; ray(e.x, e.y, e.face, 13, .45, 1, e.dmg, 0, { by: e.kind, color: def.shot }); }
        return;
      case 'leaper':
        if ((e.leapT = (e.leapT == null ? def.leap * .5 : e.leapT) - dt) <= 0 && e.wind <= 0 && d > 2.5 && d < 9) return leap(e, tg);
        return press(e, tg, dt);
      case 'aura':
        return radiate(e, tg, dt);
      case 'healer':
        if (def.mass) return volley(() => {
          const hurtOnes = monsters().filter(o => o !== e && o.hp < o.maxHp);
          if (!hurtOnes.length) return shoot(e, tg, { dmg: e.dmg, color: def.shot });
          for (const o of hurtOnes) { heal(o, o.maxHp * (o.def.boss ? .02 : .1), e.kind); emit('beam', e, o, def.shot); }
        });
        return volley(() => {
          const hurtOnes = monsters().filter(o => o !== e && o.hp < o.maxHp && dist(e, o) < 9).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
          if (!hurtOnes.length) return shoot(e, tg, { dmg: e.dmg, color: def.shot });
          heal(hurtOnes[0], hurtOnes[0].maxHp * (hurtOnes[0].def.boss ? .03 : .16), e.kind);
          emit('beam', e, hurtOnes[0], def.shot);
        });
      case 'bomber':
        if (e.fuse > 0) { e.fuse -= dt; if (e.fuse <= 0) { e.fused = true; e.hp = 0; die(e); } return; }
        if (d < 1.2 + tg.r) { e.fuse = .8; emit('fuse', e); return; }
        return moveTo(e, tg.x, tg.y, dt);
      case 'charger':
        e.chT = (e.chT || 0) - dt;
        if (e.chT <= 0 && d < 8 && d > 2.5) return startCharge(e, tg);
        return press(e, tg, dt);
      case 'spawner':
        if (e.atkT > 0) return;
        e.atkT = e.atk;
        if (monsters().length < 14 && R.ents.filter(o => o.parent === e.id && !o.dead).length < 4) {
          spawn(MONSTERS[def.spawns], e.x + rand(-1, 1), e.y + rand(-1, 1), { pop: true, noLoot: true, parent: e.id });
          e.swing = .4;
        }
        return;
      case 'boss':
        if (e.cast) { e.cast.t -= dt; if (e.cast.t <= 0) { const fn = e.cast.fn; e.cast = null; fn(); } return; }
        e.moveT -= dt;
        if (e.moveT <= 0) { e.moveT = e.moveCd; return bossMove(e, tg); }
        return melee(e, tg, dt, o => hit(e, o));
    }
  }

  /* ---------- dying ---------- */
  World.onDeath(e => {
    if (e.team !== 1) return;
    const R = World.run, def = e.def;
    if (def.rise && !e.risen && !R.bossDown) { // it gets up once
      Object.assign(e, { risen: true, dead: false, hp: Math.round(e.maxHp * .5), stun: 1.2, burn: 0 });
      return emit('raise', e);
    }
    emit('die', e);
    R.kills++;
    if (!e.noLoot) {
      const lucky = R.H.jackpot && chance(JACKPOT.chance);
      const g = Math.max(1, Math.round(e.gold * goldMul(R.floor) * R.H.goldBonus * (lucky ? JACKPOT.worth : 1)));
      R.carried += g;
      emit('coin', e, g, lucky);
    }
    if (R.bossDown) return; // swept away with its boss: no parting shots
    if (def.ai === 'bomber') boom(e.x, e.y, 2.3, e.dmg, e.fused ? 'both' : 1, { kb: 6, self: e, by: e.kind });
    if (e.elite === 'molten') burnGround(e.x, e.y, 1.5, 4, e.dmg * .3, 0, e.kind);
    else if (def.molten) burnGround(e.x, e.y, 1.2, 2.5, e.dmg * .2, 0, e.kind); // a kind that always burns where it dies burns smaller and shorter
    if (def.split) for (const s of [-1, 1]) spawn(MONSTERS[def.split], e.x + s * .5, e.y - s * .4, { pop: true, plain: true });
    if (!def.boss) return;
    R.bossDown = true; R.queue = [];
    for (const o of [...R.ents]) if (o.team === 1 && !o.dead) { o.noLoot = true; o.hp = 0; die(o); }
    R.bossDown = false;
    emit('bossdead', e);
  });
  return { beginFloor, arrive, think, provoke };
})();
