// CINDER BANNER — static game data: terrain, unit classes and the three campaign maps.
// Everything here is plain data so rules.js can stay pure and testable without a DOM.

export const BOARD_W = 12;
export const BOARD_H = 9;

// Terrain table. `cost` is the movement points spent entering the tile (Infinity = impassable),
// `def` is flat damage soaked by a defender standing on it, `evade` subtracts from the
// attacker's hit chance, and `heal` restores HP at the start of the owner's phase.
export const TERRAIN = {
  '.': { name: 'Ember Plain', cost: 1, def: 0, evade: 0, heal: 0, note: 'Open ground' },
  '=': { name: 'Ash Road', cost: 1, def: 0, evade: 0, heal: 0, note: 'Fast, exposed' },
  F: { name: 'Cinderwood', cost: 2, def: 1, evade: 20, heal: 0, note: '+1 DEF, +20 evade' },
  H: { name: 'Watch Hill', cost: 2, def: 1, evade: 10, heal: 0, note: '+1 DEF, +1 archer range' },
  '~': { name: 'Blackwater', cost: Infinity, def: 0, evade: 0, heal: 0, note: 'Impassable' },
  R: { name: 'Banner Ruin', cost: 1, def: 2, evade: 10, heal: 4, note: '+2 DEF, heals 4/turn' },
  B: { name: 'Stone Bridge', cost: 1, def: 0, evade: 0, heal: 0, note: 'Crossing' },
};

// Unit classes. range is [min, max] in Manhattan tiles. `ability` is the signature skill:
// kind decides targeting (adjacent enemy, ranged enemy, tile splash, ally heal, ally splash).
export const CLASSES = {
  knight: {
    label: 'Knight', hp: 34, atk: 11, def: 6, spd: 5, mov: 4, range: [1, 1], hit: 90, crit: 5,
    color: '#e8b34b', dark: '#8a5a1d', weapon: 'sword',
    ability: { name: 'Shield Bash', kind: 'adjacent', power: 5, cooldown: 2, status: 'stun',
      text: 'Slam an adjacent foe: 5 damage and STUN (skips its next phase).' },
    blurb: 'Armoured anchor. Soaks hits, bashes foes senseless.',
  },
  lancer: {
    label: 'Lancer', hp: 27, atk: 12, def: 4, spd: 8, mov: 6, range: [1, 1], hit: 88, crit: 15,
    color: '#4fc3d9', dark: '#1f6f83', weapon: 'lance',
    ability: { name: 'Ember Charge', kind: 'adjacent', power: 8, cooldown: 2, charge: true,
      text: 'Charge attack: +2 damage per tile moved this turn (max +8).' },
    blurb: 'Fast rider. The longer the run-up, the harder the lance lands.',
  },
  archer: {
    label: 'Archer', hp: 22, atk: 11, def: 3, spd: 9, mov: 5, range: [2, 3], hit: 92, crit: 20,
    color: '#9ed36a', dark: '#4d7a2c', weapon: 'bow',
    ability: { name: 'Longshot', kind: 'ranged', power: 14, cooldown: 2, range: [2, 4],
      text: 'One piercing arrow at range 2-4 for heavy damage.' },
    blurb: 'Deadly at range 2-3, helpless up close. Hills extend her reach.',
  },
  mage: {
    label: 'Mage', hp: 20, atk: 13, def: 2, spd: 7, mov: 4, range: [1, 2], hit: 85, crit: 10,
    color: '#c792ea', dark: '#6a3fa0', weapon: 'staff',
    ability: { name: 'Fireball', kind: 'splash', power: 10, cooldown: 3, range: [1, 3],
      text: 'Hurl a fireball: 10 damage to every foe in a 3x3 blast, and BURN.' },
    blurb: 'Fragile artillery. Fireball clears clustered enemies.',
  },
  cleric: {
    label: 'Cleric', hp: 24, atk: 7, def: 3, spd: 6, mov: 5, range: [1, 2], hit: 85, crit: 0,
    color: '#f2e3c6', dark: '#a98c5a', weapon: 'mace',
    ability: { name: 'Mend', kind: 'healSplash', power: 12, cooldown: 2, range: [0, 2],
      text: 'Restore 12 HP to an ally and 6 HP to allies beside them.' },
    blurb: 'Keeps the banner standing. Mend splashes to nearby allies.',
  },
  // Enemy classes share the same shape so the AI and forecast code need no special cases.
  brute: {
    label: 'Ash Brute', hp: 30, atk: 12, def: 4, spd: 4, mov: 4, range: [1, 1], hit: 82, crit: 5,
    color: '#d96a4f', dark: '#7c3220', weapon: 'axe',
    ability: { name: 'Cleave', kind: 'adjacent', power: 7, cooldown: 3, text: 'Heavy axe swing.' },
    blurb: 'Slow, strong, angry.',
  },
  skirmisher: {
    label: 'Ember Skirmisher', hp: 21, atk: 10, def: 3, spd: 10, mov: 6, range: [1, 1], hit: 90, crit: 18,
    color: '#e08a3c', dark: '#8a4d16', weapon: 'dagger',
    ability: { name: 'Venom Nick', kind: 'adjacent', power: 4, cooldown: 3, status: 'poison',
      text: 'A poisoned cut: damage over time.' },
    blurb: 'Darts in, poisons, darts out.',
  },
  hexer: {
    label: 'Hexer', hp: 19, atk: 12, def: 2, spd: 7, mov: 4, range: [2, 3], hit: 84, crit: 8,
    color: '#b04f6e', dark: '#5f2438', weapon: 'orb',
    ability: { name: 'Cinder Hex', kind: 'ranged', power: 9, cooldown: 3, range: [2, 3], status: 'burn',
      text: 'Sets a distant foe burning.' },
    blurb: 'Curses from the back line.',
  },
  acolyte: {
    label: 'Ash Acolyte', hp: 22, atk: 7, def: 3, spd: 6, mov: 5, range: [1, 2], hit: 82, crit: 0,
    color: '#c9a0a8', dark: '#6e4a52', weapon: 'mace',
    ability: { name: 'Ash Mend', kind: 'healSplash', power: 10, cooldown: 2, range: [0, 2],
      text: 'Mends wounded allies.' },
    blurb: 'Heals the warband. Kill her first.',
  },
  warlord: {
    label: 'Warlord Vex', hp: 58, atk: 15, def: 7, spd: 7, mov: 5, range: [1, 1], hit: 90, crit: 12,
    color: '#ff5252', dark: '#7a1414', weapon: 'greatsword', boss: true,
    ability: { name: 'Bannerfall', kind: 'splash', power: 11, cooldown: 3, range: [0, 1],
      text: 'Slams the ground: damage and STUN around him.' },
    blurb: 'The Cinder Warlord. Bannerfall stuns everyone around him.',
  },
};

