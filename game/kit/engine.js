'use strict';
// Isometric pixel rasteriser: orthographic camera, depth buffer, colour ramps, shadows, edges, wind.
// Adapted from the Pixel Plays engine (MIT, Amir Mushich). See docs/THIRD-PARTY.md.
const W = 360, H = 280, S = 13;
const SIN = 0.5, COS = Math.sqrt(3) / 2, R2 = Math.SQRT2;
const OX = W / 2, OY = H / 2 + 14;
const SHADOW_X = 1.3, SHADOW_Y = -.12;
const image = {data: new Uint8ClampedArray(W * H * 4)};
const pix = new Uint32Array(image.data.buffer);
const zb = new Float32Array(W * H);
const bakedPix = new Uint32Array(W * H);
const bakedZ = new Float32Array(W * H);
const ground = new Uint8Array(W * H);
const shadowMask = new Uint8Array(W * H);
const staticShadow = new Uint8Array(W * H);
const groundZ = new Float32Array(W * H);
const kinds = new Uint8Array(W * H);
const KIND_NONE = 0, KIND_GRASS = 3;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
let COOL = [46, 38, 84];
const WARM = [255, 232, 180];
const SHOE = [226, 222, 212], BARK = [92, 74, 60];
let GRASS = [[34, 62, 50], [52, 88, 52], [82, 118, 54], [124, 146, 62], [168, 172, 76]];
const GRADIENT_Y = COS / (S * SIN), EDGE = .28;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const rgb = (r, g, b) => (255 << 24 | clamp(b | 0, 0, 255) << 16 | clamp(g | 0, 0, 255) << 8 | clamp(r | 0, 0, 255)) >>> 0;
// The page colour comes from the stylesheet (--paper), so the canvas and the page round it are one colour.
const PAPER_CSS = '#a8bc9a';
const PAPER = rgb(...[1, 3, 5].map(i => parseInt(PAPER_CSS.slice(i, i + 2), 16))), INK = rgb(28, 27, 25), SIGNAL = rgb(255, 214, 10);

// colours are cached by value, so a ramp is built once per colour
const colourCache = new Map();
function C(r, g, b) {
  const key = (r << 16) | (g << 8) | b;
  let c = colourCache.get(key);
  if (!c) { c = [r, g, b]; colourCache.set(key, c); }
  return c;
}
// hue-shifted ramp: shadows drift to the scene's cool tint, lights to warm yellow
let ramps = new WeakMap();
function rampOf(c) {
  let ramp = ramps.get(c);
  if (ramp) return ramp;
  const mix = (m, tint, k) => rgb(lerp(c[0] * m, tint[0], k), lerp(c[1] * m, tint[1], k), lerp(c[2] * m, tint[2], k));
  ramp = [mix(.4, COOL, .34), mix(.62, COOL, .18), mix(.84, COOL, .05), mix(1, WARM, 0), mix(1.1, WARM, .22)];
  ramps.set(c, ramp);
  return ramp;
}
function setAmbient(cool) { COOL = cool; ramps = new WeakMap(); }
const bayerAt = (ix, iy) => BAYER[(iy & 3) * 4 + (ix & 3)];
function tint(i, r, g, b) {
  const c = pix[i];
  pix[i] = rgb((c & 255) * r, (c >> 8 & 255) * g, (c >> 16 & 255) * b);
}
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = ease(x - ix), fy = ease(y - iy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), fx), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
}
function project(x, y, z) {
  const u = (x - y) / R2, v = (x + y) / R2;
  return { sx: OX + u * S, sy: OY + (v * SIN - z * COS) * S, d: v * COS + z * SIN };
}
function unproject(sx, sy) {
  const u = (sx - OX) / S, v = (sy - OY) / (S * SIN);
  return { x: (u + v) / R2, y: (v - u) / R2 };
}

