'use strict';
// What each part of this game sounds like: a brief for each place and moment, which the kit's composer
// writes a tune from (kit/music/scales.js says what a brief holds). Nothing here is a note.
const Themes = (() => {
  const PLACES = {
    moss: { key: 2, scale: 'dorian', bpm: 112, wave: 'p25', busy: .35, bass: 'walk', arp: 'broken', drums: 'light', seed: 11 },
    bones: { key: 4, scale: 'minor', bpm: 104, wave: 'p50', busy: .25, bass: 'slow', arp: 'slow', drums: 'light', seed: 23 },
    lava: { key: 9, scale: 'spanish', bpm: 126, wave: 'p25', busy: .55, bass: 'pulse', arp: 'up', drums: 'rock', seed: 31 },
    ice: { key: 5, scale: 'lydian', bpm: 100, wave: 'p12', busy: .3, bass: 'slow', arp: 'updown', drums: 'light', seed: 47 },
    void: { key: 1, scale: 'phrygian', bpm: 96, wave: 'p50', busy: .2, bass: 'slow', arp: 'broken', drums: 'none', seed: 59 },
    water: { key: 7, scale: 'dorian', bpm: 108, wave: 'p25', busy: .4, bass: 'walk', arp: 'updown', drums: 'light', seed: 61 },
    gold: { key: 2, scale: 'spanish', bpm: 116, wave: 'p12', busy: .5, bass: 'pulse', arp: 'broken', drums: 'march', seed: 73 },
    thorn: { key: 11, scale: 'harmonic', bpm: 124, wave: 'p25', busy: .5, bass: 'walk', arp: 'up', drums: 'rock', seed: 89 },
    storm: { key: 4, scale: 'minor', bpm: 144, wave: 'p25', busy: .7, bass: 'drive', arp: 'updown', drums: 'gallop', seed: 97 },
    heart: { key: 0, scale: 'harmonic', bpm: 150, wave: 'p12', busy: .65, bass: 'drive', arp: 'updown', drums: 'gallop', seed: 113 },
  };
  // A boss plays its biome's key, darkened and driven hard.
  const BOSS = { bass: 'drive', arp: 'updown', drums: 'gallop', busy: .7, faster: 26 };
  const DARKER = { major: 'harmonic', lydian: 'minor', dorian: 'harmonic', minor: 'harmonic', harmonic: 'spanish', phrygian: 'spanish', spanish: 'harmonic' };
  const KEEPER = { key: 0, scale: 'spanish', bpm: 164, wave: 'p25', busy: .8, bass: 'drive', arp: 'updown', drums: 'gallop', seed: 131 };
  // The camp: E minor by the fire, slow, a plucked chord under a mellow lead.
  const CAMP = { key: 4, scale: 'minor', bpm: 84, wave: 'p50', busy: .25, bass: 'slow', arp: 'broken', drums: 'none', seed: 167 };
  const FALLEN = { key: 9, scale: 'minor', bpm: 72, wave: 'p50', busy: .12, bass: 'slow', arp: 'slow', drums: 'none', seed: 179 };
  const VICTORY = { key: 0, scale: 'major', bpm: 138, wave: 'p25', busy: .55, bass: 'walk', arp: 'up', drums: 'march', seed: 151 };

  const { theme } = Scales;
  function boss(feature) {
    const place = PLACES[feature];
    return theme('boss-' + feature, Object.assign({}, place, BOSS, { scale: DARKER[place.scale], bpm: place.bpm + BOSS.faster, seed: place.seed + 1 }));
  }
  // The theme for a moment of the game, and how far through its biome the floor is (0 to 1).
  function of(scene) {
    if (scene.place !== 'run') return { theme: theme('camp', CAMP), depth: 0 };
    const biome = biomeOf(scene.floor), n = BIOMES.indexOf(biome), from = BIOME_FROM[n], to = BIOME_FROM[n + 1] || LAST_FLOOR + 1;
    const depth = (scene.floor - from) / Math.max(1, to - from - 1);
    if (scene.fallen) return { theme: theme('fallen', FALLEN), depth: 0 };
    if (scene.won) return { theme: theme('victory', VICTORY), depth: 1 };
    if (scene.boss) return { theme: scene.floor >= LAST_FLOOR ? theme('keeper', KEEPER) : boss(biome.feature), depth };
    return { theme: theme(biome.feature, PLACES[biome.feature]), depth };
  }
  return { of, PLACES };
})();
