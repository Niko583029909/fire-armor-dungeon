'use strict';
// The parts a creature is built from and the ways they move: balls and tapered limbs in the creature's
// own frame, eyes, feet that stay where they are put, things dragged behind, a person who walks and
// swings, a beast on four legs. A game poses these from its creatures' state (see game/creatures.js).
// A creature is anything with x, y, z, face and scale; anim, moving, swing, flash, dash and dead are
// read where they matter.
const Body = (() => {
  const WHITE = C(255, 255, 255), ICE = C(170, 214, 244), DARK = C(30, 28, 36), BONE = C(228, 222, 202), STEEL = C(196, 204, 214);
  const GOLD = C(244, 196, 64), RED = C(214, 66, 56);
  const col = c => C(c[0], c[1], c[2]);
  const shade = (c, k) => C(clamp(c[0] * k | 0, 0, 255), clamp(c[1] * k | 0, 0, 255), clamp(c[2] * k | 0, 0, 255));

  // local frame: a forward, b sideways, c up, scaled by the creature's size
  function frame(e, lift = 0) {
    const k = e.scale || 1, fx = Math.cos(e.face), fy = Math.sin(e.face);
    return (a, b, c) => [e.x + (fx * a - fy * b) * k, e.y + (fy * a + fx * b) * k, e.z + lift + c * k];
  }
  const ball = (p, r, c, mode = 'solid') => { sphere(p[0], p[1], p[2], r, c, mode); pendingShadows.push(p, r, p, r); };
  const limb = (a, b, r0, r1, c) => dynamicAdd(a, b, r0, r1, () => c);
  // Eyes are painted on the skin once it is drawn, a hair nearer the camera than where they sit, so the skin
  // closing over the face cannot swallow them.
  const marks = [], PROUD = .16, TOWARD = [COS / R2, COS / R2, SIN];
  const eyes = (P, k, a, b, c, r = .06) => { marks.push(P(a, b, c), r * k, P(a, -b, c), r * k); };
  function paintMarks() {
    for (let n = 0; n < marks.length; n += 2) { const p = marks[n]; sphere(p[0] + TOWARD[0] * PROUD, p[1] + TOWARD[1] * PROUD, p[2] + TOWARD[2] * PROUD, marks[n + 1], DARK, 'solid'); }
    marks.length = 0;
  }
  const stride = e => (e.moving ? Math.sin(e.anim * 9) : 0);
  // 0 at rest, rising to 1 through a strike's wind-up and follow-through
  const strike = (e, span = .4) => clamp(e.swing / span, 0, 1);

  function crown(P, k, z) {
    for (let n = 0; n < 5; n++) { const a = n * 1.2566; ball(P(Math.cos(a) * .2, Math.sin(a) * .2, z), .075 * k, GOLD, 'gloss'); }
    ball(P(0, 0, z - .06), .17 * k, GOLD);
  }

  /* ---------- people ---------- */
  const ease = t => t * t * (3 - 2 * t), out = t => 1 - (1 - t) * (1 - t), mix = (a, b, t) => a + (b - a) * t;
  // Where a blow is from its start (0) to its end (1), and when in it the blow lands. A swing is counted down
  // by the sim; the wind-up is the part before the hit.
  let timing = () => ({ wind: .25, span: .4 }); // how long a creature's blow takes: the game says (set timing)
  function blow(e) {
    if (!(e.swing > 0)) return null;
    const { wind, span } = timing(e);
    return { t: 1 - e.swing / span, hit: wind / span };
  }
  // A swing in three beats: draw back and coil, snap through, then settle back into guard. Each beat gives the
  // pose it ends on; between beats the body eases from one to the next.
  // blade is the angle the weapon is held at, on the arm's own scale (0 down, PI/2 forward, PI up): in guard the
  // hand is low in front and the blade stands up and forward of it; it goes back over the shoulder to coil
  const GUARD = { armR: 1.05, blade: 2.5, twist: 0, lean: .06, crouch: .08, stance: .2, reachR: .3 };
  const COIL = { armR: 3, blade: 3.9, twist: .85, lean: -.1, crouch: .2, stance: .28, reachR: .5 };
  const CUT = { armR: .55, blade: 1.25, twist: -.75, lean: .28, crouch: .14, stance: .42, reachR: .2 };
  const CARRY = 2.55; // the blade's angle when nothing is happening: up, tipped a little forward
  function slash(b) {
    const strike = Math.min(.95, b.hit + .14), [from, to, f] = b.t < b.hit ? [GUARD, COIL, out(b.t / b.hit)]
      : b.t < strike ? [COIL, CUT, (b.t - b.hit) / (strike - b.hit)] : [CUT, GUARD, ease((b.t - strike) / (1 - strike))];
    const pose = {};
    for (const key in GUARD) pose[key] = mix(from[key], to[key], f);
    return pose;
  }
  // The body's own motion under whatever the arms are doing: a step and a bob when walking, a breath at rest,
  // a flinch away from a blow.
  function carriage(e) {
    const step = stride(e), walk = e.moving ? 1 : 0;
    return {
      z: e.z + walk * Math.abs(step) * .07 * e.scale,
      stance: .12 + step * .3, armL: walk ? -step * .5 : .3, twist: step * .14,
      lean: walk * .14, crouch: 0, rise: walk ? 0 : Math.sin(e.anim * 2.4) * .025,
    };
  }
  // Feet that stay where they are put. Each foot has a home spot on the floor under the body; when the body
  // has carried that spot too far from the foot, the foot lifts and steps to a little ahead of it. A foot waits
  // while one of its rivals is in the air, unless the body is getting away. Kept by the drawing, by the clock
  // of the run, so the sim never knows.
  const gaits = new WeakMap();
  const PAIR = [[1], [0]], TROT = [[1, 2], [0, 3], [0, 3], [1, 2]]; // rivals: the other foot; the feet off this one's diagonal
  let NOW = 0; // the clock the drawing is at
  const jumped = (e, s, now) => now < s.at || now - s.at > .5 || Math.hypot(e.x - s.x, e.y - s.y) > 3; // kept motion no longer follows on
  function steps(e, homes, rivals, reach, lift) {
    const now = NOW;
    let g = gaits.get(e);
    if (!g || g.f.length !== homes.length || jumped(e, g, now)) gaits.set(e, g = { at: now, x: e.x, y: e.y, vx: 0, vy: 0, f: homes.map(h => ({ x: h[0], y: h[1], from: null, t: 1 })) });
    const dt = now - g.at;
    if (dt > 0) { const a = Math.min(1, dt * 12); g.vx = mix(g.vx, (e.x - g.x) / dt, a); g.vy = mix(g.vy, (e.y - g.y) / dt, a); }
    g.at = now; g.x = e.x; g.y = e.y;
    const time = clamp(.5 / (Math.hypot(g.vx, g.vy) + .01), .09, .18);
    g.f.forEach((f, n) => {
      if (f.from) {
        f.t = Math.min(1, f.t + dt / time);
        if (f.t >= 1) f.from = null;
        return;
      }
      const h = homes[n], off = Math.hypot(f.x - h[0], f.y - h[1]);
      if (off > reach && (off > reach * 2.5 || !rivals[n].some(r => g.f[r].from))) {
        f.from = [f.x, f.y]; f.t = 0;
        f.x = h[0] + g.vx * time * .9; f.y = h[1] + g.vy * time * .9; // land ahead, so the next step is not due at once
      }
    });
    return g.f.map(f => {
      if (!f.from) return [f.x, f.y, e.z];
      const u = ease(f.t);
      return [mix(f.from[0], f.x, u), mix(f.from[1], f.y, u), e.z + Math.sin(f.t * Math.PI) * lift];
    });
  }
  // a person's two feet: the right one back, the left one forward, by how wide the stance is
  function feet(e, yaw, pose) {
    const k = e.scale, fx = Math.cos(yaw), fy = Math.sin(yaw), st = pose.stance;
    const home = side => [e.x + (fx * (side > 0 ? -st * .6 : st) - fy * side * .2) * k, e.y + (fy * (side > 0 ? -st * .6 : st) + fx * side * .2) * k];
    return steps(e, [home(1), home(-1)], PAIR, .32 * k, .28 * k);
  }
  // Something dragged behind: a tail, a ghost's train. Each link drifts toward where it would rest, the far
  // ones more slowly, and is then kept its length from the link before. So it trails when the body moves and
  // swings wide when the body turns.
  const trails = new WeakMap();
  function trail(e, root, rests, stiff = 16, name = 'tail') { // name tells apart two things dragged by one body
    const now = NOW;
    let all = trails.get(e);
    if (!all) trails.set(e, all = {});
    let s = all[name];
    if (!s || s.p.length !== rests.length || jumped(e, s, now)) s = all[name] = { at: now, p: rests.map(r => r.slice()) };
    const dt = now - s.at;
    s.at = now; s.x = e.x; s.y = e.y;
    let prev = root, prevRest = root;
    rests.forEach((rest, n) => {
      const p = s.p[n], pull = 1 - Math.exp(-dt * stiff / (1 + n * .6));
      for (let a = 0; a < 3; a++) p[a] += (rest[a] - p[a]) * pull;
      const len = Math.hypot(rest[0] - prevRest[0], rest[1] - prevRest[1], rest[2] - prevRest[2]);
      const d = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) || 1e-6;
      for (let a = 0; a < 3; a++) p[a] = prev[a] + (p[a] - prev[a]) * len / d;
      prev = p; prevRest = rest;
    });
    return s.p;
  }
  // tubes along a chain of points, thinning from r0 to r1
  function chain(points, r0, r1, c) {
    for (let n = 1; n < points.length; n++) limb(points[n - 1], points[n], mix(r0, r1, (n - 1) / (points.length - 1)), mix(r0, r1, n / (points.length - 1)), c);
  }
  function person(e, palette, o = {}) {
    const k = e.scale, b = blow(e), body = carriage(e);
    const arms = b && !o.cast ? slash(b) : { armR: o.armR != null ? o.armR : 1.75 };
    const pose = Object.assign({ scale: k, robe: o.robe, hood: o.hood }, body, arms);
    if (arms.lean != null) pose.lean += body.lean; // a flinch or a stride still shows through a swing
    if (arms.twist != null) pose.twist += body.twist;
    if (o.robe) pose.stance = 0;
    Object.assign(pose, o.pose);
    const hurt = e.flash > 0 && !e.dead ? e.flash / .12 : 0; // thrown back by a blow, whatever else it is doing
    pose.lean -= hurt * .35; pose.twist = (pose.twist || 0) - hurt * .25; pose.crouch += hurt * .18;
    const yaw = o.yaw != null ? o.yaw : e.face;
    if (!o.robe && !e.dash && !e.dead) pose.feet = feet(e, o.planted != null ? o.planted : yaw, pose);
    else gaits.delete(e);
    return Object.assign(figure(e.x, e.y, yaw, pose, palette, dynamicAdd), { pose });
  }
  // a weapon gripped in the right hand, at the angle given (on the arm's scale: PI/2 points it forward, PI up)
  function held(e, body, a, len, r, c, yaw = body.yaw) {
    const k = e.scale, h = body.handR;
    const tip = [h[0] + Math.cos(yaw) * Math.sin(a) * len * k, h[1] + Math.sin(yaw) * Math.sin(a) * len * k, h[2] - Math.cos(a) * len * k];
    dynamicAdd(h, tip, r * k, r * k * .6, () => c);
    return tip;
  }
  // A knight: plate banded in two steels, a full helm with the dark of its visor showing, mail on the arms and
  // legs. His colours are on the cape and the plume; the shield is plain wood.
  // a point's neighbours: forward, sideways and up from it, for a body turned to yaw
  function around(yaw, k) {
    const ux = Math.cos(yaw), uy = Math.sin(yaw);
    return (p, a, b, c) => [p[0] + (ux * a - uy * b) * k, p[1] + (uy * a + ux * b) * k, p[2] + c * k];
  }
  // two short legs under a round body, each standing where its foot was put
  function stand(e, P, wide, hip, r, c) {
    const k = e.scale, at = steps(e, [P(0, wide, 0), P(0, -wide, 0)], PAIR, .2 * k, .14 * k);
    [wide, -wide].forEach((b, n) => limb(P(0, b, hip), [at[n][0], at[n][1], at[n][2] + r * k * .8], r * k, r * k * .85, c));
  }
  function quad(e, o) {
    const k = e.scale, P = frame(e), c = o.color, low = shade(c, .78), lunge = strike(e) * .25;
    const hz = o.height, fx = Math.cos(e.face), fy = Math.sin(e.face);
    limb(P(-.42 + lunge, 0, hz), P(.36 + lunge, 0, hz + .05), o.girth * k, o.girth * k * .95, c);
    const hips = [[.3, .17], [.3, -.17], [-.38, .17], [-.38, -.17]];
    // in mid leap the legs stretch out fore and aft; on the ground each paw stays where it was put and the
    // leg folds down to it in three bones, the way a dog's does: elbow back in front, knee forward and hock back behind
    if (o.leap) gaits.delete(e);
    const paws = o.leap ? null : steps(e, hips.map(([a, b]) => P(a, b * 1.15, 0)), TROT, .2 * k, .15 * k);
    hips.forEach(([a, b], n) => {
      const hip = P(a + lunge, b, hz - .1);
      if (!paws) return limb(hip, P(a + Math.sign(a) * .34, b, hz - .22), .08 * k, .06 * k, low);
      const fore = a > 0, len = (hz - .1) * k, back = (fore ? .03 : .15) * k, way = fore ? -1 : 1;
      const paw = [paws[n][0], paws[n][1], paws[n][2] + .05 * k];
      const hock = [paw[0] - fx * back, paw[1] - fy * back, paw[2] + len * .32];
      const knee = bend(hip, hock, len * .45, len * .45, [fx * way, fy * way, 0]);
      limb(hip, knee, .09 * k, .075 * k, low); limb(knee, hock, .075 * k, .06 * k, low); limb(hock, paw, .06 * k, .06 * k, low);
    });
    const head = P(.66 + lunge, 0, hz + o.headUp);
    ball(head, o.head * k, c);
    return { P, head, lunge, hz };
  }
  return {
    WHITE, ICE, DARK, BONE, STEEL, GOLD, RED, col, shade, frame, ball, limb, marks, eyes, paintMarks, stride, strike, crown,
    ease, out, mix, blow, GUARD, CARRY, slash, carriage, steps, PAIR, TROT, feet, trail, chain, person, held, around, stand, quad,
    set clock(t) { NOW = t; }, // the time the drawing is at: set it before posing each creature
    // e => { wind, span }: seconds before a blow lands, and how long the sim counts e.swing down from
    set timing(fn) { timing = fn; },
  };
})();