let capture = null;   // when set, sphere() records pixels instead of drawing them
let PAINT = null;     // when set, every sphere uses this ramp (hit flash, frozen)
let STIPPLE = false;  // when set, spheres skip every other pixel (phased ghosts)
function sphere(x, y, z, r, c, mode) {
  if (SKIN && mode === 'solid') { const at = [x, y, z]; SKIN.push({ a: at, b: at, r0: r, r1: r, colorOf: () => c }); return; }
  const ramp = PAINT || rampOf(c);
  const p = project(x, y, z), rp = Math.max(r * S, .75);
  const y0 = Math.max(0, Math.floor(p.sy - rp)), y1 = Math.min(H - 1, Math.ceil(p.sy + rp));
  const x0 = Math.max(0, Math.floor(p.sx - rp)), x1 = Math.min(W - 1, Math.ceil(p.sx + rp));
  for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
    if (STIPPLE && ((ix + iy) & 1)) continue;
    const dx = (ix + .5 - p.sx) / rp, dy = (iy + .5 - p.sy) / rp, nn = dx * dx + dy * dy;
    if (nn > 1) continue;
    const nz = Math.sqrt(1 - nn), d = p.d + r * nz, i = iy * W + ix;
    if (d <= zb[i]) continue;
    let l = clamp(-.55 * dx - .6 * dy + .58 * nz, 0, 1);
    if (mode === 'rough') l += (hash(ix, iy) - .5) * .55;
    if (dy > .35) l = Math.max(l, .12 + dy * .24); // warm light bouncing off the ground
    if (capture) {
      capture.push(ix, iy, d, ramp[clamp(Math.floor(l * 4.4 + .2 + (bayerAt(ix, iy) - .5) * .7), 0, 4)]);
      continue;
    }
    zb[i] = d;
    if (mode === 'gloss' && l > .86) { pix[i] = rgb(255, 250, 232); continue; }
    if (mode === 'solid' || mode === 'gloss') { pix[i] = ramp[clamp(Math.floor(l * 4.4 + .2), 1, 4)]; continue; }
    pix[i] = ramp[clamp(Math.floor(l * 4.4 + .2 + (bayerAt(ix, iy) - .5) * .7), 0, 4)];
  }
}
function capsule(a, b, r0, r1, colorOf, mode) {
  if (SKIN && mode === 'solid') { SKIN.push({ a, b, r0, r1, colorOf }); return; }
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const n = Math.max(1, Math.ceil(len / (Math.max(.03, Math.min(r0, r1)) * .45)));
  for (let k = 0; k <= n; k++) {
    const t = k / n, z = lerp(a[2], b[2], t);
    sphere(lerp(a[0], b[0], t), lerp(a[1], b[1], t), z, lerp(r0, r1, t), colorOf(z), mode);
  }
}
/* ---------- skin ---------- */
// A creature drawn as one surface instead of a pile of separate balls: a signed distance field. Between
// skinBegin() and skinEnd() every solid sphere and capsule is kept, not drawn. Together they define one field:
// at any point in space, how far it is to the nearest of them (negative inside), with the tubes melted into
// each other where they come close. skinEnd() walks a ray into that field from every pixel the creature could
// cover, lights the surface where the ray lands and rings the creature with a dark line.
// It works in the camera's own space, in pixels: across, down, and depth toward the camera.
// A look changes the surface: melt (how far apart tubes still join), wobble (pixels of slow rippling, for
// jelly), veil (how much of what is behind shows through), gloss (a wet white highlight) and grain: texture
// laid on the way the stone and planks get theirs, as noise that shifts the tone, here stretched along each
// limb and fixed to it so it moves with the body. weave is how fine the grain is [along the limb, across it].
let SKIN = null, skinMelt = 0, skinWobble = 0, skinVeil = 0, skinGloss = false, skinPhase = 0, skinGrain = 0, skinWeave = null;
const SKIN_WEAVE = [.35, 1.1], skinTex = new Float32Array(W * H);
const SKIN_PLAIN = {}, SKIN_SHINE = rgb(255, 250, 232);
const SKIN_MELT = 1.3;  // how close, in pixels, two tubes come before flesh fills in between them
const SKIN_MAX = 96, SKIN_NONE = -1e9, SKIN_STEPS = 20, SKIN_HIT = .25, SKIN_FOLD = .8;
const skinD = new Float32Array(W * H).fill(SKIN_NONE), skinRamp = new Array(W * H);
const sAx = new Float32Array(SKIN_MAX), sAy = new Float32Array(SKIN_MAX), sAz = new Float32Array(SKIN_MAX);
const sEx = new Float32Array(SKIN_MAX), sEy = new Float32Array(SKIN_MAX), sEz = new Float32Array(SKIN_MAX);
const sRa = new Float32Array(SKIN_MAX), sRb = new Float32Array(SKIN_MAX), sIn3 = new Float32Array(SKIN_MAX), sIn2 = new Float32Array(SKIN_MAX);
const sLive = new Uint8Array(SKIN_MAX);
// for each pixel: which tubes its ray passes near (up to SKIN_NEAR of them), and the depths the ray runs between
const SKIN_NEAR = 8;
const pxCount = new Uint8Array(W * H), pxTubes = new Uint8Array(W * H * SKIN_NEAR), pxFront = new Float32Array(W * H), pxBack = new Float32Array(W * H);
let sCount = 0, sNear = 0, sAlong = 0, sFold = 0;
const skinFold = new Float32Array(W * H); // how deep in a fold between two tubes each pixel of the skin lies
const OUTLINE = rgb(30, 26, 44);
function skinBegin(look = SKIN_PLAIN, time = 0, size = 1) {
  SKIN = [];
  skinMelt = (look.melt || SKIN_MELT) * size; skinWobble = (look.wobble || 0) * size;
  skinVeil = look.veil || 0; skinGloss = !!look.gloss; skinPhase = time * 5;
  skinGrain = look.grain || 0; skinWeave = look.weave || SKIN_WEAVE;
}
const blend = (a, b, k) => rgb(lerp(a & 255, b & 255, k), lerp(a >> 8 & 255, b >> 8 & 255, k), lerp(a >> 16 & 255, b >> 16 & 255, k));
// The field at a point, over the tubes this pixel's ray can meet. Leaves the nearest tube and how far along it.
function skinField(x, y, z) {
  let d = 1e9, raw = 1e9;
  sFold = 0;
  for (let n = 0; n < sCount; n++) {
    const i = sLive[n], wx = x - sAx[i], wy = y - sAy[i], wz = z - sAz[i];
    let t = (wx * sEx[i] + wy * sEy[i] + wz * sEz[i]) * sIn3[i];
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = wx - sEx[i] * t, dy = wy - sEy[i] * t, dz = wz - sEz[i] * t;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) - (sRa[i] + (sRb[i] - sRa[i]) * t);
    if (dist < raw) { raw = dist; sNear = i; sAlong = t; }
    const h = Math.max(skinMelt - Math.abs(d - dist), 0) / skinMelt; // the smooth minimum: where two are near, less than either
    d = Math.min(d, dist) - h * h * skinMelt * .25;
    if (h > sFold) sFold = h;
  }
  return d;
}
function skinEnd() {
  const prims = SKIN;
  SKIN = null;
  if (!prims || !prims.length) return;
  const count = Math.min(prims.length, SKIN_MAX), reach = skinMelt + 1 + skinWobble;
  let X0 = W, Y0 = H, X1 = -1, Y1 = -1;
  for (let i = 0; i < count; i++) {
    const q = prims[i], A = project(q.a[0], q.a[1], q.a[2]), B = project(q.b[0], q.b[1], q.b[2]);
    sAx[i] = A.sx; sAy[i] = A.sy; sAz[i] = A.d * S; sEx[i] = B.sx - A.sx; sEy[i] = B.sy - A.sy; sEz[i] = (B.d - A.d) * S;
    sRa[i] = Math.max(q.r0 * S, .75); sRb[i] = Math.max(q.r1 * S, .75);
    const l2 = sEx[i] * sEx[i] + sEy[i] * sEy[i], l3 = l2 + sEz[i] * sEz[i], rm = Math.max(sRa[i], sRb[i]) + reach;
    sIn2[i] = l2 > 1e-6 ? 1 / l2 : 0; sIn3[i] = l3 > 1e-6 ? 1 / l3 : 0;
    X0 = Math.min(X0, Math.floor(Math.min(A.sx, B.sx) - rm)); X1 = Math.max(X1, Math.ceil(Math.max(A.sx, B.sx) + rm));
    Y0 = Math.min(Y0, Math.floor(Math.min(A.sy, B.sy) - rm)); Y1 = Math.max(Y1, Math.ceil(Math.max(A.sy, B.sy) + rm));
  }
  X0 = Math.max(1, X0); Y0 = Math.max(1, Y0); X1 = Math.min(W - 2, X1); Y1 = Math.min(H - 2, Y1);
  // each tube tells the pixels round it that it is there: a ray only ever tests the tubes it passes near
  for (let n = 0; n < count; n++) {
    const r = Math.max(sRa[n], sRb[n]) + reach, bx = sAx[n] + sEx[n], by = sAy[n] + sEy[n];
    const x0 = Math.max(X0, Math.floor(Math.min(sAx[n], bx) - r)), x1 = Math.min(X1, Math.ceil(Math.max(sAx[n], bx) + r));
    const y0 = Math.max(Y0, Math.floor(Math.min(sAy[n], by) - r)), y1 = Math.min(Y1, Math.ceil(Math.max(sAy[n], by) + r));
    const far = Math.min(sAz[n], sAz[n] + sEz[n]) - r;
    for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
      const wx = ix + .5 - sAx[n], wy = iy + .5 - sAy[n];
      let t = (wx * sEx[n] + wy * sEy[n]) * sIn2[n];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = wx - sEx[n] * t, dy = wy - sEy[n] * t;
      if (dx * dx + dy * dy > r * r) continue;
      // where this tube's own surface faces the camera here: the ray starts from the nearest of those
      const i = iy * W + ix, have = pxCount[i], own = sRa[n] + (sRb[n] - sRa[n]) * t, rise = own * own - dx * dx - dy * dy;
      const near = sAz[n] + sEz[n] * t + (rise > 0 ? Math.sqrt(rise) : 0);
      if (have === SKIN_NEAR) continue;
      pxTubes[i * SKIN_NEAR + have] = n; pxCount[i] = have + 1;
      if (!have || near > pxFront[i]) pxFront[i] = near;
      if (!have || far < pxBack[i]) pxBack[i] = far;
    }
  }
  for (let iy = Y0; iy <= Y1; iy++) for (let ix = X0; ix <= X1; ix++) {
    const i = iy * W + ix;
    sCount = pxCount[i];
    if (!sCount) continue;
    pxCount[i] = 0;
    if (STIPPLE && ((ix + iy) & 1)) continue;
    for (let n = 0; n < sCount; n++) sLive[n] = pxTubes[i * SKIN_NEAR + n];
    const px = ix + .5, py = iy + .5, end = pxBack[i];
    const swell = skinWobble ? skinWobble * Math.sin(px * .45 + skinPhase) * Math.sin(py * .4 - skinPhase * 1.3) : 0;
    let z = pxFront[i], hit = false;
    if (z / S <= zb[i]) continue; // the whole creature is behind what is already here
    // step by the distance to the surface: back onto it from in front, forward out of it from just inside
    for (let step = 0; step < SKIN_STEPS && z > end; step++) {
      const d = skinField(px, py, z) - swell;
      if (d < SKIN_HIT && d > -SKIN_HIT) { hit = true; break; }
      z -= d * .95;
    }
    if (!hit || z / S <= zb[i]) continue;
    const q = prims[sNear];
    if (skinGrain) { // where on its tube this pixel lies: so far along it, so far to one side
      const wx = px - sAx[sNear], wy = py - sAy[sNear], inv = Math.sqrt(sIn2[sNear]);
      const u = inv ? (wx * sEx[sNear] + wy * sEy[sNear]) * inv : wx, v = inv ? (wx * sEy[sNear] - wy * sEx[sNear]) * inv : wy;
      skinTex[i] = (noise(u * skinWeave[0] + sNear * 7.3, v * skinWeave[1] + sNear * 3.1) - .5) * skinGrain + (bayerAt(ix, iy) - .5) * .5;
    }
    skinD[i] = z; skinFold[i] = sFold; skinRamp[i] = PAINT || rampOf(q.colorOf(q.a[2] + (q.b[2] - q.a[2]) * sAlong));
  }
  // light it. Which way the surface faces comes from how its depth changes from pixel to pixel
  for (let iy = Y0; iy <= Y1; iy++) for (let ix = X0; ix <= X1; ix++) {
    const i = iy * W + ix, z = skinD[i];
    if (z === SKIN_NONE) continue;
    const l_ = skinD[i - 1], r_ = skinD[i + 1], u_ = skinD[i - W], d_ = skinD[i + W];
    const gx = l_ !== SKIN_NONE && r_ !== SKIN_NONE ? (r_ - l_) / 2 : r_ !== SKIN_NONE ? r_ - z : l_ !== SKIN_NONE ? z - l_ : 0;
    const gy = u_ !== SKIN_NONE && d_ !== SKIN_NONE ? (d_ - u_) / 2 : d_ !== SKIN_NONE ? d_ - z : u_ !== SKIN_NONE ? z - u_ : 0;
    // at the rim, where a neighbour is missing, the surface is turning away from the camera on that side
    const nx = -gx + (r_ === SKIN_NONE ? .9 : 0) - (l_ === SKIN_NONE ? .9 : 0), ny = -gy + (d_ === SKIN_NONE ? .9 : 0) - (u_ === SKIN_NONE ? .9 : 0);
    const len = Math.sqrt(nx * nx + ny * ny + 1), dy = ny / len;
    let l = clamp((-.55 * nx - .6 * ny + .58) / len, 0, 1);
    if (dy > .35) l = Math.max(l, .12 + dy * .24); // warm light bouncing off the ground
    if (skinFold[i] > SKIN_FOLD) l -= .24; // a fold where two parts of the body meet lies in shade
    zb[i] = z / S;
    const tone = skinGloss && l > .86 ? SKIN_SHINE : skinRamp[i][clamp(Math.floor(l * 4.4 + .2 + (skinGrain ? skinTex[i] : 0)), 1, 4)];
    pix[i] = skinVeil ? blend(tone, pix[i], skinVeil) : tone;
  }
  // the line round the creature: just outside it, wherever it stands in front of what is there
  for (let iy = Y0; iy <= Y1; iy++) for (let ix = X0; ix <= X1; ix++) {
    const i = iy * W + ix;
    if (skinD[i] !== SKIN_NONE || (STIPPLE && ((ix + iy) & 1))) continue;
    const near = Math.max(skinD[i - 1], skinD[i + 1], skinD[i - W], skinD[i + W]);
    if (near !== SKIN_NONE && near / S - .1 > zb[i]) { zb[i] = near / S - .1; pix[i] = OUTLINE; }
  }
  for (let iy = Y0 - 1; iy <= Y1 + 1; iy++) skinD.fill(SKIN_NONE, iy * W + X0 - 1, iy * W + X1 + 2);
}
function box(x0, y0, z0, x1, y1, z1, c, seed = 0, topColor = null) {
  const ramp = rampOf(c), topRamp = topColor ? rampOf(topColor) : ramp;
  const paint = (x, y, z, base, grain, use) => {
    const p = project(x, y, z), ix = p.sx | 0, iy = p.sy | 0;
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
    const i = iy * W + ix;
    if (p.d <= zb[i]) return;
    zb[i] = p.d;
    pix[i] = use[clamp(Math.floor(base + (grain - .5) * 1.3 + (bayerAt(ix, iy) - .5) * .5), 0, 4)];
  };
  const step = .045, longX = x1 - x0 >= y1 - y0;
  for (let a = x0; a <= x1; a += step) for (let b = y0; b <= y1; b += step) {
    paint(a, b, z1, 3.4, longX ? noise(a * .8 + seed, b * 9) : noise(a * 9, b * .8 + seed), topRamp);
  }
  for (let a = x0; a <= x1; a += step) for (let b = z0; b <= z1; b += step) paint(a, y1, b, 2.3, noise(a * .8 + seed, b * 9), ramp);
  for (let a = y0; a <= y1; a += step) for (let b = z0; b <= z1; b += step) paint(x1, a, b, 1.2, noise(a * .8 + seed, b * 9), ramp);
}
function castShadow(x, y, z, r, strength = 1, dither = .4) {
  const p = project(x + SHADOW_X * z, y + SHADOW_Y * z, 0);
  const rx = r * S * 1.05, ry = rx * SIN + 1;
  const y0 = Math.max(0, Math.floor(p.sy - ry)), y1 = Math.min(H - 1, Math.ceil(p.sy + ry));
  const x0 = Math.max(0, Math.floor(p.sx - rx)), x1 = Math.min(W - 1, Math.ceil(p.sx + rx));
  for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
    const dx = (ix + .5 - p.sx) / rx, dy = (iy + .5 - p.sy) / ry;
    if (dx * dx + dy * dy + (bayerAt(ix, iy) - .5) * dither > 1) continue;
    const i = iy * W + ix;
    if (shadowMask[i] < strength) shadowMask[i] = strength;
  }
}
function applyShadows(refZ) {
  for (let i = 0; i < pix.length; i++) {
    const s = shadowMask[i];
    if (!s) continue;
    shadowMask[i] = 0;
    if (!ground[i] || zb[i] !== refZ[i]) continue;
    if (s === 1) tint(i, .54, .52, .72);
    else tint(i, .36, .34, .56);
  }
}
// pixel-art edges from the depth buffer: an object darkens its own silhouette against the ground,
// and gets a warm rim only where it sits in front of another object
function shadeEdges() {
  for (let iy = 1; iy < H - 1; iy++) for (let ix = 1; ix < W - 1; ix++) {
    const i = iy * W + ix, d = zb[i];
    if (d < -1e8 || d === groundZ[i]) continue;
    const a = i - W, b = i + W, c = i - 1, e = i + 1;
    if (zb[a] === groundZ[a] || zb[b] === groundZ[b] || zb[c] === groundZ[c] || zb[e] === groundZ[e]) {
      tint(i, .68, .66, .76);
    } else if (d - zb[a] - GRADIENT_Y > EDGE || d - zb[c] > EDGE) {
      const p = pix[i];
      pix[i] = rgb(lerp(p & 255, WARM[0], .3), lerp(p >> 8 & 255, WARM[1], .3), lerp(p >> 16 & 255, WARM[2], .22));
    } else if (zb[e] - d > EDGE || zb[b] - GRADIENT_Y - d > EDGE) {
      tint(i, .74, .72, .82);
    }
  }
}
function bakeOcclusion() {
  const offsets = [];
  for (const r of [2, 4]) for (let k = 0; k < 8; k++) {
    offsets.push([Math.round(Math.cos(k * Math.PI / 4) * r), Math.round(Math.sin(k * Math.PI / 4) * r * .7)]);
  }
  for (let iy = 4; iy < H - 4; iy++) for (let ix = 4; ix < W - 4; ix++) {
    const i = iy * W + ix;
    if (!ground[i] || zb[i] !== groundZ[i]) continue;
    let hits = 0;
    for (const [ox, oy] of offsets) {
      const j = (iy + oy) * W + ix + ox;
      if (zb[j] !== groundZ[j]) hits++;
    }
    if (!hits) continue;
    if (hits >= 8) tint(i, .56, .54, .72);
    else if (hits / 8 > bayerAt(ix, iy)) tint(i, .74, .72, .84);
  }
}
// depth-tested world pixel; size 2 draws a 2x2 block
function plot(x, y, z, color, size = 1) {
  const p = project(x, y, z), ix = p.sx | 0, iy = p.sy | 0;
  for (let oy = 0; oy < size; oy++) for (let ox = 0; ox < size; ox++) {
    const jx = ix + ox, jy = iy + oy;
    if (jx < 0 || jy < 0 || jx >= W || jy >= H) continue;
    const i = jy * W + jx;
    if (p.d + .4 <= zb[i]) continue;
    pix[i] = color;
  }
}
function pset(ix, iy, color) {
  if (ix >= 0 && iy >= 0 && ix < W && iy < H) pix[iy * W + ix] = color;
}
function drawDots(points, color) { for (const [sx, sy] of points) pset(sx | 0, sy | 0, color); }
function haloDots(points) {
  const halo = [];
  for (const [x, y] of points) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) halo.push([x + dx, y + dy]);
  drawDots(halo, PAPER);
}
function lineDots(x0, y0, x1, y1, out) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let k = 0; k <= n; k++) out.push([Math.round(lerp(x0, x1, k / n)), Math.round(lerp(y0, y1, k / n))]);
  return out;
}
// additive light: brightens what is already drawn, so it never bleeds onto the white page
function glow(sx, sy, rad, c, a) {
  const y0 = Math.max(0, Math.floor(sy - rad)), y1 = Math.min(H - 1, Math.ceil(sy + rad));
  const x0 = Math.max(0, Math.floor(sx - rad)), x1 = Math.min(W - 1, Math.ceil(sx + rad));
  const rr = rad * rad;
  for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
    const dx = ix - sx, dy = (iy - sy) * 1.35, dd = dx * dx + dy * dy;
    if (dd > rr) continue;
    const i = iy * W + ix;
    if (zb[i] < -1e8) continue;
    const f = 1 - dd / rr, k = Math.floor((a * f * f + (bayerAt(ix, iy) - .5) * .08) * 6) / 6;
    if (k <= 0) continue;
    const p = pix[i];
    pix[i] = rgb((p & 255) + c[0] * k, (p >> 8 & 255) + c[1] * k, (p >> 16 & 255) + c[2] * k);
  }
}
// paint a circle lying on the floor; fn(i, ix, iy, nn) gets each uncovered floor pixel, nn is 0 at the centre and 1 at the rim
function floorCircle(x, y, r, fn) {
  const p = project(x, y, 0), rx = r * S, ry = r * S * SIN;
  const y0 = Math.max(0, Math.floor(p.sy - ry)), y1 = Math.min(H - 1, Math.ceil(p.sy + ry));
  const x0 = Math.max(0, Math.floor(p.sx - rx)), x1 = Math.min(W - 1, Math.ceil(p.sx + rx));
  for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
    const dx = (ix + .5 - p.sx) / rx, dy = (iy + .5 - p.sy) / ry, nn = dx * dx + dy * dy;
    if (nn > 1) continue;
    const i = iy * W + ix;
    if (!ground[i] || zb[i] !== groundZ[i]) continue;
    fn(i, ix, iy, nn);
  }
}
function mixPixel(i, c, k) {
  const p = pix[i];
  pix[i] = rgb(lerp(p & 255, c[0], k), lerp(p >> 8 & 255, c[1], k), lerp(p >> 16 & 255, c[2], k));
}

