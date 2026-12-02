// config.js — every constant of SEASONFALL GARDEN in one place: the field
// geometry, the nine crops with their schedules, families and season
// bonuses, the weather table, the soil-rotation and prime-harvest rules,
// and the palette for each season. No behaviour lives here; garden.js,
// soil.js and economy.js read these tables.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The year: four seasons of seven days each.
export const DAYS_PER_SEASON = 7;
export const YEAR_DAYS = 28;
export const SEASONS = [
  { name: 'Spring', color: '#7ec850', dark: '#4d8f2f' },
  { name: 'Summer', color: '#f2b134', dark: '#c07f14' },
  { name: 'Autumn', color: '#e07b39', dark: '#a8561f' },
  { name: 'Winter', color: '#7fb3d5', dark: '#4a7fa5' },
];

// The garden itself changes with the season: fresh spring green with
// blossom flecks, warm summer gold-green under a low sun, amber autumn
// grass strewn with fallen leaves, and pale winter frost with snow
// resting on the beds. One soft botanical family across every season —
// gentle grass greens, warm dirt paths, pale skies — so beds, panels
// and props read as one place instead of competing saturated blocks.
export const SEASON_TINTS = [
  { grassA: '#a5c67e', grassB: '#99ba71', decor: 'blossom', skyA: '#d3ecf2', skyB: '#f6fcff', path: '#eadcb6' },
  { grassA: '#a0bf72', grassB: '#93b366', decor: 'sunglow', skyA: '#bce2f0', skyB: '#fdf2ca', path: '#eedaa6' },
  { grassA: '#b5b071', grassB: '#a9a362', decor: 'leaves', skyA: '#f8dfb2', skyB: '#fdf1db', path: '#e2c28c' },
  { grassA: '#ccdacd', grassB: '#bfd2c0', decor: 'snow', skyA: '#d7eaf3', skyB: '#f5fafd', path: '#e9efef' },
];

// Beds: twelve spacious raised beds, four columns by three rows, with
// wide grass-and-dirt paths between the rows and a central cross path
// the gardener stands in. The beds are the heroes of the scene: wide
// enough that three plants stand in a row in each one and every crop
// stage reads at thumbnail size. Geometry lives here so render and
// input can never disagree.
export const BED_COLS = 4;
export const BED_ROWS = 3;
export const BED_W = 208;
export const BED_H = 112;
export const BED_X = 16;
export const BED_Y = 102;
export const BED_GAP_X = 14;
export const BED_GAP_Y = 30;
export const BED_CROSS_EXTRA = 52; // extra width of the central path
export const GARDEN_TOP = 50; // fence band; sky above, garden below
export const GARDEN_RIGHT = 964; // garden ends where the sidebar begins

export function bedRect(index) {
  const col = index % BED_COLS;
  const row = Math.floor(index / BED_COLS);
  return {
    x: BED_X + col * (BED_W + BED_GAP_X) + (col >= 2 ? BED_CROSS_EXTRA : 0),
    y: BED_Y + row * (BED_H + BED_GAP_Y),
    w: BED_W,
    h: BED_H,
  };
}

