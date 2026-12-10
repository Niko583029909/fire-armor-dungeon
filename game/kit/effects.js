'use strict';
// The things that are seen for a moment and change nothing: sparks, numbers that float up, lightning,
// shockwaves on the floor, sweeps of a blade, coins, flashes of light, a shaking screen. It keeps them,
// moves them and draws them. What sets them off is the game's business.
const Effects = (() => {
  const parts = [], nums = [], bolts = [], rings = [], arcs = [], coins = [], pulses = [];
  // hush: the pale that falls when time stops. white: a light the whole picture rises into
  let shake = 0, flash = 0, hitstop = 0, hush = 0, white = 0, coinTarget = null, onCoin = () => {};
  let plenty = 1; // how many sparks a burst throws, against what it asks for
  const MAX_PARTS = 3200;
  let maxNums = 60; // how many floating numbers are kept at once: a game with a crowd on screen raises it (maxNumbers)
  const between = (a, b) => a + Math.random() * (b - a);
  const paint = c => rgb(c[0], c[1], c[2]);
  // Each is three colours: a spark, ring or bolt goes through them from first to last as it ages.
  const PAL = {
    fire: [[255, 240, 150], [255, 170, 60], [230, 80, 40]], dark: [[240, 180, 255], [190, 90, 230], [90, 40, 130]],
    frost: [[240, 250, 255], [160, 214, 250], [90, 150, 220]], meteor: [[255, 244, 190], [255, 150, 50], [120, 70, 60]],
    phoenix: [[255, 250, 200], [255, 190, 60], [255, 90, 40]], dust: [[214, 208, 196], [170, 164, 156], [120, 116, 114]],
    gold: [[255, 244, 170], [246, 200, 70], [190, 130, 40]], heal: [[214, 255, 200], [120, 230, 130], [60, 160, 90]],
    bolt: [[255, 255, 255], [150, 230, 255], [70, 140, 255]], bone: [[200, 255, 236], [120, 230, 200], [50, 130, 120]],
    howl: [[255, 255, 255], [196, 212, 255], [116, 132, 204]], steel: [[255, 255, 255], [255, 238, 176], [210, 172, 96]],
  };
  function clear() { parts.length = nums.length = bolts.length = rings.length = arcs.length = coins.length = pulses.length = 0; shake = flash = hitstop = hush = white = 0; }

  /* ---------- setting them off ---------- */
  function spark(x, y, z, vx, vy, vz, life, colors, o = {}) {
    if (parts.length >= MAX_PARTS) parts.shift();
    parts.push({ x, y, z, vx, vy, vz, life, max: life, colors, g: o.g == null ? 9 : o.g, size: o.size || 1, drag: o.drag || 0 });
  }
  function burst(x, y, z, n, pal, o = {}) {
    const colors = (Array.isArray(pal) ? pal : PAL[pal]).map(paint), spd = o.spd || 4;
    n = Math.round(n * plenty);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, s = between(.3, 1) * spd;
      spark(x, y, z, Math.cos(a) * s, Math.sin(a) * s, between(.2, 1) * (o.up == null ? spd : o.up), between(.5, 1) * (o.life || .6), colors, o);
    }
  }
  // a number that floats up from a point and fades
  function number(x, y, z, text, color, o = {}) {
    if (nums.length >= maxNums) nums.shift();
    nums.push({ x: x + between(-.3, .3), y: y + between(-.3, .3), z, text: String(text), color, t: 0, max: o.life || .8, scale: o.scale || 1 });
  }
  const ring = (x, y, r, pal, life = .4, width = .16) => rings.push({ x, y, r, colors: PAL[pal], t: 0, max: life, width });
  const pulse = (x, y, z, color, rad, life = .25) => pulses.push({ x, y, z, color, rad, t: 0, max: life });
  const kick = (amount, stop = 0) => { shake = Math.max(shake, amount); hitstop = Math.max(hitstop, stop); };

  /* ---------- moving them ---------- */
  function step(dt) {
    if (hush > 0) hush -= dt * .5;
    for (const p of parts) {
      p.life -= dt; p.vz -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -.4; p.vx *= .6; p.vy *= .6; }
    }
    for (const list of [nums, bolts, rings, arcs, pulses]) for (const o of list) o.t += dt;
    const keep = (list, test) => { let n = 0; for (const o of list) if (test(o)) list[n++] = o; list.length = n; };
    keep(parts, p => p.life > 0);
    for (const list of [nums, bolts, rings, arcs, pulses]) keep(list, o => o.t < o.max);
    for (const c of coins) { // a coin bounces where it fell, then flies to whoever collects it
      c.t += dt;
      if (c.t < c.wait || !coinTarget) {
        c.vz -= 22 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        if (c.z < .1) { c.z = .1; c.vz *= -.45; c.vx *= .6; c.vy *= .6; }
      } else {
        const dx = coinTarget.x - c.x, dy = coinTarget.y - c.y, dz = 1 - c.z, d = Math.hypot(dx, dy, dz), s = (8 + (c.t - c.wait) * 30) * dt;
        if (d < s + .3) { c.done = true; onCoin(); continue; }
        c.x += dx / d * s; c.y += dy / d * s; c.z += dz / d * s;
      }
    }
    keep(coins, c => !c.done && c.t < 4);
    shake *= Math.exp(-9 * dt);
    if (flash > 0) flash -= dt * 1.6;
  }

  /* ---------- drawing them, in the order a frame is built ---------- */
  // on the floor: shockwaves
  function drawRings() {
    for (const r of rings) {
      const k = r.t / r.max, rad = r.r * (.25 + .75 * ease(k)), inner = Math.max(0, 1 - r.width * 2 * (1 - k * .6) / Math.max(.4, rad));
      const c = r.colors[k < .3 ? 0 : k < .65 ? 1 : 2];
      floorCircle(r.x, r.y, rad, (i, ix, iy, nn) => { if (nn > inner * inner && (k < .6 || bayerAt(ix, iy) > k - .35)) mixPixel(i, c, .85); });
    }
  }
  // in the world, depth-tested against creatures and walls: coins, sparks, sweeps
  function drawWorld() {
    for (const c of coins) { plot(c.x, c.y, c.z, rgb(246, 200, 70), 2); plot(c.x, c.y, c.z + .1, rgb(255, 246, 180), 1); }
    for (const p of parts) {
      const k = 1 - p.life / p.max;
      plot(p.x, p.y, p.z, p.colors[k < .25 ? 0 : k < .65 ? 1 : 2], p.size);
    }
    for (const a of arcs) {
      const k = a.t / a.max, colors = PAL[a.pal], from = a.face - a.span, sweep = a.span * 2;
      const head = from + sweep * Math.min(1, k * 1.6), tail = from + sweep * Math.max(0, k * 1.6 - .7);
      for (let ang = tail; ang <= head; ang += .045) {
        const f = (ang - tail) / (head - tail + .001), c = paint(colors[f > .7 ? 0 : f > .35 ? 1 : 2]);
        for (let w = 0; w < 3; w++) plot(a.x + Math.cos(ang) * (a.r - w * .13), a.y + Math.sin(ang) * (a.r - w * .13), 1 + (a.full ? 0 : Math.sin((f - .5) * 2) * .25), c, f > .6 ? 2 : 1);
      }
    }
  }
  // over the picture, before any light is added
  function drawHush() {
    if (hush > 0) for (let i = 0; i < pix.length; i++) if (zb[i] > -1e8) mixPixel(i, [150, 190, 235], Math.min(.5, hush * .5));
  }
  // light thrown by what just happened. Many at once share it, so a busy fight glows and does not go white
  function drawPulses() {
    const dim = Math.min(1, 4 / pulses.length);
    for (const o of pulses) { const p = project(o.x, o.y, o.z), k = 1 - o.t / o.max; glow(p.sx, p.sy, o.rad * (.6 + .4 * k), o.color, .75 * k * dim); }
  }
  function drawBolts() {
    for (const b of bolts) {
      const k = b.t / b.max, A = project(...b.a), Bp = project(...b.b), colors = Array.isArray(b.pal) ? b.pal : PAL[b.pal];
      if (b.jag && k > .75 && Math.random() < .5) continue;
      const pts = [[A.sx, A.sy]], n = b.jag ? Math.max(3, Math.round(Math.hypot(Bp.sx - A.sx, Bp.sy - A.sy) / 9)) : 1;
      for (let s = 1; s < n; s++) pts.push([lerp(A.sx, Bp.sx, s / n) + between(-b.jag, b.jag), lerp(A.sy, Bp.sy, s / n) + between(-b.jag, b.jag)]);
      pts.push([Bp.sx, Bp.sy]);
      const dots = [];
      for (let s = 0; s < pts.length - 1; s++) lineDots(pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1], dots);
      const halo = [];
      for (const [x, y] of dots) halo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      drawDots(halo, paint(colors[k < .5 ? 1 : 2]));
      if (k < .7) drawDots(dots, paint(colors[0]));
    }
  }
  function drawNumbers() {
    for (const n of nums) {
      const k = n.t / n.max, p = project(n.x, n.y, n.z + .4 + ease(Math.min(1, k * 1.6)) * 1.3);
      if (k > .8 && (n.t * 30 | 0) % 2) continue;
      drawText(n.text, p.sx, p.sy - 5, n.color, n.scale);
    }
  }
  // last of all: the flash of a great blow, or the white
  function drawFlash() {
    const light = Math.max(Math.min(.85, flash), white);
    if (light > 0) for (let i = 0; i < pix.length; i++) if (zb[i] > -1e8) mixPixel(i, [255, 250, 230], light);
  }
  function takeHitstop(dt) { if (hitstop <= 0) return false; hitstop -= dt; return true; }
  const shakeOffset = () => (shake < .3 ? [0, 0] : [Math.round(between(-shake, shake)), Math.round(between(-shake, shake) * .7)]);
  return {
    PAL, between, paint, clear, spark, burst, number, ring, pulse, kick, step,
    bolts, arcs, coins, // a game adds to these itself: see what each is drawn from above
    drawRings, drawWorld, drawHush, drawPulses, drawBolts, drawNumbers, drawFlash, takeHitstop, shakeOffset,
    get flash() { return flash; }, set flash(k) { flash = k; }, set hush(k) { hush = k; }, set plenty(k) { plenty = k; },
    get numbers() { return nums.length; }, set maxNumbers(k) { maxNums = k; },
    whiteout(k) { white = clamp(k, 0, 1); },
    setCoinTarget(target, fn) { coinTarget = target; onCoin = fn || (() => {}); },
  };
})();
