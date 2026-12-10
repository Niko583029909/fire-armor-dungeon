'use strict';
// The hero's side of the rules: who he fights, his sword, his lunge and his arts.
const Hero = (() => {
  const { emit, rand, chance, pick, hyp, dist, turn, monsters, thickest, mk, hurt, heal, boom, moveTo, faceTo, pickEnemy, erupt } = World;
  const VORTEX = 7; // how far the Vortex reaches
  const LUNGE = { near: 2.4, far: 10, walk: 3.2, speed: 20, time: .7 }; // walk: he lunges at an ordinary foe only when it is this far off

  function enter() {
    const H = World.run.H;
    return mk({ kind: 'hero', team: 0, r: .45, hp: H.hp, maxHp: H.hp, dmg: H.dmg, spd: 4.6, atk: H.atk, range: 1.1, atkT: .3, room: 4, dodge: H.dodge, thorns: H.dmg * H.thorns, shield: H.aegis });
  }

  /* ---------- arts: they go off on their own ---------- */
  function ward(h) {
    const R = World.run, H = R.H;
    R.cd.nova = H.novaCd;
    emit('nova', h, 3.8);
    for (const e of monsters()) {
      if (dist(h, e) > 3.8 + e.r) continue;
      hurt(e, H.dmg * H.novaDmg, { from: h, kb: 2, src: 'frost', by: 'nova' });
      if (!e.dead) e.freeze = Math.max(e.freeze, H.novaTime * (e.def.boss ? .4 : 1));
    }
  }
  function arts(h, dt) {
    const R = World.run, H = R.H, cd = R.cd;
    cd.nova -= dt; cd.lunge -= dt;
    if (H.whirl && (cd.whirl -= dt) <= 0) {
      const near = monsters().filter(e => !e.falling && dist(h, e) < (H.vortex ? VORTEX : H.whirlReach) + e.r);
      if (near.length) {
        cd.whirl = H.whirlCd; h.spin = .45;
        if (H.vortex) { // dragged in to arm's length before the blades come round; they are left standing there
          emit('vortex', h, near.map(e => [e.x, e.y]));
          for (const e of near) {
            const d = dist(h, e) || 1, to = 1.5 + e.r;
            if (d > to && e.spd > 0 && !e.def.boss) { e.x = h.x + (e.x - h.x) / d * to; e.y = h.y + (e.y - h.y) / d * to; e.ch = e.leap = e.dive = null; e.z = e.hover; }
          }
        }
        emit('whirl', h, H.whirlReach);
        for (const e of near) if (dist(h, e) < H.whirlReach + e.r) hurt(e, H.dmg * H.whirlDmg, { from: h, kb: H.vortex ? 1.5 : 8, src: 'art', by: 'whirl' });
      }
    }
    if (H.lance && (cd.lance -= dt) <= 0) {
      let tg = null;
      for (const e of monsters()) if (!e.falling && !e.phased && (!tg || e.hp > tg.hp)) tg = e;
      if (tg) {
        cd.lance = H.lanceCd;
        emit('lance', tg);
        const dmg = H.dmg * H.lanceDmg;
        hurt(tg, dmg, { from: h, kb: 0, src: 'art', by: 'lance' });
        boom(tg.x, tg.y, 1.8, dmg * .25, 1, { self: tg, kb: 3, burn: dmg * .05, fx: 'gold', src: 'art', by: 'lance' });
      }
    }
    if (H.still && (cd.still -= dt) <= 0) {
      const crowd = monsters().filter(e => !e.falling);
      if (crowd.length >= 3 || crowd.some(e => e.def.boss)) {
        cd.still = H.stillCd;
        emit('still', h);
        for (const e of crowd) e.freeze = Math.max(e.freeze, H.stillTime * (e.def.boss ? .4 : 1));
      }
    }
    if (H.meteor && (cd.meteor -= dt) <= 0) {
      const marks = monsters().filter(e => !e.falling);
      if (marks.length) {
        cd.meteor = H.meteorCd;
        if (H.supernova && ++R.stars % 4 === 0) {
          const tg = thickest(marks, 4.2), dmg = H.dmg * H.meteorDmg * 3;
          erupt('meteor', tg.x, tg.y, 4.2, 1.1, dmg, 1, { kb: 9, burn: dmg * .15, fx: 'meteor', src: 'art', by: 'meteor' });
        }
        // the first falls on the thickest of the crowd, the rest scatter over it
        for (let k = 0; k < H.meteor; k++) {
          const tg = k ? pick(marks) : thickest(marks, 2.1), off = k ? 1 : 0, t = .85 + k * .2;
          erupt('meteor', tg.x + rand(-off, off), tg.y + rand(-off, off), 2.1, t, H.dmg * H.meteorDmg, 1, { kb: 6, burn: H.dmg * H.meteorDmg * .15, fx: 'meteor', src: 'art', by: 'meteor' });
        }
      }
    }
    if (H.blades) {
      R.bladeA += dt * 3.2;
      R.bladeR = bladeReach(H, R.t);
      for (let k = 0; k < H.blades; k++) {
        const a = R.bladeA + k / H.blades * Math.PI * 2, bx = h.x + Math.cos(a) * R.bladeR, by = h.y + Math.sin(a) * R.bladeR;
        for (const e of monsters()) {
          if (e.bladeT > 0 || e.falling || hyp(e.x - bx, e.y - by) > e.r + .55) continue;
          e.bladeT = .45;
          hurt(e, H.dmg * H.bladeDmg, { from: h, kb: 1, src: 'blade', by: 'blades' });
        }
      }
    }
  }
  World.onHurt(e => {
    const R = World.run, H = R.H;
    if (e !== R.hero) return;
    if (H.nova && R.cd.nova <= 0) ward(e);
    if (H.wind && !R.winded && e.hp < e.maxHp * .3) { R.winded = true; emit('wind', e); heal(e, e.maxHp * .4, 'wind'); }
  });

  /* ---------- the sword ---------- */
  function strike(h, echo) {
    const H = World.run.H;
    let tg = h.aim;
    if (!tg || tg.dead || dist(h, tg) > h.range + tg.r + 1) tg = pickEnemy(h, h.range + 1.6);
    if (!tg) return;
    const crit = chance(H.crit), dmg = H.dmg * rand(.9, 1.1) * (crit ? H.critMul : 1);
    let dealt = hurt(tg, dmg, { from: h, kb: crit ? H.critKb : 2.5, crit, src: 'sword', by: 'sword' });
    if (H.sunder > 1 && !tg.dead) tg.sunder = SUNDER_LASTS;
    if (H.cleave) for (const e of monsters()) {
      if (e === tg || e.falling || dist(h, e) > H.cleaveReach + e.r || turn(Math.atan2(e.y - h.y, e.x - h.x), h.face) > H.cleaveArc) continue;
      dealt += hurt(e, dmg * H.cleave, { from: h, kb: 2, src: 'sword', by: 'cleave' });
    }
    if (H.leech && dealt) heal(h, dealt * H.leech, 'leech');
    if (H.chain && dealt && chance(H.chainChance)) arc(h, tg, dmg * H.chainDmg);
    if (H.echo && !echo && chance(H.echo)) { emit('echo', h); strike(h, true); }
  }
  // lightning that jumps from the struck monster to the nearest it has not touched yet
  function arc(h, tg, dmg) {
    const seen = new Set([tg]);
    let from = tg;
    emit('bolt', h, tg);
    const H = World.run.H;
    for (let n = 0; n < H.chain; n++) {
      let next = null, best = 5.5;
      for (const e of monsters()) { const d = dist(from, e); if (!seen.has(e) && !e.phased && d < best) { best = d; next = e; } }
      if (!next) break;
      seen.add(next);
      emit('bolt', from, next);
      if (hurt(next, dmg, { from, kb: 1, src: 'bolt', by: 'chain' }) && H.overload && !next.dead) next.stun = Math.max(next.stun, H.overload * (next.def.boss ? .3 : 1));
      from = next;
    }
  }

  /* ---------- the lunge ---------- */
  // Who to dash at: the back-liner most worth silencing, or whoever he is after when it is a long walk away.
  function lungeMark(h, foe) {
    let best = null, score = -1e9;
    for (const e of monsters()) {
      const d = dist(h, e), want = BACK_LINE[e.def.ai];
      if (!want || e.falling || e.phased || d < LUNGE.near || d > LUNGE.far) continue;
      if (want * 4 - d > score) { score = want * 4 - d; best = e; }
    }
    const d = dist(h, foe);
    return best || (d > LUNGE.walk && d < LUNGE.far && !foe.phased ? foe : null);
  }
  function lunge(h, tg) {
    h.dash = { tg, x: h.x, y: h.y, left: LUNGE.time, cut: new Set([tg]) };
    faceTo(h, tg);
    emit('lunge', h, tg);
  }
  function dash(h, dt) {
    const R = World.run, H = R.H, v = h.dash, tg = v.tg, reach = h.range + tg.r;
    v.left -= dt;
    if (!tg.dead && v.left > 0 && dist(h, tg) > reach) {
      moveTo(h, tg.x, tg.y, dt, LUNGE.speed);
      if (H.rush) for (const e of monsters()) {
        if (v.cut.has(e) || e.falling || dist(h, e) > e.r + 1.4) continue;
        v.cut.add(e);
        hurt(e, H.dmg * H.rush, { from: h, kb: 3, src: 'sword', by: 'rush' });
      }
      return;
    }
    h.dash = null; R.cd.lunge = H.lungeCd;
    emit('lunged', h, v.x, v.y);
    if (H.quake) boom(h.x, h.y, 2.8, H.dmg * 2, 1, { kb: 5, stun: 1, fx: 'dust', src: 'sword', by: 'rush' });
    if (tg.dead || dist(h, tg) > reach + .5) return;
    h.foe = h.aim = tg; h.swing = .24;
    faceTo(h, tg);
    emit('swing', h);
    strike(h);
    h.atkT = H.atk * .6;
  }

  /* ---------- deciding ---------- */
  // He fights the nearest, and stays on it until it falls or something else gets a good deal closer.
  function choose(h) {
    const near = pickEnemy(h), foe = h.foe;
    return near && foe && !foe.dead && !foe.falling && !foe.phased && dist(h, foe) < dist(h, near) + 1 ? foe : near;
  }
  function think(h, dt) {
    const R = World.run, H = R.H;
    arts(h, dt);
    if (R.t < R.surgeEnd) h.atkT -= dt * SURGE.each * R.surge; else R.surge = 0;
    if (h.spin > 0) h.spin -= dt;
    if (h.dash) return dash(h, dt);
    if (h.wind > 0) {
      h.wind -= dt;
      if (h.wind <= 0) { strike(h); h.atkT = H.atk * (h.chill > 0 ? 1.5 : 1); }
      return;
    }
    const foe = h.foe = choose(h);
    h.moving = false;
    if (!foe) return;
    const mark = H.lunge && R.cd.lunge <= 0 && lungeMark(h, foe);
    if (mark) return lunge(h, mark);
    if (dist(h, foe) > h.range + foe.r) return moveTo(h, foe.x, foe.y, dt);
    faceTo(h, foe);
    if (h.atkT <= 0) { h.wind = .1; h.swing = .24; h.aim = foe; emit('swing', h); }
  }
  // A new floor: he stands at the foot of the stairs with nothing in hand, his shield whole again.
  function arriveAt(x, y) {
    const R = World.run;
    Object.assign(R.hero, { x, y, kx: 0, ky: 0, burn: 0, chill: 0, dash: null, foe: null, aim: null, wind: 0, shield: Math.max(R.hero.shield || 0, R.H.aegis) });
    R.winded = false;
  }

  World.onDeath(e => {
    const R = World.run;
    if (e.team === 1 && e.dead && R.H.surge) { R.surge = Math.min(R.H.surge, R.surge + 1); R.surgeEnd = R.t + SURGE.lasts; }
    if (e !== R.hero) return;
    if (R.revives > 0) {
      R.revives--;
      Object.assign(e, { dead: false, hp: Math.round(e.maxHp * .5), burn: 0, chill: 0 });
      emit('revive', e);
      return boom(e.x, e.y, 6, R.H.dmg * 4, 1, { kb: 10, fx: 'phoenix', burn: R.H.dmg * .4, src: 'art', by: 'feather' });
    }
    R.phase = 'dying'; R.dieT = 1.6;
    emit('dead', e);
  });
  return { enter, think, arriveAt };
})();