// Closes the picture down to a circle of light: outside it is night, through a dithered edge, and what is
// left inside drains of colour (drain: 0 keeps it, 1 is grey).
const NIGHT = rgb(12, 10, 20);
function iris(cx, cy, rad, drain) {
  for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
    const i = iy * W + ix, d = Math.hypot(ix - cx, (iy - cy) * 1.2);
    if (d > rad + (bayerAt(ix, iy) - .5) * 14) { pix[i] = NIGHT; continue; }
    const p = pix[i], r = p & 255, g = p >> 8 & 255, b = p >> 16 & 255, grey = r * .3 + g * .55 + b * .15;
    pix[i] = rgb(lerp(r, grey, drain), lerp(g, grey, drain), lerp(b, grey, drain));
  }
}

/* ---------- tiny pixel font for damage numbers ---------- */
const GLYPHS = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001001010010', 8: '111101111101111', 9: '111101111001111',
  '+': '000010111010000', '-': '000000111000000', '!': '010010010000010', k: '100101110101101', ' ': '000000000000000',
  '.': '000000000000010', M: '101111111101101', B: '110101110101110', x: '000101010101000',
};
function drawText(text, cx, cy, color, scale = 1) {
  const large = {'万':['1111111','0010000','0011110','0010010','0100010','0100010','1000110'], '亿':['0100000','0101110','1000100','1101000','0101000','0101001','0100111']};
  const chars = Array.from(String(text));
  const width = chars.reduce((sum, ch) => sum + (large[ch] ? 8 : 4), -1);
  let x = Math.round(cx - width * scale / 2);
  const top = Math.round(cy), cells = [];
  for (const ch of chars) {
    const wide = large[ch], bits = wide ? wide.join('') : GLYPHS[ch];
    const cols = wide ? 7 : 3;
    if (bits) for (let k = 0; k < bits.length; k++) {
      if (bits[k] !== '1') continue;
      for (let oy = 0; oy < scale; oy++) for (let ox = 0; ox < scale; ox++)
        cells.push([x + (k % cols) * scale + ox, top + ((k / cols | 0) - (wide ? 1 : 0)) * scale + oy]);
    }
    x += (cols + 1) * scale;
  }
  for (const [x, y] of cells) { pset(x - 1, y, INK); pset(x + 1, y, INK); pset(x, y - 1, INK); pset(x, y + 1, INK); }
  drawDots(cells, color);
}

