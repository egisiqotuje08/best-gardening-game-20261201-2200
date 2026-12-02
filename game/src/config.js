// config.js — every constant of SEASONFALL GARDEN in one place: the field
// geometry, the four crops with their schedules, families and season bonuses,
// the weather table, the soil-rotation and prime-harvest rules, and the
// palette for each season. No behaviour lives here; garden.js, soil.js and
// economy.js read these tables.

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

// The garden itself changes with the season: fresh spring green with blossom
// flecks, warm summer gold-green under a low sun, amber autumn grass strewn
// with fallen leaves, and pale winter frost with snow resting on the beds.
// v9 allotment palette: one soft family across every season — gentle
// grass greens, warm dirt paths, pale skies — so beds, panels and props
// read as one place instead of competing saturated blocks.
export const SEASON_TINTS = [
  { grassA: '#9cc47e', grassB: '#92ba72', decor: 'blossom', skyA: '#cfeaf2', skyB: '#f4fbff', path: '#e9dcb4' },
  { grassA: '#97bd6d', grassB: '#8cb162', decor: 'sunglow', skyA: '#b7dff0', skyB: '#fdf0c8', path: '#ecd9a4' },
  { grassA: '#b3ac6d', grassB: '#a7a05f', decor: 'leaves', skyA: '#f7dcb0', skyB: '#fdf0d9', path: '#dfc08a' },
  { grassA: '#c9d8ca', grassB: '#bccfbe', decor: 'snow', skyA: '#d4e8f2', skyB: '#f4fafd', path: '#e8eeee' },
];

// Beds: a 6 by 3 grid of raised soil beds in the garden scene. The garden
// is a place, not a dashboard: sky and fence above, dirt paths between the
// rows, and the beds large enough that every crop stage reads at thumbnail
// size. Geometry lives here so render and input can never disagree.
export const BED_COLS = 6;
export const BED_ROWS = 3;
// v9 allotment geometry: beds breathe. Dirt paths run between every row
// and down the middle cross, the garden owns the left of the screen and
// one calm sidebar owns the right — no wall-to-wall soil.
export const BED_W = 136;
export const BED_H = 118;
export const BED_X = 16;
export const BED_Y = 100;
export const BED_GAP_X = 10;
export const BED_GAP_Y = 26;
export const BED_CROSS_EXTRA = 44; // extra width of the central path
export const GARDEN_TOP = 50; // fence band; sky above, garden below
export const GARDEN_RIGHT = 964; // garden ends where the sidebar begins

export function bedRect(index) {
  const col = index % BED_COLS;
  const row = Math.floor(index / BED_COLS);
  return {
    x: BED_X + col * (BED_W + BED_GAP_X) + (col >= 3 ? BED_CROSS_EXTRA : 0),
    y: BED_Y + row * (BED_H + BED_GAP_Y),
    w: BED_W,
    h: BED_H,
  };
}

// Crops pay off on different schedules: a radish is quick and cheap, a pumpkin
// is slow and dear. `bonus` is the season whose price is doubled (the star
// season). `family` drives soil rotation: radish is a root, tomato a fruit,
// melon and pumpkin are vines. Planting a different family than the bed last
// fed makes the soil RICH; repeating the family tires it.
export const FAMILIES = ['ROOT', 'FRUIT', 'VINE'];
export const CROPS = [
  { id: 'radish', name: 'Ruby Radish', seedCost: 2, price: 6, growDays: 2, bonus: 0, family: 0, ripe: '#d94f4f', flower: '#f6c9d8' },
  { id: 'tomato', name: 'Lantern Tomato', seedCost: 5, price: 16, growDays: 4, bonus: 1, family: 1, ripe: '#d84a38', flower: '#ffd94d' },
  { id: 'melon', name: 'Moon Melon', seedCost: 7, price: 24, growDays: 5, bonus: 1, family: 2, ripe: '#6fae5f', flower: '#ffe066' },
  { id: 'pumpkin', name: 'Harvest Pumpkin', seedCost: 9, price: 32, growDays: 6, bonus: 2, family: 2, ripe: '#e8893a', flower: '#ffb347' },
];

// The year's target, shown as a progress bar all year: earn this much and
// the year grades S. A visible goal turns selling into a chase.
export const GOAL_EARNED = 1600;

// Soil rotation and the prime harvest. A RICH bed grows its crop half again
// as fast; a TIRED bed grows at half speed. A crop that spends nearly every
// night in properly wet soil (moisture 2 or more) ripens PRIME and sells for
// half again its price — watering well is worth coins, not just survival.
export const RICH_GROWTH_FACTOR = 1.5;
export const TIRED_GROWTH_FACTOR = 0.5;
export const PRIME_PRICE_FACTOR = 1.5;
export const PRIME_WET_MOISTURE = 2;
// seasonfall v2: the prime tag wording lives with the other constants so
// the bed, the basket and the floats can never spell it three ways.
export const PRIME_TAG_TEXT = '★ PRIME x1.5';

// Weather lands on the soil at the end of the day: `moisture` is added to
// every bed (clamped to 0..3). Frost also stalls a sprout for that night.
export const WEATHER = {
  sunny: { label: 'Sunny', moisture: -1 },
  cloudy: { label: 'Cloudy', moisture: 0 },
  rain: { label: 'Rain', moisture: 2 },
  drought: { label: 'Drought', moisture: -2 },
  frost: { label: 'Frost', moisture: -1, stallsSprouts: true },
};

export const START_COINS = 40;
export const START_SEEDS = [4, 2, 1, 1];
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
  grassA: '#97bd6d',
  grassB: '#8cb162',
  soilDry: '#c9a26c',
  soilWet: '#74522f',
  soilRich: '#503619',
  soilTired: '#b7a888',
  gold: '#f2c14e',
  leaf: '#5aa653',
  leafDark: '#3d7f42',
  water: '#63b6e0',
  canBody: '#8fc3dc',
  canDark: '#4a7d9c',
  rich: '#3d7f42',
  tired: '#b07a2a',
  frame: '#a07144',
  frameDark: '#7a5530',
  hill: '#7fae5e',
  fence: '#d3b982',
  fenceDark: '#b3965c',
  skin: '#f2c49b',
  overalls: '#4d7d63',
  hat: '#eeb84a',
};
