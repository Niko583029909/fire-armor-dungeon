'use strict';
// Bakes the two dioramas, the camp and a dungeon floor, into the static pixel and depth buffers.
const Scenes = (() => {
  const { lights, reset, layGround, seal, slab, tone, shadeRow } = Scene; // kit/scene.js
  let current = '';

  function torch(x, y, z, color, wallAlongX) {
    const bracket = C(70, 60, 56);
    if (wallAlongX) capsule([x, y - .2, z - .3], [x, y + .1, z], .07, .07, () => bracket, 'solid');
    else capsule([x - .2, y, z - .3], [x + .1, y, z], .07, .07, () => bracket, 'solid');
    sphere(x + (wallAlongX ? 0 : .1), y + (wallAlongX ? .1 : 0), z + .08, .12, C(60, 50, 46), 'solid');
    lights.push({ x: x + (wallAlongX ? 0 : .1), y: y + (wallAlongX ? .1 : 0), z: z + .25, color, rad: 30 });
  }

  /* ---------- dungeon ---------- */
  function dungeon(floor) {
    const B = biomeOf(floor), seed = floor * 7.3, T = B.tones;
    const thorn = B.feature === 'thorn'; // the garden's floor is overgrown like the cellar's, in its own colour
    const moss = thorn ? [[50, 20, 34], [84, 28, 44], [120, 36, 52], [156, 50, 62], [196, 80, 84]] : [[40, 66, 54], [56, 90, 58], [80, 114, 62], [112, 138, 70], [150, 162, 84]];
    reset(B.cool, moss);
    current = 'dungeon';
    layGround((x, y, ix, iy, i) => {
      if (x < -ARENA.x - 1 || y < -ARENA.y - 1) return 0;
      const s = slab(x, y, ix, iy, ARENA.x + 1.5, ARENA.y + 1.5, 6);
      if (!s) return 0;
      if (s === 1) return tone(T[0], .8);
      const sx = x - STAIRS.x, sy = y - STAIRS.y;
      if (Math.abs(sx) < 1.15 && Math.abs(sy) < .85) {
        const step = Math.floor((sx + 1.15) / .39);
        return tone(T[1], .2 + step * .11 + (((sy + .85) * 9 | 0) % 3 === 0 ? .03 : 0));
      }
      if (Math.abs(sx) < 1.3 && Math.abs(sy) < 1) return tone(T[3], 1.12);
      const row = Math.floor((y + 50) / 1.5), tx = (x + 50 + (row & 1) * .75) / 1.5, col = Math.floor(tx);
      const fx = tx - col, fy = (y + 50) / 1.5 - row, grout = fx < .07 || fy < .07;
      const v = clamp(hash(col * 3 + seed, row * 7) * .55 + noise(x * .7 + seed, y * .7) * .5 + (bayerAt(ix, iy) - .5) * .12, 0, .99);
      if ((B.feature === 'moss' || thorn) && noise(x * .42 + seed, y * .42 + 9) > .6) {
        kinds[i] = KIND_GRASS;
        return rgb(...moss[1 + Math.floor(v * 2.6)]);
      }
      if (B.feature === 'bones' && hash(ix * 5 + seed, iy * 3) < .007) return rgb(232, 226, 208);
      if (B.feature === 'lava' && grout && noise(x * .33 + seed, y * .33) > .52) return hash(ix, iy) > .5 ? rgb(255, 150, 60) : rgb(236, 96, 40);
      if (B.feature === 'void' && hash(ix * 3 + seed, iy * 7) < .012) return rgb(214, 184, 255);
      if (B.feature === 'water' && noise(x * .5 + seed, y * .5 + 4) > .6) return hash(ix * 3, iy * 5 + seed) < .06 ? rgb(190, 240, 236) : tone(T[3], 1.22 + (bayerAt(ix, iy) - .5) * .1); // standing water, with the odd glint
      if (B.feature === 'gold' && hash(ix * 5 + seed, iy * 3) < .014) return rgb(255, 220, 110);
      if ((B.feature === 'storm' || B.feature === 'heart') && grout && noise(x * .3 + seed, y * .3) > (B.feature === 'heart' ? .4 : .5)) return hash(ix, iy) > .5 ? rgb(...B.flame) : tone(B.flame, .7); // light in the cracks
      let k = grout ? .8 : 1;
      if (B.feature === 'ice') { const streak = ((x - y) * 1.7 + noise(x, y) * 2) % 3; if (streak > 0 && streak < .22) k = 1.1; }
      return tone(T[Math.floor(v * 4)], k);
    });

    // back walls, built from blocks so the long faces do not read as one flat band
    const wall = C(...B.wall), wallAlt = C(B.wall[0] * .9 | 0, B.wall[1] * .9 | 0, B.wall[2] * .92 | 0), cap = C(Math.min(255, B.wall[0] + 22), Math.min(255, B.wall[1] + 22), Math.min(255, B.wall[2] + 20));
    const x0 = -ARENA.x - .95, y0 = -ARENA.y - .95, hgt = 2.4;
    for (let k = 0, a = y0 + .8; a < ARENA.y + .6; a += 1.55, k++) box(x0, a, 0, x0 + .8, Math.min(a + 1.55, ARENA.y + .6), hgt + (k % 4 === 1 ? .22 : 0), k % 2 ? wall : wallAlt, k + seed, cap);
    for (let k = 0, a = x0 + .8; a < ARENA.x + .6; a += 1.55, k++) box(a, y0, 0, Math.min(a + 1.55, ARENA.x + .6), y0 + .8, hgt + (k % 4 === 2 ? .22 : 0), k % 2 ? wallAlt : wall, k + 40 + seed, cap);
    box(x0 - .15, y0 - .15, 0, x0 + 1, y0 + 1, hgt + .7, wallAlt, 99, cap);
    shadeRow(x0 + .4, y0 + 1, x0 + .4, ARENA.y + .4, 1.1, .7);

    const flame = B.flame;
    torch(-2, y0 + .85, 1.75, flame, true); torch(4.6, y0 + .85, 1.75, flame, true);
    torch(x0 + .85, -1, 1.75, flame, false); torch(x0 + .85, 4.2, 1.75, flame, false);

    // a few things against the walls, different in every biome
    const spots = [[1.2, y0 + 1.5], [7.2, y0 + 1.6], [x0 + 1.6, 1.4], [x0 + 1.7, 5.8], [-3.6, y0 + 1.5]];
    spots.forEach(([px, py], n) => {
      const pick = hash(n + seed, 3);
      if (B.feature === 'moss') {
        if (pick > .5) { box(px - .45, py - .45, 0, px + .45, py + .45, .9, C(132, 98, 64), n, C(158, 120, 78)); castShadow(px, py, .5, .6); }
        else { capsule([px, py, .1], [px, py, .8], .42, .36, z => (Math.floor(z * 5) % 2 ? C(120, 86, 58) : C(84, 66, 52)), 'rough'); castShadow(px, py, .5, .5); }
      } else if (B.feature === 'bones') {
        for (let k = 0; k < 5; k++) sphere(px + hash(k, n) * .9 - .45, py + hash(n, k) * .7 - .35, .16 + (k === 4 ? .25 : 0), .2, C(230, 224, 206), 'solid');
        if (pick > .5) box(px - .9, py + .5, 0, px + .9, py + 1.1, .5, C(96, 76, 70), n, C(120, 96, 86));
      } else if (B.feature === 'lava') {
        box(px - .4, py - .4, 0, px + .4, py + .4, .55, C(60, 56, 62), n, C(82, 76, 84));
        sphere(px, py, .7, .26, C(255, 150, 50), 'gloss');
        lights.push({ x: px, y: py, z: .9, color: [255, 120, 40], rad: 22 });
      } else if (B.feature === 'ice') {
        for (let k = 0; k < 3; k++) capsule([px + k * .3 - .3, py, 0], [px + k * .42 - .42, py - .1, .9 + hash(k, n) * .9], .26, .03, () => C(190, 226, 250), 'gloss');
        castShadow(px, py, .6, .5);
      } else if (B.feature === 'water') { // broken columns
        capsule([px, py, 0], [px, py, 1 + pick * 1.4], .34, .32, z => (Math.floor(z * 4) % 2 ? C(84, 128, 132) : C(70, 110, 118)), 'rough');
        sphere(px + .5, py + .3, .14, .22, C(84, 128, 132), 'rough');
        castShadow(px, py, .8, .5);
      } else if (B.feature === 'gold') { // a heap of treasure
        for (let k = 0; k < 7; k++) sphere(px + hash(k, n) * 1 - .5, py + hash(n, k) * .8 - .4, .14 + hash(k + 3, n) * .3, .2, k % 3 ? C(244, 196, 64) : C(255, 230, 130), 'gloss');
        if (pick > .5) box(px - .4, py + .3, 0, px + .4, py + .9, .55, C(120, 80, 50), n, C(244, 196, 64));
        lights.push({ x: px, y: py, z: .7, color: [255, 210, 100], rad: 18 });
      } else if (thorn) { // briars, with one bloom alight among them
        for (let k = 0; k < 4; k++) capsule([px + k * .28 - .4, py, 0], [px + k * .4 - .6 + pick * .3, py - .2 + hash(k, n) * .4, 1 + hash(n, k) * 1.2], .16, .02, () => C(70, 30, 44), 'rough');
        sphere(px, py, 1.3 + pick * .5, .2, C(255, 90, 110), 'gloss');
        lights.push({ x: px, y: py, z: 1.4 + pick * .5, color: [255, 80, 100], rad: 18 });
        castShadow(px, py, .6, .5);
      } else if (B.feature === 'storm') { // rods that hold the lightning
        capsule([px, py, 0], [px, py, 2.6 + pick], .12, .05, () => C(150, 160, 190), 'gloss');
        box(px - .35, py - .35, 0, px + .35, py + .35, .4, C(70, 78, 104), n, C(100, 108, 140));
        sphere(px, py, 2.8 + pick, .2, C(190, 236, 255), 'gloss');
        lights.push({ x: px, y: py, z: 2.8 + pick, color: [150, 220, 255], rad: 24 });
        castShadow(px, py, 1, .4);
      } else if (B.feature === 'heart') { // growths that beat with the dungeon
        sphere(px, py, .7, .6 + pick * .25, C(150, 30, 100), 'gloss');
        sphere(px + .4, py - .2, .4, .34, C(110, 24, 80), 'gloss');
        lights.push({ x: px, y: py, z: 1.3, color: [255, 70, 180], rad: 30 });
        castShadow(px, py, .6, .7);
      } else {
        capsule([px, py, 0], [px, py, 2 + pick], .3, .08, z => (Math.floor(z * 3) % 2 ? C(70, 50, 110) : C(120, 80, 190)), 'solid');
        sphere(px, py, 2.5 + pick, .16, C(230, 180, 255), 'gloss');
        lights.push({ x: px, y: py, z: 2.5 + pick, color: [190, 120, 255], rad: 18 });
        castShadow(px, py, 1, .4);
      }
    });
    if (B.feature === 'moss' || thorn) growGrass(.22);
    seal();
  }

  /* ---------- camp ---------- */
  const CAMP = { fire: { x: 1.6, y: .4 }, hero: { x: -.4, y: 1.3 }, gate: { x: -5.6, y: -5.8 } };
  function camp() {
    const grass = [[34, 62, 50], [52, 88, 52], [82, 118, 54], [124, 146, 62], [168, 172, 76]];
    reset([46, 38, 84], grass);
    current = 'camp';
    const dirt = [[126, 108, 84], [138, 120, 92], [150, 131, 100]];
    layGround((x, y, ix, iy, i) => {
      const s = slab(x, y, ix, iy, 10.6, 8.6, 3.2);
      if (!s) return 0;
      if (s === 1) return rgb(84, 76, 66);
      const v = clamp(noise(x * .5 + 3, y * .6 + 5) * .8 + (bayerAt(ix, iy) - .5) * .16 + .1, 0, .99);
      const along = clamp(((x - CAMP.gate.x) * 7.2 + (y - CAMP.gate.y) * 6.2) / 90.3, 0, 1);
      const px = CAMP.gate.x + 7.2 * along, py = CAMP.gate.y + 6.2 * along;
      const path = Math.hypot(x - px, y - py) + (noise(x * 1.1, y * 1.1) - .5) * .8;
      if (path < .95 || Math.hypot(x - CAMP.fire.x, y - CAMP.fire.y) < 2.1 + (noise(x * 1.4, y * 1.4) - .5)) return rgb(...dirt[Math.floor(v * 3)]);
      kinds[i] = KIND_GRASS;
      return rgb(...grass[1 + Math.floor(v * 3)]);
    });
    // the dungeon mouth: a stone arch over a black doorway
    const stone = C(128, 126, 122), stoneAlt = C(112, 110, 110), capc = C(150, 148, 140), g = CAMP.gate;
    box(g.x - 1.9, g.y - 1.2, 0, g.x - .9, g.y, 2.6, stone, 1, capc);
    box(g.x + .9, g.y - 1.2, 0, g.x + 1.9, g.y, 2.6, stoneAlt, 2, capc);
    box(g.x - 2.1, g.y - 1.3, 2.6, g.x + 2.1, g.y + .1, 3.3, stone, 3, capc);
    box(g.x - .9, g.y - 1.2, 0, g.x + .9, g.y - .5, 2.6, C(24, 20, 30), 4);
    for (let k = 0; k < 3; k++) box(g.x - .9, g.y - .45 + k * .3, 0, g.x + .9, g.y - .15 + k * .3, .36 - k * .12, stoneAlt, 5 + k, capc);
    castShadow(g.x, g.y - .4, 1.6, 1.5); castShadow(g.x + 1.4, g.y - .4, .8, 1);
    torch(g.x - 1.4, g.y + .05, 1.9, [255, 170, 70], true); torch(g.x + 1.4, g.y + .05, 1.9, [255, 170, 70], true);
    // campfire: a ring of stones around crossed logs
    const f = CAMP.fire;
    for (let k = 0; k < 8; k++) sphere(f.x + Math.cos(k * .785) * .62, f.y + Math.sin(k * .785) * .62, .1, .17, k % 2 ? stone : stoneAlt, 'rough');
    capsule([f.x - .4, f.y - .3, .12], [f.x + .4, f.y + .3, .2], .11, .11, () => BARK, 'rough');
    capsule([f.x - .4, f.y + .3, .14], [f.x + .4, f.y - .3, .22], .11, .11, () => BARK, 'rough');
    lights.push({ x: f.x, y: f.y, z: .5, color: [255, 150, 60], rad: 46, fire: true });
    // a log to sit on, and a tent
    capsule([f.x - 2.4, f.y + 1.9, .26], [f.x - .6, f.y + 2.6, .26], .27, .27, z => BARK, 'rough');
    shadeRow(f.x - 2.4, f.y + 1.9, f.x - .6, f.y + 2.6, .3, .3);
    const canvasA = C(206, 182, 138), canvasB = C(186, 96, 72), tx = 5, ty = -3.2;
    for (let k = 0; k < 8; k++) box(tx - 1.5, ty - 1.3 + k * .16, k * .26, tx + 1.5, ty + 1.3 - k * .16, k * .26 + .27, k % 3 === 1 ? canvasB : canvasA, k, canvasA);
    box(tx + 1.5, ty - .35, 0, tx + 1.52, ty + .35, 1.3, C(40, 30, 36), 9);
    shadeRow(tx + .6, ty - 1, tx + .6, ty + 1, 1, .9);
    // supply crates beside the tent
    box(3, -5.2, 0, 3.9, -4.3, .8, C(132, 98, 64), 11, C(158, 120, 78));
    box(3.2, -5, .8, 3.8, -4.4, 1.35, C(120, 88, 58), 12, C(150, 112, 72));
    castShadow(3.5, -4.8, .7, .7);
    growTree(-7.6, 2.2, .92, 380, 10);
    growTree(7.2, 3.8, .8, 320, 500);
    growTree(1.2, -7.2, .86, 360, 900);
    growGrass(.17);
    seal();
  }
  return { dungeon, camp, lights, CAMP, get current() { return current; } };
})();