// Nine crops, each with its own silhouette, schedule and star season:
// a radish is quick and cheap, a pumpkin slow and dear. `bonus` is the
// season whose price is doubled (the star season) — three crops star
// in each of Spring, Summer and Autumn. `family` drives soil rotation:
// radish and garlic are roots, tomato, maize and sunflower fruits,
// melon, pumpkin and pea vines, kale a leaf. Planting a different
// family than the bed last fed makes the soil RICH; repeating the
// family tires it.
export const FAMILIES = ['ROOT', 'FRUIT', 'VINE', 'LEAF'];
export const CROPS = [
  { id: 'radish', name: 'Ruby Radish', short: 'Radish', seedCost: 2, price: 6, growDays: 2, bonus: 0, family: 0, ripe: '#d94f4f', flower: '#f6c9d8' },
  { id: 'tomato', name: 'Lantern Tomato', short: 'Tomato', seedCost: 5, price: 16, growDays: 4, bonus: 1, family: 1, ripe: '#d84a38', flower: '#ffd94d' },
  { id: 'melon', name: 'Moon Melon', short: 'Melon', seedCost: 7, price: 24, growDays: 5, bonus: 1, family: 2, ripe: '#6fae5f', flower: '#ffe066' },
  { id: 'pumpkin', name: 'Harvest Pumpkin', short: 'Pumpkin', seedCost: 9, price: 32, growDays: 6, bonus: 2, family: 2, ripe: '#e8893a', flower: '#ffb347' },
  { id: 'pea', name: 'Climbing Pea', short: 'Pea', seedCost: 3, price: 11, growDays: 3, bonus: 0, family: 2, ripe: '#7cc46a', flower: '#fdf3f7' },
  { id: 'maize', name: 'Golden Maize', short: 'Maize', seedCost: 6, price: 21, growDays: 5, bonus: 2, family: 1, ripe: '#f2c94c', flower: '#e8d9a8' },
  { id: 'sunflower', name: 'Sun Disc Sunflower', short: 'Sunflower', seedCost: 5, price: 18, growDays: 4, bonus: 1, family: 1, ripe: '#f6b73c', flower: '#f6b73c' },
  { id: 'kale', name: 'Frost Kale', short: 'Kale', seedCost: 3, price: 10, growDays: 3, bonus: 2, family: 3, ripe: '#5f9e85', flower: '#ffe066' },
  { id: 'garlic', name: 'White Garlic', short: 'Garlic', seedCost: 4, price: 14, growDays: 4, bonus: 0, family: 0, ripe: '#f5efe0', flower: '#e6d7f0' },
];

// The year's target, shown as a progress bar all year: earn this much
// and the year grades S. A visible goal turns selling into a chase.
export const GOAL_EARNED = 1600;

// Soil rotation and the prime harvest. A RICH bed grows its crop half
// again as fast; a TIRED bed grows at half speed. A crop that spends
// nearly every night in properly wet soil (moisture 2 or more) ripens
// PRIME and sells for half again its price — watering well is worth
// coins, not just survival.
export const RICH_GROWTH_FACTOR = 1.5;
export const TIRED_GROWTH_FACTOR = 0.5;
export const PRIME_PRICE_FACTOR = 1.5;
export const PRIME_WET_MOISTURE = 2;
// the prime tag wording lives with the other constants so the bed, the
// basket and the floats can never spell it three ways.
export const PRIME_TAG_TEXT = '★ PRIME x1.5';

// Weather lands on the soil at the end of the day: `moisture` is added
// to every bed (clamped to 0..3). Frost also stalls a sprout for that
// night.
export const WEATHER = {
  sunny: { label: 'Sunny', moisture: -1 },
  cloudy: { label: 'Cloudy', moisture: 0 },
  rain: { label: 'Rain', moisture: 2 },
  drought: { label: 'Drought', moisture: -2 },
  frost: { label: 'Frost', moisture: -1, stallsSprouts: true },
};

export const START_COINS = 40;
export const START_SEEDS = [4, 2, 1, 1, 2, 1, 1, 2, 1];
export const CAN_CAPACITY = 6;
export const WATER_AMOUNT = 2;
export const MAX_MOISTURE = 3;

// The market pays the crop value plus this share again as an order bonus.
export const ORDER_BONUS_RATE = 0.9;

// Year-end grades, best first: [minimum earned, letter].
export const GRADE_STEPS = [
  [1600, 'S'],
  [1100, 'A'],
  [650, 'B'],
  [300, 'C'],
];

// Right-hand panels and the toolbar share one geometry table so input
// hit-tests and rendering can never disagree about where a button is.
export const PANEL_X = 972;
export const PANEL_W = 292;
export const TOOLBAR_Y = 606;

export const COLORS = {
  ink: '#3d2c1e',
  cream: '#fdf8e7',
  creamEdge: '#e0cb9a',
  grassA: '#a0bf72',
  grassB: '#93b366',
  soilDry: '#c0965c',
  soilWet: '#6b4527',
  soilRich: '#4a2f16',
  soilTired: '#b3a17f',
  gold: '#f2c14e',
  leaf: '#5da24a',
  leafDark: '#3f7d3a',
  water: '#63b6e0',
  canBody: '#8fc3dc',
  canDark: '#4a7d9c',
  rich: '#3f7d3a',
  tired: '#b07a2a',
  frame: '#a97c50',
  frameDark: '#7d5a34',
  hill: '#86b364',
  fence: '#d3b982',
  fenceDark: '#b3965c',
  skin: '#f2c49b',
  overalls: '#4d7d63',
  hat: '#eeb84a',
};
