'use strict';
// Game content: biomes, monsters, bosses, upgrades and the numbers that scale them. No DOM, no drawing.
const ARENA = { x: 9, y: 7 };
const STAIRS = { x: -7.1, y: -5.2 };

const BIOMES = [
  { name: 'Mossy Cellar', feature: 'moss', tones: [[92, 100, 96], [102, 110, 104], [112, 119, 110], [122, 128, 116]], wall: [118, 120, 112], cool: [46, 38, 84], flame: [255, 170, 70] },
  { name: 'Bone Crypt', feature: 'bones', tones: [[110, 102, 118], [120, 112, 126], [130, 122, 134], [140, 132, 142]], wall: [136, 126, 140], cool: [52, 34, 92], flame: [150, 235, 190] },
  { name: 'Ember Forge', feature: 'lava', tones: [[74, 62, 66], [84, 70, 72], [94, 78, 78], [104, 86, 84]], wall: [96, 76, 74], cool: [70, 26, 44], flame: [255, 130, 50] },
  { name: 'Frost Vault', feature: 'ice', tones: [[150, 176, 200], [162, 186, 208], [174, 196, 216], [186, 206, 224]], wall: [150, 172, 198], cool: [40, 60, 120], flame: [150, 210, 255] },
  { name: 'The Void', feature: 'void', tones: [[58, 46, 84], [66, 52, 94], [74, 58, 104], [82, 64, 114]], wall: [74, 56, 104], cool: [24, 16, 60], flame: [214, 120, 255] },
  { name: 'Drowned Halls', feature: 'water', tones: [[44, 86, 96], [52, 98, 106], [60, 110, 116], [70, 122, 124]], wall: [64, 104, 112], cool: [16, 44, 76], flame: [120, 240, 220] },
  { name: 'Gilded Tomb', feature: 'gold', tones: [[150, 124, 84], [164, 136, 92], [178, 148, 100], [192, 160, 108]], wall: [170, 138, 92], cool: [70, 40, 50], flame: [255, 214, 100] },
  { name: 'Blood Garden', feature: 'thorn', tones: [[78, 40, 50], [90, 46, 56], [102, 52, 62], [114, 58, 68]], wall: [96, 52, 62], cool: [50, 14, 40], flame: [255, 90, 110] },
  { name: 'Storm Spire', feature: 'storm', tones: [[70, 78, 104], [80, 88, 116], [90, 98, 128], [100, 108, 140]], wall: [84, 92, 124], cool: [20, 30, 84], flame: [150, 220, 255] },
  { name: 'The Last Floors', feature: 'heart', tones: [[36, 24, 40], [44, 28, 48], [52, 32, 56], [62, 36, 64]], wall: [56, 30, 58], cool: [40, 8, 40], flame: [255, 80, 190] },
];
// The floor each biome begins on. The first five pass quickly; the deep ones are long.
const BIOME_FROM = [1, 6, 11, 16, 21, 26, 41, 56, 71, 86];
const LAST_FLOOR = 100; // clear it and the dungeon is beaten
const biomeOf = floor => BIOMES[BIOME_FROM.filter(from => from <= floor).length - 1];

