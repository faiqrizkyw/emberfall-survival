// EMBERFALL — tuning for the whole game. One place for every number a
// designer would want to change: the day/night rhythm, the Rustjack waves,
// gathering yields, building costs and the rifle. Nothing here touches the
// browser; world.js, enemies.js and player.js read these values.
export const STEP = 1 / 60;
export const TILE = 64;
export const MAP_W = 24;
export const MAP_H = 24;

// A full day lasts DAY_SECONDS, a full night NIGHT_SECONDS. Survive NIGHTS_TO_WIN
// nights and the vale lets you go: dawn of the morning after the last night.
export const DAY_SECONDS = 150;
export const NIGHT_SECONDS = 90;
export const NIGHTS_TO_WIN = 5;

// The player: Rin, a salvager of Emberfall Vale.
export const PLAYER = {
  radius: 0.28,
  walkSpeed: 4.4,
  runSpeed: 6.4,
  turnSpeed: 2.6,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains this much per second; faster at night, when the body burns
  // fuel to stay warm. At 0 hunger the player starves, 1 health a second.
  hungerDrainDay: 0.22,
  hungerDrainNight: 0.34,
  starveDps: 1,
  // A berry restores this much hunger and a little health.
  berryHunger: 30,
  berryHealth: 6,
  // Standing near a lit campfire heals this much health a second.
  campfireHeal: 2.5,
  campfireRadius: 3.4,
};

// The rifle: a bolt-action scrap rifle. Bolts are crafted from scrap.
export const RIFLE = {
  damage: 34,
  // Seconds between shots.
  cooldown: 0.55,
  // How far a bolt flies before it gives up.
  range: 22,
  // Half-angle of the cone a bolt can hit inside, in radians.
  spread: 0.035,
  // One scrap crafts this many bolts.
  boltsPerScrap: 6,
  startBolts: 24,
};

// Gathering: what a node gives, and how long the channel takes.
export const GATHER = {
  seconds: 0.9,
  reach: 1.6,
  pineWood: 3,
  rockStone: 3,
  bushBerries: 2,
  scrapPileScrap: 3,
};

// Building: costs, and what the built thing does.
export const BUILD = {
  campfire: { wood: 5, stone: 3, scrap: 0, label: 'Campfire', hint: 'light + warmth + heals' },
  barricade: { wood: 4, stone: 0, scrap: 0, label: 'Barricade', hint: 'blocks Rustjacks' },
  snare: { wood: 1, stone: 0, scrap: 2, label: 'Snare trap', hint: '40 damage + roots' },
  barricadeHealth: 60,
  snareDamage: 40,
  snareRootSeconds: 2,
  // A ghost preview is only offered this far from the player, in tiles.
  maxPlaceDistance: 3,
};

// Rustjacks: feral scrap-jackals, the vale's own machine vermin. They hunt
// only at night (a few strays prowl the day), and each night brings more.
export const RUSTJACK = {
  health: 60,
  alphaHealth: 130,
  speed: 2.5,
  alphaSpeed: 3.1,
  attackRange: 0.9,
  attackDamage: 12,
  alphaDamage: 18,
  attackCooldown: 1.1,
  // A lit campfire pushes them back: they will not willingly step inside this
  // radius of a flame unless the wave is large.
  fireKeepOut: 2.2,
  // Night N spawns this many jacks, plus one alpha from night 3 on.
  waveSize: (night) => 3 + night * 2,
  // Scrap a kill drops on the ground.
  dropMin: 1,
  dropMax: 2,
};

// The duel: local two-player arena on the same map. First to this many kills.
export const DUEL = {
  killsToWin: 5,
  respawnSeconds: 2,
  playerHealth: 100,
};

// World dressing: how many of each node the vale grows, and the weather.
export const WORLD = {
  pines: 14,
  rocks: 10,
  bushes: 8,
  scrapPiles: 8,
  // At each dawn, up to this many fresh nodes regrow.
  dawnRegrow: 5,
  // Chance a minute of rain starts, and how long it lasts.
  rainChancePerMinute: 0.25,
  rainSeconds: 45,
};

export const BEST_KEY = 'emberfall-best-nights';