// The five heroes who carry the banner through all three maps (levels persist between maps).
export const HEROES = [
  { id: 'bram', name: 'Bram', cls: 'knight' },
  { id: 'sella', name: 'Sella', cls: 'lancer' },
  { id: 'wren', name: 'Wren', cls: 'archer' },
  { id: 'odric', name: 'Odric', cls: 'mage' },
  { id: 'mira', name: 'Mira', cls: 'cleric' },
];

// Campaign maps. `rows` are terrain characters, `heroes`/`foes` are [x, y] spawns.
// Difficulty rises: more foes, an enemy healer from map 2, and Warlord Vex on map 3.
export const MAPS = [
  {
    name: 'Map 1 — The Burnt Ford',
    objective: 'Defeat all foes',
    intro: 'Ash raiders hold the ford. Take the bridge and break them.',
    rows: [
      '..F....~~.F.',
      '.F..H.~~..H.',
      '....F.~~F...',
      '..R...BB..F.',
      '.F....BB....',
      '....H.~~..R.',
      '..F...~~.F..',
      '.H....~~....',
      '..F...~~..F.',
    ],
    heroes: [[1, 3], [1, 5], [0, 4], [2, 4], [0, 6]],
    foes: [
      { cls: 'brute', name: 'Ghor', at: [9, 3] },
      { cls: 'skirmisher', name: 'Pell', at: [8, 5] },
      { cls: 'hexer', name: 'Sable', at: [10, 4] },
      { cls: 'brute', name: 'Urz', at: [10, 6] },
      { cls: 'skirmisher', name: 'Nix', at: [9, 1] },
      { cls: 'hexer', name: 'Vey', at: [11, 2] },
    ],
    reward: 120,
  },
  {
    name: 'Map 2 — Cinderwood Ambush',
    objective: 'Defeat all foes',
    intro: 'The wood itself is hostile, and an ash acolyte mends their wounded.',
    rows: [
      '.FF...F..HF.',
      'F..F....F...',
      '..F.R.F...F.',
      '.H..F..FF...',
      '...F....R.F.',
      '.F...HH...F.',
      '..FF....F...',
      '.F..R.F..H..',
      '....F...FF..',
    ],
    heroes: [[1, 4], [1, 6], [0, 3], [2, 5], [0, 5]],
    foes: [
      { cls: 'brute', name: 'Ghor the Younger', at: [8, 4] },
      { cls: 'skirmisher', name: 'Pell', at: [7, 2] },
      { cls: 'skirmisher', name: 'Nix', at: [7, 6] },
      { cls: 'hexer', name: 'Sable', at: [10, 3] },
      { cls: 'acolyte', name: 'Mother Ash', at: [10, 5] },
      { cls: 'brute', name: 'Urz', at: [9, 7] },
      { cls: 'hexer', name: 'Vey', at: [11, 1] },
    ],
    reward: 180,
  },
  {
    name: 'Map 3 — Bannerfall Keep',
    objective: 'Defeat Warlord Vex and his guard',
    intro: 'Vex waits in the ruined keep. End the war tonight.',
    rows: [
      '.H..F....F.H',
      '..F..RRR..F.',
      '....R...R...',
      '.F..R.H.R.F.',
      '....R...R...',
      '..H..RRR....',
      '.F....B...F.',
      '...~~.B.~~..',
      '..F.~~...F..',
    ],
    heroes: [[2, 7], [3, 8], [1, 8], [4, 7], [2, 8]],
    foes: [
      { cls: 'warlord', name: 'Warlord Vex', at: [6, 3] },
      { cls: 'brute', name: 'Keep Guard', at: [5, 2] },
      { cls: 'brute', name: 'Keep Guard', at: [7, 2] },
      { cls: 'hexer', name: 'Sable', at: [4, 1] },
      { cls: 'acolyte', name: 'Mother Ash', at: [8, 1] },
      { cls: 'skirmisher', name: 'Nix', at: [3, 4] },
      { cls: 'skirmisher', name: 'Pell', at: [9, 4] },
      { cls: 'hexer', name: 'Vey', at: [6, 0] },
    ],
    reward: 300,
  },
];