// Base stats are for floor 1; hp, damage and gold all scale with the floor.
const MONSTERS = {
  slime: { name: 'Slime', min: 1, cost: 1, hp: 18, dmg: 3, spd: 2.3, atk: 1.2, range: .5, r: .42, gold: 2, ai: 'melee', shape: 'slime', color: [104, 176, 86], tip: 'hops straight at you' },
  bat: { name: 'Cave Bat', min: 2, cost: 1, hp: 12, dmg: 3, spd: 4.6, atk: .8, range: .4, r: .3, gold: 2, ai: 'melee', fly: 1.2, swoop: true, shape: 'bat', color: [118, 90, 136], tip: 'dives through you and wheels round for another pass' },
  spitter: { name: 'Spore Cap', min: 3, cost: 2, hp: 26, dmg: 7, spd: 1.4, atk: 2.1, range: 6, r: .45, gold: 4, ai: 'ranged', shape: 'cap', color: [200, 84, 72], shot: [176, 220, 96], tip: 'lobs spores from across the room' },
  bigslime: { name: 'Fat Slime', min: 4, cost: 3, hp: 62, dmg: 9, spd: 1.7, atk: 1.5, range: .6, r: .72, gold: 5, ai: 'melee', shape: 'slime', scale: 1.7, color: [70, 150, 116], split: 'slime', tip: 'bursts into two slimes' },
  skeleton: { name: 'Skeleton', min: 6, cost: 2, hp: 46, dmg: 9, spd: 2.6, atk: 1.1, range: .7, r: .42, gold: 5, ai: 'melee', shape: 'skeleton', color: [226, 220, 200], tip: 'sturdy swordsman' },
  bomber: { name: 'Powder Imp', min: 7, cost: 2, hp: 18, dmg: 20, spd: 4.2, atk: 1, range: .5, r: .38, gold: 5, ai: 'bomber', shape: 'bomber', color: [70, 66, 80], tip: 'explodes on everyone nearby, friend or foe' },
  shaman: { name: 'Shaman', min: 8, cost: 3, hp: 40, dmg: 6, spd: 1.8, atk: 2.4, range: 6.5, r: .42, gold: 8, ai: 'healer', shape: 'robed', color: [64, 140, 120], shot: [120, 240, 180], tip: 'heals the monsters around it' },
  ghost: { name: 'Ghost', min: 9, cost: 2, hp: 34, dmg: 11, spd: 2.8, atk: 1.2, range: .6, r: .42, gold: 7, ai: 'melee', fly: .5, phase: true, shape: 'ghost', color: [206, 216, 240], tip: 'fades out of reach, then strikes' },
  ember: { name: 'Ember', min: 11, cost: 2, hp: 50, dmg: 10, spd: 2.7, atk: 1.1, range: .6, r: .45, gold: 8, ai: 'melee', trail: true, burns: true, shape: 'ember', color: [240, 124, 44], tip: 'leaves the floor burning behind it' },
  charger: { name: 'Ram', min: 12, cost: 3, hp: 84, dmg: 14, spd: 2.4, atk: 1.3, range: .8, r: .6, gold: 10, ai: 'charger', shape: 'ram', color: [156, 100, 72], tip: 'lines up a charge, then stuns itself' },
  warlock: { name: 'Warlock', min: 13, cost: 3, hp: 44, dmg: 16, spd: 1.8, atk: 2.8, range: 7, r: .42, gold: 11, ai: 'caster', shape: 'robed', color: [124, 62, 156], shot: [210, 100, 255], tip: 'marks the ground, then it erupts' },
  brute: { name: 'Brute', min: 14, cost: 4, hp: 150, dmg: 15, spd: 1.7, atk: 2.0, range: .9, r: .75, gold: 14, ai: 'melee', slam: 1.8, windup: .6, shape: 'brute', color: [124, 114, 104], tip: 'slow, with a crushing ground slam' },
  frostling: { name: 'Frostling', min: 16, cost: 2, hp: 55, dmg: 11, spd: 3.0, atk: 1.0, range: .6, r: .42, gold: 10, ai: 'melee', chill: true, shape: 'frostling', color: [136, 196, 238], tip: 'its touch slows your sword arm' },
  blinker: { name: 'Blink Shard', min: 17, cost: 3, hp: 60, dmg: 16, spd: 2.4, atk: 1.1, range: .7, r: .42, gold: 13, ai: 'melee', blink: 3.2, fly: .6, shape: 'crystal', color: [196, 124, 244], tip: 'teleports behind you' },
  hive: { name: 'Hive', min: 18, cost: 4, hp: 170, dmg: 0, spd: 0, atk: 3.2, range: 0, r: .8, gold: 16, ai: 'spawner', spawns: 'bat', shape: 'hive', color: [176, 136, 74], tip: 'keeps hatching bats until you break it' },
  reaper: { name: 'Reaper', min: 19, cost: 4, hp: 110, dmg: 15, spd: 3.4, atk: 1.15, range: .9, r: .45, gold: 18, ai: 'melee', steal: .35, shape: 'reaper', color: [56, 48, 68], tip: 'heals itself with every cut' },

  // the void
  mite: { name: 'Void Mite', min: 21, cost: 1, hp: 26, dmg: 9, spd: 4.4, atk: .7, range: .4, r: .28, gold: 4, ai: 'melee', shape: 'mite', color: [150, 96, 210], tip: 'never comes alone' },
  hound: { name: 'Void Hound', min: 23, cost: 3, hp: 96, dmg: 15, spd: 3.6, atk: 1.1, range: .7, r: .5, gold: 16, ai: 'leaper', leap: 4.5, shape: 'hound', color: [96, 70, 150], tip: 'leaps the room and lands where you stand' },
  // drowned halls
  caller: { name: 'Tide Caller', min: 26, cost: 3, hp: 62, dmg: 9, spd: 1.9, atk: 2.6, range: 6.5, r: .42, gold: 16, ai: 'ranged', burst: 3, shotChill: true, shape: 'robed', color: [40, 130, 150], shot: [120, 230, 240], tip: 'throws a fan of freezing water' },
  totem: { name: 'Ward Totem', min: 30, cost: 3, hp: 120, dmg: 8, spd: 1.5, atk: 1.6, range: .6, r: .5, gold: 18, ai: 'aura', aura: 'warded', reach: 3.6, shape: 'totem', color: [70, 150, 190], shot: [120, 210, 255], tip: 'everything near it takes less than half the damage' },
  knight: { name: 'Sunken Knight', min: 35, cost: 4, hp: 150, dmg: 16, spd: 2.4, atk: 1.2, range: .8, r: .5, gold: 20, ai: 'melee', guard: 5, scale: 1.2, shape: 'skeleton', tint: [96, 150, 150], color: [96, 150, 150], tip: 'raises its shield again every few seconds' },
  // gilded tomb
  nest: { name: 'Scarab Nest', min: 41, cost: 4, hp: 190, dmg: 0, spd: 0, atk: 2.2, range: 0, r: .8, gold: 20, ai: 'spawner', spawns: 'mite', shape: 'hive', color: [214, 170, 70], tip: 'pours out mites until you break it' },
  mummy: { name: 'Mummy', min: 45, cost: 3, hp: 120, dmg: 15, spd: 2.2, atk: 1.2, range: .8, r: .45, gold: 20, ai: 'melee', rise: true, shape: 'skeleton', tint: [214, 196, 150], color: [214, 196, 150], tip: 'gets up again the first time it falls' },
  mortar: { name: 'Tomb Mortar', min: 50, cost: 4, hp: 90, dmg: 15, spd: 1.2, atk: 3.2, range: 8, r: .55, gold: 22, ai: 'caster', volley: 3, scale: 1.3, shape: 'cap', color: [226, 180, 70], shot: [255, 220, 110], tip: 'marks three patches of ground at once' },
  // blood garden
  lasher: { name: 'Thorn Lasher', min: 56, cost: 3, hp: 130, dmg: 13, spd: 2, atk: 1.7, range: 1.9, r: .5, gold: 22, ai: 'melee', slam: 2.4, windup: .5, burns: true, shape: 'vine', color: [150, 50, 70], tip: 'whips everything within reach, and the cuts burn' },
  bloom: { name: 'Blood Bloom', min: 61, cost: 2, hp: 40, dmg: 16, spd: 3.8, atk: 1, range: .5, r: .42, gold: 14, ai: 'bomber', molten: true, scale: 1.2, shape: 'bomber', color: [150, 30, 60], tip: 'bursts, and leaves the ground burning' },
  wraith: { name: 'Wraith', min: 66, cost: 4, hp: 110, dmg: 16, spd: 3.2, atk: 1.1, range: .7, r: .42, gold: 24, ai: 'melee', fly: .5, phase: true, blink: 4, steal: .25, shape: 'ghost', color: [200, 70, 96], tip: 'fades, steps behind you and drinks what it cuts' },
  // storm spire
  gazer: { name: 'Storm Eye', min: 71, cost: 3, hp: 90, dmg: 20, spd: 2, atk: 3, range: 7.5, r: .45, gold: 24, ai: 'beam', fly: .9, shape: 'eye', color: [120, 170, 240], shot: [170, 230, 255], tip: 'draws a line across the room, then fires down it' },
  drummer: { name: 'Thunder Drum', min: 76, cost: 3, hp: 140, dmg: 8, spd: 1.5, atk: 1.6, range: .6, r: .5, gold: 22, ai: 'aura', aura: 'raged', reach: 4, shape: 'totem', color: [226, 190, 80], shot: [255, 226, 120], tip: 'everything near it strikes and runs half again as fast' },
  colossus: { name: 'Colossus', min: 81, cost: 5, hp: 260, dmg: 17, spd: 1.9, atk: 2, range: 1, r: .85, gold: 30, ai: 'charger', slam: 2, windup: .6, scale: 1.3, shape: 'brute', color: [86, 96, 130], tip: 'charges the length of the room, then slams' },
  // the last floors
  spawnling: { name: 'Heartspawn', min: 86, cost: 3, hp: 120, dmg: 14, spd: 2.4, atk: 1.3, range: .6, r: .6, gold: 20, ai: 'melee', split: 'mite', molten: true, scale: 1.4, shape: 'slime', color: [214, 50, 140], tip: 'bursts into mites and fire' },
  seraph: { name: 'Fallen Seraph', min: 91, cost: 4, hp: 100, dmg: 10, spd: 3, atk: 2.4, range: 6, r: .42, gold: 26, ai: 'ranged', burst: 5, fly: .9, shape: 'ghost', color: [255, 226, 150], shot: [255, 240, 170], tip: 'looses five bolts in a fan' },
  herald: { name: 'Herald', min: 95, cost: 4, hp: 110, dmg: 14, spd: 1.8, atk: 2.6, range: 7, r: .42, gold: 28, ai: 'healer', mass: true, shape: 'robed', color: [150, 30, 110], shot: [255, 120, 210], tip: 'heals every monster in the room at once' },
};
for (const id in MONSTERS) MONSTERS[id].id = id;
// The kinds that hang back and work from a distance, and how much each is worth reaching first.
const BACK_LINE = { spawner: 1, ranged: 2, beam: 2, caster: 3, healer: 4, aura: 5 };