/* ---------- wind: grass tufts and tree leaves sway in whole pixels ---------- */
const STILL = false;
const tufts = [], leaves = [];
let tuftLit = [], tuftDark = [];
function setGrass(tones) {
  GRASS = tones;
  tuftLit = GRASS.map(c => rgb(...c));
  tuftDark = GRASS.map(c => rgb(c[0] * .54, c[1] * .52, c[2] * .72));
}
setGrass(GRASS);
function growGrass(density = .17) {
  for (let iy = 3; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
    const i = iy * W + ix;
    if (kinds[i] !== KIND_GRASS || hash(ix * 3, iy * 5) > density) continue;
    const height = 1 + (hash(ix, iy * 2) * 3 | 0);
    tufts.push({
      ix, iy, i, height, base: Math.round(noise(ix * .09, iy * .18) * 2.2),
      phase: ix * .11 + iy * .19 + hash(ix, iy) * .9,
      bloom: hash(ix * 7, iy) < .022 ? rgb(...(hash(ix, iy) > .5 ? [250, 246, 226] : [240, 200, 84])) : 0,
    });
  }
}
function drawTufts(t) {
  for (const tuft of tufts) {
    const gust = Math.sin(t * .8 + tuft.phase) + .5 * Math.sin(t * 2.1 + tuft.phase * 2.3);
    const colors = staticShadow[tuft.i] ? tuftDark : tuftLit;
    for (let k = 1; k <= tuft.height; k++) {
      const jx = tuft.ix + Math.round(gust * .95 * k / 3), jy = tuft.iy - k;
      if (jx < 0 || jx >= W) continue;
      const j = jy * W + jx;
      if ((kinds[j] !== KIND_GRASS && kinds[j] !== KIND_NONE) || zb[j] !== groundZ[j]) continue;
      pix[j] = tuft.bloom && k === tuft.height ? tuft.bloom : colors[clamp(tuft.base + k + (gust > 1 ? 1 : 0), 1, 4)];
    }
  }
}
function drawLeaves(t) {
  for (const leaf of leaves) {
    const reach = clamp((leaf.z - 2.5) / 3, .3, 1);
    const swayX = (Math.sin(t * .9 + leaf.x * .5 + leaf.z * .7) + .55 * Math.sin(t * 2.3 + leaf.k * 1.7)) * reach;
    const dx = Math.round(swayX * .9), dy = Math.round(Math.sin(t * 1.3 + leaf.y + leaf.k) * reach * .45);
    const px = leaf.pixels;
    for (let n = 0; n < px.length; n += 4) {
      const ix = px[n] + dx, iy = px[n + 1] + dy;
      if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
      const i = iy * W + ix;
      if (px[n + 2] <= zb[i]) continue;
      zb[i] = px[n + 2];
      pix[i] = px[n + 3];
    }
    if (leaf.k % 2 === 0) castShadow(leaf.x + swayX * .12, leaf.y, leaf.z, leaf.r);
  }
}
const CROWN = [[.1, 0, 3.7, 1.6], [-1.4, -.7, 3.3, 1.2], [1.6, .7, 3.4, 1.25], [-.6, 1.1, 3.9, 1.1], [.9, -1.1, 4, 1.1], [.2, .1, 4.9, 1.05]];
const LEAF_DEEP = [58, 84, 62], LEAF_MID = [100, 126, 78], LEAF_SILVER = [146, 162, 112];
function growTree(x, y, scale = 1, count = 420, seed = 0) {
  const bark = () => BARK;
  capsule([x, y, 0], [x + .3 * scale, y + .1 * scale, 2.2 * scale], .36 * scale, .22 * scale, bark, 'rough');
  capsule([x + .3 * scale, y + .1 * scale, 2.2 * scale], [x - .8 * scale, y - .4 * scale, 3.3 * scale], .2 * scale, .13 * scale, bark, 'rough');
  capsule([x + .3 * scale, y + .1 * scale, 2.2 * scale], [x + 1.2 * scale, y + .4 * scale, 3.4 * scale], .2 * scale, .13 * scale, bark, 'rough');
  for (let n = 0; n < count; n++) {
    const k = n + seed, [cx, cy, cz, spread] = CROWN[n % CROWN.length];
    const a = hash(k, 7) * 6.283, tilt = hash(k, 8) * 2 - 1, d = Math.cbrt(hash(k, 9)) * spread, flat = Math.sqrt(1 - tilt * tilt);
    const rx = cx + Math.cos(a) * flat * d, ry = cy + Math.sin(a) * flat * d, rz = cz + tilt * d * .8;
    const tone = hash(k, 10) + (rz - 4.2) * .22 + (d / spread - .5) * .3;
    const leaf = tone > .72 ? LEAF_SILVER : tone > .3 ? LEAF_MID : LEAF_DEEP;
    capture = [];
    sphere(x + rx * scale, y + ry * scale, rz * scale, (.2 + hash(k, 11) * .22) * scale, leaf, 'rough');
    leaves.push({ x: x + rx * scale, y: y + ry * scale, z: rz * scale, k, r: .42 * scale, pixels: capture });
    capture = null;
  }
}

