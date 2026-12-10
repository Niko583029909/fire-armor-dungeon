'use strict';
// Baking a room: the ground is laid pixel by pixel, props are built on it with the engine's boxes, balls
// and trees, and seal() keeps the finished picture so each frame can start from it.
const Scene = (() => {
  const lights = []; // fixed lamps and flames a game adds: { x, y, z, color, rad }

  // Clears everything for a new room. cool: the colour shadows drift to. grass: five tones, dark to light.
  function reset(cool, grass) {
    setAmbient(cool);
    if (grass) setGrass(grass);
    zb.fill(-1e9); pix.fill(PAPER); ground.fill(0); kinds.fill(0); shadowMask.fill(0); staticShadow.fill(0);
    tufts.length = 0; leaves.length = 0; lights.length = 0;
  }
  // colorAt(x, y, ix, iy, i) gives the ground's colour at a point of the floor, or 0 where there is none
  function layGround(colorAt) {
    for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
      const i = iy * W + ix, g = unproject(ix + .5, iy + .5), c = colorAt(g.x, g.y, ix, iy, i);
      if (!c) continue;
      pix[i] = c; ground[i] = 1; zb[i] = (g.x + g.y) / R2 * COS;
    }
    groundZ.set(zb);
  }
  function seal() {
    staticShadow.set(shadowMask);
    applyShadows(groundZ);
    bakeOcclusion();
    bakedPix.set(pix); bakedZ.set(zb);
  }
  // A slab's ragged edge: 2 inside, 1 on the rim, 0 outside, dithered away into the page.
  // ex, ey: half its size. power: 2 an ellipse, higher squarer.
  function slab(x, y, ix, iy, ex, ey, power) {
    const edge = Math.pow(Math.pow(Math.abs(x) / ex, power) + Math.pow(Math.abs(y) / ey, power), 1 / power);
    const rough = edge + (noise(x * 1.3, y * 1.3) - .5) * .1;
    if (rough > 1.03) return 0;
    if (rough > .95 && hash(ix, iy) < (rough - .95) / .08) return 0;
    return rough > .93 ? 1 : 2;
  }
  const tone = (c, k = 1) => rgb(c[0] * k, c[1] * k, c[2] * k);
  // the shadow of something long: a wall, a log, a fence
  const shadeRow = (x0, y0, x1, y1, z, r) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / r);
    for (let k = 0; k <= n; k++) castShadow(lerp(x0, x1, k / n), lerp(y0, y1, k / n), z, r, 1, .3);
  };
  return { lights, reset, layGround, seal, slab, tone, shadeRow };
})();