const BOSSES = [
  { id: 'kingslime', name: 'King Slime', hp: 480, dmg: 11, spd: 1.8, atk: 1.4, range: 1.0, r: 1.3, gold: 60, ai: 'boss', boss: true, shape: 'slime', scale: 3.1, crown: true, color: [92, 190, 112], moves: ['summon:slime:3', 'slam'], moveCd: 4.6 },
  { id: 'bonelord', name: 'The Bone Lord', hp: 560, dmg: 13, spd: 2.2, atk: 1.2, range: 1.1, r: .9, gold: 70, ai: 'boss', boss: true, shape: 'skeleton', scale: 2.1, crown: true, color: [232, 226, 204], moves: ['summon:skeleton:2', 'barrage', 'slam'], moveCd: 4 },
  { id: 'golem', name: 'Forge Golem', hp: 660, dmg: 15, spd: 1.6, atk: 1.6, range: 1.2, r: 1.2, gold: 80, ai: 'boss', boss: true, shape: 'brute', scale: 1.9, trail: true, burns: true, color: [104, 78, 76], moves: ['rain', 'slam', 'summon:ember:2', 'charge'], moveCd: 3.8 },
  { id: 'lich', name: 'The Pale Lich', hp: 600, dmg: 14, spd: 2.2, atk: 1.3, range: 1.1, r: .8, gold: 90, ai: 'boss', boss: true, shape: 'robed', scale: 1.9, crown: true, chill: true, color: [150, 204, 232], shot: [150, 220, 255], moves: ['blink', 'nova', 'summon:ghost:2', 'rain', 'barrage'], moveCd: 3.4 },
  { id: 'hollow', name: 'The Hollow Eye', hp: 620, dmg: 15, spd: 2.2, atk: 1.4, range: 1.1, r: 1, gold: 100, ai: 'boss', boss: true, fly: .6, shape: 'eye', scale: 2.4, color: [170, 110, 240], shot: [220, 150, 255], moves: ['rays', 'summon:mite:5', 'blink', 'barrage'], moveCd: 3.4 },
  { id: 'tide', name: 'The Tide Mother', hp: 680, dmg: 15, spd: 2, atk: 1.3, range: 1.1, r: .85, gold: 110, ai: 'boss', boss: true, shape: 'robed', scale: 2.1, crown: true, chill: true, color: [40, 150, 160], shot: [120, 240, 240], moves: ['nova', 'summon:caller:2', 'rain', 'barrage', 'rays'], moveCd: 3.2 },
  { id: 'gilded', name: 'The Gilded King', hp: 760, dmg: 16, spd: 2.4, atk: 1.2, range: 1.2, r: .95, gold: 120, ai: 'boss', boss: true, shape: 'skeleton', scale: 2.3, crown: true, tint: [236, 196, 90], color: [236, 196, 90], shot: [255, 226, 120], moves: ['summon:knight:2', 'charge', 'rain', 'slam', 'barrage'], moveCd: 3.2 },
  { id: 'thorn', name: 'The Thorn Queen', hp: 820, dmg: 16, spd: 2, atk: 1.5, range: 1.6, r: 1.1, gold: 130, ai: 'boss', boss: true, slam: 2.2, burns: true, shape: 'vine', scale: 2.2, crown: true, color: [170, 40, 70], shot: [255, 110, 130], moves: ['rays', 'summon:hound:2', 'slam', 'rain', 'charge'], moveCd: 3 },
];
// What waits on the last floor. Below half health it loses patience.
const KEEPER = { id: 'keeper', name: 'The Keeper of the Last Floor', hp: 1500, dmg: 17, spd: 2.6, atk: 1.2, range: 1.3, r: 1.1, gold: 400, ai: 'boss', boss: true, last: true, steal: .05, shape: 'reaper', scale: 2.4, crown: true, color: [70, 30, 80], shot: [255, 110, 210], moves: ['rays', 'summon:wraith:2', 'nova', 'rain', 'charge', 'barrage', 'blink', 'slam'], moveCd: 2.8, enrage: .5 };
const bossOf = floor => (floor >= LAST_FLOOR ? KEEPER : BOSSES[(floor / 5 - 1) % BOSSES.length]);

