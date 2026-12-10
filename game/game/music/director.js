'use strict';
// Music: decides what should be sounding from what is happening, and has it played. All of it is
// written by the game (themes.js, composer.js): the camp has its tune, each biome has its own, a boss
// darkens and drives it, the band follows the fight, and a lament plays when the hero falls. It plays through the sound effects' output,
// so the one mute button silences everything.
const Music = (() => {
  // which instruments play, and how loud: at camp, between fights and in one
  const CAMP = { bass: .7, arp: 1, lead: .8 }, CALM = { bass: .6, arp: 1, lead: .3 }, LAMENT = { bass: .8, arp: .6, lead: 1 }, FIGHT = { bass: 1, arp: .7, lead: 1, drums: 1 };
  const MUFFLED = 1600, OPEN = 14000;  // the band behind a door between fights, Hz
  const SETTLE = 1.4, STRIKE = .25, HUSH = .5; // seconds to calm, to start a fight, to fall silent on the way out
  const DANGER = .35;                  // health below this share brings the worried figure in
  const RUSH = .07, PANIC = .05;       // how much faster the last floor of a biome plays, and a hero in danger
  const FULL = .5;                     // the harmony joins past this share of a biome
  const songs = {};
  let mixed = '', fought = false;

  // scene: { place: 'camp' } or { place: 'run', floor, boss, phase, hp (share left), fallen, won }.
  // Called every frame. Until the player's first click or key there is no sound to play through.
  function follow(scene) {
    if (!Sfx.context) return;
    const run = scene.place === 'run';
    if (run && scene.phase === 'over' && !scene.won && !scene.fallen) return Sequencer.stop(HUSH); // walked out
    const fight = run && !scene.fallen && (scene.won || scene.phase === 'fight'), danger = fight && !scene.won && scene.hp < DANGER;
    const boss = scene.boss && fight; // its tune ends with it: the biome's comes back while the player chooses
    const { theme, depth } = Themes.of(Object.assign({}, scene, { boss }));
    const same = Sequencer.playing === theme.id;
    Sequencer.play(songs[theme.id] || (songs[theme.id] = Composer.song(theme)), fight ? 'hit' : 'fade');
    if (fight && !fought && same) Sequencer.crash(); // a fight breaks out over the tune already playing
    fought = fight;
    Sequencer.pace = 1 + depth * RUSH + (danger ? PANIC : 0);
    const full = fight && (boss || scene.won || depth > FULL), key = [run, fight, danger, full, scene.fallen] + '';
    if (key === mixed) return;
    mixed = key;
    const levels = !run ? CAMP : scene.fallen ? LAMENT : fight ? Object.assign({ harmony: +full, tense: +danger }, FIGHT) : CALM;
    Sequencer.mix(levels, run && !fight && !scene.fallen ? MUFFLED : OPEN, fight || scene.fallen ? STRIKE : SETTLE);
  }
  return { follow, get playing() { return Sequencer.playing; } };
})();