/* ---------- articulated figure ---------- */
// Two-bone inverse kinematics: the knee (or elbow) of a limb from root to end, with bones l1 and l2, bent
// toward the direction given. When the end is out of reach the limb straightens and points at it.
function bend(root, end, l1, l2, toward) {
  const dx = end[0] - root[0], dy = end[1] - root[1], dz = end[2] - root[2];
  const len = Math.hypot(dx, dy, dz) || 1e-6, d = Math.min(len, (l1 + l2) * .999), ux = dx / len, uy = dy / len, uz = dz / len;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  // the bend direction, made square to the limb
  const along = toward[0] * ux + toward[1] * uy + toward[2] * uz;
  let bx = toward[0] - ux * along, by = toward[1] - uy * along, bz = toward[2] - uz * along;
  const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
  return [root[0] + ux * a + bx * h, root[1] + uy * a + by * h, root[2] + uz * a + bz * h];
}
// pose: z, scale, crouch, lean, stance, armR, armL (arm angles: 0 hangs down, PI/2 points forward, PI points up),
// twist (shoulders turned against the hips: positive draws the right shoulder back), rise (chest lifted, for
// breathing), reachR (how far out to the side the right hand is: less brings the blade across the body),
// feet ([right, left] points on the floor: the legs reach down to them instead of following stance)
function figure(px, py, yaw, pose, palette, addBone) {
  const fx = Math.cos(yaw), fy = Math.sin(yaw), sx = -fy, sy = fx, base = pose.z || 0, k = pose.scale || 1;
  const P = (a, b, c) => [px + (fx * a + sx * b) * k, py + (fy * a + sy * b) * k, c * k + base];
  // the upper body turns on the hips
  const tw = yaw + (pose.twist || 0), ux = Math.cos(tw), uy = Math.sin(tw);
  const U = (a, b, c) => [px + (ux * a - uy * b) * k, py + (uy * a + ux * b) * k, c * k + base];
  const add = (a, b, r0, r1, f) => addBone(a, b, r0 * k, r1 * k, f);
  const t = palette;
  const shirt = z => (Math.floor((z - base) / k * 3.2) % 2 ? t.shirt : t.stripe);
  const legs = () => t.legs, skin = () => t.skin, shoe = () => t.shoe || SHOE;
  const crouch = pose.crouch || 0, lean = pose.lean || 0;
  const hipZ = 1.05 - crouch * .4, hipA = -crouch * .15;
  const shA = hipA + Math.sin(lean) * .82, shZ = hipZ + Math.cos(lean) * .82 + (pose.rise || 0);
  const neck = U(shA, 0, shZ + .08), head = U(shA + Math.sin(lean) * .32, 0, shZ + .36);
  const stance = pose.stance == null ? .2 : pose.stance;
  const footB = P(-stance * 1.2, .2, .12), footF = P(stance * 2, -.2, .12);
  const kneeB = P(-stance * .4 + crouch * .12, .22, .68 - crouch * .1);
  const kneeF = P(stance * 1.2 + crouch * .34, -.22, .72 - crouch * .08);
  const hipB = P(hipA, .15, hipZ), hipF = P(hipA, -.15, hipZ);
  if (!pose.robe && pose.feet) {
    const fwd = [fx, fy, .25];
    for (const [hip, foot] of [[hipB, pose.feet[0]], [hipF, pose.feet[1]]]) {
      const ankle = [foot[0], foot[1], foot[2] + .12 * k], knee = bend(hip, ankle, .6 * k, .6 * k, fwd);
      add(hip, knee, .17, .13, legs); add(knee, ankle, .13, .1, legs);
      add(ankle, [ankle[0] + fx * .16 * k, ankle[1] + fy * .16 * k, ankle[2] - .04 * k], .1, .09, shoe);
    }
  } else if (!pose.robe) {
    add(hipB, kneeB, .17, .13, legs); add(kneeB, footB, .13, .1, legs);
    add(hipF, kneeF, .17, .13, legs); add(kneeF, footF, .13, .1, legs);
    add(footB, P(-stance * 1.2 + .16, .2, .08), .1, .09, shoe);
    add(footF, P(stance * 2 + .16, -.2, .08), .1, .09, shoe);
  } else {
    add(P(hipA, 0, .22), P(hipA, 0, hipZ), .46, .3, legs);
  }
  add(P(hipA, 0, hipZ), neck, .3, .32, shirt);
  add(neck, head, .11, .12, skin);
  add(head, head, .24, .24, skin);
  const hairAt = [head[0] - ux * .06 * k, head[1] - uy * .06 * k, head[2] + .08 * k];
  add(hairAt, hairAt, pose.hood ? .27 : .205, pose.hood ? .27 : .205, () => t.hair);
  const shR = U(shA, .36, shZ - .03), shL = U(shA, -.36, shZ - .03);
  const armR = pose.armR == null ? 0 : pose.armR, armL = pose.armL == null ? .08 : pose.armL, reach = pose.reachR == null ? .42 : pose.reachR;
  const elbowR = U(shA + Math.sin(armR) * .46, (.4 + reach) / 2, shZ - .03 - Math.cos(armR) * .46);
  const handR = U(shA + Math.sin(armR + .18) * .95, reach, shZ - .03 - Math.cos(armR + .18) * .95);
  const elbowL = U(shA + Math.sin(armL) * .46, -.42, shZ - .03 - Math.cos(armL) * .46);
  const handL = U(shA + Math.sin(armL + .2) * .9, -.43, shZ - .03 - Math.cos(armL + .2) * .9);
  add(shR, elbowR, .12, .1, shirt); add(elbowR, handR, .09, .08, skin);
  add(shL, elbowL, .12, .1, shirt); add(elbowL, handL, .09, .08, skin);
  return { handR, handL, head, neck, shR, shL, P, yaw: tw };
}
const pendingShadows = [];
const dynamicAdd = (a, b, r0, r1, f) => { capsule(a, b, r0, r1, f, 'solid'); pendingShadows.push(a, r0, b, r1); };
function flushShadows() {
  for (let i = 0; i < pendingShadows.length; i += 4) {
    const a = pendingShadows[i], ra = pendingShadows[i + 1], c = pendingShadows[i + 2];
    const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / .3));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      castShadow(lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t), ra * .9, 1, 0);
    }
    if (a[2] < .25) castShadow(a[0], a[1], 0, .2, 2, 0); // contact under the feet
  }
  pendingShadows.length = 0;
}

const ARROW = [
  '....ooooo....', '....oXXXo....', '....oXXXo....', '....oXXXo....', 'oooooXXXooooo', 'oXXXXXXXXXXXo',
  '.oXXXXXXXXXo.', '..oXXXXXXXo..', '...oXXXXXo...', '....oXXXo....', '.....oXo.....', '......o......',
];
// a bobbing arrow whose tip points at (sx, sy)
function drawArrow(sx, sy, time) {
  const bob = STILL ? 0 : Math.floor(time * 3) % 2 * 2;
  const left = Math.round(sx) - 6, top = Math.round(sy) - ARROW.length - bob;
  const ink = [], fill = [];
  ARROW.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell === 'o') ink.push([left + x, top + y]);
    if (cell === 'X') fill.push([left + x, top + y]);
  }));
  haloDots(ink);
  drawDots(ink, INK);
  drawDots(fill, SIGNAL);
}
// The room is smaller than the canvas it is drawn on: this many canvas pixels, walls included, centred.
const ROOM = { w: 328, h: 216 };