const ELITES = {
  swift: { name: 'Swift', color: [255, 220, 80] },
  armored: { name: 'Armored', color: [170, 176, 190] },
  vampiric: { name: 'Vampiric', color: [220, 60, 80] },
  shielded: { name: 'Shielded', color: [90, 170, 255] },
  molten: { name: 'Molten', color: [255, 120, 40] },
};

// How much each floor multiplies the one before. Steep while the hero is finding his feet, gentle after
// the knee, so that the last floor is a long way off and still within reach. Past the knee it is damage that
// decides how deep a build gets; health only decides how long a fight lasts, so it grows the slowest.
const KNEE = 25;
const curve = (early, late) => f => Math.pow(early, Math.min(f, KNEE) - 1) * Math.pow(late, Math.max(0, f - KNEE));
const hpMul = curve(1.25, 1.11);
const dmgMul = curve(1.18, 1.15);
const goldMul = curve(1.1, 1.15);
const eliteChance = f => f < 4 ? 0 : Math.min(.45, (f - 3) * .035);
const floorBonus = f => Math.round(8 + 6 * f * goldMul(f));

// What a floor holds: waves of monster ids, an optional boss, and the monster that is new on this floor.
function planFloor(floor, rnd = Math.random) {
  const pool = Object.values(MONSTERS).filter(m => m.min <= floor);
  const fresh = pool.find(m => m.min === floor) || null;
  if (floor % 5 === 0) {
    const escorts = [];
    for (let n = 0; n < Math.min(4, 1 + Math.floor(floor / 10)); n++) escorts.push(pool[pool.length - 1 - (n % 3)].id);
    return { boss: bossOf(floor), waves: [escorts], fresh: null };
  }
  const weight = m => 1 / (1 + (floor - m.min) * .3) + (m.min === floor ? 3 : 0);
  const total = pool.reduce((s, m) => s + weight(m), 0);
  const pick = () => {
    let roll = rnd() * total;
    for (const m of pool) { roll -= weight(m); if (roll <= 0) return m; }
    return pool[0];
  };
  let budget = Math.min(24, 2 + floor * 1.35);
  const all = [];
  if (fresh) for (let n = 0; n < (fresh.cost >= 3 ? 1 : 2); n++) { all.push(fresh.id); budget -= fresh.cost; }
  while (budget > 0) { const m = pick(); all.push(m.id); budget -= m.cost; }
  const count = floor < 3 ? 2 : 3, waves = Array.from({ length: count }, () => []);
  all.forEach((id, n) => waves[n % count].push(id));
  return { boss: null, waves: waves.filter(w => w.length), fresh };
}

