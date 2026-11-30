// Every tuning number and colour in one place. The viewport is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The world itself is bigger than the screen and the camera follows the player.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1920 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day/night cycle, in seconds. Survive 3 of them to win. */
export const DAY_LENGTH = 120;
export const WIN_DAYS = 3;
/** Fractions of a day: daylight, dusk, night, dawn. */
export const PHASE = { duskStart: 0.58, nightStart: 0.66, dawnStart: 0.94 };

export const PLAYER = {
  radius: 16,
  speed: 235,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second. */
  hungerDrain: 100 / 300,
  /** Health lost per second while starving. */
  starveDrain: 2,
  /** Health regained per second while standing in campfire light. */
  fireHeal: 1.5,
  gatherRange: 100,
  swingRange: 105,
  swingCooldown: 0.38,
  swingDamage: 25,
};

export const WOLF = {
  radius: 15,
  speed: 205,
  hp: 50,
  biteDamage: 8,
  biteCooldown: 0.9,
  biteRange: 34,
  /** Wolves will not step inside this radius of a lit campfire. */
  fireFear: 175,
  /** How far from the player a wolf appears at nightfall. */
  spawnDistance: 620,
};

/** What each resource gives per hit, and how many hits it takes. */
export const RESOURCE = {
  tree: { hits: 3, yield: 2, item: 'wood', radius: 22 },
  rock: { hits: 3, yield: 2, item: 'stone', radius: 20 },
  bush: { hits: 2, yield: 3, item: 'berries', radius: 18 },
  grass: { hits: 1, yield: 2, item: 'fibre', radius: 12 },
};

/** What each building costs, in inventory items. */
export const BUILD_COST = {
  fire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  bench: { wood: 6, stone: 4, fibre: 2 },
};
export const BUILD_RADIUS = { fire: 24, wall: 26, bench: 30 };
/** Light radius a lit campfire throws at night. */
export const FIRE_LIGHT = 190;
/** A torch in hand adds this much light at night. */
export const TORCH_LIGHT = 110;

export const FOOD = {
  berries: { hunger: 18, health: 0 },
  meat: { hunger: 45, health: 6 },
};

/** Hotbar slots, in order. Torch is a tool: it never runs out. */
export const SLOTS = ['wood', 'stone', 'berries', 'fibre', 'meat', 'torch'];
export const SLOT_LABEL = {
  wood: 'Wood', stone: 'Stone', berries: 'Berries', fibre: 'Fibre', meat: 'Meat', torch: 'Torch',
};

/** World scatter counts, placed by the seeded generator. */
export const SCATTER = { tree: 46, rock: 22, bush: 16, grass: 34, flower: 40 };

export const PALETTE = {
  grassDay: '#5d8a48', grassNight: '#2c4630',
  grassDry: '#67944e', dirt: '#8a6b4a',
  treeTrunk: '#6b4a2f', treeLeaf: '#2f6b33', treeLeaf2: '#3f8542',
  rock: '#8d8d94', rockDark: '#6e6e75',
  bushLeaf: '#2e7d32', berry: '#d43d5c',
  player: '#e8b64c', playerCloak: '#b8452e', playerSkin: '#f0c08a',
  wolf: '#7a7f8a', wolfDark: '#565b66', wolfEye: '#ffb02e',
  fireCore: '#ffcf4d', fireMid: '#ff8c2e', fireEdge: '#e5532e',
  wallWood: '#9a6b3f', benchWood: '#7a5230',
  water: '#3f7fa8',
  hudPanel: 'rgba(16, 20, 14, 0.72)', hudText: '#f4ead2', hudMuted: '#c9bd9a',
  health: '#e5534b', hunger: '#f2a541', stamina: '#7ec850',
  nightOverlay: 'rgba(8, 12, 34, 0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best (most days survived) is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood-survival.best';