const pct = v => Math.round(v * 100) + '%';
// The skill tree. Every skill outside the first ring grows from another: `needs` names it and `rank`
// says how far that one must be taken first (1 unless given). `at` is the skill's place on the tree's
// grid, with the hero at 0,0, `icon` its glyph (game/glyphs.js) and `tier` how far along its line it is.
// desc(n) says what owning n ranks does; rank 0 is never described.
// `source` is the label the sim books the skill's damage under, `heals` the one for its healing.
const times = n => { const v = Math.pow(1.5, n); return '×' + (v >= 100 ? Math.round(v) : v >= 10 ? v.toFixed(1) : v.toFixed(2)); };
const UPGRADES = [
  { id: 'edge', branch: 'Might', icon: 'sword', name: 'Whetstone', at: [0, -1], max: 30, base: 10, grow: 2.1, desc: n => `Sword damage ${times(n)}. Everything you own hits harder with it.` },
  { id: 'lunge', branch: 'Might', icon: 'dash', name: 'Lunge', at: [-1, -1], max: 1, base: 40, grow: 1, desc: () => 'Dash across the room at whatever hangs back, and strike as you land. Recharges in 3s.' },
  { id: 'rush', branch: 'Might', icon: 'dash', tier: 2, name: 'Blade Rush', at: [-2, -2], needs: 'lunge', max: 1, base: 2500, grow: 1, source: 'rush', desc: () => 'The lunge cuts everything in its path for 300% damage and recharges twice as fast.' },
  { id: 'cleave', branch: 'Might', icon: 'arc', name: 'Wide Swing', at: [0, -2], needs: 'edge', max: 1, base: 150, grow: 1, source: 'cleave', desc: () => 'Every swing also carves through whatever stands beside your target, for 60% damage.' },
  { id: 'reap', branch: 'Might', icon: 'arc', tier: 2, name: 'Reaping Arc', at: [0, -3], needs: 'cleave', max: 1, base: 6000, grow: 1, source: 'cleave', desc: () => 'Your swing reaches further and cuts everything around you for full damage.' },
  { id: 'haste', branch: 'Might', icon: 'haste', name: 'Quick Hands', at: [-1, -2], needs: 'edge', rank: 2, max: 3, base: 200, grow: 6, desc: n => `Swing ${pct(1 - Math.pow(.8, n))} faster.` },
  { id: 'crit', branch: 'Might', icon: 'eye', name: 'Killer Instinct', at: [1, -2], needs: 'edge', rank: 2, max: 3, base: 250, grow: 6, desc: n => `${pct(.05 + .15 * n)} chance to crit for double damage.` },
  { id: 'exec', branch: 'Might', icon: 'eye', tier: 2, name: 'Executioner', at: [1, -3], needs: 'crit', rank: 2, max: 1, base: 20000, grow: 1, desc: () => 'Crits deal triple damage and send monsters flying.' },
  { id: 'surge', branch: 'Might', icon: 'haste', tier: 2, name: 'Bloodlust', at: [-1, -3], needs: 'haste', max: 3, base: 3000, grow: 8, desc: n => `Every kill quickens your sword by ${pct(SURGE.each)} for ${SURGE.lasts}s, up to ${pct(SURGE.each * SURGE.stacks * n)}.` },
  { id: 'quake', branch: 'Might', icon: 'dash', tier: 3, name: 'Earthshaker', at: [-2, -3], needs: 'rush', max: 1, base: 200000, grow: 1, source: 'rush', desc: () => 'The lunge lands with a shockwave: 200% damage to everything around you, stunned for 1s.' },
  { id: 'echo', branch: 'Might', icon: 'arc', tier: 3, name: 'Echo Strike', at: [0, -4], needs: 'reap', max: 3, base: 400000, grow: 15, desc: n => `${pct(.15 * n)} of your swings strike twice.` },
  { id: 'sunder', branch: 'Might', icon: 'eye', tier: 3, name: 'Sunder', at: [1, -4], needs: 'exec', max: 3, base: 1000000, grow: 15, desc: n => `Your sword leaves a wound: for ${SUNDER_LASTS}s the monster takes ${pct(.25 * n)} more damage from everything.` },

  { id: 'hide', branch: 'Body', icon: 'shield', name: 'Thick Hide', at: [-1, 0], max: 30, base: 10, grow: 2.1, desc: n => `Health ${times(n)}.` },
  { id: 'bandage', branch: 'Body', icon: 'cross', name: 'Field Bandages', at: [-2, 0], needs: 'hide', max: 1, base: 90, grow: 1, heals: 'bandage', desc: () => 'Recover 20% of your health each time you descend.' },
  { id: 'tonic', branch: 'Body', icon: 'cross', tier: 2, name: 'Deep Tonic', at: [-3, 0], needs: 'bandage', max: 1, base: 4000, grow: 1, heals: 'bandage', desc: () => 'Recover 45% of your health each time you descend.' },
  { id: 'leech', branch: 'Body', icon: 'drop', name: 'Thirsty Blade', at: [-2, 1], needs: 'hide', rank: 2, max: 2, base: 800, grow: 12, heals: 'leech', desc: n => `Heal ${pct(.05 * n)} of the damage your sword deals.` },
  { id: 'purse', branch: 'Body', icon: 'bag', name: 'Hidden Purse', at: [-2, -1], needs: 'hide', max: 2, base: 150, grow: 20, desc: n => `Keep ${pct(DEATH_KEEP + .25 * n)} of your loot when you die, instead of ${pct(DEATH_KEEP)}.` },
  { id: 'feather', branch: 'Body', icon: 'feather', name: 'Phoenix Feather', at: [-3, -1], needs: 'purse', max: 2, base: 2500, grow: 25, desc: n => `Rise from death ${n > 1 ? 'twice' : 'once'} per run in a burst of flame.` },
  { id: 'greed', branch: 'Body', icon: 'coin', name: 'Treasure Sense', at: [-3, -2], needs: 'purse', max: 3, base: 2000, grow: 12, desc: n => `The bonus for clearing a floor is worth ${pct(.5 * n)} more.` },
  { id: 'wind', branch: 'Body', icon: 'cross', tier: 3, name: 'Second Wind', at: [-4, 0], needs: 'tonic', max: 1, base: 2000000, grow: 1, heals: 'wind', desc: () => 'Once a floor, when your health falls below 30%, recover 40% of it.' },
  { id: 'aegis', branch: 'Body', icon: 'shield', tier: 2, name: 'Aegis', at: [-3, 1], needs: 'leech', max: 3, base: 20000, grow: 20, desc: n => `Start every floor behind a shield that turns ${2 * n} blows.` },
  { id: 'dodge', branch: 'Body', icon: 'wind', name: 'Sidestep', at: [-3, 2], needs: 'leech', max: 3, base: 50000, grow: 20, desc: n => `${pct(.1 * n)} chance to step out of the way of a blow.` },
  { id: 'thorns', branch: 'Body', icon: 'thorn', name: 'Spiked Mail', at: [-4, 2], needs: 'dodge', max: 3, base: 150000, grow: 15, source: 'thorns', desc: n => `Whatever strikes you takes ${pct(2 * n)} of your sword damage back.` },

  { id: 'whirl', branch: 'Arts', icon: 'spiral', name: 'Whirlwind', at: [1, 0], max: 1, base: 60, grow: 1, source: 'whirl', desc: () => 'Every 5s, spin and hurl back everything around you for 180% damage.' },
  { id: 'cyclone', branch: 'Arts', icon: 'spiral', tier: 2, name: 'Cyclone', at: [2, -1], needs: 'whirl', max: 1, base: 3000, grow: 1, source: 'whirl', desc: () => 'The whirlwind reaches half again as far, hits for 300% and comes every 3.2s.' },
  { id: 'focus', branch: 'Arts', icon: 'star', name: 'Arcane Focus', at: [2, 0], needs: 'whirl', max: 3, base: 500, grow: 6, desc: n => `Every art deals ${times(n)} damage.` },
  { id: 'nova', branch: 'Arts', icon: 'flake', name: 'Frost Ward', at: [2, 1], needs: 'whirl', max: 1, base: 1500, grow: 1, source: 'nova', desc: () => 'When you are hurt, a burst of frost strikes everything nearby for 150% damage and freezes it for 2s. Recharges in 9s.' },
  { id: 'shatter', branch: 'Arts', icon: 'flake', tier: 2, name: 'Shatter', at: [3, 2], needs: 'nova', max: 1, base: 15000, grow: 1, source: 'nova', desc: () => 'Frozen monsters take double damage from everything, and the ward recharges in 6s.' },
  { id: 'chain', branch: 'Arts', icon: 'bolt', name: 'Storm Edge', at: [3, -1], needs: 'focus', max: 1, base: 1200, grow: 1, source: 'chain', desc: () => '35% of your hits arc lightning through 3 more monsters.' },
  { id: 'storm', branch: 'Arts', icon: 'bolt', tier: 2, name: 'Thunderhead', at: [4, -1], needs: 'chain', max: 1, base: 14000, grow: 1, source: 'chain', desc: () => '60% of your hits arc through 6 more monsters, and the lightning bites harder.' },
  { id: 'blades', branch: 'Arts', icon: 'blade', name: 'Spirit Blades', at: [3, 0], needs: 'focus', max: 1, base: 2000, grow: 1, source: 'blades', desc: () => 'Two ghost blades orbit you and cut whatever they touch.' },
  { id: 'dance', branch: 'Arts', icon: 'blade', tier: 2, name: 'Blade Dance', at: [4, 0], needs: 'blades', max: 1, base: 25000, grow: 1, source: 'blades', desc: () => 'Four blades, and they sweep out across the room and back.' },
  { id: 'meteor', branch: 'Arts', icon: 'comet', name: 'Falling Star', at: [3, 1], needs: 'focus', max: 1, base: 4500, grow: 1, source: 'meteor', desc: () => 'Every 5s a meteor crashes into the crowd for 350% damage and sets it alight.' },
  { id: 'shower', branch: 'Arts', icon: 'comet', tier: 2, name: 'Starfall', at: [4, 1], needs: 'meteor', max: 1, base: 45000, grow: 1, source: 'meteor', desc: () => 'Three meteors at a time, every 4s.' },
  { id: 'vortex', branch: 'Arts', icon: 'spiral', tier: 3, name: 'Vortex', at: [2, -2], needs: 'cyclone', max: 1, base: 800000, grow: 1, source: 'whirl', desc: () => 'The whirlwind first drags in every monster across half the room, then cuts them all.' },
  { id: 'tempo', branch: 'Arts', icon: 'hour', name: 'Quickening', at: [3, -2], needs: 'chain', max: 3, base: 30000, grow: 15, desc: n => `Your arts recharge ${pct(1 - Math.pow(.82, n))} faster.` },
  { id: 'overload', branch: 'Arts', icon: 'bolt', tier: 3, name: 'Overload', at: [5, -1], needs: 'storm', max: 1, base: 5000000, grow: 1, source: 'chain', desc: () => 'Lightning stuns what it strikes for 0.6s.' },
  { id: 'lance', branch: 'Arts', icon: 'sun', name: 'Sunlance', at: [5, 0], needs: 'dance', max: 1, base: 20000000, grow: 1, source: 'lance', desc: () => 'Every 6s a lance of light falls on the strongest monster in the room for 800% damage, and scorches what stands beside it.' },
  { id: 'supernova', branch: 'Arts', icon: 'comet', tier: 3, name: 'Supernova', at: [5, 1], needs: 'shower', max: 1, base: 60000000, grow: 1, source: 'meteor', desc: () => 'Every fourth star is a giant: triple damage over twice the ground.' },
  { id: 'still', branch: 'Arts', icon: 'flake', tier: 3, name: 'Stillness', at: [4, 2], needs: 'shatter', max: 1, base: 10000000, grow: 1, desc: () => 'Every 16s time stops for the monsters: every one of them freezes for 2.5s.' },

  { id: 'wolf', branch: 'Pack', icon: 'wolf', name: 'Wolf', at: [0, 1], max: 1, base: 80, grow: 1, source: 'wolf', desc: () => 'A wolf hunts beside you. It pounces on the monsters that hang back, stuns them and makes them fight it.' },
  { id: 'pack', branch: 'Pack', icon: 'wolf', tier: 2, name: 'Wolf Pack', at: [-1, 2], needs: 'wolf', max: 2, base: 700, grow: 8, source: 'wolf', desc: n => `${n + 1} wolves hunt beside you.` },
  { id: 'alpha', branch: 'Pack', icon: 'moon', name: "Alpha's Howl", at: [-2, 3], needs: 'pack', max: 1, base: 3500, grow: 1, desc: () => `A pounce that lands sets the pack howling: you and your companions attack ${pct(HOWL.haste - 1)} faster for ${HOWL.lasts}s. Once every ${HOWL.every}s.` },
  { id: 'dire', branch: 'Pack', icon: 'wolf', tier: 3, name: 'Dire Wolves', at: [-2, 4], needs: 'alpha', max: 1, base: 30000, grow: 1, source: 'wolf', desc: () => 'Your wolves grow huge: double health and damage, and their pounce stuns for longer.' },
  { id: 'bond', branch: 'Pack', icon: 'heart', name: 'Beast Bond', at: [0, 2], needs: 'wolf', max: 3, base: 600, grow: 6, desc: n => `Companions deal ${times(n)} damage and have ${times(n)} health.` },
  { id: 'magpie', branch: 'Pack', icon: 'bird', name: 'Greedy Magpie', at: [1, 2], needs: 'wolf', max: 1, base: 300, grow: 1, desc: () => 'A magpie picks over the dead. +30% gold from every kill.' },
  { id: 'hoard', branch: 'Pack', icon: 'bird', tier: 2, name: "Magpie's Hoard", at: [2, 2], needs: 'magpie', max: 1, base: 9000, grow: 1, desc: () => '+80% gold from every kill.' },
  { id: 'whistle', branch: 'Pack', icon: 'skull', name: 'Bone Whistle', at: [-1, 3], needs: 'bond', max: 1, base: 4000, grow: 1, source: 'whistle', desc: () => '30% of the monsters you kill rise as skeletons that guard you and draw your attackers onto themselves. Up to 2.' },
  { id: 'legion', branch: 'Pack', icon: 'skull', tier: 2, name: 'Bone Legion', at: [-1, 4], needs: 'whistle', max: 1, base: 35000, grow: 1, source: 'whistle', desc: () => '45% rise, up to 5, and each skeleton shrugs off its first two blows.' },
  { id: 'fairy', branch: 'Pack', icon: 'fairy', name: 'Mending Fairy', at: [0, 3], needs: 'bond', max: 1, base: 1800, grow: 1, heals: 'fairy', desc: () => 'A fairy mends 3% of your health every 3s while you fight.' },
  { id: 'ring', branch: 'Pack', icon: 'fairy', tier: 2, name: 'Fairy Ring', at: [0, 4], needs: 'fairy', max: 1, base: 20000, grow: 1, heals: 'fairy', desc: () => 'The fairy mends twice as much, and tends your companions too.' },
  { id: 'wisp', branch: 'Pack', icon: 'flame', name: 'Fire Wisp', at: [1, 3], needs: 'bond', max: 1, base: 1400, grow: 1, source: 'wisp', desc: () => 'A wisp drifts round the room hurling homing firebolts for 55% damage.' },
  { id: 'twin', branch: 'Pack', icon: 'flame', tier: 2, name: 'Twin Wisps', at: [1, 4], needs: 'wisp', max: 1, base: 12000, grow: 1, source: 'wisp', desc: () => 'A second wisp joins the first.' },
  { id: 'inferno', branch: 'Pack', icon: 'flame', tier: 3, name: 'Inferno', at: [2, 3], needs: 'wisp', max: 1, base: 40000, grow: 1, source: 'wisp', desc: () => 'Firebolts burst where they land and burn everything nearby.' },
  { id: 'dragon', branch: 'Pack', icon: 'dragon', name: 'Dragon Hatchling', at: [2, 4], needs: 'twin', max: 1, base: 60000, grow: 1, source: 'dragon', desc: () => 'A hatchling circles the room and strafes the thickest crowd with fire every 6s.' },
  { id: 'wyrm', branch: 'Pack', icon: 'dragon', tier: 2, name: 'Elder Wyrm', at: [3, 4], needs: 'dragon', max: 1, base: 250000, grow: 1, source: 'dragon', desc: () => 'The dragon grows, strafes every 3.5s, burns hotter and leaves the ground alight for longer.' },
  { id: 'scorch', branch: 'Pack', icon: 'dragon', tier: 3, name: 'Scorched Earth', at: [4, 4], needs: 'wyrm', max: 1, base: 150000000, grow: 1, source: 'dragon', desc: () => 'Dragonfire burns half again as hot, and the ground stays alight twice as long.' },
  { id: 'jackpot', branch: 'Pack', icon: 'coin', tier: 2, name: 'Jackpot', at: [3, 3], needs: 'hoard', max: 1, base: 3000000, grow: 1, desc: () => `One kill in ${Math.round(1 / JACKPOT.chance)} is a jackpot worth ${JACKPOT.worth} times the gold.` },
  { id: 'feast', branch: 'Pack', icon: 'heart', tier: 2, name: 'Feeding Frenzy', at: [-3, 4], needs: 'dire', max: 1, base: 1500000, grow: 1, desc: () => 'Every kill mends your wolves and skeletons by 15% of their health.' },
  { id: 'marrow', branch: 'Pack', icon: 'skull', tier: 3, name: 'Marrow Bomb', at: [-1, 5], needs: 'legion', max: 1, base: 4000000, grow: 1, source: 'whistle', desc: () => 'A skeleton that falls bursts, for 300% damage to everything around it.' },
  { id: 'guardian', branch: 'Pack', icon: 'fairy', tier: 3, name: 'Guardian Spirit', at: [0, 5], needs: 'ring', max: 1, base: 2500000, grow: 1, desc: () => 'Every 8s the fairy wraps you in a ward that turns one blow.' },
];
// Bloodlust: what each kill adds to the sword's speed, for how long, and how many kills count per rank.
const SURGE = { each: .04, lasts: 4, stacks: 5 };
const SUNDER_LASTS = 4;
const JACKPOT = { chance: 1 / 16, worth: 10 };
// The pack's howl: how often it can come, how long it lasts and how much faster the party attacks under it.
const HOWL = { every: 7, lasts: 3, haste: 1.5 };
// How far out the spirit blades ride at time t: a fixed ring, or with the Blade Dance a sweep out across the room and back.
const bladeReach = (H, t) => (H.dance ? 1.7 + 1.5 * (1 + Math.sin(t * 1.7)) : 1.7);
const upgradeById = Object.fromEntries(UPGRADES.map(u => [u.id, u]));
const costOf = (u, level) => Math.round(u.base * Math.pow(u.grow, level));
// Can this skill be learned yet, given the ranks owned?
const unlocked = (levels, u) => !u.needs || (levels[u.needs] || 0) >= (u.rank || 1);

// Everything the sim needs to know about the hero, from the ranks the player owns.
// A skill that builds on another is only ever owned with it, so the later one is tested first.
function heroStats(lv) {
  const L = id => lv[id] || 0, art = Math.pow(1.5, L('focus')), pet = Math.pow(1.5, L('bond')), quick = Math.pow(.82, L('tempo'));
  return {
    edge: L('edge'), dmg: 10 * Math.pow(1.5, L('edge')), hp: Math.round(100 * Math.pow(1.5, L('hide'))),
    atk: .72 * Math.pow(.8, L('haste')), crit: .05 + .15 * L('crit'), critMul: L('exec') ? 3 : 2, critKb: L('exec') ? 10 : 5,
    cleave: L('reap') ? 1 : L('cleave') ? .6 : 0, cleaveReach: L('reap') ? 3 : 2.1, cleaveArc: L('reap') ? 3.2 : 1.25,
    lunge: L('lunge'), lungeCd: L('rush') ? 1.5 : 3, rush: L('rush') ? 3 : 0, quake: L('quake'), leech: .05 * L('leech'),
    surge: SURGE.stacks * L('surge'), echo: .15 * L('echo'), sunder: 1 + .25 * L('sunder'),
    dodge: .1 * L('dodge'), thorns: 2 * L('thorns'), aegis: 2 * L('aegis'), wind: L('wind'), bonus: 1 + .5 * L('greed'),
    whirl: L('whirl'), vortex: L('vortex'), whirlCd: (L('cyclone') ? 3.2 : 5) * quick, whirlDmg: (L('cyclone') ? 3 : 1.8) * art, whirlReach: L('cyclone') ? 4 : 2.7,
    chain: L('storm') ? 6 : L('chain') ? 3 : 0, chainChance: L('storm') ? .6 : .35, chainDmg: (L('storm') ? .8 : .55) * art, overload: L('overload') ? .6 : 0,
    blades: L('dance') ? 4 : L('blades') ? 2 : 0, bladeDmg: .4 * art, dance: L('dance'),
    meteor: L('shower') ? 3 : L('meteor'), meteorCd: (L('shower') ? 4 : 5) * quick, meteorDmg: 3.5 * art, supernova: L('supernova'),
    lance: L('lance'), lanceCd: 6 * quick, lanceDmg: 8 * art, still: L('still'), stillCd: 16 * quick, stillTime: 2.5,
    nova: L('nova'), novaCd: (L('shatter') ? 6 : 9) * quick, novaTime: 2, novaDmg: 1.5 * art, shatter: L('shatter') ? 2 : 1,
    pet, wolf: L('wolf') + L('pack'), wolfMul: (L('dire') ? 2 : 1) * pet, dire: L('dire'), howl: L('alpha'),
    magpie: L('magpie'), goldBonus: L('hoard') ? 1.8 : L('magpie') ? 1.3 : 1, jackpot: L('jackpot'), feast: L('feast') ? .15 : 0,
    wisp: L('wisp') + L('twin'), wispDmg: .55 * pet, wispCd: 1.3, inferno: L('inferno'),
    fairy: L('fairy'), fairyHeal: L('ring') ? .06 : .03, ring: L('ring'), guardian: L('guardian'),
    whistle: L('whistle'), raiseChance: L('legion') ? .45 : .3, raiseMax: L('legion') ? 5 : 2, legion: L('legion'), marrow: L('marrow') ? 3 : 0,
    dragon: L('dragon'), dragonCd: L('wyrm') ? 3.5 : 6, dragonDmg: (L('wyrm') ? 2.5 : 1.5) * (L('scorch') ? 1.5 : 1) * pet, wyrm: L('wyrm'), scorch: L('scorch') ? 2 : 1,
    bandage: L('tonic') ? .45 : L('bandage') ? .2 : 0, keep: DEATH_KEEP + .25 * L('purse'), revives: L('feather'),
  };
}
const FLEE_KEEP = .6;   // the share of the loot kept by running from a fight
const DEATH_KEEP = .25; // and by dying, before the Hidden Purse

// A short fingerprint of every number that shapes a run. Recordings carry it, so the tools can tell
// whether a recording was made under the rules as they are now.
function rulesFingerprint() {
  const probe = [2, 7, 13, 21, 40, 80].map(f => [hpMul(f), dmgMul(f), goldMul(f), eliteChance(f), floorBonus(f)]);
  const prices = UPGRADES.map(u => [u.id, u.max, u.base, u.grow]); // not names or wording: they change no run
  const text = JSON.stringify([MONSTERS, BOSSES, KEEPER, BIOME_FROM, LAST_FLOOR, BACK_LINE, HOWL, SURGE, SUNDER_LASTS, JACKPOT, prices, ARENA, STAIRS, FLEE_KEEP, probe, heroStats({}), heroStats(Object.fromEntries(UPGRADES.map(u => [u.id, 1]))), heroStats(Object.fromEntries(UPGRADES.map(u => [u.id, u.max])))]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}
